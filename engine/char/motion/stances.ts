// Poses by hand, worked out live for each body, alone or over a clip for the parts they name: what nobody recorded. One says where hands
// and feet are and how the trunk is turned, and the joints between follow, so it fits a goblin and a knight. Metres and radians, in the
// axes of the model: x to his left, y up, z ahead, from the ground between his feet. Written for the right side; in the mirror it is turned by itself.
//   skid: (s, b) => { s.hips(0, -0.2 * b.hip, -0.1); s.body(-0.3, 0, 0); s.footL(0.1, 0, 0.5); s.armR(-0.6, 0, -0.5) }
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { clamp as within } from '../../core/math'
import type { Table } from './clips'
import type { Cue } from './cue'
import type { Palm } from './move'
import { B, blend, mul, reach, type BodyPose, type Pose } from './pose'

const HIPS = 0, BODY = 1, CHEST = 2, HEAD = 3, HAND = 4, ARM = 6, FOOT = 8, SOLE = 10, ELBOW = 12, KNEE = 14, PALM = 16, WHOLE = 18, ABOUT = 19, FIELDS = 20
/** What a stance says. It is filled in anew on every frame; what it leaves out stays as the clip under it has it, or at rest. */
export class Posture {
  /** @internal */ readonly v = new Float32Array(FIELDS * 3); /** @internal */ readonly set = new Uint8Array(FIELDS); private side = 1; /** @internal */ part = 1
  /** @internal His speed over the ground in m/s, as far as arms and legs know of it: a wall stops him at once, but not them. */ swift = 0
  /** @internal All of him together: radians ahead, and to his right side. */ readonly tips = { x: 0, z: 0 }
  /** @internal */ begin(mirrored: boolean) { this.set.fill(0); this.side = mirrored ? -1 : 1; this.part = 1; this.tips.x = this.tips.z = 0; return this }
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
  /** All of him turned as he is posed, forward, to his left, to his right side, about a place so high over the ground and so far ahead of his middle: over his head, or round and round on the ground; and then so many metres higher. */
  whole(ahead: number, left = 0, side = 0, high = 0, z = 0, up = 0) { this.turn(WHOLE, ahead, left, side); return this.put(ABOUT, up, high, z) }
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

const q = new Float32Array(16), LEVEL = new Float32Array([0, 0, 0, 1]), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3()
/** forward, left, right side: turned to his left last. */
function euler(v: Float32Array, k: number, o: number) { const a = v[k * 3] / 2, b = v[k * 3 + 1] / 2, c = v[k * 3 + 2] / 2, x = Math.sin(a), y = Math.sin(b), z = Math.sin(c), X = Math.cos(a), Y = Math.cos(b), Z = Math.cos(c); q[o] = x * Y * Z + X * y * z; q[o + 1] = X * y * Z - x * Y * z; q[o + 2] = X * Y * z - x * y * Z; q[o + 3] = X * Y * Z + x * y * z }
/** The turn of a hand whose palm looks somewhere, fingers up and a little out, or ahead if it lies on the floor. At rest arms are held out to the sides and palms look down. */
function palm(v: Float32Array, o: number, aside: number) {
  _y.set(v[o], v[o + 1], v[o + 2]).normalize(); const flat = smooth(3 * Math.abs(_y.y) - 2); _x.set((0.3 - 0.1 * flat) * aside, 1 - flat, flat); _x.addScaledVector(_y, -_x.dot(_y)).normalize(); _m.makeBasis(_x, _y, _z.crossVectors(_x, _y))
  _x.set(aside, 0, 0); _y.set(0, -1, 0); _q.setFromRotationMatrix(_m.multiply(_n.makeBasis(_x, _y, _z.crossVectors(_x, _y)).transpose()))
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
    if (set[PALM + k]) { palm(v, (PALM + k) * 3, aside); G[hand * 4] = _q.x; G[hand * 4 + 1] = _q.y; G[hand * 4 + 2] = _q.z; G[hand * 4 + 3] = _q.w }
    if (set[FOOT + k]) { const o = (FOOT + k) * 3, e = (KNEE + k) * 3, foot = thigh + 2, own = set[KNEE + k]; if (!own) turned(G, 0, 0, 0, 1); reach(p, thigh, v[o], v[o + 1] + p.build.ankle, v[o + 2], own ? v[e] : _v[0], own ? v[e + 1] : _v[1], own ? v[e + 2] : _v[2], true); if (!set[SOLE + k]) four(LEVEL, 0, G, foot) }
    if (set[SOLE + k]) { euler(v, SOLE + k, 12); four(q, 3, G, thigh + 2) } if (set[FOOT + k] || set[SOLE + k]) four(G, thigh + 2, G, thigh + 3)
  }
  p.settle(ALL); if (set[WHOLE]) { const o = ABOUT * 3; euler(v, WHOLE, 12); turned(q, 3, p.hip.x, p.hip.y - v[o + 1], p.hip.z - v[o + 2]); p.hip.x = _v[0]; p.hip.y = v[o] + v[o + 1] + _v[1]; p.hip.z = v[o + 2] + _v[2]; mul(q, 3, p.q, 0, p.q, 0) }
  if (part < 1) { for (const i of ALL) blend(under, i, p.q, i, part, p.q, i); p.hip.x = x + (p.hip.x - x) * part; p.hip.y = y + (p.hip.y - y) * part; p.hip.z = z + (p.hip.z - z) * part }
}
const four = (a: Float32Array, i: number, b: Float32Array, j: number) => { i *= 4; j *= 4; const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3]; b[j] = x; b[j + 1] = y; b[j + 2] = z; b[j + 3] = w }
const under = new Float32Array(88), SPINE = [0, 1, 2, 3, 4, 5], ALL = Array.from({ length: 22 }, (_, i) => i), _v = new Float32Array(3)
function turned(G: Float32Array, i: number, x: number, y: number, z: number) { const o = i * 4, a = G[o], b = G[o + 1], c = G[o + 2], w = G[o + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); _v[0] = x + w * tx + b * tz - c * ty; _v[1] = y + w * ty + c * tx - a * tz; _v[2] = z + w * tz + a * ty - b * tx }

