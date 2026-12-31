// Things to play with: a board, skates and a sledge that carry him along, a guitar and a drum that he plays, a rod to fish with. Whoever stands on one goes by its wheels or runners and not by his steps: he pushes
// off, rolls on, leans into curves, and a hill pulls him down it. He still jumps, falls, lands and takes hold of rails with the moves that he
// has: the thing stays under his feet meanwhile. The moves are in motion/sets/toys.ts, g.toy in kit/toys.ts.
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import type { Entity } from '../core/entity'
import { clamp, lerp, wrapAngle } from '../core/math'
import { STEP } from '../core/time'
import type { Prop } from '../world/props'
import type { Body } from './motion/body'
import type { Cue } from './motion/cue'
import { B, type Pose } from './motion/pose'

export type Ride = 'board' | 'skates' | 'sledge'
/** What he has in his hands. */ export type Plays = 'guitar' | 'drum' | 'rod'
interface Numbers {
  /** m/s that one push of his foot adds, seconds from one to the next, and up to how many of his runs they take him. */ readonly push: number; readonly every: number; readonly top: number
  /** m/s it loses each second, and the part of that which grows with its speed. */ readonly loss: number; readonly drag: number
  /** Radians a second that it turns, slowly and at a gallop, and how hard it brakes. */ readonly turn: readonly [number, number]; readonly brake: number
  /** Metres from the ground to his soles, for somebody 1.78 m tall. */ readonly high: number; /** Metres from its left track to its right one. */ readonly wide: number
}
export const RIDES: Record<Ride, Numbers> = {
  board: { push: 2.1, every: 0.62, top: 1.3, loss: 0.4, drag: 0.011, turn: [3.6, 1.7], brake: 8, high: 0.115, wide: 0.17 },
  skates: { push: 1.7, every: 0.46, top: 1.6, loss: 0.3, drag: 0.01, turn: [5, 2.3], brake: 7, high: 0.075, wide: 0.22 },
  sledge: { push: 1.3, every: 0.55, top: 0.4, loss: 0.7, drag: 0.007, turn: [2.2, 1.3], brake: 6, high: 0.19, wide: 0.4 },
}
/** What of it moves by itself. */ const PARTS: Partial<Record<Ride | Plays, readonly string[]>> = { skates: ['left', 'right'], drum: ['left', 'right'], rod: ['line', 'float', 'fish'] }
/** How strongly a hill pulls, m/s² on one as steep as a wall. */ const PULL = 15
const _v = new Vector3(), _w = new Vector3(), _u = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), ONE = new Vector3(1, 1, 1)

