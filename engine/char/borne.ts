// People on people: on a back, in two arms, over a shoulder. By the rules whoever is carried has a place seen from his bearer, as a load has
// one (carry.ts), and does what he does with a move of his own (borne). In the picture he goes along with the chest under him, and each of the
// two has his hands on the other. A creature that is picked up lies in the arms like that too.
import { Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import { smooth, wrapAngle } from '../core/math'
import { STEP } from '../core/time'
import { loadsOf, type Burden } from './carry'
import type { Character } from './character'
import type { Body } from './motion/body'
import type { LimbName } from './motion/move'
import { Flesh, on, type Bone } from './motion/pairs'
import { B, type Pose } from './motion/pose'

/** How somebody is carried. */
export type Seat = 'back' | 'arms' | 'shoulder'
/** What a game says of somebody who can be carried: g.carry(friend, { hold: 'back' }). */
export interface Riding {
  /** On the 'back', in the 'arms', over the 'shoulder'. Default: whoever is awake and grown up on the back, others in the arms. */
  hold?: Seat
  /** Metres per second he is thrown forward. Default 0: he is set down. */
  throw?: number
  /** Speed of whoever carries, 0..1. Default by how much the other one weighs. */
  pace?: number
}
/** In these he does nothing for himself: he hangs in the arms, and lies where he is put. */
const LIMP = new Set(['asleep', 'downed', 'floored', 'face_down', 'dazed', 'lying'])
const _v = new Vector3(), _w = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), UP = new Vector3(0, 1, 0), ONE = new Quaternion()

/** Does he have arms and legs that can be taken hold of? */
export const bones = (m: Body) => !!(m.e as unknown as Character).rig
const isLimp = (m: Body) => LIMP.has(m.body.name)
/** How he is carried if nobody says it: whoever holds on by himself and is no child, on the back. */
const seatFor = (b: Body, m: Body, hold?: Seat): Seat => hold ?? (isLimp(m) || m.full < 0.66 * b.full || !bones(m) ? 'arms' : 'back')
/** On which side of him his bearer is: 1 on his right one, -1 on the left. It tells which arm goes under his knees. */
const sideOf = (b: Body, m: Body, hold: Seat) => hold === 'arms' && isLimp(m) && (b.pos.x - m.pos.x) * Math.cos(m.yaw) - (b.pos.z - m.pos.z) * Math.sin(m.yaw) > 0 ? -1 : 1
/** Where somebody stands who wants to pick him up, and which way he looks there. */
export function reachFor(b: Body, m: Body, seat: Seat | undefined, to: Vector3): number {
  const hold = seatFor(b, m, seat), y = m.yaw, s = Math.sin(y), c = Math.cos(y), limp = isLimp(m), d = limp ? 0.27 * b.full : 0.25 * (b.full + m.full)
  if (hold === 'arms' && limp) { const side = sideOf(b, m, hold); to.set(m.pos.x - side * c * d, m.pos.y, m.pos.z + side * s * d); return y + side * Math.PI / 2 }
  if (hold === 'back') { to.set(m.pos.x + s * d, m.pos.y, m.pos.z + c * d); return y }
  // From wherever he comes.
  const x = b.pos.x - m.pos.x, z = b.pos.z - m.pos.z, far = Math.hypot(x, z) || 1; to.set(m.pos.x + x / far * d, m.pos.y, m.pos.z + z / far * d); return Math.atan2(-x, -z)
}
/** He takes him up. Speed by what he weighs: a friend of his own size is no small thing, a child is. */
export function bears(b: Body, m: Body, o: Riding = {}): Rider {
  const R = new Rider(b, m, o), was = o.pace ?? 1 - 0.36 * Math.min(1.4, (m.full / b.full) ** 2); b.load = R; b.e.pace *= was; loadsOf(b.e.g).push({ e: m.e, who: b.e, o: { throw: o.throw ?? 0 }, t: 0, size: m.r, told: '', was, load: R }); m.e.data.$by = b.e; return R
}

