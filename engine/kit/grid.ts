// Boards: squares or hexagons to place, move, match, build and fight on, with any device.
import { BufferAttribute, BufferGeometry, Color, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, Object3D, Shape, ShapeGeometry, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail } from '../core/errors'
import type { Player } from '../input/input'
import { choosing, noteChooser } from './choose'
import { damp, toColor, toVec, yawOf, type Place, type Tint } from '../core/math'

export interface GridOptions {
  cols: number
  rows: number
  /** Metres across one cell. Default 1. */
  cell?: number
  /** Middle of the board. Default the origin. */
  at?: Place
  /** Hexagons instead of squares. */
  hex?: boolean
  /** Colour of the lines between cells, or false for none. */
  lines?: Tint | false
  /** Colour of a soft plate in every cell, so that one sees where things fit. Default: pale plates on a g.board, otherwise false. */
  tiles?: Tint | false
  /** Runs when a cell is chosen by click, tap, confirm button or key. */
  pick?: (cell: Cell, player: Player) => void
  /** Runs when the highlighted cell changes. */
  hover?: (cell: Cell | undefined, player: Player) => void
  /** Lets the player drag things from cell to cell; return false to send it back. */
  drop?: (piece: Entity, from: Cell, to: Cell, player: Player) => boolean | void
  /** Which cells can be highlighted. Default all. */
  can?: (cell: Cell) => boolean
  /** Colour of the highlight. With several players each has their own. */
  color?: Tint
  /** Action that chooses with a controller or keyboard. Default 'confirm'. */
  action?: string
}
/** One place on a board. Put your own values on data. */
export interface Cell { readonly c: number; readonly r: number; /** Middle, on the ground. */ readonly pos: Vector3; /** What stands on it. */ piece?: Entity; data: Record<string, any> }
const _v = new Vector3(), _m = new Matrix4()

