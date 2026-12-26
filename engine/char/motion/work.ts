// What hands work on: a thing that g.use offers, a door, a load. It is made with the press, by the rules. His hands set out for it when they
// can get there, he takes a step or two towards it while the stick rests, and what it does follows when they are on it.
import { Quaternion, Vector3, type Object3D } from 'three'
import type { Entity } from '../../core/entity'
import { clamp, wrapAngle, yawOf } from '../../core/math'
import { STEP } from '../../core/time'
import type { Door } from '../../world/level/doors'
import { Prop } from '../../world/props'
import { handsOf, type Body } from './body'
import { clearOf, gripPlace, guess, spotOn, TwistKnob, type How, type Spot } from './knobs'
import type { Grip, LimbName, V3 } from './move'

const _p = new Vector3(), _q = new Quaternion(), _v = new Vector3(), _w = new Vector3(), _r = new Quaternion()
/** What it does happens at the latest so many seconds after the press, wherever his hands are; so long they go on trying; and that is how long they are on their way, at least and at most, and for each metre. */
const SOON = 0.3, TRY = 0.7, WAY = [0.13, 0.34, 0.24]
/** How a thing is used: by which move, where, and what comes of it. */
export interface Use { how?: How; /** The game has said how: then the part under his hands moves by itself. Else the game moves it, and they follow. */ own?: boolean; /** Where hands go, seen from the thing. */ grip?: readonly number[]; label?: string; /** It takes as long as the button is held. */ long?: boolean; run?(): void }

export class Work {
  readonly how: How; /** Where his hands go: found anew from where he is until they set out. A seat has none. */ spot!: Spot
  /** The way he still has to turn to. */ turn?: number; /** Seconds since the press, and when his hands set out for it. */ t = 0; out = -1; /** How long they are on their way. */ way = 0.16; /** Metres over the ground from which they get there: how near one comes to it. */ near = 0; /** Seconds that he has stood before it. */ still = 0; /** Did the stick rest when he set out for it? */ rests = false
  /** Of what takes a while: how far it has come, 0 to 1, and the step on which the button was last held. */ got = 0; held = -1
  /** So many seconds after the press he gives it up, and what it does happens if the game has said how: what is heavy and lies on the ground takes longer. */ readonly last: number
  /** Has it done what it does? */ over = false; /** Share of his speed that it leaves to his legs, if that is not what its move says. */ legs?: number; /** The hands that he has on it. */ readonly limbs: LimbName[] = []
  /** The part that moves under his hands, if the game says how it is worked, and how it stood. */ private part?: { ob: Object3D; q: Quaternion; p: Vector3 }; private readonly turned = new Quaternion()
  constructor(readonly e: Entity, readonly o: Use = {}) { this.how = o.how ?? guess(e, o.label); this.last = this.how === 'gate' ? 1.1 : TRY }
  does() { if (!this.over) { this.over = true; this.o.run?.() } }
  /** Is the button still held? */ get on() { return this.held >= this.e.g.clock.tick - 1 }
  /** Moves the part under his hands, 0 to 1 of its way; a lever that is down goes up again. */
  moves(k: number) {
    const { spot: S, e } = this; if (!this.o.own || !S.part || !S.by || !S.axis) return; let P = this.part
    if (!P) { const ob = e.object.getObjectByName(S.part.name); if (!ob) return; const rest = (ob.userData.rest ??= { q: ob.quaternion.clone(), p: ob.position.clone(), on: false }) as { q: Quaternion; p: Vector3; on: boolean }; P = this.part = { ob, q: rest.q, p: rest.p }; this.back = rest.on && !/^(button|valve|crank|key|pump)$/.test(this.how); rest.on = !this.back }
    const x = this.back ? 1 - k : k; if (S.slides) P.ob.position.copy(P.p).addScaledVector(S.axis, S.by * x); else P.ob.quaternion.copy(this.turned.setFromAxisAngle(S.axis, S.by * x)).multiply(P.q)
  }
  /** His hands let go of it, though the thing goes on. */ lets(b: Body) { if (this.limbs.length) { b.drop(); this.limbs.length = 0 } }
  private back = false; /** Where the places on it were before they were moved about. */ homes?: { left: V3; right: V3 }
}
/** What g.use says that a thing does. */
export const runOf = (b: Body, e: Entity): (() => void) | undefined => { const u = ((b.e.g as any)._usable as { e: Entity; done: boolean; o: { once?: boolean; run(who: Entity, self: Entity): void } }[] | undefined)?.find((x) => x.e === e && !x.done); return u && (() => { if (u.o.once) u.done = true; u.o.run(b.e, e); e.emit('interact', b.e) }) }

