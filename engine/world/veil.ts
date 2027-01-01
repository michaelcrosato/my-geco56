// Regions of the land: g.veil('ash') lays ash, snow, frost, fire's black, drought, rot, green or night on whatever stands there, and takes it away again. It comes and goes as a front, may grow by itself, and the rules know at every
// place how much of it there is: the same numbers that are drawn. cells.ts has the numbers, looks.ts what each look does, wgsl.ts how it is painted, shown.ts what the card is told, front.ts what flies and is heard at its edge.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed, warn } from '../core/errors'
import { clamp, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS, PICTURES } from '../gpu/globals'
import { BEAT, Cells, ROUND, shut, SIDE, type Bounds, type Counted, type Stroke } from './veil/cells'
import { LOOKS, type Look, type VeilLook } from './veil/looks'
import { Shown } from './veil/shown'
import { Ice } from './veil/ice'
import { Front } from './veil/front'
import type { Lamp } from '../render/renderer'
import type { Surface } from './ground'
import type { Level } from './level/level'
import type { LevelRoom } from './level/map'
import { patches } from './bake'
import { keepsOf } from '../kit/keep'

export type { VeilLook }
export interface VeilOptions {
  /** What it looks like: 'ash', 'snow', 'frost', 'burnt', 'dry', 'corrupt', 'grown' or 'night'. Without one it is what the colours below make of it. */
  look?: VeilLook
  /** Spreads by itself from where it is, so many metres in a second: 0.2 creeps, 2 is a grass fire. Below 0 it draws back. It closes behind whoever clears it. Change it at any time: ash.grows = 0. */
  grows?: number
  /** Ground it does not grow over, as g.surfaceAt names it: ['water', 'path', 'stone']. The walls of a level always stop it. Default for 'burnt' all that does not burn: water, rock, stone, metal, sand, gravel, paths, snow and ice, so a paved square is a fire-break; nothing for the others. */
  stops?: Surface[]
  /** Seconds after which it is gone by itself where nothing renews it, as scorched ground heals. With grows it passes over the land as a ring, and the land comes back behind it: g.veil('burnt', { grows: 2, lasts: 14 }). Default: it stays. */
  lasts?: number
  /** Health that it takes in a second. A fire sets those alight whom its flames catch, and they burn on for a moment: they can leap over it, a roll or water puts them out. Every other look takes it from whoever stands in it. Default 0: rules of your own ask .front(hero) and .at(hero). */
  hurts?: number
  /** Regions that go where this one comes, and do not grow on over it: g.veil('burnt', { grows: 2, clears: [rot, snow] }) is a fire that eats rot and melts snow, g.veil({ tint: '#2c4a44', light: 0.6, clears: [fire] }) wet ground that stops one. Default: none; regions lie on each other, the youngest on top. */
  clears?: Veil[]
  /** Whom it hurts, by tag: 'player'. Default: everybody who has health. */
  by?: string
  /** Only between these heights, [from, to], as on one storey of a house. Default: everywhere above and below a place, but for cellars deep under a house (level under): what is spread in one first lies in there alone, and everything else keeps out of them. */
  between?: [number, number]
  /** Colour that everything there leans to. */
  tint?: Tint
  /** Colour of what lies on top of things: ash, petals, dust. */
  cover?: Tint
  /** Colour of the light at its edge while that moves. */
  glow?: Tint
  /** How much of their own colours things keep: 0 grey, 1 all, above 1 richer. */
  saturation?: number
  /** How bright things are there: 1 as before, 0.5 half. */
  light?: number
  /** Share of the leaves that stay on trees and bushes, 0 to 1. */
  leaves?: number
  /** How high grass stands there: 0 none, 1 as before, 1.3 higher. */
  grass?: number
  /** How dark it is there, for eyes and for g.lit: 0 as before, 1 night. Lamps shine as ever. */
  dark?: number
  /** How firmly feet hold on hard floors there: 1 as ever, 0.2 ice. Default 0.3 for 'frost', as the ice of a lake, else 1. */
  grip?: number
  /** Lakes and streams under it turn to ice that carries, until it goes. Default: 'frost' does that. */
  freezes?: boolean
}
export interface VeilStrokeOptions {
  /** Metres from the middle to the edge. Default 8. */
  r?: number
  /** Width and depth of a rectangle instead. */
  size?: [number, number]
  /** Turns the rectangle, in radians. */
  rot?: number
  /** Metres across, along a list of places. Default 3. */
  width?: number
  /** Seconds until it has got that far: it runs as fast all the way, and is there when they are over. Default: some ten metres in a second; 0 at once. */
  seconds?: number
  /** How much there will be of it, 0 to 1. Default 1. */
  amount?: number
  /** Another colour for the light of this edge, or false for none. */
  edge?: Tint | false
}
export interface VeilFillOptions {
  /** Seconds until all of it is there. Default 0, at once. */
  seconds?: number
  /** How much there will be of it, 0 to 1: at a half it lies in patches. Default 1. */
  amount?: number
}
/** Something with walls around it, as a room of a level. */
interface Roomy { min: { x: number; z: number }; max: { x: number; z: number } }

