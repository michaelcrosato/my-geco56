// Looks at a shape and at a simpler version of it as a player would: both are painted very small, from six sides, with light on them and a pattern for a picture, and compared patch by patch.
// How far apart two shapes are in metres says little about that: a hoop may sink into its barrel, a seam may tear, a dent may lose its shade.

/** What it is painted with: places, and if there are any the way each corner faces, its place in the picture, and its colour (c numbers each). per: metres to one unit of uv. */
export interface Paints { P: Float32Array; N?: Float32Array; U?: Float32Array; C?: Float32Array; c: number; per: number }
/** So large the small pictures are, in pixels from the middle of the shape to its edge. */
const SIZES = [48, 24, 12, 6, 3], /** Two shapes look the same if a patch of 3 by 3 pixels is not farther apart than this on average, and hardly any than that; white is 255. */ SAME = 3.3, WORST = 20, /** What is behind it. */ BACK = 0.45
const unit = (v: number[]) => { const l = Math.hypot(...v); return v.map((x) => x / l) }, cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Three ways to look along, both from the front and from behind, never straight at the sides of a box; and where the light comes from for each. */
const WAYS = [[0.8, 0.35, 0.49], [-0.55, 0.3, 0.78], [0.13, 0.95, 0.28]].map((w) => { const z = unit(w), x = unit(cross([0.05, 1, 0.1], z)), y = cross(z, x); return { x, y, z, light: [1, -1].map((s) => unit(z.map((v, k) => v * s * 0.6 + y[k] * 0.6 + x[k] * s * 0.35))) } })
const MOST = 98 * 98 * 2, deep = new Float32Array(MOST), who = new Int32Array(MOST), b1 = new Float32Array(MOST), b2 = new Float32Array(MOST), parts = new Float32Array(98 * 98), full = new Uint8Array(98 * 98), many = new Uint32Array(256), X = new Float32Array(3), Y = new Float32Array(3), Z = new Float32Array(3)

