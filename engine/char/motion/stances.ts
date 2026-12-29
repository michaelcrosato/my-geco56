// Poses by hand, worked out live for each body, alone or over a clip for the parts they name: what nobody recorded. One says where hands
// and feet are and how the trunk is turned, and the joints between follow, so it fits a goblin and a knight. Metres and radians, in the
// axes of the model: x to his left, y up, z ahead, from the ground between his feet. Written for the right side; in the mirror it is turned by itself.
//   skid: (s, b) => { s.hips(0, -0.2 * b.hip, -0.1); s.body(-0.3, 0, 0); s.footL(0.1, 0, 0.5); s.armR(-0.6, 0, -0.5) }
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { clamp as within } from '../../core/math'
import type { Table } from './clips'
import type { Cue } from './cue'
import type { Palm, Rungs } from './move'
import { B, blend, mul, reach, type BodyPose, type Pose } from './pose'
import { AILING } from './ailing'
import { ASTRIDE } from './astride'
import { FIGHTING } from './fighting'
import { TOGETHER } from './together'

const HIPS = 0, BODY = 1, CHEST = 2, HEAD = 3, HAND = 4, ARM = 6, FOOT = 8, SOLE = 10, ELBOW = 12, KNEE = 14, PALM = 16, WHOLE = 18, ABOUT = 19, FINGERS = 20, FIELDS = 22
/** What a stance says. It is filled in anew on every frame; what it leaves out stays as the clip under it has it, or at rest. */
export class Posture {
  /** @internal */ readonly v = new Float32Array(FIELDS * 3); /** @internal */ readonly set = new Uint8Array(FIELDS); private side = 1; /** @internal */ part = 1
  /** @internal How firmly the hand keeps the direction given for the palm. At zero it follows the forearm. */ palmWeight = 1
  /** @internal Which knee is high where his feet are on a wall: 1 the left one, -1 the right one. */ knee = -1
  /** @internal His speed over the ground in m/s, as far as arms and legs know of it: a wall stops him at once, but not them. */ swift = 0
  /** @internal All of him together: radians ahead, and to his right side. */ readonly tips = { x: 0, z: 0 }
  /** @internal */ begin(mirrored: boolean) { this.set.fill(0); this.side = mirrored ? -1 : 1; this.palmWeight = this.part = 1; this.tips.x = this.tips.z = 0; return this }
  /** How much of it shows over the clip, 0..1. */ share(k: number) { this.part = k < 0 ? 0 : k > 1 ? 1 : k; return this }
  private put(k: number, x: number, y: number, z: number) { const o = k * 3; this.v[o] = x; this.v[o + 1] = y; this.v[o + 2] = z; this.set[k] = 1; return this }
  private place(k: number, left: boolean, x: number, y: number, z: number) { return this.put(k + (left === this.side > 0 ? 0 : 1), x * this.side, y, z) }
  private turn(k: number, ahead: number, left: number, side: number) { return this.put(k, ahead, left * this.side, side * this.side) }
  /** Turns the whole of him, about the place that his move says (about). */ lean(ahead: number, side = 0) { this.tips.x = ahead; this.tips.z = side * this.side; return this }
  /** The hips, from where they are when he stands. */ hips(x: number, y: number, z: number) { return this.put(HIPS, x * this.side, y, z) }
  /** Turns against the resting body: forward, to his left, to his right side. */ body(ahead: number, left = 0, side = 0) { return this.turn(BODY, ahead, left, side) }
  chest(ahead: number, left = 0, side = 0) { return this.turn(CHEST, ahead, left, side) }
  head(ahead: number, left = 0, side = 0) { return this.turn(HEAD, ahead, left, side) }
  /** A place for a wrist. */ handL(x: number, y: number, z: number) { return this.place(HAND, true, x, y, z) }
  handR(x: number, y: number, z: number) { return this.place(HAND, false, x, y, z) }
  /** The same from the shoulder, as the chest is turned: 1 is a stretched arm. */ armL(x: number, y: number, z: number) { return this.place(ARM, true, x, y, z) }
  armR(x: number, y: number, z: number) { return this.place(ARM, false, x, y, z) }
  /** A place for an ankle. Its height counts from where it is when he stands. */ footL(x: number, y: number, z: number) { return this.place(FOOT, true, x, y, z) }
  footR(x: number, y: number, z: number) { return this.place(FOOT, false, x, y, z) }
  /** Turns of the foot against the ground. */ soleL(ahead: number, left = 0, side = 0) { return this.put(SOLE + (this.side > 0 ? 0 : 1), ahead, left * this.side, side * this.side) }
  soleR(ahead: number, left = 0, side = 0) { return this.put(SOLE + (this.side > 0 ? 1 : 0), ahead, left * this.side, side * this.side) }
  /** Which way a joint points. */ elbowL(x: number, y: number, z: number) { return this.place(ELBOW, true, x, y, z) }
  elbowR(x: number, y: number, z: number) { return this.place(ELBOW, false, x, y, z) }
  kneeL(x: number, y: number, z: number) { return this.place(KNEE, true, x, y, z) }
  kneeR(x: number, y: number, z: number) { return this.place(KNEE, false, x, y, z) }
  /** Which way a palm looks, with its fingers up; if that is down, with its fingers ahead. Without it the hand goes on where the forearm points. */ palmL(x: number, y: number, z: number) { return this.place(PALM, true, x, y, z) }
  palmR(x: number, y: number, z: number) { return this.place(PALM, false, x, y, z) }
  /** A direction for the fingers on the plane of the palm, for instance down when a hand rests on a hip. */
  fingersL(x: number, y: number, z: number) { return this.place(FINGERS, true, x, y, z) }
  fingersR(x: number, y: number, z: number) { return this.place(FINGERS, false, x, y, z) }
  /** All of him turned as he is posed, forward, to his left, to his right side, about a place so high over the ground and so far ahead of his middle: over his head, or round and round on the ground; and then so many metres higher. */
  whole(ahead: number, left = 0, side = 0, high = 0, z = 0, up = 0) { this.turn(WHOLE, ahead, left, side); return this.put(ABOUT, up, high, z) }
  /** The way down out of every leap and trick, k: how far he has gone over into it from what he did with his arms before. One stays up for the balance, up: 1 is the right one, the other sinks behind him, both bent and trailing in the wind; for the ground they come to his hips and give way with his knees. */
  sinks(b: BodyPose['size'], c: Cue, k: number, up: number) {
    if (k <= 0) return this; const { v, set, side } = this, n = c.landing ? 1 - part(c.landing.t, 0.02, 0.24) : 0, w = 0.07 * wave(c.body.t, 0.66)
    for (let i = 0; i < 2; i++) {
      const aside = i ? -1 : 1, high = aside === -up, a = high ? mix(1.42, 0.72, n) + w : mix(-0.42, 0.06, n) - w, o = high ? mix(0.98, 0.6, n) - w : mix(0.72, 0.5, n) + w, l = high ? 0.87 : 0.9, at = aside === side ? 0 : 1, hand = set[HAND + at], e = (ELBOW + at) * 3, h = (hand ? HAND : ARM) * 3 + at * 3
      let x = aside * Math.sin(o) * l, y = -Math.cos(a) * Math.cos(o) * l, z = Math.sin(a) * Math.cos(o) * l; if (hand) { const m = at ? b.handR : b.handL; x = aside * b.wide + x * m; y = b.shoulder + y * m; z *= m }
      v[h] = mix(v[h], x * side, k); v[h + 1] = mix(v[h + 1], y, k); v[h + 2] = mix(v[h + 2], z, k); v[e] = mix(v[e], 0.7 * aside * side, k); v[e + 1] = mix(v[e + 1], -0.75, k); v[e + 2] = mix(v[e + 2], -0.5, k)
    } return this
  }
  /** Goes through postures one after the other, without a stop at any but the first and the last. Each has its share of the way, 0..1, and all of them say the same things. */
  film(keys: Film, b: BodyPose['size'], c: Cue, u: number) {
    const last = keys.length - 1, { v, set } = this; let i = 0; while (i < last - 1 && u > keys[i + 1][0]) i++
    const from = keys[i][0], to = keys[i + 1][0], h = to - from, x = u < from ? 0 : u > to ? 1 : (u - from) / h, y = x * x * (3 - 2 * x), a = i > 0 ? x * (1 - x) * (1 - x) * h / (to - keys[i - 1][0]) : 0, z = i + 1 < last ? x * x * (x - 1) * h / (keys[i + 2][0] - from) : 0; v.fill(0)
    for (let k = i - 1; k < i + 3; k++) { const w = k < i ? -a : k === i ? 1 - y - z : k === i + 1 ? y + a : z; if (!w) continue; keys[k][1](still.begin(this.side < 0), b, c, u, 0); set.set(still.set); for (let j = 0; j < v.length; j++) v[j] += w * still.v[j] } return this
  }
}
/** The posture of a film that is just being looked at. */ const still = new Posture()
/** Postures one after the other, each at its share of the way. */
export type Film = readonly (readonly [at: number, pose: Stance])[]
/** b: measures of the body in metres. c: the record of the step, for what depends on his speed or the slope. u: how far through its beat, or through the move if that has none, 0..1; what goes round goes by c.body.t. tall: metres from his feet to the top of him. */
export type Stance = (s: Posture, b: BodyPose['size'], c: Cue, u: number, tall: number) => void

const q = new Float32Array(16), LEVEL = new Float32Array([0, 0, 0, 1]), _q = new Quaternion(), _fore = new Quaternion(), _roll = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3()
/** forward, left, right side: turned to his left last. */
function euler(v: Float32Array, k: number, o: number) { const a = v[k * 3] / 2, b = v[k * 3 + 1] / 2, c = v[k * 3 + 2] / 2, x = Math.sin(a), y = Math.sin(b), z = Math.sin(c), X = Math.cos(a), Y = Math.cos(b), Z = Math.cos(c); q[o] = x * Y * Z + X * y * z; q[o + 1] = X * y * Z - x * Y * z; q[o + 2] = X * Y * z - x * y * Z; q[o + 3] = X * Y * Z + x * y * z }
/** The turn of a hand whose palm looks somewhere, fingers up and a little out, or ahead if it lies on the floor. At rest arms are held out to the sides and palms look down. */
function palm(p: Pose, s: Posture, hand: number, k: number, aside: number, follows: boolean) {
  const { G } = p, { set, v } = s, o = (PALM + k) * 3
  _y.fromArray(v, o)
  if (_y.lengthSq() < 1e-8) return
  _y.normalize()
  if (set[FINGERS + k]) _x.fromArray(v, (FINGERS + k) * 3)
  else {
    const flat = smooth(3 * Math.abs(_y.y) - 2)
    _x.set((0.3 - 0.1 * flat) * aside, 1 - flat, flat)
  }
  _x.addScaledVector(_y, -_x.dot(_y))
  if (_x.lengthSq() < 1e-6) {
    if (Math.abs(_y.y) > 0.8) _x.set(0, 0, 1)
    else _x.set(0, 1, 0)
    _x.addScaledVector(_y, -_x.dot(_y))
  }
  _x.normalize()
  _m.makeBasis(_x, _y, _z.crossVectors(_x, _y))
  _x.set(aside, 0, 0); _y.set(0, -1, 0)
  _q.setFromRotationMatrix(_m.multiply(_n.makeBasis(_x, _y, _z.crossVectors(_x, _y)).transpose()))

  // A supporting palm in a roll stays flat. Otherwise limit how far the
  // fingers can bend back from the line of the forearm.
  const forearm = (hand - 1) * 4, axis = _x.fromArray(p.build.off, hand * 3).normalize()
  if (!set[WHOLE]) {
    const f = axis.applyQuaternion(_fore.fromArray(G, forearm)), d = _y.set(aside, 0, 0).applyQuaternion(_q)
    const bend = f.angleTo(d)
    if (bend > 1.23) {
      const across = _z.crossVectors(d, f)
      if (across.lengthSq() > 1e-5) _q.premultiply(_roll.setFromAxisAngle(across.normalize(), bend - 1.23))
    }
  }
  if (s.palmWeight < 1) _q.slerp(_fore.fromArray(G, hand * 4), 1 - s.palmWeight)
  if (follows) {
    // Turn the forearm about its own length. A small share stays in the wrist,
    // continuous even where the two ways round are equally short.
    const rel = _fore.fromArray(G, forearm).invert().multiply(_q)
    axis.fromArray(p.build.off, hand * 3).normalize()
    const along = rel.x * axis.x + rel.y * axis.y + rel.z * axis.z
    const angle = 2 * Math.atan2(along * (rel.w < 0 ? -1 : 1), Math.abs(rel.w))
    _fore.fromArray(G, forearm).multiply(_roll.setFromAxisAngle(axis, angle - 0.65 * Math.sin(angle))).toArray(G, forearm)
  }
  _q.toArray(G, hand * 4)
}
/** Blend the swing first, then the roll about the forearm. If a stroke
 * rolls through half a turn while a palm is coming up to a wall, the two
 * ways round are equally short. Either must leave the wrist on its arc. */
function bendTo(p: Pose, i: number, part: number) {
  const a = _fore.fromArray(under, 4 * i), b = _q.fromArray(p.q, 4 * i)
  const u = _x.fromArray(p.build.off, 3 * (i + 1)).normalize(), v = _y.copy(u).applyQuaternion(b)
  const swung = _roll.setFromUnitVectors(u.applyQuaternion(a), v).multiply(a)
  a.slerp(swung, part)
  const twist = swung.invert().multiply(b)
  a.multiply(_q.identity().slerp(twist, part)).toArray(p.q, 4 * i)
}
/** Lays a posture over a pose. alone: over nobody, so what it leaves out is at rest. */
export function strike(p: Pose, s: Posture, alone: boolean) {
  const { v, set, part } = s, { G, P } = p, { size, hip } = p.build; if (part < 1e-3 && !alone) return; const x = p.hip.x, y = p.hip.y, z = p.hip.z; if (part < 1) under.set(p.q)
  if (alone) { p.q.fill(0); for (let i = 3; i < p.q.length; i += 4) p.q[i] = 1; p.hip.x = hip.x; p.hip.y = hip.y; p.hip.z = hip.z } if (set[HIPS]) { p.hip.x = hip.x + v[0]; p.hip.y = hip.y + v[1]; p.hip.z = hip.z + v[2] } p.stand()
  if (set[BODY] || set[CHEST] || set[HEAD]) {
    if (set[BODY]) euler(v, BODY, 0); else four(G, 0, q, 0); if (set[CHEST]) euler(v, CHEST, 4); else if (set[BODY]) four(q, 0, q, 1); else four(G, B.chest, q, 1); if (set[HEAD]) euler(v, HEAD, 8); else if (set[CHEST] || set[BODY]) four(q, 1, q, 2); else four(G, B.head, q, 2)
    four(q, 0, G, 0); if (set[BODY] || set[CHEST]) { blend(q, 0, q, 1, 0.34, G, B.spine); blend(q, 0, q, 1, 0.67, G, B.middle); four(q, 1, G, B.chest) } blend(q, 1, q, 2, 0.5, G, B.neck); four(q, 2, G, B.head); p.settle(SPINE); p.stand()
  }
  for (let k = 0; k < 2; k++) {
    const arm = k ? B.armR : B.armL, thigh = k ? B.thighR : B.thighL, aside = k ? -1 : 1, by = set[HAND + k], sh = arm * 3, hand = arm + 2
    if (by || set[ARM + k]) {
      let x = v[(HAND + k) * 3], y = v[(HAND + k) * 3 + 1], z = v[(HAND + k) * 3 + 2]; if (!by) { const o = (ARM + k) * 3, l = k ? size.handR : size.handL; turned(G, B.chest, v[o] * l, v[o + 1] * l, v[o + 2] * l); x = P[sh] + _v[0]; y = P[sh + 1] + _v[1]; z = P[sh + 2] + _v[2] }
      const e = (ELBOW + k) * 3, own = set[ELBOW + k]; reach(p, arm, x, y, z, own ? v[e] : aside * 0.5, own ? v[e + 1] : -1, own ? v[e + 2] : -0.3, true); four(G, arm + 1, G, hand)
    }
    if (set[PALM + k] && s.palmWeight > 0) palm(p, s, hand, k, aside, !!(by || set[ARM + k]))
    if (set[FOOT + k]) { const o = (FOOT + k) * 3, e = (KNEE + k) * 3, foot = thigh + 2, own = set[KNEE + k]; if (!own) turned(G, 0, 0, 0, 1); reach(p, thigh, v[o], v[o + 1] + p.build.ankle, v[o + 2], own ? v[e] : _v[0], own ? v[e + 1] : _v[1], own ? v[e + 2] : _v[2], true); if (!set[SOLE + k]) four(LEVEL, 0, G, foot) }
    if (set[SOLE + k]) { euler(v, SOLE + k, 12); four(q, 3, G, thigh + 2) } if (set[FOOT + k] || set[SOLE + k]) four(G, thigh + 2, G, thigh + 3)
  }
  p.settle(ALL); if (set[WHOLE]) { const o = ABOUT * 3; euler(v, WHOLE, 12); turned(q, 3, p.hip.x, p.hip.y - v[o + 1], p.hip.z - v[o + 2]); p.hip.x = _v[0]; p.hip.y = v[o] + v[o + 1] + _v[1]; p.hip.z = v[o + 2] + _v[2]; mul(q, 3, p.q, 0, p.q, 0) }
  if (part < 1) {
    for (const i of ALL) {
      if (i === B.forearmL && set[PALM] || i === B.forearmR && set[PALM + 1]) bendTo(p, i, part)
      else blend(under, i, p.q, i, part, p.q, i)
    }
    p.hip.x = x + (p.hip.x - x) * part; p.hip.y = y + (p.hip.y - y) * part; p.hip.z = z + (p.hip.z - z) * part
  }
}
const four = (a: Float32Array, i: number, b: Float32Array, j: number) => { i *= 4; j *= 4; const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3]; b[j] = x; b[j + 1] = y; b[j + 2] = z; b[j + 3] = w }
const under = new Float32Array(88), SPINE = [0, 1, 2, 3, 4, 5], ALL = Array.from({ length: 22 }, (_, i) => i), _v = new Float32Array(3)
function turned(G: Float32Array, i: number, x: number, y: number, z: number) { const o = i * 4, a = G[o], b = G[o + 1], c = G[o + 2], w = G[o + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); _v[0] = x + w * tx + b * tz - c * ty; _v[1] = y + w * ty + c * tx - a * tz; _v[2] = z + w * tz + a * ty - b * tx }

