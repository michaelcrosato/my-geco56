// What hands work on: a thing that g.use offers, a door, a load. It is made with the press, by the rules. Nothing happens before a hand is on
// it. While the stick rests he takes the last steps to it; with the stick held he goes on, and the nearer hand slaps it as he passes, for which
// he bends his way a little; and only what he would miss altogether does he go to. His hand sets out so that it is there when he is.
import { Quaternion, Vector3, type Object3D } from 'three'
import type { Entity } from '../../core/entity'
import { clamp, wrapAngle, yawOf } from '../../core/math'
import { STEP, type Handle } from '../../core/time'
import type { Door } from '../../world/level/doors'
import { GROUPS } from '../../physics/physics'
import { sourceOf } from '../../ui/lines'
import { Prop } from '../../world/props'
import { handsOf, type Body, type Lead } from './body'
import { clearOf, gripPlace, gripWay, guess, lieOf, opened, spotOn, TwistKnob, type How, type Spot } from './knobs'
import type { Grip, LimbName, V3 } from './move'

const _p = new Vector3(), _q = new Quaternion(), _v = new Vector3(), _w = new Vector3(), _s = new Vector3(), _r = new Quaternion()
/** By today's numbers they go on trying for so many seconds, else as long as he is on his way there, but no longer than that; and that is how long they are on their way, at least and at most, and for each metre; in passing they are quicker. */
const TRY = 0.7, LONG = 2.5, WAY = [0.13, 0.34, 0.24], PASSING = 0.1
/** Seconds that the stick has to be pushed another way to call him off a thing that his hand is on its way to. */ export const PATIENT = 0.18
/** Heights that his shoulders are to either side of his middle. Metres that a hand may lack to what he runs past: it is there and gone before anybody sees that. */
const SIDE = 0.1, BRUSHES = 0.3, LEANS = 0.1
/** Share of the time that a stroke takes in passing. */ const SLAP = 0.5
/** m/s² by which a thing slows down that he is about to pick up, before somebody who runs 5.5 m/s. */ const BRAKES = 34
/** How a thing is used: by which move, where, and what comes of it. */
export interface Use { how?: How; /** The game has said how: then the part under his hands moves by itself. Else the game moves it, and they follow. */ own?: boolean; /** Where hands go, seen from the thing. */ grip?: readonly number[]; label?: string; /** It takes as long as the button is held. */ long?: boolean; run?(): void }

/** How a part was made, and how far it is from that: 0 as it was made, 1 at the end of its way. */
interface Home { q: Quaternion; p: Vector3; k: number; /** What moves it now. */ by?: Stroke }
/** A part driven by use. Keep both ends of the step so fingers and
 * handle have exactly the same place between two ticks, even at a full turn. */
class Stroke {
  private readonly turned = new Quaternion()
  private was: number
  private now: number
  private readonly from: number
  /** How far the stroke itself has come. */ private k = 0
  private job?: Handle
  until = -1
  /** back: up again, for a lever that is down. spins: goes on round and round. */
  constructor(readonly ob: Object3D, readonly home: Home, readonly axis: Vector3, readonly by: number, readonly slides: boolean, readonly back: boolean, readonly spins: boolean) {
    home.by?.job?.cancel(); home.by = this; this.from = this.was = this.now = home.k
  }
  set(k: number) {
    const { from } = this
    this.k = k
    this.to(this.back ? from * (1 - k) : this.spins ? from + k : from + (1 - from) * k)
  }
  private to(x: number) { this.was = this.now; this.now = x; this.home.k = this.spins ? x % 1 : x; this.show(1) }
  /** For so many steps it goes on by itself. at: how far it is after a share of them. */
  private runs(e: Entity, steps: number, at: (t: number) => number, then?: () => void) {
    const { clock } = e.g, start = clock.tick
    this.job?.cancel(); this.until = start + steps
    const job = this.job = clock.every(STEP, () => {
      const t = (clock.tick - start) / steps
      this.to(at(Math.min(1, t)))
      if (t >= 1 || !e.alive) { job.cancel(); if (e.alive) then?.() }
    })
  }
  /** After a release a spring or a rope has its own momentum for a few more steps. */
  private returnToRest(e: Entity) {
    const from = this.now
    if (from < 0.001) { this.to(0); return }
    const speed = clamp((from - this.was) * 9, -3 * from, 3 * (1 - from))
    this.runs(e, 9, (t) => (from * (1 + 2 * t) + speed * t) * (1 - t) ** 2)
  }
  /** The hand has let go of it before it was all the way there: it flies on to the end by itself. springs: and comes back from there. */
  goesOn(e: Entity, springs: boolean) {
    const { k, now } = this, left = 1 - k
    if (springs && (k > 0.9 || now < this.was)) { this.returnToRest(e); return }
    if (left < 0.001) return
    const end = this.back ? 0 : this.spins ? this.from + 1 : 1
    this.runs(e, Math.ceil((this.spins ? 34 : 9) * left) + 2, (t) => now + (end - now) * t * (2 - t), springs ? () => this.returnToRest(e) : undefined)
  }
  show(alpha: number) {
    const d = this.by * (this.was + (this.now - this.was) * alpha)
    if (this.slides) this.ob.position.copy(this.home.p).addScaledVector(this.axis, d)
    else this.ob.quaternion.copy(this.turned.setFromAxisAngle(this.axis, d)).multiply(this.home.q)
  }
}
/** Parts that come back by themselves when they are let go, and those that go round. */
const SPRINGS = /^(button|pump|cord|key)$/, SPINS = /^(valve|crank)$/

