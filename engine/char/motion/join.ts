// Motion carried over a leap: when what drives a part of the body changes, the difference of place and speed to what was shown is kept and
// dies away while only the new move runs. Package 2.
import type { BodyPose, Region } from './pose'

export class Join {
  /** What drives these parts has leapt. seconds: until the difference is gone, else .2 for each metre the furthest joint has to go. */ cut(_parts: readonly Region[], _seconds?: number) {}
  apply(_pose: BodyPose, _dt: number) {}
  clear() {}
}
