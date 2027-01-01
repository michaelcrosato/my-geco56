// Poses of moves that take two (sets/two.ts), in the same words as those in stances.ts. Where hands lie on the other one is said by the rules:
// here stands what the rest of each body does meanwhile, and where his arms are before and after. c.mate tells how tall the other one is.
import { AILING } from './ailing'
import { kneels, stoops, type Mate } from './pairs'
import type { BodyPose } from './pose'
import { mix, onBack, part, smooth, wave, type Film, type Posture, type Stance } from './stances'

/** Places for both hands, seen from the shoulders of somebody whose hips are so high and so far ahead, and whose back is bent so far: to his left, up and ahead, in lengths of his arms. So long arms and short ones get there. */
export function hands(s: Posture, b: BodyPose['size'], y: number, z: number, bend: number, lx: number, ly: number, lz: number, rx: number, ry: number, rz: number) {
  const T = b.shoulder - b.hip, Y = y + T * Math.cos(bend), Z = z + T * Math.sin(bend); return s.handL(b.wide + lx * b.handL, Y + ly * b.handL, Z + lz * b.handL).handR(rx * b.handR - b.wide, Y + ry * b.handR, Z + rz * b.handR)
}
/** Whoever has nobody before him, as when his pose is only looked at. */ const ALONE: Mate = { h: 1, low: 1, off: 1, up: 0, over: 0, bows: 1 }
/** His weight on one knee before somebody small, k: so far down he is. */
const onKnee = (s: Posture, b: BodyPose['size'], k: number) => { const h = b.hip; s.hips(0, -0.46 * h * k, -0.1 * h * k).footL(0.75 * b.wide, 0, 0.36 * h * k).soleL(0, 0.12).kneeL(0.25, 0.2, 1).footR(-0.7 * b.wide, 0.07 * h * k, -0.42 * h * k).soleR(1.05 * k, -0.1).kneeR(-0.15, -k, 1 - 0.5 * k) }

// ---- up from the ground ----
/** He sits up and holds out a hand; draws his feet under him; comes up over them; stands. */
const sitsUp: Stance = (s, b) => {
  const h = b.hip; s.hips(0, 0.13 * h - h, -0.12 * h).body(-0.42).chest(0.12, 0.3).head(0.1, 0.05); hands(s, b, 0.13 * h, -0.12 * h, -0.15, 0.3, -0.72, -0.48, 0.1, -0.1, 0.9).elbowR(-1, -0.7, 0).elbowL(0.7, 0.2, -1)
  s.footL(0.75 * b.wide, 0, 0.52 * h).soleL(-0.05, 0.12).kneeL(0.3, 1, 0.2).footR(-0.8 * b.wide, 0, 0.7 * h).soleR(-0.2, -0.15).kneeR(-0.3, 1, 0.2)
}, squatsUp: Stance = (s, b) => {
  const h = b.hip; s.hips(0, -0.5 * h, 0.02 * h).body(0.42).chest(0.62, 0.35).head(-0.1); hands(s, b, 0.5 * h, 0.02 * h, 0.5, 0.45, -0.75, -0.2, 0.15, 0, 0.88).elbowR(-1, -0.7, 0).elbowL(1, 0.1, -0.5)
  s.footL(0.75 * b.wide, 0, 0.34 * h).soleL(0, 0.12).kneeL(0.25, 0.4, 1).footR(-0.75 * b.wide, 0, 0.26 * h).soleR(0.05, -0.12).kneeR(-0.25, 0.4, 1)
}, standsUp: Stance = (s, b) => {
  const h = b.hip; s.hips(0, -0.03 * h, 0.06 * h).body(0.1).chest(0.14, 0.12).head(0); hands(s, b, 0.97 * h, 0.06 * h, 0.12, 0.15, -0.88, 0.08, 0, -0.72, 0.42).elbowR(-0.8, -1, -0.2).elbowL(0.7, -0.4, -0.7)
  s.footL(0.72 * b.wide, 0, 0.16 * h).soleL(0, 0.1).kneeL(0.2, 0, 1).footR(-0.75 * b.wide, 0, 0.02 * h).soleR(0, -0.12).kneeR(-0.2, 0, 1)
}
/** (stances.ts is still being read when this is.) */ const lies: Stance = (s, b, c, u, n) => onBack(s, b, c, u, n)
const HELPED: Film = [[0, lies], [0.3, sitsUp], [0.42, sitsUp], [0.72, squatsUp], [1, standsUp]]

