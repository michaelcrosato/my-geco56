// Poses by hand, worked out live for each body, alone or over a clip for the parts they name: what nobody recorded. One says where hands
// and feet are and how the trunk is turned, and the joints between follow, so it fits a goblin and a knight. Metres and radians, in the
// axes of the model: x to his left, y up, z ahead, from the ground between his feet. Written for the right side; in the mirror it is turned by itself.
//   skid: (s, b) => { s.hips(0, -0.2 * b.hip, -0.1); s.body(-0.3, 0, 0); s.footL(0.1, 0, 0.5); s.armR(-0.6, 0, -0.5) }
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import type { Table } from './clips'
import type { Cue } from './cue'
import type { Palm } from './move'
import { B, blend, reach, type BodyPose, type Pose } from './pose'

const HIPS = 0, BODY = 1, CHEST = 2, HEAD = 3, HAND = 4, ARM = 6, FOOT = 8, SOLE = 10, ELBOW = 12, KNEE = 14, PALM = 16, FIELDS = 18
/** What a stance says. It is filled in anew on every frame; what it leaves out stays as the clip under it has it, or at rest. */
export class Posture {
  /** @internal */ readonly v = new Float32Array(FIELDS * 3); /** @internal */ readonly set = new Uint8Array(FIELDS); private side = 1; /** @internal */ part = 1
  /** @internal */ begin(mirrored: boolean) { this.set.fill(0); this.side = mirrored ? -1 : 1; this.part = 1; return this }
  /** How much of it shows over the clip, 0..1. */ share(k: number) { this.part = k < 0 ? 0 : k > 1 ? 1 : k; return this }
  private put(k: number, x: number, y: number, z: number) { const o = k * 3; this.v[o] = x; this.v[o + 1] = y; this.v[o + 2] = z; this.set[k] = 1; return this }
  private place(k: number, left: boolean, x: number, y: number, z: number) { return this.put(k + (left === this.side > 0 ? 0 : 1), x * this.side, y, z) }
  private turn(k: number, ahead: number, left: number, side: number) { return this.put(k, ahead, left * this.side, side * this.side) }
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
  /** Which way a palm looks, with its fingers up. Without it the hand goes on where the forearm points. */ palmL(x: number, y: number, z: number) { return this.place(PALM, true, x, y, z) }
  palmR(x: number, y: number, z: number) { return this.place(PALM, false, x, y, z) }
}
/** b: measures of the body in metres. c: the record of the step, for what depends on his speed or the slope. u: how far through its beat, or through the move if that has none, 0..1; what goes round goes by c.body.t. */
export type Stance = (s: Posture, b: BodyPose['size'], c: Cue, u: number) => void

