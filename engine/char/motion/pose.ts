// One person's pose on flat arrays: 22 bones, turns in the parent, then turns and places in the space of the model. Everything is worked
// out here and written into the three.js bones once a frame. All turns are against the resting body and in its axes (x to his left, y up,
// z ahead), whatever way the bones of a file point: so a clip fits everybody, its mirror is a change of signs, and a hand at rest points
// to the side with its palm down in every model.
import { Matrix4, Quaternion, Vector3, Vector4, type BufferGeometry, type Object3D, type SkinnedMesh } from 'three'
import { Kept, nameOf } from '../../core/kept'
import type { Rig } from '../anim'
import type { Table } from './clips'
import type { LimbName, V3 } from './move'

/** Parts that show one source each. The hips belong to the legs. */
export type Region = 'legs' | 'trunk' | 'armL' | 'armR' | 'head'
export interface Footfall { stand: number; /** The left one stands this share longer, the right one comes down so much later and stands so much shorter: he limps. */ lame?: number; ahead: readonly [number, number] }
export interface BodyPose {
  readonly n: 22
  /** Turns in the parent, 4 numbers for each bone, and where the hips are. */ q: Float32Array; hip: V3
  /** Turns (4) and places (3) of each bone in the space of the model. */ G: Float32Array; P: Float32Array
  /** That space in the world as it is drawn, 16 numbers. */ at: Float32Array
  /** While he goes: the share of his round that a foot is down, and how far ahead of him the left and the right one come down, along the way he goes. */ gait?: Footfall
  /** Metres, from the model: each limb, height of hips and shoulders, half the width of the shoulders, and how far off a wall is that he touches. */ readonly size: Record<LimbName | 'hip' | 'shoulder' | 'wide' | 'round', number>
}

const ROLES = ['hips', 'spine', 'middle', 'chest', 'neck', 'head', 'shoulderL', 'armL', 'forearmL', 'handL', 'shoulderR', 'armR', 'forearmR', 'handR', 'thighL', 'calfL', 'footL', 'toeL', 'thighR', 'calfR', 'footR', 'toeR'] as const
/** The number of a bone by what it is. */
export const B = Object.fromEntries(ROLES.map((r, i) => [r, i])) as Record<typeof ROLES[number], number>
/** What each bone hangs on. It always comes before it. */
export const UP: readonly number[] = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
/** The last bone that hangs on each. */
export const LAST: readonly number[] = [21, 13, 13, 13, 5, 5, 9, 9, 9, 9, 13, 13, 13, 13, 17, 17, 17, 17, 21, 21, 21, 21]
export const PARTS: Record<Region, readonly number[]> = { legs: [0, 14, 15, 16, 17, 18, 19, 20, 21], trunk: [1, 2, 3], armL: [6, 7, 8, 9], armR: [10, 11, 12, 13], head: [4, 5] }
const N = 22, _q = new Quaternion(), _v = new Vector3(), _w = new Vector3(), _m = new Matrix4()

