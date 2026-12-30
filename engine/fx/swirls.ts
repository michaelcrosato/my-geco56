// Two small blocks of noise that repeat, for air that moves: each takes a slow phone thirty milliseconds, which every game would wait for at its opening. So the thread beside it makes them, and until they are here the air stands still.
import { aside, here } from '../core/aside'
import { Rng } from '../core/math'

/** Curling directions, 32 points a side, three numbers each: where sparks and smoke are carried. */
export function curls(): Float32Array {
  const N = 32, W = N - 1, r = new Rng('swirl'), pot = [0, 1, 2].map(() => { const p = new Float32Array(N * N * N); for (let i = 0; i < p.length; i++) p[i] = r.next() - 0.5; return p }), row = new Float32Array(N + 6)
  // Each is made soft along all three ways, twice: rows of numbers that lie 1, N and N * N apart, and go on at the other end.
  for (const p of pot) for (let pass = 0; pass < 2; pass++) for (const step of [1, N, N * N]) for (let u = 0; u < N * N; u++) {
    const from = step === 1 ? u * N : step === N ? (u >> 5) * N * N + (u & W) : u; let sum = 0; for (let i = 0; i < N + 6; i++) row[i] = p[from + (i - 3 & W) * step]
    for (let i = 0; i < 6; i++) sum += row[i]; for (let i = 0; i < N; i++) { sum += row[i + 6]; p[from + i * step] = sum / 7; sum -= row[i] } // seven at a time: one comes, one goes
  }
  const out = new Float32Array(N * N * N * 3), [a, b, c] = pot; let sum = 0
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 3) {
    const q = (z * N + y) * N, X = q + (x + 1 & W), x0 = q + (x - 1 & W), Y = (z * N + (y + 1 & W)) * N + x, y0 = (z * N + (y - 1 & W)) * N + x, Z = ((z + 1 & W) * N + y) * N + x, z0 = ((z - 1 & W) * N + y) * N + x
    out[i] = c[Y] - c[y0] - (b[Z] - b[z0]); out[i + 1] = a[Z] - a[z0] - (c[X] - c[x0]); out[i + 2] = b[X] - b[x0] - (a[Y] - a[y0]); sum += out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2
  }
  const k = 1 / Math.sqrt(sum / (N * N * N)); for (let i = 0; i < out.length; i++) out[i] *= k
  return out
}
/** Soft hills of three sizes, 32 points a side, 0..255: swirls in dust and fog. */
export function drifts(n = 32): Uint8Array<ArrayBuffer> {
  const r = new Rng('swirls'), out = new Float32Array(n ** 3), at = new Uint8Array(n), to = new Uint8Array(n), much = new Float64Array(n); let amp = 1
  for (const cells of [4, 8, 16]) { // hills of three sizes: drawn out along x, then along y, then along z
    const dots = new Float32Array(cells ** 3); for (let i = 0; i < dots.length; i++) dots[i] = r.next(); for (let i = 0; i < n; i++) { const p = i * cells / n, f = Math.floor(p), t = p - f; at[i] = f; to[i] = f + 1 & cells - 1; much[i] = t * t * (3 - 2 * t) }
    const rows = new Float64Array(cells * cells * n), sheets = new Float64Array(cells * n * n)
    for (let j = 0, i = 0; j < cells * cells; j++) for (let x = 0; x < n; x++, i++) { const a = much[x]; rows[i] = dots[j * cells + at[x]] * (1 - a) + dots[j * cells + to[x]] * a }
    for (let z = 0, i = 0; z < cells; z++) for (let y = 0; y < n; y++) { const b = much[y], c = 1 - b, p = (z * cells + at[y]) * n, q = (z * cells + to[y]) * n; for (let x = 0; x < n; x++, i++) sheets[i] = rows[p + x] * c + rows[q + x] * b }
    for (let z = 0, i = 0; z < n; z++) { const b = much[z], c = 1 - b, p = at[z] * n * n, q = to[z] * n * n; for (let x = 0; x < n * n; x++, i++) out[i] += amp * (sheets[p + x] * c + sheets[q + x] * b) } amp *= 0.5
  }
  let lo = Infinity, hi = -Infinity; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v } const all = new Uint8Array(out.length); for (let i = 0; i < all.length; i++) all[i] = (out[i] - lo) / (hi - lo) * 255; return all
}
const MAKE = { curls, drifts }; export type Block = keyof typeof MAKE
/** @internal What the thread runs. */ export const block = (what: Block) => MAKE[what]()
/** A block, all zeros at first. hold: somebody takes pictures step by step, and every one has to be the same. done: it is filled. */
export function filled<T extends Float32Array | Uint8Array>(what: Block, to: T, hold: boolean, done?: () => void): T {
  const put = (got: any = MAKE[what]()) => { to.set(got); done?.() }; if (hold) put(); else void Promise.race([here, new Promise((r) => setTimeout(r, 4000))]).then(() => { if (!aside('block', what, put)) put() }); return to
}
