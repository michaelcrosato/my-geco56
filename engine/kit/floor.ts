// Floors for games in which the ground goes: hexagons, squares or slices that warn, shake, fall and come back; that lean to the heavy side, turn, and hold feet well or badly.
// The rules stand on one exact flat shape without seams, whatever the pieces look like (floor/plan.ts cuts them, floor/look.ts draws them).
import type { Collider } from '@dimforge/rapier3d-compat'
import { Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed } from '../core/errors'
import { clamp, toVec, type Place, type Tint } from '../core/math'
import { Body } from '../physics/physics'
import type { Maker } from '../render/sculpt'
import { footingOf, forgetFooting, type Ground } from '../ai/footing'
import { cut, Slab, type FloorShape } from './floor/plan'
import { FloorLook, STYLES, type FloorStyle, type Mould } from './floor/look'
export type { FloorShape } from './floor/plan'
export type { FloorStyle, Mould } from './floor/look'

export interface FloorCrumbleOptions {
  /** Seconds a piece holds once somebody has set foot on it. Default 0.8, or never if every or wear is given. */
  after?: number
  /** Seconds in which feet wear a piece down, counted for somebody of ordinary weight: it cracks more and more, then falls. Heavy ones are quicker. */
  wear?: number
  /** Pieces also go by themselves, one every so many seconds, sooner and sooner. */
  every?: number
  /** Where those begin. Default 'edge'. */
  from?: 'edge' | 'middle' | 'anywhere'
  /** Seconds they turn red and shake first. Default 1.6. */
  warn?: number
  /** Seconds until a piece comes back. Default 0: it does not, before the next round of a match. */
  back?: number
  /** How many stay in the end when they go by themselves. Default a tenth, at least 3. */
  keep?: number
}
export interface FloorCellOptions {
  /** 1 is firm ground, 0.15 ice, 0.05 oil; above 1 it holds feet back: 1.5 mud, 2 glue. */
  grip?: number
  /** Another surface than the floor's. Default 'ice' where grip is low and 'glue' where it is high. */
  style?: FloorStyle
  color?: Tint
  /** Never goes. */
  stays?: boolean
}
export interface FloorOptions {
  /** 'hexagons', 'squares', 'slices' (a hub and rings, cut like a cake) or 'disc', which is one piece. Default 'hexagons'. */
  shape?: FloorShape
  /** Middle of its top. Default [0, 0, 0]. */
  at?: Place
  /** Metres from the middle to the edge. Default 9. */
  r?: number
  /** A rectangle instead: width and depth in metres. */
  size?: [number, number]
  /** Metres from the middle to where it begins, for rings. */
  hole?: number
  /** Metres across one piece. Default 1.6. */
  pieces?: number
  /** Drawn with letters, one for each square piece: [' ## ', '#ii#', ' ## ']. # is a piece, a space nothing, others stand in cells. */
  map?: string | string[]
  /** What the letters of the map are: { i: { grip: 0.1 } }. */
  cells?: Record<string, FloorCellOptions>
  /** Storeys below each other: whoever falls through one lands on the next. Default 1. */
  layers?: number
  /** Metres from one storey to the next. Default 5. */
  gap?: number
  /** Metres by which each lower storey reaches further out, to catch whoever goes over the edge. Default one piece. */
  wider?: number
  /** A storey that everybody has left clears away, so that it hides nobody below. Default true. */
  clears?: boolean
  /** Metres thick. Default 0.7. */
  h?: number
  /** Pieces go: under feet (true), worn down, or by themselves. */
  crumble?: boolean | FloorCrumbleOptions
  /** Leans towards the weight on it, this many radians at most, and carries people downhill. 0.2 is a lot. */
  lean?: number
  /** Turns, in radians per second, and takes everybody along. */
  spin?: number
  /** How firmly feet hold on it: 1 is firm ground, 0.15 ice, 2 glue. Default 1, and 0.2 for 'ice'. */
  grip?: number
  /** 'toy', 'wood', 'stone', 'metal', 'scifi', 'grass', 'ice' or 'glue'. Default 'toy'. */
  style?: FloorStyle
  /** Its colours, taken in turns. */
  colors?: Tint[]
  /** Pieces of your own look: draw one with the flat top at y = 0 and p.outline() round it: (m, p) => { m.paint('gold'); m.plate(p.outline(0.05), 0.4).turn(-1.57).at(0, -0.2) }. */
  model?: (m: Maker, p: Mould) => void
  tag?: string | string[]
}
/** One piece of a floor. */
export class FloorPiece {
  /** 'firm', 'shaking' (about to fall), 'gone' or 'coming' (back). */ state: 'firm' | 'shaking' | 'gone' | 'coming' = 'firm'
  /** Seconds until it falls, or until it is back. */ left = Infinity
  /** How worn it is, 0 to 1. */ wear = 0
  /** Your own values. */ readonly data: Record<string, any> = {}
  /** @internal */ back = 0; /** @internal its storey does not reach so far */ none = false
  constructor(readonly floor: Floor, /** Its number in floor.pieces. */ readonly i: number, /** Its middle, in metres from the middle of the floor. */ readonly x: number, readonly z: number, /** Its storey, 0 at the top. */ readonly layer: number, /** 0 in the middle, one more for each ring. */ readonly ring: number, /** Its letter in the map. */ readonly letter: string | undefined, readonly o: FloorCellOptions) {}
  /** The middle of its top in the world, now. */ get pos(): Vector3 { return this.floor._out(this.x, -this.layer * this.floor.gap, this.z) }
  /** Can one stand on it? */ get solid() { return this.state === 'firm' || this.state === 'shaking' }
  /** @internal The number of its place, the same in every storey. */ get place() { return this.i % (this.floor.pieces.length / this.floor.layers) }
}
export type FloorPick = FloorPiece | FloorPiece[] | Place | ((p: FloorPiece) => boolean)
const ROUND = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((k) => k * Math.PI / 6)
const UP = new Vector3(0, 1, 0), _v = new Vector3(), _n = new Vector3(), _q = new Quaternion(), _t = new Quaternion(), BACK = 0.5, HOLD = 0.8, /** Metres per second it carries people downhill for each radian it leans. */ DOWN = 8

