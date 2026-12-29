// Round ceilings. From some height on a wall leans in until it has become the ceiling: a barrel over a tunnel or a hall, smooth corners where
// tunnels meet, a bend as round as a pipe. Halls on pillars get a cross vault over every bay. Doors, and tunnels that come in from the side, cut
// through it as small vaults of their own, and rings of stone or iron hold it. Where two walls lean over the same place the nearer one is seen.
import type { BufferGeometry } from 'three'
import { clamp } from '../../core/math'
import type { LevelRoom } from './map'
import { FLOOR, POOL, type End, type Hole, type Run } from './lattice'
import { Sheet, type P3 } from './mesh'
import { pillar, type Ribs } from './ribs'
import { along, type Bay, type Shell, type Skin } from './shell'
import type { Surf } from './surface'

export interface Vault {
  /** Metres over the floor from which on the walls lean in. */ from: number
  /** Corridors bend as a pipe does, not at a sharp corner. */ round?: boolean
  /** What holds it: how wide, how far it stands out, metres from one to the next. false: nothing one sees. */ ring?: Ring | false
  /** Ribs along the edges of cross vaults. */ edge?: Omit<Ring, 'every'>
}
export interface Ring { s: Surf; w: number; d: number; every: number }
/** Triangles to collide with. */
export interface Tri { points: number[]; index: number[] }
/** Metres along a wall and height, from left to right. */
type Line = [s: number, y: number][]
/** A wall as far as it goes in one line, past all tunnels that open into it, its pieces and where along it each begins, and what is cut out of it. */
interface Wall { x: number; z: number; dx: number; dz: number; nx: number; nz: number; len: number; left: End; right: End; runs: [run: Run, at: number][]; cuts: Line[] }
/** One row of a curve: height, how far it has come in, which way it faces (away from the wall, up), and how long the way was. */
interface Row { y: number; d: number; n: number; up: number; v: number }
/** A wall that leans, from where to where along it, and whether it ends there at the edge to the next one; and how it goes on to its right. */
interface Lean { w: Wall; a: number; b: number; edgeA: boolean; edgeB: boolean; next?: Lean; turn?: Turn }
/** A place on a line along a wall, and which way leads away from that. */
export interface Mark { x: number; z: number; sx: number; sz: number; at: number }
/** A piece turned about an upright axis from one direction to the other: round a corner that stands out, where r is 0, or along the wall of a bend. */
interface Turn { x: number; z: number; a: [number, number]; b: [number, number]; r: number; u: number }
/** The closed corner behind the wall of a bend. */
export interface Corner extends Turn { floor: number; room: number }
interface Roof { room: LevelRoom; f: number; floor: number; from: number; top: number; reach: number; rows: Row[]; leans: Lean[]; fans: Turn[]; bends: Turn[]; bays: [x0: number, x1: number, z0: number, z1: number][] }
export interface Vert { p: P3; n: P3; u: number; v: number }

/** Widest barrel in metres. Halls beyond that keep a flat middle, unless pillars carry them. */
const SPAN = 19
/** The broken edge of corners that stand out, as the walls below them have it. */
const EDGE = 0.05
/** Metres between the pillars of a hall. */
const BAY = 5.2
/** Metres that straight walls reach behind the wall of a bend, so that nothing shines through between them. */
const LAP = 0.1

export class Vaults {
  /** What one hits overhead, and the walls of bends. */ readonly lid: Tri = { points: [], index: [] }; readonly flank: Tri = { points: [], index: [] }
  /** Behind the walls of bends: neither light nor anybody gets there. */ readonly corners: Corner[] = []
  /** Pillars that carry it. */ readonly posts: { x: number; z: number; r: number; round: boolean; floor: number }[] = []
  private readonly roofs = new Map<number, Roof>()
  constructor(private readonly shell: Shell) { for (const r of shell.read.rooms) { const v = shell.vault(r.id); if (v) this.build(r, v) } }

