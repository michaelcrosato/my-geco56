// How creatures get about: walking, jumping, dashing, paddling, hovering, or rolling about as a ball. It runs in steps, so it is the
// same on every machine. What stands in the way is settled by Slider, which has the members of Mover in controller.ts: either will do.
import RAPIER from '@dimforge/rapier3d-compat'
import { BufferGeometry, CapsuleGeometry, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { angleTo, clamp } from '../core/math'
import { GROUPS } from '../physics/physics'

/** Gap the capsule keeps from the world. */
const GAP = 0.02, _up = new Vector3(0, 1, 0), _at = { x: 0, y: 0, z: 0 }, _by = { x: 0, y: 0, z: 0 }, _mid = { x: 0, y: 0, z: 0 }
const shared = new WeakMap<RAPIER.World, RAPIER.KinematicCharacterController>()

/** Finds out what is underfoot, within reach. Returns whether there is anything. */
function feel(m: { ground?: Entity; normal: Vector3 }, e: Entity, height: number, reach: number) {
  const h = e.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + height * 0.5, e), gap = h ? e.pos.y - h.y : Infinity, on = gap < reach && gap > -height * 0.5
  m.ground = on ? h!.entity : undefined; if (on) { m.normal.lerp(h!.normal, 0.35).normalize(); if (gap < 0 && e.body?.kind !== 'dynamic') e.pos.y = h!.y } return on
}

/** Slides an upright capsule through the world: up steps and slopes, along walls, carried by platforms, shoving loose things. */
export class Slider {
  grounded = false
  /** Seconds since it last stood on something. */ air = 0
  readonly normal = new Vector3(0, 1, 0)
  /** What it stands on, if that is an entity. */ ground?: Entity
  /** Height the picture still has to catch up after a step. */ lift = 0
  /** Heaviest loose thing it can shove, in kilograms. */ strength = 90
  /** Seconds it will not stick to the ground, set when it jumps. */ free = 0
  private mid: number; private ride = { on: undefined as Entity | undefined, at: new Vector3(), yaw: 0 }
  constructor(readonly g: Game, readonly e: Entity, readonly s: { radius: number; height: number; step: number; slope: number }) { this.mid = Math.max(0.01, (s.height - GAP) / 2 - s.radius) + s.radius + GAP }
  /** Moves by e.vel for one step and corrects e.pos and e.vel for what was in the way. */
  move(dt: number) {
    const { e, s, g } = this, v = e.vel, was = this.grounded, y0 = e.pos.y, base = this.ground, ride = this.ride; let bx = 0, by = 0, bz = 0
    if (this.free > 0) this.free -= dt; this.air = was ? 0 : this.air + dt; this.lift = Math.abs(this.lift) < 0.002 ? 0 : this.lift * Math.exp(-14 * dt)
    if (base && ride.on === base) { // carried along, and round, by what it stands on
      const t = angleTo(ride.yaw, base.yaw), x = e.pos.x - ride.at.x, z = e.pos.z - ride.at.z, c = Math.cos(t), k = Math.sin(t); bx = base.pos.x - ride.at.x + (x * c + z * k - x); by = base.pos.y - ride.at.y; bz = base.pos.z - ride.at.z + (z * c - x * k - z); if (Math.abs(t) > 1e-6) e.yaw += t; if (bx * bx + by * by + bz * bz > 4) bx = by = bz = 0
    }
    ride.on = base; if (base) { ride.at.copy(base.pos); ride.yaw = base.yaw }
    // Standing still on something that does not move needs no work; it looks down now and then in case the floor is gone.
    const stick = was && this.free <= 0 && v.y <= 0; if (stick && v.x * v.x + v.z * v.z < 1e-6 && !bx && !by && !bz && (g.clock.tick + e.id) % 12) { v.y = 0; return }
    let k = shared.get(g.physics.world); if (!k) { k = g.physics.world.createCharacterController(GAP); k.setApplyImpulsesToDynamicBodies(true); shared.set(g.physics.world, k) }
    g.physics.flush(); k.setMaxSlopeClimbAngle(s.slope); k.setMinSlopeSlideAngle(s.slope + 0.1); k.setCharacterMass(this.strength); k.enableAutostep(s.step, s.radius * 0.4, false); if (stick) k.enableSnapToGround(s.step); else k.disableSnapToGround()
    const c = e.body!.colliders[0]; _at.x = e.pos.x; _at.y = e.pos.y + this.mid; _at.z = e.pos.z; c.setTranslation(_at); _by.x = v.x * dt + bx; _by.y = v.y * dt + by; _by.z = v.z * dt + bz; k.computeColliderMovement(c, _by, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery)
    const m = k.computedMovement(); _mid.y = this.mid; c.setTranslationWrtParent(_mid); e.pos.x += m.x; e.pos.y += m.y; e.pos.z += m.z; this.grounded = k.computedGrounded() && v.y <= 0.01 && this.free <= 0
    // Walls take away the speed that runs into them.
    const mx = (m.x - bx) / dt, mz = (m.z - bz) / dt; if (Math.abs(mx) < Math.abs(v.x)) v.x += (mx - v.x) * 0.5; if (Math.abs(mz) < Math.abs(v.z)) v.z += (mz - v.z) * 0.5; if (v.y > 0 && m.y - by < v.y * dt * 0.3) v.y = 0
    if (this.grounded) { v.y = 0; if (!was || (g.clock.tick + e.id) % 4 === 0) feel(this, e, s.height, 0.4) } else { this.ground = undefined; this.normal.lerp(_up, 0.2) }
    // A step moves the body at once and the picture smoothly: whatever it rose or sank beyond what the slope explains.
    const n = this.normal, odd = e.pos.y - y0 - by + (m.x * n.x + m.z * n.z) / Math.max(0.4, n.y); if (this.grounded && was && Math.abs(odd) > 0.004) this.lift = clamp(this.lift - odd, -s.step * 1.2, s.step * 1.2)
  }
}

