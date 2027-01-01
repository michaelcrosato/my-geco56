import RAPIER from '@dimforge/rapier3d-compat'
import { BufferGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { listOf, orderOf } from '../core/corners'
import { Entity } from '../core/entity'
import { fail, warn } from '../core/errors'
import { nameOf } from '../core/kept'
import { toVec, type Place } from '../core/math'
import { LEAST } from '../world/mist'
import type { Gate, Gates } from './gates'

/** False where the build has left the library out, because nothing in the game is solid: see none.ts. */
const SOLID = !(RAPIER as any).none
export type BodyKind = 'static' | 'dynamic' | 'kinematic' | 'sensor' | 'none'
export type BodyShape = 'auto' | 'box' | 'ball' | 'capsule' | 'cylinder' | 'cone' | 'hull' | 'mesh' | 'none'
/** A side to climb up that has knobs to hold on to. */
export interface ClimbOptions {
  /** The upper edge of each knob, seen from the middle of the thing: [x, y, z]. Hands and feet take the one next to them, and the bare wall where there is none. */
  holds: readonly (readonly [number, number, number])[]
}
/** How something takes part in physics. */
export interface BodyOptions {
  /** 'static' never moves, 'dynamic' falls and gets pushed, 'kinematic' is moved by your code and pushes others, 'sensor' only reports touches, 'none' is not there at all. */
  body?: BodyKind
  /** The shape used for collisions. 'auto' picks a good one from the model, 'none' is nothing solid. */
  shape?: BodyShape
  /** Kilograms. Default comes from the size. */
  mass?: number
  /** For things that lie on others or slide along them: 0 is ice, 1 is rubber. Default 0.7. What feet do on it: see grip. */
  friction?: number
  /** How firmly feet hold on it: 1 is firm ground (default), 0.15 ice, 0.05 oil. Above 1 it holds them back: 1.5 is mud, 2 glue. */
  grip?: number
  /** Heroes with the skill 'climb' climb up its sides: ivy, nets, rough rock. Show it: nobody can tell from the outside. { holds } says where hands and feet go. false: something to jump onto, nobody vaults over it. */
  climb?: boolean | ClimbOptions
  /** 0 does not bounce, 1 keeps all its speed. Default 0.1. */
  bounce?: number
  /** Slows movement, like thick air. Default 0.05. */
  drag?: number
  /** Slows spinning. Default 0.3. */
  spinDrag?: number
  /** Multiplies gravity. 0 floats. */
  gravity?: number
  /** Keeps it upright: never tips or spins. */
  upright?: boolean
  /** For small quick things that would pass through walls. */
  fast?: boolean
  /** Passes through characters. */
  ghost?: boolean
}
/** One of the convex pieces that a building is solid by, in its own space: a box by its lowest and its highest corner, or, with more than six numbers, the points of a hull. The library has them for its houses as `solid` (pipeline/solids.mjs). */
export type Piece = readonly number[]
export interface RayHit { point: Vector3; normal: Vector3; dist: number; entity?: Entity; /** The way the ray went, with length 1. */ way?: { x: number; y: number; z: number }; /** Openings it went through on its way: see through. */ via?: Gate[] }
export interface RayOptions {
  /** How far to look, in metres. Default 200. */
  max?: number
  /** An entity, or a list of them, to look through. */
  ignore?: Entity | Entity[]
  /** Only stop at entities with this tag. The bare world still counts unless solid is false. */
  tag?: string
  /** Set false to look through the level itself. */
  solid?: boolean
  /** Stops at the panes of windows too, as hands and whoever walks do. Default: goes through them, as looks and shots do. */
  glass?: boolean
  /** Goes on through portals: point and normal are then where it ends, and via says which openings it went into. */
  through?: boolean
}

/** How deep the stone lies that nobody ever meets. */
const DEEP = -9000
// membership << 16 | filter
const L = { world: 1, body: 2, character: 4, sensor: 8, ghost: 16, fence: 32, /** a landscape */ land: 64, /** ribs, hanging lamps: nobody touches them, but cameras keep out */ eye: 128, /** see Physics.sees */ stone: 256, /** panes of windows */ glass: 512 }
const groups = (m: number, f: number) => ((m << 16) | f) >>> 0
export const GROUPS = {
  world: groups(L.world, 0xffff), body: groups(L.body, 0xffff), character: groups(L.character, 0xffff & ~L.ghost),
  sensor: groups(L.sensor, L.character | L.body | L.ghost), ghost: groups(L.ghost, L.world | L.body | L.sensor | L.land), land: groups(L.land, 0xffff), /** Unseen walls that stop whoever walks or drives, and nothing else. */ fence: groups(L.fence, L.body | L.character | L.ghost), /** What flies is not stopped by them. */ wings: groups(L.body, 0xffff & ~L.fence),
  /** Stops whoever walks, whatever is thrown, and cameras; looks and shots go through. */ glass: groups(L.glass | L.fence, L.body | L.character | L.ghost),
  /** Loose, but nobody's body pushes it: he is about to pick it up. */ spared: groups(L.body, 0xffff & ~L.character),
  /** Only cameras meet it. */ eye: groups(L.eye, L.eye), eyeQuery: groups(0xffff, L.world | L.body | L.land | L.eye | L.glass), /** What one sees it by: not through walls, but through panes. */ sightQuery: groups(0xffff, L.world | L.body | L.land | L.eye),
  /** For queries: everything solid that holds a character up. */
  solidQuery: groups(0xffff, L.world | L.body | L.land | L.glass), /** What has an inside: everything solid but landscapes. */ thickQuery: groups(0xffff, L.world | L.body | L.glass),
  /** What a walker cannot pass: also the unseen walls around a landscape. The land itself it asks directly (Physics.land). */ walkQuery: groups(0xffff, L.world | L.body | L.fence), anyQuery: groups(0xffff, L.world | L.body | L.character | L.ghost | L.land), /** The same for hands: panes stop them. */ handQuery: groups(0xffff, L.world | L.body | L.character | L.ghost | L.land | L.glass),
}

const NO_TURN = { x: 0, y: 0, z: 0, w: 1 }, DOWN = { x: 0, y: -1, z: 0 }, _n = new Vector3(), _v = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _inv = new Matrix4(), _s = new Vector3(), _w = new Vector3(), NONE: readonly Gate[] = []
const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6

/** Square metres that hide a person: a camera looks past what stands alone and has no larger side. */
const BOARD = 1.5, _half = new Vector3()
/** Half of how large a shape is, along its own axes. Nothing for nets of triangles, for hulls with many corners, and for all hulls if they are not to be measured. */
function halves(shape: RAPIER.Shape, hulls = true): Vector3 | null {
  const s: any = shape; if (s.halfExtents) return _half.copy(s.halfExtents); if (s.radius) return _half.set(s.radius, (s.halfHeight ?? 0) + s.radius, s.radius)
  const v: Float32Array | undefined = hulls && s.type === RAPIER.ShapeType.ConvexPolyhedron ? s.vertices : undefined; if (!v || v.length > 900) return null
  _half.set(0, 0, 0); for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < v.length; i += 3) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]) } _half.setComponent(k, (hi - lo) / 2) } return _half
}
/** Square metres of its largest side. */
function faceOf(shape: RAPIER.Shape): number { const h = halves(shape); return h ? 4 * h.x * h.y * h.z / Math.max(1e-6, Math.min(h.x, h.y, h.z)) : Infinity }

