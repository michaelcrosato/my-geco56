// Two bodies in one move: a hug, a hand up, somebody on his back. Whoever begins it leads, the other one is his mate. From the moment they
// have met each makes a move of his own by one clock, stands where both want him, and has his hands on the other one (Flesh) or on a place
// that both of them hold (Meet), so that hands meet hands however tall the two are. It ends for both at once. Rules: what is drawn of these
// places stands in grips.ts.
import { Matrix4, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import type { Game } from '../../game'
import type { Gate } from '../../physics/gates'
import { clamp, wrapAngle, yawOf } from '../../core/math'
import { STEP } from '../../core/time'
import type { Nimble } from '../skills'
import type { Body } from './body'
import type { Grip, Knob, LimbName, Palm, V3 } from './move'

// ---- places for hands ----
/** The bones that a hand can lie on, by how high they are on somebody who stands, in shares of his height. */
const HIGH = { head: 0.93, neck: 0.85, chest: 0.75, middle: 0.66, hips: 0.53, armL: 0.76, armR: 0.76, forearmL: 0.62, forearmR: 0.62, handL: 0.48, handR: 0.48, thighL: 0.46, thighR: 0.46, calfL: 0.24, calfR: 0.24, footL: 0.03, footR: 0.03 }
export type Bone = keyof typeof HIGH
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), _s = new Vector3(), _o = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3()
/** Axes of a place: z out of it, x along what runs through it. */
export function axes(at: Vector3, out: Vector3, along: Vector3, to: Matrix4): number[] { _z.copy(out).normalize(); _x.copy(along).addScaledVector(_z, -along.dot(_z)); if (_x.lengthSq() < 1e-6) _x.crossVectors(Math.abs(_z.y) < 0.9 ? Y : X, _z); _x.normalize(); return to.makeBasis(_x, _y.crossVectors(_z, _x), _z).setPosition(at).elements }
/** A place on somebody's body: on the skin of a bone, on the side of it that way says (to his left, up, ahead, as he stands at rest), so far along it to the next joint. For the rules he stands there upright. */
export class Flesh implements Knob {
  private readonly m = new Matrix4()
  constructor(readonly e: Entity, readonly bone: Bone, readonly way: V3, readonly along = 0) {}
  matrix(drawn: boolean): ArrayLike<number> {
    const { e, bone, way } = this, skin = (e as { _skin?(bone: string, x: number, y: number, z: number, out: Vector3): Vector3 })._skin
    if (skin) { const { x, y, z } = way, ob = drawn ? e._ob : undefined, at = skin.call(e, bone, x, y, z, _s), out = _o.set(x, y, z); if (ob) return axes(at.applyQuaternion(ob.quaternion).add(ob.position), out.applyQuaternion(ob.quaternion), Y, this.m); return axes(e.local(at.x, at.y, at.z), e._abroad(out), Y, this.m) }
    const h = (e as Nimble).height ?? 1, side = bone.endsWith('L') ? 0.1 : bone.endsWith('R') ? -0.1 : 0; const at = e.local(way.x * 0.07 * h + side * h, HIGH[bone] * h, way.z * 0.07 * h)
    return axes(at, e._abroad(new Vector3(way.x, way.y, way.z)), Y, this.m)
  }
}
/** A place in the world that two of them hold: between their hands. The rules move it, the picture has it between two steps. Its z points to whoever leads, x is the way that a rod would lie in both hands. */
export class Meet implements Knob {
  readonly now = new Vector3(); readonly was = new Vector3(); readonly out = new Vector3(0, 0, 1); readonly rod = new Vector3(1, 0, 0); private readonly m = new Matrix4(); private tick = -1
  constructor(readonly e: Entity) {}
  /** Where it is by the end of this step. */ goes(x: number, y: number, z: number) { const t = this.e.g.clock.tick, l = this.asks; if (t !== this.tick) { if (this.tick < 0) this.now.set(x, y, z); this.was.copy(this.now); this.tick = t } this.now.set(x, y, z); if (l) { this.asks = undefined; for (const f of l) f() } }
  private asks?: (() => void)[]
  /** Does this as soon as it is known where it is. The half of the mate may begin before that of who leads, and a hand laid on a place of which nobody has said anything looks for its way round in the middle of the world: an arm that then bends far never finds the right one again. */
  once(f: () => void) { if (this.tick >= 0) f(); else (this.asks ??= []).push(f) }
  /** Whoever has hold of it there has gone through an opening, and so has this. */ through(x: Gate) { x.place(this.now); x.place(this.was); x.way(this.out); x.way(this.rod) }
  matrix(_drawn: boolean): ArrayLike<number> { return this.at(this.now) }
  at(p: Vector3) { return axes(p, this.out, this.rod, this.m) }
}

