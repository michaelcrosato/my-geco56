// Where ~ is a track: rails on sleepers that follow the map, round its bends too; the rail that once had power; platforms with an edge, and steps
// down to the track at both of their ends and before every door; and at the end of a line a buffer, or the rubble of what has come down.
// In a mine the same rails, smaller, lie on the floor of its ways.
import { warn } from '../../core/errors'
import { Rng } from '../../core/math'
import { CARRIAGE_ROOM, standCarriage } from './carriage'
import type { Level } from './level'
import { DIRS, type LevelCell, type LevelRoom, type Storey } from './map'
import { FLOOR, POOL } from './lattice'
import { linesOf, type MapLine } from './lines'
import type { Sheet } from './mesh'
import type { Surf } from './surface'
import { face, type Mark } from './vault'

/** What a railway is made of. gauge: half of what lies between its rails, apart: metres from sleeper to sleeper, rail: how high it stands over its bed, k: how strong the rails are. */
interface Make { gauge: number; apart: number; rail: number; k: number; tie: { s: Surf; w: number; h: number; d: number; loose: number }; rust: Surf; clips: boolean }
const RUST: Surf = { map: 'steel_dark_worn', tile: 1.1, tint: '#8a6a55', tone: 0.22 }, SHINE: Surf = { tint: '#c3c9cc', metal: 0.7, rough: 0.2 }, TIE: Surf = { map: 'concrete_worn', tile: 1.6, tint: '#8f8a80', tone: 0.4 }, CLIP: Surf = { tint: '#3a3430', metal: 0.3, rough: 0.55 }
const COPE: Surf = { map: 'concrete_worn', tile: 2.2, tint: '#bdb8ab', tone: 0.35, grime: 0.4 }, LINE: Surf = { tint: '#c39a2a', rough: 0.7, tone: 0.3 }, COVER: Surf = { map: 'steel_white_chipped', tile: 1.4, tint: '#b9a778', tone: 0.22 }
/** What a rail looks like from its end: beside its middle and up, from one side of its foot over its head to the other. */
const OUTLINE: [number, number][] = [[-0.065, 0], [-0.065, 0.014], [-0.011, 0.03], [-0.011, 0.115], [-0.034, 0.126], [-0.034, 0.15], [-0.026, 0.16], [0.026, 0.16], [0.034, 0.15], [0.034, 0.126], [0.011, 0.115], [0.011, 0.03], [0.065, 0.014], [0.065, 0]]
/** The polished part of it. */
const HEAD = [5, 6, 7]
const METRO: Make = { gauge: 0.72, apart: 0.65, rail: 0.2, k: 1, tie: { s: TIE, w: 2.4, h: 0.13, d: 0.24, loose: 0.012 }, rust: RUST, clips: true }, MINE: Make = { gauge: 0.36, apart: 0.7, rail: 0.11, k: 0.55, tie: { s: { map: 'planks_worn', tile: 1.4, tint: '#8a6a4c', tone: 0.4 }, w: 1.15, h: 0.1, d: 0.17, loose: 0.06 }, rust: { tint: '#4a3527', metal: 0.3, rough: 0.8 }, clips: false }