// ---- turns on flat arrays: bone i of one, bone j of another, into bone o of a third, which may be one of both ----
/** First b, then a. */
export function mul(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** b as seen from a. */
export function from(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by; out[o + 1] = aw * by - ax * bz + ay * bw + az * bx; out[o + 2] = aw * bz + ax * by - ay * bx + az * bw; out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}
/** Part of the way from a to b. */
export function blend(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, k: number, out: Float32Array, o: number) {
  i *= 4; j *= 4; o *= 4; const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -k : k, u = 1 - k, x = a[i] * u + b[j] * s, y = a[i + 1] * u + b[j + 1] * s, z = a[i + 2] * u + b[j + 2] * s, w = a[i + 3] * u + b[j + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1)
  out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l
}
/** Unit length again. */
export function norm(q: Float32Array, bones: readonly number[]) { for (let k = 0; k < bones.length; k++) { const o = bones[k] * 4, l = 1 / Math.sqrt(q[o] * q[o] + q[o + 1] * q[o + 1] + q[o + 2] * q[o + 2] + q[o + 3] * q[o + 3] || 1); q[o] *= l; q[o + 1] *= l; q[o + 2] *= l; q[o + 3] *= l } }

// ---- ground contact, measured once from the skin ----
// A skeleton family can have very different boots, sleeves and helmets. Only copies of the same model share a shape.
const BACK = [B.hips, B.spine, B.middle, B.chest, B.shoulderL, B.armL, B.shoulderR, B.armR]
const TRUNK = [...BACK, B.head], MEASURE = [...TRUNK, B.handL, B.handR, B.footL, B.footR, B.toeL, B.toeR, B.forearmL, B.forearmR]
interface Shape { head?: Float32Array; egg: Float32Array; /** How far out chest and back come over each patch of the bones of the trunk, seen from ahead and from behind: a hand that lies there does not sink in. */ relief: (Float32Array | undefined)[]; radius: Float32Array; shell: Float32Array; seat: Float32Array; extremes: Float32Array[] }
// A garment can be part of the same mesh as the body. The free hem
// follows the pose, but it must never carry the weight of the character.
export const looseCloth = new WeakMap<BufferGeometry, ReadonlySet<number>>()
/** By the skin, and by how large it is worn: a child made of the model of its father has a skin of its own. */ const shapes = new WeakMap<Object3D | Rig, Map<string, Shape>>(), plane = new Float32Array(4 * N)
type Spots = [number[], number[], number[]]

/** Keep the ends of each diameter. Sample more directions around a curved helmet or shoulder plate. */
function outside([x, y, z]: Spots, fine: boolean) {
  const ends = new Set<number>(), n = fine ? 2 : 1
  for (let a = 0; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) {
    if (!a && (b < 0 || !b && c <= 0) || !(a % 2 || b % 2 || c % 2)) continue // same line
    let lo = 0, hi = 0, min = Infinity, max = -Infinity
    for (let j = 0; j < x.length; j++) {
      const d = a * x[j] + b * y[j] + c * z[j]
      if (d > max) { max = d; hi = j }
      if (d < min) { min = d; lo = j }
    }
    ends.add(lo); ends.add(hi)
  }
  return ends
}

const SEAT = [B.hips, B.spine, B.middle, B.chest, B.thighL, B.thighR]
/** A point on the seat can be carried by both the pelvis and the thigh.
 * Keep the outer points with the legs straight, bent and tucked. The indices
 * and weights are kept, so they follow the actual bend on each frame. */
function seatOf(patches: number[], at: readonly Vector3[]) {
  const used = new Set<number>(), shell: number[] = []
  for (const angle of [0, 0.88, 1.43, 2.09]) {
    const c = Math.cos(angle), s = Math.sin(angle), points: Spots = [[], [], []], start: number[] = []
    for (let i = 0; i < patches.length;) {
      const first = i
      let x = 0, y = 0, z = 0, w = 0
      for (let n = patches[i++]; n > 0; n--, i += 5) {
        const j = patches[i], r = patches[i + 1], a = patches[i + 2], b = patches[i + 3], d = patches[i + 4]
        const bends = j === B.thighL || j === B.thighR
        w += r
        x += r * at[j].x + a
        y += r * at[j].y + (bends ? c * b + s * d : b)
        z += r * at[j].z + (bends ? c * d - s * b : d)
      }
      if (w < 0.75) continue
      start.push(first)
      points[0].push(x / w); points[1].push(y / w); points[2].push(z / w)
    }
    if (start.length) for (const n of outside(points, false)) used.add(start[n])
  }
  for (const i of used) {
    const last = i + 5 * patches[i]
    let weight = 0
    for (let j = i + 2; j <= last; j += 5) weight += patches[j]
    shell.push(patches[i])
    for (let j = i + 1; j <= last; j += 5) {
      shell.push(patches[j])
      for (let k = 1; k < 5; k++) shell.push(patches[j + k] / weight)
    }
  }
  return Float32Array.from(shell)
}

/** How thick arms and legs are, in heights of the hips. */
const LIMBS: Record<number, number> = { [B.armL]: 0.055, [B.armR]: 0.055, [B.forearmL]: 0.042, [B.forearmR]: 0.042, [B.thighL]: 0.085, [B.thighR]: 0.085, [B.calfL]: 0.06, [B.calfR]: 0.06 }

/** Chest, waist and hips are looked at in so many patches from side to side and from top to bottom. */ const PATCHES = 5
const patch = (egg: Float32Array, o: number, x: number, y: number) => { const at = (v: number, k: number) => Math.min(PATCHES - 1, Math.max(0, Math.floor(((v - egg[o + k]) / (egg[o + 3 + k] || 1) + 1) / 2 * PATCHES))); return at(x, 0) + PATCHES * at(y, 1) }
/** Points in the axes of the resting body, from the joint. Hair and hats move with the head,
 * fingers with the hand. A point on the back or a shoulder can move with several joints.
 * Loose cloth gives way and doesn't carry the body's weight. */
function shapeOf(skin: Object3D | undefined, bone: (name: string) => Object3D | undefined, bones: readonly (Object3D | undefined)[], at: readonly Vector3[], within: (o: Object3D) => Matrix4): Shape {
  const owner = (b?: Object3D) => {
    for (let o: Object3D | null | undefined = b; o; o = o.parent) {
      const i = bones.indexOf(o)
      if (i === B.head || i === B.handL || i === B.handR || o === b && MEASURE.includes(i)) return i
    }
    return -1
  }
  const parts: Part[] = []; skin?.traverse((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh || /_lod[1-9]|cape|cloak|skirt|robe|coat|scarf/i.test(`${m.parent?.name} ${m.name}`)) return
    const { boneInverses } = m.skeleton, own = m.skeleton.bones.map((b) => bone(b.name)), to = own.map(owner)
    const joint = own.map((b) => b ? bones.indexOf(b) : -1)
    const turn = own.map((b, i) => to[i] < 0 && joint[i] !== B.thighL && joint[i] !== B.thighR ? _m : within(b!).clone().multiply(boneInverses[i]).multiply(m.bindMatrix))
    parts.push({ g: m.geometry, to, joint, turn, loose: looseCloth.get(m.geometry) })
  })
  // All that it follows from: so a model is measured once, and for the next visit as well.
  return measured.get(nameOf(at.flatMap((v) => v.toArray()), ...parts.flatMap(({ g: { attributes: a }, to, joint, turn, loose }) => [a.position, a.skinIndex, a.skinWeight].flatMap((x: any) => [[x.count, x.itemSize, x.offset ?? 0, +x.normalized], x.array as ArrayLike<number>]).concat([to, joint, turn.flatMap((x) => x.elements), [...loose ?? []]]))), () => measure(parts, at))
}
/** A mesh of the body: which measured joint and which joint each of its bones belongs to, the way from there into the axes of the resting body, and corners of loose cloth. */
interface Part { g: BufferGeometry; to: number[]; joint: number[]; turn: Matrix4[]; loose?: ReadonlySet<number> }
const measured = new Kept<Shape>(200, 'build')
function measure(parts: readonly Part[], at: readonly Vector3[]): Shape {
  let head: Float32Array | undefined
  const egg = new Float32Array(N * 6), radius = new Float32Array(N), shell: number[] = [], patches: number[] = [], extremes: Float32Array[] = []
  const spots = Array.from({ length: N }, (): Spots => [[], [], []]), links = Array.from({ length: N }, (): number[][] => [])
  const arm = at[B.armL].distanceTo(at[B.forearmL])
  for (const { g, to, joint, turn, loose } of parts) {
    const { position: p, skinIndex: of, skinWeight: by } = g.attributes
    for (let i = 0; i < p.count; i++) {
      if (loose?.has(i)) continue
      let most = 0, b = 0
      for (let k = 0; k < 4; k++) { const w = by.getComponent(i, k); if (w > most) { most = w; b = of.getComponent(i, k) } }
      const a = to[b], part = joint[b]
      if (a < 0 && part !== B.thighL && part !== B.thighR) continue
      _v.fromBufferAttribute(p, i).applyMatrix4(turn[b])
      const low = _v.y - at[B.hips].y
      if ((part === B.hips || part === B.spine || part === B.thighL || part === B.thighR) &&
          low > -0.155 * at[B.armL].y && low < 0.14 * at[B.armL].y) {
        const n = patches.length
        patches.push(0)
        for (let k = 0; k < 4; k++) {
          const w = by.getComponent(i, k), j = joint[of.getComponent(i, k)]
          if (!w || !SEAT.includes(j)) continue
          patches[n]++
          patches.push(j, w, w * (_v.x - at[j].x), w * (_v.y - at[j].y), w * (_v.z - at[j].z))
        }
      }
      if (a < 0) continue
      _v.sub(at[a])
      if ((a === B.armL || a === B.armR || a === B.forearmL || a === B.forearmR) && Math.abs(_v.x) > 0.5 * arm) continue
      spots[a][0].push(_v.x); spots[a][1].push(_v.y); spots[a][2].push(_v.z)
      if (!BACK.includes(a)) continue
      const weights: number[] = []
      for (let k = 0; k < 4; k++) {
        const w = by.getComponent(i, k), j = to[of.getComponent(i, k)]
        if (w && BACK.includes(j)) weights.push(j, w)
      }
      links[a].push(weights)
    }
  }
  const relief: Shape['relief'] = []
  for (const i of MEASURE) {
    const o = i * 6, [x, y, z] = spots[i], few = x.length < 20
    // A rounded support under the spine, and a fallback for a joint without enough points of its own.
    if (i <= B.head || !BACK.includes(i)) spots[i].forEach((l, a) => {
      const s = Float32Array.from(l).sort(), n = s.length, lo = few ? -0.1 * at[0].y : s[Math.floor(0.02 * n)], hi = few ? -lo : s[Math.ceil(0.98 * n) - 1]
      egg[o + a] = (lo + hi) / 2; egg[o + 3 + a] = (hi - lo) / 2
    })
    if (!few && i < B.neck) {
      const R = relief[i] = new Float32Array(2 * PATCHES * PATCHES)
      for (let j = 0; j < x.length; j++) { const k = patch(egg, o, x[j], y[j]); R[2 * k] = Math.max(R[2 * k], z[j]); R[2 * k + 1] = Math.min(R[2 * k + 1], z[j]) }
    }
    if (i <= B.head) {
      const low = egg[o + 1] - egg[o + 4], more = -(egg[o + 3] + egg[o + 5]) / 2 - low
      if (more > 0) { egg[o + 1] += more / 2; egg[o + 4] -= more / 2 }
    }
    const end = i === B.handL || i === B.handR || i === B.footL || i === B.footR || i === B.toeL || i === B.toeR
    if (few || !end && !TRUNK.includes(i)) continue
    const ends = outside(spots[i], i >= B.head && !end)
    if (i === B.head || end) {
      const points = new Float32Array(3 * ends.size)
      let j = 0
      for (const k of ends) { points[j++] = x[k]; points[j++] = y[k]; points[j++] = z[k] }
      if (end) { extremes[i] = points; continue }
      head = points
    }
    for (const j of ends) {
      const weights = i === B.head ? [i, 1] : links[i][j]; let total = 0
      for (let r = 1; r < weights.length; r += 2) total += weights[r]
      if (total < 0.32) continue // belongs mainly to a limb, not the load-bearing trunk
      // Number of influences, then for each one the joint, weight and weighted offset.
      shell.push(weights.length / 2)
      for (let r = 0; r < weights.length; r += 2) {
        const a = weights[r], w = weights[r + 1] / total, X = x[j] + at[i].x - at[a].x, Y = y[j] + at[i].y - at[a].y, Z = z[j] + at[i].z - at[a].z
        radius[a] = Math.max(radius[a], Math.hypot(X, Y, Z))
        shell.push(a, w, w * X, w * Y, w * Z)
      }
    }
  }
  return { head, egg, relief, radius, seat: seatOf(patches, at), shell: Float32Array.from(shell), extremes }
}