/** From one number to another; and how far a stretch of the way through a move is done, softly. */
export const mix = (a: number, b: number, k: number) => a + (b - a) * k, part = (u: number, from: number, to: number) => smooth((u - from) / (to - from))
/** An arm by angles: how far it is swung ahead from hanging down, half a turn is straight up, how far out to its side, and how long it is, 1 stretched. */
const armL = (s: Posture, ahead: number, out: number, long = 0.95) => s.armL(Math.sin(out) * long, -Math.cos(ahead) * Math.cos(out) * long, Math.sin(ahead) * Math.cos(out) * long)
const armR = (s: Posture, ahead: number, out: number, long = 0.95) => s.armR(-Math.sin(out) * long, -Math.cos(ahead) * Math.cos(out) * long, Math.sin(ahead) * Math.cos(out) * long)
/** His pace: 0 on the spot, 1 at a run, more at a sprint. */
const pace = (s: Posture, b: BodyPose['size']) => Math.min(1.5, s.swift / (5.7 * Math.sqrt(b.hip)))
const TAU = Math.PI * 2, clamp = (x: number) => within(x, -1, 1); export const smooth = (x: number) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }, wave = (t: number, seconds: number, late = 0) => Math.sin((t / seconds + late) * TAU)
/** How far through a flight he is, 0..1. */
const flown = (c: Cue) => { const t = c.body.t, L = c.landing; return L ? t / Math.max(0.05, t + L.t) : Math.min(0.9, Math.max(0, 0.5 - c.vel.y / 14)) }
/** Flat on his back with his head behind him, flat on his face with his head ahead, and on his seat. */
export const onBack: Stance = (s, b) => {
  const T = b.shoulder - b.hip, h = 0.13 * b.hip; s.hips(0, h - b.hip, 0).body(-1.56, 0, 0).chest(-1.5, 0, 0).head(-1.3, 0, 0); s.handL(2.6 * b.wide, 0.04 * b.hip, -T + 0.55 * b.handL).handR(-2.9 * b.wide, 0.04 * b.hip, -T + 0.2 * b.handR).elbowL(1, 0.3, 0).elbowR(-1, 0.3, 0)
  s.footL(0.75 * b.wide, 0, 0.93 * b.footL).soleL(-0.9, 0.2).kneeL(0.3, 1, 0.1).footR(-0.8 * b.wide, 0, 0.66 * b.footR).soleR(-0.25, -0.15).kneeR(-0.2, 1, 0.3)
}, onFace: Stance = (s, b) => {
  const T = b.shoulder - b.hip, h = 0.13 * b.hip; s.hips(0, h - b.hip, 0).body(1.58, 0, 0).chest(1.46, 0, 0).head(1.15, 0.5, 0); s.handL(2.3 * b.wide, 0.05 * b.hip, T + 0.3 * b.handL).handR(-2.5 * b.wide, 0.05 * b.hip, T + 0.1 * b.handR).elbowL(1, 0.25, -0.5).elbowR(-1, 0.25, -0.5)
  s.footL(0.95 * b.wide, 0.1 * b.hip, -0.95 * b.footL).soleL(2.5, 0.15).kneeL(1, -0.2, 0).footR(-0.95 * b.wide, 0.12 * b.hip, -0.92 * b.footR).soleR(2.6, -0.15).kneeR(-1, -0.2, 0)
}, sits: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.12 * b.hip - b.hip, -0.1 * b.hip).body(-0.3, 0, 0).chest(-0.12, 0, 0).head(0.15, 0, 0); s.handL(1.9 * b.wide, 0.06 * b.hip, -0.1 * b.hip - 0.62 * T).handR(-1.9 * b.wide, 0.06 * b.hip, -0.1 * b.hip - 0.5 * T).elbowL(0.7, 0, -1).elbowR(-0.7, 0, -1).palmL(0, -1, 0).palmR(0, -1, 0).fingersL(1, 0, -0.5).fingersR(-1, 0, -0.5)
  s.footL(0.95 * b.wide, 0, 0.9 * b.footL).soleL(-0.75, 0.25).kneeL(0.3, 1, 0.1).footR(-1.05 * b.wide, 0, 0.7 * b.footR).soleR(-0.35, -0.3).kneeR(-0.3, 1, 0.2)
}
/** Doubled up over a blow in the belly; nearly down on his back; everything flung apart. */
const doubled: Stance = (s, b) => {
  s.hips(0, 0.02 * b.hip, -0.18 * b.hip).body(0.25, 0, 0).chest(0.75, 0, 0).head(0.75, 0, 0); s.handL(1.7 * b.wide, 0.92 * b.shoulder, 0.85 * b.handL).handR(-1.6 * b.wide, 0.84 * b.shoulder, 0.9 * b.handR).elbowL(1, 0, -0.3).elbowR(-1, 0, -0.3)
  s.footL(0.75 * b.wide, 0.26 * b.hip, 0.42 * b.footL).soleL(0.1, 0.1).kneeL(0.2, 0.3, 1).footR(-0.8 * b.wide, 0.12 * b.hip, 0.5 * b.footR).soleR(0.1, -0.1).kneeR(-0.2, 0.3, 1)
}, backs: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.27 * b.hip - b.hip, -0.05 * b.hip).body(-1.3, 0, 0).chest(-1.1, 0, 0).head(-0.7, 0, 0); s.handL(2.6 * b.wide, 0.42 * b.hip, -0.6 * T).handR(-2.8 * b.wide, 0.36 * b.hip, -0.75 * T).elbowL(1, 0, 0.2).elbowR(-1, 0, 0.2)
  s.footL(0.85 * b.wide, 0.52 * b.hip, 0.72 * b.footL).soleL(-0.6, 0.2).kneeL(0.3, 1, 0.3).footR(-0.9 * b.wide, 0.38 * b.hip, 0.8 * b.footR).soleR(-0.6, -0.2).kneeR(-0.3, 1, 0.3)
}, apart: Stance = (s, b, c) => {
  const w = 9 * c.body.t, x = 0.12 * Math.sin(w), y = 0.12 * Math.cos(w); s.hips(0, 0.02 * b.hip, 0).body(-0.15, 0, 0).chest(-0.3, 0, 0).head(-0.15, 0, 0); s.handL(b.wide + (0.78 + x) * b.handL, b.shoulder + (0.42 + y) * b.handL, -0.1 * b.handL).handR(-b.wide - (0.78 - y) * b.handR, b.shoulder + (0.42 - x) * b.handR, -0.1 * b.handR).elbowL(0.4, -1, -0.4).elbowR(-0.4, -1, -0.4)
  s.footL((2 + 2 * y) * b.wide, (0.22 + x) * b.hip, (0.1 + x) * b.hip).soleL(0.5, 0.3).kneeL(0.6, 0.2, 1).footR((-2 + 2 * x) * b.wide, (0.2 - x) * b.hip, (0.05 - y) * b.hip).soleR(0.5, -0.3).kneeR(-0.6, 0.2, 1)
}
/** Falling on his face: chest first, his legs come up behind him. */
const trips: Stance = (s, b) => {
  s.hips(0, 0, -0.05 * b.hip).body(0.55, 0, 0).chest(0.35, 0, 0).head(-0.3, 0, 0); s.handL(b.wide + 0.6 * b.handL, b.shoulder + 0.25 * b.handL, 0.25 * b.handL).handR(-b.wide - 0.6 * b.handR, b.shoulder + 0.35 * b.handR, 0.15 * b.handR).elbowL(1, 0.2, -0.4).elbowR(-1, 0.2, -0.4)
  s.footL(0.8 * b.wide, 0.3 * b.hip, -0.4 * b.footL).soleL(1.2, 0.1).kneeL(0.3, -0.6, 0.8).footR(-0.8 * b.wide, 0.14 * b.hip, -0.3 * b.footR).soleR(1, -0.1).kneeR(-0.3, -0.6, 0.8)
}, sprawls: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.33 * b.hip - b.hip, 0).body(1.5, 0, 0).chest(1.25, 0, 0).head(0.65, 0.1, 0); s.handL(1.9 * b.wide, 0.12 * b.hip, T + 0.7 * b.handL).handR(-1.9 * b.wide, 0.1 * b.hip, T + 0.62 * b.handR).elbowL(1, 0.1, -0.2).elbowR(-1, 0.1, -0.2)
  s.footL(1.1 * b.wide, 0.55 * b.hip, -0.8 * b.footL).soleL(2.6, 0.15).kneeL(0.6, -1, 0).footR(-1.1 * b.wide, 0.42 * b.hip, -0.86 * b.footR).soleR(2.6, -0.15).kneeR(-0.6, -1, 0)
}
/** Rolled up on his shoulders; legs thrown ahead; bent like a bow over his feet; and down on them. */
const curled: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.42 * b.hip - b.hip, -0.12 * b.hip).body(-2.2, 0, 0).chest(-1.8, 0, 0).head(-1, 0, 0); s.handL(1.7 * b.wide, 0.06 * b.hip, -0.12 * b.hip - 1.2 * T).handR(-1.7 * b.wide, 0.06 * b.hip, -0.12 * b.hip - 1.2 * T).elbowL(0.8, 1, 0.2).elbowR(-0.8, 1, 0.2)
  s.footL(0.6 * b.wide, 0.68 * b.hip, -0.36 * b.hip).soleL(-1.3, 0.05).kneeL(0.25, -0.2, -1).footR(-0.6 * b.wide, 0.64 * b.hip, -0.4 * b.hip).soleR(-1.3, -0.05).kneeR(-0.25, -0.2, -1)
}, whips: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.42 * b.hip - b.hip, 0.02 * b.hip).body(-1.25, 0, 0).chest(-1.5, 0, 0).head(-1.45, 0, 0); s.handL(1.8 * b.wide, 0.06 * b.hip, -1.25 * T).handR(-1.8 * b.wide, 0.06 * b.hip, -1.25 * T).elbowL(0.8, 1, 0).elbowR(-0.8, 1, 0)
  s.footL(0.55 * b.wide, 0.5 * b.hip, 0.72 * b.footL).soleL(-0.35, 0.05).kneeL(0.2, 1, 0).footR(-0.55 * b.wide, 0.45 * b.hip, 0.74 * b.footR).soleR(-0.35, -0.05).kneeR(-0.2, 1, 0)
}, arches: Stance = (s, b) => {
  s.hips(0, -0.26 * b.hip, 0.1 * b.hip).body(-0.62, 0, 0).chest(-0.95, 0, 0).head(-0.75, 0, 0); s.handL(2 * b.wide, 0.95 * b.hip, -0.75 * b.handL).handR(-2 * b.wide, 0.95 * b.hip, -0.75 * b.handR).elbowL(0.8, 0.6, -0.3).elbowR(-0.8, 0.6, -0.3)
  s.footL(0.75 * b.wide, 0.02 * b.hip, 0.1 * b.hip).soleL(0.25, 0.1).kneeL(0.25, 0, 1).footR(-0.75 * b.wide, 0.02 * b.hip, 0.06 * b.hip).soleR(0.25, -0.1).kneeR(-0.25, 0, 1)
}, crouches: Stance = (s, b) => {
  s.hips(0, -0.3 * b.hip, -0.14 * b.hip).body(0.35, 0, 0).chest(0.4, 0, 0).head(0.1, 0, 0); s.handL(2.1 * b.wide, 0.85 * b.hip, 0.5 * b.handL).handR(-2.1 * b.wide, 0.8 * b.hip, 0.45 * b.handR).elbowL(1, -0.3, -0.4).elbowR(-1, -0.3, -0.4)
  s.footL(0.85 * b.wide, 0, 0.08 * b.hip).soleL(0, 0.15).kneeL(0.3, 0, 1).footR(-0.85 * b.wide, 0, -0.04 * b.hip).soleR(0.05, -0.15).kneeR(-0.3, 0, 1)
}
/** Hands under his shoulders, a knee drawn up. */
const kneels: Stance = (s, b) => {
  const T = b.shoulder - b.hip, thigh = 0.468 * b.footL; s.hips(0, 1.05 * thigh - b.hip, 0.02 * b.hip).body(1.15, 0, 0).chest(1, 0, 0).head(0.45, 0, 0); s.handL(1.3 * b.wide, 0.06 * b.hip, 0.95 * T).handR(-1.3 * b.wide, 0.06 * b.hip, 0.85 * T).elbowL(0.8, 0, -0.7).elbowR(-0.8, 0, -0.7)
  s.footL(0.8 * b.wide, 0.03 * b.hip, 0.2 * b.hip).soleL(0.2, 0.1).kneeL(0.3, 0.3, 1).footR(-0.9 * b.wide, 0.05 * b.hip, -0.42 * b.footR).soleR(1.1, -0.1).kneeR(-0.1, -1, 0.5)
}, stands: Stance = (s, b) => {
  s.hips(0, -0.05 * b.hip, -0.03 * b.hip).body(0.12, 0, 0).chest(0.16, 0, 0).head(0.06, 0, 0); s.handL(1.7 * b.wide, 0.86 * b.hip, 0.12 * b.hip).handR(-1.7 * b.wide, 0.86 * b.hip, 0.1 * b.hip).elbowL(0.6, -0.2, -1).elbowR(-0.6, -0.2, -1)
  s.footL(0.75 * b.wide, 0, 0.1 * b.hip).soleL(0, 0.12).kneeL(0.2, 0, 1).footR(-0.75 * b.wide, 0, -0.08 * b.hip).soleR(0, -0.12).kneeR(-0.2, 0, 1)
}
/** Face, belly and palms on a wall ahead; his back and all else against one behind him; off it again. */
const splats: Stance = (s, b) => {
  const d = b.round; s.hips(0, -0.08 * b.hip, d - 0.13 * b.hip).body(0, 0, 0).chest(0.02, 0, 0.05).head(-0.05, 1.1, 0); s.handL(b.wide + 0.72 * b.handL, b.shoulder + 0.42 * b.handL, d - 0.05).handR(-b.wide - 0.78 * b.handR, b.shoulder + 0.12 * b.handR, d - 0.05).elbowL(0.4, -1, -0.3).elbowR(-0.4, -1, -0.3).palmL(0, 0, 1).palmR(0, 0, 1)
  s.footL(2.6 * b.wide, 0.12 * b.hip, d - 0.16 * b.hip).soleL(0.5, 1.1).kneeL(1, 0, 0.5).footR(-2.2 * b.wide, 0.04 * b.hip, d - 0.16 * b.hip).soleR(0.5, -1.1).kneeR(-1, 0, 0.5)
}, peels: Stance = (s, b) => {
  s.hips(0, -0.3 * b.hip, 0).body(-0.42, 0, 0).chest(-0.3, 0, 0).head(0.1, 0.2, 0); s.handL(b.wide + 0.5 * b.handL, b.shoulder - 0.1 * b.handL, 0.55 * b.handL).handR(-b.wide - 0.5 * b.handR, b.shoulder - 0.05 * b.handR, 0.6 * b.handR).elbowL(1, -0.4, -0.2).elbowR(-1, -0.4, -0.2).palmL(0, -0.4, 1).palmR(0, -0.4, 1)
  s.footL(1.5 * b.wide, 0.2 * b.hip, 0.55 * b.footL).soleL(-0.3, 0.3).kneeL(0.4, 0.4, 1).footR(-1.5 * b.wide, 0.14 * b.hip, 0.45 * b.footR).soleR(-0.2, -0.3).kneeR(-0.4, 0.4, 1)
}, slams: Stance = (s, b) => {
  const d = b.round; s.hips(0, -0.1 * b.hip, 0.14 * b.hip - d).body(-0.02, 0, 0).chest(-0.12, 0, 0).head(-0.35, 0, 0.1); s.handL(b.wide + 0.8 * b.handL, b.shoulder + 0.25 * b.handL, 0.06 - d).handR(-b.wide - 0.8 * b.handR, b.shoulder + 0.1 * b.handR, 0.06 - d).elbowL(0.3, -1, 0.3).elbowR(-0.3, -1, 0.3).palmL(0, 0, -1).palmR(0, 0, -1)
  s.footL(1.6 * b.wide, 0.14 * b.hip, 0.2 * b.footL - d).soleL(0.3, 0.4).kneeL(0.6, 0.2, 1).footR(-1.6 * b.wide, 0.06 * b.hip, 0.3 * b.footR - d).soleR(0.2, -0.4).kneeR(-0.6, 0.2, 1)
}, slides: Stance = (s, b) => {
  const d = b.round; s.hips(0, -0.45 * b.hip, 0.14 * b.hip - d).body(-0.06, 0, 0).chest(0.1, 0, 0).head(0.35, 0, 0.15); s.handL(2.6 * b.wide, 0.62 * b.hip, 0.12 - d).handR(-2.6 * b.wide, 0.55 * b.hip, 0.12 - d).elbowL(1, -0.4, 0.1).elbowR(-1, -0.4, 0.1).palmL(0, -0.2, -1).palmR(0, -0.2, -1)
  s.footL(1.2 * b.wide, 0.06 * b.hip, 0.55 * b.footL - d).soleL(-0.2, 0.3).kneeL(0.4, 0.6, 1).footR(-1.2 * b.wide, 0.02 * b.hip, 0.7 * b.footR - d).soleR(-0.3, -0.3).kneeR(-0.4, 0.6, 1)
}
/** Feet high up ahead of him, his back under them; and frights: hands up, on one leg, then bent and on his guard. */
const upends: Stance = (s, b) => {
  s.hips(0, -0.22 * b.hip, -0.08 * b.hip).body(-0.85, 0, 0.12).chest(-0.62, 0, -0.1).head(0.1, 0, 0); s.handL(b.wide + 0.72 * b.handL, b.shoulder + 0.15 * b.handL, -0.1 * b.handL).handR(-b.wide - 0.62 * b.handR, b.shoulder + 0.35 * b.handR, 0.1 * b.handR).elbowL(0.3, -1, 0).elbowR(-0.3, -1, 0).palmL(0, 0.3, 1).palmR(0, 0.3, 1)
  s.footL(1.5 * b.wide, 0.82 * b.hip, 0.78 * b.footL).soleL(-0.9, 0.3).kneeL(0.3, 1, 0.2).footR(-1.5 * b.wide, 0.55 * b.hip, 0.8 * b.footR).soleR(-0.7, -0.3).kneeR(-0.3, 1, 0.2)
}, starts: Stance = (s, b) => {
  s.hips(0, -0.04 * b.hip, -0.06 * b.hip).body(-0.16, 0, 0).chest(-0.3, 0, 0).head(0.12, 0, 0); s.handL(2.2 * b.wide, b.shoulder + 0.2 * b.handL, 0.12 * b.handL).handR(-2.1 * b.wide, b.shoulder + 0.1 * b.handR, 0.18 * b.handR).elbowL(1, -0.9, -0.2).elbowR(-1, -0.9, -0.2).palmL(0.1, 0.1, 1).palmR(-0.1, 0.1, 1)
  s.footL(0.8 * b.wide, 0.38 * b.hip, 0.24 * b.hip).soleL(0.3, 0.1).kneeL(0.2, 0.3, 1).footR(-0.8 * b.wide, 0.16 * b.hip, -0.12 * b.hip).soleR(0.5, -0.1).kneeR(-0.3, 0, 1)
}, wary: Stance = (s, b) => {
  s.hips(0, -0.2 * b.hip, -0.12 * b.hip).body(0.12, 0, 0).chest(0.16, 0, 0).head(-0.02, 0, 0); s.handL(1.8 * b.wide, 0.88 * b.shoulder, 0.52 * b.handL).handR(-1.7 * b.wide, 0.8 * b.shoulder, 0.46 * b.handR).elbowL(1, -0.9, -0.3).elbowR(-1, -0.9, -0.3).palmL(0.05, 0.1, 1).palmR(-0.05, 0.1, 1)
  s.footL(1.2 * b.wide, 0, 0.18 * b.hip).soleL(0, 0.2).kneeL(0.3, 0, 1).footR(-1.2 * b.wide, 0, -0.16 * b.hip).soleR(0.1, -0.3).kneeR(-0.4, 0, 1)
}
const WHOOPS: Film = [[0, upends], [0.28, upends], [1, sits]], STARTLED: Film = [[0, starts], [0.3, starts], [0.62, wary], [1, wary]]
/** On the spot from one foot to the other, 4.8 times a second. Returns -1 for the left one, 1 for the right one. */
const hops = (s: Posture, b: BodyPose['size'], t: number) => { const a = Math.sin(15 * t), l = Math.max(0, -a), r = Math.max(0, a), h = b.hip; s.hips(-0.07 * a * h, (0.03 - 0.05 * Math.abs(a)) * h, 0); s.footL(0.75 * b.wide, 0.34 * l * h, 0.16 * l * h).soleL(0.4 * l).footR(-0.75 * b.wide, 0.34 * r * h, 0.16 * r * h).soleR(0.4 * r); return a }
const KNOCKED: Film = [[0, doubled], [0.55, backs], [1, backs]], PITCHED: Film = [[0, trips], [0.6, sprawls], [1, sprawls]], FLUNG: Film = [[0, doubled], [0.25, apart], [0.75, apart], [1, backs]], PUSHED: Film = [[0, onFace], [0.38, kneels], [0.72, crouches], [1, stands]]
const KIP: Film = [[0, curled], [0.2, whips], [0.52, arches], [0.9, crouches]], BONKED: Film = [[0, splats], [0.42, splats], [0.72, peels], [1, sits]], SLUMPED: Film = [[0, slams], [0.4, slams], [0.75, slides], [1, sits]]
/** Where a limb is that goes over the ground by turns with others: rounds ahead of its middle, and how far it is lifted, 0..1. stand: share of the round it is down. */
let gone = 0, lifted = 0
const tread = (phase: number, stand: number) => { const t = phase - Math.floor(phase), u = (t - stand) / (1 - stand); gone = t < stand ? stand / 2 - t : stand * (smooth(u) - 0.5) - (1 - stand) * u * (1 - u) * (1 - 2 * u) /* it leaves as fast as the ground goes, and comes so */; lifted = t < stand ? 0 : Math.sin(Math.PI * u) }
/** Short legs need more steps per metre to leave a boot planted.
 * The pose and the picture clock have to use the same cadence. */
