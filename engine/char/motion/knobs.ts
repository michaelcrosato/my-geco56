// Places for hands on things: latches, levers, seats, crates, whatever g.use names. Packages 4 and 7 fill this. What a grip is in the world,
// and how one is made there, is asked from the first day.
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import type { Grip, V3 } from './move'

const _m = new Matrix4(), _q = new Quaternion(), _v = new Vector3()
/** Where a grip on a point or a line is in the world as the rules have it. For the picture: gripDrawn in limbs.ts. */
export function gripPlace(g: Grip, out: Vector3): Vector3 {
  out.set(g.at.x, g.at.y, g.at.z); const h = g.host; if (!h) return out; if ('matrix' in h) return out.applyMatrix4(_m.fromArray(h.matrix(false)))
  for (let e: Entity | undefined = h; e; e = e.parent) out.applyQuaternion(e.quat).add(e.pos); return out
}
/** Which way something of a grip points in the world: its out, or its along. */
export function gripWay(g: Grip, way: V3, out: Vector3): Vector3 {
  out.set(way.x, way.y, way.z); const h = g.host; if (!h) return out; if ('matrix' in h) return out.transformDirection(_m.fromArray(h.matrix(false)))
  for (let e: Entity | undefined = h; e; e = e.parent) out.applyQuaternion(e.quat); return out
}
/** A place of the world as a grip that moves with the thing it is on. */
export function gripOn(host: Entity | undefined, kind: Grip['kind'], palm: Grip['palm'], at: V3, out: V3, along?: V3): Grip {
  const into = (v: V3, place: boolean): V3 => { inside(host, _v.set(v.x, v.y, v.z), place); return { x: _v.x, y: _v.y, z: _v.z } }
  return { host, kind, palm, at: into(at, true), out: into(out, false), along: along && into(along, false) }
}
/** A way of the world as the thing has it: what a grip that is filled in on every frame needs for its out. */
export function wayOn(host: Entity | undefined, way: V3, to: V3): V3 { inside(host, _v.set(way.x, way.y, way.z), false); to.x = _v.x; to.y = _v.y; to.z = _v.z; return to }
function inside(e: Entity | undefined, v: Vector3, place: boolean) { if (!e) return; inside(e.parent, v, place); if (place) v.sub(e.pos); v.applyQuaternion(_q.copy(e.quat).invert()) }
