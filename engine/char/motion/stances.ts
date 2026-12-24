// Poses by hand, worked out live for each body, alone or over a clip for the parts they name: what nobody recorded. Grown from
// char/poses.ts. Package 2 brings the tool, whoever writes a move its stances.
import type { Cue } from './cue'
import type { BodyPose } from './pose'

type Three = readonly [number, number, number]
/** Turns are forward, to his left, to his right side, against the resting body; hands and feet are places in metres, or for hands shares of a stretched arm from the shoulder. */
export interface Posture { hips?: Three; body?: Three; chest?: Three; head?: Three; handL?: Three; handR?: Three; footL?: Three; footR?: Three; /** Where elbows and knees point. */ elbowL?: Three; elbowR?: Three; kneeL?: Three; kneeR?: Three }
export const STANCES: Record<string, (size: BodyPose['size'], c: Cue, u: number) => Posture> = {}
