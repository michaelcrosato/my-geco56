// Shapes the land: what a biome's hills look like, how the world ends, where rivers, lakes and paths run.
import { Kept } from '../core/kept'
import { Rng, clamp, fbm, noise2, ridged, smooth } from '../core/math'
import { Shore, digPool } from './basin'
import type { Terrain } from './terrain'

export type Edge = 'mountains' | 'cliffs' | 'forest' | 'water' | 'none'
export type Horizon = 'peaks' | 'hills' | 'mesas' | 'dunes' | 'sea' | 'islands' | 'plain' | 'spires' | 'craters'
export type XZ = { x: number; z: number }

/** Noise and numbers for a biome's shape function. */
export class Tools {
  constructor(readonly seed: number, readonly half: number, readonly hills: number, readonly level: number, readonly rng: Rng) {}
  /** Smooth hills, -1..1. metres is the distance from one hill to the next. */
  n = (x: number, z: number, metres: number, octaves = 4, k = 0) => fbm(x / metres + 31.7 * k, z / metres - 17.3 * k, octaves, this.seed + k * 13)
  /** Sharp ridges, 0..1. */
  ridge = (x: number, z: number, metres: number, octaves = 5, k = 0) => ridged(x / metres + 11.3 * k, z / metres + 23.1 * k, octaves, this.seed + 5 + k * 13)
  /** Steps with steep faces: sharp 0..1. */
  terrace = (h: number, step: number, sharp: number) => { const v = h / step, f = Math.floor(v), t = v - f, e = (1 - sharp) * 0.5 + 0.02; return (f + smooth(0.5 - e, 0.5 + e, t)) * step }
}
export type ShapeFn = (t: Tools) => (x: number, z: number) => number

export interface LandSpec {
  shape: ShapeFn; edge: Edge; horizon: Horizon; /** Metres of the far relief. */ far?: number
  /** Gullies on steep ground, 0..1. */ erode?: number
  /** Water height, or null for a dry world. */ level: number | null; /** The lakes are frozen: level with the shore, to walk on. */ ice?: boolean
  hills: number; seed: number
  river?: { width: number; depth: number }; lakes?: { r: number; depth: number; count: number }
  /** How many trails lead away from the middle, and how wide they are. */ trails?: number; trail?: number
  /** Points of paths given by the game. */ paths?: XZ[][]
  flat?: { x: number; z: number; r: number; y?: number }[]
  /** The game's own height, given x, z and the natural height. */ height?: (x: number, z: number, natural: number) => number
  /** How much of the ground grass covers, 0..1, and how patchy it is. */ cover: number; patchy?: number; /** Metres above the water where it begins. */ dry?: number
}

const SQ = (a: number, b: number, k: number) => { const d = a > b ? a - b : b - a, m = a > b ? a : b; return d < k ? m + (k - d) * (k - d) / (4 * k) : m }

