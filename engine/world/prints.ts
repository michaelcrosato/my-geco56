// Prints: every foot, paw, hoof, wheel and runner leaves one where the ground is soft, and wet soles do on hard floors. Rules read them as clues (g.prints.near, guards follow them), and what is seen in the snow is the very same list:
// prints/stamp.ts presses it into the ground for the picture. Snow that falls, wind and rain fill them, by the same numbers for both.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed } from '../core/errors'
import { toVec, yawOf, type Place } from '../core/math'
import type { Print } from '../char/motion/body'
import { ALL, DRIES, PRINT_KINDS, RINGS, SOILS, WET, type PrintKind, type Soil } from './prints/kinds'
import { Stamps } from './prints/stamp'

export type { PrintKind, Soil }
export interface GroundPrint {
  /** Who has left it, if that was somebody of this scene. */ who?: Entity; kind: PrintKind; /** 0 a left foot, 1 a right one; of wheels 1 where their track begins. */ foot: 0 | 1
  place: Vector3; /** Which way whoever left it was looking. */ yaw: number
  /** Seconds since then. */ age: number
  /** What it was left in: 'snow', 'ash', 'sand', 'mud', 'dust' of dry earth, 'rot', or 'wet' for a wet sole on a hard floor. */ surface: Soil
  /** How much of it is left, 1 to 0: snow, wind and rain fill it. */ left: number
  /** @internal */ n: number
}
export interface LayPrintsOptions {
  /** Whose: 'foot', 'paw', 'hoof', 'claw', 'bird', 'wheel', 'runner' … Default 'foot'. */
  kind?: PrintKind
  /** How tall whoever left them is, in metres; for wheels how far they stand apart. Default 1.78. */
  size?: number
  /** Metres from one print to the next. Default: what suits the size. */
  stride?: number
  /** Seconds since the last of them was left. Default 0. */
  age?: number
  /** Whose they are: g.prints.of(thief) finds them, and whoever follows them finds the thief. */
  who?: Entity
}

/** Share of its water that a sole leaves with each step. */ const LEAVES = 0.07, /** Metres between two entries of a wheel. */ ROLLS = 0.8, /** Every sixth step they fill up a little. */ BEAT = 6
const FEET: Record<string, PrintKind> = { round: 'round', paw: 'paw', claw: 'claw', hoof: 'hoof', web: 'web', bird: 'bird', boot: 'foot', none: 'trail' }, HARD = /stone|rock|wood|metal|tile|glass|concrete|road|path|marble|brick/
const WHEELS: Record<string, PrintKind> = { tank: 'belt', board: 'runner', sledge: 'runner' }, _v = new Vector3()

export class Prints {
  /** Set it to false and nobody leaves any more, seen or not. */ on = true
  /** @internal */ readonly who: (Entity | undefined)[] = new Array(ALL).fill(undefined)
  /** @internal */ readonly x = new Float64Array(ALL); /** @internal */ readonly y = new Float64Array(ALL); /** @internal */ readonly z = new Float64Array(ALL); /** @internal */ readonly yaw = new Float64Array(ALL); /** @internal */ readonly size = new Float32Array(ALL)
  /** @internal The number it has among all, 0 for none. */ readonly n = new Int32Array(ALL); /** @internal */ readonly tick = new Int32Array(ALL); /** @internal */ readonly kind = new Uint8Array(ALL); /** @internal */ readonly foot = new Uint8Array(ALL); /** @internal */ readonly soil = new Uint8Array(ALL)
  /** @internal How far its ground had filled up when it was left. */ readonly was = new Float64Array(ALL); /** @internal That now, for each soil: 1 more, and a print is gone. */ readonly fill = new Float64Array(SOILS.length)
  /** @internal */ last = 0; /** @internal Has anybody left one in soft ground yet? */ deep = false; /** @internal The step in which a wet sole came down last. */ dripped = -1e9; private readonly head = [0, 0, 0]; private look = 0; private soles = new WeakMap<Entity, number>(); /** Where whatever rolls has left its last one, when it touched the ground last, and whether that was soft. */ private rolled = new WeakMap<Entity, { x: number; z: number; tick: number; soft: boolean }>(); /** @internal */ readonly stamps = new Stamps(this)
  /** @internal */ constructor(readonly g: Game) {}

