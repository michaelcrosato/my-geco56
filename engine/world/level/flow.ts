// The channel of a sewer: water that runs down the middle of its tunnels, round their corners and all to one outlet, and is heard from nearby.
import { Rng } from '../../core/math'
import type { Entity } from '../../core/entity'
import { Murmur } from '../murmur'
import type { Level } from './level'
import { linesOf, type MapLine } from './lines'
import { DIRS, type LevelCell } from './map'
import { liquid, type Liquid } from './surface'

/** Metres a second by which it takes whoever stands in it along. */
const DRAG = 0.55

export class Flows {
  private readonly songs: Murmur[] = []; /** Metres to the outlet, by cell. */ private readonly far = new Map<LevelCell, number>()
  constructor(private readonly l: Level) { for (const s of l.read.storeys) this.lay(s.cells.filter((c) => l.shell.channel(c)), s.n) }
  private lay(cells: LevelCell[], f: number) {
    const { l } = this, k = l.skin, C = l.cell, half = k.thick / 2, s = l.read.storeys[f], has = new Set(cells), rng = new Rng(`${l.seed}/flow/${f}`), y = l.origin.y + f * l.shell.rise - k.pool.level, water = liquid(k.pool.kind as Liquid, true), by = (c: LevelCell) => DIRS.map(([x, z]) => s.at(c.col + x, c.row + z)).filter((q): q is LevelCell => !!q && has.has(q))
    // All of it runs to one end of each sewer.
    const left = new Set(cells); while (left.size) { const all = [[...left][0]]; for (const c of all) { left.delete(c); for (const q of by(c)) if (left.has(q)) { left.delete(q); all.push(q) } } const ends = all.filter((c) => by(c).length < 2), out = rng.pick(ends.length ? ends : all), q = [out]; this.far.set(out, 0); for (const c of q) for (const n of by(c)) if (!this.far.has(n)) { this.far.set(n, this.far.get(c)! + C); q.push(n) } }
    const { lines, corners } = linesOf(s, (c) => has.has(c), half, C), T = (q: MapLine, c: LevelCell) => q.x ? c.pos.x : c.pos.z
    for (const q of lines) {
      const first = q.cells[0], last = q.cells[q.cells.length - 1], lo = T(q, first) - (q.ends[0] ? half : -half), hi = T(q, last) + (q.ends[1] ? half : -half), cuts = q.x ? [] : q.cells.filter((c) => lines.some((o) => o.x && o.cells.includes(c)) && !corners.some((k) => k.cell === c)).map((c) => T(q, c)), S = l.stills.sheetOf(water, 1, first.room!.id, false, false), far = (t: number) => { const a = this.far.get(first)!, b = this.far.get(last)!; return a + (b - a) * (t - T(q, first)) / (T(q, last) - T(q, first)) }, m = q.x ? first.pos.z : first.pos.x
      let a = lo; for (const c of [...cuts, NaN]) { const b = Number.isNaN(c) ? hi : c - half; if (b > a) { const u0 = -far(a), u1 = -far(b); if (q.x) S.quad([a, y, m + half], [b, y, m + half], [b, y, m - half], [a, y, m - half], [0, 1, 0], [u0, 0, u1, 0, u1, 2 * half, u0, 2 * half]); else S.quad([m - half, y, b], [m + half, y, b], [m + half, y, a], [m - half, y, a], [0, 1, 0], [u1, 0, u1, 2 * half, u0, 2 * half, u0, 0]) } a = c + half }
      for (const e of [0, 1]) { const c = e ? last : first, d = e ? 1 : -1, w = C - half; if (q.ends[e] && s.kind(c.col + (q.x ? d : 0), c.row + (q.x ? 0 : d)) === 'wall') l.place('culvert', c.pos.x + (q.x ? d * w : 0), y + 0.16, c.pos.z + (q.x ? 0 : d * w), q.x ? -d * Math.PI / 2 : d > 0 ? Math.PI : 0, { room: c.room!.id, floor: f }) }
      const line = [q.cells[0], last].map((c) => ({ x: c.pos.x, z: c.pos.z })); this.songs.push(new Murmur(l.g, line, y, { name: 'river', volume: 0.3, range: 14, pitch: 1.05 }))
    }
    // Round a corner it turns about the edge that stands out.
    for (const { cell: K, u, v, tee } of corners) if (!tee) {
      const S = l.stills.sheetOf(water, 1, K.room!.id, false, false), x0 = K.pos.x + (u[0] + v[0]) * half, z0 = K.pos.z + (u[1] + v[1]) * half, n = 6, base = this.far.get(K)!, toU = this.far.get(s.at(K.col + u[0], K.row + u[1])!)! > base ? 1 : -1, id = S.pos.length / 3
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = i / n * 2 * half, b = j / n * 2 * half, turn = Math.atan2(b, a) / (Math.PI / 2) /* 0 at the side of u */, r = Math.hypot(a, b); S.vert(x0 - v[0] * a - u[0] * b, y, z0 - v[1] * a - u[1] * b, 0, 1, 0, -(base + toU * half * (1 - 2 * (a + b ? turn : 0.5))), r) }
      const up = u[0] * v[1] - u[1] * v[0] > 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (up) S.idx.push(a, b, c, b, d, c); else S.idx.push(a, c, b, b, c, d) }
    }
  }
  /** Whoever stands in it is pushed a little towards the outlet, and what floats goes there. */
  tick() {
    const { l } = this, deep = l.skin.pool.level + 0.08; for (const e of l.g.entities as (Entity & { mover?: { grounded: boolean; blown: { x: number; z: number } } })[]) {
      const swims = e.body?.kind === 'dynamic'; if (!swims && !e.mover?.grounded || e.parent) continue; const c = l.under(e.pos), d = c && this.far.get(c); if (d === undefined || e.pos.y > l.origin.y + c!.floor * l.shell.rise - deep) continue
      for (const [x, z] of DIRS) { const q = l.read.storeys[c!.floor].at(c!.col + x, c!.row + z); if (q && (this.far.get(q) ?? 1e9) < d) { if (swims) { e.vel.x += (x * DRAG * 2 - e.vel.x) * 0.3; e.vel.z += (z * DRAG * 2 - e.vel.z) * 0.3 } else { e.mover!.blown.x += x * DRAG; e.mover!.blown.z += z * DRAG } break } }
    }
  }
  frame() { for (const m of this.songs) m.frame() }
  stop() { for (const m of this.songs) m.stop() }
}
