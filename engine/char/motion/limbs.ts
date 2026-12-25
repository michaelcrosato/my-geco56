// Four limbs that hold: a foot on the ground, a hand on a ledge, a rung, a wall or a door are the same. A limb is on a place in the space of
// a thing until its move lets go or it runs out. Only the way there is eased; the hold is exact, also when the thing moves or turns. When it
// gets tight the limb yields before the body does: a heel comes up, then the hips sink, then the foot lets go and catches up in the air; an
// arm stretches, then collarbone and chest go with it, then the hips, then it lets go.
//
// What solve() takes: the pose after joins and springs, in G and P. Of the legs only the feet count (P and G of foot and ball): whoever moves
// a hip or a foot takes the knee along in proportion and leaves the rest to this. What it leaves: G and P, right for all 22 bones. The turns
// in the parent (q) and hip stay as they were, so the bones have to be written from G.
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { clamp, damp, lerp, smooth, wrapAngle } from '../../core/math'
import { GROUPS } from '../../physics/physics'
import type { Cue, Hold } from './cue'
import { stepsAt } from './drive'
import { GAITS } from './gaits'
import type { Care } from './halves'
import type { Grip, LimbName, V3 } from './move'
import type { BodyPose } from './pose'

/** Bones by their number in every table and pose. All that hangs on a bone stands behind it in a row. */
export const B = { hips: 0, spine: 1, middle: 2, chest: 3, neck: 4, head: 5, shoulderL: 6, armL: 7, handL: 9, shoulderR: 10, armR: 11, handR: 13, thighL: 14, footL: 16, toeL: 17, thighR: 18, footR: 20, toeR: 21 } as const
/** What never changes in a body: each joint from the one it hangs on, and the place of the hips, at rest: upright, arms out to the sides, palms down. */
export interface Measures { readonly off: ArrayLike<number>; readonly hip: V3 }
/** Looks straight down at a place of the world as it is drawn, from so many metres over it to so many under it, for what holds a foot up, and fills in a grip on it. False: nothing there. */
export type Below = (at: V3, up: number, down: number, g: Grip) => boolean

const AHEAD = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0), xyz = (y = 0): V3 => ({ x: 0, y, z: 0 }), grip = (): Grip => ({ host: undefined, kind: 'point', at: xyz(), out: xyz(1), palm: 'flat' })
const put = (to: V3, v: V3) => { to.x = v.x; to.y = v.y; to.z = v.z }

// ---- places on things, as they are drawn ----
const _m = new Matrix4(), _n = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _h = new Vector3()
const by = (v: Vector3, m: Matrix4, place: boolean) => { const e = m.elements, { x, y, z } = v, w = place ? 1 : 0; return v.set(e[0] * x + e[4] * y + e[8] * z + e[12] * w, e[1] * x + e[5] * y + e[9] * z + e[13] * w, e[2] * x + e[6] * y + e[10] * z + e[14] * w) }
/** From the space of what a grip is on to the world, as it is drawn on this frame. Nothing: it is in the world already. */
function drawn(g: Grip): Matrix4 | null { const h = g.host; if (!h) return null; if ('matrix' in h) return _m.fromArray(h.matrix(true)); h._ob.updateWorldMatrix(true, false); return h._ob.matrixWorld }
const out = (g: Grip, m: Matrix4 | null, v: Vector3, place: boolean) => { if (!m) return v; const h = g.host!; if (!('matrix' in h)) v.divide(h.scale); return by(v, m, place) }
const into = (g: Grip, m: Matrix4 | null, v: Vector3, place: boolean) => { if (!m) return v; by(v, _n.copy(m).invert(), place); const h = g.host!; return 'matrix' in h ? v : v.multiply(h.scale) }
/** Where a grip is in the world on this frame. For rules: gripPlace in knobs.ts. */
export const gripDrawn = (g: Grip, to: Vector3) => out(g, drawn(g), to.set(g.at.x, g.at.y, g.at.z), true)
/** Which way something of a grip points on this frame: its out, or its along. */
export const wayDrawn = (g: Grip, way: V3, to: Vector3) => out(g, drawn(g), to.set(way.x, way.y, way.z), false)

