// In a land of kilometres a game puts people everywhere, and most of them are never met. Whoever is far from everybody who plays rests: takes no steps, thinks nothing, is not drawn. That hangs on the places
// of those who play alone, so it is the same on every machine; and they are up again long before anybody could make out what they do.
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'

/** Metres to the nearest player at which somebody lies down, and gets up again: a person is five pixels tall there. Everybody is asked every so many steps. */
const FAR = 420, NEAR = 370, EVERY = 12
type Who = Entity & { player?: unknown; _legs?: { moving: boolean }; brain?: unknown; rider?: unknown; flies?: boolean }
/** May it rest? Whoever is on an errand for the game arrives, wherever that is, and what flies or drives goes on. */
const idle = (e: Who) => e.sleeps !== false && !e.parent && !e.player && e.alive && (e.actor ? !!e.brain || !e._legs?.moving : e.tags.has('vehicle') && !e.rider && !e.brain && !e.flies && e.vel.lengthSq() < 0.5) && !(e.children as Who[]).some((c) => c.player)
export function doze(g: Game) {
  const all = g.entities as Who[], who: Entity[] = []; for (const p of g.players) if (p.entity && !p.bot) who.push(p.entity); if (!who.length) return
  for (let i = g.clock.tick % EVERY; i < all.length; i += EVERY) {
    const e = all[i]; if (!e.asleep && !idle(e)) continue; let near = Infinity; for (const w of who) { const p = w.parent ? w.place : w.pos, x = p.x - e.pos.x, z = p.z - e.pos.z; near = Math.min(near, x * x + z * z) }
    if (e.asleep ? near < NEAR * NEAR || !e.alive : near > FAR * FAR) rest(e, !e.asleep)
  }
}
function rest(e: Entity, on: boolean) { e.asleep = on; if (on) { e.vel.set(0, 0, 0); e._hid = e.object.visible; e.object.visible = false } else if (e._hid) e.object.visible = true }