/** A profile drawn along a way: points [beside, up], each stretch of it with a flat face of its own. */
export function sweep(way: Mark[], y: number, off: number, pts: [number, number][], surf: (i: number) => Sheet, sag?: (at: number) => number) {
  let v = 0; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), S = surf(i), side = (a[1] - b[1]) / l, up = (b[0] - a[0]) / l; for (let j = 0; j + 1 < way.length; j++) { const at = (m: Mark, p: [number, number], v: number) => ({ p: [m.x + m.sx * (off + p[0]), y + p[1] + (sag?.(m.at) ?? 0), m.z + m.sz * (off + p[0])] as [number, number, number], n: [m.sx * side, up, m.sz * side] as [number, number, number], u: m.at, v }); face(S, [at(way[j], a, v), at(way[j + 1], a, v), at(way[j + 1], b, v + l), at(way[j], b, v + l)]) } v += l }
}
/** The outline of a pipe or a cable, for sweep(). */
export const tube = (r: number, n = 6) => Array.from({ length: n + 1 }, (_, i): [number, number] => [Math.cos(-i / n * Math.PI * 2) * r, Math.sin(-i / n * Math.PI * 2) * r])
/** A place on a way, so many metres along it. */
export function markAt(way: Mark[], at: number): Mark { let i = 0; while (i < way.length - 2 && way[i + 1].at < at) i++; const a = way[i], b = way[i + 1], k = Math.min(1, Math.max(0, (at - a.at) / Math.max(1e-6, b.at - a.at))), m = (p: number, q: number) => p + (q - p) * k; return { x: m(a.x, b.x), z: m(a.z, b.z), sx: m(a.sx, b.sx), sz: m(a.sz, b.sz), at } }
/** Rails on sleepers. */
class Rails {
  constructor(protected readonly l: Level, private readonly make: Make, protected readonly rng: Rng) {}
  protected sheet(s: Surf, room: number): Sheet { return this.l.stills.sheet(s, room, false, false, 90) }
  private rails(way: Mark[], y: number, room: number) { const { rust: R, rail, gauge, k } = this.make, rust = this.sheet(R, room), shine = this.sheet(SHINE, room), pts = OUTLINE.map(([a, b]): [number, number] => [a * k, b * k]); for (const e of [-1, 1]) sweep(way, y + rail - 0.16 * k, e * gauge, pts, (i) => HEAD.includes(i) ? shine : rust) }
  private tie(x: number, y: number, z: number, yaw: number, room: number) {
    const { stills } = this.l, { tie: t, gauge, rail, k, clips } = this.make, turn = yaw + this.rng.range(-t.loose, t.loose), up = rail - 0.16 * k; stills.box(t.s, t.w, t.h, t.d, x, y + up - t.h / 2, z, { yaw: turn, room, far: 60, round: 0.02 }); if (!clips) return
    for (const e of [-1, 1]) stills.box(CLIP, 0.24, 0.025, 0.15, x + Math.cos(yaw) * e * gauge, y + up + 0.005, z - Math.sin(yaw) * e * gauge, { yaw: turn, room, far: 14, round: 0.004 })
  }
  /** Rails and sleepers from a to b along x or z, m metres beside the middle of the world. */
  straight(a: number, b: number, x: boolean, m: number, y: number, room: number) {
    const { apart } = this.make, at = (t: number): Mark => x ? { x: t, z: m, sx: 0, sz: 1, at: t } : { x: m, z: t, sx: 1, sz: 0, at: t }; if (b - a < 0.1) return
    this.rails([at(a), at(b)], y, room); for (let i = Math.ceil(a / apart); i * apart < b - 0.1; i++) { const q = at(i * apart); this.tie(q.x, y, q.z, x ? Math.PI / 2 : 0, room) }
  }
  /** Rails round a corner of the map, from the side u to the side v of the cell K. */
  bend(K: LevelCell, u: [number, number], v: [number, number], r: number, y = K.pos.y) {
    const x = K.pos.x + (u[0] + v[0]) * r, z = K.pos.z + (u[1] + v[1]) * r, id = K.room?.id ?? -1, at = (q: number): Mark => { const c = Math.cos(q), s = Math.sin(q), sx = -v[0] * c - u[0] * s, sz = -v[1] * c - u[1] * s; return { x: x + sx * r, z: z + sz * r, sx, sz, at: q * r } }
    this.rails(Array.from({ length: 13 }, (_, i) => at(i / 12 * Math.PI / 2)), y, id); const n = Math.max(2, Math.round(r * Math.PI / 2 / this.make.apart)); for (let i = 0; i < n; i++) { const m = at((i + 0.5) / n * Math.PI / 2); this.tie(m.x, y, m.z, Math.atan2(-m.sz, m.sx), id) }
  }
}
/** The small railway of a mine, along the middle of its ways and round their bends. Gives back a place on every long stretch, for a cart. */
export function mineRails(l: Level, room: LevelRoom, rng: Rng): { x: number; z: number; yaw: number }[] {
  const R = new Rails(l, MINE, rng), k = l.skin, half = k.cell - k.thick / 2, { lines, corners } = linesOf(l.read.storeys[room.floor], (c) => c.room === room, half, k.cell), y = room.ground
  for (const { cell, u, v, r } of corners) R.bend(cell, u, v, r, y); const carts: { x: number; z: number; yaw: number }[] = []
  for (const { x, cells, cut, ends } of lines) { const T = (c: LevelCell) => x ? c.pos.x : c.pos.z, first = cells[0], last = cells[cells.length - 1], over = (e: number) => ends[e] ? half - 0.9 : -cut[e]; R.straight(T(first) - over(0), T(last) + over(1), x, x ? first.pos.z : first.pos.x, y, room.id); if (cells.length > 4) { const c = cells[Math.round(cells.length * rng.range(0.3, 0.7))]; carts.push({ x: c.pos.x, z: c.pos.z, yaw: x ? 0 : Math.PI / 2 }) } } return carts
}

