// How creatures and models of a game's own get about: walking, jumping, dashing, paddling, hovering, or rolling about as a ball. It runs in
// steps, so it is the same on every machine. What stands in the way is settled by Mover, as for characters. Their moves are those of
// everybody (motion/runner.ts): where today's numbers rule, in water and in the air of those that fly, their legs are these.
import { BufferGeometry, CapsuleGeometry, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { clamp } from '../core/math'
import { STEP } from '../core/time'
import { GROUPS } from '../physics/physics'
import { PRESSED, type Nimble } from './skills'
import { Mover } from './controller'
import type { Body, Print, Ways } from './motion/body'
import { gripAt, slowed } from '../kit/grip'

/** The highest edge over the water that anything heaves itself on, in metres: none is taller than whoever does. */
const HEAVE = 1.4
/** Gap the capsule keeps from the world. */
const GAP = 0.02, _c = new Vector3()

/** Finds out what is underfoot, within reach. Returns whether there is anything. */
function feel(m: { ground?: Entity; normal: Vector3; grip: number }, e: Entity, height: number, reach: number) {
  const h = e.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + height * 0.5, e), gap = h ? e.pos.y - h.y : Infinity, on = gap < reach && gap > -height * 0.5
  m.ground = on ? h!.entity : undefined; if (on) { m.normal.lerp(h!.normal, 0.35).normalize(); m.grip = gripAt(e.g, m.ground, e.pos); if (gap < 0 && e.body?.kind !== 'dynamic') e.pos.y = h!.y } return on
}

export interface WalkSetup { radius: number; height: number; /** Kilograms. */ mass: number; /** Metres above the ground, for those that fly. */ hover: number; /** Stays in the water. The others go over it. */ dives?: boolean; ball: boolean; bounce?: number; step?: number }
interface Legs extends Entity { jumpHeight: number; jumps: number; player?: unknown }
/** Turns wishes into speed: where to go, when to jump, how to dash. */
export class Walker {
  /** Settles what is in the way. */ readonly mover: Mover
  /** Where it wants to go, in metres per second along x and z. */ readonly want = new Vector3()
  /** Its running speed, which sets how hard it pushes off. */ top = 5
  /** Seconds left in which a blow carries it and it can hardly steer. */ slide = 0
  /** Afloat in deep water. */ swimming = false; /** Told whenever it leaves the ground. */ left?: (how: string) => void
  private late = 0; private early = 0; /** Jumps left in the air. */ more = 0; private rising = false; private fell = 0; private burst?: { x: number; z: number; t: number; total: number; drag: number }
  constructor(readonly e: Legs, readonly o: WalkSetup) {
    const { radius: r, height: h, ball } = o, g = e.g, step = o.step ?? Math.min(0.42, h * 0.3), half = Math.max(0.01, (h - GAP) / 2 - r), geo = (ball ? new SphereGeometry(r, 8, 6).translate(0, r, 0) : new CapsuleGeometry(r, half * 2, 3, 8).translate(0, half + r + GAP, 0)) as BufferGeometry, s = e.scale.clone(); e.scale.set(1, 1, 1)
    const b = g.physics.add(e, ball ? { body: 'dynamic', shape: 'ball', upright: true, mass: o.mass, bounce: o.bounce ?? 0.55, friction: 0, drag: 0 } : { body: 'kinematic', shape: 'capsule' }, new Mesh(geo))!; e.scale.copy(s); geo.dispose()
    if (!ball) for (const c of b.colliders) c.setCollisionGroups(GROUPS.character)
    this.mover = new Mover(g, e, { radius: r, height: h, step, slope: 0.9 }); this.mover.strength = o.mass
  }
  /** Jumps now, or as soon as it lands if that is within a moment. In the air it uses up a further jump, if it has one. */
  jump(): boolean {
    this.early = 0.13; if (this.spring()) return true
    if (this.more <= 0 || this.mover.grounded || this.o.hover > 0) return false; this.more--; this.early = 0; return this.leap(this.e.jumpHeight, 'air')
  }
  private spring() { if (this.o.hover > 0 || this.early <= 0 || !(this.mover.grounded || this.late > 0 || this.swimming)) return false; this.early = this.late = 0; return this.rising = this.leap(this.e.jumpHeight * this.boost * (this.swimming ? 0.5 : 1)) }
  /** Has all its jumps again. */ fresh() { this.more = this.e.jumps - 1; this.late = this.early = 0; this.rising = false; this.burst = undefined }
  /** A press that came too early counts no more: something else has begun. */ forget() { this.early = 0 }
  /** Makes the next jump from the ground higher. */ boost = 1; /** Is the jump still held? */ held = false
  /** Leaves the ground at once, to rise this many metres. */
  leap(height: number, how = 'ground') {
    if (!(height > 0)) return false; const { e, mover: m } = this; e.vel.y = m.rise(height) + clamp(m.carry.y, 0, 8); m.free = 0.12; m.grounded = false; this.rising = PRESSED.has(how); this.left?.(how); e.emit('jump', how); return true
  }
  /** The jump button was let go: a smaller hop. */
  ease() { if (this.rising) { this.rising = false; this.e.vel.y = Math.min(this.e.vel.y, this.mover.rise(this.e.jumpHeight) * 0.62) } }
  dash(x: number, z: number, speed: number, seconds: number, drag = 12) { if (this.o.ball) { this.e.vel.x += x * speed; this.e.vel.z += z * speed } else { this.burst = { x: x * speed, z: z * speed, t: 0, total: seconds, drag }; this.e.vel.y = Math.max(0, this.e.vel.y) } }
  /** A blow throws it: it cannot steer until that has worn off. */
  knock(seconds = 0.28) { this.slide = Math.max(this.slide, seconds); this.burst = undefined }

