// A narrow panel across the shoulders and a flaring hem. Skin the cloth
// to a small lattice, keeping the clasp, collar and seams on the existing rig.
import { Bone, Float32BufferAttribute, Matrix4, Object3D, Quaternion, Skeleton, Vector3, type BufferGeometry, type SkinnedMesh } from 'three'
import { clamp, lerp, smooth, wrapAngle } from '../core/math'
import { B, type BodyPose, type Build } from './motion/pose'
import type { Cue } from './motion/cue'
import type { Character } from './character'
import type { Limbs } from './motion/limbs'
import { reskin } from './merge'

const coats = new WeakMap<Object3D, Mantle>()
const meshOf = new WeakMap<BufferGeometry, BufferGeometry>()
const cols = 5, last = cols - 1
const V = () => new Vector3()
const _a = V(), _b = V(), _d = V(), _v = V()
const _spin = new Quaternion(), _r = new Quaternion(), _m = new Matrix4()
const names = ['pelvis', 'spine_03', 'upperarm_l']

class Pin extends Bone {
  readonly home = V()
  readonly here = V()
  readonly then = V()
  readonly speed = V()
  readonly aim = V()
  readonly facing = new Quaternion()
  constructor(readonly i: number, readonly u: number, readonly v: number) {
    super()
    this.name = 'drape_' + i
  }
}

export class Mantle {
  static of(model: Object3D) { return coats.get(model) }

  static fit(model: Object3D, all: SkinnedMesh[], shown: boolean) {
    const first = all.find(m => m.name === 'cape')
    if (!first) return
    let cape = coats.get(model)
    if (!cape) {
      const { bones } = first.skeleton, list = names.map(k => bones.findIndex(b => b.name === k))
      if (list.includes(-1)) return
      cape = new Mantle(model, first, list, all)
      coats.set(model, cape)
    }
    cape.enabled = shown
    if (!shown) { cape.fresh = true; return }
    for (const m of all) {
      const { bones, boneInverses } = m.skeleton
      if (bones[0] !== first.skeleton.bones[0] || bones.includes(cape.pins[0])) continue
      const base = cape.basis.clone().multiply(boneInverses[cape.pelvis])
      if (/^cape(_lod\d+)?$/.test(m.name)) m.geometry = cape.grid(m, base)
      const inv = cape.pins.map(({ home: p }) => new Matrix4().makeTranslation(-p.x, -p.y, -p.z).multiply(base))
      m.skeleton = new Skeleton([...bones, ...cape.pins], [...boneInverses, ...inv])
    }
  }

  private readonly pins: Pin[] = []
  private readonly roots: Pin[] = []
  private readonly hip = V()
  private readonly breast = V()
  private readonly shoulder = V()
  private readonly length: number
  private readonly rows: number
  private readonly start: number
  private readonly chest: number
  private enabled = false

