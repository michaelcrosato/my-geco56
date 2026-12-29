// A piece of the way while it is laid out: what build(p) of a piece is given. Places are metres from its beginning as they are at the first speed. Whoever
// runs faster finds them further apart, so a piece keeps its rhythm for the whole run and whoever writes one thinks of one speed only.
import type { Entity } from '../../core/entity'
import { fail, suggest, warn } from '../../core/errors'
import { clamp, Rng } from '../../core/math'
import type { Figure } from '../figure'
import { fitOf, type Box, type Fit } from './fit'
import { laneX, rowY, type Manner, type Solid, type SolidKind } from './rules'

/** A lane: 0 is the middle, below 0 to the left of it. Where one steers freely, metres to the right of the middle. */
export type RunnerLane = 'left' | 'middle' | 'right' | number
export type RunnerLanes = RunnerLane | 'all' | RunnerLane[]
/** Something to look at: a library name, a kind of creature, a model of your own, or a function that makes it anew each time. */
export type RunnerModel = Figure | (() => Figure)
export interface RunnerThingOptions {
  /** What it looks like, in place of what the style has: a library model, one of your own from g.model, a kind of creature. It keeps the size it was drawn in, and is as high as it looks; only what is too wide for a lane is made smaller. */
  model?: RunnerModel
  /** Metres high. Default as the model is. */
  h?: number
  /** Metres along the way. Default as the model is; a deck, a rail and a side wall are laid out of several, one behind the other. */
  long?: number
  /** Metres across, where one steers freely. Default as the model is, else 2.2. */
  wide?: number
  /** Which rows it closes for whoever flies: 0 is the lowest. Default the lowest for low, the highest for high, all for a wall. */
  rows?: number | number[]
  /** It does not move aside or fall over when it is hit. */
  firm?: boolean
}
export interface RunnerDeckOptions extends RunnerThingOptions {
  /** A ramp leads up to it. Default false: one jumps onto it from another, or goes round. */
  ramp?: boolean
}
export interface RunnerRampOptions extends RunnerThingOptions {
  /** How high it throws whoever leaves its end, in jumps. Default 0.9; 0 where it leads onto something. */
  throws?: number
}
export interface RunnerMoverOptions extends RunnerThingOptions {
  /** How fast it comes, as a share of the speed of whoever meets it. Default 0.6. */
  speed?: number
}
export interface RunnerCoinsOptions {
  /** Metres over which they lie. Default 12. */
  over?: number
  /** How many. Default as many as make a good row. */
  count?: number
  /** Metres over the ground. Default they lie low, and in an arc over whatever has to be jumped there. */
  y?: number
}
export interface RunnerBesideOptions {
  /** Metres from one to the next. Default 8. */
  every?: number
  /** On which side. Default 'both'; where the run is seen from the side only 'left', behind whoever runs. */
  side?: 'left' | 'right' | 'both'
  /** Metres from the edge of the way. Default 1.6. */
  away?: number
  /** Where along the piece it begins and ends. Default all of it. */
  from?: number
  to?: number
  /** Turned so much, in radians. Default: it faces the way. */
  turn?: number
  scale?: number
}
export interface RunnerPutOptions {
  /** Metres over the ground. */
  y?: number
  /** Turned so much, in radians. Default 0: it looks back at whoever comes. */
  turn?: number
  scale?: number
}
export interface RunnerTargetOptions {
  model?: RunnerModel
  /** Points for hitting it. Default 50. */
  points?: number
  /** Metres from the edge of the way. Default 2. */
  away?: number
  /** Metres over the ground of its middle. Default 1.3. */
  y?: number
}