/** Heights before anybody built or dug: to work them out takes a tenth of a second. */
const wild = new Kept<Float32Array>(2), names = new Map<ShapeFn, number>()
export class Land {
  readonly tools: Tools; readonly rng: Rng
  river?: XZ[]; readonly lakes: { x: number; z: number; r: number; /** The line of the ice, in frozen worlds. */ shore?: Shore }[] = []; readonly trails: { pts: XZ[]; width: number }[] = []
  /** Good places for something worth finding, far apart, at the ends of the trails. */ readonly sights: XZ[] = []
  private natural: (x: number, z: number) => number; /** What full() follows from. */ readonly key: string
  constructor(readonly t: Terrain, readonly o: LandSpec) {
    this.rng = new Rng(`land/${o.seed}`); this.tools = new Tools(o.seed % 997, t.half, o.hills, o.level ?? 0, this.rng); this.natural = o.shape(this.tools)
    let shape = names.get(o.shape); if (shape === undefined) names.set(o.shape, shape = names.size); this.key = [shape, t.size, o.edge, o.horizon, o.far, o.level, o.hills, o.seed].join()
  }
  /** Metres beyond the natural border of the play area; below 0 inside. The border wanders so the world does not look square. */
  out = (x: number, z: number) => {
    const { half } = this.t, s = this.tools.seed, a = x < 0 ? -x : x, b = z < 0 ? -z : z
    return SQ(a, b, half * 0.7) - half * (0.93 + 0.055 * noise2(x / half * 2.3 + 3.1, z / half * 2.3, s) + 0.02 * noise2(x / half * 7, z / half * 7 + 5, s))
  }
  /** Height anywhere, out to the horizon. */
  full = (x: number, z: number): number => {
    const { edge, horizon, level } = this.o, T = this.tools, out = this.out(x, z), low = level ?? 0; let h = this.natural(x, z)
    if (out < -30) return h
    if (edge === 'water') { const d = smooth(-26, 16, out + T.n(x, z, 40, 3, 7) * 9); h = h * (1 - d) + (low - 1 - Math.min(9, Math.max(0, out) * 0.12)) * d }
    else if (edge === 'cliffs') { const jag = out + T.n(x, z, 17, 3, 7) * 4.5, top = 15 + T.n(x, z, 60, 3, 8) * 6, a = smooth(0, 3.5, jag), b = smooth(4.5, 9, jag + T.n(x, z, 12, 2, 9) * 3); h += top * (a * 0.55 + b * 0.45) }
    else if (edge === 'mountains') { const w = out + T.n(x, z, 30, 3, 7) * 6; h += smooth(-6, 26, w) * (15 + T.n(x, z, 45, 3, 8) * 7) + clamp(w / 90) * 18 }
    else if (edge === 'forest') h += smooth(-8, 34, out) * (6 + T.n(x, z, 50, 3, 8) * 4)
    if (out > 0) {
      const far = this.o.far ?? 1, r = out, k = smooth(20, 240, r), kk = smooth(0, 120, r)
      if (horizon === 'peaks') { const m = T.ridge(x, z, 330, 6, 3), n = T.n(x, z, 200, 3, 4) * 0.5 + 0.5; h += k * (m * m * 0.8 + m * 0.25) * (90 + 130 * n) * far + kk * 6 }
      else if (horizon === 'hills') h += k * (22 + T.n(x, z, 170, 4, 3) * 26 + T.n(x, z, 60, 3, 4) * 6) * far
      else if (horizon === 'mesas') { const m = T.n(x, z, 170, 3, 3); h += k * (T.terrace((smooth(-0.05, 0.3, m) * 62 + smooth(0.25, 0.4, T.n(x, z, 70, 2, 5)) * 24), 21, 0.72)) * far }
      else if (horizon === 'dunes') { h += k * (16 + T.n(x, z, 150, 3, 3) * 16) * far + duneRidge(T, x, z, 95, 6) * 15 * kk * far; const m = T.n(x, z, 210, 3, 16); if (m > 0.1) h += k * T.terrace(smooth(0.12, 0.34, m) * 84, 28, 0.8) * far }
      else if (horizon === 'spires') { const m = T.n(x, z, 80, 2, 3); h += k * (smooth(0.12, 0.5, m) ** 2 * 120 + T.n(x, z, 150, 3, 4) * 16) * far }
      else if (horizon === 'craters') h += k * (10 + T.ridge(x, z, 260, 4, 3) * 48) * far
      else if (horizon === 'islands') { const m = T.n(x, z, 230, 5, 3); h = Math.max(h, low - 6 + smooth(0.16, 0.6, m) * 78 * smooth(120, 260, r) * far) }
      else if (horizon === 'plain') h += k * T.n(x, z, 160, 3, 3) * 5 * far
    }
    return h
  }

