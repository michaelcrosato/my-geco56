// Race tracks: a smooth road through a few points (or an invented one), laid into the landscape or onto bridges, with
// everything that belongs to it, and the questions a race asks: where along it, how far to the side, how fast round here.
import type { Grid } from './wide/tile'
import { Box3, BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'
import type { Game } from '../game'
import { check, fail, guard, pickNamed, warn } from '../core/errors'
import { clamp, lerp, Rng, smooth, toVec, yawOf, type Place } from '../core/math'
import { skyline, towers, toys, type Site } from './track/scenery'
import { beamMaterial, Furniture, scrap, padMaterial, strip, type Spot } from './track/furniture'
import { fans, gates, movers, street, type Stage } from './track/life'
import { FOOT, landmark, LANDMARKS, marker, ROOM, tunnel, TUNNELS } from './track/landmarks'
import { inventPoints, lineBend, makeLine, racingLine, type GenerateOptions, type Line } from './track/line'
import { roadMaterial } from './track/road'
import { STYLES, type Barrier, type StyleDef, type TrackStyle } from './track/style'
import { brink, Latch, mouth, padOff, patch, within, ZONES, type Way, type ZoneKind } from './track/ways'
import { egg, type P3 } from '../kit/garage/bodyshop'
import { t } from '../ui/lines'

export type { TrackStyle } from './track/style'
export type { GenerateOptions } from './track/line'
export type { ZoneKind } from './track/ways'
export interface PadOptions {
  /** Where along the track, 0..1. */
  t: number
  /** Metres right of the middle. */
  side?: number
  /** Metres. Default 3.4 wide, 7 long. */
  width?: number
  length?: number
  /** Works only while this is true: open: () => g.state.power. A pad goes dark meanwhile, a ramp sinks into the road. */
  open?: () => boolean
}
export interface RampOptions extends PadOptions {
  /** Metres at its lip. Default 1.5. */
  height?: number
}
export type DodgeKind = 'blocks' | 'roller' | 'puddle'
export interface DodgeOptions {
  /** Where along the track, 0..1. */
  t: number
  /** Metres right of the middle. For blocks only the sign counts: the edge they start from. */
  side?: number
  /** 'blocks' close half the road and break when hit, 'roller' rolls from side to side and spins you, 'puddle' is slippery. Default 'blocks'. */
  kind?: DodgeKind
}
/** One of the things a race puts on the road. */
export interface TrackDodge { t: number; side: number; kind: DodgeKind }
export interface ShortcutOptions {
  /** Where it leaves the track and where it comes back, 0..1. */
  from: number
  to: number
  /** Places it passes on the way, [x, z] or [x, y, z]. Left out, it goes straight across. */
  points?: Place[]
  /** Metres. Default 6. */
  width?: number
  /** Surface. Default 'dirt'. */
  style?: TrackStyle
  /** Can be driven only while this is true: open: () => bridge.down. Lamps and a barrier at its mouth and the map show it, and computer drivers count on it. */
  open?: () => boolean
}
/** A patch on the road that drives differently. */
export interface PatchOptions {
  /** Where it begins, 0..1. */
  t: number
  /** Metres along the road. Default 22. */
  length?: number
  /** Metres right of the middle. Default 0. */
  side?: number
  /** Metres across. Default 60 % of the road. */
  width?: number
  /** 'ice' and 'oil' let the tyres slide, 'mud' and 'water' hold them back. Default 'ice'. */
  kind?: ZoneKind
}
/** A stretch without a road, to be jumped. */
export interface GapOptions {
  /** Where the road ends, 0..1. */
  t: number
  /** Metres. Default 8. A kart at full speed flies 14 to 17. */
  length?: number
  /** A ramp before it, as wide as the road. Default true. */
  ramp?: boolean
}
/** A place that belongs to your game: arches, stands, trees and towers keep away. */
export interface FreeOptions {
  /** Where: along the track (0..1) and metres right of its middle. */
  t?: number
  side?: number
  /** Or a place in the world. */
  at?: Place
  /** Metres around it. */
  r: number
}
export interface TrackOptions {
  /** The way round: a list of [x, z] or [x, y, z]. The first is the start line, and it runs towards the second. */
  points?: Place[]
  /** Or let the engine invent a circuit: true, or { length: 900, turns: 10, hills: 1 }. Default without points. */
  generate?: boolean | GenerateOptions
  /** A ring. Default true; false makes a road from the first point to the last. */
  closed?: boolean
  /** Metres. Default 13, room for four karts side by side. */
  width?: number
  /** Narrower where it bends, down to 70 %. Default true. */
  slim?: boolean
  /** Look, surface and surroundings. Default 'asphalt'. */
  style?: TrackStyle
  /** How far corners lean inwards. Default 1, 0 is flat, 2 is a speedway. */
  banking?: number
  /** Striped kerbs in corners. Default as the style has it. */
  kerbs?: boolean
  /** What stops people from flying off. Default 'auto': what suits the style, where it is needed. */
  barriers?: Barrier | 'auto'
  /** Boost pads: how many, or where. Default 3. */
  pads?: number | (number | PadOptions)[]
  /** Rows of item boxes: how many, or where (0..1). Races with items use them. Default 4. */
  boxes?: number | number[]
  /** Jumps: how many, or where. Default 0. */
  ramps?: number | (number | RampOptions)[]
  /** Things on the road to steer round in a race: how many places, or where. Default one every 230 m, none on roads under 9 m. */
  dodge?: number | (number | DodgeOptions)[]
  /** Narrow ways that cut a bend: how many to find by itself, or where they leave and join. */
  shortcuts?: number | ShortcutOptions[]
  /** Patches of ice, mud, oil or water on the road: [{ t: 0.3, kind: 'mud', side: 3 }]. Drivers steer round them or slow down. */
  zones?: PatchOptions[]
  /** Places where the road is missing, with a ramp before each: how many, or where. Whoever falls in is set down behind it. */
  gaps?: number | (number | GapOptions)[]
  /** Covered stretches: how many. Default one on a circuit of 600 m and more. */
  tunnels?: number
  /** Hour of the day, as for g.sky: 'night', 'dusk', 'golden', 14.5 … By night the road is lit. Default: what suits the style. */
  time?: string | number
  /** Arch, stands, people at the rail, gates, landmarks, things that fly, swim and roll beside the road: 0 none, 1 normal. */
  scenery?: number
  /** Places the scenery keeps away from: [{ t: 0.3, side: 24, r: 12 }]. It keeps off by itself from everything your play function has put into the world. */
  free?: FreeOptions[]
  /** Lets it make a landscape and sky of its own when the game has none yet. Default true. */
  ground?: boolean
  /** Same number, same circuit. Default: the game's seed. */
  seed?: number | string
}
/** A place on the track. */
export interface TrackSpot { pos: Vector3; dir: Vector3; right: Vector3; up: Vector3; width: number; bank: number }
/** Where something is, seen from the track. */
export interface TrackNear {
  /** 0 at the start line, up to 1. */ t: number
  /** Metres right of the middle. */ side: number
  /** Metres beyond the edge of the road, 0 on it. */ dist: number
  /** Nearest sample. Pass it back as the hint next time. */ i: number
  /** On a shortcut: its number, else -1. */ cut: number
}
interface Branch extends Way { line: Line; from: number; to: number; style: StyleDef; /** Metres it saves, what its surface costs taken off. */ gain: number }
/** The landscape g.world() made last, with its terrain: g.world itself is only the function that makes one. */
const lands = new WeakMap<Game, any>()
export const landOf = (g: Game): any => lands.get(g)
/** A box round a line, so many metres outside. */
const around = (p: { x: number; z: number }[], far: number): [number, number, number, number] => { const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of p) { b[0] = Math.min(b[0], q.x - far); b[1] = Math.min(b[1], q.z - far); b[2] = Math.max(b[2], q.x + far); b[3] = Math.max(b[3], q.z + far) } return b }
const tracks = new WeakMap<Game, Track>()
/** The track of this scene, if there is one: vehicles made later drive on it by themselves. */
export const trackOf = (g: Game) => tracks.get(g)
const _v = new Vector3(), SKY = new Set(['neon', 'space', 'rainbow', 'toy'])

/** What a track of each style is called when nobody gives it a name. */
const TITLES: Record<TrackStyle, string> = { asphalt: t`Sunny Speedway`, city: t`Downtown Dash`, dirt: t`Dusty Hills`, desert: t`Canyon Run`, beach: t`Palm Bay`, jungle: t`Jungle Temple`, snow: t`Snowy Pass`, ice: t`Frozen Lake`, castle: t`Castle Road`, lava: t`Lava Ridge`, toy: t`Toy Table`, candy: t`Candy Lane`, neon: t`Neon City`, space: t`Orbit Ring`, rainbow: t`Prism Loop` }
export const titleOf = (style?: string) => TITLES[style as TrackStyle] ?? TITLES.asphalt
export class Track {
  /** Its samples, two metres apart: line.x, line.y, line.z, bend, bank, half width. */ readonly line: Line
  /** How far right of the middle the fastest way round lies, at each sample, and how hard that line bends (right above 0). */ readonly best: Float64Array; readonly bend: Float64Array
  /** Metres around. */ readonly length: number
  readonly width: number; readonly closed: boolean
  readonly styleName: TrackStyle; readonly style: StyleDef
  readonly root = new Object3D()
  /** Boost pads and ramps, for your own rules: place along (metres), side, half width, half length. */ readonly pads: { s: number; side: number; w: number; l: number; pos: Vector3; open?: boolean; rule?: boolean }[] = []
  readonly ramps: { s: number; side: number; w: number; l: number; h: number; pos: Vector3; open?: boolean; rule?: boolean }[] = []
  /** Patches of another surface, and places where the road is missing: metres along, and how long. */ readonly zones: { s: number; l: number; side: number; w: number; kind: ZoneKind }[] = []; readonly gaps: { s: number; l: number }[] = []
  /** Covered stretches, in metres along. */ readonly tunnels: { from: number; to: number }[] = []
  /** Rows of item boxes: the place of each box. */ readonly boxes: { t: number; side: number; pos: Vector3 }[] = []
  /** Where people stand and watch. */ readonly crowds: Vector3[] = []
  /** Things to steer round, which g.race puts there. */ readonly dodges: TrackDodge[] = []
  /** Shortcuts, and whether each is open. */ readonly cuts: Branch[] = []
  /** Anything below this height has fallen off. */ floor = -30
  /** Metres beyond the edge at which a driver is brought back. */ limit = 16
  /** What it is called, by its style. */ get title() { return titleOf(this.styleName) }
  /** Everything drawn beside the road. */ readonly furniture: Furniture
  private lamps: MeshStandardMaterial[] = []; private turning: Object3D[] = []; private raised: Float64Array; private verge: Float64Array; private walls: [Uint8Array, Uint8Array]
  private land: boolean; private hole: Uint8Array; private pits: number[][] = []; private latches: Latch[] = []; private kept: { x: number; z: number; r: number }[] = []; private plan?: [amount: number, base: number, air: boolean]

