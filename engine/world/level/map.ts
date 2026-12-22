// Reads a map drawn with letters into cells, rooms and doorways. Nothing is drawn here.
import { Vector3 } from 'three'
import { fail, warn } from '../../core/errors'

/** 'hole' is the open space above stairs. */
export type CellKind = 'void' | 'wall' | 'floor' | 'door' | 'arch' | 'window' | 'pool' | 'stairs' | 'pillar' | 'hole'
/** One place of the map. */
export interface LevelCell {
  readonly col: number; readonly row: number; /** Storey, counted from 0. */ readonly floor: number
  /** The letter in the map. */ readonly ch: string; kind: CellKind
  /** Middle of the cell, on the floor. */ readonly pos: Vector3
  room?: LevelRoom
  /** For stairs the way up, for doors the way through: 0 to -Z (up in the map), 1 to +X, 2 to +Z, 3 to -X. */ dir: number
  /** @internal covered with the second floor */ other?: boolean
}
/** A room or a corridor. */
export class LevelRoom {
  readonly cells: LevelCell[] = []
  /** Rooms one can walk to from here. */ readonly next: LevelRoom[] = []
  /** Lowest and highest corner in metres. */ readonly min = new Vector3(Infinity, 0, Infinity); readonly max = new Vector3(-Infinity, 0, -Infinity); readonly center = new Vector3()
  /** What it is furnished as, such as 'library'. */ theme = ''
  constructor(readonly id: number, readonly floor: number, readonly kind: 'room' | 'corridor') {}
  /** Width and depth in metres. */ get size(): [number, number] { return [this.max.x - this.min.x, this.max.z - this.min.z] }
}
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
const BUILT_IN = '#.+=~^v<> o*_:%'
export const isWall = (k: CellKind) => k === 'wall' || k === 'window' || k === 'door' || k === 'arch'
export const isOpen = (k: CellKind) => k === 'floor' || k === 'pool' || k === 'stairs' || k === 'pillar'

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
  const lines = (s: string) => {
    const l = s.replace(/\t/g, '    ').replace(/\r/g, '').split('\n'); while (l.length && !l[0].trim()) l.shift(); while (l.length && !l[l.length - 1].trim()) l.pop()
    const cut = Math.min(...l.filter((x) => x.trim()).map((x) => x.length - x.trimStart().length)); return l.map((x) => x.slice(cut))
  }
  const storeys = typeof map === 'string' ? [lines(map)] : (map as any[]).some((x) => Array.isArray(x) || (typeof x === 'string' && x.includes('\n'))) ? (map as any[]).map((x) => typeof x === 'string' ? lines(x) : lines(x.join('\n'))) : [(map as string[]).slice()]
  for (const s of storeys) for (const [r, row] of s.entries()) if (typeof row !== 'string') fail(`${where}: row ${r} of the map is not text.`, "Give rows of letters: ['#####', '#...#', '#####'].")
  if (!storeys.length || !storeys.some((s) => s.some((r) => r.trim()))) fail(`${where} was given an empty map.`, "Draw it with letters: # wall, . floor, + door. Example: ['#####', '#...#', '##+##'].")
  const w = Math.max(...storeys.flatMap((s) => s.map((r) => r.length))), h = Math.max(...storeys.map((s) => s.length)); if (w > 200 || h > 200) fail(`${where}: the map is ${w} × ${h} cells, which is too large.`, 'Stay under 200 × 200, or build several levels in different scenes.')
  return storeys
}
export interface Read { storeys: Storey[]; rooms: LevelRoom[]; marks: LevelCell[]; cols: number; rows: number }
/** Turns rows of letters into cells. closed adds walls around open floor. */
export function readMap(storeys: string[][], o: { cell: number; rise: number; at: Vector3; known: (ch: string) => CellKind | undefined; closed: boolean; where?: string }): Read {
  const where = o.where ?? 'g.level()', rows = Math.max(...storeys.map((s) => s.length)), cols = Math.max(...storeys.flatMap((s) => s.map((r) => r.length))), marks: LevelCell[] = []
  const KIND: Record<string, CellKind> = { '#': 'wall', '%': 'wall', '.': 'floor', _: 'floor', '*': 'floor', '+': 'door', ':': 'arch', '=': 'window', '~': 'pool', '^': 'stairs', v: 'stairs', '<': 'stairs', '>': 'stairs', o: 'pillar', ' ': 'void' }
  const out = storeys.map((text, n) => new Storey(n, cols, rows, (c, r) => {
    const ch = r >= 0 && r < text.length && c >= 0 && c < text[r].length ? text[r][c] : ' ', own = o.known(ch), builtIn = BUILT_IN.includes(ch)
    if (!own && !builtIn) fail(`${where}: row ${r}, column ${c} of the map${storeys.length > 1 ? ` (storey ${n})` : ''} has "${ch}", which means nothing yet.`, `Say what stands there: legend: { ${/^[A-Za-z_$]/.test(ch) ? ch : `'${ch}'`}: (at) => g.prop('barrel', { pos: at }) }, a model name ('barrel'), or 'mark' to only find it with level.find('${ch}'). Built in: # wall, . floor, + door, : archway, = window, ~ water, ^ v < > stairs, o pillar, * light, _ second floor, space nothing.`)
    const cell: LevelCell = { col: c, row: r, floor: n, ch, kind: own ?? KIND[ch], pos: new Vector3(o.at.x + (c - (cols - 1) / 2) * o.cell, o.at.y + n * o.rise, o.at.z + (r - (rows - 1) / 2) * o.cell), dir: Math.max(0, '^>v<'.indexOf(ch)), other: ch === '_' }
    if (own) marks.push(cell); return cell
  }))
  // Stairs need open space above them, and floor where they end.
  for (const s of out) for (const c of s.cells) if (c.kind === 'stairs') {
    const up = out[s.n + 1], [x, y] = DIRS[c.dir]; if (!up) continue
    up.at(c.col, c.row)!.kind = 'hole'; const next = s.at(c.col + x, c.row + y)
    if (!(next?.kind === 'stairs' && next.dir === c.dir) && !isOpen(up.kind(c.col + x, c.row + y))) fail(`${where}: the stairs at column ${c.col}, row ${c.row} of storey ${s.n} lead up to column ${c.col + x}, row ${c.row + y} of storey ${s.n + 1}, where there is no floor.`, `Put a . there in the upper map, or turn the stairs: ^ goes up towards the top of the map, v towards the bottom, < and > to the sides.`)
  }
  if (o.closed) for (const s of out) for (const c of s.cells) if (c.kind === 'void') for (let k = 0; k < 9; k++) if (((k) => isOpen(k) || k === 'hole')(s.kind(c.col - 1 + k % 3, c.row - 1 + (k / 3 | 0)))) { c.kind = 'wall'; break }
  for (const s of out) for (const c of s.cells) {
    if (c.kind === 'door' || c.kind === 'arch' || c.kind === 'window') {
      const ew = s.wall(c.col - 1, c.row) && s.wall(c.col + 1, c.row), ns = s.wall(c.col, c.row - 1) && s.wall(c.col, c.row + 1), open = (d: number) => isOpen(s.kind(c.col + DIRS[d % 4][0], c.row + DIRS[d % 4][1]))
      c.dir = ew ? 0 : ns ? 1 : -1
      if (c.dir < 0) { c.dir = open(0) || open(2) ? 0 : 1; if (o.closed || c.kind !== 'window') { warn(`${where}: the ${c.kind} at column ${c.col}, row ${c.row} does not stand in a wall.`, 'Put # on both sides of it: #+# in a row, or one above the other.'); c.kind = 'floor' } }
      else if (c.kind === 'window') { if (o.closed && !open(c.dir) && !open(c.dir + 2)) c.kind = 'wall' }
      else if (!(open(c.dir) && open(c.dir + 2))) { const ends = [c.dir, c.dir + 2].filter((d) => open(d)).length; if (!ends || o.closed) { if (!ends) warn(`${where}: the door at column ${c.col}, row ${c.row} leads nowhere.`, 'A door needs open floor in front of it and behind it.') } }
    }
  }
  return { storeys: out, rooms: findRooms(out, o.cell), marks, cols, rows }
}
/** Rooms are open cells that hang together; places only one cell wide between walls are corridors. */
function findRooms(storeys: Storey[], cell: number): LevelRoom[] {
  const rooms: LevelRoom[] = []
  for (const s of storeys) {
    const open = (c: number, r: number) => isOpen(s.kind(c, r)), wide = (c: number, r: number) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([x, y]) => open(c + x, r + y) && open(c + x + 1, r + y) && open(c + x, r + y + 1) && open(c + x + 1, r + y + 1))
    const isWide = new Map<LevelCell, boolean>(); for (const c of s.cells) if (isOpen(c.kind)) isWide.set(c, wide(c.col, c.row))
    // A single narrow cell between two rooms is a gap in the wall; it belongs to a room.
    for (const [c, w] of isWide) if (!w && DIRS.filter(([x, y]) => isWide.get(s.at(c.col + x, c.row + y)!)).length === 2 && !DIRS.some(([x, y]) => isWide.get(s.at(c.col + x, c.row + y)!) === false)) isWide.set(c, true)
    for (const [c, w] of isWide) {
      if (c.room) continue
      const list = [c], room = new LevelRoom(rooms.length, s.n, 'room'); c.room = room
      for (let i = 0; i < list.length; i++) for (const [x, y] of DIRS) { const n = s.at(list[i].col + x, list[i].row + y); if (n && !n.room && isOpen(n.kind) && isWide.get(n) === w) { n.room = room; list.push(n) } }
      const cs = list.map((x) => x.col), rs = list.map((x) => x.row), nc = Math.max(...cs) - Math.min(...cs) + 1, nr = Math.max(...rs) - Math.min(...rs) + 1; if ((!w && list.length > 2) || (Math.min(nc, nr) <= 2 && Math.max(nc, nr) >= 6)) (room as any).kind = 'corridor'
      room.cells.push(...list); rooms.push(room); for (const x of list) { room.min.min(x.pos); room.max.max(x.pos) } room.min.x -= cell / 2; room.min.z -= cell / 2; room.max.x += cell / 2; room.max.z += cell / 2; room.center.copy(room.min).add(room.max).multiplyScalar(0.5); room.center.y = list[0].pos.y
      // The centre of a bent room may lie in a wall: take the open cell nearest to it.
      let best = list[0]; for (const x of list) if (x.pos.distanceToSquared(room.center) < best.pos.distanceToSquared(room.center)) best = x; if (Math.hypot(best.pos.x - room.center.x, best.pos.z - room.center.z) > cell * 0.75) room.center.copy(best.pos)
    }
  }
  const join = (a?: LevelRoom, b?: LevelRoom) => { if (a && b && a !== b && !a.next.includes(b)) { a.next.push(b); b.next.push(a) } }
  for (const s of storeys) for (const c of s.cells) {
    if (c.room) for (const [x, y] of [DIRS[1], DIRS[2]]) join(c.room, s.at(c.col + x, c.row + y)?.room)
    if (c.kind === 'door' || c.kind === 'arch') { const [x, y] = DIRS[c.dir]; join(s.at(c.col + x, c.row + y)?.room, s.at(c.col - x, c.row - y)?.room) }
    if (c.kind === 'stairs' && s.n + 1 < storeys.length) { const [x, y] = DIRS[c.dir]; if (s.kind(c.col + x, c.row + y) !== 'stairs' || s.at(c.col + x, c.row + y)!.dir !== c.dir) join(c.room, storeys[s.n + 1].at(c.col + x, c.row + y)?.room) }
  }
  return rooms
}
