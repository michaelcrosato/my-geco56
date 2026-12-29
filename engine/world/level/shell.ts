// Turns ground plans into architecture: walls with openings, mouldings that run round every corner, floors, ceilings, stairs and basins,
// and the plain boxes they are solid with.
import type { BufferGeometry } from 'three'
import { DIRS, isOpen, mouthsOf, type LevelCell, type LevelRoom, type Read } from './map'
import { cutHoles, FLOOR, HOLE, Lattice, POOL, SOLID, STAIRS, VOID, type Hole, type HoleTop, type Rect, type Run } from './lattice'
import { bend, roundsOf, type Round } from './flow'
import type { Frame } from './frames'
import { addKerbs } from './kerb'
import { Lighting } from './light'
import type { P3, Sheet, Stills } from './mesh'
import type { Panels } from './panels'
import type { Pieces } from './pieces'
import type { Ribs } from './ribs'
import type { Tint } from '../../core/math'
import type { Works } from './skins'
import { liquid, type Bed, type Surf } from './surface'
import { behindBends, type Vault } from './vault'
import { gap } from './works'

/** A strip of wall from the last strip up to a height, standing out by some metres. */
export interface Band { s: Surf; to?: number; out?: number }
/** A profile that runs along every wall: points [out of the wall, height], from top to bottom. Heights below 0 count from the ceiling. */
export interface Molding { s: Surf; pts: [number, number][]; /** Also outside. */ outside?: boolean; smooth?: boolean }
export interface Opening { w: number; h: number; top: HoleTop; sill?: number; /** Trim around it: surface, width, how far it stands out. */ frame?: { s: Surf; w: number; out: number }; reveal?: Surf; /** The threshold. */ step?: Surf }
/** The architecture of a style. */
export interface Skin {
  /** Metres per cell, thickness of walls, floor to ceiling. */ cell: number; thick: number; tall: number
  wall: Band[]; moldings: Molding[]; floor: Surf; other: Surf; ceil?: Surf; /** Top of the walls, seen from above. */ cap: Surf
  door: Opening; window: Opening; arch?: Opening; /** A doorway through which a track runs. */ portal?: Opening
  /** Walls covered with pieces of a kit. */ panels?: Panels; /** Everything made of whole pieces. */ pieces?: Pieces
  /** Basins: what fills them, how deep they are, how far the surface lies below the floor, and what their sides are made of. */ pool: { kind: Bed; depth: number; level: number; s: Surf; /** The ground of it, if that is of something else. */ bed?: Surf; /** The stones along its edge. */ kerb?: Surf }
  stairs: { s: Surf; side?: Surf; rail?: Surf; open?: boolean }
  ribs?: Ribs; /** Round ceilings in place of flat ones. */ vault?: Vault; /** Tunnels have a channel with running water down their middle. */ channel?: boolean; /** Posts along the walls. */ frame?: Frame; /** Pillars drawn with o, where there are no ribs. */ pillar?: Ribs['pillar']; /** Metres that mouldings and posts keep furniture from the wall. */ wallGap?: number
}
/** Other surfaces for one kind of room. */
export interface Paint { wall?: Band[]; floor?: Surf; ceil?: Surf; moldings?: Molding[]; /** Metres from floor to ceiling, where the room is not as high as the others. */ tall?: number; /** Beams or arches of its own, or none. */ ribs?: Ribs | false; /** What is different about its round ceiling, or a flat one. */ vault?: Partial<Vault> | false; /** Posts along its walls, or none. */ frame?: Frame | false; /** What runs under its ceiling and through its floor. */ works?: Works[]; /** Colour that its shadows lean to. */ shade?: Tint; /** Colour of its air, and haze per metre. */ air?: [Tint, number]; /** Colour of the lamps. */ tone?: Tint; /** What falls from an open sky. */ fall?: 'snow' | 'rain'; /** Under the sky of the land itself. */ open?: boolean; /** Walls that belong to no house. */ yard?: Band[]; /** The ground is drawn by somebody else. */ ground?: boolean }
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; /** 'eye': only cameras keep out of it. */ what: 'wall' | 'floor' | 'ceil' | 'eye' }
export interface Flight { x: number; y: number; z: number; /** Way up. */ dir: number; len: number; w: number; rise: number; steps: number; out: boolean }
/** A stairwell that leads out of the top storey, and how high it reaches. out: one steps out of it on to a flat roof at the height y, through a doorway w wide and h high; back: how high its roof lies at the other end, for it falls as the stairs do. */
export interface Exit { x0: number; z0: number; x1: number; z1: number; top: number; room: number; out?: { y: number; dir: number; w: number; h: number; back: number } }
/** Metres that the walls of the little house over such stairs are thick. */
export const HEAD = 0.28
/** One cell's width of wall, seen from inside a room: where lamps, banners and furniture go. */
export interface Bay { x: number; y: number; z: number; nx: number; nz: number; dx: number; dz: number; yaw: number; /** Free metres to the left and right of its middle. */ left: number; right: number; room: number; floor: number; cell: LevelCell; hole?: Hole; pool: boolean; run: Run; s: number }

const _mid = (a: number, b: number) => (a + b) / 2
/** The upper edge of an opening from left to right. */
export function curve(h: { s0: number; s1: number; y0: number; y1: number; top: HoleTop; line?: [number, number][] }): [number, number][] {
  if (h.line) return h.line; const w = h.s1 - h.s0, c = _mid(h.s0, h.s1), out: [number, number][] = []
  if (h.top === 'flat') return [[h.s0, h.y1], [h.s1, h.y1]]
  if (h.top === 'cut') { const k = Math.min(w * 0.2, 0.45); return [[h.s0, h.y1 - k], [h.s0 + k, h.y1], [h.s1 - k, h.y1], [h.s1, h.y1 - k]] }
  if (h.top === 'arch') { const rise = Math.min(w / 2, (h.y1 - h.y0) * 0.45); for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14); out.push([c + Math.cos(a) * w / 2, h.y1 - rise + Math.sin(a) * rise]) } return out }
  const rise = Math.min(w * 0.8, (h.y1 - h.y0) * 0.5), R = (rise * rise + w * w / 4) / w; for (let i = 0; i <= 8; i++) { const x = i / 8 * w / 2; out.push([h.s0 + x, h.y1 - rise + Math.sqrt(Math.max(0, R * R - (R - x) ** 2))]) } for (let i = 7; i >= 0; i--) out.push([2 * c - out[i][0], out[i][1]]); return out
}
/** A side of a rectangle as a wall, seen from outside or from within. Sides count as in DIRS. */
export function sideOf(b: { x0: number; z0: number; x1: number; z1: number }, e: number, within = false): Run {
  const k = within ? -1 : 1, nx = DIRS[e][0] * k, nz = DIRS[e][1] * k, dx = nz, dz = -nx, end = within ? 'in' : 'out'
  return { x: e === 1 ? b.x1 : e === 3 ? b.x0 : dx > 0 ? b.x0 : b.x1, z: e === 0 ? b.z0 : e === 2 ? b.z1 : dz > 0 ? b.z0 : b.z1, dx, dz, nx, nz, len: e % 2 ? b.z1 - b.z0 : b.x1 - b.x0, room: -1, kind: VOID, left: end, right: end, holes: [] }
}
const at = (r: Run, s: number, y: number, d: number): P3 => [r.x + r.dx * s + r.nx * d, y, r.z + r.dz * s + r.nz * d]

