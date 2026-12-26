// The cue: the one record between the rules and the picture. Rules write it at the end of a step; frames, ghosts and creatures read it,
// and nothing leads back. There are two copies, this step and the one before, so that a frame can stand between them.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { toVec, type Place } from '../../core/math'
import type { Action } from '../anim'
import type { Load } from '../carry'
import type { Grip, HeroMove, LimbName, Side, Stance, V3 } from './move'

/** A move as it stands now. */
export interface Showing {
  move: HeroMove; name: string
  /** A clip in place of the move's own: how he stands about, what a game chose. */ clip?: string
  /** Seconds it has lasted, and how many it takes in all: Infinity when something else ends it. */ t: number; seconds: number
  /** Its moment, and how far through that, 0..1. */ beat: string; u: number
  /** The foot, the hand, the side of the wall or of the turn it goes by. */ side: Side; /** The way he went as it began, in radians in the world. */ way: number
  /** Goes round and round. */ loop: boolean
}
/** A limb that is on something or on its way there. */
export interface Hold { grip: Grip; /** The step on which it set out. */ from: number; /** Seconds the way takes. */ way: number }
/** A knock, which the body answers with its springs. */
export interface Jolt { /** They are counted: a look has seen those up to a number. */ n: number; /** 'jump' 'land' 'pound' 'rise' 'hit' …. */ kind: string; /** For a landing 1 is what puts a hand to the ground, for a blow all of his health. */ power: number; /** The speed it met him with, m/s. */ from: V3 }

export interface Cue {
  tick: number
  /** Put there by hand: joins and holds are dropped. */ still: boolean
  on: Stance; pos: V3; yaw: number; /** Over the ground: with what a wind takes from him. */ vel: V3
  /** What changes his speed, m/s². */ push: V3
  /** Radians a second he turns. */ turn: number; /** Metres a second he wants to go. */ asked: number
  /** Share of his height he takes up. */ tall: number
  /** How low it is over him and just ahead: metres over his feet. Infinity where he does not have to mind his head. */ roof: number
  /** Goes on his own feet. */ going: boolean
  /** Through two steps: 0 the left foot comes down, .5 the right. */ phase: number; /** Feet that have come down so far. */ steps: number
  /** What he stands on: out of the ground, how it is pushed itself (m/s²), and how steep it is the way he goes (1: as high as far). */ floor: { host?: Entity; out: V3; push: V3; grade: number }
  /** What blows on him, m/s, and how many metres his feet are in water or in mud. */ wind: V3; wet: number
  body: Showing; job?: Showing
  /** What play() shows over it. */ plays: readonly Action[]
  /** Holds that matter to play. */ holds: Record<LimbName, Hold | null>
  /** The last four, in no order: see after(). */ jolts: readonly Jolt[]
  /** Where this flight ends, or the pull over an edge: in how many seconds, how high, how fast he falls then. */ landing: { t: number; y: number; speed: number } | null
  /** What he looks at. */ look?: V3
  /** What he carries: it is drawn where his chest takes it (char/carry.ts). */ load?: Load
  /** Of moves with hips: 'seat': where his hips are on it, seen from his feet: metres over them, behind them and to his left; how far behind while he lies, and how far he is turned then. */ seat?: { up: number; back: number; aside: number; lies: number; turn: number }
}

const _v = new Vector3(), NONE: HeroMove = { of: 'go', say: '', like: 'stand', look: {} }, xyz = (y = 0): V3 => ({ x: 0, y, z: 0 })
/** A place for a move. */ export const showing = (): Showing => ({ move: NONE, name: '', t: 0, seconds: Infinity, beat: '', u: 0, side: 0, way: 0, loop: true })
/** The record as rules write it: with room of its own for what is not always there, so that no step makes anything anew. */
export class Note implements Cue {
  tick = -1; still = true; on: Stance = 'ground'; pos = xyz(); yaw = 0; vel = xyz(); push = xyz(); turn = 0; asked = 0; tall = 1; roof = Infinity; going = false; phase = 0; steps = 0
  floor: Cue['floor'] = { host: undefined, out: xyz(1), push: xyz(), grade: 0 }; readonly wind = xyz(); wet = 0; body = showing(); job?: Showing; plays: readonly Action[] = []; holds: Cue['holds'] = { handL: null, handR: null, footL: null, footR: null }; landing: Cue['landing'] = null; look?: V3; load?: Load; seat?: Cue['seat']
  /** To be put into job, landing and look. */ readonly hands = showing(); readonly end = { t: 0, y: 0, speed: 0 }; readonly eyes = xyz()
  constructor(readonly jolts: readonly Jolt[]) {}
  /** Begins as the record before it was, so that rules write down only what changes. */
  follow(b: Note) {
    this.on = b.on; this.asked = b.asked; this.tall = b.tall; this.going = b.going; this.phase = b.phase; this.steps = b.steps; const f = this.floor, was = b.floor; f.host = was.host; copy(f.out, was.out); copy(f.push, was.push); f.grade = was.grade; copy(this.wind, b.wind); this.wet = b.wet
    Object.assign(this.body, b.body); this.job = b.job && Object.assign(this.hands, b.job); this.landing = b.landing && Object.assign(this.end, b.landing); Object.assign(this.holds, b.holds)
  }
}
/** What the record can say of a body whoever moves it. */
interface Body extends Entity { readonly height: number; readonly _put: number; readonly anim: { readonly actions: readonly Action[] }; watching?: Place }