// ---- limbs ----
/** What is left of a difference in place and speed: it dies away without a swing, alike at every rate of pictures. */
class Rest {
  readonly x = new Vector3(); readonly v = new Vector3()
  /** half: seconds until half of it is gone. */
  fade(dt: number, half: number) { const y = 1.678 / half, e = Math.exp(-y * dt), { x, v } = this, c = _f.copy(v).addScaledVector(x, y); x.addScaledVector(c, dt).multiplyScalar(e); v.addScaledVector(c, -y * dt).multiplyScalar(e) }
  clear() { this.x.set(0, 0, 0); this.v.set(0, 0, 0) }
}
export class Limb {
  /** Is it on its place, not only on the way there? */ held = false
  /** What it holds or goes to by name: a grip of a rule, a job or a habit. A foot on the ground needs none. */ grip: Grip | null = null
  /** Seconds since it set out, and seconds the way takes. */ t = 0; way = 0
  /** Seconds until it is back with the pose when it has let go. */ home = 0.12
  /** The step on which a rule sent it. */ private sent = -1
  constructor(readonly name: LimbName) {}
  /** Sets out for a place, is there after so many seconds and stays on it wherever that goes. Whoever fills in the same grip anew on every frame may call this again and again. */
  hold(g: Grip, seconds: number) { if (g !== this.grip) { this.grip = g; this.t = 0; this.held = false } this.way = seconds }
  drop(seconds = 0.12) { this.grip = null; this.home = seconds }
  /** @internal Heeds what the rules say of it. */
  heed(h: Hold | null, now: Cue, dt: number) {
    if (h) { if (h.from !== this.sent || h.grip !== this.grip) { this.sent = h.from; this.grip = null; this.hold(h.grip, h.way); this.t = Math.max(0, (now.tick - h.from) / 60 - dt) } } else if (this.sent >= 0) { this.sent = -1; this.drop() }
    if (this.grip) this.t += dt
  }
}
/** How a foot is moved: by the pose alone, by the round of a gait, on its place while he stands, or on a small step to where he stands now. */
const FREE = 0, GAIT = 1, STAND = 2, STEP = 3
class Foot extends Limb {
  mode = FREE; /** Frames in this mode. Below 0: nothing is known of it. */ age = -1

  // As the pose has it on this frame, in the world.
  /** Ball of the foot over the ground, and its speed. */ readonly asked = new Vector3(); readonly pace = new Vector3()
  /** Its heading, and how high its ball and its lowest point are over the floor of the model. */ head = 0; high = 0; low = 0
  /** In the model: the way from hip to ankle, its length, and on which side of it the knee is. */ readonly line = new Vector3(); long = 0; readonly knee = new Vector3()

  // As it is drawn, in the world.
  /** Its ball, and the speed of that. */ readonly ball = new Vector3(); readonly speed = new Vector3()
  /** Its ankle, its turn, and what was laid over the turn of the pose. */ readonly ankle = new Vector3(); readonly turn = new Quaternion(); readonly over = new Quaternion()
  /** What it is off the pose: place, and radians round. */ readonly rest = new Rest(); twist = 0

  // The ground that it is on or has left, and that on which it comes down next.
  here = grip(); next = grip(); /** Has it been on any? */ stood = false; /** Has a ray been cast on this swing, where, and did it meet anything? */ asks = false; readonly looked = new Vector3(); again = 0; told = false; /** It is a step up or down. */ rough = false; /** Metres it goes further, or less far, so that all of it has room there; and how much of that has been done. */ room = 0; moved = 0; /** Metres it is picked up over what is in its way. */ picked = 0
  /** Both as planes in the world, on this frame. */ readonly at = new Vector3(); readonly up = new Vector3(); readonly to = new Vector3(); readonly then = new Vector3()
  /** How much of the second counts already. */ mix = 0
  /** Its heading there, in the space of the ground. */ readonly toes = xyz()
  /** What it still lacks to its place when it has come down. */ readonly off = new Vector3()
  /** Seconds since it was on its place, and seconds that a small step takes. */ since = 0; last = 0.2
  /** It came down before its turn. */ early = false; /** The leg ran out: it is free until its next turn. */ gone = false; /** He has just landed: it has to come down within so many seconds. */ due = 0
  /** How far it is off where he stands now: from 1 on it steps after. */ far = 0
  /** How high the recording let it hover when it came down last. */ hover = 0
  constructor(name: LimbName, readonly first: number, readonly side: 0 | 1) { super(name) }
  clear() { this.mode = FREE; this.age = -1; this.held = this.stood = this.asks = this.told = this.early = this.gone = false; this.rest.clear(); this.off.set(0, 0, 0); this.twist = this.hover = this.due = this.far = this.room = this.moved = this.picked = 0 }
}
/** Height of a plane at x, z. */
const level = (p: V3, n: V3, x: number, z: number) => p.y - (n.x * (x - p.x) + n.z * (z - p.z)) / Math.max(0.3, n.y)
/** Share of a round that a foot is down at v m/s. */
const down = (v: number) => { let i = 1; while (i < GAITS.length - 1 && v > GAITS[i].at) i++; const a = GAITS[i - 1], b = GAITS[i]; return lerp(a.stand, b.stand, clamp((v - a.at) / (b.at - a.at))) }
/** Turns an ankle about the ball of its foot towards the hip until the leg is no longer than that, by so many radians at most: the heel comes up. Returns how many; _axis is what it turned about. */
function raise(ball: Vector3, ankle: Vector3, hip: Vector3, long: number, most: number) {
  if (ankle.distanceTo(hip) <= long) return 0; const a = _a.copy(ankle).sub(ball), h = _b.copy(hip).sub(ball), R = a.length(), D = h.length(), angle = Math.min(most, Math.acos(clamp(a.dot(h) / (R * D), -1, 1)) - Math.acos(clamp((R * R + D * D - long * long) / (2 * R * D), -1, 1))); if (!(angle > 0)) return 0
  _axis.crossVectors(a, h).normalize(); ankle.copy(a.applyAxisAngle(_axis, angle)).add(ball); return angle
}
const _way = grip(), _axis = new Vector3(), _hip = new Vector3(), _ankle = new Vector3(), _ball = new Vector3(), _side = new Vector3(), _u = new Vector3(), _w = new Vector3(), _x = new Vector3(), _t = new Quaternion(), _s = new Quaternion()

