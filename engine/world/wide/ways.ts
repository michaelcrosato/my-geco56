// The rough plan of a land of kilometres: its height every few metres. It knows where the water runs, how a road goes round a mountain, and that a line high above the land meets nothing for the next hundred metres.
import { clamp, noise2, smooth } from '../../core/math'
import type { Box, Plan as High } from '../wide'

/** Math.hypot() may differ from browser to browser in its last digit, and with it which of two ways is the shorter one. */ const far = (a: number, b: number) => Math.sqrt(a * a + b * b)
export type Spot = { x: number; z: number }
/** A river from its spring to its mouth: the height of its water, how wide it is at every point, how deep it has cut into the land, and how far another water has taken its place there, 0..1. */
export type River = (Spot & { y: number; w: number; cut: number; out: number })[]
/** Where a way goes over a river: its two ends on the banks, metres along the way there, and how high the water stands. */
export interface Crossing { a: Spot & { y: number }; b: Spot & { y: number }; from: number; to: number; width: number; water: number }
/** Finds where a way crosses water, and lifts it to the bridge there: ys, the height of every point of it, is changed. at: metres along it. */
export function crossings(pts: Spot[], ys: number[], at: number[], rivers: River[], width: number): Crossing[] {
  const out: Crossing[] = [], near = (p: Spot, r: River, from: number, to: number, each: number) => { let d = Infinity, k = -1; for (let q = Math.max(0, from); q < Math.min(r.length, to); q += each) { const e = (r[q].x - p.x) ** 2 + (r[q].z - p.z) ** 2; if (e < d) { d = e; k = q } } return [Math.sqrt(d), k] }
  for (const r of rivers) for (let i = 0; i < pts.length; i += 6) {
    const [d, k] = near(pts[i], r, 0, r.length, 8); if (d > 32) { i += Math.max(0, Math.floor((d - 32) / 12) * 6); continue } const wet = (q: number) => { const [e, n] = near(pts[q], r, k - 24, k + 25, 1); return n >= 0 && e < r[n].w / 2 + 1.6 }
    let a = -1; for (let q = Math.max(1, i - 5); q <= Math.min(pts.length - 2, i + 6); q++) if (wet(q)) { a = q; break } if (a < 0) continue; let b = a; while (a > 0 && wet(a)) a--; while (b < pts.length - 1 && wet(b)) b++
    const w = r[k].w, long = far(pts[b].x - pts[a].x, pts[b].z - pts[a].z); i = Math.max(i, b + 4); if (!a || b === pts.length - 1 || long > w * 2 + 16 || out.some((o) => at[a] < o.to + 4 && at[b] > o.from - 4)) continue // along the river, or into it: whoever comes wades
    const water = r[Math.max(0, k - Math.ceil((width / 2 + 1.5) / 3))].y /* on a steep stream it stands higher above the bridge than below */, high = water + (width >= 3.6 ? 1.3 : 0.95), ya = Math.max(ys[a], high), yb = Math.max(ys[b], high)
    // Beside the bridge the way is lifted to it, less and less the farther off, on top of its own ups and downs: a ramp of one slope would end as a ledge where the land falls faster.
    for (const [from, y, dir] of [[a, ya, -1], [b, yb, 1]]) { const up = y - ys[from], long = clamp(up * 11, 16, 70); for (let q = from; q >= 0 && q < ys.length && Math.abs(at[q] - at[from]) < long; q += dir) ys[q] += up * smooth(long, 0, Math.abs(at[q] - at[from])) }
    out.push({ a: { ...pts[a], y: ya }, b: { ...pts[b], y: yb }, from: at[a], to: at[b], width, water })
  } return out
}
/** So many metres a river cuts into the land where that rises before it, and no more. */ const GORGE = 24
/** So many of its points, three metres apart, lie under the sea that it runs into. */ const UNDER = 12
/** Points on a side of the plan, at most. */ const MOST = 300
const WAYS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]
/** A road may also leave between these ways, or every long slope would be climbed in the same few directions. */ const MORE = [...WAYS, ...[[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]].map(([a, b]) => [a, b, Math.sqrt(5)])]