// ---- over an edge ----
/** Flat on his belly with his shoulders over the edge, one hand on it, the other arm straight down. */
const overEdge: Stance = (s, b, c) => {
  const h = b.hip, w = 0.05 * wave(c.tick / 60, 1.9); s.hips(0, 0.12 * h - h, 0).body(1.52).chest(1.5, 0.12, 0.1).head(0.95, -0.1); hands(s, b, 0.12 * h, 0, 1.5, 0.6, -0.08, 0.05, 0.02, -0.9, 0.06 + w).elbowR(-0.6, 0, -1).elbowL(1, 0.5, -0.4)
  s.footL(1.1 * b.wide, 0.05 * h, -0.95 * b.footL).soleL(1.45, 0.1).kneeL(0.3, -1, 0).footR(-1.2 * b.wide, 0.05 * h, -0.8 * b.footR).soleR(1.45, -0.2).kneeR(-1, -0.6, 0.2)
}
/** Up on his knees behind it, leaning back against the weight; and on his feet. */
const hauls: Stance = (s, b) => {
  const h = b.hip, thigh = 0.468 * b.footL; s.hips(0, 0.9 * thigh - h, -0.22 * h).body(0.62).chest(0.85, 0.2).head(0.5, 0); hands(s, b, 0.9 * thigh, -0.22 * h, 0.75, 0.25, -0.75, 0.3, 0.2, -0.4, 0.78).elbowR(-0.8, -0.2, -0.5).elbowL(1, 0.2, -0.3)
  s.footL(0.9 * b.wide, 0, 0.42 * h).soleL(0, 0.15).kneeL(0.35, 0.3, 1).footR(-0.8 * b.wide, 0.06 * h, -0.62 * h).soleR(1.2, -0.1).kneeR(-0.3, -0.6, 1)
}, leans: Stance = (s, b) => {
  const h = b.hip; s.hips(0, -0.16 * h, -0.22 * h).body(-0.08).chest(0.1, 0.12).head(0.12); hands(s, b, 0.84 * h, -0.22 * h, 0, 0.3, -0.8, 0.2, 0.15, -0.2, 0.86).elbowR(-0.8, -0.6, -0.3).elbowL(1, 0, -0.5)
  s.footL(0.85 * b.wide, 0, 0.22 * h).soleL(-0.05, 0.12).kneeL(0.25, 0, 1).footR(-0.85 * b.wide, 0, -0.16 * h).soleR(0.05, -0.25).kneeR(-0.3, 0, 1)
}
const REACHES: Film = [[0, squatsUp], [0.45, hauls], [1, overEdge]], PULLS: Film = [[0, overEdge], [0.18, overEdge], [0.55, hauls], [0.85, leans], [1, leans]]
/** By one arm on the wall; an elbow and a knee over the edge; up. */
const dangles: Stance = (s, b) => {
  const h = b.hip; s.hips(0, 0, 0).body(0.06, 0, -0.06).chest(0.02, -0.12, -0.12).head(-0.55, -0.1); hands(s, b, h, 0, 0.04, 0.15, 0.45, 0.6, 0.1, 0.9, 0.1).elbowR(-0.6, -0.4, -0.6).elbowL(1, -0.6, -0.2)
  s.footL(0.8 * b.wide, 0.3 * h, 0.2 * h).soleL(0.5, 0.1).kneeL(0.6, 0.2, 1).footR(-0.6 * b.wide, 0.1 * h, 0.06 * h).soleR(0.9, -0.1).kneeR(-0.4, 0, 1)
}, clambers: Stance = (s, b) => {
  const h = b.hip; s.hips(0, 0, -0.05 * h).body(0.62, 0, 0.1).chest(0.8, 0.15).head(0.1); hands(s, b, h, -0.05 * h, 0.7, 0.35, -0.6, 0.3, 0.15, 0.2, 0.84).elbowR(-0.9, -0.3, -0.2).elbowL(1, 0.6, -0.3)
  s.footL(1.1 * b.wide, 0.62 * h, 0.12 * h).soleL(0.3, 0.3).kneeL(0.9, 0.5, 0.8).footR(-0.6 * b.wide, 0.06 * h, -0.2 * h).soleR(1.1, 0).kneeR(-0.2, -0.1, 1)
}
const PULLED: Film = [[0, dangles], [0.2, dangles], [0.56, clambers], [0.78, squatsUp], [1, standsUp]]
/** Bent double over a shoulder; and on his back. */
const folds: Stance = (s, b) => { const h = b.hip; s.hips(0, -0.1 * h, -0.2 * h).body(0.35).chest(0.7).head(0.2); hands(s, b, 0.9 * h, -0.2 * h, 0.52, 0.3, -0.1, 0.84, -0.3, -0.1, 0.84).elbowL(1, 0, -0.3).elbowR(-1, 0, -0.3); s.footL(0.8 * b.wide, 0.05 * h, 0.36 * h).soleL(-0.5, 0.1).kneeL(0.3, 0, 1).footR(-0.8 * b.wide, 0.02 * h, 0.28 * h).soleR(-0.4, -0.1).kneeR(-0.3, 0, 1) }
const FOLDS: Film = [[0, standsUp], [0.4, folds], [1, folds]], FALLS: Film = [[0, folds], [1, lies]]
/** Behind the wheel; dragged off it by the collar, his legs behind him. */
const behindWheel: Stance = (s, b) => { const h = b.hip; s.hips(0, 0.36 * h - h, 0).body(-0.2).chest(-0.1).head(0.05, 0.4); hands(s, b, 0.36 * h, 0, -0.15, -0.1, -0.25, 0.75, 0.1, -0.25, 0.75).elbowL(0.8, -0.8, 0).elbowR(-0.8, -0.8, 0); s.footL(0.7 * b.wide, 0.08 * h, 0.72 * h).soleL(-0.3, 0.1).kneeL(0.3, 0, 1).footR(-0.7 * b.wide, 0.08 * h, 0.7 * h).soleR(-0.3, -0.1).kneeR(-0.3, 0, 1) }
const dragged: Stance = (s, b) => { const h = b.hip; s.hips(0, -0.3 * h, 0).body(0.75, 0, 0.2).chest(0.95, 0.2, 0.25).head(0.3, 0.3); hands(s, b, 0.7 * h, 0, 0.85, 0.35, 0.25, 0.7, -0.8, 0.1, 0.2).elbowL(1, 0, -0.3).elbowR(-1, 0.2, -0.3); s.footL(0.8 * b.wide, 0.05 * h, -0.2 * h).soleL(0.7, 0.1).kneeL(0.3, 0, 1).footR(-0.7 * b.wide, 0.2 * h, -0.55 * h).soleR(1.2, -0.1).kneeR(-0.3, 0, 1) }
const HAULED: Film = [[0, behindWheel], [0.2, behindWheel], [0.6, dragged], [1, folds]]