export type ThingKind = SolidKind | 'comes' | 'rolls'
/** @internal What each of them is called, in the calls of a piece and in the things of a style. */
export const CALLS = { low: 'low', high: 'high', wall: 'wall', deck: 'deck', ramp: 'ramp', rail: 'rail', side: 'side', gap: 'gap', corner: 'corner', comes: 'mover', rolls: 'roller' } as const satisfies Record<ThingKind, string>
/** One of the things on the way. */
export class RunnerThing {
  /** @internal */ readonly solids: Solid[] = []
  /** Metres along the way, to the right of its middle and over the ground: the middle of its foot. */ s = 0; x = 0; y = 0
  /** How large it is, in metres. */ long = 0.4; wide = 2; h = 1
  /** Somebody has run into it. */ hit = false
  /** @internal The numbers of the lanes, counted from the left, and of the rows. */ lanes: number[] = []; rows: number[] = []
  /** @internal */ speed = 0; /** @internal */ side = 0; /** @internal */ dice = 0; /** @internal What is seen of it, and if that is a model of the game's own how it stands there. */ look?: RunnerModel; /** @internal */ fit?: Fit; /** @internal */ box?: Box; /** @internal The piece it belongs to. */ piece?: RunnerPiece
  constructor(/** 'low' 'high' 'wall' 'deck' 'ramp' 'rail' 'gap' 'side' 'comes' 'rolls' */ readonly kind: ThingKind, readonly o: RunnerThingOptions = {}) {}
}
/** @internal What lies or stands there and stops nobody. */
export interface Scene { what: RunnerModel | ((at: Placed, metres: number) => unknown); s: number; x: number; y: number; turn: number; scale: number; /** Its look belongs to the style. */ style?: string }
/** What a function given to p.put is told: where to make it. */
export interface Placed { /** The place in the world. */ pos: [number, number, number]; /** So turned that it looks back along the way. */ rot: number }
/** @internal */ export interface CoinRow { s0: number; s1: number; lane?: number; x?: number; row?: number; y?: number; count?: number }
/** @internal */ export interface Bit { s: number; x: number; y: number }
/** @internal */ export interface GiftSpot extends Bit { kind: string }
/** @internal */ export interface TargetSpot extends Bit { side: number; o: RunnerTargetOptions }
/** @internal What waits at a place for whoever comes there. */ export interface When { s: number; run: (who: Entity, metres: number) => void }

/** What the whole run tells each of its pieces. */
export interface Ground { m: Manner; /** Can one steer to any place? */ free: boolean; /** Is it seen from the side, so that nothing should stand to the right of it? */ open: boolean; v0: number; gifts: readonly string[]; /** Says what is wrong with the name of a model that is not there. */ knows(model: unknown, where: string): void; /** The size of a model of the game's own. */ box(model: RunnerModel | undefined): Box | undefined
  /** What the style has for a kind of thing. */ looks(kind: ThingKind, dice: number): RunnerModel | undefined; /** What makes sense for those who run here, and why the rest does not. */ can: ReadonlySet<ThingKind>; why: string; /** The name of the style. */ style: string; /** May the way turn corners? */ turns: boolean
  /** Metres that decks are high here, that are free under what hangs, and that the smallest of those who run jumps over. */ deck: number; under: number; hop: number; /** What rolls across is at most as thick: a log is as long along the way as it is high, and whoever is slow has to get over all of it. */ rolls: number; /** What has been said already. */ told: Set<string> }
export const THINGS: Record<string, { h: number; long: number }> = { low: { h: 0.85, long: 0.35 }, high: { h: 0.45, long: 0.35 }, wall: { h: 2.6, long: 0.9 }, deck: { h: 2.6, long: 11 }, ramp: { h: 1.3, long: 5 }, rail: { h: 0.9, long: 16 }, comes: { h: 2.4, long: 4.5 }, rolls: { h: 0.9, long: 0.9 } }