/** From one number to another; and how far a stretch of the way through a move is done, softly. */
const mix = (a: number, b: number, k: number) => a + (b - a) * k, part = (u: number, from: number, to: number) => smooth((u - from) / (to - from))
/** An arm by angles: how far it is swung ahead from hanging down, half a turn is straight up, how far out to its side, and how long it is, 1 stretched. */
const armL = (s: Posture, ahead: number, out: number, long = 0.95) => s.armL(Math.sin(out) * long, -Math.cos(ahead) * Math.cos(out) * long, Math.sin(ahead) * Math.cos(out) * long)
const armR = (s: Posture, ahead: number, out: number, long = 0.95) => s.armR(-Math.sin(out) * long, -Math.cos(ahead) * Math.cos(out) * long, Math.sin(ahead) * Math.cos(out) * long)
/** His pace: 0 on the spot, 1 at a run, more at a sprint. */
const pace = (s: Posture, b: BodyPose['size']) => Math.min(1.5, s.swift / (5.7 * Math.sqrt(b.hip)))
const TAU = Math.PI * 2, clamp = (x: number) => within(x, -1, 1), smooth = (x: number) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }, wave = (t: number, seconds: number, late = 0) => Math.sin((t / seconds + late) * TAU)
/** How far through a flight he is, 0..1. */
const flown = (c: Cue) => { const t = c.body.t, L = c.landing; return L ? t / Math.max(0.05, t + L.t) : Math.min(0.9, Math.max(0, 0.5 - c.vel.y / 14)) }
/** Flat on his back with his head behind him, flat on his face with his head ahead, and on his seat. */
const onBack: Stance = (s, b) => {
  const T = b.shoulder - b.hip, h = 0.13 * b.hip; s.hips(0, h - b.hip, 0).body(-1.56, 0, 0).chest(-1.5, 0, 0).head(-1.3, 0, 0); s.handL(2.6 * b.wide, 0.04 * b.hip, -T + 0.55 * b.handL).handR(-2.9 * b.wide, 0.04 * b.hip, -T + 0.2 * b.handR).elbowL(1, 0.3, 0).elbowR(-1, 0.3, 0)
  s.footL(0.75 * b.wide, 0, 0.93 * b.footL).soleL(-0.9, 0.2).kneeL(0.3, 1, 0.1).footR(-0.8 * b.wide, 0, 0.66 * b.footR).soleR(-0.25, -0.15).kneeR(-0.2, 1, 0.3)
}, onFace: Stance = (s, b) => {
  const T = b.shoulder - b.hip, h = 0.13 * b.hip; s.hips(0, h - b.hip, 0).body(1.58, 0, 0).chest(1.46, 0, 0).head(1.15, 0.5, 0); s.handL(2.3 * b.wide, 0.05 * b.hip, T + 0.3 * b.handL).handR(-2.5 * b.wide, 0.05 * b.hip, T + 0.1 * b.handR).elbowL(1, 0.25, -0.5).elbowR(-1, 0.25, -0.5)
  s.footL(0.95 * b.wide, 0.1 * b.hip, -0.95 * b.footL).soleL(2.5, 0.15).kneeL(1, -0.2, 0).footR(-0.95 * b.wide, 0.12 * b.hip, -0.92 * b.footR).soleR(2.6, -0.15).kneeR(-1, -0.2, 0)
}, sits: Stance = (s, b) => {
  const T = b.shoulder - b.hip; s.hips(0, 0.12 * b.hip - b.hip, -0.1 * b.hip).body(-0.3, 0, 0).chest(-0.12, 0, 0).head(0.15, 0, 0); s.handL(1.9 * b.wide, 0.06 * b.hip, -0.1 * b.hip - 0.62 * T).handR(-1.9 * b.wide, 0.06 * b.hip, -0.1 * b.hip - 0.5 * T).elbowL(0.7, 0, -1).elbowR(-0.7, 0, -1).palmL(0, -1, 0).palmR(0, -1, 0)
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
const WHOOPS: Film = [[0, upends], [0.5, upends], [1, sits]], STARTLED: Film = [[0, starts], [0.3, starts], [0.62, wary], [1, wary]]
/** On the spot from one foot to the other, 4.8 times a second. Returns -1 for the left one, 1 for the right one. */
const hops = (s: Posture, b: BodyPose['size'], t: number) => { const a = Math.sin(15 * t), l = Math.max(0, -a), r = Math.max(0, a), h = b.hip; s.hips(-0.07 * a * h, (0.03 - 0.05 * Math.abs(a)) * h, 0); s.footL(0.75 * b.wide, 0.34 * l * h, 0.16 * l * h).soleL(0.4 * l).footR(-0.75 * b.wide, 0.34 * r * h, 0.16 * r * h).soleR(0.4 * r); return a }
const KNOCKED: Film = [[0, doubled], [0.55, backs], [1, backs]], PITCHED: Film = [[0, trips], [0.6, sprawls], [1, sprawls]], FLUNG: Film = [[0, doubled], [0.25, apart], [0.75, apart], [1, backs]], PUSHED: Film = [[0, onFace], [0.38, kneels], [0.72, crouches], [1, stands]]
const KIP: Film = [[0, curled], [0.2, whips], [0.52, arches], [0.9, crouches]], BONKED: Film = [[0, splats], [0.42, splats], [0.72, peels], [1, sits]], SLUMPED: Film = [[0, slams], [0.4, slams], [0.75, slides], [1, sits]]
/** Where a limb is that goes over the ground by turns with others: rounds ahead of its middle, and how far it is lifted, 0..1. stand: share of the round it is down. */
let gone = 0, lifted = 0
const tread = (phase: number, stand: number) => { const t = phase - Math.floor(phase), u = (t - stand) / (1 - stand); gone = t < stand ? stand / 2 - t : stand * (smooth(u) - 0.5) - (1 - stand) * u * (1 - u) * (1 - 2 * u) /* it leaves as fast as the ground goes, and comes so */; lifted = t < stand ? 0 : Math.sin(Math.PI * u) }
/** Steps to one side: the foot ahead reaches out, the other one closes up to it. Returns which way: 1 to his left, 0 when he stands. z: how far his feet are ahead of him. */
const sideways = (s: Posture, b: BodyPose['size'], c: Cue, z: number) => {
  const m = b.hip / 0.932, v = c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw), l = c.going && Math.abs(v) > 0.1 ? Math.sign(v) : 0, L = 0.54 * m * l, y = 0.05 * m
  tread(c.phase, 0.6); const xl = L * gone, yl = y * lifted; tread(c.phase + 0.5, 0.6); s.hips(0.02 * l * m, (-0.03 - 0.02 * Math.abs(gone)) * m, z * 0.6 * m); s.footL(1.35 * b.wide + (l ? xl : 0), l ? yl : 0, z * m).soleL(0, 0.12).kneeL(0.35, 0, 1).footR(-1.35 * b.wide + (l ? L * gone : 0), l ? y * lifted : 0, z * m).soleR(0, -0.12).kneeR(-0.35, 0, 1); return l
}
export const STANCES: Record<string, Stance> = {
  // ---- on the ground ----
  /** Leans back against his own speed: hips low and behind, one leg stretched ahead, the free arm out. */
  skid: (s, b, c) => {
    const k = smooth(1 - Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z) / (3.4 * Math.sqrt(b.hip)))
    s.hips(0, (-0.17 + 0.02 * k) * b.hip, (-0.2 + 0.1 * k) * b.hip).body(-0.28 + 0.3 * k, 0.5 + 0.75 * k, 0.04).chest(-0.02 + 0.2 * k, 0.3 + 1.15 * k).head(0.12, 1.5 * k)
    s.footL(0.45 * b.wide, 0.02, 0.44 * b.hip).soleL(-0.16 * (1 - k), 0.35 + 0.7 * k).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0.02, -0.55 + k).kneeR(-0.7 + 1.2 * k, 0, 1); s.armL(0.4, -0.5, 0.5).elbowL(0.6, -1, 0).armR(-0.85, 0.02, -0.25).elbowR(-0.3, -1, -0.4)
  },
  /** The legs reach for the ground as soon as it is near, one of them ahead, the further the faster he comes. The poser lays it over every flight that ends on his feet. */
  ready: (s, b, c) => { const v = Math.min(8, Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z)), k = smooth(v / 3), up = c.landing ? Math.max(0, c.landing.y - c.pos.y) /* over an edge, with a hand on it */ : 0; s.share(c.landing ? smooth(1.1 - c.landing.t / 0.17) : 0); s.footL(0.55 * b.wide, up + 0.004 * b.hip, (0.07 + 0.045 * v) * b.hip).soleL(mix(0.16, -0.06, k)).footR(-0.55 * b.wide, up + mix(0.004, 0.05, k) * b.hip, (0.012 * v - 0.07) * b.hip).soleR(mix(0.16, 0.5, k)) },
  /** Hurt: his weight on the good leg, a hand on his side, breathing hard. */
  sore: (s, b, c) => { const v = 0.03 * wave(c.tick / 60, 1.9); s.hips(0.3 * b.wide, -0.025 * b.hip, -0.03 * b.hip).body(0.06, 0, 0.05).chest(0.24 + v, 0, 0.13).head(0.25 + v, 0.08); s.handR(-1.12 * b.wide, (1.05 + v) * b.hip, -0.01 * b.hip).elbowR(-1, 0.1, -0.25).palmR(1, 0, 0); s.footL(0.6 * b.wide, 0, -0.03 * b.hip).soleL(0, 0.1).footR(-0.75 * b.wide, 0, 0.13 * b.hip).soleR(0, -0.25).kneeR(-0.25, 0, 1) },
  /** Out of breath: bent over, with his hands on his knees. */
  winded: (s, b, c) => { const v = 0.05 * wave(c.tick / 60, 1.5); s.hips(0, -0.09 * b.hip, -0.17 * b.hip).body(0.42).chest(0.95 + v).head(0.55 + v); s.handL(0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).handR(-0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).elbowL(1, -0.1, -0.5).elbowR(-1, -0.1, -0.5); s.footL(0.75 * b.wide, 0, -0.02 * b.hip).soleL(0, 0.2).kneeL(0.25, 0, 1).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0, -0.2).kneeR(-0.25, 0, 1) },
  // ---- low and narrow ----
  /** On hands and knees: a hand and the knee across from it come on together, the chest rolls with them. */
  on_knees: (s, b, c) => {
    // Under a very low roof he goes down on his elbows, with his chin on the floor.
    const m = b.hip / 0.932, low = smooth((0.98 - c.roof / m) / 0.18), L = 0.72 * m, thigh = 0.468 * b.footL, calf = 0.532 * b.footL, trunk = b.shoulder - b.hip, sway = Math.sin((c.phase - 0.1) * TAU), y = 0.055 * m, z = (0.96 + 0.3 * low) * trunk
    s.hips(0.03 * sway * m, thigh + 0.03 * m - b.hip, 0).body(1.32 + 0.24 * low, -0.07 * sway, 0.08 * sway).chest(1.22 + 0.44 * low, 0.12 * sway, -0.06 * sway).head(0.42 + 0.35 * low, 0.05 * sway)
    tread(c.phase, 0.62); s.footL(1.05 * b.wide, (0.02 + 0.05 * lifted) * m, L * gone - 0.98 * calf).soleL(1.5, 0.12).kneeL(0.08, -1, 0.35); tread(c.phase + 0.54, 0.6); s.handR(-1.15 * b.wide, y + 0.07 * m * lifted, z + L * gone).palmR(0, -1, 0.25 * lifted).elbowR(-0.35 - low, -0.2, -1)
    tread(c.phase + 0.5, 0.62); s.footR(-1.05 * b.wide, (0.02 + 0.05 * lifted) * m, L * gone - 0.98 * calf).soleR(1.5, -0.12).kneeR(-0.08, -1, 0.35); tread(c.phase + 0.04, 0.6); s.handL(1.15 * b.wide, y + 0.07 * m * lifted, z + L * gone).palmL(0, -1, 0.25 * lifted).elbowL(0.35 + low, -0.2, -1)
  },
  /** Sideways between two walls, belly drawn in, eyes on the way out. */
  squeeze: (s, b, c) => { const l = sideways(s, b, c, 0.02); s.body(-0.04, 0, -0.05 * l).chest(-0.08, 0.1 * l, -0.06 * l).head(0.06, 1.15 * l); s.handL(b.wide + 0.35 * b.handL, 0.94 * b.shoulder, 0.4 * b.handL).handR(-b.wide - 0.35 * b.handR, 0.94 * b.shoulder, 0.4 * b.handR).elbowL(1, -1, -0.2).elbowR(-1, -1, -0.2) },
  /** His back to a wall and nothing before his toes: he looks where he goes, and when he stands he looks down. */
  sidle: (s, b, c) => {
    const l = sideways(s, b, c, -0.05), t = c.tick / 60, still = l ? 0 : 1, fear = 0.012 * Math.sin(33 * t) * still; s.body(-0.05 + fear).chest(-0.1 - fear, 0.08 * l).head(0.02 + 0.4 * still * (0.5 + 0.5 * wave(t, 2.6)), 1.2 * l + 0.25 * still * wave(t, 3.9))
    s.handL(b.wide + 0.8 * b.handL, 0.8 * b.shoulder, -0.12 * b.hip).handR(-b.wide - 0.8 * b.handR, 0.8 * b.shoulder, -0.12 * b.hip).elbowL(0.4, -1, 0).elbowR(-0.4, -1, 0).palmL(0, 0, -1).palmR(0, 0, -1)
  },
  /** Down from a trick and still standing: arms up, chest out. */
  proud: (s, b, c) => { const w = 0.04 * wave(c.tick / 60, 0.8); s.hips(0, -0.015 * b.hip, 0).body(-0.05).chest(-0.16).head(-0.2); armR(s, 2.75, 0.62 + w).elbowR(-1, 0, -0.1); armL(s, 2.75, 0.62 - w).elbowL(1, 0, -0.1) },
  // ---- in the air ----
  /** Rolled up, hands at his shins. */
  tuck: (s, b) => { s.hips(0, 0.04 * b.hip, -0.12 * b.hip).body(0.15).chest(0.9).head(1.1); s.handL(1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).handR(-1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3); s.footL(0.6 * b.wide, 0.66 * b.hip, 0.06 * b.hip).soleL(0.8).kneeL(0.25, 1, 0.8).footR(-0.6 * b.wide, 0.62 * b.hip, 0.04 * b.hip).soleR(0.9).kneeR(-0.25, 1, 0.8) },
  /** A jump, by u. He goes off his right foot: the left knee is thrown up and the right arm with it, the other leg follows. At a run it is a stride through the air, on the spot both arms swing up. */
  leap: (s, b, c, u) => {
    const h = b.hip, v = Math.min(1, pace(s, b)), up = part(u, -0.12, 0.26), top = part(u, 0.18, 0.55), down = part(u, 0.5, 0.95), w = 0.05 * wave(c.body.t, 0.5)
    s.hips(0, 0, 0).body(mix(0.02, 0.1, v) + 0.04 * down, 0, 0).chest(mix(-0.06, 0.02, v) + 0.1 * down, mix(0.32 * v, 0.05, top), 0).head(0.1 * down)
    armR(s, mix(mix(-0.5, 2.5, up), mix(1.7, 1.45, v), top) + w, mix(0.25, mix(1.05, 0.75, v), top) + 0.15 * down, mix(0.8, 0.9, top)).elbowR(-0.8, -0.8, -0.3)
    armL(s, mix(mix(-0.5, mix(2.4, -0.9, v), up), mix(1.6, -0.15, v), top) - w, mix(0.25, 1.0, top) + 0.2 * down, mix(0.8, 0.9, top)).elbowL(0.8, -0.8, -0.3)
    s.footL(0.5 * b.wide, mix(mix(0.08, mix(0.3, 0.46, v), up), mix(0.16, 0.28, v), down) * h, mix(mix(-0.05, mix(0.1, 0.16, v), up), mix(0.06, 0.34, v), down) * h).soleL(mix(0.5, 0.15, up)).kneeL(0.2, 0.3, 1)
    s.footR(-0.5 * b.wide, mix(mix(0.03, mix(0.2, 0.34, v), top), 0.2, down) * h, mix(mix(mix(-0.05, -0.36, v), mix(-0.1, -0.46, v), top), mix(-0.04, -0.2, v), down) * h).soleR(mix(0.95, 0.7, down)).kneeR(-0.2, 0, 1)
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
    s.footR(-0.4 * b.wide, mix(mix(0.02, 0.06, up), 0.42, top) * (1 - 0.4 * down) * h, mix(mix(-0.05, -0.2, up), -0.36, top) * (1 - 0.5 * down) * h).soleR(mix(1.1, 0.8, down)).kneeR(-0.2, 0, 1)
  },
  /** The turn over his head, by u: arms thrown up, knees to the chest and hands at the shins while he goes round quickly, then wide open for the ground. */
  flip: (s, b, _c, u) => {
    const h = b.hip, k = part(u, 0.08, 0.32) * (1 - part(u, 0.6, 0.86)), o = part(u, 0.5, 0.9), y = b.shoulder + mix(0.92, 0.3, o) * b.handL, x = b.wide + mix(0.22, 0.86, o) * b.handL, z = mix(0.12, 0.05, o) * h, out = 0.3 * h * Math.sin(Math.PI * k)
    s.hips(0, 0.04 * k * h, -0.12 * k * h).body(mix(-0.04, 0.15, k)).chest(mix(-0.12, 0.9, k)).head(mix(-0.2, 1.05, k))
    s.handL(mix(x, 1.05 * b.wide, k), mix(y, 0.84 * h, k), mix(z, 0.36 * h, k) + out).handR(-mix(x, 1.05 * b.wide, k), mix(y, 0.84 * h, k), mix(z, 0.36 * h, k) + out).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3)
    s.footL(0.6 * b.wide, mix(0.02, 0.66, k) * h, mix(mix(-0.02, 0.1, o), 0.06, k) * h).soleL(mix(0.7, 0.85, k)).kneeL(0.25, k, 0.8).footR(-0.6 * b.wide, mix(0.06, 0.62, k) * h, mix(mix(-0.1, -0.04, o), 0.04, k) * h).soleR(0.9).kneeR(-0.25, k, 0.8)
  },
  /** Straight up like a rocket, by u: both arms over his head and his toes pointed, then wide open. */
  soar: (s, b, c, u) => {
    const h = b.hip, up = part(u, -0.05, 0.16), o = part(u, 0.5, 0.86), w = 0.06 * wave(c.body.t, 0.4); s.hips(0, 0.02 * h, 0).body(-0.06 * up + 0.08 * o).chest(-0.16 * up + 0.14 * o).head(-0.35 * up + 0.4 * o)
    armR(s, mix(mix(0.2, 3.05, up), 1.5, o) + w, mix(0.3, mix(0.1, 1.1, o), up), 0.97).elbowR(-1, 0, 0.2); armL(s, mix(mix(0.2, 3.0, up), 1.2, o) - w, mix(0.3, mix(0.12, 1.15, o), up), 0.97).elbowL(1, 0, 0.2)
    s.footL(0.3 * b.wide, mix(0.03, 0.2, o) * h, mix(0, 0.14, o) * h).soleL(mix(1.05, 0.3, o)).kneeL(0.2, 0, 1).footR(-0.3 * b.wide, mix(0.05, 0.16, o) * h, mix(-0.06, -0.14, o) * h).soleR(mix(1.1, 0.7, o)).kneeR(-0.2, 0, 1)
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
  whirl: (s, b, c) => {
    const h = b.hip, w = 0.12 * wave(c.body.t, 0.45); s.hips(0, 0.02 * h, 0).body(0.03, 0, 0.05).chest(-0.06, -0.3).head(0, -0.35); armR(s, 1.35, 1.32 + w).elbowR(-0.2, -1, -0.3); armL(s, 1.35, 1.32 - w).elbowL(0.2, -1, -0.3)
    s.footL(0.1 * b.wide, 0.05 * h, 0).soleL(0.55).footR(-0.75 * b.wide, 0.4 * h, -0.02 * h).soleR(0.7).kneeR(-1, 0.1, 0.7)
  },
  /** The same as a leap, by u: he winds himself up over his head, and opens on the way down. */
  twirl: (s, b, c, u) => {
    const h = b.hip, up = part(u, 0, 0.3) * (1 - part(u, 0.5, 0.78)), w = 0.1 * wave(c.body.t, 0.3); s.hips(0, 0.02 * h, 0).body(-0.03).chest(-0.1).head(-0.18 * up)
    armR(s, mix(1.45, 3.0, up), mix(1.3 + w, 0.14, up), 0.96).elbowR(-1, 0, 0.2); armL(s, mix(1.45, 3.0, up), mix(1.3 - w, 0.14, up), 0.96).elbowL(1, 0, 0.2)
    s.footL(0.15 * b.wide, 0.03 * h, 0.02 * h).soleL(1.05).footR(mix(-0.6, 0.1, up) * b.wide, mix(0.3, 0.1, up) * h, mix(-0.12, -0.05, up) * h).soleR(1.05).kneeR(mix(-0.7, -0.1, up), 0.1, 1)
  },
  /** Off somebody's head, by u: his knees give way on it, then he is thrown up. */
  tread: (s, b, c, u) => { STANCES.leap(s, b, c, u, 0); const k = 1 - part(u, 0.02, 0.2), h = b.hip; if (k > 0) { s.footL(0.55 * b.wide, mix(0.3, 0.52, k) * h, 0.14 * h).soleL(mix(0.2, 0, k)).kneeL(0.5, 0.2, 1).footR(-0.55 * b.wide, mix(0.2, 0.52, k) * h, mix(-0.1, 0.02, k) * h).soleR(mix(0.7, 0, k)).kneeR(-0.5, 0.2, 1) } },
  /** Seat first, knees up, fists out: the turn over his head before it is done by formula. */
  pound: (s, b, c, u, tall) => {
    if (c.body.beat === 'turn') { STANCES.tuck(s, b, c, u, tall); return } const w = 0.05 * wave(c.body.t, 0.17)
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
  stumble: (s, _b, c) => { const t = c.body.t, k = smooth(t / 0.07) * (1 - smooth((t - 0.22) / 0.26)), w = Math.sin(17 * t); s.chest(0.2 + 1.15 * k, 0.22 * w * k).head(0.1 - 0.1 * k); s.armL(0.5, -0.25 + 0.45 * w * k, 0.35 + 0.5 * k).armR(-0.5, -0.25 - 0.45 * w * k, 0.35 + 0.5 * k).elbowL(1, -0.6, -0.4).elbowR(-1, -0.6, -0.4) },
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
    const v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), t = c.body.t, q = Math.max(-0.4, Math.min(0.4, 0.14 * c.turn)), joy = smooth((v - 9) / 3), jolt = 0.02 * b.hip * Math.min(1, v / 8) * (Math.sin(31 * t) + Math.sin(19 * t)), w = 0.1 * wave(t, 0.5), T = b.shoulder - b.hip, y = (0.15 + 0.5 * (1 - smooth((t - 0.06) / 0.24)) /* his legs come through under him before he sits */) * b.hip + jolt, up = Math.atan(c.floor.grade) /* his back stays as it would be on the level */
    s.hips(0, y - b.hip, -0.06 * b.hip).body(-0.38 + 0.45 * up, 0, -0.6 * q).chest(-0.18 + 0.75 * up + 0.05 * w, 0.4 * q, -0.9 * q).head(0.2 + 0.85 * up, 0.6 * q, -0.4 * q); const hand = (a: number, up: number) => y + (a * T + up * b.handL) * joy + (1 - joy) * 0.05 * b.hip
    s.handL(2.5 * b.wide + 0.25 * b.handL * joy, hand(1, 0.75 + w) + 0.3 * Math.max(0, -q) * b.hip, -0.3 * b.hip * (1 - 0.6 * joy)).handR(-2.5 * b.wide - 0.25 * b.handR * joy, hand(1, 0.75 - w) + 0.3 * Math.max(0, q) * b.hip, -0.3 * b.hip * (1 - 0.6 * joy)).elbowL(1, 0, -0.6).elbowR(-1, 0, -0.6)
    s.footL(0.9 * b.wide, 0.05 * b.hip - jolt, 0.83 * b.footL).soleL(-0.5, 0.1).kneeL(0.25, 1, 0.2).footR(-0.95 * b.wide, 0.02 * b.hip + jolt, 0.68 * b.footR).soleR(-0.3, -0.1).kneeR(-0.25, 1, 0.2)
  },
  /** Hot, hot, hot: elbows out, hands that shake. On the spot he hops from one foot to the other. */
  hot_foot: (s, b, c) => { const t = c.body.t, w = Math.sin(23 * t), a = c.going ? Math.sin(c.phase * TAU) : hops(s, b, t); s.chest(0.2, 0.2 * a, 0.08 * a).head(0.3, -0.2 * a); s.armL(0.62, 0.02 + 0.3 * Math.max(0, a) + 0.08 * w, 0.48).armR(-0.62, 0.02 + 0.3 * Math.max(0, -a) - 0.08 * w, 0.48).elbowL(1, -0.3, -0.5).elbowR(-1, -0.3, -0.5) },
  /** On fire: his arms beat about over his head. */
  ablaze: (s, b, c) => { const t = c.body.t, p = Math.sin(15 * t), q = Math.cos(12.5 * t), a = c.going ? Math.sin(c.phase * TAU) : hops(s, b, t); s.chest(0.12 + 0.1 * q, 0.35 * a, 0.12 * p).head(-0.15 + 0.15 * p, 0.3 * q); s.armL(0.34 + 0.3 * p, 0.78, 0.38 * q).armR(-0.34 + 0.3 * q, 0.78, -0.38 * p).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3) },
  startle: (s, b, c) => { s.film(STARTLED, b, c, c.body.t / c.body.seconds) },
  /** Over his right shoulder, while the legs go on. */
  look_back: (s, _b, c, u) => { const j = c.job, k = j?.beat === 'turn' ? smooth(u) : j?.beat === 'back' ? 1 - smooth(u) : 1; s.share(k).chest(0.12, -0.7).head(0.06, -1.7) },
  /** Up to his hips in water: elbows out, hands over it. */
  wade: (s, _b, c) => { const a = Math.sin(c.phase * TAU), k = c.going ? 1 : 0.2; s.chest(0.12, 0.3 * a * k, 0.1 * a * k).head(0.08, -0.15 * a * k); s.armL(0.68, -0.32 + 0.1 * a * k, 0.4 - 0.25 * a * k).armR(-0.68, -0.32 - 0.1 * a * k, 0.4 + 0.25 * a * k).elbowL(0.5, -1, -0.5).elbowR(-0.5, -1, -0.5) },
  /** A forearm before his eyes against the wind. */
  shield: (s, _b, c) => { const w = 0.05 * wave(c.tick / 60, 0.31); s.head(0.42).armR(0.18, 0.38 + w, 0.42).elbowR(-1, -0.35, 0.3) },
  // ---- in the water: there his place is that of his hips, and not of his feet ----
  /** Over the strokes of a recording: he leans into the turns. The crawl was recorded as if he stood. */
  swim: (s, b, c) => { s.whole(0, 0, -0.1 * Math.max(-3, Math.min(3, c.turn)), 0, 0, c.asked < 2 ? 0 : -1.02 * b.hip) },
  /** Nose first the way he goes. Who only drifts hangs upright. */
  under: (s, b, c) => { const v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), rests = c.asked < 0.2 && v * v < 0.5 && Math.abs(c.vel.y) < 1; if (rests) s.whole(0.15, 0, 0.05 * wave(c.tick / 60, 3.1), 0, 0, -1.05 * b.hip); else s.whole(Math.atan2(-c.vel.y, Math.max(0.5, v, 0.7 * c.asked)), 0, -0.14 * Math.max(-3, Math.min(3, c.turn))) },
  /** Stretched out behind his hands, along the way he goes. */
  dive_in: (s, b, c) => {
    const T = b.shoulder - b.hip, v = Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z), w = 0.05 * wave(c.body.t, 0.45) * b.hip; s.hips(0, -b.hip, 0).body(1.52).chest(1.5).head(1.25); s.handL(0.35 * b.wide, 0.05 * b.hip, T + 0.96 * b.handL).handR(-0.35 * b.wide, 0.07 * b.hip, T + 0.94 * b.handR).elbowL(1, 0.3, 0).elbowR(-1, 0.3, 0)
    s.footL(0.4 * b.wide, w - 0.08 * b.hip, -0.995 * b.footL).soleL(2.9, 0.05).kneeL(0.2, -1, 0).footR(-0.4 * b.wide, -w - 0.08 * b.hip, -0.995 * b.footR).soleR(2.9, -0.05).kneeR(-0.2, -1, 0).whole(Math.atan2(-c.vel.y, Math.max(0.5, v)))
  },
  /** Straight down with his arms up, wrapped in bubbles. */
  plunge_in: (s, b, c) => {
    const t = c.body.t, k = smooth(t / 0.4), w = 0.16 * wave(t, 0.7) * k; s.hips(0, -1.05 * k * b.hip, 0).body(0.05 + 0.1 * k).chest(0.02 + 0.12 * k).head(-0.05 - 0.15 * k); s.armL(0.4 + 0.42 * k, 0.88 - 0.25 * k + w, 0.05).armR(-0.4 - 0.42 * k, 0.88 - 0.25 * k - w, 0.05).elbowL(1, 0, -0.3).elbowR(-1, 0, -0.3)
    const y = -1.05 * k * b.hip; s.footL(0.55 * b.wide, y + (0.02 + 0.16 * k) * b.hip, (0.03 + 0.2 * k) * b.hip).soleL(0.9).kneeL(0.2, 0.2, 1).footR(-0.55 * b.wide, y + 0.04 * b.hip, -0.12 * k * b.hip).soleR(1).kneeR(-0.2, 0.2, 1)
  },
  /** As flat as a board, arms and legs spread; then he drifts, limp. */
  belly_flop: (s, b, c) => {
    const T = b.shoulder - b.hip, k = smooth((c.body.t - 0.12) / 0.4), w = 0.03 * wave(c.body.t, 1.1) * b.hip; s.hips(0, (0.02 - 0.05 * k) * b.hip - b.hip, 0).body(1.55 - 0.05 * k).chest(1.4 + 0.15 * k).head(1 + 0.5 * k); s.handL(b.wide + (0.8 - 0.25 * k) * b.handL, (0.05 - 0.2 * k) * b.hip, T * (1.1 - 0.1 * k) + w).handR(-b.wide - (0.8 - 0.3 * k) * b.handR, (0.05 - 0.22 * k) * b.hip, T * (1.15 - 0.1 * k) - w).elbowL(0.3, 1, -0.4).elbowR(-0.3, 1, -0.4)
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
  /** Out of that over his shoulders, by the time it takes: he folds into a ball, and out of it onto one foot. The turn itself is made by formula. */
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
    const w = 0.012 * wave(c.body.t, 0.4), v = 0.05 * wave(c.body.t, 1.2), d = b.round
    s.hips(0, -0.04 * b.hip, -0.12 * d).body(-0.1, 0.18).chest(-0.02, 0.34, v).head(0.42, 0.75); s.handL(0.7 * b.wide, b.shoulder + 0.52 * b.handL + w, d - 0.07 * b.handL).handR(-1.3 * b.wide, b.shoulder - 0.2 * b.handR - w, d - 0.07 * b.handR).palmL(0, 0, 1).palmR(0, 0, 1).elbowL(1, -0.3, -0.4).elbowR(-1, -0.6, -0.3)
    s.footL(0.55 * b.wide, 0.42 * b.hip, 0.5 * d).soleL(-0.95).kneeL(0.7, 0.3, 1).footR(-0.6 * b.wide, 0.08 * b.hip, 0.42 * d).soleR(-0.8).kneeR(-0.5, 0, 1)
  },
  /** Two steps straight up a wall: he leans back from it, and his arms go up one after the other for what is over him. */
  runs_up: (s, b, c, u) => { const { beat } = c.body, k = beat === 'one' ? 0 : beat === 'two' ? smooth(u) : 1; if (beat === 'up') { s.body(-0.05).chest(0).head(-0.4).armL(0.3, 0.9, 0.35).armR(-0.3, 0.9, 0.35); return } s.hips(0, 0.03 * b.hip, -0.13 * b.hip).body(-0.34).chest(-0.16, 0.2 - 0.4 * k).head(-0.25); s.armL(0.32, 0.1 + 0.8 * k, 0.75).armR(-0.32, 0.85 - 0.5 * k, 0.6) },
  /** Under hands that hold an edge. With a wall before him his feet are against it and his knees go out; over nothing his legs hang loose and swing after his own speed. */
  hang: (s, b, c) => {
    const t = c.body.t, v = wave(t, 3.4), w = wave(t, 3.4, 0.2), x = c.vel.x * Math.cos(c.yaw) - c.vel.z * Math.sin(c.yaw), d = b.round
    if (c.holds.footL || c.holds.footR) { s.hips(0.016 * v * b.hip, (0.02 + 0.008 * w) * b.hip, -0.11 * b.hip).body(-0.06, 0.05 * v, 0.03 * v).chest(0.04, 0.06 * w - 0.12 * x, 0.02 * v).head(-0.3, 0.12 * w - 0.55 * x); s.footL(1.3 * b.wide, 0.36 * b.hip, 0.7 * d).kneeL(0.9, 0.3, 0.75).footR(-1.3 * b.wide, 0.3 * b.hip, 0.7 * d).kneeR(-0.9, 0.3, 0.75); return }
    const k = 0.05 * x; s.head(-0.25, -0.5 * x); s.footL(0.5 * b.wide - k, 0.1 * b.hip, d * (0.1 + 0.25 * v)).soleL(0.6).footR(-0.5 * b.wide - k, 0, d * (-0.05 - 0.25 * w)).soleR(0.7)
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
  under_bars: (s, b, c) => { const v = clamp((c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw)) / 2), w = wave(c.body.t, 2.4), k = 0.1 * wave(c.body.t, 0.72) * v; s.hips(0, 0.02 * b.hip, -0.03 * b.hip).body(0.06 * v).head(-0.22 + 0.2 * v); s.footL(0.5 * b.wide, 0.2 * b.hip, (-0.1 * v + 0.04 * w + k) * b.hip).soleL(0.7).kneeL(0.1, 0, 1).footR(-0.5 * b.wide, 0.13 * b.hip, (-0.16 * v - 0.04 * w - k) * b.hip).soleR(0.8).kneeR(-0.1, 0, 1) },
  /** Round a bar: his legs whip up ahead of him as he swings up, and trail where he comes down; hanging still they are a little bent. */
  round_bar: (s, b, c, _u, tall) => {
    const h = c.holds.handL?.grip.host, at = h && !('matrix' in h) ? h._ob.position : undefined, S = Math.sin(c.yaw), C = Math.cos(c.yaw), z = at ? (c.pos.x - at.x) * S + (c.pos.z - at.z) * C : 0, y = at ? c.pos.y + (c.body.move.look.about ?? 0.56) * tall - at.y : -1, a = Math.atan2(z, -y), w = clamp((z * c.vel.y - y * (c.vel.x * S + c.vel.z * C)) / Math.max(0.1, z * z + y * y) / 5.5), way = w < 0 ? -1 : 1, on = Math.abs(w); s.lean(-a * smooth(5 * c.body.t) /* his hands are there first */)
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
  /** Sideways on a rail, low, arms out for balance. */
  rail_stand: (s, b, c) => {
    const v = wave(c.body.t, 1.6), w = wave(c.body.t, 1.6, 0.1)
    s.hips(0.05 * b.hip * v, (-0.27 + 0.02 * wave(c.body.t, 0.8)) * b.hip, 0).body(0.16, 1.05, 0.05 * v).chest(0.2, 0.75, 0.1 * w).head(0.05, 0.1); s.armR(-0.84, 0.12 + 0.16 * w, 0.38).armL(0.84, 0.3 - 0.16 * w, -0.32).elbowL(0, -1, -0.2).elbowR(0, -1, 0.2)
    s.footR(0, 0, 0.46 * b.hip).soleR(0, 0.75).kneeR(0.6, 0, 1).footL(0, 0, -0.42 * b.hip).soleL(0, 1.35).kneeL(1, 0, -0.35)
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
  sweep: (s, b, c) => {
    const w = Math.cos((c.job?.u ?? 0) * Math.PI + (c.job?.beat === 'back' ? Math.PI : 0)), x = 0.34 * b.hip * w, h = b.hip
    s.hips(0.04 * h * w, -0.07 * h, -0.05 * h).body(0.2, 0.24 * w).chest(0.36, 0.6 * w).head(0.55, 0.3 * w); s.handL(0.1 * h + x * 0.4, b.shoulder - 0.13 * h, 0.34 * h).handR(-0.05 * h + x, 0.95 * h, 0.5 * h).elbowL(1, -0.6, -0.2).elbowR(-1, -0.6, -0.2); s.footL(0.62 * b.wide, 0, 0.2 * h).footR(-0.7 * b.wide, 0, -0.16 * h).soleR(0, -0.35)
  },
}

/** Radians that a finger is bent at each of its joints, from the palm outwards; how much more each finger has than the one before it; how far they are spread; and the thumb: down, and across the palm. */
interface Hand { bend: readonly [number, number, number]; more?: number; spread?: number; thumb: readonly [number, number]; /** The first finger stays straight. */ but?: boolean }
/** Shapes of a hand. They lie over the clips, which nearly all have fists. */
export const PALMS: Record<Exclude<Palm, 'clip'>, Hand> = {
  loose: { bend: [0.28, 0.42, 0.26], more: 0.08, spread: 0.03, thumb: [0.25, 0.1] }, flat: { bend: [0.02, 0.05, 0.03], spread: 0.09, thumb: [0.05, -0.25] }, brush: { bend: [-0.24, 0.06, 0.04], more: 0.03, spread: 0.11, thumb: [-0.12, -0.2] },
  hook: { bend: [0.35, 1.25, 0.75], thumb: [0.35, 0.15] }, bar: { bend: [1.05, 1.15, 0.7], thumb: [0.75, 0.55] }, fist: { bend: [1.35, 1.45, 0.95], thumb: [0.7, 0.7] }, point: { bend: [1.3, 1.4, 0.9], thumb: [0.6, 0.6], but: true },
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
