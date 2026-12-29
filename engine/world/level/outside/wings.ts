// Finds out which roofs a plan of any shape wants: the largest rectangle gets the main one, and what sticks out of it wings of its own, whose ridges run into it.
import type { Rng } from '../../../core/math'
import type { Run } from '../lattice'

/** What stands in a square: nothing, a house, the wall round a yard, or the yard itself under the sky. */
export const NONE = 0, HOUSE = 1, WALL = 2, YARD = 3
/** Where walls stand and how high they are: squares between the lines on which anything changes. */
export interface Plan { xs: number[]; zs: number[]; nx: number; nz: number; is: Uint8Array; /** Top of the walls in every square; NaN where nothing stands. */ top: Float64Array; /** 1 where another storey stands on it. */ over: Uint8Array; /** 1 where there is nothing below it. */ hang: Uint8Array }
export interface Box { x0: number; z0: number; x1: number; z1: number }
/** One roof over a rectangle. Sides count as in DIRS: -z, +x, +z, -x. */
export interface Wing extends Box { /** Top of its walls. */ y: number; /** Its ridge runs along x (0) or z (1). */ axis: 0 | 1; /** What lies beyond each side: nothing, more of the house, or a higher wall. */ by: By[]; /** 0 for the main one of a block. */ rank: number; /** It leans on a wall and falls towards this side. */ lean?: number; /** One tooth of a saw: what it leans on is glass. */ saw?: boolean }
export type By = 'open' | 'house' | 'wall'
interface Cells { i0: number; j0: number; i1: number; j1: number }

