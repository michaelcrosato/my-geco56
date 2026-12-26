// Sounds that matter, written down one at a time at the side they come from: [growling] on the left, on the right, at the bottom for behind. For looks only.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { angleTo, yawOf } from '../core/math'
import type { Player } from '../input/input'
import { RANK } from './room'
import { div, esc } from './ui'
import { sourceOf, t } from './lines'

/** What a sound is called, by its name. The first that fits counts; '' is not worth a word. */
const WORDS: [RegExp, string][] = [
  [/^(ui_|use$|swing|whoosh|swoosh|sword|hit|block|parry|hurt|jump|pickup|coin|gem|heart|reload|gun_|draw_|shell|cloth|cape|click|switch$|flesh|gore|splat|stab|punch|impact_|falling|loop|muzzle|land|pop|blip|beep|tick)/, ''],
  [/foot|step/, t`steps`], [/growl|snarl/, t`growling`], [/scream|screech|shriek/, t`a scream`], [/roar/, t`a roar`], [/moan|zombie|groan/, t`moaning`], [/gasp|breath|pant/, t`breathing`], [/whisper/, t`whispering`], [/laugh|giggle/, t`laughter`], [/cry|sob|weep/, t`crying`], [/die|death/, t`a last cry`],
  [/knock/, t`knocking`], [/creak/, t`creaking`], [/unlock|lock/, t`a lock`], [/door|gate|cabinet|drawer|locker/, t`a door`], [/shutter/, t`a shutter`], [/break_glass|glass|bottle/, t`glass breaks`], [/break_wood|wood_break/, t`wood splinters`],
  [/(gun|pistol|rifle|revolver|smg)_(cycle|down|up|mag|slide|bolt|safety|dry|hammer|cylinder|pump|shell|load|empty|reload)/, ''] /* a gun in somebody's hands, or a generator that sounds like one */, [/shot|gun|pistol|rifle|revolver|smg|shotgun|sniper/, t`a shot`], [/explo|blast|bomb/, t`an explosion`], [/thunder/, t`thunder`], [/phone|ring/, t`a telephone`], [/radio|static/, t`a radio`], [/bell|toll|gong/, t`a bell`], [/alarm|siren/, t`an alarm`], [/drip/, t`dripping`], [/dog|bark|hound/, t`a dog`], [/rat|squeak|scratch/, t`scratching`], [/hiss/, t`hissing`], [/monster|creature|beast/, t`growling`], [/fall|collapse|drop/, t`something falls`], [/chain/, t`chains`], [/saw|drill|engine|generator|machine/, t`a machine`], [/metal|clank|clang|pipe/, t`metal`], [/stone|rubble|debris/, t`falling stones`], [/thud|impact|crash|bang|slam/, t`a thud`], [/music_box|musicbox/, t`a music box`], [/piano/, t`a piano`],
]
export const wordFor = (name: string) => { for (const [r, w] of WORDS) if (r.test(name)) return w; return '' }
/** What is worth telling from anybody: 3 a voice or a danger, 2 a door, 1 something that falls. The rest only counts when it comes from somebody who hunts. */
const WEIGHT: Record<string, number> = { growling: 3, 'a scream': 3, 'a roar': 3, moaning: 3, breathing: 3, whispering: 3, laughter: 3, crying: 3, hissing: 3, 'a last cry': 3, 'a shot': 3, 'an explosion': 3, knocking: 2, 'a door': 2, 'a lock': 2, 'a shutter': 2, creaking: 1, 'an alarm': 2, 'a telephone': 2, 'a radio': 2, 'a music box': 2, 'a piano': 2, 'a bell': 2, 'glass breaks': 2, 'wood splinters': 2, 'falling stones': 1, 'something falls': 1, 'a thud': 1, metal: 1 }
const SHOWN = 1.6, AGAIN = 8
interface Line { el: HTMLElement; at: () => Vector3 | undefined; t: number; way: string; rank: number }
const _v = new Vector3()
export class Captions {
  private boxes = new Map<Player, { el: HTMLElement; line?: Line; told: Map<string, number>; turn?: number }>(); private now = 0
  constructor(readonly g: Game) {
    const mixer = (g as any).audio?.mixer; if (!mixer) return; const play = mixer.play.bind(mixer)
    mixer.play = (name: any, o: any = {}, where?: string) => { const s = play(name, o, where); if (typeof name === 'string' && o?.at !== undefined && this.on && (o.volume ?? 1) > 0.05) this.hear(name, o); return s }
  }
  /** Written unless switched off in the look horror, and wherever somebody asks for it. */
  get on(): boolean { const { g } = this; return (g.save.$captions ?? g.render.lookName === 'horror') && !g.demo && g.sceneName !== 'title' }
  private hear(name: string, o: any) {
    const { g } = this, at = o.at, e = at instanceof Entity ? at : undefined, text = wordFor(name.toLowerCase()), base = sourceOf(text); if (!base) return; const word = (g.config.menu || undefined)?.words?.[base] ?? text
    for (const p of g.players) {
      const me = p.entity; if (!p.local || p.bot || !me || e === me || (e as any)?.parent === me) continue; const where = () => { if (e) return e.place; return Array.isArray(at) ? _v.set(at[0], at.length > 2 ? at[1] : me.pos.y, at[at.length - 1]) : at?.x !== undefined ? _v.copy(at) : undefined }, q = where(); if (!q) continue
      const hunter = !!e?.brain && e.brain.hostile(me), rank = hunter ? 4 : WEIGHT[base] ?? 0; if (!rank) continue
      const d = q.distanceTo(me.pos), far = base === 'steps' ? 11 : /shot|explosion|scream|roar|alarm/.test(base) ? 60 : 17; if (d > far * Math.min(1.5, Math.max(0.6, o.volume ?? 1)) || d < (rank === 2 ? 2.4 : 0.7)) continue
      // The door one opens oneself is no news.
      if (base === 'a door' && !hunter && d < 5 && !(g.ai?.brains ?? []).some((b) => b.e.alive && b.hostile(me) && b.e.pos.distanceTo(q) < 4)) continue
      let b = this.boxes.get(p); if (!b || !b.el.isConnected) { const el = div('ui-caps'); p.hud.el.append(el); this.boxes.set(p, b = { el, told: b?.told ?? new Map() }) }
      // One at a time, and the same one not again and again.
      if (this.now - (b.told.get(word) ?? -99) < AGAIN || b.line && b.line.rank >= rank) continue; b.line?.el.remove(); b.told.set(word, this.now)
      const el = div('', `<span>[${esc(word)}]</span>`, 'i'); b.el.append(el); const fix = e ? undefined : q.clone(); b.line = { el, rank, at: () => fix ?? e!.pos, t: SHOWN, way: '' }
    }
  }
  /** At the side it comes from, or at the bottom, where nobody else stands. */
  private stand(p: Player, b: { el: HTMLElement; turn?: number }, way: string) {
    const { ui } = this.g, { area, safe } = p.hud, w = b.el.offsetWidth, h = b.el.offsetHeight, u = ui.u, x = way === 'behind' ? (safe.l + safe.r - w) / 2 : way === 'left' ? safe.l + 26 * u : safe.r - 26 * u - w, y = way === 'behind' ? safe.b - h : area.t + (area.b - area.t) * (ui.phone ? 0.34 : 0.54); b.turn = ui.room.turn
    const at = ui.room.find(safe, w, h, { x, y, side: 3, gap: 6 * u }, ui.room.near(area, RANK.title)) ?? { x, y }; b.el.style.left = `${(at.x - area.l).toFixed(0)}px`; b.el.style.top = `${(at.y - area.t).toFixed(0)}px`
  }
  frame(dt: number) {
    this.now += dt
    for (const [p, b] of this.boxes) {
      const me = p.entity; if (!me || !this.on || this.g.over) { b.el.remove(); this.boxes.delete(p); continue }
      const l = b.line; if (!l) continue; if ((l.t -= dt) <= 0) { l.el.remove(); b.line = undefined; continue }
      const q = l.at()!, a = angleTo(p.camera.yaw, yawOf(q.x - me.pos.x, q.z - me.pos.z)), way = Math.abs(a) > 2.3 && !this.g.ui.el.querySelector('.ui-talk .ui-sub') && !p.hud.el.querySelector('.ui-prompt') ? 'behind' : a > 0 ? 'left' : 'right'
      if (way !== l.way || b.turn !== this.g.ui.room.turn) { l.way = way; b.el.dataset.at = way; this.stand(p, b, way) } l.el.style.opacity = String(Math.min(1, l.t * 4, (SHOWN - l.t) * 8 + 0.2).toFixed(2))
    }
  }
}
