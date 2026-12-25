// How a floor is cut into pieces: where each lies, how far it reaches, which of them touch, and the one shape all of them together are for the physics. Numbers only.
import { ShapeUtils, Vector2 } from 'three'
import { fail } from '../../core/errors'
import { clamp, TAU } from '../../core/math'
import { rowsOf } from '../../world/level/map'

export type FloorShape = 'hexagons' | 'squares' | 'slices' | 'disc'
export interface PlanOptions { shape: FloorShape; r: number; size?: [number, number]; hole: number; wide: number; map?: string | string[] }
/** One piece as it is cut: outlines run round so that their upper side looks up. */
export interface Cut { x: number; z: number; poly: [number, number][]; /** 0 in the middle, one more for every ring round it. */ ring: number; /** Which way it is turned, for its looks. */ turn: number; /** Pieces of one mould look alike. */ mould: string; /** Which colour it takes, so that neighbours differ. */ hue: number; letter?: string }
export interface Plan { cuts: Cut[]; /** Outlines round their own middle. */ moulds: Map<string, [number, number][]>; r: number }

/** Every ring of slices is cut at some of these places, so that corners of neighbours meet. */
const TICKS = 72, PARTS = [1, 2, 3, 4, 6, 8, 9, 12, 18, 24, 36]
const area = (p: [number, number][]) => p.reduce((s, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * z }, 0) / 2
const up = (p: [number, number][]) => area(p) > 0 ? p.slice().reverse() : p
const at = (tick: number, r: number): [number, number] => { const a = (tick % TICKS) / TICKS * TAU; return [Math.sin(a) * r, Math.cos(a) * r] }

export function cut(o: PlanOptions): Plan {
  const { shape, size, hole, wide } = o, cuts: Cut[] = [], moulds = new Map<string, [number, number][]>(), W = size ? size[0] / 2 : o.r, D = size ? size[1] / 2 : o.r; let r = size ? Math.hypot(W, D) : o.r
  const lay = (mould: string, x: number, z: number, ring: number, hue: number, turn = 0, letter?: string) => cuts.push({ x, z, ring, hue, turn, mould, letter, poly: moulds.get(mould)!.map(([u, v]) => [x + u, z + v]) })
  if (o.map !== undefined) {
    const [rows, ...more] = rowsOf(o.map, 'g.floor map'); if (more.length) fail('g.floor: the map has several storeys.', 'Give one map, and layers: 3 for storeys that look alike.'); const cols = Math.max(...rows.map((x) => x.length)), h = wide / 2; moulds.set('square', up([[-h, -h], [h, -h], [h, h], [-h, h]])); r = 0
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === ' ') return; const x = (i - (cols - 1) / 2) * wide, z = (j - (rows.length - 1) / 2) * wide; r = Math.max(r, Math.hypot(x, z) + h); lay('square', x, z, Math.round(Math.max(Math.abs(x), Math.abs(z)) / wide), (i + j) % 2, 0, ch) }))
  } else if (shape === 'hexagons') {
    const S = wide / Math.sqrt(3), n = Math.ceil(Math.max(W, D) / (S * 1.5)) + 1; moulds.set('hexagon', up(Array.from({ length: 6 }, (_, i) => { const a = (i + 0.5) / 6 * TAU; return [Math.cos(a) * S, Math.sin(a) * S] })))
    for (let q = -n * 2; q <= n * 2; q++) for (let k = -n; k <= n; k++) { const x = wide * (q + k / 2), z = 1.5 * S * k, d = Math.hypot(x, z), ring = Math.max(Math.abs(q), Math.abs(k), Math.abs(q + k)); if (d < hole + wide * 0.3 && hole > 0 || (size ? Math.abs(x) > W - wide * 0.42 || Math.abs(z) > D - S * 0.8 : d > o.r - wide * 0.4)) continue; lay('hexagon', x, z, ring, ((q - k) % 3 + 3) % 3, ((q * 7 + k * 13) % 6) / 6 * TAU) }
  } else if (shape === 'squares') {
    const nx = Math.max(1, Math.round(W * 2 / wide)), nz = Math.max(1, Math.round(D * 2 / wide)), a = W / nx, b = D / nz; moulds.set('square', up([[-a, -b], [a, -b], [a, b], [-a, b]])); r = Math.hypot(W, D)
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i * 2 + 1 - nx) * a, z = (j * 2 + 1 - nz) * b; if (hole > 0 && Math.hypot(x, z) < hole + Math.min(a, b) * 0.6) continue; lay('square', x, z, Math.round(Math.max(Math.abs(x) / a, Math.abs(z) / b) / 2), (i + j) % 2) }
  } else {
    // A hub, and rings cut like a cake. 'disc' is the same in one piece.
    const whole = shape === 'disc', hub = hole > 0 ? 0 : whole ? o.r : clamp(wide * 0.95, o.r * 0.12, o.r * 0.6), rings = whole ? (hole > 0 ? 1 : 0) : Math.max(1, Math.round((o.r - (hub || hole)) / wide)), w = (o.r - (hub || hole)) / Math.max(1, rings)
    if (hub) { moulds.set('hub', up(Array.from({ length: TICKS }, (_, i) => at(i, hub)))); lay('hub', 0, 0, 0, 2) }
    for (let k = 0; k < rings; k++) {
      const a = (hub || hole) + k * w, b = a + w, m = (a + b) / 2, want = TAU * m / wide, n = whole ? 1 : PARTS.reduce((p, q) => Math.abs(q - want) < Math.abs(p - want) ? q : p), step = TICKS / n, name = `slice ${k}`
      const arc = (from: number): [number, number][] => { const out = Array.from({ length: step + 1 }, (_, i) => at(from + i, b)), inner = Array.from({ length: step + 1 }, (_, i) => at(from + step - i, a)); return up([...out, ...inner]) }
      if (n === 1) { moulds.set(name, arc(0)); cuts.push({ x: 0, z: 0, ring: k + 1, hue: k, turn: 0, mould: name, poly: arc(0) }); continue }
      const h = step / 2 / TICKS * TAU, s0 = Math.sin(h), c0 = Math.cos(h); moulds.set(name, arc(0).map(([x, z]) => [x * c0 - z * s0, x * s0 + z * c0 - m]))
      for (let i = 0; i < n; i++) { const turn = (i + 0.5) / n * TAU; cuts.push({ x: Math.sin(turn) * m, z: Math.cos(turn) * m, ring: k + 1, hue: (i + k) % 2, turn, mould: name, poly: arc(i * step) }) }
    }
  }
  if (!cuts.length) fail('g.floor has no pieces.', `Make r (${o.r}) larger than pieces (${wide}) and hole (${hole}).`); return { cuts, moulds, r }
}

