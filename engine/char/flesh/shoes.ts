// What stands on the ground: shoes, boots, clogs, slippers. The upper is a field with a flat bottom, under it lies a sole.
import type { Blob, V3 } from '../creature-mesh'
import { band, cuff } from './cloth'
import { add, LEG, mix, shade, sign, SIDES, size, sub, unit, type Figure } from './figure'
import { Heap } from './hair'
import { ball, limb } from './limbs'
import { STUFF } from './look'

export interface ShoePlan { kind: string; c: V3; sole: V3; stuff: string; /** How far up it goes: 0 the ankle, 1 the knee. */ high: number; cuff?: V3; laces?: V3 }
/** By name: how high, how thick the sole, how round the toe, how high the heel, how wide the shaft. */
export const SHOES: Record<string, { high: number; sole: number; toe: number; heel: number; wide: number; stuff: string; long?: number; laces?: boolean; cuff?: boolean }> = {
  shoes: { high: 0.02, sole: 0.014, toe: 1, heel: 0.012, wide: 1, stuff: 'leather', laces: true }, boots: { high: 0.55, sole: 0.018, toe: 1.08, heel: 0.016, wide: 1.08, stuff: 'leather', cuff: true }, wellies: { high: 0.62, sole: 0.02, toe: 1.22, heel: 0.008, wide: 1.3, stuff: 'rubber' }, trainers: { high: 0.05, sole: 0.026, toe: 1.14, heel: 0, wide: 1.06, stuff: 'cloth', laces: true },
  clogs: { high: -0.06, sole: 0.03, toe: 1.25, heel: 0.01, wide: 1.04, stuff: 'wood' }, slippers: { high: -0.07, sole: 0.01, toe: 1.12, heel: 0, wide: 1.05, stuff: 'wool' }, pointed: { high: 0.12, sole: 0.01, toe: 0.7, heel: 0.012, wide: 1, stuff: 'leather', long: 0.05 }, heavy: { high: 0.38, sole: 0.034, toe: 1.3, heel: 0.012, wide: 1.22, stuff: 'leather', laces: true, cuff: true },
}
/** Metres that the ground is under the ball of a foot while the body is modelled. */ export const groundOf = (f: Figure, i: 0 | 1) => f.at(`ball_${SIDES[i]}`)[1] - 0.0155 * f.k