/** The physics side of an entity. rb is the Rapier body, for anything not covered here. */
export class Body {
  rb!: RAPIER.RigidBody
  colliders: RAPIER.Collider[] = []
  kind: BodyKind
  mass = 0
  readonly spin = new Vector3()
  /** @internal */ _pos = new Vector3(); _vel = new Vector3(); _quat = new Quaternion(); _spin = new Vector3()
  constructor(readonly physics: Physics, readonly e: Entity, private readonly o: BodyOptions, shapes: RAPIER.ColliderDesc[]) {
    const R = RAPIER, kind = this.kind = o.body ?? 'static', w = physics.world
    if (!SOLID && kind !== 'static') fail(`${e.label} needs a body (${kind}), and the physics library is not in this game.`, physics.g.config.physics === false ? 'Take physics: false out of game().' : 'Add physics: true to game({ … }): the build did not see that your code makes something solid.')
    const desc = kind === 'dynamic' ? R.RigidBodyDesc.dynamic() : kind === 'static' || kind === 'sensor' ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.kinematicPositionBased()
    desc.setTranslation(e.pos.x, e.pos.y, e.pos.z).setRotation(e.quat)
    if (kind === 'dynamic') {
      desc.setLinearDamping(o.drag ?? 0.05).setAngularDamping(o.spinDrag ?? 0.3).setGravityScale(o.gravity ?? 1).setCcdEnabled(!!o.fast).setLinvel(e.vel.x, e.vel.y, e.vel.z)
      if (o.upright) desc.lockRotations()
    }
    this.rb = w.createRigidBody(desc); if (o.grip !== undefined) e.data.grip = o.grip; if (o.climb !== undefined) e.data.climb = o.climb; this.dress(shapes)
    if (kind === 'dynamic') {
      const natural = this.rb.mass(), want = o.mass ?? Math.min(400, Math.max(0.2, natural * 0.25))
      if (natural > 0) for (const c of this.colliders) c.setMass(c.mass() * want / natural)
      this.mass = want
      for (const c of this.colliders) c.setContactForceEventThreshold(want * 90)
    }
    this._keep(); physics.bodies.add(this); physics.fresh.add(this); physics.dirty = true; if (this.kind !== 'dynamic') physics.built++
  }
  private dress(shapes: RAPIER.ColliderDesc[]) {
    const { o, kind, physics } = this, R = RAPIER
    for (const s of shapes) {
      s.setFriction(o.friction ?? 0.7 * Math.min(1, o.grip ?? 1)).setRestitution(o.bounce ?? 0.1); if (o.grip !== undefined && o.grip < 1) s.setFrictionCombineRule(R.CoefficientCombineRule.Min) // what slides on ice does so whatever it is made of
      s.setCollisionGroups(kind === 'sensor' ? GROUPS.sensor : kind === 'static' ? GROUPS.world : o.ghost ? GROUPS.ghost : GROUPS.body)
      if (kind === 'sensor') s.setSensor(true)
      if (kind !== 'static') { s.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS | (kind === 'dynamic' ? R.ActiveEvents.CONTACT_FORCE_EVENTS : 0)); s.setActiveCollisionTypes(R.ActiveCollisionTypes.DEFAULT | R.ActiveCollisionTypes.KINEMATIC_KINEMATIC | (kind === 'sensor' ? R.ActiveCollisionTypes.KINEMATIC_FIXED : 0)) }
      const c = physics.world.createCollider(s, this.rb); this.colliders.push(c); physics.owners.set(c.handle, this.e)
    }
  }
  /** @internal Takes a shape in place of one it had, for what loses pieces while others stand on it. */
  _swap(old?: RAPIER.Collider, shape?: RAPIER.ColliderDesc): RAPIER.Collider | undefined { const { physics: P, colliders: l } = this; P.dirty = true; P.built++; if (old) { P.owners.delete(old.handle); P.world.removeCollider(old, true); l.splice(l.indexOf(old), 1) } if (!shape) return; this.dress([shape]); return l[l.length - 1] }
  /** @internal It was put where it is, without a way there. */ _put = false
  /** @internal */ _keep() { this._pos.copy(this.e.pos); this._vel.copy(this.e.vel); this._quat.copy(this.e.quat); this._spin.copy(this.spin) }
  /** Pushes a dynamic body with an instant kick (kg·m/s), at a point if given. */
  impulse(v: Vector3, at?: Vector3) { this._flush(); at ? this.rb.applyImpulseAtPoint(v, at, true) : this.rb.applyImpulse(v, true); this._read() }
  /** Pushes steadily for this step (newtons). */
  force(v: Vector3, at?: Vector3) { this._push.push([v.clone(), at?.clone()]) }
  /** @internal */ _push: [Vector3, Vector3?][] = []
  /** Adds spin in radians per second. */
  twist(x: number, y: number, z: number) { this.spin.x += x; this.spin.y += y; this.spin.z += z }
  sleep() { this.rb.sleep() }
  /** @internal What was fixed to its place comes loose: from now on code moves it, and it takes along whoever stands on it. */
  _loosen() { if (this.kind !== 'static') return; this.physics.built++; const R = RAPIER; this.kind = 'kinematic'; this.rb.setBodyType(R.RigidBodyType.KinematicPositionBased, true); for (const c of this.colliders) { c.setCollisionGroups(GROUPS.body); c.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS); c.setActiveCollisionTypes(R.ActiveCollisionTypes.DEFAULT | R.ActiveCollisionTypes.KINEMATIC_KINEMATIC) } }
  /** @internal writes changes made by game code into the simulation */
  _flush() {
    const { e, rb } = this
    if (this.kind === 'dynamic') {
      if (!near(e.pos, this._pos)) rb.setTranslation(e.pos, true)
      if (Math.abs(e.quat.dot(this._quat)) < 0.9999999) { rb.setRotation(e.quat, true); e._yaw = null }
      if (!near(e.vel, this._vel)) rb.setLinvel(e.vel, true)
      if (!near(this.spin, this._spin)) rb.setAngvel(this.spin, true)
    } else if (this.kind === 'kinematic') {
      // Put there at once, or two metres off within a step: it did not fly there, and shoots away nothing that lies between.
      if (this.physics.fresh.has(this) || this._put || this._pos.distanceToSquared(e.pos) > 4) { rb.setTranslation(e.pos, true); rb.setRotation(e.quat, true); this._put = false } else { rb.setNextKinematicTranslation(e.pos); rb.setNextKinematicRotation(e.quat) }
    }
    else if (!near(e.pos, this._pos) || Math.abs(e.quat.dot(this._quat)) < 0.9999999) { rb.setTranslation(e.pos, true); rb.setRotation(e.quat, true); this.physics.dirty = true; this.physics.built++ }
    this._keep()
  }
  /** @internal reads the simulation back into the entity */
  _read() {
    if (this.kind !== 'dynamic') return
    const { e, rb } = this
    e.pos.copy(rb.translation() as any); e.quat.copy(rb.rotation() as any); e.vel.copy(rb.linvel() as any); this.spin.copy(rb.angvel() as any); e._yaw = null
    this._keep()
  }
  /** Takes it out of the physics: whatever wears it can be walked through, and stays where it is. */
  remove() {
    if (!this.physics.bodies.has(this)) return; if (this.e.body === this) this.e.body = undefined // whoever has done that by hand must not trip over it when the scene ends
    for (const c of this.colliders) this.physics.owners.delete(c.handle)
    this.colliders.length = 0 // whoever still holds the body must not reach into shapes that are gone: that stops the physics for good
    this.physics.bodies.delete(this); this.physics.fresh.delete(this); this.physics.world.removeRigidBody(this.rb); this.physics.dirty = true; if (this.kind !== 'dynamic') this.physics.built++
  }
}

