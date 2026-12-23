// Sounds that matter, written down with an arrow for where they come from: [steps, behind you]. For looks only.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { angleTo, yawOf } from '../core/math'
import type { Player } from '../input/input'
import { div } from './ui'

/** What a sound is called, by its name. The first that fits counts; '' is not worth a word. */
const WORDS: [RegExp, string][] = [
  [/^(ui_|use$|swing|whoosh|swoosh|sword|hit|block|parry|hurt|jump|pickup|coin|gem|heart|reload|gun_|draw_|shell|cloth|cape|click|switch$|flesh|gore|splat|stab|punch|impact_|falling|loop|muzzle|land|pop|blip|beep|tick)/, ''],
  [/foot|step/, 'steps'], [/growl|snarl/, 'growling'], [/scream|screech|shriek/, 'a scream'], [/roar/, 'a roar'], [/moan|zombie|groan/, 'moaning'], [/gasp|breath|pant/, 'breathing'], [/whisper/, 'whispering'], [/laugh|giggle/, 'laughter'], [/cry|sob|weep/, 'crying'], [/die|death/, 'a last cry'],
  [/knock/, 'knocking'], [/creak/, 'creaking'], [/unlock|lock/, 'a lock'], [/door|gate|cabinet|drawer|locker/, 'a door'], [/shutter/, 'a shutter'], [/break_glass|glass|bottle/, 'glass breaks'], [/break_wood|wood_break/, 'wood splinters'],
  [/shot|gun|pistol|rifle|revolver|smg|shotgun|sniper/, 'a shot'], [/explo|blast|bomb/, 'an explosion'], [/thunder/, 'thunder'], [/phone|ring/, 'a telephone'], [/radio|static/, 'a radio'], [/bell|toll|gong/, 'a bell'], [/alarm|siren/, 'an alarm'], [/drip/, 'dripping'], [/dog|bark|hound/, 'a dog'], [/rat|squeak/, 'scratching'], [/chain/, 'chains'], [/saw|drill|engine|generator|machine/, 'a machine'], [/metal|clank|clang|pipe/, 'metal'], [/stone|rubble|debris/, 'falling stones'], [/thud|impact|crash|bang|slam/, 'a thud'], [/music_box|musicbox/, 'a music box'], [/piano/, 'a piano'],
]
export const wordFor = (name: string) => { for (const [r, w] of WORDS) if (r.test(name)) return w; return /_loop$/.test(name) ? '' : name.replace(/_?\d+$/, '').replace(/_/g, ' ') }
interface Line { el: HTMLElement; arrow: SVGElement; tag: Text; word: string; src: unknown; at: () => Vector3 | undefined; t: number; way: string }
const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2l8 11h-5v9H9v-9H4z"/></svg>', _v = new Vector3()
export class Captions {
  private boxes = new Map<Player, { el: HTMLElement; lines: Line[] }>()
  constructor(readonly g: Game) {
    const mixer = (g as any).audio?.mixer; if (!mixer) return; const play = mixer.play.bind(mixer)
    mixer.play = (name: any, o: any = {}, where?: string) => { const s = play(name, o, where); if (typeof name === 'string' && o?.at !== undefined && this.on && (o.volume ?? 1) > 0.05) this.hear(name, o); return s }
  }
  /** Written unless switched off in the look horror, and wherever somebody asks for it. */
  get on(): boolean { const { g } = this; return (g.save.$captions ?? g.render.lookName === 'horror') && !g.demo && g.sceneName !== 'title' }
  private hear(name: string, o: any) {
    const { g } = this, at = o.at, e = at instanceof Entity ? at : undefined, own = (g.config.menu || undefined)?.words, base = wordFor(name.toLowerCase()); if (!base) return; const word = own?.[base] ?? base
    for (const p of g.players) {
      const me = p.entity; if (!p.local || p.bot || !me || e === me || (e as any)?.parent === me) continue; const where = () => { if (e) return e.alive || e.pos ? e.pos : undefined; return Array.isArray(at) ? _v.set(at[0], at.length > 2 ? at[1] : me.pos.y, at[at.length - 1]) : at?.x !== undefined ? _v.copy(at) : undefined }, q = where(); if (!q) continue
      const d = q.distanceTo(me.pos), far = base === 'steps' ? 11 : /shot|explosion|scream|roar|thunder|alarm/.test(base) ? 60 : 17; if (d > far * Math.min(1.5, Math.max(0.6, o.volume ?? 1)) || d < (/door|lock|creak/.test(base) ? 2.4 : 0.7)) continue
      let b = this.boxes.get(p); if (!b || !b.el.isConnected) { b = { el: div('ui-caps'), lines: [] }; p.hud.el.append(b.el); this.boxes.set(p, b) }
      const same = b.lines.find((l) => l.word === word && (l.src === (e ?? at) || l.at()!.distanceTo(q) < 4)); if (same) { same.t = Math.max(same.t, 1.8); continue }
      if (b.lines.length >= 3) { const old = b.lines.reduce((x, y) => (y.t < x.t ? y : x)); old.el.remove(); b.lines.splice(b.lines.indexOf(old), 1) }
      const el = div('', ARROW, 'i'), tag = document.createTextNode(''); el.append(tag); b.el.append(el); const fix = e ? undefined : q.clone(); b.lines.push({ el, arrow: el.firstElementChild as SVGElement, tag, word, src: e ?? at, at: () => (fix ?? e!.pos), t: 2.4, way: '' })
    }
  }
  frame(dt: number) {
    const words = (this.g.config.menu || undefined)?.words
    for (const [p, b] of this.boxes) {
      const me = p.entity; if (!b.el.isConnected || !me || !this.on || this.g.over) { b.el.remove(); this.boxes.delete(p); continue }
      const sub = this.g.ui.el.querySelector<HTMLElement>('.ui-talk .ui-sub'), prompt = p.hud.el.querySelector<HTMLElement>('.at-b'), up = `${Math.round((sub?.offsetHeight ?? 0) + (sub ? 10 : 0) + Math.max(0, (prompt?.offsetHeight ?? 0) - 44 * this.g.ui.u))}px`; if (b.el.dataset.up !== up) { b.el.dataset.up = up; b.el.style.setProperty('--cap', up) }
      for (const l of [...b.lines]) {
        if ((l.t -= dt) <= 0) { l.el.remove(); b.lines.splice(b.lines.indexOf(l), 1); continue } const q = l.at()!, a = angleTo(p.camera.yaw, yawOf(q.x - me.pos.x, q.z - me.pos.z)), y = q.y - me.pos.y, k = Math.abs(a), way = Math.abs(y) > 2.6 ? (y > 0 ? 'above you' : 'below you') : k < 0.6 ? 'ahead' : k > 2.3 ? 'behind you' : a > 0 ? 'left' : 'right'
        if (way !== l.way) { l.way = way; l.tag.data = `[${l.word}, ${words?.[way] ?? way}]` } l.arrow.style.transform = `rotate(${(-a * 180 / Math.PI).toFixed(0)}deg)`; l.el.style.opacity = String(Math.min(1, l.t * 2.5).toFixed(2))
      }
    }
  }
}