export function shoes(f: Figure, o: ShoePlan, over: number): { low: number } {
  const S = SHOES[o.kind], { k } = f, st = STUFF[o.stuff], region = f.region('boots', o.c), foot = f.n.feet, w = k * (0.42 + 0.58 * foot) * (0.72 + 0.28 * f.n.thick), high = o.high, blobs: Blob[] = [], soles = new Heap(), trim = new Heap()
  for (const i of [0, 1] as const) {
    if (f.feet[i]) continue /* a peg wears none */; const s = SIDES[i], c = LEG[i], x = sign(i), A = f.at(`foot_${s}`), B = f.at(`ball_${s}`), C = f.at(`calf_${s}`), low = groundOf(f, i), y = low + (S.sole + 0.001) * k, t = S.toe, K = 0.03 * k, cutAt = (b: Blob): Blob => ({ ...b, cut: [y - b.at[1], 0.004 * k] }), mx = (z: number) => A[0] + (B[0] - A[0]) * z + 0.004 * k * x * z
    blobs.push(cutAt(ball(c, [A[0], low + 0.042 * k, A[2] - 0.018 * w], [0.037 * w, 0.046 * k, 0.043 * w], K)), limb(c, add(A, [0, 0.0 * k, 0.004 * k]), [mx(0.85), low + 0.041 * k, B[2] - 0.016 * w], 0.0405 * w, 0.0335 * w * (0.6 + 0.4 * t), K), cutAt(ball(c, [mx(1.05), low + 0.03 * k * t, B[2] + 0.02 * w], [0.0435 * w * t, 0.0345 * k * t, (0.05 + (S.long ?? 0) * 0.6) * w], K)))
    if (S.long) blobs.push(limb(c, [mx(1), low + 0.028 * k, B[2] + 0.05 * w], [mx(1), low + 0.062 * k, B[2] + (0.075 + S.long) * w], 0.022 * k, 0.005 * k, 0.02 * k))
    if (high > 0) { const top = mix(A, C, high), r = (0.036 + 0.018 * Math.min(1, high * 1.5)) * f.t * S.wide + Math.max(over, 0.004 * k) + 0.007 * k; if (high > 0.3) f.shaft = Math.max(f.shaft, r + 0.01 * k); blobs.push({ ...limb(c, top, add(A, [0, 0.01 * k, 0]), r, 0.042 * f.t + 0.006 * k, 0.05 * k), cut: [0, 0.007 * k] }); if (S.cuff && o.cuff) { const l = size(sub(C, A)); band(trim, cuff(f, blobs, c, A, C, high - 0.018 * k / l, 20), 0.04 * k, 0.007 * k, { closed: true }) } }
    else blobs.push({ ...ball(c, add(A, [0, (0.085 + high * 0.2) * k, 0.012 * k]), [0.034 * w + over, 0.05 * k, 0.05 * w + over], 0.008 * k), carve: true })
    blobs.push({ form: 'box', bone: c, at: [mx(0.5), y - 0.1 * k, (A[2] + B[2]) / 2], r: [0.13 * w, 0.1 * k, 0.3 * w], round: 0.002 * k, k: 0.002 * k, carve: true }) // it ends on its sole, however broad his feet are
    if (S.laces && o.laces) for (let j = 0; j < 3; j++) { const p = mix([mx(0.85), low + 0.041 * k, B[2] - 0.016 * w], add(A, [0, 0.0 * k, 0.004 * k]), 0.12 + j * 0.24), d = unit([0, 0.84, 0.54]); band(trim, [-1, -0.4, 0.4, 1].map((q) => { const a = q * 0.62, out: V3 = unit([Math.sin(a), d[1] * Math.cos(a), d[2] * Math.cos(a)]); return { p: add(p, out, (0.036 + 0.0045 * j) * w), out } }), 0.0068 * k, 0.0032 * k) }
    // The sole: an outline laid on the ground, thicker at the heel.
    const n = 30, long = 0.056 + (S.long ?? 0) * 0.75, line = Array.from({ length: n }, (_, q): [number, number] => { const a = q / n * Math.PI * 2, sz = Math.cos(a), sx = Math.sin(a), front = sz > 0, z = front ? B[2] + 0.012 * w + sz * (long * w) : A[2] + 0.004 * w + sz * 0.052 * w, wide = front ? 0.0455 * t * Math.pow(Math.abs(sx), 0.8) : 0.0395 * Math.pow(Math.abs(sx), 0.75); return [(front ? mx(1.05) : A[0]) + Math.sign(sx) * wide * w, z] })
    // Between heel and ball its sides run straight: two more points on each.
    const both = line.slice(), rows: [number, number, number][] = [[0.97, S.sole + 0.004, 0.6], [1.045, S.sole, 0.5], [1.05, S.sole * 0.35, -0.1], [0.99, 0, -0.7]], mid: [number, number] = [mx(0.55), (A[2] + B[2]) / 2], from = soles.n
    rows.forEach(([e, h, ny]) => both.forEach(([px, pz]) => { const dx = px - mid[0], dz = pz - mid[1], u = unit([dx, 0, dz * 0.4]); soles.corner([mid[0] + dx * e, low + h * k, mid[1] + dz * e], unit([u[0], ny, u[2]])) })); for (let j = 0; j + 1 < rows.length; j++) for (let q = 0; q < n; q++) { const a = from + j * n + q, b = from + j * n + (q + 1) % n; soles.quad(a, b, b + n, a + n) }
    const under = soles.corner([mid[0], low, mid[1]], [0, -1, 0]); for (let q = 0; q < n; q++) soles.tri(under, from + 3 * n + q, from + 3 * n + (q + 1) % n)
  }
  f.layer({ region, c: o.c, rough: st.rough, metal: st.metal, stuff: st.id, blobs, h: 0.0115, even: !f.feet[0] && !f.feet[1], covers: true, deep: [0.35, 0.28, 0.3] }); f.patch({ region: f.region('soles', o.sole), c: o.sole, rough: 0.9, stuff: 0, ...soles.arrays, dim: false }); if (trim.n) f.patch({ region, c: o.cuff ?? o.laces ?? shade(o.c, 0.8), rough: 0.8, stuff: STUFF.leather.id, ...trim.arrays }); return { low: 0 }
}