export class Limbs {
  readonly all: Record<LimbName, Limb>
  /** What the last frame came to, in metres: how far a foot that is down has slid, how deep a sole is under the ground, what a hand lacks to its hold. */ readonly seen = { slip: 0, under: 0, short: 0 }
  private readonly feet: readonly [Foot, Foot]
  /** The model in the world, and back; its place, turn, heading and size there; and the size of its legs against the flagship's. */
  private readonly m = new Matrix4(); private readonly undo = new Matrix4(); private readonly at = new Vector3(); private readonly turn = new Quaternion(); private yaw = 0; private s = 1; private k = 1
  /** Where in his round he is drawn, rounds a second, and the share of it that a foot is down. */ private phase = 0; private pace = 0; private stand = 1
  /** Metres a second he climbs beyond the slope he is on: stairs. */ private climb = 0; private height = 0
  private tick = -1; private last = 0; /** Nothing is remembered. */ private blank = true
  /** Metres the hips are lowered. */ private low = 0
  /** Learned from the last footfall, in the model: how far aside the ball comes down, and how far ahead of half the way that a foot stands. */ private wide: number; private fore: number
  /** Lengths of the bones, of a leg and of a foot from heel to ball; the ball over the ground at rest; the heel from the ankle. */
  private readonly len: Float32Array; private readonly leg: number; private readonly foot: number; private readonly sole: number; private readonly heel: Vector3
  constructor(private readonly body: Measures, private readonly below: Below) {
    const { off, hip } = body, ankle = hip.y + off[B.thighL * 3 + 1] + off[B.thighL * 3 + 4] + off[B.footL * 3 + 1], toe = Math.hypot(off[B.toeL * 3], off[B.toeL * 3 + 2])
    this.len = Float32Array.from({ length: 22 }, (_, i) => i ? Math.hypot(off[i * 3], off[i * 3 + 1], off[i * 3 + 2]) : 0); this.leg = this.len[B.footL] + this.len[B.footL - 1]; this.sole = ankle + off[B.toeL * 3 + 1]; this.heel = new Vector3(0, -ankle, -0.36 * toe); this.foot = 1.36 * toe
    this.wide = Math.abs(off[B.thighL * 3]); this.fore = 0.15 * this.leg
    this.feet = [new Foot('footL', B.thighL, 0), new Foot('footR', B.thighR, 1)]; this.all = { handL: new Limb('handL'), handR: new Limb('handR'), footL: this.feet[0], footR: this.feet[1] }
  }
  /** Forgets where everything was. */
  clear() { for (const f of this.feet) f.clear(); this.low = 0; this.tick = -1; this.blank = true }

  /** Lowers the hips once for all four, then heel, reach, wrist. alpha: how far the picture is between the step before and this one. */
  solve(p: BodyPose, now: Cue, dt: number, care: Care, alpha = 1) {
    if (now.still && now.tick !== this.tick || care > 1) { if (!this.blank) this.clear(); if (care > 1) return } const { blank } = this; this.blank = false
    const { m, turn, feet } = this; m.fromArray(p.at).decompose(this.at, turn, _a); this.s = _a.y; this.undo.copy(m).invert(); _a.copy(AHEAD).applyQuaternion(turn); this.yaw = Math.atan2(_a.x, _a.z); this.k = this.leg * this.s / 0.876
    const v = Math.hypot(now.vel.x, now.vel.z), n = now.tick - this.tick; if (n) { const d = (now.phase - this.last + 1) % 1 * 60 / n; this.pace = n > 0 && n < 8 && d > 0 && d < 4 ? d : stepsAt(v, 1.78 * this.k) / 2; this.last = now.phase; this.tick = now.tick }
    this.phase = (now.phase - (1 - alpha) * this.pace / 60 + 1) % 1; this.stand = down(v / Math.sqrt(this.k))
    const n0 = now.floor.out, rise = (this.at.y - this.height) / dt + (n0.x * now.vel.x + n0.z * now.vel.z) / Math.max(0.3, n0.y); this.climb = blank || now.on !== 'ground' ? 0 : damp(this.climb, clamp(rise, -4, 4), 8, dt); this.height = this.at.y
    const mode = now.on !== 'ground' || now.body.move.look.feet === 'free' ? FREE : now.going ? GAIT : STAND, [L, R] = feet
    // Who stands and has turned or been pushed steps after, one foot at a time, first the one that is further off.
    if (mode === STAND && L.held && R.held && Math.max(L.far, R.far) > 1) { const f = R.far > L.far ? R : L; f.mode = STEP; f.held = f.asks = f.told = false; f.since = 0; f.last = 0.2 + 0.1 * clamp(f.far / 6) }
    for (const f of feet) this.plan(f, p, now, dt, mode === STAND && f.mode === STEP ? STEP : mode)
    this.sink(p, dt, mode); this.seen.slip = this.seen.under = 0; for (const f of feet) this.bend(f, p, dt)
  }

