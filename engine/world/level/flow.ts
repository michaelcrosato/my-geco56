// The channel of a sewer: water that runs down the middle of its tunnels, round their corners and all to one outlet, and is heard from nearby.
import { Rng } from '../../core/math'
import type { Entity } from '../../core/entity'
import { Murmur } from '../murmur'
import { POOL } from './lattice'
import type { Level } from './level'
import { linesOf, type MapLine } from './lines'
import { DIRS, type LevelCell } from './map'
import type { Shell } from './shell'
import { liquid, type Liquid } from './surface'
import { face, type Vert } from './vault'

/** Metres a second by which it takes along what floats. */
const DRAG = 1.1
/** Pieces of a bend: an even number, so that one begins at its corner. */
const STEPS = 10

/** A corner of the channel, as round as that of the tunnel: about (x, z), from the direction a to b, between two radii. It takes 3 × 3 parts of the plan, between x0, z0 and x1, z1. */
export interface Round { cell: LevelCell; x: number; z: number; a: [number, number]; b: [number, number]; r0: number; r1: number; room: number; parts: number[]; x0: number; z0: number; x1: number; z1: number }
/** The corners of a storey that have room to be round. */
export function roundsOf(shell: Shell, f: number): Round[] {
  const { cell: C, thick } = shell.skin, wide = C - thick / 2, s = shell.read.storeys[f], L = shell.lattices[f]
  return linesOf(s, (c) => shell.channel(c), wide, C).corners.filter((k) => !k.tee && k.r > wide - 1e-3).map(({ cell: K, u, v }): Round => {
    const at = (e: number) => [K.pos.x + (u[0] + v[0]) * e, K.pos.z + (u[1] + v[1]) * e], [x, z] = at(wide), [p, q] = at(-thick / 2), o = L.id(K.col, K.row, 0, 0), side = (w: [number, number], i: number) => (w[0] + w[1] * L.N) * i
    return { cell: K, x, z, a: [-v[0], -v[1]], b: [-u[0], -u[1]], r0: C - thick, r1: C, room: K.room!.id, parts: [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => o + side(u, i) + side(v, j))), x0: Math.min(x, p), z0: Math.min(z, q), x1: Math.max(x, p), z1: Math.max(z, q) }
  })
}
/** Draws the floor round such a corner, its bed and its sides, and says what of it is solid. */
export function bend(shell: Shell, R: Round, y: number) {
  const { skin: k } = shell, sheet = (s: Parameters<typeof shell.stills.sheet>[0]) => shell.stills.sheet(s, R.room), floor = sheet(shell.paint(R.room)?.floor ?? k.floor), bed = sheet(k.pool.bed ?? k.pool.s), wall = sheet(k.pool.s), low = y - k.pool.depth, dir = (i: number) => { const q = i / STEPS * Math.PI / 2, c = Math.cos(q), s = Math.sin(q); return [R.a[0] * c + R.b[0] * s, R.a[1] * c + R.b[1] * s] }
  const flat = (x: number, z: number, h: number): Vert => ({ p: [x, h, z], n: [0, 1, 0], u: x, v: -z }), block = (l: number[][]) => shell.wedges.push(new Float32Array(l.flatMap(([x, z]) => [x, low - 0.5, z, x, y, z])))
  for (let i = 0; i < STEPS; i++) {
    const d = [dir(i), dir(i + 1)], on = (e: number, r: number) => [R.x + d[e][0] * r, R.z + d[e][1] * r], rim = (e: number) => on(e, (R.x1 - R.x0) / Math.max(Math.abs(d[e][0]), Math.abs(d[e][1])))
    const inner = [[R.x, R.z], on(0, R.r0), on(1, R.r0)], outer = [on(0, R.r1), rim(0), rim(1), on(1, R.r1)]; for (const l of [inner, outer]) { face(floor, l.map(([x, z]) => flat(x, z, y))); block(l) } face(bed, [on(0, R.r0), on(0, R.r1), on(1, R.r1), on(1, R.r0)].map(([x, z]) => flat(x, z, low)))
    for (const [r, n] of [[R.r0, 1], [R.r1, -1]]) { const at = (e: number, h: number): Vert => { const [x, z] = on(e, r); return { p: [x, h, z], n: [d[e][0] * n, 0, d[e][1] * n], u: (i + e) / STEPS * r * Math.PI / 2, v: h } }; face(wall, [at(0, low), at(1, low), at(1, y), at(0, y)]) }
  }
}