// ---- getting there ----
/** Metres over the ground from his middle at which a hand gets to something so high, without help and with it. */
export const reachOf = (b: Body, y: number, most = false) => { const L = (most ? 1.15 : 0.85) * b.arm, up = Math.min(0.8 * L, Math.abs(y - b.pos.y - b.shoulder)); return Math.max(b.r + 0.02, Math.sqrt(L * L - up * up)) }
/** Seconds that he needs, once he stands, to get down to something low or over to something that is a little too far: metres that his chest and knees have to give. */
const bends = (b: Body, d: number, y: number) => { const more = Math.hypot(d, y - b.pos.y - b.shoulder) - 0.85 * b.arm; return more > 0.02 ? 0.04 + more / 2.4 : 0 }
/** Finds where his hands go, from where he is now. */
export function seek(b: Body, w: Work) {
  const { e } = w; if (w.how === 'door' && 'latch' in e && latches(b, w, e as Door)) return; const at = e.parent ? e.place : e.pos; _r.identity(); for (let x: Entity | undefined = e; x; x = x.parent) _r.premultiply(x.quat); const him = _p.set(b.pos.x - at.x, b.pos.y + b.shoulder - at.y, b.pos.z - at.z).applyQuaternion(_q.copy(_r).invert())
  w.spot = spotOn(e, w.how, him.clone(), b.pos.y - at.y, b.shoulder, w.o.grip, (b.arm > 0.3 * b.h ? 0.2 : 0.55 /* short legs come with short arms */) * b.shoulder); if (w.how === 'key') { const g = w.spot.left; w.spot.left = w.spot.right = { host: new TwistKnob(e, g), kind: 'point', palm: 'bar', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, along: { x: 1, y: 0, z: 0 } } }
}
/** A door offers its latches. Who comes at a run or a walk pushes the leaf beside it with his palm, who stands before it takes hold of it. */
function latches(b: Body, w: Work, d: Door): boolean {
  const push = d.swings && b.speed > 0.3 && !d.locked && !(d.swing && d.depth(b.e) > 0), L = push ? d.palm(b.e, 0, 0.86 * b.shoulder) : d.latch(b.e, 0), R = push ? d.palm(b.e, 1, 0.86 * b.shoulder) : d.latch(b.e, 1), one = L ?? R; if (!one) return false
  const on = (host: NonNullable<typeof one>): Grip => ({ host, kind: 'point', palm: push ? 'flat' : 'bar', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, along: push ? undefined : { x: 1, y: 0, z: 0 } }); w.spot = { left: on(L ?? one), right: on(R ?? one), both: push && d.two }; return true
}
/** The hand for a place: the nearer one, rather one that is empty; undefined if none is free. */
export function handFor(b: Body, g: Grip): LimbName | undefined {
  const p = gripPlace(g, _v), x = (p.x - b.pos.x) * Math.cos(b.yaw) - (p.z - b.pos.z) * Math.sin(b.yaw), full = (l: 'left' | 'right') => (b.e as { holding?(s: string): unknown }).holding?.(l) ? 0.3 : 0, taken = (l: LimbName) => !!b.load?.limbs.includes(l) || !!b.holds[l] && !b.works(l)
  const left = x > -0.02 + full('left') - full('right'), first: LimbName = left ? 'handL' : 'handR', second: LimbName = left ? 'handR' : 'handL'; return !taken(first) ? first : !taken(second) ? second : undefined
}
/** Metres over the ground to the nearer of his places on it, and how high that is. */
function off(b: Body, w: Work) { const L = gripPlace(w.spot.left, _v), R = gripPlace(w.spot.right, _w), at = L.distanceToSquared(b.pos as Vector3) < R.distanceToSquared(b.pos as Vector3) || w.spot.both ? L : R; if (w.spot.both) at.lerp(R, 0.5); return Math.hypot(at.x - b.pos.x, at.z - b.pos.z) }
/** Metres from which a lever that he pulls towards him ends beside his hip, and not behind him. */
function swings(b: Body, w: Work, to: number): number {
  const { part, axis, by, slides } = w.spot; if (!part || !axis || !by || slides || w.how === 'crank' || w.how === 'valve') return 0; const m = part.matrix(false), at = _w.copy(_v).sub(_p.set(m[12], m[13], m[14])), from = at.clone(); at.applyAxisAngle(_p.copy(axis).applyQuaternion(w.e.quat), by)
  return (from.x - at.x) * Math.sin(to) + (from.z - at.z) * Math.cos(to) + 0.6 * b.r
}
/** The move begins: he turns to it, and goes the last steps to it by himself while the stick rests. */
export function comes(b: Body) {
  const w = b.work!; seek(b, w); b.now.t = 0; if (b.on !== 'ground' || b.e.parent) return
  const d = off(b, w), to = yawOf(_v.x - b.pos.x, _v.z - b.pos.z), rests = w.rests = b.pad.push < 0.15, { e } = w, back = _q.copy(e.quat).invert(), clear = e.actor || e.parent || 'latch' in e ? 0 : clearOf(e, _w.copy(_v).sub(e.pos).applyQuaternion(back), _p.set(-Math.sin(to), 0, -Math.cos(to)).applyQuaternion(back), b.r + 0.02), stand = Math.max(b.r + 0.06, (w.how === 'crank' ? 0.6 /* it goes round */ : 0.86) * reachOf(b, _v.y), clear, Math.min(swings(b, w, to), 0.94 * reachOf(b, _v.y, true))); w.near = stand + 0.1; if (d > 0.12) { if (b.speed < 1 && !b.flows) b.yaw = to; else if (rests) w.turn = to /* with his steps, or as he gets there */ } const aside = w.how === 'crank' || w.how === 'lever' ? 0.1 * b.h : 0 /* his right shoulder before it: so it goes past him */; if (rests && (d > stand + 0.1 || aside) && (b.flows || !b.steered)) b.lead = { x: _v.x - Math.sin(to) * stand + Math.cos(to) * aside, z: _v.z - Math.cos(to) * stand - Math.sin(to) * aside, yaw: to, t: TRY, on: e.parent && e }
}
/** Whoever lets go of the stick a moment after the press is taken there from where he is then. */
export const calms = (b: Body) => { const w = b.work!; if (!w.rests && !b.lead && w.out < 0 && w.t < 0.4 && b.pad.push < 0.15) comes(b) }
/**
 * One step of it. False: his hands are not on it yet, and the time of the move stands still until they set out; true: they are. '': it is over.
 * first: the beat in which they take hold, when what it does begins.
 */