/** All that a ground may be called. */ const GROUNDS: Record<Surface, 1> = { grass: 1, rock: 1, sand: 1, snow: 1, path: 1, water: 1, mud: 1, dirt: 1, leaves: 1, gravel: 1, ice: 1, stone: 1, wood: 1, metal: 1, carpet: 1 }
/** Seconds until what was cleared is white again in a heavy fall of snow. */ const FILLS = 45, /** Metres in a second by which an edge runs, if nobody says how long it takes. */ PACE = 10
const _v = new Vector3(), _p = new Vector3(), ALL: readonly [number, number] = [-1e6, 1e6], levels = (g: Game) => ((g as any)._levels?.() ?? []) as Level[]
/** An edge on its way: await it, or stop it where it is. Around somebody it goes along until it is stopped or they are gone. */
export class VeilStroke implements PromiseLike<void> {
  /** Has it got as far as it was asked to? */ done = false; /** @internal How far it had got the last time. */ _was = -1e9; /** @internal */ _k = 0; /** How far its edge runs until all of it is there. */ private readonly to: number; /** @internal Metres around its middle that it can reach. */ readonly _wide: number
  /** @internal n: the how manieth thing it is that its veil was told. */ constructor(readonly veil: Veil, /** @internal */ readonly o: Stroke, /** @internal */ readonly ticks: number, readonly on: Entity | undefined, /** @internal */ readonly _n: number) {
    const { half, line, r, soft, torn } = o, far = half ? Math.sqrt(half[0] ** 2 + half[1] ** 2) : line ? long(line) + r : r; this.to = half || line ? far + soft / 2 + torn : r; this._wide = far + soft + torn
  }
  /** It stops where it is. What it has done stays. */
  stop() { const l = this.veil._strokes, i = l.indexOf(this); if (i >= 0) l.splice(i, 1); this.done = true }
  then<A = void, B = never>(ok?: ((v: void) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) { return this.veil.g.until(() => this.done || this.on && this._k >= 1).then(() => ok ? ok() : undefined as any, bad) as Promise<A | B> }
  /** @internal One step further. False if there was nothing to do. */
  _go(c: Cells): boolean {
    const { o, on } = this; if (on) { if (!on.alive) { this.stop(); return false } const p = on.place; if (this._k >= 1 && (c.now + on.id) % BEAT && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < c.cell * c.cell / 4) return false /* it is there, and what grows back does so in every sixth step */ }
    this._k = this.ticks > 0 ? Math.min(1, this._k + 1 / this.ticks) : 1; const went = this._lay(c); if (this._k >= 1 && !on) this.stop(); return went
  }
  /** @internal Lays it as far as it has got: around somebody all of it, wherever they are now. */
  _lay(c: Cells): boolean {
    const { o, on } = this; if (on) { const p = on.place; if (!this.veil._spans(p.y)) return false /* down in a cellar, or up on another storey */; o.x = p.x; o.z = p.z; this._was = -1e9 }
    // Evenly, but for the first quarter of a second, in which it comes up out of nothing.
    o.reach = this._k >= 1 ? 1e6 : this.to * this._k - o.soft / 2 * (1 - Math.min(1, this._k * Math.max(1, this.ticks / 15))); c.press(o, this._was, this.veil._under(this)); this._was = o.reach; return true
  }
  /** @internal Do both want something else where they may meet? */ _against(x: VeilStroke) { const { o } = this, q = x.o; return q.on !== o.on && (q.x - o.x) ** 2 + (q.z - o.z) ** 2 < (x._wide + this._wide) ** 2 }
}
const long = (l: readonly number[]) => { let s = 0; for (let i = 2; i < l.length; i += 2) s += Math.sqrt((l[i] - l[i - 2]) ** 2 + (l[i + 1] - l[i - 1]) ** 2); return s }
/** All of the land, on its way. n: the how manieth thing it is that its veil was told; later: what has been said since. */ interface Flood { on: boolean; amount: number; ticks: number; k: number; n: number; later: Bounds }
/** Lists that are filled anew each time. */ const UNDER: Bounds[] = [], WENT: VeilStroke[] = []

export class Veil {
  /** What it looks like, by the name it was made with. */ readonly look?: VeilLook; readonly alive: boolean = true; /** Health that it takes in a second, see the option. Change it at any time. */ hurts: number; private readonly by?: string; private readonly clears: readonly Veil[]; /** Those that take it away where they come. */ private readonly eaters: Veil[] = []; /** Its place among what is kept. */ private readonly kept: () => void
  /** @internal */ readonly _o: Look; /** @internal The ice on the water under it, if it freezes any. */ readonly _ice?: Ice; /** @internal */ _strokes: VeilStroke[] = []; private flood?: Flood; /** How many things it was told. */ private told = 0; /** Something new is on its way: it has to hear what is held. */ private anew = false; private made?: Cells; private shown?: Shown; private speed: number; private readonly stops: ReadonlySet<string>; private readonly lasts: number
  /** Between which heights it lies, given or found out. */ private between = ALL; private readonly said: boolean; /** In a level under another one, on the land with all its houses, or everywhere. Nobody has said as long as there is none. */ private home?: Level | 'above' | 'all'; private deep?: number
  /** @internal */ constructor(readonly g: Game, o: VeilOptions) {
    const base: Look = o.look ? pickNamed(LOOKS, o.look, 'look', 'g.veil') : { ...LOOKS.dry, kind: 'plain', surface: undefined, cover: ['#ffffff', 0], dye: ['#ffffff', 0], sat: 1, light: 1, grass: ['#ffffff', 0], tall: 1, thick: 1, leaf: ['#ffffff', 0], leaves: 1 }, l = this._o = structuredClone(base), hex = (t: Tint) => `#${toColor(t).getHexString()}`; this.look = o.look
    if (o.tint !== undefined) { l.dye = [hex(o.tint), Math.max(0.6, base.dye[1])]; if (!o.look) { l.grass = [hex(o.tint), 0.7]; l.leaf = [hex(o.tint), 0.7] } } if (o.cover !== undefined) { l.cover = [hex(o.cover), base.cover[1] || 0.92]; if (o.look !== 'frost') l.grass = [hex(o.cover), Math.max(0.6, l.grass[1])]; if (!o.look) l.leaf = [hex(o.cover), 0.8] } if (o.glow !== undefined) l.edge = [hex(o.glow), base.edge[1] || 4]
    if (o.saturation !== undefined) l.sat = o.saturation; if (o.light !== undefined) l.light = o.light; if (o.leaves !== undefined) l.leaves = clamp(o.leaves); if (o.grass !== undefined) { l.tall = Math.max(0, o.grass); l.thick = o.grass > 1 ? 2 : Math.min(1, 0.4 + o.grass * 0.6) } if (o.dark !== undefined) { l.dark = clamp(o.dark); l.who = Math.max(l.who, l.dark) } if (o.grip !== undefined) l.grip = o.grip; if (o.freezes !== undefined) l.freezes = o.freezes; if (l.freezes) this._ice = new Ice(this)
    this.speed = o.grows ?? 0; this.lasts = o.lasts ?? 0; this.hurts = o.hurts ?? 0; this.by = o.by; this.clears = o.clears ?? []; for (const v of this.clears) if (!(v instanceof Veil)) fail('g.veil(): clears takes other regions.', "Example: const rot = g.veil('corrupt'), fire = g.veil('burnt', { grows: 2, clears: [rot] })."); else v.eaters.push(this); this.kept = keepsOf(g).put(`veil ${o.look ?? 'own'}`, { get: () => this.note(), set: (was) => { if (was) this.lay(was) }, again: (was) => { if (was) this.lay(was); else this.clear() } /* what has spread meanwhile might leave them no way out */ }); if (o.lasts !== undefined && !(o.lasts > 0)) fail(`g.veil(): lasts is ${o.lasts}.`, 'Give the seconds until a place has got rid of it, or leave it out: then it stays.'); for (const s of o.stops ?? []) pickNamed(GROUNDS, s, 'ground', "g.veil({ stops: ['…'] })", 'What a place is made of says g.surfaceAt(x, z).'); this.stops = new Set(o.stops ?? (o.look === 'burnt' ? ['water', 'rock', 'stone', 'metal', 'path', 'sand', 'gravel', 'snow', 'ice'] : [])); this.said = !!o.between; if (o.between) this.between = [o.between[0] - 0.3, o.between[1]]
  }
  /** @internal Its numbers. They are laid out when they are first needed, for the land may be made after it. */
  get _cells(): Cells {
    if (this.made) return this.made; const { g } = this, { x, z, wide, cell } = extent(g), n = Math.max(1, Math.ceil(wide / (cell * SIDE))), c = this.made = new Cells(cell, n, x - n * cell * SIDE / 2, z - n * cell * SIDE / 2, g._veils.indexOf(this) * 5 + 1), { stops } = this; c.passes = this.lasts > 0; if (this.clears.length) c.eats = (k, q) => { for (const v of this.clears) if (v !== this && v.alive) v._loses(k, q) }
    if (stops.size) c.may = (x, z) => stops.has(this.ground(x, z)) ? 0 : 1
    c.walls = (x0, z0, x1, z1) => {
      const near: { l: Level; y: number }[] = []; for (const l of levels(g)) { const { x, z } = l.origin, w = l.size.w / 2, d = l.size.d / 2, y = this.storey(l); if (y !== undefined && x0 < x + w && x1 > x - w && z0 < z + d && z1 > z - d) near.push({ l, y: y + 0.5 }) } if (!near.length) return undefined
      return (ax, az, bx, bz) => { for (const { l, y } of near) for (let i = 1; i < 4; i++) { if (l.walled([ax + (bx - ax) * i / 4, y, az + (bz - az) * i / 4])) return true; if (ax === bx && az === bz) break } return false }
    }; return c
  }
  /** What the ground is made of on which it lies at a place: the floor of a room, or the land. */
  private ground(x: number, z: number): string {
    const { home, g } = this; for (const l of typeof home === 'object' ? [home] : levels(g)) { if (Math.abs(x - l.origin.x) > l.size.w / 2 || Math.abs(z - l.origin.z) > l.size.d / 2) continue; const y = this.storey(l); if (y === undefined) continue; const at: Place = [x, y + 0.5, z]; if (l.inside(at)) return l.under(at)?.kind === 'pool' ? 'water' : l.style.ground } return g._under(x, z)
  }
  /** The floor of the lowest storey of a level on which it can lie. */
  private storey(l: Level): number | undefined { for (let f = 0; f < l.size.floors; f++) { const y = l.origin.y + f * l.shell.rise; if (this._spans(y)) return y } return undefined }
  /** @internal How high it lies at a place: on the ground, on ice, or on the floor of a room. */
  _floor(x: number, z: number): number { const { g } = this, y = g.terrainHeight?.(x, z); if (y !== undefined && this._spans(y)) return Math.max(y, g._iced?.(x, z) ?? -Infinity); for (const l of levels(g)) if (Math.abs(x - l.origin.x) < l.size.w / 2 && Math.abs(z - l.origin.z) < l.size.d / 2) { const q = this.storey(l); if (q !== undefined) return q } return y ?? 0 }
  /** A cellar has the same places on the map as the house over it: which of them is meant? The first that it is told of decides. */
  private sorts(home?: Level | 'above' | 'all', where = '') {
    if (this.said) return; const at = this.home ??= home; if (home && where && at !== 'all' && at !== home) warn(home === 'above' ? `${where}(): this veil lies in a cellar, and that place above it, so nothing is seen there.` : `${where}(): this veil lies on the land, and that place in a cellar, so nothing is seen there.`, 'Make one for each: const below = g.veil(…), and tell that one of the cellar first.'); if (typeof at === 'object') { this.between = [at.origin.y - 3, at.origin.y + at.size.h + 1]; return } if (at !== 'above') return
    let low = -1e6; for (const l of levels(this.g)) if (l.o.under) low = Math.max(low, l.origin.y + l.size.h + 1); if (low > -1e6 && this.g.land) low = Math.min(low, this.deep ??= lowest(this.g) - 2) /* a valley may lie lower than a cellar on a hill */; if (low !== this.between[0]) this.between = [low, 1e6]
  }
  /** Metres in a second by which it spreads by itself; below 0 it draws back. */
  get grows() { return this.speed } set grows(v: number) { if (!Number.isFinite(v)) fail(`The growth of a veil was set to ${v}.`, 'Give metres in a second: ash.grows = 0.3. Below 0 it draws back, 0 stops it.'); if (v === this.speed) return; this.speed = v; if (this.made) this.made.stir() }

