// The arms one sees in first person: one rigged arm, mirrored for the left, whose fingers close until they touch what they hold.
import { Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector2, Vector3, type Bone, type BufferGeometry } from 'three'
import type { Game } from '../game'
import type { Character } from '../char/character'
import { canvas } from '../core/canvas'
import { Kept, nameOf } from '../core/kept'
import { toColor, type Tint } from '../core/math'

export interface SleeveOptions {
  /** Colour of the sleeves, or false for bare arms. Default: what the character wears. */ sleeve?: Tint | false
  /** Colour of leather gloves, or false for bare hands. Default false, dark gloves for soldiers and the like. */ glove?: Tint | false
  /** Colour of the skin. Default the character's own. */ skin?: Tint
}
/** Bend of the three joints of a finger, and how far it is spread. */
export type Bend = [number, number, number, number]
/** Thumb, index, middle, ring, little. */
export type Fingers = Bend[]
const flat = (t: Bend, f: Bend): Fingers => [t, f, f, f, f].map((x) => [...x] as Bend)
export const POSE = {
  open: [[0.05, 0.05, 0.05, 0], [0.12, 0.18, 0.12, 0.06], [0.1, 0.16, 0.1, 0.01], [0.13, 0.2, 0.12, -0.03], [0.2, 0.24, 0.14, -0.1]] as Fingers,
  rest: [[0.2, 0.2, 0.2, 0], [0.35, 0.5, 0.25, 0.03], [0.45, 0.6, 0.3, 0], [0.55, 0.7, 0.35, -0.02], [0.6, 0.75, 0.4, -0.06]] as Fingers,
  fist: flat([0.55, 0.6, 0.7, 0], [1.35, 1.6, 0.9, 0]), /** One finger stays straight. */ point: [[0.6, 0.6, 0.6, 0], [0.04, 0.06, 0.04, 0], [1.35, 1.6, 0.9, 0], [1.35, 1.6, 0.9, 0], [1.35, 1.6, 0.9, 0]] as Fingers, /** Round a handle, or another hand. */ clasp: flat([0.45, 0.35, 0.3, 0], [0.75, 0.95, 0.5, 0]), pinch: [[0.35, 0.25, 0.3, 0], [0.75, 0.75, 0.35, 0], [0.8, 0.8, 0.4, 0], [0.95, 0.9, 0.5, 0], [1.05, 1, 0.5, 0]] as Fingers,
}
/** How a hand closes round something: to feel for it finger by finger takes a tenth of a second. */ const grips = new Kept<Fingers>(200, 'grip')
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'], THICK = [0.0095, 0.0078, 0.0078, 0.0074, 0.0066], MOST = [[0.75, 0.8, 0.95], [1.45, 1.75, 1.1], [1.5, 1.75, 1.1], [1.5, 1.75, 1.1], [1.5, 1.75, 1.1]]
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), ONE = new Vector3(1, 1, 1), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
/** Looks that are drawn, not photographed, get rounder and simpler hands. */
const DRAWN = new Set(['storybook', 'toon', 'candy', 'diorama', 'clay', 'retro', 'blueprint', 'dream'])
export const drawn = (g: Game) => DRAWN.has(g.render.lookName)

/** How a hand lies on something: where the palm is and which way it is turned, seen from the thing. The left one is given as if it were a right one in a mirror. */
export interface Hold { pos: Vector3; quat: Quaternion; fingers: Fingers }
/** From the directions the palm faces and the thumb points. */
export function turned(palm: [number, number, number], thumb: [number, number, number]) { const x = new Vector3(...palm).normalize(), y = new Vector3(...thumb); y.addScaledVector(x, -y.dot(x)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y))) }