  // ---- questions ----
  /** Prints around a place or somebody, the newest first: g.prints.near(hero, 8). */
  near(at: Place, r = 8): GroundPrint[] { const p = toVec(at, _v, undefined, 'g.prints.near'), { x, z } = p; return this.list((i) => (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2 <= r * r) }
  /** All that somebody has left, the newest first. */
  of(who: Entity): GroundPrint[] { if (!(who instanceof Entity)) fail('g.prints.of() was not told whose.', 'Example: g.prints.of(thief). Around a place: g.prints.near([4, 0, 9], 8).'); return this.list((i) => this.who[i] === who) }
  /** The one that the same walker left after this one, or nothing: so one follows a trail. */
  next(p: GroundPrint): GroundPrint | undefined { let best = -1; for (let i = 0; i < ALL; i++) if (this.n[i] > p.n && this.who[i] === p.who && (p.who || this.kind[i] === PRINT_KINDS.indexOf(p.kind)) && (best < 0 || this.n[i] < this.n[best]) && this.left(i) > 0) best = i; return best < 0 ? undefined : this.tell(best) }
  /** Wipes them away: around a place, or all. */
  clear(at?: Place, r = 8) { const p = at === undefined ? undefined : toVec(at, _v, undefined, 'g.prints.clear'); for (let i = 0; i < ALL; i++) if (this.n[i] && (!p || (this.x[i] - p.x) ** 2 + (this.z[i] - p.z) ** 2 <= r * r)) this.drop(i) }
  /** Lays a trail that somebody has left before the scene began: g.prints.lay([[0, 0], [10, 4], [18, 0]], { kind: 'paw', who: wolf }). The last point is the newest end. */
  lay(points: Place[], o: LayPrintsOptions = {}) {
    check(o, 'LayPrintsOptions', 'g.prints.lay'); const { g } = this; if (!Array.isArray(points) || points.length < 2 || typeof points[0] === 'number') fail('g.prints.lay() takes a list of points.', "Example: g.prints.lay([[0, 0], [10, 4], [18, 0]], { kind: 'paw' })."); const kind = pickNamed(Object.fromEntries(PRINT_KINDS.map((k, i) => [k, i + 1])), o.kind ?? 'foot', 'kind', 'g.prints.lay') - 1, rolls = kind >= PRINT_KINDS.indexOf('wheel') && kind < PRINT_KINDS.indexOf('trail'), size = o.size ?? (rolls ? 1.4 : 1.78), stride = o.stride ?? (rolls ? ROLLS : 0.42 * size)
    const l = points.map((p) => toVec(p, new Vector3(), undefined, 'g.prints.lay')); let left = 0, foot = 0, soft = 0, all = 0, on = false; const age = Math.round((o.age ?? 0) * 60)
    for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 1e-6) continue; const yaw = yawOf(dx, dz); for (; left <= d; left += stride) { const t = left / d, k = rolls ? 0 : (foot ? -0.055 : 0.055) * size, x = a.x + dx * t + dz / d * k, z = a.z + dz * t - dx / d * k, y = g.groundAt(x, z), s = this.soilAt(x, y, z, g.surfaceAt?.(x, z) ?? 'stone'); all++; if (s >= 0) { soft++; this.add(1, o.who, kind, rolls ? on ? 0 : 1 : foot, x, y, z, yaw, size, s, g.clock.tick - age) } on = s >= 0; foot = 1 - foot } left -= d }
    if (all && !soft) fail('g.prints.lay(): nothing there keeps a print.', "Snow, ash, sand and mud do, dry earth and rot: { biome: 'snow' }, weather 'snow', g.veil('ash').fill(), or the sand of a shore.")
  }

  // ---- inside ----
  private list(want: (i: number) => boolean) { const l: GroundPrint[] = []; for (let i = 0; i < ALL; i++) if (this.n[i] && want(i) && this.left(i) > 0) l.push(this.tell(i)); return l.sort((a, b) => b.n - a.n) }
  /** @internal */ tell(i: number): GroundPrint { return { who: this.who[i], kind: PRINT_KINDS[this.kind[i]], foot: this.foot[i] as 0 | 1, place: new Vector3(this.x[i], this.y[i], this.z[i]), yaw: this.yaw[i], age: (this.g.clock.tick - this.tick[i]) / 60, surface: SOILS[this.soil[i]], left: this.left(i), n: this.n[i] } }
  /** @internal How much of one is left, 1 to 0. Half of its field is what is seen of it: see prints/wgsl.ts. */
  left(i: number): number { const s = this.soil[i]; return s === WET ? Math.max(0, 1 - (this.g.clock.tick - this.tick[i]) / 60 / DRIES) : Math.max(0, 2 * 2 ** (this.was[i] - this.fill[s]) - 1) }
  /** Which soil it is, as a number, or -1 where the ground keeps nothing. surface: what steps are told of it. */
  private soilAt(x: number, y: number, z: number, surface: string): number {
    const { g } = this, s = g._soil?.(x, z, y) ?? (surface === 'path' || surface === 'dirt' ? g._earth?.(x, z) ?? surface : surface), i = SOILS.indexOf(s as Soil); return i >= 0 && i < WET ? i : g.sky.now.wet > 0.6 && /^(dirt|soil|cracked|furrows)$/.test(s) ? 3 /* earth is too hard, until it has rained */ : -1
  }
  private add(ring: 0 | 1 | 2, who: Entity | undefined, kind: number, foot: number, x: number, y: number, z: number, yaw: number, size: number, soil: number, tick = this.g.clock.tick) {
    const [from, room] = RINGS[ring], i = from + this.head[ring]; this.head[ring] = (this.head[ring] + 1) % room; this.stamps.lost(i); this.who[i] = who; this.kind[i] = kind; this.foot[i] = foot; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.yaw[i] = yaw; this.size[i] = size; this.soil[i] = soil; this.tick[i] = tick; this.was[i] = this.fill[soil]; this.n[i] = ++this.last; if (soil === WET) this.dripped = tick; else this.deep = true
  }
  private drop(i: number) { this.n[i] = 0; this.who[i] = undefined; this.stamps.gone(i) }
  /** @internal A foot has come down. */
  _trod(e: Entity, surface: string, p?: Print) {
    if (!this.on || !p) return; const { g } = this, c = e as Entity & { mover?: { ground?: Entity }; height?: number; made?: { look: { feet?: string; ears?: string; material?: string } }; player?: unknown }, deep = g.water?.depth?.(p.x, p.z) ?? 0; if (deep > 0.02 && g.water.height(p.x, p.z) > p.y - 0.02) { this.soles.set(e, 1); return } const on = c.mover?.ground; if (on?.body && on.body.kind !== 'static') return // it would go away under them
    const look = c.made?.look, kind = PRINT_KINDS.indexOf(look ? look.feet === 'hoof' && look.ears === 'horse' ? 'horseshoe' : look.feet === 'claw' && look.material === 'fuzzy' ? 'paw' : FEET[look.feet ?? 'round'] ?? 'round' : 'foot'), tall = (c.height ?? 1.78) * (look ? 1.25 : 1), ring = c.player ? 0 : 1, s = this.soilAt(p.x, p.y, p.z, surface), wet = this.soles.get(e) ?? 0
    if (s >= 0) { this.add(ring, e, kind, p.foot, p.x, p.y, p.z, p.yaw, tall, s); if (wet) this.soles.set(e, wet * 0.6) } else if (wet > 0.1) { if (HARD.test(surface)) this.add(ring, e, kind, p.foot, p.x, p.y, p.z, p.yaw, tall, WET); this.soles.set(e, wet - LEAVES) }
  }
  /** @internal He is in the water, and his soles will be wet. */ _wets(e: Entity) { if (!this.g._alone) this.soles.set(e, 1) }
  /** @internal Does he leave wet ones on a hard floor just now? */ _drips(e: Entity) { return this.on && (this.soles.get(e) ?? 0) > 0.1 }
  /** @internal Something rolls or slides over the ground; asked in every step. wide: metres between its two tracks. */
  _rolls(e: Entity, kind: string, surface: string, wide: number) {
    const { g, rolled } = this, { tick } = g.clock, { pos: p } = e; if (!this.on || g._alone /* a step that is only foreseen */) return; let r = rolled.get(e); if (!r) rolled.set(e, r = { x: Infinity, z: 0, tick: -9, soft: false }); const flew = tick - r.tick > 3; r.tick = tick; if ((p.x - r.x) ** 2 + (p.z - r.z) ** 2 < ROLLS * ROLLS) return
    const s = this.soilAt(p.x, p.y, p.z, surface), begins = flew || !r.soft; r.x = p.x; r.z = p.z; r.soft = s >= 0; if (s >= 0) this.add(2, e, PRINT_KINDS.indexOf(WHEELS[kind] ?? 'wheel'), begins ? 1 : 0, p.x, p.y, p.z, e.yaw, wide, s)
  }
  /** @internal Is it on the ground just now? */ _rolling(e: Entity) { const r = this.rolled.get(e); return !!r && this.g.clock.tick - r.tick < 4 }
  /** @internal Is a track in that ground pressed into it? Then nobody paints one on it. */ _keeps(surface: string) { return this.on && /snow|sand|mud|ash/.test(surface) }
  /** @internal */ _tick() {
    const { g, fill } = this, { tick } = g.clock; if (!this.last) return
    if (tick % BEAT === 0) { const { wind, rain, snow } = g.sky.now, dt = BEAT / 60, blows = (wind / 3) ** 2; fill[0] += dt * (snow / 27 + blows / 60); fill[1] += dt * (blows / 45 + rain / 30); fill[2] += dt * (blows / 60 + rain / 40); fill[3] += dt * (rain / 60 + 1 / 1200); fill[4] += dt * (blows / 45 + rain / 15 + 1 / 600); fill[5] += dt / 180 /* its crust closes */ }
    // A few in every step: is their ground still there? Snow melts, ash is burnt away, and the prints go with it.
    for (let k = 0; k < 14; k++) { const i = this.look = (this.look + 1) % ALL; if (!this.n[i]) continue; if (this.left(i) <= 0) { this.drop(i); continue } const s = this.soil[i]; if (s !== WET && !this.stays(i, s)) this.drop(i) }
  }
  private stays(i: number, s: number) { const { g } = this, x = this.x[i], z = this.z[i], now = g._soil?.(x, z, this.y[i]); return now !== undefined ? now === SOILS[s] : s === 2 || s === 3 || g._earth?.(x, z) === SOILS[s] }
  /** @internal */ _end() { this.n.fill(0); this.who.fill(undefined); this.fill.fill(0); this.last = 0; this.deep = false; this.dripped = -1e9; this.head.fill(0); this.look = 0; this.soles = new WeakMap(); this.rolled = new WeakMap(); this.on = true; this.stamps.end() }
}

declare module '../game' {
  interface Game {
    /**
     * Prints in snow, ash, sand, mud, dry and rotten ground, and those of wet soles: g.prints.near(hero, 8) gives { who, kind, foot, place, yaw, age, surface, left }, the newest first; g.prints.of(thief), g.prints.next(print) to follow a trail, g.prints.lay(points, { kind: 'paw' }) for one that is there already.
     * They come by themselves; g.prints.on = false, or prints: false for g.world, turns them off.
     */
    prints: Prints
    /** @internal What the ground of the land is painted with there. */ _earth?(x: number, z: number): string | undefined
    /** @internal What prints are left in at a place, if a region or the weather has laid something there. */ _soil?(x: number, z: number, y?: number): string | undefined
  }
}
export const printsPlugin: Plugin = {
  name: 'prints', order: -2,
  install(g) { g.prints = new Prints(g); g.on('step', (e: Entity, surface: unknown, p?: Print) => { if (typeof surface === 'string') g.prints._trod(e, surface, p) }) },
  postTick(g) { g.prints._tick() },
  draw(g) { g.prints.stamps.draw() },
  sceneEnd(g) { g.prints._end() },
}
