// The land as nature made it, before rivers, roads and people: the biome's shape, what stands around it, and the gullies that rain has cut. Only numbers, the same on every machine, so that a thread beside the
// game can work pieces of a large land out ahead (core/thread.ts).
import { clamp, noise2, smooth, type Rng } from '../../core/math'
import { duneRidge, Tools, type Edge, type Horizon, type ShapeFn } from '../shape'
import { Broad, relief, type Cone } from './relief'
import { CELLS, PAD, SIDE } from './tile'

export interface NatureSpec { edge: Edge; horizon: Horizon; /** Metres of the far relief. */ far?: number; /** Gullies on steep ground, 0..1. */ erode?: number; /** Water height, or null for a dry world. */ level: number | null; hills: number; seed: number; /** The shape has a coast. */ ocean?: boolean; /** A volcano in it. */ cone?: Cone }
/** Metres between the points for which nature is worked out where people walk. */
export const LATTICE = 4
/** Metres between the points of a piece from which on its ground is as patchy as on the average, everywhere alike. */
export const GRAINY = 16
const SQ = (a: number, b: number, k: number) => { const d = a > b ? a - b : b - a, m = a > b ? a : b; return d < k ? m + (k - d) * (k - d) / (4 * k) : m }

export class Nature {
  readonly tools: Tools; private readonly vast: boolean; private natural: (x: number, z: number, cell?: number) => number
  constructor(shape: ShapeFn, readonly o: NatureSpec, readonly half: number, /** A land of kilometres. */ wide: boolean, rng: Rng) {
    this.vast = wide; this.tools = new (wide ? Broad : Tools)(o.seed % 997, half, o.hills, o.level ?? 0, rng); this.natural = wide ? relief(shape, { seed: o.seed, half, hills: o.hills, level: o.level, horizon: o.horizon, far: o.far ?? 1, ocean: !!o.ocean, cone: o.cone }) : shape(this.tools)
  }
  /** Metres beyond the natural border of the play area; below 0 inside. The border wanders so the world does not look square. */
  out = (x: number, z: number) => {
    const { half } = this, s = this.tools.seed, a = x < 0 ? -x : x, b = z < 0 ? -z : z
    return SQ(a, b, half * 0.7) - half * (0.93 + 0.055 * noise2(x / half * 2.3 + 3.1, z / half * 2.3, s) + 0.02 * noise2(x / half * 7, z / half * 7 + 5, s))
  }
  /** Height anywhere, out to the horizon. */
  full = (x: number, z: number, /** Metres from point to point: what is too small for that is left out. */ cell = 0): number => {
    const { edge, horizon, level } = this.o, T = this.tools, out = this.out(x, z), low = level ?? 0; if (cell) (T as Broad).cell = cell; let h = this.natural(x, z, cell)
    if (this.vast && edge === 'water') { const d = smooth(-260, 30, out + T.n(x, z, 300, 3, 7) * 60); h = h * (1 - d) + Math.min(h, low - 18) * d } else if (out < -30) return h
    else if (edge === 'water') { const d = smooth(-26, 16, out + T.n(x, z, 40, 3, 7) * 9); h = h * (1 - d) + (low - 1 - Math.min(9, Math.max(0, out) * 0.12)) * d }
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
      else if (horizon === 'islands') { const m = T.n(x, z, this.vast ? 700 : 230, 5, 3); h = this.vast ? Math.max(h, low - 18 + smooth(0.24, 0.62, m) * 190 * smooth(150, 700, r) * far) : Math.max(h, low - 6 + smooth(0.16, 0.6, m) * 78 * smooth(120, 260, r) * far) }
      else if (horizon === 'plain') h += k * T.n(x, z, 160, 3, 3) * 5 * far
    }
    return h
  }
  /** Which points a piece is worked out for: how many in a row, how far apart, which of them lies on its corner, and how many more there are on every side, for what is made of a place hangs on what lies round it. */
  static net(step: number) { const base = Math.max(LATTICE, step), k = base / step, round = base <= 4 ? 4 : base <= 8 ? 3 : 2, off = (k > 1 ? Math.ceil(PAD / k) + 1 : PAD) + round, w = (k > 1 ? CELLS / k + 1 : CELLS + 1) + 2 * off; return { base, k, off, w, round } }
  /** Nature at those points. x, z: the corner of the piece. */
  points(x: number, z: number, step: number, out: Float64Array): Float64Array { const { base, off, w } = Nature.net(step); for (let j = 0, q = 0; j < w; j++) for (let i = 0; i < w; i++, q++) out[q] = this.full(x + (i - off) * base, z + (j - off) * base, base); return out }
  /** What makes the ground of a piece patchy where people walk: two numbers for each of its points, one for the ground and one for the grass, behind the first `from` of a list. In coarser pieces than GRAINY there is no room for it. */
  static grain(x: number, z: number, step: number, out: Float64Array, from = 0): Float64Array {
    if (step < GRAINY) for (let j = 0, q = from; j < SIDE; j++) for (let i = 0; i < SIDE; i++, q += 2) { const a = x + (i - PAD) * step, b = z + (j - PAD) * step; out[q] = noise2(a / 26, b / 26, 21) * 0.6 + noise2(a / 9, b / 9, 22) * 0.4; out[q + 1] = noise2(a / 17, b / 17, 23) * 0.6 + noise2(a / 6, b / 6, 24) * 0.4 } return out
  }
  /** The heights of a piece. own: the game's own height(), and given: nature at its points, if somebody has worked that out already. */
  piece(X: number, Z: number, step: number, h: Float32Array, own?: (x: number, z: number, natural: number) => number, given?: Float64Array) {
    const { base, k, off, w } = Nature.net(step), S = given ?? this.points(X, Z, step, NET), V = own ? OWN : S, cut = RAIN, low = this.o.level ?? -1e9; if (own) for (let j = 0, q = 0; j < w; j++) for (let i = 0; i < w; i++, q++) V[q] = own(X + (i - off) * base, Z + (j - off) * base, S[q])
    // Seen at so few points a steep wall that runs across them would be a row of teeth. So each point stands for the ground round it; but where people walk a game's own heights are what it says.
    if (!own || k === 1) even(V, w); this.rain(V, X, Z, step, cut)
    if (k === 1) { for (let j = 0, q = 0; j < SIDE; j++) for (let i = 0, o = (j + off - PAD) * w + off - PAD; i < SIDE; i++, q++, o++) h[q] = V[o] + cut[o]; return }
    // Where people walk its points lie closer together than nature is worked out for: between those the land is drawn round, with small dents of its own.
    if (!own) for (let q = 0; q < w * w; q++) SUM[q] = S[q] + cut[q]; rounded(own ? S : SUM, w, k, off, FINE); if (own) rounded(cut, w, k, off, DEEP)
    for (let j = 0, q = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, q++) { const x = X + (i - PAD) * step, z = Z + (j - PAD) * step, y = FINE[q] + noise2(x / 4, z / 4, 61) * 0.16 + noise2(x / 2, z / 2, 62) * 0.06; if (!own) { h[q] = y; continue } const o = own(x, z, y), d = Math.min(0, DEEP[q]) /* a round line through the cuts swings above them at an edge */; h[q] = o > low ? Math.max(o + d, Math.min(o, low + 0.4)) : o + d }
  }
  /** How deep rain has cut into the slopes. It only takes away: ridges stay as high as they were. Nowhere does it dig deeper than the lowest ground close by, so the foot of a wall and a rim stay what they are, and dry land stays dry. */
  private rain(V: Float64Array, X: number, Z: number, step: number, cut: Float64Array) {
    const { base, off, w, round } = Nature.net(step), R = round - 1, deep = (this.o.erode ?? 0) * 3.2, low = this.o.level ?? -1e9, r = Math.min(2, R); cut.fill(0, 0, w * w); if (!deep) return
    for (let j = round; j < w - round; j++) for (let i = round, q = j * w + i; i < w - round; i++, q++) {
      // How steep it is on the whole: a rim or a step alone would tear it into teeth.
      const gx = (V[q + r] - V[q - r] + V[q - w + r] - V[q - w - r] + V[q + w + r] - V[q + w - r]) / (6 * r * base), gz = (V[q + r * w] - V[q - r * w] + V[q + r * w - 1] - V[q - r * w - 1] + V[q + r * w + 1] - V[q - r * w + 1]) / (6 * r * base), steep = Math.sqrt(gx * gx + gz * gz); if (steep < 0.12) continue
      const v = (gullies(X + (i - off) * base, Z + (j - off) * base, gx, gz, base, this.tools.seed, 168, 0.4) - 2.5 * smooth(0.12, 0.75, steep)) * deep, y = V[q]; if (v >= 0) continue; let least = y; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const u = V[q + b * w + a]; if (u < least) least = u }
      const c = Math.max(v, (least - y) * 0.9); cut[q] = y > low ? Math.max(c, Math.min(0, low + 0.4 - y)) : c
    }
  }
}
/** Room to work in. */ const ROOM = (SIDE + 8) ** 2, NET = new Float64Array(ROOM), OWN = new Float64Array(ROOM), SUM = new Float64Array(ROOM), RAIN = new Float64Array(ROOM), FINE = new Float64Array(SIDE * SIDE), DEEP = new Float64Array(SIDE * SIDE), ROWS = new Float64Array(SIDE * (SIDE + 8))
/** Puts in place of every point but those at the rim what lies round it on the average: a quarter of it, an eighth of each neighbour, a sixteenth of those across. */
function even(V: Float64Array, w: number) {
  for (let j = 0, q = 0; j < w; j++, q++) { let was = V[q]; q++; for (let i = 1; i < w - 1; i++, q++) { const y = V[q]; V[q] = (was + 2 * y + V[q + 1]) / 4; was = y } }
  for (let i = 0; i < w; i++) { let was = V[i]; for (let j = 1, q = w + i; j < w - 1; j++, q += w) { const y = V[q]; V[q] = (was + 2 * y + V[q + w]) / 4; was = y } }
}
/** Draws a smooth land through points that lie k times as far apart as those of a piece. w: numbers in a row of them, off: which of them lies on the corner of the piece. */
function rounded(from: Float64Array, w: number, k: number, off: number, to: Float64Array) {
  const at = (i: number) => { const u = off + (i - PAD) / k, q = Math.floor(u); return [q, u - q] }, cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  for (let i = 0; i < SIDE; i++) { const [q, f] = at(i); for (let j = 0; j < w; j++) { const o = j * w + q; ROWS[j * SIDE + i] = f ? cubic(from[o - 1], from[o], from[o + 1], from[o + 2], f) : from[o] } }
  for (let j = 0; j < SIDE; j++) { const [q, f] = at(j); for (let i = 0, o = q * SIDE; i < SIDE; i++, o++) to[j * SIDE + i] = f ? cubic(ROWS[o - SIDE], ROWS[o], ROWS[o + SIDE], ROWS[o + 2 * SIDE], f) : ROWS[o] }
}
const cos1 = (t: number) => { t -= Math.floor(t); const a = t < 0.5 ? t * 4 - 1 : 3 - t * 4; return -a * (1.5 - 0.5 * a * a) } // a cheap cosine of 2 pi t, same on every machine
/** Ridges and gullies that follow the slope (gx, gz), after Clay John's and Rune Johansen's erosion noise. */
export function gullies(x: number, z: number, gx: number, gz: number, cell: number, seed: number, /** Metres from one to the next, of the largest. */ widest = 46, /** How deep the next smaller ones are beside them. */ fall = 0.5): number {
  const steep0 = Math.sqrt(gx * gx + gz * gz); if (steep0 < 0.12) return 0
  let sum = 0, dx = -gz, dz = gx, amp = 1; const force = smooth(0.12, 0.75, steep0)
  for (let o = 0, wave = widest; o < 4; o++, wave *= 0.48, amp *= fall) {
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
