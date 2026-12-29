// How he carries himself in a mood: whoever follows him sees his back, and no face. A sad one hangs his shoulders and his head and hardly swings
// his arms, a merry one walks chest up and with a spring in his step, a stern one stiff and broad. It goes by the face that he keeps
// (hero.feel('sad', 0)), is there within a third of a second, and lies over whatever he stands or goes in. The faster he is, the less there is of it.
import { Quaternion, Vector3 } from 'three'
import { clamp, damp } from '../../core/math'
import type { Character } from '../character'
import type { Cue } from './cue'
import { MOODS, type Mood } from './idle'
import { B, turn } from './limbs'
import type { BodyPose } from './pose'

/** Radians that his chest goes ahead, his head on top of that, and his shoulders ahead and down; how far his arms swing, 1 as always, and stand out from him; heights of the hips by which those are lower, and bounce as he goes; and how far he rocks from side to side, with every step, or to a tune while he stands. */
const HOW: Partial<Record<Mood, readonly number[]>> = {
  sad: [0.2, 0.36, 0.24, 0.35, -0.03, 0.03, 0, 0.025], merry: [-0.12, -0.1, -0.14, 1.45, 0.1, -0.004, 0.042, 0.075], stern: [-0.06, 0.1, -0.08, 0.7, 0.19, 0, 0, 0.045],
  afraid: [0.14, -0.06, 0.18, 0.45, -0.03, 0.04, 0, 0], tired: [0.14, 0.24, 0.2, 0.6, 0, 0.026, 0, 0.03], hurt: [0.1, 0.08, 0.1, 0.7, 0, 0.012, 0, 0],
}
const CALM = [0, 0, 0, 1, 0, 0, 0, 0], TAU = Math.PI * 2
export class Bearing {
  private readonly now = Float64Array.from(CALM); private t = 0
  constructor(private readonly who: Character) {}
  /** Lays it over a pose, before feet and hands go to their places. arms: those that have nothing else to do, 1 the left one, 2 the right one. on: false if a move or a clip has all of him. */
  lay(p: BodyPose, q: Cue, speed: number, arms: number, on: boolean, dt: number) {
    const mood = MOODS[this.who.mood.lasting], to = on && mood && HOW[mood] || CALM, { now } = this; let any = 0; this.t += dt
    for (let i = 0; i < now.length; i++) { now[i] = damp(now[i], to[i], 9, dt); any = Math.max(any, Math.abs(now[i] - CALM[i])) } if (any < 1e-3) return
    const { P } = p, much = clamp(1.25 - speed / 11, 0.45, 1), h = p.size.hip, [chest, head, shoulders, swing, out, low, spring, rocks] = now, go = clamp(speed / 1.4), side = -rocks * much * (go * Math.sin(TAU * q.phase) /* over the foot he stands on */ + (mood === 'merry' ? (1 - go) * Math.sin(this.t * 3.7) : 0)), lift = (spring * -Math.cos(2 * TAU * q.phase) * go - low) * much * h
    for (let i = 0; i <= B.thighL; i++) P[i * 3 + 1] += lift; P[B.thighR * 3 + 1] += lift
    for (let i = B.spine; i <= B.chest; i++) turn(p, i, B.handR, _q.setFromAxisAngle(X, chest * much / 3).multiply(_r.setFromAxisAngle(Z, side / 3)), _o.fromArray(P, i * 3))
    turn(p, B.neck, B.head, _q.setFromAxisAngle(X, 0.45 * head * much), _o.fromArray(P, B.neck * 3)); turn(p, B.head, B.head, _q.setFromAxisAngle(X, 0.55 * head * much).multiply(_r.setFromAxisAngle(Z, (1 - 1.7 * go) * side)), _o.fromArray(P, B.head * 3))
    for (let left = 1; left > -2; left -= 2) {
      const s = left > 0 ? B.shoulderL : B.shoulderR, a = left > 0 ? B.armL : B.armR, H = (a + 2) * 3, A = a * 3
      turn(p, s, a + 2, _q.setFromAxisAngle(Y, -left * 0.8 * shoulders * much).multiply(_r.setFromAxisAngle(Z, -left * 0.45 * shoulders * much)), _o.fromArray(P, s * 3))
      // The arm hangs more, or swings further: seen from his side.
      const fore = Math.atan2(P[H + 2] - P[A + 2], P[A + 1] - P[H + 1]); if (arms & (left > 0 ? 1 : 2) && Math.abs(fore) < 1.9) turn(p, a, a + 2, _q.setFromAxisAngle(X, (1 - swing) * clamp(fore, -1, 1) * much).multiply(_r.setFromAxisAngle(Z, left * out * much)), _o.fromArray(P, A))
    }
  }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), _q = new Quaternion(), _r = new Quaternion(), _o = new Vector3()