/** A floor of pieces. */
export class Floor extends Entity implements Ground {
  /** All pieces, storey after storey, each from the middle outwards. */ readonly pieces: FloorPiece[] = []
  /** Metres from the middle to the edge. */ readonly r: number; /** The same for its lowest storey. */ readonly widest: number; readonly layers: number; /** Metres between storeys. */ readonly gap: number; /** Metres thick. */ readonly h: number
  /** How far it leans at most, in radians. */ lean: number; /** Radians per second it turns. Change it whenever you like: it gets there softly. */ spin: number
  /** false: nothing goes by itself or under feet. */ crumbling = true
  readonly crumble: FloorCrumbleOptions; private slab: Slab; private look?: FloorLook; private n: number; private changed: boolean[] = []; /** What each storey is for the physics. */ private flat: (Collider | undefined)[] = []; private turning: number; private angle = 0; private tilt = { x: 0, z: 0, u: 0, w: 0 }; private next = 0; private pause = 0; private empty: number[] = []; private grid = new Map<number, number[]>(); private cell: number; private outline: [number, number][][]; private load: any[] = []; private drag = { x: 0, z: 0 }
  constructor(g: Game, readonly o: FloorOptions) {
    const shape = o.shape ?? (o.map ? 'squares' : 'hexagons'), wide = o.pieces ?? 1.6, r = o.r ?? 9, layers = Math.round(o.layers ?? 1), style = o.style ?? 'toy', base = pickNamed(STYLES, style, 'style', 'g.floor'); pickNamed({ hexagons: 1, squares: 1, slices: 1, disc: 1 }, shape, 'shape', 'g.floor')
    if (!(wide > 0.3)) fail(`g.floor: pieces is ${o.pieces}.`, 'It is how wide one piece is, in metres: 1.6. For fewer pieces make them larger.'); if (!(r > wide * 0.5) || o.size && !(Math.min(...o.size) > 0.3)) fail(`g.floor: ${o.size ? `size is [${o.size}]` : `r is ${o.r}`}.`, 'Give metres: r: 9, or size: [16, 10].'); if ((o.hole ?? 0) >= r) fail(`g.floor: hole (${o.hole}) is not smaller than r (${r}).`, 'hole is where the floor begins, r where it ends: { r: 9, hole: 4 }.'); if (o.map && o.shape && shape !== 'squares') fail(`g.floor: a map is made of squares, not ${o.shape}.`, 'Leave shape out.'); if (!(layers >= 1 && layers <= 6)) fail(`g.floor: layers is ${o.layers}.`, 'Give 1 to 6 storeys.')
    super(g, { pos: o.at !== undefined ? toVec(o.at, new Vector3(), () => 0, 'g.floor at') : [0, 0, 0], tag: ['floor', ...(typeof o.tag === 'string' ? [o.tag] : o.tag ?? [])], name: 'floor' }, new Object3D())
    const more = layers > 1 && !o.map ? o.wider ?? wide : 0, plan = cut({ shape, r: r + more * (layers - 1), size: o.size && [o.size[0] + more * 2 * (layers - 1), o.size[1] + more * 2 * (layers - 1)], hole: o.hole ?? 0, wide, map: o.map }); plan.cuts.sort((a, b) => a.ring - b.ring || a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z || a.z - b.z || a.x - b.x)
    this.r = o.map || o.size && !more ? plan.r : o.size ? Math.hypot(...o.size) / 2 : r; this.widest = this.r + more * (layers - 1); this.layers = layers; this.gap = o.gap ?? 5; this.h = o.h ?? 0.7; this.lean = o.lean ?? 0; this.spin = this.turning = o.spin ?? 0; this.n = plan.cuts.length; this.outline = plan.cuts.map((c) => c.poly); this.cell = wide * 0.75
    const c = this.crumble = o.crumble === true ? { after: HOLD } : o.crumble ? { ...check(o.crumble, 'FloorCrumbleOptions', 'g.floor → crumble') } : {}; for (const k of ['wear', 'every'] as const) if (c[k] !== undefined && !(c[k]! > 0)) fail(`g.floor: crumble.${k} is ${c[k]}.`, `It is a time in seconds, above 0. A piece that goes at the first step: crumble: { after: 0 }. A floor that stays: leave crumble out.`); if (o.crumble && c.after === undefined && c.every === undefined && c.wear === undefined) c.after = HOLD; this.pause = c.every ?? 0; this.next = this.pause * 1.6; this.crumbling = !!o.crumble
    for (let l = 0; l < layers; l++) for (const [k, q] of plan.cuts.entries()) {
      const own = q.letter && q.letter !== '#' && q.letter !== '.' ? o.cells?.[q.letter] ?? fail(`g.floor: the map has "${q.letter}", which means nothing yet.`, `Say what it is: cells: { ${/^[A-Za-z_$]/.test(q.letter) ? q.letter : `'${q.letter}'`}: { grip: 0.1 } }. Built in: # or . is a piece, a space nothing.`) : {}
      if (own !== q && !l) check(own, 'FloorCellOptions', `g.floor → cells.${q.letter}`); const p = new FloorPiece(this, l * this.n + k, q.x, q.z, l, q.ring, q.letter, own), far = more * l, slack = wide * 0.4; if (more && (o.size ? Math.abs(q.x) > o.size[0] / 2 + far - slack || Math.abs(q.z) > o.size[1] / 2 + far - slack : Math.hypot(q.x, q.z) > r + far - slack * 0.9)) { p.none = true; p.state = 'gone' } this.pieces.push(p); if (own.style) pickNamed(STYLES, own.style, 'style', `g.floor → cells.${q.letter}`)
    }
    plan.cuts.forEach((q, k) => { const X = q.poly.map((p) => p[0]), Z = q.poly.map((p) => p[1]), s = this.cell; for (let i = Math.floor(Math.min(...X) / s); i <= Math.floor(Math.max(...X) / s); i++) for (let j = Math.floor(Math.min(...Z) / s); j <= Math.floor(Math.max(...Z) / s); j++) { const id = i * 4096 + j, list = this.grid.get(id); list ? list.push(k) : this.grid.set(id, [k]) } })
    const grip = o.grip ?? base.grip ?? 1, rough = this.pieces.some((p) => p.o.grip !== undefined); this.slab = new Slab(plan.cuts, this.h); this.body = new Body(g.physics, this, { body: 'kinematic', friction: 0.7 * Math.min(1, grip) }, []); this.changed = Array(layers).fill(true); this.shape()
    this.data.surface = base.sound; if (rough) this.data.grip = (x: number, z: number) => this.under(this._in(_v.set(x, this.pos.y, z)), 1e9)?.o.grip ?? grip; else if (grip !== 1) this.data.grip = grip
    this.look = new FloorLook(this, plan, style, o); this.update = (dt) => this.run(dt)
  }
  /** Makes anew what has changed: one shape for each storey. */
  private shape() {
    const { changed, flat, slab, n } = this, R = this.g.physics.R; for (let l = 0; l < this.layers; l++) if (changed[l]) { changed[l] = false; const f = slab.faces((k) => this.pieces[l * n + k].solid); flat[l] = this.body!._swap(flat[l], f.length ? R.ColliderDesc.trimesh(slab.points, f, R.TriMeshFlags.FIX_INTERNAL_EDGES).setTranslation(0, -l * this.gap, 0) : undefined) }
  }