export class Work {
  readonly how: How; /** Where his hands go: found anew from where he is until they set out. A seat has none. */ spot!: Spot
  /** The way he still has to turn to. */ turn?: number; /** Seconds since the press, and when his hands set out for it. */ t = 0; out = -1; /** How long they are on their way. */ way = 0.16; /** Metres over the ground from which they get there: how near one comes to it. Infinity: he only points at it, and it comes to him. */ near = 0; /** Seconds that he has stood before it. */ still = 0; /** Did the stick rest when he set out for it? */ rests = false
  /** Of what takes a while: how far it has come, 0 to 1, and the step on which the button was last held. */ got = 0; held = -1
  /** So many seconds after the press he gives it up, and what it does happens if the game has said how: what is heavy and lies on the ground takes longer. */ readonly last: number
  /** Has it done what it does? */ over = false; /** Share of his speed that it leaves to his legs, if that is not what its move says. */ legs?: number; /** The hands that he has on it. */ readonly limbs: LimbName[] = []
  /** The part that moves under his hands, if the game says how it is worked, and how it stood. */ part?: Stroke
  constructor(readonly e: Entity, readonly o: Use = {}) { this.how = o.how ?? guess(e, o.label); this.last = this.how === 'gate' ? 1.1 : TRY }
  /** He runs past it with the stick held: a hand slaps it, and lets go. */ passes = false
  /** Pressed again while he works on it: that waits until this is done, and then his hands go on from where they are. */ next?: Use; /** What they were on before, if this is such a thing. */ after?: Work
  /** Where the head of his tool meets it, in the world; and is it led there, or does a stroke from the side find it by itself? */ hit?: V3; led = false
  /** Puts back what spares() has changed. */ past?: () => void
  /** What he is about to pick up he does not kick away; for as long as he is about to. */
  spares(b: Body) {
    const all = this.e.body?.colliders.map((c) => [c, c.collisionGroups()] as const) ?? [], minds = b.e.g.clock.every(STEP, () => { if (b.work !== this || !b.e.alive || b.e.parent) this.past?.() }); for (const [c] of all) c.setCollisionGroups(GROUPS.spared)
    this.past = () => { this.past = undefined; minds.cancel(); if (this.e.alive) for (const [c, was] of all) c.setCollisionGroups(was) }
  }
  /** Which way the stick was held as he pressed, if it was; and seconds that it has been pushed another way since he stopped before it. */ way0?: V3; other = 0
  /** The stick has called him off it before a hand was there. */ called = false; /** He has been in the air since the press. */ flew = false
  /** A pickup can disappear before a picture reaches the moment of contact. */
  collected = -1
  /** The last few steps before a high key or an inward-swinging door. */
  onWall = false
  pulling = false
  /** A door that stood open as he pressed: he shuts it. */
  shuts = false
  /** He takes a step back while drawing a pair of doors towards him. */
  backing?: Door
  get pickup() { return this.how === 'key' || this.how === 'take' }
  /** Where he finishes facing the tool even when the last step is sideways. */
  get handle() { return this.pulling || this.onWall || /^(crank|lever|valve|pump|button|cord|lift|door|chop)$/.test(this.how) }
  does() {
    if (this.over) return
    this.over = true
    if (!this.o.run) return
    if (!this.pickup || !this.spot) { this.o.run(); return }
    const { left, right } = this.spot, at = gripPlace(left, new Vector3())
    const other = left !== right && gripPlace(right, new Vector3())
    this.o.run()
    // Games may remove the item or park it far below the world. Leave each
    // hand on its last place for one step, then let go. A moving prop still leads.
    if (!this.e.alive || gripPlace(left, _v).distanceToSquared(at) > 0.25) {
      left.taken = at
      if (other) right.taken = other
      this.collected = this.e.g.clock.tick
    }
  }
  /** Is the button still held? */ get on() { return this.held >= this.e.g.clock.tick - 1 }
  /** The part under his hands; a lever that is down goes up again. */
  private get driven(): Stroke | undefined {
    const { spot: S, e } = this
    if (this.part || !this.o.own || !S?.part || !S.by || !S.axis) return this.part
    const ob = e.object.getObjectByName(S.part.name)
    if (!ob) return
    const home = (ob.userData.rest ??= { q: ob.quaternion.clone(), p: ob.position.clone(), k: 0 }) as Home, spins = SPINS.test(this.how), stays = !spins && !SPRINGS.test(this.how)
    if (stays) opened.set(e, home)
    return this.part = new Stroke(ob, home, S.axis, S.by, !!S.slides, stays && home.k > 0.5, spins)
  }
  /** What he is about to pick up is a wall for him, however low it is: he neither climbs onto it nor runs through it. */
  stops(b: Body) {
    const { e } = this, { box: { min, max }, yaw } = lieOf(e), c = Math.cos(yaw), s = Math.sin(yaw), x = b.pos.x - e.pos.x, z = b.pos.z - e.pos.z, u = x * c - z * s, v = x * s + z * c
    let du = u - clamp(u, min.x, max.x), dv = v - clamp(v, min.z, max.z), d = Math.hypot(du, dv), by = b.r - d
    if (by <= 0 || b.pos.y > e.pos.y + max.y - 0.02) return
    // His middle is over it already: out by the way he came.
    if (d < 1e-4) { const l = Math.hypot(u, v) || 1; du = u / l; dv = v / l; d = 1; by = b.r + Math.min(max.x, max.z) - l }
    const X = (du * c + dv * s) / d, Z = (dv * c - du * s) / d, into = b.vel.x * X + b.vel.z * Z
    b.pos.x += X * by; b.pos.z += Z * by; if (into < 0) { b.vel.x -= X * into; b.vel.z -= Z * into }
  }
  /** He has run into it, and it rolls on before him: from the press on it slows down as hard as he does, so that it comes to rest at his feet. */
  slows(b: Body) {
    const { vel: v, body } = this.e, { x, z } = b.m.carry, u = v.x - x, w = v.z - z, s = Math.hypot(u, w); if (s < 0.05) return
    const k = Math.max(0, 1 - BRAKES * b.run / 5.5 * STEP / s); v.x = x + u * k; v.z = z + w * k; body?.spin.multiplyScalar(k)
  }
  /** Moves it, 0 to 1 of its way. */
  moves(k: number) { this.driven?.set(k) }
  /** His hands are off it. What he has set going goes on by itself: nothing stops half way because he has run on or jumped off. */
  finish() {
    if (!this.over || this.o.long || !this.e.alive) { this.part?.show(1); return }
    const p = this.driven
    if (!p) return
    p.show(1)
    p.goesOn(this.e, SPRINGS.test(this.how))
  }
  /** His hands let go of it, though the thing goes on. */ lets(b: Body) { if (this.limbs.length) { b.drop(); this.limbs.length = 0 } }
  /** Where the places on it were before they were moved about. */ homes?: { left: V3; right: V3 }
}
/** What g.use offers. */
interface Offer { e: Entity; done: boolean; o: { label?: string | ((who: Entity) => string); how?: How | false; once?: boolean; when?(who: Entity): boolean; run(who: Entity, self: Entity): void } }
/** The one that is about this thing. There may be several, as with a friend to whom one talks and who also gives a leg up: then that which speaks of the move he makes, and of somebody no other one. */
function offerOf(b: Body, e: Entity): Offer | undefined {
  const l = (b.e.g as { _usable?: Offer[] })._usable?.filter((x) => x.e === e) ?? []; if (l.length < 2) return l[0]; const { name } = b.asking ?? b.now.x
  return l.find(({ done, o: { how, label } }) => !done && (how || guess(e, sourceOf(typeof label === 'function' ? label(b.e) : label ?? ''))) === name) ?? (e.actor ? undefined : l.find((x) => !x.done) ?? l[0])
}
/** Can it still be worked on? What g.use offers says so with when: whoever holds the button does not dig on where there is nothing left to dig. */
export const asks = (b: Body, e: Entity): boolean => { const u = offerOf(b, e); return !u || !u.done && u.o.when?.(b.e) !== false }
/** What the game wants to happen when he has done it. */
export const runOf = (b: Body, e: Entity): (() => void) | undefined => { const u = offerOf(b, e); return u && !u.done ? () => { if (u.o.once) u.done = true; u.o.run(b.e, e); e.emit('interact', b.e) } : undefined }