export class RunnerPiece {
  readonly things: RunnerThing[] = []; /** @internal */ readonly rows: CoinRow[] = []; /** @internal */ readonly scenes: Scene[] = []; /** @internal */ readonly gifts: GiftSpot[] = []; /** @internal */ readonly targets: TargetSpot[] = []; /** @internal */ readonly whens: When[] = []
  /** @internal Metres along the way at which it begins, and where the last of it ends. */ readonly s: number; end: number; /** @internal */ turn = 0
  /** Dice of its own: the same piece at the same place comes out alike on every machine. */ readonly rng: Rng
  /** Where whoever goes the best way comes from: the lane, 0 is the middle, or metres to its right, and for whoever flies the row. Something there gives him something to do. */ readonly came: { lane: number; row: number }
  constructor(readonly name: string, s: number, /** Metres of the way for each metre said here: 1 at the first speed. */ readonly stretch: number, /** Metres from the beginning of the run. */ readonly at: number, /** How hard it may be: 0 at the beginning, 1 at the last speed. */ readonly hard: number, /** Its length, if the piece says one. */ readonly long: number, private readonly g: Ground, seed: string, x = 0, y = 0) { this.s = this.end = s; this.rng = new Rng(seed); const { m } = g; this.came = { lane: m.lanes ? clamp(Math.round(x / m.wide + (m.lanes - 1) / 2), 0, m.lanes - 1) - (m.lanes >> 1) : x, row: m.rows ? clamp(Math.round((y - m.floor) / m.high), 0, m.rows - 1) : 0 } }
  /** How many lanes there are; 0 where one steers freely. */ get lanes() { return this.g.free ? 0 : this.g.m.lanes }
  /** How many rows one flies in, one over the other; 0: one runs. */ get rowsHigh() { return this.g.m.rows }
  /** Metres from the middle of the way to its edge. */ get edge() { const { m, free } = this.g; return free ? m.edge : m.lanes * m.wide / 2 }

