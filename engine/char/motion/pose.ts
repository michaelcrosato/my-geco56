// One person's pose on flat arrays: 22 bones, turns in the parent, then turns and places in the space of the model. Everything is worked
// out here and written into the three.js bones once a frame. Package 2.
import type { LimbName, V3 } from './move'

/** Parts that show one source each. The hips belong to the legs. */
export type Region = 'legs' | 'trunk' | 'armL' | 'armR' | 'head'
export interface BodyPose {
  readonly n: 22
  /** Turns in the parent, 4 numbers for each bone, and where the hips are. */ q: Float32Array; hip: V3
  /** Turns (4) and places (3) of each bone in the space of the model. */ G: Float32Array; P: Float32Array
  /** That space in the world as it is drawn, 16 numbers. */ at: Float32Array
  /** Metres, from the model: each limb, height of hips and shoulders, half the width of the shoulders. */ readonly size: Record<LimbName | 'hip' | 'shoulder' | 'wide', number>
}
