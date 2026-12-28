// A toy's collar, clasp and trailing cloth share one mesh. Preserve the original
// blend at every seam by giving each support a pair of hinges. With both at
// rest they cancel their bind offsets and give exactly the old skin.
import { Bone, Matrix4, Quaternion, Skeleton, Vector3, type BufferGeometry, type Object3D, type SkinnedMesh } from 'three'
import { clamp, lerp, smooth, wrapAngle } from '../core/math'
import type { Character } from './character'
import { reskin } from './merge'
import type { Cue } from './motion/cue'
import { B, looseCloth, type BodyPose, type Build } from './motion/pose'

const worn = new WeakMap<Object3D, Cape>()
const fitted = new WeakMap<BufferGeometry, BufferGeometry | null>()
const supports = ['hips', 'spine', 'chest'], feet = [B.footL, B.footR]
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1)
const _q = new Quaternion(), _r = new Quaternion(), _v = new Vector3(), _a = new Vector3(), _end = new Vector3()
// In the resting hips' axes, before scaling. Each hinge sits on a row of
// vertices across the cloth. The upper row stays on the original body.
const top = new Vector3(0, 0.505, -0.342), middle = new Vector3(0, 0.144, -0.369)

function panel(m: SkinnedMesh) {
  const g = m.geometry, old = fitted.get(g)
  if (old !== undefined) return old
  fitted.set(g, null)
  const { position, skinIndex, skinWeight, _region } = g.attributes, region = g.userData.regions?.indexOf('cloak') ?? -1
  const faces = g.index, { bones, boneInverses } = m.skeleton
  if (region < 0 || !skinWeight || !_region || !faces || g.groups.length || supports.some((name, i) => bones[i]?.name !== name)) return null
  const bind = boneInverses[0].clone().multiply(m.bindMatrix)
  const links = new Map<number, { strip: number; loose: boolean; near: number[] }>(), cloth = new Set<number>()
  for (let i = 0; i < position.count; i++) {
    if (_region.getX(i) !== region) continue
    const p = _v.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(bind)
    if (p.z > -0.31 || p.y > 0.44) continue
    if (p.z < -0.42) return null
    for (let j = 0; j < 4; j++) if (skinWeight.getComponent(i, j) && skinIndex.getComponent(i, j) >= supports.length) return null
    links.set(i, { strip: p.y > 0.075 ? 0 : supports.length, loose: p.y < 0.22, near: [] })
    if (p.y < -0.15) cloth.add(i)
  }
  if (!cloth.size) return null
  // Belts, hoods and scabbards may use the same colour. Walk up from
  // the hem, following only connected fabric, even on the coarsest mesh.
  for (let i = 0; i < faces.count; i += 3) {
    const a = faces.getX(i), b = faces.getX(i + 1), c = faces.getX(i + 2)
    links.get(a)?.near.push(b, c)
    links.get(b)?.near.push(a, c)
    links.get(c)?.near.push(a, b)
  }
  let left = false, right = false
  for (const i of cloth) {
    const x = _v.set(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(bind).x
    left ||= x > 0.31; right ||= x < -0.31
    for (const j of links.get(i)!.near) if (links.has(j)) cloth.add(j)
  }
  if (!left || !right) return null
  // Keep the row against the shoulder blades in the support surface
  // during a roll. The material below it folds under a seated character.
  const loose = new Set<number>()
  const { geometry, skin } = reskin(g)
  for (const i of cloth) {
    const row = links.get(i)!, first = bones.length + row.strip
    if (row.loose) loose.add(i)
    for (let j = 0; j < 4; j++) if (skinWeight.getComponent(i, j)) skin.setComponent(i, j, first + skinIndex.getComponent(i, j))
  }
  // The lining shows as a panel lifts or turns over. Wind just these
  // triangles both ways, leaving the rest of the costume one-sided.
  const both = Array.from(faces.array)
  for (let i = 0; i < faces.count; i += 3) {
    const a = faces.getX(i), b = faces.getX(i + 1), c = faces.getX(i + 2)
    if (cloth.has(a) || cloth.has(b) || cloth.has(c)) both.push(a, c, b)
  }
  geometry.setIndex(both)
  looseCloth.set(g, loose)
  fitted.set(g, geometry)
  return geometry
}

export class Cape {
  static of(model: Object3D) { return worn.get(model) }
  static fit(model: Object3D, pieces: SkinnedMesh[]) {
    const first = pieces.find(panel)
    if (!first) return
    let cape = worn.get(model)
    if (!cape) {
      cape = new Cape(first.skeleton)
      worn.set(model, cape)
    }
    // Keep the same skeleton layout across materials and shadow levels.
    // An outfit change has new meshes but keeps the living character's bones.
    const base = first.skeleton.bones[0]
    for (const m of pieces) {
      const { bones, boneInverses } = m.skeleton
      if (bones[0] !== base || bones.includes(cape.bones[0])) continue
      m.geometry = panel(m) ?? m.geometry
      const extra = cape.bones.map((_, i) => {
        const p = i < supports.length ? top : middle
        return new Matrix4().makeTranslation(-p.x, -p.y, -p.z).multiply(boneInverses[0])
      })
      m.skeleton = new Skeleton([...bones, ...cape.bones], [...boneInverses, ...extra])
    }
  }

  private readonly bones: Bone[] = []
  private constructor({ bones, boneInverses }: Skeleton) {
    const rest = boneInverses[0].clone().invert()
    for (const high of [true, false]) for (let i = 0; i < supports.length; i++) {
      const b = new Bone()
      b.name = (high ? 'mantle_' : 'hem_') + supports[i]
      if (high) {
        b.position.copy(top).applyMatrix4(rest).applyMatrix4(boneInverses[i])
        bones[i].add(b)
      } else {
        b.position.subVectors(middle, top)
        this.bones[i].add(b)
      }
      this.bones.push(b)
    }
  }

  private fresh = true
  private readonly previous = new Vector3()
  private tucked = false
  private yaw = 0
  private pace = 0
  // Pitch of each strip and sideways swing, then their angular velocities.
  private upper = 0
  private lower = 0
  private roll = 0
  private up = 0
  private low = 0
  private side = 0

  clear() {
    this.fresh = true
    this.upper = this.lower = this.roll = this.up = this.low = this.side = 0
    for (const b of this.bones) b.quaternion.identity()
  }

  frame(p: BodyPose, body: Build, q: Cue, c: Character, dt: number, care: number) {
    if (care > 1) {
      if (!this.fresh) this.clear()
      return
    }
    const { P, G, at: m } = p, size = c.model.scale.y, world = Math.hypot(m[8], m[9], m[10])
    const yaw = Math.atan2(m[8], m[10]), dx = Math.sin(yaw), dz = Math.cos(yaw)
    const pace = (q.vel.x * dx + q.vel.z * dz) / world, across = (q.vel.x * dz - q.vel.z * dx) / world
    const fall = clamp(-q.vel.y / 12, -0.3, 1)
    let wind = clamp(0.061 * pace + 0.16 * smooth(1.9, 7.4, pace) + 0.52 * fall, 0, 1.03)

    // On a climb the feet may be still while the shoulders come over the edge.
    const pin = _a.copy(top).multiplyScalar(size)
    pin.y -= body.off[4]
    pin.applyQuaternion(_q.fromArray(G, 4)).add(_v.fromArray(P, 3))
    const x = m[12] + m[0] * pin.x + m[8] * pin.z, z = m[14] + m[2] * pin.x + m[10] * pin.z
    if (!this.fresh && q.on === 'hold') {
      const speed = ((x - this.previous.x) * dx + (z - this.previous.z) * dz) / (dt * world)
      wind = Math.max(wind, clamp((speed - 0.8) * 0.094, 0, 0.71))
    }
    this.previous.set(x, 0, z)

    const above = _end.set(0, 1, 0).applyQuaternion(_q), bend = Math.atan2(above.z, above.y)
    const stand = smooth(0.25, 0.85, above.y), move = q.body.name
    // A ledge leaves no space to swing backwards. Fold the hem back
    // towards the boots and let it open over the first running stride.
    const pinned = move === 'sidle'
    this.tucked = pinned || this.tucked && !this.fresh && move === 'go' && this.lower < -0.07
    const walk = !this.tucked && (!q.job || pace > 0.35) && q.on === 'ground' && (move === 'go' || move === 'hill_slide' || move === 'skid' || move === 'slip' || move === 'crouch')
    const downhill = walk ? smooth(0.18, 0.5, -q.floor.grade) : 0
    let goal = wind, tail = wind * 1.21
    if (stand > 0) {
      // Swing behind the back of either boot. The larger the forward lean
      // already in the pose, the less the fabric needs to swing on its own.
      for (const i of feet) {
        const back = body.sole(p, i, 0, 1, 0)
        const clearance = Math.atan2(pin.z - back + 0.091 * size, Math.max(0.13 * size, pin.y - P[i * 3 + 1] - 0.055 * size))
        tail = Math.max(tail, 1.12 * (clearance - 0.76 * bend))
      }
      goal = Math.max(goal, 0.85 * tail)
      if (walk && !care) {
        const len = 0.84 * size, reach = len * Math.sin(clamp(bend + this.upper, 0.09, 1.15))
        const height = m[13] + pin.y * m[5]
        const ground = c.g.physics.ground(x - reach * m[8], z - reach * m[10], height, c)
        if (ground && ground.normal.y > 0.6) {
          const drop = (height - ground.y) / world - 0.023 * size
          if (drop < len) {
            const angle = Math.max(0, Math.acos(clamp(drop / len)) - 0.72 * bend)
            goal = Math.max(goal, 0.73 * angle)
            tail = Math.max(tail, 1.26 * angle)
          }
        }
      }
    }

    // Take up the slack before a rising step behind the heels reaches the hem.
    goal = stand * clamp(Math.max(goal, downhill * 0.88), 0, 1.03)
    tail = stand * clamp(Math.max(tail, downhill * 1.39), 0, 1.56)
    const turn = this.fresh ? 0 : clamp(wrapAngle(yaw - this.yaw) / dt, -8, 8)
    const side = pinned ? 0 : -stand * clamp(0.025 * across - 0.014 * turn, -0.15, 0.15)
    if (move === 'slide' || move === 'whoops' || q.on === 'down') goal = tail = 0
    if (pinned) { goal = 0.145; tail = -0.085 }
    if (this.fresh) {
      this.upper = goal; this.lower = tail; this.roll = side
      this.fresh = false
    } else {
      const shove = clamp((pace - this.pace) * 0.43, -2.2, 2.2) * (1 - downhill)
      this.up += shove; this.low += shove * 0.68
      this.sway(goal, tail, side, pinned ? 2.28 : 1 + downhill * 2.25, dt)
    }
    this.yaw = yaw; this.pace = pace

    // Leave room for the last stride, then fold against the body as it rolls.
    const roll = q.body.t > 0.035 && (move === 'roll' || move === 'land_roll' || move === 'dive')
    const back = move === 'whoops' || move === 'dazed' || move === 'knocked'
    if (roll || back || move === 'slide') {
      const rest = Math.exp(-(move === 'slide' ? 22 : back ? 37 : 40) * dt)
      this.upper *= rest; this.lower *= rest; this.roll *= rest
    }
    if (roll || back || move === 'slide' || move === 'hill_slide') this.up = this.low = this.side = 0
    if (!care && walk && (stand > 0.45 || move === 'hill_slide')) this.drape(p, body, c, dt, size, world)
    this.fold(p, q, body, size, world)

    const first = _q.setFromAxisAngle(X, this.upper).multiply(_r.setFromAxisAngle(Z, 0.42 * this.roll))
    for (let i = 0; i < supports.length; i++) this.bones[i].quaternion.copy(first)
    const second = _q.setFromAxisAngle(X, this.lower - this.upper).multiply(_r.setFromAxisAngle(Z, 0.58 * this.roll))
    for (let i = supports.length; i < this.bones.length; i++) this.bones[i].quaternion.copy(second)
  }

  /** Height of the lower corners, the points either side of the centre
   * and the widest row, projected on the supporting plane. */
  private height(n: Vector3, a: number, b: number, twist: number) {
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b)
    const y = top.y - 0.361 * ca + 0.027 * sa, z = top.z - 0.361 * sa - 0.027 * ca
    const pin = y * n.y + z * n.z, down = cb * n.y + sb * n.z, front = cb * n.z - sb * n.y
    const tilt = Math.abs(n.x + twist * (0.42 * (ca * n.y + sa * n.z) + 0.58 * down))
    return pin + 0.59 * twist * n.x + Math.min(
      -0.456 * down + 0.024 * front - 0.374 * tilt,
      -0.455 * down - 0.016 * front - 0.12 * tilt,
      -0.187 * down + 0.02 * front - 0.472 * tilt)
  }

  /** When the shoulders roll back, swinging out from the body can take
   * the hem down through the ground. Fold it against the back only as
   * far as needed, in the same frame in which the body meets the floor. */
  private fold({ P, G, at: m }: BodyPose, q: Cue, body: Build, size: number, world: number) {
    const floor = q.on === 'ground' || q.on === 'down' ? q.pos.y
      : q.landing && q.landing.y < q.pos.y + 0.035 ? q.landing.y : -Infinity
    const ground = (floor - m[13]) / world
    if (ground < -0.9 * size || ground > body.size.hip) return
    const n = q.floor.out, normal = _v.set(0, 1, 0)
    if (q.on === 'ground' && n.y > 0.46) normal.set((n.x * m[0] + n.z * m[2]) / world, n.y, (n.x * m[8] + n.z * m[10]) / world)
    const spine = _a.copy(normal).applyQuaternion(_q.fromArray(G, 4).invert())
    const gap = 0.465 * normal.dot(_end.fromArray(P)) + 0.535 * (normal.dot(_end.fromArray(P, 3)) - spine.y * body.off[4]) - normal.y * ground
    normal.applyQuaternion(_q.fromArray(G).invert()).lerp(spine, 0.535)
    const target = -gap / size + 0.021, low = this.height(normal, this.upper, this.lower, this.roll)
    if (low >= target) return
    // If even the unbent panel reaches the ground, lay the cloth along
    // it. In a roll the body overtakes the hem and pins it underneath.
    const rest = this.height(normal, 0, 0, 0)
    let end = 0, tip = 0, limit = rest, keep = 1
    if (rest < target || this.tucked && this.lower < -0.2) {
      const angle = Math.atan2(normal.z, normal.y), move = q.body.name
      const side = move === 'roll' || move === 'land_roll' || move === 'dive' || move === 'roll_on' ? -1 : 1
      const a = this.tucked ? 0.36 : clamp(angle + side * 1.83, -1.9, 3.17), b = this.tucked ? -0.98 : clamp(angle + side * 1.92, -1.95, 3.22)
      const high = this.height(normal, a, b, 0)
      if (high > rest || this.tucked && high > target) { end = a; tip = b; limit = high; keep = 0.25 }
    }
    if (limit <= low) return
    // Keep as much of this frame's swing as will fit, then lose speed
    // into the surface. Both strips keep their lengths.
    let a = 0, b = 1
    if (limit >= target) for (let i = 0; i < 7; i++) {
      const k = (a + b) / 2
      const h = this.height(normal, lerp(this.upper, end, k), lerp(this.lower, tip, k), (1 - k) * this.roll)
      if (h >= target) b = k
      else a = k
    }
    this.upper = lerp(this.upper, end, b)
    this.lower = lerp(this.lower, tip, b)
    this.roll *= 1 - b
    const left = b === 1 ? 0 : keep === 1 ? 1 - b : keep
    this.up *= left; this.low *= left; this.side *= left
  }

  private sway(goal: number, tail: number, side: number, rate: number, dt: number) {
    const hi = Math.max(this.upper, 1.17), lo = Math.max(this.lower, 1.72)
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
    for (let i = 0; i < n; i++) {
      this.up += ((goal - this.upper) * 355 * rate - this.up * 24) * rate * h
      this.low += ((tail - this.lower) * 212 * rate - this.low * 17) * rate * h
      this.side += ((side - this.roll) * 185 - this.side * 17) * h
      this.upper = clamp(this.upper + this.up * h, -0.035, hi)
      this.lower = clamp(this.lower + this.low * h, this.tucked ? -1 : Math.min(-0.05, this.lower), lo)
      this.roll += this.side * h
    }
  }

  /** Behind the feet another tread can rise above the floor. Follow the
   * two hinges to the corners and middle of the hem in the resting rig,
   * then apply the blend between hips and spine there. */
  private drape({ P, G, at: m }: BodyPose, body: Build, c: Character, dt: number, size: number, world: number) {
    const a = this.upper, b = this.lower
    const y = top.y - 0.361 * Math.cos(a) + 0.027 * Math.sin(a) - 0.456 * Math.cos(b) - 0.024 * Math.sin(b)
    const z = top.z - 0.361 * Math.sin(a) - 0.027 * Math.cos(a) - 0.456 * Math.sin(b) + 0.024 * Math.cos(b)
    let under = 0
    for (let i = -1; i <= 1; i++) {
      const local = _end.set(0.371 * i, y + 0.279 * i * this.roll, z).multiplyScalar(size)
      const point = _a.copy(local).applyQuaternion(_q.fromArray(G)).add(_v.fromArray(P))
      local.y -= body.off[4]
      local.applyQuaternion(_q.fromArray(G, 4)).add(_v.fromArray(P, 3))
      point.lerp(local, 0.535)
      const x = m[12] + m[0] * point.x + m[8] * point.z, height = m[13] + point.y * m[5]
      const far = m[14] + m[2] * point.x + m[10] * point.z
      const ground = c.g.physics.ground(x, far, height + 0.55 * size * world, c)
      if (ground && ground.normal.y > 0.43) under = Math.max(under, (ground.y - height) / (world * size) + 0.028)
    }
    if (under > 0) {
      const lift = Math.min(under * 3.9, dt * 21), settle = Math.exp(-23 * dt)
      this.lower = Math.min(2.38, this.lower + lift)
      this.upper = Math.min(1.96, this.upper + 0.85 * lift)
      this.up *= settle; this.low *= settle
    }
  }
}
