// What is near him and ahead: rays that are cast when the first move asks for them, and kept for the step. It looks ahead by time, never by
// metres, so that whoever is fast is told in time. Nobody asks: nothing is cast. Answers are filled in again and again, never made anew.
import { Matrix4, Vector3, type Vector3Like } from 'three'
import type { Entity } from '../../core/entity'
import { STEP } from '../../core/time'
import { GROUPS, type Physics } from '../../physics/physics'
import type { Mover } from '../controller'
import { gearOf } from '../skills'
import type { Body } from './body'
import { gripPlace } from './knobs'
import { HELP } from './law'
import type { Around, Grip, Knob, Lip, Side, Wall } from './move'

const _p = new Vector3(), _d = new Vector3()
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }; let ray: InstanceType<Physics['R']['Ray']> | undefined, post: InstanceType<Physics['R']['Capsule']> | undefined
interface Meeting { timeOfImpact: number; normal: Vector3Like; collider: { handle: number } }
interface Landing { t: number; at: Vector3; out: Vector3; speed: number; host?: Entity }
/** An edge as his hands find it: with the way he reaches for it, and how far his chest is from the wall. */
export interface Edge extends Lip { out: Vector3; by: Vector3; gap: number }
/** An answer, the step on which it was given, and for how far ahead. */
interface Told<T> { tick: number; of: number; yes: boolean; readonly is: T }
const told = <T>(is: T): Told<T> => ({ tick: -1, of: 0, yes: false, is }), v3 = () => new Vector3(), wall = (): Wall => ({ gap: 0, at: v3(), out: v3(), host: undefined, top: 0, room: 0 })
/** A fall worked out ahead: steps from now, height, speed upwards, and whether the button still holds him up. */
const _f = { n: 0, y: 0, v: 0, held: false }, onward = (m: Mover) => { _f.v -= m.pull(_f.v, _f.held) * STEP; if (_f.v <= -1.7) _f.held = false; _f.y += _f.v * STEP; _f.n++ }
/** Things as places for hands, where the rules have them. Latches and levers bring knobs of their own (knobs.ts). */
const knobs = new WeakMap<Entity, Knob>(), ONE = new Vector3(1, 1, 1), _m = new Matrix4()
function knobOf(e: Entity) {
  let k = knobs.get(e); if (k) return k; const m = new Matrix4(); knobs.set(e, k = { e, matrix() { m.identity(); for (let x: Entity | undefined = e; x; x = x.parent) m.premultiply(_m.compose(x.pos, x.quat, ONE)); return m.elements } }); return k
}

export class Senses implements Around {
  private readonly front = told(wall()); private readonly sides = [told(wall()), told(wall())]; private readonly edge = told<Edge>({ at: v3(), out: v3(), along: v3(), y: 0, by: v3(), gap: 0 }); private readonly lands = told<Landing>({ t: 0, at: v3(), out: v3(), speed: 0 })
  private readonly fall = told({ y: 0, far: 0 }); private readonly wet = told({ depth: 0, top: 0 }); private readonly over = { tick: -1, y: Infinity, x: 0, z: 0, low: Infinity }; private readonly beam = { tick: -9, w: Infinity, off: 0 }; private next = 0; /** The landing was asked for when he had gone his way on this step already. */ private after = false; private best?: Entity; private near = 0
  constructor(readonly b: Body) {}
  /** Has this been asked on this step already? */
  private known(a: Told<unknown>, of = 0) { const now = this.b.e.g.clock.tick; if (a.tick === now && a.of === of) return true; a.tick = now; a.of = of; a.yes = false; return false }

