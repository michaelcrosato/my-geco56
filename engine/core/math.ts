import { Vector3, Color, Quaternion } from 'three'
import { fail } from './errors'

export { Vector3 as Vec3, Color, Quaternion as Quat }
/** A place: [x, y, z], [x, z] (on the ground), a Vector3, or anything with a pos. */
export type Place = [number, number, number] | [number, number] | { x: number; y: number; z: number } | { pos: Vector3 }
/** A colour: '#ff8800', 'gold', 0xff8800 or a three.js Color. */
export type Tint = string | number | Color

export const TAU = Math.PI * 2
export const clamp = (v: number, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const remap = (v: number, a: number, b: number, c = 0, d = 1) => c + (d - c) * clamp((v - a) / (b - a))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Moves a towards b by at most step. */
export const approach = (a: number, b: number, step: number) => a < b ? Math.min(a + step, b) : Math.max(a - step, b)
/** Frame-rate independent smoothing: rate is roughly "how many times per second it closes the gap". */
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt)
/** Degrees to radians. All angles in the engine are radians except a camera's fov. */
export const deg = (d: number) => d * Math.PI / 180
/** Wraps an angle to -PI..PI. */
export const wrapAngle = (a: number) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI }
/** Shortest signed turn from a to b. */
export const angleTo = (a: number, b: number) => wrapAngle(b - a)
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + angleTo(a, b) * (1 - Math.exp(-rate * dt))
/** The yaw that faces along (x, z). Yaw 0 looks along +Z, as three.js lookAt does. */
export const yawOf = (x: number, z: number) => Math.atan2(x, z)
export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

/** Reads any kind of place into a Vector3. Two numbers mean x and z; ground() gives the height. */
export function toVec(p: Place, out = new Vector3(), ground?: (x: number, z: number) => number, where = 'position'): Vector3 {
  if (Array.isArray(p)) {
    if (p.length === 2) out.set(p[0], ground ? ground(p[0], p[1]) : 0, p[1])
    else if (p.length === 3) out.set(p[0], p[1], p[2])
    else fail(`${where}: ${JSON.stringify(p)} is not a place.`, 'Use [x, y, z], or [x, z] to put it on the ground.')
  } else if (p && typeof p === 'object') {
    const e = p as any, q: any = e.pos ? e.parent?.pos ? e.place : e.pos : e // who rides or is carried counts pos from what carries him
    if (typeof q.x !== 'number' || typeof q.z !== 'number') fail(`${where}: that object has no x and z.`, 'Use [x, y, z], [x, z], a Vector3 or an entity.')
    out.set(q.x, q.y ?? 0, q.z)
  } else fail(`${where}: got ${String(p)}.`, 'Use [x, y, z], or [x, z] to put it on the ground.')
  if (Number.isNaN(out.x + out.y + out.z)) fail(`${where}: the position has NaN in it (${out.x}, ${out.y}, ${out.z}).`, 'A calculation before this went wrong, often undefined + number or 0 / 0.')
  return out
}
/** A speed, as a vector or as [x, y, z]. Anything else stops here: a number that is none makes whatever moves by it vanish without a word. */
export function toSpeed(v: Vector3 | [number, number, number] | { x: number; y: number; z: number }, where: string, out = new Vector3()): Vector3 {
  const q = v as any, [x, y, z] = Array.isArray(q) ? q : [q?.x, q?.y, q?.z]
  if (![x, y, z].every(Number.isFinite)) fail(`${where}() needs a speed in three directions, it got ${v === undefined ? 'nothing' : JSON.stringify(v)}.`, 'Give metres per second as [x, y, z] or as a vector: [0, 8, 0] is straight up.')
  return out.set(x, y, z)
}
export const toColor = (c: Tint, out = new Color()) => c instanceof Color ? out.copy(c) : out.set(c as any)

// ---- random numbers ----
/** A seeded random source. The same seed always gives the same numbers. */
export class Rng {
  private a = 0; private b = 0; private c = 0; private d = 0
  constructor(seed: number | string = 1) { this.seed(seed) }
  seed(seed: number | string) {
    let h = 1779033703 ^ String(seed).length
    for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19) }
    const next = () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0 }
    this.a = next(); this.b = next(); this.c = next(); this.d = next()
    for (let i = 0; i < 12; i++) this.next()
  }
  /** Where the dice stand: whoever puts it back rolls the same numbers again. */
  get state(): [number, number, number, number] { return [this.a, this.b, this.c, this.d] } set state(s) { [this.a, this.b, this.c, this.d] = s }
  /** 0 up to but not including 1. */
  next = () => {
    const t = (((this.a + this.b) | 0) + this.d) | 0
    this.d = (this.d + 1) | 0; this.a = this.b ^ (this.b >>> 9); this.b = (this.c + (this.c << 3)) | 0
    this.c = (this.c << 21) | (this.c >>> 11); this.c = (this.c + t) | 0
    return (t >>> 0) / 4294967296
  }
  range(lo: number, hi: number) { return lo + (hi - lo) * this.next() }
  /** A whole number from lo to hi, both included. */
  int(lo: number, hi: number) { return Math.floor(lo + (hi - lo + 1) * this.next()) }
  chance(p: number) { return this.next() < p }
  pick<T>(list: readonly T[]): T { if (!list.length) fail('pick() was given an empty list.', 'Check the list has something in it first.'); return list[Math.floor(this.next() * list.length)] }
  shuffle<T>(list: T[]): T[] { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] } return list }
  /** Picks a key of { name: weight }. */
  weighted<K extends string>(weights: Record<K, number>): K {
    const keys = Object.keys(weights) as K[]; let r = this.next() * keys.reduce((s, k) => s + weights[k], 0)
    for (const k of keys) if ((r -= weights[k]) < 0) return k
    return keys[keys.length - 1]
  }
  /** Rough bell curve around 0, mostly within -1..1. */
  bell() { return (this.next() + this.next() + this.next()) / 1.5 - 1 }
  save() { return [this.a, this.b, this.c, this.d] }
  load(s: number[]) { [this.a, this.b, this.c, this.d] = s }
}
/** For looks only (particles, camera shake). Never use it for anything that affects play. */
export const fxRng = new Rng('fx')