  // ---- asking ----
  /** Height in the world of the round ceiling over a place in a room; Infinity where it is flat. */
  top(room: number, x: number, z: number): number {
    const R = this.roofs.get(room); if (!R) return Infinity; const H = R.top - R.from; let y = R.top
    if (R.bays.length) {
      const arc = (v: number, a: number, b: number) => Math.sqrt(Math.max(0, 1 - ((v - (a + b) / 2) * 2 / (b - a)) ** 2)), b = R.bays.find(([x0, x1, z0, z1]) => x > x0 - 0.01 && x < x1 + 0.01 && z > z0 - 0.01 && z < z1 + 0.01)
      return b ? R.from + H * Math.max(arc(x, b[0], b[1]), arc(z, b[2], b[3])) : y
    }
    const at = (d: number) => { if (d < R.reach) y = Math.min(y, R.from + H * Math.sqrt(1 - (1 - Math.max(0, d) / R.reach) ** 2)) }
    for (const { w } of R.leans) { const s = (x - w.x) * w.dx + (z - w.z) * w.dz, d = (x - w.x) * w.nx + (z - w.z) * w.nz; if (s > -0.01 && s < w.len + 0.01 && d > -0.1) at(d) }
    for (const t of R.fans) at(Math.hypot(x - t.x, z - t.z))
    for (const t of R.bends) if (within(t, x, z)) at(t.r - Math.hypot(...inTurn(t, x, z))); return y
  }
  /** How far the wall behind a bay has come in, so many metres over the floor. */
  lean(b: Pick<Bay, 'x' | 'z' | 'nx' | 'nz' | 'room'>, high: number): number {
    const R = this.roofs.get(b.room), y = high + (R?.floor ?? 0); if (!R || y <= R.from) return 0
    for (const { w } of R.leans) {
      const x = b.x - w.x, z = b.z - w.z, s = x * w.dx + z * w.dz; if (w.nx !== b.nx || w.nz !== b.nz || Math.abs(x * w.nx + z * w.nz) > 0.1 || s < -0.01 || s > w.len + 0.01) continue
      const inn = w.cuts.some((c) => { const i = c.findIndex((p, i) => p[0] <= s && (c[i + 1]?.[0] ?? -1e9) > s); return i >= 0 && y < c[i][1] + (c[i + 1][1] - c[i][1]) * (s - c[i][0]) / (c[i + 1][0] - c[i][0]) }); return inn ? 0 : rowAt(R.rows, Math.min(y, R.top)).d // over a door the wall is bare
    } return 0
  }
  /** Is a place in front of the walls of all bends? */
  open(x: number, z: number, floor: number) { return !this.corners.some((t) => t.floor === floor && within(t, x, z) && Math.hypot(x - t.x, z - t.z) > t.r) }

  /** Lines along the walls of a room, off metres before them, that end where something opens: for cables, pipes and strings of lamps. The longest first. */
  trace(room: number, off: number): Mark[][] {
    const { leans = [] } = this.roofs.get(room) ?? {}, out: Mark[][] = [], left = new Set(leans); let line: Mark[] = [], at = 0
    const add = (x: number, z: number, sx: number, sz: number) => { const p = line[line.length - 1]; if (p) at += Math.hypot(x - p.x, z - p.z); line.push({ x, z, sx, sz, at }) }, end = () => { if (line.length > 1) out.push(line); line = [] }
    while (left.size) {
      let l: Lean | undefined = [...left].find((q) => !leans.some((p) => p.next === q)) ?? [...left][0]
      for (; l && left.delete(l); l = l.next) {
        const { w, turn: t, next } = l, put = (s: number) => add(w.x + w.dx * s + w.nx * off, w.z + w.dz * s + w.nz * off, w.nx, w.nz); let s = l.edgeA ? off : l.a; const to = l.edgeB ? l.b - off : l.b
        for (const [a, b] of [...w.cuts.map((c) => [c[0][0], c[c.length - 1][0]]).sort((p, q) => p[0] - q[0]), [to, to]]) { if (Math.min(a, to) - s > 0.3) { put(s); for (let n = Math.ceil((Math.min(a, to) - s) / 0.75), i = 1; i <= n; i++) put(s + (Math.min(a, to) - s) * i / n) } if (a < to) { end(); s = Math.max(s, b) } }
        if (!next) end(); else if (t) for (let i = 1; i < 8; i++) { const q = i / 8 * Math.PI / 2, c = Math.cos(q), n = Math.sin(q), x = t.a[0] * c + t.b[0] * n, z = t.a[1] * c + t.b[1] * n, r = t.r ? t.r - off : EDGE + off; add(t.x + x * r, t.z + z * r, t.r ? -x : x, t.r ? -z : z) }
      } end()
    } return out.sort((a, b) => b[b.length - 1].at - b[0].at - a[a.length - 1].at + a[0].at)
  }

