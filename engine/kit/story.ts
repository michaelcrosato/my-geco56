// Cutscenes, rounds and breakable things.
import { Box3, Color, Mesh, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Word } from '../ui/shell'
import { Entity } from '../core/entity'
import { check, fail, report } from '../core/errors'
import type { Tint } from '../core/math'
import { installPoints, pointsReady, pointsStart, pointsTick, pointsWon } from './point'
import { styles } from '../ui/mirror'

export interface ShatterOptions {
  /** About how many pieces. Default 10. */ pieces?: number
  /** How hard they fly apart, in metres per second. Default 4. */ force?: number
  /** Where the blow came from. */ from?: { x: number; y: number; z: number }
  /** Colour of the pieces. Default the thing's own. */ color?: Tint
  /** Seconds the pieces lie around. Default 2.5. */ seconds?: number
  /** Sound name, or false for none. Default 'break_wood'. */ sfx?: string | false
}
export interface CutsceneOptions {
  /** Whether it can be skipped. Default true. */ skip?: boolean
  /** The black bars. Default true. */ bars?: boolean
  /** A name: with it the scene plays only the first time. Whoever tries again after a defeat, or goes on from a checkpoint behind it, is spared it; the script does not run then, so put nothing into it that the game needs. Quitting to the title starts anew. */ once?: string
}
declare module '../game' {
  interface Game {
    /** Plays a scripted scene: black bars, no controls, no HUD. The player can skip it by holding any button or a finger, or with the Skip button on phones; the scene then runs 14 times faster to its end. Use camera.shot, g.say and g.wait inside: await g.cutscene(async () => { … }). */
    cutscene(script: () => Promise<void> | void, o?: CutsceneOptions): Promise<void>
    /** True while a cutscene plays. */ filming: boolean
    /** Breaks a thing into tumbling pieces and removes it. */
    shatter(e: Entity, o?: ShatterOptions): void
  }
}
/** The black bars of a film, and the button that skips it. */
const CSS = '.geco-bars{direction:ltr;position:absolute;inset:0;pointer-events:none;z-index:19;overflow:hidden}.ui-open>.geco-bars button{display:none}.geco-bars i{position:absolute;left:0;right:0;height:11%;background:#000;transition:transform .5s ease}.geco-bars i:nth-of-type(1){top:0;transform:translateY(-101%)}.geco-bars i:nth-of-type(2){bottom:0;transform:translateY(101%)}.geco-bars[data-on] i{transform:none}.geco-bars button{--k:0;position:absolute;right:max(3%,env(safe-area-inset-right,0px));bottom:calc(5.5% - 1.2em);height:2.4em;padding:0 1.1em;border:0;border-radius:9em;font:700 max(13px,calc(15px*var(--g-u,1)))/1 var(--g-font,system-ui);color:#fff;background:linear-gradient(90deg,var(--g-accent,#fff),var(--g-accent,#fff)) no-repeat,rgba(255,255,255,.16);background-position:0 100%;background-size:calc(var(--k)*100%) 100%;visibility:hidden;opacity:0;transition:opacity .3s,visibility .3s;cursor:pointer}.geco-bars button::after{content:"";position:absolute;inset:-14px -20px}.geco-bars[data-hint] button{visibility:visible;opacity:1;pointer-events:auto}.geco-bars[data-go] button{color:var(--g-accent-ink,#111)}'
export const storyPlugin: Plugin = {
  name: 'story', order: -20,
  install(g) {
    g.filming = false; installPoints(g)
    const bars = document.createElement('div'); bars.className = 'geco-bars'; styles('geco-bars', CSS); bars.innerHTML = '<i></i><i></i><button type="button" tabindex="-1"></button>'
    g.root.append(bars); const label = bars.querySelector('button')!
    // The button stands for a finger that is held long enough, so that everybody's machine hears of it when playing online.
    let tapped = false; const lift = () => { if (tapped) { tapped = false; g.inputs.devices.seat(g.player).point.release(false) } }; label.addEventListener('click', () => { const p = g.players.find((x) => x.local && !x.bot); if (g.filming && p) { tapped = true; g.inputs.devices.seat(p).point.press(0.5, 0.5) } })
    g.cutscene = async (script, o = {}) => {
      if (typeof script !== 'function') fail('g.cutscene() needs a function.', "Example: await g.cutscene(async () => { await g.camera.shot([0, 5, 9], [4, 3, 6], boss, boss, 3); await g.say(boss, 'You!') }).")
      check(o, 'CutsceneOptions', 'g.cutscene'); if (o.once) { const seen: string[] = g.session.$films ??= []; if (seen.includes(o.once)) return; seen.push(o.once) }
      if (g.filming) { await script(); return }
      g.filming = true; if (g.challenge) g.hurry = 14 /* nobody watches a film against the clock */; else if (o.bars !== false) bars.dataset.on = '1'; g.emit('filming', true); const held = g.players.map((p) => { const c: any = p.entity, was = c?.steers; if (c) { c.steers = false; c.move?.({ x: 0, z: 0 }) } return [c, was] }), free = new Set<unknown>(); let press = 0
      const word = (k: Word) => g.ui?.shell.word(k) ?? k, hint = (on: boolean) => { if (on) bars.dataset.hint = '1'; else delete bars.dataset.hint }, lone = () => g.inputs.devices.kind(g.player) === 'touch'; tapped = false; label.style.setProperty('--k', '0'); label.textContent = word(lone() ? 'skip' : 'hold'); if (o.skip !== false && !g.challenge && lone()) hint(true)
      const stop = g.update((dt) => {
        if (o.skip === false || g.hurry > 1) return; let any = false
        // What somebody held already when it began, such as attack or sprint, counts once it was let go.
        for (const p of g.players) if (!p.input._now && !p.input.pointer.down) free.add(p); else if (free.has(p)) any = true
        press = any ? press + dt : 0
        hint(press > 0.05 || lone()); label.style.setProperty('--k', Math.min(1, press / 0.6).toFixed(2))
        if (press > 0.6) { label.textContent = '▶▶'; bars.dataset.go = '1'; g.hurry = 14; lift() }
      })
      try { await script() } catch (e) { report(e, 'cutscene') }
      stop(); lift(); g.hurry = 1; g.filming = false; delete bars.dataset.on; delete bars.dataset.hint; delete bars.dataset.go; for (const [c, was] of held) if (c) c.steers = was; g.camera.cut(); g.emit('filming', false)
    }
    g.shatter = (e, o = {}) => {
      check(o, 'ShatterOptions', 'g.shatter'); if (!e.alive) return; const ob = e._true(e.object), tall = (e as any).actor ? (e as any).height as number : 0 /* bodies are drawn in a pose and a detail of each machine's own */, box = tall ? new Box3().setFromCenterAndSize(e.pos.clone().setY(e.pos.y + tall / 2), new Vector3(tall * 0.45, tall, tall * 0.45)) : new Box3().setFromObject(ob), size = box.getSize(new Vector3()), n = Math.min(24, o.pieces ?? 10), vol = Math.max(1e-3, size.x * size.y * size.z), s = Math.cbrt(vol / n) * 0.72, cols: Color[] = []
      ob.traverse((x) => { const m = x as Mesh; if (!m.isMesh) return; const mat = m.material as any, c = m.geometry.attributes.color; if (c && mat.vertexColors) for (let i = 0; i < 5; i++) { const k = Math.floor(i / 5 * c.count); cols.push(new Color(c.getX(k), c.getY(k), c.getZ(k))) } else if (mat?.color) cols.push(swatch(m)) })
      const from = o.from ? new Vector3(o.from.x, o.from.y, o.from.z) : null, mid = box.getCenter(new Vector3()), force = o.force ?? 4; e.emit('shatter'); e.remove(); g.sfx?.(o.sfx ?? 'break_wood', { at: mid }); g.fx?.('dust', mid, { scale: Math.max(size.x, size.y, size.z) * 0.8 })
      for (let i = 0; i < n; i++) { const c = o.color ?? '#' + (cols[i % Math.max(1, cols.length)] ?? new Color('#a88a64')).getHexString(), p = new Vector3(g.range(box.min.x, box.max.x), g.range(box.min.y + s * 0.5, box.max.y), g.range(box.min.z, box.max.z)), v = p.clone().sub(from ?? mid).setY(0).normalize().multiplyScalar(force * g.range(0.5, 1.1)); if (from) v.add(mid.clone().sub(from).setY(0).normalize().multiplyScalar(force * 0.6)); v.y = force * g.range(0.4, 1)
        const d = g.box({ pos: [p.x, p.y, p.z], size: [s * g.range(0.5, 1.5), s * g.range(0.4, 1), s * g.range(0.5, 1.5)], mat: c, body: 'dynamic', mass: 1, rot: [g.range(0, 6), g.range(0, 6), 0], life: (o.seconds ?? 2.5) + g.range(0, 0.8), ghost: true, tag: 'debris', round: 0 }); d.vel.copy(v); d.body?.twist(g.range(-8, 8), g.range(-8, 8), g.range(-8, 8)); g.tween(d.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.3, { delay: Math.max(0, d.life - 0.32) }) }
    }
  },
  sceneStart(g) { pointsStart(g); g.on('win', () => pointsWon(g)) },
  sceneReady(g) { pointsReady(g) },
  tick(g, dt) { pointsTick(g, dt) },
  sceneEnd(g) { g.filming = false; g.hurry = 1; const b = g.root.querySelector('.geco-bars') as HTMLElement; for (const k of ['on', 'hint', 'go']) delete b.dataset[k] },
}
/** The colour a textured mesh mostly shows, read from its palette. */
const swatches = new Map<string, Color>()
function swatch(m: Mesh): Color {
  const mat = m.material as any, uv = m.geometry.attributes.uv, img = mat.map?.image; if (!img || !uv) return mat.color.clone(); const k = Math.floor(uv.count / 2), u = ((uv.getX(k) % 1) + 1) % 1, v = ((uv.getY(k) % 1) + 1) % 1, key = `${mat.map.uuid}${u.toFixed(2)}${v.toFixed(2)}`; let c = swatches.get(key)
  if (!c) { try { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d')!; x.drawImage(img, u * img.width, v * img.height, 1, 1, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; c = new Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, 'srgb') } catch { c = mat.color.clone() as Color } swatches.set(key, c) } return c!.clone().multiply(mat.color)
}