export const SHUFFLE = 1.5

/** The leading boot reaches out, the other closes up to it.
 * Return which way he goes, positive to his left. */
const sideways = (s: Posture, b: BodyPose['size'], c: Cue, height: number) => {
  const ledge = c.body.name === 'sidle', small = ledge && b.hip < 0.55 * b.shoulder
  const m = b.hip / 0.932, v = c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw)
  const l = c.going && Math.abs(v) > 0.1 ? Math.sign(v) : 0
  const full = 0.54 * (small ? height / (1.78 * SHUFFLE) : m) * l
  const wide = (small ? 1.175 : 1.35) * b.wide, stand = small ? 0.536 : 0.6
  const rise = l ? 0.05 * m : 0, z = small ? b.footL / 3 : (ledge ? -0.05 : 0.02) * m
  tread(c.phase, stand)
  const left = full * gone, up = rise * lifted
  tread(c.phase + 0.5, stand)
  // Leave space for the armour without stretching from hip to ankle.
  if (small) s.hips(0, -0.157 * b.footL, z)
  else s.hips(0.02 * l * m, (-0.03 - 0.02 * Math.abs(gone)) * m, 0.6 * z)
  const front = small ? z + 0.012 * b.footL : z
  s.footL(wide + left, up, front).soleL(0, 0.12).kneeL(0.35, 0, 1)
  s.footR(-wide + full * gone, rise * lifted, front).soleR(0, -0.12).kneeR(-0.35, 0, 1)
  return l
}
/** A leap and the rebound after a stomp share the same flight. Blend the compressed
 * knees into that exact stride so there is no change of target when the spring lets go. */
function leap(s: Posture, b: BodyPose['size'], c: Cue, u: number, press: number) {
  const h = b.hip, v = Math.min(1, pace(s, b)), up = part(u, -0.12, 0.26), top = part(u, 0.18, 0.55), down = part(u, 0.5, 0.95), w = 0.05 * wave(c.body.t, 0.5)
  s.hips(0, 0, 0).body(mix(0.02, 0.1, v) + 0.04 * down, 0, 0).chest(mix(-0.06, 0.02, v) + 0.1 * down, mix(0.32 * v, 0.05, top), 0).head(0.1 * down)
  armR(s, mix(mix(-0.5, 2.5, up), mix(1.7, 1.45, v), top) + w, mix(0.25, mix(1.05, 0.75, v), top) + 0.15 * down, mix(0.8, 0.9, top)).elbowR(-0.8, -0.8, -0.3)
  armL(s, mix(mix(-0.5, mix(2.4, -0.9, v), up), mix(1.6, -0.15, v), top) - w, mix(0.25, 1.0, top) + 0.2 * down, mix(0.8, 0.9, top)).elbowL(0.8, -0.8, -0.3)
  const lift = mix(mix(0.08, mix(0.3, 0.46, v), up), mix(0.16, 0.28, v), down)
  const lead = mix(mix(-0.05, mix(0.1, 0.16, v), up), mix(0.06, 0.34, v), down)
  const behind = mix(mix(mix(-0.05, -0.36, v), mix(-0.1, -0.46, v), top), mix(-0.04, -0.2, v), down)
  const follow = mix(mix(0.03, mix(0.2, 0.34, v), top), 0.2, down), wide = (0.5 + 0.05 * press) * b.wide
  s.footL(wide, mix(lift, 0.52, press) * h, mix(lead, 0.14, press) * h).soleL(mix(0.5, 0.15, up) * (1 - press)).kneeL(0.2 + 0.3 * press, 0.3 - 0.1 * press, 1)
  s.footR(-wide, mix(follow, 0.52, press) * h, mix(behind, 0.02, press) * h).soleR(mix(0.95, 0.7, down) * (1 - press)).kneeR(-0.2 - 0.3 * press, 0.2 * press, 1).sinks(b, c, part(u, mix(0.32, 0.5, v), mix(0.78, 0.95, v)), 1)
}
/** In a forward roll, the frame turns with the pelvis. The arms reach from the
 * chest. Each leg gives the ankle below and ahead of the hip and the boot's pitch. */
type RollLimb = readonly [number, number, number]
function rolling(turn: number, high: number, bank: number, curl: number, twist: number, chin: number, left: RollLimb, right: RollLimb, a: RollLimb, b: RollLimb): Stance {
  return (s, f) => {
    const tuck = Math.max(0, -bank), w = f.wide * (0.64 + 0.48 * tuck), h = f.hip, brace = Math.min(1.89, turn + 0.08)
    s.whole(turn, -0.14 * tuck, bank, h, 0, h * (high - 1)).body(0).chest(curl, twist, -0.47 * tuck).head(curl + chin, -0.51 * tuck, -0.66 * tuck)
    s.palmL(0.03, -Math.cos(brace), Math.sin(brace)).palmR(-0.03, -Math.cos(brace), Math.sin(brace))
    s.armL(...left).armR(...right).elbowL(1, -0.4, -0.6).elbowR(-1, -0.45, -0.3)
    s.footL(w, (0.9 + a[0]) * f.footL, a[1] * f.footL).soleL(a[2], 0.12).kneeL(0.18, 0.5 * tuck, 1)
    s.footR(-w, (0.9 + b[0]) * f.footR, b[1] * f.footR).soleR(b[2], -0.15).kneeR(-0.22, 0.5 * tuck, 1)
  }
}
const ROLL: Film = [
  // Push off the trailing foot. Spread the load across both palms before the chin comes down.
  [0, rolling(0.36, 0.73, 0, 0.31, 0, 0.1, [0.06, -0.6, 0.58], [-0.1, -0.4, 0.74], [-0.72, 0.35, -0.2], [-0.88, -0.21, 0.39])],
  [0.185, rolling(1.31, 0.59, -0.03, 0.67, 0.11, 0.55, [0.11, 0.49, 0.78], [-0.1, 0.51, 0.9], [-0.67, 0.27, -0.47], [-0.73, 0.26, -0.38])],
  [0.31, rolling(2, 0.71, -0.54, 0.95, 0.24, 0.93, [-0.18, 0.62, 0.55], [0.21, 0.66, 0.33], [-0.51, 0.43, -0.46], [-0.63, 0.3, -0.24])],
  // Fold the arm under, over one shoulder and diagonally to the opposite hip.
  [0.414, rolling(2.76, 0.52, -0.93, 1.24, -0.51, 1.09, [-0.21, -0.11, 0.66], [0.05, -0.01, 0.6], [-0.25, 0.35, -0.18], [-0.41, 0.24, 0.17])],
  [0.5, rolling(3.39, 0.39, -0.7, 1.51, -0.57, 0.93, [-0.12, -0.57, 0.67], [0.22, -0.44, 0.61], [-0.24, 0.3, -0.29], [-0.31, 0.21, 0.25])],
  [0.59, rolling(4.12, 0.21, 0.08, 1.2, -0.13, 0.58, [0.15, -0.69, 0.49], [0.12, -0.55, 0.6], [-0.24, 0.34, 0.33], [-0.26, 0.27, 0.66])],
  // One foot finds the ground under him, the other swings through.
  [0.68, rolling(5.02, 0.15, 0.17, 1.1, 0.1, 0.25, [0.05, -0.34, 0.69], [-0.02, -0.57, 0.47], [-0.38, 0.37, 0.8], [-0.25, 0.15, 0.72])],
  [0.79, rolling(5.87, 0.31, 0.08, 1.02, 0.2, -0.18, [0.12, -0.27, 0.72], [-0.22, -0.73, 0.26], [-0.43, 0.33, 0.35], [-0.26, 0.02, 0.72])],
  [1, rolling(6.33, 0.63, 0, 0.52, -0.24, -0.27, [0.03, -0.82, 0.04], [-0.21, -0.38, 0.75], [-0.61, 0.14, -0.06], [-0.51, -0.35, 0.81])],
]
// With the hands still in the air there is time to plant both palms,
// tuck the chin and fold one arm after the other. From a dive he already
// has his hands down and rolls over the supporting arm sooner.
const BRACED: Film = [
  ROLL[0],
  [0.185, rolling(1.31, 0.579, -0.027, 0.692, 0.106, 0.664, [0.136, 0.541, 0.811], [-0.071, 0.463, 0.899], [-0.67, 0.27, -0.47], [-0.73, 0.26, -0.38])],
  [0.31, rolling(2.0, 0.676, -0.695, 0.931, 0.214, 1.081, [-0.224, 0.375, 0.768], [0.006, 0.364, 0.454], [-0.51, 0.43, -0.46], [-0.63, 0.3, -0.24])],
  [0.414, rolling(2.76, 0.508, -0.943, 1.207, -0.351, 1.089, [-0.157, -0.079, 0.685], [0.187, 0.129, 0.585], [-0.25, 0.35, -0.18], [-0.41, 0.24, 0.17])],
  [0.5, rolling(3.39, 0.397, -0.691, 1.54, -0.536, 0.93, [-0.102, -0.354, 0.595], [0.095, -0.207, 0.584], [-0.24, 0.3, -0.29], [-0.31, 0.21, 0.25])],
  [0.59, rolling(4.12, 0.21, 0.08, 1.2, -0.13, 0.58, [0.15, -0.57, 0.49], [0.12, -0.51, 0.6], [-0.24, 0.34, 0.33], [-0.26, 0.27, 0.66])],
  ROLL[6], ROLL[7], ROLL[8],
]