  // ---- what stands where ----
  private build(room: LevelRoom, v: Vault) {
    const { shell } = this, k = shell.skin, floor = shell.o.y0 + room.floor * shell.rise, tall = shell.tall(room.id), walls = wallsOf(shell, room); if (!walls.length) return
    const xs = walls.flatMap((w) => [w.x, w.x + w.dx * w.len]), zs = walls.flatMap((w) => [w.z, w.z + w.dz * w.len]), W = Math.max(...xs) - Math.min(...xs), D = Math.max(...zs) - Math.min(...zs), wide = 2 * k.cell - k.thick, box = !room.narrow && walls.length === 4 && walls.every(shut)
    const R: Roof = { room, f: room.floor, floor, from: floor + Math.min(v.from, tall * 0.7), top: floor + tall - 0.006, reach: wide / 2, rows: [], leans: [], fans: [], bends: [], bays: [] }; this.roofs.set(room.id, R); let sides = walls
    if (room.narrow) sides = tunnel(walls, wide)
    else if (box) {
      const P = k.ribs?.pillar ?? k.pillar; if (P && !room.way && Math.min(W, D) > BAY * 1.8 && this.onPillars(R, v, P)) return
      // A barrel lies along the track, else the long way; in a room that is nearly square so that the fewest doors cut into it.
      const first = shell.o.twins?.find((t) => t.room === room)?.of, like = first ? wallsOf(shell, first) : walls /* at every time the same */, cuts = (x: boolean) => like.reduce((n, w) => n + (x === !!w.dx ? w.cuts.length : 0), 0), x = room.way ? room.way === 'x' : Math.abs(W - D) < 0.2 * Math.max(W, D) ? cuts(true) <= cuts(false) : W > D, span = x ? D : W
      if (span < SPAN) { R.reach = span / 2; sides = walls.filter((w) => !!w.dx === x) } else R.reach = 3.6
    } else R.reach = Math.min(2.4, Math.min(W, D) / 2.2)
    R.rows = rowsOf(R.from, R.top, R.reach); this.meet(R, sides, v)
    for (const l of R.leans) this.strip(R, l); for (const t of R.fans) this.fan(R, t); for (const t of R.bends) this.bend(R, t); if (v.ring) this.rings(R, v.ring)
  }
  /** Which walls lean in, and what becomes of the corners between them. */
  private meet(R: Roof, sides: Wall[], v: Vault) {
    const next = following(sides), leans = new Map(sides.map((w): [Wall, Lean] => [w, { w, a: 0, b: w.len, edgeA: false, edgeB: false }])); R.leans = [...leans.values()]
    for (const l of R.leans) {
      const { w } = l, x = w.x + w.dx * w.len, z = w.z + w.dz * w.len, q = next(w); if (!q) continue; const m = l.next = leans.get(q)!
      if (w.right === 'out') { l.b = w.len - EDGE; m.a = EDGE; R.fans.push(l.turn = { x: x - (w.nx + w.dx) * EDGE, z: z - (w.nz + w.dz) * EDGE, a: [w.nx, w.nz], b: [w.dx, w.dz], r: 0, u: along(w, l.b) }); continue }
      const r = v.round && R.room.narrow ? bendOf(w, q, 2 * R.reach) : 0
      if (r) { l.b = w.len - r; m.a = r; R.bends.push(l.turn = { x: x + (w.nx - w.dx) * r, z: z + (w.nz - w.dz) * r, a: [-w.nx, -w.nz], b: [w.dx, w.dz], r, u: along(w, l.b) }) } else l.edgeB = m.edgeA = true
    }
  }

