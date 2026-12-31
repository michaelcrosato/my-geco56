// Trunk, arms, legs, hands and feet as they are under the clothes. All measures are those of somebody grown, times how large and how thick he is.
import type { Blob, V3 } from '../creature-mesh'
import { add, ARM, FINGER, LEG, mix, sign, SIDES, size, sub, TRUNK, unit, type Figure } from './figure'
import { STANCE, type Stance } from './frame'
import type { Zone } from './knit'

/** Cheeks of 0 are a shape without an outside, and hair laid over them would lie nowhere: so there is always a little of it. */ const LEAST = 1e-4
const ball = (bone: number, at: V3, r: V3, k: number, o: Partial<Blob> = {}): Blob => ({ form: 'ball', at, r: r.map((x) => Math.max(LEAST, x)) as V3, k, bone, ...o }), limb = (bone: number, at: V3, to: V3, a: number, b: number, k: number, o: Partial<Blob> = {}): Blob => ({ form: 'limb', at, to, r: [Math.max(LEAST, a), Math.max(LEAST, b)], k, bone, ...o })
export { ball, limb }

/** The trunk from the seat to the neck. grow: metres that something worn over it is wider; loose: how far cloth spans from one hill to the next. */
export function trunk(f: Figure, grow = 0, loose = 1): Blob[] {
  const { k, t, n } = f, P = f.at('pelvis'), S1 = f.at('spine_01'), S2 = f.at('spine_02'), S3 = f.at('spine_03'), N = f.at('neck_01'), H = f.at('head'), fat = n.fat - 0.22, w = (1 + 0.75 * fat) * (0.45 + 0.55 * n.thick), wide = n.hips * w, chest = (0.35 + 0.65 * n.shoulders) * (0.9 + 0.28 * n.muscle) * (1 + 0.4 * fat) * (0.5 + 0.5 * n.thick), K = 0.075 * k * loose, g = grow, sh = f.at('upperarm_l')
  const r = (a: number, b: number, c: number): V3 => [a * k + g, b * k + g, c * k + g], T = TRUNK, out: Blob[] = [
    ball(T, add(P, [0, 0.012 * k, 0.034 * k]), r(0.142 * wide, 0.11, 0.104 * w), K),
    ball(T, add(mix(S1, S2, 0.35), [0, 0, (0.012 + 0.07 * Math.max(0, fat)) * k]), r((0.137 + 0.06 * fat) * w * n.waist, 0.15, (0.1 + 0.11 * Math.max(0, fat)) * w * (0.4 + 0.6 * n.waist)), K),
    ball(T, add(S3, [0, 0.012 * k, 0.002 * k]), r(0.152 * chest, 0.158 * n.trunk, 0.11 * (0.4 + 0.6 * chest)), K),
    limb(T, [sh[0] * 0.78, sh[1] + 0.004 * k, sh[2] + 0.028 * k], [-sh[0] * 0.78, sh[1] + 0.004 * k, sh[2] + 0.028 * k], 0.053 * t + g, 0.053 * t + g, K),
    limb(T, add(N, [0, -0.03 * k, 0.004 * k]), add(H, [0, 0.012 * k, 0.004 * k]), 0.055 * k * (0.35 + 0.65 * n.thick) * (0.9 + 0.2 * n.muscle) + g, 0.049 * k * (0.35 + 0.65 * n.thick) * (0.9 + 0.2 * n.muscle) + g, 0.05 * k),
  ]
  for (const i of [0, 1] as const) {
    const x = sign(i)
    out.push(ball(T, add(P, [0.074 * k * wide * x, -0.028 * k, -0.034 * k]), r(0.078 * wide, 0.082, 0.078 * w), K)) // the seat
    out.push(limb(T, [x * 0.03 * k, N[1] + 0.028 * k, N[2] - 0.004 * k], [sh[0] * x * 0.72, sh[1] + 0.026 * k, sh[2] + 0.012 * k], 0.03 * t + g, 0.028 * t + g, K)) // from the neck to the shoulder
    if (n.muscle > 0.15) out.push(ball(T, add(S3, [0.07 * k * x * chest, 0.05 * k, 0.074 * k * (0.5 + 0.5 * chest)]), r(0.076 * chest, 0.056, 0.042 * (0.5 + n.muscle)), 0.04 * k * loose, { rot: [-0.18, 0.28 * x, 0] }))
    if (n.bust > 0.02) out.push(ball(T, add(S3, [0.066 * k * x * chest, 0.012 * k, 0.088 * k * (0.5 + 0.5 * chest)]), r(0.062 * (0.72 + 0.4 * n.bust), 0.062 * (0.72 + 0.4 * n.bust), 0.054 * (0.45 + 0.85 * n.bust)), 0.045 * k * loose))
  }
  return out
}
/** One arm from the shoulder to the wrist, or as far as a sleeve goes: 1 is the elbow, 2 the wrist. */
export function arm(f: Figure, i: 0 | 1, grow = 0, to = 2, o: { loose?: number; flare?: number; end?: number; /** Other sleeves are worn over it. */ close?: boolean } = {}): Blob[] {
  const { k, t, n } = f, s = SIDES[i], c = ARM[i], S = f.at(`upperarm_${s}`), E = f.at(`lowerarm_${s}`), W = f.at(`hand_${s}`), g = grow, m = 0.85 + 0.42 * n.muscle, K = 0.045 * k * (o.loose ?? 1), wide = (p: number) => g + (o.flare ?? 0) * p, out: Blob[] = []
  const upper = Math.min(1, to), lower = Math.min(1, Math.max(0, to - 1)), first = to <= 1, end = (a: V3, b: V3, share: number, ra: number, rb: number, last: boolean) => { const q = mix(a, b, share), rq = Math.max(ra + (rb - ra) * share, last && grow && !o.close && to > 0.36 && to < 1.5 && n.muscle > 0.3 ? first ? 0.047 * t * m + 0.012 * k : 0.0445 * t * m : 0) /* a short sleeve goes round the muscle that lies ahead of the arm there, and round the thick of the forearm */; out.push(last ? { ...limb(c, q, a, rq + wide(to), ra + g, K), cut: [0, o.end ?? 0.006 * k] } : limb(c, a, q, ra + g, rq + wide(1), K)) }
  out.push(ball(c, add(S, [sign(i) * -0.004 * k, -0.004 * k, 0.004 * k]), [0.061 * t + g, 0.057 * t + g, 0.058 * t + g], K)); end(S, E, upper, 0.053 * t * m, 0.041 * t, first)
  if (n.muscle > 0.3 && to > 0.7) out.push(ball(c, add(mix(S, E, 0.5), [0, 0, 0.012 * k]), [0.047 * t * m + g, 0.047 * t * m + g, 0.044 * t * m + g], 0.05 * k))
  if (!first) {
    if (g) end(E, W, lower, 0.0415 * t, 0.0275 * t, true); else out.push(limb(c, E, add(W, unit(sub(W, E)), 0.012 * k), 0.0415 * t, 0.0275 * t, K, { flat: 0.94 }))
    if (lower > 0.35) out.push(limb(c, mix(E, W, 0.12), mix(E, W, Math.min(0.42, lower * 0.8)), 0.0435 * t * m + g, 0.037 * t + g, 0.05 * k)) // the thick of the forearm
  }
  return out
}
/** One leg from the hip to the ankle, or as far as a trouser goes: 1 is the knee, 2 the ankle. */
export function leg(f: Figure, i: 0 | 1, grow = 0, to = 2, o: { loose?: number; flare?: number; end?: number } = {}): Blob[] {
  const { k, t, n } = f, s = SIDES[i], c = LEG[i], H = f.at(`thigh_${s}`), N = f.at(`calf_${s}`), A = f.at(`foot_${s}`), g = grow, m = 0.92 + 0.2 * n.muscle, K = 0.05 * k * (o.loose ?? 1), out: Blob[] = [], first = to <= 1, lower = Math.min(1, Math.max(0, to - 1)), q = mix(H, N, Math.min(1, to))
  const th = (0.084 + 0.03 * (n.fat - 0.22)) * t * m * (0.45 + 0.55 * n.hips), kn = 0.0545 * t, an = 0.036 * t, low = Math.min(1, to), wide = (o.flare ?? 0) * to, top = add(H, [0, -0.02 * k, 0.012 * k])
  if (first) out.push({ ...limb(c, q, top, th + (kn - th) * low + g + wide, th + g, K), cut: [0, o.end ?? 0.007 * k] }); else out.push(limb(c, top, N, th + g, kn + g, K))
  if (!first) {
    const e = mix(N, A, lower), r = kn * 0.96 + (an - kn * 0.96) * lower; out.push(g || lower < 1 ? { ...limb(c, e, N, r + g + wide, kn * 0.98 + g, K), cut: [0, o.end ?? 0.007 * k] } : limb(c, N, A, kn * 0.96, an, K))
    if (lower > 0.3) out.push(limb(c, add(mix(N, A, 0.16), [0, 0, -0.014 * k]), add(mix(N, A, 0.42), [0, 0, -0.016 * k]), 0.047 * t * m + g * 0.8, 0.041 * t * m + g * 0.8, 0.05 * k))
  } return out
}

