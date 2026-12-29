// Where places on things are as they are drawn: on the part that has moved since the thing was made, on a wheel that turns under two hands.
// What a place is stands in knobs.ts, for the rules as well.
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { clamp, damp, wrapAngle } from '../../core/math'
import type { Character } from '../character'
import { PartKnob, RimKnob, TwistKnob } from './knobs'
import { gripDrawn, wayDrawn } from './limbs'
import type { Knob } from './move'
import { axes, Flesh, Meet } from './pairs'
import { B } from './pose'
import type { Poser } from './poser'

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
/** A hand on a wheel. Angle on the wheel while attached, then progress
 * through the return arc and the measured wheel speed at takeoff. */
interface Rim {
  on: number; from: number; t: number; last: number
  spin: number; rate: number; take: number
  readonly m: Matrix4
}
const rims = new WeakMap<RimKnob, Rim>()
// Radians either side of the natural grip, and seconds to pass the other hand.
const FAR = 0.67, BEYOND = 0.62, BACK = 0.14, START = 0.32
function rim(k: RimKnob): number[] {
  const at = part(k, _m), spin = k.spin(at), { clock, alpha } = k.e.g, now = (clock.tick + alpha) / 60
  let r = rims.get(k)
  if (!r) {
    r = { on: k.home - spin + Math.sign(k.home) * START, from: 0, t: 1, last: now, spin, rate: 0, take: 0, m: new Matrix4() }
    rims.set(k, r)
  }
  const dt = clamp(now - r.last, 0, 0.1), off = wrapAngle(r.on + spin - k.home)
  if (dt > 1e-5) {
    r.rate = damp(r.rate, clamp(wrapAngle(spin - r.spin) / dt, -14, 14), 70, dt)
    r.spin = spin
  }
  r.last = now
  if (r.t >= 1) {
    // Stagger the first exchange before both wrists run out of room.
    // Keep this hand fast while its mate is off the rim.
    const limit = !r.from && off * k.home > 0 ? START + 0.12 : FAR
    const mate = k.mate && rims.get(k.mate)
    if (Math.abs(off) <= limit || mate && mate.t < 1) return k.rim(at, k.home + off, 0, r.m)
    r.t = 0; r.from = off; r.take = r.rate
  } else r.t = Math.min(1, r.t + dt / BACK)
  // Carry some wheel velocity into both ends of the arc. At lift-off the
  // palm is still exactly on the rim, even on a slow display.
  const t = r.t, u = t * t * (3 - 2 * t)
  const follow = 0.35 * BACK * t * (1 - t) * ((1 - t) * r.take - t * r.rate)
  const angle = k.home + r.from * (1 - u) - Math.sign(r.from) * BEYOND * u + follow
  r.on = angle - spin
  return k.rim(at, angle, 0.24 * u * (1 - u), r.m)
}
const _c = new Vector3(), _q = new Quaternion(), _f = new Matrix4()
/** On somebody's skin, as he is drawn. Whoever is drawn after those who have their hands on him is where he is now in the pose that he had last. */
function flesh(k: Flesh): ArrayLike<number> {
  const c = k.e as Character, look = c._look as Poser | undefined, p = look?.pose, i = B[k.bone]; if (!p) return k.matrix(true)
  c.pivot.updateWorldMatrix(true, false); const m = c.pivot.matrixWorld; look.body.skin(i, k.way, k.along, _a); _q.fromArray(p.G, i * 4); _a.applyQuaternion(_q).add(_b.fromArray(p.P, i * 3)).applyMatrix4(m)
  return axes(_a, _b.set(k.way.x, k.way.y, k.way.z).applyQuaternion(_q).transformDirection(m), _c.fromArray(look.body.off, i * 3 + 3).applyQuaternion(_q).transformDirection(m), _f)
}
const own = new WeakMap<PartKnob, Matrix4>()
/** From the space of a knob to the world as it is drawn on this frame. */
export function knobDrawn(k: Knob): ArrayLike<number> {
  if (k instanceof RimKnob) return rim(k); if (k instanceof TwistKnob) return k.at(gripDrawn(k.on, _a), wayDrawn(k.on, k.on.out, _b)); if (k instanceof Meet) return k.at(_a.lerpVectors(k.was, k.now, k.e.g.alpha)); if (k instanceof Flesh) return flesh(k); if (!(k instanceof PartKnob)) return k.matrix(true)
  let m = own.get(k); if (!m) own.set(k, m = new Matrix4()); return part(k, m).elements
}
