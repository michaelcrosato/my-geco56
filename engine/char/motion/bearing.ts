// How he carries himself in a mood: whoever follows him sees his back, and no face. A sad one hangs his shoulders and his head and hardly swings
// his arms, a merry one walks chest up and with a spring in his step, a stern one stiff and broad. It goes by the face that he keeps
// (hero.feel('sad', 0)), is there within a third of a second, and lies over whatever he stands or goes in. The faster he is, the less there is of it.
import { Quaternion, Vector3 } from 'three'
import { clamp, damp } from '../../core/math'
import type { Character } from '../character'
import type { Cue } from './cue'
import { MOODS, type Mood } from './idle'
import { B, turn } from './limbs'
import type { Ail } from './ills'
import { reach, type Pose } from './pose'

/** Radians that his chest goes ahead, his head on top of that, and his shoulders ahead and down; how far his arms swing, 1 as always, and stand out from him; heights of the hips by which those are lower, and bounce as he goes; and how far he rocks from side to side, with every step, or to a tune while he stands. */
const HOW: Partial<Record<Mood, readonly number[]>> = {
  sad: [0.2, 0.36, 0.24, 0.35, -0.03, 0.03, 0, 0.025], merry: [-0.12, -0.1, -0.14, 1.45, 0.1, -0.004, 0.042, 0.075], stern: [-0.06, 0.1, -0.08, 0.7, 0.19, 0, 0, 0.045],
  afraid: [0.14, -0.06, 0.18, 0.45, -0.03, 0.04, 0, 0], tired: [0.14, 0.24, 0.2, 0.6, 0, 0.026, 0, 0.03], hurt: [0.1, 0.08, 0.1, 0.7, 0, 0.012, 0, 0],
}
/** What a grown person on his back, in his arms or over his shoulder makes of him: he bends under the one and leans back from the other, gives at the knees, and goes over to the foot that he stands on. */
const BEARS: Record<string, readonly number[]> = { back: [0.36, -0.22, 0.12, 1, 0, 0.05, 0.018, 0.075], arms: [-0.24, 0.2, -0.02, 1, 0, 0.045, 0.016, 0.07], shoulder: [0.17, -0.12, 0.1, 0.8, 0.06, 0.05, 0.018, 0.075] }
/** Seconds from one heave to the next as he stands with somebody heavy, how long it takes, and how many heights of his hips he goes down and up for it. */ const HEAVES = [4.6, 0.55, 0.035]
/** What ails him, in the same words; then how many radians he sways about his feet and how fast, how he shivers, and where his free hands go: to his belly, or round himself. */
const AILS: Record<Ail, { by: readonly number[]; sway?: number; pace?: number; cold?: number; hands?: 'belly' | 'arms' }> = {
  drunk: { by: [0.02, 0.26, 0.08, 0.9, 0.3, 0.035, 0, 0.04], sway: 0.27, pace: 1.35 }, dizzy: { by: [0.1, 0.12, 0.08, 0.5, 0.36, 0.045, 0, 0], sway: 0.2, pace: 2.6 }, poison: { by: [0.4, 0.06, 0.22, 0.4, 0, 0.06, 0, 0.02], sway: 0.04, pace: 1.6, hands: 'belly' },
  fear: { by: [0.24, -0.16, 0.34, 0.5, -0.04, 0.07, 0, 0], cold: 0.8 }, slow: { by: [0.22, 0.14, 0.38, 0.2, -0.08, 0.03, 0, 0], cold: 1, hands: 'arms' },
}
const CALM = [0, 0, 0, 1, 0, 0, 0, 0], TAU = Math.PI * 2
export class Bearing {
  private readonly now = Float64Array.from(CALM); private t = 0; private sway = 0; private turn = 0; private cold = 0; private belly = 0; private arms = 0
  constructor(private readonly who: Character) {}
  /** Lays it over a pose, before feet and hands go to their places. arms: those that have nothing else to do, 1 the left one, 2 the right one. on: false if a move or a clip has all of him. */
  lay(p: Pose, q: Cue, speed: number, arms: number, on: boolean, dt: number) {
    const mood = MOODS[this.who.mood.lasting], R = q.load, own = R?.placed && q.body.name !== 'hoists' && BEARS[R.hold], ail = q.ail && (on || q.on === 'ground') ? AILS[q.ail] : undefined, to = own || ail?.by || on && mood && HOW[mood] || CALM, heavy = own ? clamp(0.25 + 0.75 * (R!.heavy ?? 1), 0, 1.25) : 1, { now } = this; let any = 0; this.t += dt
    for (let i = 0; i < now.length; i++) { now[i] = damp(now[i], CALM[i] + (to[i] - CALM[i]) * heavy, 9, dt); any = Math.max(any, Math.abs(now[i] - CALM[i])) }
    this.sway = damp(this.sway, ail?.sway ?? 0, 4, dt); this.cold = damp(this.cold, ail?.cold ?? 0, 6, dt); this.turn += dt * (ail?.pace ?? 1); this.belly = damp(this.belly, ail?.hands === 'belly' ? 1 : 0, 7, dt); this.arms = damp(this.arms, ail?.hands === 'arms' ? 1 : 0, 7, dt); if (any < 1e-3 && this.sway < 1e-3 && this.cold < 1e-2) return
    const { P } = p, much = clamp(1.25 - speed / 11, 0.45, 1), h = p.size.hip, [chest, head, shoulders, swing, out, low, spring, rocks] = now, go = clamp(speed / 1.4), side = -rocks * much * (go * Math.sin(TAU * q.phase) /* over the foot he stands on */ + (mood === 'merry' && !own ? (1 - go) * Math.sin(this.t * 3.7) : 0)), heave = own && heavy > 0.6 && !go ? Math.min(1, (this.t % HEAVES[0]) / HEAVES[1]) : 1, lift = (spring * -Math.cos(2 * TAU * q.phase) * go - low - HEAVES[2] * heavy * Math.sin(TAU * heave)) * much * h
    // Round and round over his feet, never the same way twice.
    const { sway, turn: t } = this, x = sway * (0.75 * Math.sin(t) + 0.45 * Math.sin(1.7 * t + 1)), z = sway * (0.7 * Math.sin(0.83 * t + 2) + 0.4 * Math.sin(2.1 * t)), j = this.cold * 0.012 * Math.sin(58 * this.t) * (0.6 + 0.4 * Math.sin(2.3 * this.t))
    for (let i = 0; i <= B.thighL; i++) moves(P, i, 0.55 * h * x, lift, 0.4 * h * z); moves(P, B.thighR, 0.55 * h * x, lift, 0.4 * h * z)
    for (let i = B.spine; i <= B.chest; i++) turn(p, i, B.handR, _q.setFromAxisAngle(X, (chest * much + 0.8 * z) / 3).multiply(_r.setFromAxisAngle(Z, (side - 0.9 * x) / 3 + j)), _o.fromArray(P, i * 3))
    turn(p, B.neck, B.head, _q.setFromAxisAngle(X, 0.45 * head * much), _o.fromArray(P, B.neck * 3)); turn(p, B.head, B.head, _q.setFromAxisAngle(X, 0.55 * head * much + 1.3 * z * (sway ? 1 : 0)).multiply(_r.setFromAxisAngle(Z, (1 - 1.7 * go) * side + 1.5 * x + 2 * j)), _o.fromArray(P, B.head * 3))
    for (let left = 1; left > -2; left -= 2) {
      const s = left > 0 ? B.shoulderL : B.shoulderR, a = left > 0 ? B.armL : B.armR, H = (a + 2) * 3, A = a * 3
      turn(p, s, a + 2, _q.setFromAxisAngle(Y, -left * 0.8 * shoulders * much).multiply(_r.setFromAxisAngle(Z, -left * 0.45 * shoulders * much)), _o.fromArray(P, s * 3))
      // The arm hangs more, or swings further: seen from his side.
      const fore = Math.atan2(P[H + 2] - P[A + 2], P[A + 1] - P[H + 1]); if (arms & (left > 0 ? 1 : 2) && Math.abs(fore) < 1.9) turn(p, a, a + 2, _q.setFromAxisAngle(X, (1 - swing) * clamp(fore, -1, 1) * much).multiply(_r.setFromAxisAngle(Z, left * out * much)), _o.fromArray(P, A))
    }
    // A hand on what hurts; or both arms round himself against the cold.
    const C = B.chest * 3, held = Math.max(this.belly, this.arms); if (held < 0.01) return; const w = p.size.wide, b = this.belly, a = this.arms * (1 - 0.5 * go), H = B.hips * 3
    if (arms & 2 && b + a > 0.01) puts(p, B.armR, b + a, P[C] + (b > a ? 0.1 : 0.75) * w, b > a ? P[H + 1] + 0.24 * h : P[C + 1] + 0.05 * h, (b > a ? P[H + 2] * 0.5 + P[C + 2] * 0.5 : P[C + 2]) + 0.2 * h, -1)
    if (arms & 1 && a > 0.01) puts(p, B.armL, a, P[C] - 0.75 * w, P[C + 1] - 0.03 * h, P[C + 2] + 0.23 * h, 1)
  }
}
const moves = (P: Float32Array, i: number, x: number, y: number, z: number) => { P[i * 3] += x; P[i * 3 + 1] += y; P[i * 3 + 2] += z }
/** Brings a hand so much of the way to a place, its elbow out. */
function puts(p: Pose, a: number, k: number, x: number, y: number, z: number, side: number) { const { P } = p, c = (a + 2) * 3; reach(p, a, P[c] + (x - P[c]) * k, P[c + 1] + (y - P[c + 1]) * k, P[c + 2] + (z - P[c + 2]) * k, side, -0.6, 0.1) }
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), _q = new Quaternion(), _r = new Quaternion(), _o = new Vector3()