export class Tracks extends Rails {
  readonly lines: MapLine[] = []; /** Where steps lead down to the track. */ readonly steps: { x: number; z: number; nx: number; nz: number }[] = []
  private readonly bed: number; private readonly half: number
  constructor(l: Level) {
    super(l, METRO, new Rng(`${l.seed}/track`)); const k = l.skin; this.bed = k.pool.depth; this.half = k.cell - k.thick / 2
    for (const s of l.read.storeys) {
      const over = s.n && s.cells.find((c) => c.kind === 'track' && l.read.storeys[s.n - 1].at(c.col, c.row)?.room); if (over) warn(`g.level: the track at column ${over.col}, row ${over.row} of storey ${s.n} lies over a room, and its bed comes through the ceiling there.`, 'Draw tracks on the lowest storey, or leave nothing below them.')
      const { lines, corners } = linesOf(s, (c) => c.kind === 'track' || !!c.bed, this.half, k.cell); this.edges(s); this.doors(s); for (const { cell, u, v, r } of corners) this.bend(cell, u, v, r); for (const q of lines) this.lay(q, l.origin.y + s.n * l.shell.rise - this.bed); this.lines.push(...lines)
    }
    for (const r of l.rooms) if (r.narrow && r.way) this.cables(r)
    // A signal just inside of every tunnel, to the right of whoever goes in.
    for (const { run } of l.shell.mouths) { const c = run.holes[0].cell, d = 1.4, x = c.pos.x - run.nx * d + run.dx * this.half, z = c.pos.z - run.nz * d + run.dz * this.half; if (c.kind === 'track') l.fixture('signal', x - run.dx * 0.02, c.pos.y + 2.75, z - run.dz * 0.02, Math.atan2(-run.dx, -run.dz), c.room, { sure: true, always: true }) }
  }
  /** Rails, sleepers and the third rail of one line, room by room. */
  private lay({ x, cells, cut, ends }: MapLine, y: number) {
    const { l, half } = this, C = l.cell, first = cells[0], last = cells[cells.length - 1], T = (c: LevelCell) => x ? c.pos.x : c.pos.z, over = (e: number, c: LevelCell) => ends[e] ? this.wallAt(c, x, e ? 1 : -1) ? half - 0.02 : C / 2 : -cut[e], a = T(first) - over(0, first), b = T(last) + over(1, last), mark = (t: number): Mark => x ? { x: t, z: first.pos.z, sx: 0, sz: 1, at: t } : { x: first.pos.x, z: t, sx: 1, sz: 0, at: t }
    const pieces = (want: (c: LevelCell) => boolean) => { const out: { a: number; b: number; room: number }[] = []; let id = -1; for (const c of cells) { id = c.room?.id ?? id; const lo = c === first ? a : T(c) - C / 2, hi = c === last ? b : T(c) + C / 2, p = out[out.length - 1]; if (!want(c) || hi < lo) continue; if (p && p.room === id && Math.abs(p.b - lo) < 0.01) p.b = hi; else out.push({ a: lo, b: hi, room: id }) } return out }
    for (const p of pieces(() => true)) this.straight(p.a, p.b, x, x ? first.pos.z : first.pos.x, y, p.room)
    // The rail with the power runs on the side where nobody comes down to the track.
    const s = l.read.storeys[first.floor], by = (c: LevelCell, e: number) => x ? s.at(c.col, c.row + e) : s.at(c.col + e, c.row), busy = (c: LevelCell, e: number) => { const q = by(c, e); return !!q && q.kind !== 'wall' && q.kind !== 'track' }, side = cells.filter((c) => busy(c, 1)).length < cells.filter((c) => busy(c, -1)).length ? 1 : -1
    for (const p of pieces((c) => !busy(c, side) && !c.bed)) {
      if (p.b - p.a < 2) continue; const lo = p.a + 0.5, hi = p.b - 0.5, off = side * 1.27, way = [mark(lo), mark(hi)], rust = this.sheet(RUST, p.room), cover = this.sheet(COVER, p.room); sweep(way, y + 0.17, off, OUTLINE, () => rust); sweep(way, y + 0.37, off, [[-0.12, -0.05], [-0.12, 0.02], [-0.1, 0.035], [0.1, 0.035], [0.12, 0.02], [0.12, -0.05], [0.1, 0.01], [-0.1, 0.01], [-0.12, -0.05]], () => cover)
      for (let t = lo + 0.3; t < hi; t += 2.6) { const m = mark(t); for (const [w, h, up, o] of [[0.12, 0.17, 0.085, 0], [0.03, 0.34, 0.2, 0.1 * side]]) l.stills.box(w > 0.1 ? TIE : CLIP, x ? 0.1 : w, h, x ? w : 0.1, m.x + m.sx * (off + o), y + up, m.z + m.sz * (off + o), { room: p.room, far: 30, round: 0.006 }) }
    }
    for (const e of [0, 1]) if (ends[e] && cells.length > 3) this.stop(e ? last : first, x, e ? 1 : -1, e ? b : a)
  }
  private wallAt(c: LevelCell, x: boolean, e: number) { return this.l.read.storeys[c.floor].kind(c.col + (x ? e : 0), c.row + (x ? 0 : e)) === 'wall' }
  /** The end of a line: a buffer, or in a tunnel that has seen better days the roof has come down. */
  private stop(c: LevelCell, x: boolean, e: number, end: number) {
    if (!this.wallAt(c, x, e)) return; const { l, bed } = this, fell = !!c.room?.narrow && l.wearOf(c.room) > 0.35 && this.rng.chance(0.6), name = fell ? 'cave_in' : 'buffer_stop', t = end - e * (fell ? 1 : 1.3), px = x ? t : c.pos.x, pz = x ? c.pos.z : t, yaw = x ? -e * Math.PI / 2 : e > 0 ? Math.PI : 0, y = c.pos.y, room = c.room!.id
    l.place(name, px, y, pz, yaw, { room, floor: c.floor }); l.bulk.push({ shape: 'box', x: px, y, z: pz, w: fell ? this.half * 2 : 2.2, h: fell ? 1.9 : 1.2, d: fell ? 1.7 : 0.7, yaw }); if (!fell) l.fixture('buffer', px, y, pz, yaw, c.room, { sure: true, always: true }); void bed
  }