/** Metres along a wall in the world, so that bricks go on from one face to the next. */
export const along = (r: Pick<Run, 'x' | 'z' | 'dx' | 'dz'>, s: number) => (r.x + r.dx * s) * r.dx + (r.z + r.dz * s) * r.dz
/** A piece of wall from a to b along its run, d metres before it, with its openings left out. */
export function wallFace(S: Sheet, r: Run, a: number, b: number, y0: number, y1: number, d: number, holes: { s0: number; s1: number; y0: number; y1: number; top: HoleTop; line?: [number, number][] }[]) {
  const n: P3 = [r.nx, 0, r.nz], u = (s: number) => along(r, s), rect = (s0: number, s1: number, l: number, h: number) => { if (s1 - s0 > 1e-4 && h - l > 1e-4) S.quad(at(r, s0, l, d), at(r, s1, l, d), at(r, s1, h, d), at(r, s0, h, d), n, [u(s0), l, u(s1), l, u(s1), h, u(s0), h]) }; let x = a
  for (const h of holes) {
    if (h.y1 <= y0 || h.y0 >= y1 || h.s1 <= a || h.s0 >= b) continue; rect(x, h.s0, y0, y1); rect(h.s0, h.s1, y0, Math.min(y1, h.y0)); const c = curve(h)
    for (let i = 0; i + 1 < c.length; i++) { const [s0, a0] = c[i], [s1, a1] = c[i + 1], l0 = Math.max(y0, a0), l1 = Math.max(y0, a1); if (y1 - Math.min(l0, l1) < 1e-4) continue; S.quad(at(r, s0, l0, d), at(r, s1, l1, d), at(r, s1, Math.max(y1, l1), d), at(r, s0, Math.max(y1, l0), d), n, [u(s0), l0, u(s1), l1, u(s1), y1, u(s0), y1]) }
    x = h.s1
  }
  rect(x, b, y0, y1)
}