  constructor(readonly g: Game, o: TrackOptions) {
    const name = this.styleName = o.style ?? 'asphalt', S = this.style = pickNamed(STYLES, name, 'track style', 'g.track'), width = this.width = o.width ?? 13, seed = o.seed ?? g.seed, closed = this.closed = o.closed !== false
    if (!(width >= 4 && width <= 60)) fail(`g.track(): width ${width} is out of range.`, 'Use 4 to 60 metres; 13 suits karts, 9 a bike, 18 fast cars.')
    const made = o.generate === true ? {} : check(o.generate || undefined, 'GenerateOptions', 'g.track → generate'), G = g as any
    if (!o.points && !closed) fail('g.track({ closed: false }) needs points.', 'A road from one place to another: points: [[0, 0], [60, 20], [120, 0]].')
    if (o.points && (!Array.isArray(o.points) || o.points.length < (closed ? 3 : 2))) fail(`g.track(): ${Array.isArray(o.points) ? o.points.length : 'no'} points are not enough.`, closed ? 'A ring needs at least 3, for example [[0, 0], [80, 10], [90, 90], [10, 70]]. Or leave points out and one is invented.' : 'A road needs at least 2.')
    const flat = o.points?.every((p) => Array.isArray(p) && p.length === 2)
    // A landscape of its own, when nobody made one.
    const world = typeof G.world === 'function', said = G.sky?.said, hour = o.time ?? (said ? undefined : S.time), bare = !g.terrainHeight, own = o.ground !== false && bare && !g.scene.environment
    if (own && S.biome && world) { const reach = o.points ? Math.max(...o.points.map((p) => { const v = toVec(p, _v); return Math.max(Math.abs(v.x), Math.abs(v.z)) })) : (made?.length ?? 1100) * 0.2; G.world({ biome: S.biome, size: Math.round(clamp(reach * 2 + 110, 200, 1100)), hills: made?.hills ?? 0.8, seed, paths: false, ...(hour !== undefined ? { time: hour } : {}) }); if (S.sky && o.time === undefined && !said) G.sky?.set?.(S.sky, 0) }
    else if (own && !said) sky(g, S, o.time); else if (o.time !== undefined) G.sky?.set?.({ time: o.time }, 0)
    const T = g.terrainHeight, wet = typeof landOf(g)?.level === 'number' ? landOf(g).level as number : -Infinity, dry = T && ((x: number, z: number) => Math.max(T(x, z), wet + 1.1)), size = landOf(g)?.size as number | undefined, pts: { x: number; y?: number; z: number }[] = o.points ? o.points.map((p) => { const v = toVec(p, new Vector3(), undefined, 'g.track points'); return { x: v.x, y: flat ? undefined : v.y, z: v.z } }) : inventPoints(made ?? {}, width, seed, size ? size / 2 - 24 : 1e4)
    const made_ = makeLine({ points: pts, closed, width, banking: o.banking ?? 1, ground: flat !== false || !o.points ? dry : undefined, hills: T ? 0 : made?.hills ?? (o.points ? 0 : 0.8), seed, clear: 6.4, slim: o.slim !== false }), L = this.line = made_.line
    if (made_.tight > 40) warn(`g.track(): some corners are tighter than a road ${width} m wide can turn, so they were opened out.`, 'Move those points further apart, or use a smaller width.')
    if (made_.clash) warn(`g.track(): two stretches overlap near [${made_.clash.x}, ${made_.clash.z}].`, `Keep them at least ${Math.ceil(width * 1.3)} m apart, or let them cross: a bridge is built where they do.`)
    this.length = L.length; this.best = racingLine(L); this.bend = lineBend(L, this.best); this.land = !!T; this.furniture = new Furniture(g, S); this.root.name = 'track'
    const n = L.n, base = T ? 0 : Math.min(...Array.from(L.y, (y, i) => y - (L.half[i] + S.verge) * Math.abs(Math.sin(L.bank[i])))), air = !T && (SKY.has(name) || o.ground === false), lift = this.raised = new Float64Array(n); let low = Infinity
    for (let i = 0; i < n; i++) { const under = T ? T(L.x[i], L.z[i]) : base, y = L.y[i] - under; lift[i] = air ? 1 : smooth(1.6, 3, under < wet - 0.25 ? y + 1.6 : y); low = Math.min(low, L.y[i]) }
    for (const [i, j] of made_.over) { const up = L.y[i] > L.y[j] ? i : j, w = Math.ceil((width / 2 + 7) / 2); for (let k = -w; k <= w; k++) { const q = this.wrap(up + k); lift[q] = Math.max(lift[q], 1 - smooth(w - 2, w, Math.abs(k))) } }
    this.verge = Float64Array.from({ length: n }, (_, i) => lerp(S.verge, 0.9, lift[i])); this.floor = (T ? Math.min(low, -5) : low) - 14
    const wall = o.barriers === undefined || o.barriers === 'auto' ? S.barrier : o.barriers, all = (o.barriers !== undefined && o.barriers !== 'auto') || !!S.closed
    this.walls = [new Uint8Array(n), new Uint8Array(n)]; for (let i = 0; i < n; i++) { if (lift[i] > 0.25 || all) this.walls[0][i] = this.walls[1][i] = 1; if (Math.abs(L.bend[i]) > 1 / 80) { const out = L.bend[i] > 0 ? 0 : 1; for (let k = -7; k <= 9; k++) this.walls[out][this.wrap(i + k)] = 1 } }
    if (wall === 'none') for (let i = 0; i < n; i++) if (lift[i] <= 0.25) this.walls[0][i] = this.walls[1][i] = 0
    const holes = typeof o.gaps === 'number' ? this.straights(o.gaps, 34, [0], 90).map((t): GapOptions => ({ t })) : (o.gaps ?? []).map((x): GapOptions => typeof x === 'number' ? { t: x } : check(x, 'GapOptions', 'g.track → gaps'))
    this.hole = new Uint8Array(n); for (const h of holes) this.tear(h, lift, air)
    for (const c of typeof o.shortcuts === 'number' ? this.findCuts(o.shortcuts) : o.shortcuts ?? []) this.branch(check(c, 'ShortcutOptions', 'g.track → shortcuts'))
    if (T) { this.carve(L, lift, false); for (const r of this.pits) this.dig(r); if (this.pits.length) { const w = landOf(g); typeof w?.touch === 'function' ? w.touch(true) : w?.terrain?.finish?.() } for (const c of this.cuts) this.carve(c.line, new Float64Array(c.line.n), true) } else if (!air) this.plain(base)
    this.pave(L, S, lift, o.kerbs ?? !!S.kerb, true); for (const c of this.cuts) this.pave(c.line, c.style, new Float64Array(c.line.n), false, false)
    this.bridges(lift, air, base); this.fence(wall, lift)
    const straights = (count: number, need: number, away: number[], gap: number) => this.straights(count, need, away, gap)
    for (const h of holes) if (h.ramp !== false) this.ramp({ t: ((h.t * this.length - 7.2 + this.length) % this.length) / this.length, width: this.widthAt(h.t) - 0.6, length: 7, height: 1.25 }); for (const h of this.gaps) this.edge(h)
    const jumps = typeof o.ramps === 'number' ? straights(o.ramps, 26, [0, ...this.gaps.map((q) => q.s)], 70).map((t) => ({ t })) : (o.ramps ?? []).map((r) => typeof r === 'number' ? { t: r } : check(r, 'RampOptions', 'g.track → ramps')); for (const r of jumps) this.ramp(r)
    const pads = typeof o.pads === 'number' || o.pads === undefined ? straights(o.pads ?? 3, 8, [0, ...this.ramps.map((r) => r.s), ...this.gaps.map((q) => q.s)], 45).map((t, i) => ({ t, side: (i % 2 ? 1 : -1) * this.widthAt(t) * 0.2 })) : o.pads.map((r) => typeof r === 'number' ? { t: r } : check(r, 'PadOptions', 'g.track → pads')); for (const p of pads) this.pad(p)
    const rows = typeof o.boxes === 'number' || o.boxes === undefined ? straights(o.boxes ?? 4, 4, [0, ...this.ramps.map((r) => r.s), ...this.pads.map((r) => r.s), ...this.gaps.map((q) => q.s)], 30) : o.boxes; for (const t of rows) { const width = this.widthAt(t), c = Math.max(2, Math.round((width - 2) / 2.2)); for (let k = 0; k < c; k++) { const side = (k - (c - 1) / 2) * (width - 3.4) / Math.max(1, c - 1); this.boxes.push({ t, side, pos: this.at(t, side).pos.addScaledVector(this.at(t).up, 0.9) }) } }
    if (typeof o.dodge === 'object') for (const x of o.dodge) { const d: DodgeOptions = typeof x === 'number' ? { t: x } : check(x, 'DodgeOptions', 'g.track → dodge'); if (d.kind) pickNamed({ blocks: 1, roller: 1, puddle: 1 }, d.kind, 'kind of thing to dodge', 'g.track → dodge'); this.dodges.push({ t: d.t, side: d.side ?? 0, kind: d.kind ?? 'blocks' }) }
    else { const n = o.dodge ?? (closed && width >= 9 ? Math.round(this.length / 230) : 0), rng = new Rng(`dodge/${seed}`), first = rng.int(0, 2); straights(n, 12, [0, ...this.ramps.map((r) => r.s), ...this.boxes.map((b) => b.t * this.length), ...this.pads.map((p) => p.s), ...this.gaps.map((q) => q.s), ...(o.zones ?? []).map((z) => z.t * this.length + (z.length ?? 22) / 2)], 26).forEach((t, k) => { const side = rng.chance(0.5) ? 1 : -1, what = (k + first) % 3; if (what === 0) this.dodges.push({ t, side, kind: 'roller' }); else if (what === 1) { this.dodges.push({ t, side, kind: 'blocks' }); const t2 = t + 17 / this.length; if (t2 < 1 && Math.abs(L.bend[this.wrap(Math.floor(t2 * L.n))]) < 1 / 50) this.dodges.push({ t: t2, side: -side, kind: 'blocks' }) } else for (const q of [-1, 0, 1]) this.dodges.push({ t: Math.min(0.999, t + (q + 1) * 7 / this.length), side: q * side * this.widthAt(t) * 0.3, kind: 'puddle' }) }) }
    for (const z of o.zones ?? []) this.zone(check(z, 'PatchOptions', 'g.track → zones'))
    if (width <= 20) for (const t of this.straights(o.tunnels ?? (closed && this.length > 600 && (o.scenery ?? 1) > 0 && S.pattern !== 'planks' ? 1 : 0), 34, [0, ...this.ramps.flatMap((r) => [r.s - 46, r.s - 14, r.s + 22]), ...this.cuts.flatMap((c) => [c.from * this.length, c.to * this.length]), ...this.gaps.map((q) => q.s)], 40)) this.cover(Math.floor(t * n))
    for (const f of o.free ?? []) { check(f, 'FreeOptions', 'g.track → free'); if (f.t === undefined && f.at === undefined) fail('g.track → free: one place has neither t nor at.', 'Say where: { t: 0.3, side: 24, r: 12 } or { at: [40, 12], r: 12 }.'); if (!(f.r > 0)) fail(`g.track → free: r is ${f.r}.`, 'Metres around the place, such as 12.'); const p = f.at !== undefined ? toVec(f.at, new Vector3(), undefined, 'g.track → free') : this.at(f.t!, f.side ?? 0).pos; this.free(p.x, p.z, f.r) }
    if ((o.scenery ?? 1) > 0) this.plan = [o.scenery ?? 1, base, air]
    this.root.add(this.furniture.root); g.scene.add(this.root); g.onEnd(() => scrap(this.root))
  }

