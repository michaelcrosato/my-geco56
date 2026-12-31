// Pools and streams that belong to their land: the line of the shore, the bed they lie in, and what grows at the edge.
import { Rng, TAU, clamp, noise2, smooth } from '../core/math'
import type { XZ } from './land'
import type { Plants } from './plants'
import type { Grid } from './wide/tile'

/** The outline of a pool: round or square as asked, bent as nature would. */
export class Shore {
  /** Shortest and longest way from the middle to the water's edge. */ readonly near: number; readonly far: number
  private at: number
  constructor(readonly x: number, readonly z: number, readonly r: number, private half: [number, number] | null, seed: number) {
    this.at = (seed % 977) * 1.37; let near = 1e9, far = 0; for (let i = 0; i < 96; i++) { const d = this.reach(i / 96 * TAU); near = Math.min(near, d); far = Math.max(far, d) } this.near = near; this.far = far
  }
  /** Metres from the water's edge: below 0 in the water. */
  edge(x: number, z: number): number {
    const dx = x - this.x, dz = z - this.z
    if (!this.half) return Math.sqrt(dx * dx + dz * dz) - this.reach(Math.atan2(dz, dx))
    const [w, d] = this.half, m = Math.min(w, d), c = m * 0.4, qx = Math.abs(dx) - w + c, qz = Math.abs(dz) - d + c, ox = Math.max(qx, 0), oz = Math.max(qz, 0)
    return Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(qx, qz), 0) - c + noise2(x / 4.7 + this.at, z / 4.7, 43) * Math.min(0.9, m * 0.14)
  }
  /** From the middle to the edge along an angle (0 is +X, a quarter turn +Z). */
  reach(a: number): number {
    const c = Math.cos(a), s = Math.sin(a); if (!this.half) return this.r * (1 + 0.24 * noise2(c * 0.95 + this.at, s * 0.95, 41) + 0.09 * noise2(c * 2.9 + this.at, s * 2.9, 42))
    let lo = 0, hi = Math.hypot(...this.half) * 1.2; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (this.edge(this.x + c * m, this.z + s * m) > 0) hi = m; else lo = m } return lo
  }
}
/** How the bank rises from the water: the same easy slope on both sides of the edge draws a smooth shoreline. */
export const RISE = 0.26
/** How far the drawn water reaches past its edge, into the bank: the wider the grid of the land, the farther. */
export const overlap = (step: number) => 0.6 + step * 0.75
/** Height of the ground e metres outside the water, easing into what was there. The rim never lets the water out. */
const bank = (level: number, h: number, e: number, step: number, far = 13) => { const y = level + Math.min(0.34, e * RISE), wide = clamp(Math.abs(h - level) * 1.7 + 1.5, 2.5, far), v = y + (h - y) * smooth(0.8, 0.8 + wide, e); return e < 1.2 + step * 2.2 ? Math.max(v, level + Math.min(0.16, e * RISE)) : v }
/** Depth of the water i metres from the shore. */
const hollow = (depth: number, i: number, wide: number) => { const shelf = Math.min(depth, 0.4); return Math.min(shelf, i * RISE) + (depth - shelf) * smooth(0.7, wide, i) }
/** What the edge of the water does to the ground: mud or pebbles, no path, no grass in the bed. */
function soak(t: Grid, k: number, x: number, z: number, e: number, level: number) {
  const n = noise2(x / 2.6, z / 2.6, 31) * 0.55 + noise2(x / 7, z / 7, 32) * 0.45, m = t.mask, wet = 1 - smooth(0.05, 1.35, e + n * 1.7)
  if (e < 7) t.sea[k] = level
  m[k * 4 + 2] = Math.max(m[k * 4 + 2], Math.round(wet * 240)); m[k * 4 + 1] = Math.round(m[k * 4 + 1] * smooth(-0.3, 0.6, e)); m[k * 4 + 3] = Math.round(m[k * 4 + 3] * smooth(0.1, 1.15, e + n * 1.5))
}
/** Digs a pool. far is how many metres away its banks may end. */
export function digPool(t: Grid, s: Shore, level: number, depth: number, far = 13) {
  const out = s.far + far + 2, wide = clamp(depth * 2.8, 1.4, Math.max(1.4, s.near * 0.9))
  t.each(s.x - out, s.z - out, s.x + out, s.z + out, (k, x, z) => { const e = s.edge(x, z); if (e > far + 1) return; t.h[k] = e < 0 ? depth < 0.1 ? level - depth : Math.min(t.h[k], level - hollow(depth, -e, wide)) : bank(level, t.h[k], e, t.step, far); soak(t, k, x, z, e, level) })
}
/** A stream's course, a point every 0.8 m or so, each with the height of its surface, how wide it is there if not as wide as everywhere, and how far another water has taken its place, 0..1. */
export type Course = (XZ & { y: number; w?: number; out?: number })[]
/** Metres from the first point of a line to each of its points. */
export const along = (line: XZ[]) => { const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)); return at }
/** Digs the bed of a stream. free: the heights were given, so where it hangs far above the land the land stays. */
export function digBed(t: Grid, line: Course, width: number, depth: number, free: boolean, ends: [boolean, boolean]) {
  const at = along(line), L = at[at.length - 1], src = t.h.slice(); let q = 0
  t.along(line, width / 2 + 14, (k, d, run, x, z) => {
    while (q > 0 && at[q] > run) q--; while (q < at.length - 2 && at[q + 1] < run) q++
    const f = clamp((run - at[q]) / Math.max(1e-6, at[q + 1] - at[q])), y = line[q].y + (line[q + 1].y - line[q].y) * f, taper = (ends[0] ? 1 : smooth(-0.6, 3.5, run)) * (ends[1] ? 1 : smooth(-0.6, 3.5, L - run))
    if (free && y - src[k] > 0.9) return
    const w = width / 2 * (0.25 + 0.75 * taper) * (1 + 0.26 * noise2(run / 6.5, 3.7, 7)), e = d - w + noise2(x / 5, z / 5, 44) * 0.25; if (e > 14) return
    t.h[k] = e < 0 ? Math.min(src[k], y - hollow(depth * (0.3 + 0.7 * taper), -e, w * 0.95)) : bank(y, src[k], e, t.step); soak(t, k, x, z, e, y)
  })
}
/** Cuts the valley of a river into a land of kilometres: its bed, and banks that rise the gentler the deeper it has cut into the land; walls that stand beside it already stay. From afar, where the points of the land lie farther apart than it is wide, it stays as a dent. */
export function digValley(t: Grid, line: (XZ & { y: number; w: number; cut: number })[], at: number[], low: number | null) {
  const h = t.h, wide = t.step * 0.7; let q = 0
  t.along(line, 74, (k, d, run, x, z) => {
    while (q > 0 && at[q] > run) q--; while (q < at.length - 2 && at[q + 1] < run) q++
    const f = clamp((run - at[q]) / Math.max(1e-6, at[q + 1] - at[q])), a = line[q], b = line[q + 1], y = Math.max(a.y + (b.y - a.y) * f, low === null ? -Infinity : low - 0.02), w = Math.max((a.w + (b.w - a.w) * f) / 2 * (1 + 0.2 * noise2(run / 17, 3.7, 7)), wide), e = d - w + noise2(x / 6, z / 6, 44) * Math.min(0.5, w * 0.1), deep = 0.35 + w * 0.13, was = h[k], reach = clamp(was < y ? (y - was) * 1.5 : (a.cut + (b.cut - a.cut) * f) * 2 + 4, 5, 66)
    if (e < 0) { const up = low === null ? 9 : y - low + (1 + e / w) ** 2 * 0.12 /* a tongue of the sea comes in along its middle */, bar = low === null ? -Infinity : low + (up > 0.12 ? Math.min(0.14, up - 0.12) : -deep * (1 - up / 0.12)) /* its bed lies above the sea until it gets there, or one saw the surf run up under it */; h[k] = Math.min(was, Math.max(bar, y - hollow(deep, -e, w * 0.9))) } else if (low !== null && was < low + 0.02) return /* that is the sea: its mouth stays open */; else if (e < reach) { const v = y + Math.min(0.5, e * RISE) + (was - y) * smooth(0.6, reach, e); h[k] = e < 1.4 + t.step ? Math.max(Math.min(v, Math.max(was, y + 0.2)), y + Math.min(0.2, e * RISE)) : was > y ? Math.min(was, v) : v } else return
    if (e < 7) soak(t, k, x, z, e, y)
  })
}
/** Reeds in clumps, stones half in the water and lilies where it lies still. Most of the shore stays open. */
export function dress(p: Plants, height: (x: number, z: number) => number, s: Shore, level: number, grows: string[], lilies: boolean, rng: Rng) {
  const n = clamp(Math.round(TAU * s.r / 9), 3, 16), turn = rng.next() * TAU, put = (what: string, a: number, e: number, scale: number, y?: number) => { const d = s.reach(a) + e, x = Math.round((s.x + Math.cos(a) * d) * 256) / 256, z = Math.round((s.z + Math.sin(a) * d) * 256) / 256; if (d > 0.4 && (y !== undefined || height(x, z) > level - 0.62) && p.free(x, z, 0.12, false)) Object.assign(p.put(what, x, z, rng, { scale: Math.round(scale * 256) / 256, y }), { wild: true, afloat: y !== undefined }) }
  for (let i = 0; i < n; i++) {
    const a = turn + (i + rng.range(-0.32, 0.32)) / n * TAU, along = 1 / Math.max(1, s.r), what = rng.next()
    if (what < 0.58 && grows.length) { const kind = rng.pick(grows); for (let k = rng.int(3, 6); k > 0; k--) put(kind, a + rng.range(-1.7, 1.7) * along, rng.range(-1, 0.35), rng.range(0.7, 1.15)) }
    else if (what < 0.86) for (let k = rng.int(2, 4); k > 0; k--) { const big = rng.chance(0.4); put(big ? 'rock' : 'stones', a + rng.range(-1.4, 1.4) * along, rng.range(-0.55, 0.7), big ? rng.range(0.22, 0.5) : rng.range(0.8, 1.3)) }
    if (lilies && s.near > 2.4 && rng.chance(0.5)) for (let k = rng.int(1, 3); k > 0; k--) put('lily', a + rng.range(-2, 2) * along, -rng.range(1.3, Math.min(4, s.near * 0.7)), rng.range(0.7, 1.15), level + 0.02)
  }
}
/** The same along a stream: a few reeds and stones on alternating banks. */
export function dressBed(p: Plants, height: (x: number, z: number) => number, line: Course, width: number, grows: string[], rng: Rng) {
  let next = 3; for (let i = 1, run = 0; i + 1 < line.length; i++) {
    const a = line[i - 1], b = line[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; run += l; if (run < next) continue; next = run + rng.range(3, 9); const side = rng.chance(0.5) ? 1 : -1, still = Math.abs(line[i + 1].y - a.y) / l < 0.25, kind = still && grows.length && rng.chance(0.5) ? rng.pick(grows) : rng.chance(0.5) ? 'stones' : 'rock'
    for (let k = rng.int(2, 4); k > 0; k--) { const e = side * (width * 0.5 + rng.range(-0.45, 0.6)), u = rng.range(-1.2, 1.2), x = Math.round((b.x + (b.x - a.x) / l * u - (b.z - a.z) / l * e) * 256) / 256, z = Math.round((b.z + (b.z - a.z) / l * u + (b.x - a.x) / l * e) * 256) / 256; if (height(x, z) > b.y - 0.5 && p.free(x, z, 0.12, false)) p.put(kind, x, z, rng, { scale: Math.round((kind === 'rock' ? rng.range(0.2, 0.42) : rng.range(0.75, 1.15)) * 256) / 256 }).wild = true }
  }
}
/** Stones round the place where a river comes out of the ground: one large one behind it, smaller ones on both sides. */
export function spring(p: Plants, line: Course, rng: Rng) {
  const a = line[0], b = line[Math.min(5, line.length - 1)], back = Math.atan2(a.z - b.z, a.x - b.x); for (let i = 0; i < 9; i++) {
    const t = i ? (i % 2 ? 1 : -1) * (0.5 + Math.ceil(i / 2) * 0.42) : 0, d = (a.w ?? 1) / 2 + (i ? rng.range(0.25, 0.8) : 0.9), scale = i ? rng.range(0.24, 0.55) : rng.range(0.75, 1.05), x = Math.round((a.x + Math.cos(back + t) * d) * 256) / 256, z = Math.round((a.z + Math.sin(back + t) * d) * 256) / 256; p.put(i > 6 ? 'stones' : 'rock', x, z, rng, { scale: Math.round(scale * 256) / 256 }).wild = true
  }
}
