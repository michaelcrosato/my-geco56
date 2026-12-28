// What has moved since the last picture. Whoever looks back at that picture, for a mirror image or for the darkness where things touch, would find people and cars where they were then:
// at the speed of a kart half a metre behind themselves. So shaders know the nearest of them, each as a ball pressed to its shape, and how far it has come: see wasAt() in gpu/parts.ts.
import { Box3, Vector3, type Vector4 } from 'three'
import type { Entity } from '../core/entity'

/** So many of them, two numbers of four each. */
export const MOVED = 8
const _b = new Box3(), _v = new Vector3()
/** How wide a thing is to all sides, and its lowest and highest point above its own place. */
interface Girth { wide: number; low: number; high: number }
export class Moved {
  private readonly girths = new WeakMap<Entity, Girth>(); private readonly was = new WeakMap<Entity, Vector3>(); /** Those that moved, and how far. */ private readonly list: { e: Entity; by: Vector3; far: number }[] = []
  /** Before the views are drawn: who has moved since this was last asked. What jumps is not followed. */
  look(entities: readonly Entity[]) {
    this.list.length = 0; for (const e of entities) {
      if (!e._moved || e.parent) continue; const at = e._ob.position, w = this.was.get(e); if (!w) { this.was.set(e, at.clone()); continue }
      const d = w.distanceToSquared(at); if (d > 1e-5 && d < 9 && e._ob.visible) this.list.push({ e, by: at.clone().sub(w), far: 0 }); w.copy(at)
    }
  }
  /** Writes down the nearest of them for an eye: the middle and half the width, how far it came and half the height. A width of 0 ends the list. */
  tell(eye: Vector3, to: Vector4[]) {
    const L = this.list; for (const x of L) x.far = x.e._ob.position.distanceToSquared(eye); L.sort((a, b) => a.far - b.far); let n = 0
    for (const { e, by } of L) { if (n === MOVED) break; const g = this.girth(e), p = e._ob.position; if (!g.wide) continue; to[n * 2].set(p.x, p.y + (g.low + g.high) / 2, p.z, g.wide); to[n * 2 + 1].set(by.x, by.y, by.z, Math.max(0.05, (g.high - g.low) / 2 * 1.2)); n++ }
    if (n < MOVED) to[n * 2].w = 0
  }
  /** People reach farther than their radius, and may crouch and jump: their height says it all. Of other things their shape is measured once. */
  private girth(e: Entity): Girth {
    const x = e as any; if (x.rig && x.height) return { wide: Math.max(x.radius * 1.6, x.height * 0.38), low: 0, high: x.height }
    let g = this.girths.get(e); if (!g) {
      const own = e._alone(), { min, max } = _b.setFromObject(own ?? e._ob), none = _b.isEmpty(); if (!none && own) { min.multiply(e.scale); max.multiply(e.scale) } /* what is drawn in a batch keeps its shape apart, in a space of its own */ else if (!none) _b.translate(_v.copy(e._ob.position).negate())
      this.girths.set(e, g = none ? { wide: 0, low: 0, high: 0 } : { wide: 1.3 * Math.max(-min.x, max.x, -min.z, max.z), low: min.y, high: max.y })
    } return g
  }
}
