// The poser: the order in which a frame makes a pose, and how much care it takes for whom. Sources of legs, trunk, arms and head; joins;
// springs; hips, feet and hands; clearance; then the bones, once. Written in package 2; until then whoever is given to it keeps the pose of his model.
import type { Object3D, Vector3 } from 'three'
import type { Rig } from '../anim'
import type { Character } from '../character'
import type { Cue } from './cue'
import type { Care, Look } from './halves'
import type { LimbName } from './move'

/** For tests and for the skeleton view, about the last frame. Metres and seconds. */
export interface Seen {
  /** Way a foot that is down has slid since it came down, and how deep a sole is under the floor. */ slip: number; under: number
  /** What a hand lacks to its hold. */ short: number
  held: Record<LimbName, boolean>
  /** Furthest a joint went on this frame beyond what its source did. */ leap: number
  /** From the last press to a joint having moved a centimetre. */ answer: number
}
/** Who is drawn with how much care: far is the way to the camera in body heights, weak a device that has to save. */
export const careFor = (c: Character, far: number, weak: boolean): Care => {
  const care = c.player ? 0 : far < 9 ? 0 : far < 20 ? 1 : far < 35 ? 2 : 3; return Math.min(3, care + (weak && !c.player ? 1 : 0)) as Care
}
export class Poser implements Look {
  readonly seen: Seen = { slip: 0, under: 0, short: 0, held: { handL: false, handR: false, footL: false, footR: false }, leap: 0, answer: 0 }
  /** For the renderer: 3 × 4 numbers for each bone, ready to send. */ readonly matrices = new Float32Array(0)
  constructor(readonly c: Character) {}
  /** They stay ordinary three.js objects for all who read them. */ get bones(): readonly Object3D[] { return this.c.anim.bones }
  get rig(): Rig { return this.c.rig }
  begin() {}
  frame(_before: Cue, _now: Cue, _alpha: number, _dt: number, _care: Care) {}
  snap() {}
  plain(_now: Cue, _bone: string, out: Vector3) { return out.copy(this.c.pos) }
}