export const STANCES: Record<string, Stance> = {
  ...TOGETHER, ...AILING, ...ASTRIDE, ...FIGHTING,
  // ---- on the ground ----
  /** Leans back against his own speed: hips low and behind, one leg stretched ahead, the free arm out. */
  skid: (s, b, c) => {
    const k = smooth(1 - Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z) / (3.4 * Math.sqrt(b.hip)))
    // When he throws out of a skid the whole pose turns with the load.
    if (c.job?.name === 'toss') {
      s.hips(0, -0.12 * b.hip, -0.07 * b.hip).body(-0.17, 0.08, 0.04).chest(0.02, 0.12).head(0.03, 0.14)
    } else s.hips(0, (-0.17 + 0.02 * k) * b.hip, (-0.2 + 0.1 * k) * b.hip).body(-0.28 + 0.3 * k, 0.5 + 0.75 * k, 0.04).chest(-0.02 + 0.2 * k, 0.3 + 1.15 * k).head(0.12, 1.5 * k)
    s.footL(0.45 * b.wide, 0.02, 0.44 * b.hip).soleL(-0.16 * (1 - k), 0.35 + 0.7 * k).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0.02, -0.55 + k).kneeR(-0.7 + 1.2 * k, 0, 1); s.armL(0.4, -0.5, 0.5).elbowL(0.6, -1, 0).armR(-0.85, 0.02, -0.25).elbowR(-0.3, -1, -0.4)
  },
  /** Sight the bar and lead with one hand as he rises to catch it. */
  reach_bar: (s, b, c) => {
    if (b.hip < 0.55 * b.shoulder) {
      // Lead with the elbows in front of the chest, then reach above
      // the shoulder blades. The helmet travels underneath the rung.
      const k = smooth((c.overhead ?? 0) / 0.95)
      const x = mix(-0.12, 0.25, k), y = mix(-0.62, 0.55, k), z = mix(0.72, 0.81, k)
      const a = mix(0.21, 0.6, k), e = mix(-1, -0.3, k), d = mix(-0.62, -0.52, k)
      s.hips(0, 0.414 * b.shoulder, 0.358 * b.shoulder).body(-0.42).chest(-1.11).head(-2.2)
      s.armL(x, y, z).armR(-x, y, z).elbowL(a, e, d).elbowR(-a, e, d)
      return
    }
    s.head(-0.38).chest(-0.06).armL(0.09, 0.5, 0.74).armR(-0.09, 0.44, 0.78)
      .elbowL(0.68, -0.82, -0.7).elbowR(-0.68, -0.82, -0.7)
  },
  /** Hands come down to take some of the landing before he rolls or drops to a knee. */
  brace_fall: (s) => {
    s.chest(0.34).head(0.27).armL(0.12, -0.6, 0.58).armR(-0.14, -0.59, 0.62)
      .elbowL(0.9, -0.6, -0.45).elbowR(-0.9, -0.6, -0.45)
  },
  /** The legs reach for the ground as soon as it is near, one of them ahead, the further the faster he comes. The poser lays it over every flight that ends on his feet. */
  ready: (s, b, c) => { const v = Math.min(8, Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z)), k = smooth(v / 3), up = c.landing ? Math.max(0, c.landing.y - c.pos.y) /* over an edge, with a hand on it */ : 0; s.footL(0.55 * b.wide, up + 0.004 * b.hip, (0.07 + 0.045 * v) * b.hip).soleL(mix(0.16, -0.06, k)).footR(-0.55 * b.wide, up + mix(0.004, 0.05, k) * b.hip, (0.012 * v - 0.07) * b.hip).soleR(mix(0.16, 0.5, k)) },
  /** Hurt: his weight on the good leg, a hand on his side, breathing hard. */
  sore: (s, b, c) => { const v = 0.03 * wave(c.tick / 60, 1.9); s.hips(0.3 * b.wide, -0.025 * b.hip, -0.03 * b.hip).body(0.06, 0, 0.05).chest(0.24 + v, 0, 0.13).head(0.25 + v, 0.08); s.handR(-1.12 * b.wide, (1.05 + v) * b.hip, -0.01 * b.hip).elbowR(-1, 0.1, -0.25).palmR(1, 0, 0); s.footL(0.6 * b.wide, 0, -0.03 * b.hip).soleL(0, 0.1).footR(-0.75 * b.wide, 0, 0.13 * b.hip).soleR(0, -0.25).kneeR(-0.25, 0, 1) },
  /** Out of breath: bent over, with his hands on his knees. */
  winded: (s, b, c) => { const v = 0.05 * wave(c.tick / 60, 1.5); s.hips(0, -0.09 * b.hip, -0.17 * b.hip).body(0.42).chest(0.95 + v).head(0.55 + v); s.handL(0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).handR(-0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).elbowL(1, -0.1, -0.5).elbowR(-1, -0.1, -0.5); s.footL(0.75 * b.wide, 0, -0.02 * b.hip).soleL(0, 0.2).kneeL(0.25, 0, 1).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0, -0.2).kneeR(-0.25, 0, 1) },
  // ---- low and narrow ----
  /** Low and ready, no lower than he sneaks: one foot flat before him, the other on its ball, his arms before his knees. */
  crouched: (s, b) => { const h = b.hip; s.hips(0, -0.44 * h, -0.12 * h).body(0.46).chest(0.92).head(0.16); s.footL(0.62 * b.wide, 0, 0.17 * h).soleL(0, 0.12).kneeL(0.3, 0, 1).footR(-0.72 * b.wide, 0.09 * h, -0.27 * h).soleR(0.75, -0.15).kneeR(-0.35, 0, 1); s.armL(0.12, -0.62, 0.56).elbowL(1, -0.3, -0.5).armR(-0.06, -0.74, 0.4).elbowR(-1, -0.3, -0.5) },
  /** On hands and knees: a hand and the knee across from it come on together, the chest rolls with them. */
  on_knees: (s, b, c) => {
    // Under a very low roof he goes down on his elbows, with his chin on the floor.
    const m = b.hip / 0.932, low = smooth((0.98 - c.roof / m) / 0.18), L = 0.72 * m, thigh = 0.468 * b.footL, calf = 0.532 * b.footL, trunk = b.shoulder - b.hip, sway = Math.sin((c.phase - 0.1) * TAU), y = 0.055 * m, z = (0.96 + 0.3 * low) * trunk
    s.hips(0.03 * sway * m, thigh + 0.03 * m - b.hip, 0).body(1.32 + 0.24 * low, -0.07 * sway, 0.08 * sway).chest(1.22 + 0.44 * low, 0.12 * sway, -0.06 * sway).head(0.42 + 0.35 * low, 0.05 * sway)
    tread(c.phase, 0.62); s.footL(1.05 * b.wide, (0.02 + 0.05 * lifted) * m, L * gone - 0.98 * calf).soleL(1.5, 0.12).kneeL(0.08, -1, 0.35); tread(c.phase + 0.54, 0.6); s.handR(-1.15 * b.wide, y + 0.07 * m * lifted, z + L * gone).palmR(0, -1, 0.25 * lifted).elbowR(-0.35 - low, -0.2, -1)
    tread(c.phase + 0.5, 0.62); s.footR(-1.05 * b.wide, (0.02 + 0.05 * lifted) * m, L * gone - 0.98 * calf).soleR(1.5, -0.12).kneeR(-0.08, -1, 0.35); tread(c.phase + 0.04, 0.6); s.handL(1.15 * b.wide, y + 0.07 * m * lifted, z + L * gone).palmL(0, -1, 0.25 * lifted).elbowL(0.35 + low, -0.2, -1)
  },
  /** Sideways between two walls, belly drawn in, eyes on the way out. */
  squeeze: (s, b, c, _u, height) => { const l = sideways(s, b, c, height); s.body(-0.04, 0, -0.05 * l).chest(-0.08, 0.1 * l, -0.06 * l).head(0.06, 1.15 * l * smooth(c.body.t / 0.18)); s.handL(b.wide + 0.35 * b.handL, 0.94 * b.shoulder, 0.4 * b.handL).handR(-b.wide - 0.35 * b.handR, 0.94 * b.shoulder, 0.4 * b.handR).elbowL(1, -1, -0.2).elbowR(-1, -1, -0.2) },
  /** His back to a wall and nothing before his toes: he looks where he goes, and when he stands he looks down. */
  sidle: (s, b, c, _u, height) => {
    const l = sideways(s, b, c, height), t = c.tick / 60, still = l ? 0 : 1, fear = 0.012 * Math.sin(33 * t) * still; s.body(-0.05 + fear).chest(-0.1 - fear, 0.08 * l).head(0.02 + 0.4 * still * (0.5 + 0.5 * wave(t, 2.6)), 1.2 * l + 0.25 * still * wave(t, 3.9))
    s.handL(b.wide + 0.8 * b.handL, 0.8 * b.shoulder, -0.12 * b.hip).handR(-b.wide - 0.8 * b.handR, 0.8 * b.shoulder, -0.12 * b.hip).elbowL(0.4, -1, 0).elbowR(-0.4, -1, 0).palmL(0, 0, -1).palmR(0, 0, -1)
  },
  /** Down from a trick and still standing: arms up, chest out. */
  proud: (s, b, c) => { const w = 0.04 * wave(c.tick / 60, 0.8); s.hips(0, -0.015 * b.hip, 0).body(-0.05).chest(-0.16).head(-0.2); armR(s, 2.75, 0.62 + w).elbowR(-1, 0, -0.1); armL(s, 2.75, 0.62 - w).elbowL(1, 0, -0.1) },
  // ---- in the air ----
  /** Rolled up, hands at his shins. */
  tuck: (s, b) => { s.hips(0, 0.04 * b.hip, -0.12 * b.hip).body(0.15).chest(0.9).head(1.1); s.handL(1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).handR(-1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3); s.footL(0.6 * b.wide, 0.66 * b.hip, 0.06 * b.hip).soleL(0.8).kneeL(0.25, 1, 0.8).footR(-0.6 * b.wide, 0.62 * b.hip, 0.04 * b.hip).soleR(0.9).kneeR(-0.25, 1, 0.8) },
  /** His last push off a wall, a rail or a rung. Lift the free knee past the planted foot, look into the turn, then open out. */
  push_off: (s, b, c, u) => {
    // Letting go near the top of a swing can leave almost no rise. Give the arms time to unfold.
    u = Math.min(u, c.body.t / 0.47)
    const h = b.hip, spring = part(u, 0, 0.26), top = part(u, 0.19, 0.56), down = part(u, 0.52, 0.94), w = 0.04 * wave(c.body.t, 0.56)
    s.hips(0, 0, 0).body(0.12 - 0.11 * spring + 0.09 * down, -0.15 * (1 - top), 0.08 * (spring - down))
      .chest(0.19 - 0.26 * spring + 0.18 * down, 0.26 * (1 - top) - 0.06 * down, 0.08 * (1 - top)).head(-0.08 + 0.22 * top, 0.1 * (1 - spring))
    armL(s, mix(2.25, 1.32, top) + w, mix(0.54, 1.09, top), 0.82 + 0.1 * top).elbowL(0.62, -0.75, -0.72)
    armR(s, mix(1.11, -0.28, spring) + 1.13 * top - w, mix(0.87, 1.19, top), 0.78 + 0.15 * spring).elbowR(-0.68, -0.65, -0.88)
    if (c.body.name === 'wall_kick') {
      // Draw the pushing foot through again, toes up for the next wall.
      const step = part(u, 0.085, 0.43)
      s.footR(-0.51 * b.wide, (0.29 + 0.13 * spring - 0.19 * step + 0.02 * down) * h, (0.16 + 0.05 * spring - 0.55 * step + 0.23 * down) * h).soleR(0.2 + 0.68 * step - 0.18 * down).kneeR(-0.25, 0.27, 1)
      s.footL(0.51 * b.wide, (mix(0.13, 0.39, step) - 0.1 * down) * h, (mix(-0.28, 0.325, step) - 0.07 * down) * h).soleL(mix(0.85, -0.5, step) + 0.46 * down).kneeL(0.2, 0.2, 1)
    } else {
      s.footR(-0.57 * b.wide, (0.18 + 0.32 * spring - 0.29 * down) * h, (0.12 + 0.09 * spring + 0.1 * down) * h).soleR(0.36 - 0.3 * down).kneeR(-0.28, 0.31, 1)
      s.footL(0.53 * b.wide, (0.17 - 0.09 * spring + 0.24 * top - 0.11 * down) * h, (-0.15 - 0.25 * spring + 0.27 * down) * h).soleL(0.64 + 0.29 * spring - 0.21 * down).kneeL(0.15, 0.12, 1)
    }
    s.sinks(b, c, part(u, 0.42, 0.8), 1)
  },
  /** Off an edge that he hung on, by u: he throws himself round from the wall, one arm swings over ahead of him and the other after it, the leg that has pushed trails long, and the other knee comes up. */
  kicks_off: (s, b, c, u) => {
    u = Math.min(u, c.body.t / 0.5); const h = b.hip, turns = 1 - part(u, 0, 0.3), over = part(u, 0.02, 0.42), top = part(u, 0.22, 0.58), w = 0.05 * wave(c.body.t, 0.7)
    s.hips(0, 0, 0).body(-0.24 * turns + 0.16 * over, 0.42 * turns, 0.12 * turns).chest(-0.3 * turns + 0.12 * over, 0.5 * turns - 0.18 * top, 0.1 * turns).head(0.1 * top - 0.1 * turns, 0.35 * turns)
    // From over his head, where they held on, forward and down in front of him.
    armR(s, mix(2.9, 1.55, over) + w, mix(0.12, 0.62, over), mix(0.96, 0.86, top)).elbowR(-0.7, -0.6, -0.5); armL(s, mix(2.75, 1.9, over) - w, mix(0.3, 0.85, over), mix(0.9, 0.82, top)).elbowL(0.7, -0.6, -0.5)
    s.footR(-0.45 * b.wide, mix(0.3, 0.12, over) * h, mix(-0.02, -0.5, over) * (1 - 0.35 * top) * h).soleR(mix(0.4, 1.05, over)).kneeR(-0.25, 0.1, 1)
    s.footL(0.55 * b.wide, mix(0.2, 0.46, top) * h, mix(-0.12, 0.2, top) * h).soleL(mix(0.7, 0.25, top)).kneeL(0.25, 0.3, 1).sinks(b, c, part(u, 0.5, 0.86), -1)
  },
  /** Lets go of what he swung on or rode on, by u: his legs are thrown up ahead of him, his arms stay behind over his head; then he folds in the middle and brings them under him. */
  flies_off: (s, b, c, u) => {
    u = Math.min(u, c.body.t / 0.5); const h = b.hip, throws = 1 - part(u, 0.08, 0.4), folds = part(u, 0.12, 0.4) * (1 - part(u, 0.55, 0.85)), v = Math.min(1, pace(s, b)), w = 0.05 * wave(c.body.t, 0.8)
    s.hips(0, 0, 0).body(-0.34 * throws * v + 0.16 * folds, 0.1 * folds, 0.05 * throws).chest(-0.28 * throws + 0.2 * folds, -0.12 * folds).head(0.22 * throws + 0.08)
    armR(s, mix(1.35, 2.95, throws) - w, mix(0.95, 0.22, throws), 0.92).elbowR(-0.8, -0.3, -0.5); armL(s, mix(1.0, 2.7, throws) + w, mix(1.1, 0.4, throws), 0.9).elbowL(0.8, -0.3, -0.5)
    s.footL(0.5 * b.wide, (0.14 + 0.24 * throws * v + 0.3 * folds) * h, (0.08 + 0.42 * throws * v + 0.16 * folds) * h).soleL(0.35 + 0.3 * throws).kneeL(0.2, 0.35, 1)
    s.footR(-0.45 * b.wide, (0.08 + 0.16 * throws * v + 0.2 * folds) * h, (-0.1 + 0.34 * throws * v - 0.02 * folds) * h).soleR(0.6 + 0.2 * throws).kneeR(-0.2, 0.25, 1).sinks(b, c, part(u, 0.42, 0.8), 1)
  },
  /** A small hop down from a wall: he looks where he will come down, one foot ahead and the other one still on its way off the edge, his arms low and a little out. */
  hops: (s, b, c) => {
    const h = b.hip, t = c.body.t, off = 1 - part(t, 0.02, 0.22), falls = part(t, 0.14, 0.5), L = c.landing ? 1 - part(c.landing.t, 0.04, 0.3) : 0, w = 0.07 * wave(t, 0.58)
    s.hips(0, (-0.05 * off - 0.02) * h, 0.03 * h).body(0.14 + 0.06 * off - 0.05 * falls, 0.06 - 0.1 * falls).chest(0.16 - 0.1 * falls, -0.1 + 0.16 * falls).head(0.42 - 0.18 * L, -0.04)
    // His arms come up from beside him as he falls, one before him and one behind, and down again for the ground.
    armL(s, mix(-0.35, 0.5, falls) * (1 - 0.6 * L) + w, mix(0.32, 0.98, falls) * (1 - 0.35 * L) + 0.5 * w, 0.88).elbowL(0.7, -0.4, -0.7); armR(s, mix(0.3, -0.5, falls) * (1 - 0.6 * L) - w, mix(0.36, 0.86, falls) * (1 - 0.35 * L) - 0.5 * w, 0.86).elbowR(-0.7, -0.4, -0.7)
    s.footL(0.5 * b.wide, 0.1 * h * (1 - 0.7 * L), mix(0.26, 0.14, falls) * h).soleL(-0.12 + 0.35 * falls * (1 - L)).kneeL(0.15, 0.1, 1).footR(-0.5 * b.wide, (0.03 + 0.24 * (1 - off) * (1 - 0.35 * falls) * (1 - L)) * h, mix(-0.34, -0.12, falls) * h).soleR(mix(1, 0.55, falls) - 0.4 * L).kneeR(-0.2, 0.1, 1)
  },
  /** A jump, by u. He goes off his right foot: the left knee is thrown up and the right arm with it, the other leg follows. At a run it is a stride through the air, on the spot both arms swing up. */
  leap: (s, b, c, u) => leap(s, b, c, u, 0),
  /** A second push in mid-air. Drive a foot down and reach with the opposite arm,
   * draw the heels through in succession, then open out for the ground. */
  air_step: (s, b, c, u) => {
    const v = Math.min(1, pace(s, b)), h = b.hip, w = b.wide
    u = Math.min(u, c.body.t / 0.45)
    const push = part(u, 0.02, 0.26), tuck = part(u, 0.145, 0.465), float = part(u, 0.33, 0.74), reach = part(u, 0.57, 1)
    const step = push - tuck, open = part(u, 0.46, 0.88), splay = 0.04 * wave(c.body.t, 0.64)
    s.hips(0, 0, 0).body(0.17 * v - 0.08 * step + 0.08 * tuck, 0.13 * (step - float), -0.06 * step)
      .chest(0.13 * (1 - push) - 0.1 * step + 0.26 * (tuck - reach) + 0.09 * reach + 0.09 * v, -0.26 * push + 0.42 * float, 0.13 * (push - float))
      .head(-0.11 * push + 0.23 * float, 0.08 * step)
    armL(s, 0.93 + 1.68 * push - 1.67 * float + 0.32 * reach + splay, 0.5 - 0.13 * step + 0.64 * tuck - 0.56 * reach, 0.74 + 0.19 * push).elbowL(0.8, -0.71, -0.6)
    armR(s, 0.35 - 1.21 * push + 1.05 * float + 0.68 * reach - splay, 0.7 - 0.27 * step + 0.65 * tuck - 0.55 * reach, 0.85 + 0.07 * float).elbowR(-0.9, -0.54, -0.58)
    s.footL(0.54 * w, (0.35 - 0.26 * push + 0.49 * tuck - 0.36 * open) * h, (-0.11 - 0.18 * step + 0.31 * float + 0.09 * v * reach) * h)
      .soleL(0.55 + 0.52 * push - 0.98 * float + 0.16 * reach).kneeL(0.2, 0.24, 1)
    s.footR(-0.56 * w, (0.29 + 0.29 * push - 0.18 * float - 0.23 * reach) * h, (0.04 + 0.21 * push - 0.51 * float + 0.08 * reach) * h)
      .soleR(0.36 - 0.27 * push + 0.82 * float - 0.25 * reach).kneeR(-0.21, 0.28, 1)
  },
  /** Off an edge without a leap: his arms come up by themselves, one leg is still where it stepped into nothing. The faster he falls the more they row and kick for a hold that is not there, until the ground is near. */
  drop: (s, b, c) => {
    const h = b.hip, t = c.body.t, v = Math.min(1, pace(s, b)), k = smooth(t / 0.3), w = 0.12 * wave(t, 0.62), y = 0.12 * wave(t, 0.62, 0.3), f = part(-c.vel.y, 8, 13) * (c.landing ? part(c.landing.t, 0.05, 0.24) : 1), x = wave(t, 0.56), z = wave(t, 0.56, 0.25), n = c.landing ? 1 - part(c.landing.t, 0, 0.14) : 0 /* the air lifts his arms just before he is down */
    s.hips(0, 0, 0).body(0.05 * v + 0.03, 0, 0.05 * f * x).chest(0.1, 0.06 * v + 0.14 * f * z).head(mix(0.22, 0.34, f)); armR(s, mix(1.35 + w, 1.75 + 0.9 * x, f) + 0.3 * n, mix(mix(0.5, 1.12, k) + y, 1.02 + 0.42 * z, f) + 0.1 * n, 0.86).elbowR(-0.6, -0.9, -0.4); armL(s, mix(mix(0.4, 1.0, k) - w, 1.75 - 0.9 * z, f) + 0.9 * n, mix(mix(0.5, 1.2, k) - y, 1.02 + 0.42 * x, f) + 0.15 * n, 0.86).elbowL(0.6, -0.9, -0.4)
    s.footL(0.6 * b.wide, mix(mix(0.14, 0.26, k), 0.3 + 0.13 * z, f) * h, mix(mix(0.12, 0.2, v), 0.06 + 0.3 * x, f) * h).soleL(mix(0.25, 0.6, f)).kneeL(0.25, 0.2, 1).footR(-0.6 * b.wide, mix(mix(0.06, 0.16, k), 0.3 - 0.13 * z, f) * h, mix(mix(-0.08, -0.26, v), 0.02 - 0.3 * x, f) * h).soleR(0.75).kneeR(-0.25, 0, 1)
  },
  /** The second jump of a chain: one fist to the sky and the knee under it, stretched all the way, then both arms wide. */
  bound: (s, b, c, u) => {
    const h = b.hip, v = Math.min(1, pace(s, b)), up = part(u, -0.05, 0.22), top = part(u, 0.4, 0.66), down = part(u, 0.6, 0.95), w = 0.06 * wave(c.body.t, 0.45)
    s.hips(0, 0.02 * h, 0).body(0.06 * v - 0.05 * up, -0.1 * up, 0).chest(mix(-0.18, 0.1, top), mix(-0.4, 0.05, top), 0.1 * (up - top)).head(mix(-0.3, 0.15, top), 0.1 * up)
    armR(s, mix(mix(0.3, 2.95, up), 1.75, top) + w, mix(0.12, 1.05, top) + 0.1 * down, mix(1, 0.92, top)).elbowR(-1, 0, 0.2)
    armL(s, mix(mix(0.2, -0.75, up), 1.3, top) - w, mix(0.45, 1.1, top) + 0.1 * down, 0.9).elbowL(1, -0.4, -0.4)
    s.footL(0.5 * b.wide, mix(mix(0.1, 0.56, up), 0.3, top) * h, mix(mix(0, 0.12, up), mix(0.12, 0.3, v), top) * h).soleL(0.35).kneeL(0.15, 0.6, 1)
    s.footR(-0.4 * b.wide, mix(mix(0.02, 0.06, up), 0.42, top) * (1 - 0.4 * down) * h, mix(mix(-0.05, -0.2, up), -0.36, top) * (1 - 0.5 * down) * h).soleR(mix(1.1, 0.8, down)).kneeR(-0.2, 0, 1).sinks(b, c, part(u, 0.38, 0.72), -1)
  },
  /** The turn over his head, by u: arms thrown up, knees to the chest and hands at the shins while he goes round quickly, then wide open for the ground. */
  flip: (s, b, c, u) => {
    const h = b.hip, k = part(u, 0.08, 0.32) * (1 - part(u, 0.6, 0.86)), o = part(u, 0.5, 0.9), y = b.shoulder + mix(0.92, 0.3, o) * b.handL, x = b.wide + mix(0.22, 0.86, o) * b.handL, z = mix(0.12, 0.05, o) * h, out = 0.3 * h * Math.sin(Math.PI * k)
    s.hips(0, 0.04 * k * h, -0.12 * k * h).body(mix(-0.04, 0.15, k)).chest(mix(-0.12, 0.9, k)).head(mix(-0.2, 1.05, k))
    s.handL(mix(x, 1.05 * b.wide, k), mix(y, 0.84 * h, k), mix(z, 0.36 * h, k) + out).handR(-mix(x, 1.05 * b.wide, k), mix(y, 0.84 * h, k), mix(z, 0.36 * h, k) + out).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3)
    s.footL(0.6 * b.wide, mix(0.02, 0.66, k) * h, mix(mix(-0.02, 0.1, o), 0.06, k) * h).soleL(mix(0.7, 0.85, k)).kneeL(0.25, k, 0.8).footR(-0.6 * b.wide, mix(0.06, 0.62, k) * h, mix(mix(-0.1, -0.04, o), 0.04, k) * h).soleR(0.9).kneeR(-0.25, k, 0.8).sinks(b, c, part(u, 0.66, 0.94), 1)
  },
  /** Straight up like a rocket, by u: both arms over his head and his toes pointed, then wide open. */
  soar: (s, b, c, u) => {
    const h = b.hip, up = part(u, -0.05, 0.21), o = part(u, 0.24, 0.61), w = 0.06 * wave(c.body.t, 0.4); s.hips(0, 0.02 * h, 0).body(-0.06 * up + 0.08 * o).chest(-0.16 * up + 0.14 * o).head(-0.35 * up + 0.4 * o)
    armR(s, mix(mix(0.2, 3.05, up), 1, o) + w, mix(0.3, mix(0.1, 1.1, o), up), 0.97 - 0.18 * o).elbowR(-1, 0, 0.2); armL(s, mix(mix(0.2, 3.0, up), 0.8, o) - w, mix(0.3, mix(0.12, 1.15, o), up), 0.97 - 0.18 * o).elbowL(1, 0, 0.2)
    s.footL(0.3 * b.wide, mix(0.03, 0.2, o) * h, mix(0, 0.14, o) * h).soleL(mix(1.05, 0.3, o)).kneeL(0.2, 0, 1).footR(-0.3 * b.wide, mix(0.05, 0.16, o) * h, mix(-0.06, -0.14, o) * h).soleR(mix(1.1, 0.7, o)).kneeR(-0.2, 0, 1).sinks(b, c, part(u, 0.4, 0.76), -1)
  },
  /** Stretched from his fingers to his toes while he goes over, by u: arms thrown up, drawn in across his chest to turn the quicker, then open for the ground. */
  arrow: (s, b, c, u) => {
    const h = b.hip, up = part(u, -0.05, 0.16), k = part(u, 0.12, 0.3) * (1 - part(u, 0.56, 0.76)), o = part(u, 0.56, 0.86); s.hips(0, 0.02 * h, 0.03 * k * h).body(-0.14 * up + 0.16 * o).chest(-0.24 * up + 0.06 * k + 0.28 * o).head(-0.3 * up + 0.42 * k + 0.35 * o)
    armR(s, mix(mix(0.2, 3, up), 1.1, k), mix(mix(0.3, 0.12, up), -0.42, k), mix(0.96, 0.62, k)).elbowR(-1, -0.2 - 0.5 * k, 0.1); armL(s, mix(mix(0.2, 2.9, up), 1.3, k), mix(mix(0.3, 0.14, up), -0.38, k), mix(0.96, 0.62, k)).elbowL(1, -0.2 - 0.5 * k, 0.1)
    s.footL(0.3 * b.wide, mix(0.02, 0.16, o) * h, mix(-0.05, 0.16, o) * h).soleL(mix(1.1, 0.35, o)).kneeL(0.2, 0, 1).footR(-0.3 * b.wide, mix(0.03, 0.14, o) * h, mix(-0.08, -0.12, o) * h).soleR(mix(1.15, 0.7, o)).kneeR(-0.2, 0, 1).sinks(b, c, part(u, 0.62, 0.92), 1)
  },
  /** Off a slide or a run, further than high, by u: arms from behind him over his head and down ahead, one knee first, then both feet reach for the far side. */
  stride: (s, b, c, u) => {
    const h = b.hip, up = part(u, 0, 0.24), over = part(u, 0.12, 0.52), fold = part(u, 0.5, 0.9), w = 0.05 * wave(c.body.t, 0.4)
    s.hips(0, 0, 0).body(mix(0.16, 0.02, over) + 0.2 * fold, 0, 0).chest(mix(0.12, -0.2, over) + 0.62 * fold, mix(-0.2, 0.05, over), 0).head(mix(0, -0.1, over) + 0.12 * fold)
    armR(s, mix(mix(-1.15, 2.75, over), 1.15, fold) + w, mix(0.3, 0.42, over)).elbowR(-1, -0.3, -0.2); armL(s, mix(mix(-1.3, 2.6, over), 1.3, fold) - w, mix(0.35, 0.5, over)).elbowL(1, -0.3, -0.2)
    s.footL(0.5 * b.wide, mix(mix(0.12, 0.44, up), 0.32, fold) * h, mix(mix(0, 0.24, up), 0.52, fold) * h).soleL(mix(0.2, -0.25, fold)).kneeL(0.1, 0.5, 1)
    s.footR(-0.5 * b.wide, mix(mix(mix(0.02, 0.12, up), 0.3, over), 0.26, fold) * h, mix(mix(mix(-0.2, -0.62, up), -0.72, over), 0.4, fold) * h).soleR(mix(mix(0.9, 1.3, over), -0.1, fold)).kneeR(-0.1, 0.2 * fold, 1)
  },
  /** Round and round like a top: arms wide, one foot under him, the other at its knee. */
  whirl: (s, b, c, u) => {
    // The body is already turning with the stick. Hold back the first quarter turn
    // while the elbows are tucked, then open out and finish both revolutions.
    const h = b.hip, w = 0.12 * wave(c.body.t, 0.45), span = mix(0.58, 0.88, part(u, 0, 0.5))
    s.whole(0, 1.6 * (1 - Math.exp(-9 * u)) * (1 - part(u, 0.27, 1)))
    s.hips(0, 0.02 * h, 0).body(0.03, 0, 0.05).chest(-0.06, -0.3).head(0, -0.35)
    armR(s, 1.35, 1.32 + w, span).elbowR(-0.2, -1, -0.3); armL(s, 1.35, 1.32 - w, span).elbowL(0.2, -1, -0.3)
    s.footL(0.1 * b.wide, 0.05 * h, 0).soleL(0.55).footR(-0.75 * b.wide, 0.4 * h, -0.02 * h).soleR(0.7).kneeR(-1, 0.1, 0.7)
  },
  /** The same as a leap, by u: he winds himself up over his head, and opens on the way down. */
  twirl: (s, b, c, u) => {
    const h = b.hip, up = part(u, 0, 0.3) * (1 - part(u, 0.5, 0.78)), w = 0.1 * wave(c.body.t, 0.3); s.hips(0, 0.02 * h, 0).body(-0.03).chest(-0.1).head(-0.18 * up)
    const span = mix(0.88, 0.96, up), x = 0.36 + 0.55 * up, y = -0.95 * (1 - up), z = -0.4 + 0.53 * up
    armR(s, mix(1.45, 3, up), mix(1.3 + w, 0.14, up), span).elbowR(-x, y, z)
    armL(s, mix(1.45, 3, up), mix(1.3 - w, 0.14, up), span).elbowL(x, y, z)
    s.footL(0.15 * b.wide, 0.03 * h, 0.02 * h).soleL(1.05).footR(mix(-0.6, 0.1, up) * b.wide, mix(0.3, 0.1, up) * h, mix(-0.12, -0.05, up) * h).soleR(1.05).kneeR(mix(-0.7, -0.1, up), 0.1, 1).sinks(b, c, part(u, 0.74, 0.98), 1)
  },
  /** Down on somebody's head: both feet reach for it, his arms go back, and he looks where he treads. Springs bend his knees. */
  treads: (s, b, c) => {
    const h = b.hip, k = c.landing ? 1 - part(c.landing.t, 0, 0.05) : 1; s.hips(0, -0.05 * k * h, -0.04 * h).body(0.12 + 0.08 * k).chest(0.16 + 0.12 * k).head(0.42)
    armR(s, -0.7 - 0.25 * k, 0.62 + 0.1 * k, 0.82).elbowR(-0.7, -0.6, -0.8); armL(s, -0.5 - 0.35 * k, 0.72, 0.82).elbowL(0.7, -0.6, -0.8)
    s.footL(0.5 * b.wide, 0, 0.04 * h).soleL(0.1).kneeL(0.3, 0.1, 1).footR(-0.5 * b.wide, 0, 0).soleR(0.1).kneeR(-0.3, 0.1, 1)
  },
  /** The same leap with everything thrown out like a star, by u, and drawn in again for the ground. */
  star: (s, b, c, u) => {
    const h = b.hip, up = part(u, -0.05, 0.2), out = part(u, 0.1, 0.34) * (1 - part(u, 0.52, 0.8)), w = 0.05 * wave(c.body.t, 0.36); s.hips(0, 0.02 * h, 0).body(-0.08 * out).chest(-0.22 * out + 0.1 * (1 - out)).head(-0.25 * out + 0.12 * (1 - out))
    armR(s, mix(-0.5, 2.7, up), mix(0.35, 0.95, out) + w, 0.94).elbowR(-1, -0.2, 0.1); armL(s, mix(-0.5, 2.7, up), mix(0.35, 0.95, out) - w, 0.94).elbowL(1, -0.2, 0.1)
    s.footL(mix(0.5, 3.1, out) * b.wide, mix(0.22, 0.16, out) * h, mix(0.1, 0.02, out) * h).soleL(mix(0.3, 0.6, out), 0.5 * out).kneeL(0.2 + 0.6 * out, 0.2, 1).footR(-mix(0.5, 3.1, out) * b.wide, mix(0.12, 0.16, out) * h, mix(-0.12, 0.02, out) * h).soleR(0.6, -0.5 * out).kneeR(-0.2 - 0.6 * out, 0.2, 1).sinks(b, c, part(u, 0.55, 0.85), -1)
  },
  /** Off somebody's head, by u: his knees give way on it, then he is thrown up. */
  tread: (s, b, c, u) => leap(s, b, c, u, 1 - part(u, 0.02, 0.225)),
  /** Draw the hands in to turn, then open the tuck before the downward kick. */
  pound: (s, b, c, u, tall) => {
    if (c.body.beat === 'turn') {
      const h = b.hip, pull = part(u, 0.03, 0.46), release = part(u, 0.56, 1)
      STANCES.tuck(s, b, c, u, tall)
      const y = (1.15 - 0.21 * pull + 0.03 * release) * h, z = (0.17 + 0.09 * pull + 0.1 * release) * h, x = (0.91 + 0.18 * release) * b.wide
      s.handL(x, y, z).handR(-x, y, z).elbowL(1, -0.46, -0.5).elbowR(-1, -0.46, -0.5)
      if (release) {
        s.footL(0.6 * b.wide, mix(0.66, 0.34, release) * h, mix(0.06, 0.26, release) * h).soleL(mix(0.8, 0.2, release)).kneeL(0.25, 1, 0.8)
        s.footR(-0.6 * b.wide, mix(0.62, 0.24, release) * h, mix(0.04, 0.14, release) * h).soleR(mix(0.9, 0.1, release)).kneeR(-0.25, 1, 0.8)
      }
      return
    }
    const w = 0.05 * wave(c.body.t, 0.17)
    s.body(0.08).chest(0.3, 0.12).head(0.6); s.armL(0.5, 0.75 + w, -0.45).armR(-0.5, 0.75 - w, -0.45).elbowL(1, 0, -0.6).elbowR(-1, 0, -0.6); s.footL(0.55 * b.wide, 0.36 * b.hip, 0.3 * b.hip).soleL(0.25).footR(-0.45 * b.wide, -0.02 * b.hip, 0.02 * b.hip).soleR(0.1)
  },
  /** Stretched out, head up and hands ahead: over the path of his flight, so that he comes down on his belly as he flew. */
  dive: (s, b, c) => {
    // A long fall opens him: arms and legs wide on the air, until the ground is near.
    const h = b.hip, z = b.shoulder - h, w = 0.03 * wave(c.body.t, 0.4) * h, k = part(c.body.t, 0.55, 1) * (c.landing ? part(c.landing.t, 0.12, 0.4) : 1), v = 0.05 * wave(c.body.t, 0.55) * k; s.body(1.42 - 0.12 * k).chest(1.12 - 0.12 * k).head(0.45)
    s.handL(mix(0.85 * b.wide, b.wide + 0.78 * b.handL, k), (1.03 + 0.14 * k + v) * h, z + mix(0.93, 0.32, k) * b.handL).handR(-mix(0.85 * b.wide, b.wide + 0.78 * b.handR, k), (1.03 + 0.14 * k - v) * h, z + mix(0.93, 0.32, k) * b.handR).elbowL(1, 0.2 - 0.6 * k, 0).elbowR(-1, 0.2 - 0.6 * k, 0)
    s.footL(mix(0.5, 1.6, k) * b.wide, (0.94 + 0.3 * k) * h + w, mix(-1.04, -0.78, k) * b.footL).soleL(2.75, 0.1).kneeL(0.3, -1, 0).footR(-mix(0.5, 1.5, k) * b.wide, (1.03 + 0.24 * k) * h - w, mix(-1.01, -0.76, k) * b.footR).soleR(2.85, -0.1).kneeR(-0.3, -1, 0)
  },
  // ---- on his belly ----
  /** Flat on the ground, both hands ahead: a dive ends in it. */
  belly: (s, b) => { const z = b.shoulder - b.hip; s.hips(0, 0.13 * b.hip - b.hip, 0).body(1.6).chest(1.3).head(0.65); s.handL(1.25 * b.wide, 0.04 * b.hip, z + 0.88 * b.handL).handR(-1.25 * b.wide, 0.04 * b.hip, z + 0.88 * b.handR).elbowL(1, 0.35, 0).elbowR(-1, 0.35, 0); s.footL(0.95 * b.wide, 0.1 * b.hip, -0.97 * b.footL).soleL(2.5, 0.15).kneeL(1, -0.2, 0).footR(-0.95 * b.wide, 0.16 * b.hip, -0.95 * b.footR).soleR(2.6, -0.15).kneeR(-1, -0.2, 0) },
  // ---- thrown, floored, up again ----
  /** A hard blow: his chest goes first, his arms fly up and go round until his feet have caught him. */
  stagger: (s, b, c) => {
    const t = c.body.t, e = Math.exp(-6 * t), back = c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw) < 0, w = 11 * t, x = Math.cos(w), y = Math.sin(w), k = 0.45 + 0.5 * e
    if (back) s.chest(-0.5 * e - 0.12, 0.25 * y * e).head(0.3 * e + 0.12); else s.chest(0.45 + 0.45 * e, 0.25 * y * e).head(-0.1 - 0.2 * e)
    const z = back ? 0.3 : 0.45; s.armL(0.62, 0.1 + 0.75 * k * y, z + 0.6 * k * x).armR(-0.62, 0.1 + 0.75 * k * x, z - 0.6 * k * y).elbowL(1, -0.5, -0.4).elbowR(-1, -0.5, -0.4)
  },
  /** Something has caught his toes: he bends over ahead of his feet, and his arms reach for what is not there. */
  stumble: (s, _b, c) => {
    const t = c.body.t, k = smooth(t / 0.13) * (1 - smooth((t - 0.22) / 0.26)), w = Math.sin(13 * t)
    s.chest(0.25 + 0.94 * k, 0.16 * w * k).head(0.1 - 0.1 * k)
    s.armL(0.5, -0.25 + (0.26 + 0.36 * w) * k, 0.35 + 0.48 * k).armR(-0.5, -0.25 + (0.26 - 0.36 * w) * k, 0.35 + 0.48 * k)
      .elbowL(1, -0.6, -0.4).elbowR(-1, -0.6, -0.4)
  },
  /** Thrown backwards: doubled up over the blow at first, flat on his back at the end. */
  knocked: (s, b, c) => { s.film(KNOCKED, b, c, flown(c)) },
  pitched: (s, b, c) => { s.film(PITCHED, b, c, flown(c)) },
  /** High up everything that he has flies apart; he turns over meanwhile by formula. */
  flung: (s, b, c) => { s.film(FLUNG, b, c, flown(c)) },
  /** On his back: arms slap the ground, his legs swing up once more and come down. */
  floored: (s, b, c) => { const t = c.body.t, up = Math.exp(-7 * t) * Math.abs(Math.cos(9 * t)); onBack(s, b, c, 0, 0); s.footL(0.75 * b.wide, 0.55 * up * b.footL, 0.93 * b.footL * (1 - 0.35 * up)).footR((-0.8 - 0.25 * wave(t, 1.3)) * b.wide, 0.7 * up * b.footL, (0.66 + 0.2 * up) * b.footL).chest(-1.5 + 0.06 * wave(t, 0.9)).head(-1.3 + 0.35 * up + 0.12 * wave(t, 0.7), 0.45 * wave(t, 0.8)) },
  face_down: (s, b, c) => { const t = c.body.t, up = Math.exp(-7 * t) * Math.abs(Math.cos(9 * t)); onFace(s, b, c, 0, 0); s.footL(0.95 * b.wide, 0.1 * b.hip + 0.45 * up * b.footL, -0.95 * b.footL * (1 - 0.3 * up)).footR(-0.95 * b.wide, 0.12 * b.hip + 0.6 * up * b.footL, -0.92 * b.footL * (1 - 0.35 * up)) },
  push_up: (s, b, c) => { s.film(PUSHED, b, c, c.body.t / c.body.seconds) },
  /** Knees to his face, hands beside his ears: then he throws his legs ahead and lands on them. */
  spring_load: (s, b, c) => curled(s, b, c, 0, 0),
  kip_up: (s, b, c) => { s.film(KIP, b, c, flown(c)) },
  /** Round and round over the ground, as long as he is. */
  log_roll: (s, b, _c, u) => {
    const x = u * (2 - u), h = 0.13 * b.hip, T = b.shoulder - b.hip; s.hips(0, h - b.hip, 0).body(-1.55).chest(-1.55).head(-1.35); s.handL(0.3 * b.wide, 1.6 * h, -0.55 * T).handR(-0.3 * b.wide, 1.6 * h, -0.6 * T).elbowL(1, 0.2, 0.3).elbowR(-1, 0.2, 0.3)
    s.footL(0.45 * b.wide, 0.02 * b.hip, 0.96 * b.footL).soleL(-1).kneeL(0.1, 1, 0).footR(-0.45 * b.wide, 0.05 * b.hip, 0.94 * b.footR).soleR(-1).kneeR(-0.1, 1, 0).whole(0, 0, TAU * x, h)
  },
  /** Flat against a wall like a fly on a window, then he comes off it. */
  bonk: (s, b, c) => { s.film(BONKED, b, c, c.body.t / 0.55) },
  slumped: (s, b, c) => { s.film(SLUMPED, b, c, c.body.t / 0.6) },
  /** On his seat, legs stretched out: his head goes round, and so do the stars. */
  dazed: (s, b, c) => {
    const t = c.body.t, up = Math.exp(-8 * t) * Math.abs(Math.cos(10 * t)), w = 7.5 * t, k = smooth(4 * t) * (1 - 0.7 * smooth(2.5 * t - 1.2)), x = k * Math.cos(w), y = k * Math.sin(w); sits(s, b, c, 0, 0)
    s.body(-0.3 + 0.06 * x, 0, 0.08 * y).chest(-0.1 + 0.14 * x, 0, 0.18 * y).head(0.2 + 0.42 * x, 0.25 * y, 0.5 * y); s.footL(0.95 * b.wide, 0.35 * up * b.footL, 0.9 * b.footL).footR(-1.05 * b.wide, 0.45 * up * b.footL, 0.7 * b.footL)
  },
  // ---- ice, steep hills, hot ground, frights ----
  /** On ice: feet apart along the way it takes him, all the rest a matter of balance. While he wants to go elsewhere his feet scrape for a hold. */
  slip: (s, b, c) => {
    const { x, z } = c.vel, v = Math.sqrt(x * x + z * z) || 1, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), f = (x * sin + z * cos) / v, l = (x * cos - z * sin) / v, t = c.body.t, k = 0.4 + 0.6 * Math.min(1, v / 5), p = Math.sin(8.5 * t), q = Math.cos(8.5 * t), run = c.asked > 0.5 ? 0.13 * b.hip : 0, a = Math.sin(c.phase * TAU), up = 0.05 * b.hip * (run ? 1 : 0)
    s.hips(0.05 * p * b.hip, (-0.17 - 0.03 * q) * b.hip, -0.04 * b.hip).body(-0.14 * f + 0.1 * q * k, 0, 0.18 * l + 0.12 * p * k).chest(0.24 - 0.22 * f - 0.1 * q * k, 0.3 * q * k, 0.24 * l - 0.32 * p * k).head(0.1, 0, -0.1 * p * k)
    s.armL(0.72, 0.2 + 0.7 * p * k, 0.15 + 0.6 * q * k).armR(-0.72, 0.2 - 0.7 * p * k, 0.15 - 0.6 * q * k).elbowL(0.2, -1, -0.4).elbowR(-0.2, -1, -0.4)
    s.footL(1.3 * b.wide + 0.2 * b.hip * Math.abs(l), up * Math.max(0, -a), 0.2 * b.hip * Math.abs(f) + run * a).soleL(0, 0.35).footR(-1.3 * b.wide - 0.2 * b.hip * Math.abs(l), up * Math.max(0, a), -0.16 * b.hip * Math.abs(f) - run * a).soleR(0, -0.35)
  },
  whoops: (s, b, c) => { s.film(WHOOPS, b, c, flown(c)) },
  /** On his seat down a hill, leaning into the turns; the faster, the higher his arms. */
  hill_slide: (s, b, c) => {
    const v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), t = c.body.t
    const q = Math.max(-0.4, Math.min(0.4, 0.14 * c.turn)), joy = smooth((v - 9) / 3), up = Math.atan(c.floor.grade)
    const jolt = 0.009 * b.hip * Math.min(1, v / 8) * (Math.sin(31 * t) + Math.sin(19 * t)), w = 0.1 * wave(t, 0.5)
    // The heels have to come round before he can sit. The seat itself
    // takes the weight, including whatever he wears around the hips.
    const y = (0.027 + 0.55 * (1 - smooth((t - 0.008) / 0.208))) * b.hip + jolt
    // As the hill levels out, bring the shoulders and hands over the knees.
    const leave = smooth((t - 0.18) / 0.19) * smooth((c.floor.grade + 0.74) / 0.61) *
      smooth((v - 1.9) / 4.4) * (b.hip < 0.55 * b.shoulder ? 0.55 : 1)
    s.hips(0, y - b.hip, -0.06 * b.hip).body(-0.38 + 0.48 * leave + 0.45 * up, 0, -0.6 * q)
      .chest(-0.18 + 0.67 * leave + 0.75 * up + 0.05 * w, 0.4 * q, -0.9 * q)
      .head(0.2 - 0.1 * leave + 0.85 * up, 0.6 * q, -0.4 * q)
    const back = b.shoulder - b.hip, x = 2.5 * b.wide + 0.25 * b.handL * joy
    const hand = (rise: number) => y + (back + rise * b.handL) * joy - 0.33 * leave * back + (1 - joy) * 0.05 * b.hip
    const z = (-0.3 * (1 - 0.6 * joy) + 0.33 * leave) * b.hip
    s.handL(x, hand(0.75 + w) + 0.3 * Math.max(0, -q) * b.hip, z).elbowL(1, 0, -0.6)
    s.handR(-x, hand(0.75 - w) + 0.3 * Math.max(0, q) * b.hip, z).elbowR(-1, 0, -0.6)
    s.footL(0.9 * b.wide, 0.05 * b.hip - jolt, 0.83 * b.footL).soleL(-0.5, 0.1).kneeL(0.25, 1, 0.2)
    s.footR(-0.95 * b.wide, 0.02 * b.hip + jolt, 0.68 * b.footR).soleR(-0.3, -0.1).kneeR(-0.25, 1, 0.2)
  },
  /** Hot, hot, hot: elbows out, hands that shake. On the spot he hops from one foot to the other. */
  hot_foot: (s, b, c) => { const t = c.body.t, w = Math.sin(23 * t), a = c.going ? Math.sin(c.phase * TAU) : hops(s, b, t); s.chest(0.2, 0.2 * a, 0.08 * a).head(0.3, -0.2 * a); s.armL(0.62, 0.02 + 0.3 * Math.max(0, a) + 0.08 * w, 0.48).armR(-0.62, 0.02 + 0.3 * Math.max(0, -a) - 0.08 * w, 0.48).elbowL(1, -0.3, -0.5).elbowR(-1, -0.3, -0.5) },
  /** On fire: his arms beat about over his head. */
  ablaze: (s, b, c) => { const t = c.body.t, p = Math.sin(15 * t), q = Math.cos(12.5 * t), a = c.going ? Math.sin(c.phase * TAU) : hops(s, b, t); s.chest(0.12 + 0.1 * q, 0.35 * a, 0.12 * p).head(-0.15 + 0.15 * p, 0.3 * q); s.armL(0.34 + 0.3 * p, 0.78, 0.38 * q).armR(-0.34 + 0.3 * q, 0.78, -0.38 * p).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3) },
  startle: (s, b, c) => { s.film(STARTLED, b, c, c.body.t / c.body.seconds) },
  /** Over his right shoulder, while the legs go on. */
  look_back: (s, _b, c, u) => { const j = c.job, k = j?.beat === 'turn' ? smooth(u) : j?.beat === 'back' ? 1 - smooth(u) : 1; s.share(k).chest(0.12, -0.7).head(0.06, -1.7) },
  /** Palms on the wall that he has run into: his elbows give and his chest goes on towards it, then they push him off. */
  rebuffed: (s, b, c, u) => {
    const h = b.hip, back = c.body.beat === 'back', give = back ? 1 - smooth(u / 0.5) : smooth(0.35 + u), off = back ? smooth(u / 0.6) * (1 - smooth((u - 0.7) / 0.3)) : 0
    s.hips(0, (-0.12 * give - 0.04 * off) * h, (-0.12 - 0.05 * give) * h).body(0.12 * give - 0.06 * off).chest(0.2 * give - 0.16 * off).head(-0.3 * give + 0.1 * off, 0.5 * give)
    s.footL(0.7 * b.wide, 0, 0.02 * h).soleL(0).kneeL(0.25, 0, 1).footR(-0.75 * b.wide, (0.05 + 0.05 * off) * h, (-0.62 + 0.3 * off) * h).soleR(0.75 - 0.5 * off).kneeR(-0.2, 0, 1)
  },
  /** Up to his hips in water: elbows out, hands over it. */
  wade: (s, _b, c) => { const a = Math.sin(c.phase * TAU), k = c.going ? 1 : 0.2; s.chest(0.12, 0.3 * a * k, 0.1 * a * k).head(0.08, -0.15 * a * k); s.armL(0.68, -0.32 + 0.1 * a * k, 0.4 - 0.25 * a * k).armR(-0.68, -0.32 - 0.1 * a * k, 0.4 + 0.25 * a * k).elbowL(0.5, -1, -0.5).elbowR(-0.5, -1, -0.5) },
  /** A forearm before his eyes against the wind. */
  shield: (s, _b, c) => { const w = 0.05 * wave(c.tick / 60, 0.31); s.head(0.42).armR(0.18, 0.38 + w, 0.42).elbowR(-1, -0.35, 0.3) },
  // ---- in the water: there his place is that of his hips, and not of his feet ----
  /** From the water to a bank. Keep the shoulders behind the hands through the press,
   * swing one knee out past the elbow, then step over that foot onto the ledge. */
  out_of_water: (s, b, c) => {
    const h = b.hip, t = c.body.t, top = c.landing ? c.landing.y - c.pos.y : 0
    const lift = part(t, 0.1, 0.38), swing = part(t, 0.17, 0.38), over = part(t, 0.28, 0.47), stand = part(t, 0.39, 0.58), reach = part(t, 0, 0.16), letGo = part(t, 0.245, 0.53)
    const y = top + (-0.63 + 1.09 * lift + 0.52 * stand) * h, z = (-0.135 + 0.18 * over) * h
    s.hips(0.055 * h * (swing - stand), y - h, z).body(0.48 - 0.2 * reach + 0.74 * swing - 0.92 * stand, -0.17 * (swing - stand))
      .chest(0.46 - 0.16 * reach + 0.65 * swing - 0.82 * stand, -0.08 * (lift - stand), 0.1 * (swing - stand)).head(0.04 + 0.3 * over - 0.29 * stand)
    const hands = top + (0.05 + 0.89 * letGo) * h
    s.handL(1.44 * b.wide, hands, (0.38 + 0.06 * letGo) * h).elbowL(0.9, -0.1, -1)
      .handR(-1.44 * b.wide, hands, (0.38 - 0.56 * letGo) * h).elbowR(-0.9, -0.1, -1)
    const tuck = part(t, 0.13, 0.37), through = part(t, 0.295, 0.42), follow = part(t, 0.2, 0.42)
    s.footR(-(0.65 + 0.67 * (tuck - stand)) * b.wide, top + (-1.13 + 1.24 * tuck - 0.1 * over) * h, (-0.64 + 0.39 * tuck + 0.56 * through - 0.17 * stand) * h)
      .soleR(1.74 - 1.96 * tuck + 0.22 * over).kneeR(-0.45, 0.85, 1)
    s.footL(0.68 * b.wide, top + (-1.15 + 1.39 * follow - 0.16 * stand) * h, (-0.69 + 0.22 * follow + 0.34 * stand) * h)
      .soleL(1.64 - 0.88 * follow - 0.32 * stand).kneeL(0.25, 0.3, 1)
  },
  /** Short strokes as a jetty comes within reach, legs kicking below him. */
  brace_water: (s, b, c) => {
    const h = b.hip, w = wave(c.body.t, 0.91), d = c.water?.room ?? 9, z = Math.min(0.52 * h, Math.max(0.12 * h, d - 0.245 * h)), bobs = 0.035 * wave(c.body.t, 0.85)
    s.hips(0, (-0.99 + bobs) * h, -0.11 * h).body(0.51 + 0.05 * w).chest(0.42 + 0.03 * w, 0.14 * w).head(-0.24)
    s.handL(1.42 * b.wide, (0.68 + 0.08 * w) * h, z).handR(-1.42 * b.wide, (0.68 - 0.08 * w) * h, z)
      .palmL(0, 0.18, 1).palmR(0, 0.18, 1).elbowL(1, -0.84, -0.72).elbowR(-1, -0.84, -0.72)
    s.footL(0.54 * b.wide, (-0.72 + 0.12 * w) * h, (-0.57 + 0.18 * w) * h).soleL(1.41 - 0.25 * w).kneeL(0.42, 0.18, 1)
      .footR(-0.54 * b.wide, (-0.72 - 0.12 * w) * h, (-0.57 - 0.18 * w) * h).soleR(1.41 + 0.25 * w).kneeR(-0.42, 0.18, 1)
  },
  /** Breaking the surface. The swimming root is near his waist. Bring his feet under it as the first arm clears the water. */
  surface: (s, b, c, u) => {
    u = Math.min(u, c.body.t / 0.5)
    const h = b.hip, up = part(u, 0, 0.35), crest = part(u, 0.22, 0.66), down = part(u, 0.6, 1)
    const y = -0.52 * (1 - up), high = c.body.name === 'breach' ? 1 : 0
    s.hips(0, y * h, 0).body(-0.03 + 0.11 * crest, 0.1 * (crest - down)).chest(-0.16 + 0.25 * crest, 0.24 * (1 - crest)).head(-0.32 + 0.51 * crest)
    armL(s, 0.26 + 0.65 * up + 0.34 * crest + 0.58 * down, 0.65 + 0.47 * up - 0.19 * down, 0.89).elbowL(0.64, -0.94, -0.51)
    armR(s, 1.25 + 1.02 * up + 0.49 * high * up - 0.93 * crest + 0.37 * down, 0.38 + 0.61 * crest, 0.8 + 0.15 * up).elbowR(-0.7, -0.7, -0.66)
    s.footL(0.53 * b.wide, (y + 0.08 + 0.34 * up - 0.26 * down) * h, (0.04 + 0.18 * up - 0.1 * down) * h).soleL(0.85 - 0.56 * up + 0.38 * down).kneeL(0.16, 0.32, 1)
    s.footR(-0.48 * b.wide, (y + 0.04 + 0.21 * crest - 0.14 * down) * h, (-0.16 - 0.15 * up + 0.23 * down) * h).soleR(1.12 - 0.28 * crest).kneeR(-0.16, 0.08, 1)
  },
  /** As the water gets shallow he draws a foot under himself and finds the bottom: crouched where he glides along it, on long legs where his chest is still out of the water. */
  ashore: (s, b, c) => {
    const h = b.hip, base = within((c.water?.bed ?? c.pos.y) - c.pos.y, -h, 0), y = Math.max(base + 0.73 * h, -0.08 * h), folds = Math.min(1, (0.94 - (y - base) / h) / 0.21), w = wave(c.phase, 1)
    s.hips(0, y - h, -0.055 * h).body(0.34).chest(0.29, 0.1 * w).head(0.12, -0.08 * w)
    s.armL(0.68, -0.3 + 0.14 * w, 0.38 - 0.2 * w).armR(-0.68, -0.3 - 0.14 * w, 0.38 + 0.2 * w).elbowL(1, -0.5, -0.5).elbowR(-1, -0.5, -0.5)
    s.footL(0.63 * b.wide, base + (0.09 + 0.26 * folds + 0.06 * w) * h, (0.1 - 0.06 * folds + 0.09 * w) * h).soleL(0.24).kneeL(0.3, 0.2, 1)
    s.footR(-0.6 * b.wide, base + (0.09 + 0.04 * folds - 0.06 * w) * h, (-0.36 + 0.05 * folds - 0.1 * w) * h).soleR(0.67).kneeR(-0.3, 0.2, 1)
  },
  /** Over the strokes of a recording: he leans into the turns, and where the water lifts him he goes along it. At a crawl his chest is up and his legs lie under the surface, long, and beat three times for each arm. Whoever only treads water has it up to his collar, and bobs. */
  swim: (s, b, c) => {
    const v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), h = b.hip, rise = -0.8 * Math.atan2(c.vel.y, 2.4) * smooth(v / 1.5), crawls = c.asked >= 2
    s.whole(rise - (crawls ? 0.09 : 0), 0, -0.1 * within(c.turn, -3, 3), 0, 0, (crawls ? -0.06 : c.asked < 0.2 ? (0.025 * wave(c.tick / 60, 2.7) - 0.15) * smooth(1.2 - v) : 0) * h); if (!crawls) return; const a = Math.sin(3 * TAU * c.phase)
    s.footL(0.55 * b.wide, (-0.05 + 0.12 * a) * h, -0.98 * b.footL).soleL(2.55 - 0.3 * a, 0.08).kneeL(0.15, -1, 0).footR(-0.55 * b.wide, (-0.05 - 0.12 * a) * h, -0.98 * b.footR).soleR(2.55 + 0.3 * a, -0.08).kneeR(-0.15, -1, 0)
  },
  /** Nose first the way he goes. Who only drifts hangs upright. */
  under: (s, b, c) => {
    const v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), rests = c.asked < 0.2 && v * v < 0.5 && Math.abs(c.vel.y) < 1
    if (rests) s.whole(0.15, 0, 0.05 * wave(c.tick / 60, 3.1), 0, 0, -1.05 * b.hip)
    // Strokes take time to carry him. Pitch and bank follow his actual speed in the water.
    else s.whole(Math.atan2(-c.vel.y, Math.max(1.9, v)), 0, -0.14 * Math.min(1, v / 2.5) * within(c.turn, -3, 3))
  },
  /** Stretched out behind his hands, along the way he goes. */
  dive_in: (s, b, c) => {
    const T = b.shoulder - b.hip, v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), w = 0.05 * wave(c.body.t, 0.45) * b.hip; s.hips(0, -b.hip, 0).body(1.52).chest(1.5).head(1.25); s.handL(0.35 * b.wide, 0.05 * b.hip, T + 0.96 * b.handL).handR(-0.35 * b.wide, 0.07 * b.hip, T + 0.94 * b.handR).elbowL(1, 0.3, 0).elbowR(-1, 0.3, 0)
    s.footL(0.4 * b.wide, w - 0.08 * b.hip, -0.995 * b.footL).soleL(2.9, 0.05).kneeL(0.2, -1, 0).footR(-0.4 * b.wide, -w - 0.08 * b.hip, -0.995 * b.footR).soleR(2.9, -0.05).kneeR(-0.2, -1, 0).whole(Math.atan2(-c.vel.y, Math.max(0.5, v)))
  },
  /** Straight down with his arms up, wrapped in bubbles; and as he comes up again they press the water down beside him, and his legs beat. */
  plunge_in: (s, b, c) => {
    const t = c.body.t, h = b.hip, k = smooth(t / 0.3), r = smooth((c.vel.y + 0.6) / 2.2), w = 0.12 * wave(t, 0.7) * k, up = 0.88 - 0.25 * k + w, x = 0.4 + 0.42 * k, beat = 0.2 * r * Math.sin(13 * t), on = 0.6 * k * r * Math.min(1, c.asked / 2)
    s.hips(0, -h, 0).body(0.05 + 0.1 * k + on).chest(0.02 + 0.12 * k + 0.1 * r + on).head(-0.05 - 0.15 * k - 0.15 * r); s.armL(x - 0.12 * r, up - 1.25 * r, 0.05 + 0.2 * r).armR(-x + 0.12 * r, up - 0.24 * k - 1.2 * r, 0.05 + 0.2 * r).elbowL(1, 0, -0.3 - 0.5 * r).elbowR(-1, 0, -0.3 - 0.5 * r)
    s.footL(0.55 * b.wide, (-0.98 + 0.16 * k) * h, (0.03 + 0.17 * k * (1 - r) + beat) * h).soleL(0.9).kneeL(0.2, 0.2, 1).footR(-0.55 * b.wide, (-0.96 + 0.05 * r) * h, (-0.12 * k * (1 - r) - beat) * h).soleR(1).kneeR(-0.2, 0.2, 1)
  },
  /** As flat as a board, arms and legs spread; then he drifts, limp. Whoever was thrown backwards does it on his back, legs up, and sits up in it. */
  belly_flop: (s, b, c) => {
    const T = b.shoulder - b.hip, k = smooth((c.body.t - 0.12) / 0.4), w = 0.03 * wave(c.body.t, 1.1) * b.hip
    if (c.body.side) {
      const up = Math.exp(-6 * c.body.t); s.hips(0, (-0.02 - 0.08 * k) * b.hip - b.hip, 0).body(-1.5 + 0.55 * k).chest(-1.42 + 0.6 * k).head(-1.15 + 0.75 * k); s.handL(b.wide + 0.72 * b.handL, (0.06 - 0.1 * k) * b.hip + w, -T * (0.95 - 0.45 * k)).handR(-b.wide - 0.7 * b.handR, (0.05 - 0.12 * k) * b.hip - w, -T * (0.9 - 0.45 * k)).elbowL(0.5, -0.6, -0.5).elbowR(-0.5, -0.6, -0.5)
      s.footL(1.1 * b.wide, (0.1 + 0.4 * up - 0.45 * k) * b.hip, (0.92 - 0.12 * k) * b.footL).soleL(-0.9, 0.2).kneeL(0.3, 1, 0.1).footR(-1.2 * b.wide, (0.06 + 0.5 * up - 0.6 * k) * b.hip, (0.8 - 0.14 * k) * b.footR).soleR(-0.7, -0.15).kneeR(-0.2, 1, 0.3); return
    }
     s.hips(0, (0.02 - 0.05 * k) * b.hip - b.hip, 0).body(1.55 - 0.05 * k).chest(1.4 + 0.15 * k).head(1 + 0.5 * k); s.handL(b.wide + (0.8 - 0.25 * k) * b.handL, (0.05 - 0.2 * k) * b.hip, T * (1.1 - 0.1 * k) + w).handR(-b.wide - (0.8 - 0.3 * k) * b.handR, (0.05 - 0.22 * k) * b.hip, T * (1.15 - 0.1 * k) - w).elbowL(0.3, 1, -0.4).elbowR(-0.3, 1, -0.4)
    s.footL(2.4 * b.wide, (0.1 - 0.35 * k) * b.hip, -0.9 * b.footL).soleL(2.6, 0.25).kneeL(0.6, -1, 0).footR(-2.4 * b.wide, (0.06 - 0.3 * k) * b.hip, -0.92 * b.footR).soleR(2.6, -0.25).kneeR(-0.6, -1, 0)
  },
  /** Arms down from over his head to his sides, legs like scissors: up he goes. */
  kick_up: (s, b, c) => {
    const k = smooth(c.body.t / 0.34), y = -1.05 * b.hip, a = 0.15 + 2.7 * k, w = Math.sin(16 * c.body.t); s.hips(0, y, 0).body(0.12 - 0.1 * k).chest(0.1 - 0.15 * k).head(-0.35); s.armL(0.22 + 0.7 * Math.sin(a), 0.93 * Math.cos(a), 0.12).armR(-0.22 - 0.7 * Math.sin(a), 0.93 * Math.cos(a), 0.12).elbowL(1, -0.4, -0.4).elbowR(-1, -0.4, -0.4)
    s.footL(0.5 * b.wide, y + 0.05 * b.hip, 0.26 * w * b.hip).soleL(1.1).kneeL(0.1, 0, 1).footR(-0.5 * b.wide, y + 0.05 * b.hip, -0.26 * w * b.hip).soleR(1.1).kneeR(-0.1, 0, 1)
  },
  /** Up from there without haste, by the time it takes: his hands lift his chest, a foot comes under him, and he straightens on it. */
  belly_up: (s, b, c) => {
    const h = b.hip, x = Math.min(1, c.body.t / c.body.seconds), i = part(x, 0, 0.4), j = part(x, 0.34, 0.74), k = part(x, 0.68, 1), of = (a: number, b: number, c: number, d: number) => mix(mix(mix(a, b, i), c, j), d, k), z = b.shoulder - h
    s.hips(0, of(-0.87, -0.52, -0.24, -0.03) * h, of(0, -0.04, 0.04, 0) * h).body(of(1.6, 0.95, 0.5, 0.06)).chest(of(1.3, 0.7, 0.55, 0.08)).head(of(0.65, 0.1, 0.05, 0))
    s.handL(of(1.3, 1.35, 1.45, 1.35) * b.wide, of(0.04, 0.04, 0.36, 0.84) * h, mix(mix(z + 0.7 * b.handL, z, i), 0.1 * h, Math.max(j, k))).elbowL(1, 0.2, -0.6)
    s.handR(-of(1.3, 1.35, 1.15, 1.35) * b.wide, of(0.04, 0.04, 0.5, 0.84) * h, mix(mix(z + 0.7 * b.handR, z, i), mix(0.3, 0.05, k) * h, Math.max(j, k))).elbowR(-1, 0.2, -0.6)
    s.footR(-of(0.95, 0.6, 0.6, 0.6) * b.wide, of(0.14, 0.03, 0, 0) * h + 0.1 * h * Math.sin(Math.PI * i), mix(-0.9 * b.footR, 0.16 * h, i)).soleR(of(2.5, 0.1, 0, 0)).kneeR(-0.5, 0.2, 1)
    s.footL(of(0.95, 0.7, 0.6, 0.6) * b.wide, of(0.1, 0.13, 0.12, 0) * h + 0.05 * h * Math.sin(Math.PI * k), mix(mix(-0.97, -0.78, i) * b.footL, -0.02 * h, k)).soleL(of(2.5, 1.25, 1.0, 0.05)).kneeL(0.3, -0.3 + k, 1)
  },
  /** A dive or breakfall has already brought him down to his hands. */
  tumble: (s, b, c, u) => {
    const { beat, name } = c.body
    let t = 1
    if (beat === 'over') t = name === 'roll_on' ? mix(0.145, 1, u * (0.66 + 0.34 * u)) : mix(name === 'roll_off' ? 0.115 : 0, 0.57, u)
    else if (beat === 'foot') t = mix(0.57, 1, u)
    s.film(name === 'roll' || name === 'land_roll' ? BRACED : ROLL, b, c, t)
    s.palmWeight = 1 - part(t, 0.21, 0.41)
  },
  /** For moves that supply their own turn, simply fold into a ball and open out onto one foot. */
  ball: (s, b, c) => {
    const h = b.hip, x = Math.min(1, c.body.t / c.body.seconds), k = part(x, 0, 0.42) * (1 - part(x, 0.56, 0.86)), o = part(x, 0.45, 0.85), out = 0.24 * h * Math.sin(Math.PI * k)
    s.hips(0, mix(mix(0, -0.4, o), 0.04, k) * h, mix(0, -0.12, k) * h).body(mix(mix(-0.04, 0.35, o), 0.15, k)).chest(mix(mix(-0.12, 0.6, o), 0.9, k)).head(mix(mix(-0.3, 0.2, o), 1.1, k))
    s.handL(mix(mix(1.25 * b.wide, 1.5 * b.wide, o), 1.05 * b.wide, k), mix(mix(b.shoulder + 0.88 * b.handL, 0.42 * h, o), 0.84 * h, k), mix(mix(0.08, 0.42, o), 0.36, k) * h + out).elbowL(1, -0.2, -0.3)
    s.handR(-mix(mix(1.25 * b.wide, 1.9 * b.wide, o), 1.05 * b.wide, k), mix(mix(b.shoulder + 0.88 * b.handR, 0.5 * h, o), 0.84 * h, k), mix(mix(0.08, -0.14, o), 0.36, k) * h + out).elbowR(-1, -0.2, -0.5)
    s.footL(0.6 * b.wide, mix(0.02 * (1 - o), 0.66, k) * h, mix(mix(-0.02, 0.2, o), 0.06, k) * h).soleL(mix(mix(1, 0, o), 0.85, k)).kneeL(0.25, k, 0.8)
    s.footR(-0.6 * b.wide, mix(mix(0.02, 0.03, o), 0.62, k) * h, mix(mix(-0.02, -0.34, o), 0.04, k) * h).soleR(mix(mix(1, 0.75, o), 0.9, k)).kneeR(-0.25, k, 0.8)
  },
  // ---- walls, edges, rails ----
  /** His side to the wall that is ahead of him: one hand high on it, one low, both feet against it. */
  wall_slide: (s, b, c) => {
    const { t } = c.body, w = 0.02 * wave(t, 0.23), v = 0.05 * wave(t, 1.2), dips = 0.03 * wave(t, 0.31, 0.1), d = b.round
    s.hips(0.4 * dips * b.hip, (-0.05 + dips) * b.hip, -0.12 * d).body(-0.1 + dips, 0.18 + 2 * dips, dips).chest(-0.02 - dips, 0.34, v + w).head(0.42 + 2 * dips, 0.75 - v); s.handL(0.7 * b.wide, b.shoulder + 0.52 * b.handL + w, d - 0.07 * b.handL).handR(-1.3 * b.wide, b.shoulder - 0.2 * b.handR - w, d - 0.07 * b.handR).palmL(0, 0, 1).palmR(0, 0, 1).elbowL(1, -0.3, -0.4).elbowR(-1, -0.6, -0.3)
    s.footL(0.55 * b.wide, 0.42 * b.hip, 0.5 * d).soleL(-0.95).kneeL(0.7, 0.3, 1).footR(-0.6 * b.wide, 0.08 * b.hip, 0.42 * d).soleR(-0.8).kneeR(-0.5, 0, 1)
  },
  /** Two steps straight up a wall: he leans back from it, and his arms go up one after the other for what is over him. */
  runs_up: (s, b, c, u) => {
    const { beat } = c.body, k = beat === 'one' ? 0 : beat === 'two' ? smooth(u) : 1
    if (beat === 'up') { s.body(-0.05).chest(0).head(-0.4).armL(0.3, 0.9, 0.35).armR(-0.3, 0.9, 0.35); return }
    // A short leg cannot span the gap on the first step. Lead with the
    // hips, leaning the shoulders away until the second foot takes over.
    const shift = b.hip < 0.55 * b.shoulder ? 0.96 - 0.74 * part(c.body.t, 0.035, 0.205) : 0
    s.hips(0, 0.03 * b.hip, (shift - 0.13) * b.hip).body(-0.34 - 0.48 * shift)
      .chest(-0.16 - 0.56 * shift, 0.2 - 0.4 * k).head(-0.25 - 0.21 * shift)
    s.armL(0.32, 0.1 + 0.8 * k, 0.75).armR(-0.32, 0.85 - 0.5 * k, 0.6)
  },
  /** The same pull from a full hang or from halfway up. Work from the lip so
   * the hands bear his weight until the leading knee can take it. */
  clamber: (s, b, c, _u, tall) => {
    const h = b.hip, L = c.landing, top = L ? L.y - c.pos.y : 0
    const u = L ? c.body.t / Math.max(0.1, c.body.t + L.t) : 1
    if (c.ledge && c.ledge.gap > 0.48 * tall && c.ledge.rise < 0.28 * tall) {
      // Leaving a rope already level with the platform, he steps across the gap.
      const lead = part(u, 0, 0.55), over = part(u, 0.39, 0.94), z = 0.34 * h * Math.sin(Math.PI * u)
      s.hips(0, (0.02 - 0.08 * lead + 0.03 * over) * h, z).body(0.12 + 0.12 * over)
        .chest(0.07 + 0.15 * over, -0.15 + 0.32 * lead).head(0.18 * (1 - over))
      armR(s, 0.84 - 0.23 * over, 1.04 - 0.42 * over, 0.87).elbowR(-0.4, -0.75, -0.6)
      armL(s, 1.28 - 0.41 * over, 0.95 - 0.23 * over, 0.85).elbowL(0.4, -0.75, -0.6)
      s.footR(-0.57 * b.wide, (0.28 + 0.22 * lead - 0.48 * over) * h, z + (0.08 + 0.37 * lead - 0.2 * over) * h)
        .soleR(0.14 - 0.18 * lead + 0.08 * over).kneeR(-0.28, 0.34, 1)
      s.footL(0.58 * b.wide, (0.225 + 0.07 * lead - 0.1 * over) * h, z + (-0.28 - 0.14 * lead + 0.22 * over) * h)
        .soleL(0.74 - 0.22 * over).kneeL(0.15, 0.18, 1)
      return
    }
    // For a high edge relative to his legs he must get his weight over
    // the knee sooner and keep his shoulders close to his hands.
    const high = (c.ledge?.rise ?? top) / h, short = 1 - part(high, 0.43, 1), steep = part(high, 1.35, 2.15)
    const pull = part(u, 0, 0.42), over = part(u, 0.22, 0.7 - 0.06 * steep), stand = part(u, 0.6, 1), release = part(u, 0.53, 0.89)
    const knee = part(u, 0.16, 0.6), follow = part(u, 0.28, 0.71), brace = part(u, 0.08, 0.29)
    const low = mix(within(1 - high, -1.08, -0.4), 0.24, short)
    // The leading boot takes the weight before the other comes through.
    const step = part(u, 0.63, 0.75), long = b.hip < 0.55 * b.shoulder ? 0 : 1
    const up = mix(mix(low, -0.14 + 0.37 * short, pull), 0.34 + 0.15 * short, over) + (0.64 - 0.15 * short) * stand + 0.09 * step * (1 - stand)
    const z = (-0.14 - 0.08 * brace + 0.225 * follow - 0.23 * steep * over * (1 - stand)) * (1 - 0.6 * short), y = top + up * h
    const lean = (0.24 + (0.77 + 0.24 * steep) * over + 0.24 * pull - 0.32 * step) * (1 - stand) + 0.08 * stand
    // On a low wall he arrives with more forward speed. Keep the hips
    // behind the hands until the front boot can bear his weight.
    const back = 0.125 * (1 - steep) * part(u, 0.33, 0.64) * (1 - stand)
    s.hips(0.052 * h * (knee - stand), y - h, (z - back) * h).body(lean, 0.12 * (knee - stand), 0.07 * (pull - stand))
      .chest(lean + 0.11 * (pull - over), -0.17 * (knee - stand), 0.11 * (pull - stand)).head(-0.16 + 0.46 * over - 0.27 * stand)
    // Sweep the arms clear of the rising knees.
    const sweep = part(u, 0.59, 0.765) * (1 - part(u, 0.78, 1)), level = top + (0.05 + 0.91 * release + 0.04 * sweep) * h, through = part(u, 0.34, 0.68)
    s.handL(1.25 * b.wide, level, (0.27 - 0.2 * release + 0.12 * sweep) * h).handR(-1.24 * b.wide, level, (0.28 - 0.1 * release + 0.17 * sweep) * h)
      .elbowL(1, -0.42, -0.66).elbowR(-1, -0.42, -0.66)
    s.footR(-(0.75 + 0.63 * (knee - stand)) * b.wide, y + (-0.71 + 0.43 * knee - 0.66 * stand) * h, (0.13 - 0.21 * brace + 0.35 * through - 0.32 * stand) * h)
      .soleR(0.14 + 0.66 * brace - 0.8 * knee + 0.45 * stand * long).kneeR(-0.53 + 0.43 * step * long, 0.68 - 0.5 * step * long, 1)
    // On a long leg it comes through close beside the other one and a step ahead of it.
    const past = long * part(u, 0.4, 0.68)
    s.footL((0.84 - 0.32 * stand - 0.62 * past * (1 - stand)) * b.wide, y + (-0.74 + 0.45 * follow - 0.65 * stand) * h, (0.075 - 0.41 * pull + 0.43 * follow + 0.06 * stand + 0.22 * past * (1 - stand)) * h)
      .soleL(0.15 + 1.05 * brace - 1.16 * follow).kneeL(0.38 - 0.36 * past, 0.27, 1)
  },
  /** Under hands that hold an edge. With a wall before him his feet are against it and his knees go out; over nothing his legs hang loose and swing after his own speed. */
  hang: (s, b, c) => {
    const t = c.body.t, v = wave(t, 3.4), w = wave(t, 3.4, 0.2), x = c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw), d = b.round
    if (c.holds.footL || c.holds.footR) { 
      // His weight hangs over the long leg, the other knee is high and out.
      const toy = b.hip < 0.55 * b.shoulder /* legs too short for that */, g = toy ? 0 : s.knee, l = toy ? 0.6 : Math.max(0, g), r = toy ? 0.45 : Math.max(0, -g)
      s.hips((0.016 * v - 0.035 * g) * b.hip, (0.02 + 0.008 * w) * b.hip, -0.11 * b.hip).body(-0.06, 0.05 * v + 0.07 * g, 0.03 * v + 0.05 * g).chest(0.04, 0.06 * w - 0.12 * x - 0.05 * g, 0.02 * v - 0.04 * g).head(-0.3, 0.12 * w - 0.55 * x)
      s.footL(1.3 * b.wide, (0.2 + 0.24 * l) * b.hip, 0.7 * d).kneeL(0.3 + 0.7 * l, 0.1 + 0.3 * l, 1 - 0.3 * l).footR(-1.3 * b.wide, (0.2 + 0.24 * r) * b.hip, 0.7 * d).kneeR(-0.3 - 0.7 * r, 0.1 + 0.3 * r, 1 - 0.3 * r); return
    }
    const k = 0.05 * x; s.head(-0.25, -0.5 * x); s.footL(0.5 * b.wide - k, 0.1 * b.hip, d * (0.1 + 0.25 * v)).soleL(0.6).footR(-0.5 * b.wide - k, 0, d * (-0.05 - 0.25 * w)).soleR(0.7)
  },
  /** Pulls something heavy after him: he sits back into it as far as his arms are long, his heels before him, and it takes a jerk to get it going. */
  hauls: (s, b, c) => {
    const S = Math.sin(c.yaw), C = Math.cos(c.yaw), away = -(c.vel.x * S + c.vel.z * C), k = smooth(3 * (c.body.t - 0.16)) * (0.3 + 0.7 * smooth(away / 0.5) + 0.12 * Math.max(0, wave(c.body.t - 0.2, 1.2)) * Math.exp(-2 * c.body.t)), round = Math.cos(TAU * c.phase) * k, step = 0.5 + 0.5 * Math.cos(2 * TAU * c.phase), back = 0.07 * k * b.hip
    // Where his hands have it, over his feet and ahead of him: so far his shoulders may go back.
    const g = c.holds.handL?.grip, h = g?.host; let lean = 0.2
    if (g && h && !('matrix' in h)) { _x.set(g.at.x, g.at.y, g.at.z).applyQuaternion(h.quat).add(h._ob.position).sub(c.pos as Vector3); const up = b.shoulder - 0.29 * k * b.hip - _x.y, far = 1.2 * Math.min(b.handL, b.handR); lean = Math.asin(within((Math.sqrt(Math.max(0.01, far * far - up * up)) - _x.x * S - _x.z * C - back) / (b.shoulder - b.hip), 0, 0.36)) }
    s.hips(0, (-0.29 * k - 0.025 * step * k) * b.hip, -back).body(-lean * k, 0.02 * round).chest(-1.2 * lean * k, -0.03 * round).head(0.04)
    if (!c.going) s.footL(0.95 * b.wide, 0, 0.16 * b.hip).soleL(-0.06, 0.2).kneeL(0.35, 0, 1).footR(-1.05 * b.wide, 0, -0.14 * b.hip).soleR(0.1, -0.35).kneeR(-0.45, 0, 1)
  },
  // ---- ladders, ropes, poles, bars ----
  /** Close to what he climbs, with his eyes where he goes. limbs.ts moves hands and feet, and his weight after them. */
  climbs: (s, b, c) => { const v = clamp(c.vel.y / 2.4), x = clamp((c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw)) / 1.4), w = wave(c.body.t, 3.2), rock = c.holds.handL?.grip.kind === 'plane' /* room for his knees */; s.hips(0.01 * w * b.hip, 0.01 * b.hip, (rock ? -0.1 : -0.05) * b.hip).body(rock ? 0.19 : 0.02, -0.06 * x, 0.02 * w).chest(0.04, -0.16 * x).head(-0.28 - 0.35 * Math.max(0, v) + 0.75 * Math.max(0, -v) * clamp((b.hip / b.shoulder - 0.3) * 3) /* a big head would meet the ladder */, -0.7 * x) },
  /** Hanging on a rope that swings: his legs go ahead with the swing and come up at its end, and hang back bent as it goes back. */
  swings: (s, b, c, _u, tall) => {
    // He is turned with the rope, as it is drawn.
    const h = c.holds.handL?.grip.host; if (h && 'matrix' in h) { const e = h.matrix(true), S = Math.sin(c.yaw), C = Math.cos(c.yaw); s.lean(Math.atan2(e[4] * S + e[6] * C, e[5]), -Math.atan2(e[4] * C - e[6] * S, e[5])) }
    if (c.holds.footL) { STANCES.climbs(s, b, c, 0, tall); return } const v = clamp((c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw)) / 5), k = Math.max(0, v), l = Math.max(0, -v), w = 0.03 * wave(c.body.t, 2.6)
    s.hips(0, 0.02 * b.hip, (-0.03 + 0.05 * k - 0.04 * l) * b.hip).body(-0.1 - 0.3 * k + 0.1 * l).chest(0.05 + 0.05 * k).head(-0.05 + 0.3 * k, 0.1 * w)
    s.footL(0.5 * b.wide, (0.14 + 0.5 * k + 0.24 * l) * b.hip, (0.06 + w + 0.66 * k - 0.4 * l) * b.hip).soleL(0.5 - 0.7 * k + 0.6 * l).kneeL(0.15, 0.4 * k, 1).footR(-0.45 * b.wide, (0.06 + 0.46 * k + 0.32 * l) * b.hip, (-0.04 - w + 0.62 * k - 0.46 * l) * b.hip).soleR(0.6 - 0.7 * k + 0.6 * l).kneeR(-0.15, 0.4 * k, 1)
  },
  /** On the top of a pole: low, on the balls of both feet, arms out and never quite still. */
  perch: (s, b, c, u) => {
    const calm = 1 + 2 * Math.exp(-1.5 * c.body.t) /* first he has to find his balance */, v = calm * wave(c.body.t, 1.7), w = calm * wave(c.body.t, 1.1, 0.2), k = c.body.beat === 'up' ? smooth(2 * u - 1) : 1
    s.hips(0.04 * v * b.hip, -0.3 * b.hip, -0.16 * b.hip).body(0.5, 0.05 * w, 0.06 * v).chest(0.42, 0.1 * v, 0.1 * w).head(0.02, 0.1 * w); s.armL(0.35 + 0.42 * k, 0.12 * k - 0.1 * w - 0.6 * (1 - k), 0.3).elbowL(0, -1, -0.3).armR(-0.35 - 0.42 * k, 0.12 * k + 0.1 * w - 0.6 * (1 - k), 0.3).elbowR(0, -1, -0.3); s.footL(0.035, 0.02, 0).soleL(0.35, 0.3).kneeL(0.7, 0.2, 1).footR(-0.035, 0.02, 0).soleR(0.35, -0.3).kneeR(-0.7, 0.2, 1)
  },
  /** Under bars, hand over hand: his legs hang bent and swing after his hands. */
  under_bars: (s, b, c) => {
    if (b.hip < 0.55 * b.shoulder && (c.body.name === 'bars' || c.body.name === 'leap_off')) {
      const grip = c.holds.handL?.grip as Rungs | undefined, host = grip?.host
      const y = 0.03 * b.shoulder, z = 0.425 * b.shoulder
      // Reach into the catch as the hips are still coming up. On a
      // sloping ladder take the height at the current rung.
      let rise = 0
      if (grip?.drop && host && !('matrix' in host)) {
        const at = host.pos, up = grip.along?.y ?? 0
        const along = _x.set(c.pos.x - at.x, 0, c.pos.z - at.z).applyQuaternion(_q.copy(host.quat).invert()).z
        const level = at.y + along * up / Math.max(0.1, Math.sqrt(1 - up * up))
        rise = within(level - c.pos.y - grip.drop, 0, 0.6 * b.shoulder) * 1.08
      }
      const sweep = 0.13 * b.footL * wave(c.body.t, 0.61), behind = z - 0.147 * b.footL
      s.hips(0, y + rise, z).body(-0.5).chest(-1.21).head(-2.22)
      s.footL(0.61 * b.wide, y + 0.147 * b.footL, behind + sweep).soleL(0.57).kneeL(0.14, 0, 1)
      s.footR(-0.61 * b.wide, y + 0.147 * b.footR, behind - sweep).soleR(0.57).kneeR(-0.14, 0, 1)
      return
    }
    const v = clamp((c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw)) / 2), w = wave(c.body.t, 2.4), k = 0.1 * wave(c.body.t, 0.72) * v; s.hips(0, 0.02 * b.hip, -0.03 * b.hip).body(0.06 * v).head(-0.22 + 0.2 * v); s.footL(0.5 * b.wide, 0.2 * b.hip, (-0.1 * v + 0.04 * w + k) * b.hip).soleL(0.7).kneeL(0.1, 0, 1).footR(-0.5 * b.wide, 0.13 * b.hip, (-0.16 * v - 0.04 * w - k) * b.hip).soleR(0.8).kneeR(-0.1, 0, 1) },
  /** Under a cloth he hangs in the wind like a flag: when it opens his legs fly ahead of him, then they trail, the faster he goes the further, swing together and kick one after the other. */
  sails: (s, b, c) => {
    const h = b.hip, t = c.body.t, v = Math.min(1, pace(s, b)), opens = 0.5 * Math.exp(-3 * t) * Math.cos(5.2 * t), swing = 0.085 * wave(t, 1.7), kick = (0.07 + 0.075 * v) * wave(t, 0.86) * (1 - 0.35 * wave(t, 2.9)), side = 0.06 * wave(t, 2.6), back = opens + swing - 0.06 - 0.17 * v
    s.hips(side * 0.5 * h, 0.02 * h, (-0.03 + 0.3 * swing) * h).body(0.04 + 0.12 * v - 0.5 * opens - 0.6 * swing, 0.5 * side, side).chest(-0.02 + 0.03 * v - 0.25 * opens, -0.5 * side, -0.4 * side).head(-0.18 + 0.14 * v + 0.3 * swing, 0.8 * side)
    s.footL(0.5 * b.wide + side * h, (0.17 + 0.1 * v + 0.5 * kick) * h, (back + kick) * h).soleL(0.75 + 2 * kick).kneeL(0.12, 0, 1).footR(-0.5 * b.wide + side * h, (0.12 + 0.12 * v - 0.5 * kick) * h, (back - 0.05 - kick) * h).soleR(0.85 - 2 * kick).kneeR(-0.12, 0, 1)
  },
  /** Round a bar: his legs whip up ahead of him as he swings up, and trail where he comes down; hanging still they are a little bent. */
  round_bar: (s, b, c, _u, tall) => {
    const h = c.holds.handL?.grip.host, at = h && !('matrix' in h) ? h._ob.position : undefined, S = Math.sin(c.yaw), C = Math.cos(c.yaw), z = at ? (c.pos.x - at.x) * S + (c.pos.z - at.z) * C : 0, y = at ? c.pos.y + (c.body.move.look.about ?? 0.56) * tall - at.y : -1, a = Math.atan2(z, -y), w = clamp((z * c.vel.y - y * (c.vel.x * S + c.vel.z * C)) / Math.max(0.1, z * z + y * y) / 5.5), way = w < 0 ? -1 : 1, on = Math.abs(w); s.lean(-a * smooth(5 * c.body.t) /* his hands are there first */)
    if (b.hip < 0.55 * b.shoulder) {
      // Sit forward of the grip, look up at the bar, and pump the
      // knees ahead of the torso at each change of direction.
      const flick = 0.13 * Math.sin(a), back = 0.098 * b.shoulder, up = 0.05 * b.shoulder
      const kick = back - 0.48 * b.footL * Math.sin(a)
      s.hips(0, up, back).body(-0.35 + flick).chest(-0.85 + 0.5 * flick).head(-1.49)
      s.footL(0.67 * b.wide, up + 0.063 * b.footL, kick).soleL(0.43 - 0.15 * flick).kneeL(0.22, 0, 1)
      s.footR(-0.67 * b.wide, up + 0.14 * b.footR, kick - 0.092 * b.footR).soleR(0.48).kneeR(-0.22, 0, 1)
      return
    }
    const lead = on * Math.sin(way * a + 0.5) * (way > 0 ? 0.52 : -0.44), up = Math.abs(lead), calm = 1 - on; s.hips(0, 0, 0.1 * lead * b.hip).body(-0.3 * lead).chest(-0.22 * lead).head(0.5 * lead - 0.12)
    s.footL(0.4 * b.wide, (0.02 + 0.12 * calm + 0.5 * up) * b.hip, (0.03 - 0.12 * calm + lead) * b.hip).soleL(0.55 - 0.3 * lead).kneeL(0.1, 0.3, 1).footR(-0.4 * b.wide, (0.02 + 0.06 * calm + 0.5 * up) * b.hip, (0.01 - 0.2 * calm + 0.96 * lead) * b.hip).soleR(0.6 - 0.3 * lead).kneeR(-0.1, 0.3, 1)
  },
  /** Off the wall and up it: legs push, arms fly up. */
  climb_leap: (s, b, c, u) => {
    const up = c.body.beat === 'up', x = clamp((c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw)) / 4), k = up ? 1 - 0.5 * u : 0; s.hips(0, (up ? 0.04 : -0.12) * b.hip, -0.1 * b.hip).body(up ? -0.05 : 0.2, 0, 0.35 * x).chest(up ? -0.1 : 0.2, 0, 0.1 * x).head(-0.4, -0.5 * x)
    s.handL((1.1 + 0.8 * x) * b.wide, b.shoulder + (up ? 0.86 : 0.3) * b.handL, 0.75 * b.round).handR((-1.1 + 0.8 * x) * b.wide, b.shoulder + (up ? 0.92 : 0.2) * b.handR, 0.75 * b.round).elbowL(1, -0.3, -0.3).elbowR(-1, -0.3, -0.3); s.footL((0.9 - 0.8 * x) * b.wide, (0.3 - 0.26 * k) * b.hip, (0.2 - 0.3 * k) * b.round).soleL(0.3 + 0.5 * k).kneeL(0.6, 0.2, 1).footR((-0.9 - 0.8 * x) * b.wide, (0.22 - 0.22 * k) * b.hip, (0.15 - 0.4 * k) * b.round).soleR(0.4 + 0.5 * k).kneeR(-0.6, 0.2, 1)
  },
  /** One hand is off: he swings open like a door on the other, and comes back. */
  slips: (s, b, c, u) => { const k = Math.sin(Math.PI * Math.min(1, 1.15 * u)), left = !c.holds.handL, a = left ? 1 : -1, w = wave(c.body.t, 0.3); s.hips(-0.06 * a * k * b.hip, -0.07 * k * b.hip, -0.12 * k * b.hip).body(-0.1, 0.75 * a * k, 0.12 * a * k).chest(0, 0.95 * a * k).head(-0.15 + 0.4 * k, 0.6 * a * k); if (left) s.armL(0.75, 0.25 + 0.2 * w, -0.3); else s.armR(-0.75, 0.25 + 0.2 * w, -0.3); s.footL(0.7 * b.wide, 0.14 * b.hip, 0.1 * w * b.hip).soleL(0.7).footR(-0.7 * b.wide, 0.04 * b.hip, -0.12 * w * b.hip).soleR(0.7) },
  /** One palm on the fence. The outside knee leads, the other foot trails, then the legs open into the next stride. */
  vault: (s, b, c, u) => {
    const h = b.hip, w = b.wide, t = c.body.beat === 'up' ? 0.2 * u : c.body.beat === 'over' ? 0.2 + 0.15 * u : 0.35 + c.body.t - 0.35 * c.body.stretch
    const high = c.landing?.speed === 0 ? c.landing : null, lift = part(t, 0, Math.max(0.14, 0.082 / c.body.stretch)), over = part(t, 0.12, 0.31), plant = high ? part(t, 0.21, 0.35) : 0
    const tip = part(t, 0, Math.max(0.15, 0.076 / c.body.stretch)) * (1 - part(t, high ? 0.25 : 0.20, high ? 0.385 : 0.42)), open = high ? plant : part(t, 0.31, 0.48)
    const floor = high ? Math.max(0, high.y - c.pos.y) : 0
    s.hips(-0.075 * h * tip, -h * (0.07 + 0.10 * tip), -0.03 * h).body(0.19 + 0.41 * tip, 0.28 * tip, -0.44 * tip).chest(0.32 + 0.95 * tip, 0.24 * tip, -0.4 * tip).head(0.14 + 0.31 * tip, 0.11 * tip, -0.15 * tip)
    s.handL(1.35 * w, (0.82 + 0.16 * open) * h, mix(0.52, -0.28, over) * h).elbowL(1, -0.12, -0.7)
    s.armR(-0.72, -0.5 + 0.65 * tip, -0.22 + 0.7 * over).elbowR(-0.7, -0.4, -1)
    const front = mix((0.13 + 0.52 * lift) * h, high ? floor + 0.04 * h : 0.07 * h, open), back = mix((0.21 + 0.47 * lift) * h, high ? floor + 0.18 * h : 0.23 * h, open)
    s.footR((-0.55 - 1.3 * tip) * w, front, mix(-0.08, 0.38, over) * h).kneeR(-0.75 + 0.52 * open, 0.42, 1).soleR(0.55 - 0.5 * over)
    s.footL((0.45 - 1.1 * tip) * w, back, mix(-0.42, -0.17, over) * h).kneeL(-0.24 + 0.42 * open, 0.39, 1).soleL(1.13 - 0.7 * over)
  },
  /** One foot comes off the edge as he crouches. His hands take the weight and his legs unfold below. */
  lower: (s, b, c, u) => {
    const h = b.hip, w = b.wide, t = c.body.beat === 'turn' ? 0.16 * u : 0.16 + 0.3 * u
    const squat = part(t, 0, 0.14) * (1 - part(t, 0.17, 0.38)), over = part(t, 0.14, 0.35), swing = Math.sin(Math.PI * over)
    s.hips(0, -0.38 * h * squat, -0.13 * squat * h).body(0.15 + squat * 0.55, 0.1 * squat).chest(0.05 + 1.1 * squat, 0.18 * squat).head(0.2 + squat * 0.52)
    s.handL(w, (0.3 + 1.53 * over) * h, 0.36 * h).elbowL(1, -0.35, -0.8)
    s.handR(-w, (0.3 + 1.53 * over) * h, 0.36 * h).elbowR(-1, -0.35, -0.8)
    s.footL(0.77 * w, (0.05 * squat + 0.15 * swing + 0.12 * over) * h, (0.08 - 0.49 * part(t, 0.05, 0.21) + 0.52 * over) * h).kneeL(0.35, 0, 1).soleL(0.25 + 0.8 * swing + 0.18 * over)
    s.footR(-0.82 * w, (0.08 * squat + 0.26 * swing + 0.17 * over) * h, (0.16 - 0.45 * part(t, 0.12, 0.25) + 0.42 * over) * h).kneeR(-0.41, 0, 1).soleR(0.18 + 0.89 * swing + 0.25 * over)
  },
  /** Sideways on a rail, low, arms out for balance. */
  rail_stand: (s, b, c) => {
    const t = c.body.t, v = wave(t, 1.6), w = wave(t, 1.6, 0.1), give = part(t, 0, 0.12) * (1 - part(t, 0.12, 0.35))
    s.hips(-0.05 * b.hip * v, (-0.27 + 0.02 * wave(t, 0.8) - 0.065 * give) * b.hip, 0).body(0.16, -1.05, -0.05 * v).chest(0.2 + 0.09 * give, -0.75, -0.1 * w).head(0.05, -0.1); s.armL(0.84, 0.12 + 0.16 * w, 0.38).armR(-0.84, 0.3 - 0.16 * w, -0.32).elbowR(0, -1, -0.2).elbowL(0, -1, 0.2)
    s.footL(0, 0, 0.46 * b.hip).soleL(0, -0.75).kneeL(-0.6, 0, 1).footR(0, 0, -0.42 * b.hip).soleR(0, -1.35).kneeR(-1, 0, -0.35)
  },
  // ---- hands ----
  /** The near hand against something ahead. */
  push_one: (s) => { s.armR(-0.12, -0.12, 0.86).palmR(0, 0, 1).elbowR(-0.6, -1, 0) },
  /** A hand goes up beside the head, and moves a little: hello. */
  hello: (s, _b, c) => { const t = c.job?.t ?? 0.5, T = c.job?.seconds ?? 1, k = smooth(t / 0.16) * smooth((T - t) / 0.16), w = 0.13 * wave(t, 0.36); s.share(k).armR(-0.44 + w, 0.4, 0.26).palmR(0, 0, 1).elbowR(-0.8, -1, 0) },
  /** The arm goes out to what he looks at, else straight ahead. */
  point: (s, b, c) => {
    const t = c.job?.t ?? 0.5, L = c.look, k = smooth(t / 0.2) * smooth((1.1 - t) / 0.2); let x = 0, y = 0.02, z = 1; if (L) { const dx = L.x - c.pos.x, dz = L.z - c.pos.z, C = Math.cos(c.yaw), S = Math.sin(c.yaw); x = dx * C - dz * S; z = Math.max(0.1, dx * S + dz * C); y = L.y - c.pos.y - b.shoulder; const d = Math.hypot(x, y, z) || 1; x /= d; y /= d; z /= d }
    s.share(k).handR(-0.9 * b.wide + 0.97 * b.handR * x, b.shoulder + 0.97 * b.handR * y, 0.97 * b.handR * z).elbowR(-0.7, -1, 0)
  },
  /** The forearm swings in twice: come here. */
  beckon: (s, _b, c) => { const t = c.job?.t ?? 0.5, k = smooth(t / 0.2) * smooth((1.2 - t) / 0.2), w = 0.5 - 0.5 * Math.cos(t * 13); s.share(k).armR(-0.2 + 0.12 * w, 0.08 + 0.3 * w, 0.72 - 0.42 * w).palmR(0.25, 0.2, -1).elbowR(-0.6, -1, 0.2) },
  /** Shoulders up, palms up, head aside. */
  shrug: (s, _b, c) => { const t = c.job?.t ?? 0.5, k = smooth(t / 0.18) * smooth((0.9 - t) / 0.24); s.share(k).armL(0.34, -0.42, 0.42).armR(-0.34, -0.42, 0.42).palmL(0.2, 1, 0.1).palmR(-0.2, 1, 0.1).elbowL(0.7, -1, -0.2).elbowR(-0.7, -1, -0.2).head(0.04, 0, 0.16 * k) },
  /** Something on a flat hand, held out. */
  give: (s, _b, c) => { const t = c.job?.t ?? 0.5, k = smooth(t / 0.24) * smooth((0.73 - t) / 0.2); s.share(k).armR(0.04, -0.22, 0.84).palmR(0, 1, 0.1).elbowR(-0.5, -1, 0) },
  /** Both hands on a broom, a rake, a mop: it goes from one side to the other, and his weight goes with it. */
  /** Bent over the board, his weight on the hand that holds it, the other shoulder going with the saw. */
  saws: (s, b, c) => {
    const m = c.job ?? c.body, k = m.beat === 'swing' ? 0.5 - 0.5 * Math.cos(Math.PI * m.u) : 0.5 + 0.5 * Math.cos(Math.PI * m.u), h = b.hip; s.hips(0, -0.14 * h, -0.16 * h).body(0.62 + 0.05 * k, -0.1).chest(0.86 + 0.07 * k, -0.24 + 0.36 * k).head(0.5, 0.1)
    s.armR(-0.15, -0.55, 0.3 + 0.35 * k).elbowR(-0.7, 0.4, -0.9).armL(0.15, -0.6, 0.55).elbowL(1, 0.2, -0.3); s.footL(0.8 * b.wide, 0, 0.3 * h).soleL(0, 0.15).kneeL(0.25, 0, 1).footR(-0.9 * b.wide, 0, -0.3 * h).soleR(0.1, -0.35).kneeR(-0.3, 0, 1)
  },
  sweep: (s, b, c) => {
    const w = Math.cos((c.job?.u ?? 0) * Math.PI + (c.job?.beat === 'back' ? Math.PI : 0)), x = 0.34 * b.hip * w, h = b.hip
    s.hips(0.04 * h * w, -0.07 * h, -0.05 * h).body(0.2, 0.24 * w).chest(0.36, 0.6 * w).head(0.55, 0.3 * w); s.handL(0.1 * h + x * 0.4, b.shoulder - 0.13 * h, 0.34 * h).handR(-0.05 * h + x, 0.95 * h, 0.5 * h).elbowL(1, -0.6, -0.2).elbowR(-1, -0.6, -0.2); s.footL(0.62 * b.wide, 0, 0.2 * h).footR(-0.7 * b.wide, 0, -0.16 * h).soleR(0, -0.35)
  },
}