  /** Cables on brackets along one wall of a tunnel, and a pipe along the other. Here and there one has come off. */
  private cables(r: LevelRoom) {
    const { l, rng } = this, { vaults: V, stills } = l, y = r.cells[0].pos.y, far = 40; if (!V) return; const black = this.sheet({ tint: '#1b1c1d', rough: 0.6 }, r.id), iron = this.sheet(RUST, r.id)
    for (const [i, way] of V.trace(r.id, 0.1).entries()) {
      const L = way[way.length - 1].at - way[0].at; if (L < 1) continue; if (i % 2) { sweep(way, y + 0.55, 0.06, tube(0.055), () => iron); for (let t = way[0].at + 0.4; t < way[way.length - 1].at; t += 3) { const m = markAt(way, t); stills.box(CLIP, 0.14, 0.03, 0.05, m.x + m.sx * 0.02, y + 0.48, m.z + m.sz * 0.02, { yaw: Math.atan2(-m.sz, m.sx), room: r.id, far, round: 0.004 }) } continue }
      const loose = [0, 1, 2, 3].map(() => rng.range(0, 9)); for (let c = 0; c < 4; c++) sweep(way, y + 2.32 - c * 0.105, 0.02 + (c % 2) * 0.012, tube(c === 1 ? 0.03 : 0.021), () => black, (t) => { const q = t / 1.5 + loose[c] * 0.02, n = Math.floor(q), off = Math.abs(Math.sin(n * 12.99 + loose[c]) * 437.5) % 1 < l.wear * 0.12 ? 0.32 : 0.035; return -off * Math.sin((q - n) * Math.PI) ** 2 })
      for (let n = Math.ceil(way[0].at / 1.5); n * 1.5 < way[way.length - 1].at; n++) { const m = markAt(way, n * 1.5), yaw = Math.atan2(-m.sz, m.sx); stills.box(CLIP, 0.025, 0.46, 0.05, m.x - m.sx * 0.06, y + 2.16, m.z - m.sz * 0.06, { yaw, room: r.id, far, round: 0 }); for (let c = 0; c < 4; c++) stills.box(CLIP, 0.12, 0.012, 0.03, m.x, y + 2.29 - c * 0.105, m.z, { yaw, room: r.id, far: 14, round: 0 }) }
    }
  }