export class Flows {
  private readonly songs: Murmur[] = []; /** Metres to the outlet, by cell. */ private readonly far = new Map<LevelCell, number>()
  constructor(private readonly l: Level) { for (const s of l.read.storeys) this.lay(s.cells.filter((c) => l.shell.channel(c)), s.n) }
  private lay(cells: LevelCell[], f: number) {
    const { l } = this, k = l.skin, C = l.cell, half = k.thick / 2, s = l.read.storeys[f], has = new Set(cells), rng = new Rng(`${l.seed}/flow/${f}`), y = l.origin.y + f * l.shell.rise - k.pool.level, water = liquid(k.pool.kind as Liquid, k.thick), by = (c: LevelCell) => DIRS.map(([x, z]) => s.at(c.col + x, c.row + z)).filter((q): q is LevelCell => !!q && has.has(q))
    // All of it runs to one end of each sewer.
    const left = new Set(cells); while (left.size) { const all = [[...left][0]]; for (const c of all) { left.delete(c); for (const q of by(c)) if (left.has(q)) { left.delete(q); all.push(q) } } const ends = all.filter((c) => by(c).length < 2), out = rng.pick(ends.length ? ends : all), q = [out]; this.far.set(out, 0); for (const c of q) for (const n of by(c)) if (!this.far.has(n)) { this.far.set(n, this.far.get(c)! + C); q.push(n) } }
    const { lines, corners } = linesOf(s, (c) => has.has(c), half, C), T = (q: MapLine, c: LevelCell) => q.x ? c.pos.x : c.pos.z, round = new Map(l.shell.rounds.map((r) => [r.cell, r])), short = (c: LevelCell) => round.has(c) ? C - half : half
    for (const q of lines) {
      const first = q.cells[0], last = q.cells[q.cells.length - 1], shut = [0, 1].map((e) => { const c = e ? last : first, d = e ? 1 : -1; return q.ends[e] && s.kind(c.col + (q.x ? d : 0), c.row + (q.x ? 0 : d)) === 'wall' }), over = (e: number) => shut[e] ? half - C : q.ends[e] ? -half : short(e ? last : first), lo = T(q, first) + over(0), hi = T(q, last) - over(1), cuts = q.x ? [] : q.cells.filter((c) => lines.some((o) => o.x && o.cells.includes(c)) && !corners.some((k) => k.cell === c)).map((c) => T(q, c)), S = l.stills.sheetOf(water, 1, first.room!.id, false, false), far = (t: number) => { const a = this.far.get(first)!, b = this.far.get(last)!; return a + (b - a) * (t - T(q, first)) / (T(q, last) - T(q, first)) }, m = q.x ? first.pos.z : first.pos.x
      let a = lo; for (const c of [...cuts, NaN]) { const b = Number.isNaN(c) ? hi : c - half; if (b > a) { const u0 = -far(a), u1 = -far(b); if (q.x) S.quad([a, y, m + half], [b, y, m + half], [b, y, m - half], [a, y, m - half], [0, 1, 0], [u0, 0, u1, 0, u1, 2 * half, u0, 2 * half]); else S.quad([m - half, y, b], [m + half, y, b], [m + half, y, a], [m - half, y, a], [0, 1, 0], [u1, 0, u1, 2 * half, u0, 2 * half, u0, 0]) } a = c + half }
      for (const e of [0, 1]) { const c = e ? last : first, d = e ? 1 : -1, w = C - half; if (shut[e]) l.place('culvert', c.pos.x + (q.x ? d * w : 0), y + 0.16, c.pos.z + (q.x ? 0 : d * w), q.x ? -d * Math.PI / 2 : d > 0 ? Math.PI : 0, { room: c.room!.id, floor: f }) }
      const line = [q.cells[0], last].map((c) => ({ x: c.pos.x, z: c.pos.z })); this.songs.push(new Murmur(l.g, line, y, { name: 'river', volume: 0.3, range: 14, pitch: 1.05 }))
    }
    // Round a corner it turns with the tunnel, or, where that has no room for it, about the edge that stands out.
    for (const { cell: K, u, v, tee } of corners) if (!tee) {
      const S = l.stills.sheetOf(water, 1, K.room!.id, false, false), R = round.get(K), base = this.far.get(K)!, toU = this.far.get(s.at(K.col + u[0], K.row + u[1])!)! > base ? 1 : -1, off = short(K), n = 10, id = S.pos.length / 3, runs = (k: number) => -(base + toU * off * (1 - 2 * k)), up = u[0] * v[1] - u[1] * v[0] > 0
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        if (R) { const q = j / n * Math.PI / 2, r = R.r0 + i / n * 2 * half, c = Math.cos(q), d = Math.sin(q); S.vert(R.x + (R.a[0] * c + R.b[0] * d) * r, y, R.z + (R.a[1] * c + R.b[1] * d) * r, 0, 1, 0, runs(j / n), i / n * 2 * half); continue }
        const a = i / n * 2 * half, b = j / n * 2 * half, turn = Math.atan2(b, a) / (Math.PI / 2) /* 0 at the side of u */; S.vert(K.pos.x + (u[0] + v[0]) * half - v[0] * a - u[0] * b, y, K.pos.z + (u[1] + v[1]) * half - v[1] * a - u[1] * b, 0, 1, 0, runs(a + b ? turn : 0.5), Math.hypot(a, b))
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (up) S.idx.push(a, b, c, b, d, c); else S.idx.push(a, c, b, b, c, d) }
    }
  }
  /** What is loose floats and goes with it, but for stones. Whoever stands or walks in it does not: it hardly reaches to the knees. */
  tick() {
    const { l } = this, t = l.skin.thick / 2, S = (d: number) => d < -t ? -1 : d > t ? 1 : 0; for (const e of l.g.entities as Entity[]) {
      if (e.body?.kind !== 'dynamic' || e.parent || e.name === 'stone' || e.is('sinks')) continue; const { pos: p, vel: v } = e, c = l.under(p), d = c && this.far.get(c); if (d === undefined) continue
      const y = l.origin.y + c!.floor * l.shell.rise, L = l.shell.lattices[c!.floor]; if (p.y > y - 0.02 || L.kind[L.id(c!.col, c!.row, S(p.x - c!.pos.x), S(p.z - c!.pos.z))] !== POOL) continue; const up = y - l.skin.pool.level + 0.04 - p.y; if (up > 0) v.y += (Math.min(up, 0.2) * 8 - v.y) * 0.3
      for (const [x, z] of DIRS) { const q = l.read.storeys[c!.floor].at(c!.col + x, c!.row + z); if (q && (this.far.get(q) ?? 1e9) < d) { v.x += (x * DRAG - v.x) * 0.3; v.z += (z * DRAG - v.z) * 0.3; break } }
    }
  }
  frame() { for (const m of this.songs) m.frame() }
  stop() { for (const m of this.songs) m.stop() }
}