/** So deep do outer walls go into the ground: land beside a house is never quite level, and through the smallest slit one sees the lit floor inside. */
const FOOT = 0.5
export class Shell {
  readonly lattices: Lattice[]; readonly runs: Run[][] = []; readonly boxes: Box[] = []; readonly bays: Bay[] = []; readonly flights: Flight[] = []; readonly rects: Rect[][] = []; readonly pools: Rect[] = []; readonly exits: Exit[] = []
  /** Posts that stand against walls. */ readonly studs: { x: number; z: number; hx: number; hz: number; floor: number }[] = []
  /** Tunnels that open into the wall of a room: the piece of that wall they lie in, with their outline cut out of it. */ readonly mouths: { into: number; room: number; run: Run }[] = []; /** @internal */ readonly arches = new Map<string, BufferGeometry>()
  /** Corners of a channel that go round, and what of the floor beside them is solid. */ readonly rounds: Round[] = []; readonly wedges: Float32Array[] = []
  /** Where a sheet is missing from a wall. */ readonly gaps: { r: Run; s0: number; s1: number; y0: number; y1: number; d: number; s: Surf }[] = []
  readonly rise: number; readonly slab = 0.35; /** Height of the highest room on the top storey. */ readonly most: number; /** Metres from the floor of the top storey to a flat roof that its stairs lead out to. */ private readonly deck?: number
  constructor(readonly read: Read, readonly skin: Skin, readonly stills: Stills, readonly o: { /** Has a roof at all; places under the sky never do. */ ceil: boolean; outside: boolean; /** Houses of a village have faces of their own. */ homes?: boolean; y0: number; /** By room. */ paint: (Paint | undefined)[]; /** Walls, walls and ceilings, or everything but water is drawn by somebody else. */ bare?: 'walls' | 'all' | 'every'; /** How worn it is, room by room: sheets are missing here and there. */ wear?: number[]; /** What the surfaces of a doorway between such rooms become, if they are new and the rest is not. */ fresh?: (rooms: LevelRoom[]) => ((s: Surf) => Surf) | undefined; /** Its roof is flat, and stairs of the top storey lead out on to it. */ walk?: boolean; /** The little houses over them are as high as towers. */ towers?: boolean; /** @internal Rooms that are there twice. */ twins?: { room: LevelRoom; of: LevelRoom; d: { x: number; z: number } }[] }) {
    const { storeys } = read, k = skin; this.most = Math.max(k.tall, ...read.rooms.map((r) => this.tall(r.id))); this.rise = storeys.length > 1 ? k.tall + this.slab : this.most; Lighting.gaps.clear()
    if (o.walk) { const f = storeys.length - 1; this.deck = Math.max(k.tall, this.lid(read.rooms.filter((r) => r.floor === f && !this.paint(r.id)?.open))); this.lengthen(f, this.deck) }
    const mouths = k.vault ? mouthsOf(storeys).filter((m) => this.vault(m.into.id) && this.vault(m.cell.room!.id)) : []; this.lattices = storeys.map((s) => new Lattice(s, k.cell, k.thick, mouths, (c) => this.channel(c)))
    storeys.forEach((s, f) => {
      const L = this.lattices[f], runs = L.runs(), y = o.y0 + f * this.rise; this.runs.push(runs)
      cutHoles(runs, s.cells, k.thick, (c) => { const q = this.opening(c), z = this.ground(c, y); return q ? { w: q.w, y0: z + (q.sill ?? 0), y1: z + q.h, top: q.top } : null })
      const last = f === storeys.length - 1, top = last ? this.most : this.rise; for (const m of mouths) if (m.cell.floor === f) this.mouth(m, y); const unseen = k.vault ? behindBends(this, f) : undefined
      for (const r of runs) { if ((r.kind === VOID && !o.outside) || this.behind(r)?.kind === 'mass') continue; if (!o.bare && !(o.homes && (r.room < 0 || read.rooms[r.room].outside) && this.behind(r)?.house)) this.wall(r, y, last && r.room >= 0 ? this.tall(r.room) : top, r.kind === POOL, f, unseen?.get(r)); this.findBays(r, f, y) }
      for (const c of s.cells) { const q = this.opening(c); if (q && o.bare !== 'every') this.passage(c, q, this.ground(c, y)); if (q && c.kind !== 'window') Lighting.gaps.set(c, q.w) }
      this.floors(L, f, y); this.solid(L, f, y, top)
      if (last && o.bare !== 'every' && (o.outside || o.bare !== 'all') /* over rock lies a hill */) { const mass = this.masses(f); for (const t of this.tops(L, f, top)) for (const r of L.rects((x) => x === SOLID, false, (q) => !mass.has(q) && t.has(q))) this.sheet(k.cap, -1).slab(r.x0, r.z0, r.x1, r.z1, y + t.high, true) }
      this.stairs(f, y)
      // Ground under the walls, for when they are cut low and seen from above.
      const beds = this.beds(f); if (o.bare !== 'all') for (const r of L.rects((x) => x === SOLID, false, beds.size ? (q) => !beds.has(q) : undefined)) this.sheet(k.cap, -1).slab(r.x0, r.z0, r.x1, r.z1, y - 0.004, true)
    })
  }
  /** Floor to ceiling in a room. Below other storeys, where stairs lead out and where walls are made of whole pieces all rooms are alike. */
  tall(room: number) { const k = this.skin, t = room < 0 ? undefined : this.o.paint[room]?.tall; if (!t || this.o.bare || !this.o.ceil) return k.tall; const r = this.read.rooms[room], n = this.read.storeys.length; return r.floor < n - 1 || r.cells.some((c) => c.kind === 'stairs') ? k.tall : Math.max(k.door.h + 0.35, n > 1 ? Math.min(t, k.tall + this.slab) : t) }
  /** How high the roof lies over rooms of the top storey: as high as most of them are. Those much higher rise out of the house. */
  lid(rooms: LevelRoom[]): number {
    const l = rooms.map((r) => [this.tall(r.id), r.cells.length]).sort((a, b) => a[0] - b[0]), all = l.reduce((n, q) => n + q[1], 0); let base = this.skin.tall, sum = 0; for (const [t, n] of l) { sum += n; if (sum > all * 0.6) { base = t; break } } return Math.max(...l.map((q) => q[0]).filter((t) => t <= base + 1.3), this.skin.door.h + 0.3)
  }
  /** Stairs up to a roof climb further than those to a next storey: they begin a cell or two earlier than the map says, or whoever climbs them would hit the ceiling with his head before it opens. */
  private lengthen(f: number, rise: number) {
    const s = this.read.storeys[f], C = this.skin.cell, room = this.skin.tall - 2.05; for (const c of s.cells) {
      if (c.kind !== 'stairs') continue; const [x, z] = DIRS[c.dir], same = (q?: LevelCell) => q?.kind === 'stairs' && q.dir === c.dir; if (same(s.at(c.col - x, c.row - z))) continue; let n = 1; while (same(s.at(c.col + x * n, c.row + z * n))) n++
      for (let k = 1; k < 4 && rise * (1 - n * C / Math.max(n * C, rise * 1.12)) > room; k++, n++) { const p = s.at(c.col - x * k, c.row - z * k); if (p?.ch !== '.' || p.kind !== 'floor' || !isOpen(s.kind(p.col - x, p.row - z))) break; p.kind = 'stairs'; p.dir = c.dir }
    }
  }
  /** How high the walls of a storey go. In a house with a face of its own they stop at the ceilings beside them, for there a lower roof may lie. */
  private tops(L: Lattice, f: number, top: number): { high: number; has(q: number): boolean }[] {
    if (this.o.outside || f < this.lattices.length - 1 || this.read.rooms.every((r) => this.tall(r.id) === this.most)) return [{ high: top, has: () => true }]; const h = new Float64Array(L.N * L.M)
    for (let q = 0; q < h.length; q++) if (L.kind[q] === SOLID) { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const n = q + b * L.N + a; if (L.kind[n] > SOLID && L.room[n] >= 0) h[q] = Math.max(h[q], this.tall(L.room[n])) } h[q] ||= top }
    return [...new Set(h)].filter((t) => t).map((high) => ({ high, has: (q) => h[q] === high }))
  }
  /** Parts of the plan in doorways through which a track runs. */
  private beds(f: number) { const out = new Set<number>(), L = this.lattices[f]; for (const c of this.read.storeys[f].cells) if (c.bed) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) out.add(L.id(c.col, c.row, a, b)); return out }
  /** Parts of the plan that lie in buildings without rooms. */
  private masses(f: number) { const out = new Set<number>(), L = this.lattices[f]; for (const c of this.read.storeys[f].cells) if (c.kind === 'mass') for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) out.add(L.id(c.col, c.row, a, b)); return out }
  opening(c: LevelCell): Opening | null { return c.bed ? this.skin.portal ?? this.skin.arch ?? this.skin.door : c.ch === '%' && c.kind === 'door' ? { w: Math.min(1.7, this.skin.cell - 0.4), h: Math.min(2.6, this.skin.tall - 0.3), top: 'flat' } : c.kind === 'door' ? this.skin.door : c.kind === 'arch' ? this.skin.arch ?? this.skin.door : c.kind === 'window' ? this.skin.window : null }
  /** Does water run down the middle of a cell? In every tunnel of a style with a channel. */
  channel(c: LevelCell) { return !!this.skin.channel && c.kind === 'floor' && !!c.room?.narrow && c.room.kind === 'corridor' }
  /** Height of the ground in a doorway: a track runs through it on its bed. */
  ground(c: LevelCell, y: number) { return c.bed ? y - this.skin.pool.depth : y }
  /** The round ceiling of a room. One with stairs in it, or under the opening of some, is flat. */
  vault(room: number): Vault | undefined {
    const v = this.skin.vault, p = this.paint(room)?.vault, r = this.read.rooms[room]; if (!v || p === false || this.o.bare || !this.roofed(room) || r.cells.some((c) => c.kind === 'stairs') || this.read.storeys[r.floor].cells.some((c) => c.over === r)) return
    return p ? { ...v, ...p } : v
  }
  /** Closes the wall over a tunnel that opens into a higher room. */
  private mouth({ cell: c, dir, into }: ReturnType<typeof mouthsOf>[number], y: number) {
    const k = this.skin, w = k.cell - k.thick / 2, [nx, nz] = DIRS[dir], dx = nz, dz = -nx, px = c.pos.x + nx * k.thick / 2 - dx * w, pz = c.pos.z + nz * k.thick / 2 - dz * w, id = c.room!.id, from = y + Math.min(this.vault(id)!.from, this.tall(id) * 0.7), top = y + this.tall(id), high = this.tall(into.id), L = this.lattices[c.floor], beside = (s: number) => { const a = px + dx * s + nx * 0.05, b = pz + dz * s + nz * 0.05, i = L.xs.findIndex((v) => v > a) - 1, j = L.zs.findIndex((v) => v > b) - 1; return i < 0 || j < 0 || L.kind[j * L.N + i] <= SOLID ? 'in' : 'on' }
    const line = Array.from({ length: 21 }, (_, i): [number, number] => { const t = Math.PI * (1 - i / 20); return [w + Math.cos(t) * w, from + Math.sin(t) * (top - from)] }), run: Run = { x: px, z: pz, dx, dz, nx, nz, len: 2 * w, room: into.id, kind: FLOOR, left: beside(-0.05), right: beside(2 * w + 0.05), holes: [{ s0: 0, s1: 2 * w, y0: y - 9, y1: top, top: 'flat', cell: c, line }] }
    this.mouths.push({ into: into.id, room: id, run }); this.wall(run, y, high, false, c.floor); if (high > this.tall(id) + 0.1) this.boxes.push({ x0: Math.min(px, px + dx * 2 * w - nx * k.thick), x1: Math.max(px, px + dx * 2 * w - nx * k.thick, px - nx * k.thick), z0: Math.min(pz, pz + dz * 2 * w - nz * k.thick), z1: Math.max(pz, pz + dz * 2 * w - nz * k.thick, pz - nz * k.thick), y0: top, y1: y + high, what: 'wall' })
  }
  /** The wall cell a face belongs to. */
  behind(r: Run) { const s = this.read.storeys[this.lattices.findIndex((_, f) => this.runs[f]?.includes(r))] ?? this.read.storeys[0], a = s.at(0, 0)!.pos, C = this.skin.cell, m = r.len / 2; return s.at(Math.round((r.x + r.dx * m - r.nx * 0.02 - a.x) / C), Math.round((r.z + r.dz * m - r.nz * 0.02 - a.z) / C)) }
  /** Under a roof? */ roofed(room: number) { return !this.paint(room)?.open && (this.o.ceil || (room >= 0 && !this.read.rooms[room].outside)) }
  paint(room: number): Paint | undefined { return room < 0 ? undefined : this.o.paint[room] }
  private sheet(s: Surf, room: number, top = false): Sheet { return this.stills.sheet(s, room, top) }

  // ---- walls ----
  private wall(r: Run, y: number, tall: number, pool: boolean, f = 0, /** Metres that nobody sees at its left and right end. */ off: [number, number] = [0, 0]) {
    // The foot of a house stands only on the ground; upper storeys are all wall.
    const k = this.skin, up = f > 0 && r.kind === VOID && (r.room < 0 ? this.o.paint.find((p) => p?.ground) : undefined), paint = up || this.paint(r.room), all = (paint?.yard && !up && !this.behind(r)?.house ? paint.yard : paint?.wall) ?? k.wall, bands = up ? all.slice(-1) : all, bevel = 0.05; let from = pool ? -k.pool.depth : r.room < 0 && !f ? -FOOT : 0
    if (pool) { this.face(r, off[0], r.len - off[1], y + from, y, 0, k.pool.s); from = 0 }
    for (const [i, b] of bands.entries()) {
      const to = i === bands.length - 1 ? tall : b.to!, d = b.out ?? 0, a = off[0] || (r.left === 'in' ? d : r.left === 'out' ? -d + bevel : 0), z = -off[1] || (r.right === 'in' ? -d : r.right === 'out' ? d - bevel : 0)
      const lost = this.lost(r, b.s, y + from, y + to, d, i, bands.length, off); this.face(r, a, r.len + z, y + from, y + to, d, b.s, lost)
      if (r.right === 'out') { const S = this.sheet(b.s, r.room), p = at(r, r.len + z, y + from, d), q: P3 = [p[0] + (r.dx - r.nx) * bevel, p[1], p[2] + (r.dz - r.nz) * bevel], u = this.u(r, r.len + z); S.quad(p, q, [q[0], y + to, q[2]], [p[0], y + to, p[2]], [r.nx, 0, r.nz], [u, y + from, u + 0.07, y + from, u + 0.07, y + to, u, y + to], [r.dx, 0, r.dz]) }
      const next = bands[i + 1]; if (next && d > (next.out ?? 0)) this.sweep(r, y, tall, { s: b.s, pts: [[(next.out ?? 0) - 0.02, to], [d, to]] }, off)
      from = to
    }
    for (const m of paint?.yard && bands === paint.yard ? [] : paint?.moldings ?? k.moldings) if (r.room >= 0 || m.outside || (up && Math.max(...m.pts.map((p) => p[1])) > k.tall * 0.6)) this.sweep(r, y, tall, m, off)
  }
  private u(r: Run, s: number) { return along(r, s) }
  /** One sheet in thirty is gone where a place is worn: never beside a door or in a corner, and only low, where things seldom hang. */
  private lost(r: Run, s: Surf, y0: number, y1: number, d: number, band: number, of: number, off: [number, number]) {
    const wear = this.o.wear?.[r.room] ?? 0; if (!s.plate || wear < 0.3 || band || r.kind !== FLOOR) return; const w = s.plate[0], first = this.u(r, 0), dir = r.dx + r.dz, top = of > 1 ? y1 : y0 + 1.15
    for (let k = Math.ceil(Math.min(first * dir, (first + r.len) * dir) / w); k < Math.floor(Math.max(first * dir, (first + r.len) * dir) / w); k++) { const a = (k * w - first * dir) * dir, s0 = Math.min(a, a + w * dir) + 0.05, s1 = s0 + w - 0.1, dice = Math.abs(Math.sin(k * 127.1 + r.x * 31.7 + r.z * 74.7 + r.nx * 9.3) * 43758.55) % 1; if (dice > 0.045 * wear || s0 < off[0] + 0.4 || s1 > r.len - off[1] - 0.4 || r.holes.some((h) => s1 > h.s0 - 0.3 && s0 < h.s1 + 0.3)) continue; const q = { r, s0, s1, y0: y0 + 0.16, y1: top - 0.06, d, s }; this.gaps.push(q); gap(this, q); return { ...q, top: 'flat' as HoleTop } }
  }
  /** A piece of wall with its openings left out. */
  face(r: Run, a: number, b: number, y0: number, y1: number, d: number, s: Surf, lost?: { s0: number; s1: number; y0: number; y1: number; top: HoleTop }) { if (y1 - y0 >= 1e-4) wallFace(this.sheet(s, r.room), r, a, b, y0, y1, d, lost ? [...r.holes, lost].sort((p, q) => p.s0 - q.s0) : r.holes) }
  /** Runs a profile along a wall, mitred at the corners and stopped at doorways. */
  private sweep(r: Run, y: number, tall: number, m: Molding, off: [number, number]) {
    const S = this.sheet(m.s, r.room), pts = m.pts.map(([d, h]) => [d, y + (h < 0 || Object.is(h, -0) ? tall + h : h)] as [number, number]), lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), parts: [number, number, Run['left'] | 'cut', Run['left'] | 'cut'][] = []; let x = off[0], left: Run['left'] | 'cut' = x ? 'on' : r.left
    const wide = this.skin.door.frame?.w ?? 0; for (const h of r.holes) if (h.y0 < hi - 0.01 && h.y1 > lo + 0.01) { const w = h.cell.kind === 'window' ? this.skin.window.frame?.w ?? 0 : wide; const g = h.cell.ch === '%' ? 0 : w; parts.push([x, h.s0 - g, left, 'cut']); x = h.s1 + g; left = 'cut' } parts.push([x, r.len - off[1], left, off[1] ? 'on' : r.right])
    const nor = pts.slice(0, -1).map(([d, h], i) => { const dd = pts[i + 1][0] - d, dh = pts[i + 1][1] - h, l = Math.hypot(dd, dh) || 1; return [-dh / l, dd / l] }), mitre = (e: string, d: number, sign: number) => e === 'in' ? -sign * d : e === 'out' ? sign * d : 0
    for (const [a, b, l, z] of parts) {
      if (b - a < 0.02) continue; let v = 0
      for (let i = 0; i + 1 < pts.length; i++) {
        const [d0, h0] = pts[i], [d1, h1] = pts[i + 1], nn = nor[i], n0 = m.smooth && i > 0 ? [nn[0] + nor[i - 1][0], nn[1] + nor[i - 1][1]] : nn, n1 = m.smooth && i + 1 < nor.length ? [nn[0] + nor[i + 1][0], nn[1] + nor[i + 1][1]] : nn, N = (q: number[]): P3 => { const k = Math.hypot(q[0], q[1]) || 1; return [r.nx * q[0] / k, q[1] / k, r.nz * q[0] / k] }, len = Math.hypot(d1 - d0, h1 - h0)
        const sa0 = a - mitre(l, d0, 1), sa1 = a - mitre(l, d1, 1), sb0 = b + mitre(z, d0, 1), sb1 = b + mitre(z, d1, 1), p0 = at(r, sa1, h1, d1), p1 = at(r, sb1, h1, d1), p2 = at(r, sb0, h0, d0), p3 = at(r, sa0, h0, d0), u = (s: number) => this.u(r, s), k = S.vert(...p0, ...N(n1), u(sa1), -v - len); S.vert(...p1, ...N(n1), u(sb1), -v - len); S.vert(...p2, ...N(n0), u(sb0), -v); S.vert(...p3, ...N(n0), u(sa0), -v); S.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); v += len
      }
      // Close the ends that stop at a doorway.
      for (const [e, s, sign] of [[l, a, -1], [z, b, 1]] as const) if (e === 'cut') { const n: P3 = [r.dx * sign, 0, r.dz * sign], c = at(r, s, _mid(lo, hi), 0), k = S.vert(...c, ...n, 0, 0); for (const [d, h] of pts) S.vert(...at(r, s, h, d), ...n, d, h); for (let i = 1; i < pts.length; i++) sign > 0 ? S.idx.push(k, k + i + 1, k + i) : S.idx.push(k, k + i, k + i + 1) }
    }
  }
  /** The inside of a doorway or window, its threshold and its frame. */
  private passage(c: LevelCell, o: Opening, y: number) {
    const k = this.skin, t = k.thick / 2, along: [number, number] = c.dir % 2 === 0 ? [1, 0] : [0, 1], n: [number, number] = c.dir % 2 === 0 ? [0, 1] : [1, 0], sign = c.dir % 2 === 0 ? 1 : -1, room = -1, young = this.o.fresh?.([1, -1].flatMap((e) => this.read.storeys[c.floor].at(c.col + n[0] * e, c.row + n[1] * e)?.room ?? [])) ?? ((s: Surf) => s), S = this.sheet(young(o.reveal ?? k.wall[k.wall.length - 1].s), room), y0 = y + (o.sill ?? 0), h = { s0: -o.w / 2, s1: o.w / 2, y0, y1: y + o.h, top: o.top }, top = curve(h), path: [number, number][] = [[h.s0, y0], ...top, [h.s1, y0]], P = (s: number, v: number, d: number): P3 => [c.pos.x + along[0] * s + n[0] * d, v, c.pos.z + along[1] * s + n[1] * d]
    const quad = (a: P3, b: P3, e: P3, f: P3, nn: P3, uv: [number, number, number, number, number, number, number, number]) => sign < 0 ? S.quad(a, b, e, f, nn, uv) : S.quad(b, a, f, e, nn, [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]); let v = 0
    if (o.sill) path.push([h.s0, y0])
    for (let i = 0; i + 1 < path.length; i++) { const [s0, a] = path[i], [s1, b] = path[i + 1], len = Math.hypot(s1 - s0, b - a); if (len < 1e-5) continue; const nn: P3 = [along[0] * (b - a) / len, -(s1 - s0) / len, along[1] * (b - a) / len]; quad(P(s0, a, -t), P(s0, a, t), P(s1, b, t), P(s1, b, -t), nn, [-t, v, t, v, t, v + len, -t, v + len]); v += len }
    if (!o.sill) { const a = P(h.s0, y, -t), b = P(h.s1, y, t); this.sheet(young(o.step ?? k.floor), -1).slab(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), y, true) }
    if (!o.frame) return
    // Offsets of the outer edge, mitred where the path bends.
    const F = o.frame, line: [number, number][] = [[h.s0, y0], ...top, [h.s1, y0]].filter((q, i, l) => !i || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1e-5) as any, outward = (i: number) => { const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }, Q = this.sheet(young(F.s), room)
    const outer = line.map((q, i) => { const a = outward(Math.max(0, i - 1)), b = outward(Math.min(line.length - 2, i)), m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(m[0], m[1]) || 1, cos = Math.max(0.5, (m[0] * a[0] + m[1] * a[1]) / l); return [q[0] + m[0] / l * F.w / cos, q[1] + m[1] / l * F.w / cos] as [number, number] })
    for (const side of [-1, 1]) {
      { const by = this.read.storeys[c.floor].at(c.col + n[0] * side, c.row + n[1] * side); if (this.o.homes ? c.house && (!by?.room || by.room.outside) : !this.o.outside && (!by || by.kind === 'void')) continue } // the house has its own
      const d0 = side * t, d1 = side * (t + F.out), nf: P3 = [n[0] * side, 0, n[1] * side], front = side * sign > 0; let u = 0
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], A = outer[i], B = outer[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), o2 = outward(i), no: P3 = [along[0] * o2[0], o2[1], along[1] * o2[0]], ni: P3 = [-no[0], -no[1], -no[2]], q = (w: P3, x: P3, y2: P3, z: P3, nn: P3, uv: [number, number, number, number, number, number, number, number], f: boolean) => f ? Q.quad(w, x, y2, z, nn, uv) : Q.quad(x, w, z, y2, nn, [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]])
        q(P(...A, d1), P(...a, d1), P(...b, d1), P(...B, d1), nf, [0, u, F.w, u, F.w, u + len, 0, u + len], front); q(P(...A, d0), P(...A, d1), P(...B, d1), P(...B, d0), no, [0, u, F.out, u, F.out, u + len, 0, u + len], front); q(P(...a, d1), P(...a, d0), P(...b, d0), P(...b, d1), ni, [0, u, F.out, u, F.out, u + len, 0, u + len], front); u += len
      }
      if (o.sill) { const a = P(h.s0 - F.w * 1.2, y0, 0), b = P(h.s1 + F.w * 1.2, y0, 0); this.stills.box(F.s, c.dir % 2 === 0 ? Math.abs(b[0] - a[0]) : F.out + 0.1, 0.07, c.dir % 2 === 0 ? F.out + 0.1 : Math.abs(b[2] - a[2]), c.pos.x + n[0] * side * (t + F.out / 2), y0 - 0.02, c.pos.z + n[1] * side * (t + F.out / 2)) }
    }
  }
  private findBays(r: Run, f: number, y: number) {
    if (r.room < 0) return; const s = this.read.storeys[f], C = this.skin.cell, t = this.skin.thick / 2, yaw = Math.atan2(r.nx, r.nz)
    for (const c of s.cells) {
      if (isOpen(c.kind) || c.kind === 'void' || c.kind === 'hole' || c.kind === 'mass') continue; if (Math.abs((r.x - c.pos.x) * r.nx + (r.z - c.pos.z) * r.nz - t) > 1e-3) continue
      const q = (c.pos.x - r.x) * r.dx + (c.pos.z - r.z) * r.dz; if (q < 0.05 || q > r.len - 0.05) continue
      const hole = r.holes.find((h) => h.cell === c); this.bays.push({ x: r.x + r.dx * q, y, z: r.z + r.dz * q, nx: r.nx, nz: r.nz, dx: r.dx, dz: r.dz, yaw, left: Math.min(C / 2, q), right: Math.min(C / 2, r.len - q), room: r.room, floor: f, cell: c, hole, pool: r.kind === POOL && !(this.read.rooms[r.room].narrow && this.read.rooms[r.room].way) || r.kind === STAIRS || r.kind === HOLE, run: r, s: q })
    }
  }

  // ---- floors, basins, ceilings ----
  private floors(L: Lattice, f: number, y: number) {
    const k = this.skin, bends = k.channel ? roundsOf(this, f) : [], away = new Set(bends.flatMap((r) => r.parts)), flat = away.size ? (q: number) => !away.has(q) : undefined, rects = L.rects((x) => x === FLOOR || x === STAIRS, true, flat), last = f === this.lattices.length - 1; this.rects.push(rects); this.rounds.push(...bends)
    for (const r of bends) { if (!this.o.bare) bend(this, r, y); this.boxes.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: y - k.pool.depth - 0.5, y1: y - k.pool.depth, what: 'floor' }) }
    if (this.o.bare === 'all') for (const r of L.rects((x) => x === SOLID, false)) this.sheet(k.floor, -1).slab(r.x0, r.z0, r.x1, r.z1, y - 0.004, true)
    const every = this.o.bare === 'every'; if (!every) for (const r of rects) if (!this.paint(r.room)?.ground) this.sheet(r.other ? k.other : this.paint(r.room)?.floor ?? k.floor, r.room).slab(r.x0, r.z0, r.x1, r.z1, y, true)
    for (const r of L.rects((x) => x === POOL, true, flat)) { if (!every) this.sheet(k.pool.bed ?? k.pool.s, r.room).slab(r.x0, r.z0, r.x1, r.z1, y - k.pool.depth, true); this.pools.push(r); if (k.pool.kind !== 'track' && !(k.channel && r.room >= 0 && this.read.rooms[r.room].cells.some((c) => this.channel(c)))) this.stills.sheetOf(liquid(k.pool.kind), 1, r.room).slab(r.x0, r.z0, r.x1, r.z1, y - k.pool.level, true); this.boxes.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: y - k.pool.depth - 0.5, y1: y - k.pool.depth, what: 'floor' }) }
    // Steps in height: the sides of basins, and the edges of the floor around stairs.
    if (!every) this.edges(L, (a, b) => a === FLOOR && b === POOL, y - k.pool.depth, y, k.pool.s, away); if (f > 0) this.edges(L, (a, b) => (a === FLOOR || a === POOL) && b === HOLE, y - this.slab, y, k.wall[0].s)
    if (k.ceil && this.o.bare !== 'all' && !every) for (const r of L.rects((x) => x === FLOOR || x === POOL || x === HOLE)) if (this.roofed(r.room)) this.sheet(this.paint(r.room)?.ceil ?? k.ceil, r.room, true).slab(r.x0, r.z0, r.x1, r.z1, y + this.tall(r.room), false)
    if (k.ceil) for (const r of L.rects((x) => x >= FLOOR && x !== STAIRS, true)) if (this.roofed(r.room)) this.boxes.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: y + this.tall(r.room), y1: y + this.tall(r.room) + 0.3, what: 'ceil' })
    if (last && k.ceil) this.shafts(L, f, y); if (k.pool.kerb && !this.o.bare) addKerbs(this, f, y, k.pool.kerb)
  }
  /** Stairs on the top storey lead out: a shaft goes up to where daylight falls in, or to a door on to the roof. */
  private shafts(L: Lattice, f: number, y: number) {
    const k = this.skin, wall = k.wall[k.wall.length - 1].s, low = y + k.tall, box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3 && z1 - z0 > 1e-3) this.boxes.push({ x0, z0, x1, z1, y0, y1, what: 'ceil' }) }
    for (const r of L.rects((x) => x === STAIRS)) {
      if (!this.roofed(r.room)) continue; const dir = this.read.storeys[f].cells.find((c) => c.kind === 'stairs' && c.pos.x > r.x0 && c.pos.x < r.x1 && c.pos.z > r.z0 && c.pos.z < r.z1)!.dir, h = Math.min(k.door.h, 2.2), deck = this.deck === undefined ? undefined : y + this.deck, top = deck === undefined ? low + 2.3 : deck + h + 0.32
      const out = deck === undefined ? undefined : { y: deck, dir, w: Math.min(k.door.w, 1.2, (dir % 2 ? r.z1 - r.z0 : r.x1 - r.x0) - 0.4), h, back: deck + (this.o.towers ? h + 0.32 : 0.6) }, S = this.sheet(wall, out ? -1 : r.room, !!out)
      this.exits.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, top, room: r.room, out }); if (!out) this.sheet({ tint: '#dfeaff', glow: '#dfeaff', power: 1.5, plain: true }, r.room, true).slab(r.x0, r.z0, r.x1, r.z1, top, false)
      for (let e = 0; e < 4; e++) {
        const q = sideOf(r, e, true), m = q.len / 2, way = out && e === dir ? { s0: m - out.w / 2, s1: m + out.w / 2, y0: out.y, y1: out.y + h, top: 'flat' as HoleTop } : undefined, high = (s: number) => !out || e === dir ? top : e === (dir + 2) % 4 ? out.back : out.back + (top - out.back) * ((q.dx * DIRS[dir][0] + q.dz * DIRS[dir][1]) > 0 ? s : q.len - s) / q.len
        if (out && e !== dir) { const u = (s: number) => along(q, s); S.quad(at(q, 0, low, 0), at(q, q.len, low, 0), at(q, q.len, high(q.len), 0), at(q, 0, high(0), 0), [q.nx, 0, q.nz], [u(0), low, u(q.len), low, u(q.len), high(q.len), u(0), high(0)]) } else wallFace(S, q, 0, q.len, low, top, 0, way ? [way] : [])
        // What stands in the way there: behind the face, and beside and over the doorway. Under a sloping roof it goes up in steps.
        const solid = (s0: number, s1: number, y0: number, y1: number) => { const a = at(q, s0, 0, 0), b = at(q, s1, 0, -HEAD); box(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2])) }, n = high(0) === high(q.len) ? 1 : 5
        if (way) { solid(-HEAD, q.len + HEAD, low, way.y0); solid(-HEAD, way.s0, way.y0, top); solid(way.s1, q.len + HEAD, way.y0, top); solid(way.s0, way.s1, way.y1, top) } else for (let i = 0; i < n; i++) solid(q.len * i / n - (i ? 0 : HEAD), q.len * (i + 1) / n + (i === n - 1 ? HEAD : 0), low, high(q.len * (i + 0.5) / n))
      }
    }
  }
  /** Upright faces between two kinds of ground at different heights. */
  private edges(L: Lattice, step: (high: number, low: number) => boolean, y0: number, y1: number, s: Surf, /** Parts that somebody else draws. */ but?: Set<number>) {
    const { N, M, kind, room, xs, zs } = L, S = (k: number) => this.sheet(s, room[k])
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const k = j * N + i, w = xs[i + 1] - xs[i], d = zs[j + 1] - zs[j]; if (w < 1e-6 || d < 1e-6 || but?.has(k)) continue
      if (i + 1 < N && !but?.has(k + 1)) { const n = k + 1, x = xs[i + 1]; if (step(kind[k], kind[n])) S(n).quad([x, y0, zs[j + 1]], [x, y0, zs[j]], [x, y1, zs[j]], [x, y1, zs[j + 1]], [1, 0, 0], [-zs[j + 1], y0, -zs[j], y0, -zs[j], y1, -zs[j + 1], y1]); else if (step(kind[n], kind[k])) S(k).quad([x, y0, zs[j]], [x, y0, zs[j + 1]], [x, y1, zs[j + 1]], [x, y1, zs[j]], [-1, 0, 0], [zs[j], y0, zs[j + 1], y0, zs[j + 1], y1, zs[j], y1]) }
      if (j + 1 < M && !but?.has(k + N)) { const n = k + N, z = zs[j + 1]; if (step(kind[k], kind[n])) S(n).quad([xs[i], y0, z], [xs[i + 1], y0, z], [xs[i + 1], y1, z], [xs[i], y1, z], [0, 0, 1], [xs[i], y0, xs[i + 1], y0, xs[i + 1], y1, xs[i], y1]); else if (step(kind[n], kind[k])) S(k).quad([xs[i + 1], y0, z], [xs[i], y0, z], [xs[i], y1, z], [xs[i + 1], y1, z], [0, 0, -1], [-xs[i + 1], y0, -xs[i], y0, -xs[i], y1, -xs[i + 1], y1]) }
    }
  }
  /** Plain boxes to collide with. */
  private solid(L: Lattice, f: number, y: number, top: number) {
    const k = this.skin, cells = this.read.storeys[f].cells.filter((c) => this.opening(c)), cut = new Set<number>(), t = k.thick / 2, C = k.cell / 2; for (const c of cells) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) cut.add(L.id(c.col, c.row, a, b))
    const wall = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => { if (x1 - x0 > 1e-3 && z1 - z0 > 1e-3 && y1 - y0 > 1e-3) this.boxes.push({ x0, z0, x1, z1, y0, y1, what: 'wall' }) }
    const mass = this.masses(f), tops = this.tops(L, f, top); for (const t of tops) for (const r of L.rects((x) => x === SOLID, false, (q) => !cut.has(q) && !mass.has(q) && t.has(q))) wall(r.x0, r.z0, r.x1, r.z1, y - k.pool.depth, y + t.high)
    const beds = this.beds(f); for (const c of cells) {
      const o = this.opening(c)!, w = o.w / 2, low = this.ground(c, y), x = c.dir % 2 === 0, p = (a: number, b: number, y0: number, y1: number) => x ? wall(c.pos.x + a, c.pos.z - t, c.pos.x + b, c.pos.z + t, y0, y1) : wall(c.pos.x - t, c.pos.z + a, c.pos.x + t, c.pos.z + b, y0, y1); const up = y + tops.find((t) => t.has(L.id(c.col, c.row, 0, 0)))!.high; p(-C, -w, low, up); p(w, C, low, up); p(-w, w, low + o.h, up); if (o.sill) p(-w, w, y, y + o.sill)
      if (c.bed) this.boxes.push({ x0: c.pos.x - (x ? w : t), x1: c.pos.x + (x ? w : t), z0: c.pos.z - (x ? t : w), z1: c.pos.z + (x ? t : w), y0: low - 0.5, y1: low, what: 'floor' })
    }
    // One slab under everything that can be walked on, doorways included; basins and stairwells left open. Beside a track it goes down to the bed, or things would roll in under the platform.
    const thick = f ? this.slab : k.pool.kind === 'track' ? k.pool.depth + 0.5 : 0.5, away = new Set(this.rounds.filter((r) => r.cell.floor === f).flatMap((r) => r.parts))
    for (const r of L.rects((x) => x === FLOOR || x === SOLID || x === STAIRS, this.o.paint.some((p) => p?.ground), (q) => !mass.has(q) && !beds.has(q) && !away.has(q) && !this.paint(L.room[q])?.ground)) this.boxes.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, y0: y - thick, y1: y, what: 'floor' })
  }

  // ---- stairs ----
  /** Railings round the open space above stairs, except where one steps off them. */
  private rails(f: number, y: number) {
    const s = this.read.storeys[f], C = this.skin.cell, h = C / 2, k = this.skin.stairs, surf = k.rail ?? k.side ?? k.s; for (const c of s.cells) if (c.kind === 'hole') DIRS.forEach(([dx, dz], d) => {
      const n = s.at(c.col + dx, c.row + dz), below = this.read.storeys[f - 1].at(c.col, c.row)!; if (!n || !isOpen(n.kind) || d === below.dir) return; const x = c.pos.x + dx * (h + 0.05), z = c.pos.z + dz * (h + 0.05), w = Math.abs(dz) * C, dd = Math.abs(dx) * C, room = n.room?.id ?? -1
      this.stills.box(surf, w + 0.09, 0.08, dd + 0.09, x, y + 1.02, z, { room }); this.stills.box(surf, w + 0.05, 0.05, dd + 0.05, x, y + 0.14, z, { room }); const m = Math.max(3, Math.round(C / 0.34)); for (let i = 0; i <= m; i++) { const q = -h + i * C / m; this.stills.box(surf, i % m ? 0.035 : 0.09, i % m ? 0.9 : 1.08, i % m ? 0.035 : 0.09, x + Math.abs(dz) * q, y + (i % m ? 0.57 : 0.54), z + Math.abs(dx) * q, { room, round: i % m ? 0 : 0.012 }) }
      this.boxes.push({ x0: x - w / 2 - 0.05, x1: x + w / 2 + 0.05, z0: z - dd / 2 - 0.05, z1: z + dd / 2 + 0.05, y0: y, y1: y + 1.06, what: 'wall' })
    })
  }
  private stairs(f: number, y: number) {
    if (f) this.rails(f, y)
    const s = this.read.storeys[f], k = this.skin, C = k.cell, done = new Set<LevelCell>(), out = f === this.read.storeys.length - 1, rise = out ? this.deck ?? k.tall : this.rise
    for (const c of s.cells) {
      if (c.kind !== 'stairs' || done.has(c)) continue; const [dx, dz] = DIRS[c.dir], [sx, sz] = [Math.abs(dz), Math.abs(dx)], same = (q?: LevelCell) => !!q && q.kind === 'stairs' && q.dir === c.dir
      let a = c; while (same(s.at(a.col - dx, a.row - dz))) a = s.at(a.col - dx, a.row - dz)!
      const lane: LevelCell[] = [a]; while (same(s.at(lane[lane.length - 1].col + dx, lane[lane.length - 1].row + dz))) lane.push(s.at(lane[lane.length - 1].col + dx, lane[lane.length - 1].row + dz)!)
      const lanes = [lane]; for (;;) { const p = lanes[lanes.length - 1].map((q) => s.at(q.col + sx, q.row + sz)); if (!p.every((q) => same(q) && !done.has(q!)) || same(s.at(p[0]!.col - dx, p[0]!.row - dz))) break; lanes.push(p as LevelCell[]) } for (const l of lanes) for (const q of l) done.add(q)
      const first = lanes[0], last = lanes[lanes.length - 1], side = (q: LevelCell, w: number) => s.wall(q.col + sx * w, q.row + sz * w) ? C - k.thick / 2 : C / 2, lo = side(first[0], -1), hi = side(last[0], 1), len0 = lane.length * C, need = rise * 1.12, len = Math.max(len0, need), w = (lanes.length - 1) * C + lo + hi, end = lane[lane.length - 1].pos
      const ex = _mid(end.x, last[last.length - 1].pos.x) + sx * (hi - lo) / 2 + dx * C / 2, ez = _mid(end.z, last[last.length - 1].pos.z) + sz * (hi - lo) / 2 + dz * C / 2, steps = Math.round(rise / 0.21)
      this.flights.push({ x: ex - dx * len, y, z: ez - dz * len, dir: c.dir, len, w, rise, steps, out }); this.flight(this.flights[this.flights.length - 1], a.room?.id ?? -1)
    }
  }
  private flight(q: Flight, room: number) {
    const k = this.skin.stairs, [dx, dz] = DIRS[q.dir], h = q.rise / q.steps, t = q.len / q.steps, yaw = Math.atan2(dx, dz)
    for (let i = 0; i < q.steps; i++) { const top = q.y + (i + 0.5) * h, m = (i + 0.5) * t, x = q.x + dx * m, z = q.z + dz * m; if (k.open) this.stills.box(k.s, q.w - 0.12, 0.07, t + 0.05, x, top - 0.035, z, { yaw, room, round: 0.012 }); else { const low = Math.max(q.y, top - h * 2.2); this.stills.box(k.s, q.w, top - low + (i ? 0 : 0.02), t + 0.02, x, _mid(top, low), z, { yaw, room, round: 0.02 }) } }
    const slope = Math.atan2(q.rise, q.len), L = Math.hypot(q.rise, q.len), side = [Math.abs(dz), Math.abs(dx)]
    if (k.open || k.side) for (const e of [-1, 1]) this.stills.box(k.side ?? k.s, 0.1, 0.34, L, q.x + dx * q.len / 2 + side[0] * e * (q.w / 2 - 0.05), q.y + q.rise / 2 - 0.12, q.z + dz * q.len / 2 + side[1] * e * (q.w / 2 - 0.05), { yaw, pitch: -slope, room })
  }
}