export interface WalkSetup { radius: number; height: number; /** Kilograms. */ mass: number; /** Metres above the ground, for those that fly. */ hover: number; ball: boolean; bounce?: number; step?: number }
interface Legs extends Entity { jumpHeight: number; jumps: number }
/** Turns wishes into speed: where to go, when to jump, how to dash. */
export class Walker {
  /** Settles what is in the way. */ readonly mover: Slider
  /** Where it wants to go, in metres per second along x and z. */ readonly want = new Vector3()
  /** Its running speed, which sets how hard it pushes off. */ top = 5
  /** Seconds left in which a blow carries it and it can hardly steer. */ slide = 0
  /** Afloat in deep water. */ swimming = false
  private late = 0; private early = 0; private left = 0; private rising = false; private fell = 0; private burst?: { x: number; z: number; t: number; total: number; drag: number }
  constructor(readonly e: Legs, readonly o: WalkSetup) {
    const { radius: r, height: h, ball } = o, g = e.g, step = o.step ?? Math.min(0.42, h * 0.3), half = Math.max(0.01, (h - GAP) / 2 - r), geo = (ball ? new SphereGeometry(r, 8, 6).translate(0, r, 0) : new CapsuleGeometry(r, half * 2, 3, 8).translate(0, half + r + GAP, 0)) as BufferGeometry, s = e.scale.clone(); e.scale.set(1, 1, 1)
    const b = g.physics.add(e, ball ? { body: 'dynamic', shape: 'ball', upright: true, mass: o.mass, bounce: o.bounce ?? 0.55, friction: 0, drag: 0 } : { body: 'kinematic', shape: 'capsule' }, new Mesh(geo))!; e.scale.copy(s); geo.dispose()
    if (!ball) for (const c of b.colliders) c.setCollisionGroups(GROUPS.character)
    this.mover = new Slider(g, e, { radius: r, height: h, step, slope: 0.9 }); this.mover.strength = o.mass
  }
  /** Jumps now, or as soon as it lands if that is within a moment. In the air it uses up a further jump, if it has one. */
  jump(): boolean {
    this.early = 0.13; if (this.spring()) return true
    if (this.left <= 0 || this.mover.grounded || this.o.hover > 0) return false; this.left--; this.early = 0; return this.leap(this.e.jumpHeight)
  }
  private spring() { if (this.o.hover > 0 || this.early <= 0 || !(this.mover.grounded || this.late > 0 || this.swimming)) return false; this.early = this.late = 0; return this.leap(this.e.jumpHeight * (this.swimming ? 0.5 : 1)) }
  /** Leaves the ground at once, to rise this many metres. */
  leap(height: number) {
    if (!(height > 0)) return false; const { e, mover: m } = this; e.vel.y = this.kick(height) + Math.max(0, m.ground?.vel.y ?? 0); m.free = 0.12; m.grounded = false; this.rising = true; e.emit('jump'); return true
  }
  private kick(height: number) { return Math.sqrt(2 * this.e.g.physics.gravity * 1.15 * height) }
  /** The jump button was let go: a smaller hop. */
  ease() { if (this.rising) { this.rising = false; this.e.vel.y = Math.min(this.e.vel.y, this.kick(this.e.jumpHeight) * 0.62) } }
  dash(x: number, z: number, speed: number, seconds: number, drag = 12) { if (this.o.ball) { this.e.vel.x += x * speed; this.e.vel.z += z * speed } else { this.burst = { x: x * speed, z: z * speed, t: 0, total: seconds, drag }; this.e.vel.y = Math.max(0, this.e.vel.y) } }
  /** A blow throws it: it cannot steer until that has worn off. */
  knock(seconds = 0.28) { this.slide = Math.max(this.slide, seconds); this.burst = undefined }