/** A body at rest, and the bones of the model that belong to it. Made while the model still stands as it was stored. */
export class Build {
  readonly bones: readonly (Object3D | undefined)[]; /** What each really hangs on: the next one above it that has a bone. */ private readonly over: readonly number[]
  /** Each joint from the one it hangs on, in metres. */ readonly off = new Float32Array(N * 3)
  readonly hip = new Vector3(); readonly size: BodyPose['size']; /** How high the balls of the feet are when he stands, and the ankles. */ readonly toe: number; readonly ankle: number
  /** Bodies of the same build have the same one. */ readonly kind: string
  /** Metres that 1 in a table is worth for the hips of this body: clips tell tenths of a millimetre for one of the family's own size. */ readonly unit: number
  /** What a corner of its skin, as that was stored, has to be multiplied with to give its height over the soles when the body stands at rest. */ readonly tall = new Vector4(0, 1, 0, 0)
  /** Ball to tip, wrist to fingertips, depth of the palm and radius at the elbow. */
  readonly front: number; readonly fingers: number; readonly palm: number; readonly elbow: number
  private readonly shape: Shape
  /** The same outer points used for ground contact also keep a helmet off walls. */
  get head() { return this.shape.head }
  /** Outer points of a hand, boot or head, in the joint's axes. */
  outline(i: number) { return i === B.head ? this.shape.head : this.shape.extremes[i] }
  /** Distance from the wrist to the outside of the glove. The thumb
   * and fingertips matter when the fingers tilt towards a wall. */
  glove(i: number, x: number, y: number) {
    const points = this.shape.extremes[i]
    if (!points) return this.palm
    let reach = 0
    for (let j = 0; j < points.length; j += 3) reach = Math.max(reach, points[j] * x + points[j + 1] * y)
    return reach
  }
  /** Rotation of the head bone, including the model's own bind orientation. */
  headBone(p: BodyPose, out: Quaternion) { return this.turned(p, B.head, out) }
  /** The same of any bone. */
  turned(p: BodyPose, i: number, out: Quaternion) { return out.fromArray(p.G, 4 * i).multiply(_q.fromArray(this.rest, 4 * i)) }
  /** A place on the skin of a bone, on the side of it that way says, in the axes of the resting body and from its joint. along: of an arm or a leg, how far down it is to the next joint. */
  skin(i: number, way: V3, along: number, out: Vector3) {
    const { x, y, z } = way, r = (LIMBS[i] ?? 0) * this.hip.y; if (r) { out.fromArray(this.off, i * 3 + 3).multiplyScalar(along); return out.set(out.x + x * r, out.y + y * r, out.z + z * r) }
    const { egg: e } = this.shape, o = i * 6, a = e[o + 3], b = e[o + 4], c = e[o + 5], l = Math.sqrt((x * a) ** 2 + (y * b) ** 2 + (z * c) ** 2) || 1; out.fromArray(e, o); out.set(out.x + x * a * a / l, out.y + y * b * b / l, out.z + z * c * c / l)
    const R = Math.abs(z) > 0.5 ? this.shape.relief[i] : undefined; if (R) { const k = 2 * patch(e, o, out.x, out.y); out.z = z < 0 ? Math.min(out.z, R[k + 1]) : Math.max(out.z, R[k]) } return out
  }
  headCenter(out: Vector3) { return out.fromArray(this.shape.egg, B.head * 6) }
  /** How each bone is turned at rest, and the turn of what carries it, undone. */ private readonly rest = new Float32Array(N * 4); private readonly undo = new Float32Array(N * 4)
  /** From metres to the numbers of what carries the hips. */ private readonly into = new Matrix4()
  constructor(rig: Rig, find: (bone: number) => Object3D | undefined, root: Object3D, round: number, skin?: Object3D) {
    const own: Record<string, string> = rig.info?.bones ?? {}, at = ROLES.map(() => new Vector3())
    // Worked out from the root on, not from the world: so it is the same to the bit for all who have this model, wherever they are made.
    const within = (o: Object3D | null) => { _m.identity(); for (; o && o !== root; o = o.parent) { o.updateMatrix(); _m.premultiply(o.matrix) } return _m }
    // Toys have fewer bones than we count: one that stands for two belongs to the first of them.
    this.bones = ROLES.map((r) => {
      const b = find(rig.index.get(own[r]) ?? rig.bones[r] ?? -1)
      // On a toy the weapon socket is a child of the glove. Turn the
      // joint carrying the skin, so the fingers and the weapon move together.
      const slot = (r === 'handL' || r === 'handR') && b?.name.startsWith('handslot_')
      return slot && b?.parent?.name.startsWith('hand_') ? b.parent : b
    }).map((b, i, all) => b && all.indexOf(b) < i ? undefined : b); this.over = UP.map((on) => { while (on > 0 && !this.bones[on]) on = UP[on]; return on })
    this.bones.forEach((b, i) => {
      if (!b) { this.rest[i * 4 + 3] = this.undo[i * 4 + 3] = 1; if (i) at[i].copy(at[UP[i]]); return }
      within(b.parent).decompose(_v, _q, _w); _q.invert().toArray(this.undo, i * 4); within(b).decompose(at[i], _q, _w); _q.toArray(this.rest, i * 4)
    })
    // What has no bone turns about the place of the next one that has: so the pose stands where the bones do.
    for (let i = 1; i < N - 1; i++) if (!this.bones[i] && UP[i + 1] === i) at[i].copy(at[i + 1]); for (let i = 1; i < N; i++) _v.copy(at[i]).sub(at[UP[i]]).toArray(this.off, i * 3)
    this.hip.copy(at[0]); this.into.copy(within(this.bones[0]?.parent ?? null)).invert()
    this.toe = at[B.toeL].y; this.ankle = at[B.footL].y; let high = rig.info?.hips ?? 0; if (!high) { const p = new Vector3(), line: number[] = []; for (let i = rig.index.get(own.hips) ?? rig.bones.hips; i >= 0; i = rig.parent[i]) line.push(i); for (const i of line) p.applyQuaternion(_q.fromArray(rig.restQ, i * 4)).add(_v.fromArray(rig.restP, i * 3)); high = p.applyQuaternion(rig.baseQ).add(rig.baseP).y } this.unit = 1e-4 * this.hip.y / (high || 1)
    const far = (a: number, b: number, c: number) => at[a].distanceTo(at[b]) + at[b].distanceTo(at[c]), leg = (a: number) => far(a, a + 1, a + 2)
    this.size = { handL: leg(B.armL), handR: leg(B.armR), footL: leg(B.thighL), footR: leg(B.thighR), hip: this.hip.y, shoulder: at[B.armL].y, wide: Math.abs(at[B.armL].x), round }; this.kind = [...this.off, this.hip.y].join()
    let done = false; skin?.traverse((o) => { const m = o as SkinnedMesh, i = done || !m.isSkinnedMesh ? -1 : m.skeleton.bones.findIndex((b) => b.name === this.bones[0]?.name); if (i < 0) return; done = true; const e = within(this.bones[0]!).multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements; this.tall.set(e[1], e[5], e[9], e[13]) })
    const key = skin ?? rig
    let all = shapes.get(key); if (!all) shapes.set(key, all = new Map()); let shape = all.get(this.kind)
    if (!shape) all.set(this.kind, shape = shapeOf(skin, (n) => find(rig.index.get(n) ?? -1), this.bones, at, within))
    this.shape = shape
    const { egg } = shape, t = B.toeL * 6, a = B.handL * 6
    this.front = Math.max(0.095 * this.hip.y, egg[t + 2] + egg[t + 5])
    this.fingers = Math.max(0.2 * this.hip.y, egg[a] + egg[a + 3])
    this.palm = Math.max(0.035 * this.hip.y, egg[a + 4] - egg[a + 1])
    const e = B.forearmL * 6
    this.elbow = Math.max(0.125 * this.size.handL, 0.055 * this.hip.y, egg[e + 4] + Math.abs(egg[e + 1]), egg[e + 5] + Math.abs(egg[e + 2]))
  }
  /** How far the joint reaches towards the floor. For the trunk, also express
   * the floor in each bone's frame so the weighted points take only dot products. */
  private extent(G: Float32Array, i: number, x: number, y: number, z: number) {
    const { egg: e, extremes } = this.shape, o = i * 6, q = i * 4, a = -G[q], b = -G[q + 1], c = -G[q + 2], w = G[q + 3], k = 2 * (b * z - c * y), l = 2 * (c * x - a * z), m = 2 * (a * y - b * x), X = x + w * k + b * m - c * l, Y = y + w * l + c * k - a * m, Z = z + w * m + a * l - b * k, u = e[o + 3] * X, v = e[o + 4] * Y, t = e[o + 5] * Z
    let far = e[o] * X + e[o + 1] * Y + e[o + 2] * Z + Math.sqrt(u * u + v * v + t * t)
    if (!extremes[i]) { plane[q + 1] = X; plane[q + 2] = Y; plane[q + 3] = Z }
    else { const p = extremes[i]; for (let j = 0; j < p.length; j += 3) far = Math.max(far, p[j] * X + p[j + 1] * Y + p[j + 2] * Z) }
    return far
  }
  /** How far the trunk must move to clear a plane. For a floor, sy = 1 gives the vertical rise. A unit wall normal gives the horizontal shift. */
  lift(p: BodyPose, floor: number, sx: number, sz: number, sy = 1) {
    const { P, G } = p, { shell, radius } = this.shape, scale = Math.sqrt(sy * sy + sx * sx + sz * sz)
    let up = 0, close = false
    for (const i of TRUNK) {
      const o = 3 * i, deep = floor - sy * P[o + 1] - sx * P[o] - sz * P[o + 2]
      if (deep + radius[i] * scale > 0) close = true
      plane[4 * i] = deep
      up = Math.max(up, deep + this.extent(G, i, -sx, -sy, -sz))
    }
    // No point can reach farther from its joint than its radius. Most steps finish here.
    if (!close) return up
    return this.support(shell, up)
  }
  /** On a slide the weight rests on the seat. A rigid outline around the
   * standing pelvis would hold a suit of armour above the ground. */
  seat(p: BodyPose, floor: number, sx: number, sz: number) {
    if (!this.shape.seat.length) return this.lift(p, floor, sx, sz)
    const { P, G } = p
    for (const i of SEAT) {
      plane[4 * i] = floor - P[3 * i + 1] - sx * P[3 * i] - sz * P[3 * i + 2]
      this.extent(G, i, -sx, -1, -sz)
    }
    return this.support(this.shape.seat, 0)
  }
  private support(shell: Float32Array, up: number) {
    for (let j = 0; j < shell.length;) {
      let depth = 0
      for (let n = shell[j++]; n > 0; n--, j += 5) {
        const o = 4 * shell[j]
        depth += shell[j + 1] * plane[o] + shell[j + 2] * plane[o + 1] + shell[j + 3] * plane[o + 2] + shell[j + 4] * plane[o + 3]
      }
      up = Math.max(up, depth)
    }
    return up
  }
  /** Lowest point of the boot along a surface normal in the axes of the
   * model. For a slope (sx, 1, sz) this gives the height of the lower end. */
  sole({ P, G }: BodyPose, i: number, sx: number, sz: number, sy = 1) {
    const j = i * 3, { extremes } = this.shape
    const ankle = sy * P[j + 1] + sx * P[j] + sz * P[j + 2], toe = sy * P[j + 4] + sx * P[j + 3] + sz * P[j + 5]
    return Math.min(ankle - (extremes[i] ? this.extent(G, i, -sx, -sy, -sz) : this.ankle), toe - (extremes[i + 1] ? this.extent(G, i + 1, -sx, -sy, -sz) : this.toe))
  }
  wrist(G: Float32Array, i: number, sx: number, sz: number) { return Math.max(this.palm * 0.82, this.extent(G, i, -sx, -1, -sz)) }
  /** Is there everything that this kind of pose needs? */
  get whole() { return [B.hips, B.chest, B.head, B.armL, B.forearmL, B.handL, B.armR, B.forearmR, B.handR, B.thighL, B.calfL, B.footL, B.thighR, B.calfR, B.footR].every((i) => this.bones[i]) }
  /** Writes a pose into the bones, by its turns in the space of the model. */
  write(p: Pose) {
    const { G } = p
    // Straight into the numbers of each turn: else three.js would work out the three angles of every bone as well, and nobody reads those.
    for (let i = 0; i < N; i++) { const b = this.bones[i]; if (!b) continue; if (i) { from(G, this.over[i], G, i, _t, 0); mul(this.undo, i, _t, 0, _t, 0) } else mul(this.undo, 0, G, 0, _t, 0); mul(_t, 0, this.rest, i, _t, 0); const t = b.quaternion as unknown as { _x: number; _y: number; _z: number; _w: number }; t._x = _t[0]; t._y = _t[1]; t._z = _t[2]; t._w = _t[3] }
    this.bones[0]!.position.set(p.P[0], p.P[1], p.P[2]).applyMatrix4(this.into)
  }
}
const _t = new Float32Array(4), _a = new Float32Array(4), _c = new Float32Array(4), _s = new Float32Array(4)

