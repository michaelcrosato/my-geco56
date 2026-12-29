// Grows a skinned mesh from blobs: simple shapes, smoothly joined, sampled on a grid and turned into triangles
// (surface nets on one half, mirrored), then pulled exactly onto the surface. Knows nothing about creatures.
import { noise3 } from '../core/math'

export type V3 = [number, number, number]
/** A blob's form: ball (ellipsoid), limb (tapered capsule from a to b), box (rounded), ring (torus around its y axis). */
export type Form = 'ball' | 'limb' | 'box' | 'ring'
export interface Blob {
  form: Form
  /** Centre; for a limb its first end. */ at: V3
  /** Second end of a limb. */ to?: V3
  /** Radii of a ball, half sizes of a box, [start, end] radii of a limb, [ring, tube] radii of a ring. */ r: number[]
  /** Turn in radians, x then y then z. */ rot?: V3
  /** How softly it joins what is already there. */ k?: number
  /** Edge rounding of a box. */ round?: number
  /** Squeezes a limb along its own z axis: 0.5 is half as thick, 3 three times. */ flat?: number
  /** Lengthwise ribs, as on a pumpkin: [count, depth]. */ ribs?: [number, number]
  /** Cuts everything below this height of its own frame: [height, softness, waves round the edge, their depth]. */ cut?: [number, number, number?, number?]
  /** Hollows out instead of adding. */ carve?: boolean; /** A detail only the finest level shows. */ fine?: boolean
  bone: number
  /** A second bone that takes over from the point `from` to the point `till`. */ bone2?: number; from?: V3; till?: V3
}
/** A piece with hard edges, laid on top: eyes, noses, horns, claws. */
export interface Piece { pos: number[]; nor: number[]; uv: number[]; idx: number[]; /** kind, palette colour, side or flavour */ code: V3; bone: number; bone2?: number; /** weight of bone2 per vertex */ mix?: number[]; /** smallest level of detail that leaves it out */ drop?: number; /** Where it grows from the skin: it then moves as the skin does there. */ root?: V3 }
export interface Shape {
  blobs: Blob[]
  /** Colour regions, one list per layer: a layer covers whatever its blobs cover. */ paint: Blob[][]
  /** The pattern is let into the second colour instead of lying on the main one. */ inlay?: boolean
  /** Extra colour distances (stripes, spots, patches): positive inside. Called per vertex for the pattern layer. */ pattern?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number
  pieces: (level: number) => Piece[]
  /** Unevenness of the surface. */ rocky?: number
  /** A bone without skin of its own: pieces on it move as the skin under them does. */ guest?: number
  /** Places without fur: centre and radius. */ bald?: [V3, number][]
  /** Index of the bone on the other side, per bone. */ mirror: number[]
}

