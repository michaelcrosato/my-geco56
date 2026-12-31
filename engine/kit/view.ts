// What one sees of oneself in first person: the arms, what they hold, and how all of it moves. For looks only, nothing here touches the rules.
import { CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import type { Character } from '../char/character'
import type { Cue } from '../char/motion/cue'
import { gripDrawn, wayDrawn } from '../char/motion/limbs'
import type { CameraRig } from '../render/camera'
import { clamp, fxRng, noise2, wrapAngle } from '../core/math'
import { Arm, dress, drawn, keepLit, POSE, trisOf, turned, type SleeveOptions, type Fingers, type Hold } from './arms'
import type { Trail } from '../fx/ribbons'

/** A weight on a spring: it lags, swings through and comes to rest. */
class Spring { x = 0; v = 0; constructor(readonly f: number, readonly d = 0.6) {} step(dt: number, to = 0) { const w = this.f * 6.283; for (let left = dt; left > 1e-5; left -= 0.008) { const h = Math.min(0.008, left); this.v += (w * w * (to - this.x) - 2 * this.d * w * this.v) * h; this.x += this.v * h } return this.x } }
const ease = (a: number, b: number, t: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
/** Up between a and b, down between c and d. */
const hump = (a: number, b: number, c: number, d: number, t: number) => ease(a, b, t) - ease(c, d, t)
const _v = new Vector3(), _w = new Vector3(), _x = new Vector3(), _y = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1), ONE = new Vector3(1, 1, 1), MIRROR = new Matrix4().makeScale(-1, 1, 1)
export type Way = 'gun' | 'long' | 'tube' | 'blade' | 'tool'
/** How often the cloth of a bandage goes round. */ const ROUNDS = 4
/** What a bandage is made of; and a piece of it, for g.prepare(). */
const strip = () => new MeshStandardMaterial({ color: '#cfc5ae', roughness: 1, side: DoubleSide })
export const bandage = () => new Mesh(new CylinderGeometry(0.02, 0.02, 0.05, 16), strip())
/** What is held, as the view needs to know it. */
export interface Held { object: Object3D; way: Way; /** Heights of the line of sight and the front of the barrel. */ sight: number; muzzle: Vector3; kind: string; tip?: number }
/** Where the hands are at rest: low, to the side and nearly at arm's length, so that they leave the picture to the place. */
const HIP: Record<Way, [number, number, number]> = { gun: [-0.14, -0.2, 0.54], long: [-0.135, -0.225, 0.34], tube: [-0.18, -0.16, 0.4], blade: [-0.215, -0.28, 0.54], tool: [-0.215, -0.28, 0.54] }
/** All of it is drawn this much smaller and nearer to the eye, which looks the same but never reaches into walls and furniture. */
export const NEAR = 0.45
/** Metres from the eye to the end of the longest barrel, as small as that. */
export const REACH = 0.55
/** Seen from the side of the thing: does a line meet it, and how far away? */
function meets(t: Float32Array, o: Vector3, d: Vector3) { let best = Infinity; const e1 = new Vector3(), e2 = new Vector3(), p = new Vector3(), s = new Vector3(), a = new Vector3(); for (let i = 0; i < t.length; i += 9) { a.fromArray(t, i); e1.fromArray(t, i + 3).sub(a); e2.fromArray(t, i + 6).sub(a); p.crossVectors(d, e2); const k = e1.dot(p); if (Math.abs(k) < 1e-12) continue; s.copy(o).sub(a); const u = s.dot(p) / k; if (u < 0 || u > 1) continue; s.cross(e1); const v = d.dot(s) / k; if (v < 0 || u + v > 1) continue; const q = e2.dot(s) / k; if (q > 0 && q < best) best = q } return best }

const TAU = Math.PI * 2
/** What a hand does before his eyes. push: flat against something; open: round a handle, which it turns; press: with one finger; give: something on the palm. */
export type Gesture = 'push' | 'take' | 'climb' | 'open' | 'press' | 'give' | 'point' | 'wave' | 'five' | 'shake' | 'bind'
type Way3 = [number, number, number]
/** Seconds; the shares of them at which the hand is there, soon, for what is used answers at once, and at which it leaves; where the palm of the right hand looks and the thumb points (x to his left, y up, z ahead); the fingers; and where the hand is if it does not go to a thing. */
const GESTURES: Record<Gesture, { seconds: number; there: number; till: number; palm: Way3; thumb: Way3; fingers: Fingers; at?: Way3 }> = {
  push: { seconds: 0.75, there: 0.18, till: 0.55, palm: [0, -0.1, 1], thumb: [1, 0.3, 0.1], fingers: POSE.open }, take: { seconds: 0.95, there: 0.2, till: 0.5, palm: [0.5, -0.7, 0.2], thumb: [0.8, 0.5, 0.1], fingers: POSE.pinch }, climb: { seconds: 0.75, there: 0.38, till: 0.55, palm: [0, -0.1, 1], thumb: [1, 0.3, 0.1], fingers: POSE.fist },
  open: { seconds: 0.95, there: 0.15, till: 0.72, palm: [0.35, -0.25, 0.9], thumb: [0.1, 1, 0], fingers: POSE.clasp }, press: { seconds: 0.6, there: 0.22, till: 0.65, palm: [0.25, -1, 0], thumb: [1, 0.25, 0], fingers: POSE.point }, give: { seconds: 1.1, there: 0.34, till: 0.68, palm: [0.1, 1, -0.1], thumb: [-1, 0.1, 0], fingers: POSE.open },
  point: { seconds: 1.1, there: 0.24, till: 0.76, palm: [0.7, -0.75, 0.3], thumb: [0.7, 0.7, -0.1], fingers: POSE.point, at: [0.13, -0.1, 0.5] }, wave: { seconds: 1.5, there: 0.18, till: 0.84, palm: [0, 0, 1], thumb: [1, 0.1, 0], fingers: POSE.open, at: [0.2, -0.04, 0.44] }, five: { seconds: 0.7, there: 0.42, till: 0.52, palm: [0, 0.1, 1], thumb: [1, 0.2, 0.1], fingers: POSE.open, at: [0.07, 0.0, 0.52] },
  /** One hand winds a bandage round the other arm: see bind(). */
  bind: { seconds: 1.9, there: 0.17, till: 0.86, palm: [0, -1, 0], thumb: [1, 0, 0], fingers: POSE.pinch },
  shake: { seconds: 1.4, there: 0.2, till: 0.8, palm: [1, 0, 0], thumb: [0, 1, 0.1], fingers: POSE.clasp, at: [0.05, -0.17, 0.48] },
}

/** Is a hand of his on somebody else, or held out to him? */
export const touches = (q: Cue) => !!q.mate || q.body.name === 'wakes' || q.body.name === 'reaches_down'
export class FirstPerson {
  /** Whether it is on the screen. */ on = false
  /** Moves with the eye; +Z ahead, +X left. */ readonly root = new Object3D()
  /** Moves with the hands. */ readonly rig = new Group()
  held?: Held; right?: Arm; left?: Arm; lamp?: Object3D; private hold: { right?: Hold; left?: Hold; lamp?: Hold } = {}; private look?: SleeveOptions; private toy = false
  private yaw = 0; private pitch = 0; private walk = 0; private pace = 0; private raise = 1; private rush = 0; private wall = 0; private low = 0; private air = 0; private fell = 0; private was = true; private lampUp = 0
  private sx = new Spring(2.6, 0.55); private sy = new Spring(2.6, 0.55); private roll = new Spring(2.2, 0.5); private drop = new Spring(2.1, 0.42); private back = new Spring(5.2, 0.5); private up = new Spring(3.6, 0.42); private side = new Spring(4, 0.45); private slide = 0; private pump = 9
  private swing = { t: 9, dir: 1, stop: 0 }; private look_ = 9; private pours = 0; private tilt = 0; private reaching?: { t: number; at: Vector3; seconds: number; way: Gesture; thing?: Object3D }; private cloth?: { bands: Mesh[]; roll: Mesh; arm: Arm }; private spare?: Object3D; private homes = new Map<Object3D, Vector3>(); private trail?: Trail; private leftPos = new Vector3(); private leftQuat = new Quaternion(); private fresh = true
  constructor(readonly g: Game, readonly who: Character) { this.root.add(this.rig); this.root.name = 'first person'; this.root.scale.setScalar(NEAR) }
  /** Dresses the arms. */
  wear(o?: SleeveOptions) { const g = this.g; if (this.right && (!o || o === this.look)) return; if (o) this.look = o; this.toy = drawn(g); const d = dress(this.who, this.look); this.right?.dispose(); this.left?.dispose(); this.right = new Arm(g, false, d, this.toy); this.left = new Arm(g, true, d, this.toy); for (const a of [this.right, this.left]) { keepLit(a.root, this.toy ? 0.22 : 0.05); this.root.add(a.root) } void g.prepare(() => [this.right!.root, this.left!.root]) /* the hand that reaches out for the first time is there at once */ }
  /** Takes something in the hands, or nothing. */
  take(held?: Held, arms?: SleeveOptions) {
    if (!this.g.assets.has('model', 'first_person_hands')) { this.rig.clear(); this.held = held; if (held) this.rig.add(held.object); return }
    this.wear(arms); this.rig.clear(); this.homes.clear(); this.spare = undefined; this.held = held; this.raise = 1; this.swing.t = this.look_ = 9; this.fresh = true; this.hold.right = this.hold.left = undefined; this.trail?.stop(); this.trail = undefined
    if (held) { this.own(held.object, this.toy ? 0.22 : 0.05); this.rig.add(held.object); held.object.position.set(0, 0, 0); held.object.quaternion.identity(); this.root.updateMatrixWorld(true); const inv = _m.copy(this.rig.matrixWorld).invert().clone(), tris = trisOf(held.object, inv); this.grip(held, tris); held.object.traverse((n) => { if (n.name === 'slide' || n.name === 'pump' || n.name === 'mag') this.homes.set(n, n.position.clone()) }) }
    if (this.lamp) this.shine(this.lamp)
  }
  /** Puts a torch into the left hand. */
  shine(lamp?: Object3D) {
    if (this.lamp && this.lamp !== lamp) this.lamp.removeFromParent(); this.lamp = lamp; if (!lamp || !this.g.assets.has('model', 'first_person_hands')) return; this.wear(); this.own(lamp, 0.04); this.root.add(lamp); lamp.position.set(0, 0, 0); lamp.quaternion.identity(); lamp.updateMatrixWorld(true)
    const tris = trisOf(lamp, _m.copy(lamp.matrixWorld).invert().clone()), quat = turned([0.42, -0.91, 0], [0.52, 0.24, 0.82]), pos = new Vector3(0.007, -0.0155, -0.004) /* from below, the palm turned up: so the wrist stays straight while the beam goes ahead */; this.hold.lamp = { pos, quat, fingers: this.left!.close(this.seen(tris, pos, quat, true)) }
  }
  /** Even light on hands and what they hold, on top of what is always there. */
  lighten(x: number) { this.root.traverse((n) => { const p = (n as any).paint; if (p?.least !== undefined) p.fill = p.least + x }) }
  private own(o: Object3D, fill: number) { keepLit(o, fill); o.traverse((n) => { n.castShadow = false; n.receiveShadow = true; n.renderOrder = 5; n.frustumCulled = false }) }
  /** Triangles as the palm sees them. */
  private seen(t: Float32Array, pos: Vector3, quat: Quaternion, left: boolean) { _n.compose(pos, quat, ONE).invert(); if (left) _n.premultiply(MIRROR); const o = new Float32Array(t.length); for (let i = 0; i < t.length; i += 3) _v.fromArray(t, i).applyMatrix4(_n).toArray(o, i); return o }
  private grip(h: Held, tris: Float32Array) {
    const R = this.right!, L = this.left!, far = new Vector3(), side = new Vector3(1, 0, 0)
    if (h.way === 'blade' || h.way === 'tool') { const quat = turned([1, 0, 0.12], [0, 1, 0.12]), d = meets(tris, far.set(-0.3, 0, 0), side), pos = new Vector3(isFinite(d) ? d - 0.3 : -0.015, 0, -0.004); this.hold.right = { pos, quat, fingers: R.close(this.seen(tris, pos, quat, false)) }; return }
    // The trigger hand. The web between thumb and finger sits high on the back of the grip.
    { const y = -0.046, z = -0.012; let d = meets(tris, far.set(-0.3, y, z), side); if (!isFinite(d)) d = meets(tris, far.set(-0.3, y + 0.02, z), side); const pos = new Vector3((isFinite(d) ? d - 0.3 : -0.016) - 0.0015, y, z - 0.004), quat = turned([1, 0, 0.16], [0, 0.955, 0.3]); _n.compose(pos, quat, ONE).invert(); const at = new Vector3(-0.004, -0.012, 0.04).applyMatrix4(_n), t = this.seen(tris, pos, quat, false); this.hold.right = { pos, quat, fingers: R.close(t, { trigger: at }) } }
    if (h.way === 'gun') { // the other hand wraps the first
      R.place(this.hold.right.pos, this.hold.right.quat, _w.set(-0.12, -0.2, -0.25)); R.bend(this.hold.right.fingers); const palm = _n.compose(this.hold.right.pos, this.hold.right.quat, ONE), other = R.shape(); for (let i = 0; i < other.length; i += 3) _v.fromArray(other, i).applyMatrix4(palm).toArray(other, i); const all = new Float32Array(tris.length + other.length); all.set(tris); all.set(other, tris.length)
      const quat = turned([1, 0.05, 0.3], [0, 0.92, 0.42]), pos = new Vector3(0.026, -0.058, 0.002); this.hold.left = { pos, quat, fingers: L.close(this.seen(all, pos, quat, true), { along: true }) }
    } else { // under the fore-end, where the barrel's wood or rail is lowest without a magazine in the way
      const z = clamp(h.muzzle.z * 0.42, 0.17, 0.27), up = new Vector3(0, 1, 0); let y = Infinity, at = z; for (const k of [0, 0.03, -0.03, 0.06]) { const d = meets(tris, far.set(0, -0.4, z + k), up); if (isFinite(d) && d - 0.4 > -0.05) { y = d - 0.4; at = z + k; break } } if (!isFinite(y)) y = 0
      const quat = turned([0.3, -1, 0], [0.42, 0.1, 0.9]), pos = new Vector3(0.012, y - 0.002, at - 0.01); this.hold.left = { pos, quat, fingers: L.close(this.seen(tris, pos, quat, true)) }
    }
  }
  /**
   * Right before the picture, when the eye has its place: however long the last picture took, and on whichever side of an opening he sees from, the hands are with it. And right before an opening there is no room for them: then all of it
   * is smaller still and nearer, which looks the same, and nothing of them reaches into the other place.
   */
  fits({ three: eye, free }: CameraRig) { const { root } = this; root.position.setFromMatrixPosition(eye.matrixWorld); root.quaternion.copy(eye.quaternion).multiply(_q.setFromAxisAngle(UP, Math.PI)); root.scale.setScalar(NEAR * clamp((free - 0.004) / REACH, 0.01, 1)) }
  /** A shot was fired. */
  fire(recoil: number, aim: number) { const k = Math.min(2.6, 0.55 + recoil * 0.5) * (1 - aim * 0.35), r = () => fxRng.next() - 0.5; this.back.v -= 1.5 * k; this.up.v += 3.1 * k; this.side.v += r() * 2.2 * k; this.roll.v += r() * 1.6 * k; this.slide = 1; this.pump = 0; this.look_ = 9 }
  strike() { this.swing.t = 0; this.swing.dir *= -1; this.swing.stop = 0; this.look_ = 9; const h = this.held; if (h?.tip && this.g.trail) { const at = new Vector3(); this.trail?.stop(); this.trail = this.g.trail(() => at.set(0, h.tip! * 0.92, 0).applyMatrix4(h.object.matrixWorld), { width: 0.05 * NEAR, seconds: 0.09, color: this.toy ? '#ffffff' : '#8d99a6', power: this.toy ? 1.6 : 0.5 }) } }
  /** What it struck holds it for a moment. */
  stick() { this.swing.stop = 0.085; this.back.v -= 0.9; this.side.v += this.swing.dir * 1.4 }
  /** Tips over what is in the hand for so many seconds, as one pours: a can, a bag of seeds. */
  pour(seconds: number) { this.pours = seconds }
  /** Where a point of what is in the hand is seen, at its true size: what comes out of it begins there. */
  outOf(at: Vector3, out: Vector3) { const { held, root } = this; if (!held) return out.copy(root.position); return (held.object.children[0] ?? held.object).localToWorld(out.copy(at)).sub(root.position).divideScalar(root.scale.x).add(root.position) }
  /** Turns the thing in the hand to look at it. */
  inspect() { if (this.look_ > 2.4) this.look_ = 0 }
  /** Stretches a hand out to something, or shows somebody something with it. */
  reach(at: Vector3, way: Gesture = 'take', thing?: Object3D) { this.reaching?.thing?.removeFromParent(); this.reaching = { t: 0, at: at.clone(), seconds: GESTURES[way].seconds, way, thing }; if (thing) { thing.visible = false; this.root.add(thing) } }
  /** The hand that was about to reach out stays where it is. */
  rest() { this.reaching?.thing?.removeFromParent(); this.reaching = undefined }
  get busy() { return !!this.reaching }
  /** Of either hand, the right one first: how far it is out there, and where, as seen from the eye. */ private readonly met = [-1, 1].map((s) => ({ s, w: 0, pos: new Vector3(), quat: new Quaternion(), fingers: POSE.open }))
  /** In a move that takes two his hand is seen where the rules have it, on the hand or the knee of the other one, and not where it only looks as if. */
  private meets(i: number, dt: number) {
    const M = this.met[i], c = this.who, q = c.cues.now, h = touches(q) ? q.holds[i ? 'handL' : 'handR'] : null; let k = 0
    if (h) {
      const g = h.grip, eye = this.root.position, at = gripDrawn(g, _v), out = wayDrawn(g, g.out, _w).normalize(), away = out.x * (at.x - eye.x) + out.y * (at.y - eye.y) + out.z * (at.z - eye.z); _p.copy(this.root.quaternion).invert(); const elbow = _y.set(0.44 * M.s, -0.5, 0.12) /* below the picture, wherever he looks */
      const pos = at.sub(eye).applyQuaternion(_p); pos.multiplyScalar(Math.min(1, 0.58 / pos.length())) /* no further off than his arm goes: over there it looks the same */; if (pos.z > 0.16 && away < 0.12 /* else it lies on his back, behind him */) {
        const palm = out.negate().applyQuaternion(_p), long = (g.along ? wayDrawn(g, g.along, _x).applyQuaternion(_p) : _x.subVectors(pos, elbow)).normalize(), thumb = _y.crossVectors(long, palm).multiplyScalar(-M.s)
        k = clamp((q.tick - h.from + this.g.alpha) / 60 / Math.max(0.05, h.way)); M.pos.copy(pos); M.quat.copy(turned([palm.x * -M.s, palm.y * -M.s, palm.z * -M.s], [thumb.x, thumb.y, thumb.z])); M.fingers = g.palm === 'clasp' ? POSE.clasp : POSE.open
      }
    }
    M.w = k > 0 ? Math.max(k, M.w - dt / 0.2) : Math.max(0, M.w - dt / 0.2)
  }
  /** The front of the barrel in the world. */
  muzzle(out: Vector3) { this.rig.updateMatrix(); return out.copy(this.held?.muzzle ?? _v.set(0, 0, 0.3)).applyMatrix4(this.rig.matrix).applyQuaternion(this.root.quaternion).add(this.root.position) }
  frame(dt: number, cam: CameraRig, s: { aim: number; reload: number; reloadFor: number; sprint: boolean; lampOn: boolean; empty?: boolean }) {
    const c = this.who, g = this.g, h = this.held, eye = cam.three, a = s.aim * s.aim * (3 - 2 * s.aim); if (dt > 0.1) dt = 0.1
    // Weight: turning and walking leave the hands behind, landing drops them.
    const dy = dt > 0 ? wrapAngle(cam.yaw - this.yaw) / dt : 0, dp = dt > 0 ? (cam.pitch - this.pitch) / dt : 0; this.yaw = cam.yaw; this.pitch = cam.pitch; const calm = 1 - a * 0.72; this.sx.step(dt, clamp(dy * 0.018, -0.13, 0.13) * calm); this.sy.step(dt, clamp(dp * 0.016, -0.1, 0.1) * calm)
    const speed = c.pacing, sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw), lateral = clamp((c.vel.x * cos - c.vel.z * sin) / 5, -1, 1); this.roll.step(dt, (lateral * 0.07 - clamp(dy * 0.012, -0.08, 0.08)) * calm); if (!c.grounded) this.fell = Math.min(this.fell, c.vel.y); else if (!this.was) { this.drop.v -= clamp(-this.fell * 0.085, 0.12, 0.85); this.fell = 0 } this.was = c.grounded; this.drop.step(dt); this.back.step(dt); this.up.step(dt); this.side.step(dt)
    const to = (x: number, y: number, k: number) => x + (y - x) * (1 - Math.exp(-k * dt)); this.air = to(this.air, c.grounded ? 0 : clamp(c.vel.y * 0.12, -1, 1), 6); this.pace = to(this.pace, speed > 0.4 && c.grounded ? Math.min(1.25, speed / 4.5) : 0, 8); this.walk += dt * (speed > 0.4 ? 3.1 + speed * 1.12 : 0); const reloading = s.reload > 0; this.rush = to(this.rush, s.sprint && !reloading && s.aim < 0.1 ? 1 : 0, 8); this.low = to(this.low, c.crouching ? 1 : 0, 8); this.raise = Math.max(0, this.raise - dt / 0.42); this.slide = Math.max(0, this.slide - dt * 14); this.pump += dt; this.look_ += dt
    // Long things are lowered in front of a wall.
    const long = h ? h.way === 'gun' ? 0.3 : h.way === 'blade' || h.way === 'tool' ? 0.25 : 0.4 + h.muzzle.z * 0.3 : 0.3; const wall = this.on ? g.physics.ray(c.eyes, c.aim, { max: long + 0.45, ignore: [c], through: true })?.dist ?? 9 : 9; this.wall = to(this.wall, h && wall < long + 0.4 ? clamp((long + 0.4 - wall) / 0.4) * (1 - a * 0.6) : 0, 9)
    const T = g.time, breath = Math.sin(T * 1.55), w = this.walk, P = this.pace * (1 - a * 0.86) * (1 + this.rush * 0.9), hip = HIP[h?.way ?? 'blade'], wide = clamp((eye.aspect - 0.5) / 1.1), rig = this.rig, tall = (wide - 1) * 0.055, deep = (1 - wide) * 0.2, back = this.back.x, raise = this.raise * this.raise
    let x = hip[0] * (0.8 + 0.2 * wide) * (1 - a), y = (hip[1] + tall) * (1 - a) + (h ? -h.sight : 0) * a, z = hip[2] + deep * (h?.way === 'gun' ? 1 : 1 - a * 0.75) - a * (h?.way === 'gun' ? 0.02 : 0.1), rx = 0, ry = (h?.way === 'long' || h?.way === 'tube' ? -0.045 : -0.03) * (1 - a), rz = 0
    x += Math.sin(w) * 0.013 * P + this.sx.x * 0.32; y += (-Math.cos(w * 2) * 0.0085 - 0.004) * P + breath * 0.0022 * (1 - a * 0.7) + this.drop.x * 0.55 - this.sy.x * 0.3 + this.air * 0.018 - this.low * 0.012 * (1 - a); z += Math.sin(w * 2 + 0.6) * 0.006 * P + back
    rx += -this.up.x * (0.62 - a * 0.25) - this.sy.x * 0.8 + breath * 0.004 - this.drop.x * 0.5 + Math.cos(w * 2 + 0.5) * 0.012 * P + noise2(T * 0.7, 3) * 0.006 * calm; ry += this.sx.x * 0.95 + this.side.x * 0.12 + Math.sin(w + 0.4) * 0.018 * P + noise2(T * 0.6, 9) * 0.007 * calm; rz += this.roll.x + Math.sin(w) * 0.022 * P - this.low * 0.14 * (1 - a) + this.side.x * 0.06
    // Running, standing at a wall, drawing.
    const R = this.rush, W = this.wall; if (h && h.way !== 'blade' && h.way !== 'tool') { rx += 0.42 * R - 0.95 * W; ry += 0.72 * R * (h.way === 'gun' ? 0.5 : 1); x += 0.02 * R + 0.03 * W; y += -0.045 * R - 0.05 * W; z -= 0.05 * R + 0.13 * W } else { rx -= 0.3 * W; z -= 0.12 * W; y -= 0.05 * W; rx += 0.25 * R } y -= 0.3 * raise; rx += 0.9 * raise; rz -= 0.35 * raise
    let free = 0, mag = 0, slide = s.empty ? Math.max(this.slide, 0.92) : this.slide, pump = 0, magOn = true; const at = _w.set(0.03, -0.2, 0.05), t = reloading ? 1 - s.reload / s.reloadFor : 1; let fingers: Fingers = POSE.pinch
    if (reloading && h) {
      const tilt = hump(0, 0.14, 0.84, 1, t); if (h.kind === 'shotgun' || h.kind === 'revolver') { // one shell after the other
        const n = h.kind === 'shotgun' ? Math.max(2, Math.min(5, Math.round(s.reloadFor / 0.42))) : 2, u = clamp((t - 0.14) / 0.68) * n, f = u % 1; rx -= 0.16 * tilt; rz += (h.kind === 'revolver' ? 0.7 : 0.55) * tilt; ry -= 0.18 * tilt; y += 0.025 * tilt; free = hump(0.05, 0.16, 0.84, 0.95, t); const close = u < n ? ease(0.15, 0.62, f) - ease(0.78, 1, f) * 0.6 : 0; at.set(0.012, -0.17 + close * 0.165, 0.02 + close * 0.08); if (f > 0.6 && f < 0.72 && t < 0.82) { rx -= 0.014; z -= 0.004 } if (h.kind === 'shotgun') pump = hump(0.88, 0.92, 0.94, 0.99, t)
      } else {
        rx -= 0.2 * tilt; rz += 0.42 * tilt; ry -= 0.14 * tilt; y += 0.03 * tilt; x += 0.02 * tilt; free = hump(0.03, 0.14, 0.88, 1, t); mag = t < 0.34 ? ease(0.1, 0.26, t) ** 2 * 1.4 : 1 - ease(0.36, 0.55, t); magOn = t < 0.24 || t > 0.33; const seat = hump(0.54, 0.56, 0.56, 0.66, t); rx += 0.09 * seat; y += 0.012 * seat; const rack = ease(0.62, 0.72, t); if (t < 0.6) { const m = this.magAt(h); at.set(m.x, m.y - 0.045 - (t < 0.34 ? 0.24 * ease(0.04, 0.2, t) : mag * 0.24), m.z - (t < 0.34 ? 0.05 : mag * 0.05)) } else { const m = this.magAt(h); at.set(m.x, m.y - 0.045, m.z).lerp(_v.set(0.026, 0.05, h.way === 'gun' ? -0.012 : 0.02), rack); const pull = hump(0.72, 0.78, 0.8, 0.82, t); at.z -= 0.034 * pull; slide = Math.max(slide, pull); fingers = POSE.pinch }
      }
    }
    if (h?.kind === 'shotgun' && !reloading && this.pump < 0.75) { pump = hump(0.22, 0.34, 0.38, 0.52, this.pump); rx -= pump * 0.05; rz += pump * 0.04; z -= pump * 0.012 }
    // Turning it over to have a look at it.
    if (h && this.look_ < 2.4 && !reloading) { const i = this.look_, k = hump(0, 0.35, 2, 2.4, i), turn = ease(0.9, 1.25, i); rz += k * (0.5 - turn * 1.25); ry += k * (0.75 - turn * 1.35); rx -= k * 0.22; x += k * 0.06; y += k * 0.045; z -= k * 0.03; free = Math.max(free, k); at.set(0.1, -0.22, -0.05) }
    if (h && (h.way === 'blade' || h.way === 'tool')) {
      rx += 0.42 + clamp((h.tip ?? 0.4) - 0.5) * 0.75; rz += -0.32; ry += 0.12; const S = this.swing; if (S.stop > 0) S.stop -= dt; else S.t += dt; const i = S.t, D = S.dir, up = hump(0, 0.09, 0.11, 0.2, i), hit = hump(0.1, 0.19, 0.27, 0.46, i); if (i > 0.27 && this.trail) { this.trail.stop(); this.trail = undefined }
      this.tilt = to(this.tilt, (this.pours -= dt) > 0 ? 1 : 0, 11); rx += 0.4 * this.tilt; y += 0.06 * this.tilt; z += 0.05 * this.tilt
      if (h.way === 'tool') { rx += -0.75 * up + 1.35 * hit; y += 0.13 * up - 0.03 * hit; z += -0.06 * up + 0.13 * hit; x += 0.07 * hit; rz += 0.22 * hit } else { ry += D * (-0.55 * up + 0.85 * hit); rz += D * (-0.5 * up + 1.25 * hit); rx += -0.35 * up + 0.95 * hit; x += (D > 0 ? 0.02 : 0.12) * up + (0.12 + D * 0.1) * hit; y += 0.1 * up + 0.05 * hit; z += 0.13 * hit }
    }
    eye.updateMatrixWorld(); this.root.position.setFromMatrixPosition(eye.matrixWorld); this.root.quaternion.copy(eye.quaternion).multiply(_q.setFromAxisAngle(UP, Math.PI)); rig.position.set(x, y, z); rig.quaternion.setFromAxisAngle(UP, ry).multiply(_q.setFromAxisAngle(RIGHT, rx)).multiply(_q.setFromAxisAngle(FRONT, rz))
    for (const [n, home] of this.homes) { n.position.copy(home); if (n.name === 'slide') n.position.z -= 0.036 * slide; else if (n.name === 'pump') n.position.z -= 0.075 * pump; else { n.visible = magOn; n.position.y -= 0.24 * mag; n.position.z -= 0.05 * mag } }
    const L = this.left, Rr = this.right; if (!L || !Rr) { this.root.updateMatrixWorld(true); return }
    this.meets(0, dt); this.meets(1, dt); this.root.scale.setScalar(this.met[0].w > 0 || this.met[1].w > 0 ? 1 : NEAR)
    // The right arm holds the thing, or reaches out.
    const r = this.reaching; let show = !!h; if (r && (r.t += dt / (r.way === 'five' || r.way === 'shake' ? c.cues.now.body.stretch /* before a child he goes down on his knee first */ : 1)) > r.seconds) { r.thing?.removeFromParent(); this.reaching = undefined }
    const G = r && GESTURES[r.way], ru = r ? r.t / r.seconds : 0, out = G ? hump(0, G.there, G.till, 1, ru) : 0, hand = h && !this.lamp && (h.kind === 'thing' || h.way !== 'blade' && h.way !== 'tool') ? L : h ? undefined : Rr, busy = !!r && out > 0.001
    if (h) { const H = this.hold.right!; rig.updateMatrix(); _m.compose(H.pos, H.quat, ONE).premultiply(rig.matrix).decompose(_v, _q, _w.clone()); Rr.place(_v, _q, new Vector3(-0.25 * (0.7 + 0.3 * wide) - (h.way === 'blade' || h.way === 'tool' ? 0.05 : 0), -0.52 + tall + rig.position.y * 0.2, 0.04 + deep), 0); Rr.aim(H.fingers) }
    // The left one: at the weapon, at the magazine, with the torch, or away.
    this.lampUp = to(this.lampUp, this.lamp ? 1 : 0, 6); let see = false
    if (this.lamp) { const l = this.lamp, H = this.hold.lamp!, q = Math.max(R * 0.5, reloading ? hump(0, 0.12, 0.86, 1, t) : 0); l.position.set(0.21 * (0.8 + 0.2 * wide) + this.sx.x * 0.3 + Math.sin(w + 0.7) * 0.011 * P, -0.235 + tall - q * 0.12 + (-Math.cos(w * 2 + 0.4) * 0.008) * P + breath * 0.002 + this.drop.x * 0.5 - raise * 0.12 - this.sy.x * 0.25, 0.52 + deep - W * 0.08); l.quaternion.setFromAxisAngle(UP, -0.1 + this.sx.x * 0.7 + Math.sin(w) * 0.014 * P).multiply(_q.setFromAxisAngle(RIGHT, -0.05 + q * 0.5 - this.sy.x * 0.6 + Math.cos(w * 2) * 0.01 * P)); l.updateMatrix(); _m.compose(H.pos, H.quat, ONE).premultiply(l.matrix).decompose(_v, _q, _w.clone()); L.place(_v, _q, new Vector3(0.33 * (0.7 + 0.3 * wide), -0.44 + tall, 0.14 + deep), 0); L.aim(H.fingers); see = true }
    else if (h && this.hold.left) {
      const H = this.hold.left; _m.compose(H.pos, H.quat, ONE).premultiply(rig.matrix).decompose(_v, _q, _w.clone()); if (pump) _v.addScaledVector(new Vector3(0, 0, -0.075 * pump).applyQuaternion(rig.quaternion), 1); const target = _v.clone(), turn = _q.clone()
      if (free > 0) { const f = at.clone().applyMatrix4(rig.matrix); if (this.look_ < 2.4 && !reloading) f.set(0.22, -0.42, 0.1); target.lerp(f, free); turn.slerp(_p.copy(rig.quaternion).multiply(turned([0.55, -0.8, 0], [0.25, 0.25, 0.9])), free) } if (this.fresh) { this.leftPos.copy(target); this.leftQuat.copy(turn); this.fresh = false } const k = free > 0.01 && free < 0.99 ? 1 - Math.exp(-26 * dt) : 1; this.leftPos.lerp(target, k); this.leftQuat.slerp(turn, k); L.aim(free > 0.45 ? fingers : H.fingers); see = true
      if (!busy || hand !== L) L.place(this.leftPos, this.leftQuat, new Vector3(0.2 * (0.7 + 0.3 * wide), -0.58 + tall, (h.way === 'gun' ? 0.04 : 0.1) + deep), 0)
    }
    if (busy && hand && r!.way === 'bind') { this.bind(hand, clamp((ru - G!.there) / (G!.till - 0.03 - G!.there)), out); show = see = true }
    else if (busy && hand) { // towards the thing itself, as far as an arm goes
      const s_ = hand === L ? 1 : -1, goal = _v.copy(r!.at).applyMatrix4(_n.copy(this.root.matrixWorld.compose(this.root.position, this.root.quaternion, ONE)).invert()).clone(), { way, thing } = r!, v = clamp((ru - G!.there) / (G!.till - G!.there)); goal.z = clamp(goal.z, 0.25, 0.5); goal.x = clamp(goal.x, -0.14, 0.14) + s_ * 0.075; goal.y = clamp(goal.y, -0.2, -0.05)
      // What says something to somebody is held where he sees it, whatever lies ahead.
      if (G!.at) goal.set(s_ * G!.at[0], G!.at[1] + tall, G!.at[2]); let { palm, thumb } = G!, fingers = ru < G!.there ? POSE.open : G!.fingers
      if (way === 'wave') { const k = Math.sin(v * 3 * TAU); goal.x += 0.035 * k; thumb = [Math.cos(0.38 * k), Math.sin(0.38 * k) + 0.1, 0]; fingers = POSE.open } else if (way === 'open') { const k = ease(0, 0.4, v), go = ease(0.35, 1, v); thumb = [0.1 + 0.75 * k, 1 - 0.55 * k, 0]; goal.z += 0.09 * go; goal.x += s_ * 0.07 * go } else if (way === 'shake') goal.y += 0.022 * Math.sin(v * 2.5 * TAU); else if (way === 'press') goal.z += 0.045 * hump(0.1, 0.45, 0.55, 0.9, v)
      const from = new Vector3(s_ * 0.24, -0.46, 0.15).lerp(goal, out), q = hand === L ? turned([palm[0], -palm[1], -palm[2]], [-thumb[0], thumb[1], thumb[2]]) : turned(palm, thumb)
      if (thing) { thing.visible = way === 'give' ? ru < G!.till : ru > 0.42; thing.position.copy(from).add(way === 'give' ? _w.set(0, 0.045, 0.05) : _w.set(s_ * -0.022, 0.03, 0.085)) }
      hand.aim(fingers); this.lays(hand, from, q, new Vector3(s_ * 0.44, -0.5, 0.12)); if (hand === L) see = true; else show = true
    }
    if (!h) for (const arm of [Rr, L]) if (this.met[+arm.left].w > 0 && !(busy && hand === arm) && !(arm.left && this.lamp)) { const M = this.met[+arm.left]; this.lays(arm, new Vector3(M.s * 0.24, -0.46, 0.15), M.quat, new Vector3(M.s * 0.44, -0.5, 0.12)); if (arm.left) see = true; else show = true }
    if (!h && !busy && !this.lamp && R > 0.02) { // empty hands swing along when it runs
      for (const [arm, s_] of [[Rr, -1], [L, 1]] as const) { const f = Math.sin(w + (s_ > 0 ? Math.PI : 0)); arm.aim(POSE.fist); arm.place(_v.set(s_ * (0.23 - Math.max(0, f) * 0.05) * (0.7 + 0.3 * wide), -0.5 + tall + R * (0.17 + f * 0.05) + this.drop.x * 0.4, 0.46 + f * 0.08), turned([1, -0.25, 0.1], [0.25, 0.85, 0.5]), new Vector3(s_ * 0.33, -0.62, 0.05), 0) } show = see = true
    }
    Rr.root.visible = show; L.root.visible = see && !(h && (h.way === 'blade' || h.way === 'tool') && !this.lamp && !busy); Rr.frame(dt); L.frame(dt); this.root.updateMatrixWorld(true)
  }
  /** Puts a hand there, or on the way from there to somebody. */
  private lays(arm: Arm, pos: Vector3, quat: Quaternion, elbow: Vector3) { const M = this.met[+arm.left], k = M.w * M.w * (3 - 2 * M.w); if (k > 0.5) arm.aim(M.fingers); arm.place(pos.lerp(M.pos, k), quat.slerp(M.quat, k), elbow) }
  /** One hand goes round the other forearm, and the cloth stays there. u: how much of it is done; out: how far the hands are in the picture. */
  private bind(hand: Arm, u: number, out: number) {
    const L = this.left!, other = hand === L ? this.right! : L, s = hand === L ? 1 : -1, at = new Vector3(), way = new Vector3(), up = new Vector3(), over = new Vector3(), a = u * ROUNDS * Math.PI * 2
    if (other === L && !this.lamp) { L.aim(POSE.fist); L.place(new Vector3(0.24, -0.5, 0.2).lerp(at.set(0.02, -0.15, 0.5), out), turned([0.1, -1, 0.1], [-0.4, 0, 0.9]), new Vector3(0.42, -0.42, 0.24)) }
    if (this.cloth?.arm !== other) { this.cloth?.roll.removeFromParent() // in turns that lie over each other, none quite straight
      const cloth = strip(), bands = Array.from({ length: ROUNDS }, (_, i) => { const m = new Mesh(new CylinderGeometry(1 + i * 0.012, 1.02 + i * 0.012, 0.03, 26, 1, true).rotateX(Math.PI / 2), cloth); m.rotation.y = i % 2 ? 0.09 : -0.07; m.rotation.x = i % 3 ? 0.05 : -0.08; other.wrap(m, 0.52 + i * 0.075); return m })
      const roll = new Mesh(new CylinderGeometry(0.021, 0.021, 0.05, 16), cloth); this.root.add(roll); for (const m of [...bands, roll]) this.own(m, this.toy ? 0.22 : 0.05); this.cloth = { bands, roll, arm: other }
    }
    const { bands, roll } = this.cloth; bands.forEach((b, i) => { b.visible = u * ROUNDS > i + 0.35 }); roll.visible = u < 0.97
    other.along(0.52 + 0.24 * u, at, way); up.set(0, 1, 0).addScaledVector(way, -way.y).normalize(); over.crossVectors(way, up); const round = up.multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a) * s), palm = round.clone().negate().multiplyScalar(0.55).add(_w.set(-s * 0.5, -0.45, 0.1))
    at.addScaledVector(round, 0.085); const from = new Vector3(s * 0.26, -0.5, 0.2).lerp(at, out); hand.aim(POSE.pinch); hand.place(from, turned([palm.x, palm.y, palm.z], [way.x * 0.3, 0.6, 0.7]), new Vector3(s * 0.4, -0.52, 0.16)); roll.position.copy(from).addScaledVector(round, -0.03).addScaledVector(way, 0.02); roll.quaternion.setFromUnitVectors(UP, way)
  }
  private magAt(h: Held) { const m = h.object.getObjectByName('mag'); return m ? _p0.copy(m.userData.at ?? _v.set(0, -0.09, h.way === 'gun' ? -0.02 : 0.11)) : _p0.set(0, h.way === 'gun' ? -0.075 : -0.05, h.way === 'gun' ? -0.018 : 0.1) }
  dispose() { this.trail?.stop(); this.right?.dispose(); this.left?.dispose(); this.root.removeFromParent() }
}
const _p0 = new Vector3()