export class Rider implements Burden {
  readonly holds: Burden['holds'] = {}; readonly limbs: LimbName[] = []; readonly under: Burden['under'] = {}; readonly half: number; readonly size: Vector3; readonly hold: Seat; readonly aheadOfTurn = 0; readonly placed = true
  /** What he did when he was picked up, and whether he is of no help; and whether something makes him sleep that passes. */ readonly was: string; readonly limp: boolean; private readonly drugged: boolean
  /** Where his bearer goes to pick him up: which side of him, 1 is his right one. */ readonly side: 1 | -1
  /** The place of his feet, seen from his bearer, on this step and the one before; and how far he is turned from him. */
  private readonly is = new Vector3(); private readonly old = new Vector3(); private readonly from = new Vector3(); private readonly to = new Vector3(); private turn = 0; private turned = 0; private turns = 0; private wound = 0
  private t = 0; private lasts = 0; private arc = 0; /** How much he goes along with the chest. */ private with = 0; private before = 0; private had = 0; private wants = 0
  /** He is off the ground. */ up = false
  constructor(readonly b: Body, readonly m: Body, readonly o: Riding = {}) {
    this.was = m.body.name; this.limp = isLimp(m); this.drugged = !!m.e.afflicted?.('sleep'); this.hold = seatFor(b, m, o.hold); this.half = m.r; this.size = new Vector3(2 * m.r, m.full, 2 * m.r); this.side = sideOf(b, m, this.hold)
  }
  get e() { return this.m.e } get ahead() { return this.is.z }
  /** Where he is carried. */
  private home(to: Vector3) {
    const { b, m, side } = this, f = b.full; if (!bones(m)) return to.set(0, 0.8 * b.shoulder - 0.55 * m.full, 0.12 * f + m.r)
    return this.hold === 'back' ? to.set(0, b.hips + 0.035 * f - m.hips, -0.115 * f) : this.hold === 'arms' ? to.set(-0.06 * f * side, b.shoulder - 0.168 * f - m.hips, (0.06 + 0.072 * m.full / f) * f) : to.set(-0.1 * f, b.shoulder + 0.045 * f - m.hips, 0.085 * f)
  }
  /** Radians that he is turned from the way his bearer looks. */
  private get round() { return !bones(this.m) ? -Math.PI / 2 : this.hold === 'back' ? 0 : this.hold === 'arms' ? -this.side * Math.PI / 2 : Math.PI }
  private goes(to: Vector3, seconds: number, turn: number, on: number, arc = 0) { this.from.copy(this.is); this.to.copy(to); this.t = 0; this.lasts = seconds; this.wound = this.turn; this.turns = this.turn + wrapAngle(turn - this.turn); this.wants = on; this.had = this.with; this.arc = arc }
  /** Off the ground, and up to where he is carried. */
  lifts(seconds: number) {
    const { b, m, is } = this, x = m.pos.x - b.pos.x, z = m.pos.z - b.pos.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); is.set(x * c - z * s, m.pos.y - b.pos.y, x * s + z * c); this.old.copy(is); this.turn = this.turned = wrapAngle(m.yaw - b.yaw); this.up = true; m.rider = this; (m.e as unknown as Character).stop?.(); m.becomes('borne'); b.e.emit('lift', m.e); this.goes(this.home(_v), seconds, this.round, 1, this.hold === 'back' ? 0.1 * b.full : 0); this.takes(b.e.g.clock.tick, 0.2)
  }
  /** His bearer's hands go to him. */
  private takes(from: number, way: number) {
    const { m, side, hold } = this, put = (l: LimbName, bone: Bone, x: number, y: number, z: number, along = 0) => { this.holds[l] = { grip: on(new Flesh(m.e, bone, { x, y, z }, along), 'flat'), from, way }; this.limbs.push(l) }
    if (!bones(m)) { put('handL', 'hips', 0.5, -1, -0.2); put('handR', 'chest', 0.5, -1, 0.2) }
    else if (hold === 'back') { put('handL', 'thighL', 0.6, 0, -1, 0.5); put('handR', 'thighR', -0.6, 0, -1, 0.5) }
    // One arm behind his shoulders, the other one under his knees: both hands come up on the far side of him.
    else if (hold === 'arms') { put(side > 0 ? 'handL' : 'handR', 'middle', -0.25 * side, 0.4, -1); put(side > 0 ? 'handR' : 'handL', side > 0 ? 'thighL' : 'thighR', 0.55 * side, 0, -1, 0.68) }
    else put('handR', 'thighL', 0, 0, -1, 0.55)
  }
  /** One step, when both have gone their way. */
  step() {
    const { b, m, is, e } = this; if (!this.up) return; const u = this.lasts ? Math.min(1, (this.t += STEP) / this.lasts) : 1, k = smooth(0, 1, u)
    this.old.copy(is); this.turned = this.turn; this.before = this.with; is.lerpVectors(this.from, this.to, k); is.y += this.arc * 4 * u * (1 - u); this.turn = this.wound + (this.turns - this.wound) * k; this.with = this.had + (this.wants - this.had) * k
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw); e.pos.set(b.pos.x + is.x * c + is.z * s, b.pos.y + is.y, b.pos.z - is.x * s + is.z * c); e.yaw = b.yaw + this.turn; e.vel.copy(b.vel as Vector3); (e as unknown as Character).lifted = 0; m.m.grounded = false; m.m.air = 0.2
  }
  private readonly drawn = new Vector3(); private readonly rotation = new Quaternion(); private shown = false
  /** @internal */ again() { if (!this.shown || !this.up) return; const ob = this.e._ob; ob.position.copy(this.drawn); ob.quaternion.copy(this.rotation); ob.updateMatrixWorld(true) }
  /** @internal Draws him where the chest of his bearer takes him: it bends, turns and rises with every step, and most of that he goes along with. */
  bear(p: Pose, breast: Vector3, alpha: number, off = 0) {
    if (!this.up) return; const ob = this.e._ob, at = p.at, s = Math.hypot(at[0], at[1], at[2]), k = this.before + (this.with - this.before) * alpha, i = B.chest, o = _v.lerpVectors(this.old, this.is, alpha).divideScalar(s)
    // The turn that his bearer still has to make is none of the small ones that come with each step.
    const turn = _q.set(p.G[i * 4], p.G[i * 4 + 1], p.G[i * 4 + 2], p.G[i * 4 + 3]).premultiply(_r.setFromAxisAngle(UP, -off)).normalize().slerp(ONE, 1 - 0.8 * k).premultiply(_r.setFromAxisAngle(UP, off * k))
    o.sub(breast).applyQuaternion(turn).add(breast).addScaledVector(_w.set(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]).sub(breast), k)
    const x = at[0] * o.x + at[4] * o.y + at[8] * o.z + at[12], y = at[1] * o.x + at[5] * o.y + at[9] * o.z + at[13], z = at[2] * o.x + at[6] * o.y + at[10] * o.z + at[14]
    ob.position.set(x, y, z); ob.quaternion.copy(turn.premultiply(_r.setFromAxisAngle(UP, Math.atan2(at[8], at[10]))).multiply(_r.setFromAxisAngle(UP, this.turned + (this.turn - this.turned) * alpha))).normalize(); ob.updateMatrixWorld(true); this.drawn.copy(ob.position); this.rotation.copy(ob.quaternion); this.shown = true
  }
  /** Sets him on his feet, or lays him down. */
  down(seconds: number) {
    const { b, m } = this, f = 0.27 * b.full + (this.limp ? 0 : 0.18 * m.full), back = this.hold === 'back', z = back ? -0.24 * b.full - 0.12 * m.full : f, x = b.pos.x + Math.sin(b.yaw) * z, w = b.pos.z + Math.cos(b.yaw) * z, floor = b.e.g.physics.ground(x, w, b.pos.y + 0.8 * b.shoulder, b.e)?.y ?? b.pos.y
    this.goes(_v.set(0, Math.min(0.5, Math.max(-0.5, floor - b.pos.y)), z), seconds, this.limp ? this.round : back ? 0 : Math.PI, 0); if (!this.limp) m.becomes('set_off')
  }
  /** He leaves the arms: on his feet, lying as before, or flying at this speed. */
  lets(v?: Vector3) {
    const { b, m, e } = this, g = b.e.g, list = loadsOf(g), i = list.findIndex((l) => l.load === this); if (b.load === this) b.load = undefined; if (i >= 0) { b.e.pace /= list[i].was; list.splice(i, 1); if (b.e.player) g.emit('usable', b.e.player, null) }
    if (m.rider !== this) return; m.rider = undefined; if (!e.alive || !this.up) return
    e.vel.copy(v ?? b.vel as Vector3); m.off = 0; if (v) { m.from.copy(v); m.becomes('flung'); g.sfx?.('whoosh', { at: e, volume: 0.6 }); e.emit('$thrown', b.e); b.e.emit('throw', e); return }
    if (this.limp && this.with < 0.5) { m.becomes(this.drugged && !e.afflicted?.('sleep') ? 'comes_to' : this.was === 'lying' || this.was === 'asleep' ? 'asleep' : 'downed'); if (m.body.name !== 'comes_to') m.body.t = 9 } else m.becomes('')
  }
  throws() { const { b } = this, v = this.o.throw || 7, k = b.e.skills.plane, s = Math.sin(b.yaw), c = Math.cos(b.yaw); this.lets(_b.set(k === 'z' ? 0 : s * v + b.vel.x * 0.6, 4.4, k === 'x' ? 0 : c * v + b.vel.z * 0.6)) }
  get throwable() { return !!this.o.throw }
  winds(seconds: number) { this.goes(this.home(_v).add(_w.set(0, 0.1 * this.b.full, -0.05 * this.b.full)), seconds, this.round, 1) }
  swings(seconds: number) { this.goes(this.home(_v).add(_w.set(0, 0.12 * this.b.full, 0.2 * this.b.full)), seconds, this.round, 0.3) }
  /** Does his bearer let go of him by himself? */
  get lost() { const { b, m, e } = this; return !b.e.alive || !e.alive || !!b.e.parent || !!e.parent || b.on === 'water' || b.on === 'hold' || b.on === 'down' || (b.body.x.m.tall ?? 1) < 0.6 || !!b.e.swimming || m.rider !== undefined && m.rider !== this }
}
/** Whoever is carried goes with his bearer, before anybody's cue is written. */
export function stepRiders(g: Game) { for (const { load } of loadsOf(g)) if (load instanceof Rider && !load.lost) load.step() }