export class Pose implements BodyPose {
  gait?: Footfall
  readonly n = N; readonly q = new Float32Array(N * 4); readonly hip = new Vector3(); readonly G = new Float32Array(N * 4); readonly P = new Float32Array(N * 3); readonly at = new Float32Array(16); readonly size: BodyPose['size']
  constructor(readonly build: Build) { this.size = build.size; for (let i = 0; i < N; i++) this.q[i * 4 + 3] = this.G[i * 4 + 3] = 1 }
  copy(p: Pose) { this.q.set(p.q); this.hip.copy(p.hip); return this }
  /**
   * Turns bone i and all that hangs on it about the joint in which it hangs, in the space of the model: by a turn (x y z w). Only G and P know of it.
   * All that hangs on a bone stands behind it in a row, up to LAST.
   */
  turn(i: number, x: number, y: number, z: number, w: number) {
    const { G, P } = this, o = i * 3, X = P[o], Y = P[o + 1], Z = P[o + 2]; _t[0] = x; _t[1] = y; _t[2] = z; _t[3] = w
    for (let j = i; j <= LAST[i]; j++) { mul(_t, 0, G, j, G, j); if (j === i) continue; const k = j * 3, vx = P[k] - X, vy = P[k + 1] - Y, vz = P[k + 2] - Z, tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); P[k] = X + vx + w * tx + y * tz - z * ty; P[k + 1] = Y + vy + w * ty + z * tx - x * tz; P[k + 2] = Z + vz + w * tz + x * ty - y * tx }
  }
  /** The place of one bone from the one it hangs on. */ hang(i: number) { hang(this.G, this.P, this.build.off, i) }
  /** The turns in the parent again, after bones were turned in the space of the model. */
  settle(bones: readonly number[]) { const { q, G } = this; for (let k = 0; k < bones.length; k++) { const i = bones[k]; if (i) from(G, UP[i], G, i, q, i); else { q[0] = G[0]; q[1] = G[1]; q[2] = G[2]; q[3] = G[3] } } }
  /** Turns and places in the space of the model, from the turns in the parent. Without a list: all. */
  stand(bones: readonly number[] = ALL) {
    const { q, G, P } = this, { off } = this.build
    for (let k = 0; k < bones.length; k++) { const i = bones[k]; if (!i) { G[0] = q[0]; G[1] = q[1]; G[2] = q[2]; G[3] = q[3]; P[0] = this.hip.x; P[1] = this.hip.y; P[2] = this.hip.z } else { mul(G, UP[i], q, i, G, i); hang(G, P, off, i) } }
  }
}
const ALL = ROLES.map((_, i) => i)
/** The place of a joint from the one it hangs on. */
function hang(G: Float32Array, P: Float32Array, off: Float32Array, i: number) {
  const k = UP[i], e = k * 4, x = G[e], y = G[e + 1], z = G[e + 2], w = G[e + 3], o = i * 3, u = k * 3, vx = off[o], vy = off[o + 1], vz = off[o + 2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx)
  P[o] = P[u] + vx + w * tx + y * tz - z * ty; P[o + 1] = P[u + 1] + vy + w * ty + z * tx - x * tz; P[o + 2] = P[u + 2] + vz + w * tz + x * ty - y * tx
}