// ---- noise ----
const PERM = new Uint8Array(512)
{ const r = new Rng(1971), p = Array.from({ length: 256 }, (_, i) => i); r.shuffle(p); for (let i = 0; i < 512; i++) PERM[i] = p[i & 255] }
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
/** Slopes, straight from the table of dice: which one it is nobody can guess, a processor neither, so nothing here asks. */
const slopes = (n: number, of: (h: number, k: number) => number) => { const t = new Float64Array(512 * n); for (let i = 0; i < 512; i++) for (let k = 0; k < n; k++) t[i * n + k] = of(PERM[i], k); return t }
const S2 = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1.4142, 0], [-1.4142, 0], [0, 1.4142], [0, -1.4142]], G2 = slopes(2, (h, k) => S2[h & 7][k])
const G3 = slopes(3, (h, k) => { h &= 15; const u = h < 8 ? 0 : 1, v = h < 4 ? 1 : h === 12 || h === 14 ? 0 : 2; return (k === u ? h & 1 ? -1 : 1 : 0) + (k === v ? h & 2 ? -1 : 1 : 0) })
/** Smooth noise, about -1..1. */
export function noise2(x: number, y: number, seed = 0): number {
  const s = seed * 131 & 255, X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y
  const u = fade(x), v = fade(y), A = PERM[(X + s) & 255] + (Y & 255), B = PERM[(X + 1 + s) & 255] + (Y & 255), a = A * 2, b = B * 2, c = ((A + 1) & 511) * 2, d = ((B + 1) & 511) * 2, p = x - 1, q = y - 1
  const m = G2[a] * x + G2[a + 1] * y, n = G2[c] * x + G2[c + 1] * q, k = m + (G2[b] * p + G2[b + 1] * y - m) * u; return k + (n + (G2[d] * p + G2[d + 1] * q - n) * u - k) * v
}
export function noise3(x: number, y: number, z: number): number {
  const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z), X = fx & 255, Y = fy & 255, Z = fz & 255; x -= fx; y -= fy; z -= fz
  const u = fade(x), v = fade(y), w = fade(z), A = PERM[X] + Y, B = PERM[X + 1] + Y, a = (PERM[A] + Z) * 3, c = (PERM[A + 1] + Z) * 3, b = (PERM[B] + Z) * 3, d = (PERM[B + 1] + Z) * 3, p = x - 1, q = y - 1, r = z - 1
  const k = G3[a] * x + G3[a + 1] * y + G3[a + 2] * z, l = G3[c] * x + G3[c + 1] * q + G3[c + 2] * z, m = k + (G3[b] * p + G3[b + 1] * y + G3[b + 2] * z - k) * u, near = m + (l + (G3[d] * p + G3[d + 1] * q + G3[d + 2] * z - l) * u - m) * v
  const K = G3[a + 3] * x + G3[a + 4] * y + G3[a + 5] * r, L = G3[c + 3] * x + G3[c + 4] * q + G3[c + 5] * r, M = K + (G3[b + 3] * p + G3[b + 4] * y + G3[b + 5] * r - K) * u; return near + (M + (L + (G3[d + 3] * p + G3[d + 4] * q + G3[d + 5] * r - L) * u - M) * v - near) * w
}
/** Layered noise, about -1..1. */
export function fbm(x: number, y: number, octaves = 5, seed = 0, gain = 0.5, lacunarity = 2.03): number {
  let sum = 0, amp = 1, norm = 0
  for (let i = 0; i < octaves; i++) { sum += amp * noise2(x, y, seed + i * 7); norm += amp; amp *= gain; x = x * lacunarity + 17.3; y = y * lacunarity - 9.1 }
  return sum / norm
}
/** Sharp mountain ridges, 0..1. */
export function ridged(x: number, y: number, octaves = 5, seed = 0): number {
  let sum = 0, amp = 0.5, prev = 1
  for (let i = 0; i < octaves; i++) { let n = 1 - Math.abs(noise2(x, y, seed + i * 7)); n *= n; sum += n * amp * prev; prev = n; amp *= 0.5; x = x * 2.03 + 11.7; y = y * 2.03 - 5.3 }
  return clamp(sum * 1.15)
}

// ---- easing ----
export const EASES = {
  linear: (t: number) => t,
  in: (t: number) => t * t * t, out: (t: number) => 1 - (1 - t) ** 3, inOut: (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  back: (t: number) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2 },
  elastic: (t: number) => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * TAU / 3) + 1,
  bounce: (t: number) => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + 0.75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + 0.9375 : n * (t -= 2.625 / d) * t + 0.984375 },
  sine: (t: number) => 0.5 - Math.cos(t * Math.PI) / 2,
}
export type Ease = keyof typeof EASES
