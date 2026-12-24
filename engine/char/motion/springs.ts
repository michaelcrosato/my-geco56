// Six springs that all knocks share: landing, starts and stops, blows, wind. With lean, breath and gaze they lie over the clips and under
// the limbs. Package 3.
import type { Cue } from './cue'
import type { Care } from './halves'
import type { V3 } from './move'
import type { BodyPose } from './pose'

/** Radians ahead, aside and round, metres down, share of a tuck, share of arms out. */
export interface Six { bend: number; aside: number; twist: number; down: number; tuck: number; arms: number }
export class Springs {
  readonly six: Six = { bend: 0, aside: 0, twist: 0, down: 0, tuck: 0, arms: 0 }
  push(_kind: string, _power: number, _from: V3) {}
  /** Before the limbs. */ apply(_pose: BodyPose, _now: Cue, _dt: number, _care: Care) {}
  clear() {}
}
