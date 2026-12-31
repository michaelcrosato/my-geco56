// Room before the eyes: in first person nobody's body comes nearer to the eye than three quarters of a metre, alive or falling down dead.
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'

const GAP = 0.75, _d = new Vector3(), _a = new Vector3()
/** How far a body reaches out before its middle: heads hang forward, those on all fours are long. */
const lean = (e: any) => { const n = String(e.modelName ?? ''), h = e.height ?? 1.7; return /crawler|hound/.test(n) ? 0.85 : /stilt/.test(n) ? 1.1 : /gaunt/.test(n) ? 0.53 * h : /^real_(brute|wraith|screamer|drowned|husk|frozen|pall|yoke)/.test(n) ? 0.26 * h + 0.13 : Math.min(0.6, 0.26 * h) }
const free = (g: Game, e: any, x: number, z: number, far: number, not: Entity[]) => !g.physics.ray(_a.set(e.pos.x, e.pos.y + 0.7, e.pos.z), _d.set(x, 0, z), { max: far + (e.radius ?? 0.35), ignore: not })
/** Nobody who stands is pushed over an edge. */
const floor = (g: Game, e: any, x: number, z: number) => !e.alive || !e.grounded || (g.physics.ground(e.pos.x + x * 0.2, e.pos.z + z * 0.2, e.pos.y + 0.5, e)?.y ?? -Infinity) > e.pos.y - 0.7
/** How much farther an arm has to reach, because it stands back from somebody's eyes. */
export const armsLength = (e: any, t: any) => t?.player?.input.view === 'first' ? Math.max(0, GAP + lean(e) - (e.radius ?? 0.4) - (t.radius ?? 0.4) - 0.3) : 0
export function keepOff(g: Game, dt: number) {
  for (const p of g.players) {
    const c = p.entity as any; if (!c || p.input.view !== 'first' || c.hiding || c.parent) continue
    for (const e of g.entities as any[]) {
      if (e === c || !e.actor && !e._legs && !(e.data.$bit && e.body?.kind !== 'static') || !(e.maxHp > 0) || e.parent || e.hiding || Math.abs(e.pos.y - c.pos.y) > 1.6 || c.skills?.by?.with?.(e) || e.skills?.by?.with?.(c) /* they shake hands, or one of them is about to */) continue; let x = e.pos.x - c.pos.x, z = e.pos.z - c.pos.z, d = Math.hypot(x, z)
      const dead = !e.alive, need = GAP + (dead ? Math.min(1.2, (e.height ?? 1.7) * 0.62) : lean(e)); if (d >= need || dead && g.time - (e.data.$died ?? -9) > 1.6) continue
      if (d < 0.05) { x = Math.sin(c.yaw); z = Math.cos(c.yaw); d = 1 } x /= d; z /= d; const by = Math.min(need - d, dt * (dead ? 4 : 7)), not = [e, c]
      // It gives way; with a wall or an edge behind it, whoever walked into it does.
      if (free(g, e, x, z, by, not) && floor(g, e, x, z)) { e.pos.x += x * by; e.pos.z += z * by } else if (free(g, c, -x, -z, by, not) && floor(g, c, -x, -z)) { c.pos.x -= x * by; c.pos.z -= z * by }
      if (e.vel) { const v = e.vel.x * x + e.vel.z * z; if (v < 0) { e.vel.x -= x * v; e.vel.z -= z * v } }
    }
  }
}