/**
 * Two bones, a and the one after it, bend so that joint c comes to a place in the space of the model: a hand, a foot. The whole triangle turns
 * with the line from its first joint to its last, so that a knee stays on its side; a limb that is straight, or that is to be bent so (always),
 * bends to the side of (bx, by, bz). c keeps its turn. Returns how many metres were missing.
 */
export function reach(p: BodyPose & { build: Build }, a: number, x: number, y: number, z: number, bx: number, by: number, bz: number, always = false): number {
  const { G, P } = p, { off } = p.build, b = a + 1, c = a + 2, A = a * 3, M = b * 3, C = c * 3, l1 = Math.sqrt(off[M] * off[M] + off[M + 1] * off[M + 1] + off[M + 2] * off[M + 2]), l2 = Math.sqrt(off[C] * off[C] + off[C + 1] * off[C + 1] + off[C + 2] * off[C + 2])
  let dx = x - P[A], dy = y - P[A + 1], dz = z - P[A + 2]; const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, d = Math.min(Math.max(far, Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.992); dx /= far; dy /= far; dz /= far
  const kx = P[M] - P[A], ky = P[M + 1] - P[A + 1], kz = P[M + 2] - P[A + 2]; let px = bx, py = by, pz = bz
  if (!always) {
    // The side on which the middle joint was, turned along with the line; near a straight limb more and more the side that is asked for.
    let ex = P[C] - P[A], ey = P[C + 1] - P[A + 1], ez = P[C + 2] - P[A + 2]; const e = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1); ex *= e; ey *= e; ez *= e; const u = kx * ex + ky * ey + kz * ez; let sx = kx - ex * u, sy = ky - ey * u, sz = kz - ez * u; const v = bx * ex + by * ey + bz * ez, r = Math.max(0, 1 - Math.sqrt(sx * sx + sy * sy + sz * sz) / (0.08 * l1)) * 0.08 * l1
    sx += (bx - ex * v) * r; sy += (by - ey * v) * r; sz += (bz - ez * v) * r; arc(ex, ey, ez, dx, dy, dz); const X = _t[0], Y = _t[1], Z = _t[2], W = _t[3], tx = 2 * (Y * sz - Z * sy), ty = 2 * (Z * sx - X * sz), tz = 2 * (X * sy - Y * sx); px = sx + W * tx + Y * tz - Z * ty; py = sy + W * ty + Z * tx - X * tz; pz = sz + W * tz + X * ty - Y * tx
  }
  const v = px * dx + py * dy + pz * dz; px -= dx * v; py -= dy * v; pz -= dz * v; const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sin = Math.sqrt(1 - cos * cos) / (Math.sqrt(px * px + py * py + pz * pz) || 1)
  arc(kx / l1, ky / l1, kz / l1, dx * cos + px * sin, dy * cos + py * sin, dz * cos + pz * sin); mul(_t, 0, G, a, G, a); mul(_t, 0, G, b, G, b); hang(G, P, off, b); hang(G, P, off, c)
  const nx = P[A] + dx * d - P[M], ny = P[A + 1] + dy * d - P[M + 1], nz = P[A + 2] + dz * d - P[M + 2], n = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); arc((P[C] - P[M]) / l2, (P[C + 1] - P[M + 1]) / l2, (P[C + 2] - P[M + 2]) / l2, nx * n, ny * n, nz * n); mul(_t, 0, G, b, G, b); hang(G, P, off, c)
  if (always && (a === B.thighL || a === B.thighR)) {
    // In a deep fold the thigh can point almost opposite to where it started. The
    // shortest rotation to that direction alone can leave the knee facing backwards.
    const ax = py * dz - pz * dy, ay = pz * dx - px * dz, az = px * dy - py * dx
    if (ax * ax + ay * ay + az * az > 1e-6) {
      hinge(G, a, dx * cos + px * sin, dy * cos + py * sin, dz * cos + pz * sin, ax, ay, az)
      hinge(G, b, nx * n, ny * n, nz * n, ax, ay, az)
    }
  }
  return Math.max(0, far - d)
}
/** Roll a leg bone about its own direction d until its side agrees with the knee
 * axis a. Both joints stay put. The angle needs only the projection normal to d. */
