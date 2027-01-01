// How things get about: the orders an entity can be given (goTo, chase, flee, wander, patrol, circle), following a way,
// jumping and dropping where it says so, opening doors, keeping out of each other's way, and getting unstuck.
// Works for anything with move(dir, run) such as characters, and for plain entities, which it moves along the ground.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { check, fail } from '../core/errors'
import { clamp, dampAngle, toVec, yawOf, type Place } from '../core/math'
import { pushFor } from '../char/motion/drive'
import { ruled } from '../char/skills'
import { burst, float, floats, heft, jumpOf, radiusOf, runOf, spring, walkOf } from './body'
import { AHEAD, Spot, WALK, type Ask, type Can, type Hop, type Layer, type Nav, type Route } from './nav'
import { solidsOf, type Solid } from './solids'

export interface GoOptions {
  /** Metres per second. Default: running for goTo, chase and flee, walking for wander and patrol. */
  speed?: number
  /** Walks instead of running. */
  walk?: boolean
  /** Close enough, in metres. Default 0.4, or touching for chase. */
  near?: number
  /** Keeps facing this while it moves, stepping sideways or backwards. */
  look?: Place
  /** Gives up after this many seconds. Default never. */
  seconds?: number
}
export interface ChaseOptions extends GoOptions {
  /** Runs to where the target will be in this many seconds, to cut it off. Default 0. */
  lead?: number
}
export interface WanderOptions extends GoOptions {
  /** Middle of the area. Default where it stands now. */
  at?: Place
  /** Seconds it stands still between strolls: [least, most]. Default [1.5, 5]. */
  rest?: [number, number]
}
export interface PatrolOptions extends GoOptions {
  /** Seconds it waits at each point. Default 1. */
  wait?: number
  /** Goes back the way it came at the end instead of starting over. */
  back?: boolean
}
export interface FleeOptions extends GoOptions {
  /** How far away is safe, in metres. Default 14. */
  far?: number
}
export interface CircleOptions extends GoOptions {
  /** 1 goes round to the left, -1 to the right. Default whichever is free. */
  side?: number
}

/** What an order gives back. Await it: true when it was done, false when it could not be or something else came up. */
export class Trip implements PromiseLike<boolean> {
  done = false; ok = false; private wake: ((v: boolean) => void)[] = []
  constructor(private g: Game) {}
  /** @internal */ end(ok: boolean) { if (this.done) return; this.done = true; this.ok = ok; if (this.wake.length) { this.g.clock.woke = true; for (const f of this.wake) f(ok) } this.wake = [] }
  then<A = boolean, B = never>(yes?: ((v: boolean) => A | PromiseLike<A>) | null, no?: ((e: any) => B | PromiseLike<B>) | null): Promise<A | B> { return new Promise<boolean>((r) => { if (this.done) r(this.ok); else this.wake.push(r) }).then(yes, no) }
}

type Kind = 'goTo' | 'chase' | 'flee' | 'wander' | 'patrol' | 'circle' | 'rush'
interface Order { kind: Kind; to?: Place; e?: Entity; o: any; trip: Trip; t: number; run(dt: number): void; best: number; bestAt: number; /** The nearest it has been to its goal when it asked for another way, when that was, and how many have brought it no nearer since. */ near: number; nearAt: number; ways: number; /** It came out of their own minds: the game waits for nothing. */ own: boolean }
/** Someone others walk around. */
interface Mark { x: number; y: number; z: number; vx: number; vz: number; r: number; e: Entity; walks: boolean; left: number }

/** Everyone who walks, sorted by place, so that each can see who is near without looking at all of them. */
export class Crowd {
  readonly legs: Legs[] = []; /** Steps between two plans of each walker: 1, or more in a horde. */ lazy = 1; /** Minds think just now: what is ordered meanwhile are their own orders. */ minds = false; private marks: Mark[] = []; private cells = new Map<number, Mark[]>(); private used: Mark[][] = []; private still: Entity[] = []
  constructor(readonly g: Game, readonly nav: Nav) {}
  private put(e: Entity, r: number, walks: boolean, left: number, n: number) {
    const m = this.marks[n] ??= {} as Mark; m.x = e.pos.x; m.y = e.pos.y; m.z = e.pos.z; m.vx = e.vel.x; m.vz = e.vel.z; m.r = r; m.e = e; m.walks = walks; m.left = left
    const k = Math.floor(m.x / 2.5) * 73856093 ^ Math.floor(m.z / 2.5) * 19349663; let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); if (!l.length) this.used.push(l); l.push(m)
  }
  /** Once per step. */
  sort() {
    for (const l of this.used) l.length = 0; this.used.length = 0; if (this.cells.size > 4000) this.cells.clear()
    if (this.g.clock.tick % 12 === 0) this.still = this.g.entities.filter((e) => !(e as any)._legs && ((e as any).mover || (e as any).walker || this.g.players.some((p) => p.entity === e)))
    let n = 0; for (const l of this.legs) if (l.e.alive) this.put(l.e, l.r, l.moving, l.left, n++)
    for (const e of this.still) if (e.alive) this.put(e, radiusOf(e), false, 0, n++)
  }
  near(x: number, y: number, z: number, d: number, except: Entity, skip: Entity | undefined, out: Mark[]) {
    out.length = 0; for (let i = Math.floor((x - d) / 2.5); i <= Math.floor((x + d) / 2.5); i++) for (let j = Math.floor((z - d) / 2.5); j <= Math.floor((z + d) / 2.5); j++) { const l = this.cells.get(i * 73856093 ^ j * 19349663); if (l) for (const m of l) if (m.e !== except && m.e !== skip && Math.abs(m.y - y) < 1.6 && (m.x - x) ** 2 + (m.z - z) ** 2 < d * d) out.push(m) }
    return out
  }
}

const _v = new Vector3(), _d = new Vector3(), _spot = new Spot(), _join = new Spot(), near: Mark[] = [], ANGLES = [0, 0.3, -0.3, 0.65, -0.65, 1.05, -1.05, 1.6, -1.6, 2.4, -2.4]

