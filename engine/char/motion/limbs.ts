// Four limbs that hold: a foot on the ground, a hand on a ledge, a rung, a wall or a door are the same. A limb is on a place in the space of
// a thing until its move lets go or it runs out, and the body helps before it stretches. Package 3.
import { Matrix4, type Vector3 } from 'three'
import type { Cue } from './cue'
import type { Care } from './halves'
import type { Grip, LimbName } from './move'
import type { BodyPose } from './pose'

const _m = new Matrix4()
/** Where a grip is in the world as it is drawn on this frame. For rules: gripPlace in knobs.ts. */
export function gripDrawn(g: Grip, out: Vector3): Vector3 {
  out.set(g.at.x, g.at.y, g.at.z); const h = g.host; if (!h) return out; if ('matrix' in h) return out.applyMatrix4(_m.fromArray(h.matrix(true)))
  h._ob.updateWorldMatrix(true, false); return out.divide(h.scale).applyMatrix4(h._ob.matrixWorld)
}
export class Limb {
  held = false; grip: Grip | null = null
  constructor(readonly name: LimbName) {}
  hold(_g: Grip, _seconds: number) {}
  drop(_seconds?: number) {}
}
export class Limbs {
  readonly all: Record<LimbName, Limb> = { handL: new Limb('handL'), handR: new Limb('handR'), footL: new Limb('footL'), footR: new Limb('footR') }
  /** Lowers the hips once for all four, then heel, reach, wrist. */ solve(_pose: BodyPose, _now: Cue, _dt: number, _care: Care) {}
  clear() {}
}
