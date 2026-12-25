// Whoever takes part in a race: a vehicle, a craft with rules of its own, or somebody on foot or swimming. A race talks to all of them in the words of a vehicle.
// Vehicles and actors know them; here somebody with legs learns them. And here a computer driver learns what to do with each of them to get to a place.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { fail } from '../../core/errors'
import { clamp, damp, toVec, type Place } from '../../core/math'
import type { InputSetOptions, Player } from '../../input/input'
import type { TrackNear } from '../../world/track'
import { Actor } from '../actor'
import { lives } from '../figure'
import { obey, steerClear, wish } from '../flight/minds'
import { Vehicle } from '../vehicle'

/** Somebody who walks, runs or swims. */
export class Foot {
  readonly kind = 'foot'; readonly near: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }; _hint = -1
  readonly controls = { gas: 0, brake: 0, steer: 0, drift: false, boost: false, pitch: 0, lift: 0 }; readonly half = new Vector3(); readonly look = { color: undefined as string | undefined }; readonly rig = {}
  readonly tune = { speed: 5, turn: 7, accel: 0.5, brake: 20, circle: 0, drift: 0, nitro: 0, charge: 0, boost: 0.35, offroad: 1 }
  readonly drifting = 0; readonly level = 0; readonly nitro = 0; readonly automatic = false; readonly flies = false; readonly steers = true; readonly rider = undefined
  /** Stands and waits, as before the start. */ held = false
  pace = 1; boosting = 0; spinning = 0; through = 0; airTime = 0; private power = 0; private stuck = 0
  constructor(readonly who: any) { this.half.set(who.radius ?? 0.35, (who.height ?? 1.7) / 2, who.radius ?? 0.35); this.tune.speed = who.speed ?? 5 }
  get g() { return this.who.g } get label() { return this.who.label } get id() { return this.who.id } get name() { return this.who.name } set name(v: string) { this.who.name = v }
  get pos(): Vector3 { return this.who.pos } get vel(): Vector3 { return this.who.vel } get yaw(): number { return this.who.yaw } set yaw(v: number) { this.who.yaw = v } get data() { return this.who.data } get alive(): boolean { return this.who.alive } get _ob() { return this.who._ob }
  get safe(): number { return this.who.safe } set safe(v: number) { this.who.safe = v } get player(): Player | undefined { return this.who.player } set player(p: Player | undefined) { this.who.player = p } get grounded(): boolean { return this.who.grounded ?? true } get up() { return UP } get forward(): Vector3 { return this.who.forward }
  get speed() { return Math.hypot(this.vel.x, this.vel.z) } get kmh() { return Math.round(this.speed * 3.6) }
  on(name: string, fn: (x: any) => void) { return this.who.on(name, fn) } emit(name: string, x?: any) { return this.who.emit(name, x) } _snap() { this.who._snap() }
  control(p: Player | false) {
    const w = this.who, was: Player | undefined = w.player; if (p) w.possess(p, false); else if (was) { w.player = undefined; if (was.entity === w) was.entity = undefined; w.removeTag('player') } return this
  }
  view() { const w = this.who; if (w.player) w.possess(w.player); return this }
  boost(seconds = 1, power = 0.35) { this.power = power; this.boosting = Math.max(this.boosting, seconds); this.emit('boost', { seconds, power }); return this }
  spinOut(seconds = 1, o: { from?: Entity; toss?: number } = {}) { const w = this.who; if (w.safe > 0 || !w.alive) return false; this.boosting = 0; this.spinning = seconds; w.move({ x: 0, z: 0 }); if (w.stun) w.stun(seconds); else w.rooted = Math.max(w.rooted, seconds); if (o.toss) w.push(new Vector3(0, o.toss, 0)); w.safe = seconds + 1.2; this.emit('spinout', { from: o.from }); return true }
  reset(at: Place, yaw = this.yaw) { const w = this.who; toVec(at, w.pos, undefined, `${this.label}.reset`); w.yaw = yaw; w.vel.set(0, 0, 0); this.spinning = this.boosting = this.stuck = 0; w.safe = Math.max(w.safe, 1.2); w._snap(); this.emit('reset'); return this }
  jump(height?: number) { this.who.jump?.(height); return this }
  /** One step of a race: what it is told, and how fast it gets on. Water and mud make their own top speed, which nobody knows but by looking. */
  _step(dt: number) {
    const w = this.who, p: Player | undefined = w.player, dir = p?.input.dir, push = dir ? Math.hypot(dir.x, dir.z) : this.controls.gas; if (p) this.controls.gas = push; this.boosting = Math.max(0, this.boosting - dt); this.spinning = Math.max(0, this.spinning - dt); this.airTime = this.grounded ? 0 : this.airTime + dt
    w.pace = this.pace * (this.boosting > 0 ? 1 + this.power : 1); if (this.held) w.rooted = Math.max(w.rooted, dt * 1.5); else if (push > 0.9 && this.spinning <= 0) this.tune.speed = Math.max(0.5, damp(this.tune.speed, this.speed / w.pace, this.speed > this.tune.speed * w.pace ? 4 : 0.4, dt))
  }
  _idle(dt: number) { this.stuck = !this.held && this.spinning <= 0 && this.speed < 0.6 && this.controls.gas > 0.3 ? this.stuck + dt : 0; return this.stuck }
}
const UP = new Vector3(0, 1, 0), _d = new Vector3(), _f = new Vector3(), _w = wish(), /** Seconds that takes. */ LAG = 0.22

