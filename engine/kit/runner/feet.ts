// Puts whoever runs where the rules of the run have him (rules.ts), and shows what he does there. People, creatures and heroes of a game's own do it with moves,
// which they learn when a run begins; a vehicle or anything that code moves is set down on the way and turns its wheels as if it drove there.
import { Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { angleTo, clamp, damp } from '../../core/math'
import type { Body } from '../../char/motion/body'
import { moveNamed, type HeroMove, type MoveLook } from '../../char/motion/move'
import type { Mover } from '../../char/controller'
import type { Doing, Nimble } from '../../char/skills'
import { poses } from './rides'
import { AIR, DUCK, OUT, RAIL, WALL, type Legs } from './rules'

/** What is told of somebody to whoever shows him, on every step. */
export interface Going {
  /** Where he is in the world, how fast, and out of the way under him. */ readonly at: Vector3; readonly vel: Vector3; readonly up: Vector3
  /** Which way he looks, and how fast that turns, radians a second. */ yaw: number; turn: number; readonly legs: Legs
  /** He runs. Else he stands, or is where his game has him. */ on: boolean
  /** On feet, on something that carries him (its stance), or in the air all the time. */ how: 'feet' | 'ride' | 'wings'; stance?: string
  /** Seconds since he stumbled and since it was over for him, and what of: 'front' 'fell' …. */ tripped: number; ended: number; why: string
  /** How high the ground is where he comes down, in the world, and in how many seconds. */ brim: number; due: number
  /** How many jumps he has made, so that not every one looks like the one before. */ leaps: number
  /** Metres a second he wants to go: feet go by it while he gathers speed. */ v: number
}
const going = new WeakMap<Entity, Going>()
/** m/s at which he comes down hard. */ const HARD = 13
const look = (name: string, o: Partial<MoveLook> = {}): MoveLook => ({ ...moveNamed(name)!.look, ...o })

/** Which of the moves shows what he does now. */
function moveOf(w: Going): string {
  const r = w.legs; if (r.mode === OUT) return w.why === 'fell' ? 'way_drop' : w.why === 'front' ? w.ended < 0.42 ? 'way_crash' : 'way_down' : w.why === 'home' ? 'way_home' : 'way_caught'
  if (w.how === 'wings') return 'way_fly'; if (w.how === 'ride') return r.mode === AIR ? 'way_hop' : r.mode === DUCK ? 'way_tuck' : 'way_ride'
  switch (r.mode) { case AIR: return r.slam ? 'way_slam' : r.t < 0.05 && r.vy <= 0 || r.off !== 1 && r.vy < -1 && r.t > 0.1 ? 'way_fall' : w.leaps % 4 === 3 ? 'way_flip' : 'way_leap'; case DUCK: return r.low < 0.45 && w.legs.t < 0.45 && w.legs.low > 0 && w.legs.t + w.legs.low < 0.5 ? 'way_roll' : 'way_slide'; case RAIL: return 'way_rail'; case WALL: return 'way_wall' }
  return w.tripped < 0.5 ? 'way_trip' : 'way_run'
}
/** Sets him down there. */
function lay(b: Body) {
  const w = going.get(b.e)!, { legs: r } = w, m = b.m, e = b.e, was = b.off, air = r.mode === AIR || r.mode === WALL || r.mode === RAIL || w.how === 'wings' || r.mode === OUT && w.why === 'fell'; if (!air && was > 0.12 && e.vel.y < -2) b.ways.landed(b, clamp(-e.vel.y, 3, HARD), was)
  e.pos.copy(w.at); e.vel.copy(w.vel); e.yaw = w.yaw; m.grounded = !air; m.air = air ? m.air + 1 / 60 : 0; m.normal.copy(w.up); m.ground = undefined; m.lift = 0; b.off = air ? was + 1 / 60 : 0; b.fell = Math.min(0, e.vel.y); b.met = 0; b.moved = b.carried = true; b.due = r.mode === AIR ? w.due : 0; b.brim = w.brim
}
const SHUT = { dash: false, jump: false, roll: false, crouch: false, use: false, attack: false, world: false, stick: false, hit: false } as const
const move = (like: HeroMove['like'], say: string, l: MoveLook, o: Partial<HeroMove> = {}): HeroMove => ({
  of: 'way_run', like, say, cut: SHUT, look: l, ...o,
  step(b) { const w = going.get((b as Body).e); if (!w?.on) return ''; const next = moveOf(w); if (next !== (b as Body).body.name) return next; lay(b as Body) },
})
/** Made when the first run begins: whoever never runs does not have them. */
const moves = (): Record<string, HeroMove> => ({
  way_run: move('run', 'Runs by himself. Swipe, or push the stick, to change lanes.', {}, { stride: true, starts: { world: ['ground', 'air', 'hold', 'water', 'down'] }, when: (b) => going.get(b.e as Entity)?.on ? undefined : 'he is on no way' }),
  way_leap: move('jump', 'Swipe up, push the stick up or press [jump].', look('long'), { on: 'air' }),
  way_flip: move('jump', 'Every fourth jump is a somersault.', { stance: 'flip', turn: { axis: 'x', rounds: 1, from: 0.08, by: 0.86 } }, { on: 'air' }),
  way_fall: move('fall', 'Runs off an edge.', look('fall'), { on: 'air' }),
  way_slam: move('fall', 'Swipe down in the air.', look('fall'), { on: 'air' }),
  way_slide: move('slide', 'Swipe down, or pull the stick back.', look('slide')),
  way_roll: move('dash', 'Swipe down in the air: he rolls on.', look('roll'), { beats: { over: 0.22, foot: 0.1, up: 0.1 }, open: undefined }),
  way_rail: move('rail', 'Land on a rail.', look('rail'), { on: 'hold' }),
  way_wall: move('wall', 'Swipe towards a wall beside the way.', look('wall_run'), { on: 'hold' }),
  way_trip: move('run', 'Runs into something low.', look('stumble'), { stride: true, begin: (b) => b.jolt('trip', 1, b.vel) }),
  way_crash: move('fall', 'Runs into a wall.', look('bonk'), { on: 'air' }),
  way_down: move('crouch', 'It is over for him.', look('dazed'), { on: 'down', beats: { sit: 0.16, see: Infinity } }),
  way_drop: move('fall', 'Falls into a gap.', { face: 'shock', stance: 'whoops', feet: 'free' }, { on: 'air' }),
  way_caught: move('crouch', 'Somebody has him.', look('dazed'), { on: 'down', beats: { sit: 0.16, see: Infinity } }),
  way_home: move('run', 'He is there.', {}, { stride: true }),
  way_fly: move('glide', 'Flies.', { stance: 'soar', feet: 'free', tilt: (_c, o) => { o.x = 1.15 } }, { on: 'air' }),
})
/** On something that carries him: upright, small, and in the air. */
const rides = (stance: string): Record<string, HeroMove> => ({
  way_ride: move('slide', 'Rides on something.', { stance, feet: 'free', join: 0.25 }),
  way_tuck: move('slide', 'Swipe down: he makes himself small on it.', { stance, feet: 'free', tilt: (_c, o) => { o.x = 0.28 } }, { tall: 0.6 }),
  way_hop: move('jump', 'Swipe up: he leaps with it.', { stance, feet: 'free', tilt: (c, o) => { o.x = c.vel.y * 0.03 } }, { on: 'air' }),
})
/** What a body that is no walker needs, so that it can be set down. */
interface Carried extends Entity {
  _move?: (dt: number) => void; grounded?: boolean; normal?: Vector3; steer?: number; controls?: { steer: number; throttle?: number }; steers?: boolean; skills?: Nimble['skills']; runner?: unknown; wish?: Vector3
  /** Of a creature: its legs, and what it is told to look like. */ walker?: { mover: Mover }; mime?: { grounded: boolean; up: number } | null
}
const _q = new Quaternion(), UP = new Vector3(0, 1, 0)
/** How a creature without such moves holds itself on the way, in words that it knows. */ const POSES: Partial<Record<number, Doing>> = { [DUCK]: 'slide', [RAIL]: 'rail', [WALL]: 'wall' }

/** What stands in the way of others takes no part in it while the way has it. Whoever was removed meanwhile has no such body any more. */ const solid = (e: Entity, on: boolean) => { if (e.g.entities.includes(e)) e.body?.rb.setEnabled(on) }

/** Takes somebody onto the way. The answer lets go of him again. */
export function takes(e: Entity, w: Going): () => void {
  going.set(e, w); const c = e as Carried, { skills } = c, off = () => { going.delete(e) }
  if (skills) {
    // A walker of its own would hear the jump button as well.
    const steers = c.steers, walks = 'walker' in e; if (walks) c.steers = false
    if (!c.runner || skills.floats) return leads(c, w, () => { off(); c.steers = steers })
    const all = w.how === 'ride' ? { ...moves(), ...rides(w.stance ?? 'hill_slide') } : moves(); if (w.how === 'ride') poses(); for (const [name, m] of Object.entries(all)) skills.learn(name, m); return () => { off(); if (walks) c.steers = steers; for (const name of Object.keys(all)) skills.learn(name, false) }
  }
  const own = Object.prototype.hasOwnProperty.call(e, '_move') ? c._move : undefined; solid(e, false); let turn = 0
  c._move = (dt) => {
    if (!w.on) return; const r = w.legs, yaw = e.yaw; e.pos.copy(w.at); e.vel.copy(w.vel); e.yaw = w.yaw; e.quat.setFromAxisAngle(UP, w.yaw).premultiply(_q.setFromUnitVectors(UP, w.up)) /* an actor keeps how it leans when its yaw is set */
    turn = damp(turn, clamp(-angleTo(yaw, w.yaw) / dt * 0.6, -1, 1), 10, dt); c.steer = turn; if (c.controls) c.controls.steer = turn; if ('grounded' in e) c.grounded = r.mode !== AIR; c.normal?.copy(w.up)
  }
  return () => { off(); if (own) c._move = own; else delete c._move; solid(e, true) }
}
/** A creature that no such move leads: it flies, floats, swims, rolls about as a ball, or its game moves it. Its own clockwork goes on, wings and fins and what it plays, only its legs do not carry it: it is set down where the way has it. */
function leads(c: Carried, w: Going, off: () => void): () => void {
  const clock = c._move!, own = Object.prototype.hasOwnProperty.call(c, '_move'), skills = c.skills!; c.wish?.set(0, 0, 0); solid(c, false)
  c._move = (dt) => {
    if (!w.on) { clock.call(c, dt); return } const { walker, vel } = c, r = w.legs, air = r.mode === AIR; skills.state = POSES[r.mode] ?? ''; c.walker = undefined; clock.call(c, dt); c.walker = walker
    c.pos.copy(w.at); vel.copy(w.vel); c.yaw = w.yaw; if (walker) { const m = walker.mover; m.grounded = !air; m.air = air ? m.air + dt : 0; m.normal.copy(w.up); m.lift = 0 } else c.mime = air ? { grounded: false, up: r.vy } : null
  }
  return () => { off(); if (own) c._move = clock; else delete c._move; skills.state = ''; c.mime = null; solid(c, true) }
}