/** Where something touches the land. isInside: it is under the ground, and the point is straight above it. */
export interface Touch { point: Vector3; isInside: boolean }
/** What physics wants of a landscape. One of kilometres (wide) is solid only where somebody moves; whoever looks further asks it for its heights, which come out the same whatever is solid just now. */
export interface Land {
  touch(x: number, y: number, z: number, r: number, out: Touch): boolean; height(x: number, z: number): number; wide?: boolean
  hold?(x: number, y: number, z: number, vx: number, vz: number): void; rest?(): void; /** Who is far from everybody who plays lies down. */ dozes?(): void; cast?(from: Vector3, dir: { x: number; y: number; z: number }, most: number, normal?: Vector3): number
  /** Every trunk and rock that stands within a rectangle: its foot, half its width and its height. */ trunks?(x0: number, z0: number, x1: number, z1: number, fn: (x: number, y: number, z: number, r: number, h: number) => void): void
}
export class Physics {
  world!: RAPIER.World
  readonly R = RAPIER
  events!: RAPIER.EventQueue
  readonly owners = new Map<number, Entity>()
  readonly bodies = new Set<Body>()
  /** @internal those that have not been through a step yet */ readonly fresh = new Set<Body>()
  dirty = false
  /** @internal Openings that lead elsewhere, if there are any: see gates.ts. */ gates?: Gates
  /** @internal The landscape. The physics library would look at every one of its triangles to find the nearest point, so walkers ask the land itself. */ land?: Land
  private touching = new Map<string, [Entity, Entity]>()
  private hulls = new WeakMap<BufferGeometry, { points: Float32Array; index: Uint32Array }>()
  constructor(readonly g: Game) { this.reset() }

  reset() {
    this.events?.free(); this.world?.free(); forget(); this.gates = undefined
    this.world = new RAPIER.World({ x: 0, y: -this.gravityValue, z: 0 }); this.world.timestep = 1 / 60
    const w = this.world, map = w.mapNewSoftBodies; w.mapNewSoftBodies = () => { if (w.softBodies.len()) map.call(w) } // else it would go through everything there is four times after each step, for soft bodies that have been torn
    this.events = new RAPIER.EventQueue(true); this.world.step(this.events) /* While it is empty: if the first step of a world were the one of no length in flush(), the library would break as soon as somebody new is removed or switched off (0.21). */; this.early = []; this.owners.clear(); this.bodies.clear(); this.fresh.clear(); this.touching.clear(); this.dirty = false; this.land = undefined
    this.world.createCollider(RAPIER.ColliderDesc.ball(1).setTranslation(0, DEEP, 0).setCollisionGroups(groups(L.stone, L.stone))); this.down = new RAPIER.Ray({ x: 0, y: DEEP + 9, z: 0 }, { x: 0, y: -1, z: 0 })
  }
  /** Does the library see anything just now? After a step of no length it is blind now and then, for all there is and until the next one (0.21). A stone far below everything tells. */
  private get sees() { return !!this.world.castRay(this.down, 20, true) } private down!: RAPIER.Ray
  private gravityValue = 20
  /** Metres per second squared, downwards. 20 by default, which feels better in games than the real 9.8. */
  get gravity() { return this.gravityValue }
  set gravity(v: number) { this.gravityValue = v; this.world.gravity = { x: 0, y: -v, z: 0 } }

  /**
   * @internal makes new and moved static shapes visible to queries before the next step. Never while drawing: frames come at
   * other moments on every machine, and the simulation must not depend on them. Tools that run the steps themselves may.
   */
  flush() {
    if (!this.dirty || !this.g._inTick && !this.g.tool.hold) return
    for (const b of this.fresh) b._flush()
    this.firm(); this.dirty = false
    // Twice, because after the first step of no length it mostly sees again what it has lost; and as often as it takes.
    const t = this.world.timestep; this.world.timestep = 0; for (let i = 0; i < 2 || i < 9 && !this.sees; i++) { this.turn(); this.events.drainCollisionEvents((a, b, started) => { if (started || !this.over(a, b)) this.early.push([a, b, started]) }) } this.world.timestep = t
  }
  /** One step of the library, of whatever length. What lies in an opening has it ask who meets whom: where nobody is there to answer it breaks for good (0.21), and with it the game. */
  private turn() { const { gates } = this; this.world.step(this.events, gates?.busy ? gates.hooks as RAPIER.PhysicsHooks : undefined) }
  /** A land of kilometres gets solid under everybody who moves. Whoever is new has not moved before the first step: a herd that is only just being set down all over it needs none of it. */
  private firm(steps = false) { const { land } = this; if (!land?.wide) return; for (const e of this.g.entities) if (!e.parent && !e.asleep && (steps || e.age > 0) && (e.actor || (e as any)._move || e.body?.kind === 'dynamic' && !e.body.rb.isSleeping())) land.hold!(e.pos.x, e.pos.y, e.pos.z, e.vel.x, e.vel.z); land.rest!() }
  /** Touches that began in flush(), told with those of the next step. */ private early: [number, number, boolean][] = []
  /** Forgets one that is over before anybody was told of it: something was made in one place and then put in another. */
  private over(a: number, b: number) { const i = this.early.findIndex((m) => m[2] && (m[0] === a && m[1] === b || m[0] === b && m[1] === a)); if (i >= 0) this.early.splice(i, 1); return i >= 0 }

