// The soft round shadow straight below whoever is in the air: it tells where they will come down, whatever the sun does.
// Only for looks. It lies on the first surface below, smaller and paler the higher they are.
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { clamp, smooth } from '../core/math'
import type { Decal } from '../fx/decals'

/** Metres above the ground at which it is gone, how many others than heroes may have one, and how near they must be. */
const HIGH = 16, OTHERS = 14, NEAR = 45
/** What nobody lands from: they hold on to something. */
const HELD = new Set(['climb', 'hang', 'pull', 'rail', 'dead', 'swim'])
const marks = new WeakMap<Game, Map<Entity, Decal>>()
type Body = Entity & { mover?: { grounded: boolean; air: number }; /** Creatures swim without saying so in doing. */ walker?: { swimming: boolean }; /** Vehicles and crafts say it themselves. */ grounded?: boolean; doing?: string; radius?: number; height?: number; mode?: string }

/** Once per drawn frame. From the side the ground is seen at a flat angle, so there it is wider and darker. */
export function dropShadows(g: Game) {
  let list = marks.get(g); if (!list) marks.set(g, list = new Map()); const { eyes } = g.render, flat = g.camera.mode === 'side' ? 1.25 : 1; let others = 0
  for (const e of g.entities as Body[]) {
    let hero = false; for (let i = 0; i < g.players.length; i++) if (g.players[i].entity === e) hero = true; if (!hero && !e.dropShadow && !(e.actor && e.mover)) continue
    const m = e.mover, air = e.alive && !e.parent && e.visible && !(m ? m.grounded || m.air < 0.03 : e.grounded) && !(e.doing && HELD.has(e.doing)) && !e.walker?.swimming, near = hero || air && others < OTHERS && eyes.near(e._ob.position) < NEAR
    let d = list.get(e); if (!air || !near) { if (d) { d.remove(0.12); list.delete(e) } continue } if (!hero) others++
    const at = e._ob.position, floor = g.physics.dirty ? undefined : g.physics.ground(at.x, at.z, at.y + 0.3, e), land = g.terrainHeight?.(at.x, at.z), sea = (g as any).water?.height?.(at.x, at.z) as number | undefined, y = Math.max(floor?.y ?? -Infinity, land !== undefined && land < at.y + 0.5 ? land : -Infinity, sea ?? -Infinity /* nobody comes down to the sea floor */), up = at.y - y, k = 1 - clamp(up / HIGH)
    if (g.physics.dirty && d) continue
    if (!(k > 0) || up < 0.04 || g.physics.gates?.lies(at.x, y, at.z)) { if (d) { d.remove(0.12); list.delete(e) } continue }
    if (!d) { list.set(e, d = g.decal('drop', [at.x, y, at.z], { seconds: 0, normal: [0, 1, 0], color: '#000000', glow: 1, rot: 0 })); d._age = 1 }
    if (floor && floor.y >= y - 0.01 && floor.normal.y > 0.5) d.normal.copy(floor.normal); else d.normal.set(0, 1, 0)
    d.pos.set(at.x, y, at.z); d.w = d.l = Math.max(0.24, (e.radius ?? 0.35) * 1.5) * (0.6 + 0.4 * k * k) * flat; d.opacity = Math.min(0.9, (0.44 + 0.4 * k * k) * flat) * Math.min(1, k * 5) * smooth(0.04, 0.4, up)
    // Deep enough for steps, but never up to the feet of whoever it belongs to.
    d._deep = Math.min(0.45, Math.max(0.12, up * 0.7))
  }
  for (const [e, d] of list) if (!e.alive || !d.alive) { d.remove(0.12); list.delete(e) }
}
export const clearDrops = (g: Game) => marks.get(g)?.clear()