  // ---- platforms ----
  /** The edge of every floor along a track, with steps near its ends. */
  private edges(s: Storey) {
    const { l } = this, L = l.shell.lattices[s.n], { N, M, kind, room, xs, zs } = L, y = l.origin.y + s.n * l.shell.rise
    for (const x of [true, false]) for (let j = 0; j + 1 < (x ? M : N); j++) {
      const at = (i: number, o: number) => x ? (j + o) * N + i : i * N + j + o, us = x ? xs : zs, line = (x ? zs : xs)[j + 1]; let run: { a: number; b: number; e: number; id: number } | undefined
      for (let i = 0; i <= (x ? N : M); i++) {
        const p = i < (x ? N : M) ? kind[at(i, 0)] : -1, q = i < (x ? N : M) ? kind[at(i, 1)] : -1, e = p === FLOOR && q === POOL ? 1 : p === POOL && q === FLOOR ? -1 : 0, id = e ? room[at(i, e > 0 ? 0 : 1)] : -1
        if (run && (e !== run.e || id !== run.id)) { this.edge(run.a, run.b, line, x, run.e, y, run.id, s.n); run = undefined } if (e && !run) run = { a: us[i], b: us[i + 1], e, id }; else if (e && run) run.b = us[i + 1]
      }
    }
  }
  private edge(a: number, b: number, line: number, x: boolean, e: number, y: number, room: number, floor: number) {
    const { stills } = this.l, len = b - a, P = (u: number, v: number): [number, number] => x ? [u, line + e * v] : [line + e * v, u], box = (s: Surf, wide: number, high: number, v: number, up: number, far = 90) => { const [px, pz] = P((a + b) / 2, v); stills.box(s, x ? len : wide, high, x ? wide : len, px, y + up, pz, { room, far, round: Math.min(0.02, high * 0.3) }) }; if (len < 0.3) return
    box(COPE, 0.5, 0.16, -0.18, -0.066); box(LINE, 0.09, 0.006, -0.62, 0.002, 60); const n = Math.floor(len / 1.5); for (let i = 1; i < n; i++) { const [px, pz] = P(a + i * len / n, -0.18); stills.box(CLIP, x ? 0.008 : 0.5, 0.162, x ? 0.5 : 0.008, px, y - 0.0655, pz, { room, far: 16, round: 0 }) }
    for (const u of len > 7 ? [a + 0.85, b - 0.85] : [len > 1.7 ? a + 0.85 : (a + b) / 2]) { const [px, pz] = P(u, 0.07); this.stile(px, pz, x ? 0 : e, x ? e : 0, y, this.l.rooms[room], floor) }
  }
  /** Doors and archways lie as high as the platforms: steps lead up to them. */
  private doors(s: Storey) {
    const { l } = this, t = l.skin.thick / 2; for (const c of s.cells) if ((c.kind === 'door' || c.kind === 'arch') && !c.bed) for (const d of [c.dir, (c.dir + 2) % 4]) { const [nx, nz] = DIRS[d], q = s.at(c.col + nx, c.row + nz); if (q?.kind === 'track') this.stile(c.pos.x + nx * t, c.pos.z + nz * t, nx, nz, c.pos.y, q.room!, s.n) }
  }
  /** Where carriages stand: in which cell, and where along the line. */ readonly stand = new Map<LevelRoom, { cell: LevelCell; x: boolean; mid: number }[]>()
  /** Stands a carriage on the track of a room: at a cell, or in the middle of the longest straight piece. */
  carriage(r: LevelRoom, at?: LevelCell, where?: number) {
    const { l } = this, C = l.cell, s = l.read.storeys[r.floor], side = (c: LevelCell, x: boolean, e: number) => s.at(c.col + (x ? 0 : e), c.row + (x ? e : 0))?.kind; let best: { x: boolean; own: LevelCell[]; a: number; b: number } | undefined
    for (const q of this.lines) {
      if (q.cells[0].floor !== r.floor) continue; const own = q.cells.filter((c) => c.room === r && !c.bed); if (!own.length || at && !own.includes(at)) continue; const T = (c: LevelCell) => q.x ? c.pos.x : c.pos.z, first = own[0], last = own[own.length - 1]
      const a = T(first) - (first === q.cells[0] && !q.ends[0] ? -q.cut[0] : C / 2), b = T(last) + (last === q.cells.at(-1) && !q.ends[1] ? -q.cut[1] : C / 2); if (!best || b - a > best.b - best.a) best = { x: q.x, own, a, b }
    }
    const room = best ? best.b - best.a - CARRIAGE_ROOM - (r.narrow ? 0 : 3.4) /* the steps of the platform */ : -1; if (!best || room < 0) { if (at) warn(`g.level: there is no room for a carriage at column ${at.col}, row ${at.row}.`, `It is ${CARRIAGE_ROOM - 2} m long and stands on straight track: draw ${Math.ceil((CARRIAGE_ROOM + (r.narrow ? 0 : 3.4)) / C)} or more in a row; its letter among the ~ is one of them.`); return }
    const { x, own, a, b } = best, half = (b - a - room) / 2, mid = Math.min(b - half, Math.max(a + half, where ?? (at ? x ? at.pos.x : at.pos.z : (a + b) / 2))), c = own.reduce((p, q) => Math.abs((x ? q.pos.x : q.pos.z) - mid) < Math.abs((x ? p.pos.x : p.pos.z) - mid) ? q : p), open = [1, -1].filter((e) => side(c, x, e) === 'floor'), px = x ? mid : c.pos.x, pz = x ? c.pos.z : mid
    this.stand.set(r, [...this.stand.get(r) ?? [], { cell: c, x, mid }]); standCarriage(l, r, px, c.pos.y + this.bed, pz, x, open.map((e) => x ? -e : e), this.bed)
  }
  /** Steps from a height down to the track: two treads, each as high as people step and deep enough for those who are wide. */
  stile(x: number, z: number, nx: number, nz: number, y: number, room: LevelRoom, floor: number) {
    const { l, bed } = this, yaw = Math.atan2(nx, nz), low = y - bed; this.steps.push({ x, z, nx, nz }); l.place('track_steps', x, low, z, yaw, { room: room.id, floor })
    for (const [h, d] of [[bed * 2 / 3, 0.21], [bed / 3, 0.63]]) l.bulk.push({ shape: 'box', x: x + nx * d, y: low, z: z + nz * d, w: 1, h, d: 0.42, yaw })
  }
}
/** The place so far along a line. */