// ---- getting there ----
/** Seconds without coming nearer after which he is as near as he gets, and that he goes round what stands in his way at most; metres to its side at which he looks for a way past it. */
const IDLE = 0.1, ROUNDS = 0.9, PAST = [0.35, 0.7, 1.05]
/** Does he still come nearer to the place that he is led to, x and z from him? moves: it moves itself. Nobody runs on the spot before a thing: from where he stands then his hands have to do. */
export function gains(b: Body, L: Lead, x: number, z: number, d: number, moves: boolean): boolean {
  if (moves || L.round || b.speed > 0.5 && b.vel.x * x + b.vel.z * z < 0 /* he has yet to turn back to it */) return true
  if (d < (L.least ?? Infinity) - 0.004) { L.least = d; L.idle = 0 } else L.idle = (L.idle ?? 0) + STEP; return L.idle! < IDLE
}
/** Which way he goes round a post or a table between him and that place, on the side that he has taken first; undefined: straight on. */
export function round(b: Body, L: Lead, x: number, z: number, d: number): V3 | undefined {
  const { m, pos: p, r, around: a } = b, n = m.wallNormal, y = p.y + 0.3 * b.h, u = x / d, w = z / d; if (d < 0.1) return
  /** Is something in the way from so many metres to that side of him? */
  const barred = (k: number, far: number) => { const h = a.cast(p.x - n.z * k, y, p.z + n.x * k, u, 0, w, far); return !!h && h.timeOfImpact > 1e-3 }
  if (!L.round) {
    if (L.round === 0 || !m.wall || u * n.x + w * n.z > -0.3) return
    const s = w * n.x - u * n.z < 0 ? -1 : 1; L.round = 0
    for (const k of PAST) for (const i of [s, -s]) if (!L.round && !a.cast(p.x, y, p.z, -n.z * i, 0, n.x * i, k + r) && !barred(i * k, Math.min(d, r + 0.5)) && !barred(i * (k + r), Math.min(d, r + 0.5))) L.round = i
    if (!L.round) return
  }
  // Until nothing is before that flank of his any more which passes it.
  if ((L.rounds = (L.rounds ?? 0) + STEP) > ROUNDS || !barred(-0.9 * r * L.round, Math.min(d, r + 0.45)) && !barred(0, Math.min(d, r + 0.45))) { L.round = L.rounds > ROUNDS ? 0 : undefined; L.least = undefined; return }
  return _s.set(-n.z * L.round, 0, n.x * L.round)
}
/** How far the player pushes the stick, and where: also while he is led somewhere, when the pad tells of the way there. */
export const pushes = (b: Body) => b.steered ? Math.min(1, Math.hypot(b.pad.plain.x, b.pad.plain.z)) : b.pad.push
export const stick = (b: Body): V3 => { const { plain: p, way } = b.pad, l = Math.hypot(p.x, p.z); return b.steered && l > 1e-6 ? { x: p.x / l, y: 0, z: p.z / l } : { x: way.x, y: 0, z: way.z } }
/** Metres over the ground from his middle at which a hand gets to something so high, without help and with it. */
export const reachOf = (b: Body, y: number, most = false) => { const L = (most ? 1.15 : 0.85) * b.arm, up = Math.min(0.8 * L, Math.abs(y - b.pos.y - b.shoulder)); return Math.max(b.r + 0.02, Math.sqrt(L * L - up * up)) }
/** Seconds that he needs, once he stands, to get down to something low or over to something that is a little too far: metres that his chest and knees have to give. */
const bends = (b: Body, d: number, y: number) => { const more = Math.hypot(d, y - b.pos.y - b.shoulder) - 0.85 * b.arm; return more > 0.02 ? 0.04 + more / 2.4 : 0 }
/** The same for hands that are on their way: by what each lacks from its own shoulder, as the picture will have it. */
function leans(b: Body, w: Work) {
  let most = 0; const c = Math.cos(b.yaw) * SIDE * b.h, s = Math.sin(b.yaw) * SIDE * b.h
  for (const l of w.limbs) { const k = l === 'handL' ? 1 : l === 'handR' ? -1 : 0, p = gripPlace(k < 0 ? w.spot.right : w.spot.left, _w); if (k) most = Math.max(most, Math.hypot(p.x - b.pos.x - c * k, p.y - b.pos.y - b.shoulder, p.z - b.pos.z + s * k) - 0.88 * b.arm) }
  return 0.05 + Math.max(0, Math.min(most / 3, 0.04 + most / 7))
}
/** Finds where his hands go, from where he is now. */
export function seek(b: Body, w: Work) {
  if (w.shuts) return; const { e } = w; if (w.how === 'door' && 'latch' in e && latches(b, w, e as Door)) return; const at = e.parent ? e.place : e.pos; _r.identity(); for (let x: Entity | undefined = e; x; x = x.parent) _r.premultiply(x.quat); const him = _p.set(b.pos.x - at.x, b.pos.y + b.shoulder - at.y, b.pos.z - at.z).applyQuaternion(_q.copy(_r).invert())
  w.spot = spotOn(e, w.how, him.clone(), b.pos.y - at.y, b.shoulder, w.o.grip, b.shortArms); if (w.how === 'key') { const g = w.spot.left; w.spot.left = w.spot.right = { host: new TwistKnob(e, g), kind: 'point', palm: 'bar', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, along: { x: 1, y: 0, z: 0 } } }
}
/** A door offers its latches. Who comes at a run or a walk pushes the leaf beside it with his palm, who stands before it takes hold of it. */
function latches(b: Body, w: Work, d: Door): boolean {
  const push = d.swings && (b.speed > 0.3 || b.flows && b.steered && pushes(b) > 0.3) && !d.locked && !(d.swing && d.depth(b.e) > 0), L = push ? d.palm(b.e, 0, 0.86 * b.shoulder) : d.latch(b.e, 0), R = push ? d.palm(b.e, 1, 0.86 * b.shoulder) : d.latch(b.e, 1), one = L ?? R; if (!one) return false
  const on = (host: NonNullable<typeof one>): Grip => ({ host, kind: 'point', palm: push ? 'flat' : 'bar', at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: 1 }, along: push ? undefined : { x: 1, y: 0, z: 0 } }); w.spot = { left: on(L ?? one), right: on(R ?? one), both: d.two && (push || !d.locked && d.swings && d.swing !== undefined && d.depth(b.e) > 0) }; return true
}
/** The hand for a place: the nearer one, rather one that is empty; undefined if none is free. */
export function handFor(b: Body, g: Grip): LimbName | undefined {
  // Choose the hand for the end of his sidestep, before his arms cross.
  const w = b.work, lead = w?.pulling || w?.shuts || b.lead && !b.lead.way && (w?.onWall || w?.how === 'crank' || w?.how === 'lever') ? b.lead : undefined
  const at = lead ?? b.pos, yaw = lead?.yaw ?? b.yaw
  const p = gripPlace(g, _v), x = (p.x - at.x) * Math.cos(yaw) - (p.z - at.z) * Math.sin(yaw), full = (l: 'left' | 'right') => (b.e as { holding?(s: string): unknown }).holding?.(l) ? 0.3 : 0, taken = (l: LimbName) => !!b.load?.limbs.includes(l) || !!b.holds[l] && !b.works(l)
  const left = x > -0.02 + full('left') - full('right'), first: LimbName = left ? 'handL' : 'handR', second: LimbName = left ? 'handR' : 'handL'; return !taken(first) ? first : !taken(second) ? second : undefined
}
/** Metres over the ground to the nearer of his places on it, and how high that is. */
function off(b: Body, w: Work) { const L = gripPlace(w.spot.left, _v), R = gripPlace(w.spot.right, _w), at = L.distanceToSquared(b.pos as Vector3) < R.distanceToSquared(b.pos as Vector3) || w.spot.both ? L : R; if (w.spot.both) at.lerp(R, 0.5); else if (b.flows && at !== _v) _v.copy(at); return Math.hypot(at.x - b.pos.x, at.z - b.pos.z) }
/** Metres over the ground at which a hand gets there, for something so high that his way leads so many metres past: to the side a shoulder is nearer than his middle. */
const pastOf = (b: Body, y: number, by: number) => reachOf(b, y, true) + SIDE * b.h * clamp(by / (0.6 * b.arm))
/** Metres that his hand may lack to what he runs past. */
const brushes = (b: Body) => BRUSHES * clamp(b.speed / b.run)
/** Seconds until a hand of his can be on it if he goes on as he does: 0: now; Infinity: he passes too far from it, or has passed it, or stands too far off. more: metres that it may lack; then he is there when he is nearest. */
export function meets(b: Body, w: Work, more = 0): number {
  const d = off(b, w), y = _v.y, x = _v.x - b.pos.x, z = _v.z - b.pos.z, vx = b.vel.x - w.e.vel.x, vz = b.vel.z - w.e.vel.z, s = Math.hypot(vx, vz)
  if (s < 0.3) return d <= Math.max(w.near, reachOf(b, y, true)) + more ? 0 : Infinity
  const on = (x * vx + z * vz) / s, by = Math.abs(x * vz - z * vx) / s, R = pastOf(b, y, by)
  return d <= R ? 0 : on <= 0 ? d <= R + more ? 0 : Infinity : by <= R ? (on - Math.sqrt(R * R - by * by)) / s : by <= R + more ? on / s : Infinity
}
/** Will he be past it and out of its reach before his arm is out? */
function flees(b: Body, w: Work) {
  off(b, w); const { vel: v } = b, x = _v.x - b.pos.x - (v.x - w.e.vel.x) * (PASSING + STEP), z = _v.z - b.pos.z - (v.z - w.e.vel.z) * (PASSING + STEP)
  return x * v.x + z * v.z < 0 && Math.hypot(x, z) > pastOf(b, _v.y, b.arm) + LEANS
}
/** Metres from which a lever that he pulls towards him ends beside his hip, and not behind him. */
function swings(b: Body, w: Work, to: number): number {
  const { part, axis, by, slides } = w.spot; if (!part || !axis || !by || slides || w.how === 'crank' || w.how === 'valve') return 0; const m = part.matrix(false), at = _w.copy(_v).sub(_p.set(m[12], m[13], m[14])), from = at.clone(); at.applyAxisAngle(_p.copy(axis).applyQuaternion(w.e.quat), by)
  return (from.x - at.x) * Math.sin(to) + (from.z - at.z) * Math.cos(to) + 0.6 * b.r
}
/** Radians round a thing at which he looks for a place to stand before it, and what a place is worth in radians that he gets to without going round something. */
const PLACES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1], STRAIGHT = 0.7
/** The post that a thing hangs on, or a wall, may stand where he would. Which way he looks at it from the nearest place round it that has room for him, if he looks that way from the first one; aside: metres to the right of it, far: and how far from it he stands. */
function stands(b: Body, to: number, aside: number, far: (to: number) => number): number {
  const { pos: p, around: a } = b; let best = to, least = Infinity
  for (const turn of PLACES) {
    const x = Math.sin(to + turn), z = Math.cos(to + turn), off = far(to + turn); _s.set(_v.x - x * off + z * aside, p.y, _v.z - z * off - x * aside); if (!a.wide(0.94 * b.r, _s) || a.floor(_s.x, _s.y, _s.z) === undefined) continue
    const X = _s.x - p.x, Z = _s.z - p.z, d = Math.hypot(X, Z), cost = Math.abs(turn) + (d > 0.05 && a.cast(p.x, p.y + 0.3 * b.h, p.z, X / d, 0, Z / d, d) ? STRAIGHT : 0); if (cost < least) { least = cost; best = to + turn } if (!turn && !cost) break
  } return best
}
/** The move begins: he turns to it, and goes the last steps to it by himself while the stick rests. With the stick held he goes on as he does, if that brings a hand of his to it. */
export function comes(b: Body) {
  const w = b.work!; seek(b, w); b.now.t = 0; w.passes = false; if (!w.t && pushes(b) > 0.15) w.way0 = stick(b); if (b.on !== 'ground' || b.e.parent) return
  const d = off(b, w), rests = w.rests = pushes(b) < 0.15, { e } = w
  // With the stick held he goes on, and what is near enough to his way he takes in passing. For what is a little too far from it he bends that; what he would miss altogether he goes to, however the stick was held as he pressed: only another push of it calls him off.
  const loads = w.how === 'lift', held = !rests && b.flows && b.steered && w.how !== 'door', fast = b.speed > 0.8
  let to = yawOf(_v.x - b.pos.x, _v.z - b.pos.z), past = 0, goes = held && (loads || meets(b, w) === Infinity)
  w.passes = held && fast && !loads
  if (goes && w.passes) {
    const { x: vx, z: vz } = b.vel, x = _v.x - b.pos.x, z = _v.z - b.pos.z, on = (x * vx + z * vz) / b.speed, by = (x * vz - z * vx) / b.speed, far = 0.95 * pastOf(b, _v.y, Math.abs(by))
    if (on > 1.2 * (Math.abs(by) - far)) { to = yawOf(vz * by, -vx * by); past = far } else goes = meets(b, w, brushes(b)) === Infinity
  }
  // Pressed as he is past it, or nearly: he turns back to it. And whoever walks makes haste for the last steps.
  const turns = !goes && w.passes && flees(b, w)
  if (turns || !goes && w.passes && b.speed < 0.7 * b.run && meets(b, w, brushes(b)) > 0.15) goes = true
  // A box for two hands he takes square on, and not at its corner: there one of them would be out of his reach.
  if (loads && w.spot.both && b.flows) {
    const L = gripPlace(w.spot.left, _p), R = gripPlace(w.spot.right, _w), x = R.z - L.z, z = L.x - R.x
    if (Math.hypot(x, z) > 0.4 * b.arm) { const k = Math.sign(x * (b.pos.x - _v.x) + z * (b.pos.z - _v.z)) || 1; to = yawOf(-x * k, -z * k) }
  }
  // Step up to a high key from its own side of the wall. Keep it in
  // front of the nearer shoulder and leave room to turn a large head.
  let side = 0
  if (w.how === 'key' && rests && b.shortArms && _v.y > b.pos.y + b.shoulder && b.around.backing(_v, e, _w)) {
    const x = _v.x - b.pos.x, z = _v.z - b.pos.z
    if (x * _w.x + z * _w.z < 0) {
      to = yawOf(-_w.x, -_w.z)
      side = x * Math.cos(to) - z * Math.sin(to) >= 0 ? -1 : 1
      w.onWall = true
    }
  }
  // Reach the middle of the free edge or the wheel squarely, so the
  // farther hand can still work. A pushed stick always has priority.
  const wheel = w.how === 'valve' && w.spot.both && w.spot.part
  if (rests && (wheel || w.how === 'chest' && w.spot.both && w.spot.part)) {
    const g = w.spot.left, n = gripWay(g, g.out, _w)
    if ((b.pos.x - _v.x) * n.x + (b.pos.z - _v.z) * n.z > 0) to = yawOf(-n.x, -n.z)
  }
  // He stands before a door as he goes through it, with the latch before the shoulder that is nearer to it.
  const leaf = 'latch' in e && b.flows && rests
  if (leaf) { const g = w.spot.left, n = gripWay(g, g.out, _w); to = yawOf(-n.x, -n.z); side = Math.sign((b.pos.x - _v.x) * -n.z + (b.pos.z - _v.z) * n.x) || 1 }
  // Leave room for a tall box in front of a low head, or for the drawer to come out.
  const place = w.spot.left.lift
  const room = b.shortArms && place?.kind === 'box' && place.height > b.shoulder * 0.85
    ? 0.46 * (b.h - b.shoulder) + place.inset
    : w.how === 'drawer' && w.o.own && w.spot.slides ? Math.min(1.02 * b.arm, Math.abs(w.spot.by ?? 0) + 0.38 * b.r) : 0
  const reach = leaf ? 0 : (w.how === 'crank' ? 0.6 : 0.86) * reachOf(b, _v.y)
  /** The blade of an axe comes down so far before him, and goes a finger's breadth in. */ const axe = b.flows && w.how === 'chop' ? (!b.shortArms ? 0.36 : b.now.take /* from above */ ? 0.24 : 0.31) * b.h : 0
  // The handle passes his right shoulder, and what he picks up lies beside his toes. Short arms need the axle a little closer, and swing an axe down beside them.
  const aside = w.onWall ? side * 0.24 * b.arm : leaf ? side * 0.09 * b.h : w.how === 'crank' && b.shortArms ? 0.07 * b.h : w.how === 'crank' || w.how === 'lever' ? 0.1 * b.h : loads && !w.spot.both && b.flows ? 0.06 * b.h : axe && b.shortArms && b.now.take ? 0.09 * b.h : 0
  /** How far from it he stands, if he looks that way. */
  const far = (to: number) => {
    const x = Math.sin(to), z = Math.cos(to), back = _q.copy(e.quat).invert()
    // A lever can start on the far side of a post. Leave room for the post
    // even if the game built it separately from the handle.
    const axis = (rests || goes) && w.how === 'lever' ? w.spot.part?.matrix(false) : undefined, post = axis ? b.r + 0.17 + (_v.x - axis[12]) * x + (_v.z - axis[14]) * z : 0
    const clear = leaf ? b.r + 0.1 : e.actor || e.parent || 'latch' in e ? 0 : clearOf(e, _w.copy(_v).sub(e.pos).applyQuaternion(back), _p.set(-x, 0, -z).applyQuaternion(back), b.r + 0.02)
    return Math.max(past, w.onWall ? 1.045 * b.arm : 0, post, room, axe, b.r + 0.06, reach, clear, Math.min(swings(b, w, to), 0.94 * reachOf(b, _v.y, true)))
  }
  if (b.flows && !leaf && !loads && !past && !w.onWall && (rests || goes)) to = stands(b, to, rests ? aside : 0, far)
  const stand = far(to), x = Math.sin(to), z = Math.cos(to); w.near = stand + 0.1
  if (d > 0.12) {
    if (b.speed < 1 && !b.flows) b.yaw = to
    else if (rests) w.turn = to
  }
  if (goes) b.lead = { x: _v.x - x * stand + z * (loads ? aside : 0), z: _v.z - z * stand - x * (loads ? aside : 0), yaw: to, t: LONG, on: e, way: stick(b), stops: loads, back: turns, bends: past && Math.sign((_v.x - x * stand - b.pos.x) * b.pad.way.z - (_v.z - z * stand - b.pos.z) * b.pad.way.x) }
  else if (rests && (d > stand + 0.1 || aside || wheel || axe && d < stand - 0.06 /* he takes a step back for it */) && (b.flows || !b.steered)) {
    b.lead = { x: _v.x - x * stand + z * aside, z: _v.z - z * stand - x * aside, yaw: to, t: b.flows ? LONG : TRY, on: b.flows ? e : e.parent && e }
  }
}
/** Whoever lets go of the stick a moment after the press is taken there from where he is then; and so is he who was in the air as he pressed, as soon as he has come down. */
export const calms = (b: Body) => {
  const w = b.work!; if (w.out >= 0) return
  const down = w.flew && b.on === 'ground'; w.flew = b.on === 'air'; if (down && w.how === 'lift' && off(b, w) > 1.6 * b.h) { w.called = true; return } // too far to turn back for it
  if (down || !w.rests && pushes(b) < 0.15 && (b.lead?.way || !b.lead && w.t < 0.4)) comes(b)
}
/** The press that waited: once more, without letting go of it. */
export function repeats(b: Body) {
  const w = b.work!, n = b.found = new Work(w.e, w.next); n.after = w; n.spot = w.spot; n.homes = w.homes; n.near = w.near; n.rests = w.rests; n.out = n.way = 0; b.becomes(b.job.name); b.found = undefined
}
/** His hands are on it already. */
export function goesOn(b: Body) { const w = b.work!, was = w.after!; for (const l of was.limbs) { b.hold(l, l === 'handR' || l === 'footR' ? w.spot.right : w.spot.left, STEP); w.limbs.push(l) } b.now.side = was.limbs[0] === 'handL' ? 0 : 1; b.now.t = b.now.x.ends[0] - STEP / 2; w.after = undefined }
/** Is there still a way to it, so that the hand may wait until it is near? With the stick pushed anew away from it there is none, and none for whoever flies away from it. */
const coming = (b: Body, w: Work) => !!b.lead || b.on === 'air' && (off(b, w), (_v.x - b.pos.x) * b.vel.x + (_v.z - b.pos.z) * b.vel.z > 0)
/**
 * One step of it. False: his hands are not on it yet, and the time of the move stands still until they set out; true: they are. '': it is over.
 * first: the beat in which they take hold, when what it does begins.
 */