  private place(at: number, who: string) { if (!(at >= 0 && at < 5000)) fail(`p.${who}(${at}) is not on it.`, `Say how many metres from its beginning: p.${who}(20).`); return this.s + at * this.stretch }
  /** The numbers of lanes, counted from the left. */
  private lanesOf(l: RunnerLanes, who: string): number[] {
    const n = this.g.m.lanes; if (l === 'all') return Array.from({ length: n }, (_, i) => i); if (Array.isArray(l)) return [...new Set(l.flatMap((x) => this.lanesOf(x, who)))].sort((a, b) => a - b)
    if (l === 'left') return [0]; if (l === 'right') return [n - 1]; if (l === 'middle') return [n >> 1]
    if (typeof l !== 'number') fail(`p.${who} knows no lane "${l}".`, `${suggest(String(l), ['left', 'middle', 'right', 'all'])} Or a number: 0 is the middle, -1 the lane to its left.`)
    const i = Math.round(l) + (n >> 1); if (i < 0 || i >= n) fail(`p.${who} asks for lane ${l}, and there are ${n}.`, `Lanes go from ${-(n >> 1)} to ${n - 1 - (n >> 1)}, 0 is the middle.`); return [i]
  }
  /** Metres from the left and to the right that something takes up where one steers freely. */
  private across(l: RunnerLanes, wide: number): [number, number][] {
    const e = this.g.m.edge, at = (x: RunnerLane): [number, number] => { const c = x === 'left' ? -e * 0.62 : x === 'right' ? e * 0.62 : x === 'middle' ? 0 : +x; return [c - wide / 2, c + wide / 2] }; return l === 'all' ? [[-e - 0.6, e + 0.6]] : Array.isArray(l) ? l.map(at) : [at(l)]
  }
  private adds(t: RunnerThing) { t.piece = this; this.things.push(t) }
  /** Says something once in a run. */ private says(what: string, fix: string) { const { told } = this.g; if (told.has(what)) return; told.add(what); warn(what, fix) }
  /** Is there no sense in such a thing for those who run here? Then it is said, with what there is. */
  private lacks(kind: ThingKind) { const { can, why } = this.g; if (can.has(kind)) return false; this.says(`g.runner: p.${CALLS[kind]} lays nothing here: ${why}.`, `Take ${[...can].map((k) => `p.${CALLS[k]}`).join(', ')}; each of them takes a model of yours: { model }.`); return true }
  /** Has the style nothing for it, and the piece no model? */
  private bare(t: RunnerThing, at: number) { if (t.look !== undefined) return false; const { style } = this.g, call = CALLS[t.kind]; this.says(`g.runner: the style ${style} has nothing for p.${call}.`, `Give it a model: p.${call}(${at}, …, { model }), or one for the whole way: style: { like: '${style}', things: { ${call}: model } }.`); return true }
  /** Puts a thing on the way: one box for each stretch of lanes that lie side by side. */
  private thing(kind: ThingKind, solid: SolidKind, at: number, lanes: RunnerLanes, o: RunnerThingOptions): RunnerThing[] {
    const { g } = this, call = CALLS[kind], { m, free } = g, d = THINGS[kind], out: RunnerThing[] = []; if (this.lacks(kind)) return [new RunnerThing(kind, o)]; g.knows(o.model, `p.${call}`)
    const usual = d.long * (d.long > 2 ? this.stretch : 1), said = o.long === undefined ? undefined : o.long * (o.long > 2 ? this.stretch : 1), s = this.place(at, call)
    const spans: { x0: number; x1: number; lanes: number[] }[] = []
    if (free) for (const [x0, x1] of this.across(lanes, o.wide ?? 2.2)) spans.push({ x0, x1, lanes: [] })
    else for (const i of this.lanesOf(lanes, kind)) { const x = laneX(m, i), w = m.wide / 2 - 0.07, was = spans[spans.length - 1]; if (was && was.lanes[was.lanes.length - 1] === i - 1) { was.x1 = x + w; was.lanes.push(i) } else spans.push({ x0: x - w, x1: x + w, lanes: [i] }) }
    for (const a of spans) {
      const t = new RunnerThing(kind, o); t.s = s; t.x = (a.x0 + a.x1) / 2; t.wide = a.x1 - a.x0; t.lanes = a.lanes; t.dice = this.rng.next(); t.look = o.model ?? g.looks(kind, t.dice); t.h = o.h ?? (kind === 'deck' ? g.deck : kind === 'rolls' ? Math.min(d.h, g.rolls) : kind === 'low' || kind === 'rail' ? Math.min(d.h, g.hop) : d.h); t.long = said ?? (kind === 'rolls' ? t.h : usual); let y0 = 0; if (this.bare(t, at)) return out.length ? out : [t]
      if (m.rows) {
        // Rows that lie one over the other are one box. There may be a window between two of them.
        const rows = [...o.rows !== undefined ? [o.rows].flat() : solid === 'low' ? [0] : solid === 'high' ? [m.rows - 1] : Array.from({ length: m.rows }, (_, i) => i)].sort((p, q) => p - q); t.rows = rows; const box = (from: number, to: number) => { y0 = from ? rowY(m, from) - m.high * 0.46 + 0.4 : -1; const y1 = rowY(m, to) + m.high * 0.46 + 0.4; return { kind: solid, s0: s, s1: s + t.long, x0: a.x0, x1: a.x1, y0, y1, of: t } }
        for (let i = 0, from = rows[0]; i < rows.length; i++) if (rows[i + 1] !== rows[i] + 1) { t.solids.push(box(from, rows[i])); from = rows[i + 1] } t.y = t.solids[0].y0; t.h = t.solids[t.solids.length - 1].y1 - t.y; this.adds(t); out.push(t); continue
      }
      // What one sees is what one meets: a model of the game's own says how high and how long the thing is.
      const b = t.box = g.box(t.look); if (b) {
        const f = t.fit = fitOf(kind, b, { span: t.wide, lanes: a.lanes.length, lane: m.wide - 0.14, h: o.h ?? (kind === 'deck' && !o.model ? g.deck : undefined), long: said, usual, under: g.under, hop: kind === 'rolls' ? g.rolls : g.hop, side: 0 }); t.h = f.h; t.long = f.long; if (free && o.wide === undefined && lanes !== 'all') { t.wide = f.wide; a.x0 = t.x - f.wide / 2; a.x1 = t.x + f.wide / 2 }
        if (f.told) this.says(`g.runner: a model for p.${call}${o.model ? '' : ` (style things.${call})`} ${f.told[0]}.`, f.told[1])
      }
      if (solid === 'high') t.y = y0 = g.under; t.solids.push({ kind: solid, s0: s, s1: s + t.long, x0: a.x0, x1: a.x1, y0, y1: y0 + t.h, of: t }); this.adds(t); out.push(t); this.end = Math.max(this.end, s + t.long)
    } return out
  }