/** The flat top of all pieces that are there, and a wall wherever one ends: one shape without seams, or balls that land where two pieces meet would be thrown aside. */
export class Slab {
  readonly points: Float32Array; private tops: Uint32Array[]; private rims: { a: number; b: number; next: number }[][]; private n: number
  /** For every piece those that touch it. */ readonly next: number[][]
  constructor(cuts: Cut[], h: number, readonly layers: number, gap: number) {
    const ids = new Map<string, number>(), xz: number[] = [], id = ([x, z]: [number, number]) => { const X = Math.round(x * 1e4) / 1e4 + 0, Z = Math.round(z * 1e4) / 1e4 + 0, k = `${X},${Z}`; let i = ids.get(k); if (i === undefined) { ids.set(k, i = xz.length / 2); xz.push(X, Z) } return i }
    const loops = cuts.map((c) => c.poly.map(id)); this.tops = cuts.map((c, k) => Uint32Array.from(ShapeUtils.triangulateShape(c.poly.map(([x, z]) => new Vector2(x, z)), []).flatMap((t) => { const [a, b, d] = t.map((i) => loops[k][i]), s = (xz[b * 2] - xz[a * 2]) * (xz[d * 2 + 1] - xz[a * 2 + 1]) - (xz[b * 2 + 1] - xz[a * 2 + 1]) * (xz[d * 2] - xz[a * 2]); return Math.abs(s) < 1e-9 ? [] : s < 0 ? [a, b, d] : [a, d, b] })))
    const sides = new Map<string, number>(); loops.forEach((l, k) => l.forEach((a, i) => { const b = l[(i + 1) % l.length]; if (a !== b) sides.set(`${a}>${b}`, k) })); this.rims = loops.map((l) => l.flatMap((a, i) => { const b = l[(i + 1) % l.length]; return a === b ? [] : [{ a, b, next: sides.get(`${b}>${a}`) ?? -1 }] }))
    this.next = this.rims.map((r, k) => [...new Set(r.map((e) => e.next))].filter((q) => q >= 0 && q !== k)); this.n = xz.length / 2; this.points = new Float32Array(this.n * 2 * layers * 3); for (let l = 0; l < layers; l++) for (let j = 0; j < 2; j++) for (let i = 0; i < this.n; i++) { const o = ((l * 2 + j) * this.n + i) * 3; this.points[o] = xz[i * 2]; this.points[o + 1] = -l * gap - j * h; this.points[o + 2] = xz[i * 2 + 1] }
  }
  /** Its triangles now. there: is this piece of this storey solid? */
  faces(there: (piece: number, layer: number) => boolean): Uint32Array {
    const out: number[] = [], { n, tops, rims } = this
    for (let l = 0; l < this.layers; l++) { const o = l * 2 * n, low = o + n; for (let k = 0; k < tops.length; k++) if (there(k, l)) { const t = tops[k]; for (let i = 0; i < t.length; i++) out.push(t[i] + o); for (const { a, b, next } of rims[k]) if (next !== k && (next < 0 || !there(next, l))) out.push(b + o, a + o, a + low, b + o, a + low, b + low) } }
    return Uint32Array.from(out)
  }
}