  // ---- drawing ----
  private sheet(R: Roof): Sheet { const { shell } = this; return shell.stills.sheet({ ...(shell.paint(R.room.id)?.ceil ?? shell.skin.ceil ?? shell.skin.wall[0].s), arc: true }, R.room.id, true) }
  private strip(R: Roof, { w, a, b, edgeA, edgeB }: Lean) {
    const { rows } = R, S = this.sheet(R), low = rows[0].y, cuts = w.cuts.map((c) => refine(c.map(([s, y]): [number, number] => [s, clamp(y, low, R.top)]), rows)), cols = [...new Set([a, b, ...cuts.flatMap((c) => c.map((p) => p[0]))])].filter((s) => s >= a && s <= b).sort((p, q) => p - q)
    const vert = (s: number, y: number): Vert => { const q = rowAt(rows, y); return { p: [w.x + w.dx * s + w.nx * q.d, y, w.z + w.dz * s + w.nz * q.d], n: [w.nx * q.n, q.up, w.nz * q.n], u: along(w, s), v: q.v } }
    for (let i = 0; i + 1 < cols.length; i++) {
      const s0 = cols[i], s1 = cols[i + 1], m = (s0 + s1) / 2; if (s1 - s0 < 1e-4) continue; let e: [Line[0], Line[0]] | undefined; for (const c of cuts) for (let j = 0; j + 1 < c.length; j++) if (c[j][0] < m && c[j + 1][0] > m) e = [c[j], c[j + 1]]
      for (let j = 0; j + 1 < rows.length; j++) {
        const p = rows[j], q = rows[j + 1], g = (q.d - p.d) / (q.y - p.y); let l: Line = [[s0, p.y], [s1, p.y], [s1, q.y], [s0, q.y]]
        if (e) { const [A, B] = e; if (Math.min(A[1], B[1]) > q.y - 1e-6) continue; if (Math.max(A[1], B[1]) > p.y) l = clip(l, (s, y) => y - A[1] - (s - A[0]) * (B[1] - A[1]) / (B[0] - A[0])) }
        if (edgeA) l = clip(l, (s, y) => s - p.d - (y - p.y) * g); if (edgeB) l = clip(l, (s, y) => w.len - s - p.d - (y - p.y) * g); face(S, l.map(([s, y]) => vert(s, y)), this.lid)
      }
    }
    // The inside of what is cut out, from the wall to where the vault begins.
    for (const c of cuts) { let v = low; for (let j = 0; j + 1 < c.length; j++) {
      const A = c[j], B = c[j + 1], l = Math.hypot(B[0] - A[0], B[1] - A[1]), da = rowAt(rows, A[1]).d, db = rowAt(rows, B[1]).d; if (l < 1e-4 || da + db < 1e-3 || A[0] < a - 0.01 || B[0] > b + 0.01) continue
      const s = (B[1] - A[1]) / l, n: P3 = [w.dx * s, (A[0] - B[0]) / l, w.dz * s], at = ([s, y]: Line[0], d: number, v: number): Vert => ({ p: [w.x + w.dx * s + w.nx * d, y, w.z + w.dz * s + w.nz * d], n, u: d, v }); face(S, [at(A, 0, v), at(A, da, v), at(B, db, v + l), at(B, 0, v + l)], this.lid); v += l
    } }
  }
  /** Rows of a curve, or of a profile, turned about an upright axis. */
  private turn(S: Sheet, t: Turn, rows: [r: number, y: number, out: number, up: number, v: number][], long: number, solid?: Tri) {
    const n = t.r ? 14 : 7, at = (i: number, [r, y, out, up, v]: (typeof rows)[0]): Vert => { const q = i / n * Math.PI / 2, c = Math.cos(q), s = Math.sin(q), x = t.a[0] * c + t.b[0] * s, z = t.a[1] * c + t.b[1] * s; return { p: [t.x + x * r, y, t.z + z * r], n: [x * out, up, z * out], u: t.u + i / n * long, v } }
    for (let i = 0; i < n; i++) for (let j = 0; j + 1 < rows.length; j++) face(S, [at(i, rows[j]), at(i + 1, rows[j]), at(i + 1, rows[j + 1]), at(i, rows[j + 1])], solid)
  }
  private fan(R: Roof, t: Turn) { this.turn(this.sheet(R), t, R.rows.map((q) => [EDGE + q.d, q.y, q.n, q.up, q.v]), R.reach * 0.9, this.lid) }
  /** The wall of a bend from the ground up, its mouldings and its vault. */
  private bend(R: Roof, t: Turn) {
    const { shell } = this, k = shell.skin, id = R.room.id, p = shell.paint(id), long = t.r * Math.PI / 2, tall = R.top - R.floor, sheet = (s: Surf) => shell.stills.sheet(s, id), wall = (s: Surf, r: number, y0: number, y1: number) => { if (y1 > y0) this.turn(sheet(s), t, [[r, y0, -1, 0, y0], [r, y1, -1, 0, y1]], long, this.flank) }; let y = R.floor
    if (R.room.cells.every((c) => c.kind === 'track' || c.kind === 'pool')) wall(k.pool.s, t.r, y - k.pool.depth, y)
    for (const b of p?.wall ?? k.wall) { const to = Math.min(R.top, b.to === undefined ? 1e9 : R.floor + b.to); wall(b.s, t.r - (b.out ?? 0), y, to); y = Math.max(y, to) } // up behind the vault too: from above that is gone
    for (const m of p?.moldings ?? k.moldings) {
      const pts = m.pts.map(([d, h]) => [d, R.floor + (h < 0 || Object.is(h, -0) ? tall + h : h)]).reverse(); if (Math.max(...pts.map((q) => q[1])) > R.from + 0.3) continue
      let v = 0; for (let i = 0; i + 1 < pts.length; i++) { const [[d0, y0], [d1, y1]] = [pts[i], pts[i + 1]], l = Math.hypot(d1 - d0, y1 - y0) || 1, out = (y0 - y1) / l, up = (d0 - d1) / l; this.turn(sheet(m.s), t, [[t.r - d0, y0, out, up, v], [t.r - d1, y1, out, up, v += l]], long) }
    }
    this.turn(this.sheet(R), t, R.rows.filter((q) => q.d <= t.r).map((q) => [t.r - q.d, q.y, -q.n, q.up, q.v]), long, this.lid)
    // What lies behind it is closed, and nothing hangs there.
    this.corners.push({ ...t, floor: R.f, room: id }); const { bays } = shell; for (let i = bays.length - 1; i >= 0; i--) if (bays[i].room === id && within(t, bays[i].x, bays[i].z)) bays.splice(i, 1)
  }