export function onIt(b: Body, first: string): boolean | '' {
  const w = b.work, l = b.now
  if (!w || !w.e.alive && !w.over) return ''
  w.t += STEP; calms(b)
  if (w.turn !== undefined && !b.lead && b.pad.push < 0.15) {
    const a = wrapAngle(w.turn - b.yaw), s = (w.onWall ? 11 : 14) * STEP
    b.yaw += clamp(a, -s, s)
    if (Math.abs(a) <= s) w.turn = undefined
  }
  // Whoever goes by today's numbers waits for nobody's hand.
  if (!b.flows) w.does()
  if (w.collected >= 0) {
    // A fast pass can take the pickup away before the reach even begins.
    if (w.out < 0) return ''
    if (b.e.g.clock.tick > w.collected + 1) w.lets(b)
  }
  if (w.out < 0) return setsOut(b, w)
  if (b.beat === 'reach') {
    lands(b, w); return w.how === 'lift' && b.flows && !b.lead && strays(b, w) ? '' : false
  }
  if (b.at(first)) w.does(); if (w.e.alive && !w.pulling && b.t > l.x.ends[0] * l.stretch && (off(b, w) > Math.max(w.near, w.passes ? pastOf(b, _v.y, 1) : reachOf(b, _v.y, true)) + 0.3)) return ''; return true
}
/** What he should lift is out of his reach: it has rolled on since he stopped, or something has pushed him off. He goes on to it. True: it stays where it is, for he flies, wants to go another way, or has tried for long enough. */
function strays(b: Body, w: Work): boolean {
  const other = pushes(b) > 0.15 && !(w.way0 && stick(b).x * w.way0.x + stick(b).z * w.way0.z > 0.7); w.other = other ? w.other + STEP : 0
  if (w.other > PATIENT || b.on !== 'ground' || w.t > LONG) return true; if (off(b, w) <= Math.max(w.near, reachOf(b, _v.y, true))) return false
  comes(b); if (b.lead) grasp(b, w, 0.12); return !b.lead
}
/** His hands have not set out yet: do they now, so that they are there when he is? */
function setsOut(b: Body, w: Work): false | '' {
  const l = b.now, turns = w.turn === undefined || b.lead ? 0 : Math.abs(wrapAngle(w.turn - b.yaw))
  if (w.onWall && turns > 0.71 && w.t < 0.132 || turns > 1 && w.t < 0.3) { l.t = 0; return false } /* no hand goes round his back */ if (!w.e.alive) return ''; l.t = 0
  if (w.t > STEP * 1.5 && b.speed > 0.5) {
    const loads = w.how === 'lift' && !!b.lead, { x, z } = gripPlace(w.spot.left, _p); seek(b, w)
    // He has run past the box, and now another side of it is nearer: he goes to that one.
    if (loads && Math.hypot(gripPlace(w.spot.left, _p).x - x, _p.z - z) > 0.15 * b.h) comes(b)
  }
  const d = off(b, w), far = Math.max(w.near, 0.94 * reachOf(b, _v.y, true)), door = w.how === 'door', loads = w.how === 'lift'; if (loads && b.flows && b.on === 'air' && w.t < LONG) return false // nobody picks anything up in flight
  w.way = (w.passes ? PASSING : WAY[0]) + WAY[2] * (w.passes ? 0.5 : 1) * Math.abs(_v.y - b.pos.y - 0.75 * b.shoulder) * 1.78 / b.h; w.way = Math.min(w.way, WAY[1]); if (l.x.m.beats?.reach) l.stretch = 1
  // On a door, time the reach to the last step. Otherwise a hand can
  // arrive in midair while the feet still have a metre to travel.
  if (b.lead && door && w.rests && !w.pulling) {
    const left = Math.hypot(b.lead.x - b.pos.x, b.lead.z - b.pos.z)
    if (w.t < w.last - w.way && left > 0.7 * w.way) return false
  }
  if (!b.flows || door && !w.pulling) { if (d > far + b.speed * w.way * 0.85) return w.t > w.last ? '' : false }
  else {
    // With a short stride, reach out a little earlier. The last step may use up most of the time before the object starts to rise.
    const parts = b.lead && !w.passes && (_v.x - b.pos.x) * b.vel.x + (_v.z - b.pos.z) * b.vel.z < -0.5 * d // he has yet to turn back to it
    // Whoever has to go round something first keeps his hands to himself until then.
    const L = b.lead, left = L ? Math.max(d - far, Math.hypot(L.x - b.pos.x, L.z - b.pos.z) - 0.1) : d - far
    const soon = parts || L?.round ? LONG : w.passes ? meets(b, w, brushes(b)) : d <= far && left < 0.3 ? 0 : L || b.on === 'air' ? left / Math.max(b.speed, 1.5) / (loads && b.arm < 0.5 ? 1.12 : 0.85) : meets(b, w)
    if (soon > w.way) {
      if ((soon < Infinity || coming(b, w)) && w.t < LONG) return false
      // What he should lift stays where it is, and what he has turned his back on.
      if (loads || w.called) return ''
    } else w.way = Math.max(w.way, soon)
  }
  w.out = w.t; grasp(b, w)
  if (b.speed > 1 && _v.y - b.pos.y < 0.5 * b.shoulder) b.jolt('scoop', clamp(1.3 - (_v.y - b.pos.y) / b.shoulder)); return false
}
/** They are on their way: when have they come all of it? Until then the time of the move stands still. */
function lands(b: Body, w: Work) {
  const l = b.now, d = off(b, w), y = _v.y, all = w.t - w.out >= w.way - STEP; let there: boolean
  if (!b.flows || w.how === 'door' && !w.pulling) {
    const stands = !!b.lead || b.pad.push < 0.15; w.still = !b.lead && b.speed < 0.3 ? w.still + STEP : 0
    there = all && (w.near === Infinity || w.t >= w.last || d <= Math.max(w.near, reachOf(b, y, true)) && !(stands && (b.lead || w.still < bends(b, d, y))))
  } else if (w.passes) {
    // Within his reach, or as near as he comes to it. Who brakes for it leans back to it as well.
    const x = _v.x - b.pos.x, z = _v.z - b.pos.z
    there = all && (d <= pastOf(b, y, Math.abs(x * Math.cos(b.yaw) - z * Math.sin(b.yaw))) + (b.lead?.back ? LEANS : 0) || !b.lead && meets(b, w) === Infinity && x * b.vel.x + z * b.vel.z <= 0)
  } else {
    const far = reachOf(b, y, true), near = d <= 0.87 * far || (!b.lead || w.pulling) && d <= Math.max(w.near, far); w.still = near && (b.speed < 0.8 || w.pulling) /* faster than that nobody bends down */ ? w.still + STEP : 0
    // Where no hand gets to it, and he does not come nearer, it answers all the same: he has pressed the button, and points at it.
    there = all && (near ? w.still >= leans(b, w) : w.how !== 'lift' && !coming(b, w) && meets(b, w) === Infinity)
  }
  if (!there) { l.t = Math.min(l.t, l.x.ends[0] * l.stretch - 1.5 * STEP); return }
  if (w.passes && !w.o.long) { b.lead = undefined; l.stretch = SLAP; l.t = l.x.ends[0] * SLAP - STEP / 2 }
}
/** His hands take hold: one, or both if it needs them and both are free. */
export function grasp(b: Body, w: Work, way = w.way) {
  const { left, right, both } = w.spot; w.limbs.length = 0; if (w.how === 'plate') { const foot = b.phase < 0.5 ? 'footL' : 'footR'; b.hold(foot, left, way); w.limbs.push(foot); return }
  if (both && !w.passes && !b.load && handsOf(b.body.x.m) < 1) { b.hold('handL', left, way); b.hold('handR', right, way); w.limbs.push('handL', 'handR'); return }
  const l = both ? undefined : handFor(b, left), limb = l ?? handFor(b, right); if (!limb) return; b.hold(limb, limb === 'handL' ? left : right, way); w.limbs.push(limb); b.now.side = limb === 'handL' ? 0 : 1
}
/** Is it something of our own making, that opens and shuts by itself? */
export const opens = (e: Entity): Prop | undefined => e instanceof Prop && e.how && (e.how.hinge ?? e.how.slide ?? e.how.press) ? e : undefined