export class Arm {
  readonly root = new Group(); private bones: Record<string, Bone> = {}; private rest: Record<string, Quaternion> = {}; private long: Record<string, number> = {}; private palm = new Matrix4(); private body?: SkinnedMesh
  readonly now: Fingers = POSE.rest.map((x) => [...x] as Bend); readonly want: Fingers = POSE.rest.map((x) => [...x] as Bend)
  constructor(readonly g: Game, readonly left: boolean, o: SleeveOptions & { glove?: Tint | false }, toy: boolean) {
    const src = g.assets.model('first_person_hands', 'the hands in first person').root, copy = src.clone(true), byName = new Map<string, Object3D>(); copy.traverse((n) => byName.set(n.name, n)); copy.updateMatrixWorld(true)
    copy.traverse((n) => { if ((n as Bone).isBone) { this.bones[n.name] = n as Bone; this.rest[n.name] = n.quaternion.clone(); this.long[n.name] = n.userData.long ?? 0.02 } })
    this.palm.copy(this.bones.hand.matrixWorld); const col = (t: Tint | false | undefined, d: Tint) => toColor(t || d, new Color()), skin = col(o.skin, '#c98f6e'), sleeve = o.sleeve === false ? null : col(o.sleeve, '#3b4450'), glove = o.glove ? col(o.glove, '#2a2724') : null
    const real = !toy && g.assets.has('texture', 'hands/skin'), show: SkinnedMesh[] = [], made: [string, MeshStandardMaterial][] = []
    const mat = (tex: string, color: Color, rough: number, bump: number) => { const m = new MeshStandardMaterial({ color, roughness: rough, metalness: 0 }); if (real) { m.map = g.assets.texture('hands/' + tex); m.normalMap = g.assets.texture(`hands/${tex}_n`); m.normalScale = new Vector2(bump, -bump) } made.push([tex, m]); return m }
    for (const n of ['skin_mesh', 'sleeve_mesh', 'toy_mesh']) {
      const from = src.getObjectByName(n) as SkinnedMesh, me = byName.get(n) as SkinnedMesh; if (!me) continue; if ((n === 'toy_mesh') === real || (n === 'sleeve_mesh' && (!real || !sleeve))) { me.removeFromParent(); continue }
      me.skeleton = from.skeleton.clone(); me.skeleton.bones = from.skeleton.bones.map((b) => this.bones[b.name]); me.bind(me.skeleton, me.bindMatrix); me.geometry = longer(from.geometry, me.skeleton.boneInverses[me.skeleton.bones.findIndex((b) => b.name === 'arm')], me.bindMatrix, me.skeleton.bones.findIndex((b) => b.name === 'arm'), this.long.arm); show.push(me)
      if (n === 'skin_mesh') { this.body = me; if (glove) { me.geometry = swell(me.geometry, 0.0013 / _a.setFromMatrixColumn(me.skeleton.boneInverses[0], 0).length()); me.material = mat('glove', glove.clone().multiplyScalar(1.45), 0.72, 1) } else me.material = mat('skin', skin.clone().multiplyScalar(1.12), 0.58, 0.85) }
      else if (n === 'sleeve_mesh') { const m = mat('sleeve', sleeve!.clone().multiplyScalar(1.25), 0.92, 1.1); m.side = DoubleSide; me.material = m }
      else { this.body = me; me.geometry = twoTone(me.geometry, glove ?? skin, sleeve ?? skin); const m = mat('toy', new Color('#ffffff'), 0.8, 0); m.vertexColors = true; me.material = m }
    }
    for (const m of show) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 5 }
    this.root.add(copy); if (left) this.root.scale.x = -1; this.root.name = left ? 'left_arm' : 'right_arm'
  }
  /** Puts the hand somewhere and lets the forearm come from the elbow. Everything as seen from the parent. */
  place(pos: Vector3, quat: Quaternion, elbow: Vector3, roll = 0) {
    const s = this.left ? -1 : 1, arm = this.bones.arm, hand = this.bones.hand; _q.set(quat.x, quat.y * s, quat.z * s, quat.w); _m.compose(_a.set(pos.x * s, pos.y, pos.z), _q, ONE).multiply(this.palm)
    const wrist = _a.setFromMatrixPosition(_m), dir = _b.set(elbow.x * s, elbow.y, elbow.z).sub(wrist).negate().normalize(), up = _c.setFromMatrixColumn(_m, 0); up.addScaledVector(dir, -up.dot(dir)).normalize(); if (roll) up.applyAxisAngle(dir, roll)
    _n.makeBasis(up, _d.crossVectors(dir, up), dir); arm.quaternion.setFromRotationMatrix(_n); arm.position.copy(wrist).addScaledVector(dir, -this.long.arm)
    // The hand turns against the forearm by whatever is left.
    hand.quaternion.copy(arm.quaternion).invert().multiply(_r.setFromRotationMatrix(_m))
  }
  /** A place on the forearm, 0 at its end and 1 at the wrist, and the way it goes there. Both as seen from the parent. */
  along(k: number, at: Vector3, way: Vector3) { const { arm } = this.bones, s = this.left ? -1 : 1; way.set(0, 0, 1).applyQuaternion(arm.quaternion); at.copy(arm.position).addScaledVector(way, this.long.arm * k); at.x *= s; way.x *= s }
  /** Puts something round the forearm that stays there: made for a ring of radius 1 about its z. */
  wrap(o: Object3D, k: number) {
    const { arm } = this.bones, skins: SkinnedMesh[] = [], to = new Matrix4(), z = this.long.arm * k, p = new Vector3(); this.root.updateMatrixWorld(true); to.copy(arm.matrixWorld).invert(); this.root.traverse((n) => { if ((n as SkinnedMesh).isSkinnedMesh) skins.push(n as SkinnedMesh) }); const x = [9, -9], y = [9, -9]
    for (const m of skins) { const { position } = m.geometry.attributes; for (let i = 0; i < position.count; i++) { m.applyBoneTransform(i, p.fromBufferAttribute(position, i)).applyMatrix4(m.matrixWorld).applyMatrix4(to); if (Math.abs(p.z - z) > 0.03) continue; x[0] = Math.min(x[0], p.x); x[1] = Math.max(x[1], p.x); y[0] = Math.min(y[0], p.y); y[1] = Math.max(y[1], p.y) } }
    if (x[1] < x[0]) return; o.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z); o.scale.set((x[1] - x[0]) / 2 + 0.003, (y[1] - y[0]) / 2 + 0.003, 1); arm.add(o)
  }
  bend(f: Fingers) { for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const n = FINGERS[i] + (k + 1), b = this.bones[n]; b.quaternion.copy(this.rest[n]).multiply(_q.setFromAxisAngle(X, f[i][k])); if (!k && f[i][3]) b.quaternion.multiply(_r.setFromAxisAngle(Y, -f[i][3])) } }
  aim(f: Fingers) { for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) this.want[i][k] = f[i][k] }
  frame(dt: number, speed = 16) { const k = 1 - Math.exp(-speed * dt); let any = false; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const d = this.want[i][j] - this.now[i][j]; if (Math.abs(d) > 1e-4) { this.now[i][j] += d * k; any = true } } if (any) this.bend(this.now) }
  /** Where a finger's joints are, seen from the palm. */
  private chain(i: number, f: Bend, out: Vector3[]) { // forward kinematics without touching the scene
    const h = _m.copy(this.palm); for (let k = 0; k < 3; k++) { const n = FINGERS[i] + (k + 1), b = this.bones[n]; _q.copy(this.rest[n]).multiply(_r.setFromAxisAngle(X, f[k])); if (!k && f[3]) _q.multiply(_r.setFromAxisAngle(Y, -f[3])); h.multiply(_n.compose(b.position, _q, ONE)); out[k].setFromMatrixPosition(h) } out[3].set(0, 0, this.long[FINGERS[i] + 3]).applyMatrix4(h); return out
  }
  /** Closes every finger round a thing until it touches: tris are its corners, nine numbers each, seen from the palm (mirrored for the left). */
  close(tris: Float32Array, o: { trigger?: Vector3; skip?: number[]; along?: boolean } = {}): Fingers {
    const hand = [...this.palm.elements]; for (const n of FINGERS) { for (let k = 1; k < 4; k++) hand.push(...this.bones[n + k].position.toArray(), ...this.rest[n + k].toArray()); hand.push(this.long[n + 3]) }
    return grips.get(nameOf(tris, hand, o.trigger?.toArray() ?? [], [-1, ...o.skip ?? [], o.along ? -2 : -3]), () => this.closes(tris, o)).map((f) => [...f] as Bend)
  }
  private closes(tris: Float32Array, o: { trigger?: Vector3; skip?: number[]; along?: boolean }): Fingers {
    const near: number[] = []; for (let i = 0; i < tris.length; i += 9) { let ok = false; for (let k = 0; k < 9 && !ok; k += 3) ok = Math.abs(tris[i + k]) < 0.12 && Math.abs(tris[i + k + 1]) < 0.12 && tris[i + k + 2] > -0.12 && tris[i + k + 2] < 0.16; if (!ok) { const lo = (a: number) => Math.min(tris[i + a], tris[i + 3 + a], tris[i + 6 + a]), hi = (a: number) => Math.max(tris[i + a], tris[i + 3 + a], tris[i + 6 + a]); ok = lo(0) < 0.09 && hi(0) > -0.09 && lo(1) < 0.09 && hi(1) > -0.09 && lo(2) < 0.13 && hi(2) > -0.09 } if (ok) near.push(i) }
    const J = [new Vector3(), new Vector3(), new Vector3(), new Vector3()], P = new Vector3(), out = POSE.open.map((x) => [...x] as Bend)
    const touches = (i: number, from: number, f: Bend) => { this.chain(i, f, J); for (let s = from; s < 3; s++) for (let k = 1; k <= 3; k++) { P.lerpVectors(J[s], J[s + 1], k / 3 - (s === 2 && k === 3 ? 0.12 : 0)); const r = THICK[i] * (s === 2 ? 0.92 : 1); if (hits(tris, near, P, r)) return s + 1 } return 0 }
    for (let i = 0; i < 5; i++) {
      const f = out[i]; if (o.skip?.includes(i)) continue; if (i === 1 && o.trigger) { this.reach(1, o.trigger, f); continue }
      if (!i && o.along) { f[0] = 0.12; f[1] = 0.1; f[2] = 0.05; continue }
      // Stretched out first; where something is in the way of that, such as a magazine, with the finger bent beforehand.
      for (const start of i ? [[-0.12, 0.02, 0.02], [-0.05, 0.8, 0.5], [0.1, 1.2, 0.8], [0.45, 1.3, 0.9]] : [[-0.12, -0.12, -0.12], [0.1, 0.1, 0.2]]) {
        f[0] = start[0]; f[1] = start[1]; f[2] = start[2]; if (touches(i, 0, f)) continue
        // Curling as a whole, as a hand does, then joint by joint from the palm outwards.
        let k = 0; for (let n = 0; n < 60 && k < 3; n++) { const step = 0.055, was = [f[0], f[1], f[2]]; if (f[k] >= MOST[i][k]) { k++; continue } f[k] += step; if (k < 2) f[k + 1] = Math.min(MOST[i][k + 1], f[k + 1] + step * 0.35); const hit = touches(i, k, f); if (hit) { f[0] = was[0]; f[1] = was[1]; f[2] = was[2]; if (hit === k + 1 || k === 2) k++; else { f[k] += step; if (touches(i, k, f)) { f[k] -= step; k++ } } } }
        if (!i || f[0] + f[1] > 0.7) break
      }
    }
    return out
  }
  /** Lays the tip of a finger on a point, seen from the palm. */
  reach(i: number, at: Vector3, f: Bend = this.want[i]) {
    const J = [new Vector3(), new Vector3(), new Vector3(), new Vector3()], t: Bend = [0, 0, 0, 0]; let best = Infinity
    for (let a = -0.15; a <= 1.3; a += 0.08) for (let b = 0.1; b <= 1.6; b += 0.1) for (let s = -0.25; s <= 0.25; s += 0.083) { t[0] = a; t[1] = b; t[2] = b * 0.55; t[3] = s; this.chain(i, t, J); const d = J[3].distanceToSquared(at) + b * 1e-6; if (d < best) { best = d; f[0] = a; f[1] = b; f[2] = b * 0.55; f[3] = s } } return Math.sqrt(best)
  }
  /** The posed hand as triangles, seen from the palm, for the other hand to close round. */
  shape(): Float32Array {
    const m = this.body!, ix = m.geometry.index!, p = m.geometry.attributes.position, to = new Matrix4(); this.root.updateMatrixWorld(true); to.multiplyMatrices(this.bones.hand.matrixWorld, _m.copy(this.palm).invert()).invert(); const pts: Vector3[] = []
    for (let i = 0; i < p.count; i++) pts.push(m.applyBoneTransform(i, new Vector3().fromBufferAttribute(p, i)).applyMatrix4(m.matrixWorld).applyMatrix4(to)); const out = new Float32Array(ix.count * 3); for (let i = 0; i < ix.count; i++) pts[ix.getX(i)].toArray(out, i * 3); return out
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((n) => { const m = n as SkinnedMesh; if (m.isSkinnedMesh) { m.skeleton.dispose(); m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose() } }) }
}
/** Light that is always on the hands and on what they hold, so that they never vanish entirely in the dark. */
export const keepLit = (o: Object3D, least: number) => o.traverse((n) => { if ((n as Mesh).isMesh) (n as any).paint = { fill: least, least } })
/** Is a ball in touch with any of these triangles? */
function hits(t: Float32Array, near: number[], p: Vector3, r: number) {
  for (const i of near) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], bx = t[i + 3], by = t[i + 4], bz = t[i + 5], cx = t[i + 6], cy = t[i + 7], cz = t[i + 8], { x, y, z } = p
    if ((ax > x + r && bx > x + r && cx > x + r) || (ax < x - r && bx < x - r && cx < x - r) || (ay > y + r && by > y + r && cy > y + r) || (ay < y - r && by < y - r && cy < y - r) || (az > z + r && bz > z + r && cz > z + r) || (az < z - r && bz < z - r && cz < z - r)) continue
    // Nearest point of a triangle, after Ericson.
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let qx = ax, qy = ay, qz = az
    if (d1 > 0 || d2 > 0) {
      const bpx = x - bx, bpy = y - by, bpz = z - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz, cpx = x - cx, cpy = y - cy, cpz = z - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz, vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4
      if (d3 >= 0 && d4 <= d3) { qx = bx; qy = by; qz = bz } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + abx * v; qy = ay + aby * v; qz = az + abz * v } else if (d6 >= 0 && d5 <= d6) { qx = cx; qy = cy; qz = cz }
      else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + acx * w; qy = ay + acy * w; qz = az + acz * w } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); qx = bx + (cx - bx) * w; qy = by + (cy - by) * w; qz = bz + (cz - bz) * w } else { const k = 1 / (va + vb + vc), v = vb * k, w = vc * k; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w }
    }
    if ((qx - x) ** 2 + (qy - y) ** 2 + (qz - z) ** 2 < r * r) return true
  } return false
}
/** Small files keep their corners as fractions: `by` counts in those. */
function swell(geo: BufferGeometry, by: number) { const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3), k = by; for (let i = 0; i < p.count; i++) { out[i * 3] = p.getX(i) + n.getX(i) * k; out[i * 3 + 1] = p.getY(i) + n.getY(i) * k; out[i * 3 + 2] = p.getZ(i) + n.getZ(i) * k } g.setAttribute('position', new Float32BufferAttribute(out, 3)); return g }
/** The forearm goes on behind the elbow, so that its end is never in the picture, on no screen. */
const long = new WeakMap<BufferGeometry, BufferGeometry>()
function longer(geo: BufferGeometry, inverse: Matrix4, bind: Matrix4, bone: number, arm: number) {
  let g = long.get(geo); if (g) return g; g = geo.clone(); const p = geo.attributes.position, j = geo.attributes.skinIndex, w = geo.attributes.skinWeight, to = new Matrix4().multiplyMatrices(inverse, bind), back = to.clone().invert(), out = new Float32Array(p.count * 3), v = new Vector3(), from = arm * 0.55
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 0; for (let q = 0; q < 4; q++) if (j.getComponent(i, q) === bone) k += w.getComponent(i, q); if (k > 0.5) { v.applyMatrix4(to); if (v.z < from) { v.z -= (from - v.z) * 1.6; v.applyMatrix4(back) } else v.fromBufferAttribute(p, i) } v.toArray(out, i * 3) }
  g.setAttribute('position', new Float32BufferAttribute(out, 3)); long.set(geo, g); return g
}
function twoTone(geo: BufferGeometry, hand: Color, arm: Color) { const g = geo.clone(), j = g.attributes.skinIndex, w = g.attributes.skinWeight, c = new Float32Array(j.count * 3), t = new Color(); for (let i = 0; i < j.count; i++) { let a = 0; for (let k = 0; k < 4; k++) if (j.getComponent(i, k) === 0) a += w.getComponent(i, k); t.copy(a > 0.72 ? arm : hand).toArray(c, i * 3) } g.setAttribute('color', new Float32BufferAttribute(c, 3)); return g }