  /** Works out every height and mask. */
  sculpt() {
    const { t, o } = this, { N, xs, h, mask } = t, low = o.level
    h.set(wild.get(`${this.key}|${o.erode}`, () => { for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) h[k] = this.full(xs[i], xs[j]); if (o.erode) this.erode(o.erode); return h.slice() }))
    if (o.height) for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = clamp(xs[i], -t.half, t.half), z = clamp(xs[j], -t.half, t.half), v = o.height(x, z, h[k]); if (typeof v === 'number' && v === v) h[k] = v }
    if (low !== null) { if (o.river) this.carveRiver(o.river, low); if (o.lakes) this.carveLakes(o.lakes, low) }
    if (!o.height) this.level(0, 0, 9, 24, Math.max(this.mean(0, 0, 10), (low ?? -1e9) + 1.1))
    for (const f of o.flat ?? []) this.site(f, low)
    for (let i = 0; i < mask.length; i++) mask[i] = 0
    t.sea.fill(low === null || o.ice ? -1000 : low)
    if (o.paths?.length) for (const p of o.paths) this.trail(p, o.trail ?? 3)
    else if (o.trails) this.wander(o.trails, o.trail ?? 2.6)
    this.cover()
  }
  /** Levels a place for building. A pit or a mound that the game's own height() makes well inside it, steep and with level ground all round, stays. */
  private site(f: { x: number; z: number; r: number; y?: number }, low: number | null) {
    const { t, o } = this, h = t.h; let lo = 1e9, hi = -1e9, rim = 0, off = 0, steep = 0
    if (o.height && f.y === undefined) {
      for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283185, y = t.height(f.x + Math.cos(a) * f.r, f.z + Math.sin(a) * f.r); lo = Math.min(lo, y); hi = Math.max(hi, y); rim += y / 32 }
      const g = { x: 0, z: 0 }; t.each(f.x - f.r, f.z - f.r, f.x + f.r, f.z + f.r, (k, x, z) => { if ((x - f.x) ** 2 + (z - f.z) ** 2 > f.r * f.r) return; off = Math.max(off, Math.abs(h[k] - rim)); t.gradient(x, z, g); steep = Math.max(steep, g.x * g.x + g.z * g.z) })
    }
    const own = off > 0.5 && steep > 0.2 && hi - lo < 1, y = f.y ?? Math.max(own ? rim : this.mean(f.x, f.z, f.r), (low ?? -1e9) + 0.6)
    this.level(f.x, f.z, f.r, f.r * 1.5 + 5, y, own ? 1 : 0)
  }
  /** Average height near a place. */
  mean(x: number, z: number, r: number) { let s = 0, n = 0; this.t.each(x - r, z - r, x + r, z + r, (k, a, b) => { if ((a - x) ** 2 + (b - z) ** 2 <= r * r) { s += this.t.h[k]; n++ } }); return n ? s / n : this.t.height(x, z) }
  /** Makes a round place level, easing into the land around it. keep spares what is much higher or lower. */
  level(x: number, z: number, r: number, reach: number, y: number, keep = 0) {
    const h = this.t.h; this.t.each(x - reach, z - reach, x + reach, z + reach, (k, a, b) => { const d = Math.sqrt((a - x) ** 2 + (b - z) ** 2); if (d < reach) h[k] += (y - h[k]) * (1 - smooth(r, reach, d)) * (1 - keep * smooth(0.15, 0.5, Math.abs(h[k] - y))) })
  }
  /** Cuts gullies that run down the slopes, finer and finer, the way rain does. */
  private erode(amount: number) {
    const { N, T, xs, h } = this.t, src = h.slice(), s = this.tools.seed
    for (let j = 1; j < T; j++) for (let i = 1; i < T; i++) {
      const k = j * N + i, x = xs[i], z = xs[j], cell = xs[i + 1] - xs[i] > xs[j + 1] - xs[j] ? xs[i + 1] - xs[i] : xs[j + 1] - xs[j]
      const gx = (src[k + 1] - src[k - 1]) / (xs[i + 1] - xs[i - 1]), gz = (src[k + N] - src[k - N]) / (xs[j + 1] - xs[j - 1])
      h[k] += gullies(x, z, gx, gz, cell, s) * amount
    }
  }
  private carveRiver(r: { width: number; depth: number }, low: number) {
    // From one side to the other, past the middle at a distance, winding.
    const { half, reach } = this.t, rng = this.rng, a = rng.range(0, 6.283), side = rng.chance(0.5) ? 1 : -1, off = half * rng.range(0.34, 0.46), c = Math.cos(a), s = Math.sin(a), pts: XZ[] = [], n = 64, L = reach * 1.15
    for (let i = 0; i <= n; i++) { const u = (i / n * 2 - 1) * L, wig = noise2(u / 55, 3.3, this.tools.seed) * 24 + noise2(u / 21, 9.1, this.tools.seed) * 6, v = side * off + wig; pts.push({ x: Math.round((c * u - s * v) * 64) / 64, z: Math.round((s * u + c * v) * 64) / 64 }) }
    this.river = pts; const h = this.t.h, w = r.width / 2
    this.t.along(pts, w + 34, (k, d, run, x, z) => {
      const ww = w * (1 + 0.3 * noise2(run / 23, 1.7, 5)), e = d + noise2(x / 9, z / 9, 3) * 1.4
      if (e < ww) { const v = e / ww; h[k] = Math.min(h[k], low - 0.1 - r.depth * (1 - v * v)) }
      else h[k] = lerpTo(low - 0.1 + (e - ww) * 0.17, h[k], smooth(ww + 2, ww + 30, e)) // an even slope across the water's edge draws a smooth shoreline
    })
  }
  /** The river's valley beyond the grid, where only the far hills are. */
  valley(x: number, z: number, h: number): number {
    const p = this.river, r = this.o.river; if (!p || !r) return h; const low = this.o.level ?? 0, w = r.width / 2; let d = 1e9
    for (let i = 0; i + 1 < p.length; i++) { const ex = p[i + 1].x - p[i].x, ez = p[i + 1].z - p[i].z, t = clamp(((x - p[i].x) * ex + (z - p[i].z) * ez) / (ex * ex + ez * ez || 1)), a = p[i].x + ex * t - x, b = p[i].z + ez * t - z; d = Math.min(d, a * a + b * b) }
    d = Math.sqrt(d); return d < w ? Math.min(h, low - 0.1 - r.depth * (1 - d * d / w / w)) : lerpTo(low - 0.1 + (d - w) * 0.17, h, smooth(w + 2, w + 30, d))
  }
  private carveLakes(l: { r: number; depth: number; count: number }, low: number) {
    const h = this.t.h, half = this.t.half, rng = this.rng
    for (let q = 0; q < l.count; q++) {
      let x = 0, z = 0; const r = l.r * rng.range(0.8, 1.25)
      for (let tries = 0; tries < 40; tries++) { const a = rng.range(0, 6.283), d = half * rng.range(0.4, 0.66); x = Math.round(Math.cos(a) * d); z = Math.round(Math.sin(a) * d); if (d > r + 20 && !this.lakes.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 14) && this.out(x, z) < -r - 4 && !(this.river ?? []).some((p) => Math.hypot(p.x - x, p.z - z) < r)) break }
      if (this.o.ice) { const shore = new Shore(x, z, r, null, this.o.seed + q); this.lakes.push({ x, z, r, shore }); digPool(this.t, shore, low, 0.03, 26); continue }
      this.lakes.push({ x, z, r }); const reach = r * 2.1 + 8
      this.t.each(x - reach, z - reach, x + reach, z + reach, (k, a, b) => {
        const dx = a - x, dz = b - z, d = Math.sqrt(dx * dx + dz * dz) / (r * (1 + 0.32 * noise2(a / r * 0.9, b / r * 0.9, 11 + q) + 0.08 * noise2(a / 7, b / 7, 12)))
        if (d < 1) h[k] = Math.min(h[k], low - 0.15 - l.depth * (1 - smooth(0.25, 1, d)))
        else h[k] = lerpTo(low - 0.1 + (d - 1) * r * 0.16, h[k], smooth(1.05, 2.1, d))
      })
    }
  }
  /** Trails from the middle to places worth finding. */
  private wander(count: number, width: number) {
    const { half } = this.t, rng = this.rng, a0 = rng.range(0, 6.283)
    for (let i = 0; i < count; i++) {
      let best: XZ = { x: 0, z: half * 0.6 }, score = -1e9
      for (let q = 0; q < 14; q++) { const a = a0 + (i + rng.range(-0.3, 0.3)) / count * 6.283, d = half * rng.range(0.5, 0.8), x = Math.round(Math.sin(a) * d), z = Math.round(Math.cos(a) * d), y = this.t.height(x, z), wet = this.o.level !== null && y < this.o.level + 0.6, s = y * 0.12 - (wet ? 100 : 0) - (this.out(x, z) > -9 ? 60 : 0) + rng.range(0, 1); if (s > score) { score = s; best = { x, z } } }
      if (score < -40) continue
      this.sights.push(best)
      const pts: XZ[] = [], n = Math.max(6, Math.round(Math.hypot(best.x, best.z) / 6)), l = Math.hypot(best.x, best.z), px = -best.z / l, pz = best.x / l
      for (let q = 0; q <= n; q++) { const u = q / n, w = (noise2(u * 2.6 + i * 7.7, 2.2, this.tools.seed) * 0.26 * l + noise2(u * 7 + i * 3.1, 6.6, this.tools.seed) * 0.05 * l) * Math.sin(Math.PI * u); pts.push({ x: snap64(best.x * u + px * w), z: snap64(best.z * u + pz * w) }) }
      this.trail(pts, width)
    }
  }
  /** Presses a path into the land: level across, gentle along, marked in the mask. */
  trail(raw: XZ[], width: number, mark = 1) {
    const pts = smoothLine(raw), t = this.t, h = t.h, low = this.o.level, ys: number[] = []; let run = 0; const at: number[] = [0]
    for (let i = 0; i < pts.length; i++) { ys.push(t.height(pts[i].x, pts[i].z)); if (i) { run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); at.push(run) } }
    for (let p = 0; p < 6; p++) { const c = ys.slice(); for (let i = 1; i < ys.length - 1; i++) ys[i] = (c[i - 1] + c[i] * 2 + c[i + 1]) / 4 }
    this.trails.push({ pts, width })
    let q = 0
    t.along(pts, width * 0.5 + 6, (k, d, s, x, z) => {
      while (q > 0 && at[q] > s) q--; while (q < at.length - 2 && at[q + 1] < s) q++
      const f = clamp((s - at[q]) / Math.max(1e-6, at[q + 1] - at[q])), y = ys[q] + (ys[Math.min(q + 1, ys.length - 1)] - ys[q]) * f, w = width / 2
      if (low === null || y > low + 0.15) h[k] += (y - 0.06 - h[k]) * (1 - smooth(w * 0.8, w + 5, d))
      const m = 1 - smooth(w * 0.45, w * 1.25, d + noise2(x / 3.1, z / 3.1, 4) * 0.5); if (m * mark > t.mask[k * 4 + 1] / 255) t.mask[k * 4 + 1] = Math.round(m * mark * 255)
    })
  }
  /** Fills the masks that follow from the shape: which ground, how wet, how much grass. */
  cover() {
    const { t, o } = this, { N, xs, h, mask } = t, low = o.level ?? -1e9, patch = o.patchy ?? 0.35
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const x = xs[i], z = xs[j], y = h[k], a = i < N - 1 ? i : i - 1, b = j < N - 1 ? j : j - 1, sx = (h[b * N + a + 1] - h[b * N + a]) / (xs[a + 1] - xs[a]), sz = (h[(b + 1) * N + a] - h[b * N + a]) / (xs[b + 1] - xs[b]), slope = Math.sqrt(sx * sx + sz * sz)
      const v = noise2(x / 26, z / 26, 21) * 0.6 + noise2(x / 9, z / 9, 22) * 0.4, g = noise2(x / 17, z / 17, 23) * 0.6 + noise2(x / 6, z / 6, 24) * 0.4
      mask[k * 4] = Math.round(clamp(0.5 + v * 0.9 - 0.08) * 255)
      const wet = o.ice ? 0 : 1 - smooth(0.25, 1.5, y - low); mask[k * 4 + 2] = Math.round(clamp(wet * 0.9) * 255 * (low > -1e8 ? 1 : 0))
      const path = mask[k * 4 + 1] / 255
      mask[k * 4 + 3] = Math.round(255 * o.cover * clamp(1 + (g - 0.15) * 2.4 * patch * 2, clamp(0.44 - patch * 0.36), 1) * (1 - smooth(0.55, 0.85, slope)) * (1 - smooth(0.45, 0.75, path)) * smooth((o.dry ?? 0.6) * 0.3, o.dry ?? 0.6, y - low + g * 0.3))
    }
  }
}
const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t
const snap64 = (v: number) => Math.round(v * 64) / 64
/** Rounds the corners of a line of points and spaces them about 1.5 m apart. Where some of them lie much further apart than others it goes by the distance between them, or it would shoot past the near ones and come back in a loop. */
export function smoothLine(p: XZ[], gap = 1.5): XZ[] {
  if (p.length < 3) return p.length === 2 ? resample(p, gap) : p
  let least = Infinity, most = 0; for (let i = 1; i < p.length; i++) { const d = Math.sqrt((p[i].x - p[i - 1].x) ** 2 + (p[i].z - p[i - 1].z) ** 2); least = Math.min(least, d); most = Math.max(most, d) } if (most > least * 2.2) return unevenLine(p, gap)
  const out: XZ[] = []
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / gap))
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, f = (w: number, x: number, y: number, z: number) => snap64(0.5 * (2 * x + (y - w) * t + (2 * w - 5 * x + 4 * y - z) * t2 + (3 * x - w - 3 * y + z) * t3)); out.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) }) }
  }
  out.push(p[p.length - 1]); return out
}
/** The same through points of which each is reached after the root of its distance from the last one: such a curve neither loops nor swings out, however they stand. */
function unevenLine(p: XZ[], gap: number): XZ[] {
  const out: XZ[] = [], root = (a: XZ, b: XZ) => Math.max(1e-3, Math.sqrt(Math.sqrt((b.x - a.x) ** 2 + (b.z - a.z) ** 2))), beyond = (a: XZ, b: XZ): XZ => ({ x: 2 * a.x - b.x, z: 2 * a.z - b.z })
  for (let i = 0; i + 1 < p.length; i++) {
    const b = p[i], c = p[i + 1], a = p[i - 1] ?? beyond(b, c), d = p[i + 2] ?? beyond(c, b), A = root(a, b), B = root(b, c), C = root(c, d), n = Math.max(1, Math.round(Math.sqrt((c.x - b.x) ** 2 + (c.z - b.z) ** 2) / gap))
    // How fast the curve goes through b and through c, for a stretch that is over in 1.
    const pace = (w: number, x: number, y: number, z: number): [number, number] => [B * ((x - w) / A - (y - w) / (A + B) + (y - x) / B), B * ((y - x) / B - (z - x) / (B + C) + (z - y) / C)], X = pace(a.x, b.x, c.x, d.x), Z = pace(a.z, b.z, c.z, d.z)
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, at = (x: number, y: number, [u, v]: [number, number]) => snap64((2 * t3 - 3 * t2 + 1) * x + (t3 - 2 * t2 + t) * u + (3 * t2 - 2 * t3) * y + (t3 - t2) * v); out.push({ x: at(b.x, c.x, X), z: at(b.z, c.z, Z) }) }
  }
  out.push(p[p.length - 1]); return out
}
const resample = (p: XZ[], gap: number) => { const [a, b] = p, n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / gap)); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n })) }
/** Long crescents with one steep side, 0..1. */
export function duneRidge(T: Tools, x: number, z: number, metres: number, k = 0) {
  const u = (x * 0.9 + z * 0.43 + T.n(x, z, metres * 1.7, 3, k + 1) * metres * 0.55) / metres, f = u - Math.floor(u), s = f < 0.72 ? f / 0.72 : (1 - f) / 0.28
  return s * s * (3 - 2 * s) * (0.55 + 0.45 * T.n(x, z, metres * 1.1, 2, k + 2))
}
const cos1 = (t: number) => { t -= Math.floor(t); const a = t < 0.5 ? t * 4 - 1 : 3 - t * 4; return -a * (1.5 - 0.5 * a * a) } // a cheap cosine of 2 pi t, same on every machine
/** Ridges and gullies that follow the slope (gx, gz), after Clay John's and Rune Johansen's erosion noise. */
export function gullies(x: number, z: number, gx: number, gz: number, cell: number, seed: number): number {
  const steep0 = Math.sqrt(gx * gx + gz * gz); if (steep0 < 0.12) return 0
  let sum = 0, dx = -gz, dz = gx, amp = 1; const force = smooth(0.12, 0.75, steep0)
  for (let o = 0, wave = 46; o < 4; o++, wave *= 0.48, amp *= 0.5) {
    if (wave < cell * 2.6) break
    const l = Math.sqrt(dx * dx + dz * dz) || 1, ux = dx / l, uz = dz / l, px = x / wave, pz = z / wave, ix = Math.floor(px), iz = Math.floor(pz); let v = 0, w = 0, sl = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const h = hash(ix + a, iz + b, seed + o * 3), qx = px - ix - a - (h & 255) / 255, qz = pz - iz - b - (h >> 8 & 255) / 255, d = qx * qx + qz * qz; if (d > 1.6) continue
      const k = (1.6 - d) * (1.6 - d), p = (qx * ux + qz * uz) * 1.15; v += cos1(p) * k; sl += cos1(p + 0.25) * k; w += k
    }
    if (w > 0) { v /= w; sl /= w; sum += v * amp; const q = sl * amp * steep0 * 1.1; dx -= q * uz; dz += q * ux }
  }
  return sum * 4.2 * force
}
const hash = (a: number, b: number, s: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1103515245); return (h ^ h >>> 16) >>> 0 & 0xffff }