  // ---- what holds it ----
  /** Rings across every straight piece, the first and the last where it begins and ends, and one in the middle of a bend. */
  private rings(R: Roof, o: Ring) {
    const at = (w: Wall) => w.x * w.dx + w.z * w.dz, off = (w: Wall) => w.x * w.nx + w.z * w.nz, half = R.reach
    for (const { w } of R.leans) for (const { w: q } of R.leans) {
      if (w.nx + w.nz < 0 || q.nx !== -w.nx || q.nz !== -w.nz || Math.abs(off(q) + off(w) + 2 * half) > 0.05) continue; const a = Math.max(at(w), -at(q) - q.len) + o.w / 2, b = Math.min(at(w) + w.len, -at(q)) - o.w / 2, L = b - a, n = Math.max(1, Math.round(L / o.every)), done: number[] = []; if (L < 0.1) continue
      const shut = [...w.cuts.map((c) => [at(w) + c[0][0], at(w) + c[c.length - 1][0]]), ...q.cuts.map((c) => [-at(q) - c[c.length - 1][0], -at(q) - c[0][0]])], free = (p: number) => p > a - 0.01 && p < b + 0.01 && shut.every(([s0, s1]) => p + o.w / 2 < s0 + 0.04 || p - o.w / 2 > s1 - 0.04)
      for (let i = 0; i <= n; i++) { const p0 = a + (L < 0.8 ? L / 2 : L * i / n), p = [0, 0.3, -0.3, 0.6, -0.6].map((d) => p0 + d).find(free); if (p === undefined || done.some((d) => Math.abs(d - p) < o.w + 0.4)) continue; done.push(p); const s = p - at(w); this.ring(R, o, w.x + w.dx * s + w.nx * half, w.z + w.dz * s + w.nz * half, w.nx, w.nz) }
    }
    for (const t of R.bends) if (Math.abs(t.r - 2 * half) < 0.05) { const x = (t.a[0] + t.b[0]) * Math.SQRT1_2, z = (t.a[1] + t.b[1]) * Math.SQRT1_2; this.ring(R, o, t.x + x * half, t.z + z * half, x, z) }
  }
  /** One ring, its middle over x, z; (nx, nz) points from one of its feet to the other. Its feet stand when somebody looks in from above, its arch goes with the ceiling. */
  private ring(R: Roof, o: Ring, x: number, z: number, nx: number, nz: number) {
    const { shell } = this, { stills } = shell, yaw = Math.atan2(-nz, nx), hx = (Math.abs(nx) * o.d + Math.abs(nz) * o.w) / 2 + 0.02, hz = (Math.abs(nz) * o.d + Math.abs(nx) * o.w) / 2 + 0.02; this.arch(R, o, x, z, R.reach, yaw)
    for (const e of [-1, 1]) { const px = x + nx * e * (R.reach - o.d / 2), pz = z + nz * e * (R.reach - o.d / 2), low = this.ground(R, px, pz), h = R.from - low; stills.box(o.s, o.d, h, o.w, px, low + h / 2, pz, { yaw, room: R.room.id }); shell.studs.push({ x: px, z: pz, hx, hz, floor: R.f }) }
  }
  private arch(R: Roof, o: Omit<Ring, 'every'>, x: number, z: number, half: number, yaw: number) { const { stills, arches } = this.shell; stills.geometry(o.s, arch(arches, half, R.top - R.from, o.w, o.d, stills.surfaces.tile(o.s)), stills.matrix(x, R.from, z, yaw), { room: R.room.id, top: true }) }
  /** Height of the ground at a place: the bed of a track lies deeper than the floor. */
  private ground(R: Roof, x: number, z: number) { const L = this.shell.lattices[R.f], i = L.xs.findIndex((v) => v > x) - 1, j = L.zs.findIndex((v) => v > z) - 1; return R.floor - (L.kind[j * L.N + i] === POOL ? this.shell.skin.pool.depth : 0) }
  /** A hall of pillars: a cross vault over every bay, ribs from pillar to pillar and along its edges. False where pillars would stand in the way. */
  private onPillars(R: Roof, v: Vault, P: NonNullable<Ribs['pillar']>): boolean {
    const { shell } = this, L = shell.lattices[R.f], id = R.room.id, high = R.from - R.floor, rib = v.ring || undefined, span = (of: number[], at: Float64Array) => { // from wall to wall, and lines between on borders of cells
      const lo = Math.min(...of), n = Math.max(...of) - lo + 1, m = Math.max(2, Math.round(n * L.cell / BAY)); return [at[lo * 3 + 2], ...Array.from({ length: m - 1 }, (_, i) => at[(lo + 1 + Math.round((i + 1) * n / m)) * 3]), at[(lo + 1 + n) * 3 + 1]]
    }, xs = span(R.room.cells.map((c) => c.col), L.xs), zs = span(R.room.cells.map((c) => c.row), L.zs), inner = xs.slice(1, -1).flatMap((x) => zs.slice(1, -1).map((z) => [x, z]))
    const clear = ([x, z]: number[]) => { const i = L.xs.indexOf(x), j = L.zs.indexOf(z); return [0, 1, L.N, L.N + 1].every((o) => { const q = j * L.N + i - o; return L.kind[q] === FLOOR && L.room[q] === id }) }; if (!inner.every(clear)) return false
    const S = this.sheet(R); for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { const b: Roof['bays'][0] = [xs[i], xs[i + 1], zs[j], zs[j + 1]]; R.bays.push(b); this.groin(R, S, b) }
    for (const [x, z] of inner) { pillar(shell, P, x, R.floor, z, high + 0.25, id, high); this.posts.push({ x, z, r: P.r, round: !!P.round, floor: R.f }) }
    for (const [x0, x1, z0, z1] of R.bays) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2; if (rib && x1 < xs[xs.length - 1]) this.arch(R, rib, x1, z, hz, Math.PI / 2); if (rib && z1 < zs[zs.length - 1]) this.arch(R, rib, x, z1, hx, 0); if (v.edge) for (const e of [-1, 1]) this.arch(R, v.edge, x, z, Math.hypot(hx, hz), e * Math.atan2(hz, hx)) }
    // Half pillars where the ribs come down at a wall.
    const foot = (x: number, z: number, nx: number, nz: number) => { if (!rib) return; const d = 0.24, w = rib.w + 0.16, hx = (nx ? d : w) / 2, hz = (nz ? d : w) / 2; x += nx * d / 2; z += nz * d / 2; for (const [more, h, y] of [[0, high, high / 2], [0.12, 0.4, 0.2], [0.08, 0.2, high - 0.1], [0.16, 0.1, high - 0.05]]) shell.stills.box(rib.s, hx * 2 + more, h, hz * 2 + more, x, R.floor + y, z, { room: id }); shell.studs.push({ x, z, hx: hx + 0.1, hz: hz + 0.1, floor: R.f }) }
    for (const x of xs.slice(1, -1)) { foot(x, zs[0], 0, 1); foot(x, zs[zs.length - 1], 0, -1) } for (const z of zs.slice(1, -1)) { foot(xs[0], z, 1, 0); foot(xs[xs.length - 1], z, -1, 0) } return true
  }
  /** Two barrels through each other: of both what is higher, so each is seen beyond the edges where they meet. */
  private groin(R: Roof, S: Sheet, [x0, x1, z0, z1]: Roof['bays'][0]) {
    const n = 16, H = R.top - R.from, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
    for (const [half, out, x] of [[(z1 - z0) / 2, (x1 - x0) / 2, true], [(x1 - x0) / 2, (z1 - z0) / 2, false]] as const) {
      const row = (i: number) => { const t = (i / n - 0.5) * Math.PI, a = H * Math.sin(t), b = half * Math.cos(t), l = Math.hypot(a, b); return { q: Math.sin(t), y: R.from + H * Math.cos(t), side: -a / l, up: -b / l } }; let v = 0
      for (let i = 0; i < n; i++) {
        const a = row(i), b = row(i + 1), l = Math.hypot((b.q - a.q) * half, b.y - a.y), at = (r: typeof a, o: number, v: number): Vert => ({ p: x ? [cx + o * out, r.y, cz + r.q * half] : [cx + r.q * half, r.y, cz + o * out], n: x ? [0, r.up, r.side] : [r.side, r.up, 0], u: (x ? cx : cz) + o * out, v })
        for (const e of [-1, 1]) face(S, [at(a, e * Math.abs(a.q), v), at(a, e, v), at(b, e, v + l), at(b, e * Math.abs(b.q), v + l)], this.lid); v += l
      }
    }
  }
}

