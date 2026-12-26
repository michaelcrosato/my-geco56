// Where places on things are as they are drawn: on the part that has moved since the thing was made, on a wheel that turns under two hands.
// What a place is stands in knobs.ts, for the rules as well.
import { Matrix4, Vector3, type Object3D } from 'three'
import { wrapAngle } from '../../core/math'
import { PartKnob, RimKnob, TwistKnob } from './knobs'
import { gripDrawn, wayDrawn } from './limbs'
import type { Knob } from './move'

const _m = new Matrix4(), _s = new Vector3(), _a = new Vector3(), _b = new Vector3()
/** The part that a knob is on, once it stands by itself in the scene; until something moves it a batch may draw it. */
const parts = new WeakMap<PartKnob, Object3D>()
export function partOf(k: PartKnob): Object3D | undefined {
  if (!k.name) return undefined; let ob = parts.get(k); for (let o = ob; o; o = o.parent!) if (o === k.e._ob) return ob
  ob = k.e._ob.getObjectByName(k.name); if (ob) parts.set(k, ob); return ob
}
function part(k: PartKnob, to: Matrix4): Matrix4 {
  const ob = partOf(k); if (ob) { ob.updateWorldMatrix(true, false); return to.copy(ob.matrixWorld) }
  const { _ob } = k.e; _ob.updateWorldMatrix(true, false); _s.setFromMatrixScale(_ob.matrixWorld); return to.copy(_ob.matrixWorld).scale(_s.set(1 / _s.x, 1 / _s.y, 1 / _s.z)).multiply(k.rest)
}
/** Where a hand holds a wheel, in radians on it; on its way back over the rim: from where, how far, and when that was. */
interface Rim { on: number; from: number; t: number; last: number; readonly m: Matrix4 }
const rims = new WeakMap<RimKnob, Rim>()
/** Radians that a hand goes along with a wheel, how far beyond its best place it takes hold anew, and seconds that takes. */ const FAR = 0.75, BEYOND = 0.55, BACK = 0.18
function rim(k: RimKnob): number[] {
  const at = part(k, _m), spin = k.spin(at), { clock, alpha } = k.e.g, now = (clock.tick + alpha) / 60; let r = rims.get(k); if (!r) rims.set(k, r = { on: k.home - spin, from: 0, t: 1, last: now, m: new Matrix4() })
  const dt = Math.min(0.1, Math.max(0, now - r.last)), off = wrapAngle(r.on + spin - k.home), mate = k.mate && rims.get(k.mate); r.last = now; if (r.t >= 1 && Math.abs(off) > FAR && !(mate && mate.t < 1)) { r.t = 0; r.from = off }
  if (r.t >= 1) return k.rim(at, k.home + off, 0, r.m); r.t = Math.min(1, r.t + dt / BACK); const u = r.t * r.t * (3 - 2 * r.t), a = k.home + r.from * (1 - u) - Math.sign(r.from) * BEYOND * u; r.on = a - spin; return k.rim(at, a, 0.24 * u * (1 - u), r.m)
}
const own = new WeakMap<PartKnob, Matrix4>()
/** From the space of a knob to the world as it is drawn on this frame. */
export function knobDrawn(k: Knob): ArrayLike<number> {
  if (k instanceof RimKnob) return rim(k); if (k instanceof TwistKnob) return k.at(gripDrawn(k.on, _a), wayDrawn(k.on, k.on.out, _b)); if (!(k instanceof PartKnob)) return k.matrix(true)
  let m = own.get(k); if (!m) own.set(k, m = new Matrix4()); return part(k, m).elements
}
