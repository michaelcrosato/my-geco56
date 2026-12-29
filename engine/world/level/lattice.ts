// The exact ground plan of a storey: every cell is cut into 3 × 3 parts, so that walls thinner than a cell have straight faces,
// clean corners and no gaps. From it come the wall faces, the floors and the boxes that things collide with.
import { DIRS, isOpen, type LevelCell, type Mouth, type Storey } from './map'

export const VOID = 0, SOLID = 1, FLOOR = 2, POOL = 3, STAIRS = 4, HOLE = 5
export interface Rect { x0: number; z0: number; x1: number; z1: number; kind: number; room: number; other: boolean }
/** A straight piece of wall face as somebody in front of it sees it: it starts at (x, z) and runs along (dx, dz); (nx, nz) points into the room. */
export interface Run {
  x: number; z: number; dx: number; dz: number; nx: number; nz: number; len: number; room: number; kind: number
  /** What happens at the left and right end: the wall turns towards you, away from you, or just goes on. */ left: End; right: End
  holes: Hole[]
}
export type End = 'in' | 'out' | 'on'
export interface Hole { s0: number; s1: number; y0: number; y1: number; top: HoleTop; cell: LevelCell; /** Its upper edge from left to right, where that has a shape of its own. */ line?: [number, number][] }
export type HoleTop = 'flat' | 'arch' | 'point' | 'cut'