  // ---- questions ----
  private wrap(i: number) { const n = this.line.n; return this.closed ? (i % n + n) % n : Math.max(0, Math.min(n - 1, i)) }
  /** The place at t (0 at the start line, 1 once around), some metres to the right of the middle. */
  at(t: number, side = 0): TrackSpot { return spot(this.line, this.closed ? t - Math.floor(t) : clamp(t), side) }
  /** A place on a shortcut: its number, how far through it (0..1), metres right of its middle. */
  cutAt(cut: number, u: number, side = 0): TrackSpot { return spot(this.cuts[cut].line, clamp(u), side) }
  /** Metres from edge to edge at t. */
  widthAt(t: number) { const L = this.line; return L.half[Math.min(L.n - 1, Math.floor((this.closed ? t - Math.floor(t) : clamp(t)) * L.n))] * 2 }
  /** The same, by metres along. */
  along(metres: number, side = 0) { return this.at(metres / this.length, side) }
  /** Where a place is on the track. Pass the last result's i as the hint to stay on the same stretch where roads cross, and out to reuse an object. */
  nearest(p: { x: number; y: number; z: number }, hint = -1, out: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }): TrackNear {
    const L = this.line; let i = hint >= 0 ? climb(L, p, hint) : -1; if (i < 0 || (L.x[i] - p.x) ** 2 + (L.z[i] - p.z) ** 2 > 900) i = scan(L, p)
    project(L, p, i, out); if (out.t >= 1) out.t = this.closed ? 0 : 1 - 1e-6 /* beyond its end a road does not begin again */; out.cut = -1; const h = L.half[out.i]; out.dist = Math.max(0, Math.abs(out.side) - h)
    if (this.cuts.length && out.dist > 0.6) for (let c = 0; c < this.cuts.length; c++) { const b = this.cuts[c], k = scan(b.line, p), past = (p.x - b.line.x[k]) * b.line.dx[k] + (p.z - b.line.z[k]) * b.line.dz[k]; if ((k === 0 && past < -1) || (k === b.line.n - 1 && past > 1)) continue; project(b.line, p, k, _n); const d = Math.abs(_n.side) - b.line.half[0]; if (d < out.dist && d < 6 && Math.abs(b.line.y[k] - p.y) < 4) { out.cut = c; out.side = _n.side; out.dist = Math.max(0, d); let to = b.to; if (to < b.from) to += 1; const t = b.from + (to - b.from) * _n.t; out.t = t >= 1 ? t - 1 : t; out.i = Math.floor(out.t * L.n) % L.n } }
    return out
  }
  /** Height of the road where something is. */
  level(n: TrackNear): number { const L = n.cut >= 0 ? this.cuts[n.cut].line : this.line; let i: number, q: number; if (n.cut >= 0) { const b = this.cuts[n.cut], f = clamp(((n.t - b.from + 1) % 1) / ((b.to - b.from + 1) % 1)) * (L.n - 1); i = Math.min(L.n - 2, Math.floor(f)); q = f - i } else { const f = n.t * (L.closed ? L.n : L.n - 1); i = Math.min(L.n - 1, Math.floor(f)); q = f - i } const j = L.closed ? (i + 1) % L.n : Math.min(L.n - 1, i + 1); return lerp(L.y[i], L.y[j], q) - clamp(n.side, -L.half[i], L.half[i]) * Math.sin(lerp(L.bank[i], L.bank[j], q)) }
  /** What it is like to drive there: a key of SURFACES. */
  surfaceAt(n: TrackNear): string { const b = n.cut >= 0 ? this.cuts[n.cut] : undefined; if (!b && this.zones.length && n.dist <= 0.5) { const z = this.zoneAt(n.t * this.length, n.side); if (z) return z.kind } return n.dist <= 0.9 ? (b?.style ?? this.style).on : this.raised[n.i] > 0.5 ? this.style.on : this.style.off }
  /** The patch at a place: metres along, metres right of the middle. */
  zoneAt(s: number, side: number) { return this.zones.find((z) => { let d = s - z.s; if (this.closed && d < 0) d += this.length; return d >= 0 && d <= z.l && Math.abs(side - z.side) <= z.w / 2 }) }
  /** Is the road missing there, metres along? */
  gapAt(s: number, by = 0) { return this.gaps.find((q) => { let d = s - q.s; if (this.closed && d < -by) d += this.length; return d >= -by && d <= q.l + by }) }
  /** Is somebody on the wrong side of a barrier, where no way leads back? */
  behind(n: TrackNear) { return n.cut < 0 && n.dist > this.verge[n.i] + 0.3 && !!this.walls[n.side > 0 ? 1 : 0][n.i] }
  /** The same place along the track, or, where the road is missing, the first one behind the gap. */
  footing(t: number) { const q = this.gaps.length ? this.gapAt((this.closed ? t - Math.floor(t) : clamp(t)) * this.length, 3) : undefined; if (!q) return t; const to = (q.s + q.l + 5) / this.length; return this.closed ? to - Math.floor(to) : Math.min(1, to) }
  /** @internal Builds what stands beside the road, once the scene is there: it keeps off whatever the game has placed. */ dress() { const p = this.plan; if (!p) return; this.plan = undefined; this.giveWay(); this.decorate(...p) }
  /** @internal once a step: what opens and shuts by a rule of the game */ tick(dt: number) { for (const l of this.latches) l.tick(dt) }
  /** @internal */ frame() { for (const l of this.latches) l.frame() }
  /** Starting place number i, from 0 at the front. */
  grid(i: number): { pos: Vector3; yaw: number; t: number } { const back = 5.4 + Math.floor(i / 2) * 6 + (i % 2) * 3, a = this.along(this.closed ? this.length - back : Math.max(3, 40 - back), (i % 2 ? 1 : -1) * this.width * 0.225); return { pos: a.pos, yaw: yawOf(a.dir.x, a.dir.z), t: (this.length - back) / this.length } }
  /** The way round as [x, z] pairs, for maps. */
  get outline(): [number, number][] { const L = this.line, s = Math.max(1, Math.round(L.n / 160)), out: [number, number][] = []; for (let i = 0; i < L.n; i += s) out.push([L.x[i], L.z[i]]); return out }
  /** Lights over the start line: how many are lit, in a colour. */
  signal(lit: number, color = '#ff2a1a') { this.lamps.forEach((m, k) => { m.emissive.set(color); m.emissiveIntensity = k < lit ? 5 : 0; m.color.set(k < lit ? color : '#3a1512') }) }
  /** Straight enough stretches to put things on, spread around the lap. */
  private straights(count: number, need: number, away: number[], gap: number): number[] {
    const L = this.line, n = L.n, w = Math.ceil(need / 2), ok: number[] = [], out: number[] = [], far = (a: number, b: number) => { const d = Math.abs(a - b); return this.closed ? Math.min(d, L.length - d) : d }
    for (let i = 0; i < n; i++) { let bad = 0; for (let k = -3; k <= w; k++) bad = Math.max(bad, Math.abs(L.bend[this.wrap(i + k)])); if (bad < 1 / 55 && away.every((s) => far(s, i * L.step) > gap * 0.8)) ok.push(i) }
    for (let c = 0; c < count && ok.length; c++) { const want = (c + 0.6) / count * n; let best = -1, score = Infinity; for (const i of ok) { if (out.some((q) => far(q * L.step, i * L.step) < gap)) continue; const s = Math.abs(i - want) + Math.abs(L.bend[i]) * 300; if (s < score) { score = s; best = i } } if (best >= 0) out.push(best) }
    return out.sort((a, b) => a - b).map((i) => i / n)
  }

  // ---- building ----
  /** Leaves a stretch of the road out, and digs away the ground below it. */
  private tear(o: GapOptions, lift: Float64Array, air: boolean) {
    const L = this.line, l = o.length ?? 8, s = o.t * this.length; if (!(o.t >= 0 && o.t <= 1)) fail(`g.track → gaps: t is ${o.t}.`, 'It is a place along the lap, from 0 at the start line to 1 once around.'); if (!(l >= 3 && l <= 40)) fail(`g.track → gaps: length ${o.length} is out of range.`, 'Use 3 to 40 metres; a kart jumps 8 with ease and 14 at full speed.')
    if (this.closed && (s < 30 || s + l > this.length - 12)) fail(`g.track → gaps: the gap at ${o.t} lies at the start line.`, `Use t from ${(30 / this.length).toFixed(2)} to ${(1 - (12 + l) / this.length).toFixed(2)}.`)
    const run = within(L, s, l), t = landOf(this.g)?.terrain; if (!air && !t?.stamp && run.some((i) => lift[i] < 0.9)) fail(`g.track → gaps: under the road at ${o.t} lies flat ground that cannot be dug.`, 'Give the points heights there, [x, y, z] with y from 4 up, make a landscape with g.world() first, or take a style that has one, such as "desert".')
    for (const i of run) { this.hole[i] = 1; this.walls[0][i] = this.walls[1][i] = 0 } this.gaps.push({ s, l }); this.pits.push(run)
  }
  /** A ravine across the road, running out on both sides. */
  private dig(run: number[]) {
    const L = this.line, t = landOf(this.g)?.terrain; if (!t?.stamp || run.length < 3) return; const wide = L.half[run[0]], pts = run.map((i) => ({ x: L.x[i], z: L.z[i] }))
    t.stamp(around(pts, wide + 16), (t: Grid) => t.along(pts, wide + 16, (k: number, d: number, s: number, x: number, z: number) => { const a = run[Math.min(run.length - 1, Math.round(s / L.step))], u = (x - L.x[a]) * L.dx[a] + (z - L.z[a]) * L.dz[a]; if (Math.abs(u) > L.step * 0.75) return; const deep = 6 * (1 - smooth(wide + 3, wide + 15, d)) * (0.85 + 0.15 * Math.sin(x * 0.7) * Math.cos(z * 0.6)); t.h[k] = Math.min(t.h[k], L.y[a] - deep) }))
  }
  /** What shows from afar that the road ends. */
  private edge(q: { s: number; l: number }) { const F = this.furniture, w = this.widthAt(q.s / this.length) + 1.6, geo = brink(F, w); for (const s of [q.s - 0.1, q.s + q.l + 0.1]) { const a = this.along(s), m = F.one(geo, { x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: yawOf(a.dir.x, a.dir.z) }); m.rotateZ(a.bank) } }
  private zone(o: PatchOptions) {
    pickNamed(ZONES, o.kind ?? 'ice', 'kind of patch', 'g.track → zones'); const kind = o.kind ?? 'ice', l = o.length ?? 22, s = o.t * this.length, w = Math.min(o.width ?? this.widthAt(o.t) * 0.6, this.width * 1.5); if (!(o.t >= 0 && o.t <= 1)) fail(`g.track → zones: t is ${o.t}.`, 'It is a place along the lap, from 0 at the start line to 1 once around.')
    if (!(l > 0 && w > 0)) fail(`g.track → zones: a patch of ${l} by ${w} metres is nothing.`, 'Give length and width in metres: { t: 0.3, length: 22, width: 6 }.'); const side = o.side ?? 0; this.zones.push({ s, l, side, w, kind }); const m = patch(kind, l, w, (a, u) => { const q = this.along(s + a, side + u).pos; return [q.x, q.y + 0.045, q.z] }); this.root.add(m)
  }
  /** Something opens and shuts by a rule of the game. */
  private latch(way: Way, rule: (() => boolean) | undefined, o: ConstructorParameters<typeof Latch>[2]) { if (!rule) return; if (typeof rule !== 'function') fail(`g.track: open is ${JSON.stringify(rule)}.`, 'A function that is asked on every step: open: () => g.state.low.'); way.rule = true; guard('open', () => { way.open = !!rule() }); this.latches.push(new Latch(way, rule, o)) }
  private free(x: number, z: number, r: number) { this.kept.push({ x, z, r }); landOf(this.g)?.clear?.([x, z], r) }
  /** The scenery keeps off what the game has put beside its road. */
  private giveWay() { const box = new Box3(), size = new Vector3(); for (const e of this.g.entities) { if (e.is('vehicle') || e.parent || e.data?.$zone) continue; e._true((ob) => box.setFromObject(ob)); let r = (e as any).radius ?? 1; if (!box.isEmpty()) { box.getSize(size); r = Math.max(size.x, size.z) / 2 } if (r > 60) continue; const n = this.nearest(e.pos); if (n.dist > r * 0.5) this.kept.push({ x: e.pos.x, z: e.pos.z, r: r + 1.5 }) } }
  /** Presses the road into the world's terrain, and clears the plants out of its way. */
  private carve(L: Line, lift: Float64Array, soft: boolean) {
    const w = landOf(this.g), t = w?.terrain; if (!t?.stamp) { if (!soft) warn('g.track(): the landscape cannot be shaped, so the road lies on top of it.', 'Give the points heights, [x, y, z], or use g.world() for the ground.'); return }
    const hot = this.style.molten && !soft ? this.style.verge : 0, most = L.half.reduce((a, b) => Math.max(a, b)), reach = most + 14, N = L.closed ? L.n + 1 : L.n
    // Stretches on the ground shape it; under bridges it is only kept out of the way.
    for (const deck of [false, true]) { const runs: number[][] = []; let run: number[] = [], from = 0; if (L.closed) while (from < L.n && lift[from] >= 0.6 === deck) from++; if (from === L.n) runs.push(Array.from({ length: N }, (_, i) => i % L.n)); else { for (let i = 0; i < L.n; i++) { const k = (from + i) % L.n; if (lift[k] >= 0.6 === deck) run.push(k); else if (run.length) { runs.push(run); run = [] } } if (run.length) runs.push(run) }
      for (const r of runs) if (r.length > 1) { const pts = r.map((i) => ({ x: L.x[i], z: L.z[i] })), far = deck ? most + 3 : reach; t.stamp(around(pts, far), (t: Grid) => t.along(pts, far, (k: number, d: number, s: number, x: number, z: number) => {
        const f = clamp(s / L.step, 0, r.length - 1.001), a = r[Math.floor(f)], b = r[Math.floor(f) + 1], q = f - Math.floor(f), px = lerp(L.x[a], L.x[b], q), pz = lerp(L.z[a], L.z[b], q), dx = lerp(L.dx[a], L.dx[b], q), dz = lerp(L.dz[a], L.dz[b], q), half = lerp(L.half[a], L.half[b], q); if (Math.abs((x - px) * dx + (z - pz) * dz) > 2.5) return
        const side = clamp((x - px) * -dz + (z - pz) * dx, -half - 2, half + 2), bank = lerp(L.bank[a], L.bank[b], q), top = lerp(L.y[a], L.y[b], q) - side * Math.sin(bank)
        if (deck) { t.h[k] = Math.min(t.h[k], top - 0.9); return }
        const y = top - (hot ? lerp(0.42, 0.07, smooth(half + hot - 0.7, half + hot + 0.2, d)) : lerp(0.42, 0.07, smooth(half - 1.6, half + 0.1, d))), blend = 1 - smooth(half + 1.6, reach, d); t.h[k] += (y - t.h[k]) * (soft ? Math.min(1, blend * 1.2) : blend); if (t.mask) { t.mask[k * 4 + 3] = Math.min(t.mask[k * 4 + 3], 255 * smooth(half + 0.3, half + 2.2, d)); t.mask[k * 4 + 1] = Math.min(t.mask[k * 4 + 1], 255 * smooth(half + 1, half + 4, d)) }
      })) } }
    w.soil?.woods?.way(Array.from({ length: N }, (_, i) => ({ x: L.x[i % L.n], z: L.z[i % L.n] })), most + 1.2)
    for (let i = 0; i < L.n; i += 2) w.plants?.settle?.(L.x[i], L.z[i], reach)
    for (const p of [...w.plants?.taken ?? []]) if (p.item) { const k = scan(L, { x: p.x, y: L.y[0], z: p.z }, true); if (Math.hypot(L.x[k] - p.x, L.z[k] - p.z) < L.half[k] + 2.4 + (p.r ?? 0.5)) w.plants.remove(p) }
    if (typeof w.touch === 'function') w.touch(true); else { t.finish?.(); w.ground?.paintMap?.() }
  }
  /** A simple ground for a game without a landscape. */
  private plain(y: number) {
    const L = this.line, S = this.style; let r = 0; for (let i = 0; i < L.n; i++) r = Math.max(r, Math.hypot(L.x[i], L.z[i])); const R = r + 420, N = 8, rows: P3[][] = [], up: [number, number][][] = []; for (let a = 0; a <= N; a++) { rows.push([]); up.push([]); for (let b = 0; b <= N; b++) { rows[a].push([(b / N * 2 - 1) * R, y - 0.09, (a / N * 2 - 1) * R]); up[a].push([0, 0]) } }
    const geo = strip(rows, up), m = roadMaterial({ ...S, pattern: 'asphalt' }, { length: 1e9, closed: false, grid: 0, verge: 0, feather: false }), c = geo.attributes.position.count, road = new Float32Array(c * 4), wear = new Float32Array(c * 2); m.userData.road.rQ.value.w = -1; for (let k = 0; k < c; k++) { road[k * 4] = geo.attributes.position.getX(k) + 9e3; road[k * 4 + 1] = geo.attributes.position.getZ(k); road[k * 4 + 2] = 1 } geo.setAttribute('aRoad', new BufferAttribute(road, 4)); geo.setAttribute('aWear', new BufferAttribute(wear, 2)); const mesh = new Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.noCollide = true; mesh.name = 'plain'; this.root.add(mesh)
    const Q = this.g.physics.R; this.g.physics.addWorld(Q.ColliderDesc.cuboid(R, 5, R).setTranslation(0, y - 5.09, 0))
  }
  private pave(L: Line, S: StyleDef, lift: Float64Array, kerbs: boolean, main: boolean) {
    const rows = L.closed ? L.n + 1 : L.n, land = this.land, cols: number[] = []; const C = 15
    const pos = new Float32Array(rows * C * 3), road = new Float32Array(rows * C * 4), wear = new Float32Array(rows * C * 2), kerb = (i: number, side: number) => { if (!kerbs || lift[i] > 0.6) return 0; const b = L.bend[i] * side, q = L.bend[this.wrapOf(L, i - 9)] * -side, p = L.bend[this.wrapOf(L, i + 7)] * -side; return Math.max(smooth(1 / 95, 1 / 50, b), smooth(1 / 70, 1 / 38, q), smooth(1 / 60, 1 / 32, p) * 0.9) }
    for (let r = 0; r < rows; r++) {
      const i = r % L.n, half = L.half[i], verge = main ? this.verge[i] : S.verge * 0.4, bank = L.bank[i], cb = Math.cos(bank), sb = Math.sin(bank), rx = -L.dz[i], rz = L.dx[i], deck = lift[i], v = r * L.step; const kl = kerb(i, -1), kr = kerb(i, 1), out = 0.9 + Math.max(0, verge - 0.9)
      cols.length = 0; cols.push(-half - out - 1.4, -half - out, -half - 0.9, -half - 0.45, -half, -half * 0.66, -half * 0.33, 0, half * 0.33, half * 0.66, half, half + 0.45, half + 0.9, half + out, half + out + 1.4)
      for (let c = 0; c < C; c++) {
        const u = cols[c], a = Math.abs(u) - half, k = u < 0 ? kl : kr, w = clamp(u, -half - 0.9, half + 0.9); let y = L.y[i] - w * sb + (1 - (u / half) ** 2) * (a < 0 ? 0.05 : 0), x = w * cb + (u - w)
        if (a > 0.1 && a < 0.8) y += 0.065 * k; if (land && deck < 0.6) { y -= smooth(-0.2, 0.9, a) * 0.1 * (1 - k * 0.5); if (a > 0.95) y -= c === 0 || c === C - 1 ? 1 : S.molten ? 0.12 : 0.35 } else { if (a > 0.95) y -= (a - 0.9) * 0.035 * (1 - deck); if (c === 0 || c === C - 1) { y -= deck > 0.6 ? 0.02 : 1.2; if (deck > 0.6) x = Math.sign(u) * (half + out) } }
        const j = r * C + c; pos[j * 3] = L.x[i] + rx * x; pos[j * 3 + 1] = y; pos[j * 3 + 2] = L.z[i] + rz * x; road[j * 4] = u; road[j * 4 + 1] = v; road[j * 4 + 2] = half; road[j * 4 + 3] = deck > 0.6 ? -1 : k; wear[j * 2] = main ? this.best[i] : 0; wear[j * 2 + 1] = L.bend[i]
      }
    }
    const idx: number[] = [], solid: number[] = []; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < C - 1; c++) { if (main && this.hole[r % L.n] && this.hole[(r + 1) % L.n]) continue; if ((c === 0 || c === C - 2) && lift[r % L.n] > 0.6 !== lift[(r + 1) % L.n] > 0.6) continue; const a = r * C + c, b = a + C, t = [a, a + 1, b, a + 1, b + 1, b]; idx.push(...t); if (c > (land ? 1 : 0) && c < C - (land ? 3 : 2)) solid.push(...t) }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aRoad', new BufferAttribute(road, 4)); g.setAttribute('aWear', new BufferAttribute(wear, 2)); g.setAttribute('uv', new BufferAttribute(new Float32Array(rows * C * 2), 2)); g.setIndex(idx); g.computeVertexNormals()
    if (L.closed) { const n = g.attributes.normal, last = (rows - 1) * C; for (let c = 0; c < C; c++) { _v.fromBufferAttribute(n as any, c).add(new Vector3().fromBufferAttribute(n as any, last + c)).normalize(); n.setXYZ(c, _v.x, _v.y, _v.z); n.setXYZ(last + c, _v.x, _v.y, _v.z) } } g.computeBoundingSphere()
    const mesh = new Mesh(g, roadMaterial(S, { length: L.length, closed: L.closed, grid: main ? 12 : -1, verge: S.verge, feather: land, sea: land && !!landOf(this.g)?.sea })); if (!main) mesh.material.userData.road.rQ.value.w = -1; mesh.receiveShadow = true; mesh.userData.noCollide = true; mesh.name = 'road'; mesh.renderOrder = -1; this.root.add(mesh)
    const R = this.g.physics.R; this.g.physics.addWorld(R.ColliderDesc.trimesh(pos.slice(), new Uint32Array(solid), R.TriMeshFlags.FIX_INTERNAL_EDGES))
  }
  private wrapOf(L: Line, i: number) { return L.closed ? (i % L.n + L.n) % L.n : Math.max(0, Math.min(L.n - 1, i)) }
  /** Place beside the road at sample i, u metres right of the middle. */
  private side(i: number, u: number, up = 0): P3 { const L = this.line, h = L.half[i], w = clamp(u, -h - 0.9, h + 0.9), b = L.bank[i], x = w * Math.cos(b) + u - w; let y = L.y[i] - w * Math.sin(b) + up; const X = L.x[i] - L.dz[i] * x, Z = L.z[i] + L.dx[i] * x; if (this.land && this.raised[i] < 0.5 && Math.abs(u) > h + 1) y = this.g.terrainHeight!(X, Z) + up; return [X, y, Z] }
  /** Runs of samples where a test holds, going round the start if the track does. */
  private runs(test: (i: number) => boolean): number[][] { const n = this.line.n, out: number[][] = []; let run: number[] = []; let from = 0; if (this.closed) { while (from < n && test(from)) from++; if (from === n) return [Array.from({ length: n + 1 }, (_, i) => i % n)] } for (let k = 0; k < n; k++) { const i = (from + k) % n; if (test(i)) run.push(i); else if (run.length) { out.push(run); run = [] } } if (run.length) out.push(run); return out.filter((r) => r.length > 2) }
  private bridges(lift: Float64Array, air: boolean, base: number) {
    const L = this.line, S = this.style, mat = new MeshStandardMaterial({ color: S.deck, roughness: 0.85 }), T = this.g.terrainHeight, under = this.styleName === 'neon' ? base - 9 : this.styleName === 'toy' ? base - 5 : -Infinity
    for (const run of this.runs((i) => lift[i] > 0.05 && !this.hole[i])) {
      const rows = run.map((i) => { const h = L.half[i] + this.verge[i], d = 0.75 * smooth(0.05, 0.5, lift[i]) + 0.02; return [this.side(i, h, -0.005), this.side(i, h + 0.12, -0.12), this.side(i, h + 0.12, -d), this.side(i, h * 0.62, -d - 0.5), this.side(i, -h * 0.62, -d - 0.5), this.side(i, -h - 0.12, -d), this.side(i, -h - 0.12, -0.12), this.side(i, -h, -0.005)].map((p, k, all) => k > 0 && k < 7 ? [p[0], Math.min(p[1], all[k < 4 ? 0 : 7][1] - (k === 1 || k === 6 ? 0.12 : k === 2 || k === 5 ? d : d + 0.5)), p[2]] as P3 : p) })
      const m = new Mesh(strip(rows), mat); m.castShadow = m.receiveShadow = true; m.userData.noCollide = true; m.name = 'deck'; this.root.add(m)
    }
    if (air && under === -Infinity) return; const spots: Spot[] = [], step = 9
    for (const run of this.runs((i) => lift[i] > 0.75 && !this.hole[i])) for (let k = Math.floor(run.length < 14 ? run.length / 2 : 4); k < run.length - 2; k += step) { const i = run[k], h = L.half[i], y = L.y[i] - 1.2, foot = air ? under : T ? T(L.x[i], L.z[i]) - 0.6 : base; if (y - foot < 1) continue; for (const u of [-h * 0.62, h * 0.62]) { const p = this.side(i, u); if (this.busy(p[0], p[2], i, 2.4, y - 1)) continue; spots.push({ x: p[0], y: foot, z: p[2], yaw: yawOf(L.dx[i], L.dz[i]), sy: y - foot }) } }
    this.furniture.many(this.furniture.pillar(), spots); if (air && under > -Infinity) this.abyss(under - 0.05)
  }
  /** A dark floor far below roads in the air. */
  private abyss(y: number) { const neon = this.styleName === 'neon', m = roadMaterial({ ...this.style, pattern: neon ? 'glow' : 'planks', a: neon ? '#0a0b16' : '#b98a5a', b: neon ? '#0d0f1e' : '#c99a68', glow: neon ? 5 : 0, rough: neon ? 0.3 : 0.5 }, { length: 1e9, closed: false, grid: -1, verge: 0, feather: false }), R = 700, geo = strip([-1, 1].map((a) => [-1, 1].map((b) => [b * R, y, a * R] as P3)), [-1, 1].map(() => [[0, 0], [1, 1]])), road = new Float32Array(16); for (let k = 0; k < 4; k++) road.set([geo.attributes.position.getX(k) / (neon ? 4 : 6), geo.attributes.position.getZ(k) / (neon ? 4 : 6), 1e6, 0], k * 4); geo.setAttribute('aRoad', new BufferAttribute(road, 4)); geo.setAttribute('aWear', new BufferAttribute(new Float32Array(8), 2)); m.userData.road.rQ.value.set(1e9, 0, 0, -1); const mesh = new Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.noCollide = true; this.root.add(mesh) }
  /** Does this place belong to the game? */
  private keeps(x: number, z: number, r: number) { return this.kept.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2) }
  /** Is another stretch of the road within r metres of a place (and above or below y)? */
  private busy(x: number, z: number, not: number, r: number, below = Infinity) { if (this.hole[not]) return true /* beside a gap there is nothing to stand on */; const L = this.line, far = Math.ceil(L.half[0] * 2.2 / 2); for (let i = 0; i < L.n; i += 2) { let d = Math.abs(i - not); if (this.closed) d = Math.min(d, L.n - d); if (d < far || L.y[i] > below) continue; const q = L.half[i] + r; if ((L.x[i] - x) ** 2 + (L.z[i] - z) ** 2 < q * q) return true } if (this.keeps(x, z, r)) return true; for (const c of this.cuts) for (let i = 0; i < c.line.n; i += 2) if ((c.line.x[i] - x) ** 2 + (c.line.z[i] - z) ** 2 < (c.line.half[0] + r) ** 2) return true; return false }
  private fence(kind: Barrier, lift: Float64Array) {
    const L = this.line, S = this.style, F = this.furniture, Q = this.g.physics.R, paint = S.trim, soft = kind === 'tyres' || kind === 'bales' || kind === 'stones' || kind === 'fence' || kind === 'none'
    for (const s of [0, 1] as const) { const m = s ? 1 : -1; for (const deck of [false, true]) for (const run of this.runs((i) => !!this.walls[s][i] && (soft ? lift[i] > 0.25 === deck : !deck))) {
      const k = deck && soft ? 'rail' : kind, off = (i: number) => m * (L.half[i] + this.verge[i] - 0.05 + (k === 'tyres' || k === 'bales' ? 0.4 : 0.1)), at = (i: number, d: number, up: number) => this.side(i, off(i) + m * d, up), high = k === 'wall' ? 0.95 : k === 'light' ? 1.15 : k === 'snowbank' ? 1.25 : 0.85, inner = k === 'tyres' ? -0.38 : k === 'bales' ? -0.42 : k === 'snowbank' ? -0.1 : -0.06
      // What cars meet: a smooth wall a little higher than what is seen.
      const w = run.map((i) => [at(i, inner, -0.5), at(i, inner, high + 0.9), at(i, 0.7, high + 0.9)]), wp = new Float32Array(w.flat(2)), wi: number[] = []; for (let r = 0; r < w.length - 1; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c, b = a + 3; m > 0 ? wi.push(a, a + 1, b, a + 1, b + 1, b) : wi.push(a, b, a + 1, a + 1, b, b + 1) } this.g.physics.addWorld(Q.ColliderDesc.trimesh(wp, new Uint32Array(wi), Q.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED)).setFriction(0)
      const show = (rows: P3[][], color: string, o: { metal?: number; rough?: number } = {}) => { const g = strip(m > 0 ? rows : rows.map((r) => [...r].reverse())), q = new Mesh(g, this.plainMat(color, o.rough ?? 0.6, o.metal ?? 0)); q.castShadow = q.receiveShadow = true; q.userData.noCollide = true; this.root.add(q) }, every = (metres: number, fn: (i: number, k: number, yaw: number) => void) => { const step = Math.max(1, metres / L.step); for (let r = 0, c = 0; r < run.length - 0.5; r += step, c++) { const i = run[Math.floor(r)]; fn(i, c, yawOf(L.dx[i], L.dz[i])) } }
      const between = (metres: number, fn: (p: P3, k: number, yaw: number) => void, d = 0) => { let left = 0, c = 0; for (let r = 0; r < run.length - 1; r++) { const a = at(run[r], d, 0), b = at(run[r + 1], d, 0), l = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = yawOf(b[0] - a[0], b[2] - a[2]); while (left < l) { const f = left / l; fn([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)], c++, yaw); left += metres } left -= l } }
      if (k === 'rail') { show(run.map((i) => [at(i, 0.02, 0.36), at(i, -0.07, 0.42), at(i, -0.07, 0.5), at(i, 0.0, 0.56), at(i, -0.07, 0.62), at(i, -0.07, 0.7), at(i, 0.02, 0.76), at(i, 0.05, 0.76), at(i, 0.05, 0.36)]), '#cfd4db', { metal: 0.85, rough: 0.38 }); const posts: Spot[] = []; every(4, (i, _, yaw) => { const p = at(i, 0, 0); posts.push({ x: p[0], y: p[1], z: p[2], yaw: yaw + (m > 0 ? Math.PI : 0) }) }); F.many(F.post('rail'), posts) }
      else if (k === 'wall') { show(run.map((i) => [at(i, -0.12, -0.05), at(i, -0.1, 0.18), at(i, 0.02, 0.36), at(i, 0.06, high), at(i, 0.12, high + 0.03), at(i, 0.26, high + 0.03), at(i, 0.32, high), at(i, 0.4, -0.05)]), '#c3c6cc', { rough: 0.9 }); show(run.map((i) => [at(i, 0.035, 0.56), at(i, 0.052, 0.84)]), paint[0], { rough: 0.5 }) }
      else if (k === 'fence') { for (const y of [0.42, 0.8]) show(run.map((i) => [at(i, 0, y - 0.08), at(i, -0.05, y - 0.07), at(i, -0.05, y + 0.07), at(i, 0, y + 0.08)]), '#a4784a', { rough: 0.85 }); const posts: Spot[] = []; between(2.4, (p, _, yaw) => posts.push({ x: p[0], y: p[1], z: p[2], yaw: yaw + (m > 0 ? Math.PI : 0) }), 0.04); F.many(F.post('fence'), posts) }
      else if (k === 'snowbank') show(run.map((i, r) => { const e = Math.sin(r * 0.9) * 0.1 + Math.sin(r * 0.37 + s) * 0.14; return [at(i, -0.55, -0.12), at(i, -0.25, 0.4 + e * 0.5), at(i, 0.2, 0.95 + e), at(i, 0.9, 1.15 + e), at(i, 1.7, 0.8 + e), at(i, 2.6, -0.2)] }), S.side[1], { rough: 0.9 })
      else if (k === 'light') { const rows = run.map((i) => [at(i, 0, 0), at(i, 0, high)]), uv = run.map((_, r) => [[r * L.step, 0], [r * L.step, 1]] as [number, number][]), q = new Mesh(strip(rows, uv), beamMaterial(S.trim[s])); q.userData.noCollide = true; q.renderOrder = 2; this.root.add(q); show(run.map((i) => [at(i, -0.14, -0.02), at(i, -0.1, 0.12), at(i, 0.16, 0.12), at(i, 0.2, -0.1)]), S.deck, { rough: 0.4, metal: 0.4 }) }
      else if (k === 'tyres') { const l: Spot[] = []; between(0.78, (p, c, yaw) => l.push({ x: p[0], y: p[1] - 0.03, z: p[2], yaw, color: Math.floor(c / 3) % 2 ? paint[1] : paint[0] })); F.many(F.tyreStack(), l, { far: F.tyreStack(true) }) }
      else if (k === 'bales') { const l: Spot[] = []; between(1.36, (p, c, yaw) => l.push({ x: p[0], y: p[1] - 0.03, z: p[2], yaw: yaw + Math.sin(c * 7.3) * 0.08 })); F.many(F.bale(), l) }
      else if (k === 'blocks') { const l: Spot[] = []; between(1.92, (p, c, yaw) => l.push({ x: p[0], y: p[1] - 0.02, z: p[2], yaw, color: paint[c % 3] }), 0.2); F.many(F.blockPiece(), l) }
      else if (k === 'stones') { const l: Spot[] = []; between(1.5, (p, c, yaw) => l.push({ x: p[0], y: p[1] - 0.05, z: p[2], yaw: yaw + c * 2.1, s: 0.8 + 0.35 * Math.abs(Math.sin(c * 5.7)) }), 0.35); F.many(F.boulder(3), l) }
    } }
  }
  private mats = new Map<string, MeshStandardMaterial>()
  private plainMat(c: string, rough: number, metal: number) { const k = `${c}${rough}${metal}`; let m = this.mats.get(k); if (!m) this.mats.set(k, m = new MeshStandardMaterial({ color: c, roughness: rough, metalness: metal })); return m }
  private branch(o: ShortcutOptions) {
    const w = o.width ?? 6, S = pickNamed(STYLES, o.style ?? 'dirt', 'track style', 'g.track → shortcuts'), L = this.line; if (!(o.from >= 0 && o.from < 1 && o.to >= 0 && o.to <= 1 && o.from !== o.to)) fail(`g.track → shortcuts: from ${o.from} to ${o.to} does not work.`, 'Both are places along the lap, 0..1: { from: 0.3, to: 0.45 }.')
    const A = this.at(o.from), B = this.at(o.to), mid = (o.points ?? []).map((p) => toVec(p, new Vector3(), undefined, 'g.track → shortcuts points')), first = mid[0] ?? B.pos, last = mid[mid.length - 1] ?? A.pos, sa = Math.sign(_v.copy(first).sub(A.pos).dot(A.right)) || 1, sb = Math.sign(_v.copy(last).sub(B.pos).dot(B.right)) || 1
    const ha = A.width / 2, hb = B.width / 2, at = (a: TrackSpot, side: number, d: number) => a.pos.clone().addScaledVector(a.right, side).addScaledVector(a.dir, d), pts: Vector3[] = [at(A, sa * (ha - w * 0.62), 0), at(A, sa * (ha - w * 0.25), 9), ...mid, at(B, sb * (hb - w * 0.25), -9), at(B, sb * (hb - w * 0.62), 0)], T = this.g.terrainHeight
    const given = (o.points ?? []).some((p) => Array.isArray(p) && p.length === 3), { line } = makeLine({ points: pts.map((p, i) => ({ x: p.x, y: T && !given ? T(p.x, p.z) : i < 2 ? A.pos.y : i > pts.length - 3 ? B.pos.y : given ? p.y : lerp(A.pos.y, B.pos.y, i / (pts.length - 1)), z: p.z })), closed: false, width: w, banking: 0, hills: 0, seed: 1, clear: 5 })
    // Ends meet the road; the middle dips just under its edge so the two surfaces do not fight.
    for (let i = 0; i < line.n; i++) { const k = scan(L, { x: line.x[i], y: line.y[i], z: line.z[i] }, true), d = Math.hypot(L.x[k] - line.x[i], L.z[k] - line.z[i]), h = L.half[k], f = 1 - smooth(h - 0.5, h + 9, d); project(L, { x: line.x[i], z: line.z[i] }, k, _n); line.y[i] = lerp(line.y[i], L.y[k] - clamp(_n.side, -h, h) * Math.sin(L.bank[k]) - 0.035, f) }
    const long = ((o.to - o.from + 1) % 1) * this.length; if (line.length > long * 0.93) warn(`g.track → shortcuts: from ${+o.from.toFixed(3)} to ${+o.to.toFixed(3)} is ${Math.round(line.length)} m long, and the road there ${Math.round(long)} m.`, 'It should cut a bend: move from and to to both sides of one, or write shortcuts: 1 and a good place is found.')
    // What it saves, less what a slower surface takes away again.
    const cut: Branch = { line, from: o.from, to: o.to, style: S, open: true, gain: long - line.length * (S.on === 'dirt' || S.on === 'packed' ? 1.02 : 1) }; this.cuts.push(cut)
    if (o.open) { const n = line.n, i = Array.from({ length: n >> 1 }, (_, k) => k).find((k) => { const q = scan(L, { x: line.x[k], y: line.y[k], z: line.z[k] }, true); return Math.hypot(L.x[q] - line.x[k], L.z[q] - line.z[k]) > L.half[q] + w / 2 + 1.4 }) ?? n >> 2; this.latch(cut, o.open, mouth(this.g, this.furniture, (side) => { const a = spot(line, i / (n - 1), side); return { pos: a.pos, yaw: yawOf(a.dir.x, a.dir.z) } }, w)) }
    for (const [t, s] of [[o.from, sa], [o.to, sb]] as const) { const c = Math.round(t * L.n), dir = t === o.from ? 1 : -1; for (let k = -2; k <= Math.ceil((w + 9) / 2) + 2; k++) this.walls[s > 0 ? 1 : 0][this.wrap(c + k * dir)] = 0 }
  }
  /** Places where a straight line saves a second or so, clear of every other stretch and of water. */
  private findCuts(count: number): ShortcutOptions[] {
    const L = this.line, n = L.n, h = this.width / 2, T = this.g.terrainHeight, sea = landOf(this.g)?.level ?? -Infinity, all: { from: number; to: number; save: number }[] = [], out: { from: number; to: number }[] = []
    for (let i = Math.round(24 / L.step); i < n - 20; i += 4) for (let j = i + Math.round(50 / L.step); j < Math.min(n - Math.round(24 / L.step), i + n * 0.3); j += 4) {
      const dx = L.x[j] - L.x[i], dz = L.z[j] - L.z[i], d = Math.hypot(dx, dz), road = (j - i) * L.step; if (d < 26 || d > road * 0.86 || road - d < 14 || road - d > 60 || this.raised[i] > 0.3 || this.raised[j] > 0.3) continue
      if ((dx * L.dx[i] + dz * L.dz[i]) / d < 0.2 || (dx * L.dx[j] + dz * L.dz[j]) / d < 0.2 || Math.abs(L.y[i] - L.y[j]) > d * 0.16) continue
      let ok = true; for (let s = h + 7; s < d - h - 7 && ok; s += 4) { const x = L.x[i] + dx * s / d, z = L.z[i] + dz * s / d; if (T && T(x, z) < sea + 0.4) ok = false; for (let k = 0; k < n; k += 2) if ((L.x[k] - x) ** 2 + (L.z[k] - z) ** 2 < (h + 4.5) ** 2) { ok = false; break } }
      if (ok) all.push({ from: i / n, to: j / n, save: road - d })
    }
    all.sort((a, b) => Math.abs(a.save - 32) - Math.abs(b.save - 32)); for (const c of all) { if (out.length >= count) break; if (!out.some((o) => c.from < o.to + 0.05 && c.to > o.from - 0.05)) out.push({ from: c.from, to: c.to }) } return out
  }
  private pad(o: PadOptions) {
    const s = o.t * this.length, side = o.side ?? 0, w = (o.width ?? 3.4) / 2, l = (o.length ?? 7) / 2, rows: P3[][] = [], uv: [number, number][][] = []; for (let r = 0; r <= 8; r++) { const a = this.along(s + (r / 8 * 2 - 1) * l), row: P3[] = [], q: [number, number][] = []; for (let c = 0; c <= 4; c++) { const p = a.pos.clone().addScaledVector(a.right, side + (c / 4 * 2 - 1) * w).addScaledVector(a.up, 0.055); row.push([p.x, p.y, p.z]); q.push([c / 4, r / 8]) } rows.push(row.reverse()); uv.push(q.reverse()) }
    const m: Mesh = new Mesh(strip(rows, uv), this.padMat ??= padMaterial(this.style.glow ? this.style.trim[0] : '#ff6a00', this.style.glow ? this.style.trim[1] : '#ffd21f')); m.renderOrder = 2; m.userData.noCollide = true; m.name = 'pad'; this.root.add(m); const pad: Track['pads'][number] = { s, side, w, l, pos: this.along(s, side).pos, open: true }; this.pads.push(pad); this.latch(pad as Way, o.open, { show: (k) => { m.material = k > 0.5 ? this.padMat! : this.offMat ??= padOff() } })
  }
  private padMat?: ReturnType<typeof padMaterial>; private offMat?: MeshStandardMaterial
  private ramp(o: RampOptions) {
    const s = o.t * this.length, side = o.side ?? 0, w = (o.width ?? Math.min(7, this.width * 0.55)) / 2, l = o.length ?? 7.5, h = o.height ?? 1.5, N = 9, top: P3[][] = [], uv: [number, number][][] = []; const whole = new Object3D(); let mid = new Vector3(); this.root.add(whole)
    for (let r = 0; r <= N; r++) { const f = r / N, a = this.along(s + f * l), y = h * f ** 1.35 + 0.03, row: P3[] = [], q: [number, number][] = []; for (let c = 0; c <= 2; c++) { const p = a.pos.clone().addScaledVector(a.right, side + (c - 1) * w).addScaledVector(a.up, y); row.push([p.x, p.y, p.z]); q.push([c / 2, f]) } top.push(row.reverse()); uv.push(q.reverse()); if (r === 0) mid = a.pos }
    const m = new Mesh(strip(top, uv), new MeshStandardMaterial({ color: this.style.trim[2], roughness: 0.45 })); m.castShadow = m.receiveShadow = true; m.userData.noCollide = true; whole.add(m); const over = new Mesh(strip(top.map((r) => r.map((p) => [p[0], p[1] + 0.03, p[2]] as P3)), uv), this.padMat ??= padMaterial('#ff6a00', '#ffd21f')); over.renderOrder = 2; over.userData.noCollide = true; whole.add(over)
    const base = (p: P3, r: number): P3 => { const f = r / N; return [p[0], p[1] - h * f ** 1.35 - 0.3, p[2]] }, skirt = (c: number) => strip(top.map((r, k) => c ? [base(r[c], k), r[c]] : [r[c], base(r[c], k)])), wall = this.plainMat(this.style.trim[0], 0.5, 0); for (const c of [0, 2]) { const q = new Mesh(skirt(c), wall); q.castShadow = true; q.userData.noCollide = true; whole.add(q) } const e = top[N], back = new Mesh(strip([[...e], e.map((p) => base(p, N))]), wall); back.castShadow = true; back.userData.noCollide = true; whole.add(back)
    const flat = new Float32Array(top.flat(2)), idx: number[] = []; for (let r = 0; r < N; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1) } const body = this.g.physics.addWorld(this.g.physics.R.ColliderDesc.trimesh(flat, new Uint32Array(idx))), way: Track['ramps'][number] = { s, side, w, l, h, pos: mid, open: true }; this.ramps.push(way)
    // Shut, it lies under the road.
    this.latch(way as Way, o.open, { step: (k) => { body.setTranslation({ x: 0, y: -(1 - k) * (h + 0.1), z: 0 }); body.setEnabled(k > 0.05) }, show: (k) => { whole.position.y = -(1 - k) * (h + 0.1); whole.visible = k > 0.02 } })
  }
  /** Is this sample inside a tunnel? */ covered(s: number, by = 0) { return this.tunnels.some((t) => { const d = this.closed ? ((s - t.from) % this.length + this.length) % this.length : s - t.from; return d > -by && d < t.to - t.from + by || this.closed && d > this.length - by }) }
  private cover(i: number) {
    const L = this.line, rows = Array.from({ length: 19 }, (_, k) => this.wrap(i + k)), S = this.style, wide = (j: number) => L.half[j] + this.verge[j] + 0.35, at = (j: number, u: number, up: number) => this.side(j, u, up); this.tunnels.push({ from: i * L.step, to: (i + 18) * L.step })
    const kind = TUNNELS[this.styleName], cold = kind === 'ice', light = S.glow && kind === 'hoops' ? S.trim[1] : cold ? '#8fe6ff' : kind === 'glass' ? '#c9f6ff' : this.styleName === 'lava' ? '#ff7a1f' : this.styleName === 'jungle' ? '#7dffb0' : '#ffd9a0'
    for (const m of tunnel(kind, rows, at, wide, { wall: this.styleName === 'jungle' ? '#6f7560' : this.styleName === 'desert' ? '#c07a48' : S.deck, trim: S.trim[0], light, stripes: this.styleName === 'candy' ? ['#fdf6f8', '#f08fb4'] : this.styleName === 'toy' ? ['#2f7de0', '#ffd21f'] : undefined })) this.root.add(m)
    const land = landOf(this.g) as any; for (let r = 0; r < rows.length; r += 2) land?.clear?.([L.x[rows[r]], L.z[rows[r]]], wide(rows[r]) + (kind === 'rock' || cold ? 4.5 : 1.8))
    for (const k of [4, 13]) { const p = at(rows[k], 0, 4.6); this.g.light({ pos: p, color: light, power: 2.4, range: 17 }) } if (kind === 'hoops') return
    // Its walls, and before each mouth two that lead in: whoever comes along the grass is guided through instead of ending at the edge.
    const Q = this.g.physics.R, wall = (p: P3[], m: number) => { const idx: number[] = []; for (let a = 0; a < p.length - 2; a += 2) idx.push(...(m > 0 ? [a, a + 1, a + 2, a + 1, a + 3, a + 2] : [a, a + 2, a + 1, a + 1, a + 2, a + 3])); this.g.physics.addWorld(Q.ColliderDesc.trimesh(new Float32Array(p.flat()), new Uint32Array(idx), Q.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED)).setFriction(0) }, posts: Spot[] = []
    for (const m of [1, -1]) {
      wall(rows.flatMap((j) => [at(j, m * (wide(j) - 0.12), -0.6), at(j, m * (wide(j) - 0.12), 3.4)]), m)
      for (const e of [-1, 1]) { const l: P3[] = []; for (let k = 0; k <= 7; k++) { const j = this.wrap(e < 0 ? i - 7 + k : i + 18 + 7 - k); if (this.raised[j] > 0.4) continue; const f = 1 - k / 7, u = m * (wide(j) - 0.12 + f * f * 6.5), p = at(j, u, 0); l.push([p[0], p[1] - 0.6, p[2]], [p[0], p[1] + 2.4, p[2]]); if (k < 7) posts.push({ x: p[0], y: p[1] - 0.05, z: p[2], yaw: yawOf(L.dx[j], L.dz[j]), s: 1.9 - f * 0.5, color: S.trim[k % 2 ? 1 : 0] }) } if (l.length > 3) wall(l, e < 0 ? m : -m) }
    }
    this.furniture.many(S.barrier === 'tyres' ? this.furniture.tyreStack() : S.barrier === 'blocks' ? this.furniture.blockPiece() : cold ? this.furniture.shape((s) => s.put(egg(0.75, 0.5, 0.8, { seg: 12 }), 'white', { at: [0, 0.2, 0] })) : this.furniture.boulder(2), posts)
  }
  private decorate(amount: number, base: number, air: boolean) {
    const L = this.line, S = this.style, F = this.furniture, rng = new Rng(`scenery/${this.g.seed}`), T = this.g.terrainHeight, foot = (x: number, z: number) => T ? T(x, z) : base - 0.09, sea = landOf(this.g)?.level, wet = (p: P3) => typeof sea === 'number' && !!T && T(p[0], p[2]) < sea + 0.1, out = (i: number) => L.half[i] + this.verge[i]
    // The arch and its lights.
    if (this.closed) {
      const a = this.at(0), yaw = yawOf(a.dir.x, a.dir.z), w = out(0) * 2 - 0.4; F.one(F.arch(w), { x: a.pos.x, y: Math.min(a.pos.y, air ? a.pos.y : foot(a.pos.x, a.pos.z) + 0.2) - 0.05, z: a.pos.z, yaw }); const lamp = F.startLamp()
      for (const k of [-1, 0, 1]) { const m = new MeshStandardMaterial({ color: '#3a1512', roughness: 0.3, emissive: '#ff2a1a', emissiveIntensity: 0 }); this.lamps.push(m); const p = a.pos.clone().addScaledVector(a.right, k * 0.85); for (const f of [1, -1]) { const q = new Mesh(lamp, m); q.position.set(p.x - a.dir.x * 0.16 * f, a.pos.y + 4.75, p.z - a.dir.z * 0.16 * f); q.rotation.y = yaw + (f > 0 ? Math.PI : 0); q.userData.noCollide = true; F.root.add(q) } }
    }
    // Streets have a town around them, toy tracks a floor full of toys.
    const tall: { x: number; z: number; r: number }[] = [], site: Site = {
      along: (step, away) => { const l: { x: number; z: number; yaw: number }[] = []; for (let i = 0; i < L.n; i += Math.round(step / L.step)) for (const m of [1, -1]) { const p = this.side(i, m * (out(i) + away)); l.push({ x: p[0], z: p[2], yaw: yawOf(-L.dz[i] * m, L.dx[i] * m) }) } return l },
      clear: (x, z) => { let d = Infinity; for (let i = 0; i < L.n; i += 2) d = Math.min(d, Math.hypot(L.x[i] - x, L.z[i] - z) - out(i)); for (const q of tall) d = Math.min(d, Math.hypot(q.x - x, q.z - z) - q.r); for (const q of this.kept) d = Math.min(d, Math.hypot(q.x - x, q.z - z) - q.r); for (const c of this.cuts) for (let i = 0; i < c.line.n; i += 2) d = Math.min(d, Math.hypot(c.line.x[i] - x, c.line.z[i] - z) - c.line.half[0] - 1); return d }, ground: foot,
    }
    // Something tall dead ahead of every big bend, each of them different: that is how a lap is remembered.
    const all = LANDMARKS[this.styleName], bends = this.runs((i) => Math.abs(L.bend[i]) > 1 / 75).filter((r) => r.length * L.step * Math.abs(L.bend[r[r.length >> 1]]) > 0.55), tones2 = [S.trim[0], S.trim[2], '#ffc814', '#1f8fe5', '#e5262b', '#1fa850'], clearing = (this.g as any)._world ?? landOf(this.g)
    let big = 0; for (const run of bends) {
      if (big >= Math.min(all.length, Math.round(6 * amount))) break; const c = run[0], e = this.wrap(c - 6), kind = all[big], r = ROOM[kind], turn = L.bend[run[run.length >> 1]] > 0 ? 1 : -1; let done = false
      for (const far of [42, 52, 62, 34, 74, 88, 104]) { for (const off of [0, -8, 8, -16]) { const x = L.x[c] + L.dx[e] * far + L.dz[e] * off * turn, z = L.z[c] + L.dz[e] * far - L.dx[e] * off * turn; if (site.clear(x, z) < r + 3 || tall.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + 34)) continue; const afloat = typeof sea === 'number' && !!T && T(x, z) < sea + 0.3
        tall.push({ x, z, r }); (clearing as any)?.clear?.([x, z], r + 1); if (afloat) F.many(F.boulder(5), [{ x, y: (sea as number) - 2.6, z, yaw: far, s: r * 1.5, sy: 0.62 }]); const m = landmark(F, kind, { x, y: air ? L.y[c] - 7 : Math.max(foot(x, z), afloat ? sea! + 1.1 : -1e9) - 0.25, z, yaw: yawOf(-L.dx[e], -L.dz[e]) }, tones2[big % tones2.length]); if (m) this.turning.push(m); const wide = FOOT[kind], Q = this.g.physics.R; if (wide && !air) this.g.physics.addWorld(Q.ColliderDesc.cylinder(8, wide).setTranslation(x, foot(x, z) + 6, z)); big++; done = true; break } if (done) break }
    }
    if (this.turning.length) this.g.frame((dt) => { for (const m of this.turning) if (m.name === 'landmark planet') m.rotateY(dt * 0.12); else m.rotateZ(dt * (m.name === 'landmark mill' ? 0.5 : 0.16)) })
    if (this.styleName === 'city' || this.styleName === 'neon') this.root.add(towers(skyline(site, rng, this.styleName === 'neon'), this.styleName === 'neon' ? [S.trim[0], S.trim[1]] : undefined)); else if (this.styleName === 'toy') toys(F, site, rng, Math.round(48 * amount))
    // Boards with arrows outside sharp corners, where drivers look as they arrive.
    const boards: [Spot[], Spot[]] = [[], []]; for (const run of this.runs((i) => Math.abs(L.bend[i]) > 1 / 48)) { const c = run[Math.floor(run.length * 0.4)], right = L.bend[c] > 0, m = right ? -1 : 1, n = Math.min(4, 1 + Math.floor(run.length / 7)); for (let k = 0; k < n; k++) { const i = run[Math.min(run.length - 1, Math.floor(run.length * (n === 1 ? 0.4 : 0.15 + 0.6 * k / (n - 1))))], e = this.wrap(i - 7), p = this.side(i, m * (out(i) + 1.5)); if (this.busy(p[0], p[2], i, 0.5)) continue; boards[right ? 0 : 1].push({ x: p[0], y: (this.raised[i] > 0.5 ? L.y[i] : foot(p[0], p[2])) - 0.02, z: p[2], yaw: yawOf(-L.dx[e] * 0.75 - L.dx[i] * 0.25, -L.dz[e] * 0.75 - L.dz[i] * 0.25) }) } }
    if (boards[0].length || boards[1].length) { const g0 = F.arrowBoard(); F.many(g0, boards[0]); if (boards[1].length) { const g1 = g0.clone(), p = g1.attributes.position, q = g1.attributes.normal, i = g1.index!; for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); q.setX(k, -q.getX(k)) } for (let k = 0; k < i.count; k += 3) { const a = i.getX(k + 1); i.setX(k + 1, i.getX(k + 2)); i.setX(k + 2, a) } F.many(g1, boards[1]) } }
    // Posts along the edge, close together in bends: left in one colour, right in the other.
    if (S.lamps !== 'stake') { const l: Spot[] = []; for (const m of [1, -1]) for (let i = 4, k = 0; i < L.n - 2; k++) { const b = Math.max(Math.abs(L.bend[i]), Math.abs(L.bend[this.wrap(i + 6)])); if (!this.covered(i * L.step, 2)) { const p = this.side(i, m * (L.half[i] + (S.barrier === 'light' || this.verge[i] < 1.3 ? 0.35 : 1.15))); if (!this.busy(p[0], p[2], i, 0.4) && !wet([p[0], p[1], p[2]])) l.push({ x: p[0], y: p[1] - 0.12, z: p[2], yaw: yawOf(-L.dx[i], -L.dz[i]), color: m > 0 ? '#ff3b2f' : '#ffb100' }) } i += b > 1 / 70 ? 4 : 11 } F.many(marker(F), l, { shadow: false }) }
    // Stands with people: by the start and outside a few corners.
    const stands: Spot[] = [], crowd: Spot[] = [], full = this.g.render.quality.name === 'low' ? 0.4 : 0.82, tones = [...S.trim, '#ffce3a', '#4aa3ff', '#ff7b6b', '#7bd389', '#ffffff', '#b98cff']
    // What a visitor's device affords never decides where something solid stands: crowds have dice of their own.
    const folk = new Rng('crowd'), people = !!S.biome || this.styleName === 'city' || this.styleName === 'toy', block = (p: P3, yaw: number, w: number, h: number, d: number) => { const q = this.g.physics.R; this.g.physics.addWorld(q.ColliderDesc.cuboid(w, h, d).setTranslation(p[0], p[1] + h, p[2]).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })).setFriction(0.1) }
    const place = (i: number, m: number) => { const d = out(i) + 4.6, p = this.side(i, m * d); if (this.raised[i] > 0.4 && !air || this.covered(i * L.step, 8) || tall.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < q.r + 7) || this.busy(p[0], p[2], i, 6.5) || wet(p)) return; for (const q of stands) if (Math.hypot(q.x - p[0], q.z - p[2]) < 11) return; const X = -L.dz[i] * -m, Z = L.dx[i] * -m, yaw = yawOf(X, Z), ys = [-4, 4].flatMap((a) => [0, -4].map((b) => foot(p[0] + L.dx[i] * a + X * b, p[2] + L.dz[i] * a + Z * b))), y = air ? L.y[i] - 0.4 : Math.max(...ys) - 0.12; if (!air && Math.max(...ys) - Math.min(...ys) > 2.6) return; stands.push({ x: p[0], y, z: p[2], yaw }); if (people) this.crowds.push(new Vector3(p[0], y + 2, p[2])); if (people) block([p[0] - X * 1.8, y, p[2] - Z * 1.8], yaw, 4.6, 3.2, 2.5); for (let r = 0; r < 5; r++) for (let k = 0; k < 13; k++) if (folk.next() < full) { const a = (k - 6) * 0.66 + folk.range(-0.08, 0.08), b = -r * 0.92 - 0.1; crowd.push({ x: p[0] + X * b + Z * a, y: y + 0.62 + r * 0.62, z: p[2] + Z * b - X * a, yaw: yaw + folk.range(-0.3, 0.3), s: folk.range(0.92, 1.12), color: folk.pick(tones) }) } }
    const many = Math.round(6 * amount), near = [6, 12, -6, 18, -12, 24]; for (let k = 0; k < Math.min(many, near.length); k++) place(this.wrap(Math.round(near[k] / 2)), k % 2 ? 1 : -1); for (const run of this.runs((i) => Math.abs(L.bend[i]) > 1 / 60)) { if (stands.length >= many) break; if (rng.next() < 0.45) place(run[Math.floor(run.length / 2)], L.bend[run[0]] > 0 ? -1 : 1) }
    if (people) { F.many(F.stand(), stands); F.many(F.person(), crowd, { mat: 'crowd', shadow: false, far: F.person(true) }) }
    const stage: Stage = {
      g: this.g, F, S, L, rng, name: this.styleName, amount, air, low: this.g.render.quality.name === 'low', length: this.length, sea: typeof sea === 'number' ? sea : undefined, out, foot, wet, clear: site.clear, side: (i, u, up) => this.side(i, u, up), walled: (i, m) => !!this.walls[m > 0 ? 1 : 0][i], block, open: (x, z, r) => (clearing as any)?.clear?.([x, z], r),
      high: (i) => this.raised[i] > 0.4 && !air, watch: (p) => { this.crowds.push(new Vector3(...p)) }, free: (i, p, r, bridge) => !(!bridge && this.raised[i] > 0.4 && !air || this.covered(i * L.step, 8) || wet(p) || tall.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < q.r + r) || stands.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 6 + r) || this.busy(p[0], p[2], i, r)),
      straights: (count, need, gap) => this.straights(count, need, [0, ...this.ramps.map((r) => r.s), ...this.tunnels.flatMap((t) => [t.from, (t.from + t.to) / 2, t.to])], gap),
    }
    gates(stage); if (people) fans(stage, tones); if (this.styleName === 'city') street(stage)
    const move = movers(stage); if (move) this.g.frame((dt) => move(this.g.time, dt))
    // Flags by the start, banners on long straights, lamps all along.
    const flags: Spot[] = []; if (S.biome || this.styleName === 'city') for (let k = -5; k <= 7; k++) { if (k === 0) continue; const i = this.wrap(k * 4); for (const m of [1, -1]) { const p = this.side(i, m * (out(i) + 1.6)); if (this.raised[i] > 0.4 || stands.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 6) || this.busy(p[0], p[2], i, 1) || wet(p)) continue; flags.push({ x: p[0], y: foot(p[0], p[2]) - 0.05, z: p[2], yaw: 0.6 + rng.range(-0.15, 0.15), color: S.trim[(k + 9) % 2 ? 0 : 2] }) } } F.many(F.flag(), flags, { mat: 'flag' })
    const signs: [Spot[], Spot[]] = [[], []]; if (S.biome && this.styleName !== 'jungle') for (const t of this.straights(Math.round(7 * amount), 16, [0], 40)) { const i = Math.floor(t * L.n), m = rng.chance(0.5) ? 1 : -1, d = out(i) + 0.7, p = this.side(i, m * d); if (this.raised[i] > 0.3 || this.covered(i * L.step, 6) || this.busy(p[0], p[2], i, 1) || wet(p)) continue; signs[m > 0 ? 1 : 0].push({ x: p[0], y: foot(p[0], p[2]) - 0.02, z: p[2], yaw: yawOf(L.dz[i] * m, -L.dx[i] * m) }) } signs.forEach((l, k) => F.many(F.banner(k === 1), l, { shadow: false }))
    if (S.lamps) { const l: Spot[] = [], dark = this.g.render.sunPower < 1.2, kind = S.lamps; for (let k = 0, i = 6; i < L.n - 3; i += kind === 'stake' ? 3 : kind === 'torch' ? 7 : 11, k++) { const m = k % 2 ? 1 : -1, d = kind === 'stake' ? L.half[i] + 0.4 : out(i) + (kind === 'neon' ? 0.9 : 0.8), p = this.side(i, m * d); if (this.busy(p[0], p[2], i, 0.8) || this.covered(i * L.step, 3) || stands.some((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 6) || wet(p)) continue; const y = this.raised[i] > 0.4 ? L.y[i] - 0.3 : foot(p[0], p[2]) - 0.05; l.push({ x: p[0], y, z: p[2], yaw: yawOf(L.dz[i] * m, -L.dx[i] * m) }); if (kind !== 'stake' && (dark || kind === 'neon')) this.g.light({ pos: [p[0] + L.dz[i] * m * 1.8, y + (kind === 'torch' ? 2.5 : 4.4), p[2] - L.dx[i] * m * 1.8], color: kind === 'neon' ? S.trim[k % 2] : kind === 'torch' ? '#ff9a3c' : '#ffe2b0', power: kind === 'neon' ? 2.2 : 1.6, range: kind === 'torch' ? 11 : 17, flicker: kind === 'torch' ? 0.5 : 0 }) } F.many(F.lamp(kind), l, { shadow: kind !== 'stake' }) }
  }
}
const _n: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }
/** Interpolates a line at t, side metres to the right. */
export function spot(L: Line, t: number, side: number): TrackSpot {
  const f = t * (L.closed ? L.n : L.n - 1), i = Math.min(L.n - 1, Math.floor(f)), j = L.closed ? (i + 1) % L.n : Math.min(L.n - 1, i + 1), q = f - i, m = (a: Float64Array) => lerp(a[i], a[j], q), dir = new Vector3(m(L.dx), m(L.rise), m(L.dz)).normalize(), bank = m(L.bank), flat = new Vector3(-dir.z, 0, dir.x).normalize(), right = flat.multiplyScalar(Math.cos(bank)); right.y = -Math.sin(bank); const up = new Vector3().crossVectors(right, dir).normalize()
  return { pos: new Vector3(m(L.x), m(L.y), m(L.z)).addScaledVector(right, side), dir, right, up, width: m(L.half) * 2, bank }
}
/** Walks from a sample to the nearest one. */
export function climb(L: Line, p: { x: number; z: number }, i: number): number {
  const d = (k: number) => (L.x[k] - p.x) ** 2 + (L.z[k] - p.z) ** 2, w = (k: number) => L.closed ? (k + L.n) % L.n : Math.max(0, Math.min(L.n - 1, k)); i = w(i); let b = d(i)
  for (let s = 0; s < 14; s++) { const a = w(i + 1), c = w(i - 1), da = d(a), dc = d(c); if (da < b && da <= dc) { i = a; b = da } else if (dc < b) { i = c; b = dc } else break } return i
}
function scan(L: Line, p: { x: number; y: number; z: number }, flat = false): number { let i = 0, b = Infinity; const v = flat ? 0 : 5; for (let k = 0; k < L.n; k++) { const d = (L.x[k] - p.x) ** 2 + (L.z[k] - p.z) ** 2 + (L.y[k] - p.y) ** 2 * v; if (d < b) { b = d; i = k } } return i }
/** Exact place beside sample i. */
export function project(L: Line, p: { x: number; z: number }, i: number, out: TrackNear) {
  const f = (p.x - L.x[i]) * L.dx[i] + (p.z - L.z[i]) * L.dz[i], s = clamp(f / L.step, -0.75, 0.75); let k = i + s; if (L.closed && k < 0) k += L.n; k = Math.max(0, k); const q = L.closed ? (i + (s < 0 ? -1 : 1) + L.n) % L.n : Math.max(0, Math.min(L.n - 1, i + (s < 0 ? -1 : 1))), a = Math.abs(s), dx = lerp(L.dx[i], L.dx[q], a), dz = lerp(L.dz[i], L.dz[q], a), x = lerp(L.x[i], L.x[q], a), z = lerp(L.z[i], L.z[q], a), l = Math.hypot(dx, dz) || 1
  out.i = i; out.t = k / (L.closed ? L.n : L.n - 1); out.side = ((p.x - x) * -dz + (p.z - z) * dx) / l
}
function sky(g: Game, S: StyleDef, time?: string | number) { const f = (g as any).sky; if (typeof f !== 'function') return; if (time !== undefined) { f({ time }); return } try { S.time === 'space' ? f({ space: true }) : f(S.time ? { time: S.time } : {}) } catch { f(S.time ? { time: 21 } : {}) } }

declare module '../game' {
  interface Game {
    /** A race track with road, kerbs, barriers, arch and crowd: g.track({ style: 'beach' }) invents one; give points for your own. It cuts into g.world()'s hills and bridges itself. */
    track(o?: TrackOptions): Track
  }
}
/** @internal adds g.track; the racing part calls it */
export function installTrack(g: Game) {
  const G = g as any, make = G.world; if (typeof make === 'function') G.world = Object.assign((o?: any) => { const w = make(o); lands.set(g, w); return w }, make)
  g.track = (o = {}) => { const t = new Track(g, check(o, 'TrackOptions', 'g.track') ?? {}); tracks.set(g, t); for (const v of g.vehicles) if (!v.track && v.kind !== 'plane' && v.kind !== 'heli' && v.kind !== 'ship') v.track = t; return t }
}
/** @internal */ export function forgetTrack(g: Game) { lands.delete(g); tracks.delete(g); g.terrainHeight = undefined }