export class Grid {
  readonly cells: Cell[] = []; readonly size: number; /** The highlighted cell, of whoever moved last. */ hovered?: Cell; /** Set false to ignore the player. */ enabled = true
  private marks = new Map<string, InstancedMesh>(); private origin = new Vector3(); private tile: BufferGeometry; private root = new Object3D(); private hands = new Map<Player, Hand>()
  constructor(readonly g: Game, readonly o: GridOptions) {
    const s = this.size = o.cell ?? 1, { cols, rows } = o; if (!(cols > 0 && rows > 0) || cols * rows > 40000) fail(`g.grid(): ${cols} × ${rows} is not a usable size.`, 'Use between 1 × 1 and 200 × 200 cells.')
    const mid = o.at ? toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z)) : new Vector3(0, g.groundAt(0, 0), 0), w = o.hex ? s * 1.5 / Math.sqrt(3) : s, h = s; this.origin.set(mid.x - (cols - 1) * w / 2, mid.y, mid.z - (rows - 1 + (o.hex && cols > 1 ? 0.5 : 0)) * h / 2)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.cells.push({ c, r, pos: new Vector3(this.origin.x + c * w, mid.y, this.origin.z + (r + (o.hex && c & 1 ? 0.5 : 0)) * h), data: {} })
    const sh = new Shape(), k = s * 0.5, R = o.hex ? s / Math.sqrt(3) : 0, inset = 0.94; if (o.hex) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * R * inset, y = Math.sin(a) * R * inset; i ? sh.lineTo(x, y) : sh.moveTo(x, y) } else { const e = k * inset, q = k * 0.16; sh.moveTo(-e + q, -e); sh.lineTo(e - q, -e); sh.quadraticCurveTo(e, -e, e, -e + q); sh.lineTo(e, e - q); sh.quadraticCurveTo(e, e, e - q, e); sh.lineTo(-e + q, e); sh.quadraticCurveTo(-e, e, -e, e - q); sh.lineTo(-e, -e + q); sh.quadraticCurveTo(-e, -e, -e + q, -e) }
    this.tile = new ShapeGeometry(sh, 6).rotateX(-Math.PI / 2)
    const plate = o.tiles ?? (g.boards?.length ? '#fff6d8' : false); if (plate !== false) this.mark('$tiles', this.cells, plate, 0.24)
    if (o.lines !== false) { const p: number[] = [], n = o.hex ? 6 : 4; for (const c of this.cells) for (let i = 0; i < n; i++) { if (!o.hex && i > 1 && (i === 2 ? c.r < rows - 1 : c.c > 0)) continue; const f = (j: number) => { const a = o.hex ? j / 6 * Math.PI * 2 : (j + 0.5) / 4 * Math.PI * 2, q = o.hex ? R : s * Math.SQRT1_2; return [c.pos.x + Math.cos(a) * q, c.pos.y + 0.015, c.pos.z + Math.sin(a) * q] }; p.push(...f(i), ...f(i + 1)) } const lg = new BufferGeometry(); lg.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); this.root.add(new LineSegments(lg, new LineBasicMaterial({ color: toColor(o.lines ?? '#000000'), transparent: true, opacity: 0.16 }))) }
    for (const a of [o.action ?? 'confirm', 'cancel']) if (g.inputs.index.has(a) && g.inputs.usesPointer) g.inputs.button(a, { show: false })
    g.scene.add(this.root); g.update((dt) => { if (!g.demo) for (const p of g.players) if (!p.bot) this.tick(p, dt) }); g.frame((dt) => { for (const h of this.hands.values()) { h.cursor.visible = !!h.at && this.enabled && !g.over; if (!h.at) continue; const t = h.at.pos, q = h.cursor.position; if (q.distanceTo(t) > this.size * 4) q.copy(t); q.x = damp(q.x, t.x, 26, dt); q.z = damp(q.z, t.z, 26, dt); q.y = t.y + 0.035 } })
  }
  /** The cell in a column and row, both counted from 0. Undefined outside. */
  at(c: number, r: number): Cell | undefined { return c >= 0 && r >= 0 && c < this.o.cols && r < this.o.rows ? this.cells[r * this.o.cols + c] : undefined }
  /** The cell a place lies in. */
  under(p: Place): Cell | undefined { toVec(p, _v); const s = this.size; if (!this.o.hex) return this.at(Math.round((_v.x - this.origin.x) / s), Math.round((_v.z - this.origin.z) / s)); const w = s * 1.5 / Math.sqrt(3), c0 = Math.round((_v.x - this.origin.x) / w); let best: Cell | undefined, bd = s * s * 0.36; for (let c = c0 - 1; c <= c0 + 1; c++) { const r0 = Math.round((_v.z - this.origin.z) / s - (c & 1 ? 0.5 : 0)); for (let r = r0 - 1; r <= r0 + 1; r++) { const k = this.at(c, r); if (!k) continue; const d = (k.pos.x - _v.x) ** 2 + (k.pos.z - _v.z) ** 2; if (d < bd) { bd = d; best = k } } } return best }
  /** The cell a piece stands on. */
  of(e: Entity): Cell | undefined { return e.data.$cell }
  /** Puts a piece on a cell at once. */
  put(e: Entity, cell: Cell | undefined) { if (!cell) fail('grid.put() was given no cell.', 'That column and row is outside the board; check grid.at(c, r) first.'); const was = this.of(e); if (was?.piece === e) was.piece = undefined; cell!.piece = e; e.data.$cell = cell; e.pos.copy(cell!.pos); e._snap(); return e }
  /** Takes a piece off the board (the entity stays). */
  lift(e: Entity) { const c = this.of(e); if (c?.piece === e) c.piece = undefined; e.data.$cell = undefined }
  /** Moves a piece to a cell, or along a list of cells. hop is how high it jumps between them. Await it. */
  async move(e: Entity, to: Cell | Cell[], o: { seconds?: number; hop?: number; turn?: boolean } = {}) {
    const way = Array.isArray(to) ? to : [to]; if (!way.length) return; this.lift(e); const end = way[way.length - 1]; end.piece = e; e.data.$cell = end
    for (const c of way) { const a = e.pos.clone(), dx = c.pos.x - a.x, dz = c.pos.z - a.z; if (o.turn !== false && Math.hypot(dx, dz) > 0.01) e.yaw = yawOf(dx, dz); const t = { k: 0 }, hop = o.hop ?? 0; await this.g.tween(t, { k: 1 }, o.seconds ?? 0.22, { ease: hop ? 'linear' : 'inOut', step: (k) => { e.pos.lerpVectors(a, c.pos, k); e.pos.y += Math.sin(k * Math.PI) * hop } }) }
  }
  /** Cells beside this one. diagonals adds the corners (squares only). */
  beside(cell: Cell, diagonals = false): Cell[] { const { c, r } = cell, odd = c & 1, d = this.o.hex ? [[0, -1], [0, 1], [-1, odd ? 0 : -1], [1, odd ? 0 : -1], [-1, odd ? 1 : 0], [1, odd ? 1 : 0]] : diagonals ? [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] : [[0, -1], [1, 0], [0, 1], [-1, 0]]; return d.map(([x, y]) => this.at(c + x, r + y)).filter(Boolean) as Cell[] }
  /** Steps between two cells, ignoring what is in the way. */
  dist(a: Cell, b: Cell) { if (!this.o.hex) return Math.abs(a.c - b.c) + Math.abs(a.r - b.r); const q = (k: Cell) => [k.c, k.r - (k.c - (k.c & 1)) / 2], [x, y] = q(a), [u, v] = q(b); return (Math.abs(x - u) + Math.abs(y - v) + Math.abs(x + y - u - v)) / 2 }
  /** Everywhere a piece could get to within some steps. can() says which cells may be entered; cost() what a step costs (default 1). */
  reach(from: Cell, steps: number, can: (c: Cell) => boolean = (c) => !c.piece, cost: (c: Cell) => number = () => 1): Map<Cell, number> { const seen = new Map([[from, 0]]), open = [from]; while (open.length) { open.sort((a, b) => seen.get(a)! - seen.get(b)!); const k = open.shift()!; for (const n of this.beside(k)) { const d = seen.get(k)! + cost(n); if (d > steps || !can(n) || (seen.get(n) ?? Infinity) <= d) continue; seen.set(n, d); open.push(n) } } seen.delete(from); return seen }
  /** The shortest way between two cells without the first, or null. */
  path(from: Cell, to: Cell, can: (c: Cell) => boolean = (c) => !c.piece, cost: (c: Cell) => number = () => 1): Cell[] | null { const back = new Map<Cell, Cell>(), g = new Map([[from, 0]]), open = [from]; while (open.length) { let bi = 0, bf = Infinity; open.forEach((k, i) => { const f = g.get(k)! + this.dist(k, to); if (f < bf) { bf = f; bi = i } }); const k = open.splice(bi, 1)[0]; if (k === to) { const way = [to]; let x = to; while (back.has(x) && back.get(x) !== from) way.unshift(x = back.get(x)!); return way } for (const n of this.beside(k)) { if (n !== to && !can(n)) continue; const d = g.get(k)! + cost(n); if (d < (g.get(n) ?? Infinity)) { g.set(n, d); back.set(n, k); open.push(n) } } } return null }
  /** Runs of three or more neighbours in rows and columns for which same() is true. For matching games. */
  runs(same: (a: Cell, b: Cell) => boolean, min = 3): Cell[][] { const out: Cell[][] = []; for (const [dc, dr] of [[1, 0], [0, 1]]) for (const k of this.cells) { const p = this.at(k.c - dc, k.r - dr); if (p && same(p, k)) continue; const run = [k]; let n = this.at(k.c + dc, k.r + dr); while (n && same(run[run.length - 1], n)) { run.push(n); n = this.at(n.c + dc, n.r + dr) } if (run.length >= min) out.push(run) } return out }
  /** Colours cells under a name; mark(name, []) clears them. */
  mark(name: string, cells: Iterable<Cell>, color: Tint = '#4aa8ff', opacity = 0.45) { const old = this.marks.get(name); if (old) { this.root.remove(old); old.dispose() } this.marks.delete(name); const l = [...cells]; if (!l.length) return; const m = new InstancedMesh(this.tile, new MeshBasicMaterial({ color: toColor(color, new Color()), transparent: true, opacity, depthWrite: false }), l.length); l.forEach((c, i) => m.setMatrixAt(i, _m.makeTranslation(c.pos.x, c.pos.y + 0.025, c.pos.z))); m.frustumCulled = false; m.renderOrder = 3; this.root.add(m); this.marks.set(name, m) }
  private hand(p: Player): Hand { let h = this.hands.get(p); if (!h) { const many = this.g.players.filter((x) => !x.bot).length > 1, cursor = new Mesh(this.tile, new MeshBasicMaterial({ color: toColor(many ? p.color : this.o.color ?? '#ffffff'), transparent: true, opacity: many ? 0.6 : 0.42, depthWrite: false })); cursor.visible = false; cursor.renderOrder = 4; this.root.add(cursor); this.hands.set(p, h = { cursor, stick: 0, keys: false }) } return h }
  private over(p: Player, h: Hand, k?: Cell) { if (k && this.o.can && !this.o.can(k)) k = undefined; if (k === h.at) return; h.at = this.hovered = k; this.o.hover?.(k, p); if (k && p.local) this.g.sfx?.('ui_move', { volume: 0.15 }) }
  private choose(p: Player, k: Cell) { if (p.local) this.g.sfx?.('ui_ok', { volume: 0.5 }); noteChooser(p); this.o.pick?.(k, p) }
  private tick(who: Player, dt: number) {
    const h = this.hand(who); if (!this.enabled || choosing(who)) return; const i = who.input, p = i.pointer
    if (p.active && (p.pressed || Math.abs(p.dragX) + Math.abs(p.dragY) > 0.002 || !h.keys)) { h.keys = false; this.over(who, h, this.under(p.ground)) }
    if (this.o.drop) { if (p.pressed && h.at?.piece) { h.drag = { e: h.at.piece, from: h.at }; this.g.sfx?.('pickup', { volume: 0.4 }) } if (h.drag) { const d = h.drag; if (p.down) { d.e.pos.set(p.ground.x, d.from.pos.y + 0.45, p.ground.z) } else { h.drag = undefined; const to = this.under(p.ground); if (to && to !== d.from && this.o.drop(d.e, d.from, to, who) !== false) { if (d.e.alive && this.of(d.e) === d.from) this.put(d.e, to) } else if (d.e.alive) { this.put(d.e, d.from); if (to === d.from) this.choose(who, d.from) } return } } }
    if (!h.drag && p.active && p.tap && !h.keys) { if (h.at) this.choose(who, h.at) }
    const m = i.move, l = Math.hypot(m.x, m.y); h.stick -= dt
    if (l > 0.5 && h.stick <= 0) { h.keys = true; const { x, z } = i.dir, cur = h.at ?? this.at(this.o.cols >> 1, this.o.rows >> 1)!; let best: Cell | undefined, bs = 0.3; for (const n of this.beside(cur, true)) { const dx = n.pos.x - cur.pos.x, dz = n.pos.z - cur.pos.z, s = (dx * x + dz * z) / Math.hypot(dx, dz); if (s > bs && (!this.o.can || this.o.can(n))) { bs = s; best = n } } this.over(who, h, h.at ? best ?? h.at : cur); h.stick = h.stick < -0.2 ? 0.28 : 0.13 } else if (l < 0.3) h.stick = 0
    const act = this.o.action ?? 'confirm'; if (this.g.inputs.index.has(act) && i.pressed(act) && h.at) this.choose(who, h.at)
  }
}
/** What one player does on a board. */
interface Hand { cursor: Mesh; at?: Cell; stick: number; keys: boolean; drag?: { e: Entity; from: Cell } }
declare module '../game' { interface Game { /** A board of squares or hexagons for tactics, puzzles, farms and city builders. */ grid(o: GridOptions): Grid } }
export const gridPlugin: Plugin = { name: 'grid', order: 4, install(g) { g.grid = (o) => new Grid(g, check(o, 'GridOptions', 'g.grid')) } }