const q = new Float32Array(16), LEVEL = new Float32Array([0, 0, 0, 1]), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3()
/** forward, left, right side: turned to his left last. */
function euler(v: Float32Array, k: number, o: number) { const a = v[k * 3] / 2, b = v[k * 3 + 1] / 2, c = v[k * 3 + 2] / 2, x = Math.sin(a), y = Math.sin(b), z = Math.sin(c), X = Math.cos(a), Y = Math.cos(b), Z = Math.cos(c); q[o] = x * Y * Z + X * y * z; q[o + 1] = X * y * Z - x * Y * z; q[o + 2] = X * Y * z - x * y * Z; q[o + 3] = X * Y * Z + x * y * z }
/** The turn of a hand whose palm looks somewhere, fingers up and a little out. At rest arms are held out to the sides and palms look down. */
function palm(v: Float32Array, o: number, aside: number) {
  _y.set(v[o], v[o + 1], v[o + 2]).normalize(); _x.set(0.3 * aside, 1, 0); _x.addScaledVector(_y, -_x.dot(_y)).normalize(); _m.makeBasis(_x, _y, _z.crossVectors(_x, _y))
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
  p.settle(ALL); if (part < 1) { for (const i of ALL) blend(under, i, p.q, i, part, p.q, i); p.hip.x = x + (p.hip.x - x) * part; p.hip.y = y + (p.hip.y - y) * part; p.hip.z = z + (p.hip.z - z) * part }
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
const pace = (b: BodyPose['size'], c: Cue) => Math.min(1.5, Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z) / (5.7 * Math.sqrt(b.hip)))
const TAU = Math.PI * 2, smooth = (x: number) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x) }, wave = (t: number, seconds: number, late = 0) => Math.sin((t / seconds + late) * TAU)
export const STANCES: Record<string, Stance> = {
  // ---- on the ground ----
  /** Leans back against his own speed: hips low and behind, one leg stretched ahead, the free arm out. */
  skid: (s, b, c) => {
    const k = smooth(1 - Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z) / (3.4 * Math.sqrt(b.hip)))
    s.hips(0, (-0.17 + 0.02 * k) * b.hip, (-0.2 + 0.1 * k) * b.hip).body(-0.28 + 0.3 * k, 0.5 + 0.75 * k, 0.04).chest(-0.02 + 0.2 * k, 0.3 + 1.15 * k).head(0.12, 1.5 * k)
    s.footL(0.45 * b.wide, 0.02, 0.44 * b.hip).soleL(-0.16 * (1 - k), 0.35 + 0.7 * k).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0.02, -0.55 + k).kneeR(-0.7 + 1.2 * k, 0, 1); s.armL(0.4, -0.5, 0.5).elbowL(0.6, -1, 0).armR(-0.85, 0.02, -0.25).elbowR(-0.3, -1, -0.4)
  },
  /** The legs reach for the ground as soon as it is near, one of them ahead, the further the faster he comes. The poser lays it over every flight that ends on his feet. */
  ready: (s, b, c) => { const v = Math.min(8, Math.sqrt(c.vel.x * c.vel.x + c.vel.z * c.vel.z)), k = smooth(v / 3); s.share(c.landing ? smooth(1.1 - c.landing.t / 0.17) : 0); s.footL(0.55 * b.wide, 0.004 * b.hip, (0.07 + 0.045 * v) * b.hip).soleL(mix(0.16, -0.06, k)).footR(-0.55 * b.wide, mix(0.004, 0.05, k) * b.hip, (0.012 * v - 0.07) * b.hip).soleR(mix(0.16, 0.5, k)) },
  /** Hurt: his weight on the good leg, a hand on his side, breathing hard. */
  sore: (s, b, c) => { const v = 0.03 * wave(c.tick / 60, 1.9); s.hips(0.3 * b.wide, -0.025 * b.hip, -0.03 * b.hip).body(0.06, 0, 0.05).chest(0.24 + v, 0, 0.13).head(0.25 + v, 0.08); s.handR(-1.12 * b.wide, (1.05 + v) * b.hip, -0.01 * b.hip).elbowR(-1, 0.1, -0.25).palmR(1, 0, 0); s.footL(0.6 * b.wide, 0, -0.03 * b.hip).soleL(0, 0.1).footR(-0.75 * b.wide, 0, 0.13 * b.hip).soleR(0, -0.25).kneeR(-0.25, 0, 1) },
  /** Out of breath: bent over, with his hands on his knees. */
  winded: (s, b, c) => { const v = 0.05 * wave(c.tick / 60, 1.5); s.hips(0, -0.09 * b.hip, -0.17 * b.hip).body(0.42).chest(0.95 + v).head(0.55 + v); s.handL(0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).handR(-0.95 * b.wide, 0.62 * b.hip, 0.13 * b.hip).elbowL(1, -0.1, -0.5).elbowR(-1, -0.1, -0.5); s.footL(0.75 * b.wide, 0, -0.02 * b.hip).soleL(0, 0.2).kneeL(0.25, 0, 1).footR(-0.75 * b.wide, 0, -0.02 * b.hip).soleR(0, -0.2).kneeR(-0.25, 0, 1) },
  /** Down from a trick and still standing: arms up, chest out. */
  proud: (s, b, c) => { const w = 0.04 * wave(c.tick / 60, 0.8); s.hips(0, -0.015 * b.hip, 0).body(-0.05).chest(-0.16).head(-0.2); armR(s, 2.75, 0.62 + w).elbowR(-1, 0, -0.1); armL(s, 2.75, 0.62 - w).elbowL(1, 0, -0.1) },
  // ---- in the air ----
  /** Rolled up, hands at his shins. */
  tuck: (s, b) => { s.hips(0, 0.04 * b.hip, -0.12 * b.hip).body(0.15).chest(0.9).head(1.1); s.handL(1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).handR(-1.05 * b.wide, 0.84 * b.hip, 0.36 * b.hip).elbowL(1, -0.2, -0.3).elbowR(-1, -0.2, -0.3); s.footL(0.6 * b.wide, 0.66 * b.hip, 0.06 * b.hip).soleL(0.8).kneeL(0.25, 1, 0.8).footR(-0.6 * b.wide, 0.62 * b.hip, 0.04 * b.hip).soleR(0.9).kneeR(-0.25, 1, 0.8) },
  /** A jump, by u. He goes off his right foot: the left knee is thrown up and the right arm with it, the other leg follows. At a run it is a stride through the air, on the spot both arms swing up. */
  leap: (s, b, c, u) => {
    const h = b.hip, v = Math.min(1, pace(b, c)), up = part(u, -0.12, 0.26), top = part(u, 0.18, 0.55), down = part(u, 0.5, 0.95), w = 0.05 * wave(c.body.t, 0.5)
    s.hips(0, 0, 0).body(mix(0.02, 0.1, v) + 0.04 * down, 0, 0).chest(mix(-0.06, 0.02, v) + 0.1 * down, mix(0.32 * v, 0.05, top), 0).head(0.1 * down)
    armR(s, mix(mix(-0.5, 2.5, up), mix(1.7, 1.45, v), top) + w, mix(0.25, mix(1.05, 0.75, v), top) + 0.15 * down, mix(0.8, 0.9, top)).elbowR(-0.8, -0.8, -0.3)
    armL(s, mix(mix(-0.5, mix(2.4, -0.9, v), up), mix(1.6, -0.15, v), top) - w, mix(0.25, 1.0, top) + 0.2 * down, mix(0.8, 0.9, top)).elbowL(0.8, -0.8, -0.3)
    s.footL(0.5 * b.wide, mix(mix(0.08, mix(0.3, 0.46, v), up), mix(0.16, 0.28, v), down) * h, mix(mix(-0.05, mix(0.1, 0.16, v), up), mix(0.06, 0.34, v), down) * h).soleL(mix(0.5, 0.15, up)).kneeL(0.2, 0.3, 1)
    s.footR(-0.5 * b.wide, mix(mix(0.03, mix(0.2, 0.34, v), top), 0.2, down) * h, mix(mix(mix(-0.05, -0.36, v), mix(-0.1, -0.46, v), top), mix(-0.04, -0.2, v), down) * h).soleR(mix(0.95, 0.7, down)).kneeR(-0.2, 0, 1)
  },
  /** Off an edge without a leap: his arms come up by themselves, one leg is still where it stepped into nothing. The faster he falls the more they row and kick for a hold that is not there, until the ground is near. */
  drop: (s, b, c) => {
    const h = b.hip, t = c.body.t, v = Math.min(1, pace(b, c)), k = smooth(t / 0.3), w = 0.12 * wave(t, 0.62), y = 0.12 * wave(t, 0.62, 0.3), f = part(-c.vel.y, 8, 13) * (c.landing ? part(c.landing.t, 0.05, 0.24) : 1), x = wave(t, 0.56), z = wave(t, 0.56, 0.25), n = c.landing ? 1 - part(c.landing.t, 0, 0.14) : 0 /* the air lifts his arms just before he is down */
    s.hips(0, 0, 0).body(0.05 * v + 0.03, 0, 0.05 * f * x).chest(0.1, 0.06 * v + 0.14 * f * z).head(mix(0.22, 0.34, f)); armR(s, mix(1.35 + w, 1.75 + 0.9 * x, f) + 0.3 * n, mix(mix(0.5, 1.12, k) + y, 1.02 + 0.42 * z, f) + 0.1 * n, 0.86).elbowR(-0.6, -0.9, -0.4); armL(s, mix(mix(0.4, 1.0, k) - w, 1.75 - 0.9 * z, f) + 0.9 * n, mix(mix(0.5, 1.2, k) - y, 1.02 + 0.42 * x, f) + 0.15 * n, 0.86).elbowL(0.6, -0.9, -0.4)
    s.footL(0.6 * b.wide, mix(mix(0.14, 0.26, k), 0.3 + 0.13 * z, f) * h, mix(mix(0.12, 0.2, v), 0.06 + 0.3 * x, f) * h).soleL(mix(0.25, 0.6, f)).kneeL(0.25, 0.2, 1).footR(-0.6 * b.wide, mix(mix(0.06, 0.16, k), 0.3 - 0.13 * z, f) * h, mix(mix(-0.08, -0.26, v), 0.02 - 0.3 * x, f) * h).soleR(0.75).kneeR(-0.25, 0, 1)
  },
  /** The second jump of a chain: one fist to the sky and the knee under it, stretched all the way, then both arms wide. */
  bound: (s, b, c, u) => {
    const h = b.hip, v = Math.min(1, pace(b, c)), up = part(u, -0.05, 0.22), top = part(u, 0.4, 0.66), down = part(u, 0.6, 0.95), w = 0.06 * wave(c.body.t, 0.45)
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
  tread: (s, b, c, u) => { STANCES.leap(s, b, c, u); const k = 1 - part(u, 0.02, 0.2), h = b.hip; if (k > 0) { s.footL(0.55 * b.wide, mix(0.3, 0.52, k) * h, 0.14 * h).soleL(mix(0.2, 0, k)).kneeL(0.5, 0.2, 1).footR(-0.55 * b.wide, mix(0.2, 0.52, k) * h, mix(-0.1, 0.02, k) * h).soleR(mix(0.7, 0, k)).kneeR(-0.5, 0.2, 1) } },
  /** Seat first, knees up, fists out: the turn over his head before it is done by formula. */
  pound: (s, b, c, u) => {
    if (c.body.beat === 'turn') { STANCES.tuck(s, b, c, u); return } const w = 0.05 * wave(c.body.t, 0.17)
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
  /** Up from there without haste, by the time it takes: his hands lift his chest, a foot comes under him, and he straightens on it. */
  push_up: (s, b, c) => {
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
  /** Under hands that hold an edge: the legs hang loose and swing after his own speed. */
  hang_legs: (s, b, c) => { const v = 0.12 * wave(c.body.t, 2.4), k = 0.03 * c.vel.x * Math.cos(c.yaw) - 0.03 * c.vel.z * Math.sin(c.yaw), d = b.round; s.footL(0.5 * b.wide - k, 0.1 * b.hip, d * (0.1 + v)).soleL(0.6).footR(-0.5 * b.wide - k, 0, d * (-0.05 - v)).soleR(0.7) },
  /** Sideways on a rail, low, arms out for balance. */
  rail_stand: (s, b, c) => {
    const v = wave(c.body.t, 1.6), w = wave(c.body.t, 1.6, 0.1)
    s.hips(0.05 * b.hip * v, (-0.2 + 0.02 * wave(c.body.t, 0.8)) * b.hip, 0).body(0.12, 1.05, 0.05 * v).chest(0.2, 0.75, 0.1 * w).head(0.05, 0.1); s.armR(-0.84, 0.12 + 0.16 * w, 0.38).armL(0.84, 0.3 - 0.16 * w, -0.32).elbowL(0, -1, -0.2).elbowR(0, -1, 0.2)
    s.footR(0, 0, 0.46 * b.hip).soleR(0, 0.75).kneeR(0.6, 0, 1).footL(0, 0, -0.42 * b.hip).soleL(0, 1.35).kneeL(1, 0, -0.35)
  },
  // ---- hands ----
  /** The near hand against something ahead. */
  push_one: (s) => { s.armR(-0.12, -0.12, 0.86).palmR(0, 0, 1).elbowR(-0.6, -1, 0) },
}

/** Radians that a finger is bent at each of its joints, from the palm outwards; how much more each finger has than the one before it; how far they are spread; and the thumb: down, and across the palm. */
interface Hand { bend: readonly [number, number, number]; more?: number; spread?: number; thumb: readonly [number, number] }
/** Shapes of a hand. They lie over the clips, which nearly all have fists. */
export const PALMS: Record<Exclude<Palm, 'clip'>, Hand> = {
  loose: { bend: [0.28, 0.42, 0.26], more: 0.08, spread: 0.03, thumb: [0.25, 0.1] }, flat: { bend: [0.02, 0.05, 0.03], spread: 0.09, thumb: [0.05, -0.25] },
  hook: { bend: [0.35, 1.25, 0.75], thumb: [0.35, 0.15] }, bar: { bend: [1.05, 1.15, 0.7], thumb: [0.75, 0.55] }, fist: { bend: [1.35, 1.45, 0.95], thumb: [0.7, 0.7] },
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
      const q = this.want[side * JOINTS + f * 3 + j]; if (f < 4) { q.setFromAxisAngle(Z, s * (mix(h.bend[j], FIST.bend[j]) + f * (h.more ?? 0) * (1 - tight))); if (!j) q.premultiply(_b.setFromAxisAngle(Y, s * (1.5 - f) * (h.spread ?? 0) * (1 - tight))) } else { q.setFromAxisAngle(X, mix(h.thumb[0], FIST.thumb[0]) * (j ? 0.8 : 0.5)); if (j < 2) q.premultiply(_b.setFromAxisAngle(Y, -s * mix(h.thumb[1], FIST.thumb[1]) * (j ? 0.5 : 1))) }
    }
  }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