  private count(dt: number) { this.early = Math.max(0, this.early - dt); if (this.mover.grounded) { this.late = 0.1; this.more = this.e.jumps - 1 } else this.late = Math.max(0, this.late - dt) }
  /** Somebody else moves it on this step. What it was asked by jump() still counts. */
  keep(dt: number, more: number) { this.count(dt); if (this.early > 0) this.spring(); if (!this.mover.grounded) this.more = more }

  /** One step. Returns how hard it landed in metres per second, or 0. */
  step(dt: number): number {
    const { e, o, mover: m, want } = this, v = e.vel, was = m.grounded, b = this.burst, eager = want.x * want.x + want.z * want.z > 0.01; this.count(dt); m.sure = !!b
    if (b) { b.t += dt; const k = b.t < b.total ? Math.pow(1 - b.t / b.total, 1 / b.drag) : 0.45; v.x = b.x * k; v.z = b.z * k; if (o.hover <= 0) v.y = Math.max(v.y, -1); if (b.t >= b.total) this.burst = undefined }
    else if (o.ball) this.roll(dt, eager)
    else {
      // Reaches its speed within a tenth of a second on the ground, slower in the air.
      const dx = want.x - v.x, dz = want.z - v.z, l = Math.hypot(dx, dz)
      if (l > 1e-5) { const k = Math.min(1, (was || o.hover > 0 || this.swimming ? 11 : eager ? 5 : 1.2) * (this.slide > 0 ? 0.12 : 1) * Math.max(3, this.top) * dt / l); v.x += dx * k; v.z += dz * k }
    }
    this.slide = Math.max(0, this.slide - dt); if (this.early > 0) this.spring(); if (v.y <= -1.7) this.rising = false
    if (o.ball) {
      const f = this.fell, on = feel(m, e, o.height, o.radius * 0.4 + 0.06) && v.y < 2.5; this.fell = v.y
      // Stuck in a gap or on an edge, with nothing under its middle: it does not fall, so something holds it. It can jump, and scrambles up if it wants to go on.
      this.stuck = !on && (this.stuck || m.air > 0.2) && Math.abs(v.y) < 0.4 && Math.abs(v.y - f) < 0.12; if (this.stuck && eager) { this.fell = v.y = 2.4; v.x += want.x * 0.35; v.z += want.z * 0.35 }
      m.grounded = on || this.stuck; m.note(); m.air = m.grounded ? 0 : m.air + dt; return m.grounded && !was ? Math.max(0, -f) : 0
    }
    // Whoever sets mover.free flies it: then it falls and is thrown like anybody else.
    if (o.hover > 0 && m.free <= dt * 1.5) { this.fly(dt); return 0 }
    // Deep water carries it with its head above the surface, until it leaps out.
    const deep = (this.out -= dt) > 0 ? -Infinity : this.deep(); this.swimming = deep > o.height * (this.swimming ? 0.5 : 0.62); if (this.swimming && eager && !b) this.heaves(deep, dt); else this.against = 0
    // Water stops whoever falls into it, the harder the faster he comes: off a jetty he goes in to his eyes and bobs up again.
    if (this.swimming) { if (v.y < -1.5) v.y *= Math.exp((v.y + 1.5) * 4 * dt); v.y += ((deep - o.height * 0.62) * 9 - v.y * 5) * dt; m.free = Math.max(m.free, 0.05) }
    else if (!m.grounded) m.fall(dt, this.rising && this.held); else if (v.y < 0) v.y = 0
    const f = v.y; m.move(dt); return m.grounded && !was ? Math.max(0, -f) : 0
  }
  /** Swims against something: an edge above the water that is no higher than itself it takes with one leap, after a moment in which it might as well have turned away. */
  private heaves(deep: number, dt: number) {
    const { e, o, want, mover: m } = this, { pos: p, vel: v } = e, { physics: P } = e.g, l = Math.sqrt(want.x * want.x + want.z * want.z), x = want.x / l, z = want.z / l, top = p.y + deep, most = Math.min(o.height, HEAVE); _c.set(p.x, top - Math.min(0.15, deep * 0.5), p.z)
    const wall = P.ray(_c, { x, y: 0, z }, { max: o.radius + 0.3, ignore: e }); if (!wall || Math.abs(wall.normal.y) > 0.5) { this.against = 0; return } if ((this.against += dt) < 0.2) return
    const far = o.radius + 0.35, from = top + most + 0.05, on = P.ground(p.x + x * far, p.z + z * far, from, e); if (!on || on.y > from - 0.04 || on.y < top - 0.1) return
    this.against = 0; this.out = 0.7; this.leap(on.y - p.y + 0.3); this.rising = false; const s = Math.max(2.4, l * 0.7); v.x = x * s; v.z = z * s; this.swimming = false; e.g.fx?.('drip', [p.x, top, p.z], { scale: 0.8 })
  }
  /** Seconds left in which the water does not hold it, and for which it has swum against something. */ private out = 0; private against = 0
  /** Metres its feet are under water. */ private deep() { const y = (this.e.g as any).water?.height?.(this.e.pos.x, this.e.pos.z) as number | undefined; return y === undefined ? -Infinity : y - this.e.pos.y }
  /** Let step() also handle the first step back on dry land. Otherwise
   * walking takes over before it has cleared the swimming pose. */
  get bound() {
    const { o } = this
    return o.ball || o.hover > 0 || this.slide > 0 || !!this.burst || this.swimming || this.deep() > o.height * 0.62
  }
  /** A ball keeps more of its swing. The ground under it takes it along as it does those who walk: it is that ground on which it runs and brakes. */
  private roll(dt: number, eager: boolean) {
    const { e, mover: m, want } = this, v = e.vel, c = m.carry, on = m.grounded, grip = on ? m.grip : 1, loose = Math.min(1, grip)
    if (on) { m.ferry(dt, _c.set(0, 0, 0)); c.copy(_c).divideScalar(dt); if (c.lengthSq() > 400) c.set(0, 0, 0) } else c.multiplyScalar(Math.exp(-0.7 * dt))
    const wind = m.blown, X = c.x + wind.x, Z = c.z + wind.z; wind.set(0, 0, 0)
    // On ice only its own feet slow it down, and those hardly; elsewhere it rubs on the ground as well. A belt does not move in the eyes of the physics, so there its feet do that too.
    const belt = on && !!m.ground?.data.belt, smooth = loose < 1 || belt; if (smooth !== this.smooth) { this.smooth = smooth; const rule = e.g.physics.R.CoefficientCombineRule; for (const x of e.body?.colliders ?? []) x.setFrictionCombineRule(smooth ? rule.Min : rule.Average) }
    // Whoever is thrown over ice digs in their claws until they are no faster than they could run; from there on they slide.
    if (loose < 1) { const now = Math.hypot(v.x - X, v.z - Z); if (now > this.top) { const k = (this.top + (now - this.top) * Math.exp(-2.6 * dt)) / now; v.x = X + (v.x - X) * k; v.z = Z + (v.z - Z) * k } }
    const s = grip > 1 ? slowed(grip) : 1, dx = want.x * s + X - v.x, dz = want.z * s + Z - v.z, l = Math.hypot(dx, dz), pull = (eager ? 2.6 * (loose < 1 ? 0.35 + 0.65 * loose : 1) : on || X !== c.x || Z !== c.z ? 1.5 * (loose < 1 ? 0.15 + 0.85 * loose : 1) : 0) * (on ? 1 : 0.5)
    if (l > 1e-5) { const k = Math.min(1, (pull * (this.slide > 0 && grip <= 1 ? 0.12 : 1) * Math.max(3, this.top) + (belt ? 7 * loose : 0)) * dt / l + (grip > 1 ? Math.min(1, (grip - 1) * 9 * dt) : 0)); v.x += dx * k; v.z += dz * k }
  }
  private smooth = false; private stuck = false
  private fly(dt: number) {
    const { e, o, mover: m } = this, { g, pos: p, vel: v } = e, sea: number | undefined = o.dives ? undefined : (g as any).water?.height?.(p.x, p.z), floor = Math.max(g.terrainHeight?.(p.x, p.z) ?? g.physics.ground(p.x, p.z, p.y + o.height, e)?.y ?? -Infinity, sea ?? -Infinity), want = Number.isFinite(floor) ? floor + o.hover : p.y
    v.y += (clamp((want - p.y) * 5, -5, 5) - v.y) * (1 - Math.exp(-7 * dt)); m.free = dt; m.move(dt)
  }
}

