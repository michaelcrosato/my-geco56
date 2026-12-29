// What is seen of a gift on whoever has it: wings that beat, a bubble, a magnet over his head, springs under his feet, two coins that go round him. Looks only.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../../game'
import { damp } from '../../core/math'
import type { Effect } from '../../fx/effects'
import type { Maker, Sculpture } from '../../render/sculpt'
import { AIR } from './rules'
import type { RunnerState } from './run'

const PI = Math.PI
/** One feathered wing, drawn for his left side as large as somebody one metre tall needs it, its joint at 0. */
const wing = (m: Maker) => {
  const arm = (t: number): [number, number] => [0.62 * t, 0.2 * Math.sin(t * 2.2) + 0.05 * t], feather = (t: number, long: number, wide: number, turn: number, z: number) => { const [x, y] = arm(t); m.plate([[0, 0.03], [wide * 0.5, -long * 0.25], [wide * 0.46, -long * 0.82], [0, -long], [-wide * 0.46, -long * 0.82], [-wide * 0.5, -long * 0.25]], 0.014, 0.004).turn(0, 0, turn).at(x, y, z) }
  m.paint('#ffffff', 'cloth'); for (let i = 0; i < 8; i++) { const t = 0.14 + i * 0.122; feather(t, 0.24 + 0.32 * t, 0.115, 0.1 + 0.95 * t * t, -0.012 - i * 0.002) } m.paint('#dfeaff', 'cloth'); for (let i = 0; i < 7; i++) { const t = 0.1 + i * 0.135; feather(t, 0.16 + 0.13 * t, 0.1, 0.05 + 0.8 * t * t, 0.012) }
  m.paint('#ffffff', 'cloth'); m.tube(Array.from({ length: 7 }, (_, i) => { const [x, y] = arm(i / 6); return [x, y, 0] as [number, number, number] }), (t) => 0.034 * (1 - 0.6 * t), 8)
}
export const horseshoe = (m: Maker) => { m.paint('#e0342f', 'gloss'); m.tube(Array.from({ length: 9 }, (_, i) => { const a = PI * i / 8; return [Math.cos(a) * 0.23, Math.sin(a) * 0.23 + 0.04, 0] as [number, number, number] }), 0.095, 12); m.both(() => { m.cylinder(0.095, 0.16, { sides: 12, bevel: 0 }).at(0.23, -0.03, 0); m.paint('#f2f4f6', 'metal'); m.cylinder(0.1, 0.13, { sides: 12 }).at(0.23, -0.17, 0); m.paint('#e0342f', 'gloss') }) }
const spring = (m: Maker) => { m.paint('#f2f6f4', 'metal'); m.tube(Array.from({ length: 34 }, (_, i) => { const a = i / 33 * PI * 6; return [Math.cos(a) * 0.1, i / 33 * 0.26, Math.sin(a) * 0.1] as [number, number, number] }), 0.02, 6); m.paint('#3fe07a', 'neon'); m.cylinder(0.13, 0.035, { sides: 16 }).at(0, -0.01, 0) }
/** What each gift needs, by the name of the gift; coin comes from the run. */
export const WORN: Record<string, (coin: (m: Maker) => void) => ((m: Maker) => void)[]> = { wings: () => [wing], magnet: () => [horseshoe], boots: () => [spring], double: (coin) => [coin] }
const _m = new Matrix4(), _r = new Matrix4(), _q = new Quaternion(), _p = new Vector3(), _s = new Vector3(), Y = new Vector3(0, 1, 0)