export const on = (host: Knob, palm: Palm, back = false): Grip => ({ host, kind: 'point', palm, at: { x: 0, y: 0, z: 0 }, out: { x: 0, y: 0, z: back ? -1 : 1 }, along: { x: 1, y: 0, z: 0 } })

// ---- two of them ----
/** Whoever has legs and moves by the rules of motion, be it a person, a creature or a model of a game's own. */
export const bodyOf = (e?: Entity): Body | undefined => ((e as Nimble | undefined)?.skills?.by as { b?: Body } | undefined)?.b
/** Has he a body that such moves can be seen on? Realistic monsters on four legs, on stilts or with two trunks have none. */
export const able = (b: Body) => (b.e as { nerves?: { human: boolean } }).nerves?.human !== false
/** How a pair stands, as the look of either of them needs to know it: how tall the other one is, in his own heights, and how high the shoulders of the other one are, in those of his own; how far away, and how much higher he stands, in metres; and how far his feet are over the shoulders of the one who asks, in lengths of that one's arms. */
export interface Mate { h: number; low: number; off: number; up: number; over: number; /** The share of a usual bow to him that leaves their heads apart. */ bows: number }
/** How somebody is thrown up by a friend: metres over the friend's feet at which his foot steps into those hands and at which it leaves them, how far before him they are then, how high he flies from there and how fast over the ground; how much longer that takes than usual, and how fast those hands are at the end of it, 1 is as fast as on the way there; and how high the edge is at which they are, Infinity if that is too high for them, if they know it, with a place at the foot of that wall and the way out of it, if there is one. */
export interface Toss { low: number; lift: number; before: number; rise: number; speed: number; slow: number; ends: number; top?: number; face?: { x: number; z: number; ox: number; oz: number } }
/** Whoever has been thrown up by a friend, until it is clear whether he has got over the edge: from the ground so high, that so far over it, over this wall, for so many seconds now. up says it then, and no why not. */
export interface Sent extends Pick<Toss, 'top' | 'face'> { by: Entity; from: number; t: number; up?: boolean; no?: string }
export class Pair {
  /** From who leads to his mate, over the ground. */ readonly way = new Vector3(0, 0, 1); /** Between their middles, where they have met. */ readonly mid = new Vector3(); readonly meet: Meet
  /** Only one of them has gone through an opening: the end of it that is on the side of the mate. */ gate?: Gate; /** Where the mate has the place between their hands, if they go on hand in hand: an opening may be between them. */ yonder?: Meet
  /** What it does, once they have hold of each other; and whether it has come to that. */ does?: () => void; done = false; /** What each of them does in it. */ moves = ['', '']
  /** How the one throws the other up. */ toss?: Toss
  constructor(readonly lead: Body, readonly mate: Body) { this.meet = new Meet(lead.e); this.looks() }
  /** Takes the way from one to the other as it is now. */ looks() { const { lead: a, mate: b, way, mid } = this; way.set(b.pos.x - a.pos.x, 0, b.pos.z - a.pos.z); if (way.lengthSq() < 1e-4) way.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); way.normalize(); mid.copy(a.pos as Vector3).add(b.pos as Vector3).multiplyScalar(0.5) }
  other(b: Body) { return b === this.lead ? this.mate : this.lead }
  /** A place on the side of the other one, as b sees it from his: through the opening between them. */
  across(b: Body, p: Vector3): Vector3 { const { gate: x } = this; return x ? (b === this.lead ? x : x.other).place(p) : p }
  /** What the look of one of them may know of the other. */
  tells(b: Body, to: Mate): Mate { const o = this.other(b); to.h = o.grown / b.grown; to.low = level(o) / level(b); const at = this.across(b, _s.copy(o.pos as Vector3)); to.off = Math.hypot(at.x - b.pos.x, at.z - b.pos.z); to.up = at.y - b.pos.y; to.over = (to.up - b.shoulder) / b.arm; to.bows = clamp((to.off - room(b, o)) / (0.4 * (b.crown - b.waist))); return to }
}
const pairs = new WeakMap<Game, Pair[]>()
const pairsOf = (g: Game) => { let l = pairs.get(g); if (!l) pairs.set(g, l = []); return l }
/** Both begin on this step: he with this move, the other one with that. */
export function joins(b: Body, m: Body, lead: string, mate: string, does?: () => void): Pair {
  const P = new Pair(b, m); P.does = () => { P.done = true; does?.() }; P.moves = [lead, mate]; b.pair = m.pair = P; pairsOf(b.e.g).push(P); m.becomes(mate); if (m.pair === P && b.pair === P) b.becomes(lead); return P
}
/** It is over for one of them, and so for the other: he goes on with that move, or stands on his own feet again. What is only the end of his own half he finishes. */
export function parts(b: Body, next = '') { const P = b.pair; if (!P) return; b.pair = undefined; const o = P.other(b), l = pairsOf(b.e.g), i = l.indexOf(P); if (i >= 0) l.splice(i, 1); if (!P.done) b.undone = o.undone = true; if (o.pair !== P) return; o.pair = undefined; const { open } = o.body.x.m; if (o.e.alive && (next || !open || !o.body.past(open))) o.becomes(next) }
/** One of them goes through an opening. Until the other one has done so too, each sees the other one through it. */
export function crosses(b: Body, x: Gate) {
  const P = b.pair; if (!P) return; const first = b === P.lead, { lead: L } = P.mate; P.gate = P.gate ? undefined : first ? x : x.other; (first ? P.meet : P.yonder)?.through(x)
  if (L?.along) if (first) L.along = { vel: x.other.way(new Vector3().copy(b.vel as Vector3)) }; else P.mate.lead = undefined
}
/** They let go of each other, and each of them finishes his half by himself. */
export function leaves(P: Pair) { const l = pairsOf(P.lead.e.g), i = l.indexOf(P); if (i >= 0) l.splice(i, 1); P.lead.pair = P.mate.pair = undefined }
/** When everybody has moved: both go by the clock of who leads, and nobody stays behind with somebody who is gone. */
export function stepPairs(g: Game) {
  const l = pairs.get(g); if (!l?.length) return; for (let i = l.length - 1; i >= 0; i--) { const { lead: a, mate: b } = l[i]; if (!a.e.alive || !b.e.alive || a.e.parent || b.e.parent) { parts(a.e.alive ? a : b); continue } if (a.body.name === l[i].moves[0] && b.body.name === l[i].moves[1]) b.body.t = a.body.t }
}
/** Do these two make one move, is one of them carried, or in a bed, before which he only stands by the rules? Then nothing pushes them apart. */
export const paired = (a: Entity, b: Entity) => { const p = bodyOf(a), q = bodyOf(b); return !!p && !!q && (!!p.pair && p.pair === q.pair || !!p.rider || !!q.rider || p.load?.e === b || q.load?.e === a || p.body.name === 'lying' || q.body.name === 'lying') }