  // ---- coming and going ----
  /** Lays it on all of the land: ash.fill(), or slowly: snow.fill({ seconds: 20, amount: 0.6 }). */
  fill(o: VeilFillOptions = {}): this { return this.all(true, o, 'fill') }
  /** Takes it away around a place, with an edge that runs outwards: ash.clear([0, 40], { r: 20, seconds: 4, edge: '#ff8a2a' }). Around somebody it goes along with them, until .stop(). Without a place it goes everywhere: ash.clear({ seconds: 8 }). */
  clear(o?: VeilFillOptions): this; clear(at: Place | Entity | Roomy | Place[], o?: VeilStrokeOptions): VeilStroke
  clear(at?: VeilFillOptions | Place | Entity | Roomy | Place[], o?: VeilStrokeOptions): VeilStroke | this { return !at && !o || at && Object.getPrototypeOf(at) === Object.prototype && !('x' in at) && !('min' in at) ? this.all(false, at as VeilFillOptions ?? {}, 'clear') : this.stroke(false, at as Place, o, 'clear') }
  /** Lays it around a place, with an edge that runs outwards: ash.spread([0, 40], { r: 12 }). Around somebody it goes along with them, until .stop(). A room of a level, or a list of places with a width, will do as well. */
  spread(at: Place | Entity | Roomy | Place[], o?: VeilStrokeOptions): VeilStroke { return this.stroke(true, at, o, 'spread') }
  private all(on: boolean, o: VeilFillOptions, name: string): this {
    this.lives(name); check(o, 'VeilFillOptions', `veil.${name}`); if (on) this.sorts(this.g.land ? 'above' : 'all'); const c = this._cells, amount = clamp(o.amount ?? 1); for (const s of [...this._strokes]) if (!s.on) s.stop() /* what somebody holds clear stays so */
    if (o.seconds) { this.flood = { on, amount, ticks: Math.max(1, Math.round(o.seconds * 60)), k: 0, n: ++this.told, later: new Map() }; this.anew = true } else { this.flood = undefined; c.now = this.g.clock.tick; c.flood(on, amount, 1); if (on && amount >= 1) for (const t of c.tiles) if (t) t.hot = 0; this.held(c) } return this
  }
  /** What goes along with somebody has the last word: it says once more what it holds. */
  private held(c: Cells) { for (const s of this._strokes) if (s.on) s._lay(c) }
  /** @internal What else is on its way, was told before this one, and wants something else where both of them come: this one writes into its list. Whatever goes along with somebody comes after all that does not. */
  _under(s: VeilStroke): readonly Bounds[] {
    const { flood: f } = this; UNDER.length = 0; if (f && f.on !== s.o.on && (s.on || f.n < s._n)) UNDER.push(f.later); for (const x of this._strokes) if (!x.on && (s.on || x._n < s._n) && x._against(s)) UNDER.push(x.o.later ??= new Map()); return UNDER
  }
  private stroke(on: boolean, at: Place | Entity | Roomy | Place[], o: VeilStrokeOptions = {}, name: string): VeilStroke {
    this.lives(name); check(o, 'VeilStrokeOptions', `veil.${name}`); const c = this._cells, who = at instanceof Entity ? at : undefined, room = !who && typeof (at as Roomy)?.min === 'object' /* a vector has a method of that name */ ? at as Roomy : undefined, many = Array.isArray(at) && at.length > 0 && typeof at[0] !== 'number' ? at as Place[] : undefined, where = `veil.${name}`
    if (at === undefined || at === null) fail(`${where}() was not told where.`, `Example: ash.${name}([0, 40], { r: 12 }).`); let line: number[] | undefined, half: [number, number] | undefined
    if (many) { line = many.flatMap((p) => { toVec(p, _v, undefined, where); return [_v.x, _v.z] }); if (line.length < 4) fail(`${where}() was given a list of one place.`, `A list is a line with a width: ash.${name}([[0, 0], [20, 10]], { width: 4 }). One place stands alone: ash.${name}([0, 0], { r: 6 }).`); _v.set(line[0], _v.y, line[1]) } else if (room) { half = [(room.max.x - room.min.x) / 2 + 0.8, (room.max.z - room.min.z) / 2 + 0.8]; _v.set((room.min.x + room.max.x) / 2, 0, (room.min.z + room.max.z) / 2) } else toVec(at as Place, _v, undefined, where)
    if (o.size) half = [o.size[0] / 2, o.size[1] / 2]; const high = _v.y, r = line ? (o.width ?? 3) / 2 : o.r ?? (half ? Math.min(1.5, Math.min(...half) * 0.4) : 8); if (!(r > 0)) fail(`${where}(): r is ${r}.`, 'Give the metres from the middle to the edge: { r: 12 }.'); const big = half ? Math.sqrt(half[0] ** 2 + half[1] ** 2) : line ? long(line) : r, wide = half ? Math.min(...half) : r
    const seconds = o.seconds ?? clamp(big / PACE, 0.5, 6), s = Math.sin(o.rot ?? 0), co = Math.cos(o.rot ?? 0), stroke: Stroke = { on, x: _v.x, z: _v.z, r, half, c: Math.round(co * 1e6) / 1e6, s: Math.round(s * 1e6) / 1e6, line, amount: clamp(o.amount ?? 1), soft: clamp(wide * 0.45, c.cell * 1.6, 5), torn: room ? 0 : Math.min(wide * 0.2, 6 + wide * 0.1), reach: 0, brief: on && this.lasts > 0 }, all = levels(this.g), home = room && all.find((l) => l.rooms.includes(room as LevelRoom)), y = home ? home.origin.y + ((room as LevelRoom).cells?.[0]?.floor ?? 0) * home.shell.rise + 0.5 : 0
    if (on && home && this.falls && spared(this.g, stroke.x, stroke.z, y)) if (this.told) warn(`${where}(): that room has a roof, and this ${this.look} lies on the land: none of it gets in there.`, `Make one for rooms: const drift = g.veil('${this.look}'), and tell that one of the room first.`); else this.blown = true
    if (on) this.sorts(all.find((l) => l.o.under && (room ? l === home : high > l.origin.y - 3 && high < l.origin.y + l.size.h)) ?? (this.g.land ? 'above' : 'all'), where); if (home) { stroke.soft = Math.max(1, c.cell * 1.6); stroke.r = 0.3; stroke.only = (x, z) => { const at = home.roomAt([x, y, z]); return at ? at === room : home.walled([x, y, z]) } }
    if (o.edge !== undefined) { const l = this._o, hue: [string, number] = o.edge === false ? ['#000000', 0] : [`#${toColor(o.edge).getHexString()}`, 3]; if (on) l.edge = hue; else l.gone = hue }
    const x = new VeilStroke(this, stroke, Math.round(seconds * 60), who, ++this.told); this._strokes.push(x); this.anew = true; if (on && this.speed > 0 && this.stops.size && !line && !half && [0, 1, 2, 3, 4].every((i) => c.may!(stroke.x + (i ? Math.sin(i * 1.571) * r : 0), stroke.z + (i ? Math.cos(i * 1.571) * r : 0)) === 0)) warn(`${where}(): this ${this.look === 'burnt' ? 'fire' : 'veil'} was laid on ${this.ground(stroke.x, stroke.z)}, over which it does not grow: it stays where it is.`, `Lay it on ground that lets it through, or have it grow over everything: g.veil('${this.look ?? 'ash'}', { grows: ${this.speed}, stops: [] }).`); if (!seconds) { c.now = this.g.clock.tick; if (!who) this.held(c); x._go(c) } return x
  }
  private lives(name: string) { if (!this.alive) fail(`veil.${name}() was called on one that has been removed.`, 'Make another: g.veil(\'ash\').') }

