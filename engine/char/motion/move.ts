// What a move is: one record that says who starts it, when, what it does to speed and height, what follows, and how it looks. All moves
// of the engine and those of a game's own are such records (sets/*.ts); the runner, the look, the docs, the signs of the Playground and
// the tests know them from here only. Metres, seconds, radians; speeds in shares of his run, so that a move fits every body.
import type { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { fail, suggest } from '../../core/errors'
import type { Doing, Nimble } from '../skills'
import type { Cue } from './cue'
import { NAMES } from './law'

export interface V3 { x: number; y: number; z: number }
/** Left, right. */
export type Side = 0 | 1
export type LimbName = 'handL' | 'handR' | 'footL' | 'footR'
/** brush: only the fingers lie on it, bent back a little, as on something one runs along. clasp: closed round another hand. */
export type Palm = 'loose' | 'flat' | 'brush' | 'clasp' | 'hook' | 'bar' | 'fist' | 'point' | 'clip'

// ---- places on things ----
/** Something with a place of its own on a pooled thing: the latch of a door leaf, a lever. */
export interface Knob { readonly e: Entity; /** From its own space to the world, 16 numbers: where the picture has it (drawn, in frames), else where the rules have it (in steps). */ matrix(drawn: boolean): ArrayLike<number> }
/** A place a limb can be on, in the space of its host (metres, whatever its scale), so that it moves with it. Along a line the limb takes the nearest place. */
export interface Grip {
  host?: Entity | Knob; kind: 'point' | 'line' | 'plane'
  /** Of a plane, which he goes along, it is seen from him instead: x metres from his middle to it, y over his feet, z ahead. So the point slides with him. */ at: V3
  /** Away from the surface. */ out: V3; /** The way a line runs. */ along?: V3; palm: Palm
  /** @internal Last place of a pickup that disappeared in its callback, in world metres. */
  taken?: V3
  /** @internal A loose thing can be scooped from its near side, or taken at its edges and lifted from beneath. Distances in metres. */
  lift?: { kind: 'one'; radius: number } | { kind: 'box'; height: number; half: number; inset: number }
}
/**
 * A grip for climbing says more. every: places only so many metres apart: rungs of a ladder, bars overhead, holds in a wall. On a plane it says that he climbs it: hands and feet stay on it and come
 * after one by one, where they would otherwise slide along with him; with along, which way it runs across, such a plane goes through at itself, wherever he is. aside: how many metres to the left and right of a line hands and
 * feet go. ends: how far along it goes, from at, in metres. One such grip does for all four limbs.
 */
export interface Rungs extends Grip {
  every?: number; aside?: number; ends?: [from: number, to: number]
  /** The bark of a trunk is no straight line: how far it is off one, so many metres along it, on the side that looks this way. */ bent?(s: number, way: V3, out: Vector3): Vector3
  /** Metres a planted hand reaches beyond the lip. */ inset?: number
  /** Distance from an overhead rung to the feet in a settled hang. */ drop?: number
}

// ---- what a rule sees ----
/** world: nobody pressed anything. */
export type Act = 'dash' | 'jump' | 'roll' | 'crouch' | 'use' | 'attack' | 'world'
export type Stance = 'ground' | 'air' | 'hold' | 'water' | 'down'
/** What he is asked to do. Read on every step, whatever he does, so that no press is ever stale. */
export interface Wishes {
  /** How far the stick is pushed, 0..1. */ readonly push: number; /** Where it points in the world. */ readonly way: V3
  /** Radians from his course to the stick. */ readonly turn: number
  /** 0..1, by the travel of the trigger. */ readonly sprint: number; /** Pushed anew since the move began. */ readonly fresh: boolean; /** Turns of the stick in the last .55 s, as far as they are not used up. */ readonly whirl: number
  /** Pressed, young enough and not used up. Asking does not eat. */ waits(a: Act): boolean
  eat(a: Act): void
  down(a: Act): boolean
  /** Seconds since it went down. */ since(a: Act): number
  /** Presses it for him: brains, stories, tests. */ press(a: Act): void
}
export interface Wall { /** Metres to it. */ gap: number; at: V3; out: V3; host?: Entity; /** Height of its top over his feet. */ top: number; /** Free height over that. */ room: number }
/** An edge he could hang on. */
export interface Lip { at: V3; out: V3; along: V3; /** Height of the edge in the world. */ y: number; host?: Entity }
/** What is near and ahead. Each answer is found when the first move asks for it and kept for the step. It looks ahead by time, never by metres. */
export interface Around {
  ahead(seconds?: number): Wall | null
  side(s: Side): Wall | null
  lip(seconds?: number): Lip | null
  /** Free height over him in .1 s. */ roof(): number
  /** The drop in .12 s, and how far it is to its edge. */ drop(): { y: number; far: number } | null
  /** Of what he stands on, across his way. */ width(): number
  /** Where this flight ends. */ landing(): { t: number; at: V3; out: V3; speed: number; host?: Entity } | null
  water(): { depth: number; top: number } | null
  /** The nearest thing of a kind he can reach: 'ladder' 'rope' 'rail' 'pole' 'bar' 'climb' 'use' 'door' …. */ thing(kind: string): Knob | null
}
/** All that the rule of a move may see and do. It knows no camera, bone, picture quality or clock, so a move cannot read one by accident. */
export interface Moving {
  /** For what is not here. */ readonly e: Nimble
  readonly pad: Wishes; readonly around: Around
  readonly pos: V3; readonly vel: V3; yaw: number
  /** His height, and half his width. */ readonly h: number; readonly r: number
  readonly on: Stance
  /** His own numbers: moves are shares of them. */ readonly walk: number; readonly run: number; readonly sprint: number
  /** Flat, m/s. */ readonly speed: number
  /** Seconds in this move, its beat, and how far through that, 0..1. */ readonly t: number; readonly beat: string; readonly u: number
  /** This move's numbers, as the game set them. */ readonly n: Record<string, number>
  /** What he took hold of. The next move has it too: never look for a thing twice. */ grip?: Grip
  /** Free hands. */ readonly free: number
  /** True on the one step on which that beat begins. */ at(beat: string): boolean
  /** Seconds since that move ended; 0 while it lasts. */ since(move: string): number
  /** Not yet on this flight. */ once(): boolean
  /** Up by so many jump heights, on at a speed. */ leap(rise: number, speed?: number, yaw?: number): void
  // The four ways to go on. The first three lead through Mover.
  /** By the stick, as on open ground. */ go(share?: number): void
  /** Loses grip m/s each second, bent by a share of the stick. */ glide(grip: number, steer?: number): void
  fly(steer: number): void
  /** Put there, past Mover; follows the host of his grip. */ stay(to: V3, u?: number): void
  /** Share of his height he takes up. */ tall(share: number): void
  /** Blows miss him for so long. */ safe(seconds: number): void
  /** near: the hand that is closer. */ hold(limb: LimbName | 'hands' | 'near', at: Grip, seconds: number): void
  drop(limb?: LimbName | 'hands'): void
  jolt(kind: string, power: number, from?: V3): void
  /** An event that games hear. */ tell(event: string, x?: unknown): void
}

// ---- a move ----
export interface HeroMove {
  /** The word in skills that switches it on. */ of: string
  /** How to do it, in one line with [keys]: docs, sign, How to play. */ say: string
  /** What doing says, and what bodies without this look show. */ like: Doing
  /** Where he is while it lasts. Left out: on the ground, in the air for a flight. Holding on and lying say so. */ on?: Stance
  /** Which press starts it where. LAW says who is asked first. */ starts?: Partial<Record<Act, Stance | Stance[]>>
  /** Only in the first a seconds of that move, or b seconds after it. */ after?: Record<string, [a: number, b: number]>
  /** Nothing: go. A few words: why not. */ when?(b: Moving): string | void
  /** Speed as he starts: max(own × keep + gain, least); gain and least in shares of his run. It ends at 1.15 of his sprint. */ keep?: number; gain?: number; least?: number
  /** Leaves the ground, in jump heights. */ rise?: number; /** Let go early: lower. */ tap?: boolean
  /** Share of steering. Its presence makes the move a flight. */ air?: number
  /** Share of his height he takes up. */ tall?: number; /** Hands it needs. */ hands?: 0 | 1 | 2
  /** How high his hips are over his place when he does not stand: from, to, in shares of his height, within so many seconds. There the water takes him that he falls into. */ middle?: [from: number, to: number, seconds: number]
  /** Seconds in which blows miss. */ safe?: [from: number, to: number]
  /** He goes on his feet, or on his knees, with steps of so many metres for somebody 1.78 m tall; true: as he does at that speed anyway; a function gives them for m/s, and for how much of the usual share of him is legs, 0..1. A stance finds in c.phase where he is between two of them. */ stride?: number | true | ((v: number, legs: number) => number); /** His feet go on as if he went at so many m/s at least, also on the spot. */ treads?: number
  /** Its numbers, tuned with skills: { slide: { grip: 4 } }; a plain number sets the first. */ nums?: Record<string, number>
  /** Its moments in order, in seconds. The last may be Infinity. */ beats?: Record<string, number>
  /** From this beat on he is as free as on the ground; with the stick held he is running. Left out: a flight at once, others at their end. */ open?: string
  /** Exceptions: who may cut in from which beat or second. false: never. */ cut?: Partial<Record<Act | 'stick' | 'hit', string | number | false>>
  /** What follows. */ then?: Partial<Record<End, string>>
  begin?(b: Moving): void
  /** The name of what follows, or nothing. */ step?(b: Moving, dt: number): string | void
  end?(b: Moving): void
  /** What [use] does while it lasts, for the button and the prompt: 'Get off'. Nothing: that is for whatever lies near. */ button?(b: Moving): string | void
  look: MoveLook
}
/** Why a move ends. */
export type End = 'time' | 'land' | 'left' | 'wall' | 'hit' | 'gone' | 'water'
/** A move of the hands while the legs go on. */
export interface HeroJob extends HeroMove { /** Share of his speed the legs keep. */ legs: number }
/** How a move looks. Read in frames only. */
export type Effort = 'hup' | 'hah' | 'yah' | 'uff'
export interface MoveLook {
  clip?: string | ((c: Cue) => string)
  /** Seconds of the clip, for the whole move or for each beat: so hand, sound and picture meet. */ cut?: [number, number] | Record<string, [number, number]>
  /** The second of its blow, and the length, of the recording in which cut counts. Toys have others of that name: there the blow falls on theirs, and the rest goes as much slower or quicker as theirs is. */ as?: readonly [hit: number, seconds: number]
  /** What drives the clip. rise: his speed upwards. A function says how far through it is, 0..1; b: his measures in metres. */ by?: 'time' | 'way' | 'rise' | ((c: Cue, b: { readonly hip: number }) => number)
  /** A pose by hand from stances.ts, alone or over the clip for the parts it names. */ stance?: string
  /** The clip whose place that pose takes: where a game or a model has one of its own by this name, that is shown. */ instead?: string
  /** upper: all but hips and legs. */ part?: 'all' | 'upper' | 'arms' | 'arm' | 'legs' | 'head'
  /** Mirrored by the foot he stands on, the hand that works, the side of the wall or of the turn; way: 1 when he goes backwards; own: as the move itself has set it. */ side?: 'foot' | 'hand' | 'wall' | 'turn' | 'way' | 'own'
  /** level: without the height and travel recorded in it. way: as high over the place where he ends up as they were then. A number: as recorded, but so many metres higher for somebody 1.78 m tall, or lower below 0. seat: down on what he sits or lies on (Cue.seat). */ hips?: 'clip' | 'level' | 'way' | 'seat' | number
  /** Whole turns by formula: ahead about x, to his left about y. They begin and are done after a share of the flight, or of the first beat, 0 and .85 if not said: so he is upright when he comes down, and never turns back, whatever ground comes under him. even: as fast from the first moment to the last. on: whoever is in the middle of a round goes on with that one instead, whichever way it is, and finishes it. */ turn?: { axis: 'x' | 'y' | 'z'; rounds: number; from?: number; by?: number; even?: boolean; on?: boolean }
  /** Leans him ahead (x), round to his left (y) and to his right side (z), about his middle. round: first of all about his own long axis; up: that many heights of his hips higher. u: how far through his flight or his beat he is, 0..1. */ tilt?(c: Cue, out: V3 & { round: number; up: number }, u: number): void; /** Share of his height about which tilt, or the lean of his stance, turns him. Default: his middle, wherever that is in him. */ about?: number
  feet?: 'hold' | 'free'; palm?: Palm; /** What his face says to it, while it lasts: pain, shock, dazed, effort, joy, laugh … (docs: characters). As a function of the moment it can change its mind. */ face?: string | ((c: Cue) => string | undefined)
  /** What whoever plays him hears of it from him: a little effort, more, all he has, or the breath that is knocked out of him. */ effort?: Effort
  /** Hands and feet that draw a thin line in the air. */ wind?: readonly LimbName[]
  /** Seconds the join takes, coming and going, instead of .2 for each metre. */ join?: number
  /** Other looks of the same move, for what is done again and again: he shows this one the first time, then these by turns. Each says only what is different. */ also?: readonly MoveLook[]
}

/** Where he is while it lasts. */
export const stanceOf = (m: HeroMove): Stance => m.on ?? (m.air !== undefined ? 'air' : 'ground')

// ---- the register ----
/** Stands in a set for a move that is planned and not written: it is known by name, and nobody can start it. */
export const later: unique symbol = Symbol('later')
export type MoveSet = Record<string, HeroMove | HeroJob | typeof later>
const moves = new Map<string, HeroMove | HeroJob>(), waiting = new Set<string>()
/** The move of this name, if it is written. */
export const moveNamed = (name: string) => moves.get(name)
/** All that are written, in the order in which they came. */
export const allMoves = (): ReadonlyMap<string, HeroMove | HeroJob> => moves
/** Names that are planned and not written. */
export const movesToCome = (): ReadonlySet<string> => waiting

type Every<T> = Record<keyof Required<T>, 1>
const FIELDS: Every<HeroJob> = { of: 1, say: 1, like: 1, on: 1, starts: 1, after: 1, when: 1, keep: 1, gain: 1, least: 1, rise: 1, tap: 1, air: 1, tall: 1, middle: 1, hands: 1, safe: 1, stride: 1, treads: 1, nums: 1, beats: 1, open: 1, cut: 1, then: 1, begin: 1, step: 1, end: 1, button: 1, look: 1, legs: 1 }
const LOOKS: Every<MoveLook> = { clip: 1, cut: 1, as: 1, by: 1, stance: 1, instead: 1, part: 1, side: 1, hips: 1, turn: 1, tilt: 1, about: 1, feet: 1, palm: 1, face: 1, effort: 1, wind: 1, join: 1, also: 1 }
const ACTS: Record<Act, 1> = { dash: 1, jump: 1, roll: 1, crouch: 1, use: 1, attack: 1, world: 1 }, STANCES: Record<Stance, 1> = { ground: 1, air: 1, hold: 1, water: 1, down: 1 }, ENDS: Record<End, 1> = { time: 1, land: 1, left: 1, wall: 1, hit: 1, gone: 1, water: 1 }
const DOINGS: Record<Doing, 1> = { stand: 1, walk: 1, run: 1, crouch: 1, jump: 1, fall: 1, swim: 1, dash: 1, wall: 1, hang: 1, pull: 1, climb: 1, rope: 1, rail: 1, zip: 1, hook: 1, swing: 1, glide: 1, pound: 1, slide: 1, dead: 1 }

/** Adds moves, or puts others in the place of those with the same name. Whatever does not fit is told with what would. */
export function defineMoves(set: MoveSet) {
  // All names first: moves of one set may name each other.
  for (const [name, m] of Object.entries(set)) if (m === later) { if (!moves.has(name)) waiting.add(name) } else { waiting.delete(name); moves.set(name, m) }
  for (const [name, m] of Object.entries(set)) if (m !== later) try { proper(name, m) } catch (e) { moves.delete(name); throw e }
}
export function defineMove(name: string, m: HeroMove | HeroJob) { defineMoves({ [name]: m }) }

/** Is everything in this record known by name? */
function proper(name: string, m: HeroMove) {
  const at = `The move '${name}'`, among = (what: string, k: string, list: Iterable<string>) => { const all = [...list]; if (!all.includes(k)) fail(`${at}: ${what} '${k}'.`, all.length ? suggest(k, all) || `Choose one of: ${all.join(', ')}.` : 'It has no beats. Give it some: beats: { up: 0.2, over: 0.3 }.') }
  if (!m || typeof m !== 'object') fail(`${at} is not a record.`, "Example: { of: 'tricks', like: 'jump', say: 'Run and press [jump].', starts: { jump: 'ground' }, rise: 1, air: 1, look: { clip: 'jump' } }.")
  for (const k of Object.keys(m)) among('there is no field', k, Object.keys(FIELDS))
  if (!m.say) fail(`${at} does not say how it is done.`, "Give one line with its keys: say: 'Run and press [jump].' It becomes the docs, the sign and the lines of How to play.")
  if (!m.of) fail(`${at} belongs to no word of skills.`, "Say which word switches it on: of: 'tricks'.")
  among("like cannot be", m.like, Object.keys(DOINGS)); if (m.on) among('on cannot be', m.on, Object.keys(STANCES))
  for (const [act, on] of Object.entries(m.starts ?? {})) { among('starts knows no press', act, Object.keys(ACTS)); for (const s of [on].flat()) among(`starts.${act} cannot be`, s!, Object.keys(STANCES)) }
  const known = [...new Set([...NAMES, ...moves.keys(), ...waiting])]; for (const k of Object.keys(m.after ?? {})) among('after knows no move', k, known)
  for (const [why, k] of Object.entries(m.then ?? {})) { among('then knows no end', why, Object.keys(ENDS)); among(`then.${why} knows no move`, k!, known) }
  const beats = Object.keys(m.beats ?? {}), times = Object.values(m.beats ?? {}); times.forEach((t, i) => { if (!(t > 0) || t === Infinity && i < times.length - 1) fail(`${at}: the beat '${beats[i]}' lasts ${t} s.`, 'Beats are seconds above 0, in their order; only the last may be Infinity.') })
  if (m.open !== undefined) among('open knows no beat', m.open, beats)
  for (const [who, from] of Object.entries(m.cut ?? {})) { among('cut knows no press', who, [...Object.keys(ACTS), 'stick', 'hit']); if (typeof from === 'string') among(`cut.${who} knows no beat`, from, beats) }
  if (!m.look || typeof m.look !== 'object') fail(`${at} has no look.`, "Name a clip: look: { clip: 'jump' }. ./geco find --kind clip shows them.")
  for (const l of [m.look, ...(m.look.also ?? [])]) for (const k of Object.keys(l)) among('look has no field', k, Object.keys(LOOKS)); if (m.look.cut && !Array.isArray(m.look.cut)) for (const k of Object.keys(m.look.cut)) among('look.cut knows no beat', k, beats)
}