function hinge(G: Float32Array, i: number, dx: number, dy: number, dz: number, ax: number, ay: number, az: number) {
  const j = i * 4, qx = G[j], qy = G[j + 1], qz = G[j + 2], qw = G[j + 3]
  const x = 1 - 2 * (qy * qy + qz * qz), y = 2 * (qx * qy + qw * qz), z = 2 * (qx * qz - qw * qy)
  const turn = Math.atan2((y * az - z * ay) * dx + (z * ax - x * az) * dy + (x * ay - y * ax) * dz, x * ax + y * ay + z * az) / 2, s = Math.sin(turn)
  _t[0] = dx * s; _t[1] = dy * s; _t[2] = dz * s; _t[3] = Math.cos(turn); mul(_t, 0, G, i, G, i)
}
/** Radians a toe can hinge back while the heel comes up. */
export const TOE_BEND = 1.37
/** Toes or fingers that point into the ground, whose way out is (nx, ny, nz), are bent up onto it. room: how high their joint is over it, in lengths of theirs. side: toes point ahead at rest (0), a left hand to the left (1), a right one to the right (-1). Returns radians of toe flexion. */
export function flatten(G: Float32Array, i: number, nx: number, ny: number, nz: number, room: number, side = 0) {
  const o = i * 4, x = G[o], y = G[o + 1], z = G[o + 2], w = G[o + 3], fx = side ? side * (1 - 2 * (y * y + z * z)) : 2 * (x * z + w * y), fy = side ? side * 2 * (x * y + w * z) : 2 * (y * z - w * x), fz = side ? side * 2 * (x * z - w * y) : 1 - 2 * (x * x + y * y), into = fx * nx + fy * ny + fz * nz, t = -into - Math.max(0, room); if (side ? t <= 0 : into >= 0 || room > 3.5) return 0
  if (!side) {
    // The toes hinge about the width of the shoe. Projecting onto the floor reverses their
    // direction when the foot crosses vertical, and can collapse to zero under a raised heel.
    const up = 2 * (x * y - z * w) * nx + (1 - 2 * (x * x + z * z)) * ny + 2 * (y * z + x * w) * nz
    const length = Math.sqrt(up * up + into * into); if (length < 1e-5) return 0
    // Begin bending before the tip hits. An exact projection changes abruptly
    // as a nearly vertical boot leaves the ground. A prone foot points back.
    const pitch = Math.atan2(-into, up), space = Math.max(0, room) / length
    const flex = Math.max(0, 1 - space / (2 * pitch)), back = Math.min(1, (Math.PI - pitch) / 0.78)
    const a = -0.5 * Math.min(TOE_BEND, pitch * flex * flex * back)
    const s = Math.sin(a), c = Math.cos(a)
    G[o] = x * c + w * s; G[o + 1] = y * c + z * s; G[o + 2] = z * c - y * s; G[o + 3] = w * c - x * s
    return -2 * a
  }
  const rx = fx - nx * into, ry = fy - ny * into, rz = fz - nz * into, r = Math.max(0, room), len = rx * rx + ry * ry + rz * rz
  if (len < 1e-9) return 0
  const l = Math.sqrt(Math.max(0, 1 - r * r) / len)
  arc(fx, fy, fz, rx * l - nx * r, ry * l - ny * r, rz * l - nz * r); mul(_t, 0, G, i, G, i)
  return 0
}
/** Turns a bone, in the space of the model, by the shortest turn that takes a into b. They are as long as each other. */
export function swing(G: Float32Array, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) { const l = 1 / (Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1), k = Math.sqrt(l); arc(ax * k, ay * k, az * k, bx * k, by * k, bz * k); mul(_t, 0, G, i, G, i) }
/** The shortest turn from one way to another, into _t. */
function arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + ax * bx + ay * by + az * bz; if (w < 1e-6) { _t[0] = 1; _t[1] = _t[2] = _t[3] = 0; return } const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); _t[0] = x * l; _t[1] = y * l; _t[2] = z * l; _t[3] = w * l
}

