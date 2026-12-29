// The bones of a body as three.js has them. Those of the family are bones; what a body has beside them is not one, so that whoever counts the
// bones of the family finds the same ones in everybody.
import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import type { Frame } from './frame'

const _d = new Quaternion(), _one = new Vector3(1, 1, 1)
/** Turns half as far as its neighbour does, by itself and wherever that is moved by whomever: a knee that is bent all the way has a cap, and a shoulder does not fall in when an arm goes up. twist: only about the length of the neighbour. */
export class Halfway extends Object3D {
  like = ''; twist = false; /** How the neighbour was turned while the body was modelled. */ readonly base = new Quaternion(); private mate?: Object3D | null
  override copy(o: this, deep?: boolean): this { super.copy(o, deep); this.like = o.like; this.twist = o.twist; this.base.copy(o.base); return this }
  override updateMatrix() {
    const m = this.mate ??= this.parent?.children.find((c) => c.name === this.like) ?? null; if (m) {
      const d = _d.copy(this.base).conjugate().premultiply(m.quaternion); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w)
      if (this.twist) { const p = m.position, l = p.length() || 1, t = (d.x * p.x + d.y * p.y + d.z * p.z) / l; d.set(p.x / l * t, p.y / l * t, p.z / l * t, d.w) }
      d.w += Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z + d.w * d.w); this.quaternion.copy(d.normalize()).multiply(this.base)
    } super.updateMatrix()
  }
}
/** Makes them: what carries them all, every one by its number in the frame, and how each was turned and where it was while the body was modelled, undone. high: how high the hips of the family rest; what carries the bones is as much larger, so that clips lift these hips as they should. */
export function bonesOf(f: Frame, high: number): { root: Object3D; bones: Object3D[]; undo: Matrix4[]; s: number } {
  const s = f.list[1].rests.y / high, bones = f.list.map((j, i) => {
    const e = j.extra, like = e?.half ?? e?.twist, o = !i ? new Object3D() : like ? new Halfway() : e ? new Object3D() : new Bone(); o.name = j.name; o.position.set(...j.pos).divideScalar(i ? s : 1); o.quaternion.set(...j.turn); if (!i) o.scale.setScalar(s)
    if (o instanceof Halfway) { o.like = like!; o.twist = !!e!.twist; o.base.copy(f.list[j.up].way).invert().multiply(f.list[f.no(like!)].way) } return o
  }); f.list.forEach((j, i) => { if (j.up >= 0) bones[j.up].add(bones[i]) })
  return { s, root: bones[0], bones, undo: f.list.map((j) => new Matrix4().compose(j.at, j.way, _one.clone().multiplyScalar(s)).invert()) }
}