/** All triangles of a thing, seen through a matrix. */
export function trisOf(ob: Object3D, to: Matrix4): Float32Array {
  const parts: number[] = []; ob.updateMatrixWorld(true); ob.traverse((n) => { const m = n as Mesh; if (!m.isMesh || !m.visible || /_lod\d$/.test(m.name)) return; const p = m.geometry.attributes.position, ix = m.geometry.index, N = ix ? ix.count : p.count; _n.multiplyMatrices(to, m.matrixWorld); for (let i = 0; i < N; i++) { _a.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(_n); parts.push(_a.x, _a.y, _a.z) } }); return new Float32Array(parts)
}
/** Skin is warm: more red than green, more green than blue, neither black nor grey. */
const skinny = (c: Color) => { const h = { h: 0, s: 0, l: 0 }; c.getHSL(h, 'srgb'); return (h.h < 0.12 || h.h > 0.97) && h.s > 0.1 && h.s < 0.75 && h.l > 0.16 }
const mean = (l: Color[]) => l.reduce((a, c) => a.add(c), new Color(0, 0, 0)).multiplyScalar(1 / l.length)
/** How different two colours look, by how light and by how warm they are. */
const unlike = (a: Color, b: Color) => { const [p, q] = [a, b].map((c) => c.clone().convertLinearToSRGB()), light = (c: Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return Math.abs(light(p) - light(q)) + 1.5 * Math.abs(p.r - p.b - q.r + q.b) }
/** What a character wears on its arms, read from its model: the colours round the bones of the right forearm and hand. What of the forearm looks like the hand is no sleeve; if hardly anything else is there it has none. */
const worn = new Map<string, { sleeve: Color | null; hand: Color } | null>()
export function wears(c: Character): { sleeve: Color | null; hand: Color } | null {
  const key = `${c._source.name}|${(c as any).opts?.color ?? ''}`; if (worn.has(key)) return worn.get(key)!; const arm: Color[] = [], all: Color[] = [], [, x] = canvas(64, 64)
  c.object.traverse((ob) => {
    const m = ob as SkinnedMesh; if (!m.isSkinnedMesh || !m.visible || m.name === 'shade' /* only its shadow is seen, and that wears nothing */) return; const names = m.skeleton.bones.map((b) => /(lower|fore).?arm.*r$/i.test(b.name) ? 0 : /^hand.*r$|index_01_r|thumb_02_r/i.test(b.name) ? 1 : -1); if (!names.includes(0)) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial, uv = m.geometry.attributes.uv, col = m.geometry.attributes.color, J = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight; let px: Uint8ClampedArray | undefined
    if (mat.map?.image && uv) try { x.drawImage(mat.map.image as any, 0, 0, 64, 64); px = x.getImageData(0, 0, 64, 64).data } catch { /* a picture that cannot be read */ }
    for (let i = 0; i < J.count; i++) { let k = 0; for (let q = 1; q < 4; q++) if (W.getComponent(i, q) > W.getComponent(i, k)) k = q; const at = names[J.getComponent(i, k)]; if (at < 0) continue; const t = mat.color.clone(); if (px) { const u = Math.floor((((uv.getX(i) % 1) + 1) % 1) * 63.9), v = Math.floor((((uv.getY(i) % 1) + 1) % 1) * 63.9), o = (v * 64 + u) * 4; t.multiply(new Color().setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, 'srgb')) } if (col && mat.vertexColors) t.multiply(new Color().fromBufferAttribute(col as any, i)); (at ? all : arm).push(t) }
  })
  const bare = all.filter(skinny), hand = arm.length && all.length ? mean(bare.length > all.length * 0.4 ? bare : all) : undefined, cloth = hand ? arm.filter((t) => unlike(t, hand) > 0.22) : [], r = hand ? { sleeve: cloth.length > arm.length * 0.18 ? mean(cloth) : null, hand } : null; worn.set(key, r); return r
}
export function dress(c: Character, o: SleeveOptions = {}): SleeveOptions {
  const w = wears(c), bare = w && skinny(w.hand)
  return { skin: o.skin ?? (bare ? w!.hand : '#c98f6e'), glove: o.glove ?? (w && !bare ? w.hand : false), sleeve: o.sleeve ?? (w ? w.sleeve ?? (bare ? false : w.hand) : '#3b4450') }
}