  /** Something low, to be jumped over, in one lane, in some or in all: p.low(20, 'left'). */
  low(at: number, lanes: RunnerLanes = 'all', o: RunnerThingOptions = {}): RunnerThing { return this.thing('low', 'low', at, lanes, o)[0] }
  /** Something that hangs low, to slide under: p.high(34, 'middle'). */
  high(at: number, lanes: RunnerLanes = 'all', o: RunnerThingOptions = {}): RunnerThing { return this.thing('high', 'high', at, lanes, o)[0] }
  /** Something that has to be gone round: p.wall(48, ['left', 'right']). */
  wall(at: number, lanes: RunnerLanes = 'middle', o: RunnerThingOptions = {}): RunnerThing { return this.thing('wall', 'wall', at, lanes, o)[0] }
  /** Something long that one runs on top of, from a ramp or from another one beside it: p.deck(10, 'left', { long: 14, ramp: true }). */
  deck(at: number, lanes: RunnerLanes = 'middle', o: RunnerDeckOptions = {}): RunnerThing { const { ramp, ...rest } = o, [t] = this.thing('deck', 'deck', at, lanes, rest); if (ramp && t.solids.length) { const long = Math.min(2 + t.h * 1.15, Math.max(2, at)); this.ramp(at - long, lanes, { h: t.h, long, throws: 0 }) } return t }
  /** A ramp: it throws whoever runs over it into the air, or leads up onto a deck. */
  ramp(at: number, lanes: RunnerLanes = 'middle', o: RunnerRampOptions = {}): RunnerThing { const { throws = 0.9, ...rest } = o, l = this.thing('ramp', 'ramp', at, lanes, rest); for (const t of l) for (const q of t.solids) q.to = throws; return l[0] }
  /** A rail: whoever lands on it slides along, over whatever lies below. */
  rail(at: number, lanes: RunnerLanes = 'middle', o: RunnerThingOptions = {}): RunnerThing { return this.thing('rail', 'rail', at, lanes, o)[0] }
  /** A hole in the ground, so many metres long: one jumps it, or falls. Longer than a jump it needs a rail, a deck or a wall to run along. */
  gap(at: number, long = 4, lanes: RunnerLanes = 'all'): RunnerThing {
    if (this.lacks('gap')) return new RunnerThing('gap'); const { m, free } = this.g, s = this.place(at, 'gap'), all = lanes === 'all', t = new RunnerThing('gap'), l = long * this.stretch, spans = free ? this.across(lanes, 3) : this.lanesOf(lanes, 'gap').map((i): [number, number] => [laneX(m, i) - m.wide / 2, laneX(m, i) + m.wide / 2])
    t.s = s; t.long = l; t.h = 0; t.dice = this.rng.next(); for (const [x0, x1] of all ? [[-99, 99] as [number, number]] : spans) t.solids.push({ kind: 'gap', s0: s, s1: s + l, x0, x1, y0: -99, y1: 0, of: t }); t.x = all ? 0 : (t.solids[0].x0 + t.solids[t.solids.length - 1].x1) / 2; t.wide = all ? this.edge * 2 : t.solids[t.solids.length - 1].x1 - t.solids[0].x0; if (!all && !free) t.lanes = this.lanesOf(lanes, 'gap'); this.adds(t); this.end = Math.max(this.end, s + l); return t
  }
  /** A wall beside the way to run along: whoever presses towards it from the outer lane is on it until its end or a jump. */
  side(at: number, side: 'left' | 'right', o: RunnerThingOptions = {}): RunnerThing {
    const t = new RunnerThing('side', o), { g } = this; if (this.lacks('side')) return t; g.knows(o.model, 'p.side'); const s = this.place(at, 'side'), d = side === 'left' ? -1 : 1, long = (o.long ?? 12) * this.stretch, x = d * (this.edge + 0.04) /* where he runs; it stands half of him further out */; t.s = s; t.long = long; t.x = x + d * 0.3; t.h = o.h ?? 3.4; t.wide = 0.5; t.side = d; t.dice = this.rng.next(); t.look = o.model ?? g.looks('side', t.dice); if (this.bare(t, at)) return t
    const b = t.box = g.box(t.look); if (b) t.h = (t.fit = fitOf('side', b, { span: t.wide, lanes: 0, lane: 2, h: o.h, long, usual: long, under: 0, hop: 1, side: d })).h; t.solids.push({ kind: 'side', s0: s - 2.5, s1: s + long, x0: x, x1: x, y0: 1, y1: t.h, to: d, of: t }); this.adds(t); this.end = Math.max(this.end, s + long); return t
  }
  /** Something that comes along a lane towards whoever runs, to be gone round. */
  mover(at: number, lane: RunnerLanes = 'middle', o: RunnerMoverOptions = {}): RunnerThing {
    const { speed = 0.6, ...rest } = o, l = this.thing('comes', 'wall', at, lane, rest); for (const t of l) { t.speed = speed; for (const q of t.solids) q.s1 = q.s0 + t.long / (1 + speed) } return l[0]
  }
  /** Something low that rolls across the way from one side to the other just as one comes: it has to be jumped, in whatever lane. */
  roller(at: number, from?: 'left' | 'right' | RunnerThingOptions, o: RunnerThingOptions = {}): RunnerThing { if (typeof from === 'object') { o = from; from = undefined } from ??= this.rng.chance(0.5) ? 'left' : 'right'; const t = this.thing('rolls', 'low', at, 'all', o)[0]; t.side = from === 'left' ? -1 : 1; t.speed = 1; return t }
  /** Coins in a row. Without a lane they lie along the way that leads through, and so show it. */
  coins(at: number, lane?: RunnerLane, o: RunnerCoinsOptions = {}) {
    const s = this.place(at, 'coins'), { m, free } = this.g, over = (o.over ?? 12) * this.stretch, r: CoinRow = { s0: s, s1: s + over, y: o.y, count: o.count }; if (lane !== undefined) { if (free) r.x = this.across(lane, 0)[0][0]; else r.x = laneX(m, r.lane = this.lanesOf(lane, 'coins')[0]) } this.rows.push(r); this.end = Math.max(this.end, s + over)
  }
  /** Something good to take: 'magnet' 'shield' 'boots' 'double' 'wings', 'heart' in a run with hearts, or one of your own gifts. Without a name the dice choose. */
  gift(at: number, lane: RunnerLane = 'middle', kind?: string) {
    const { gifts, m, free } = this.g; if (kind !== undefined && !gifts.includes(kind)) fail(`p.gift: there is no gift "${kind}".`, `${suggest(kind, gifts)} Your own go into gifts: { feather: { … } }.`); if (!gifts.length) return
    const s = this.place(at, 'gift'), x = free ? (this.across(lane, 0)[0][0]) : laneX(m, this.lanesOf(lane, 'gift')[0]); this.gifts.push({ s, x, y: m.rows ? rowY(m, m.rows >> 1) + 0.4 : 1, kind: kind ?? this.rng.pick(gifts) }); this.end = Math.max(this.end, s)
  }
  /** Something beside the way that wants to be hit by what one throws. */
  target(at: number, side: 'left' | 'right' = this.rng.chance(0.5) || this.g.open ? 'left' : 'right', o: RunnerTargetOptions = {}) { this.g.knows(o.model, 'p.target'); const s = this.place(at, 'target'), d = side === 'left' ? -1 : 1; this.targets.push({ s, x: d * (this.edge + (o.away ?? 2)), y: o.y ?? 1.3, side: d, o }); this.end = Math.max(this.end, s) }
  /** Puts anything there, only to be seen: a library name, a model of your own, or a function that makes something at the place it is told: p.put((at) => g.character('monk', at), 12, 'left'). It goes when it lies far behind. */
  put(what: RunnerModel | ((at: Placed, metres: number) => Entity | Entity[]), at: number, lane: RunnerLane = 'middle', o: RunnerPutOptions = {}) { this.g.knows(what, 'p.put'); const { m, free } = this.g, x = free || typeof lane === 'number' && Math.abs(lane) > m.lanes / 2 ? (typeof lane === 'number' ? lane : this.across(lane, 0)[0][0]) : laneX(m, this.lanesOf(lane, 'put')[0]); this.scenes.push({ what, s: this.place(at, 'put'), x, y: o.y ?? 0, turn: o.turn ?? 0, scale: o.scale ?? 1 }) }
  /** Rows of something beside the way: p.beside('market_stall', { every: 7 }). */
  beside(what: RunnerModel | ((at: Placed, metres: number) => Entity | Entity[]), o: RunnerBesideOptions = {}) {
    this.g.knows(what, 'p.beside'); const every = Math.max(1, o.every ?? 8), from = o.from ?? every / 2, to = o.to ?? (this.long || (this.end - this.s) / this.stretch), sides = (o.side ?? (this.g.open ? 'left' : 'both')) === 'left' ? [-1] : o.side === 'right' ? [1] : [-1, 1]; let i = 0
    for (let at = from; at <= to + 1e-6; at += every, i++) for (const d of sides) this.scenes.push({ what, s: this.place(at, 'beside'), x: d * (this.edge + (o.away ?? 1.6)), y: 0, turn: (o.turn ?? 0) + d * Math.PI / 2, scale: o.scale ?? 1 })
  }
  /** Something happens as soon as somebody gets there, for each of those who run: a hint, a sound, a light: p.when(20, (who) => g.hud.toast('Mind the geese')). */
  when(at: number, run: (who: any, metres: number) => void) { const s = this.place(at, 'when'); this.whens.push({ s, run }); this.end = Math.max(this.end, s) }
  /** The way turns by a quarter at the end of this piece: whoever does not press that way in time runs into the wall. */
  corner(way: 'left' | 'right' = this.rng.chance(0.5) ? 'left' : 'right') { if (this.g.turns) this.turn = way === 'left' ? -1 : 1; else this.says('g.runner: p.corner turns nothing here.', "Say corners: true, or a small number for pieces of yours alone, in a style with walls beside the way: 'city', 'rooftops', 'temple'.") }