  // ---- places ----
  /** @internal from the world into the floor's own metres */ _in(v: Vector3) { return v.sub(this.pos).applyQuaternion(_q.copy(this.quat).invert()) }
  /** @internal and back */ _out(x: number, y: number, z: number) { return new Vector3(x, y, z).applyQuaternion(this.quat).add(this.pos) }
  /** The piece at a place of its own, of the highest storey that is not above it. */
  private under(v: Vector3, reach = 0.7): FloorPiece | undefined {
    const l = this.grid.get(Math.floor(v.x / this.cell) * 4096 + Math.floor(v.z / this.cell)); if (!l) return; const layer = Math.max(0, Math.ceil((-v.y - reach) / this.gap - 1e-6)); if (layer >= this.layers) return
    for (const k of l) { const p = this.outline[k]; let odd = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > v.z !== p[j][1] > v.z && v.x < (p[j][0] - p[i][0]) * (v.z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd; if (odd) return this.pieces[layer * this.n + k] }
  }
  /** The piece at a place, whether it is still there or not; of several storeys the first one below. */
  at(place: Place): FloorPiece | undefined { const flat = Array.isArray(place) && place.length === 2; toVec(place, _v, () => this.pos.y, 'floor.at'); return this.under(this._in(_v), flat ? this.gap * 0.5 : 0.7) }
  /** Is there floor at a place, and will it still be there in so many seconds? */
  holds(place: Place, soon = 0) { const p = this.at(place); return !!p && this.stays(p, soon) }
  private stays(p: FloorPiece, soon: number) { return p.state === 'firm' || p.state === 'shaking' && p.left > soon }
  /** @internal There now, and not any more in so many seconds? Asked of the place where somebody is going to be then: until then the floor turns on. */
  goes(x: number, y: number, z: number, soon: number) { const v = this._in(_v.set(x, y, z)); if (this.turning) v.applyAxisAngle(UP, -this.turning * soon); const p = this.under(v); return p?.state === 'shaking' && p.left <= soon + 1e-6 }
  /** @internal */ firm(x: number, y: number, z: number, soon: number) { const p = this.under(this._in(_v.set(x, y, z))); return !!p && this.stays(p, soon) }
  /** Height of its lowest storey. */ get lowest() { return this.pos.y - (this.layers - 1) * this.gap }
  /** How many pieces are there. */ get count() { let n = 0; for (const p of this.pieces) if (p.solid) n++; return n }
  /** The middle of a piece near by that stays, rather one with many others round it. care: how much those count, 0 only the nearest. bad: places to keep out of. */
  refuge(place: Place, soon = 1.6, care = 1, bad?: (x: number, z: number) => boolean): Vector3 {
    toVec(place, _v, () => this.pos.y, 'floor.refuge'); this._in(_v); const { x, y, z } = _v, layer = Math.max(0, Math.min(this.layers - 1, Math.ceil((-y - 0.7) / this.gap))), there = (k: number) => this.stays(this.pieces[layer * this.n + k], soon), { next } = this.slab, list: { p: FloorPiece; cost: number }[] = []
    for (let k = 0; k < this.n; k++) { if (!there(k)) continue; const p = this.pieces[layer * this.n + k]; let room = 0; if (care) for (const q of next[k]) if (there(q)) { room++; for (const w of next[q]) if (w !== k && there(w)) room += 0.3 } list.push({ p, cost: Math.hypot(p.x - x, p.z - z) + care * (Math.max(0, 10 - room) * 0.3 + Math.hypot(p.x, p.z) * 0.08) }) }
    list.sort((a, b) => a.cost - b.cost || a.p.i - b.p.i); for (const { p } of list.slice(0, 8)) { const at = p.pos; if (!bad?.(at.x, at.z)) return at }
    // A disc is one piece, and an arm may turn in its very middle: then round about, the nearest first, rather outwards.
    const a0 = Math.atan2(x, z), Y = -layer * this.gap; for (const d of [1, 2, 3, 4.2, 5.6, 7.2]) for (const w of ROUND) { const s = Math.sin(a0 + w), c = Math.cos(a0 + w), on = (r: number) => { const p = this.under(_v.set(x + s * r, Y, z + c * r)); return !!p && this.stays(p, soon) }; if (!on(d) || !on(d + 0.8)) continue; const at = this._out(x + s * d, Y, z + c * d); if (!bad?.(at.x, at.z)) return at }
    return (list[0]?.p ?? this.pieces[layer * this.n]).pos
  }
  /** A place on a piece that stays for a while, a step or two away from any edge, on the storey where most people are: for what falls from the sky. */
  random(): Vector3 {
    const n = Array(this.layers).fill(0); for (const e of this.layers > 1 ? this.people() : []) { const k = this.storey(e.pos.y); if (k < this.layers) n[k]++ } const layer = n.indexOf(Math.max(...n))
    const l = this.pieces.filter((p) => p.layer === layer && this.stays(p, 3)), inner = l.filter((p) => { const next = this.slab.next[p.place]; return next.length > 2 && next.every((q) => this.stays(this.pieces[layer * this.n + q], 3)) }), of = inner.length ? inner : l.length ? l : this.pieces; return of[this.g.int(0, of.length - 1)].pos
  }

  // ---- what becomes of the pieces ----
  private picked(what: FloorPick, who: string): FloorPiece[] { if (typeof what === 'function') return this.pieces.filter(what); if (what instanceof FloorPiece) return [what]; if (Array.isArray(what) && (what.length === 0 || what[0] instanceof FloorPiece)) return what as FloorPiece[]; const p = this.at(what as Place); if (!p && what === undefined) fail(`floor.${who}() was not told which pieces.`, `Give a piece, a list, a place or a question: floor.${who}((p) => p.ring > 3).`); return p ? [p] : [] }
  /** Lets pieces go: they warn for a moment, then fall. floor.drop((p) => p.ring > 3, { warn: 2 }), floor.drop(hero), floor.drop(floor.pieces[7]). back: seconds until they come back. */
  drop(what: FloorPick, o: { warn?: number; back?: number } = {}) { for (const p of this.picked(what, 'drop')) this.warn(p, o.warn ?? this.crumble.warn ?? 1.6, o.back) }
  /** Something heavy comes down at a place: pieces within r crack, and those right under it go at once. power 1 breaks what it hits. */
  stamp(place: Place, r = 1.4, power = 1) {
    toVec(place, _v, () => this.pos.y, 'floor.stamp'); this._in(_v); const { x, y, z } = _v, layer = Math.max(0, Math.ceil((-y - 0.9) / this.gap)); for (const p of this.pieces) if (p.layer === layer && p.state === 'firm' && !p.o.stays) { const d = Math.hypot(p.x - x, p.z - z), k = power * (1.15 - 0.65 * d / Math.max(0.1, r)); if (d > r + this.cell * 0.35 || k <= 0) continue; this.wearDown(p, k, 0.35) }
  }
  /** Brings pieces back, all of them if none are named. */
  restore(what?: FloorPick) { for (const p of what === undefined ? this.pieces : this.picked(what, 'restore')) { if (p.none) continue; p.wear = 0; if (p.state === 'gone') { p.state = 'coming'; p.left = BACK } else if (p.state === 'shaking') { p.state = 'firm'; p.left = Infinity } } }
  /** Whole again at once, as at the start of a round. A match does that by itself. */
  mend() { for (const p of this.pieces) { if (p.none) continue; if (!p.solid) { this.changed[p.layer] = true; this.look?.came(p) } p.state = 'firm'; p.left = Infinity; p.wear = 0 } this.empty = []; this.pause = this.crumble.every ?? 0; this.next = this.pause * 1.6; this.level(); this.shape() }
  /** Is it leaning, or on its way back? */ private sloping = false
  /** Flat again at once. */
  private level() { const t = this.tilt, was = t.x || t.z; t.x = t.z = t.u = t.w = 0; this.drag.x = this.drag.z = 0; if (was) this.stand() }
  private warn(p: FloorPiece, seconds: number, back?: number) { if (p.state !== 'firm' || p.o.stays) return; p.state = 'shaking'; p.left = Math.max(0, seconds); p.back = back ?? this.crumble.back ?? 0; this.look?.warned(p); this.emit('crumble', p) }
  private wearDown(p: FloorPiece, by: number, warn: number) { const was = Math.floor(p.wear * 3); p.wear = Math.min(1, p.wear + by); if (p.wear >= 1) this.warn(p, warn); else if (Math.floor(p.wear * 3) > was) this.look?.cracked(p) }
  /** The next one that goes by itself. */
  private choose(): FloorPiece | undefined {
    const c = this.crumble, l = this.pieces.filter((p) => p.state === 'firm' && !p.o.stays), all = this.pieces.reduce((n, p) => n + (p.none ? 0 : 1), 0); if (l.length <= (c.keep ?? Math.max(3, Math.round(all * 0.1)))) return
    if (c.from === 'anywhere') return this.g.pick(l); const far = (p: FloorPiece) => Math.hypot(p.x, p.z) - p.layer * 1e3; l.sort((a, b) => c.from === 'middle' ? far(a) - far(b) || a.i - b.i : far(b) - far(a) || a.i - b.i); return l[this.g.int(0, Math.min(l.length, Math.max(4, Math.round(this.n / 9))) - 1)]
  }
  /** How it stands: turned, and leaning. */
  private stand() { const t = this.tilt; this.quat.setFromAxisAngle(UP, this.angle); if (t.x || t.z) this.quat.premultiply(_t.setFromUnitVectors(UP, _n.set(t.x, 1, t.z).normalize())); this._yaw = null }
  private run(dt: number) {
    const F = footingOf(this.g), live = F.live(), c = this.crumble, on = this.load; on.length = 0; for (const e of this.g.entities as any[]) if (e.alive && e.mover?.ground === this && e.mover.grounded && !e.parent /* whoever got in here stands no more */) on.push(e)
    if (this.turning !== this.spin) this.turning += clamp(this.spin - this.turning, -1.2 * dt, 1.2 * dt);
    // It may begin to lean in play, and stop: until it is level again people still slide.
    const t = this.tilt, leans = !!this.lean || Math.abs(t.x) + Math.abs(t.z) + Math.abs(t.u) + Math.abs(t.w) > 1e-3; if (leans !== this.sloping) { this.sloping = leans; this.data.belt = leans ? this.drag : undefined; if (!leans) this.level() } if (leans) this.tip(dt); if (this.turning || leans) { this.angle = (this.angle + this.turning * dt) % (Math.PI * 2); this.stand() }
    if (live && this.crumbling) {
      if (c.after !== undefined || c.wear) for (const e of on) { const p = this.under(this._in(_v.copy(e.pos))); if (!p || p.state !== 'firm') continue; if (c.after !== undefined) this.warn(p, c.after); else this.wearDown(p, dt / c.wear! * clamp(e.weight ?? 1, 0.4, 3), 0.6) }
      if (c.every && (this.next -= dt) <= 0) { this.next = this.pause; this.pause = Math.max(c.every * 0.22, this.pause * 0.94); const p = this.choose(); if (p) this.warn(p, c.warn ?? 1.6) }
    }
    if (live && this.layers > 1 && this.o.clears !== false) this.clear(dt)
    for (const p of this.pieces) if (p.state !== 'firm' && !p.none) {
      if (p.state === 'shaking' && !live) { p.state = 'firm'; p.left = Infinity; continue } // nobody is to vanish once a round is over
      p.left -= dt; if (p.state === 'shaking' && p.left <= 0) { p.state = 'gone'; p.left = p.back || Infinity; p.wear = 0; this.changed[p.layer] = true; this.look?.fell(p); this.emit('fall', p) }
      else if (p.state === 'gone' && p.left <= BACK) p.state = 'coming'
      else if (p.state === 'coming' && p.left <= 0 && !this.taken(p)) { p.state = 'firm'; p.left = Infinity; this.changed[p.layer] = true; this.emit('back', p) }
    } this.shape()
  }
  /** Everybody who plays. Whoever is carried is where the carrier is. */ private people() { return this.g.all('player').filter((e) => !e.parent) }
  /** Takes away the storeys above everybody's heads, a moment after the last one has left. */
  private clear(dt: number) {
    const people = this.people(), top = Math.min(...people.map((e) => this.storey(e.pos.y)), ...this.load.map((e) => this.storey(e.pos.y))); if (!people.length) return
    for (let l = 0; l < this.layers - 1; l++) {
      const was = this.empty[l] ?? 0; this.empty[l] = l < top ? was + dt : 0; if (was >= 0.5 || this.empty[l] < 0.5) continue
      for (let k = 0; k < this.n; k++) { const p = this.pieces[l * this.n + k]; if (p.none || !p.solid) continue; p.state = 'gone'; p.left = Infinity; p.wear = 0; this.changed[l] = true; this.look?.left(p) }
    }
  }
  /** The storey on which somebody at this height stands, or lands next. */
  private storey(y: number) { return Math.max(0, Math.ceil((this.pos.y - y - 0.7) / this.gap)) }
  /** Somebody is just where the piece wants to be. */
  private taken(p: FloorPiece) { const at = p.pos; for (const e of this.g.entities as any[]) if (e.alive && e.mover && e.pos.y < at.y - 0.05 && e.pos.y > at.y - this.h - (e.height ?? 1.5) && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < this.cell + (e.radius ?? 0.4)) return true; return false }
  /** Towards the weight on it, like a tray on a finger. What stands on it is drawn downhill. */
  private tip(dt: number) {
    const t = this.tilt; let x = 0, z = 0, w = 0; for (const e of this.load) { const k = clamp(e.weight ?? 1, 0.3, 4); x += (e.pos.x - this.pos.x) * k; z += (e.pos.z - this.pos.z) * k; w += k } const k = this.lean * 1.5 / (this.r * Math.max(1.2, w)); x *= k; z *= k; const l = Math.hypot(x, z); if (l > this.lean) { x *= this.lean / l; z *= this.lean / l }
    t.u += ((x - t.x) * 7 - t.u * 3.4) * dt; t.w += ((z - t.z) * 7 - t.w * 3.4) * dt; t.x += t.u * dt; t.z += t.w * dt; this.drag.x = t.x * DOWN; this.drag.z = t.z * DOWN
  }
  /** @internal */ _dispose() { this.look?.dispose(); this.look = undefined }
}
declare module '../game' {
  interface Game {
    /** A floor of pieces for arenas and party games. They warn, shake, fall and come back, it may lean to the heavy side, turn and be slippery: g.floor({ r: 9, crumble: true }). Ask it floor.holds(place, soon), tell it floor.drop(pieces), floor.stamp(place, r). In a match it is whole again for every round. */
    floor(o?: FloorOptions): Floor
  }
}
export const floorPlugin: Plugin = {
  name: 'floor', order: -5,
  install(g) { g.floor = (o = {}) => { if ((o as any)?.mat !== undefined) fail('g.floor has no mat: it is a floor of pieces that fall.', "Plain ground is g.plane({ size: 40, mat: 'grass_lawn' }) or a g.box. For pieces take style: 'wood' and colors: ['#d9a468']."); check(o, 'FloorOptions', 'g.floor'); return g._make(() => { const f = new Floor(g, o); footingOf(g).floors.push(f); return f }) } },
  sceneStart(g) { if (g.fx && !g.fx.names().includes('crumbs')) g.fx.define('crumbs', { about: 'Bits that break off the underside of a floor and fall. Give its colour', color: '#d8c4a4', layers: [{ mesh: 'rock', count: 5, size: 0.075, vary: 0.6, shape: 'disc', r: 0.45, go: 'out', spread: 1, speed: [0.2, 0.9], life: [0.7, 1.1] }, { sprite: 'puff', count: 4, shape: 'ring', r: 0.42, go: 'flat', spread: 0.6, speed: [0.3, 1], drag: 2.4, gravity: 1.5, life: [0.35, 0.7], size: [0.14, 0.6], alpha: [0.55, 0], wear: [0.1, 0.8] }] }) },
  tick(g, dt) { footingOf(g).tick(dt) },
  sceneEnd(g) { forgetFooting(g) },
}