/** Both copies, and the knocks, which they share. */
export class Cues {
  private readonly ring: Jolt[] = [0, 1, 2, 3].map(() => ({ n: 0, kind: '', power: 0, from: xyz() })); private told = 0; private put = 0
  /** The step before, and this one. */ before = new Note(this.ring); now = new Note(this.ring)
  /** Begins the record of a step with what holds for everybody. The rules add the rest. */
  next(e: Body, byHand: boolean): Note {
    const b = this.now, q = this.before, first = b.tick < 0; this.before = b; this.now = q; q.follow(b); q.tick = e.g.clock.tick
    // Whoever is put somewhere at once is counted. A game that only writes into pos is seen by the distance: no move takes him so far in a step, not even a grasp at an edge.
    q.still = first || byHand || e._put !== this.put || Math.abs(e.pos.x - b.pos.x) + Math.abs(e.pos.y - b.pos.y) + Math.abs(e.pos.z - b.pos.z) > Math.max(2, e.height); this.put = e._put
    copy(q.pos, e.pos); copy(q.vel, e.vel); q.yaw = e.yaw; q.plays = e.anim.actions
    if (q.still) { q.push.x = q.push.y = q.push.z = q.turn = 0 } else { q.push.x = (e.vel.x - b.vel.x + b.wind.x) * 60; q.push.y = (e.vel.y - b.vel.y) * 60; q.push.z = (e.vel.z - b.vel.z + b.wind.z) * 60; q.turn = Math.atan2(Math.sin(q.yaw - b.yaw), Math.cos(q.yaw - b.yaw)) * 60 }
    const at = e.watching as (Place & { height?: number; eye?: number }) | undefined; if (at && e.alive) { toVec(at, _v); q.look = copy(q.eyes, _v); if (at.height) q.look.y += at.eye ?? at.height * 0.9 } else q.look = undefined
    return q
  }
  jolt(kind: string, power: number, x = 0, y = 0, z = 0) { const j = this.ring[this.told & 3]; j.n = ++this.told; j.kind = kind; j.power = power; j.from.x = x; j.from.y = y; j.from.z = z }
}
/** Radians that nobody turns in a step by and by: he has turned at once. */
export const AT_ONCE = 0.5
export const copy = (to: V3, from: V3) => { to.x = from.x; to.y = from.y; to.z = from.z; return to }
/** The first knock after the one with this number. */
export function after(q: Cue, n: number): Jolt | undefined { let j: Jolt | undefined; for (const x of q.jolts) if (x.n > n && (!j || x.n < j.n)) j = x; return j }

/** Writes a move into its place in the cue. seconds may stretch its beats: a pull over a low edge is quicker than over a high one. */
export function show(s: Showing, name: string, move: HeroMove, t: number, seconds: number, side: Side) {
  s.name = name; s.move = move; s.clip = undefined; s.t = t; s.seconds = seconds; s.side = side; s.loop = seconds === Infinity; s.beat = ''; s.u = s.loop ? 0 : Math.min(1, t / seconds); const beats = move.beats; if (!beats) return
  let all = 0; for (const k in beats) all += beats[k]; const k = isFinite(all) && isFinite(seconds) ? seconds / all : 1; let from = 0
  for (const b in beats) { const last = beats[b] * k; s.beat = b; if (t < from + last) { s.u = last === Infinity ? 0 : (t - from) / last; return } from += last } s.u = 1
}
