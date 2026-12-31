// One piece of a land of kilometres: 64 by 64 squares, a metre wide where people walk and twice as wide on every level above that.
import { clamp } from '../../core/math'

/** Squares along a side, and points beyond each side, by which its slopes are known up to the rim. */
export const CELLS = 64, PAD = 2, SIDE = CELLS + 1 + 2 * PAD
/** Pixels along the side of its picture from above, which has some beyond its rim on every side. */
export const RIM = 2, DOTS = CELLS * 2 + 2 * RIM
/** Where the points of a land lie far apart, its masks do not say how much of a path is at a point but how far its edge is: that stays smooth in between, however coarse the net. So many squares of the net to either side of the edge, for which 0.5 stands. */
export const WAY = 3
/** From that how much of a path is at a place, 0..1: see wornAt() in terrain.ts. step: metres between the points. */
export const worn = (v: number, step: number) => clamp(0.5 + ((v - 0.5) * 2 * WAY * step + step * 0.25) * 0.8 / (0.6 + step * 0.5))
/** What shapes the ground works on: all of a small land, or one piece of a large one. */
export interface Grid {
  /** Metres between its points. */ readonly step: number; /** Do its masks say how far the edge of a path is? */ readonly lines: boolean
  /** Heights, masks (variation, path, wetness, grass) and heights of the water, point by point. */ readonly h: Float32Array; readonly mask: Uint8Array; readonly sea: Float32Array
  /** Runs fn on every point within a rectangle: index, x, z. */ each(x0: number, z0: number, x1: number, z1: number, fn: (k: number, x: number, z: number) => void): void
  /** Runs fn on every point near a line: index, distance from it, how far along it (metres), x, z. */ along(pts: { x: number; z: number }[], reach: number, fn: (k: number, d: number, s: number, x: number, z: number) => void): void
}
/** The numbers for each block of 8 by 8 squares, for its quarters put together, and so on: lowest and highest place, and how much it rises towards x and towards z, at least and at most. */
export const SPAN = 6, LAYERS = [0, 64, 80, 84], BLOCKS = 85
/** The map of pieces tells since when one is there: in so many parts of a second, counted round and round; 0 once it is no longer new. */
export const BEAT = 32, ROUND = 250

export class Tile implements Grid {
  readonly lines = true
  readonly h = new Float32Array(SIDE * SIDE); readonly mask = new Uint8Array(SIDE * SIDE * 4); readonly sea = new Float32Array(SIDE * SIDE); readonly step: number
  /** Counts its changes, so that the card hears of them. */ turn = 1; /** While it is made: how patchy its ground is. */ grain?: Float64Array; /** When somebody asked for it last. */ used = 0
  constructor(readonly level: number, readonly i: number, readonly j: number, /** Its corner. */ readonly x: number, readonly z: number) { this.step = 1 << level }
  each(x0: number, z0: number, x1: number, z1: number, fn: (k: number, x: number, z: number) => void) {
    const { x, z, step: s } = this, i0 = Math.max(0, Math.floor((x0 - x) / s) + PAD), i1 = Math.min(SIDE - 1, Math.ceil((x1 - x) / s) + PAD), j0 = Math.max(0, Math.floor((z0 - z) / s) + PAD), j1 = Math.min(SIDE - 1, Math.ceil((z1 - z) / s) + PAD)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * SIDE + i, x + (i - PAD) * s, z + (j - PAD) * s)
  }
  along(pts: { x: number; z: number }[], reach: number, fn: (k: number, d: number, s: number, x: number, z: number) => void) {
    const { x, z, step: s } = this, x0 = x - PAD * s - reach, z0 = z - PAD * s - reach, x1 = x + (CELLS + PAD) * s + reach, z1 = z + (CELLS + PAD) * s + reach, far = FAR, at = AT; let run = 0, any = false
    for (let q = 0; q + 1 < pts.length; q++) {
      const a = pts[q], b = pts[q + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, l = Math.sqrt(l2)
      if (l2 > 1e-9 && !(a.x < x0 && b.x < x0 || a.x > x1 && b.x > x1 || a.z < z0 && b.z < z0 || a.z > z1 && b.z > z1)) {
        if (!any) { any = true; far.fill(Infinity) } const from = run
        this.each(Math.min(a.x, b.x) - reach, Math.min(a.z, b.z) - reach, Math.max(a.x, b.x) + reach, Math.max(a.z, b.z) + reach, (k, px, pz) => { const t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2), ex = a.x + dx * t - px, ez = a.z + dz * t - pz, d = ex * ex + ez * ez; if (d < far[k]) { far[k] = d; at[k] = from + l * t } })
      } run += l
    }
    if (any) for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) { const d = Math.sqrt(far[k]); if (d <= reach) fn(k, d, at[k], x + (i - PAD) * s, z + (j - PAD) * s) }
  }
  /** Between which heights its blocks lie, and how they rise. */
  spans(out: Float32Array = new Float32Array(BLOCKS * SPAN)): Float32Array {
    const { h, step } = this, take = (o: number, lo: number, hi: number) => { if (lo < out[o]) out[o] = lo; if (hi > out[o + 1]) out[o + 1] = hi }; for (let o = 0; o < out.length; o += 2) { out[o] = Infinity; out[o + 1] = -Infinity }
    for (let j = 0, o = 0; j < 8; j++) for (let i = 0; i < 8; i++, o += SPAN) for (let b = 0; b <= 8; b++) for (let a = 0, k = (j * 8 + b + PAD) * SIDE + i * 8 + PAD; a <= 8; a++, k++) { const y = h[k]; take(o, y, y); if (a < 8) { const r = (h[k + 1] - y) / step; take(o + 2, r, r) } if (b < 8) { const r = (h[k + SIDE] - y) / step; take(o + 4, r, r) } }
    for (let l = 1, w = 4; l < 4; l++, w /= 2) for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) { const o = (LAYERS[l] + j * w + i) * SPAN, p = (LAYERS[l - 1] + (j * 2 + (c >> 1)) * w * 2 + i * 2 + (c & 1)) * SPAN; for (let q = 0; q < SPAN; q += 2) take(o + q, out[p + q], out[p + q + 1]) }
    return out
  }
}
/** For along(): how far each point is from the line, and where along it. */ const FAR = new Float64Array(SIDE * SIDE), AT = new Float64Array(SIDE * SIDE)