  // ---- rays ----
  /** Walls and floors: nothing loose, nobody, no platform that one can jump through. */
  private readonly solid = (c: { handle: number }) => { const { e } = this.b, P = e.g.physics, o = P.owners.get(c.handle); return (!o || o.body?.kind !== 'dynamic' && !o.actor && o.data.through === undefined) && !this.open(c) }
  /** Is it the wall in which there is an opening before him? */ private readonly open = (c: { handle: number }) => { const { e } = this.b, { gates } = e.g.physics; return !!gates?.all.length && gates.lets(e, c as never) }
  /** The wall behind a small item, if any. Omit the item itself even if it has a solid body. */
  backing(at: Vector3, item: Entity, out: Vector3) {
    const e = this.b.e, p = e.g.physics
    p.flush()
    const q = p.world.projectPoint(at, false, p.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery, undefined, e.body?.rb,
      (c) => p.owners.get(c.handle) !== item && this.solid(c))
    if (!q || q.isInside) return false
    out.subVectors(at, q.point)
    const d = out.length()
    if (d < 0.001 || d > 0.13 * this.b.h || Math.abs(out.y) > d * 0.3) return false
    out.setY(0).normalize()
    return true
  }
  /** The first thing on a line, at most so far away. any: also what is loose, and platforms that one can jump through. */
  cast(x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number, any = false): Meeting | null {
    const e = this.b.e, P = e.g.physics, R = P.R; P.flush(); const { origin, dir } = ray ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }); origin.x = x; origin.y = y; origin.z = z; dir.x = dx; dir.y = dy; dir.z = dz
    return P.world.castRayAndGetNormal(ray, max, true, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, e.body?.rb, any ? P.gates?.all.length ? (c) => !this.open(c) : undefined : this.solid)
  }
  owner(h: Meeting) { return this.b.e.g.physics.owners.get(h.collider.handle) }
  /** Is there something right above him, lower than he is tall? */
  low(tall = this.b.full) { const p = this.b.e.pos; return !!this.cast(p.x, p.y + 0.3, p.z, 0, 1, 0, tall - 0.3) }
  /** Height of the floor near a height at x, z, one-way platforms included. */
  floor(x: number, y: number, z: number) { const h = this.cast(x, y + 0.55, z, 0, -1, 0, 1, true); return h && h.timeOfImpact > 0.01 ? y + 0.55 - h.timeOfImpact + 0.005 : undefined }
  /** How steep it is where he goes, as a line through the ground half a metre before and behind him tells: treads of stairs are level, and still he climbs. 1: as high as far. */
  grade() { const { b } = this, { x, y, z } = b.e.pos, w = b.course, k = 0.28 * b.h, X = Math.sin(w) * k, Z = Math.cos(w) * k; return ((this.floor(x + X, y, z + Z) ?? y) - (this.floor(x - X, y, z - Z) ?? y)) / (2 * k) }
  /** Do stairs begin where he goes, so many seconds ahead, or go on? Of a wall or a crate the foot stands no nearer than the rest. */
  steps(seconds: number): boolean {
    const { b } = this, { x, y, z } = b.e.pos, w = b.course, X = Math.sin(w), Z = Math.cos(w), far = b.r + 0.4 + b.speed * seconds, at = (up: number, on: number) => { const h = this.cast(x, y + up * b.h, z, X, 0, Z, on); return h && h.timeOfImpact > 1e-3 && Math.abs(h.normal.y) < 0.3 ? h.timeOfImpact : 0 }
    const foot = at(0.11, far); return foot > 0 && (b.flight.rise > 0 && b.flight.since < 0.6 /* he is on the last of them */ || at(0.3, foot + 1.2) > foot + 0.12)
  }
  /** Height of the top of the wall in front, if it ends within reach and there is room above it. n points away from the wall. Of a roof it is that of its eaves. */
  top(n: Vector3Like, reach: number, room = 0.75, p: Vector3Like = this.b.e.pos): number | undefined {
    const { b } = this, k = b.r + 0.2, x = p.x - n.x * k, z = p.z - n.z * k, y = p.y + reach, h = this.cast(x, y, z, 0, -1, 0, reach - 0.04); this.sloped = undefined; if (h && this.tiled(h)) return this.eaves(n, reach, room, p, x, z)
    if (!h || h.timeOfImpact < 1e-3 || h.normal.y < 0.7 || b.e.g.physics.trunk(h.collider.handle) /* it goes on into its crown, only what stops people ends there */) return undefined
    const t = y - h.timeOfImpact; return this.cast(p.x, t + 0.12, p.z, -n.x, 0, -n.z, k + b.r) || this.cast(x, t + 0.05, z, 0, 1, 0, b.h * room) ? undefined : t
  }
  /** Is it the slope of a roof, or something in one? */ private tiled(h: Meeting) { return (h.timeOfImpact < 1e-3 || h.normal.y < 0.97) && this.owner(h)?.data.steep !== undefined }
  /** A roof that comes down towards him ends lower than it is over a place x, z behind its edge: there his hands belong, and what lies behind rises before him. */
  private eaves(n: Vector3Like, reach: number, room: number, p: Vector3Like, x: number, z: number): number | undefined {
    const { b } = this, from = p.y + reach + 0.8, h = this.cast(x, from, z, 0, -1, 0, reach + 0.76); if (!h || h.timeOfImpact < 1e-3 || h.normal.y < 0.5) return undefined
    const y = from - h.timeOfImpact, edge = this.rim(h.normal, x, y, z, b.r + 0.2); if (edge === undefined || edge > p.y + reach || edge < p.y + 0.04 || n.x * this.down.x + n.z * this.down.z < 0.7) return undefined
    const k = b.r + 0.2, up = this.down.y, s = 1 / Math.hypot(1, up); return this.cast(p.x, edge + 0.3, p.z, -n.x * s, up * s, -n.z * s, (k + b.r) / s) || this.cast(x, y + 0.05, z, 0, 1, 0, b.h * room) ? undefined : (this.sloped = this.owner(h), this.foot.x = x + this.down.x * this.end, this.foot.z = z + this.down.z * this.end, edge)
  }
  /** The roof whose eaves top() has found last, and a place on them. */ private sloped?: Entity; private readonly foot = v3()
  /** Down a roof from a place on it to where that ends, no more than so many metres on: how high it is there. down has the way there, and metres that it falls on a metre; end the metres to it. */
  rim(normal: Vector3Like, x: number, y: number, z: number, far: number): number | undefined {
    const l = Math.hypot(normal.x, normal.z), D = this.down; if (l < 0.1 || normal.y < 0.4) return undefined; D.x = normal.x / l; D.z = normal.z / l; const up = D.y = l / normal.y, f = far + 0.3, s = 1 / Math.hypot(1, up)
    const h = this.cast(x + D.x * f, y - up * f - 0.06, z + D.z * f, -D.x * s, up * s, -D.z * s, f / s); if (!h || h.timeOfImpact < 1e-3 || h.normal.y > 0.3) return undefined
    // It may be as sharp as a knife: then the line comes in from below, a little behind it.
    const { normal: q } = h; this.end = f - h.timeOfImpact * s + (q.y < -0.3 ? 0.06 / Math.max(0.1, up - (q.x * D.x + q.z * D.z) / q.y) : 0); return y - up * this.end
  }
  readonly down = v3(); end = 0
  /** How high he stands on what ends at an edge so high, behind that: on a roof higher. */
  behind(host: Entity | undefined, x: number, top: number, z: number) { if (host?.data.steep === undefined) return top; const h = this.cast(x, top + 1.4, z, 0, -1, 0, 1.5); return h && h.timeOfImpact > 1e-3 ? top + 1.4 - h.timeOfImpact : top }
  /** Metres down to what is under a place beside him, 20 at most. */
  below(dx: number, dz: number) { const p = this.b.e.pos, up = this.b.m.s.step + 0.1; return (this.cast(p.x + dx, p.y + up, p.z + dz, 0, -1, 0, 20 + up, true)?.timeOfImpact ?? 20 + up) - up }
  /** The wall that a flat line meets: how far off, how high over his feet, and the room over it. */
  private meet(a: Told<Wall>, x: number, y: number, z: number, dx: number, dz: number, far: number, tall: number) {
    const h = this.cast(x, y, z, dx, 0, dz, far), w = a.is; if (!h || h.timeOfImpact < 1e-3 /* it begins in a wall */ || Math.abs(h.normal.y) > 0.3) return null
    const l = Math.hypot(h.normal.x, h.normal.z), feet = this.b.e.pos.y; w.gap = h.timeOfImpact; w.at.x = x + dx * w.gap; w.at.y = y; w.at.z = z + dz * w.gap; w.out.x = h.normal.x / l; w.out.y = 0; w.out.z = h.normal.z / l; w.host = this.owner(h)
    const X = w.at.x - w.out.x * 0.12, Z = w.at.z - w.out.z * 0.12, up = this.cast(X, feet + tall, Z, 0, -1, 0, tall); w.top = !up || up.timeOfImpact < 1e-3 ? Infinity : tall - up.timeOfImpact; w.room = w.top === Infinity ? 0 : this.cast(X, feet + w.top + 0.05, Z, 0, 1, 0, 3)?.timeOfImpact ?? 3; a.yes = true; return w
  }

  // ---- answers ----
  ahead(seconds = 0.28): Wall | null {
    const a = this.front; if (this.known(a, seconds)) return a.yes ? a.is : null; const { b } = this, s = b.speed, w = s > 0.5 ? b.course : b.pad.push > 0.2 ? Math.atan2(b.pad.way.x, b.pad.way.z) : b.yaw, p = b.e.pos
    return this.meet(a, p.x, p.y + b.h * 0.25, p.z, Math.sin(w), Math.cos(w), b.r + 0.5 + s * seconds, b.h * 2.2)
  }
  side(s: Side): Wall | null {
    const a = this.sides[s]; if (this.known(a)) return a.yes ? a.is : null; const { b } = this, p = b.e.pos, v = b.e.vel, t = HELP.ahead.side, k = s ? -1 : 1
    return this.meet(a, p.x + v.x * t, p.y + b.h * 0.6, p.z + v.z * t, Math.cos(b.yaw) * k, -Math.sin(b.yaw) * k, b.r + 0.75, b.h * 1.8)
  }
  /** Where he wished to go when that was asked. */ private readonly wished = v3()
  /** At the wall he touches, or where the stick points; seconds: where he will be then. */
  lip(seconds = 0): Edge | null {
    const a = this.edge, { b } = this, w = b.e.wish; if (this.known(a, seconds) && this.wished.equals(w)) return a.yes ? a.is : null; this.wished.copy(w); a.yes = false; const { e, m } = b, k = a.is, n = k.by, out = k.out, H = b.h, p = _d.copy(e.pos)
    if (seconds) { p.addScaledVector(e.vel, seconds); p.y -= m.pull(e.vel.y, b.held) * seconds * seconds / 2 }
    if (m.wall) n.copy(m.wallNormal); else if (w.lengthSq() > 0.1) n.copy(w).normalize().negate(); else return null
    if (w.dot(n) > (b.body.x.m.like === 'wall' ? 0.3 : -0.25)) return null
    const top = this.top(n, H * 1.2, 0.75, p); if (top === undefined) return null; const rel = top - p.y, most = HELP.lip[1] + (b.flows && Math.abs(e.vel.y) < 1.2 /* at the top of a leap */ ? HELP.lip[2] : 0); if (rel < H * HELP.lip[0] || rel > H * most) return null
    // Eaves may be thin, and stand far out over the wall: what counts is where they end.
    const { sloped, down: d, foot } = this, face = sloped ? null : this.cast(p.x, top - 0.12, p.z, -n.x, 0, -n.z, b.r + 0.35), far = sloped ? ((p.x - foot.x) * d.x + (p.z - foot.z) * d.z) / (n.x * d.x + n.z * d.z) : face?.timeOfImpact ?? 9; if (far > b.r + 0.35 || face && Math.abs(face.normal.y) > 0.3) return null
    if (face) out.set(face.normal.x, 0, face.normal.z).normalize(); else out.set(d.x, 0, d.z)
    k.gap = far - b.r * 0.96; k.y = k.at.y = top; k.at.x = p.x - n.x * far; k.at.z = p.z - n.z * far; k.along.x = out.z; k.along.z = -out.x; k.host = sloped ?? this.owner(face!); a.yes = true; return k
  }
  /** Just before him, by his own width and by time. A beam that he has seen counts until it is behind him. */
  roof() {
    const a = this.over, now = this.b.e.g.clock.tick; if (a.tick === now) return a.y; const fresh = a.tick !== now - 1; a.tick = now; const { b } = this, p = b.e.pos, s = b.speed, w = s > 0.3 ? b.course : b.pad.push > 0.2 ? Math.atan2(b.pad.way.x, b.pad.way.z) : b.yaw, dx = Math.sin(w), dz = Math.cos(w)
    const k = b.r + 0.08 + s * HELP.ahead.roof, from = b.h * 0.24, x = p.x + dx * k, z = p.z + dz * k, h = this.cast(x, p.y + from, z, 0, 1, 0, b.h), y = !h || h.timeOfImpact < 1e-3 /* a wall */ ? Infinity : from + h.timeOfImpact
    if (y < b.h) { a.x = x; a.z = z; a.low = p.y + y } else if (a.low < Infinity) { const ax = a.x - p.x, az = a.z - p.z, ahead = ax * dx + az * dz; if (fresh || ahead < -b.r - 0.12 || Math.abs(ax * dz - az * dx) > b.r + 0.12 || ahead > k + 0.1) a.low = Infinity }
    return a.y = Math.min(y, a.low - p.y)
  }
  /** His head is about to meet the edge of a ceiling, and a little to the side there is none: that way goes to out. */
  corner(out: Vector3): boolean {
    // A round head slides off an edge by itself once it is out by half its width: only a smaller one in it has to get by.
    const { b } = this, e = b.e, p = e.pos, r = b.m.s.radius * 0.6, y = p.y + b.m.s.height, up = e.vel.y * 0.12, w = b.course; if (this.clear(p.x, y, p.z, up, r)) return false
    for (let n = 0; n < 2; n++) for (let i = 0; i < 4; i++) { const a = w + i * Math.PI / 2, k = r + n * HELP.corner; out.set(Math.sin(a), 0, Math.cos(a)); if (this.clear(p.x + out.x * k, y, p.z + out.z * k, up, r)) return true } return false
  }
  /** Does an upright post, so high and r wide, meet nothing solid? */
  private clear(x: number, y: number, z: number, high: number, r: number) {
    const e = this.b.e, P = e.g.physics, R = P.R; P.flush(); post ??= new R.Capsule(1, 1); post.radius = r; post.halfHeight = high / 2
    return !P.world.intersectionWithShape(_p.set(x, y + high / 2, z), UPRIGHT, post, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, e.body?.rb, this.solid)
  }
  /** Would he touch nothing if he were so many metres higher, as tall and as wide as he is now? */
  fits(up: number) { const p = this.b.e.pos, { height, radius } = this.b.m.s, r = radius * 0.94; return this.clear(p.x, p.y + up + r, p.z, Math.max(0.02, height - 2 * r), r) }
  /** Is there nothing solid within r of a place? */
  private free(at: Vector3, r: number) { const e = this.b.e, P = e.g.physics, R = P.R; P.flush(); const q = P.world.projectPoint(at, false, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, e.body?.rb, this.solid); return !q || !q.isInside && at.distanceToSquared(q.point as Vector3) > r * r * 0.94 }
  /** Is there room for him to stand as wide as that, here or at another place? */
  wide(r: number, p: Vector3Like = this.b.e.pos) { const from = r + 0.12, to = this.b.h - r; for (let i = 0; i < 3; i++) if (!this.free(_p.set(p.x, p.y + from + (to - from) * i / 2, p.z), r)) return false; return true }
  private readonly gap = v3(); private readonly narrow = { tick: -9, yes: false, is: wall() }
  /** Two walls so near to each other that his shoulders do not fit between them, where he wants to go: the way through, and a place in the middle. Metres between them, or 0. */
  slot(way: Vector3Like, out: Vector3, at: Vector3): number {
    const { b } = this, p = b.e.pos, y = p.y + b.h * 0.55, r = b.broad, { x, z } = way
    for (let i = 0; i < 9; i++) {
      const o = (i + 1 >> 1) * (i % 2 ? 0.1 : -0.1), X = p.x + z * o, Z = p.z - x * o; if (this.cast(X, y, Z, x, 0, z, r + 0.55)) continue; const k = r + 0.3, qx = X + x * k, qz = Z + z * k, L = this.cast(qx, y, qz, z, 0, -x, 0.8); if (!L) continue
      this.gap.copy(L.normal as Vector3); const l = L.timeOfImpact, R = this.cast(qx, y, qz, -z, 0, x, 0.8); if (!R || l + R.timeOfImpact > 2 * r + 0.02 || l + R.timeOfImpact < HELP.slot || Math.abs(this.gap.y) > 0.3 || this.gap.x * R.normal.x + this.gap.z * R.normal.z > -0.8) continue
      out.set(-this.gap.z, 0, this.gap.x).normalize(); if (out.x * x + out.z * z < 0) out.negate(); const m = (l - R.timeOfImpact) / 2; at.set(qx + z * m, p.y, qz - x * m); return l + R.timeOfImpact
    } return 0
  }
  /** Between a wall and a drop: the wall, if the ground at its foot is no wider than so many metres. room is how wide that is. Seldom another from one step to the next: every third is enough. */
  shelf(most: number): Wall | null {
    const a = this.narrow, now = this.b.e.g.clock.tick; if (now - a.tick < 3) return a.yes ? a.is : null; a.tick = now; a.yes = false; const { b } = this, p = b.e.pos, w = b.body.name === 'sidle' ? Math.atan2(b.along.x, b.along.z) : b.course, deep = HELP.teeter[0]
    for (let k = -1; k < 2; k += 2) {
      const x = Math.cos(w) * k, z = -Math.sin(w) * k; if (this.below(x * most, z * most) < deep) continue; const h = this.cast(p.x, p.y + b.h * 0.5, p.z, -x, 0, -z, b.broad + 0.3), flat = h ? Math.hypot(h.normal.x, h.normal.z) : 0; if (!h || flat < 0.95 /* nor what he has over him as he ducks, from the inside of which a ray has no side */) continue
      const gap = h.timeOfImpact, { is } = a; is.out.x = h.normal.x; is.out.y = 0; is.out.z = h.normal.z; const l = 1 / flat; is.out.x *= l; is.out.z *= l; is.host = this.owner(h); is.gap = gap
      let lo = 0, hi = most; for (let i = 0; i < 4; i++) { const mid = (lo + hi) / 2; if (this.below(x * mid, z * mid) < deep) lo = mid; else hi = mid } is.room = gap + hi; if (is.room > most || is.room < HELP.slot / 2) continue; a.yes = true; return is
    } return null
  }
  /** Metres down to what is under him, 20 at most. */ deep() { return this.below(0, 0) }
  /** Can he be so tall and so wide where he is? */
  room(tall: number, r: number) {
    const p = this.b.e.pos; return !this.low(tall) && this.free(_p.set(p.x, p.y + tall - r, p.z), r)
  }
  drop() {
    const a = this.fall; if (this.known(a)) return a.yes ? a.is : null; const { b } = this, w = b.course, x = Math.sin(w), z = Math.cos(w), far = b.r + b.speed * HELP.ahead.drop, deep = HELP.teeter[0], y = this.below(x * far, z * far); if (y < deep) return null
    let lo = 0, hi = far; for (let i = 0; i < 4; i++) { const mid = (lo + hi) / 2; if (this.below(x * mid, z * mid) < deep) lo = mid; else hi = mid } a.is.y = y; a.is['far'] = hi; a.yes = true; return a.is
  }
  width() {
    // Seldom another from one step to the next: every fourth is enough.
    const a = this.beam, now = this.b.e.g.clock.tick; if (now - a.tick < 4) return a.w; a.tick = now; a.w = 0; const w = this.b.course, x = Math.cos(w), z = -Math.sin(w)
    let off = 0; for (let k = -1; k < 2; k += 2) { let i = 1; while (i < 7 && this.below(x * k * i * 0.12, z * k * i * 0.12) < HELP.teeter[0]) i++; const far = i < 7 ? (i - 0.5) * 0.12 : Infinity; a.w += far; off += k * far / 2 } a.off = a.w < Infinity ? off : 0; return a.w
  }
  /** How far to his left its middle is, as width() found it. */ get middle() { return this.beam.off }
  private readonly line = { tick: -9, yes: false }
  /** On something narrow with nothing on either side: radians to turn, no further than so many, so that a way still has it under it a moment from now. 0 if it has it anyway, or there is nothing to stand on that way: then he wants to get off it, and NaN says so just before the edge. */
  keeps(way: { x: number; z: number }, most: number): number {
    const a = this.line, { b } = this, now = b.e.g.clock.tick, deep = HELP.teeter[0], half = HELP.beam[0] / 2 + 0.06, empty = (k: number) => this.below(way.z * k, -way.x * k) > deep
    if (now - a.tick > 3) { a.tick = now; const l = empty(half), r = empty(-half); a.yes = l && r || l !== r && empty(l ? -1.7 * half : 1.7 * half) /* he stands on its one side */ } if (!a.yes) return 0
    const far = Math.max(0.3, b.speed * HELP.keep[1]), on = far + 0.12, w = Math.atan2(way.x, way.z); if (this.below(way.x * far, way.z * far) < deep || this.below(way.x * on, way.z * on) < deep /* a slit, which any foot steps over */) return 0
    for (let i = 2; i < 12; i++) { const t = (i & 1 ? -1 : 1) * (i >> 1) / 5 * most, x = Math.sin(w + t), z = Math.cos(w + t), off = t > 0 ? 0.07 : -0.07; if (this.below(x * far, z * far) < deep && this.below(x * far - z * off, z * far + x * off) < deep) return t }
    return this.below(way.x * 0.12, way.z * 0.12) < deep ? 0 : NaN
  }
  /** If it ends within a second and a half: the fall of the mover worked out ahead, with a ray along each quarter of a second of the way down. Looked for anew on every third step, and at once when his speed is not the one that was expected. Nothing while a wall is in the way: against it he will fall straight down. */
  landing(): Landing | null {
    const a = this.lands, { b } = this, m = b.m, v = b.e.vel, L = a.is, now = b.e.g.clock.tick
    if (a.tick === now) {
      if (b.moved && !this.after) { this.after = true; L.t -= STEP }
      return a.yes ? L : null
    }
    // The dive asks before moving and the cue asks afterwards. The end of
    // the last step is the start of this one. Count that interval only once.
    const steps = 1 + Number(b.moved) - Number(this.after)
    this.after = b.moved
    const same = a.tick === now - 1 && Math.abs(v.y - this.next) < 0.01; a.tick = now; this.next = v.y - m.pull(v.y, b.held) * STEP; if (m.grounded) { a.yes = false; return null }
    if (same && ++this.guess % 3) { L.t -= steps * STEP; a.yes &&= L.t > 0 } else { this.guess = 0; a.yes = !b.e.g.physics.dirty && this.arc(L, 1, 0, 15) } return a.yes ? L : null
  }
  /** Steps since it was worked out: counted from his own leap, so that the same flight is foreseen alike whenever it begins. */ private guess = 0
  private readonly further: Landing = { t: 0, at: v3(), out: v3(), speed: 0 }
  /** By what share he has to be faster to come down on a top that he would just miss: 1 if he misses none. */
  short(): number {
    const { b } = this, L = this.further, [metres, most] = HELP.short, toes = b.r * 0.6, y = this.arc(L, 1, toes, 6) ? L.at.y : -Infinity; if (!this.arc(L, 1 + most, toes, 6) || L.at.y < y + 0.3) return 1
    const k = Math.min(most, metres / Math.max(0.1, b.speed * L.t)); return this.arc(L, 1 + k / 2, toes, 6) && L.at.y > y + 0.3 ? 1 + k / 2 : this.arc(L, 1 + k, toes, 6) && L.at.y > y + 0.3 ? 1 + k : 1
  }
  /** Works out where the fall ends that he is on, with so much of his flat speed, for what is so far before his middle; along straight lines that take so many steps each. */
  private arc(L: Landing, share: number, toes: number, steps: number): boolean {
    const { b } = this, m = b.m, v = b.e.vel, p = b.e.pos, vx = v.x * share, vz = v.z * share, k = toes / Math.max(1e-6, Math.hypot(v.x, v.z)), x0 = p.x + v.x * k, z0 = p.z + v.z * k
    const F = _f; F.n = 0; F.y = p.y; F.v = v.y; F.held = b.held; while (F.v > 0 && F.n < 90) onward(m)
    while (F.n < 90) {
      const { n, y, v: f, held } = F; for (let i = 0; i < steps; i++) onward(m); const x = vx * steps * STEP, down = y - F.y, z = vz * steps * STEP, far = Math.hypot(x, down, z); if (far < 1e-6) return false
      const X = x0 + vx * n * STEP, Y = y + 0.05, Z = z0 + vz * n * STEP, h = this.cast(X, Y, Z, x / far, -down / far, z / far, far, true); if (!h) continue; if (h.timeOfImpact < 1e-3 || h.normal.y < 0.5) return false
      // That line once more, to the step on which he is there.
      const k = h.timeOfImpact / far; L.at.set(X + x * k, Y - down * k, Z + z * k); F.n = n; F.y = y; F.v = f; F.held = held; do onward(m); while (F.y > L.at.y && F.n < 90)
      L.t = F.n * STEP; L.speed = -F.v; L.out.copy(h.normal as Vector3); L.host = this.owner(h); return true
    } return false
  }
  water() {
    const a = this.wet; if (this.known(a)) return a.yes ? a.is : null; const p = this.b.e.pos, W = (this.b.e.g as any).water; if (!W?.depth) return null
    a.is.top = W.height(p.x, p.z); if (!(a.is.top > p.y)) return null // how deep it is under him takes a line through all that stands there: nobody asks who stands above it
    a.is.depth = W.depth(p.x, p.z); a.yes = a.is.depth > 0; return a.yes ? a.is : null
  }
  thing(kind: string): Knob | null {
    const { b } = this, g = b.e.g, gear = gearOf(g); this.best = undefined; this.near = HELP.use[0] + b.speed * HELP.use[1]
    if (kind === 'ladder' || kind === 'rope') { for (const c of gear.climb) if ((c.kind === 'rope') === (kind === 'rope')) this.see(c.e, c.e.pos) }
    else if (kind === 'rail' || kind === 'zip') { for (const r of gear.rails) if (r.hang === (kind === 'zip')) for (const q of r.points) this.see(r.e, q) }
    else for (const e of g.all(kind) as Entity[]) if (kind !== 'door' || 'pushedBy' in e /* others open by g.use, as they always have */) this.see(e, e.pos)
    return this.best ? knobOf(this.best) : null
  }
  private see(e: Entity, at: Vector3) { const p = this.b.e.pos, d = Math.hypot(at.x - p.x, at.z - p.z); if (e.alive && d < this.near) { this.near = d; this.best = e } }
  /** Where a grip is in the world. */ placeOf(g: Grip) { return gripPlace(g, _p) }
}
