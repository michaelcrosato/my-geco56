// Puts whoever runs where the rules of the run have him (rules.ts), and shows what he does there. People and heroes of a game's own do it with moves, which they learn
// when a run begins, creatures with curves of theirs (bodies.ts); a vehicle or anything that code moves is set down on the way and turns its wheels as if it drove there.
import { Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { angleTo, clamp, damp } from '../../core/math'
import type { Mover } from '../../char/controller'
import type { Body } from '../../char/motion/body'
import type { HeroMove, MoveLook } from '../../char/motion/move'
import type { Nimble } from '../../char/skills'
import { CURVES, learns, LOOKS, poses, RIDES, TRIP } from './bodies'
import { AIR, DUCK, OUT, RAIL, WALL, type Legs } from './rules'

/** What is told of somebody to whoever shows him, on every step. */
export interface Going {
  /** Where he is in the world, how fast, and out of the way under him. */ readonly at: Vector3; readonly vel: Vector3; readonly up: Vector3
  /** Which way he looks, and how fast that turns, radians a second. */ yaw: number; turn: number; readonly legs: Legs
  /** He runs. Else he stands, or is where his game has him. */ on: boolean
  /** On feet, on something that carries him (its stance), or in the air all the time; and in the air for as long as a gift lasts. */ how: 'feet' | 'ride' | 'wings'; stance?: string; soars: boolean; /** What flies from under him now, by the name of the effect. */ trails: string
  /** Seconds since he stumbled, and over what: 'low' 'high' 'left' 'right'. */ tripped: number; over: string
  /** Seconds since it was over for him, and what of: 'front' 'fell' …. */ ended: number; why: string
  /** How high the ground is where he comes down, in the world, and in how many seconds. */ brim: number; due: number
  /** How many jumps he has made, so that not every one looks like the one before. */ leaps: number
  /** Metres a second he wants to go: feet go by it while he gathers speed. */ v: number
}
/** Somebody at the beginning of a way. */
export const going = (legs: Legs, how: Going['how'], stance?: string): Going => ({ at: new Vector3(), vel: new Vector3(), up: new Vector3(0, 1, 0), yaw: 0, turn: 0, legs, on: true, how, stance, soars: false, trails: '', tripped: 9, over: 'low', ended: 0, why: '', brim: 0, due: 0, leaps: 0, v: 0 })
const bodies = new WeakMap<Entity, Going>()
/** m/s at which he comes down hard. */ const HARD = 13
/** What a stumble looks like, by what he has met. */ const TRIPS: Record<string, string> = { low: 'way_trip', high: 'way_bump', left: 'way_left', right: 'way_right' }

/** Which of the moves shows what he does now. */
function moveOf(w: Going): string {
  const r = w.legs; if (r.mode === OUT) return w.why === 'fell' ? 'way_drop' : w.why === 'front' ? w.ended < 0.42 ? 'way_crash' : 'way_down' : w.why === 'home' ? 'way_home' : w.ended < 0.34 ? 'way_caught' : 'way_flat'
  // A stumble comes before all else that he does on the ground, a slide too.
  const trips = w.tripped < TRIP && r.mode !== AIR && r.mode !== RAIL && r.mode !== WALL; if (w.how === 'ride') return r.mode === AIR ? 'way_hop' : trips ? 'way_rock' : r.mode === DUCK ? 'way_tuck' : 'way_ride'
  if (trips || w.how === 'wings' && w.tripped < TRIP) return TRIPS[w.over]; if (w.how === 'wings' || w.soars) return 'way_fly'
  switch (r.mode) { case AIR: return r.slam ? 'way_slam' : r.t < 0.05 && r.vy <= 0 || r.off !== 1 && r.vy < -1 && r.t > 0.1 ? 'way_fall' : w.leaps % 4 === 3 ? 'way_flip' : 'way_leap'; case DUCK: return r.low < 0.45 && w.legs.t < 0.45 && w.legs.low > 0 && w.legs.t + w.legs.low < 0.5 ? 'way_roll' : 'way_slide'; case RAIL: return 'way_rail'; case WALL: return 'way_wall' }
  return 'way_run'
}
/** Sets him down there. */
function lay(b: Body) {
  const w = bodies.get(b.e)!, { legs: r } = w, m = b.m, e = b.e, was = b.off, air = r.mode === AIR || r.mode === WALL || r.mode === RAIL || w.how === 'wings' || r.mode === OUT && w.why === 'fell'; if (!air && was > 0.12 && e.vel.y < -2) b.ways.landed(b, clamp(-e.vel.y, 3, HARD), was)
  e.pos.copy(w.at); e.vel.copy(w.vel); e.yaw = w.yaw; m.grounded = !air; m.air = air ? m.air + 1 / 60 : 0; m.normal.copy(w.up); m.ground = undefined; m.lift = 0; b.off = air ? was + 1 / 60 : 0; b.fell = Math.min(0, e.vel.y); b.met = 0; b.moved = b.carried = true; b.due = r.mode === AIR ? w.due : 0; b.brim = w.brim
}
const SHUT = { dash: false, jump: false, roll: false, crouch: false, use: false, attack: false, world: false, stick: false, hit: false } as const
/** The moves of a way. Made when somebody sets out on one: whoever never does does not have them. */
function moves(stance?: string): Record<string, HeroMove> {
  poses(); const out: Record<string, HeroMove> = {}; for (const [name, of] of Object.entries({ ...LOOKS, ...(stance ? RIDES(stance) : {}) })) {
    const [like, say, look, more]: [HeroMove['like'], string, MoveLook, Partial<HeroMove>?] = of(); out[name] = { of: 'way_run', like, say, cut: SHUT, look, ...(more?.starts ? { when: (b) => bodies.get(b.e as Entity)?.on ? undefined : 'he is on no way' } : {}), ...more, step(b) { const w = bodies.get((b as Body).e); if (!w?.on) return ''; const next = moveOf(w); if (next !== (b as Body).body.name) return next; lay(b as Body) } }
  } return out
}

/** What a body that has no such moves needs, so that it can be set down. */
interface Carried extends Entity {
  _move?: (dt: number) => void; grounded?: boolean; normal?: Vector3; steer?: number; controls?: { steer: number; throttle?: number }; steers?: boolean; skills?: Nimble['skills']; wish?: Vector3
  /** Of a creature: its legs, what it is told to look like, how it plays its curves, and how it takes a landing. */ walker?: { mover: Mover }; mime?: Mime | null; restyle?: unknown; play?(move: string, o: { fade: number }): unknown; stop(move?: string): void; landed?(hard: number): void; _pose?: { bump(v: number): void }
}
interface Mime { side?: number; ahead?: number; run?: number; up?: number; grounded: boolean }
const _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/** What stands in the way of others takes no part in it while the way has it. Whoever was removed meanwhile has no such body any more. */ const solid = (e: Entity, on: boolean) => { if (e.g.entities.includes(e)) e.body?.rb.setEnabled(on) }

/** Takes somebody onto the way. The answer lets go of him again. */
export function takes(e: Entity, w: Going): () => void {
  bodies.set(e, w); const c = e as Carried, { skills } = c, off = () => { bodies.delete(e) }
  // A walker of its own would hear the jump button as well.
  const steers = c.steers, walks = 'walker' in e; if (walks) c.steers = false; if (c.restyle) return leads(c, w, () => { off(); c.steers = steers })
  if (skills) { const all = moves(w.how === 'ride' ? w.stance ?? 'hill_slide' : undefined); for (const [name, m] of Object.entries(all)) skills.learn(name, m); return () => { off(); if (walks) c.steers = steers; for (const name of Object.keys(all)) skills.learn(name, false) } }
  const own = Object.prototype.hasOwnProperty.call(e, '_move') ? c._move : undefined; solid(e, false); let turn = 0
  c._move = (dt) => {
    if (!w.on) return; const r = w.legs, yaw = e.yaw; e.pos.copy(w.at); e.vel.copy(w.vel); e.yaw = w.yaw; e.quat.setFromAxisAngle(UP, w.yaw).premultiply(_q.setFromUnitVectors(UP, w.up)) /* an actor keeps how it leans when its yaw is set */
    turn = damp(turn, clamp(-angleTo(yaw, w.yaw) / dt * 0.6, -1, 1), 10, dt); c.steer = turn; if (c.controls) c.controls.steer = turn; if ('grounded' in e) c.grounded = r.mode !== AIR; c.normal?.copy(w.up)
  }
  return () => { off(); if (own) c._move = own; else delete c._move; solid(e, true) }
}
/** Holds still but for what it plays, and falls or rises. */ const STILL: Mime = { side: 0, ahead: 0, run: 0, grounded: true }, ALOFT: Mime = { up: 0, grounded: false }
/** A creature, whether it walks, flies, floats, swims, rolls about as a ball or is moved by its game. Its own clockwork goes on, legs and wings and fins and what it plays, only it does not carry it: it is set down where the way has it. */
function leads(c: Carried, w: Going, off: () => void): () => void {
  learns(); const clock = c._move!, own = Object.prototype.hasOwnProperty.call(c, '_move'), skills = c.skills!; c.wish?.set(0, 0, 0); solid(c, false); let shown = '', flew = 0
  c._move = (dt) => {
    if (!w.on) { clock.call(c, dt); return } const { walker, vel } = c, r = w.legs, air = r.mode === AIR && w.how !== 'wings' && !w.soars || r.mode === OUT && w.why === 'fell', hard = -vel.y; let now = moveOf(w); if (now === 'way_ride') now = w.stance ?? 'hill_slide'; else if (now === 'way_wall') now = r.on!.to! > 0 ? 'way_wall_right' : 'way_wall_left'; else if (now === 'way_flat') now = 'way_caught'
    if (now !== shown) { const was = shown; shown = now; if (now in CURVES) c.play!(now, { fade: 0.06 }); else if (was in CURVES) c.stop(was); if (now === 'way_leap' || now === 'way_flip' || now === 'way_hop') c._pose?.bump(3.4) }
    // Feet go on where it runs: on the ground and along a wall. In the air they hang, and on what carries it they stay where they are.
    ALOFT.up = r.vy; c.mime = air ? ALOFT : now === 'way_run' || now.startsWith('way_wall') || now in TRIPPED ? null : STILL; if (air) vel.set(0, 0, 0); c.walker = undefined; clock.call(c, dt); c.walker = walker
    c.pos.copy(w.at); vel.copy(w.vel); c.yaw = w.yaw; if (walker) { const m = walker.mover; m.grounded = !air; m.air = air ? m.air + dt : 0; m.normal.copy(w.up); m.lift = 0 } if (!air && flew > 0.12) c.landed?.(clamp(hard, 3, HARD)); flew = air ? flew + dt : 0
  }
  return () => { off(); if (own) c._move = clock; else delete c._move; skills.state = ''; c.mime = null; if (shown in CURVES && c.alive) c.stop(shown); solid(c, true) }
}
const TRIPPED: Record<string, true> = { way_trip: true, way_bump: true, way_left: true, way_right: true }