  // ---- dice ----
  /** One of a list. */ pick<T>(list: readonly T[]): T { return this.rng.pick(list) }
  /** True with this probability, 0 to 1. */ chance(p: number) { return this.rng.chance(p) }
  /** A number from a to b. */ range(a: number, b: number) { return this.rng.range(a, b) }
  /** A lane by chance, other than these. */
  lane(...not: RunnerLane[]): RunnerLane { const { m, free } = this.g; if (free) return Math.round(this.rng.range(-1, 1) * (m.edge - 1) * 2) / 2; const out = not.flatMap((l) => this.lanesOf(l, 'lane')), l = Array.from({ length: m.lanes }, (_, i) => i).filter((i) => !out.includes(i)); return (l.length ? this.rng.pick(l) : m.lanes >> 1) - (m.lanes >> 1) }
  /** All lanes but these. */
  but(...lanes: RunnerLane[]): RunnerLane[] { const { m, free } = this.g; if (free) { const e = m.edge / 3, of = (l: RunnerLane) => typeof l === 'string' ? l : l < -e ? 'left' : l > e ? 'right' : 'middle', not = lanes.map(of); return (['left', 'middle', 'right'] as const).filter((l) => !not.includes(l)) } const not = lanes.flatMap((l) => this.lanesOf(l, 'but')); return Array.from({ length: m.lanes }, (_, i) => i).filter((i) => !not.includes(i)).map((i) => i - (m.lanes >> 1)) }
  /** A number that grows with the difficulty of the run, from a at the beginning to b at the last speed. */ harder(a: number, b: number) { return a + (b - a) * clamp(this.hard) }
}
