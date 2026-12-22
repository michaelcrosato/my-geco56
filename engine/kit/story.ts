// Cutscenes, rounds and breakable things.
import { Box3, Color, Mesh, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, report } from '../core/errors'
import type { Tint } from '../core/math'

export interface ShatterOptions {
  /** About how many pieces. Default 10. */ pieces?: number
  /** How hard they fly apart, in metres per second. Default 4. */ force?: number
  /** Where the blow came from. */ from?: { x: number; y: number; z: number }
  /** Colour of the pieces. Default the thing's own. */ color?: Tint
  /** Seconds the pieces lie around. Default 2.5. */ seconds?: number
  /** Sound name. Default 'break_wood'. */ sfx?: string
}
declare module '../game' {
  interface Game {
    /** Plays a scripted scene: black bars, no controls, no HUD. The player can skip it by holding a button. Use camera.shot, g.say and g.wait inside: await g.cutscene(async () => { … }). */
    cutscene(script: () => Promise<void> | void, o?: { skip?: boolean; bars?: boolean }): Promise<void>
    /** True while a cutscene plays. */ filming: boolean
    /** Breaks a thing into tumbling pieces and removes it. */
    shatter(e: Entity, o?: ShatterOptions): void
  }
}
export const storyPlugin: Plugin = {
  name: 'story', order: -20,
  install(g) {
    g.filming = false
    const bars = document.createElement('div'); bars.className = 'g-bars'; bars.innerHTML = '<style>.g-bars{position:absolute;inset:0;pointer-events:none;z-index:25;overflow:hidden}.g-bars i{position:absolute;left:0;right:0;height:11%;background:#000;transition:transform .5s ease}.g-bars i:nth-of-type(1){top:0;transform:translateY(-101%)}.g-bars i:nth-of-type(2){bottom:0;transform:translateY(101%)}.g-bars[data-on] i{transform:none}.g-bars b{position:absolute;right:3%;bottom:3.2%;font:600 calc(15px*var(--g-u,1)) var(--g-font,system-ui);color:#fff;opacity:0;transition:opacity .3s}.g-bars[data-hint] b{opacity:.85}</style><i></i><i></i><b></b>'
    g.root.append(bars)
    g.cutscene = async (script, o = {}) => {
      if (typeof script !== 'function') fail('g.cutscene() needs a function.', "Example: await g.cutscene(async () => { await g.camera.shot([0, 5, 9], [4, 3, 6], boss, boss, 3); await g.say(boss, 'You!') }).")
      if (g.filming) { await script(); return }
      g.filming = true; if (o.bars !== false) bars.dataset.on = '1'; g.emit('filming', true); const held = g.players.map((p) => { const c: any = p.entity, was = c?.steers; if (c) { c.steers = false; c.move?.({ x: 0, z: 0 }) } return [c, was] }); let press = 0, ended = false
      const stop = g.update((dt) => { if (o.skip === false) return; const any = g.players.some((p) => p.input._now || p.input.pointer.down); press = any ? press + dt : 0; if (press > 0.05) { bars.dataset.hint = '1'; bars.querySelector('b')!.textContent = 'Hold to skip' } if (press > 0.6) { bars.querySelector('b')!.textContent = '▶▶'; g.hurry = 14 } })
      try { await script() } catch (e) { report(e, 'cutscene') }
      ended = true; stop(); g.hurry = 1; g.filming = false; delete bars.dataset.on; delete bars.dataset.hint; for (const [c, was] of held) if (c) c.steers = was; g.camera.cut(); g.emit('filming', false); void ended
    }
    g.shatter = (e, o = {}) => {
      check(o, 'ShatterOptions', 'g.shatter'); if (!e.alive) return; const ob = e.object, box = new Box3().setFromObject(ob), size = box.getSize(new Vector3()), n = Math.min(24, o.pieces ?? 10), vol = Math.max(1e-3, size.x * size.y * size.z), s = Math.cbrt(vol / n) * 0.72, cols: Color[] = []
      ob.traverse((x) => { const m = x as Mesh; if (!m.isMesh) return; const mat = m.material as any, c = m.geometry.attributes.color; if (c && mat.vertexColors) for (let i = 0; i < 5; i++) { const k = Math.floor(i / 5 * c.count); cols.push(new Color(c.getX(k), c.getY(k), c.getZ(k))) } else if (mat?.color) cols.push(swatch(m)) })
      const from = o.from ? new Vector3(o.from.x, o.from.y, o.from.z) : null, mid = box.getCenter(new Vector3()), force = o.force ?? 4; e.emit('shatter'); e.remove(); g.sfx?.(o.sfx ?? 'break_wood', { at: mid }); g.fx?.('dust', mid, { scale: Math.max(size.x, size.y, size.z) * 0.8 })
      for (let i = 0; i < n; i++) { const c = o.color ?? '#' + (cols[i % Math.max(1, cols.length)] ?? new Color('#a88a64')).getHexString(), p = new Vector3(g.range(box.min.x, box.max.x), g.range(box.min.y + s * 0.5, box.max.y), g.range(box.min.z, box.max.z)), v = p.clone().sub(from ?? mid).setY(0).normalize().multiplyScalar(force * g.range(0.5, 1.1)); if (from) v.add(mid.clone().sub(from).setY(0).normalize().multiplyScalar(force * 0.6)); v.y = force * g.range(0.4, 1)
        const d = g.box({ pos: [p.x, p.y, p.z], size: [s * g.range(0.5, 1.5), s * g.range(0.4, 1), s * g.range(0.5, 1.5)], mat: c, body: 'dynamic', mass: 1, rot: [g.range(0, 6), g.range(0, 6), 0], life: (o.seconds ?? 2.5) + g.range(0, 0.8), ghost: true, tag: 'debris', round: 0 }); d.vel.copy(v); d.body?.twist(g.range(-8, 8), g.range(-8, 8), g.range(-8, 8)); g.tween(d.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.3, { delay: Math.max(0, d.life - 0.32) }) }
    }
  },
  sceneEnd(g) { g.filming = false; g.hurry = 1; const b = g.root.querySelector('.g-bars') as HTMLElement; delete b.dataset.on; delete b.dataset.hint },
}
/** The colour a textured mesh mostly shows, read from its palette. */
const swatches = new Map<string, Color>()
function swatch(m: Mesh): Color {
  const mat = m.material as any, uv = m.geometry.attributes.uv, img = mat.map?.image; if (!img || !uv) return mat.color.clone(); const k = Math.floor(uv.count / 2), u = ((uv.getX(k) % 1) + 1) % 1, v = ((uv.getY(k) % 1) + 1) % 1, key = `${mat.map.uuid}${u.toFixed(2)}${v.toFixed(2)}`; let c = swatches.get(key)
  if (!c) { try { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d')!; x.drawImage(img, u * img.width, v * img.height, 1, 1, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; c = new Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, 'srgb') } catch { c = mat.color.clone() as Color } swatches.set(key, c) } return c!.clone().multiply(mat.color)
}