export function onIt(b: Body, first: string): boolean | '' {
  const w = b.work, l = b.now; if (!w || !w.e.alive && !w.over) return ''; w.t += STEP; calms(b); if (w.turn !== undefined && !b.lead && b.pad.push < 0.15) { const a = wrapAngle(w.turn - b.yaw), s = 14 * STEP; b.yaw += clamp(a, -s, s); if (Math.abs(a) <= s) w.turn = undefined } if (w.t >= (w.o.own ? w.last : SOON) - 1e-6 || !b.flows) w.does()
  if (w.out < 0) {
    if (w.turn !== undefined && !b.lead && w.t < 0.3 && Math.abs(wrapAngle(w.turn - b.yaw)) > 1) { l.t = 0; return false } /* no hand goes round his back */ if (!w.e.alive) return ''; l.t = 0; if (w.t > STEP * 1.5 && b.speed > 0.5) seek(b, w); const d = off(b, w), far = Math.max(w.near, 0.94 * reachOf(b, _v.y, true)); w.way = clamp(WAY[0] + WAY[2] * Math.abs(_v.y - b.pos.y - 0.75 * b.shoulder) * 1.78 / b.h, WAY[0], WAY[1]); if (l.x.m.beats?.reach) l.stretch = 1
    if (d > far + b.speed * w.way * 0.85) return w.t > w.last ? '' : false; w.out = w.t; grasp(b, w); if (b.speed > 1 && _v.y - b.pos.y < 0.5 * b.shoulder) b.jolt('scoop', clamp(1.3 - (_v.y - b.pos.y) / b.shoulder)); return false
  }
  if (b.beat === 'reach') {
    const d = off(b, w), y = _v.y, stands = !!b.lead || b.pad.push < 0.15; w.still = !b.lead && b.speed < 0.3 ? w.still + STEP : 0; if (w.t - w.out < w.way - STEP || w.t < w.last && (d > Math.max(w.near, reachOf(b, y, true)) || stands && (b.lead || w.still < bends(b, d, y)))) l.t = Math.min(l.t, l.x.ends[0] - 1.5 * STEP); return false
  }
  if (b.at(first)) w.does(); if (w.e.alive && b.t > l.x.ends[0] && (off(b, w) > Math.max(w.near, reachOf(b, _v.y, true)) + 0.3)) return ''; return true
}
/** His hands take hold: one, or both if it needs them and both are free. */
export function grasp(b: Body, w: Work, way = w.way) {
  const { left, right, both } = w.spot; w.limbs.length = 0; if (w.how === 'plate') { const foot = b.phase < 0.5 ? 'footL' : 'footR'; b.hold(foot, left, way); w.limbs.push(foot); return }
  if (both && !b.load && handsOf(b.body.x.m) < 1) { b.hold('handL', left, way); b.hold('handR', right, way); w.limbs.push('handL', 'handR'); return }
  const l = both ? undefined : handFor(b, left), limb = l ?? handFor(b, right); if (!limb) return; b.hold(limb, limb === 'handL' ? left : right, way); w.limbs.push(limb); b.now.side = limb === 'handL' ? 0 : 1
}
/** Is it something of our own making, that opens and shuts by itself? */
export const opens = (e: Entity): Prop | undefined => e instanceof Prop && e.how && (e.how.hinge ?? e.how.slide ?? e.how.press) ? e : undefined