  /** One step. Returns how hard it landed in metres per second, or 0. */
  step(dt: number): number {
    const { e, o, mover: m, want } = this, g = e.g, v = e.vel, was = m.grounded, G = g.physics.gravity, b = this.burst, eager = want.x * want.x + want.z * want.z > 0.01
    this.early = Math.max(0, this.early - dt); if (was) { this.late = 0.1; this.left = e.jumps - 1 } else this.late = Math.max(0, this.late - dt)
    if (b) { b.t += dt; const k = b.t < b.total ? Math.pow(1 - b.t / b.total, 1 / b.drag) : 0.45; v.x = b.x * k; v.z = b.z * k; if (o.hover <= 0) v.y = Math.max(v.y, -1); if (b.t >= b.total) this.burst = undefined }
    else {
      // Reaches its speed within a tenth of a second on the ground, slower in the air; a ball keeps more of its swing.
      const grip = o.ball ? (eager ? 2.6 : was ? 1.5 : 0) * (was ? 1 : 0.5) : was || o.hover > 0 || this.swimming ? 11 : eager ? 5 : 1.2, dx = want.x - v.x, dz = want.z - v.z, l = Math.hypot(dx, dz)
      if (l > 1e-5) { const k = Math.min(1, grip * (this.slide > 0 ? 0.12 : 1) * this.top * dt / l); v.x += dx * k; v.z += dz * k }
    }
    this.slide = Math.max(0, this.slide - dt); if (this.early > 0) this.spring(); if (v.y <= 0) this.rising = false
    if (o.ball) { m.grounded = feel(m, e, o.height, o.radius * 0.4 + 0.06) && v.y < 2.5; const f = this.fell; this.fell = v.y; return m.grounded && !was ? Math.max(0, -f) : 0 }
    // Whoever sets mover.free flies it: then it falls and is thrown like anybody else.
    if (o.hover > 0 && m.free <= dt * 1.5) { this.fly(dt); return 0 }
    // Deep water carries it with its head above the surface.
    const y = (g as any).water?.height?.(e.pos.x, e.pos.z) as number | undefined, deep = y === undefined ? -Infinity : y - e.pos.y; this.swimming = deep > o.height * (this.swimming ? 0.5 : 0.62)
    if (this.swimming) { v.y += ((deep - o.height * 0.62) * 9 - v.y * 5) * dt; m.free = Math.max(m.free, 0.05) }
    else if (!m.grounded) v.y = Math.max(-45, v.y - G * (v.y < 0 ? 1.45 : 1.15) * dt); else if (v.y < 0) v.y = 0
    const f = v.y; m.move(dt); return m.grounded && !was ? Math.max(0, -f) : 0
  }
  private fly(dt: number) {
    const { e, o, mover: m } = this, v = e.vel, floor = e.g.terrainHeight?.(e.pos.x, e.pos.z) ?? e.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + o.height, e)?.y, want = floor === undefined ? e.pos.y : floor + o.hover
    v.y += (clamp((want - e.pos.y) * 5, -5, 5) - v.y) * (1 - Math.exp(-7 * dt)); m.free = dt; m.move(dt)
  }
}