/** The part of an entity that carries out orders. e.goTo and the others make it when first used. */
export class Legs {
  /** Half its width, its height, and how far its position lies above its feet. */
  r: number; h: number; foot = 0
  /** What it can do besides walking: jump over gaps, drop off ledges, swim. */
  can: Can
  /** Height it flies at above the ground, or 0 to walk. */ fly = 0
  /** Depth it swims at under the surface, or 0. It then never leaves the water. */ dive = 0
  /** Metres per second when no speed is asked for. */ speed: number; walkSpeed: number
  /** Keeps facing this whatever way it goes. */ look?: Place
  /** Set by the autopilot: it presses this player's buttons instead of moving the entity itself. */ pilot?: Player; /** What it can do on its own feet. */ private own?: Can
  /** Presses the buttons of this player from here on, and can do what that hero can; without one it goes on its own feet again, as it did before. */
  presses(p?: Player, can = this.own ?? this.can) { if (p && !this.pilot) this.own = this.can; if (p || this.pilot) this.can = can; this.pilot = p }
  /** Metres to the next corner of its way. */ left = 0
  /** Its goal cannot be reached: it got as near as it could. */ short = false
  /** True while an order makes it move. */ moving = false
  order: Order | null = null; route: Route | null = null; k = 1
  /** @internal The map for its size. */ readonly L: Layer; private here: Spot | null = null; private spot = new Spot(); private ask: Ask | null = null; private goal = new Vector3(Infinity, 0, 0); private want = { x: 0, z: 0 }; private steer = { x: 0, z: 0 }; private side = 0; private direct = false; private redo = 0; private hopping = 0
  private air: { h: Hop; t: number; vx: number; vz: number; fall: boolean; again?: boolean; lands?: number } | null = null; private stuck = 0; private tried = 0; private crowded = false; /** @internal */ squeeze = 0; private there = false; private was = new Vector3(); private dodge = { t: 0, x: 0, z: 0 }; private knocked = 0; private flyV = 0
  private set = new Vector3(); private shove = new Vector3(); private vy = 0; private strafed?: boolean
  readonly walker: boolean
  constructor(readonly g: Game, readonly nav: Nav, readonly crowd: Crowd, readonly e: Entity) {
    const x = e as any; this.walker = typeof x.move === 'function'
    let s: Solid[] = []; if (!this.walker && e.body && e.body.kind !== 'sensor') { const P = g.physics; for (const c of e.body.colliders) solidsOf(P.R, c.shape, c.translationWrtParent() ?? { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, s, () => { c.clearShapeCache(); return c.shape }) }
    const w = Math.max(0, ...s.map((q) => Math.min(q.x1 - q.x0, q.z1 - q.z0) / 2)), y0 = Math.min(0, ...s.map((q) => q.y0)), y1 = Math.max(0, ...s.map((q) => q.y1))
    this.r = this.walker ? radiusOf(x) : x.radius ?? (w > 0 ? clamp(w, 0.1, 4) : 0.35); this.h = x.height ?? (s.length ? Math.max(0.4, y1 - y0) : 1.6); this.foot = this.walker ? 0 : -y0
    // Those that float low go where walkers go; those that fly high go straight.
    const up = floats(x); if (up > 1.2) this.fly = up; else if (up > 0) this.foot = up
    this.speed = runOf(x) ?? 3.6; this.walkSpeed = walkOf(x) ?? this.speed * 0.45; this.can = { jump: 0, drop: 3.2, swim: false }
    // Characters have a stop() of their own, for the move being played; make it end the order too.
    for (let o = Object.getPrototypeOf(x); this.walker && o && o !== Entity.prototype; o = Object.getPrototypeOf(o)) if (Object.prototype.hasOwnProperty.call(o, 'stop') && !o.stop.legs) { const own = o.stop; o.stop = Object.assign(function (this: any, ...a: any[]) { const r = own.apply(this, a); if (typeof a[0] !== 'string') this._legs?.stop(); return r }, { legs: true }) }
    // Props are fixed to the ground until told otherwise; somebody who walks has to come loose.
    e.body?._loosen()
    x._legs = this; nav.walker(e); crowd.legs.push(this); this.L = nav.layerFor(e, undefined, true); this.was.copy(e.pos); this.set.copy(e.vel)
  }

  // ---- orders ----
  private begin(kind: Kind, o: any, run: (dt: number) => void, to?: Place): Trip {
    this.order?.trip.end(false); this.forget(); const t = new Trip(this.g); this.order = { kind, to, e: to instanceof Entity ? to : undefined, o, trip: t, t: 0, run, best: Infinity, bestAt: 0, near: Infinity, nearAt: 0, ways: 0, own: this.crowd.minds }; this.look = o.look; return t
  }
  /** @internal Is it the game that has sent them somewhere? It may wait for them to arrive. */ get sent() { return this.order?.kind === 'goTo' && !this.order.own }
  private forget() { this.runup = null; if (this.ask) this.nav.forget(this.ask); this.ask = null; this.route = null; this.goal.set(Infinity, 0, 0); this.direct = false; this.redo = 0; this.stuck = this.tried = 0; this.short = false }
  /** @internal Those who rest far away ask for no way and keep none: what they were about goes on when they are up again, and then the way is found from where they are, for much may stand elsewhere by then. */
  rests() { if (!this.here && !this.ask && !this.route) return; this.forget(); this.moving = false; this.here = null; this.spot = new Spot() }
  private get top() { const e = this.e; return (this.walker && (this.pilot && this.g.inputs.index.has('sprint') && walkOf(e) === (e as any).speed ? walkOf(e) : runOf(e))) || this.speed }
  private pace(o: GoOptions, walk: boolean) { return o.speed ?? (o.walk ?? walk ? (this.walker && walkOf(this.e)) || this.walkSpeed : this.top) }
  stop() { this.order?.trip.end(false); this.order = null; this.look = undefined; this.forget(); this.want.x = this.want.z = 0; this.free() }
  private finish(ok: boolean) { const o = this.order; this.order = null; this.forget(); this.want.x = this.want.z = 0; this.look = undefined; this.free(); o?.trip.end(ok); if (!ok) this.e.emit('stuck', o?.to) }

  goTo(to: Place, o: GoOptions = {}): Trip {
    const now = this.order; if (now?.kind === 'goTo' && (now.to === to || (!(to instanceof Entity) && toVec(to, _v, (x, z) => this.g.groundAt(x, z)).distanceToSquared(this.goalOf(now.to!)) < 0.09))) { now.o = o; this.look = o.look; return now.trip }
    const at = to instanceof Entity ? to : toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z), 'goTo'), p = toVec(at, _v); if (!now && !this.floating && Math.hypot(p.x - this.e.pos.x, p.z - this.e.pos.z) <= (o.near ?? 0.4) && Math.abs(p.y - this.e.pos.y + this.foot) < 1.6) { this.look = o.look; return this.arrived }
    const trip = this.begin('goTo', o, () => { const o = this.order!.o, r = this.travel(at, o.near ?? 0.4, this.pace(o, false), undefined); if (r === 'there') this.finish(true); else if (r === 'none') this.finish(false); else this.gain() }, to); this.order!.to = at; return trip
  }
  /** Gives up when it has not come any closer for a while; standing next to a crowded goal counts as being there. Closer is by the way that is left, and round a wall that is more than the straight line before there was one: so each way is measured from its own beginning, until one after another has brought it no nearer. */
  private gain() {
    const o = this.order!, r = this.route; let d = this.left; if (r) for (let i = this.k; i < r.pts.length - 1; i++) d += r.pts[i].distanceTo(r.pts[i + 1])
    if (this.ask) {
      if (o.best < Infinity) { const far = Math.hypot(this.goal.x - this.e.pos.x, this.goal.z - this.e.pos.z); if (far < o.near - 1) { o.near = far; o.nearAt = o.t; o.ways = 0 } else if (++o.ways > 9 && o.t - o.nearAt > 60) return this.finish(far < 3.5) }
      o.best = Infinity; o.bestAt = o.t
    } else if (d < o.best - 0.25) { o.best = d; o.bestAt = o.t } else if (o.t - o.bestAt > 7) this.finish(d < 3.5)
  }
  private arrived = (() => { const t = new Trip(this.g); t.end(true); return t })()
  private goalOf(p: Place) { return toVec(p, _d) }
  chase(to: Entity, o: ChaseOptions = {}): Trip {
    if (this.order?.kind === 'chase' && this.order.e === to) { this.order.o = o; this.look = o.look; return this.order.trip }
    return this.begin('chase', o, () => { const o = this.order!.o; if (to.alive === false) return this.finish(true); const v = this.pace(o, false), near = o.near ?? this.r + radiusOf(to) + 0.15; let at: Place = to
      if (o.lead && this.direct && this.here) { const d = this.e.dist(to), t = Math.min(o.lead, d / Math.max(1, v)); if (d > near + 1.5 && this.nav.line(this.L, this.here, to.pos.x + to.vel.x * t, to.pos.z + to.vel.z * t, this.can, _spot)) at = new Vector3(_spot.x, _spot.y, _spot.z) }
      this.travel(at, near, v, to) }, to)
  }
  flee(from: Place, o: FleeOptions = {}): Trip {
    if (this.order?.kind === 'flee' && this.order.to === from) { this.order.o = o; return this.order.trip }
    let to: Vector3 | null = null, next = 0
    return this.begin('flee', o, (dt) => {
      const o = this.order!.o, p = toVec(from, _v), d = Math.hypot(this.e.pos.x - p.x, this.e.pos.z - p.z); if (d >= (o.far ?? 14)) return this.finish(true)
      next -= dt; if (!to || next <= 0 || this.e.dist(to) < 1) { next = 0.7; to = this.away(p.x, p.z) ?? to } if (to) this.travel(to, 0.5, this.pace(o, false), undefined); else this.halt()
    }, from)
  }
  wander(r = 8, o: WanderOptions = {}): Trip {
    if (this.order?.kind === 'wander' && this.order.o.r === r) return this.order.trip
    const home = toVec(o.at ?? this.e, new Vector3(), (x, z) => this.g.groundAt(x, z)), rest = o.rest ?? [1.5, 5]; let to: Vector3 | null = null, wait = this.g.range(0, rest[1])
    return this.begin('wander', { ...o, r }, (dt) => {
      if (wait > 0) { wait -= dt; return this.halt() }
      to ??= this.some(home, r); if (!to) { wait = 2; return }
      const s = this.travel(to, 0.4, this.pace(o, true), undefined); if (s !== 'on') { to = null; wait = this.g.range(rest[0], rest[1]) }
    })
  }
  patrol(points: Place[], o: PatrolOptions = {}): Trip {
    if (!Array.isArray(points) || !points.length || typeof points[0] === 'number') fail(`${this.e.label}.patrol() needs a list of places.`, 'Example: guard.patrol([[0, 0], [8, 0], [8, 6]]).')
    if (this.order?.kind === 'patrol' && this.order.o.points === points) return this.order.trip
    const list = points.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z), 'patrol')), same = this.order?.kind === 'patrol' && this.order.o.list.length === list.length && list.every((p, i) => p.distanceToSquared(this.order!.o.list[i]) < 0.01); if (same) return this.order!.trip
    // Starts at the nearest point, so that a guard who comes back from a chase goes on where he is.
    let i = 0, step = 1, wait = 0; list.forEach((p, k) => { if (this.e.pos.distanceToSquared(p) < this.e.pos.distanceToSquared(list[i])) i = k })
    return this.begin('patrol', { ...o, list, points }, (dt) => {
      if (wait > 0) { wait -= dt; return this.halt() }
      if (this.travel(list[i], 0.4, this.pace(o, true), undefined) !== 'on') { wait = o.wait ?? 1; if (list.length < 2) return; if (o.back && (i + step < 0 || i + step >= list.length)) step = -step; i = (i + step + list.length) % list.length }
    })
  }
  circle(target: Place, r = 5, o: CircleOptions = {}): Trip {
    if (this.order?.kind === 'circle' && this.order.to === target) { this.order.o = { ...o, r }; return this.order.trip }
    let side = o.side ?? (this.g.chance(0.5) ? 1 : -1), flip = 0
    return this.begin('circle', { look: target, ...o, r }, (dt) => {
      const o = this.order!.o, p = toVec(target, _v), x = this.e.pos.x - p.x, z = this.e.pos.z - p.z, d = Math.hypot(x, z) || 1e-3, s = this.pace(o, true); if (target instanceof Entity && !target.alive) return this.finish(true)
      if (d > o.r + 3 || !this.sees(p)) { this.travel(target, Math.max(0.5, o.r), this.top, target instanceof Entity ? target : undefined); return }
      if (o.side) side = o.side; flip -= dt; const out = clamp((o.r - d) * 1.4, -1, 1); let vx = (z / d * side + x / d * out), vz = (-x / d * side + z / d * out); const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l
      if (this.here && flip <= 0 && !this.nav.line(this.L, this.here, this.e.pos.x + vx * 1.1, this.e.pos.z + vz * 1.1, this.can)) { side = -side; flip = 0.8 }
      this.want.x = vx * s; this.want.z = vz * s; this.left = 1
    }, target)
  }
  /** Runs in a straight line for some seconds, whoever stands there. Walls and ledges stop it. */
  rush(x: number, z: number, speed: number, seconds: number): Trip {
    const l = Math.hypot(x, z) || 1; x /= l; z /= l; const own = this.walker && burst(this.e, x, z, speed, seconds)
    return this.begin('rush', {}, () => { if (this.order!.t >= seconds) return this.finish(true); if (this.brink(x, z, speed)) return this.finish(false); this.want.x = own ? 0 : x * speed; this.want.z = own ? 0 : z * speed })
  }
  /** Metres of ground this way, up to so many. A step down is ground as far as it drops; whoever flies or swims needs none. */
  ground(x: number, z: number, most: number): number {
    const { e: { pos: p }, g } = this, n = Math.ceil(most / 0.4); if (this.floating) return most; let y = p.y - this.foot
    for (let i = 1; i <= n; i++) { const X = p.x + x * most * i / n, Z = p.z + z * most * i / n, f = Math.max(g.physics.ground(X, Z, y + 1, this.e)?.y ?? -Infinity, g.terrainHeight?.(X, Z) ?? -Infinity); if (f < y - Math.max(0.6, this.can.drop)) return most * (i - 1) / n; y = f }
    return most
  }
  /** Is it about to run over an edge? */
  private brink(x: number, z: number, speed: number) { const far = 0.3 + speed / 30; return (this.e as any).grounded !== false && this.ground(x, z, far) < far - 0.01 }
  /** Leaps through the air and lands at a place after some seconds, however far it is. */
  leapTo(at: Vector3, seconds: number) {
    const p = this.e.pos, e = this.e as any, dx = at.x - p.x, dz = at.z - p.z, dy = at.y - (p.y - this.foot), G = this.g.physics.gravity, b = at.clone(); this.order?.trip.end(false); this.order = null; this.forget()
    this.air = { h: { from: null as any, to: null as any, a: p.clone(), b, gap: 0, cost: 0 }, t: 0, vx: dx / seconds, vz: dz / seconds, fall: false, lands: seconds }
    if (this.walker) { const [up, down] = heft(e), q = seconds / (1 / Math.sqrt(up * G) + 1 / Math.sqrt(down * G)), H = Math.max(0.2, q * q / 2 + dy * 0.5); e.vel.x = this.air.vx; e.vel.z = this.air.vz; spring(e, H) } else { this.vy = (dy + G * seconds * seconds / 2) / seconds; e.emit('jump') }
  }
  private sees(p: Vector3) { return this.floating || !!this.here && this.nav.line(this.L, this.here, p.x, p.z, this.can) }
  private halt() { this.want.x = this.want.z = 0; this.stuck = 0 }
  /** The best place to run to from a danger: far from it, and not into a corner. */
  private away(x: number, z: number): Vector3 | null {
    const p = this.e.pos, base = Math.atan2(p.x - x, p.z - z); let best: Vector3 | null = null, top = -Infinity; if (!this.here) return new Vector3(p.x + Math.sin(base) * 8, p.y, p.z + Math.cos(base) * 8)
    for (let i = 0; i < 9; i++) {
      const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62, X = p.x + Math.sin(a) * 8, Z = p.z + Math.cos(a) * 8, ok = this.nav.line(this.L, this.here, X, Z, this.can, _spot), run = Math.hypot(_spot.x - p.x, _spot.z - p.z)
      const s = Math.hypot(_spot.x - x, _spot.z - z) + run * 0.6 + (ok ? 2 : 0) - i * 0.15; if (run > 1 && s > top) { top = s; best = new Vector3(_spot.x, _spot.y, _spot.z) }
    }
    // Cornered: look for a way out somewhere further off.
    if (!best || top < Math.hypot(p.x - x, p.z - z) + 1.5) for (let i = 0; i < 5; i++) { const q = this.some(p, 16); if (q) { const s = Math.hypot(q.x - x, q.z - z) - 2; if (s > top) { top = s; best = q } } }
    return best
  }

  // ---- getting there ----
  /** Heads for a place. 'there' when near enough, 'none' when there is no way at all. target is set for a moving goal. */
  private travel(to: Place, stop: number, speed: number, target: Entity | undefined): 'there' | 'on' | 'none' {
    const e = this.e, p = toVec(to, _v), d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z), dy = p.y - (e.pos.y - this.foot)
    if (this.floating) { if (d <= stop) { this.halt(); return 'there' } this.left = d; this.toward(p.x, p.z, speed, 0); return 'on' }
    this.there = d <= stop + (this.there ? 0.35 : 0) && Math.abs(dy) < Math.max(1.6, this.h); if (this.there) { this.halt(); this.left = 0; return 'there' }
    if (!this.here) { this.toward(p.x, p.z, speed, 0); this.left = d; return 'on' }
    this.redo--
    const moved = Math.hypot(p.x - this.goal.x, p.z - this.goal.z) + Math.abs(p.y - this.goal.y)
    if (this.redo <= 0 || moved > clamp(d * 0.15, 0.4, 4)) {
      // Straight on when nothing is in the way, which is most of the time. What is far off and not on the map yet it looks over in a few steps.
      const clear = this.nav.fair(this.L, this.here, p.x, p.z, this.can, _spot, this.redo > -9 ? AHEAD : undefined); if (!clear && this.nav.later) { this.redo = Math.min(this.redo, 0); this.left = d; return 'on' }
      this.direct = clear && Math.abs(_spot.y - p.y) < 1.3
      if (this.direct) { this.route = null; this.short = false; this.goal.copy(p); this.redo = 6 + e.id % 3 }
      else if (target) this.shared(p, d)
      else if (!this.ask && (moved > 0.4 || !this.route)) { this.goal.copy(p); this.redo = 1e9; this.request(to) }
    }
    if (this.direct) { this.left = d; this.toward(p.x, p.z, speed, target || this.order?.kind === 'patrol' ? 0 : stop); return 'on' }
    if (!this.route) { if (!this.ask && !target) return 'none'; this.left = d; if (d > 60 && !this.ask?.held) this.toward(p.x, p.z, speed, 0) /* over so far it takes a while to find the way: it sets out meanwhile, until something is in front */; else { this.want.x *= 0.9; this.want.z *= 0.9 } return 'on' }
    this.fresh(to, target)
    const end = this.follow(speed, stop, !target)
    // Where the search for a very long way broke off it asks again, as long as each piece has brought it nearer.
    if (end) { if (target) { this.halt(); this.short = true; return 'there' } if (this.route.cut && d < Math.hypot(p.x - this.route.pts[0].x, p.z - this.route.pts[0].z) - 9) { this.route = null; this.redo = 0; return 'on' } if (this.route.partial) { this.short = true; return d < Math.max(stop, this.r + 1) ? 'there' : 'none' } return 'there' }
    return 'on'
  }
  private request(to: Place) {
    const e = this.e, can = this.hopping > 0 ? this.can : WALK, since = this.g.clock.tick; const q: Ask = this.ask = { L: this.L, can, from: _d.set(e.pos.x, e.pos.y - this.foot + 0.05, e.pos.z).clone(), to, done: (r) => {
      this.ask = null; if (this.g.clock.tick - since > 27) { this.knocked = 0; this.was.copy(e.pos) } /* whoever has stood here for long is not stuck: that counts from where it sets out */ const far = (r?.pts ?? []).reduce((s, p, i, l) => i ? s + p.distanceTo(l[i - 1]) : 0, 0), straight = r ? r.pts[0].distanceTo(this.goal) : 0
      // No way on foot, or a very long one: see whether jumping and dropping helps. Once: many wait in line, and the answer to that may take a minute.
      if ((!r || r.partial || far > straight * 3 + 10) && can === WALK && (this.can.jump > 0 || this.can.drop > 0)) { this.hopping = 240; this.request(to); if (r) this.takes(r); return }
      if (r) { this.takes(r); this.short = false } else { this.route = null; this.redo = 0 }
    } }; this.nav.ask(q)
  }
  /** Takes up a way from where it begins. Whoever has not waited there joins it where it comes nearest, or goes back to its beginning if something is between. */
  private takes(r: Route) {
    const P = r.pts, H = r.hops, { x, y, z } = this.e.pos, here = new Vector3(x, y - this.foot, z); this.route = r; this.k = 1; if (!this.here || Math.hypot(x - P[0].x, z - P[0].z) < 1.5) return
    let near = Infinity, at = 0, X = 0, Z = 0; for (let i = 1; i < P.length; i++) if (!H[i - 1]) { const a = P[i - 1], dx = P[i].x - a.x, dz = P[i].z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < near) { near = d; at = i; X = a.x + dx * t; Z = a.z + dz * t } }
    // It has to be the same ground: under a bridge one is near to a way that leads over it.
    if (at && this.nav.line(this.L, this.here, X, Z, this.can, _join) && (this.nav.line(this.L, _join, P[at].x, P[at].z, this.can, _spot, AHEAD) ? Math.abs(_spot.y - P[at].y) < 1 || this.nav.later : this.nav.later)) { P.splice(0, at, here, new Vector3(X, _join.y, Z)); H.splice(0, at, null, null) } else { P.unshift(here); H.unshift(null) }
  }
  /** Does a straight walk lead to a corner from here? */
  private views(c: Vector3) { return !!this.here && this.nav.line(this.L, this.here, c.x, c.z, this.can, _spot, AHEAD) && !this.nav.later && Math.abs(_spot.y - c.y) < 1 }
  /** Many who chase the same thing share one search. */
  private shared(p: Vector3, d: number) {
    const s = this.nav.spot(this.L, p.x, p.y, p.z, 2.5, _spot), can = this.hopping > 0 ? this.can : WALK; if (!s) { this.redo = 20; return }
    const r = this.nav.toShared(this.L, can, this.here!, s)
    if (r === 'busy') { this.redo = 1; return }
    this.goal.copy(p); this.redo = 16 + this.e.id % 7
    if (r) { let far = 0; for (let i = 1; i < r.pts.length; i++) far += r.pts[i].distanceTo(r.pts[i - 1]); if (far > d * 3 + 10 && this.hopping <= 0 && (this.can.jump > 0 || this.can.drop > 0)) { this.hopping = 240; this.redo = 1 } this.route = r; this.k = 1; this.short = false; return }
    if (this.hopping <= 0 && (this.can.jump > 0 || this.can.drop > 0)) { this.hopping = 240; this.redo = 1; return }
    // Out of reach: get as near as possible, and look again now and then.
    this.redo = 70 + this.e.id % 20; if (!this.ask) this.request(this.order!.to!)
  }
  /** Notices when the ground changed under the way ahead. */
  private fresh(to: Place, target?: Entity) {
    const r = this.route!, nav = this.nav; if (r.at === nav.version) return
    for (const [v, x0, z0, x1, z1] of nav.changes) if (v > r.at) for (let i = Math.max(1, this.k); i < r.pts.length; i++) { const a = i === this.k ? this.e.pos : r.pts[i - 1], b = r.pts[i]; if (Math.min(a.x, b.x) - 1 < x1 && Math.max(a.x, b.x) + 1 > x0 && Math.min(a.z, b.z) - 1 < z1 && Math.max(a.z, b.z) + 1 > z0) { r.at = nav.version; this.redo = 0; if (!target && !this.ask) this.request(to); return } }
    r.at = nav.version
  }
  /** Along the way, corner by corner. True at its end. */
  private follow(speed: number, stop: number, slow: boolean): boolean {
    const r = this.route!, P = r.pts, p = this.e.pos, foot = p.y - this.foot
    for (;;) {
      if (this.k >= P.length) return true
      const c = P[this.k], a = P[this.k - 1], dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), hop = r.hops[this.k - 1]
      if (hop) { this.leap(hop); return false }
      const last = this.k === P.length - 1, leap = !last && !!r.hops[this.k], past = (c.x - a.x) * -dx + (c.z - a.z) * -dz > 0 && d < 1.2, reach = last ? Math.max(0.12, Math.min(stop, 0.3)) : leap ? 0.3 : Math.max(0.28, this.r * 0.7)
      if ((d < reach || (past && !leap)) && Math.abs(c.y - foot) < Math.max(1.2, this.h)) { this.k++; continue }
      // Cut the corner as soon as the next one is in plain view.
      if (!last && !leap && (this.g.clock.tick + this.e.id) % 6 === 0 && this.views(P[this.k + 1])) { this.k++; continue }
      this.left = d; this.toward(c.x, c.z, speed, last && slow ? stop : 0); return false
    }
  }
  /** Opens doors in front of it, and waits for them. */
  private doors() {
    const p = this.e.pos, v = this.want, l = Math.hypot(v.x, v.z); if (l < 0.1) return; const x = v.x / l, z = v.z / l, y = p.y - this.foot
    for (const d of this.nav.doors) {
      const b = d.box; if (p.x < b[0] - 1.6 || p.x > b[3] + 1.6 || p.z < b[2] - 1.6 || p.z > b[5] + 1.6 || y < b[1] - 1.5 || y > b[4]) continue
      let ahead = false; for (let k = 0; k <= 1.5 && !ahead; k += 0.25) { const X = p.x + x * k, Z = p.z + z * k; ahead = X > b[0] - this.r && X < b[3] + this.r && Z > b[2] - this.r && Z < b[5] + this.r } if (!ahead) continue
      if (d.locked()) { this.route = null; this.direct = false; this.redo = 0; this.goal.set(Infinity, 0, 0); return }
      const e = d.e as any, now = this.g.time; if (e.isOpen !== true && !(this.knock.e === e && now - this.knock.at < (e.beaten ? 0.1 : 1.2))) { this.knock.e = e; this.knock.at = now; d.open(this.e) } if (now - this.knock.at < 1.5) this.stuck = this.tried = 0; return
    }
  }
  private knock: { e?: Entity; at: number } = { at: -9 }
  /** Sets the speed it wants, slowing down in front of its goal. */
  private toward(x: number, z: number, speed: number, stop: number) {
    const dx = x - this.e.pos.x, dz = z - this.e.pos.z, d = Math.hypot(dx, dz) || 1e-6, k = stop > 0 ? clamp((d - Math.min(stop, 0.25)) * 4.5 / speed, 0.22, 1) : 1; this.want.x = dx / d * speed * k; this.want.z = dz / d * speed * k
  }

  // ---- through the air ----
  private leap(h: Hop) {
    const e = this.e as any, p = this.e.pos, b = h.b
    if (this.pilot && !h.link?.o.use) {
      const dx = b.x - h.a.x, dz = b.z - h.a.z, l = Math.hypot(dx, dz) || 1, along = (e.vel.x * dx + e.vel.z * dz) / l, fall = b.y - h.a.y < -0.3 && h.gap <= 1.3
      // A wide gap needs a run-up: a few steps back, then straight at the edge, and off it at the last moment.
      const behind = ((h.a.x - p.x) * dx + (h.a.z - p.z) * dz) / l
      if (!fall && h.gap > 1.7) {
        if (!this.runup && !(along > this.top * 0.75 && behind < 0.4)) this.runup = { x: h.a.x - dx / l * 1.8, z: h.a.z - dz / l * 1.8, t: 0, back: true }
        const run = this.runup; if (run) { run.t += 1 / 60; if (run.back && (behind > 1.6 || run.t > 0.9)) run.back = false; if (run.t < 2.4 && (run.back || behind > 0.1)) { if (run.back) this.toward(run.x, run.z, this.top, 0); else this.toward(b.x, b.z, this.top, 0); return } }
      }
      this.off(h, fall); return
    }
    if (h.link) { const o = h.link.o; if (!this.air) { this.air = { h, t: 0, vx: 0, vz: 0, fall: false }; if (o.use) o.use(this.e, b.clone()) } if (o.use) return }
    const dx = b.x - p.x, dz = b.z - p.z, D = Math.hypot(dx, dz) || 1e-3, dy = b.y - (p.y - this.foot), G = this.g.physics.gravity
    if (dy < -0.3 && h.gap <= 1.3 && !h.link) { this.air = { h, t: 0, vx: dx / D * Math.min(this.top, 3.4), vz: dz / D * Math.min(this.top, 3.4), fall: true }; return }
    const H = Math.min(Math.max(dy + 0.45, 0.35 + D * 0.13), h.link ? 99 : this.walker ? Math.max(0.5, jumpOf(e) || 1.6) : 4), [hu, hd] = heft(e), up = G * hu, down = G * hd, T = Math.sqrt(2 * H / up) + Math.sqrt(2 * Math.max(0.05, H - dy) / down), v = h.link ? D / T : Math.min(D / T, Math.max(this.top * 1.4, 7))
    this.air = { h, t: 0, vx: dx / D * v, vz: dz / D * v, fall: false }
    if (this.walker) { e.vel.x = this.air.vx; e.vel.z = this.air.vz; spring(e, H); this.air.lands = T } else { this.vy = Math.sqrt(2 * G * H); e.emit('jump') }
  }
  private runup: { x: number; z: number; t: number; back: boolean } | null = null
  private off(h: Hop, fall: boolean) { const d = Math.hypot(h.b.x - this.e.pos.x, h.b.z - this.e.pos.z) || 1; this.runup = null; this.air = { h, t: 0, vx: (h.b.x - this.e.pos.x) / d * this.top, vz: (h.b.z - this.e.pos.z) / d * this.top, fall }; if (!fall && this.g.inputs.index.has('jump')) { this.pilot!.input.set({ press: ['jump'] }); this.pilot!.input._thumb('jump', true) } }
  /** One step in the air. True while it is still on its way. */
  private flying(dt: number): boolean {
    const a = this.air!, e = this.e as any, p = this.e.pos, b = a.h.b, d = Math.hypot(b.x - p.x, b.z - p.z); a.t += dt; this.stuck = 0
    const y = p.y - this.foot, down = floats(e) > 0 ? a.t >= (a.lands ?? 0.6) : this.walker || this.pilot ? e.grounded !== undefined ? e.grounded : Math.abs(e.vel.y) < 0.05 && a.t > 0.3 : y <= b.y + 0.05 && this.vy <= 0
    if (a.h.link?.o.use) { if ((d < 1 && Math.abs(y - b.y) < 1.2) || a.t > 12) { this.landed(a.t <= 12) } else this.want.x = this.want.z = 0; return !!this.air }
    if ((a.t > 0.18 && down && (Math.abs(y - b.y) < 0.6 || !a.fall)) || a.t > 4) { this.landed(d < 1.4 && Math.abs(y - b.y) < 0.9); return false }
    if (this.pilot && !a.fall && this.g.inputs.index.has('jump')) {
      // Let go at the top; a second jump, if there is one, when the first will not reach.
      const falling = e.vel.y < -0.5, short = d > 0.6 && falling && y < b.y + d * 0.55; const again = short && !a.again && (e.jumps ?? 1) > 1; if (again) this.pilot.input.set({ press: ['jump'] }); this.pilot.input._thumb('jump', again || !(falling && !a.again)); if (short) a.again = true
    }
    const l = d > 0.15 ? Math.hypot(a.vx, a.vz) / d : 0; this.want.x = (b.x - p.x) * l; this.want.z = (b.z - p.z) * l; if (this.walker && !this.pilot && !a.fall && !down) { e.vel.x = this.want.x; e.vel.z = this.want.z } return true
  }
  private landed(ok: boolean) { if (this.pilot && this.g.inputs.index.has('jump')) this.pilot.input._thumb('jump', false); this.air = null; this.k++; if (!ok) { this.route = null; this.redo = 0; this.goal.set(Infinity, 0, 0) } }

  // ---- one step ----
  /** @internal */ tick(dt: number) {
    const e = this.e, x = e as any, p = e.pos; if (!e.alive) { const t = this.order?.trip; this.order = this.air = null; this.forget(); t?.end(false) } if (!e.alive || e.parent) return
    if (this.hopping > 0) this.hopping--
    if (this.floating) this.here = null; else { const s = this.nav.spot(this.L, p.x, p.y - this.foot, p.z, 1.1, this.spot); this.here = s }
    const o = this.order
    // Held up by others for a while, it makes itself thin; so no crowd locks up for good.
    this.squeeze = clamp(this.squeeze + (this.crowded && this.moving && Math.hypot(e.vel.x, e.vel.z) < 0.35 * Math.hypot(this.want.x, this.want.z) ? dt * 1.4 : -dt * 0.7))
    if (this.air) this.flying(dt)
    else if (o) { o.t += dt; if (o.o.seconds && o.t > o.o.seconds) this.finish(false); else { o.run(dt); if (this.nav.doors.length) this.doors() } } else { this.want.x = this.want.z = 0 }
    // No blow, dash or charge of its own carries it over an edge. Whom others push flies off.
    const own = x.walker ?? x, v = own.burst && !this.pilot ? Math.hypot(e.vel.x, e.vel.z) : 0; if (v > 1 && this.brink(e.vel.x / v, e.vel.z / v, v)) { own.burst = undefined; e.vel.x = e.vel.z = 0 }
    const wx = this.want.x, wz = this.want.z, s = Math.hypot(wx, wz); this.moving = s > 0.05
    if (this.air || this.runup || o?.kind === 'rush') { this.steer.x = wx; this.steer.z = wz } else { this.avoid(wx, wz, s, dt); if (s > 0.3 && !(x.rooted > 0)) this.watch(dt, s); else if (s <= 0.3) this.stuck = 0 }
    if (this.pilot) this.press(); else if (this.floating) this.hover(dt); else if (this.walker) this.drive(dt); else this.carry(dt)
  }
  /** Keeps out of others' way: lines up behind those who go the same way, and steps round those who do not. */
  private avoid(wx: number, wz: number, s: number, dt: number) {
    const e = this.e, st = this.steer, p = e.pos; if (s < 0.05) { st.x = st.z = 0; this.crowded = false; if (this.dive) this.shore(); return }
    if (this.dodge.t > 0) { this.dodge.t -= dt; st.x = this.dodge.x * s; st.z = this.dodge.z * s; this.edge(); return }
    if (Math.floor((this.g.clock.tick + e.id) / this.crowd.lazy) % 3) { if (!this.crowded) { st.x = wx; st.z = wz } this.edge(); return }
    this.crowd.near(p.x, p.y, p.z, 1.6 + s * 0.55 + this.r, e, this.order?.e, near)
    this.crowded = near.length > 0; if (!this.crowded) { st.x = wx; st.z = wz; this.side = 0; this.edge(); return }
    const ux = wx / s, uz = wz / s, cx = e.vel.x, cz = e.vel.z, T = 1.15, tight = 1 - 0.36 * this.squeeze; let cap = s, others = 0, lead = Infinity, lx = 0, lz = 0
    for (const m of near) {
      const dx = m.x - p.x, dz = m.z - p.z, mv = Math.hypot(m.vx, m.vz), along = m.vx * ux + m.vz * uz, R = (this.r + m.r) * tight
      if (m.walks && (along > 0.72 * mv || mv < 0.3)) {
        const ahead = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux); if (ahead > 0.45 && side < 1.3 && mv > 0.5 && ahead + side < lead) { lead = ahead + side; lx = dx; lz = dz }
        const first = this.left < m.left - 0.05 || (this.left < m.left + 0.05 && e.id < m.e.id)
        if (!first && ahead > -0.25 && ahead < R + 0.8 && side < R * 0.8) cap = Math.min(cap, Math.max(0, along) + Math.max(0, ahead - R) * 6 + s * 0.12 + s * 0.5 * this.squeeze)
      } else near[others++] = m
    }
    near.length = others; let best = Infinity, bx = 0, bz = 0, ba = 0
    // When others come the opposite way, the best way through is behind somebody who already goes yours: so lanes form.
    if (others && lead < Infinity) { const l = Math.hypot(lx, lz), x = wx * 0.45 + lx / l * s * 0.55, z = wz * 0.45 + lz / l * s * 0.55, k = s / (Math.hypot(x, z) || 1); wx = x * k; wz = z * k }
    if (!others) { bx = wx; bz = wz } else for (let i = 0; i < ANGLES.length * 2 + 1; i++) {
      const zero = i === ANGLES.length * 2, a = ANGLES[i >> 1], f = zero ? 0 : i & 1 ? 0.5 : 1, c = Math.cos(a), k = Math.sin(a), vx = (wx * c + wz * k) * f, vz = (-wx * k + wz * c) * f
      let pen = (0.9 * Math.hypot(vx - wx, vz - wz) + 0.22 * Math.hypot(vx - cx, vz - cz)) / s + (zero ? 0.25 : a * this.side < 0 ? 0.12 : 0)
      for (const m of near) {
        const dx = m.x - p.x, dz = m.z - p.z, R = (this.r + m.r) * tight + 0.07, d2 = dx * dx + dz * dz, both = m.walks, rx = both ? 2 * vx - cx - m.vx : vx - m.vx, rz = both ? 2 * vz - cz - m.vz : vz - m.vz, b = rx * dx + rz * dz
        if (b <= 0 || dx * wx + dz * wz < -0.2 * s) continue
        if (d2 <= R * R) { const into = vx * dx + vz * dz; if (into > 0) pen += (1.1 - 0.8 * this.squeeze) * into / Math.sqrt(d2 || 1) / s; continue }
        const rr = rx * rx + rz * rz, disc = b * b - rr * (d2 - R * R); if (disc <= 0) continue
        // Everybody passes on the right, so two who meet do not sway in step.
        const t = (b - Math.sqrt(disc)) / rr; if (t < T) pen += 1.5 * (1 - t / T) + 0.12 / (t + 0.12) + (both && dx * vz - dz * vx > 0 ? 0.22 : 0)
      }
      if (pen < best && (zero || this.open(vx, vz))) { best = pen; bx = vx; bz = vz; ba = a }
    }
    const l = Math.hypot(bx, bz); if (l > cap) { bx *= cap / l; bz *= cap / l }
    st.x = bx; st.z = bz; if (ba) this.side = Math.sign(ba); this.edge()
  }
  private open(vx: number, vz: number) { return !this.here || this.here.x !== this.e.pos.x || this.nav.line(this.L, this.here, this.e.pos.x + vx * 0.3, this.e.pos.z + vz * 0.3, this.can) }
  /** Never walks off a ledge or into a wall by accident: slides along it instead. */
  private edge() {
    const st = this.steer, p = this.e.pos, h = this.here; if (this.dive) return this.shore(); if (!h || h.x !== p.x || h.z !== p.z || (st.x === 0 && st.z === 0)) return
    // It looks a fifth of a second ahead, but not beyond the corner it is going to, which may well be a ledge.
    const k = clamp(this.left / (Math.hypot(st.x, st.z) || 1), 0.02, 0.22), go = (x: number, z: number) => this.nav.line(this.L, h, p.x + x * k, p.z + z * k, this.can); if (go(st.x, st.z)) return
    const X = Math.abs(st.x) > 0.05 && go(st.x, 0), Z = Math.abs(st.z) > 0.05 && go(0, st.z)
    if (X && (!Z || Math.abs(st.x) >= Math.abs(st.z))) st.z = 0; else if (Z) st.x = 0; else st.x = st.z = 0
  }
  /** Goes where neither ground nor map matter: in the air or in the water. */ get floating() { return this.fly > 0 || this.dive > 0 }
  /** Is the water here deep enough for it to swim in? */
  private wet(x: number, z: number) { const top = (this.g as any).water?.height?.(x, z) ?? -Infinity; if (!(top > -1e6)) return false; const need = Math.max(this.dive, this.h * 0.6) + 0.25; return !this.g.physics.ray([x, top, z], DOWN, { max: need, tag: '\u0000none' }) }
  /** Swimmers follow the shore instead of leaving the water, and turn back when something pushed them out of it. */
  private shore() {
    const st = this.steer, p = this.e.pos, s = Math.hypot(st.x, st.z)
    if (!this.wet(p.x, p.z)) { const v = Math.max(1.5, this.top * 0.6); for (let i = 0; i < 24; i++) { const a = i * 0.785, d = this.r + 0.5 + (i >> 3) * 1.2, x = Math.sin(a), z = Math.cos(a); if (this.wet(p.x + x * d, p.z + z * d)) { st.x = x * v; st.z = z * v; this.gone.x = st.x; this.gone.z = st.z; return } } }
    if (s < 0.05) return; const k = Math.max(0.35, (this.r + 0.6) / s)
    for (const a of ANGLES) { const c = Math.cos(a), n = Math.sin(a), x = st.x * c + st.z * n, z = -st.x * n + st.z * c; if (this.wet(p.x + x * k, p.z + z * k)) { const slow = Math.abs(a) > 1.3 ? 0.6 : 1; st.x = x * slow; st.z = z * slow; return } }
    st.x = st.z = 0
  }
  /** Somewhere to stroll to. */
  private some(home: Vector3, r: number): Vector3 | null {
    if (!this.dive) return this.nav.random(home, r, { as: this.e })
    for (let i = 0; i < 16; i++) { const a = this.g.range(0, Math.PI * 2), d = Math.sqrt(this.g.rng.next()) * r, x = home.x + Math.sin(a) * d, z = home.z + Math.cos(a) * d; if (this.wet(x, z)) return new Vector3(x, this.e.pos.y, z) } return null
  }
  /** Notices that it does not get anywhere, and tries one thing after another. */
  private watch(dt: number, s: number) {
    this.knocked += dt; if (this.knocked < 0.45) return
    const p = this.e.pos, moved = Math.hypot(p.x - this.was.x, p.z - this.was.z); this.was.copy(p)
    const slow = moved < s * this.knocked * 0.22; this.knocked = 0
    if (!slow) { this.stuck = Math.max(0, this.stuck - 1); if (!this.stuck) this.tried = 0; return }
    // Without a way yet: what stands there is on the map, and the answer leads round it.
    if (this.ask && !this.route) { this.ask.held = true; return }
    this.stuck++; const n = ++this.tried, sx = this.want.x / s, sz = this.want.z / s, x = this.e as any
    // Others stand where it wants to go: near enough is good enough.
    if (this.order?.kind === 'goTo' && this.left < 2.6 && (!this.route || this.k >= this.route.pts.length - 1) && this.crowd.near(p.x + sx, p.y, p.z + sz, 1.3, this.e, undefined, near).some((m) => !m.walks) && n >= 2) return this.finish(true)
    const queue = this.crowd.near(p.x + sx * 0.7, p.y, p.z + sz * 0.7, 0.9 + this.r, this.e, this.order?.e, near).length > 0
    if (n % 5 === 1 || queue) { this.redo = 0; if (queue && n % 3) return }
    if (n % 5 === 2 || n % 5 === 3) { const a = (n % 5 === 2 ? 1 : -1) * (this.side || 1) * this.g.range(1.1, 1.8), c = Math.cos(a), k = Math.sin(a); this.dodge = { t: 0.35, x: sx * c + sz * k, z: -sx * k + sz * c }; return }
    if (n % 5 === 4) { if (this.pilot) { if (this.g.inputs.index.has('jump')) this.pilot.input.set({ press: ['jump'] }) } else if (this.walker && this.can.jump > 0 && x.grounded) spring(x, Math.min(1.1, jumpOf(x) || 1)); this.dodge = { t: 0.3, x: -sx, z: -sz }; return }
    // Something the map does not know is in the way: make everyone go round it for a while.
    if (!queue && this.nav.room) { const z = this.nav.zone([p.x + sx * (this.r + 0.5), p.y, p.z + sz * (this.r + 0.5)], 0.7, { cost: 9 }); this.g.after(6, () => z.remove()); this.route = null; this.redo = 0; this.goal.set(Infinity, 0, 0) }
    if (n > 14 && (this.order?.kind === 'goTo' || this.order?.kind === 'wander')) this.order.kind === 'goTo' ? this.finish(false) : this.forget()
  }
  private free() { if (this.pilot) { this.pilot.input.set({ dir: { x: 0, z: 0 } }); return } const x = this.e as any; this.strafing(false); if (this.walker && this.e.alive) x.move(ZERO, false) }
  /** Walks sideways and backwards while it looks at something. */
  private strafing(on: boolean) {
    const x = this.e as any;
    if (on && this.strafed === undefined) { this.strafed = x.strafe ?? false; x.strafe = true } else if (!on && this.strafed !== undefined) { x.strafe = this.strafed; this.strafed = undefined }
  }
  private turn(dt: number, rate: number) { const l = this.look; if (!l) return false; const p = toVec(l, _v), dx = p.x - this.e.pos.x, dz = p.z - this.e.pos.z; if (dx * dx + dz * dz > 0.01) this.e.yaw = dampAngle(this.e.yaw, yawOf(dx, dz), rate, dt); return true }
  /** The autopilot: pushes the stick the way it wants to go, and as far as its speed asks for. */
  private press() {
    const i = this.pilot!.input, st = this.steer, s = Math.hypot(st.x, st.z); if (s < 0.05) { if (this.pushed) i.set({ dir: { x: 0, z: 0 } }); this.pushed = false; return }
    const k = this.air ? 1 : this.walker && ruled(this.g) ? pushFor(s, runOf(this.e) ?? this.speed, walkOf(this.e) ?? this.walkSpeed) : s < this.top * 0.5 ? 0.5 : 1; i.set({ dir: { x: st.x / s * k, z: st.z / s * k } }); this.pushed = true
  }
  private pushed = false
  /** Characters: tells them which way and how fast. */
  private drive(dt: number) {
    const x = this.e as any, st = this.steer, s = Math.hypot(st.x, st.z), looking = this.look !== undefined
    this.strafing(looking)
    if (looking && !(x.rooted > 0)) this.turn(dt, 11)
    if (s < 0.05) { if (this.order || this.air) x.move(ZERO, false); return }
    const walk = walkOf(x) || this.walkSpeed, top = runOf(x) || this.speed, run = s > walk * 1.12, k = Math.min(1, s / (run ? top : walk)); _d.set(st.x / s * k, 0, st.z / s * k); x.move(_d, run)
  }
  /** Plain entities: moves them along the ground, lets them fall, and keeps them out of walls. */
  private carry(dt: number) {
    const e = this.e, v = e.vel, st = e._slow !== 1 ? { x: this.steer.x * e._slow, z: this.steer.z * e._slow } : this.steer, p = e.pos
    if (e.body?.kind === 'dynamic') { const a = 1 - Math.exp(-10 * dt); if (this.moving || this.order) { v.x += (st.x - v.x) * a; v.z += (st.z - v.z) * a } if (!this.turn(dt, 10) && this.moving) e.yaw = dampAngle(e.yaw, yawOf(v.x, v.z), 9, dt); return }
    // Whatever changed its speed since the last step was a push.
    this.shove.x += v.x - this.set.x; this.shove.z += v.z - this.set.z; if (v.y - this.set.y > 0.5) this.vy = v.y - this.set.y
    const fade = Math.exp(-7 * dt), a = Math.min(1, 14 * dt); this.shove.x *= fade; this.shove.z *= fade; if (Math.abs(this.shove.x) + Math.abs(this.shove.z) < 0.02) this.shove.x = this.shove.z = 0
    this.gone.x += (st.x - this.gone.x) * (this.air ? 1 : a); this.gone.z += (st.z - this.gone.z) * (this.air ? 1 : a); let vx = this.gone.x + this.shove.x, vz = this.gone.z + this.shove.z
    // Bodies do not stand inside each other.
    if (!this.air) for (const m of this.crowd.near(p.x, p.y, p.z, this.r + 1.2, e, undefined, near)) { let dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); if (d < 0.02) { dx = e.id < m.e.id ? 1 : -1; dz = 0.3; d = 1 } const over = (this.r + m.r) * (1 - 0.36 * Math.max(this.squeeze, m.e._legs?.squeeze ?? 0)) - d; if (over > 0) { const k = Math.min(4.5, over * 13) * (m.walks || (m.e as any)._legs ? 0.5 : 1); vx += dx / d * k; vz += dz / d * k } }
    const h = this.here; let floor = -Infinity
    if (!h) floor = this.g.physics.ground(p.x, p.z, p.y + 0.5, e)?.y ?? (this.g.physics.bodies.size > 1 ? -Infinity : 0)
    else {
      if (h.x !== p.x || h.z !== p.z) { if (!this.air && this.vy <= 0) { const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz), k = Math.min(3, d / dt) / d; vx = dx * k; vz = dz * k } floor = h.y }
      else {
        if (!this.air && !this.nav.line(this.L, h, p.x + vx * dt, p.z + vz * dt, this.can, _spot)) { if (this.nav.line(this.L, h, p.x + vx * dt, p.z, this.can)) vz = 0; else if (this.nav.line(this.L, h, p.x, p.z + vz * dt, this.can)) vx = 0; else vx = vz = 0 }
        floor = this.nav.smoothY(this.L, h, p.x, p.z)
      }
    }
    const feet = p.y - this.foot, G = this.g.physics.gravity; let y = feet
    if (this.vy > 0 || feet > floor + 0.35 || (this.air && feet > floor + 0.02)) { this.vy -= G * dt; y = feet + this.vy * dt; if (y <= floor && this.vy <= 0) { y = floor; if (this.vy < -4) e.emit('land', -this.vy); this.vy = 0 } }
    else { this.vy = 0; y = feet + (floor - feet) * Math.min(1, 16 * dt) }
    v.set(vx, (y - feet) / dt, vz); this.set.copy(v)
    if (!this.turn(dt, 10) && this.moving && vx * vx + vz * vz > 0.05) e.yaw = dampAngle(e.yaw, yawOf(this.gone.x, this.gone.z), 10, dt)
  }
  private gone = { x: 0, z: 0 }
  /** Things that fly or swim: steer freely, keep their height or depth, rise over what is in the way. */
  private hover(dt: number) {
    const e = this.e, x = e as any, p = e.pos, v = e.vel, a = 1 - Math.exp(-3.2 * dt), st = e._slow !== 1 && !this.walker ? { x: this.steer.x * e._slow, z: this.steer.z * e._slow } : this.steer, s = Math.hypot(st.x, st.z)
    if ((this.g.clock.tick + e.id) % 6 === 0) { const ground = this.g.physics.ground(p.x, p.z, p.y + 0.5, e)?.y ?? this.g.groundAt(p.x, p.z), hit = s > 0.3 && !this.dive ? this.g.physics.ray([p.x, p.y, p.z], { x: st.x, y: 0, z: st.z }, { max: 1.5 + s * 0.7, ignore: e, tag: '\u0000none' }) : undefined; this.base = ground; this.flyV = hit ? 1 : Math.max(0, this.flyV - 0.25) }
    // Below the surface, and never on top of a rock.
    const top = this.dive ? (this.g as any).water?.height?.(p.x, p.z) ?? -Infinity : 0, high = this.dive ? (isFinite(top) ? top - this.dive - this.h * 0.5 : p.y) - this.base : this.fly + this.lower
    if (float(e, this.dive ? high : Math.max(0.15, high + this.flyV * 3))) return this.drive(dt)
    const want = this.base + high + (this.walker ? 0 : this.foot) + Math.sin(this.g.time * 2.1 + e.id) * (this.dive ? 0.06 : 0.16), up = clamp((want - p.y) * 2.4, -6, 6) + this.flyV * 4
    this.shove.x += v.x - this.set.x; this.shove.y += v.y - this.set.y; this.shove.z += v.z - this.set.z; this.shove.multiplyScalar(Math.exp(-3 * dt)); if (this.shove.lengthSq() < 0.001) this.shove.set(0, 0, 0)
    const k = this.flyV > 0 ? 0.35 : 1; this.gone.x += (st.x * k - this.gone.x) * a; this.gone.z += (st.z * k - this.gone.z) * a; this.vy += (up - this.vy) * Math.min(1, dt * 6)
    v.set(this.gone.x + this.shove.x, this.vy + this.shove.y, this.gone.z + this.shove.z); this.set.copy(v); if (x.body?.kind === 'dynamic') x.body.rb.setGravityScale(0, false)
    // Characters bring gravity of their own; hold them up against it.
    if (x.mover) { x.mover.free = 0.2; v.y += this.g.physics.gravity * x.mover.heavy * (v.y < 0 ? 1.26 : 1) * dt; x.move?.(ZERO, false) }
    if (!this.turn(dt, 7) && s > 0.2) e.yaw = dampAngle(e.yaw, yawOf(this.gone.x, this.gone.z), 6, dt)
  }
  private base = 0
  /** Metres it dips below its usual height, for swooping. */ lower = 0
  /** @internal */ end() { this.order?.trip.end(false); this.order = null; if (this.ask) this.nav.forget(this.ask); (this.e as any)._legs = undefined }
}
const ZERO = new Vector3(), DOWN = { x: 0, y: -1, z: 0 }