const T = new Float64Array(4), N = 40, FORMS: Record<Form, number> = { ball: 0, limb: 1, box: 2, ring: 3 }
/** Blobs packed into numbers, for speed. */
export class Field {
  readonly d: Float64Array; readonly n: number; readonly reach: Float64Array; /** A ball round each blob, to skip those too far away to matter. */ private hull: Float64Array; private plain = true
  constructor(blobs: Blob[], thin = 0, /** Makes the surface uneven, like rock. */ readonly rocky = 0) {
    if (rocky) this.plain = false
    this.n = blobs.length; const d = this.d = new Float64Array(this.n * N); this.reach = new Float64Array(this.n); this.hull = new Float64Array(this.n * 4)
    blobs.forEach((b, i) => {
      const o = i * N; d[o] = FORMS[b.form]; d[o + 1] = b.at[0]; d[o + 2] = b.at[1]; d[o + 3] = b.at[2]
      let m: number[]
      const r = b.r.map((x) => Math.max(x, thin))
      if (b.form === 'limb') {
        const t = b.to!, x = t[0] - b.at[0], y = t[1] - b.at[1], z = t[2] - b.at[2], l = Math.hypot(x, y, z) || 1e-6
        m = frameAlong([x / l, y / l, z / l], b.rot?.[1] ?? 0); d[o + 13] = r[0]; d[o + 14] = r[1] ?? r[0]; d[o + 15] = l; d[o + 18] = b.flat ?? 1; d[o + 27] = b.carve ? 0 : thin * 0.9
        this.reach[i] = l + Math.max(r[0], r[1] ?? r[0])
      } else {
        m = eulerRows(b.rot); if (b.form === 'ring') { d[o + 13] = b.r[0]; d[o + 14] = r[1]; this.reach[i] = b.r[0] + r[1] }
        else if (b.form === 'box') { const c = Math.min(b.round ?? 0.03, ...r); d[o + 13] = r[0] - c; d[o + 14] = r[1] - c; d[o + 15] = r[2] - c; d[o + 17] = c; this.reach[i] = Math.hypot(r[0], r[1], r[2]) }
        else { d[o + 13] = 1 / r[0]; d[o + 14] = 1 / r[1]; d[o + 15] = 1 / r[2]; d[o + 17] = -Math.min(r[0], r[1], r[2]); this.reach[i] = Math.max(r[0], r[1], r[2]) }
      }
      for (let k = 0; k < 9; k++) d[o + 4 + k] = m[k]
      d[o + 16] = b.k ?? 0.05; d[o + 19] = b.carve ? 1 : 0
      if (b.ribs) { d[o + 20] = b.ribs[0]; d[o + 21] = b.ribs[1] }
      const c = b.to ? [(b.at[0] + b.to[0]) / 2, (b.at[1] + b.to[1]) / 2, (b.at[2] + b.to[2]) / 2] : b.at; this.hull.set([c[0], c[1], c[2], b.to ? d[o + 15] / 2 + Math.max(r[0], r[1] ?? r[0]) : this.reach[i]], i * 4); if (b.ribs || b.cut?.[2]) this.plain = false
      if (b.cut) { d[o + 22] = 1; d[o + 23] = b.cut[0]; d[o + 24] = b.cut[1]; d[o + 25] = b.cut[2] ?? 0; d[o + 26] = b.cut[3] ?? 0 }
    })
  }
  /** Signed distance to one blob (close to exact near its surface). */
  one(i: number, x: number, y: number, z: number): number {
    const d = this.d, o = i * N, px = x - d[o + 1], py = y - d[o + 2], pz = z - d[o + 3]
    let a = d[o + 4] * px + d[o + 5] * py + d[o + 6] * pz, b = d[o + 7] * px + d[o + 8] * py + d[o + 9] * pz, c = d[o + 10] * px + d[o + 11] * py + d[o + 12] * pz, v: number; T[0] = a; T[1] = b; T[2] = c; T[3] = 0
    const form = d[o]
    if (form === 0) {
      const u = a * d[o + 13], w = b * d[o + 14], q = c * d[o + 15], k0 = Math.sqrt(u * u + w * w + q * q), u2 = u * d[o + 13], w2 = w * d[o + 14], q2 = q * d[o + 15], k1 = Math.sqrt(u2 * u2 + w2 * w2 + q2 * q2)
      v = k1 < 1e-9 ? d[o + 17] : k0 * (k0 - 1) / k1; if (v < d[o + 17]) v = d[o + 17]
      if (d[o + 20] > 0) { const h = Math.sqrt(u * u + q * q), t = Math.atan2(c, a) * d[o + 20] * 0.5; const g = 1 - Math.sqrt(Math.sin(t) ** 2 + 0.012); v += d[o + 21] * g * g * Math.min(1, h * 1.6) }
    } else if (form === 1) {
      const l = d[o + 15]; let t = b / l, f = d[o + 18]; t = t < 0 ? 0 : t > 1 ? 1 : t; b -= t * l; const r = d[o + 13] + (d[o + 14] - d[o + 13]) * t * t * (3 - 2 * t); if (f < 1) { f = Math.max(f, Math.min(1, d[o + 27] / r)); c /= f } else if (f > 1) { c /= f; f = 1 }
      v = (Math.sqrt(a * a + b * b + c * c) - r) * f
    } else if (form === 2) {
      a = Math.abs(a) - d[o + 13]; b = Math.abs(b) - d[o + 14]; c = Math.abs(c) - d[o + 15]
      const m = Math.max(a, b, c), a0 = a > 0 ? a : 0, b0 = b > 0 ? b : 0, c0 = c > 0 ? c : 0
      v = Math.sqrt(a0 * a0 + b0 * b0 + c0 * c0) + (m < 0 ? m : 0) - d[o + 17]
    } else { const h = Math.sqrt(a * a + c * c) - d[o + 13]; v = Math.sqrt(h * h + b * b) - d[o + 14] }
    if (d[o + 22] > 0) { const e = d[o + 23] + (d[o + 25] > 0 ? d[o + 26] * Math.cos(Math.atan2(c, a) * d[o + 25]) : 0) - (form === 1 ? d[o + 7] * px + d[o + 8] * py + d[o + 9] * pz : b), k = d[o + 24], h = Math.max(k - Math.abs(v - e), 0) / (k || 1); if (e > v) T[3] = 1; v = Math.max(v, e) + h * h * h * k / 6 }
    return v
  }
  /** The joined field over a list of blobs. */
  at(x: number, y: number, z: number, list: ArrayLike<number>, n = list.length): number {
    let v = 1e3; const d = this.d, H = this.hull
    for (let j = 0; j < n; j++) {
      const i = list[j], o = i * N, k = d[o + 16], q = i * 4, X = x - H[q], Y = y - H[q + 1], Z = z - H[q + 2], carve = d[o + 19] > 0, far = H[q + 3] + (carve ? k - v : v + k)
      if (far <= 0 || X * X + Y * Y + Z * Z > far * far) { if (v < 900 || carve) continue }
      const e = this.one(i, x, y, z)
      if (carve) { const h = Math.max(k - Math.abs(v + e), 0) / k; v = Math.max(v, -e) + h * h * h * k / 6; continue }
      const g = v - e; if (g >= k) v = e; else if (g > -k) { const h = (k - (g < 0 ? -g : g)) / k; v = (g > 0 ? e : v) - h * h * h * k / 6 }
    }
    return this.rocky ? v + this.rocky * (noise3(x * 8.3 + 7, y * 8.3, z * 8.3) + 0.5 * noise3(x * 17 + 3, y * 17, z * 17)) : v
  }
  /** Value and slope at once: g gets the direction, the value is returned. Four times cheaper than feeling around. */
  slope(x: number, y: number, z: number, list: ArrayLike<number>, g: Float64Array, e: number): number {
    if (!this.plain) { const a = this.at(x + e, y - e, z - e, list), b = this.at(x - e, y - e, z + e, list), c = this.at(x - e, y + e, z - e, list), d = this.at(x + e, y + e, z + e, list), s = 1 / (4 * e); g[0] = (a - b - c + d) * s; g[1] = (-a - b + c + d) * s; g[2] = (-a + b - c + d) * s; return (a + b + c + d) * 0.25 }
    let v = 1e3, vx = 0, vy = 0, vz = 0; const D = this.d, H = this.hull, n = list.length
    for (let j = 0; j < n; j++) {
      const i = list[j], o = i * N, k = D[o + 16], q = i * 4, X = x - H[q], Y = y - H[q + 1], Z = z - H[q + 2], carve = D[o + 19] > 0, far = H[q + 3] + (carve ? k - v : v + k)
      if (far <= 0 || X * X + Y * Y + Z * Z > far * far) { if (v < 900 || carve) continue }
      let w = this.one(i, x, y, z), a = T[0], b = T[1], c = T[2]; const form = D[o]
      if (T[3] > 0.5) { a = 0; b = -1; c = 0 }
      else if (form === 0) { a *= D[o + 13] * D[o + 13]; b *= D[o + 14] * D[o + 14]; c *= D[o + 15] * D[o + 15] }
      else if (form === 1) { const l = D[o + 15], u = b / l, t = u < 0 ? 0 : u > 1 ? 1 : u, f = Math.max(D[o + 18], Math.min(1, D[o + 27] / (D[o + 13] + (D[o + 14] - D[o + 13]) * t * t * (3 - 2 * t)))); b -= t * l; c /= f; const r = Math.sqrt(a * a + b * b + c * c) || 1e-9; a /= r; b = b / r - (D[o + 14] - D[o + 13]) * 6 * t * (1 - t) / l; c /= r * f }
      else if (form === 2) { const p = Math.abs(a) - D[o + 13], s = Math.abs(b) - D[o + 14], t = Math.abs(c) - D[o + 15], m = Math.max(p, s, t); if (m <= 0) { a = p === m ? Math.sign(a) : 0; b = p !== m && s === m ? Math.sign(b) : 0; c = p !== m && s !== m ? Math.sign(c) : 0 } else { a = p > 0 ? p * Math.sign(a) : 0; b = s > 0 ? s * Math.sign(b) : 0; c = t > 0 ? t * Math.sign(c) : 0 } }
      else { const h = Math.sqrt(a * a + c * c) || 1e-9, f = (h - D[o + 13]) / h; a *= f; c *= f }
      const r = 1 / (Math.sqrt(a * a + b * b + c * c) || 1e-9); a *= r; b *= r; c *= r
      let gx = D[o + 4] * a + D[o + 7] * b + D[o + 10] * c, gy = D[o + 5] * a + D[o + 8] * b + D[o + 11] * c, gz = D[o + 6] * a + D[o + 9] * b + D[o + 12] * c
      // The share of each side in the join is how much the joined value follows it.
      if (carve) { w = -w; gx = -gx; gy = -gy; gz = -gz; const h = Math.max(k - Math.abs(v - w), 0) / k, s = h * h * 0.5, t = w > v ? 1 - s : s; v = Math.max(v, w) + h * h * h * k / 6; vx += (gx - vx) * t; vy += (gy - vy) * t; vz += (gz - vz) * t; continue }
      const h = Math.max(k - Math.abs(v - w), 0) / k, s = h * h * 0.5, t = w < v ? 1 - s : s; v = Math.min(v, w) - h * h * h * k / 6; vx += (gx - vx) * t; vy += (gy - vy) * t; vz += (gz - vz) * t
    }
    g[0] = vx; g[1] = vy; g[2] = vz; return v
  }
  /** Those that count within r of a place. */
  near(x: number, y: number, z: number, r: number): Int32Array { const l: number[] = [], H = this.hull; for (let i = 0; i < this.n; i++) { const q = i * 4, m = H[q + 3] + this.d[i * N + 16] + r; if ((x - H[q]) ** 2 + (y - H[q + 1]) ** 2 + (z - H[q + 2]) ** 2 < m * m) l.push(i) } return Int32Array.from(l) }
  private every?: Int32Array; /** The numbers of all of them. */ get all(): Int32Array { return this.every ??= Int32Array.from({ length: this.n }, (_, i) => i) }
  k(i: number) { return this.d[i * N + 16] }
  carves(i: number) { return this.d[i * N + 19] > 0 }
}
/** Rows of the matrix that turns world directions into a frame whose y axis runs along d. */
function frameAlong(d: V3, twist: number): number[] {
  // z stays as close to the world's z as it can, so flat limbs lie the way you expect.
  let z: V3 = Math.abs(d[2]) > 0.95 ? [0, -Math.sign(d[2]), 0] : [0, 0, 1]
  let x: V3 = norm(cross(d, z)); z = cross(x, d)
  if (twist) { const c = Math.cos(twist), s = Math.sin(twist); const x2: V3 = [x[0] * c + z[0] * s, x[1] * c + z[1] * s, x[2] * c + z[2] * s]; z = [z[0] * c - x[0] * s, z[1] * c - x[1] * s, z[2] * c - x[2] * s]; x = x2 }
  return [...x, ...d, ...z]
}
/** Rows of the inverse of a turn by x, then y, then z. */
function eulerRows(r?: V3): number[] {
  if (!r) return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const X = turn([1, 0, 0], r), Y = turn([0, 1, 0], r), Z = turn([0, 0, 1], r); return [...X, ...Y, ...Z]
}
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
/** Turns a vector about x, then y, then z. */
export function turn(v: V3, r?: V3): V3 {
  let [x, y, z] = v; if (!r) return [x, y, z]
  let c = Math.cos(r[0]), s = Math.sin(r[0]);[y, z] = [y * c - z * s, y * s + z * c]
  c = Math.cos(r[1]); s = Math.sin(r[1]);[x, z] = [x * c + z * s, -x * s + z * c]
  c = Math.cos(r[2]); s = Math.sin(r[2]);[x, y] = [x * c - y * s, x * s + y * c]
  return [x, y, z]
}
export const flip = (v: V3): V3 => [-v[0], v[1], v[2]]
/** The same blob on the other side of the body. */
export const flipBlob = (b: Blob, mirror: number[]): Blob => ({ ...b, at: flip(b.at), to: b.to && flip(b.to), rot: b.form === 'limb' ? b.rot && [b.rot[0], -b.rot[1], b.rot[2]] : b.rot && [b.rot[0], -b.rot[1], -b.rot[2]], from: b.from && flip(b.from), till: b.till && flip(b.till), bone: mirror[b.bone], bone2: b.bone2 === undefined ? undefined : mirror[b.bone2] })