/** What a race may be run with. Everything else is told what to do instead. */
export function craftOf(e: Entity, where: string): Vehicle {
  if (e instanceof Vehicle) return e; if (e instanceof Actor) return e as unknown as Vehicle; if (lives(e) && typeof (e as any).possess === 'function') return new Foot(e) as unknown as Vehicle
  return fail(`${where}: ${(e as Entity)?.label ?? String(e)} cannot take part in a race.`, 'craft gives a vehicle, a character, a creature, or something moved by your own rules: craft: (who) => g.actor(model, { step(dt, input, me) { … } }).')
}
/** Who that is, as an entity: what sounds, sparks and cameras go by. */
export const whoOf = (v: Vehicle): Entity => (v as unknown) instanceof Foot ? (v as unknown as Foot).who : v

/** What flies goes on for a moment the way it went, wherever its nose points by now: the way to a place from where that will have carried it. */
export const wayTo = (v: Vehicle, to: Vector3, out: Vector3) => { const f = _f.copy(v.forward), along = v.vel.dot(f); return out.copy(to).sub(v.center).addScaledVector(v.vel, -LAG).addScaledVector(f, along * LAG) }
/** A computer driver has made up its mind where to go: whatever does not drive like a car is told in its own way. gas below 0 brakes. */
export function follow(v: Vehicle, to: Vector3, gas: number) {
  const x = v as unknown; if (x instanceof Actor) { x.drive(x._press(to, gas)); return }
  if (x instanceof Foot) { _d.copy(to).sub(x.pos).setY(0); const d = _d.length(); if (d > 0.05) _d.multiplyScalar(clamp(gas) / d); x.controls.gas = clamp(gas); x.who.move({ x: _d.x, z: _d.z }, true); return }
  if (v.flies) { wayTo(v, to, _w.dir).normalize(); steerClear(v, _w.dir); _w.gas = clamp(gas); v.steerBy = 'look'; obey(v, _w) }
}
/** The same for a person whose buttons are pressed: undefined for what is driven with wheel and pedals. */
export function press(v: Vehicle, to: Vector3, gas: number): InputSetOptions | undefined {
  const x = v as unknown; if (x instanceof Actor) return x._press(to, gas); if (!(x instanceof Foot)) return
  _d.copy(to).sub(x.pos).setY(0); const d = _d.length(); if (d > 0.05) _d.multiplyScalar(clamp(gas) / d); return { dir: { x: _d.x, z: _d.z }, hold: [] }
}
/** Does it go where it is told by its own means, rather than by wheel and pedals? */
export const free = (v: Vehicle) => !((v as unknown) instanceof Vehicle) || v.flies