  // ---- questions ----
  /** How much of it lies at a place, 0 to 1, as it is seen there: ash.at(hero) > 0.5, or ash.at(x, z). */
  at(p: Place | Entity | number, z?: number): number { if (typeof p === 'number') return this._at(p, z ?? 0); const { x, y, z: q } = toVec(p, _p, undefined, 'veil.at'); return this._at(x, q, Array.isArray(p) && p.length < 3 ? undefined : y) }
  /** @internal The same, at a height if one is given: there is none on other storeys, and what has fallen from the sky lies neither under a roof nor on warm earth. */
  _at(x: number, z: number, y?: number): number { if (y !== undefined && !this._spans(y)) return 0; const a = this._cells.at(x, z); return a > 0 && this.falls && spared(this.g, x, z, y) ? 0 : a }
  /** Does it come from the sky? Not if the first that it was told of is a room under a roof: then it lies in there, blown in or older than the house. */ private get falls() { return !!this.g.land && this._o.kind === 'powder' && !this.blown } private blown = false
  /** @internal Is it there at that height? */ _spans(y: number) { return y >= this.between[0] && y <= this.between[1] }
  /** How much of its moving edge is at a place just now, 0 to 1: the flames of a fire, and not the char that they leave: if (fire.front(hero) > 0.3) …. It stays there for a second or two after it has come. */
  front(p: Place | Entity): number { const { x, y, z } = toVec(p, _p, undefined, 'veil.front'); return Array.isArray(p) && p.length < 3 || this._spans(y) ? this._cells.edge(x, z, this.burns) : 0 }
  /** Steps for which its edge stands at a place: the slower it runs the longer, so that it is some metre and a half deep. */ private get burns() { return this.speed > 0 ? Math.round(clamp(84 / this.speed, 72, 210)) : 96 }
  /** The share of the land that it covers, 0 to 1, or of the floors where there is no land; of a circle: ash.share(village, 30); or of a room: rot.share(level.roomAt(hero)!). */
  share(at?: Place | Entity | Roomy, r = 10): number {
    const c = this._cells, { home: h, g } = this, all = levels(g), room = typeof (at as Roomy | undefined)?.min === 'object' && !(at instanceof Entity) ? at as Roomy : undefined
    if (room) { const l = all.find((l) => l.rooms.includes(room as LevelRoom)), y = l ? l.origin.y + ((room as LevelRoom).cells?.[0]?.floor ?? 0) * l.shell.rise + 0.5 : 0; return c.share(room.min.x, room.min.z, room.max.x, room.max.z, l && ((a, b) => l.roomAt([a, y, b]) === room)) }
    const floors = typeof h === 'object' ? [h] : g.land ? [] : all; if (at === undefined && floors.length) { let sum = 0, n = 0; for (const l of floors) { const { origin: o, size: s } = l, m = s.w * s.d; sum += m * c.share(o.x - s.w / 2, o.z - s.d / 2, o.x + s.w / 2, o.z + s.d / 2, (a, b) => l.inside([a, o.y + 0.5, b]), this.counted(l)); n += m } return sum / n }
    if (at === undefined) { const l = this.g.land, half = l ? l.size / 2 : c.n * c.side / 2, x = c.x0 + c.n * c.side / 2, z = c.z0 + c.n * c.side / 2, key = c.turn; if (this.sum?.turn !== key || this.g.clock.tick - this.sum.at > 600) this.sum = { turn: key, at: this.g.clock.tick, is: c.share(x - half, z - half, x + half, z + half, l && !l.soil.wide ? (a, b) => l.inside(a, b) : undefined, this.counted(l)) }; return this.sum.is }
    const p = toVec(at as Place, _v, undefined, 'veil.share'), { x, z } = p; return c.share(x - r, z - r, x + r, z + r, (a, b) => (a - x) ** 2 + (b - z) ** 2 <= r * r)
  }
  private sum?: { turn: number; at: number; is: number }; /** Which places of a land or a level count, and how much lay in each of its squares when somebody asked last. */ private readonly counts = new WeakMap<object, Counted>(); private counted(of: object | undefined) { const k = of ?? this; let m = this.counts.get(k); if (!m) this.counts.set(k, m = new Map()); return m }
  /** Takes all of it away for good, over some seconds. */
  remove(seconds = 0) { for (const s of [...this._strokes]) s.stop(); if (seconds > 0) { this.all(false, { seconds }, 'clear'); this.going = true; return } (this as { alive: boolean }).alive = false; this.shown?.end(); this.kept(); this._drop(); const l = this.g._veils, i = l.indexOf(this); if (i >= 0) l.splice(i, 1) }
  private going = false