// ---- in somebody's arms ----
/** Whoever is of no help lets everything hang; and is laid down on his side to sleep on, or on his seat to wait for help. */
const hangsLimp: Stance = (s, b, c) => {
  const h = b.hip, w = b.wide, t = c.tick / 60, v = 0.03 * wave(t, 3.4); s.hips(0, 0, 0).body(-0.82 + v).chest(-1.08 + v).head(-1.7, 0, 0.25); hands(s, b, h, 0, -0.95, 0.28, -0.94, 0.05 * wave(t, 1.3) - 0.05, 0.46, -0.11, 0.85).elbowL(0.5, 0, -1).elbowR(-1, -0.3, 0.3)
  s.footL(0.6 * w, 0.52 * h, 0.66 * h).soleL(0.55, 0).kneeL(0.15, 1, 0.3).footR(-0.4 * w, 0.48 * h, 0.63 * h).soleR(0.6, 0).kneeR(0.05, 1, 0.3).whole(0, 0, 0, 0)
}
const overShoulder: Stance = (s, b, c) => { const h = b.hip, w = b.wide, t = c.tick / 60; s.hips(0, 0, 0).body(1.7).chest(2.45 + 0.03 * wave(t, 3.4)).head(2.6, 0, 0.1); hands(s, b, h, 0, 2.1, 0.16, -0.98, 0.04, -0.16, -0.98, 0.06 * wave(t, 1.2)).elbowL(1, 0, -0.4).elbowR(-1, 0, -0.4).footL(0.55 * w, 0.05 * h, -0.04 * h).soleL(0.5, 0.1).footR(-0.55 * w, 0.07 * h, 0.02 * h).soleR(0.6, -0.1).kneeL(0.2, 0, 1).kneeR(-0.2, 0, 1).whole(0, 0, 0, 0) }
/** From the arms onto the ground, or from the shoulder into the arms and then onto the ground: sleeping on, or waiting for help. */
const LAID = [false, true].map((slips) => ['asleep', 'downed'].map((name): Film => { const ends: Stance = (s, b, c, u, n) => AILING[name](s, b, c, u, n); return slips ? [[0, overShoulder], [0.45, hangsLimp], [1, ends]] : [[0, hangsLimp], [1, ends]] }))