  // ---- feet ----
  /** The leg as the pose has it. */
  private read(f: Foot, p: BodyPose) {
    const { G, P } = p, { s } = this, i = f.first * 3, { line, knee, turn } = f
    line.fromArray(P, i + 6).sub(_a.fromArray(P, i)); f.long = line.length(); line.divideScalar(f.long || 1); knee.fromArray(P, i + 3).sub(_a).addScaledVector(_b.copy(AHEAD).applyQuaternion(_q.fromArray(G, f.first * 4)), 0.015 * this.leg); knee.addScaledVector(line, -knee.dot(line))
    turn.fromArray(G, f.first * 4 + 8); f.high = P[i + 10] * s; f.low = Math.min(f.high - this.sole * s, (P[i + 7] + _a.copy(this.heel).applyQuaternion(turn).y) * s)
    turn.premultiply(this.turn); _a.copy(AHEAD).applyQuaternion(turn); f.head = Math.hypot(_a.x, _a.z) > 0.2 ? Math.atan2(_a.x, _a.z) : this.yaw
  }
  /** Where a foot goes on this frame: with the pose, or on its place. */
  private plan(f: Foot, p: BodyPose, now: Cue, dt: number, mode: number) {
    this.read(f, p); const { k, s } = this, round = (this.phase + f.side * 0.5) % 1, turn = mode === GAIT && round < this.stand, u = turn ? 0 : mode === GAIT ? (round - this.stand) / (1 - this.stand) : 1, left = (1 - round) / Math.max(0.5, this.pace)
    if (mode !== f.mode) { if (f.mode === FREE) f.due = 0.12; f.mode = mode; f.age = Math.min(f.age, 0); f.gone = f.asks = f.told = false } f.due -= dt; if (turn) f.early = false; else f.gone = false
    // As the pose has it; on the ground y counts from the ground that is there, wherever the foot is. In the air there is none.
    const S = by(_h.fromArray(p.P, f.first * 3 + 9), this.m, true); if (mode !== FREE) { this.ground(f, now, mode, u, left, S); f.moved = f.held ? 0 : damp(f.moved, f.room * smooth(0.1, 0.7, u), 25, dt); S.x += Math.sin(f.head) * f.moved; S.z += Math.cos(f.head) * f.moved; S.y = f.high - (mode === GAIT && !f.held ? f.hover * smooth(0.3, 1, u) : 0) } if (f.age > 0) f.pace.copy(S).sub(f.asked).divideScalar(dt); f.asked.copy(S)
    if (f.held) {
      // At a start it stands ahead of where the pose has it: there it stays until the pose comes past.
      const way = this.stay(f, mode, dt), waits = mode === GAIT && u < 0.25 && (f.at.x - S.x) * now.vel.x + (f.at.z - S.z) * now.vel.z > 0.12 * k * Math.hypot(now.vel.x, now.vel.z)
      if (mode !== FREE && (mode !== GAIT || (turn || f.early || waits) && !f.gone) && (mode !== STAND || f.low < 0.05 * k)) { f.age++; return }
      // It leaves its place: from there on the pose has it again, and what it is off that dies away.
      f.rest.x.copy(_b).setY(_b.y - this.under(f, _b, mode)).sub(S); f.twist = way; f.held = f.asks = f.told = f.early = false; f.since = f.age = 0; this.read(f, p)
    } else {
      f.since += dt; f.twist *= Math.exp(-15 * dt)
      // When something else moves it from now on, it goes on as it did for a moment. A frame later the speed of that is known, and what differs dies away too.
      if (f.age < 0) f.rest.clear(); else if (!f.age) { const x = f.rest.x.copy(f.ball).addScaledVector(f.speed, dt); x.y -= this.under(f, x, mode); x.sub(S) } else { if (f.age === 1) f.rest.v.copy(f.speed).sub(f.pace).clampLength(0, 12); f.rest.fade(dt, 0.045) }
    } f.age++
    if (mode === STEP) this.pass(f, S); else { _b.copy(S).add(f.rest.x); _b.y += this.under(f, _b, mode); this.lay(f, mode === FREE ? UP : _c.copy(f.up).lerp(f.then, smooth(0.2, 0.9, u)).normalize(), f.twist) } if (mode === FREE) return
    // It does not graze the ground on its way: until shortly before its turn it stays clear of it. Then it stands as soon as it is there.
    const heel = _c.copy(this.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle), soon = mode === STEP ? f.since > 0.6 * f.last : mode === GAIT ? turn || left < 0.07 : true, least = soon ? 0 : 0.03 * Math.max(1, k) * clamp(Math.hypot(_b.x - f.at.x, _b.z - f.at.z) / 0.025); if (f.rough || f.picked > 0) this.pick(f, heel, least, soon, dt); let over = Math.min(_b.y - this.sole * s - this.under(f, _b, mode), heel.y - this.under(f, heel, mode)); if (over < least) { _b.y += least - over; f.ankle.y += least - over; over = least }
    if (soon && !f.gone && (turn || over < 0.026 * k || mode === STEP && f.since >= f.last) || f.due > 0 && (mode === GAIT ? round > 0.7 && f.low < 0.3 * k : f.low < 0.4 * k)) {
      if (mode === GAIT) { f.early = !turn; f.hover = clamp(f.low, -0.1 * k, 0.12 * k); this.learn(f, p, now) } else f.mode = STAND; this.land(f, now)
    }
  }
  /** On steps and stones it is picked up over what is really there: under its ball, a little ahead of that, and under its heel. */
  private pick(f: Foot, heel: Vector3, least: number, soon: boolean, dt: number) {
    const ball = _b.y - this.sole * this.s, x = _b.x, z = _b.z, v = Math.hypot(f.speed.x, f.speed.z), far = soon || v < 0.5 ? 0 : 0.08 * this.k / v; let need = 0, now = 0
    for (let i = 0; i < 3; i++) { const y = i > 1 ? heel.y : ball; if (!i && !far) continue; if (i > 1) _d.copy(heel); else _d.set(x + (i ? 0 : f.speed.x * far), y, z + (i ? 0 : f.speed.z * far)); if (!this.below(_d, 0.5 * this.k, 0.1, _way)) continue; const n = gripDrawn(_way, _d).y + least - y; need = Math.max(need, n); if (i) now = Math.max(now, n) }
    f.picked = Math.max(damp(f.picked, need, need > f.picked ? 40 : 14, dt), now); if (f.picked < 1e-4) f.picked = 0; _b.y += f.picked; heel.y += f.picked; f.ankle.y += f.picked
  }
  /** Where it came down, for the next. */
  private learn(f: Foot, p: BodyPose, now: Cue) {
    const { P } = p, i = f.first * 3 + 9, v = Math.hypot(now.vel.x, now.vel.z); this.wide = Math.abs(P[i]); if (v < 0.2) return
    // Along the way he goes, which need not be the way he looks.
    _a.set(now.vel.x / v, 0, now.vel.z / v).applyQuaternion(_q.copy(this.turn).invert()); this.fore = clamp(P[i] * _a.x + P[i + 2] * _a.z - v * this.stand / Math.max(0.5, this.pace) / 2 / this.s, -0.3 * this.leg, 0.5 * this.leg)
  }
  /** Height of the ground under a foot that is at v: from what it left to what it comes down on. */
  private under(f: Foot, v: V3, mode: number) { return mode === FREE ? 0 : lerp(level(f.at, f.up, v.x, v.z), level(f.to, f.then, v.x, v.z), f.mix) }
  /** Finds both grounds of a foot, and how much of each counts: first up and then over, or over and then down. */
  private ground(f: Foot, now: Cue, mode: number, u: number, left: number, S: Vector3) {
    const floor = now.floor.out, { at, k } = this; if (f.stood) { const m = drawn(f.here); out(f.here, m, f.at.set(f.here.at.x, f.here.at.y, f.here.at.z), true); out(f.here, m, f.up.set(f.here.out.x, f.here.out.y, f.here.out.z), false) } else { f.at.copy(at); f.up.set(floor.x, floor.y, floor.z) } if (f.held) { f.mix = 0; return }
    // Where it comes down is known from its last footfall and his speed. One ray there; another only if he goes elsewhere.
    if (mode === GAIT) { const half = this.stand / Math.max(0.5, this.pace) / 2, go = half + left; by(_a.set(this.wide * (f.side ? -1 : 1), 0, 0), this.m, true); _a.x += now.vel.x * go; _a.z += now.vel.z * go; const v = Math.hypot(now.vel.x, now.vel.z) || 1; _a.x += now.vel.x / v * this.fore * this.s; _a.z += now.vel.z / v * this.fore * this.s } else _a.copy(S)
    const x = mode === STEP ? clamp(f.since / f.last) : u; this.plane(f, floor, x, S)
    if (u > 0.05 && (!f.asks || !f.told && f.since > f.again || Math.hypot(_a.x - f.looked.x, _a.z - f.looked.z) > (f.rough ? 0.05 : 0.15) * k)) { const y = this.under(f, S, mode); this.look(f, _a, floor, mode === GAIT ? this.climb * left : 0); this.plane(f, floor, x, S); f.rest.x.y += y - this.under(f, S, mode) }
  }
  /** The ground it comes down on, and how much of it counts already: by how far it has come, on steps first up and then over, or over and then down. */
  private plane(f: Foot, floor: V3, x: number, S: Vector3) {
    const { k } = this; if (f.told) { gripDrawn(f.next, f.to); wayDrawn(f.next, f.next.out, f.then); f.rough = Math.abs(level(f.to, f.then, f.at.x, f.at.z) - f.at.y) > 0.02 * k || f.then.dot(f.up) < 0.995 } else { f.to.copy(this.at); f.then.set(floor.x, floor.y, floor.z) }
    const dx = f.to.x - f.at.x, dz = f.to.z - f.at.z, d = dx * dx + dz * dz, s = f.told && d > 0.01 ? clamp(((S.x - f.at.x) * dx + (S.z - f.at.z) * dz) / d) : smooth(0, 1, x), y = level(f.to, f.then, S.x, S.z) - level(f.at, f.up, S.x, S.z)
    f.mix = clamp(s + Math.sin(Math.PI * s) * clamp(0.2 * k / (Math.abs(y) || 1)) * Math.sign(y))
  }
  /** One ray down where a foot will stand. rise: how much higher he will be then. */
  private look(f: Foot, at: Vector3, floor: V3, rise: number) {
    const { k } = this; f.asks = true; f.again = f.since + 0.05; f.looked.copy(at); f.room = 0; _d.copy(at).setY(level(this.at, floor, at.x, at.z) + rise); f.told = this.below(_d, k, 0.9 * k, f.next); if (!f.told) return
    // Much higher ground is for a foot only if it rises step by step from him to there, as stairs do. The top of a crate is not.
    const top = gripDrawn(f.next, f.to).y; wayDrawn(f.next, f.next.out, f.then); let y = top; const n = Math.ceil(Math.hypot(at.x - this.at.x, at.z - this.at.z) / (0.3 * k))
    for (let i = 1; i < n && f.told && y > level(this.at, floor, _d.x, _d.z) + 0.45 * k; i++) { _d.set(lerp(at.x, this.at.x, i / n), 0, lerp(at.z, this.at.z, i / n)); _d.y = level(this.at, floor, _d.x, _d.z) + rise * (1 - i / n); const was = y; f.told = this.below(_d, k, 0.9 * k, _way); y = gripDrawn(_way, _e).y; if (was - y > 0.45 * k) f.told = false }
    // On steps the whole foot needs room: a heel that would be in the step behind it goes further on, toes that would be in the next one stay back.
    if (!f.told || Math.abs(top - (f.stood ? level(f.at, f.up, at.x, at.z) : this.at.y)) < 0.03 * k) return; const heel = this.foot * this.s, back = this.edge(f, at, -heel), ahead = back ? 0 : this.edge(f, at, 0.4 * heel)
    if (back && Math.abs(this.over(f, at, heel + back)) < 0.03 * k) f.room = heel + back; else if (ahead) f.room = ahead - 0.4 * heel
  }
  /** How much higher than its own plane the ground is so many metres ahead of a foothold, along the foot. */
  private over(f: Foot, at: Vector3, far: number) { _d.set(at.x + Math.sin(f.head) * far, 0, at.z + Math.cos(f.head) * far); const y = _d.y = level(f.to, f.then, _d.x, _d.z); return this.below(_d, 0.5 * this.k, 0.5 * this.k, _way) ? gripDrawn(_way, _d).y - y : -1 }
  /** Where between a foothold and so many metres ahead of it the ground goes up by a step; 0 if it does not. */
  private edge(f: Foot, at: Vector3, far: number) { if (this.over(f, at, far) < 0.03 * this.k) return 0; let a = 0, b = far; for (let i = 0; i < 4; i++) { const c = (a + b) / 2; if (this.over(f, at, c) < 0.03 * this.k) a = c; else b = c } return a || 1e-3 * Math.sign(far) }
  /** Lays a turn about the ground, and its slope, over that of the pose, and puts the ankle over the ball that stands in _b. pitch: heel up. */
  private lay(f: Foot, n: V3, twist: number, pitch = 0) {
    const { off } = this.body, i = B.toeL * 3; f.over.setFromUnitVectors(UP, n as Vector3).multiply(_q.setFromAxisAngle(UP, twist)); f.turn.premultiply(f.over); if (pitch) f.turn.multiply(_q.setFromAxisAngle(_e.set(1, 0, 0), pitch))
    f.ankle.set(off[i], off[i + 1], off[i + 2]).applyQuaternion(f.turn).multiplyScalar(-this.s).add(_b)
  }
  /** On its place. It rolls over the heel while the toes are up, and over the ball when the heel comes up. Leaves the ball in _b; returns how far it is turned against the pose. */
  private stay(f: Foot, mode: number, dt: number) {
    const { s, k } = this, m = drawn(f.here), h = f.here.host, belt = h && !('matrix' in h) ? h.data.belt as { x: number; z: number } | undefined : undefined; if (belt) { f.at.x += belt.x * dt; f.at.z += belt.z * dt; put(f.here.at, into(f.here, m, _a.copy(f.at), true)) }
    out(f.here, m, _a.set(f.toes.x, f.toes.y, f.toes.z), false); let twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head)
    // A leg does not twist further than that: it turns on its ball.
    if (Math.abs(twist) > 0.9) { twist = 0.9 * Math.sign(twist); this.head(f, m, f.head + twist) } f.off.multiplyScalar(Math.exp(-45 * dt))
    f.far = mode === STAND ? Math.hypot(f.asked.x - f.at.x, f.asked.z - f.at.z) / (0.09 * k) + Math.abs(twist) / 0.61 + (twist * (f.side ? 1 : -1) > 0.1 ? 0.05 : 0) : 0
    _b.copy(f.at).addScaledVector(f.up, this.sole * s).add(f.off); this.lay(f, f.up, twist); const toes = _a.copy(AHEAD).applyQuaternion(f.turn).dot(f.up)
    if (toes > 0) { _c.copy(this.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); _d.set(Math.sin(f.head + twist), 0, Math.cos(f.head + twist)).applyQuaternion(_r.setFromUnitVectors(UP, f.up)).multiplyScalar(-this.foot * s).add(f.at).add(f.off).sub(_c); f.ankle.add(_d); _b.add(_d) } return twist
  }
  private head(f: Foot, m: Matrix4 | null, way: number) { put(f.toes, into(f.here, m, _a.set(Math.sin(way), 0, Math.cos(way)), false)) }
  /** A small step from its old place to where he stands now. */
  private pass(f: Foot, S: Vector3) {
    const x = clamp(f.since / f.last), e = x * x * (3 - 2 * x), arc = Math.sin(Math.PI * x), way = Math.hypot(S.x - f.at.x, S.z - f.at.z); wayDrawn(f.here, f.toes, _a)
    _b.set(lerp(f.at.x, S.x, e), S.y + (0.03 + 0.05 * clamp(way / 0.3)) * this.k * arc, lerp(f.at.z, S.z, e)); _b.y += this.under(f, _b, STEP); f.rest.clear(); this.lay(f, _c.copy(f.up).lerp(f.then, e).normalize(), f.twist = wrapAngle(Math.atan2(_a.x, _a.z) - f.head) * (1 - e), arc * lerp(0.4, -0.12, x))
  }
  /** Comes down where it is drawn: on its heel if the toes are up, else on the ball. */
  private land(f: Foot, now: Cue) {
    const { s, k } = this, h = f.head + f.twist, sin = Math.sin(h), cos = Math.cos(h), heel = _a.copy(AHEAD).applyQuaternion(f.turn).y > 0.03, low = _e; if (heel) low.copy(this.heel).applyQuaternion(f.turn).multiplyScalar(s).add(f.ankle); else low.copy(_b).setY(_b.y - this.sole * s)
    const at = _x.copy(low); if (heel) { at.x += sin * this.foot * s; at.z += cos * this.foot * s } if (!f.told || Math.hypot(at.x - f.looked.x - sin * f.moved, at.z - f.looked.z - cos * f.moved) > (f.rough ? 0.02 : 0.15) * k) this.look(f, at, now.floor.out, 0); else f.room -= f.moved
    // Over an edge there is nothing: it stands as if the ground went on.
    if (!f.told) { const g = f.next, on = now.floor; g.host = on.host; const m = drawn(g); put(g.at, into(g, m, _a.copy(this.at), true)); put(g.out, into(g, m, _a.set(on.out.x, on.out.y, on.out.z), false)) }
    const g = f.next; f.next = f.here; f.here = g; const m = drawn(g); out(g, m, f.at.set(g.at.x, g.at.y, g.at.z), true); out(g, m, f.up.set(g.out.x, g.out.y, g.out.z), false)
    // While it is high enough over the ground it still finds the place that has room for it.
    const high = clamp(low.y - level(f.at, f.up, low.x, low.z), 0, 0.4 * k), more = clamp(f.room, -2 * high, 2 * high); at.x += sin * more; at.z += cos * more; at.y = level(f.at, f.up, at.x, at.z); f.off.set(-sin * more, high, -cos * more)
    f.at.copy(at); put(g.at, into(g, m, at, true)); this.head(f, m, h); f.held = f.stood = true; f.told = f.asks = false; f.far = f.room = f.moved = f.picked = 0
  }

  /** The hips sink as far as the leg asks for that is stretched most, after its heel has given what comes easily. */
  private sink(p: BodyPose, dt: number, mode: number) {
    const { P } = p, { s, k } = this; let need = 0, most = 0.11
    if (mode !== FREE) for (const f of this.feet) {
      _hip.fromArray(P, f.first * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball); const long = this.reachOf(f); raise(_ball, _ankle, _hip, long, f.held ? mode === GAIT ? 0.6 : 0.06 : 0.3)
      const x = _hip.x - _ankle.x, z = _hip.z - _ankle.z, d = _hip.y - _ankle.y - Math.sqrt(Math.max(0, long * long - x * x - z * z)); if (d > 0 && x * x + z * z < long * long * 0.8) need = Math.max(need, d); if (Math.abs(f.at.y - level(this.at, f.up, f.at.x, f.at.z)) > 0.03 * k) most = 0.24
    }
    need = Math.min(need * s, most * k); const next = damp(this.low, need, need > this.low ? 25 : 10, dt); this.low += clamp(next - this.low, -1.5 * dt, 1.5 * dt); if (this.low < 1e-5) { this.low = 0; return }
    const y = this.low / s; for (let i = 0; i < B.thighL; i++) P[i * 3 + 1] -= y; P[B.thighL * 3 + 1] -= y; P[B.thighR * 3 + 1] -= y
  }
  /** The ball in the space of the model, under the ankle that stands in _ankle. */
  private balls(f: Foot, to: Vector3) { const { off } = this.body, i = B.toeL * 3; return to.set(off[i], off[i + 1], off[i + 2]).applyQuaternion(_q.copy(this.turn).invert().multiply(f.turn)).add(_ankle) }
  /** How long a leg may get: nearly straight, or as straight as the pose has it. */
  private reachOf(f: Foot) { return Math.max(0.985 * this.leg, Math.min(f.long, 0.998 * this.leg)) }
  /** Turns thigh, shin and foot so that the foot is on its place. */
  private bend(f: Foot, p: BodyPose, dt: number) {
    const { G, P } = p, { off } = this.body, { s } = this, i = f.first, a = i + 2, b = i + 3; _hip.fromArray(P, i * 3); by(_ankle.copy(f.ankle), this.undo, true); this.balls(f, _ball)
    const turn = _t.copy(this.turn).invert(), foot = _s.copy(turn).multiply(f.turn), up = raise(_ball, _ankle, _hip, this.reachOf(f), f.held ? 1.05 : 0.3); if (up) foot.premultiply(_q.setFromAxisAngle(_axis, up))
    const lack = this.reach(p, i, _ankle, f.line, f.knee, _side.copy(f.knee).applyAxisAngle(UP, f.held ? 0.4 * f.twist : 0)); foot.toArray(G, a * 4)
    _a.set(off[b * 3], off[b * 3 + 1], off[b * 3 + 2]).applyQuaternion(foot); for (let j = 0; j < 3; j++) P[b * 3 + j] = P[a * 3 + j] + _a.getComponent(j)
    _q.copy(turn).multiply(f.over).multiply(this.turn).multiply(_r.fromArray(G, b * 4)).toArray(G, b * 4)
    by(_b.fromArray(P, b * 3), this.m, true); f.speed.copy(_b).sub(f.ball).divideScalar(dt); f.ball.copy(_b)
    if (f.held) { _c.copy(f.at).addScaledVector(f.up, this.sole * s); if (_a.copy(AHEAD).applyQuaternion(f.turn).dot(f.up) <= 0) this.seen.slip = Math.max(this.seen.slip, Math.hypot(_b.x - _c.x, _b.z - _c.z)) }
    void lack
  }
  /**
   * Two bones from joint i meet a place. line and side: the way from their first to their last joint before, and on which side of it the one
   * between them was; then: on which side it should be now. Returns the metres that are missing.
   */
  private reach(p: BodyPose, i: number, to: Vector3, line: Vector3, side: Vector3, then: Vector3) {
    const { G, P } = p, { off } = this.body, l1 = this.len[i + 1], l2 = this.len[i + 2], H = _u.fromArray(P, i * 3), d = _w.copy(to).sub(H), far = d.length() || 1e-6, D = clamp(far, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.999); d.divideScalar(far)
    // The whole triangle turns: first the line, then about it, so that the middle joint comes to its side. So bones keep their roll against the bend.
    const M = _q.setFromUnitVectors(line, d), was = _c.copy(side).applyQuaternion(M).normalize(), now = _d.copy(then).addScaledVector(d, -then.dot(d)); if (now.lengthSq() < 1e-8) now.copy(was); now.normalize(); M.premultiply(_r.setFromAxisAngle(d, Math.atan2(_e.crossVectors(was, now).dot(d), was.dot(now))))
    const cos = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), K = _f.copy(d).multiplyScalar(cos * l1).addScaledVector(now, Math.sqrt(1 - cos * cos) * l1), E = d.multiplyScalar(D)
    for (let j = 0; j < 2; j++) { const o = (i + j) * 4, n = (i + j + 1) * 3, g = _r.fromArray(G, o).premultiply(M), b = _e.set(off[n], off[n + 1], off[n + 2]).applyQuaternion(g).normalize(); if (j) _a.copy(E).sub(K).normalize(); else _a.copy(K).normalize(); g.premultiply(_n0.setFromUnitVectors(b, _a)).toArray(G, o) }
    K.add(H).toArray(P, i * 3 + 3); E.add(H).toArray(P, i * 3 + 6); return far - D
  }
}
const _n0 = new Quaternion()