declare module '../core/entity' {
  interface Entity {
    /** Goes to a place or up to a thing, around what is in the way. Await it: true when it got there. */
    goTo(to: Place, o?: GoOptions): Trip
    /** Keeps after something that moves until you say otherwise. */
    chase(target: Entity, o?: ChaseOptions): Trip
    /** Runs from something, and is done when it is far enough away. */
    flee(from: Place, o?: FleeOptions): Trip
    /** Strolls about within some metres of where it stands. */
    wander(r?: number, o?: WanderOptions): Trip
    /** Walks from point to point, over and over. */
    patrol(points: Place[], o?: PatrolOptions): Trip
    /** Goes round something at a distance, facing it. */
    circle(target: Place, r?: number, o?: CircleOptions): Trip
    /** Stands still and forgets its order. For characters it also ends the move being played. */
    stop(): void
    /** The part that carries out orders: size, speeds, what it can jump. Made when first used. */
    readonly legs: Legs
  }
}
/** Gives every entity the verbs. */
export function giveLegs(legsOf: (e: Entity) => Legs) {
  const E = Entity.prototype as any
  const verb = (name: string, opts: string, at: number) => { E[name] = function (this: Entity, ...a: any[]) { if (a[0] === undefined && at) fail(`${this.label}.${name}() was given nowhere to go.`, `Pass a place such as [4, 2] or an entity: e.${name}(hero).`); check(a[at], opts, `${this.label}.${name}`); return (legsOf(this) as any)[name](...a) } }
  verb('goTo', 'GoOptions', 1); verb('chase', 'ChaseOptions', 1); verb('flee', 'FleeOptions', 1); verb('patrol', 'PatrolOptions', 1)
  E.wander = function (this: Entity, r?: number, o?: WanderOptions) { check(o, 'WanderOptions', `${this.label}.wander`); return legsOf(this).wander(r, o) }
  E.circle = function (this: Entity, t: Place, r?: number, o?: CircleOptions) { if (t === undefined) fail(`${this.label}.circle() was given nothing to go round.`, 'Pass an entity or a place: e.circle(hero, 5).'); check(o, 'CircleOptions', `${this.label}.circle`); return legsOf(this).circle(t, r, o) }
  E.stop = function (this: Entity) { this._legs?.stop() }
  Object.defineProperty(E, 'legs', { get(this: Entity) { return legsOf(this) }, configurable: true })
}
declare module '../core/entity' { interface Entity { /** @internal */ _legs?: Legs } }