/** Hands. four: fingers one by one, mitten: all in one, paw: short and round, claw: long and thin, with nails. */
export type HandKind = 'four' | 'three' | 'mitten' | 'paw' | 'claw'
const THICK: Record<HandKind, [finger: number, long: number, palm: number]> = { four: [1, 1, 1], three: [1.5, 0.92, 1.06], mitten: [1.42, 0.82, 1.1], paw: [1.75, 0.5, 1.2], claw: [0.8, 1.25, 0.86] }
/** One hand from the wrist on. grow: for gloves. */
export function hand(f: Figure, i: 0 | 1, kind: HandKind, grow = 0): Blob[] {
  const s = SIDES[i], h = f.k * f.n.hands, [fat, long, broad] = THICK[kind], W = f.at(`hand_${s}`), arm = ARM[i], first = FINGER + i * 5, out: Blob[] = [], q = (n: string, j: number) => f.at(`${n}_0${j}_${s}`), stout = 0.55 + 0.45 * f.n.thick, g = grow, round = 0.0098 * h * stout * fat
  const names = ['index', 'middle', 'ring', 'pinky'], K1 = names.map((n) => q(n, 1)), over = unit(sub(q('index', 1), q('pinky', 1))), ahead = unit(sub(mix(K1[1], K1[2], 0.5), W)), up = unit([over[1] * ahead[2] - over[2] * ahead[1], over[2] * ahead[0] - over[0] * ahead[2], over[0] * ahead[1] - over[1] * ahead[0]]), palm = (u: number, v: number, w = 0): V3 => add(add(add(W, ahead, u * h), over, v * h), up, w * h * sign(i))
  // The palm: two rows from the wrist to the knuckles, the ball of the thumb and that of the little finger.
  for (const [v, r] of [[0.021, 0.0175], [-0.018, 0.0165]]) out.push(limb(arm, palm(0.012, v * 0.6 * broad), palm(0.074, v * broad), r * 0.92 * h * stout + g, r * h * stout + g, 0.016 * h, { flat: 0.86 }))
  out.push(limb(arm, palm(0.02, 0.018, 0.004), palm(0.052, 0.027, 0.006), 0.0165 * h * stout + g, 0.0145 * h * stout + g, 0.018 * h))
  const thick = [1.04, 1.08, 1, 0.88], show = kind === 'three' ? [0, 1, 3] : [0, 1, 2, 3]
  for (const j of show) {
    const n = names[j], a = kind === 'three' && j === 3 ? mix(q('ring', 1), q('pinky', 1), 0.6) : q(n, 1), p2 = q(n, 2), p3 = q(n, 3), b = add(a, sub(p2, q(n, 1)), long), c = add(b, sub(p3, p2), long), tip = add(c, unit(sub(p3, p2)), 0.0185 * h * long), r = round * thick[j], ch = first + j + 1, K = kind === 'mitten' ? 0.026 * h : 0.0065 * h, nail = kind === 'claw'
    out.push(limb(ch, a, b, r * 1.06 + g, r + g, K), limb(ch, b, c, r + g, r * 0.93 + g, K), limb(ch, c, tip, r * 0.93 + g, r * (nail ? 0.7 : 0.8) + g, K))
    if (kind !== 'mitten') out.push(ball(ch, a, [r * 1.16 + g, r * 1.12 + g, r * 1.16 + g], 0.01 * h))
  }
  const [t1, t2, t3] = [1, 2, 3].map((j) => q('thumb', j)), d = unit(sub(t3, t2)), r = round * 1.14; out.push(limb(first, t1, t2, r * 1.3 + g, r * 1.08 + g, 0.014 * h), limb(first, t2, t3, r * 1.08 + g, r + g, 0.01 * h), limb(first, t3, add(t3, d, 0.0195 * h * Math.min(1.1, long)), r + g, r * 0.84 + g, 0.008 * h))
  return out
}
/** Where a hand begins: beyond that its skin is made in finer cells. */
export const wristOf = (f: Figure, i: 0 | 1) => { const s = SIDES[i], E = f.at(`lowerarm_${s}`), W = f.at(`hand_${s}`), n = unit(sub(W, E)); return { c: add(W, n, 0.08 * f.k * f.n.hands), r: 0.2 * f.k * f.n.hands, n, d: n[0] * W[0] + n[1] * W[1] + n[2] * W[2] - 0.012 * f.k } }
/** How he has to stand while he is modelled so that arms and legs touch nothing beside what they grow out of, whatever he wears. */
export function stanceOf(f: Figure): Stance {
  const { k, t, n } = f, F = f.field(trunk(f)), all = Array.from({ length: F.n }, (_, i) => i), S = f.at('upperarm_l'), E = f.at('lowerarm_l'), W = f.at('hand_l'), H = f.at('thigh_l'), N = f.at('calf_l'), l = size(sub(E, S)), m = size(sub(W, E)), thick = (0.85 + 0.42 * n.muscle) * t, rad = Math.PI / 180, th = (0.084 + 0.03 * (n.fat - 0.22)) * t * (0.92 + 0.2 * n.muscle) * (0.45 + 0.55 * n.hips), kn = 0.0545 * t
  let { arms, legs } = STANCE; for (; arms > 4; arms -= 3) { // from above the elbow to the fingers
    const a = (arms + 5) * rad, c = Math.cos(a), s = -Math.sin(a), out = 0.97 * c, free = (x: number, y: number, z: number, r: number) => F.at(S[0] + x, S[1] + y, S[2] + z, all) > r
    if (free(c * l * 0.68, s * l * 0.68, 0, 0.043 * thick + 0.022 * k) && free(c * l, s * l, 0, 0.0415 * thick + 0.05 * k) && [0.35, 0.7, 1.3].every((q) => free(c * l + out * m * q, s * l + 0.97 * s * m * q, 0.24 * m * q, (0.04 - 0.01 * q) * t + 0.055 * k))) break
  }
  for (; legs < 17; legs++) { const s = Math.sin(legs * rad), L = H[1] - N[1]; if ([[0.62, th + (kn - th) * 0.62], [1, kn], [1.35, 0.05 * t]].every(([q, r]) => H[0] + s * L * q > r + 0.022 * k)) break }
  return { arms, legs }
}
/** Where an arm is, but for its shoulder, and where both legs are, but for their hips: what is thin there is made in finer cells. */
export function limbZones(f: Figure): Zone[] {
  const { k, t, n } = f; return [...([0, 1] as const).map((i): Zone => { const s = SIDES[i], S = f.at(`upperarm_${s}`), a = unit(sub(f.at(`lowerarm_${s}`), S)), c = add(S, a, 0.055 * k); return { c, e: f.at(`hand_${s}`), r: 0.08 * t + (0.05 + 0.035 * n.arms) * k, n: a, d: a[0] * c[0] + a[1] * c[1] + a[2] * c[2] } }), (() => { const H = f.at('thigh_l'), A = f.at('foot_l'), y = H[1] - 0.17 * k; return { c: [0, y, H[2]], e: [0, A[1], A[2]], r: A[0] + 0.12 * k, n: [0, -1, 0], d: -y } })()]
}