/**
 * The chest stands as its own clip has it, whatever the hips under it do: the difference is spread over the spine. under: the turn of the hips in the clip that the trunk comes from.
 * lean: radians that it is bent ahead beyond that, while his arms hang and his head looks as they did; sway: the share of its leaning to the sides that is left;
 * twist: radians that his shoulders come round to his left, while he looks where he looked; tip: that all of him over his hips leans to his right, his head half as far.
 */
export function bear(p: Pose, under: ArrayLike<number>, lean = 0, sway = 1, twist = 0, tip = 0) {
  const { q } = p; _s[0] = _a[0] = q[0]; _s[1] = _a[1] = q[1]; _s[2] = _a[2] = q[2]; _s[3] = _a[3] = q[3]; for (let j = 0; j < 4; j++) _c[j] = under[j]
  if (sway < 1) { for (let j = 0; j < 4; j++) _t[j] = under[j]; for (let i = 1; i < 4; i++) mul(_t, 0, q, i, _t, 0); const [x, y, z, w] = _t; roll(_c, 0, 0, (1 - sway) * Math.atan2(2 * (x * y - w * z), 1 - 2 * (x * x + z * z))) } if (lean) { roll(_a, 0, lean, 0); roll(_c, 0, lean, 0); roll(q, B.armL, -lean, 0); roll(q, B.armR, -lean, 0); roll(q, B.neck, -lean / 2, 0); roll(q, B.head, -lean / 2, 0) }
  for (let i = 1; i < 4; i++) { mul(_a, 0, q, i, _a, 0); mul(_c, 0, q, i, _c, 0); blend(_a, 0, _c, 0, i / 3, _t, 0); if (twist) about(_t, 1, twist * i / 3); if (tip) about(_t, 2, tip * i / 3); from(_s, 0, _t, 0, q, i); _s.set(_t) }
  if (twist || tip) for (const i of [B.neck, B.head]) { mul(_s, 0, q, i, _t, 0); about(_t, 1, -twist / 2); about(_t, 2, -tip / 4); from(_s, 0, _t, 0, q, i); _s.set(_t) }
}
/** Turns a turn that stands by itself about an axis of the world: 1 upright, 2 ahead. */
export function about(t: Float32Array, axis: 1 | 2, a: number) { _r[0] = _r[1] = _r[2] = 0; _r[axis] = Math.sin(a / 2); _r[3] = Math.cos(a / 2); mul(_r, 0, t, 0, t, 0) }
/** Turns a bone, seen from what it hangs on, by so many radians ahead (x) or to its right side (z). */
export function roll(q: Float32Array, i: number, x: number, z: number) { const a = x || z; _r[0] = x ? Math.sin(a / 2) : 0; _r[1] = 0; _r[2] = x ? 0 : Math.sin(a / 2); _r[3] = Math.cos(a / 2); mul(_r, 0, q, i, q, i) } const _r = new Float32Array(4)
/** The four pictures around a moment, and how much each counts: a curve through all of them, without a kink, so that a clip of 30 pictures a second goes evenly at 144 and in slow motion. */
const four = new Int32Array(4), much = new Float64Array(4)
function around(T: Table, x: number, w: number) {
  const n = T.frames - 1, at = (x < 0 ? 0 : x > 1 ? 1 : x) * n, f = Math.min(n - 1, at | 0), u = at - f, v = u * u, c = v * u
  four[0] = f > 0 ? f - 1 : T.loop ? n - 1 : 0; four[1] = f; four[2] = f + 1; four[3] = f + 2 <= n ? f + 2 : T.loop ? 1 : n; much[0] = (v - 0.5 * (c + u)) * w; much[1] = (1.5 * c - 2.5 * v + 1) * w; much[2] = (2 * v - 1.5 * c + 0.5 * u) * w; much[3] = 0.5 * (c - v) * w
}
/** Adds a share of a clip to the turns of some bones. x: how far through it, 0..1. The first one replaces what is there; norm() them after the last. */
export function sample(T: Table, x: number, w: number, q: Float32Array, bones: readonly number[], first: boolean) {
  around(T, x, w / 32767); const S = T.q, A = four[0] * N * 4, B_ = four[1] * N * 4, C = four[2] * N * 4, D = four[3] * N * 4, a = much[0], b = much[1], c = much[2], d = much[3]
  for (let k = 0; k < bones.length; k++) {
    const o = bones[k] * 4, i = A + o, j = B_ + o, l = C + o, m = D + o, X = S[i] * a + S[j] * b + S[l] * c + S[m] * d, Y = S[i + 1] * a + S[j + 1] * b + S[l + 1] * c + S[m + 1] * d, Z = S[i + 2] * a + S[j + 2] * b + S[l + 2] * c + S[m + 2] * d, W = S[i + 3] * a + S[j + 3] * b + S[l + 3] * c + S[m + 3] * d
    if (first) { q[o] = X; q[o + 1] = Y; q[o + 2] = Z; q[o + 3] = W } else { const s = q[o] * X + q[o + 1] * Y + q[o + 2] * Z + q[o + 3] * W < 0 ? -1 : 1; q[o] += X * s; q[o + 1] += Y * s; q[o + 2] += Z * s; q[o + 3] += W * s }
  }
}
/** The same for the place of the hips. w: the share, times what a number of the table is worth on this body (Build.unit). */
export function sampleHip(T: Table, x: number, w: number, hip: V3, first: boolean) {
  around(T, x, w); if (first) hip.x = hip.y = hip.z = 0; for (let k = 0; k < 4; k++) { const f = four[k] * 3, m = much[k]; hip.x += T.hip[f] * m; hip.y += T.hip[f + 1] * m; hip.z += T.hip[f + 2] * m }
}
/** Turns hips and their place about the middle of him, to his left. */
export function swivel(q: Float32Array, hip: Vector3, turn: number) { if (!turn) return; const c = Math.cos(turn / 2), s = Math.sin(turn / 2), x = q[0], y = q[1], z = q[2], w = q[3], C = Math.cos(turn), S = Math.sin(turn), X = hip.x, Z = hip.z; q[0] = c * x + s * z; q[1] = c * y + s * w; q[2] = c * z - s * x; q[3] = c * w - s * y; hip.x = X * C + Z * S; hip.z = Z * C - X * S }
