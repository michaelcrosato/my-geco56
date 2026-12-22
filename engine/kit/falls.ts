// Nobody falls for ever. A player who drops out of the world comes back to where they last stood; anybody else who does is gone.
import { Vector3 } from 'three'
import type { Plugin } from '../game'
import type { Entity } from '../core/entity'
import { warn } from '../core/errors'

/** Where everybody last stood firmly. */
const stood = new WeakMap<Entity, { pos: Vector3; yaw: number }>(), DOWN = new Vector3(0, -1, 0), DEEP = 25

export const fallsPlugin: Plugin = {
  name: 'falls', order: 8,
  tick(g) {
    const T = g.clock.tick
    for (const e of g.entities as any[]) {
      if ((T + e.id) % 10 || !e.alive || e.parent || !(e.mover || e.actor)) continue
      const s = stood.get(e)
      if (e.grounded ?? e.mover?.grounded) {
        // Not on things that move or give way.
        const on = e.mover?.ground as Entity | undefined; if (on && ((on.body?.kind ?? 'static') !== 'static' || on.maxHp > 0)) continue
        if (s) { s.pos.copy(e.pos); s.yaw = e.yaw } else stood.set(e, { pos: e.pos.clone(), yaw: e.yaw }); continue
      }
      const from = s?.pos.y ?? e.data.$home?.[1] ?? 0; if (e.vel.y > -10 || e.pos.y > from - DEEP || g.physics.ray(e.pos, DOWN, { max: 600, ignore: e })) continue
      const p = e.player
      if (!p) { e.die({ amount: e.hp, kind: 'fall' }); continue }
      warn(`${e.label} fell out of the world at (${e.pos.x.toFixed(0)}, ${e.pos.z.toFixed(0)}) and was put back to where it last stood.`, "Nothing lies under that place: add ground or a wall. For your own rule: hero.on('fell', () => g.lose()).")
      const x = s?.pos.x ?? e.data.$home?.[0] ?? 0, z = s?.pos.z ?? e.data.$home?.[2] ?? 0; e.vel.set(0, 0, 0); e.pos.set(x, s ? s.pos.y + 0.02 : g.groundAt(x, z), z); if (s) e.yaw = s.yaw; e._snap(); e.safe = Math.max(e.safe, 1.5)
      if (p.camera.target === e) p.camera.cut(); g.fx?.('teleport', e.pos); g.sfx?.('respawn', { at: e }); e.emit('fell')
    }
  },
}
