import { PerspectiveCamera, Quaternion, Vector3, Euler, Matrix4 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { angleTo, clamp, damp, dampAngle, fxRng, noise2, toVec, wrapAngle, type Place } from '../core/math'

export type CameraMode = 'third' | 'first' | 'top' | 'iso' | 'side' | 'chase' | 'orbit' | 'group' | 'fixed' | 'free'
export interface CameraOptions {
  /** 'third' behind a character, 'first' through its eyes, 'top' and 'iso' from above, 'side' for side-scrollers, 'chase' behind a vehicle, 'orbit' circles slowly, 'group' keeps several things in view, 'fixed' stays put and watches, 'free' is moved by your code. */
  mode?: CameraMode
  /** Metres from what it follows. */
  distance?: number
  /** How far above the target's feet it aims. */
  height?: number
  /** Looks down by this much, in radians. */
  pitch?: number
  /** Direction it looks along, in radians. 0 looks along +Z. */
  yaw?: number
  /** Degrees, top to bottom. */
  fov?: number
  /** Moves the view sideways, as over-the-shoulder games do (metres, + is right). */
  shoulder?: number
  /** How quickly it catches up; 4 is lazy, 20 is tight. */
  lag?: number
  /** Limits for zooming with the wheel or a pinch: [nearest, farthest]. */
  zoom?: [number, number]
  /** Lets the player drag or push the edge to move the view (strategy games). */
  pan?: boolean
  /** Keeps the view inside [minX, minZ, maxX, maxZ]. */
  bounds?: [number, number, number, number]
  /** Radians per second for 'orbit'. */
  spin?: number
  /** Looks this far ahead of a moving target, in metres. */
  lead?: number
  /** Set false to let it pass through walls. */
  collide?: boolean
  /** Lets the player turn it. Default true for 'third' and 'first'. */
  turn?: boolean
  /** Lowest and highest the player can look, in radians: [down, up]. */
  pitchLimits?: [number, number]
}
const DEFAULTS: Record<CameraMode, Required<Pick<CameraOptions, 'distance' | 'height' | 'pitch' | 'fov' | 'lag' | 'turn' | 'lead' | 'collide'>>> = {
  third: { distance: 5.2, height: 1.5, pitch: 0.28, fov: 58, lag: 14, turn: true, lead: 0, collide: true },
  first: { distance: 0, height: 1.62, pitch: 0, fov: 74, lag: 60, turn: true, lead: 0, collide: false },
  top: { distance: 20, height: 0.5, pitch: 1.15, fov: 42, lag: 7, turn: false, lead: 1.5, collide: false },
  iso: { distance: 34, height: 0.5, pitch: 0.7, fov: 24, lag: 7, turn: false, lead: 1, collide: false },
  side: { distance: 15, height: 1.8, pitch: 0.12, fov: 40, lag: 7, turn: false, lead: 2, collide: false },
  chase: { distance: 6.2, height: 1.3, pitch: 0.24, fov: 64, lag: 10, turn: false, lead: 0, collide: true },
  orbit: { distance: 12, height: 1, pitch: 0.35, fov: 45, lag: 6, turn: false, lead: 0, collide: false },
  group: { distance: 12, height: 0.5, pitch: 0.75, fov: 42, lag: 4, turn: false, lead: 0, collide: false },
  fixed: { distance: 0, height: 1, pitch: 0, fov: 50, lag: 8, turn: false, lead: 0, collide: false },
  free: { distance: 0, height: 0, pitch: 0, fov: 55, lag: 100, turn: false, lead: 0, collide: false },
}
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _q = new Quaternion(), _e = new Euler(), _m = new Matrix4(), UP = new Vector3(0, 1, 0)

/** A camera that knows how to follow, frame, shake and cut. */
export class CameraRig {
  /** The three.js camera. In mode 'free' it is all yours. */
  readonly three = new PerspectiveCamera(58, 16 / 9, 0.1, 1200)
  mode: CameraMode = 'free'
  target?: Entity | Entity[] | Vector3
  o: CameraOptions = {}
  yaw = 0; pitch = 0.3
  distance = 5
  /** Distance of what it looks at, for focus effects. */
  focus = 10
  /** Entity the view keeps in frame together with the target, as in lock-on. */
  locked?: Entity
  /** Radians the view leans to one side. */
  roll = 0
  private aim = new Vector3(); private seat = new Vector3(); private fresh = true; private near = 1; private dolly = 1
  private trauma = 0; private kickV = new Vector3(); private kickP = 0; private punchFov = 0; private t = 0; private idle = 0; private bob = 0; private lead = new Vector3()
  private film?: { start: number; dur: number; a: Vector3; b: Vector3; la: Place; lb: Place }
  /** Is a cutscene shot running? */
  get inShot() { return !!this.film }
  constructor(readonly g: Game) { this.three.position.set(0, 6, -12); this.three.lookAt(0, 0, 0) }

  /** Follows an entity (or several, or a place) in one of the camera modes. */
  follow(target: Entity | Entity[] | Place, o: CameraOptions | CameraMode = {}) {
    const opt = check(typeof o === 'string' ? { mode: o } : o, 'CameraOptions', 'g.camera.follow')
    if (!target) fail('g.camera.follow() was given nothing to follow.', 'Pass an entity, a list of entities or a place: g.camera.follow(hero, "third").')
    const mode = opt.mode ?? (Array.isArray(target) && target[0] instanceof Entity ? 'group' : 'third')
    if (!DEFAULTS[mode]) fail(`g.camera.follow(): there is no mode "${mode}".`, suggest(mode, Object.keys(DEFAULTS)))
    const same = this.mode === mode && this.target === target
    this.mode = mode; this.o = opt; this.target = target instanceof Entity || (Array.isArray(target) && target[0] instanceof Entity) ? target as any : toVec(target as Place, new Vector3(), (x, z) => this.g.groundAt(x, z))
    this.distance = opt.distance ?? DEFAULTS[mode].distance; this.dolly = 1
    if (!same) { this.pitch = opt.pitch ?? DEFAULTS[mode].pitch; this.yaw = opt.yaw ?? (mode === 'iso' ? Math.PI * 0.75 : mode === 'side' ? Math.PI : target instanceof Entity && (mode === 'third' || mode === 'first' || mode === 'chase') ? target.yaw : 0); this.fresh = true }
    return this
  }
  /** Stands somewhere and looks at something. It stays there until you follow or look again. */
  look(from: Place, at: Place, fov = 50) {
    this.mode = 'free'; this.target = undefined; this.film = undefined; const gr = (x: number, z: number) => this.g.groundAt(x, z)
    this.three.position.copy(toVec(from, _a, gr, 'camera from')); this.aim.copy(toVec(at, _b, gr, 'camera at')); this.three.lookAt(this.aim); this.three.fov = fov; this.focus = _a.distanceTo(_b); this.syncAngles(); return this
  }
  /** A moving shot for cutscenes: glides from one view to another. Await it; the old camera comes back after. */
  shot(from: Place, to: Place, lookFrom: Place, lookTo: Place = lookFrom, seconds = 3): Promise<void> {
    const f = this.film = { start: this.g.time, dur: Math.max(0.01, seconds), a: toVec(from, new Vector3(), (x, z) => this.g.groundAt(x, z)), b: toVec(to, new Vector3(), (x, z) => this.g.groundAt(x, z)), la: lookFrom, lb: lookTo }
    return this.g.wait(seconds).then(() => { // The next shot may follow at once; if none does, the old camera comes back.
      this.g.after(0.05, () => { if (this.film === f) { this.film = undefined; this.fresh = true } }) })
  }
  /** Shakes the view: 0.2 a step, 0.5 a hit, 1 an explosion. */
  shake(amount = 0.5) { this.trauma = Math.min(1.2, this.trauma + amount * (this.g.save.$shake ?? 1)) }
  /** Knocks the view up by some radians, as recoil does. It settles by itself. */
  kick(up = 0.02, side = 0) { this.kickP += up; this.yaw += side }
  /** Widens the view for a moment. */
  punch(degrees = 6) { this.punchFov = Math.max(this.punchFov, degrees) }
  /** Jumps to the right place at once, without gliding. */
  cut() { this.fresh = true; this.g.render.pipeline.cut() }
  /** Keeps another entity in view with the target. Pass nothing to let go. */
  lock(e?: Entity) { this.locked = e }
  /** Turns the view by the player's look input (radians). Called by the input system. */
  turn(dx: number, dy: number) {
    if (this.o.turn ?? DEFAULTS[this.mode].turn) {
      this.yaw = wrapAngle(this.yaw - dx); const lim = this.o.pitchLimits ?? (this.mode === 'first' ? [-1.45, 1.45] : [-0.55, 1.3])
      this.pitch = clamp(this.pitch + dy, lim[0], lim[1]); if (dx || dy) this.idle = 0
    }
  }
  /** Slides a view that looks at a place (not at an entity) across the ground, in metres. The input system does this when pan is on. */
  pan(dx: number, dz: number) {
    const t = this.target, b = this.o.bounds; if (!(t instanceof Vector3)) return
    const x = b ? clamp(t.x + dx, b[0], b[2]) : t.x + dx, z = b ? clamp(t.z + dz, b[1], b[3]) : t.z + dz
    this.aim.x += x - t.x; this.aim.z += z - t.z; t.x = x; t.z = z
  }
  /** Zooms by a factor, within the zoom limits. */
  zoom(by: number) { const z = this.o.zoom; if (z) this.distance = clamp(this.distance * by, z[0], z[1]) }
  /** Flat direction the camera looks along. */
  get forward() { return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }
  private syncAngles() { this.three.getWorldDirection(_c); this.yaw = Math.atan2(_c.x, _c.z); this.pitch = -Math.asin(clamp(_c.y, -1, 1)) }

  /** @internal */
  update(dt: number) {
    const cam = this.three, D = DEFAULTS[this.mode], o = this.o, lag = o.lag ?? D.lag
    this.t += dt; this.idle += dt
    let fov = o.fov ?? D.fov
    if (this.film) {
      const f = this.film, k0 = clamp((this.g.time + this.g.alpha / 60 - f.start) / f.dur), k = k0 * k0 * (3 - 2 * k0), look = (p: Place, v: Vector3) => { toVec((p as any)._ob ? (p as any)._ob.position : p, v, (x, z) => this.g.groundAt(x, z)); if ((p as any).height) v.y += (p as any).height * 0.7; return v }
      cam.position.lerpVectors(f.a, f.b, k); this.aim.lerpVectors(look(f.la, _a), look(f.lb, _b), k); cam.lookAt(this.aim); this.focus = cam.position.distanceTo(this.aim)
      this.finish(dt, 42); return
    }
    if (this.mode === 'free') { this.finish(dt, cam.fov); return }
    const T = this.target; let speed = 0
    const at = _a
    if (T instanceof Entity) { at.copy(T.parent ? T._ob.getWorldPosition(_c) : T._ob.position); speed = Math.hypot(T.vel.x, T.vel.z) }
    else if (Array.isArray(T)) {
      const alive = T.filter((e) => e.alive); const list = alive.length ? alive : T; const lo = _b.set(Infinity, Infinity, Infinity), hi = _c.set(-Infinity, -Infinity, -Infinity)
      for (const e of list) { lo.min(e._ob.position); hi.max(e._ob.position) }
      at.copy(lo).add(hi).multiplyScalar(0.5); const span = Math.max(hi.x - lo.x, (hi.z - lo.z) * 1.4, (hi.y - lo.y) * 1.6)
      const want = clamp((span * 0.62 + 5) / Math.tan(fov * Math.PI / 360) / Math.min(1.35, Math.max(0.5, cam.aspect)), o.zoom?.[0] ?? this.distance, o.zoom?.[1] ?? 80); this.near = this.fresh ? want : damp(this.near, want, 2.5, dt)
    } else if (T) at.copy(T)
    // The point it aims at: eased, with height eased more, so steps and hops do not jolt the picture.
    const h = o.height ?? ((T as any)?.eye && this.mode !== 'top' && this.mode !== 'iso' && this.mode !== 'group' ? (T as any).eye * (this.mode === 'first' ? 1 : 0.92) : D.height)
    const leadLen = o.lead ?? D.lead
    if (leadLen && T instanceof Entity) { const k = Math.min(1, speed / 5); this.lead.lerp(_b.copy(T.vel).setY(0).normalize().multiplyScalar(leadLen * k), 1 - Math.exp(-2.5 * dt)); at.add(this.lead) }
    at.y += h
    if (this.fresh) this.aim.copy(at)
    else { const k = 1 - Math.exp(-lag * dt); this.aim.x += (at.x - this.aim.x) * k; this.aim.z += (at.z - this.aim.z) * k; this.aim.y = damp(this.aim.y, at.y, this.mode === 'first' ? 30 : Math.abs(at.y - this.aim.y) > 1.5 ? 14 : 8, dt) }
    if (o.bounds) { this.aim.x = clamp(this.aim.x, o.bounds[0], o.bounds[2]); this.aim.z = clamp(this.aim.z, o.bounds[1], o.bounds[3]) }

    if (this.mode === 'first') {
      const e = T as Entity; cam.position.copy(this.aim); this.focus = 12
      if (e instanceof Entity) { const ground = (e as any).grounded ? 1 : 0; this.bob += dt * (4 + speed * 1.55) * ground; const a = Math.min(1, speed / 5) * ground; cam.position.y += Math.sin(this.bob * 2) * 0.028 * a; cam.position.x += Math.cos(this.bob) * 0.02 * a * Math.cos(this.yaw); cam.position.z -= Math.cos(this.bob) * 0.02 * a * Math.sin(this.yaw) }
      cam.quaternion.setFromEuler(_e.set(-(this.pitch - this.kickP), this.yaw + Math.PI, 0, 'YXZ')); this.finish(dt, fov); this.fresh = false; return
    }
    if (this.mode === 'fixed') { cam.lookAt(this.aim); this.focus = cam.position.distanceTo(this.aim); this.finish(dt, fov); this.fresh = false; return }
    if (this.mode === 'orbit') this.yaw += (o.spin ?? 0.12) * dt
    if (this.mode === 'chase' && T instanceof Entity) {
      const back = (T as any).lookBack ? Math.PI : 0, v = _b.copy(T.vel).setY(0), along = v.length() > 3 ? Math.atan2(v.x, v.z) : T.yaw, want = T.yaw + angleTo(T.yaw, along) * 0.35 + back
      this.yaw = this.fresh || back ? want : dampAngle(this.yaw, want, 5.5, dt); fov += Math.min(16, speed * 0.42)
    }
    if (this.mode === 'third' && T instanceof Entity) {
      if (this.locked?.alive) { const d = _b.copy(this.locked._ob.position).sub(at); this.yaw = dampAngle(this.yaw, Math.atan2(d.x, d.z), 6, dt); this.pitch = damp(this.pitch, clamp(0.3 - d.y * 0.05, 0.05, 0.7), 3, dt) }
      else if (this.idle > 1.2 && speed > 1.5 && o.turn !== false) { const go = Math.atan2(T.vel.x, T.vel.z), off = angleTo(this.yaw, go); if (Math.abs(off) < 2.4) this.yaw += off * (1 - Math.exp(-0.9 * dt * Math.min(1, this.idle - 1.2))) }
    }
    const dir = _b.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch))
    let dist = this.mode === 'group' ? this.near : this.distance * (this.mode === 'chase' ? 1 + Math.min(0.25, speed * 0.006) : 1)
    if (this.locked?.alive && this.mode === 'third') dist *= 1.2
    const side = o.shoulder ?? 0; if (side) this.seat.set(-Math.cos(this.yaw) * side, 0, Math.sin(this.yaw) * side).add(this.aim); else this.seat.copy(this.aim)
    if (o.collide ?? D.collide) {
      const hit = this.g.physics.sweep(this.seat, dir, 0.22, { max: dist, ignore: T instanceof Entity ? [T] : [], tag: '\u0000none' }), want = hit ? Math.max(0.55, hit.dist - 0.05) / dist : 1
      this.dolly = want < this.dolly ? want : damp(this.dolly, want, 4, dt); dist *= this.dolly
    }
    cam.position.copy(this.seat).addScaledVector(dir, dist)
    // Too close to a wall behind it: look past the character instead of into its head.
    const body = (T as any)?.model; if (body && this.mode !== 'group') body.visible = dist > ((T as any).radius ?? 0.4) + 0.45
    const floor = this.g.terrainHeight?.(cam.position.x, cam.position.z); if (floor !== undefined && cam.position.y < floor + 0.35) cam.position.y = floor + 0.35
    cam.lookAt(this.seat); if (this.kickP) cam.rotateX(this.kickP)
    this.focus = dist; this.finish(dt, fov); this.fresh = false
  }
  /** Shake, lean and field of view, shared by every mode. */
  private finish(dt: number, fov: number) {
    const cam = this.three
    if (this.trauma > 0) { const k = this.trauma * this.trauma, t = this.t * 22; _e.set(noise2(t, 1.3) * 0.07 * k, noise2(t, 7.7) * 0.07 * k, noise2(t, 13.1) * 0.09 * k); cam.quaternion.multiply(_q.setFromEuler(_e)); cam.position.add(_c.set(noise2(t, 21) * 0.25 * k, noise2(t, 29) * 0.25 * k, 0).applyQuaternion(cam.quaternion)); this.trauma = Math.max(0, this.trauma - dt * 1.5) }
    if (this.roll) cam.rotateZ(this.roll)
    this.kickP = damp(this.kickP, 0, 9, dt); this.punchFov = damp(this.punchFov, 0, 5, dt)
    // Portrait screens see too little to the sides, so they get a taller view.
    const tall = this.mode === 'free' ? 1 : cam.aspect < 1 && this.mode !== 'first' ? Math.min(1.45, 1 + (1 - cam.aspect) * 0.75) : cam.aspect < 1 ? 1.12 : 1
    const want = Math.min(105, (fov + this.punchFov) * tall); if (Math.abs(cam.fov - want) > 0.01) cam.fov = this.fresh ? want : damp(cam.fov, want, 10, dt)
  }
}
void fxRng; void _m; void UP