export class Toy {
  /** Who is on it. */ rider?: Body
  /** Radians that he leans into a curve, and how low he crouches on it, 0..1: for the picture, written by the rules. */ lean = 0; tuck = 0
  /** Of a rod: where its float is by the rules, on this step and the one before; until it is thrown it hangs from the tip. */ readonly float = new Vector3(); readonly drift = new Vector3(); out = false; /** Something hangs on it. */ hooked = false
  /** Two skates or two sticks, and where they belong while nobody has them. */ private readonly pairs = new Map<string, Vector3>()
  constructor(readonly e: Entity, readonly kind: Ride | Plays, /** What is heard of an instrument, on every half beat; and of a rod, when something bites. */ readonly sounds?: (by: Entity, n: number) => void) { e._says = ['enter', 'exit']; if (kind === 'rod') this.own() /* its fish is not seen */ }
  /** From here on it is drawn by itself. As long as nobody has touched it, it is one of many. */
  private own() { if (this.pairs.size) return; void (this.e as Prop).object; for (const name of PARTS[this.kind] ?? []) { const at = (this.e as Prop).part(name)?.position; if (at) this.pairs.set(name, at.clone()) } }
  /** By which numbers it rolls. An instrument has none. */ get n(): Numbers | undefined { return RIDES[this.kind as Ride] }
  /** Metres that his soles are over a rail when he slides along it. */ get deck() { return this.n && this.rider ? 0.85 * this.n.high * this.rider.hips / 0.932 : 0 }
  /** He steps on it. */
  takes(b: Body) { this.own(); b.toy?.leaves(); this.rider = b; b.toy = this; this.lean = this.tuck = 0; this.shown = this.out = this.hooked = false; this.e.data.$rider = b.e; this.e.emit('enter', b.e) }
  /** He is off it, and it stands beside him, or where he was before somebody put him elsewhere. */
  leaves(at: { x: number; y: number; z: number } = this.rider?.pos ?? _v) {
    const b = this.rider; if (!b || b.e.g._alone /* a step that is only foreseen */) return; this.rider = undefined; if (b.toy === this) b.toy = undefined; this.e.data.$rider = undefined; this.e.vel.set(0, 0, 0)
    const { e } = this; if (!e.alive) return; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), k = b.r + 0.12, x = at.x + c * k, z = at.z - s * k; e.pos.set(x, b.e.g.physics.ground(x, z, at.y + 0.6, b.e)?.y ?? at.y, z); e.yaw = b.yaw; this.lies(); e.emit('exit', b.e)
  }
  /** Puts it down where it is: a guitar on its back, a drum on its foot. */
  lies() { const { e, kind } = this; if (kind === 'guitar' || kind === 'rod') { e.quat.multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -Math.PI / 2)); e._yaw = null; e.pos.y += kind === 'rod' ? 0.03 : 0.09 } else if (kind === 'drum') e.pos.y += 0.245; e._snap(); this.shown = false; for (const [name, at] of this.pairs) { const part = (e as Prop).part(name); if (part) { part.position.copy(at); part.quaternion.identity(); part.scale.setScalar(1); if (name === 'fish') part.visible = false } } }
  /** One step of his way on the ground. brakes: he does. */
  rolls(b: Body) {
    const n = this.n!, { vel: v, m, pad } = b, N = m.normal, run = b.run, low = pad.down('crouch') ? 1 : 0; if (N.y < 0.995) { v.x += N.x * N.y * PULL * STEP; v.z += N.z * N.y * PULL * STEP }
    let s = Math.hypot(v.x, v.z), a = s > 0.3 ? Math.atan2(v.x, v.z) : b.yaw, by = 0, brakes = false; const { push, way } = pad, off = push > 0.2 ? wrapAngle(Math.atan2(way.x, way.z) - a) : 0
    if (push > 0.2) {
      if (Math.abs(off) > 2.3 && s > 0.6) { brakes = true; s = Math.max(0, s - n.brake * STEP) }
      else { const r = lerp(n.turn[0], n.turn[1], clamp(s / 11)) * (s < 0.6 ? 2 : 1) * STEP; by = clamp(off, -r, r); a += by; if (b.beat === 'push' && s < n.top * run) s = Math.min(n.top * run, s + n.push * push / n.every * STEP) }
    }
    s = Math.max(0, s - (n.loss + n.drag * (1 - 0.5 * low) * s * s) * STEP); if (s < 0.2 && push < 0.2) s = 0; v.x = Math.sin(a) * s; v.z = Math.cos(a) * s; b.yaw += clamp(wrapAngle(a - b.yaw), -9 * STEP, 9 * STEP)
    this.lean += (clamp(-by / STEP * s * 0.045, -0.5, 0.5) - this.lean) * 0.14; this.tuck += (Math.max(low, clamp((s - run) / run) * 0.5) - this.tuck) * 0.12; b.glide(0); return brakes
  }
  /** Wants he to go on, slower than a push would take him? */ get slow() { const b = this.rider; return !!b && b.pad.push > 0.2 && b.speed < this.n!.top * b.run * b.pad.push - 0.15 }
  /** By the rules it is where he is. */
  step() { const { rider: b, e } = this; if (!b) return; e.pos.set(b.pos.x, b.pos.y, b.pos.z); e.yaw = b.yaw; e.vel.copy(b.vel as Vector3) }
  /** @internal Draws it where the picture has him: under his soles, from the one foot to the other, on both of his feet, under the seat of a sledge, or in his hands. */
  show(p: Pose, q: Cue) {
    const { kind, e } = this, ob = e._ob, P = p.P, k = p.build.hip.y / 0.932, L = B.footL * 3, R = B.footR * 3; _m.fromArray(p.at)
    if (kind === 'skates') { ob.position.setFromMatrixPosition(_m); ob.quaternion.identity(); for (let i = 0; i < 2; i++) { const part = (e as Prop).part(i ? 'right' : 'left'); if (part) this.shoe(part, p, i ? B.footR : B.footL, k, ob.position) } this.keeps(); return }
    if (kind === 'sledge') { _v.set(P[0], q.on === 'air' ? P[1] - 0.31 * k : 0, P[2] + 0.12 * k); _w.set(0, 0, 1); _u.set(-Math.sin(this.lean), Math.cos(this.lean), 0) }
    else if (kind === 'board') {
      _v.set((P[L] + P[R]) / 2, (P[L + 1] + P[R + 1]) / 2 - p.build.ankle - 0.113 * k, (P[L + 2] + P[R + 2]) / 2); _w.set(P[L] - P[R], P[L + 1] - P[R + 1], P[L + 2] - P[R + 2]).normalize(); _u.set(-Math.sin(this.lean), Math.cos(this.lean), 0)
      // While a foot pushes off beside it, it goes on lying level under the other one.
      if (q.body.name === 'rides' && q.body.beat === 'push') { _v.set(P[L], P[L + 1] - p.build.ankle - 0.113 * k, P[L + 2] - 0.17 * k); _w.set(0, 0, 1) }
    } else if (kind === 'rod') {
      // Out of his right hand, ahead and up from where that forearm points: so it swings back over his head and out over the water with it.
      const r = B.handR * 3, f = B.forearmR * 3; _d.set(P[r] - P[f], P[r + 1] - P[f + 1], P[r + 2] - P[f + 2]).normalize(); const c = Math.cos(0.75), z = Math.sin(0.75); _u.set(_d.x, _d.y * c + _d.z * z, _d.z * c - _d.y * z).normalize(); _w.set(0, -_u.z, _u.y).normalize(); _v.set(P[r], P[r + 1], P[r + 2]).addScaledVector(_d, 0.07 * k)
    } else if (kind === 'drum') { const o = B.hips * 3; _v.set(P[o], P[o + 1] + 0.1 * k, P[o + 2] + 0.33 * k); _w.set(0, -0.14, 1).normalize(); _u.set(0, 1, 0.14) }
    else {
      // Its neck runs from the hand that plucks to the one on the frets, its face looks ahead with his chest.
      const l = B.handL * 3, r = B.handR * 3, c = B.chest * 4; _u.set(P[l] - P[r], P[l + 1] - P[r + 1] + 0.05 * k, P[l + 2] - P[r + 2]).normalize(); _q.set(p.G[c], p.G[c + 1], p.G[c + 2], p.G[c + 3]); _w.set(0, 0.1, 1).applyQuaternion(_q); _v.set(P[r], P[r + 1], P[r + 2]).addScaledVector(_u, 0.07 * k).addScaledVector(_w, -0.02 * k)
    }
    _v.applyMatrix4(_m); _w.transformDirection(_m); _u.transformDirection(_m); if (kind === 'guitar' || kind === 'rod') _w.addScaledVector(_u, -_w.dot(_u)).normalize(); else _u.addScaledVector(_w, -_u.dot(_w)).normalize()
    ob.position.copy(_v); ob.quaternion.setFromRotationMatrix(_n.makeBasis(_x.crossVectors(_u, _w), _u, _w)); if (kind === 'drum') { _n.compose(ob.position, ob.quaternion, ONE).invert().multiply(_m); this.stick('left', P, B.handL * 3, 0.07); this.stick('right', P, B.handR * 3, -0.07) } else if (kind === 'rod') this.line(q, ob) ; this.keeps()
  }
  /** The line, from the tip to the float: that lies where the rules have it, or hangs there. */
  private line(q: Cue, ob: Object3D) {
    const e = this.e as Prop, float = e.part('float'), line = e.part('line'); if (!float || !line) return; _n.compose(ob.position, ob.quaternion, ONE).invert(); _u.set(0, TIP, 0)
    if (this.out) _w.lerpVectors(this.drift, this.float, e.g.alpha).applyMatrix4(_n); else _w.set(0, TIP, 0).applyMatrix4(_o.copy(_n).invert()).add(_v.set(0.03 * Math.sin(q.tick * 0.07), -0.5, 0)).applyMatrix4(_n)
    float.position.copy(_w); float.quaternion.copy(ob.quaternion).invert(); _v.subVectors(_w, _u); const l = _v.length() || 1; line.position.copy(_u); line.quaternion.setFromUnitVectors(_d.set(0, 0, 1), _v.divideScalar(l)); line.scale.set(1, 1, l)
    const fish = e.part('fish'); if (fish) { fish.visible = this.hooked; fish.position.copy(_w).addScaledVector(_v.set(0, -0.07, 0).applyQuaternion(float.quaternion), 1); fish.quaternion.copy(float.quaternion).multiply(_q.setFromAxisAngle(_d.set(0, 0, 1), 0.35 * Math.sin(q.tick * 0.55))) }
  }
  /** A stick from a hand to its place on the skin. */
  private stick(name: string, P: Float32Array, o: number, x: number) { const part = (this.e as Prop).part(name); if (!part) return; _w.set(P[o], P[o + 1], P[o + 2]).applyMatrix4(_n); part.position.copy(_w); part.quaternion.setFromUnitVectors(_u.set(0, 0, 1), _v.set(x, Math.max(0.01, 0.35 * _w.y), 0.05).sub(_w).normalize()) }
  private readonly drawn = new Vector3(); private readonly rotation = new Quaternion(); private shown = false
  private keeps() { const ob = this.e._ob; ob.updateMatrixWorld(true); this.drawn.copy(ob.position); this.rotation.copy(ob.quaternion); this.shown = true }
  /** @internal The same moment is drawn again: things have been put back to where the rules have them. */
  again() { if (!this.shown) return; const ob = this.e._ob; ob.position.copy(this.drawn); ob.quaternion.copy(this.rotation); ob.updateMatrixWorld(true) }
  /** A skate under a sole, wherever that foot is. */
  private shoe(part: Object3D, p: Pose, i: number, k: number, from: Vector3) {
    const o = i * 4; _q.set(p.G[o], p.G[o + 1], p.G[o + 2], p.G[o + 3]); _v.set(0, -p.build.ankle - 0.073 * k, 0.05 * k).applyQuaternion(_q).add(_w.fromArray(p.P, i * 3)).applyMatrix4(_m).sub(from); part.position.copy(_v); part.quaternion.setFromRotationMatrix(_m).multiply(_q)
  }
}
const _x = new Vector3(), _d = new Vector3(), _o = new Matrix4()
/** How long a rod is, from the grip to its tip. */ export const TIP = 2.1
/** Everything that somebody stands on goes with him, before anybody's cue is written. */
export const toys = new WeakMap<object, Toy[]>()
export function stepToys(g: object) { const l = toys.get(g); if (l) for (const t of l) t.step() }
