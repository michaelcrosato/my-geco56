// A tool that lies in both hands, or runs from the hand to what it works on: a broom, a saw. In the hand it hangs as it was given to him, by
// its own origin. While he works with it, it lies where the work wants it: the brush on the floor and the stick through both of his hands,
// the blade along its cut. Afterwards it hangs as before.
import { Box3, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import type { Character } from '../character'
import type { V3 } from './move'
import { B, type Pose } from './pose'

const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _x = new Vector3(), _u = new Vector3(), _m = new Matrix4(), _n = new Matrix4(), _q = new Quaternion(), _s = new Vector3(), UP = new Vector3(0, 1, 0)
export type Works = 'sweep' | 'saw'
export class Tool {
  private item?: Object3D; /** Its two ends along its longest side, in its own axes: the broad one first, a brush or a handle. */ private readonly broad = new Vector3(); private readonly thin = new Vector3(); private long = 0
  private readonly at = new Vector3(); private readonly turn = new Quaternion(); /** It has been moved. */ on = false
  constructor(private readonly who: Character) {}
  /** how: what he does with it now, or nothing. hit: where the blade goes in. */
  frame(how: Works | undefined, p: Pose, hit?: V3) {
    const item = this.who.holding('right'); if (this.on && (!how || item !== this.item)) this.back(); if (!how || !item) return; if (item !== this.item) { this.item = item; this.weighs(item) } if (!this.long) return
    if (!this.on) { this.on = true; this.at.copy(item.position); this.turn.copy(item.quaternion) }
    _m.fromArray(p.at); const k = p.build.hip.y / 0.932, r = this.palm(p, B.handR, -1, k, _a)
    if (how === 'sweep') {
      // Through both palms and on to the floor.
      const l = this.palm(p, B.handL, 1, k, _b), [high, low] = l.y > r.y ? [l, r] : [r, l]; _d.subVectors(low, high); if (_d.y > -0.05 * k) _d.y = -0.05 * k; _d.normalize(); const down = Math.max(0, low.y - 0.015) / -_d.y; _a.copy(low).addScaledVector(_d, down).applyMatrix4(_m); _d.transformDirection(_m); _u.copy(_d).negate(); _x.set(0, 0, 1).transformDirection(_m).addScaledVector(_u, -_u.dot(_x)).normalize() // across the way that it is swept
      _n.makeBasis(_x, _u, _b.crossVectors(_x, _u)); _q.setFromRotationMatrix(_n).multiply(this.rest())
    } else { _a.applyMatrix4(_m); _d.set(hit ? hit.x - _a.x : 0, hit ? hit.y - _a.y : 0, hit ? hit.z - _a.z : 0); if (_d.lengthSq() < 1e-4) return; _d.normalize(); _x.crossVectors(UP, _d).normalize(); _n.makeBasis(_x, _u.crossVectors(_d, _x), _d); _q.setFromRotationMatrix(_n).multiply(this.ahead()) }
    // Its broad end is there: a brush on the floor, a handle in the palm.
    const bone = item.parent!; bone.updateWorldMatrix(true, false); _s.setFromMatrixScale(bone.matrixWorld); const size = item.scale.x * _s.x; _b.copy(this.broad).multiplyScalar(size).applyQuaternion(_q); _a.sub(_b)
    _n.copy(bone.matrixWorld).invert(); item.position.copy(_a.applyMatrix4(_n)); item.quaternion.copy(_q.premultiply(_rot.setFromRotationMatrix(_o.extractRotation(bone.matrixWorld)).invert()))
  }
  /** The middle of a palm, in the model. */
  private palm(p: Pose, i: number, side: number, k: number, out: Vector3) { const o = i * 4; _q.set(p.G[o], p.G[o + 1], p.G[o + 2], p.G[o + 3]); return out.set(side * 0.085 * k, -0.025 * k, 0).applyQuaternion(_q).add(_d.fromArray(p.P, i * 3)) }
  /** Turns its thin end up, or ahead. */
  private rest() { return _along.setFromUnitVectors(_d.subVectors(this.thin, this.broad).normalize(), UP) }
  private ahead() { return _along.setFromUnitVectors(_d.subVectors(this.thin, this.broad).normalize(), Z) }
  private back() { const { item } = this; this.on = false; if (item) { item.position.copy(this.at); item.quaternion.copy(this.turn) } this.item = undefined }
  /** Finds its ends: the one that is broader is the brush, or the handle. */
  private weighs(item: Object3D) {
    const box = new Box3(), one = new Box3(), v = new Vector3(), back = new Matrix4(), points: Vector3[] = []; item.updateWorldMatrix(true, true); back.copy(item.matrixWorld).invert()
    item.traverse((o) => { const P = (o as Mesh).geometry?.attributes.position; if (P && o.visible) { _n.multiplyMatrices(back, o.matrixWorld); for (let i = 0; i < P.count; i += 1 + (P.count >> 11)) { points.push(v.clone().fromBufferAttribute(P, i).applyMatrix4(_n)); box.expandByPoint(points[points.length - 1]) } } })
    if (box.isEmpty()) { this.long = 0; return } const size = box.getSize(new Vector3()), axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z', mid = box.getCenter(new Vector3()); this.long = size[axis]
    const breadth = (from: number, to: number) => { one.makeEmpty(); for (const q of points) if (q[axis] >= from && q[axis] <= to) one.expandByPoint(q); const s = one.isEmpty() ? v.set(0, 0, 0) : one.getSize(v); return s.x + s.y + s.z - s[axis] }, a = box.min[axis], z = box.max[axis], low = breadth(a, a + 0.2 * (z - a)) >= breadth(z - 0.2 * (z - a), z)
    this.broad.copy(mid); this.thin.copy(mid); this.broad[axis] = low ? a : z; this.thin[axis] = low ? z : a
  }
}
const Z = new Vector3(0, 0, 1), _along = new Quaternion(), _rot = new Quaternion(), _o = new Matrix4()