export class Plan implements High {
  readonly step: number; readonly n: number; /** Its corner, x and z alike. */ readonly from: number; readonly h: Float32Array; /** The same as somebody has levelled it since: roads go by that, while what grows goes by the land as it was. */ readonly now: Float32Array; private tops: Float32Array
  constructor(half: number, private at: (x: number, z: number, cell: number) => number, private low: number | null) {
    let step = 8; while (half * 2.06 / step > MOST) step *= 2; const n = this.n = Math.ceil(half * 2.06 / step / 2) * 2 + 1; this.step = step; this.from = -(n - 1) / 2 * step
    const h = this.h = new Float32Array(n * n), tops = this.tops = new Float32Array((n - 1) * (n - 1)); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) h[k] = at(this.from + i * step, this.from + j * step, step)
    for (let j = 0, k = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++, k++) { const q = j * n + i, a = h[q], b = h[q + 1], c = h[q + n], d = h[q + n + 1], hi = Math.max(a, b, c, d), off = hi - Math.min(a, b, c, d); tops[k] = hi + 5 + off * 0.7 + smooth(0.15, 0.5, off / step) * 18 } this.now = h.slice()
  }
  private cell(x: number, z: number) { const i = Math.floor((x - this.from) / this.step), j = Math.floor((z - this.from) / this.step), w = this.n - 1; return i < 0 || j < 0 || i >= w || j >= w ? -1 : j * w + i }
  /** No land around there is higher than this. */
  top(x: number, z: number): number { const k = this.cell(x, z); return k < 0 ? Infinity : this.tops[k] }
  /** About how high it rises within a square. */
  peak(x: number, z: number, side: number): number { const { h, n, step, from } = this, c = (v: number) => clamp(Math.round((v - from) / step), 0, n - 1), each = Math.max(1, Math.floor(side / step / 32)); let y = -Infinity; for (let j = c(z); j <= c(z + side); j += each) for (let i = c(x); i <= c(x + side); i += each) y = Math.max(y, h[j * n + i]); return y + 6 }
  /** Somebody has shaped the land in a box: whoever wants to know has to look closely there. */
  touch([x0, z0, x1, z1]: Box) { const w = this.n - 1, c = (v: number) => Math.floor((v - this.from) / this.step); for (let j = Math.max(0, c(z0)); j <= Math.min(w - 1, c(z1)); j++) for (let i = Math.max(0, c(x0)); i <= Math.min(w - 1, c(x1)); i++) this.tops[j * w + i] = Infinity }
  /** Ground has been levelled in a box: change says how high a point lies now that lay at h. */
  mould([x0, z0, x1, z1]: Box, change: (x: number, z: number, h: number) => number) { const { n, step, from, now } = this, c = (v: number) => Math.min(n - 1, Math.max(0, (v - from) / step)); for (let j = Math.ceil(c(z0)); j <= c(z1); j++) for (let i = Math.ceil(c(x0)); i <= c(x1); i++) now[j * n + i] = change(from + i * step, from + j * step, now[j * n + i]) }
  /** About how high the land is. */
  height(x: number, z: number): number { const { h, n, step } = this, u = clamp((x - this.from) / step, 0, n - 1.001), v = clamp((z - this.from) / step, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b }
  /** About how steep, as rise per metre. */
  slope(x: number, z: number): number { const s = this.step; return far(this.height(x + s, z) - this.height(x - s, z), this.height(x, z + s) - this.height(x, z - s)) / (2 * s) }

  /** Rivers that drain the largest valleys, each down to a lake, the sea or the edge of the land. apart: metres between two mouths. shy: places they keep away from. */
  rivers(count: number, seed: number, shy: (x: number, z: number) => boolean): River[] {
    const { h, n, step, low, from } = this, all = n * n, down = new Int32Array(all).fill(-1), full = new Float32Array(all), order = new Int32Array(all), heap = new Heap(all), done = new Uint8Array(all), rim = 2; let m = 0
    // The land is flooded from its lakes and its edge upwards; every place drains to the one from which the flood has reached it.
    for (let k = 0; k < all; k++) { const i = k % n, j = (k / n) | 0; if (low !== null && h[k] < low || i < rim || j < rim || i >= n - rim || j >= n - rim) { full[k] = h[k]; done[k] = 1; heap.push(k, h[k]) } }
    while (heap.size) { const k = heap.pop(), i = k % n, j = (k / n) | 0; order[m++] = k; for (const [a, b] of WAYS) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= n || z >= n) continue; const q = z * n + x; if (done[q]) continue; done[q] = 1; down[q] = k; full[q] = Math.max(h[q], full[k] + 0.004); heap.push(q, full[q]) } }
    const area = new Float32Array(all).fill(1); for (let q = m - 1; q >= 0; q--) { const k = order[q]; if (down[k] >= 0) area[down[k]] += area[k] }
    const wet = (k: number) => low !== null && h[k] < low, mouths: number[] = []; for (let k = 0; k < all; k++) if (down[k] >= 0 && down[down[k]] < 0 && area[k] * step * step > 2e5) mouths.push(k); mouths.sort((a, b) => area[b] - area[a] || a - b)
    const out: River[] = [], took: Spot[] = [], x = (k: number) => from + (k % n) * step, z = (k: number) => from + ((k / n) | 0) * step, least = Math.max(3e4, step * step * 6)
    for (const mouth of mouths) {
      if (out.length >= count) break; if (took.some((q) => far(q.x - x(mouth), q.z - z(mouth)) < 700)) continue
      const line = [mouth]; if (wet(down[mouth])) line.unshift(down[mouth]); for (let k = mouth; ;) { let best = -1; const i = k % n, j = (k / n) | 0; for (const [a, b] of WAYS) { const q = (j + b) * n + i + a; if (i + a >= 0 && i + a < n && down[q] === k && (best < 0 || area[q] > area[best])) best = q } if (best < 0 || area[best] * step * step < least) break; line.push(k = best) }
      if (line.length * step < 450 || line.some((k) => shy(x(k), z(k)))) continue; line.reverse()
      // From one square to the next it would run in corners: it is drawn smooth, and winds where the land is flat.
      let pts = line.map((k, q) => { const s = Math.min(1, q / 3, (line.length - 1 - q) / 3), f = smooth(0.12, 0.02, this.slope(x(k), z(k))) * step * 0.9 * s; return { x: x(k) + noise2(q * 0.37, 1.7, seed) * f, z: z(k) + noise2(q * 0.37, 7.3, seed) * f, w: 2 + 0.0052 * Math.sqrt(area[k] * step * step) } })
      for (let r = 0; r < 4; r++) pts = pts.map((p, q) => { const a = pts[q - 1], b = pts[q + 1]; return a && b ? { ...p, x: (a.x + 2 * p.x + b.x) / 4, z: (a.z + 2 * p.z + b.z) / 4 } : p })
      const r = this.flow(this.sink(pts), wet(down[mouth])); if (!r) continue; out.push(r); took.push({ x: x(mouth), z: z(mouth) })
    } return out
  }
  /** Moves a line into the bottom of the valley that it follows, for the squares of the plan are wider than many a gorge. Of the places beside each of its points those are taken that lie lowest on the whole, without sharp turns; on a level floor it keeps away from the walls. */
  private sink<T extends Record<string, number> & Spot>(p: T[]): T[] {
    const line = through(p, 16), n = line.length, D = 8, R = Math.ceil(this.step * 1.25 / D), K = 2 * R + 1; if (n < 6) return line
    const side = line.map((_, i) => { const a = line[Math.max(0, i - 2)], b = line[Math.min(n - 1, i + 2)], l = far(b.x - a.x, b.z - a.z) || 1; return { x: -(b.z - a.z) / l, z: (b.x - a.x) / l } }), sum = new Float64Array(n * K), from = new Int8Array(n * K), h = new Float64Array(K + 2)
    for (let i = 0; i < n; i++) {
      const q = line[i], s = side[i], ends = Math.min(i, n - 1 - i); for (let k = 0; k < K + 2; k++) h[k] = this.at(q.x + s.x * (k - 1 - R) * D, q.z + s.z * (k - 1 - R) * D, D)
      for (let k = 0; k < K; k++) { const off = Math.abs(k - R), own = h[k] * 0.25 + h[k + 1] * 0.5 + h[k + 2] * 0.25 + off * 0.12 + (ends < 3 ? off * 40 : 0); let best = Infinity, w = k; if (i) for (let j = Math.max(0, k - 2); j <= Math.min(K - 1, k + 2); j++) { const c = sum[(i - 1) * K + j] + (j - k) ** 2 * 0.7; if (c < best) { best = c; w = j } } sum[i * K + k] = own + (i ? best : 0); from[i * K + k] = w }
    }
    let k = R, least = Infinity; for (let j = 0; j < K; j++) if (sum[(n - 1) * K + j] < least) { least = sum[(n - 1) * K + j]; k = j } let off = new Array<number>(n); for (let i = n - 1; i >= 0; i--) { off[i] = (k - R) * D; k = from[i * K + k] }
    for (let r = 0; r < 3; r++) off = off.map((v, i) => i && i < n - 1 ? (off[i - 1] + 2 * v + off[i + 1]) / 4 : v); return line.map((q, i) => ({ ...q, x: q.x + side[i].x * off[i], z: q.z + side[i].z * off[i] }))
  }
  /** A river along points that somebody has drawn. Water runs down, so it may turn out to be the other way round. */
  lay(p: Spot[]): River {
    const { low } = this, a = this.at(p[0].x, p[0].z, 4), b = this.at(p[p.length - 1].x, p[p.length - 1].z, 4), l = b > a + 1 ? [...p].reverse() : p, end = l[l.length - 1]; let run = 0; const at = l.map((q, i) => i ? run += far(q.x - l[i - 1].x, q.z - l[i - 1].z) : 0)
    return this.flow(l.map((q, i) => ({ x: q.x, z: q.z, w: 3 + Math.min(6, at[i] / 220) })), low !== null && Math.min(a, b) < low + 0.4 && this.at(end.x, end.z, 4) < low + 0.4, 0)!
  }
  /** The water that runs along a line: how high it stands at every point, how wide it is, and where the sea takes over. A river that would have to break through a mountain ends in a pool before it; nothing if it does not get so far. */
  private flow(line: (Spot & { w: number })[], open: boolean, least = 450): River | null {
    const { low } = this, fine = through(line.map((p) => ({ ...p, y: 0, out: 0 })), 3), run = [0], land = fine.map((p) => this.at(p.x, p.z, 4))
    // It goes on under the waves until these have taken over altogether: a sheet of water that ended at the shore would lie on the surf like a slab.
    if (open && low !== null) { let dry = fine.length; while (dry > 0 && land[dry - 1] < low - 0.1) dry--; const e = fine[fine.length - 1], b = fine[Math.max(0, fine.length - 6)], l = far(e.x - b.x, e.z - b.z) || 1; for (let q = 1; fine.length - dry < UNDER; q++) { const x = e.x + (e.x - b.x) / l * 3 * q, z = e.z + (e.z - b.z) / l * 3 * q, h = this.at(x, z, 4); if (h > low - 0.1 && (fine.length > dry /* the other bank of a pool */ || q > 10)) break; fine.push({ ...e, x, z }); land.push(h) } }
    for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + far(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z))
    // Its water never runs uphill: where the land rises before it, it has cut a gorge. Over a beach it runs down as flat as that lies, and it dives under the waves out there.
    const falls = () => { let y = Infinity; fine.forEach((p, i) => { const h = land[i], cut = low === null ? 1 : smooth(0.3, 2.5, h - low); p.y = y = Math.min(y /* also behind a bar in the sea it does not come up again */, Math.max(low === null ? -Infinity : low - 0.02 - 0.45 * smooth(0.1, -0.4, h - low), h - 0.12 - (0.43 + p.w * 0.03) * cut)) }) }; falls()
    let end = fine.findIndex((p, i) => land[i] - p.y > GORGE); if (end >= 0) { while (end > 0 && land[end] - fine[end].y > 3) end--; if (run[end] < least) return null; fine.length = Math.max(4, end); open = false }
    // It begins as a brook, and opens towards the sea. A pool is round at its end.
    const n = fine.length, L = run[n - 1], wide = fine[n - 1].w * 1.6 + 7, long = wide * 1.5; fine.forEach((p, i) => { const left = L - run[i], t = clamp(1 - left / long); p.w *= (0.34 + 0.66 * smooth(0, 130, run[i])) * (open ? 1 + 0.9 * smooth(75, 5, left) : 1); if (end >= 0 && t) p.w += (Math.sqrt(1 - (t * 2 - 1) ** 2) * wide - p.w) * smooth(0, 0.3, t) }); falls()
    for (let r = 0; r < 12; r++) for (let q = 1; q < n - 1; q++) fine[q].y = Math.min(fine[q - 1].y, Math.max(fine[q + 1].y, (fine[q - 1].y + fine[q].y * 2 + fine[q + 1].y) / 4))
    if (open && low !== null) { let from = n - 1; while (from > 0 && fine[from - 1].y < low + 0.05) from--; for (let i = from; i < n; i++) fine[i].out = smooth(-4, clamp(run[n - 1] - run[from], 3, 24), run[i] - run[from]) } fine[0].out = 1 /* and out of nothing it does not come with a straight edge */
    return fine.map((p, i) => ({ x: grid(p.x, 64), z: grid(p.z, 64), y: grid(p.y, 256), w: grid(p.w, 64), cut: grid(Math.max(0, land[i] - p.y), 64), out: grid(p.out, 64) }))
  }

  /** The way a road takes from one place to another: round what is steep and wet, in long bends uphill. steep: the most it climbs, as rise per metre. */
  way(a: Spot, b: Spot, steep: number, seed: number): Spot[] {
    const { now: h, n, step, from, low } = this, c = (v: number) => clamp(Math.round((v - from) / step), 1, n - 2), A = c(a.z) * n + c(a.x), B = c(b.z) * n + c(b.x), cost = new Float32Array(n * n).fill(Infinity), was = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n), heap = new Heap(n * n * 2), bi = B % n, bj = (B / n) | 0
    cost[A] = 0; heap.push(A, 0); while (heap.size) {
      const k = heap.pop(); if (k === B) break; if (done[k]) continue; done[k] = 1; const i = k % n, j = (k / n) | 0
      for (const [p, q, l] of MORE) {
        const x = i + p, z = j + q; if (x < 0 || z < 0 || x >= n || z >= n) continue; const t = z * n + x; if (done[t]) continue; const d = l * step, r = Math.abs(h[t] - h[k]) / d / steep, wet = low !== null && h[t] < low + 0.7 ? 14 : 0, side = Math.abs(h[clamp(t + n, 0, h.length - 1)] - h[clamp(t - n, 0, h.length - 1)]) + Math.abs(h[t + 1] - h[t - 1])
        const v = cost[k] + d * (1 + r * r * 1.6 + (r > 1 ? (r - 1) * 9 : 0) + wet + side / step * 0.8 + (noise2(x * 0.21, z * 0.21, seed) + 0.7) * 0.5); if (v < cost[t]) { cost[t] = v; was[t] = k; heap.push(t, v + far(x - bi, z - bj) * step) }
      }
    }
    const line: Spot[] = []; for (let k = B; k >= 0 && k !== A; k = was[k]) line.push({ x: from + (k % n) * step, z: from + ((k / n) | 0) * step }); line.push(a); line.reverse(); line[line.length - 1] = b
    let pts = line; for (let r = 0; r < 3; r++) pts = pts.map((p, q) => { const u = pts[q - 1], v = pts[q + 1]; return u && v ? { x: (u.x + 2 * p.x + v.x) / 4, z: (u.z + 2 * p.z + v.z) / 4 } : p }); return pts.filter((_, q) => q % 2 === 0 || q === pts.length - 1 || step > 16)
  }
}
const grid = (v: number, n: number) => Math.round(v * n) / n
/** Points close together on a smooth line through some, with all their numbers. */
function through<T extends Record<string, number> & Spot>(p: T[], gap: number): T[] {
  const out: T[] = []; for (let i = 0; i + 1 < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(far(c.x - b.x, c.z - b.z) / gap))
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t, o: Record<string, number> = {}; for (const k in b) o[k] = k === 'x' || k === 'z' ? 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3) : b[k] + (c[k] - b[k]) * t; out.push(o as T) }
  } out.push(p[p.length - 1]); return out
}
/** Hands out the lowest first; of equal ones the one that came first, so that every machine takes the same. */
class Heap {
  private at: Int32Array; private f: Float64Array; size = 0
  constructor(room: number) { this.at = new Int32Array(room + 8); this.f = new Float64Array(room + 8) }
  push(i: number, f: number) { if (this.size === this.at.length) { const a = new Int32Array(this.size * 2), b = new Float64Array(this.size * 2); a.set(this.at); b.set(this.f); this.at = a; this.f = b } const { at, f: F } = this; let k = this.size++; while (k) { const p = (k - 1) >> 1; if (F[p] <= f) break; at[k] = at[p]; F[k] = F[p]; k = p } at[k] = i; F[k] = f }
  pop(): number { const { at, f: F } = this, top = at[0], n = --this.size; if (!n) return top; const i = at[n], f = F[n]; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; at[k] = at[c]; F[k] = F[c]; k = c } at[k] = i; F[k] = f; return top }
}