  // ---- shapes ----
  /** Builds collision shapes for a model as it stands in its own space. */
  shapesOf(object: Object3D, shape: BodyShape, scale: Vector3, dynamic: boolean): RAPIER.ColliderDesc[] {
    const R = RAPIER, geos: { geo: BufferGeometry; m: Matrix4 }[] = []
    object.updateWorldMatrix(true, true); _inv.copy(object.matrixWorld).invert()
    object.traverse((o) => { const mesh = o as Mesh; if (mesh.isMesh && mesh.geometry?.attributes.position && !mesh.userData.noCollide) geos.push({ geo: mesh.geometry, m: new Matrix4().multiplyMatrices(_inv, mesh.matrixWorld) }) })
    if (!geos.length) return [R.ColliderDesc.ball(0.5)]
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const { geo, m } of geos) { geo.computeBoundingBox(); const b = geo.boundingBox!.clone().applyMatrix4(m); lo.min(b.min); hi.max(b.max) }
    lo.multiply(scale); hi.multiply(scale); const a = lo.clone().min(hi), b = lo.clone().max(hi)
    const size = b.clone().sub(a), c = a.clone().add(b).multiplyScalar(0.5), h = size.clone().multiplyScalar(0.5)
    const min = 0.01; h.x = Math.max(min, h.x); h.y = Math.max(min, h.y); h.z = Math.max(min, h.z)
    if (shape === 'auto') shape = dynamic ? (geos.length === 1 && geos[0].geo.attributes.position.count <= 36 ? 'box' : 'hull') : 'mesh'
    if (shape === 'box') return [R.ColliderDesc.cuboid(h.x, h.y, h.z).setTranslation(c.x, c.y, c.z)]
    if (shape === 'ball') return [R.ColliderDesc.ball(Math.max(h.x, h.y, h.z)).setTranslation(c.x, c.y, c.z)]
    const r = Math.max(h.x, h.z)
    if (shape === 'capsule') return [R.ColliderDesc.capsule(Math.max(min, h.y - r), Math.min(r, h.y)).setTranslation(c.x, c.y, c.z)]
    if (shape === 'cylinder') return [R.ColliderDesc.cylinder(h.y, r).setTranslation(c.x, c.y, c.z)]
    if (shape === 'cone') return [R.ColliderDesc.cone(h.y, r).setTranslation(c.x, c.y, c.z)]
    if (shape === 'mesh' && dynamic) { warn('A dynamic body cannot use shape "mesh"; it was given "hull" instead.', 'Use shape: "hull", "box" or "ball" for things that move.'); shape = 'hull' }
    const { points, index } = this.soup(geos, scale)
    if (shape === 'mesh') return [R.ColliderDesc.trimesh(points, index)]
    const hull = R.ColliderDesc.convexHull(points)
    return [hull ?? R.ColliderDesc.cuboid(h.x, h.y, h.z).setTranslation(c.x, c.y, c.z)]
  }
  /** @internal Convex pieces so large; at a place and turned there, for whoever has none of his own. */
  pieces(list: readonly Piece[], s: Vector3, at?: Vector3, yaw = 0): RAPIER.ColliderDesc[] {
    const R = RAPIER, turn = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
    return list.map((p) => {
      const box = p.length === 6, d = box ? R.ColliderDesc.cuboid((p[3] - p[0]) / 2 * s.x, (p[4] - p[1]) / 2 * s.y, (p[5] - p[2]) / 2 * s.z) : R.ColliderDesc.convexHull(Float32Array.from(p, (v, i) => v * s.getComponent(i % 3)))!
      _v.set(0, 0, 0); if (box) _v.set((p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2).multiply(s); if (at) { _v.applyQuaternion(_q.copy(turn as Quaternion)).add(at); d.setRotation(turn) } return d.setTranslation(_v.x, _v.y, _v.z)
    })
  }
  private soup(geos: { geo: BufferGeometry; m: Matrix4 }[], scale: Vector3) {
    let nv = 0, ni = 0
    for (const { geo } of geos) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count }
    const points = new Float32Array(nv * 3), index = new Uint32Array(ni); let v = 0, i = 0
    for (const { geo, m } of geos) {
      const p = listOf(geo.attributes.position, 3), of = orderOf(geo), base = v
      for (let k = 0; k < p.length; k += 3, v++) { _v.set(p[k], p[k + 1], p[k + 2]).applyMatrix4(m).multiply(scale); points[v * 3] = _v.x; points[v * 3 + 1] = _v.y; points[v * 3 + 2] = _v.z }
      for (let k = 0; k < of.length; k++) index[i++] = of[k] + base
    }
    return { points, index }
  }
  /** Gives an entity a body. shapeObject is what the shape is measured from (default: its model), or the pieces of it. */
  add(e: Entity, o: BodyOptions, shapeObject: Object3D | readonly Piece[] = e.object): Body | undefined {
    const kind = o.body ?? 'static'; if (kind === 'none' || o.shape === 'none' || !SOLID && kind === 'static') return
    e.body?.remove(); if (kind === 'dynamic' && e._rests && !e.tags.has('sinks')) { const top = e.g.water?.height(e.pos.x, e.pos.z) ?? -Infinity; if (top > e.pos.y) { e.pos.y = top; e._snap() } } // what is loose and given by [x, z] lies on the water, not on its bed
    return e.body = new Body(this, e, o, Array.isArray(shapeObject) ? this.pieces(shapeObject, e.scale) : this.shapesOf(shapeObject as Object3D, o.shape ?? 'auto', e.scale, kind === 'dynamic'))
  }
  /** @internal Of a land of kilometres: solid only while somebody moves near by, and taken away again. Paths ask the land instead. */ readonly brief = new Set<number>()
  /** Adds level geometry that belongs to no entity. slim: a trunk or a post, which cameras look past. */
  addWorld(desc: RAPIER.ColliderDesc, slim = false) { return this.stand(desc, slim) }
  /** @internal Counts whatever solid was built, taken away or put elsewhere, loose things aside: for whoever would have to look again. */ built = 0
  private stand(desc: RAPIER.ColliderDesc, slim: boolean) { this.built++; desc.setCollisionGroups(GROUPS.world).setFriction(0.8); this.dirty = true; const c = this.world.createCollider(desc); this.shades.delete(c.handle); slim ? this.slim.add(c.handle) : this.slim.delete(c.handle); return c }
  /** @internal What is only to be seen: no body meets it and no camera is stopped by it, but these know that it hides whom they look at, and look past it. */ shade(desc: RAPIER.ColliderDesc) { const c = this.addWorld(desc); c.setCollisionGroups(GROUPS.eye); this.shades.add(c.handle); return c }
  /** @internal The same for what is there only while somebody is near. */ visit(desc: RAPIER.ColliderDesc, slim: boolean) { const c = this.stand(desc, slim); this.brief.add(c.handle); return c }
  /** @internal Sheets that go down to nowhere where they have a hole, as ice on a lake: no floor is looked for on them, for g._iced knows where they carry. */ readonly sheets = new Set<number>()
  /** @internal wake: whatever lies on it notices. */ leave(c: RAPIER.Collider, wake = false) { this.built++; this.brief.delete(c.handle); this.sheets.delete(c.handle); this.slim.delete(c.handle); this.world.removeCollider(c, wake) }
  private slim = new Set<number>(); private readonly shades = new Set<number>(); /** @internal Is this the trunk of a tree, or a mast? */ trunk(handle: number) { return this.slim.has(handle) } private bulk = new WeakMap<RAPIER.Collider, boolean | number>(); private lens = new RAPIER.Ball(0.18); private crate = new RAPIER.Cuboid(1, 1, 1); private hero?: Entity
  /** What is big enough to be in somebody's way: the level, landscapes, and whatever is as big as a gate, also while it moves; a roof however thin, with its long rims, and the floor he stands on, but not a deck beside which he falls or swims. Not people and creatures, trees, posts and loose things. */
  private bars = (c: RAPIER.Collider) => {
    const e = this.owners.get(c.handle); if (!e) return !this.slim.has(c.handle) && !this.shades.has(c.handle); if (e === this.hero || e.actor || e._soft || (e as any).tree || e.body?.kind === 'sensor' || e.body?.kind === 'dynamic') return false; if (e.tags.has('level')) return true
    let big = this.bulk.get(c); if (big === undefined) { const h = halves(c.shape, false); this.bulk.set(c, big = !h || h.y > 0.3 && Math.max(h.x, h.z) > 0.22 || (Math.min(h.x, h.z) > 0.7 || Math.min(h.x, h.z) > 0.15 && Math.max(h.x, h.z) > 1.5) && c.translation().y - e.pos.y); if (typeof big === 'number' && Math.min(h!.x, h!.z) <= 0.7) this.rims.add(c) }
    if (typeof big === 'boolean') return big; const h = this.hero as any; return !!h && !h.swimming && (h.mover?.ground === e || e.pos.y + big > h.pos.y + (h.height ?? 1.8) * 0.4)
  }
  /** What stops a camera: the same, but nothing that hides somebody only while he runs past it: a signboard, a barrel, a crate that stands alone. */
  private blocks = (c: RAPIER.Collider) => {
    if (!this.bars(c)) return false; const e = this.owners.get(c.handle); if (!e || e.tags.has('level')) return true
    const known = this.lone.get(c); if (known !== undefined) return !known || this.stays.has(c); if (faceOf(c.shape) >= BOARD) { this.lone.set(c, false); return true } this.doubts.push(c); return false
  }
  /** Long flat strips: the rim of a roof, the cap of a wall. A camera cannot stand in them, but nobody is hidden by them: it looks past. */
  private rims = new WeakSet<RAPIER.Collider>(); private hides_ = (c: RAPIER.Collider) => this.blocks(c) && !this.rims.has(c)
  /** @internal Small things that are in a camera's way all the same: they have hidden somebody for too long. */ readonly stays = new Set<RAPIER.Collider>()
  /** Small things: do they stand alone? Found out behind the question in which a camera met them first, for the library takes none inside another; and anew when something was built or has gone. */
  private lone = new WeakMap<RAPIER.Collider, boolean>(); private readonly doubts: RAPIER.Collider[] = []; private count = 0
  /** Were some of those that a camera has just looked past no small things after all, but pieces of a wall? */
  private mistaken(): boolean { let wrong = false; while (this.doubts.length) { const c = this.doubts.pop()!, joined = this.joined(c); this.lone.set(c, !joined); wrong ||= joined } return wrong }
  /** Do others close beside a small thing, or on it, make a wall with it? What it stands on does not count. */
  private joined(c: RAPIER.Collider): boolean {
    const t = c.translation(), h = halves(c.shape)!, e = _m.makeRotationFromQuaternion(_q.copy(c.rotation() as Quaternion)).elements, wide = (i: number) => Math.abs(e[i]) * h.x + Math.abs(e[i + 4]) * h.y + Math.abs(e[i + 8]) * h.z; let all = faceOf(c.shape)
    this.world.intersectionsWithShape({ x: t.x, y: t.y + 0.1, z: t.z }, NO_TURN, new RAPIER.Cuboid(wide(0) + 0.12, wide(1), wide(2) + 0.12), (o) => { if (o.handle !== c.handle && this.bars(o)) all += faceOf(o.shape); return all < BOARD }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery)
    return all >= BOARD
  }
  /** @internal How far a camera can move away from a place, up to max: into an opening only after whom it follows, see Gates.held. */
  room(from: Vector3, dir: Vector3, thin: number, max: number, hero?: Entity): number {
    const G = this.gates; if (!hero || !G?.all.length) return this.clearance(from, dir, thin, max, hero); const held = G.held.get(hero) ?? NONE, on = this.beyondFrom(hero, from)
    return on ? this.trail(on.place(from.clone()), on.way(dir.clone()), thin, max, [on.other, ...held]) /* where he will be in a moment */ : this.trail(from, dir, thin, max, held, hero)
  }
  /** @internal Is there nothing at all in a level box, from one corner to the other, that could stop a camera? Then every line in it has room, and none of them has to be asked for. */
  bare(lo: Vector3, hi: Vector3, hero?: Entity): boolean {
    if (this.gates?.all.length) return false; this.flush(); this.hero = hero; const h = this.crate.halfExtents; h.x = (hi.x - lo.x) / 2; h.y = (hi.y - lo.y) / 2; h.z = (hi.z - lo.z) / 2
    return !this.world.intersectionWithShape(_v.addVectors(lo, hi).multiplyScalar(0.5), NO_TURN, this.crate, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.eyeQuery, undefined, undefined, this.bars)
  }
  /** The same through the openings behind him. */
  private trail(from: Vector3, dir: Vector3, thin: number, max: number, held: readonly Gate[], hero?: Entity): number {
    const [x] = held, G = this.gates!; if (!x?.open) return this.clearance(from, dir, thin, max, hero); const k = G.cross(from, dir, max); if (k?.gate === x) return this.past(held, from, dir, k.d, thin, max, hero)
    const c = G.inside(x, from, _s.copy(from).addScaledVector(dir, max), new Vector3()); if (!c) return this.clearance(from, dir, thin, max, hero); const d = c.sub(from).length(); return this.past(held, from, c.divideScalar(d), d, thin, max, hero)
  }
  /** The opening that lies between somebody and a place where he will be. */
  private beyondFrom(hero: Entity, at: Vector3): Gate | undefined { const from = _w.copy(hero.pos); from.y += ((hero as { height?: number }).height ?? 1) * 0.55; const l = from.distanceTo(at); return l > 0.01 ? this.gates!.cross(from, _s.subVectors(at, from).divideScalar(l), l)?.gate : undefined }
  /** The opening through which his camera sees him from there. */
  private seenBy(hero: Entity | undefined, eye: Vector3): Gate | undefined { const x = hero && this.gates?.held.get(hero)?.[0]; return x && this.beyondFrom(hero, eye) === x ? x : undefined }
  /** Through an opening after d metres: the wall round it does not touch a ball that fits through. */
  private past(held: readonly Gate[], from: Vector3, dir: Vector3, d: number, thin: number, max: number, hero?: Entity): number {
    const [gate] = held, by = (thin + 0.02) / Math.max(0.2, -dir.dot(gate.front)), first = d - by, near = first > 0.02 ? this.clearance(from, dir, thin, first, hero) : first; if (near < first - 0.01) return near
    return max - d <= by ? max : d + by + this.trail(gate.place(from.clone().addScaledVector(dir, d + by)), gate.way(dir.clone()), thin, max - d - by, held.slice(1), hero)
  }
  private clearance(from: Vector3, dir: Vector3, thin: number, max: number, hero?: Entity): number {
    this.flush(); this.hero = hero; this.lens.radius = thin; const n = this.world.colliders.len(); if (n !== this.count) { this.count = n; this.lone = new WeakMap() }
    const cast = (groups: number) => this.world.castShape(from, NO_TURN, dir, this.lens, 0, max, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups, undefined, undefined, this.hides_)?.time_of_impact ?? max; let far = cast(GROUPS.eyeQuery); if (this.doubts.length && this.mistaken()) far = cast(GROUPS.eyeQuery)
    return far > 0.02 ? far : cast(GROUPS.solidQuery) // whoever stands under a rib is seen as if it were not there
  }
  /** @internal The small thing that hides a place on somebody from an eye, if it does and is at least so far from there. */
  hides(eye: Vector3, at: Vector3, room: number, hero?: Entity): RAPIER.Collider | undefined {
    if (this.seenBy(hero, eye)) return; this.flush(); this.hero = hero; const d = _v.subVectors(at, eye), l = d.length(); if (l < room) return
    const hit = this.world.castRay(new RAPIER.Ray(eye, d.divideScalar(l)), l - room, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.eyeQuery, undefined, undefined, this.bars); return hit && this.lone.get(hit.collider) ? hit.collider : undefined
  }
  /** What one cannot look through, however slim it is: whatever is solid and drawn, posts, beams and sills too. Not people, nor what makes way by itself: trees, a roof that has opened. */
  private veils = (c: RAPIER.Collider) => { const e = this.owners.get(c.handle); return e ? e !== this.hero && e.parent !== this.hero && !e.actor && !e._soft && !(e as any).tree && e._ob.visible : !this.slim.has(c.handle) }
  /** @internal Is there anything like that between an eye and a place on whom it looks at? */
  veiled(eye: Vector3, at: Vector3, hero?: Entity): boolean {
    if (this.seenBy(hero, eye)) return false; this.flush(); this.hero = hero; const d = _v.subVectors(at, eye), l = d.length(); return l > 0.02 && !!this.world.castRay(new RAPIER.Ray(eye, d.divideScalar(l)), l - 0.01, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.sightQuery, undefined, undefined, this.veils)
  }
  /** @internal Is something that stops a camera within r of a place? */
  tight(at: Vector3, r: number, hero?: Entity): boolean {
    const k = this.seenBy(hero, at); if (k) return this.tight(k.place(at.clone()), r); this.flush(); this.hero = hero; this.lens.radius = r; let on = false; this.world.intersectionsWithShape(at, NO_TURN, this.lens, () => { on = true; return false }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery, undefined, undefined, this.blocks); return on
  }

  /** @internal Closest solid surface to a joint. Ignore scenery too
   * small to obstruct the body, and the item the hand is about to take. */
  surface(at: Vector3, out: Vector3, hero: Entity, ignore?: Entity) {
    this.flush(); this.hero = hero
    const hit = this.world.projectPoint(at, false, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery, undefined, ignore?.body?.rb, this.bars)
    if (!hit) return 0
    out.set(hit.point.x, hit.point.y, hit.point.z)
    return hit.isInside ? -1 : 1
  }

  // ---- questions ----
  private filter(o: RayOptions) {
    const list = o.ignore ? (Array.isArray(o.ignore) ? o.ignore : [o.ignore]) : []
    if (!list.length && !o.tag && o.solid !== false) return undefined
    return (c: RAPIER.Collider) => { const e = this.owners.get(c.handle); if (!e) return o.solid !== false && !(this.lasting && this.brief.has(c.handle)); if (list.includes(e)) return false; if (o.tag && !e.is(o.tag)) return o.solid !== false && e.body?.kind === 'static'; return true }
  }
  /** The first thing a line from a place in a direction meets. */
  ray(from: Place, dir: { x: number; y: number; z: number } | [number, number, number], o: RayOptions = {}): RayHit | undefined {
    if (Array.isArray(dir)) dir = { x: dir[0], y: dir[1], z: dir[2] }
    this.flush(); const p = toVec(from), len = Math.hypot(dir.x, dir.y, dir.z)
    if (!(len > 1e-9)) fail('g.ray() needs a direction with some length.', 'Pass a vector such as hero.forward, or b.pos.clone().sub(a.pos).')
    const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len }; if (o.through && this.gates?.all.length) return this.beyond(p, _w.set(d.x, d.y, d.z).clone(), o)
    const h = this.world.castRayAndGetNormal(new RAPIER.Ray(p, d), o.max ?? 200, true, undefined, o.glass ? GROUPS.handQuery : GROUPS.anyQuery, undefined, undefined, this.filter(o) as any), land = this.land?.wide && o.solid !== false ? this.land.cast!(p, d, h?.timeOfImpact ?? o.max ?? 200, _n) : -1
    if (land >= 0) return { dist: land, point: new Vector3(p.x + d.x * land, p.y + d.y * land, p.z + d.z * land), normal: _n.clone(), way: d }; if (!h) return
    return { dist: h.timeOfImpact, point: new Vector3(p.x + d.x * h.timeOfImpact, p.y + d.y * h.timeOfImpact, p.z + d.z * h.timeOfImpact), normal: new Vector3(h.normal.x, h.normal.y, h.normal.z), entity: this.owners.get(h.collider.handle), way: d }
  }
  /** A ray that goes on where an opening leads it. */
  private beyond(p: Vector3, d: Vector3, o: RayOptions, via: Gate[] = []): RayHit | undefined {
    const max = o.max ?? 200, x = via.length < 6 ? this.gates!.cross(p, d, max) : undefined, near = x?.d ?? max, gate = x?.gate, hit = this.ray(p, d, { ...o, through: false, max: near }); if (hit && (!gate || hit.dist < near - 0.04)) return via.length ? { ...hit, via } : hit
    if (!gate) return; via.push(gate); const far = this.beyond(gate.place(p.clone().addScaledVector(d, near + 1e-3)), gate.way(d.clone()), { ...o, max: max - near }, via); if (far) far.dist += near; return far
  }
  /** Like ray, but as thick as a ball. */
  sweep(from: Place, dir: { x: number; y: number; z: number }, radius: number, o: RayOptions = {}): RayHit | undefined {
    this.flush(); const p = toVec(from), len = Math.hypot(dir.x, dir.y, dir.z) || 1, d = { x: dir.x / len, y: dir.y / len, z: dir.z / len }
    const h = this.world.castShape(p, { x: 0, y: 0, z: 0, w: 1 }, d, new RAPIER.Ball(radius), 0, o.max ?? 200, true, undefined, o.glass ? GROUPS.handQuery : GROUPS.anyQuery, undefined, undefined, this.filter(o) as any), land = this.land?.wide && o.solid !== false ? this.land.cast!(_v.copy(p).setY(p.y - radius), d, h?.time_of_impact ?? o.max ?? 200, _n) : -1
    if (land >= 0) return { dist: land, point: new Vector3(p.x + d.x * land, p.y - radius + d.y * land, p.z + d.z * land), normal: _n.clone() }; if (!h) return
    const t = h.time_of_impact
    return { dist: t, point: new Vector3().copy(h.witness1 as any), normal: new Vector3().copy(h.normal1 as any), entity: this.owners.get(h.collider.handle) }
  }
  /** Is there nothing solid between two places? */
  clear(a: Place, b: Place, ignore: Entity[] = []) {
    const p = toVec(a), d = toVec(b).sub(p), len = d.length()
    return len < 1e-6 || !this.ray(p, d, { max: len - 0.05, ignore, tag: '\u0000none' })
  }
  /** @internal The same for what stands there at any time: on a land of kilometres trunks are solid only while somebody is near. */
  clearForGood(a: Place, b: Place) { this.lasting = true; try { return this.clear(a, b) } finally { this.lasting = false } } private lasting = false
  /** Does a place lie inside the shape of this thing? */
  within(e: Entity, at: Place): boolean {
    this.flush(); const p = toVec(at); let on = false
    this.world.intersectionsWithPoint(p, () => { on = true; return false }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.anyQuery, undefined, undefined, (c) => this.owners.get(c.handle) === e); return on
  }
  /** Height of the ground at x, z, looking down from fromY. */
  ground(x: number, z: number, fromY = this.land?.wide ? this.land.height(x, z) + 400 : 500, ignore?: Entity): { y: number; normal: Vector3; entity?: Entity } | undefined {
    const G = this.gates, gate = G?.all.length ? G.within(_w.set(x, fromY, z)) : undefined; if (gate) { const p = gate.place(_w), up = p.y - fromY, h = this.ground(p.x, p.z, p.y, ignore); if (h) { h.y -= up; gate.other.way(h.normal) } return h } this.flush()
    const h = this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }), 2000, true, undefined, GROUPS.solidQuery, undefined, undefined, (c) => { const e = this.owners.get(c.handle); return !e || (e !== ignore && e.body?.kind !== 'dynamic') })
    const land = this.land?.wide ? this.land.cast!(_v.set(x, fromY, z), DOWN, h?.timeOfImpact ?? 2000, _n) : -1; if (land >= 0) return { y: fromY - land, normal: _n.clone() }
    if (h) return { y: fromY - h.timeOfImpact, normal: new Vector3(h.normal.x, h.normal.y, h.normal.z), entity: this.owners.get(h.collider.handle) }
  }
  /** What bears somebody who stands on it: all but loose things and people. */ private bears = (c: RAPIER.Collider) => { const e = this.owners.get(c.handle); return e ? e.body?.kind !== 'dynamic' && !e.is('player') : !this.sheets.has(c.handle) }
  /** @internal Is there anything solid under a place, however deep, that floor() would find as well? */
  under(x: number, y: number, z: number): boolean { this.flush(); return !!this.world.castRay(new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 1000, false, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, undefined, this.bears) }
  /** The lowest surface at x, z where somebody could stand: the floor of a room rather than its roof, the top of a rock rather than its inside. A g.floor is there to be stood on, whatever lies below it: its top storey comes first. */
  floor(x: number, z: number, room = 1.2): number | undefined {
    this.flush(); const tops: number[] = [], bottoms: number[] = [], R = RAPIER, skip = this.bears
    const land = this.land?.wide ? this.land.height(x, z) : undefined, top = land === undefined ? 500 : land + 400; for (let y = top, i = 0; i < 24 && y > top - 1000; i++) { const h = this.world.castRayAndGetNormal(new R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 1000, false, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.solidQuery, undefined, undefined, skip); if (!h) break; const at = y - h.timeOfImpact; if (h.normal.y > 0.02 && typeof (this.owners.get(h.collider.handle) as { firm?: unknown } | undefined)?.firm === 'function') return at; (h.normal.y > 0.02 && !h.collider.containsPoint({ x, y: at + 0.003, z }) ? tops : bottoms).push(at); y = at - 0.004 } // leaving a thick thing at its underside is no floor
    if (land !== undefined && !tops.some((t) => Math.abs(t - land) < 0.01)) tops.push(land)
    // A surface counts when nothing hangs too low above it.
    const buried = (y: number) => { let on = false; this.world.intersectionsWithPoint({ x, y: y + 0.25, z }, () => { on = true; return false }, R.QueryFilterFlags.EXCLUDE_SENSORS, GROUPS.thickQuery, undefined, undefined, skip); return on }
    for (const t of [...tops].sort((a, b) => a - b)) if (!buried(t) && !tops.some((o) => o > t + 0.01 && o < t + room) && !bottoms.some((o) => o > t + 0.01 && o < t + room)) return t
    return tops.length ? Math.max(...tops) : undefined
  }
  /** Every entity whose body overlaps a ball. */
  overlap(at: Place, radius: number): Entity[] {
    this.flush(); const out = new Set<Entity>()
    this.world.intersectionsWithShape(toVec(at), { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(radius), (c) => { const e = this.owners.get(c.handle); if (e) out.add(e); return true })
    return [...out]
  }

  // ---- stepping ----
  /** @internal */
  step() {
    const w = this.world
    for (const b of this.bodies) {
      b._flush()
      if (b._push.length) { for (const [f, at] of b._push) { const i = { x: f.x / 60, y: f.y / 60, z: f.z / 60 }; at ? b.rb.applyImpulseAtPoint(i, at, true) : b.rb.applyImpulse(i, true) } b._push.length = 0 }
    }
    this.land?.dozes?.(); this.firm(true); const { gates } = this; if (gates?.all.length || gates?.busy) gates.loosen(); this.turn(); this.dirty = false; this.fresh.clear()
    for (const b of this.bodies) if (b.kind === 'dynamic' && !b.rb.isSleeping()) b._read()
    const met = (h1: number, h2: number, started: boolean) => {
      const a = this.owners.get(h1), b = this.owners.get(h2)
      if (!a && !b) return
      if (a && b) this._touch(a, b, started); else if (started) (a ?? b)!.emit('touch', undefined)
    }
    const later: [number, number, boolean][] = []; this.events.drainCollisionEvents((a, b, started) => { if (started || !this.over(a, b)) later.push([a, b, started]) })
    for (const m of [...this.early.splice(0), ...later]) met(...m)
    this.events.drainContactForceEvents((ev) => {
      const a = this.owners.get(ev.collider1()), b = this.owners.get(ev.collider2()), f = ev.totalForceMagnitude()
      for (const [x, y] of [[a, b], [b, a]] as const) if (x?.alive && x.body?.kind === 'dynamic') { const speed = f / 60 / Math.max(0.01, x.body.mass); if (speed > 1.5) { const i = { other: y, speed }; x._met?.(i); x.emit('impact', i) } }
    })
  }
  /** @internal */ _touch(a: Entity, b: Entity, started: boolean) {
    const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`, had = this.touching.has(key)
    if (started === had) return
    if (started) this.touching.set(key, [a, b]); else this.touching.delete(key)
    const ev = started ? 'touch' : 'untouch'
    if (a.alive && b.alive) { a.emit(ev, b); if (a.alive && b.alive) b.emit(ev, a) }
  }
  /** Is a touching b now? */
  isTouching(a: Entity, b: Entity) { return this.touching.has(a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`) }
  /** @internal */ _forget(e: Entity) { for (const [k, [a, b]] of this.touching) if (a === e || b === e) this.touching.delete(k) }
}
void _q; void _m; void _s

