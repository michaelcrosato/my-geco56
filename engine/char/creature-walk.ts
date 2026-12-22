// Moves a creature through the world: a capsule that walks, slides along walls, climbs small steps, jumps and hovers,
// or a ball with real momentum for bumping games. Everything here runs in steps, so it is the same on every machine.
import RAPIER from '@dimforge/rapier3d-compat'
import { BufferGeometry, CapsuleGeometry, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { angleTo, clamp } from '../core/math'
import { GROUPS } from '../physics/physics'

export interface WalkSetup { r: number; h: number; speed: number; run: number; /** Metres. */ jump: number; /** Metres above the ground, for fliers. */ hover: number; ball: boolean; mass?: number; bounce?: number; /** How quickly it reaches its speed. */ grip: number }
/** Gap the capsule keeps from the world. */
const GAP = 0.02, _v = new Vector3(), _up = new Vector3(0, 1, 0)
const _at = { x: 0, y: 0, z: 0 }, _by = { x: 0, y: 0, z: 0 }, _mid = { x: 0, y: 0, z: 0 }
const shared = new WeakMap<RAPIER.World, RAPIER.KinematicCharacterController>()

/** What a creature needs from whatever moves it. Swap this class for another with the same members to change how all creatures get about. */
export class Walker {
  grounded = false
  readonly normal = new Vector3(0, 1, 0)
  /** What it stands on, if that is an entity. */ ground?: Entity
  /** Where it wants to go (length 0 to 1) and whether it runs. */ readonly want = new Vector3(); fast = false
  /** Multiplies its speed: slowed, hasted, stuck. */ pace = 1
  /** Seconds left of a dash, and of being knocked about. */ dashing = 0; slide = 0
  /** Afloat in deep water. */ swimming = false
  /** Upward speed at the moment it last landed. */ impact = 0
  private late = 0; private early = 0; private cut = false; private jumping = false; private dashV = new Vector3(); private drop = 0; private mid: number; private ride = { on: undefined as Entity | undefined, at: new Vector3(), yaw: 0 }
  constructor(readonly e: Entity, readonly o: WalkSetup) {
    const { r, h, ball } = o, g = e.g, half = Math.max(0.01, (h - GAP) / 2 - r), geo = (ball ? new SphereGeometry(r, 8, 6).translate(0, r, 0) : new CapsuleGeometry(r, half * 2, 3, 8).translate(0, half + r + GAP, 0)) as BufferGeometry, s = e.scale.clone(); e.scale.set(1, 1, 1)
    const b = g.physics.add(e, ball ? { body: 'dynamic', shape: 'ball', upright: true, mass: o.mass ?? 60, bounce: o.bounce ?? 0.55, friction: 0, drag: 0 } : { body: 'kinematic', shape: 'capsule' }, new Mesh(geo))!; e.scale.copy(s); geo.dispose()
    this.mid = half + r + GAP; if (!ball) for (const c of b.colliders) c.setCollisionGroups(GROUPS.character)
  }
  move(x: number, z: number, run: boolean) { const l = Math.hypot(x, z); this.want.set(x, 0, z); if (l > 1) this.want.divideScalar(l); this.fast = run }
  /** Jumps now, or as soon as it lands if that is within a moment. Returns true if it left the ground. */
  jump(): boolean { this.early = 0.13; return this.spring() }
  /** The jump button was let go: jump less high. */
  ease() { if (this.jumping && this.e.vel.y > 0) this.cut = true }
  private spring(): boolean {
    if (this.o.hover > 0 || this.early <= 0 || !(this.grounded || this.late > 0)) return false
    this.early = this.late = 0; this.grounded = false; this.jumping = true; this.cut = false; this.e.vel.y = Math.sqrt(2 * this.e.g.physics.gravity * this.o.jump) + (this.ground?.vel.y ?? 0); this.e.emit('jump'); return true
  }
  dash(x: number, z: number, power: number, seconds: number) { const l = Math.hypot(x, z) || 1; this.dashV.set(x / l * power, 0, z / l * power); this.dashing = seconds; if (this.o.ball) { this.e.vel.x += this.dashV.x; this.e.vel.z += this.dashV.z; this.dashing = 0 } else { this.e.vel.y = Math.max(0, this.e.vel.y) } }
  /** Throws it: it cannot steer until the push has worn off. */
  knock(seconds = 0.28) { this.slide = Math.max(this.slide, seconds); this.dashing = 0 }

  step(dt: number, share: number) {
    const { e, o } = this, g = e.g, v = e.vel, was = this.grounded, free = this.slide > 0 ? 0.12 : 1
    this.slide = Math.max(0, this.slide - dt); this.early = Math.max(0, this.early - dt); this.late = was ? 0.1 : Math.max(0, this.late - dt)
    const top = (this.fast ? o.run : o.speed) * this.pace * share, tx = this.want.x * top, tz = this.want.z * top
    if (this.dashing > 0) { this.dashing -= dt; v.x = this.dashV.x; v.z = this.dashV.z; if (o.hover <= 0) v.y = Math.max(v.y, -1); if (this.dashing <= 0) { v.x *= 0.45; v.z *= 0.45 } }
    else {
      // Reaches its speed in about a fifth of a second on the ground, slower in the air; a ball keeps more of its swing.
      const rate = (o.ball ? (this.want.lengthSq() > 0.01 ? 2.6 : 1.5) : this.grounded || o.hover > 0 ? 11 : 4) * o.grip * free * o.run * dt, dx = tx - v.x, dz = tz - v.z, l = Math.hypot(dx, dz)
      if (l > 1e-5 && (!o.ball || this.grounded || this.want.lengthSq() > 0.01)) { const k = Math.min(1, rate * (o.ball && !this.grounded ? 0.5 : 1) / l); v.x += dx * k; v.z += dz * k }
    }
    if (this.early > 0) this.spring()
    if (this.cut && v.y > 0) v.y -= g.physics.gravity * 1.6 * dt; if (v.y <= 0) this.jumping = this.cut = false
    if (o.ball) { this.feel(o.r * 0.4 + 0.06); if (!was && this.grounded) this.land(this.drop); this.drop = v.y; return }
    if (o.hover > 0) { this.fly(dt); return }
    // Deep water carries it with its head above the surface.
    const water = (g as any).water, level: number | undefined = typeof water?.height === 'function' ? water.height(e.pos.x, e.pos.z) : undefined, deep = level === undefined || level === null ? -1 : level - e.pos.y; this.swimming = deep > o.h * (this.swimming ? 0.5 : 0.62)
    if (this.swimming) { v.y += ((deep - o.h * 0.62) * 9 - v.y * 5) * dt; if (this.early > 0) { this.early = 0; v.y = Math.sqrt(2 * g.physics.gravity * o.jump) * 0.7; e.emit('jump') } }

    if (this.swimming) this.grounded = false; else if (!this.grounded || v.y > 0) v.y -= g.physics.gravity * dt; else v.y = 0; v.y = Math.max(v.y, -40)
    const still = was && this.want.lengthSq() < 1e-6 && Math.abs(v.x) + Math.abs(v.z) < 1e-3 && v.y <= 0, base = this.ground, ride = this.ride; let bx = 0, by = 0, bz = 0
    if (base && ride.on === base) { // carried along, and round, by what it stands on
      const t = angleTo(ride.yaw, base.yaw), x = e.pos.x - ride.at.x, z = e.pos.z - ride.at.z, c = Math.cos(t), s = Math.sin(t); bx = base.pos.x - ride.at.x + (x * c + z * s - x); by = base.pos.y - ride.at.y; bz = base.pos.z - ride.at.z + (z * c - x * s - z); if (Math.abs(t) > 1e-6) e.yaw += t; if (bx * bx + by * by + bz * bz > 4) bx = by = bz = 0
    }
    if (base) { ride.on = base; ride.at.copy(base.pos); ride.yaw = base.yaw }
    // Standing still on something that does not move needs no work; look down now and then in case it is gone.
    if (still && !bx && !by && !bz && (g.clock.tick + e.id) % 12) { v.y = 0; return }
    let k = shared.get(g.physics.world); if (!k) { k = g.physics.world.createCharacterController(GAP); k.setApplyImpulsesToDynamicBodies(true); k.setMaxSlopeClimbAngle(0.9); k.setMinSlopeSlideAngle(1.0); shared.set(g.physics.world, k) }
    g.physics.flush(); k.setCharacterMass(o.mass ?? 60); k.enableAutostep(Math.min(0.35, o.h * 0.3), o.r * 0.4, false); if (was && v.y <= 0) k.enableSnapToGround(Math.min(0.35, o.h * 0.3)); else k.disableSnapToGround()
    const c = e.body!.colliders[0]; _at.x = e.pos.x; _at.y = e.pos.y + this.mid; _at.z = e.pos.z; c.setTranslation(_at); _by.x = v.x * dt + bx; _by.y = v.y * dt + by; _by.z = v.z * dt + bz; k.computeColliderMovement(c, _by, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery)
    const m = k.computedMovement(); _mid.y = this.mid; c.setTranslationWrtParent(_mid); e.pos.x += m.x; e.pos.y += m.y; e.pos.z += m.z; this.grounded = k.computedGrounded() && v.y <= 0.01 && !this.swimming
    // Walls take away the speed that runs into them.
    const mx = (m.x - bx) / dt, mz = (m.z - bz) / dt; if (Math.abs(mx) < Math.abs(v.x)) v.x += (mx - v.x) * 0.5; if (Math.abs(mz) < Math.abs(v.z)) v.z += (mz - v.z) * 0.5; if (v.y > 0 && m.y - by < v.y * dt * 0.3) v.y = 0
    if (this.grounded) { if (!was) this.land(v.y); v.y = 0; if ((g.clock.tick + e.id) % 4 === 0 || !was) this.feel(0.4) } else { this.ground = undefined; this.normal.lerp(_up, 0.2) }
  }
  private land(speed: number) { this.impact = Math.max(0, -speed); if (this.impact > 2.2) this.e.emit('land', { speed: this.impact }) }
  /** What is underfoot. */
  private feel(reach: number) {
    const { e, o } = this, h = e.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + o.h * 0.5, e), on = !!h && e.pos.y - h.y < reach && e.pos.y - h.y > -o.h * 0.5
    if (o.ball) this.grounded = on && e.vel.y < 2.5; this.ground = on && h!.entity && h!.entity.body?.kind !== 'static' ? h!.entity : undefined; if (on) { this.normal.lerp(h!.normal, 0.35).normalize(); if (!o.ball && e.pos.y < h!.y) e.pos.y = h!.y }
  }
  private fly(dt: number) {
    const { e, o } = this, v = e.vel, floor = e.g.terrainHeight?.(e.pos.x, e.pos.z) ?? e.g.physics.ground(e.pos.x, e.pos.z, e.pos.y + o.h, e)?.y, want = floor === undefined ? e.pos.y : floor + o.hover; v.y += (clamp((want - e.pos.y) * 5, -5, 5) - v.y) * (1 - Math.exp(-7 * dt)); this.grounded = false; this.normal.copy(_up)
    const l = Math.hypot(v.x, v.z) * dt; if (l > 1e-5) { const hit = e.g.physics.sweep(_v.set(e.pos.x, e.pos.y + o.h / 2, e.pos.z), _v.clone().set(v.x, 0, v.z), o.r * 0.9, { max: l + 0.05, ignore: e, tag: '\u0000none' }); if (hit && hit.normal.y < 0.6) { const n = hit.normal, d = v.x * n.x + v.z * n.z; if (d < 0) { v.x -= n.x * d; v.z -= n.z * d } } }
    e.pos.addScaledVector(v, dt)
  }
}