export class Lattice {
  readonly N: number; readonly M: number; readonly kind: Uint8Array; readonly room: Int16Array; readonly other: Uint8Array; readonly xs: Float64Array; readonly zs: Float64Array
  constructor(readonly s: Storey, readonly cell: number, readonly thick: number, /** Tunnels that end at the wall of the room they open into, and do not reach half a cell into it. */ mouths: Mouth[] = [], /** Cells with a channel down their middle, as wide as walls are thick. */ channel: (c: LevelCell) => boolean = () => false) {
    const C = s.cols + 2, R = s.rows + 2, N = this.N = C * 3, M = this.M = R * 3, h = cell / 2, t = thick / 2
    this.kind = new Uint8Array(N * M); this.room = new Int16Array(N * M).fill(-1); this.other = new Uint8Array(N * M); this.xs = new Float64Array(N + 1); this.zs = new Float64Array(M + 1)
    for (let c = 0; c < C; c++) { const x = s.at(c - 1, 0)!.pos.x; this.xs.set([x - h, x - t, x + t, x + h], c * 3) } for (let r = 0; r < R; r++) { const z = s.at(0, r - 1)!.pos.z; this.zs.set([z - h, z - t, z + t, z + h], r * 3) }
    const queue: number[] = [], seen = new Uint8Array(N * M)
    for (const c of s.cells) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = this.id(c.col, c.row, a, b)
      if (c.kind === 'mass') { this.kind[k] = SOLID; seen[k] = 1 }
      else if (isOpen(c.kind) || c.kind === 'hole') { this.kind[k] = c.kind === 'pool' || c.kind === 'track' ? POOL : c.kind === 'stairs' ? STAIRS : c.kind === 'hole' ? HOLE : FLOOR; this.room[k] = (c.room ?? c.over)?.id ?? -1; this.other[k] = c.other ? 1 : 0; seen[k] = 1; queue.push(k) }
      else if (c.kind !== 'void' && (!a && !b || (!b && s.wall(c.col + a, c.row)) || (!a && s.wall(c.col, c.row + b)) || (a && b && s.wall(c.col + a, c.row) && s.wall(c.col, c.row + b) && s.wall(c.col + a, c.row + b)))) { this.kind[k] = SOLID; seen[k] = 1 }
      else if (c.kind === 'void') seen[k] = 1
    }
    // It runs from cell to cell, and at the end of a tunnel on to the wall.
    for (const c of s.cells) if (channel(c)) { const by = DIRS.filter(([a, b]) => { const n = s.at(c.col + a, c.row + b); return n && channel(n) }); if (by.length === 1 && s.kind(c.col - by[0][0], c.row - by[0][1]) === 'wall') by.push([-by[0][0], -by[0][1]] as never); for (const [a, b] of [[0, 0], ...by]) this.kind[this.id(c.col, c.row, a, b)] = POOL }
    for (const { cell: c, dir, into } of mouths) if (s.at(c.col, c.row) === c) { const [x, y] = DIRS[dir]; for (const e of [-1, 0, 1]) this.room[this.id(c.col, c.row, x || e, y || e)] = into.id }
    // The strips beside a wall belong to whatever lies in front of it.
    for (let i = 0; i < queue.length; i++) { const k = queue[i], x = k % N; for (const n of [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, k - N, k + N]) if (n >= 0 && n < seen.length && !seen[n]) { seen[n] = 1; this.kind[n] = this.kind[k]; this.room[n] = this.room[k]; queue.push(n) } }
  }
  id(col: number, row: number, a: number, b: number) { return ((row + 1) * 3 + b + 1) * this.N + (col + 1) * 3 + a + 1 }
  private wide(i: number) { return this.xs[i + 1] - this.xs[i] > 1e-6 } private deep(j: number) { return this.zs[j + 1] - this.zs[j] > 1e-6 }

  /** Joins parts into as few rectangles as possible. */
  rects(want: (kind: number) => boolean, byRoom = true, where?: (k: number) => boolean): Rect[] {
    const { N, M, kind, room, other, xs, zs } = this, done = new Uint8Array(N * M), out: Rect[] = []
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i; if (done[k] || !want(kind[k]) || (where && !where(k)) || !this.wide(i) || !this.deep(j)) continue
      const same = (q: number) => !done[q] && kind[q] === kind[k] && other[q] === other[k] && (!byRoom || room[q] === room[k]) && (!where || where(q))
      let i1 = i + 1; while (i1 < N && (!this.wide(i1) || same(j * N + i1))) i1++; while (!this.wide(i1 - 1)) i1--
      let j1 = j + 1; for (; j1 < M; j1++) { if (!this.deep(j1)) continue; let ok = true; for (let x = i; x < i1 && ok; x++) if (this.wide(x) && !same(j1 * N + x)) ok = false; if (!ok) break } while (!this.deep(j1 - 1)) j1--
      for (let y = j; y < j1; y++) for (let x = i; x < i1; x++) done[y * N + x] = 1
      out.push({ x0: xs[i], z0: zs[j], x1: xs[i1], z1: zs[j1], kind: kind[k], room: room[k], other: !!other[k] })
    }
    return out
  }
  /** Every wall face, inside and (with room -1) outside. */
  runs(): Run[] {
    const { N, M, kind, room, xs, zs } = this, out: Run[] = []
    // across: faces that look along x; otherwise along z. The same walk serves both with the axes swapped.
    for (const across of [true, false]) {
      const P = across ? N : M, Q = across ? M : N, at = (p: number, q: number) => p < 0 || q < 0 || p >= P || q >= Q ? -1 : across ? q * N + p : p * N + q, K = (p: number, q: number) => { const k = at(p, q); return k < 0 ? VOID : kind[k] }, ps = across ? xs : zs, qs = across ? zs : xs, size = (q: number) => qs[q + 1] - qs[q] > 1e-6, thickP = (p: number) => ps[p + 1] - ps[p] > 1e-6
      for (let p = 1; p < P; p++) {
        if (!thickP(p)) continue; let back = p - 1; while (back > 0 && !thickP(back)) back--
        const face = (q: number) => { const a = K(back, q) === SOLID, b = K(p, q) === SOLID; return a === b ? 0 : a ? 1 : -1 }
        for (let q = 0; q < Q; q++) {
          if (!size(q)) continue; const n = face(q); if (!n) continue
          const front = n > 0 ? p : back, behind = n > 0 ? back : p, k0 = at(front, q); let q1 = q + 1
          while (q1 < Q && (!size(q1) || (face(q1) === n && kind[at(front, q1)] === kind[k0] && room[at(front, q1)] === room[k0]))) q1++; while (!size(q1 - 1)) q1--
          const end = (e: number, step: number): End => { while (e >= 0 && e < Q && !size(e)) e += step; if (K(front, e) === SOLID) return 'in'; return K(behind, e) === SOLID ? 'on' : 'out' }, lo = end(q - 1, -1), hi = end(q1, 1), a = qs[q], b = qs[q1], c = ps[p]
          // Facing +x or -z the wall runs from high to low as seen from the front.
          const flip = across ? n > 0 : n < 0, from = flip ? b : a, d = flip ? -1 : 1
          out.push({ x: across ? c : from, z: across ? from : c, dx: across ? 0 : d, dz: across ? d : 0, nx: across ? n : 0, nz: across ? 0 : n, len: b - a, room: kind[k0] === VOID ? -1 : room[k0], kind: kind[k0], left: flip ? hi : lo, right: flip ? lo : hi, holes: [] }); q = q1 - 1
        }
      }
    }
    return out
  }
}
/** Cuts doorways and windows into the faces they belong to. */
export function cutHoles(runs: Run[], cells: LevelCell[], thick: number, shape: (c: LevelCell) => { w: number; y0: number; y1: number; top: HoleTop } | null) {
  for (const c of cells) {
    const o = shape(c); if (!o) continue; const through = DIRS[c.dir]
    for (const r of runs) {
      if (r.nx !== 0 !== (through[0] !== 0)) continue
      const off = (r.x - c.pos.x) * r.nx + (r.z - c.pos.z) * r.nz; if (Math.abs(off - thick / 2) > 1e-3) continue
      const s = (c.pos.x - r.x) * r.dx + (c.pos.z - r.z) * r.dz; if (s < -1e-3 || s > r.len + 1e-3) continue
      r.holes.push({ s0: s - o.w / 2, s1: s + o.w / 2, y0: o.y0, y1: o.y1, top: o.top, cell: c }); r.holes.sort((a, b) => a.s0 - b.s0)
    }
  }
}
/** How far every place of a storey is from the nearest wall, in squares k to the metre; below 0 inside walls. Doorways are open. */
export class Distance {
  readonly nx: number; readonly nz: number; readonly x0: number; readonly z0: number; readonly d: Float32Array
  constructor(L: Lattice, readonly k: number, readonly reach: number, gaps: Map<LevelCell, number>) {
    this.x0 = L.xs[0]; this.z0 = L.zs[0]; this.nx = Math.round((L.xs[L.N] - this.x0) * k); this.nz = Math.round((L.zs[L.M] - this.z0) * k); this.d = new Float32Array(this.nx * this.nz).fill(reach); const c = L.cell, t = L.thick / 2, open = new Set<number>(), cells = L.s.cells.filter((q) => gaps.has(q))
    for (const q of cells) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) open.add(L.id(q.col, q.row, a, b))
    for (const r of L.rects((q) => q === SOLID, false, (q) => !open.has(q))) this.box((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2)
    // What is left of a wall stands on both sides of its doorway.
    for (const q of cells) { const w = gaps.get(q)! / 2, x = q.dir % 2 === 0; for (const s of [-1, 1]) { const m = s * (w + c / 2) / 2, h = (c / 2 - w) / 2; if (h > 1e-3) this.box(q.pos.x + (x ? m : 0), q.pos.z + (x ? 0 : m), x ? h : t, x ? t : h) } }
  }
  /** Adds something that stands in the way: a box, turned if you like, or a drum. */
  box(cx: number, cz: number, hx: number, hz: number, round = false) {
    const { k, x0, z0, nx, nz, d, reach: R } = this, i0 = Math.max(0, Math.floor((cx - hx - R - x0) * k)), i1 = Math.min(nx - 1, Math.ceil((cx + hx + R - x0) * k)), j0 = Math.max(0, Math.floor((cz - hz - R - z0) * k)), j1 = Math.min(nz - 1, Math.ceil((cz + hz + R - z0) * k))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = x0 + (i + 0.5) / k - cx, pz = z0 + (j + 0.5) / k - cz, ax = Math.abs(px) - hx, az = Math.abs(pz) - hz, v = round ? Math.hypot(px, pz) - hx : ax > 0 && az > 0 ? Math.sqrt(ax * ax + az * az) : Math.max(ax, az), n = j * nx + i; if (v < d[n]) d[n] = v }
  }
  /** Adds what lies behind the round wall of a bend: further than r from its axis, between the two directions from there. */
  bend({ x, z, a, b, r }: { x: number; z: number; a: [number, number]; b: [number, number]; r: number }) {
    const { k, x0, z0, nx, nz, d } = this, i0 = Math.round((x + Math.min(0, a[0] + b[0]) * r - x0) * k), j0 = Math.round((z + Math.min(0, a[1] + b[1]) * r - z0) * k), n = Math.round(r * k)
    for (let j = Math.max(0, j0); j < Math.min(nz, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(nx, i0 + n); i++) d[j * nx + i] = Math.min(d[j * nx + i], r - Math.hypot(x0 + (i + 0.5) / k - x, z0 + (j + 0.5) / k - z))
  }
  /** Distance at the nearest square. */
  at(x: number, z: number) { const i = ((x - this.x0) * this.k) | 0, j = ((z - this.z0) * this.k) | 0; return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : this.d[j * this.nx + i] }
  /** Distance, evened out between squares. */
  smooth(x: number, z: number) { const u = (x - this.x0) * this.k - 0.5, v = (z - this.z0) * this.k - 0.5, i = Math.max(0, Math.min(this.nx - 2, Math.floor(u))), j = Math.max(0, Math.min(this.nz - 2, Math.floor(v))), a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), n = j * this.nx + i, d = this.d; return (d[n] * (1 - a) + d[n + 1] * a) * (1 - b) + (d[n + this.nx] * (1 - a) + d[n + this.nx + 1] * a) * b }
}
