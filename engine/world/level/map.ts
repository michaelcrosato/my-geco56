// Reads a map drawn with letters into cells, rooms and doorways. Nothing is drawn here.
import { Vector3 } from 'three'
import { fail, warn } from '../../core/errors'

/** 'hole' is the open space above stairs, 'mass' a wall that fills its whole cell: part of a building nobody can enter, 'track' the bed of rails, deeper than the floor. */
export type CellKind = 'void' | 'wall' | 'mass' | 'floor' | 'door' | 'arch' | 'window' | 'pool' | 'track' | 'stairs' | 'pillar' | 'hole'
/** One place of the map. */
export interface LevelCell {
  readonly col: number; readonly row: number; /** Storey, counted from 0. */ readonly floor: number
  /** The letter in the map. */ readonly ch: string; kind: CellKind
  /** Middle of the cell, on the floor. */ readonly pos: Vector3
  room?: LevelRoom
  /** For stairs the way up, for doors the way through: 0 to -Z (up in the map), 1 to +X, 2 to +Z, 3 to -X. */ dir: number
  /** @internal covered with the second floor */ other?: boolean; /** @internal pavement, whatever stands beside it */ paved?: boolean
  /** @internal part of a building with rooms */ house?: boolean
  /** @internal The open space above stairs: the room it lies in. */ over?: LevelRoom
  /** @internal A door or an archway through which a track runs: it reaches down to its bed. */ bed?: boolean
}
/** A room or a corridor. */
export class LevelRoom {
  readonly cells: LevelCell[] = []
  /** Rooms one can walk to from here. */ readonly next: LevelRoom[] = []
  /** Lowest and highest corner in metres. */ readonly min = new Vector3(Infinity, 0, Infinity); readonly max = new Vector3(-Infinity, 0, -Infinity); readonly center = new Vector3()
  /** What it is furnished as, such as 'library'. */ theme = ''
  /** Under the open sky. */ outside = false
  /** This room at its other times: see level.cross. */ twins: LevelRoom[] = []
  /** The largest of the rooms it opens into without a door; they share their walls' colours. */ main: LevelRoom = this
  /** @internal One cell wide all through: a tunnel, or a corner of one. */ narrow = false
  /** @internal The way its track runs, if it has one. */ way?: 'x' | 'z'
  constructor(readonly id: number, readonly floor: number, readonly kind: 'room' | 'corridor') {}
  /** @internal Height of its floor; in a tunnel that of the track's bed. */ get ground() { return (this.cells.find((c) => c.kind !== 'track') ?? this.cells[0]).pos.y }
  /** Width and depth in metres. */ get size(): [number, number] { return [this.max.x - this.min.x, this.max.z - this.min.z] }
}
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
const BUILT_IN = '#.+=~^v<> o*_:%,'
export const isWall = (k: CellKind) => k === 'wall' || k === 'mass' || k === 'window' || k === 'door' || k === 'arch'
export const isOpen = (k: CellKind) => k === 'floor' || k === 'pool' || k === 'track' || k === 'stairs' || k === 'pillar'