export class Eye {
  private pictures = new Map<number, Float32Array>()
  /** ball: round the shape. beside: what else belongs to the same thing, and may hide some of it. */
  constructor(private ix: Uint32Array, private paints: Paints, private ball: ArrayLike<number>, private beside: { P: Float32Array; ix: ArrayLike<number> }[] = []) {}
  /** How large another version of it may be, in pixels from the middle to the edge, before anybody sees that it is not the same. most: it need not be larger. Yields now and then how much it has done. */
  *same(other: Uint32Array, most: number): Generator<number, number> {
    let was = 0, last = 0; for (const s of SIZES) {
      if (s > most * 1.5 && s > 3) continue; let a = this.pictures.get(s); if (!a) this.pictures.set(s, a = yield* this.paint(this.ix, s)); const d = this.apart(a, yield* this.paint(other, s), s)
      if (d <= 1) return last ? Math.min(most, s * (last / s) ** (Math.log(1 / Math.max(d, 0.2)) / Math.log(was / Math.max(d, 0.2)))) : most; was = d; last = s
    } return 1.5 / was
  }
  private grid(size: number): [number, number] { const fine = size > 40 ? 1 : 2; return [size * 2 * fine + 2, fine] }
  /** Puts the triangles of a list into the pictures: which of them is nearest at each place. */
  private cover(ix: ArrayLike<number>, P: Float32Array, w: typeof WAYS[0], n: number, k: number, ghost: boolean) {
    const { ball: b } = this, half = n / 2; for (let t = 0; t < ix.length; t += 3) {
      for (let c = 0; c < 3; c++) { const v = ix[t + c] * 3, x = P[v] - b[0], y = P[v + 1] - b[1], z = P[v + 2] - b[2]; X[c] = (x * w.x[0] + y * w.x[1] + z * w.x[2]) * k + half; Y[c] = (x * w.y[0] + y * w.y[1] + z * w.y[2]) * k + half; Z[c] = (x * w.z[0] + y * w.z[1] + z * w.z[2]) * k }
      const x0 = Math.max(0, Math.ceil(Math.min(X[0], X[1], X[2]) - 0.5)), x1 = Math.min(n - 1, Math.floor(Math.max(X[0], X[1], X[2]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2]) - 0.5)), y1 = Math.min(n - 1, Math.floor(Math.max(Y[0], Y[1], Y[2]) - 0.5)); if (x0 > x1 || y0 > y1) continue
      const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-9) continue; const at = area < 0 ? n * n : 0, sign = area < 0 ? -1 : 1, per = 1 / area
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - X[0], py = y + 0.5 - Y[0], u = (px * (Y[2] - Y[0]) - (X[2] - X[0]) * py) * per, v = ((X[1] - X[0]) * py - px * (Y[1] - Y[0])) * per; if (u < 0 || v < 0 || u + v > 1) continue
        const z = (Z[0] + u * (Z[1] - Z[0]) + v * (Z[2] - Z[0])) * sign, i = at + y * n + x; if (z > deep[i]) { deep[i] = z; who[i] = ghost ? -1 : t; b1[i] = u; b2[i] = v }
      }
    }
  }
  /** Six pictures one after the other: how bright each place is. */
  private *paint(ix: Uint32Array, size: number): Generator<number, Float32Array> {
    const [n, fine] = this.grid(size), all = n * n * 2, k = size * fine / this.ball[3], out = new Float32Array(all * 3).fill(BACK), { P, N, U, C, c: cs, per } = this.paints, wave = Math.PI / 3 * per * size / this.ball[3]
    for (const [q, w] of WAYS.entries()) {
      deep.fill(-1e9, 0, all); who.fill(-1, 0, all); for (const o of this.beside) this.cover(o.ix, o.P, w, n, k, true); this.cover(ix, P, w, n, k, false)
      for (let i = 0; i < all; i++) {
        const t = who[i]; if (t < 0) continue; const a = ix[t], b = ix[t + 1], c = ix[t + 2], u = b1[i], v = b2[i], o = 1 - u - v, L = w.light[i < n * n ? 0 : 1]; let x: number, y: number, z: number
        if (N) { x = N[a * 3] * o + N[b * 3] * u + N[c * 3] * v; y = N[a * 3 + 1] * o + N[b * 3 + 1] * u + N[c * 3 + 1] * v; z = N[a * 3 + 2] * o + N[b * 3 + 2] * u + N[c * 3 + 2] * v }
        else { const p = P[b * 3] - P[a * 3], r = P[b * 3 + 1] - P[a * 3 + 1], s = P[b * 3 + 2] - P[a * 3 + 2], d = P[c * 3] - P[a * 3], e = P[c * 3 + 1] - P[a * 3 + 1], f = P[c * 3 + 2] - P[a * 3 + 2]; x = r * f - s * e; y = s * d - p * f; z = p * e - r * d }
        let e = 0.3 + 0.6 * Math.max(0, (x * L[0] + y * L[1] + z * L[2]) / (Math.sqrt(x * x + y * y + z * z) || 1)); if (U) e *= 0.8 + 0.2 * (Math.sin((U[a * 2] * o + U[b * 2] * u + U[c * 2] * v) * wave) + Math.sin((U[a * 2 + 1] * o + U[b * 2 + 1] * u + U[c * 2 + 1] * v) * wave))
        if (C) e *= (C[a * cs] * o + C[b * cs] * u + C[c * cs] * v) * 0.3 + (C[a * cs + 1] * o + C[b * cs + 1] * u + C[c * cs + 1] * v) * 0.5 + (C[a * cs + 2] * o + C[b * cs + 2] * u + C[c * cs + 2] * v) * 0.2; out[q * all + i] = e
      } yield ix.length / 3 + 700
    } return out
  }
  /** How different two paintings are: up to 1 nobody sees it. */
  private apart(a: Float32Array, b: Float32Array, size: number): number {
    const [n, fine] = this.grid(size), m = n / fine | 0, none = Math.fround(BACK); let sum = 0, some = 0; many.fill(0)
    for (let q = 0; q < 6; q++) {
      parts.fill(0, 0, m * m); full.fill(0, 0, m * m); for (let y = 0; y < m * fine; y++) for (let x = 0; x < m * fine; x++) { const i = (q * n + y) * n + x, j = (y / fine | 0) * m + (x / fine | 0); parts[j] += a[i] - b[i]; if (a[i] !== none) full[j] = 1 }
      for (let y = 1; y < m - 1; y++) for (let x = 1; x < m - 1; x++) { const i = y * m + x; if (!full[i]) continue; const d = Math.abs(parts[i - m - 1] + parts[i - m] + parts[i - m + 1] + parts[i - 1] + parts[i] + parts[i + 1] + parts[i + m - 1] + parts[i + m] + parts[i + m + 1]) / (9 * fine * fine) * 255; sum += d; some++; many[Math.min(255, d) | 0]++ }
    } if (!some) return 0; let left = some * 0.01, worst = 255; while (worst > 0 && (left -= many[worst]) > 0) worst--; return Math.max(sum / some / SAME, worst / WORST)
  }
}
