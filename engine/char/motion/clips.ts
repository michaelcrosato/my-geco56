// Clips as tables of whole numbers, unpacked while loading: 22 bones at 30 pictures a second, mirrored ones made with them, and names
// turned into clips once (opts.moves, fallbacks). Written in package 1; until then there are none.
import type { Rig } from '../anim'

/** A clip unpacked. */
export interface Table {
  name: string; dur: number; frames: number; loop: boolean
  /** Turns, 4 numbers for each bone and picture, and places of the hips, 3 for each picture. */ q: Int16Array; hip: Int16Array; fingers?: Int16Array
  /** Left and right foot: down and up again, in shares of the round. */ feet?: [number, number, number, number]
  /** What a planted foot asks for, m/s. */ speed: number; /** Second at which it strikes. */ hit?: number
}
export interface Tables { get(clip: string, mirrored?: boolean): Table | null; /** Unpacks them now, not in play. */ ready(clips: string[]): void }
const NONE: Tables = { get: () => null, ready() {} }
/** The clips of a skeleton family. */
export const tablesOf = (_rig: Rig): Tables => NONE