/** Walks from a point along a direction until it meets the surface. */
export function march(f: Field, from: V3, dir: V3, max = 2): V3 | null {
  const { all } = f, d = norm(dir); let t = 0
  for (let i = 0; i < 90 && t < max; i++) { const v = f.at(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t, all); if (v < 0.0006) return add(from, d, t); t += Math.max(0.0012, v * 0.8) }
  return null
}
export function slope(f: Field, p: V3, e = 0.004): V3 {
  const { all } = f, g = (x: number, y: number, z: number) => f.at(p[0] + x, p[1] + y, p[2] + z, all)
  return norm([g(e, 0, 0) - g(-e, 0, 0), g(0, e, 0) - g(0, -e, 0), g(0, 0, e) - g(0, 0, -e)])
}

const BLOCK = 4, SKIN = 0.085, SKY = [0.045, 0.62, 0.11, 0.38, 0.24, 0.26]
/** Everything a level of detail needs to be drawn, in plain lists: see form() in creature-draw.ts for what they mean. ball: what it fits in, middle and radius. */
export interface Net { pos: Float32Array; nor: Int8Array; bone: Uint8Array; wei: Uint8Array; pai: Int8Array; par: Uint8Array; uv: Int16Array; idx: Uint16Array | Uint32Array; ball: [number, number, number, number] }
/** The skin of a field: n corners, where they are and which way they face, the blobs near each, squares of four corners, whether a corner lies in the middle of the body, and the box round all of it (y, then z). */
export interface Hide { n: number; at: Float64Array; way: Float64Array; near: Int32Array[]; quads: number[]; seam: number[]; box: [number, number, number, number] }
/** Finds it in cells of h metres. half: only where x is above 0, for whoever is alike on both sides. wants: does anybody need what lies within r metres of a place? */
export function hide(f: Field, blobs: readonly Blob[], h: number, half = true, part?: { /** It lies within r of c, or of the line from there to e. */ c?: V3; e?: V3; r?: number; wants(x: number, y: number, z: number, r: number): boolean }): Hide {
  const nb = f.n
  // The box it fits in.
  let x0 = half ? 0 : 1e9, hx = half ? 0 : -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
  blobs.forEach((b, i) => { if (b.carve) return; const r = b.form === 'limb' ? Math.max(b.r[0], b.r[1] ?? 0, h) : f.reach[i]; for (const p of b.to ? [b.at, b.to] : [b.at]) { if (!half) x0 = Math.min(x0, p[0] - r); hx = Math.max(hx, p[0] + r); y0 = Math.min(y0, p[1] - r); y1 = Math.max(y1, p[1] + r); z0 = Math.min(z0, p[2] - r); z1 = Math.max(z1, p[2] + r) } })
  if (part?.c) { const { c, e = c, r = 0 } = part, m = r + h * 2, lo = (i: number) => Math.min(c[i], e[i]) - m, hi = (i: number) => Math.max(c[i], e[i]) + m; if (!half) x0 = Math.max(x0, lo(0)); hx = Math.min(hx, hi(0)); y0 = Math.max(y0, lo(1)); y1 = Math.min(y1, hi(1)); z0 = Math.max(z0, lo(2)); z1 = Math.min(z1, hi(2)) }
  if (!(hx > x0 && y1 > y0 && z1 > z0)) return { n: 0, at: new Float64Array(0), way: new Float64Array(0), near: [], quads: [], seam: [], box: [0, 0, 0, 0] } // nothing is there
  if (!half) x0 -= h * 1.5; y0 -= h * 1.5; z0 -= h * 1.5; const X = half ? (i: number) => (i - 0.5) * h : (i: number) => x0 + i * h
  const cells = (len: number) => Math.ceil((len / h + 3) / BLOCK) * BLOCK, cx = cells(hx - x0), cy = cells(y1 - y0), cz = cells(z1 - z0), nx = cx + 1, ny = cy + 1, nz = cz + 1, sy = nx, sz = nx * ny
  const F = new Float32Array(nx * ny * nz).fill(1), seen = new Uint8Array(F.length), bx = cx / BLOCK, by = cy / BLOCK, bz = cz / BLOCK
  const lists: (Int32Array | null)[] = new Array(bx * by * bz).fill(null), rad = BLOCK * h * 0.8661, ds = new Float64Array(nb), hold = new Int32Array(nb), active: number[] = []
  for (let c = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++) {
    const x = X((a + 0.5) * BLOCK), y = y0 + (b + 0.5) * BLOCK * h, z = z0 + (c + 0.5) * BLOCK * h; let lo = 1e9; if (part && !part.wants(x, y, z, rad)) continue
    for (let i = 0; i < nb; i++) { ds[i] = f.one(i, x, y, z); if (!f.carves(i) && ds[i] < lo) lo = ds[i] }
    if (lo > rad * 1.35 + 0.02) continue
    let n = 0; for (let i = 0; i < nb; i++) if (f.carves(i) ? ds[i] < rad * 1.4 + f.k(i) : ds[i] < lo + rad * 2.3 + f.k(i)) hold[n++] = i
    const v = f.at(x, y, z, hold, n), id = a + b * bx + c * bx * by
    if (v < -rad * 1.5) { for (let k = 0; k <= BLOCK; k++) for (let j = 0; j <= BLOCK; j++) for (let i = 0; i <= BLOCK; i++) F[a * BLOCK + i + (b * BLOCK + j) * sy + (c * BLOCK + k) * sz] = -1; continue }
    lists[id] = hold.slice(0, n); active.push(id)
  }
  for (const id of active) {
    const a = id % bx, b = Math.floor(id / bx) % by, c = Math.floor(id / (bx * by)), l = lists[id]!
    // From the middle of a cube of two cells one sees whether the surface can be in it at all: half of them need no closer look.
    for (let k = c * BLOCK; k < (c + 1) * BLOCK; k += 2) for (let j = b * BLOCK; j < (b + 1) * BLOCK; j += 2) for (let i = a * BLOCK; i < (a + 1) * BLOCK; i += 2) {
      const m = i + 1 + (j + 1) * sy + (k + 1) * sz; if (!seen[m]) { seen[m] = 1; F[m] = f.at(X(i + 1), y0 + (j + 1) * h, z0 + (k + 1) * h, l) } const v = F[m], far = v > 3.2 * h ? 1 : v < -3.2 * h ? -1 : 0; if (far > 0) continue
      for (let w = 0; w < 3; w++) for (let u = 0; u < 3; u++) for (let t = 0, q = i + (j + u) * sy + (k + w) * sz; t < 3; t++, q++) if (!seen[q]) { if (far) { F[q] = -1; continue } seen[q] = 1; F[q] = f.at(X(i + t), y0 + (j + u) * h, z0 + (k + w) * h, l) }
    }
  }
  // One vertex in every cell the surface passes through.
  const cell = new Int32Array(F.length).fill(-1), P: number[] = [], L: Int32Array[] = [], seam: number[] = []
  const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7], co = new Float64Array(8)
  for (const id of active) {
    const a = id % bx, b = Math.floor(id / bx) % by, c = Math.floor(id / (bx * by))
    for (let k = c * BLOCK; k < (c + 1) * BLOCK; k++) for (let j = b * BLOCK; j < (b + 1) * BLOCK; j++) for (let i = a * BLOCK; i < (a + 1) * BLOCK; i++) {
      const q = i + j * sy + k * sz; let bits = 0
      for (let m = 0; m < 8; m++) { co[m] = F[q + (m & 1) + (m >> 1 & 1) * sy + (m >> 2) * sz]; if (co[m] < 0) bits |= 1 << m }
      if (!bits || bits === 255) continue
      let x = 0, y = 0, z = 0, n = 0
      for (let e = 0; e < 24; e += 2) { const u = E[e], w = E[e + 1]; if ((co[u] < 0) === (co[w] < 0)) continue; const t = co[u] / (co[u] - co[w]); x += (u & 1) + ((w & 1) - (u & 1)) * t; y += (u >> 1 & 1) + ((w >> 1 & 1) - (u >> 1 & 1)) * t; z += (u >> 2) + ((w >> 2) - (u >> 2)) * t; n++ }
      cell[q] = P.length / 3; const mid = half && i === 0; P.push(mid ? 0 : half ? (i - 0.5 + x / n) * h : X(i + x / n), y0 + (j + y / n) * h, z0 + (k + z / n) * h); L.push(lists[id]!); seam.push(+mid)
    }
  }
  const n = P.length / 3, quads: number[] = []
  for (const id of active) {
    const a = id % bx, b = Math.floor(id / bx) % by, c = Math.floor(id / (bx * by))
    for (let k = Math.max(1, c * BLOCK); k < (c + 1) * BLOCK; k++) for (let j = Math.max(1, b * BLOCK); j < (b + 1) * BLOCK; j++) for (let i = Math.max(1, a * BLOCK); i < (a + 1) * BLOCK; i++) {
      const q = i + j * sy + k * sz, s = F[q] < 0
      const quad = (u: number, v: number) => { const A = cell[q - u - v], B = cell[q - v], C = cell[q], D = cell[q - u]; if (A < 0 || B < 0 || C < 0 || D < 0) return; s ? quads.push(A, B, C, D) : quads.push(D, C, B, A) }
      if ((F[q + 1] < 0) !== s) quad(sy, sz)
      if ((F[q + sy] < 0) !== s) quad(sz, 1)
      if ((F[q + sz] < 0) !== s) quad(1, sy)
    }
  }
  // Pull the vertices onto the true surface, even them out along it, and pull again.
  const Q = new Float64Array(P), M = new Float64Array(P.length), G = new Float64Array(3), e = h * 0.35
  const settle = (steps: number, normals = false) => {
    for (let v = 0; v < n; v++) for (let s = 0; s < steps; s++) {
      const o = v * 3, d = f.slope(Q[o], Q[o + 1], Q[o + 2], L[v], G, e), gx = seam[v] ? 0 : G[0], gy = G[1], gz = G[2], gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1e-9
      M[o] = gx / gl; M[o + 1] = gy / gl; M[o + 2] = gz / gl; if (normals) continue
      const t = Math.max(-h, Math.min(h, d / Math.max(0.5, gl))); Q[o] -= gx / gl * t; Q[o + 1] -= gy / gl * t; Q[o + 2] -= gz / gl * t
    }
  }
  settle(2)
  const sum = new Float64Array(n * 3), cnt = new Float64Array(n)
  for (let pass = 0; pass < 2; pass++) {
    sum.fill(0); cnt.fill(0)
    for (let i = 0; i < quads.length; i += 4) for (let m = 0; m < 4; m++) { const v = quads[i + m], w = quads[i + (m + 1 & 3)]; for (let c = 0; c < 3; c++) { sum[v * 3 + c] += Q[w * 3 + c]; sum[w * 3 + c] += Q[v * 3 + c] } cnt[v]++; cnt[w]++ }
    for (let v = 0; v < n; v++) if (cnt[v]) { const o = v * 3, x = seam[v] ? 0 : sum[o] / cnt[v] - Q[o], y = sum[o + 1] / cnt[v] - Q[o + 1], z = sum[o + 2] / cnt[v] - Q[o + 2], n = x * M[o] + y * M[o + 1] + z * M[o + 2]; Q[o] += (x - n * M[o]) * 0.55; Q[o + 1] += (y - n * M[o + 1]) * 0.55; Q[o + 2] += (z - n * M[o + 2]) * 0.55 }
    settle(1)
  }
  settle(1, true)
  return { n, at: Q, way: M, near: L, quads, seam, box: [y0, y1, z0, z1] }
}
export function net(shape: Shape, h: number, level: number): Net {
  const blobs = level ? shape.blobs.filter((b) => !b.fine) : shape.blobs, f = new Field(blobs, h * 0.76, shape.rocky), nb = f.n, all = Array.from({ length: nb }, (_, i) => i), ds = new Float64Array(nb)
  const { n: half, at: Q, way: M, near: L, quads, seam, box: [y0, y1, z0, z1] } = hide(f, blobs, h) // only one half of it, for all of them are alike on both sides
  // Write it out: this half, its mirror image, then the hard pieces.
  const twin = new Int32Array(half); let total = half; for (let v = 0; v < half; v++) twin[v] = seam[v] ? v : total++
  const pieces = shape.pieces(level).filter((p) => p.drop === undefined || level < p.drop)
  let nv = total, ni = quads.length / 4 * 12; for (const p of pieces) { nv += p.pos.length / 3; ni += p.idx.length }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), bone = new Uint8Array(nv * 4), wei = new Uint8Array(nv * 4), pai = new Int8Array(nv * 4), par = new Uint8Array(nv * 4), uv = new Int16Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  const paint = shape.paint.map((p) => p.length ? new Field(p) : null), lists2 = paint.map((p) => p ? Array.from({ length: p.n }, (_, i) => i) : []), bw = new Map<number, number>()
  const put = (v: number, x: number, y: number, z: number, a: number, b: number, c: number) => { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor[v * 4] = Math.round(a * 127); nor[v * 4 + 1] = Math.round(b * 127); nor[v * 4 + 2] = Math.round(c * 127) }
  const colour = (v: number, x: number, y: number, z: number, a: number, b: number, c: number) => {
    for (let l = 0; l < 4; l++) { let d = -1; const p = paint[l]; if (p) d = Math.max(-1, -p.at(x, y, z, lists2[l]) * 6); if (l === 3 && shape.pattern) { const e = shape.pattern(x, y, z, a, b, c) * 6; if (shape.inlay) { pai[v * 4 + 1] = Math.round(Math.max(-127, Math.min(pai[v * 4 + 1], -e * 127))); d = -1 } else d = Math.max(p ? d : -1, e) } pai[v * 4 + l] = Math.round(Math.max(-1, Math.min(1, d)) * 127) }
  }
  // Bones: whoever is nearest, shared softly where blobs meet.
  const weigh = (v: number, x: number, y: number, z: number, l: ArrayLike<number>) => {
    let lo = 1e9; bw.clear(); for (let j = 0; j < l.length; j++) { const i = l[j]; if (!f.carves(i)) { const d = ds[i] = f.one(i, x, y, z); if (d < lo) lo = d } }
    for (let j = 0; j < l.length; j++) {
      const i = l[j]; if (f.carves(i)) continue; const t = 1 - (ds[i] - lo) / SKIN; if (t <= 0) continue; const B = blobs[i], u = t * t * t; let s = 0
      if (B.bone2 !== undefined) { const p = B.from ?? B.at, q = B.till ?? B.to!, dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], r = ((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / (dx * dx + dy * dy + dz * dz); s = r < 0 ? 0 : r > 1 ? 1 : r * r * (3 - 2 * r); bw.set(B.bone2, (bw.get(B.bone2) ?? 0) + u * s) }
      bw.set(B.bone, (bw.get(B.bone) ?? 0) + u * (1 - s))
    }
    const top = [...bw].sort((p, q) => q[1] - p[1]).slice(0, 4); let s = 0; for (const t of top) s += t[1]
    let left = 255; top.forEach((t, i) => { const q = i === top.length - 1 ? left : Math.min(left, Math.round(t[1] / s * 255)); left -= q; bone[v * 4 + i] = t[0]; wei[v * 4 + i] = q })
  }
  for (let v = 0; v < half; v++) {
    const o = v * 3, x = Q[o], y = Q[o + 1], z = Q[o + 2], a = M[o], b = M[o + 1], c = M[o + 2], l = L[v], w = twin[v]
    weigh(v, x, y, z, l)
    // How much of the sky it sees, for soft darkening under chins and between legs.
    let ao = 0; for (let i = 0; i < SKY.length; i += 2) { const r = SKY[i]; ao += SKY[i + 1] * Math.max(0, r - f.at(x + a * r, y + b * r, z + c * r, i < 2 ? l : all)) / r }
    const shade = Math.round(Math.max(0, Math.min(1, 1 - ao * 0.92)) * 255)
    put(v, x, y, z, a, b, c); colour(v, x, y, z, a, b, c); par[v * 4 + 3] = shade
    let bare = 0; if (shape.bald) for (const [p, r] of shape.bald) { const d = 1.9 - Math.hypot(x - Math.abs(p[0]), y - p[1], z - p[2]) / r * 0.9; if (d > bare) bare = d }
    // Parts as thin as the cells of a coarse mesh have no fur there: it would stand off the finer skin below it.
    if (level && shape.bald) { const s = h * 1.7, deep = f.at(x - a * s, y - b * s, z - c * s, l); bare = Math.max(bare, (deep / s + 0.8) * 3) }
    uv[v * 2] = Math.round(Math.min(1, bare) * 16383); if (w !== v) uv[w * 2] = uv[v * 2]
    if (w !== v) { put(w, -x, y, z, -a, b, c); colour(w, -x, y, z, -a, b, c); par[w * 4 + 3] = shade; for (let i = 0; i < 4; i++) { bone[w * 4 + i] = shape.mirror[bone[v * 4 + i]]; wei[w * 4 + i] = wei[v * 4 + i] } }
  }
  let t = 0
  const tri = (a: number, b: number, c: number) => { idx[t++] = a; idx[t++] = b; idx[t++] = c }
  const far = (a: number, b: number) => (Q[a * 3] - Q[b * 3]) ** 2 + (Q[a * 3 + 1] - Q[b * 3 + 1]) ** 2 + (Q[a * 3 + 2] - Q[b * 3 + 2]) ** 2
  for (let i = 0; i < quads.length; i += 4) {
    const A = quads[i], B = quads[i + 1], C = quads[i + 2], D = quads[i + 3]
    if (far(A, C) <= far(B, D)) { tri(A, B, C); tri(A, C, D); tri(twin[A], twin[C], twin[B]); tri(twin[A], twin[D], twin[C]) } else { tri(A, B, D); tri(B, C, D); tri(twin[A], twin[D], twin[B]); tri(twin[B], twin[D], twin[C]) }
  }
  let v = total
  for (const p of pieces) {
    const n = p.pos.length / 3; let root = p.root; if (!root && p.bone === shape.guest && p.bone2 === undefined) { root = [0, 0, 0]; for (let i = 0; i < p.pos.length; i++) root[i % 3] += p.pos[i] / n }
    if (root) weigh(v, root[0], root[1], root[2], all)
    for (let i = 0; i < n; i++) {
      const o = i * 3, u = v + i, m = p.mix?.[i] ?? 0; put(u, p.pos[o], p.pos[o + 1], p.pos[o + 2], p.nor[o], p.nor[o + 1], p.nor[o + 2])
      if (root) { if (i) for (let k = 0; k < 4; k++) { bone[u * 4 + k] = bone[v * 4 + k]; wei[u * 4 + k] = wei[v * 4 + k] } } else { bone[u * 4] = p.bone; bone[u * 4 + 1] = p.bone2 ?? p.bone; wei[u * 4 + 1] = Math.round(m * 255); wei[u * 4] = 255 - wei[u * 4 + 1] }
      par[u * 4] = p.code[0]; par[u * 4 + 1] = p.code[1]; par[u * 4 + 2] = p.code[2]; par[u * 4 + 3] = 255; for (let l = 0; l < 4; l++) pai[u * 4 + l] = -127
      uv[u * 2] = Math.round((p.uv[i * 2] ?? 0) * 16383); uv[u * 2 + 1] = Math.round((p.uv[i * 2 + 1] ?? 0) * 16383)
    }
    for (const i of p.idx) idx[t++] = v + i
    v += n
  }
  const y = (y0 + y1) / 2, z = (z0 + z1) / 2; let r = 0; for (let i = 0; i < nv; i++) r = Math.max(r, Math.hypot(pos[i * 3], pos[i * 3 + 1] - y, pos[i * 3 + 2] - z))
  return { pos, nor, bone, wei, pai, par, uv, idx: idx.subarray(0, t), ball: [0, y, z, r * 1.25] }
}