declare module '../game' {
  interface GameConfig {
    /** false leaves the physics library out: nothing is solid or falls, and the game starts sooner. The build does so by itself where it sees nothing with a body; true keeps it. */
    physics?: boolean
  }
  interface Game {
    physics: Physics
    /** What does a line meet first? Returns { point, normal, dist, entity } or undefined. */
    ray(from: Place, dir: { x: number; y: number; z: number } | [number, number, number], o?: RayOptions): RayHit | undefined
    /** True when nothing solid stands between two places, and no thick fog of g.mist. */
    canSee(a: Place, b: Place): boolean
    /** Height of the ground at x, z: where something would stand. Floors and bridges count, and the roof of what has no rooms; in a building it is the lowest floor. The land alone: world.height(x, z). */
    groundAt(x: number, z: number): number
  }
}
/**
 * A net of triangles or a hull costs the library a long look at all of its corners, for every collider anew: for a stone that lies there a hundred times, and for all that the scene before had as well. So whoever has the same
 * corners gets the same shape. What this scene and the last one have not asked for goes, and what was asked for longest ago where there are too many: some worlds have no end.
 */
const shapes = new Map<string, { raw: any; scene: number; size: number }>(), MOST = 1000, ROOM = 4e6; let scenes = 0, room = 0
function share() {
  for (const { prototype: K } of [RAPIER.TriMesh, RAPIER.ConvexPolyhedron] as any[]) { const { intoRaw } = K; K.intoRaw = function () {
    const key = `${this.type}|${this.flags}|${nameOf(this.vertices, this.indices ?? [])}`; let s = shapes.get(key); if (s?.raw.__wbg_ptr) shapes.delete(key); else { const raw = intoRaw.call(this); if (!raw) return raw; raw.free = () => {} /* the library would let go of it after every collider */; s = { raw, scene: 0, size: this.vertices.length + (this.indices?.length ?? 0) }; room += s.size }
    s.scene = scenes; shapes.set(key, s); if (shapes.size > MOST || room > ROOM) for (const [k, o] of shapes) { if (o === s || shapes.size <= MOST && room <= ROOM) break; drop(k, o) } return s.raw
  } }
}
/** The colliders that have it keep it for themselves. */
const drop = (key: string, { raw, size }: { raw: any; size: number }) => { shapes.delete(key); room -= size; delete raw.free; raw.free() }
const forget = () => { scenes++; for (const [k, s] of shapes) if (s.scene < scenes - 1) drop(k, s) }
/** The library, ready to use. The browser translates its functions when they are first called, and for that of a step it needs thirty milliseconds: so an empty world takes one ahead. */
let library: Promise<void> | undefined
const open = (g: Game) => library ??= (async () => { if (!SOLID) return; (globalThis as any).__gecoWasm = await g.assets.bytes('data', 'rapier'); await RAPIER.init(); share(); const w = new RAPIER.World({ x: 0, y: 0, z: 0 }), q = new RAPIER.EventQueue(true); w.step(q); q.free(); w.free() })()
export const physicsPlugin: Plugin = {
  name: 'physics',
  early(g) { open(g).catch(() => { /* install says it */ }) },
  async install(g) {
    await open(g)
    g.physics = new Physics(g)
    g.ray = (from, dir, o) => g.physics.ray(from, dir, o)
    g.canSee = (a, b) => { const lift = (p: Place) => { const v = toVec(p); if ((p as any).pos) v.y += (p as any).height ? (p as any).height * 0.85 : 1; return v }, from = lift(a), to = lift(b); return g.physics.clear(from, to) && g.mist.clear(from, to) > LEAST }
    g.groundAt = (x, z) => g._iced?.(x, z) ?? g.physics.floor(x, z) ?? g.terrainHeight?.(x, z) ?? 0
  },
  sceneReady(g) { g.physics.flush() },
  sceneEnd(g) { g.physics.reset() },
}