/** Whoever has a Walker and a runner. */
export interface Walks extends Nimble { readonly walker?: Walker; jump(): boolean }
/** What each of them does in a way of its own. */
export interface Manner {
  /** Sets where the walker wants to go, with the speed that is asked for. */ want(top: number): void
  /** Turns by today's numbers. Left out: to where it goes. */ turn?(): void
  landed(hard: number): void; /** It has jumped by its player's button. */ leapt?(): void; /** A foot has come down, here. */ trod?(print: Print): void; /** After a crash. */ slam?(): void
  /** Rolls by today's numbers. */ roll(): void; /** What is seen and heard of a roll that the runner does. */ rolls?(): void; /** Still recovers from a roll. */ tired?(): boolean
  /** Is the jump button let go? asked: on this very step it was told to jump. */ eases(asked: boolean): boolean
  /** Its player's other buttons. */ acts?(busy: boolean): void; /** Is it thrown about, so that nothing begins? */ held?(): boolean; /** Goes on at a run after a leap without the stick. */ eager?: boolean
}
/** The ways of walkers, for the runner. */
export function waysOf(e: Walks, own: Manner): Ways {
  const land = (b: Body, hard: number) => { b.jumps = e.jumps - 1; b.hard = Math.max(0, (hard * hard / 58 - 0.17) / 3.4); own.landed(hard) }
  return {
    crisp(b, share) {
      const w = e.walker!; w.top = Math.max(e.speed, b.top); own.want(e.rooted > 0 ? 0 : b.top * share); const hard = w.step(STEP); b.moved = b.carried = true; b.jumps = w.more; b.off = w.mover.grounded ? 0 : b.off + STEP; if (hard > 0) land(b, hard)
      if (own.turn) own.turn(); else if (!e.strafe && !(e.rooted > 0) && e.wish.lengthSq() > 0.01) b.face(e.wish.x, e.wish.z, e.turnRate)
    },
    flow(b) { e.walker!.keep(STEP, b.jumps) }, seized() { e.walker!.forget(); e.walker!.swimming = false }, bound: () => e.walker!.bound, afloat: () => e.walker!.swimming, held: () => !!own.held?.(), tired: () => !!own.tired?.(), landed: land,
    eager: own.eager, trod: (b) => own.trod?.(b.print), roll: () => own.roll(), rolls: () => own.rolls?.(), slam: () => own.slam?.(), leapt: () => own.leapt?.(), acts: (_b, busy) => own.acts?.(busy), jolt() {},
    jump(b) {
      const w = e.walker!, p = b.pad; if (!e.g.inputs.index.has('jump')) return; w.held = p.down('jump'); w.boost = b.since('pound') <= 0.32 ? 1.35 : 1
      const asked = p.waits('jump') && p.pressed('jump') !== b.told; if (asked) { b.told = p.pressed('jump'); if (e.jump()) { p.eat('jump'); own.leapt?.() } } if (own.eases(asked)) w.ease()
    },
  }
}