// ---- hard pieces ----
type Code = V3
const empty = (code: Code, bone: number): Piece => ({ pos: [], nor: [], uv: [], idx: [], code, bone })
/** A ball or part of one: from its pole (y up in its own frame) down to `till` (1 is the whole ball). */
export function orb(code: Code, bone: number, at: V3, r: V3, rot?: V3, seg = 12, till = 1): Piece {
  const p = empty(code, bone), rings = Math.max(3, Math.round(seg * 0.5 * till) + 1)
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const a = i / rings * Math.PI * till, b = j / seg * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b)
    p.pos.push(...add(at, turn([x * r[0], y * r[1], z * r[2]], rot))); p.nor.push(...norm(turn([x / r[0], y / r[1], z / r[2]], rot))); p.uv.push(x, z)
  }
  const w = seg + 1; for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * w + j; if (i) p.idx.push(a, a + 1, a + w); if (i < rings - 1 || till < 1) p.idx.push(a + 1, a + w + 1, a + w) }
  return p
}
/** A tube along points with a radius at each: horns, claws, feelers, whiskers. Ends are rounded off. rings bulge it, as on a ram's horn. */
export function tube(code: Code, bone: number, path: V3[], radii: number[], seg = 8, o: { flat?: number; rings?: number; steps?: number; bone2?: number } = {}): Piece {
  const p = empty(code, bone), n = o.steps ?? Math.max(3, (path.length - 1) * 4), at = (t: number): [V3, number] => {
    const x = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(x)), u = x - i, a = path[Math.max(0, i - 1)], b = path[i], c = path[i + 1], d = path[Math.min(path.length - 1, i + 2)]
    const cr = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)
    return [[cr(0), cr(1), cr(2)], radii[i] + (radii[i + 1] - radii[i]) * u]
  }
  if (o.bone2 !== undefined) { p.bone2 = o.bone2; p.mix = [] }
  let side: V3 | null = null; const rows: { c: V3; r: number; x: V3; y: V3; t: V3; s: number }[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, [c, r] = at(t), [a] = at(Math.max(0, t - 0.02)), [b] = at(Math.min(1, t + 0.02)), d = norm(add(b, a, -1))
    if (!side) side = norm(Math.abs(d[2]) < 0.9 ? cross(d, [0, 0, 1]) : cross(d, [0, 1, 0])); side = norm(add(side, d, -(side[0] * d[0] + side[1] * d[1] + side[2] * d[2])))
    rows.push({ c, r: r * (o.rings ? 1 + 0.12 * Math.sin(t * o.rings * Math.PI * 2) : 1), x: side, y: cross(d, side), t: d, s: t })
  }
  const last = rows[n], capR = last.r; if (capR > 1e-4) for (const a of [0.45, 0.8, 1]) rows.push({ ...last, c: add(last.c, last.t, capR * Math.sin(a * Math.PI / 2)), r: Math.max(1e-5, capR * Math.cos(a * Math.PI / 2)) })
  const fl = o.flat ?? 1
  rows.forEach((w, i) => {
    const q = rows[Math.min(rows.length - 1, i + 1)], u = rows[Math.max(0, i - 1)], len = Math.hypot(...add(q.c, u.c, -1)) || 1, lean = i >= rows.length - 1 ? 1 : (u.r - q.r) / len, cs = Math.sqrt(Math.max(0, 1 - lean * lean))
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), d: V3 = [w.x[0] * x + w.y[0] * y * fl, w.x[1] * x + w.y[1] * y * fl, w.x[2] * x + w.y[2] * y * fl], m = norm([w.x[0] * x * fl + w.y[0] * y, w.x[1] * x * fl + w.y[1] * y, w.x[2] * x * fl + w.y[2] * y]); p.pos.push(...add(w.c, d, w.r)); p.nor.push(...norm(add([m[0] * cs, m[1] * cs, m[2] * cs], w.t, Math.max(-1, Math.min(1, lean))))); p.uv.push(w.s, x); p.mix?.push(w.s) }
  })
  const w = seg + 1; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * w + j; p.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  return p
}
/** A shape turned on a lathe: [radius, height] points from the top down. */
export function lathe(code: Code, bone: number, at: V3, profile: [number, number][], rot?: V3, seg = 20, wave?: (a: number, i: number) => number): Piece {
  const p = empty(code, bone), n = profile.length
  // Each stretch gets its own vertices, so corners stay sharp; close points make a round one.
  for (let i = 0; i < n - 1; i++) {
    const [r0, h0] = profile[i], [r1, h1] = profile[i + 1], base = p.pos.length / 3
    const nrm = (k: number): [number, number] => { const a = profile[k], b = profile[k + 1]; if (!a || !b) return [0, 0]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(a[1] - b[1]) / l, (b[0] - a[0]) / l] }
    const own = nrm(i), before = nrm(i - 1), after = nrm(i + 1), soft = (q: [number, number]) => own[0] * q[0] + own[1] * q[1] > 0.55 ? [own[0] + q[0], own[1] + q[1]] : own, n0 = i ? soft(before) : own, n1 = i < n - 2 ? soft(after) : own
    for (const [r, h, m, row] of [[r0, h0, n0, i], [r1, h1, n1, i + 1]] as [number, number, number[], number][]) for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = wave ? wave(a, row) : 0; p.pos.push(...add(at, turn([c * r, h + k, s * r], rot))); p.nor.push(...norm(turn([c * m[0], m[1], s * m[0]], rot))); p.uv.push(j / seg, row / (n - 1)) }
    const w = seg + 1; for (let j = 0; j < seg; j++) { const a = base + j; p.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  }
  return p
}
/** A flat sheet with an outline, slightly domed, with two sides: wings, fins, leaves. Points are [across, up] in its own plane. */
export function sheet(code: Code, bone: number, at: V3, outline: [number, number][], rot: V3 | undefined, thick = 0.012, bulge = 0.02, bone2?: number, reach = 1): Piece {
  let turnSum = 0; outline.forEach((q, i) => { const w = outline[(i + 1) % outline.length]; turnSum += q[0] * w[1] - w[0] * q[1] }); if (turnSum < 0) outline = [...outline].reverse()
  const p = empty(code, bone), n = outline.length, cx = outline.reduce((s, q) => s + q[0], 0) / n, cy = outline.reduce((s, q) => s + q[1], 0) / n, rings = 3
  if (bone2 !== undefined) { p.bone2 = bone2; p.mix = [] }
  for (const side of [1, -1]) {
    const base = p.pos.length / 3
    for (let i = 0; i <= rings; i++) { const t = i / rings; for (let j = 0; j < n; j++) { const x = cx + (outline[j][0] - cx) * t, y = cy + (outline[j][1] - cy) * t, z = side * thick * Math.sqrt(1 - t * t * 0.98) + bulge * (1 - t * t); p.pos.push(...add(at, turn([x, y, z], rot))); p.nor.push(...norm(turn([(outline[j][0] - cx) * t * 0.9, (outline[j][1] - cy) * t * 0.9, side * 0.12 + side * 0.4 * (1 - t)], rot))); p.uv.push(Math.min(1, Math.hypot(outline[j][0], outline[j][1]) * t / reach), t); p.mix?.push(Math.max(0, Math.min(1, (Math.abs(x) / reach - 0.35) * 2.2))) } }
    for (let i = 0; i < rings; i++) for (let j = 0; j < n; j++) { const a = base + i * n + j, b = base + i * n + (j + 1) % n; side > 0 ? p.idx.push(a, a + n, b, b, a + n, b + n) : p.idx.push(a, b, a + n, b, b + n, a + n) }
  }
  return p
}
/** A rounded box. */
export function slab(code: Code, bone: number, at: V3, half: V3, rot?: V3, round = 0.02, seg = 2): Piece {
  const p = empty(code, bone), c = Math.min(round, half[0], half[1], half[2]) * 0.999, m = seg * 2 + 1
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const base = p.pos.length / 3, u = (ax + 1) % 3, w = (ax + 2) % 3
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) {
      const e = (k: number, H: number): [number, number] => { const lo = k <= seg, t = (lo ? seg - k : k - seg - 1) / seg * Math.PI / 4; return [(lo ? -1 : 1) * (H - c), (lo ? -1 : 1) * Math.tan(t)] }
      const [a, x] = e(i, half[u]), [b, y] = e(j, half[w]), q: V3 = [0, 0, 0], n: V3 = [0, 0, 0]; n[ax] = s; n[u] = x; n[w] = y; const nn = norm(n); q[ax] = s * (half[ax] - c); q[u] = a; q[w] = b
      p.pos.push(...add(at, turn(add(q, nn, c), rot))); p.nor.push(...turn(nn, rot)); p.uv.push(i / m, j / m)
    }
    const k = m + 1; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const a = base + i * k + j; s > 0 ? p.idx.push(a, a + k, a + 1, a + 1, a + k, a + k + 1) : p.idx.push(a, a + 1, a + k, a + 1, a + k + 1, a + k) }
  }
  return p
}
/** The same piece on the other side. */
export function flipPiece(p: Piece, mirror: number[], code: Code = p.code): Piece {
  const s = (a: number[]) => a.map((x, i) => i % 3 ? x : -x), idx: number[] = []; for (let i = 0; i < p.idx.length; i += 3) idx.push(p.idx[i], p.idx[i + 2], p.idx[i + 1])
  return { ...p, pos: s(p.pos), nor: s(p.nor), idx, code, bone: mirror[p.bone], bone2: p.bone2 === undefined ? undefined : mirror[p.bone2], root: p.root && flip(p.root) }
}