/** The walls of a room, each as long as it goes on in one line. */
function wallsOf(shell: Shell, room: LevelRoom): Wall[] {
  const lines = new Map<string, Run[]>(), at = (r: Run) => r.x * r.dx + r.z * r.dz, out: Wall[] = []
  for (const r of [...shell.runs[room.floor].filter((r) => r.room === room.id), ...shell.mouths.filter((m) => m.into === room.id).map((m) => m.run)]) { const q = `${r.nx},${r.nz},${Math.round((r.x * r.nx + r.z * r.nz) * 50)}`, l = lines.get(q); l ? l.push(r) : lines.set(q, [r]) }
  for (const l of lines.values()) {
    l.sort((a, b) => at(a) - at(b)); let w: Wall | undefined, t0 = 0
    for (const r of l) {
      const t = at(r); if (w && t - t0 - w.len < 0.02) { w.len = t + r.len - t0; w.right = r.right } else { out.push(w = { x: r.x, z: r.z, dx: r.dx, dz: r.dz, nx: r.nx, nz: r.nz, len: r.len, left: r.left, right: r.right, runs: [], cuts: [] }); t0 = t }
      w.runs.push([r, t - t0]); for (const h of r.holes) w.cuts.push((h.line ?? niche(shell.skin, h)).map(([s, y]) => [s + t - t0, y]))
    }
  } return out
}
/** Over a door the vault makes room as a small vault of its own, high enough for its frame and a plate. */
function niche(k: Skin, h: Hole): Line {
  const w = ((h.cell.kind === 'window' ? k.window : k.door).frame?.w ?? 0) + 0.07, a = h.s0 - w, b = h.s1 + w, rise = Math.min(0.46, (b - a) * 0.26)
  return [[a, -1e3], ...Array.from({ length: 9 }, (_, i): [number, number] => { const t = Math.PI * (1 - i / 8); return [(a + b) / 2 + Math.cos(t) * (b - a) / 2, h.y1 + w + Math.sin(t) * rise] }), [b, -1e3]]
}
/** The walls of a tunnel that lean in: all but the flat ones at its ends. */
function tunnel(walls: Wall[], wide: number) { const sides = walls.filter((w) => !shut(w) || w.len > wide + 0.05); return sides.length ? sides : walls.filter((w) => w.dx) }
/** Finds the wall that begins where another one ends. */
function following(walls: Wall[]) {
  const key = (x: number, z: number) => `${Math.round(x * 50)},${Math.round(z * 50)}`, starts = new Map(walls.map((w) => [key(w.x, w.z), w]))
  return (w: Wall) => { const q = w.right === 'on' ? undefined : starts.get(key(w.x + w.dx * w.len, w.z + w.dz * w.len)); return q === w ? undefined : q }
}
/** How wide the bend is by which a tunnel gets from one wall to the next: 0 where a door leaves no room for one. */
function bendOf(w: Wall, q: Wall, wide: number) {
  // How long a wall goes on from its end without a door, and without the half that belongs to the bend at its other end.
  const free = (w: Wall, end: boolean) => Math.min((end ? w.left : w.right) === 'in' ? w.len / 2 : w.len, ...w.cuts.map((c) => end ? w.len - c[c.length - 1][0] : c[0][0])), r = Math.min(wide, free(w, true), free(q, false)); return r > wide * 0.4 ? r : 0
}
/** What of the straight walls of a storey lies behind bends, where nobody ever sees it: metres at the left and at the right end of a run. */
export function behindBends(shell: Shell, f: number): Map<Run, [left: number, right: number]> {
  const out = new Map<Run, [number, number]>(), wide = 2 * shell.skin.cell - shell.skin.thick, hide = (w: Wall, end: 0 | 1, by: number) => { for (const [r, s] of w.runs) { const n = end ? s + r.len - w.len + by : by - s, q = out.get(r) ?? [0, 0]; if (n > 0) { q[end] = Math.min(n, r.len); out.set(r, q) } } }
  for (const room of shell.read.rooms) if (room.floor === f && room.narrow && shell.vault(room.id)?.round) {
    const walls = tunnel(wallsOf(shell, room), wide), next = following(walls); for (const w of walls) { const q = next(w), r = q && w.right === 'in' ? bendOf(w, q, wide) - LAP : 0; if (r > 0) { hide(w, 1, r); hide(q!, 0, r) } }
  } return out
}
/** A wall that turns towards the room at both ends. */
const shut = (w: Wall) => w.left === 'in' && w.right === 'in'
/** Where a place lies from the axis of a turn, along both of its directions. */
const inTurn = (t: Turn, x: number, z: number): [number, number] => [(x - t.x) * t.a[0] + (z - t.z) * t.a[1], (x - t.x) * t.b[0] + (z - t.z) * t.b[1]]
/** Does it lie in the bend itself, and not only somewhere on its side? */
const within = (t: Turn, x: number, z: number) => inTurn(t, x, z).every((q) => q > 0 && q < t.r + 0.1)
/** A quarter of an ellipse from the wall to the crown. */
function rowsOf(from: number, top: number, reach: number): Row[] {
  const n = reach > 4 ? 16 : 10, H = top - from, out: Row[] = []; let v = from
  for (let i = 0; i <= n; i++) { const t = i / n * Math.PI / 2, y = from + H * Math.sin(t), d = reach * (1 - Math.cos(t)), a = H * Math.cos(t), b = reach * Math.sin(t), l = Math.hypot(a, b); if (i) v += Math.hypot(y - out[i - 1].y, d - out[i - 1].d); out.push({ y, d, n: a / l, up: -b / l, v }) } return out
}
/** What a curve is at some height, between two of its rows. */
function rowAt(rows: Row[], y: number): Row {
  let i = 0; while (i < rows.length - 2 && rows[i + 1].y < y) i++; const a = rows[i], b = rows[i + 1], k = clamp((y - a.y) / Math.max(1e-6, b.y - a.y)), m = (p: number, q: number) => p + (q - p) * k; return { y, d: m(a.d, b.d), n: m(a.n, b.n), up: m(a.up, b.up), v: m(a.v, b.v) }
}
/** Keeps what lies on the side of a line where side is 0 or more. */
function clip(poly: Line, side: (s: number, y: number) => number): Line {
  const out: Line = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = side(...p), b = side(...q); if (a >= 0) out.push(p); if (a * b < 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]) } }); return out
}
/** Puts a point wherever an outline crosses a row, so that what is cut out and what is left share every corner. */
function refine(l: Line, rows: Row[]): Line {
  const out: Line = [l[0]]; for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], ys = rows.map((r) => r.y).filter((y) => y > Math.min(a[1], b[1]) + 1e-4 && y < Math.max(a[1], b[1]) - 1e-4); if (b[1] < a[1]) ys.reverse(); for (const y of ys) out.push([a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y]); out.push(b) } return out
}
/** One flat piece, turned so that it is seen from the side it faces. */
export function face(S: Sheet, l: Vert[], solid?: Tri) {
  let x = 0, y = 0, z = 0; l.forEach(({ p }, i) => { const q = l[(i + 1) % l.length].p; x += (p[1] - q[1]) * (p[2] + q[2]); y += (p[2] - q[2]) * (p[0] + q[0]); z += (p[0] - q[0]) * (p[1] + q[1]) }); if (l.length < 3 || Math.hypot(x, y, z) < 1e-7) return
  if (l.reduce((m, q) => m + q.n[0] * x + q.n[1] * y + q.n[2] * z, 0) < 0) l = [...l].reverse(); const k = l.map((q) => S.vert(...q.p, ...q.n, q.u, q.v)), o = solid ? solid.points.length / 3 : 0; if (solid) for (const q of l) solid.points.push(...q.p)
  for (let i = 1; i + 1 < k.length; i++) { S.idx.push(k[0], k[i], k[i + 1]); solid?.index.push(o, o + i, o + i + 1) }
}
/** Half an ellipse of stone or iron: its feet at height 0, half metres to both sides, w wide, d deep. */
function arch(made: Map<string, BufferGeometry>, half: number, H: number, w: number, d: number, tile: number): BufferGeometry {
  const key = [half, H, w, d, tile].map((v) => v.toFixed(3)).join(), was = made.get(key); if (was) return was
  const S = new Sheet(tile), n = half > 4 ? 28 : 18, row = (i: number, inn: number) => { const t = Math.PI * (1 - i / n), c = Math.cos(t), s = Math.sin(t), l = Math.hypot(H * c, half * s), nx = -H * c / l, ny = -half * s / l; return { x: c * half + nx * inn, y: s * H + ny * inn, nx, ny } }; let u = 0
  for (let i = 0; i < n; i++) {
    const a = row(i, d), b = row(i + 1, d), A = row(i, -0.06), B = row(i + 1, -0.06), l = Math.hypot(b.x - a.x, b.y - a.y), at = (q: typeof a, z: number, u: number, v: number, n: P3 = [q.nx, q.ny, 0]): Vert => ({ p: [q.x, q.y, z], n, u, v })
    face(S, [at(a, -w / 2, u, 0), at(b, -w / 2, u + l, 0), at(b, w / 2, u + l, w), at(a, w / 2, u, w)]); for (const e of [-1, 1]) { const n: P3 = [0, 0, e], z = e * w / 2; face(S, [at(A, z, u, d, n), at(B, z, u + l, d, n), at(b, z, u + l, 0, n), at(a, z, u, 0, n)]) } u += l
  }
  const g = S.geometry(); made.set(key, g); return g
}