/** The plan on the fewest lines that tell all of it. xs, zs: the lines there are; is, tops, over, hang: what every square between them holds. */
export function planOf(xs: ArrayLike<number>, zs: ArrayLike<number>, is: Uint8Array, tops: Float64Array, over: Uint8Array, hang: Uint8Array): Plan {
  const N = xs.length - 1, M = zs.length - 1, same = (a: number, b: number) => is[a] === is[b] && Object.is(tops[a], tops[b]) && over[a] === over[b] && hang[a] === hang[b]
  // Lines without any width between them are one, and so are those beside which nothing changes.
  const lines = (at: ArrayLike<number>, n: number, across: ArrayLike<number>, m: number, k: (i: number, j: number) => number) => { const out: number[] = []; let was = -1; for (let i = 0; i < n; i++) { if (at[i + 1] - at[i] <= 1e-6) continue; let alike = was >= 0; for (let j = 0; j < m && alike; j++) if (across[j + 1] - across[j] > 1e-6 && !same(k(was, j), k(i, j))) alike = false; if (!alike) out.push(i); was = i } return out }
  const cols = lines(xs, N, zs, M, (i, j) => j * N + i), rows = lines(zs, M, xs, N, (j, i) => j * N + i), nx = cols.length, nz = rows.length, pick = <T extends Uint8Array | Float64Array>(a: T, b: T) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) b[j * nx + i] = a[rows[j] * N + cols[i]]; return b }
  return { xs: [...cols.map((i) => xs[i]), xs[N]], zs: [...rows.map((j) => zs[j]), zs[M]], nx, nz, is: pick(is, new Uint8Array(nx * nz)), top: pick(tops, new Float64Array(nx * nz)), over: pick(over, new Uint8Array(nx * nz)), hang: pick(hang, new Uint8Array(nx * nz)) }
}
/** Pieces of a plan that hang together. */
export function pieces(P: Plan, on: (k: number) => boolean): Uint8Array[] {
  const { nx, nz } = P, seen = new Uint8Array(nx * nz), out: Uint8Array[] = []; for (let k = 0; k < nx * nz; k++) { if (seen[k] || !on(k)) continue; const m = new Uint8Array(nx * nz), l = [k]; seen[k] = m[k] = 1; for (let q = 0; q < l.length; q++) { const i = l[q] % nx, j = (l[q] / nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b, n = z * nx + x; if (x < 0 || z < 0 || x >= nx || z >= nz || seen[n] || !on(n)) continue; seen[n] = m[n] = 1; l.push(n) } } out.push(m) } return out
}
/** All rectangles in a piece that cannot grow. */
function rectangles(P: Plan, m: Uint8Array): Cells[] {
  const { nx, nz } = P, out: Cells[] = [], ok = new Uint8Array(nx), full = (j: number, a: number, b: number) => { if (j < 0 || j >= nz) return false; for (let i = a; i < b; i++) if (!m[j * nx + i]) return false; return true }
  for (let j0 = 0; j0 < nz; j0++) { ok.fill(1); for (let j1 = j0; j1 < nz; j1++) { let any = false; for (let i = 0; i < nx; i++) { ok[i] &= m[j1 * nx + i]; if (ok[i]) any = true } if (!any) break; for (let i = 0; i < nx; i++) { if (!ok[i]) continue; let e = i + 1; while (e < nx && ok[e]) e++; if (!full(j0 - 1, i, e) && !full(j1 + 1, i, e)) out.push({ i0: i, j0, i1: e, j1: j1 + 1 }); i = e } } } return out
}
export interface Wants { /** Leans on walls up to so many metres deep. */ lean: number; rng: Rng }
/** The roofs of one piece. y: top of its walls. */
export function wingsOf(P: Plan, m: Uint8Array, y: number, o: Wants): Wing[] {
  const { nx, nz, xs, zs, over } = P, all = rectangles(P, m), left = m.slice(), out: Wing[] = [], size = (r: Cells) => [xs[r.i1] - xs[r.i0], zs[r.j1] - zs[r.j0]], sum = new Float64Array((nx + 1) * (nz + 1))
  const count = () => { for (let j = 0; j < nz; j++) for (let i = 0, s = 0; i < nx; i++) { s += left[j * nx + i] * (xs[i + 1] - xs[i]) * (zs[j + 1] - zs[j]); sum[(j + 1) * (nx + 1) + i + 1] = sum[j * (nx + 1) + i + 1] + s } }, open = (r: Cells) => sum[r.j1 * (nx + 1) + r.i1] - sum[r.j0 * (nx + 1) + r.i1] - sum[r.j1 * (nx + 1) + r.i0] + sum[r.j0 * (nx + 1) + r.i0]
  const mine: Cells[] = []; for (let n = 0; n < 60; n++) {
    count(); let best: Cells | undefined, top = 1e-6; for (const r of all) { const a = open(r); if (a <= 1e-6) continue; const [w, d] = size(r), v = a * Math.min(1, 0.55 + 0.45 * Math.min(w, d) / 6); if (v > top + 1e-9) { top = v; best = r } } if (!best) break
    // What of it is new, and where it runs on into what has a roof already.
    const r = best, own = { i0: nx, j0: nz, i1: 0, j1: 0 }; for (let j = r.j0; j < r.j1; j++) for (let i = r.i0; i < r.i1; i++) if (left[j * nx + i]) { own.i0 = Math.min(own.i0, i); own.j0 = Math.min(own.j0, j); own.i1 = Math.max(own.i1, i + 1); own.j1 = Math.max(own.j1, j + 1); left[j * nx + i] = 0 }
    const box = { x0: xs[r.i0], z0: zs[r.j0], x1: xs[r.i1], z1: zs[r.j1] }, [w, d] = size(r), alongZ = own.j0 > r.j0 || own.j1 < r.j1, alongX = own.i0 > r.i0 || own.i1 < r.i1; let axis: 0 | 1 = Math.abs(w / d - 1) < 0.12 ? (o.rng.chance(0.5) ? 0 : 1) : w >= d ? 0 : 1, rank = 0
    if (alongX !== alongZ) {
      // A wing that looks out: its ridge ends in the one it comes from. One that is wider than that goes through it to the other side, and what is only a shallow step widens it.
      const wide = alongZ ? w : d, deep = alongZ ? zs[own.j1] - zs[own.j0] : xs[own.i1] - xs[own.i0]; rank = 1; let through = false
      const from = (e: number, inner: number, sign: number) => {
        const x = alongZ ? (box.x0 + box.x1) / 2 : inner + sign * 0.05, z = alongZ ? inner + sign * 0.05 : (box.z0 + box.z1) / 2, q = out.find((q) => q.x0 < x && q.x1 > x && q.z0 < z && q.z1 > z); if (!q) return e
        if (q.axis === (alongZ ? 1 : 0)) return inner + sign * 0.4; if (wide > (alongZ ? q.z1 - q.z0 : q.x1 - q.x0) * 1.03) { through = true; return e } const mid = alongZ ? (q.z0 + q.z1) / 2 : (q.x0 + q.x1) / 2; return sign < 0 ? Math.max(e, Math.min(inner, mid)) : Math.min(e, Math.max(inner, mid))
      }, ends = { ...box }; if (alongZ) { if (own.j0 > r.j0) ends.z0 = from(box.z0, zs[own.j0], -1); if (own.j1 < r.j1) ends.z1 = from(box.z1, zs[own.j1], 1) } else { if (own.i0 > r.i0) ends.x0 = from(box.x0, xs[own.i0], -1); if (own.i1 < r.i1) ends.x1 = from(box.x1, xs[own.i1], 1) }
      if (!through || deep > wide * 0.6) axis = alongZ ? 1 : 0; if (!through) Object.assign(box, ends)
    }
    mine.push(r); out.push({ ...box, y, axis, rank, by: [] })
  }
  // What lies beyond its sides, over most of their length.
  for (const [k, q] of out.entries()) q.by = [0, 1, 2, 3].map((e): By => {
    const r = mine[k], across = e % 2 === 1, edge = e === 0 ? q.z0 : e === 1 ? q.x1 : e === 2 ? q.z1 : q.x0, full = e === 0 ? zs[r.j0] : e === 1 ? xs[r.i1] : e === 2 ? zs[r.j1] : xs[r.i0]; if (Math.abs(edge - full) > 1e-6) return 'house'
    let house = 0, wall = 0, len = 0; const at = e === 0 ? r.j0 - 1 : e === 1 ? r.i1 : e === 2 ? r.j1 : r.i0 - 1; for (let s = across ? r.j0 : r.i0; s < (across ? r.j1 : r.i1); s++) { const i = across ? at : s, j = across ? s : at, l = across ? zs[s + 1] - zs[s] : xs[s + 1] - xs[s]; len += l; if (i < 0 || j < 0 || i >= nx || j >= nz) continue; if (over[j * nx + i] || !m[j * nx + i] && P.is[j * nx + i] === HOUSE && P.top[j * nx + i] > y + 0.2) wall += l; else if (m[j * nx + i]) house += l } return wall > len * 0.6 ? 'wall' : house > len * 0.98 ? 'house' : 'open'
  })
  // What is shallow and stands along a higher wall leans on it.
  for (const q of out) { const w = q.x1 - q.x0, d = q.z1 - q.z0; for (const e of [0, 1, 2, 3]) if (q.by[e] === 'wall' && (e % 2 ? w : d) <= o.lean && (e % 2 ? d : w) >= (e % 2 ? w : d) * 0.9 && q.lean === undefined) { q.lean = (e + 2) % 4; q.axis = e % 2 ? 1 : 0 } if (q.lean === undefined && q.by.includes('wall')) { const e = q.by.indexOf('wall'); if (q.by[(e + 2) % 4] === 'open' || q.by[(e + 2) % 4] === 'wall') q.axis = e % 2 ? 0 : 1 } }
  return out
}
/** Faces between squares, straight and as long as they can be, like those of a lattice. what says for a square and the one beyond its side (-1: outside the plan) which kind of face stands there, or false for none: where that changes a new face begins. */
export function outline(P: Plan, what: (own: number, off: number) => string | false): (Run & { by: string })[] {
  const { nx, nz, xs, zs } = P, out: (Run & { by: string })[] = [], K = (i: number, j: number) => i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i, by = (own: number, off: number) => own >= 0 && what(own, off)
  for (const across of [true, false]) for (const n of [1, -1]) {
    const Q = across ? nz : nx, L = across ? nx : nz, qs = across ? zs : xs, ps = across ? xs : zs, at = (p: number, q: number) => across ? K(p, q) : K(q, p)
    for (let p = 0; p <= L; p++) for (let q = 0; q < Q; q++) {
      const own = (s: number) => s < 0 || s >= Q ? -1 : at(n > 0 ? p - 1 : p, s), off = (s: number) => s < 0 || s >= Q ? -1 : at(n > 0 ? p : p - 1, s), b = by(own(q), off(q)); if (b === false) continue; let e = q + 1; while (e < Q && by(own(e), off(e)) === b) e++
      // Beyond its end the wall turns towards whoever looks at it where a face like this one stands across, goes on where another one lies beside it, else it turns away.
      const end = (s: number, from: number): Run['left'] => by(off(s), off(from)) !== false && off(s) >= 0 ? 'in' : by(own(s), off(s)) !== false && own(s) >= 0 ? 'on' : 'out', lo = end(q - 1, q), hi = end(e, e - 1), flip = across ? n > 0 : n < 0, from = qs[flip ? e : q], d = flip ? -1 : 1
      out.push({ x: across ? ps[p] : from, z: across ? from : ps[p], dx: across ? 0 : d, dz: across ? d : 0, nx: across ? n : 0, nz: across ? 0 : n, len: qs[e] - qs[q], room: -1, kind: 0, left: flip ? hi : lo, right: flip ? lo : hi, holes: [], by: b }); q = e - 1
    }
  } return out
}
/** Rectangles that cover all squares that count, as few as come by themselves. */
export function boxesOf(P: Plan, on: (k: number) => boolean): Box[] {
  const { nx, nz, xs, zs } = P, done = new Uint8Array(nx * nz), out: Box[] = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const ok = (k: number) => !done[k] && on(k); if (!ok(j * nx + i)) continue; let e = i + 1; while (e < nx && ok(j * nx + e)) e++; let f = j + 1; for (; f < nz; f++) { let all = true; for (let q = i; q < e && all; q++) all = ok(f * nx + q); if (!all) break } for (let b = j; b < f; b++) for (let a = i; a < e; a++) done[b * nx + a] = 1; out.push({ x0: xs[i], z0: zs[j], x1: xs[e], z1: zs[f] }) } return out
}
/** What is left of rectangles round a hole. */
export const less = (l: Box[], h: Box): Box[] => l.flatMap((b) => {
  const x0 = Math.max(b.x0, h.x0), x1 = Math.min(b.x1, h.x1), z0 = Math.max(b.z0, h.z0), z1 = Math.min(b.z1, h.z1); if (x1 - x0 < 1e-6 || z1 - z0 < 1e-6) return [b]
  return [{ ...b, z1: z0 }, { ...b, z0: z1 }, { x0: b.x0, x1: x0, z0, z1 }, { x0: x1, x1: b.x1, z0, z1 }].filter((q) => q.x1 - q.x0 > 1e-6 && q.z1 - q.z0 > 1e-6)
})
