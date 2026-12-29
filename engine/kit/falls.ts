// Nobody falls for ever. A player who drops out of the world comes back to where they last stood and still can; anybody else who does is gone.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { warn } from '../core/errors'

interface Stand { pos: Vector3; yaw: number }
/** Where everybody last stood firmly: the last place, and some before it, each two metres from the next. */
const stood = new WeakMap<Entity, Stand[]>(), BACK = 6, _a = new Vector3(), DOWN = new Vector3(0, -1, 0), DEEP = 25

/** Is there still ground: a bridge falls, a floor is taken away? */
const holds = (g: Game, e: Entity, at: Vector3, max = 1.5) => !!g.physics.ray(_a.copy(at).setY(at.y + 0.5), DOWN, { max, ignore: e })
/** The best place to go on from: where it stood, where the game says one comes back, where it began. */
function safest(g: Game, e: any): Stand {
  const s = stood.get(e), at = (p?: number[]): Stand | undefined => p && { pos: new Vector3(p[0], p[1], p[2]), yaw: p[3] ?? e.yaw }, point = at(g.state.$checkpoint), home = at(e.data.$home)
  return s?.find((x) => holds(g, e, x.pos)) ?? (point && holds(g, e, point.pos) ? point : home && holds(g, e, home.pos, 600) ? home : s?.[0] ?? { pos: new Vector3(home?.pos.x ?? 0, g.groundAt(home?.pos.x ?? 0, home?.pos.z ?? 0), home?.pos.z ?? 0), yaw: e.yaw })
}
export const fallsPlugin: Plugin = {
  name: 'falls', order: 8,
  tick(g) {
    const T = g.clock.tick
    for (const e of g.entities as any[]) {
      if ((T + e.id) % 10 || !e.alive || e.parent || !(e.mover || e.actor) || e.data.runner /* g.runner has him, and says itself when he falls */) continue
      const s = stood.get(e)
      if (e.grounded ?? e.mover?.grounded) {
        // Not on things that move or give way.
        const on = e.mover?.ground as Entity | undefined; if (on && ((on.body?.kind ?? 'static') !== 'static' || on.maxHp > 0)) continue
        if (!s) { stood.set(e, [{ pos: e.pos.clone(), yaw: e.yaw }, { pos: e.pos.clone(), yaw: e.yaw }]); continue } s[0].pos.copy(e.pos); s[0].yaw = e.yaw
        if (s[0].pos.distanceTo(s[1].pos) >= 2) { const x = s.length < BACK ? { pos: new Vector3(), yaw: 0 } : s.pop()!; x.pos.copy(e.pos); x.yaw = e.yaw; s.splice(1, 0, x) } continue
      }
      const from = s?.[0].pos.y ?? e.data.$home?.[1] ?? 0; if (e.vel.y > -10 || e.pos.y > from - DEEP || g.physics.ray(e.pos, DOWN, { max: 600, ignore: e })) continue
      const p = e.player
      if (!p) { e.die({ amount: e.hp, kind: 'fall' }); continue }
      if (!g._match /* whoever leaves an arena means to: its match has a rule for that */) warn(`${e.label} fell out of the world at (${e.pos.x.toFixed(0)}, ${e.pos.z.toFixed(0)}) and was put back to where it last stood.`, "Nothing lies under that place: add ground or a wall. For your own rule: hero.on('fell', () => g.lose()).")
      const to = safest(g, e); e.vel.set(0, 0, 0); e.pos.copy(to.pos).y += 0.02; e.yaw = to.yaw; e._snap(); e.safe = Math.max(e.safe, 1.5)
      if (p.camera.target === e) p.camera.cut(); g.fx?.('teleport', e.pos); g.sfx?.('respawn', { at: e }); e.emit('fell')
    }
  },
}