export class Worn {
  private readonly there = new Map<string, { parts: Object3D[]; k: number }>(); private bubble?: Effect; private readonly was = new Vector3(); private t = 0; private wait = 0
  constructor(readonly g: Game, readonly w: RunnerState, readonly root: Object3D, readonly models: ReadonlyMap<string, Sculpture>) {}
  frame(dt: number) {
    const { g, w, there, root, models } = this, { who, legs } = w, h = w.height, alive = w.alive && who.visible; this.t += dt; const { t } = this
    for (const kind in WORN) { const has = alive && !!who.power(kind) && models.has(`worn/${kind}`); let x = there.get(kind); if (has && !x) { x = { parts: [0, 1].map(() => { const o = models.get(`worn/${kind}`)!.copy(); o.matrixAutoUpdate = false; root.add(o); return o }), k: 0 }; there.set(kind, x) } if (!x) continue; x.k = damp(x.k, +has, has ? 11 : 16, dt); if (!has && x.k < 0.04) { for (const o of x.parts) o.removeFromParent(); there.delete(kind) } }
    const has = alive && !!who.power('shield'); if (has && !this.bubble) this.bubble = g.fx('shield', who, { on: who, scale: Math.max(0.5, h / 1.72), sfx: false }); else if (!has && this.bubble) { this.bubble.stop(); this.bubble = undefined } if (!there.size && !w.going.trails) return
    // Where he is drawn and which way he looks there; what hangs on him leans as he does.
    const at = who.drawnAt, yaw = _q.setFromAxisAngle(Y, w.going.yaw), flat = w.going.soars || w.going.how === 'wings' ? 0.75 : 0
    for (const [kind, { parts, k }] of there) parts.forEach((o, i) => {
      const d = i ? -1 : 1; _m.compose(at, yaw, _s.set(h, h, h)); if (kind === 'wings') {
        // Both beat together, down quickly and up slowly, and lie back while he glides.
        const beat = Math.sin(t * 11 + 0.5 * Math.sin(t * 11)); _m.multiply(_r.makeTranslation(0, flat ? 0.62 : 0.6, flat ? 0.02 : -0.13)); if (flat) _m.multiply(_r.makeRotationX(flat)); _m.multiply(_r.makeTranslation(0.06 * d, 0, -0.06)).multiply(_r.makeRotationY(0.35 * d)).multiply(_r.makeRotationZ((0.32 + 0.62 * beat) * d)).multiply(_r.makeScale(d * k, k, k))
      } else if (kind === 'magnet') { if (i) { o.visible = false; return } _m.multiply(_r.makeTranslation(0, 1.32 + 0.03 * Math.sin(t * 5), 0.1)).multiply(_r.makeRotationX(1.15 + 0.12 * Math.sin(t * 9))).multiply(_r.makeScale(0.95 * k, -0.95 * k, 0.95 * k)) } else if (kind === 'boots') {
        // They are pressed together where he stands and long in the air.
        const far = legs.mode === AIR ? 1.5 : 0.75 + 0.35 * Math.abs(Math.sin(t * 12 + i * PI / 2)); _m.multiply(_r.makeTranslation(0.13 * d, 0.02 - 0.2 * far, 0)).multiply(_r.makeScale(0.75 * k, 0.75 * far * k, 0.75 * k))
      } else { const a = t * 4.2 + i * PI; _m.multiply(_r.makeTranslation(Math.sin(a) * 0.52, 0.62 + 0.1 * Math.sin(a * 2), Math.cos(a) * 0.52)).multiply(_r.makeRotationY(t * 6)).multiply(_r.makeScale(0.62 * k, 0.62 * k, 0.62 * k)) }
      o.matrix.copy(_m); o.matrixWorldNeedsUpdate = true
    })
    // Sparks where a rail is ground, dust or snow where he slides.
    const { trails } = w.going; if (!trails) { this.was.copy(at); return } if ((this.wait -= dt) > 0) return; this.wait = trails === 'sparks' ? 0.045 : 0.07; _p.copy(at).addScaledVector(w.going.vel, -0.012); g.fx(trails, _p, { scale: trails === 'sparks' ? 0.42 : 0.55, amount: trails === 'sparks' ? 0.3 : 0.6, dir: _s.copy(w.going.vel).multiplyScalar(-1).normalize().add(Y).normalize(), sfx: false, light: false })
  }
  dispose() { for (const { parts } of this.there.values()) for (const o of parts) o.removeFromParent(); this.there.clear(); this.bubble?.stop() }
}
