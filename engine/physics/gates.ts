// Openings in the world through which one comes out of another: what a portal is for the rules. Whoever walks, falls, drives or is thrown into one is in the other a moment later, turned as that one is and as fast as before.
// The wall in which an opening hangs is solid for everybody but those who stand in it; its rim holds them. All of it is sums, square roots and nothing else: the same on every machine.
import type RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { clamp, yawOf } from '../core/math'
import type { Game } from '../game'
import type { Mover } from '../char/controller'

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _q = new Quaternion(), TURN = new Quaternion(0, 1, 0, 0), WAY = { d: 0, gate: undefined as Gate | undefined }
type Walker = Entity & { mover?: Mover; height?: number; radius?: number; actor?: boolean }
/** Somebody who stands upright whatever happens is where the middle of his body is; anything else is where it is. */
const upright = (e: Walker) => !!e.mover, middle = (e: Walker, p: Vector3, to: Vector3) => { to.copy(p); if (upright(e)) to.y += (e.height ?? 1.8) / 2; return to }

/** One of two openings. */
export class Gate {
  readonly at = new Vector3(); /** Its sides as whoever stands before it sees them, and the way it looks. */ readonly right = new Vector3(1, 0, 0); readonly up = new Vector3(0, 1, 0); readonly front = new Vector3(0, 0, 1)
  /** Half its width and height. */ readonly half: [number, number]; other!: Gate
  /** Does it lead anywhere now? And do people and things go through, or only looks? */ open = true; walk = true; /** How it is turned. */ readonly quat = new Quaternion()
  constructor(w: number, h: number, readonly round = false) { this.half = [w / 2, h / 2] }
  /** Puts it somewhere. */
  put(at: Vector3, turn: Quaternion) { this.at.copy(at); this.quat.copy(turn).normalize(); this.right.set(1, 0, 0).applyQuaternion(this.quat); this.up.set(0, 1, 0).applyQuaternion(this.quat); this.front.set(0, 0, 1).applyQuaternion(this.quat) }
  /** Metres before it, or behind it if less than 0; to the right of its middle; above its middle. */
  before(p: Vector3) { return _d.subVectors(p, this.at).dot(this.front) } across(p: Vector3) { return _d.subVectors(p, this.at).dot(this.right) } above(p: Vector3) { return _d.subVectors(p, this.at).dot(this.up) }
  /** Does it lie rather than stand? */ get flat() { return Math.abs(this.front.y) > 0.5 }
  /** Is a place before or behind the hole, not beside it? slack: so many metres beside count as well. */
  holds(p: Vector3, slack = 0) { const x = Math.abs(this.across(p)), y = Math.abs(this.above(p)), [a, b] = this.half; return x < a + slack && y < b + slack && (!this.round || (x / (a + slack)) ** 2 + (y / (b + slack)) ** 2 < 1) }
  /** Takes a place, a direction or a turn through it, to the other side. */
  place(p: Vector3): Vector3 { const x = this.across(p), y = this.above(p), z = this.before(p), o = this.other; return p.copy(o.at).addScaledVector(o.right, -x).addScaledVector(o.up, y).addScaledVector(o.front, -z) }
  way(v: Vector3): Vector3 { const x = v.dot(this.right), y = v.dot(this.up), z = v.dot(this.front), o = this.other; return v.set(0, 0, 0).addScaledVector(o.right, -x).addScaledVector(o.up, y).addScaledVector(o.front, -z) }
  turn(q: Quaternion): Quaternion { return q.premultiply(_q.copy(this.quat).invert()).premultiply(TURN).premultiply(this.other.quat).normalize() }
  /** Where eyes look that come through and looked so before (down above 0): the same way, but upright, for nobody walks on his head. If that is steeply down or up, his crown says which way he faces: so nothing turns before his eyes. Out of a wall he looks where he flies. */
  look(yaw: number, pitch: number): [yaw: number, pitch: number] {
    const c = Math.cos(pitch), s = Math.sin(pitch), x = Math.sin(yaw), z = Math.cos(yaw), v = this.way(_a.set(x * c, -s, z * c)), up = clamp(v.y, -1, 1); if (Math.hypot(v.x, v.z) < 0.5) { if (this.other.flat) this.way(v.set(x * s, c, z * s)).multiplyScalar(up < 0 ? 1 : -1); else v.copy(this.other.front) }
    return [yawOf(v.x, v.z), clamp(-Math.asin(up), -1.35, 1.35)]
  }
}
/** All openings of a scene. */
export class Gates {
  readonly all: Gate[] = []; private readonly far = new WeakMap<RAPIER.Collider, Map<Gate, boolean>>(); /** What does not meet in this step: loose things in an opening, and what lies behind that. */ private readonly apart = new Map<number, Set<number>>(); private marked: RAPIER.Collider[] = []
  readonly hooks = { filterContactPair: (a: number, b: number) => this.apart.get(a)?.has(b) || this.apart.get(b)?.has(a) ? null : 1 /* push as usual */, filterIntersectionPair: () => true }
  constructor(readonly g: Game) {}
  /** For each opening that one can go into now, how far it still is to a place from where one comes out, as the crow flies; there may be more of them in a row. */
  left(b: Vector3): { x: Gate; left: number }[] {
    const l = this.all.filter((x) => x.open && x.walk).map((x) => ({ x, left: x.other.at.distanceTo(b) })); for (let n = 1; n < l.length; n++) for (const p of l) for (const q of l) if (q.x !== p.x.other) p.left = Math.min(p.left, p.x.other.at.distanceTo(q.x.at) + q.left); return l
  }
  /** The first opening on the way from one place to another, where that is clearly shorter than going straight there. */
  shorter(a: Vector3, b: Vector3): Gate | undefined { let best: Gate | undefined, least = a.distanceTo(b) * 0.8; for (const { x, left } of this.left(b)) { const d = a.distanceTo(x.at) + left; if (d < least) { least = d; best = x } } return best }
  /** They have been moved: what lay behind them is another wall now. */
  moved(...l: Gate[]) { for (const c of this.asked) for (const x of l) this.far.get(c)?.delete(x) } private readonly asked = new Set<RAPIER.Collider>()
  /** The first opening that a line goes into, and after how many metres. dir has length 1. */
  cross(from: Vector3, dir: Vector3, max: number): { d: number; gate: Gate } | undefined {
    WAY.gate = undefined; WAY.d = max; for (const x of this.all) if (x.open) { const into = -dir.dot(x.front), d = into > 1e-6 ? x.before(from) / into : -1; if (d < 0 || d > WAY.d) continue; if (x.holds(_c.copy(from).addScaledVector(dir, d))) { WAY.d = d; WAY.gate = x } }
    return WAY.gate ? WAY as { d: number; gate: Gate } : undefined
  }
  /** The openings out of which somebody has come and his camera has not, the last one first: only through these it looks at him. Whatever else stands between the two is for it what it is for everybody, a wall or a frame in the air. */ readonly held = new Map<Entity, Gate[]>()
  /** The point of an opening, a hand's breadth inside its rim, that is nearest to where a line from a to b meets its plane; nothing where it does not, or more than so many metres beside it. */
  inside(x: Gate, a: Vector3, b: Vector3, to: Vector3, most = 2.5): Vector3 | undefined {
    const u = x.before(a), v = x.before(b); if (!(u > 0.02 && v < -0.02)) return; to.lerpVectors(a, b, u / (u - v)); const p = x.across(to), q = x.above(to), k = x.round ? 0.7 : 1, w = Math.max(0.05, x.half[0] - 0.2) * k, h = Math.max(0.05, x.half[1] - 0.2) * k, dp = clamp(p, -w, w) - p, dq = clamp(q, -h, h) - q
    return Math.hypot(dp, dq) > most ? undefined : to.addScaledVector(x.right, dp).addScaledVector(x.up, dq)
  }
  /** Is there an opening in the ground at a place? Nobody lands there, and nothing throws a shadow on it. */
  lies(x: number, y: number, z: number): boolean { for (const o of this.all) if (o.open && o.front.y > 0.5 && Math.abs(o.at.y - y) < 0.3 && o.holds(_c.set(x, o.at.y, z))) return true; return false }
  /** The upright opening just behind which a place is, where whoever stands in it has a foot or a hand: that place is before the other one. */
  within(p: Vector3, deep = 1.2): Gate | undefined { for (const x of this.all) if (x.open && x.walk && !x.flat && !x.other.flat) { const d = x.before(p); if (d < 0 && d > -deep && x.holds(p)) return x } }
  /** Does all of something solid lie behind an opening? Then it is the wall in which that hangs, or what comes after it. */
  behind(x: Gate, c: RAPIER.Collider): boolean {
    let m = this.far.get(c), v = m?.get(x); if (v !== undefined) return v; const s = c.shape as any, t = c.translation() as Vector3, q = _q.copy(c.rotation() as Quaternion); let most = x.before(_a.copy(t)); if (s.indices || s.heights) most = 0 /* a net of triangles is all round: whoever stands in the opening has the ground before it */
    else if (s.vertices) { most = -Infinity; for (let i = 0; i < s.vertices.length; i += 3) most = Math.max(most, x.before(_a.set(s.vertices[i], s.vertices[i + 1], s.vertices[i + 2]).applyQuaternion(q).add(t))) } else { const h = s.halfExtents ?? { x: s.radius ?? 0, y: (s.halfHeight ?? 0) + (s.radius ?? 0), z: s.radius ?? 0 }; for (const k of ['x', 'y', 'z'] as const) most += Math.abs(_a.set(+(k === 'x'), +(k === 'y'), +(k === 'z')).applyQuaternion(q).dot(x.front)) * h[k] }
    v = most < 0.07; if (!c.parent() || c.parent()!.isFixed()) { if (!m) this.far.set(c, m = new Map()); m.set(x, v); this.asked.add(c) } return v
  }
  /** Does somebody stand before an opening, and is this what lies behind it? Then it is no wall to him: he walks on, and leans on nothing. */
  lets(e: Walker, c: RAPIER.Collider): boolean { for (const x of this.all) if (x.open && x.walk) { const at = middle(e, e.pos, _b), d = x.before(at); if (d > -0.6 && d < 3 && x.holds(at, 0.1) && this.behind(x, c)) return true } return false }
  /** The opening in which somebody upright stands, or into which he comes with this step. */
  round(e: Walker, r: number, h: number, step: Vector3): Gate | undefined {
    for (const x of this.all) if (x.open && x.walk) {
      const c = middle(e, e.pos, _b), flat = x.flat, deep = flat ? h / 2 : r, d = x.before(c), into = Math.max(0, -step.dot(x.front)); if (d > deep + 0.15 + into || d < -deep - 0.15) continue
      const a = Math.abs(x.across(c)), b = x.above(c), k = flat ? 0.1 /* whose middle is over a hole slips in */ : 0 /* and whoever walks against a doorpost slips past it */; if (a < Math.max(0.05, x.half[0] - k) && (flat ? Math.abs(b) < Math.max(0.05, x.half[1] - k) : b - h / 2 > -x.half[1] - 0.5 && b + h / 2 < x.half[1] + 0.25)) return x
    }
  }
  /** Its rim keeps whoever stands in it where the hole is. */
  hold(x: Gate, e: Walker, r: number, h: number) {
    const c = middle(e, e.pos, _b), flat = x.flat, d = x.before(c); if (Math.abs(d) > (flat ? h / 2 : r)) return; const a = x.across(c), b = x.above(c), wide = Math.max(0, x.half[0] - r), tall = Math.max(0, x.half[1] - r)
    const most = 0.1 /* metres a step */, by = (v: number, to: number) => clamp(clamp(v, -to, to) - v, -most, most); e.pos.addScaledVector(x.right, by(a, wide)); if (flat) e.pos.addScaledVector(x.up, by(b, tall)); else if (b - h / 2 < -x.half[1]) { e.pos.y += -x.half[1] - b + h / 2; if (e.vel.y < 0) e.vel.y = 0 }
  }
  /** Where somebody is seen a second time who stands in an opening, or so near before one that some of him may be through: his middle at the other end. Only for what is drawn. */
  second(mid: Vector3, reach: number, to: Vector3): Vector3 | undefined { for (const x of this.all) if (x.open && x.walk && Math.abs(x.before(mid)) < reach && x.holds(mid, 0.1)) return x.place(to.copy(mid)) }
  /** Before bodies meet: loose things in an opening do not touch what lies behind it. */
  loosen() {
    const { apart, marked, g } = this, P = g.physics; for (const c of marked.splice(0)) if (P.world.getCollider(c.handle)) c.setActiveHooks(0); if (apart.size) apart.clear()
    for (const b of P.bodies) if (b.kind === 'dynamic' && !b.rb.isSleeping()) for (const x of this.all) {
      if (!x.open || !x.walk) continue; const { e } = b, big = this.size(e), d = x.before(e.pos), into = Math.max(0, -e.vel.dot(x.front)) / 60; if (d > big + into + 0.1 || d < -big - 0.1 || !x.holds(e.pos, 0.05)) continue; const near: number[] = [], own = new Set(b.colliders.map((c) => c.handle)), h = big + into + 0.1
      P.world.collidersWithAabbIntersectingAabb(e.pos, { x: h, y: h, z: h }, (c) => { if (!own.has(c.handle) && this.behind(x, c)) near.push(c.handle); return true }); if (!near.length) continue
      for (const c of b.colliders) { c.setActiveHooks(P.R.ActiveHooks.FILTER_CONTACT_PAIRS); marked.push(c); let s = apart.get(c.handle); if (!s) apart.set(c.handle, s = new Set()); for (const n of near) s.add(n) }
    }
  }
  get busy() { return this.apart.size > 0 }
  private readonly sizes = new WeakMap<Entity, number>()
  /** How far something reaches from where it is. */
  size(e: Entity): number {
    let r = this.sizes.get(e); if (r !== undefined) return r; r = 0.2; for (const c of e.body?.colliders ?? []) { const s = c.shape as any, t = c.translationWrtParent?.() as Vector3 | null, h = s.halfExtents; r = Math.max(r, (t ? Math.hypot(t.x, t.y, t.z) : 0) + (h ? Math.hypot(h.x, h.y, h.z) : (s.radius ?? 0.3) + (s.halfHeight ?? 0))) } this.sizes.set(e, r); return r
  }
  /** Whoever has gone into an opening with this step comes out of the other one, and with him whom and what he carries, before him or behind him: they never go by themselves. bearer says who carries somebody. Gives back who, into which, by how much that has turned them round, and who has carried them. */
  pass(bearer: (e: Entity) => Entity | undefined): [Entity, Gate, number, Entity?][] {
    const out: [Entity, Gate, number, Entity?][] = []; let borne: [Entity, Entity][] | undefined; for (const e of this.g.entities as Walker[]) {
      const by = bearer(e); if (by) { (borne ??= []).push([e, by]); continue } if (e.parent || !e.alive && !e.tags.has('corpse') || e.pos.equals(e._p0) || e._jump || e.body?.kind === 'static' || e.tags.has('shot')) continue; const now = middle(e, e.pos, _a), was = middle(e, e._p0, _b)
      for (const x of this.all) { if (!x.open || !x.walk) continue; const d = x.before(now), d0 = x.before(was); if (d > 0 || d0 <= 0 || d < -6 || !x.holds(_c.lerpVectors(was, now, d0 / (d0 - d)), 0.1)) continue; const yaw = e.yaw; this.send(e, x); out.push([e, x, e.yaw - yaw]); break }
    }
    if (borne) for (let i = 0; i < out.length; i++) for (const [e, by] of borne) if (by === out[i][0]) { const x = out[i][1], { yaw } = e; this.send(e, x, true); out.push([e, x, e.yaw - yaw, by]) }
    return out
  }
  /** Takes somebody through. borne: he is where he is on somebody else, also if that is still before the opening. */
  send(e: Walker, x: Gate, borne = false) {
    const half = upright(e) ? (e.height ?? 1.8) / 2 : 0, o = x.other, over = (p: Vector3) => { p.y += half; x.place(p); p.y -= half }; over(e.pos); over(e._p0); const past = o.before(middle(e, e.pos, _a)); if (past < 1e-3 && !borne) e.pos.addScaledVector(o.front, 1e-3 - past); x.way(e.vel); x.way(e._v0)
    if (!upright(e)) { x.turn(e.quat); x.turn(e._q0); if (e.body?.kind === 'dynamic') x.way(e.body.spin) } else {
      // Nobody walks on his head: he looks where he looked, as far as that is along the ground.
      const f = x.way(_c.copy(e.forward)); if (Math.hypot(f.x, f.z) < 0.35) { if (o.flat) x.way(f.set(0, f.y < 0 ? 1 : -1, 0)); else f.copy(o.front) } if (Math.hypot(f.x, f.z) > 1e-3) e.yaw = yawOf(f.x, f.z); e._q0.copy(e.quat); const m = e.mover!; x.way(m.carry); m.ground = undefined; if (o.flat || x.flat) { m.grounded = false; m.free = 0.1 }
    }
  }
}