/** Radians that a finger is bent at each of its joints, from the palm outwards; how much more each finger has than the one before it; how far they are spread; and the thumb: down, and across the palm. */
interface Hand { bend: readonly [number, number, number]; more?: number; spread?: number; thumb: readonly [number, number]; /** The first finger stays straight. */ but?: boolean }
/** Shapes of a hand. They lie over the clips, which nearly all have fists. */
export const PALMS: Record<Exclude<Palm, 'clip'>, Hand> = {
  loose: { bend: [0.24, 0.3, 0.1], more: 0.07, spread: 0.012, thumb: [0.06, 0.22] }, flat: { bend: [0.02, 0.05, 0.03], spread: 0.09, thumb: [0.05, -0.25] }, brush: { bend: [-0.24, 0.06, 0.04], more: 0.03, spread: 0.11, thumb: [-0.12, -0.2] },
  clasp: { bend: [0.55, 0.75, 0.4], spread: 0.03, thumb: [0.45, 0.1] }, hook: { bend: [0.35, 1.25, 0.75], thumb: [0.35, 0.15] }, bar: { bend: [1.05, 1.15, 0.7], thumb: [0.75, 0.55] }, fist: { bend: [1.35, 1.45, 0.95], thumb: [0.7, 0.7] }, point: { bend: [1.3, 1.4, 0.9], thumb: [0.6, 0.6], but: true },
}
const FIST = PALMS.fist, JOINTS = 15, _a = new Quaternion(), _b = new Quaternion()
/** The fingers of both hands. They change their shape softly, and when they have it nobody touches them again. */
export class Hands {
  private readonly bones: (Object3D | undefined)[]; private readonly rest: Quaternion[] = []; private readonly undo: Quaternion[] = []; private readonly q: Quaternion[] = []; private readonly want: Quaternion[] = []
  /** What each hand is asked for, and how closed; and whether it is still on its way there. */ private readonly shapes: Palm[] = ['fist', 'fist']; private readonly tight = [-1, -1]; private readonly moves = [false, false]
  /** names: index, middle, ring, little finger and thumb from the palm outwards, the left hand first. Made while the model still stands as it was stored. */
  constructor(names: readonly string[], find: (name: string) => Object3D | undefined, root: Object3D) {
    const turn = root.getWorldQuaternion(new Quaternion()).invert(); this.bones = names.map(find)
    for (const b of this.bones) { this.rest.push(b ? b.getWorldQuaternion(new Quaternion()).premultiply(turn) : new Quaternion()); this.undo.push(b ? b.parent!.getWorldQuaternion(new Quaternion()).premultiply(turn).invert() : new Quaternion()); this.q.push(new Quaternion()); this.want.push(new Quaternion()) }
  }
  /** side: 0 left. tight: share of the way to a fist. With 'clip' the fingers are those of a clip, x of the way through it. */
  shape(side: 0 | 1, shape: Palm, tight: number, dt: number, T?: Table, x = 0) {
    const from = side * JOINTS; if (!this.bones[from]) return
    if (shape === 'clip' && T?.fingers) {
      const F = T.fingers, n = F.length / 120, at = x * (n - 1), f = Math.min(n - 2, at | 0), u = at - f; for (let i = from; i < from + JOINTS; i++) { const o = (f * 30 + i) * 4; this.want[i].set(F[o], F[o + 1], F[o + 2], F[o + 3]).normalize().slerp(_a.set(F[o + 120], F[o + 121], F[o + 122], F[o + 123]).normalize(), u) } this.shapes[side] = shape; this.moves[side] = true
    } else if (shape !== this.shapes[side] || Math.abs(tight - this.tight[side]) > 0.02) { this.shapes[side] = shape; this.tight[side] = tight; this.moves[side] = true; this.bend(PALMS[shape === 'clip' ? 'loose' : shape], tight, side) }
    if (!this.moves[side]) return; const k = 1 - Math.exp(-16 * dt); let far = 0
    for (let i = from; i < from + JOINTS; i++) { const q = this.q[i].slerp(this.want[i], dt ? k : 1); far = Math.max(far, 1 - Math.abs(q.dot(this.want[i]))); this.bones[i]?.quaternion.copy(this.undo[i]).multiply(q).multiply(this.rest[i]) } if (far < 1e-6) this.moves[side] = false
  }
  /** Fingers bend about the axis along which he looks, the thumb about those across it. */
  private bend(h: Hand, tight: number, side: 0 | 1) {
    const s = side ? 1 : -1, mix = (a: number, b: number) => a + (b - a) * tight
    for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) {
      const q = this.want[side * JOINTS + f * 3 + j]; if (f < 4) { q.setFromAxisAngle(Z, s * (h.but && !f ? 0.04 : mix(h.bend[j], FIST.bend[j]) + f * (h.more ?? 0) * (1 - tight))); if (!j) q.premultiply(_b.setFromAxisAngle(Y, s * (1.5 - f) * (h.spread ?? 0) * (1 - tight))) } else { q.setFromAxisAngle(X, mix(h.thumb[0], FIST.thumb[0]) * (j ? 0.8 : 0.5)); if (j < 2) q.premultiply(_b.setFromAxisAngle(Y, -s * mix(h.thumb[1], FIST.thumb[1]) * (j ? 0.5 : 1))) }
    }
  }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