  // ---- inside ----
  /** @internal Another region has come to a place and takes it away there, also from what is still on its way. */
  _loses(k: number, q: number) { this._cells.lose(k, q, this.g.clock.tick); if (this.flood?.on) shut(this.flood.later, k, q); for (const s of this._strokes) if (!s.on && s.o.on) shut(s.o.later ??= new Map(), k, q) }
  /** What a checkpoint keeps of it, in plain values. Edges that are on their way have got there: whoever lights a fire keeps what it will thaw. */
  private note() {
    const { flood: f, home: h, g } = this, way = this._strokes.filter((s) => !s.on); let c = this.made; if (c && way.length) { c = c.copy(); for (const s of way) c.press({ ...s.o, reach: 1e6 }, s._was) }
    return { land: c ? [c.n, c.cell] : null, much: c?.write() ?? null, rim: c?.rim ?? 0, grows: this.speed, hurts: this.hurts, blown: this.blown, white: this.white, home: typeof h === 'object' ? levels(g).indexOf(h) : h ?? null, flood: f ? [+f.on, f.amount, f.ticks, f.k] : null }
  }
  /** Puts it back as it was kept, and forgets what is on its way; what somebody holds goes on. */
  private lay(was: ReturnType<Veil['note']>) {
    const { land, much, home: h, flood: f } = was; if (!this.alive) return; this.speed = was.grows; this.hurts = was.hurts; this.blown = was.blown; this.white = was.white ?? -1 /* kept before that was */; this.back = this.white >= 0; if (!much && !f && !this.made) return; const c = this._cells; if (land && (land[0] !== c.n || land[1] !== c.cell) /* another land by now */) return; for (const s of [...this._strokes]) if (!s.on) s.stop(); this.home = typeof h === 'number' ? levels(this.g)[h] : (h as 'above' | 'all' | null) ?? undefined; this.sorts()
    this.flood = undefined; c.now = this.g.clock.tick; if (much) c.read(much); else c.flood(false, 1, 1); c.rim = was.rim; this.anew = true; if (!f) return
    // Where it is less by now than the flood has laid, or more than it has left, somebody had seen to that.
    const [on, amount, ticks, k] = f, later: Bounds = new Map(), to = on ? amount * k : 1 - amount * k, two = (a: number) => on ? [0, a < to - 0.03 ? a : 1] : [a > to + 0.03 ? a : 0, 1]
    c.tiles.forEach((t, i) => { if (t ? t.a.some((a) => Math.abs(a - to) > 0.03) : Math.abs(c.even[i] - to) > 0.03) later.set(i, new Float32Array(t ? Array.from(t.a).flatMap(two) : two(c.even[i]))) }); this.flood = { on: !!on, amount, ticks, k, n: ++this.told, later }
  }
  /** @internal */ _tick() {
    const { g, speed, lasts, flood: f } = this; if (!this.made && !f && !this._strokes.length && !(this.look === 'snow' && this.g.sky.now.white > 0)) return; const c = this._cells, { tick } = g.clock; c.now = tick; if (this.home === 'above' && (tick < 3 || tick % 60 === 0)) this.sorts()
    if (this.anew) { this.anew = false; this.held(c) } if (f) { f.k = Math.min(1, f.k + 1 / f.ticks); c.flood(f.on, f.amount, f.k, f.later); if (f.k >= 1) { this.flood = undefined; if (this.going) { this.remove(); return } if (speed && f.later.size) c.stir() } }
    if (this.look === 'snow') this.weather(c); if (lasts) c.fade(BEAT / 60 / lasts); for (const s of [...this._strokes]) if (!s.on) s._go(c); this.holds(c); if (speed && !this.flood /* all of the land gets it, or loses it: nothing runs ahead */) { if (speed < 0 || !(this.white > 0) /* while the sky lays it on all of the land every square would count as its edge, and nobody could tell what it creeps */) c.grow(speed); for (const v of this.eaters) if (v.alive && v.made) c.yields(v.made) } if (this.hurts && tick % 15 === 0) this.harms(tick % 30 === 0); if (tick % 120 === 0) { c.cool(1440, !this.flood && !this._strokes.length); if (speed < 0 && !c.growing && !c.many && c.even[0] > 0 && c.even.every((v) => v === c.even[0])) warn(`A veil of ${this.look ?? 'your own'} has to draw back (grows: ${speed}), but it lies everywhere alike: there is no edge for it to draw back from.`, 'Clear a place first: ash.clear([0, 0], { r: 4 }). Or let all of it go: ash.clear({ seconds: 20 }).') }
  }
  /** Whom it catches: those who stand on it, or as high in its flames as one leaps over. half: half a second has gone by. */
  private harms(half: boolean) {
    const { g, hurts, by, look } = this, fire = this._o.kind === 'char'; for (const e of by ? g.all(by) as Entity[] : g.entities) {
      if (!e.alive || !(e.hp > 0) || e.hp === Infinity || e.parent) continue; const { x, y, z } = e.pos; if (fire ? !(this.front(e) > 0.25) : !half || !(this._at(x, z, y) > 0.5)) continue
      if (y - this._floor(x, z) > 0.9 /* asked last, and only of those it has reached: a land of kilometres works out a piece of itself for the answer */) continue; if (fire) e.afflict('burn', { seconds: 1.2, damage: hurts }); else e.hurt(hurts / 2, { kind: look ?? 'region', soft: true })
    }
  }
  /** What goes along with somebody comes last. Where two of them want something else at one place the younger one has it: so it lays it once more whenever the other has. */
  private holds(c: Cells) { WENT.length = 0; for (const s of [...this._strokes]) if (s.on && (s._go(c) || s.on && s.on.alive && WENT.some((x) => x._against(s)) && s._lay(c))) WENT.push(s) }
  /** What the weather has laid on the land, as it is: a veil of snow stands for it, so that one can clear a yard. What falls fills up again what was cleared, and in the thaw all of it goes. */
  private weather(c: Cells) {
    const { white, snow } = this.g.sky.now; if (this.back) { this.back = false; const was = this.white; if (was > 0 || !white) { if (white > was) c.lift(was - 0.02, white); this.white = white /* the sky begins anew with its scene: what was kept is no thaw, and what was cleared stays clear */ } else this.white = -1 }
    if (white !== this.white) { if (white < this.white) c.flood(false, 1 - white, 1); else if (this.white < 0) c.flood(true, white, 1); this.white = white } if (white > 0 && this.g.clock.tick % BEAT === 0) c.rise(BEAT / 60 * (this.white < 1 ? 0.2 : Math.max(0.1, snow)* snow / FILLS), white)
  }
  private white = -1; /** It was put back as it was kept, and has not met the sky of this scene yet. */ private back = false
  /** @internal Tells the card what has changed; i: which of all it is. */
  _show(i: number) { const { g } = this; if (this._o.thick > 1) g.land?.greens(); this.shown ??= new Shown(g.render.gpu.book, this._cells); this.shown.write(i, this._o, this.between, this.falls, this.burns / 60) }
  /** @internal What flies and is heard at its edge. */ _frame(dt: number) { if (!this.flies) { this.flies = new Front(this.g, this._o, (x, z) => this._floor(x, z)); this.flies.ready() } if (this.made && !this.g.paused) this.flies.frame(this.made, dt, this.burns) } private flies?: Front
  /** @internal */ _drop() { this._ice?.clear(); this.shown = undefined; this.flies?.end(); this.flies = undefined }
}
/** The part of the world that a veil has numbers for, and how close they lie. */
function extent(g: Game): { x: number; z: number; wide: number; cell: number } {
  const land = g.land, board = g.boards?.[0], all = levels(g)
  if (land) return { x: 0, z: 0, wide: land.size + 80, cell: land.size <= 420 ? 0.5 : 1 }
  if (board) { const w = Math.max(...board.size); return { x: 0, z: 0, wide: w * 1.6, cell: Math.max(0.1, w / 160) } }
  if (all.length) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const l of all) { const r = Math.sqrt(l.size.w ** 2 + l.size.d ** 2) / 2 + 12, x = l.origin.x, z = l.origin.z; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r) } return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, wide: Math.max(x1 - x0, z1 - z0), cell: 0.5 } }
  return { x: 0, z: 0, wide: 512, cell: 0.5 }
}
/** The lowest place of a land, roughly. */
function lowest(g: Game): number { const { soil, size } = g.land!; let y = Infinity; for (let i = 0; i < 1024; i++) { const a = ((i & 31) / 31 - 0.5) * size, b = ((i >> 5) / 31 - 0.5) * size; y = Math.min(y, soil.wide ? soil.rough(a, b, 4) : g.terrainHeight!(a, b)) } return y }