/** Walks to where he belongs in it, within a few steps, and turns there: through Mover, so no wall is in his way. */
export function stands(b: Body, x: number, z: number, yaw: number, rate = 9) {
  const X = (x - b.pos.x) * rate, Z = (z - b.pos.z) * rate, l = Math.hypot(X, Z), k = l > 2.6 ? 2.6 / l : 1; b.vel.x = X * k; b.vel.z = Z * k; b.yaw += clamp(wrapAngle(yaw - b.yaw), -11 * STEP, 11 * STEP); b.glide(0)
}
/** So far from the place where hands meet somebody stands, k: for people so many of his heights. With short arms he stands nearer, but his belly does not reach there. */
export const offs = (b: Body, k: number) => Math.max(k * Math.min(b.grown, b.arm / 0.365), b.fore + 0.06 * b.grown)
/** Face to face, so many metres from one to the other, about the place where they have met; and each of them so many to his right. */
export function faces(b: Body, apart: number, aside = 0) { const { pair: P } = b; if (!P) return; const s = b === P.lead ? 1 : -1, k = -s * 0.5 * apart, a = s * aside, { way: w, mid: m } = P; stands(b, m.x + w.x * k - w.z * a, m.z + w.z * k + w.x * a, yawOf(-w.x * k, -w.z * k)) }
/** Does he have arms and legs that can be taken hold of? */
export const bones = (m: Body) => !!(m.e as { rig?: unknown }).rig
/** As high as one meets him: at his shoulders, an animal at its head. */ export const level = (b: Body) => bones(b) ? b.shoulder : Math.max(b.shoulder, 0.85 * b.crown)
/** Does somebody go down on a knee before one whose shoulders are only so high, in those of his own: 1; and how far he bends to one before whom he can stand. Rules and pose go by the same. */
export const kneels = (low: number) => low < 0.62 ? 1 : 0, stoops = (low: number) => clamp((1 - low) / 0.34)
/** Metres that his shoulders come down by that. */
export const sinks = (b: Body, o: Body) => { const low = level(o) / level(b); return kneels(low) * 0.46 * b.waist + stoops(low) * 0.06 * b.grown }
/** Metres from the middle of a ball to where a line touches it that goes past so far from it. */ const cap = (r: number, off: number) => Math.sqrt(Math.max(0, r * r - off * off))
/** A head so wide that it reaches out over the chest of the other one, whose shoulders are so high: metres between them. */ const over = (h: Body, y: number, o: Body, low: number, snouts: number) => { const w = cap(h.skull, Math.max(0, y - low)); return w && w + h.pokes + snouts * h.snout + o.fore }
/** Metres from the one to the other at which they touch, face to face: chest at chest, or with their heads, if these are as high as each other. down: he goes down on a knee before somebody small, or bends; aside: so far to his right each of them stands; snouts: 0 if that is beside the muzzle of an animal. */
export function room(a: Body, b: Body, down = true, aside = 0, snouts = 1) {
  const p = down ? sinks(a, b) : 0, q = down ? sinks(b, a) : 0, y = a.crown - p, z = b.crown - q, heads = cap(a.skull + b.skull, Math.hypot(y - z, 2 * aside)); return Math.max(a.fore + b.fore, heads && heads + a.pokes + b.pokes + snouts * (a.snout + b.snout), over(a, y, b, b.shoulder - q, snouts), over(b, z, a, a.shoulder - p, snouts))
}
/** Hands of both of them on the place where they meet: he from one side, the other one from the other. */
export function clasps(b: Body, limb: LimbName, palm: Palm, seconds: number) { const P = b.pair; if (P) P.meet.once(() => { if (b.pair === P) b.hold(limb, on(b === P.lead ? P.meet : P.yonder ?? P.meet, palm, b !== P.lead), seconds) }) }
export const UPWARDS = Y