export const TOGETHER: Record<string, Stance> = {
  /** A palm drawn back beside his head, a step into it, and the slap: his chest turns after it. */
  fives: (s, b, c, u) => {
    const { beat } = c.body, h = b.hip, wind = beat === 'wind' ? smooth(u) : 1, hit = beat === 'clap' ? smooth(u) : beat === 'rest' ? 1 : 0, off = beat === 'rest' ? smooth((u - 0.1) / 0.9) : 0, turn = 0.42 * (hit - 0.75 * wind * (1 - hit)) * (1 - off)
    const { low: o, bows } = c.mate ?? ALONE, low = kneels(o) * wind * (1 - off), bends = stoops(o) * wind * (1 - off) * bows, to = hit * bows; if (low > 0) onKnee(s, b, low)
    s.hips(-0.02 * h * wind, (-0.05 * wind + 0.03 * hit) * h * (1 - off) - 0.46 * h * low, (0.1 * hit - 0.06 * wind * (1 - hit)) * h * (1 - off) - 0.1 * h * low).body((0.06 * to - 0.05 * wind) * (1 - off) + 0.14 * bends, 0.5 * turn).chest((0.14 * to - 0.12 * wind) * (1 - off) + 0.34 * bends, turn).head(-0.12 * wind * (1 - off) + 0.1 * bends, -0.6 * turn)
    s.armR(mix(mix(-0.35, -0.5, wind), -0.25, hit), mix(mix(-0.8, 0.42, wind), 0.35 - 0.9 * off, hit), mix(-0.12 * wind, 0.75 - 0.5 * off, hit)).elbowR(-1, -0.6, -0.4).palmR(0.1, 0, 1); s.armL(0.32, -0.85, -0.15 * hit * (1 - off) + 0.2 * wind * (1 - hit)).elbowL(0.6, -0.4, -0.8)
    if (!low) s.footL(0.7 * b.wide, 0, 0.2 * h * wind).soleL(0, 0.1).footR(-0.75 * b.wide, 0, -0.12 * h * wind).soleR(0.25 * hit * (1 - off), -0.2)
  },
  /** A firm hand, and a nod with it. */
  shakes: (s, b, c) => {
    const { t, seconds } = c.body, k = smooth(t / 0.28) * smooth((seconds - t) / 0.24), n = Math.max(0, -wave(t - 0.28, 1 / 3)) * k
    const { low: o, bows } = c.mate ?? ALONE, low = kneels(o) * k, bends = stoops(o) * k * bows; if (low > 0) onKnee(s, b, low)
    s.body(0.07 * k * bows + 0.14 * bends).chest(0.12 * k * bows + 0.03 * n + 0.34 * bends, 0.2 * k).head(0.05 * k * bows + 0.14 * n * (0.4 + 0.6 * bows) + 0.1 * bends, -0.12 * k); s.armR(mix(-0.15, 0.12, k), mix(-0.9, -0.4, k), mix(0.1, 0.74, k)).elbowR(-0.7, -1, -0.3).palmR(1, 0, 0).fingersR(0.1, 0, 1); s.armL(0.24, -0.88, -0.05 * k).elbowL(0.6, -0.3, -0.8); if (!low) s.footL(0.7 * b.wide, 0, -0.06 * b.hip * k).soleL(0, 0.12).footR(-0.75 * b.wide, 0, 0.12 * b.hip * k).soleR(0, -0.12)
  },
  /** Arms wide open, then all of it: chest to chest, his chin over the other one's shoulder, and a little to and fro. To somebody small he goes down on one knee, and that one looks up. Arms go over those of whose shoulders are lower, and else under them. */
  hugs: (s, b, c, u) => {
    const { beat, t, name } = c.body, { low: o, bows } = c.mate ?? ALONE, open = beat === 'open', k = open ? smooth(u) : 1, in_ = open ? smooth((u - 0.45) / 0.55) : beat === 'part' ? 1 - smooth(u / 0.75) : 1, w = 0.035 * wave(t, 2.6) * in_, h = b.hip, a = 1 - in_, over = o < 1 || o === 1 && name === 'hugs' ? 1 : -1
    const low = kneels(o) * (open ? k : beat === 'part' ? 1 - smooth(u) : 1), high = kneels(1 / o) * k, bends = (stoops(o) - kneels(o)) * in_, lean = Math.min(1, 2.2 * bows) * in_ /* no further than heads have room */; if (low > 0) onKnee(s, b, low)
    s.hips(w * h, (-0.02 * in_ - 0.46 * low) * h, (-0.05 - 0.05 * low) * h).body(0.12 * lean + 0.1 * bends - 0.05 * k * a, 0, 0.6 * w).chest((0.26 + 0.1 * low) * lean + 0.2 * bends - 0.16 * k * a, 0.06 * in_, 0.12 * in_ + w).head((0.12 - 0.5 * high) * in_, -0.2 * in_, 0.2 * in_)
    // Before he has him: open arms, palms to him.
    s.armR(-0.72, 0.16 - 0.1 * in_ + 0.45 * high, 0.55 + 0.3 * in_).elbowR(-0.9, mix(0.1, 0.25 * over, in_), mix(-0.1, 0.15, in_)).palmR(0.75, 0, 0.6); s.armL(0.72, -0.12 - 0.2 * in_, 0.58 + 0.25 * in_).elbowL(1, mix(-0.5, 0.25 * over, in_), mix(-0.2, 0.1, in_)).palmL(-0.75, 0, 0.6)
    if (!low) s.footL(0.7 * b.wide, 0, 0.09 * h).soleL(0, 0.12).footR(-0.72 * b.wide, 0.035 * h * high, -0.11 * h).soleR(0.12 + 0.4 * high, -0.12)
  },
  /** Down on one knee beside a sleeper, bent over him; before a bed only his back bends. */
  wakes: (s, b, c, u) => {
    const h = b.hip, k = c.body.beat === 'down' ? smooth(u) : 1, bed = c.body.side /* the rules say so */
    if (!bed) { s.hips(0, -0.47 * h * k, 0.02 * h * k).footL(0.75 * b.wide, 0, 0.42 * h * k).soleL(0, 0.12).kneeL(0.3, 0.2, 1).footR(-0.7 * b.wide, 0.07 * h * k, -0.36 * h * k).soleR(1.05 * k, -0.1).kneeR(-0.15, -1, 0.5) } else s.hips(0, -0.13 * h * k, 0.02 * h * k).footL(0.8 * b.wide, 0, 0.2 * h * k).soleL(0, 0.12).kneeL(0.25, 0, 1).footR(-0.8 * b.wide, 0, -0.2 * h * k).soleR(0.25 * k, -0.15).kneeR(-0.25, 0, 1)
    s.body((bed ? 0.62 : 0.42) * k).chest((bed ? 1.0 : 0.7) * k, 0.2 * k).head((bed ? -0.3 : -0.05) * k); s.armR(-0.2, -0.5, 0.85).elbowR(-1, -0.2, -0.3); s.armL(mix(0.15, 0.05, k), -0.72, mix(0.08, 0.55, k)).elbowL(1, 0, -0.4)
  },
  /** Bends down to him with a hand, his other one on his knee, sets his feet, and goes back with all his weight. */
  helps_up: (s, b, c, u) => {
    const { beat } = c.body, h = b.hip, r = beat === 'reach' ? smooth(u) : 1, p = beat === 'pull' ? smooth(u) : beat === 'reach' ? 0 : 1, e = beat === 'stand' ? smooth(u) : 0, k = r * (1 - e), q = 4 * p * (1 - p)
    s.hips(0, (-0.24 * (1 - p) - 0.08 * p) * h * k, (-0.13 * (1 - p) - 0.24 * p) * h * k).body(mix(0.4, -0.2, p) * k, 0.1 * k).chest(mix(0.75, -0.12, p) * k, mix(0.3, -0.25, p) * k).head(mix(0.1, 0.2, p) * k)
    hands(s, b, h * (1 - (0.24 * (1 - p) + 0.08 * p) * k), (-0.13 * (1 - p) - 0.24 * p) * h * k, mix(0.57, -0.16, p) * k, mix(0.15, 0.05, k), -0.82, mix(0.08, 0.2, k), 0.12 * k, mix(-0.88, mix(-0.7, -0.15, p), k), mix(0.08, mix(0.5, 0.86, p), k)).elbowR(-0.7, -0.6 + 0.5 * q, -0.6).elbowL(1, 0, -0.5); s.palmR(1, 0, 0).fingersR(0, -0.2, 1)
    s.footL(0.85 * b.wide, 0, 0.26 * h * k).soleL(-0.1 * p * k, 0.12).kneeL(0.2, 0, 1).footR(-0.85 * b.wide, 0, -0.24 * h * k).soleR(0.1 * k, -0.3).kneeR(-0.3, 0, 1)
  },
  helped_up: (s, b, c) => { s.film(HELPED, b, c, c.body.t / c.body.seconds) },
  // ---- carried ----
  /** Down for him with his back straight: before one who lies on the ground onto one knee, for one who climbs onto his back only a little. */
  hoists: (s, b, c, u) => {
    const h = b.hip, R = c.load, k = c.body.beat === 'down' ? smooth(u) : 1 - smooth(u), low = R && 'limp' in R && R.limp && R.hold === 'arms' ? 1 : 0
    if (low) {
      s.hips(0, -0.47 * h * k, -0.14 * h * k).body(0.62 * k).chest(0.5 * k).head(-0.12 * k); s.footL(0.75 * b.wide, 0, 0.3 * h * k).soleL(0, 0.12).kneeL(0.35, 0.2, 1).footR(-0.8 * b.wide, 0.07 * h * k, -0.4 * h * k).soleR(1.05 * k, -0.12).kneeR(-0.3, -1, 0.5)
      hands(s, b, h * (1 - 0.47 * k), -0.14 * h * k, 0.56 * k, 0, -0.8, 0.1 + 0.3 * k, 0, -0.8, 0.1 + 0.3 * k).elbowL(1, 0.1, -0.4).palmL(0, 1, 0).elbowR(-1, 0.1, -0.4).palmR(0, 1, 0)
    } else {
      const back = R?.hold === 'back' ? 1 : 0; s.hips(0, -0.3 * h * k, -0.14 * h * k).body(mix(0.7, 0.5, back) * k).chest(mix(0.6, 0.3, back) * k).head(-0.4 * k); s.footL(0.95 * b.wide, 0, 0.12 * h * k).soleL(0, 0.2).kneeL(0.4, 0, 1).footR(-0.95 * b.wide, 0, -0.1 * h * k).soleR(0, -0.2).kneeR(-0.4, 0, 1)
      hands(s, b, h * (1 - 0.3 * k), -0.14 * h * k, mix(0.65, 0.4, back) * k, 0.2, -0.78, mix(0.35, -0.38, back), -0.2, -0.78, mix(0.35, -0.38, back)).elbowL(1, 0.1, -0.7).palmL(-0.3, 0.6, -0.6).elbowR(-1, 0.1, -0.7).palmR(0.3, 0.6, -0.6)
    }
  },
  /** On a back with his arms round it, in two arms with his knees over one of them, over a shoulder like a sack. Whoever is of no help lets everything hang. */
  borne: (s, b, c) => {
    const R = c.rider, h = b.hip, w = b.wide, t = c.tick / 60, v = 0.03 * wave(t, 3.4); if (!R) return
    if (R.hold === 'back') {
      const l = R.upright ? 0 : 1 /* his chin over the other one's shoulder */; s.body(0.2 * l + v, 0, 0.1 * l).chest(0.26 * l + v, 0.08 * l, 0.2 * l).head(-0.12 * l, 0.16 + 0.2 * wave(t, 7.1), 0.3 * l); s.armL(0.05, 0.05, 0.95).elbowL(0.8, -0.8, 0).armR(-0.05, 0.05, 0.95).elbowR(-0.8, -0.8, 0)
      s.footL(1.35 * w, 0.58 * h, 0.36 * h).soleL(0.35, 0.25).kneeL(0.9, 0.9, 1).footR(-1.35 * w, 0.56 * h, 0.34 * h).soleR(0.4, -0.25).kneeR(-0.9, 0.35, 1)
    } else if (R.hold === 'arms') {
      if (R.limp) { s.film(LAID[+!!R.slips][+(R.was !== 'asleep' && R.was !== 'lying')], b, c, R.sunk); return }
      s.body(-0.82 + v).chest(-1.08 + v, 0, 0.1).head(R.upright ? -1.25 : -0.62, 0, 0.35).armL(-0.42, -0.6, 0.52).elbowL(1, -0.5, 0).armR(-0.6, 0.35, 0.5); s.footL(0.6 * w, 0.52 * h, 0.66 * h).soleL(0.55, 0).kneeL(0.15, 1, 0.3).footR(-0.4 * w, 0.48 * h, 0.63 * h).soleR(0.6, 0).kneeR(0.05, 1, 0.3)
    } else overShoulder(s, b, c, 0, 0)
  },
  set_off: (s, b) => { const h = b.hip; s.body(0.12).chest(0.15).head(0.1).footL(0.72 * b.wide, 0.06 * h, 0.08 * h).soleL(0.35, 0.1).footR(-0.72 * b.wide, 0.03 * h, 0).soleR(0.3, -0.1).armL(0.3, -0.25, 0.75).elbowL(0.8, -0.6, 0).armR(-0.3, -0.25, 0.75).elbowR(-0.8, -0.6, 0) },
  /** Bends to it, or goes down on a knee when it is small. */
  pets: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, k = beat === 'down' ? smooth(u) : beat === 'up' ? 1 - smooth(u) : 1, { h: o } = c.mate ?? ALONE, low = part(o * 1.15, 0.9, 0.6) * k, bend = part(o, 1.05, 0.62) * k
    if (low > 0.02) onKnee(s, b, low)
    s.body((0.22 * bend + 0.06) * k).chest((0.42 * bend + 0.06) * k, 0.12 * k).head(0.28 * bend * k, -0.1 * k, 0.1 * k); s.armL(mix(0.2, 0.02, low), -0.82, mix(0.1, 0.36, low)).elbowL(1, 0, -0.4).armR(-0.25, -0.2, 0.8).elbowR(-0.8, -0.6, -0.2)
  },
  /** Stands still for it, bows his head a little under the hand, and draws up his shoulders. */
  petted: (s, b, c, u) => { const k = c.body.beat === 'down' ? smooth(u) : c.body.beat === 'up' ? 1 - smooth(u) : 1, w = 0.03 * wave(c.body.t, 0.63) * k; s.body(0.04 * k).chest(0.08 * k, 0, w).head(0.2 * k, 0.1 * k, 0.1 * k + w).armL(0.24, -0.88, 0.06).elbowL(0.7, -0.3, -0.7).armR(-0.24, -0.88, 0.06).elbowR(-0.7, -0.3, -0.7); s.footL(0.72 * b.wide, 0, 0.03 * b.hip).soleL(0, 0.12).footR(-0.74 * b.wide, 0, -0.03 * b.hip).soleR(0, -0.14) },
  // ---- up a wall ----
  /** Knees bent, his back straight, his hands cupped before him; then all of it goes up, his arms as far as he lifts the other one, and he looks after him. */
  boosts: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, k = beat === 'down' ? smooth(u) : beat === 'after' ? 1 - smooth(u) : 1, up = beat === 'up' ? smooth(u) : beat === 'after' ? 1 : 0, low = k * (1 - up), down = low * part((c.mate ?? ALONE).h, 0.9, 0.5) /* to the foot of a child */
    s.hips(0, (-0.27 * low - 0.13 * down + 0.02 * up * k) * h, (-0.17 * low - 0.05 * down - 0.05 * up * k) * h).body(0.36 * low + 0.12 * down - 0.06 * up * k).chest(0.5 * low + 0.2 * down - 0.14 * up * k).head(-0.1 * low - 0.65 * up * k); s.footL(1.1 * b.wide, 0, 0.1 * h * k).soleL(0, 0.3).kneeL(0.6, 0, 1).footR(-1.1 * b.wide, 0, -0.04 * h * k).soleR(0.25 * up * k, -0.3).kneeR(-0.6, 0, 1)
    const top = Math.max(-0.1, Math.min(0.96, (c.mate ?? ALONE).over)), y = mix(-0.88, mix(-0.78, top, up), k), z = mix(0.08, mix(0.3, 0.8 * Math.sqrt(1 - top * top), up), k), x = mix(0.12, -0.28, k); s.armL(x, y, z).elbowL(1, -0.3, 0.1).palmL(-0.4, 0.9, 0).armR(-x, y, z).elbowR(-1, -0.3, 0.1).palmR(0.4, 0.9, 0)
  },
  /** Hands on the friend's shoulders, his right foot in the hands: he stretches that leg, and the other one comes up beside it. */
  climbs_by: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, k = beat === 'step' ? smooth(u) : 1, up = beat === 'up' ? smooth(u) : 0
    s.hips(0, (-0.06 * k * (1 - up)) * h, 0.04 * h * k).body(0.26 * k * (1 - 0.7 * up)).chest(0.32 * k * (1 - 0.8 * up)).head(-0.28 * k - 0.3 * up); s.armL(0.25, -0.35 + 0.7 * up, 0.8).elbowL(0.9, -0.3, -0.2).armR(-0.25, -0.35 + 0.9 * up, 0.8).elbowR(-0.9, -0.3, -0.2)
    s.footL(0.6 * b.wide, 0.12 * h * up, (-0.2 + 0.1 * up) * h * k).soleL(0.7 * k, 0.1).kneeL(0.2, 0, 1).footR(-0.3 * b.wide, 0.1 * h, 0.3 * h).soleR(-0.05, 0).kneeR(-0.25, 0.3, 1)
  },
  // ---- over an edge ----
  reaches_down: (s, b, c, u) => { if (c.body.beat === 'down') s.film(REACHES, b, c, u); else overEdge(s, b, c, u, 0) },
  pulls_up: (s, b, c) => { s.film(PULLS, b, c, c.body.t / c.body.seconds) },
  pulled_up: (s, b, c) => { s.film(PULLED, b, c, c.body.t / c.body.seconds) },
  // ---- rough ----
  /** Head first, both arms round him, and down on top of his legs. */
  tackles: (s, b, c, u) => {
    const h = b.hip, k = c.body.beat === 'fly' ? smooth(u) : 1, d = c.body.beat === 'fly' ? 0 : c.body.beat === 'down' ? smooth(u) : 1; s.hips(0, mix(-0.12, -0.42, k) * h - 0.42 * h * d, 0.05 * h).body(mix(0.7, 1.35, k)).chest(mix(0.8, 1.42, k), 0, 0.1).head(mix(0.2, 0.75, k), 0.5, 0.2)
    s.armL(0.3, 0.2, 0.9).elbowL(1, 0, 0).armR(-0.3, 0.2, 0.9).elbowR(-1, 0, 0); s.footL(0.7 * b.wide, mix(0, 0.25, k) * h * (1 - d) + 0.02 * h, -mix(0.35, 0.86, k) * b.footL).soleL(mix(0.7, 1.7, k), 0.1).kneeL(0.3, -0.6, 0.6).footR(-0.7 * b.wide, mix(0.1, 0.42, k) * h * (1 - d) + 0.02 * h, -mix(0.1, 0.72, k) * b.footR).soleR(mix(0.4, 1.8, k), -0.1).kneeR(-0.3, -0.6, 0.6)
  },
  /** Folded over the shoulder that has hit him, then flat on his back. */
  tackled: (s, b, c, u) => { s.film(c.body.beat === 'fly' ? FOLDS : FALLS, b, c, c.body.beat === 'lie' ? 1 : u) },
  /** Takes his arm, turns his back into him, goes down in the knees, and bows: over he goes. */
  throws: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, g = beat === 'grab' ? smooth(u) : 1, t = beat === 'turn' ? smooth(u) : beat === 'grab' ? 0 : 1, o = beat === 'over' ? smooth(u) : beat === 'slam' ? 1 - smooth(u) : 0, low = beat === 'slam' ? 1 - smooth(u) : t
    s.hips(0, (-0.08 * g * (1 - t) - 0.24 * low + 0.08 * o) * h, (0.05 * g - 0.12 * low) * h).body(0.12 * g * (1 - t) + 0.3 * low + 0.6 * o, 0, 0).chest(0.12 * g * (1 - t) + 0.42 * low + 0.86 * o, 0.25 * t * (1 - o) - 0.35 * o, 0).head(0.1 * low + 0.5 * o); const a = beat === 'slam' ? smooth(u) : 0; s.armR(-0.2, mix(0.1, -0.86, a), mix(0.9, 0.2, a)).elbowR(-1, -0.4, 0).armL(mix(0.1, 0.25, a), mix(0.05, -0.86, a), mix(0.9, 0.15, a)).elbowL(1, -0.4, 0)
    s.footL(mix(0.75, 1.15, t) * b.wide, 0, 0.12 * h).soleL(0, 0.2).kneeL(0.4, 0, 1).footR(-mix(0.75, 1.15, t) * b.wide, 0, -0.08 * h).soleR(0.15 * o, -0.2).kneeR(-0.4, 0, 1)
  },
  /** Pulled off his feet, heels over head, and down on his back. */
  thrown_over: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, t = beat === 'turn' ? smooth(u) : beat === 'grab' ? 0 : 1, o = beat === 'over' ? u : beat === 'slam' ? 1 : 0, x = 4 * o * (1 - o)
    s.body(0.35 * t * (1 - o)).chest(0.5 * t * (1 - o) - 0.1 * x).head(-0.2 * t + 0.3 * o); s.armR(-0.2, 0.25 + 0.4 * t, 0.85).armL(0.7 + 0.2 * x, 0.1 + 0.3 * x, 0.3).elbowL(0.4, -0.4, -0.6)
    s.footL(1.0 * b.wide, 0.12 * h * t + 0.2 * h * x, (-0.1 * t + 0.25 * x) * h).soleL(0.6 * t).kneeL(0.3, 0, 1).footR(-0.9 * b.wide, 0.05 * h * t + 0.42 * h * x, (0.05 + 0.35 * x) * h).soleR(0.6 * t).kneeR(-0.3, 0, 1); s.whole(1.5 * Math.PI * smooth(o) + 0.12 * t * (1 - o), 0, 0, h, 0, -0.87 * h * smooth(o))
  },
  /** Bends in to him, sets a foot against the sill, and turns away with all his weight. */
  hauls_out: (s, b, c, u) => {
    const h = b.hip, { beat } = c.body, g = beat === 'grab' ? smooth(u) : 1, k = beat === 'heave' ? smooth(u) : beat === 'drop' ? 1 : 0, off = beat === 'drop' ? smooth(u) : 0, low = g * (1 - off)
    s.hips(0, (-0.2 + 0.06 * k) * h * low, (0.14 * (1 - k) - 0.08 * k) * h * low).body(mix(0.72, 0.24, k) * low).chest(mix(1.08, 0.42, k) * low, 0.3 * k * low).head(mix(0.35, -0.1, k) * low); s.armR(-0.25, mix(-0.1, -0.8, off), mix(0.9, 0.2, off)).elbowR(-1, -0.4, -0.3).armL(0.25, mix(-0.1, -0.8, off), mix(0.9, 0.2, off)).elbowL(1, -0.4, -0.3)
    s.footL(0.9 * b.wide, 0, 0.26 * h * low).soleL(-0.05, 0.15).kneeL(0.3, 0, 1).footR(-0.95 * b.wide, 0, -0.26 * h * low).soleR(0.15 * low, -0.3).kneeR(-0.4, 0, 1)
  },
  hauled: (s, b, c) => { s.film(HAULED, b, c, c.body.t / c.body.seconds) },
}