declare module '../game' {
  interface Game {
    /**
     * A region of ash, snow, frost, burnt, dry, corrupt, grown or night on the land, on every ground and on all that stands there: const ash = g.veil('ash'); ash.fill(); ash.clear([0, 40], { r: 20, edge: '#ff8a2a' }).
     * It comes and goes as a front, may grow by itself ({ grows: 0.3 }), and rules ask it: ash.at(hero) > 0.5.
     */
    veil(look?: VeilLook | VeilOptions, o?: VeilOptions): Veil
    /** @internal All of them, the oldest first. */ _veils: Veil[]
    /** @internal What the ground is made of, without any veil on it. */ _under(x: number, z: number): string
    /** @internal What lies on it: ice, snow that has fallen, a veil. */ _lies?(x: number, z: number, y?: number): string | undefined
    /** @internal What kills plants there: a region that burns, or one of frost. */ _harms?(x: number, z: number, y?: number): 'fire' | 'frost' | undefined
    /** @internal Is that earth warm, so that no snow stays on it? */ _warm?(x: number, z: number): boolean
    /** @internal The height of the ice on water that is frozen there. */ _iced?(x: number, z: number): number | undefined
    /** @internal How firmly feet hold on what lies there, if not as ever. */ _slips?(x: number, z: number, y: number): number | undefined
  }
}
/** Does snow not get there, or not stay: is there a roof over it, or is the earth warm? */
const spared = (g: Game, x: number, z: number, y = g.terrainHeight?.(x, z) ?? 0) => isFinite((g as any).roofAt?.(_v.set(x, y + 0.5, z)) ?? Infinity) || !!g._warm?.(x, z)
/** Lamps go out where it has burnt, and burn again when that has healed: those of levels, and all that one sees hanging or standing there. What is only light, without a lamp to it, stays, and so does what somebody carries. */
const snuffed = new WeakSet<object>(), /** Games in which there is, or was a moment ago, a fire. */ dimmed = new WeakSet<Game>()
function snuffs(g: Game) {
  const fires = g._veils.filter((v) => v._o.kind === 'char'); if (!fires.length && !dimmed.has(g)) return; if (fires.length) dimmed.add(g); else dimmed.delete(g); const burnt = (p: { x: number; y: number; z: number }) => fires.some((v) => v._at(p.x, p.z, p.y) > 0.5 && p.y - v._floor(p.x, p.z) < 9)
  for (const l of levels(g)) for (const q of l.lamps) { const out = burnt(q.pos); if (out ? q.on : snuffed.has(q)) { q.on = !out; if (out) snuffed.add(q); else snuffed.delete(q) } }
  for (const l of g.render.lamps) if (l.glow && !l._looks && !l.on) l._out = burnt(l.pos)
  for (const e of g.entities as (Entity & { lamp?: Lamp })[]) if (e.lamp && !e.parent) e.lamp._out = burnt(e.pos)
}
/** So many at once are drawn. */ const MOST = 7, /** Grounds on which frost is slippery: grass and earth hold feet all the same. */ HARD = /stone|rock|path|ice|wood|metal|tile|glass|concrete/
export const veilPlugin: Plugin = {
  name: 'veil', order: -2 /* grass asks the card for it when it is drawn */,
  install(g) {
    const all: Veil[] = g._veils = []; let by: Veil | undefined; g._iced = (x, z) => { for (const v of all) { const y = v._ice?.at(x, z); if (y !== undefined) { by = v; return y } } return undefined }
    // What lies uppermost at a place that one walks on.
    const upon = (x: number, z: number, y?: number): Veil | 'ice' | 'snow' | undefined => {
      const top = g._iced!(x, z); if (top !== undefined && (y === undefined || Math.abs(y - top) < 0.6)) return by!._o.surface ? by : 'ice' /* snow lies on it */; const { white } = g.sky.now; let fallen = white > 0.55 && !all.some((v) => v.look === 'snow')
      for (let i = all.length; i--;) { const v = all[i], l = v._o; if ((l.surface || fallen && l.melts) && v._at(x, z, y) > 0.5) { if (l.surface) return v; fallen = false } } return fallen && !spared(g, x, z, y) ? 'snow' : undefined
    }
    g._lies = (x, z, y) => { const u = upon(x, z, y); return u instanceof Veil ? u._o.surface : u }; g._soil = (x, z, y) => { const u = upon(x, z, y); return u instanceof Veil ? u._o.soil : u }
    g._harms = (x, z, y) => { for (const v of all) { const { kind } = v._o; if ((kind === 'char' || kind === 'crystal') && v._at(x, z, y) > 0.5) return kind === 'char' ? 'fire' : 'frost' } return undefined }
    g._slips = (x, z, y) => { if (!all.length) return undefined; if (g._iced!(x, z) !== undefined) return by!._o.surface ? undefined : 0.3; for (let i = all.length; i--;) { const v = all[i], k = v._o.grip; if (k !== undefined && k !== 1 && v._at(x, z, y) > 0.5 && (v._o.kind !== 'crystal' || HARD.test(g._under(x, z)))) return k } return undefined }
    g.veil = (look, more) => {
      const o = typeof look === 'string' ? { ...more, look } : { ...look, ...more }; check(o, 'VeilOptions', 'g.veil'); if (g._veils.length >= MOST) fail(`g.veil(): there are ${MOST} already.`, 'One veil may lie in any number of places: const ash = g.veil(\'ash\'), then ash.spread(…) again and again. Take away what is over with veil.remove().')
      const v = new Veil(g, o); g._veils.push(v); g.render.gpu.wants.veil = true /* before the first picture, so that all shaders know of it */; g.prints.stamps.ahead(); return v
    }
  },
  postTick(g) { if (!g._veils.length && !dimmed.has(g)) return; for (const v of [...g._veils]) v._tick(); for (const v of g._veils) v._ice?.tick(); if (g.clock.tick % 30 === 0) snuffs(g) },
  frame(g, dt) { for (const v of g._veils) v._frame(dt) },
  draw(g) {
    const { gpu } = g.render, l = g._veils; if (!l.length) { gpu.wants.veil = false; return } if (!(PICTURES.cloudMap.value as { isSheet?: boolean }).isSheet) PICTURES.cloudMap.value = patches(g) /* a room has no sky that would have painted them */; const { book } = gpu; l.forEach((v, i) => v._show(i)); const F = book.floats /* asked now, for it may have grown */; if (l.some((v) => v.look === 'snow')) GLOBALS.gCover.value.x = 0 /* that veil shows it */; F[0] = l.length; F[1] = ((g.clock.tick + g.alpha - 1) / 8) % ROUND + 1; book.changed(0, 2); book.send()
  },
  sceneEnd(g) { for (const v of g._veils) v._drop(); g._veils.length = 0; const { gpu } = g.render; if (gpu.wants.veil) { gpu.wants.veil = false; gpu.book.clear() } },
}