/** One storey: a grid of cells with a border of one cell all round, so that walls can be added outside what was drawn. */
export class Storey {
  readonly cells: LevelCell[]
  constructor(readonly n: number, readonly cols: number, readonly rows: number, make: (c: number, r: number) => LevelCell) { this.cells = []; for (let r = -1; r <= rows; r++) for (let c = -1; c <= cols; c++) this.cells.push(make(c, r)) }
  at(c: number, r: number): LevelCell | undefined { return c >= -1 && r >= -1 && c <= this.cols && r <= this.rows ? this.cells[(r + 1) * (this.cols + 2) + c + 1] : undefined }
  kind(c: number, r: number): CellKind { return this.at(c, r)?.kind ?? 'void' }
  wall(c: number, r: number) { return isWall(this.kind(c, r)) }
}
export type MapText = string | string[] | (string | string[])[]
/** Splits what the author wrote into storeys of rows. */
export function rowsOf(map: MapText, where = 'g.level()'): string[][] {
  if (typeof map !== 'string' && !Array.isArray(map)) fail(`${where} needs a map first.`, "Example: g.level(['#####', '#...#', '##+##'], { style: 'dungeon' }).")
  // Text in backticks: the empty first and last line go, and the indentation that all storeys share.
  const lines = (s: string) => { const l = s.replace(/\t/g, '    ').replace(/\r/g, '').split('\n'); if (l.length > 1 && !l[0].trim()) l.shift(); if (l.length > 1 && !l[l.length - 1].trim()) l.pop(); return l }, indent = (all: string[][]) => { const cut = Math.min(...all.flat().filter((x) => x.trim()).map((x) => x.length - x.trimStart().length)); return Number.isFinite(cut) ? all.map((l) => l.map((x) => x.slice(cut))) : all }
  const storeys = typeof map === 'string' ? indent([lines(map)]) : (map as any[]).some((x) => typeof x === 'string' && x.includes('\n')) ? indent((map as any[]).map((x) => typeof x === 'string' ? lines(x) : x)) : (map as any[]).some((x) => Array.isArray(x)) ? (map as any[]).map((x) => typeof x === 'string' ? [x] : (x as string[]).slice()) : [(map as string[]).slice()]
  for (const s of storeys) for (const [r, row] of s.entries()) if (typeof row !== 'string') fail(`${where}: row ${r} of the map is not text.`, "Give rows of letters: ['#####', '#...#', '#####'].")
  if (!storeys.length || !storeys.some((s) => s.some((r) => r.trim()))) fail(`${where} was given an empty map.`, "Draw it with letters: # wall, . floor, + door. Example: ['#####', '#...#', '##+##'].")
  const w = Math.max(...storeys.flatMap((s) => s.map((r) => r.length))), h = Math.max(...storeys.map((s) => s.length)); if (w > 200 || h > 200) fail(`${where}: the map is ${w} × ${h} cells, which is too large.`, 'Stay under 200 × 200, or build several levels in different scenes.')
  return storeys
}
/** One storey, turned by quarters to the left as yaw goes: what lay at the bottom, along +Z, then lies on the right of the map, along +X. Stairs turn along. */
export function turned(rows: string[], quarters: number, /** Letters that mean something else here. */ own?: (ch: string) => boolean): string[] {
  const wide = Math.max(...rows.map((r) => r.length)); let r = rows.map((x) => [...x.padEnd(wide)]); for (let i = ((quarters % 4) + 4) % 4; i > 0; i--) { const H = r.length, W = r[0].length, q = Array.from({ length: W }, () => new Array<string>(H).fill(' ')); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) q[W - 1 - x][y] = own?.(r[y][x]) ? r[y][x] : ({ '^': '<', '<': 'v', v: '>', '>': '^' } as Record<string, string>)[r[y][x]] ?? r[y][x]; r = q } return r.map((x) => x.join(''))
}
export interface Read { storeys: Storey[]; rooms: LevelRoom[]; marks: LevelCell[]; cols: number; rows: number; /** From column and row on the map as it was drawn to those of the turned one. */ turn(col: number, row: number): [number, number] }
/** Turns rows of letters into cells. closed adds walls around open floor. */
export function readMap(storeys: string[][], o: { cell: number; rise: number; at: Vector3; known: (ch: string) => CellKind | undefined; closed: boolean; /** Places under the sky with houses in them. */ town?: boolean; where?: string; /** Turned by so many to the left first; messages count on the map as it was drawn. */ quarters?: number; /** ~ is a track, whose bed lies so many metres deeper. */ bed?: number }): Read {
  const where = o.where ?? 'g.level()', q = (((o.quarters ?? 0) % 4) + 4) % 4, lost = new Map<string, string>(), wide = Math.max(...storeys.flatMap((s) => s.map((r) => r.length))), deep = Math.max(...storeys.map((s) => s.length)), more = storeys.length > 1
  storeys.forEach((s, n) => s.forEach((row, r) => row.split('').forEach((ch, c) => { if (!BUILT_IN.includes(ch) && !lost.has(ch) && !o.known(ch)) lost.set(ch, `"${ch}" (row ${r}, column ${c}${more ? `, storey ${n}` : ''})`) })))
  if (lost.size) { const a = [...lost.keys()][0], key = /^[A-Za-z_$]/.test(a) ? a : `'${a}'`; fail(`${where}: the map has ${[...lost.values()].slice(0, 8).join(', ')}, which mean${lost.size > 1 ? '' : 's'} nothing yet.`, `What the room is for: rooms: { ${key}: 'kitchen' }. What stands there: legend: { ${key}: 'barrel' }, a model or (at) => g.prop('barrel', { pos: at }), or 'mark' to only find it with level.find('${a}'). Built in: # wall, . floor, + door, : archway, = window, ~ water, ^ v < > stairs, o pillar, * light, _ second floor, % hidden door, space nothing.`) }
  if (q) storeys = storeys.map((s) => turned([...s, ...new Array<string>(deep - s.length).fill('')].map((r) => r.padEnd(wide)), q, (ch) => !!o.known(ch)))
  const turn = (c: number, r: number): [number, number] => { for (let i = 0; i < q; i++) [c, r] = [r, (i % 2 ? deep : wide) - 1 - c]; return [c, r] }
  /** The other way round, for messages. */ const drawn = (c: number, r: number) => { for (let i = q; i > 0; i--) [c, r] = [(i % 2 ? wide : deep) - 1 - r, c]; return `column ${c}, row ${r}` }
  const rows = Math.max(...storeys.map((s) => s.length)), cols = Math.max(...storeys.flatMap((s) => s.map((r) => r.length))), marks: LevelCell[] = []
  const KIND: Record<string, CellKind> = { '#': 'wall', '%': 'door', '.': 'floor', ',': 'floor', _: 'floor', '*': 'floor', '+': 'door', ':': 'arch', '=': 'window', '~': 'pool', '^': 'stairs', v: 'stairs', '<': 'stairs', '>': 'stairs', o: 'pillar', ' ': 'void' }
  const out = storeys.map((text, n) => new Storey(n, cols, rows, (c, r) => {
    const ch = r >= 0 && r < text.length && c >= 0 && c < text[r].length ? text[r][c] : ' ', own = o.known(ch)
    const cell: LevelCell = { col: c, row: r, floor: n, ch, kind: own ?? KIND[ch], pos: new Vector3(o.at.x + (c - (cols - 1) / 2) * o.cell, o.at.y + n * o.rise, o.at.z + (r - (rows - 1) / 2) * o.cell), dir: Math.max(0, '^>v<'.indexOf(ch)), other: ch === '_', paved: ch === ',' }
    if (own) marks.push(cell); return cell
  }))
  if (o.bed) for (const s of out) layTrack(s, o.bed)
  // Stairs need open space above them, and floor where they end.
  for (const s of out) for (const c of s.cells) if (c.kind === 'stairs') {
    const up = out[s.n + 1], [x, y] = DIRS[c.dir]; if (!up) continue
    up.at(c.col, c.row)!.kind = 'hole'; const next = s.at(c.col + x, c.row + y)
    if (!(next?.kind === 'stairs' && next.dir === c.dir) && !isOpen(up.kind(c.col + x, c.row + y))) fail(`${where}: the stairs at ${drawn(c.col, c.row)} of storey ${s.n} lead up to ${drawn(c.col + x, c.row + y)} of storey ${s.n + 1}, where there is no floor.`, `Put a . there in the upper map, or turn the stairs: ^ goes up towards the top of the map, v towards the bottom, < and > to the sides.`)
    // Nobody walks up more than 1.4 m on every metre.
    const flight = (a: number, b: number) => { const n = s.at(a, b); return n?.kind === 'stairs' && n.dir === c.dir }; if (flight(c.col - x, c.row - y) || flight(c.col - y, c.row - x) && !flight(c.col - y - x, c.row - x - y)) continue
    if (![[-x, -y], [y, x], [-y, -x]].some(([a, b]) => { const k = s.kind(c.col + a, c.row + b); return isOpen(k) || k === 'door' || k === 'arch' })) warn(`${where}: nobody can get to the stairs at ${drawn(c.col, c.row)}${more ? ` of storey ${s.n}` : ''}: their lower end is at a wall.`, `Put a . before it, at ${drawn(c.col - x, c.row - y)}, or turn them: ^ goes up towards the top of the map, v towards the bottom, < and > to the sides.`)
    let n = 1; while (flight(c.col + x * n, c.row + y * n)) n++; if (o.rise > 1.4 * n * o.cell) warn(`${where}: the stairs at ${drawn(c.col, c.row)} are too steep to walk up: ${o.rise.toFixed(1)} m over ${(n * o.cell).toFixed(1)} m.`, `Draw ${Math.ceil(o.rise / 1.35 / o.cell)} or more ${q ? 'of these letters' : c.ch} in a row, one behind the other the way they go up.`)
  }
  if (o.closed) for (const s of out) for (const c of s.cells) if (c.kind === 'void') for (let k = 0; k < 9; k++) if (((k) => isOpen(k) || k === 'hole')(s.kind(c.col - 1 + k % 3, c.row - 1 + (k / 3 | 0)))) { c.kind = 'wall'; break }
  for (const s of out) for (const c of s.cells) {
    if (c.kind === 'door' || c.kind === 'arch' || c.kind === 'window') {
      const ew = s.wall(c.col - 1, c.row) && s.wall(c.col + 1, c.row), ns = s.wall(c.col, c.row - 1) && s.wall(c.col, c.row + 1), open = (d: number) => isOpen(s.kind(c.col + DIRS[d % 4][0], c.row + DIRS[d % 4][1]))
      c.dir = ew ? 0 : ns ? 1 : -1
      if (c.dir < 0) { c.dir = open(0) || open(2) ? 0 : 1; if (o.closed || c.kind !== 'window') { warn(`${where}: the ${c.kind} at ${drawn(c.col, c.row)} does not stand in a wall.`, 'Put # on both sides of it: #+# in a row, or one above the other.'); c.kind = 'floor' } }
      else if (c.kind === 'window') { if (o.closed && !open(c.dir) && !open(c.dir + 2)) c.kind = 'wall' }
      else if (!(open(c.dir) && open(c.dir + 2))) { const ends = [c.dir, c.dir + 2].filter((d) => open(d)).length; if (!ends || o.closed) { if (!ends) warn(`${where}: the door at ${drawn(c.col, c.row)} leads nowhere.`, 'A door needs open floor in front of it and behind it.') } }
    }
  }
  if (o.bed) for (const s of out) for (const c of s.cells) if (c.kind === 'door' || c.kind === 'arch') { const [x, y] = DIRS[c.dir]; if (s.kind(c.col + x, c.row + y) === 'track' && s.kind(c.col - x, c.row - y) === 'track') { c.bed = true; c.pos.y -= o.bed } }
  const rooms = findRooms(out, o.cell); openRooms(out, rooms); if (!o.closed) openAir(out, rooms, !!o.town); return { storeys: out, rooms, marks, cols, rows, turn }
}
/** Turns pools into track. A letter or a lamp that lies in the line of one stands on it. */
function layTrack(s: Storey, bed: number) {
  const loose = new Set(s.cells.filter((c) => c.kind === 'floor' && !BUILT_IN.replace('*', '').includes(c.ch))), is = (c: number, r: number) => { const q = s.at(c, r); return !q || loose.has(q) ? '' : q.kind }
  for (const c of s.cells) if (c.kind === 'pool') c.kind = 'track'
  for (let any = true; any;) { any = false; for (const c of loose) if ([[1, 0], [0, 1]].some(([x, y]) => { const l = [is(c.col - x, c.row - y), is(c.col + x, c.row + y)]; return l.includes('track') && !l.includes('floor') })) { c.kind = 'track'; loose.delete(c); any = true } }
  for (const c of s.cells) if (c.kind === 'track') c.pos.y -= bed
}
/** Where a tunnel opens into a wide room, with wall on both sides of it: the last cell of the tunnel, and the way out of it. */
export interface Mouth { cell: LevelCell; dir: number; into: LevelRoom }
export function mouthsOf(storeys: Storey[]): Mouth[] {
  return storeys.flatMap((s) => s.cells.flatMap((cell) => !cell.room?.narrow ? [] : DIRS.flatMap(([x, y], dir): Mouth[] => { const into = s.at(cell.col + x, cell.row + y)?.room; return into && !into.narrow && s.wall(cell.col + y, cell.row + x) && s.wall(cell.col - y, cell.row - x) ? [{ cell, dir, into }] : [] })))
}
/** Rooms and corridors that hang together without a door follow the largest of them. */
function openRooms(storeys: Storey[], rooms: LevelRoom[]) {
  const g = rooms.map((_, i) => i), top = (i: number): number => g[i] === i ? i : g[i] = top(g[i]); for (const s of storeys) for (const c of s.cells) if (c.room) for (const [x, y] of [DIRS[1], DIRS[2]]) { const n = s.at(c.col + x, c.row + y)?.room; if (n) g[top(n.id)] = top(c.room.id) }
  const best = new Map<number, LevelRoom>(); for (const r of rooms) { const b = best.get(top(r.id)); if (!b || r.cells.length > b.cells.length) best.set(top(r.id), r) } for (const r of rooms) r.main = best.get(top(r.id))!
}
/** Finds out what lies under the sky: all that can be reached without a door from the edge of the map, and the largest open place. The rest are rooms of houses. */
function openAir(storeys: Storey[], rooms: LevelRoom[], town: boolean) {
  if (!town) { for (const r of rooms) r.outside = true; return } const group = rooms.map((_, i) => i), top = (i: number): number => group[i] === i ? i : group[i] = top(group[i]), edge = new Set<number>()
  for (const s of storeys) for (const c of s.cells) if (c.room) { if (!s.n && DIRS.some(([x, y]) => s.kind(c.col + x, c.row + y) === 'void')) edge.add(c.room.id); for (const [x, y] of [DIRS[1], DIRS[2]]) { const n = s.at(c.col + x, c.row + y)?.room; if (n) group[top(n.id)] = top(c.room.id) } }
  const size = new Map<number, number>(); for (const r of rooms) if (!r.floor) size.set(top(r.id), (size.get(top(r.id)) ?? 0) + r.cells.length); const most = [...size].sort((a, b) => b[1] - a[1])[0]?.[0], out = new Set([...edge].map(top)); if (most !== undefined) out.add(most)
  for (const r of rooms) r.outside = out.has(top(r.id))
  for (const s of storeys) {
    for (const c of s.cells) if (isWall(c.kind)) for (let k = 0; k < 9; k++) { const r = s.at(c.col - 1 + k % 3, c.row - 1 + (k / 3 | 0))?.room; if (r && !r.outside) { c.house = true; break } }
    // Walls drawn two or more cells thick, away from any room, are whole buildings.
    const wall = (c: number, r: number) => { const q = s.at(c, r); return q?.kind === 'wall' || q?.kind === 'mass' }, mass: LevelCell[] = []; for (const c of s.cells) if (c.kind === 'wall' && [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([x, y]) => wall(c.col + x, c.row + y) && wall(c.col + x + 1, c.row + y) && wall(c.col + x, c.row + y + 1) && wall(c.col + x + 1, c.row + y + 1))) mass.push(c)
    const seen = new Set<LevelCell>(), all = new Set(mass); for (const m of mass) { if (seen.has(m)) continue; const l = [m]; seen.add(m); for (let i = 0; i < l.length; i++) for (const [x, y] of DIRS) { const n = s.at(l[i].col + x, l[i].row + y); if (n && all.has(n) && !seen.has(n)) { seen.add(n); l.push(n) } } if (!l.some((c) => c.house)) for (const c of l) c.kind = 'mass' }
  }
}
/** Rooms are open cells that hang together; places only one cell wide between walls are corridors. The open space above stairs counts as floor here: a landing round it is one room, not four strips. */
function findRooms(storeys: Storey[], cell: number): LevelRoom[] {
  const rooms: LevelRoom[] = []
  for (const s of storeys) {
    const open = (c: number, r: number) => isOpen(s.kind(c, r)) || s.kind(c, r) === 'hole', wide = (c: number, r: number) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([x, y]) => open(c + x, r + y) && open(c + x + 1, r + y) && open(c + x, r + y + 1) && open(c + x + 1, r + y + 1))
    const isWide = new Map<LevelCell, boolean>(), seen = new Set<LevelCell>(); for (const c of s.cells) if (open(c.col, c.row)) isWide.set(c, wide(c.col, c.row))
    // A single narrow cell between two rooms is a gap in the wall; it belongs to a room.
    for (const [c, w] of isWide) if (!w && DIRS.filter(([x, y]) => isWide.get(s.at(c.col + x, c.row + y)!)).length === 2 && !DIRS.some(([x, y]) => isWide.get(s.at(c.col + x, c.row + y)!) === false)) isWide.set(c, true)
    for (const [c, w] of isWide) {
      if (seen.has(c)) continue
      const all = [c]; seen.add(c); for (let i = 0; i < all.length; i++) for (const [x, y] of DIRS) { const n = s.at(all[i].col + x, all[i].row + y); if (n && !seen.has(n) && isWide.get(n) === w) { seen.add(n); all.push(n) } }
      const list = all.filter((x) => isOpen(x.kind)); if (!list.length) continue /* a shaft between walls: see below */; const room = new LevelRoom(rooms.length, s.n, 'room'); room.narrow = !w; for (const x of all) if (x.kind === 'hole') x.over = room; else x.room = room
      const cs = list.map((x) => x.col), rs = list.map((x) => x.row), nc = Math.max(...cs) - Math.min(...cs) + 1, nr = Math.max(...rs) - Math.min(...rs) + 1; if ((!w && list.length > 2) || (Math.min(nc, nr) <= 2 && Math.max(nc, nr) >= 6)) (room as any).kind = 'corridor'
      room.cells.push(...list); rooms.push(room); for (const x of list) { room.min.min(x.pos); room.max.max(x.pos) } room.min.x -= cell / 2; room.min.z -= cell / 2; room.max.x += cell / 2; room.max.z += cell / 2; room.center.copy(room.min).add(room.max).multiplyScalar(0.5); room.center.y = room.ground
      { const on = (x: number, y: number) => list.filter((c) => c.kind === 'track' && s.kind(c.col + x, c.row + y) === 'track').length, a = on(1, 0), b = on(0, 1); if (a || b || list.some((c) => c.kind === 'track')) room.way = a >= b ? 'x' : 'z' }
      // The centre of a bent room may lie in a wall: take the open cell nearest to it.
      let best = list[0]; for (const x of list) if (x.pos.distanceToSquared(room.center) < best.pos.distanceToSquared(room.center)) best = x; if (Math.hypot(best.pos.x - room.center.x, best.pos.z - room.center.z) > cell * 0.75) room.center.copy(best.pos)
    }
  }
  // Stairs that come up between two walls belong to the room they lead to.
  for (const s of storeys) for (const c of s.cells) if (c.kind === 'hole' && !c.over) { const [x, y] = DIRS[storeys[s.n - 1].at(c.col, c.row)!.dir]; let q: LevelCell | undefined = c; while (q?.kind === 'hole') q = s.at(q.col + x, q.row + y); c.over = q?.room }
  const join = (a?: LevelRoom, b?: LevelRoom) => { if (a && b && a !== b && !a.next.includes(b)) { a.next.push(b); b.next.push(a) } }
  for (const s of storeys) for (const c of s.cells) {
    if (c.room) for (const [x, y] of [DIRS[1], DIRS[2]]) join(c.room, s.at(c.col + x, c.row + y)?.room)
    if (c.kind === 'door' || c.kind === 'arch') { const [x, y] = DIRS[c.dir]; join(s.at(c.col + x, c.row + y)?.room, s.at(c.col - x, c.row - y)?.room) }
    if (c.kind === 'stairs' && s.n + 1 < storeys.length) { const [x, y] = DIRS[c.dir]; if (s.kind(c.col + x, c.row + y) !== 'stairs' || s.at(c.col + x, c.row + y)!.dir !== c.dir) join(c.room, storeys[s.n + 1].at(c.col + x, c.row + y)?.room) }
  }
  return rooms
}