  private readonly padding: number
  private readonly pelvis: number
  private readonly basis = new Matrix4()
  private constructor(model: Object3D, mesh: SkinnedMesh, list: number[], all: SkinnedMesh[]) {
    const { bones, boneInverses: inv } = mesh.skeleton
    // Some outfits start at the pelvis, others at an extra root.
    // Work in the original garment's axes and metres, independent of
    // where the actor is and how tall the game made them.
    this.pelvis = list[0]
    for (let p: Object3D | null = bones[this.pelvis]; p && p !== model; p = p.parent) {
      p.updateMatrix()
      this.basis.premultiply(p.matrix)
    }
    const unit = 1 / this.basis.getMaxScaleOnAxis()
    this.basis.premultiply(_m.makeScale(unit, unit, unit))
    const base = this.basis.clone().multiply(inv[this.pelvis])
    const joint = (i: number, p: Vector3) => p.setFromMatrixPosition(_m.copy(inv[i]).invert().premultiply(base))
    joint(list[0], this.hip); joint(list[1], this.breast); joint(list[2], this.shoulder)
    this.chest = list[1]
    // Find the back of the armour across the shoulder blades.
    let depth = 0.136
    for (const piece of all) {
      if (piece === mesh || piece.skeleton.bones[0] !== bones[0] || /_lod\d/.test(piece.name + ' ' + piece.parent?.name)) continue
      const to = _m.copy(this.basis).multiply(piece.skeleton.boneInverses[this.pelvis]).multiply(piece.bindMatrix)
      const a = piece.geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        _a.fromBufferAttribute(a, i).applyMatrix4(to)
        if (Math.abs(_a.x) < 0.134 && Math.abs(_a.y - this.shoulder.y + 0.045) < 0.09) depth = Math.max(depth, -_a.z)
      }
    }
    this.padding = clamp(depth - 0.136, 0, 0.09) * 0.8
    const { position } = mesh.geometry.attributes
    const t = base.clone().multiply(mesh.bindMatrix)
    let bottom = Infinity
    for (let i = 0; i < position.count; i++) bottom = Math.min(bottom, _a.fromBufferAttribute(position, i).applyMatrix4(t).y)
    this.length = this.shoulder.y + 0.01 - bottom
    this.rows = this.length > 0.8 ? 4 : 2
    this.start = 0.09 / this.length
    // A chest-relative frame also gives a sensible shape when a
    // low-detail character is posed only occasionally.
    const mount = new Object3D()
    mount.matrix.copy(inv[this.chest]).multiply(base.invert())
    mount.matrixAutoUpdate = false
    bones[this.chest].add(mount)
    for (let y = 0; y <= this.rows; y++) for (let x = 0; x < cols; x++) {
      const u = 2 * x / last - 1, v = lerp(this.start, 1, y / this.rows)
      const pin = new Pin(this.pins.length, u, v)
      const tuck = (1 - v) ** 2.2
      pin.home.set(u * (0.215 + 0.13 * v) * (1 - 0.06 * tuck),
        this.shoulder.y + 0.055 - 0.03 * u * u - v * (this.length + 0.015 * Math.abs(u)),
        -0.125 - 0.075 * v - 0.03 * Math.sin(v * Math.PI) + tuck * (0.165 * Math.abs(u) ** 2.6 + 0.03))
      this.tailor(pin.home, u, v)
      pin.position.copy(pin.home)
      if (y === 0) { this.roots.push(pin); continue }
      this.pins.push(pin); mount.add(pin)
    }
  }

  /** Follow the cut in pipeline/characters/wardrobe.mjs. Gather the
   * upper corners inside the elbows, keep the pleats and leave the full
   * width below the arms. Only the copy of the worn garment changes. */
  private tailor(p: Vector3, u: number, v: number) {
    const depth = this.shoulder.y + 0.055 - p.y
    const q = (1 - v) ** 2.2
    const fold = p.z + 0.125 + 0.075 * v + 0.03 * Math.sin(Math.PI * v) - q * (0.165 * Math.abs(u) ** 2.6 + 0.03)
    const width = 1 - 0.4 * (1 - smooth(0.09, 0.58, depth))
    const z = -0.16 - 0.05 * smooth(0.01, 0.30, depth) + 0.012 * u * u + 0.012 * (1 - smooth(0, 0.035, depth))
    const weight = 1 - smooth(0.31, Math.min(this.length, 0.68), depth)
    p.x *= width
    const back = -(0.15 + this.padding * (1 - smooth(0.18, 0.39, depth))) + 0.009 * (1 - smooth(0, 0.04, depth))
    p.z = lerp(p.z, Math.min(z, back) + fold * (0.5 + 0.5 * smooth(0, 0.34, depth)), weight)
  }
  private grid(m: SkinnedMesh, base: Matrix4) {
    const source = m.geometry, known = meshOf.get(source)
    if (known) return known
    const { geometry, skin } = reskin(source), p = geometry.attributes.position, first = m.skeleton.bones.length
    const w = new Float32BufferAttribute(4 * p.count, 4), old = geometry.attributes.skinWeight
    const pose = _m.multiplyMatrices(base, m.bindMatrix), undo = pose.clone().invert(), neck = m.skeleton.bones.findIndex(b => b.name === 'neck_01')
    const moved = new Float32BufferAttribute(p.count * 3, 3)
    // The centre of the collar sits higher than the outer corners.
    // Follow the cut of the two edges when interpolating across the pleats.
    for (let i = 0; i < p.count; i++) {
      moved.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i))
      let collar = false
      for (let k = 0; k < 4; k++) {
        const weight = old.getComponent(i, k)
        if (weight && skin.getComponent(i, k) === neck) collar = true
        w.setComponent(i, k, weight)
      }
      const { x, y } = _a.fromBufferAttribute(p, i).applyMatrix4(pose)
      const drop = this.shoulder.y + 0.055 - y
      if (drop < -0.012 || collar) {
        if (this.padding && _a.z < -0.04) {
          _a.z -= this.padding * smooth(-0.04, -0.137, _a.z) * 1.06
          _a.applyMatrix4(undo); moved.setXYZ(i, _a.x, _a.y, _a.z)
        }
        continue
      }
      let v = clamp(drop / this.length), u = 0
      for (let j = 0; j < 2; j++) {
        u = clamp(x / ((0.215 + 0.13 * v) * (1 - 0.06 * (1 - v) ** 2.2)), -1, 1)
        v = clamp((drop - 0.03 * u * u) / (this.length + 0.015 * Math.abs(u)))
      }
      this.tailor(_a, u, v)
      _a.applyMatrix4(undo); moved.setXYZ(i, _a.x, _a.y, _a.z)
      if (v <= this.start) { skin.setXYZW(i, this.chest, 0, 0, 0); w.setXYZW(i, 1, 0, 0, 0); continue }
      const dx = (1 + u) * last / 2, dy = (v - this.start) * this.rows / (1 - this.start)
      const col = Math.min(last - 1, Math.floor(dx)), row = Math.min(this.rows - 1, Math.floor(dy))
      const j = first + row * cols + col, a = dx - col, b = dy - row
      skin.setXYZW(i, row ? j - cols : this.chest, row ? j + 1 - cols : this.chest, j, j + 1)
      w.setXYZW(i, (1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b)
    }
    geometry.setAttribute('position', moved)
    geometry.setAttribute('skinWeight', w)
    meshOf.set(source, geometry)
    return geometry
  }

  private fresh = true
  private yaw = 0
  private flutter = 0
  private readonly prev = V()
  private readonly previousHip = V()
  private readonly wall = V()
  private room = Infinity
  private readonly hill = V()
  private readonly ground = V()
  private floor = -Infinity
  private readonly hips = V()
  private readonly high = V()
  private readonly lower = new Quaternion()
  private readonly upper = new Quaternion()
  private readonly back = new Quaternion()

  clear() {
    this.fresh = true
    for (const pin of this.pins) {
      pin.position.copy(pin.home)
      pin.quaternion.identity()
      pin.speed.set(0, 0, 0)
    }
  }

  frame(p: BodyPose, body: Build, q: Cue, who: Character, arms: Limbs, dt: number, care: number) {
    if (!this.enabled) return
    const { P, G, at: m } = p
    const size = (body.size.shoulder - body.size.hip) / (this.shoulder.y - this.hip.y), world = Math.hypot(m[8], m[10])
    if (!(size * world > 1e-6)) { this.clear(); return }
    const yaw = Math.atan2(m[8], m[10]), c = Math.cos(yaw), s = Math.sin(yaw)
    const high = this.high.fromArray(P, B.chest * 3).divideScalar(size)
    const hips = this.hips.fromArray(P, 0).divideScalar(size)
    const upper = this.upper.fromArray(G, B.chest * 4), lower = this.lower.fromArray(G)
    this.back.copy(upper).invert()
    const shift = _d.set(m[12], m[13], m[14]).sub(this.prev).divideScalar(size * world)
    const turn = wrapAngle(this.yaw - yaw)
    this.prev.set(m[12], m[13], m[14])
    this.yaw = yaw
    const reset = this.fresh || dt > 0.12 || shift.lengthSq() > 1
    const pace = (q.vel.x * s + q.vel.z * c) / (size * world)
    const slip = (q.vel.x * c - q.vel.z * s) / (size * world)
    let swing = clamp(0.042 * pace + 0.28 * smooth(2, 9, pace) + 0.44 * clamp(-q.vel.y / 9, 0, 1), -0.04, 1.12)
    if (this.length > 0.73 && q.body.name === 'go' && q.on === 'ground' && pace > 0.1) {
      // Make room for the trailing shin even at walking speed.
      const l = 3 * B.calfL + 2, r = 3 * B.calfR + 2
      const back = Math.min(lerp(P[l], P[l + 3], 0.29), lerp(P[r], P[r + 3], 0.29)) / size - hips.z
      const lift = clamp((-0.061 - back) * 1.65, 0, 0.55)
      swing = Math.max(swing, lift)
    }
    const face = arms.wallOut
    this.room = Infinity
    if (face.lengthSq() > 0.94) {
      this.wall.set(c * face.x - s * face.z, 0, s * face.x + c * face.z)
      this.room = ((m[12] - arms.wallAt.x) * face.x + (m[14] - arms.wallAt.z) * face.z) / (size * world)
    }
    const n = q.floor.out, on = q.on === 'ground' || q.on === 'down'
    this.ground.set(0, 1, 0)
    if (on && n.y > 0.5) this.ground.set(c * n.x - s * n.z, n.y, s * n.x + c * n.z)
    // The hem can land while the hips are still in the air.
    const plane = on ? q.pos.y : q.landing && q.landing.y <= q.pos.y + 0.04 ? q.landing.y : -Infinity
    this.floor = (plane - m[13]) * this.ground.y / (size * world)
    if (q.seat?.turn && (q.body.name === 'lying' || q.body.name === 'stand_up')) {
      this.ground.set(0, 1, 0)
      const y = q.seat.floor ?? q.seat.up - 0.09 * size
      this.floor = Math.max(this.floor, y / size - 0.065)
    }
    // A travelling ripple. Both sides see the same gust, a little
    // apart in time. Half its frequency gives the longer folds.
    this.flutter = (this.flutter + dt * (8 + Math.min(10, Math.abs(pace)))) % (Math.PI * 4)
    const light = smooth(1.5, 6, pace)
    const stride = clamp(slip * -0.035 + clamp(turn / dt, -10, 10) * 0.009, -0.28, 0.28)
    const up = _a.set(0, 1, 0).applyQuaternion(upper).y
    // At the foot of a slide the hem is still up the hill. Keep its own
    // supporting plane behind the shoulders until it reaches level ground.
    let behind = -Infinity
    if (q.body.name === 'hill_slide' && on) {
      const along = 0.8 * this.length, unit = size * world
      const hit = who.g.physics.ground(m[12] - s * along * unit, m[14] - c * along * unit, m[13] + (along + 0.51) * unit, who)
      if (hit && hit.normal.y > 0.44) {
        const n = hit.normal
        this.hill.set(c * n.x - s * n.z, n.y, s * n.x + c * n.z)
        behind = (hit.y - m[13]) * n.y / unit - along * this.hill.z
      }
    }
    const rolling = q.body.name === 'roll' || q.body.name === 'land_roll' || q.body.name === 'dive' || q.body.name === 'roll_on'
    const free = smooth(0.08, 0.65, up) * (q.on === 'down' || rolling ? 0 : 1)
    const travel = _v.set(c * shift.x - s * shift.z, shift.y, s * shift.x + c * shift.z)
    const inert = free * (reset || care > 0 ? 0 : 0.095)
    const rotate = _r.setFromAxisAngle(_a.set(0, 1, 0), clamp(turn, -0.32, 0.32) * inert * 2.2)
    _spin.setFromAxisAngle(_a.set(0, 1, 0), turn)
    // Subdivide the springs even when the phone only draws at 30 Hz.
    const steps = Math.max(1, Math.ceil(120 * dt)), step = dt / steps
    for (const pin of this.pins) {
      const { home, here, then, speed, aim, u, v } = pin
      const low = 0.6 * smooth(0.18, 0.7, v * this.length)
      pin.facing.copy(upper).slerp(lower, low)
      aim.subVectors(home, this.breast).applyQuaternion(upper).add(high)
      aim.lerp(_a.subVectors(home, this.hip).applyQuaternion(lower).add(hips), low)
      const run = (v - this.start) * this.length
      const wave = Math.sin(this.flutter - 6 * v + 0.87 * u) + 0.53 * Math.sin(0.5 * this.flutter - 4.7 * v - 1.45 * u)
      const angle = free * swing * (0.55 + 0.45 * v + light * 0.22 * v * wave)
      aim.add(_a.set(stride * run * free, (1 - Math.cos(angle)) * run, -Math.sin(angle) * run).applyQuaternion(pin.facing))
      if (reset || care > 0) {
        here.copy(aim); speed.set(0, 0, 0)
      } else {
        const pull = 275 - 148 * v, drag = 23 - 9 * v
        speed.applyQuaternion(rotate)
        // Previous point in the new axes, measured from the hips.
        then.subVectors(here, this.previousHip).applyQuaternion(_spin).add(hips)
        here.applyQuaternion(rotate).addScaledVector(travel, -inert * v)
        for (let i = 0; i < steps; i++) {
          speed.multiplyScalar(1 - drag * step).addScaledVector(_a.subVectors(aim, here), step * pull)
          here.addScaledVector(speed, step)
        }
        _a.subVectors(here, aim).clampLength(0, (0.035 + run * 0.28) * free + 0.015 + (rolling ? 0.4 * pin.v : 0))
        here.addVectors(aim, _a)
      }
    }

    for (const pin of this.roots) pin.here.subVectors(pin.home, this.breast).applyQuaternion(upper).add(high)
    // Keep breadth and length as the cloth trails the shoulders. The free
    // corners may lag independently but neighbours share their load.
    for (let pass = 0; pass < (care ? 1 : 5); pass++) for (let j = this.pins.length - 1; j >= 0; j--) {
      const pin = this.pins[j]
      const { i, here, aim } = pin
      if (i % cols) this.limit(pin, this.pins[i - 1])
      if (i >= cols) this.limit(pin, this.pins[i - cols])
      else this.limit(pin, this.roots[i], true)
      const front = _a.set(0, 0, 1).applyQuaternion(pin.facing)
      const over = _b.subVectors(here, aim).dot(front) - 0.035 - pin.v * this.length * free * swing * 0.33
      if (over > 0 && !rolling) here.addScaledVector(front, -over)
      if (rolling && pin.v > 0.36) {
        const center = _b.subVectors(here, hips)
        if (center.lengthSq() < 0.04 && center.lengthSq() > 0.0001) here.copy(hips).addScaledVector(center, 0.2 / center.length())
      }
      if (!reset && !care) {
        const d = _a.subVectors(here, pin.then), v = d.length()
        const room = (14 - 1.5 * pin.v) * dt
        if (v > room) here.copy(pin.then).addScaledVector(d, room / v)
      }
      if (this.room < 0.8) here.addScaledVector(this.wall, Math.max(0, 0.03 - this.room - here.dot(this.wall)))
      if (behind > -1.5) here.addScaledVector(this.hill, Math.max(0, behind + 0.077 - here.dot(this.hill)))
      if (this.floor > -1.5) here.addScaledVector(this.ground, Math.max(0, this.floor + 0.053 - here.dot(this.ground)))
    }
    for (const pin of this.pins) {
      const { position, quaternion, here, aim, speed } = pin
      if (!reset && !care) {
        const normal = _a.subVectors(here, aim).normalize()
        const v = normal.dot(speed)
        if (v > 0) speed.addScaledVector(normal, -Math.min(v, 28 * dt * v))
      }
      position.subVectors(here, high).applyQuaternion(this.back).add(this.breast)
      quaternion.multiplyQuaternions(this.back, pin.facing)
    }
    this.previousHip.copy(hips)
    this.fresh = false
  }

  private limit(a: Pin, b: Pin, fixed = false) {
    const d = _a.subVectors(b.here, a.here), length = d.length()
    if (length < 1e-6) return
    const rest = a.home.distanceTo(b.home)
    const adjust = (length - clamp(length, 0.91 * rest, 1.028 * rest)) / length
    a.here.addScaledVector(d, (fixed ? 1 : 0.68) * adjust)
    if (!fixed) b.here.addScaledVector(d, -0.32 * adjust)
  }
}