/** A bare foot. */
export function foot(f: Figure, i: 0 | 1, grow = 0): Blob[] {
  const s = SIDES[i], c = LEG[i], A = f.at(`foot_${s}`), B = f.at(`ball_${s}`), u = f.k, w = u * (0.5 + 0.5 * f.n.feet) * (0.6 + 0.4 * f.n.thick), g = grow, x = sign(i), low = B[1] - 0.0155 * u, out: Blob[] = [
    ball(c, [A[0], low + 0.03 * u, A[2] - 0.022 * u], [0.032 * w + g, 0.031 * u + g, 0.036 * w + g], 0.03 * u), limb(c, add(A, [0, -0.01 * u, 0.004 * u]), [B[0] - 0.004 * u * x, low + 0.024 * u, B[2] - 0.012 * u], 0.036 * w + g, 0.024 * w + g, 0.03 * u), limb(c, [A[0] + 0.012 * u * x, low + 0.018 * u, A[2] + 0.02 * u], [B[0] + 0.02 * w * x, low + 0.017 * u, B[2]], 0.02 * w + g, 0.019 * w + g, 0.03 * u),
    ball(c, [B[0] - 0.004 * u * x, low + 0.019 * u, B[2] + 0.004 * u], [0.042 * w + g, 0.02 * u + g, 0.032 * w + g], 0.022 * u)]
  const toes: [number, number, number][] = [[-0.027, 0.05, 0.0145], [-0.007, 0.055, 0.0108], [0.009, 0.05, 0.0102], [0.022, 0.043, 0.0096], [0.034, 0.033, 0.009]]
  for (const [a, z, r] of toes) out.push(limb(c, [B[0] + a * w * x, low + 0.016 * u, B[2] + 0.02 * w], [B[0] + a * w * x * 1.06, low + r * w, B[2] + (z - 0.004) * w], r * w + g, r * 0.95 * w + g, 0.006 * u)); return out
}
