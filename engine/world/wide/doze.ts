// In a land of kilometres a game puts people everywhere, and most of them are never met. Whoever is far from everybody who plays rests: takes no steps, thinks nothing, is not drawn. That hangs on the places
// of those who play, on doors to elsewhere and on cameras that stand somewhere, so it is the same on every machine; and they are up again long before anybody could make out what they do.
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import { STEP } from '../../core/time'

/** Metres to the nearest player at which a person lies down, and gets up again: he is four pixels tall there. Whoever is larger, a giant, a ship or a parked plane, does so as much farther off. Everybody is asked every so many steps. */
const FAR = 420, NEAR = 370, EVERY = 12, TALL = 2.2
type Who = Entity & { height?: number; half?: { x: number; y: number; z: number }; player?: unknown; _legs?: { moving: boolean; sent: boolean }; brain?: unknown; rider?: unknown; flies?: boolean }
/** May it rest? Whoever is sent somewhere by the game gets up for it and arrives, wherever that is; and what flies or drives goes on. */
const idle = (e: Who) => e.sleeps !== false && !e.parent && !e.player && e.alive && (e.actor ? !e._legs?.sent && (!!e.brain || !e._legs?.moving) : e.tags.has('vehicle') && !e.rider && !e.brain && !e.flies && e.vel.lengthSq() < 0.5) && !(e.children as Who[]).some((c) => c.player)
/** Other places from which people are looked at: a kit adds them to the list, x, z and metres to add, three numbers each. */
export const lookouts = new WeakMap<Game, (to: number[]) => void>()
const spots: number[] = []
/** When a scene is ready to begin, and in each step once all have moved: so whoever is new and far away rests before any first thought, and before the land is made solid there. */
export function doze(g: Game) {
  const all = g.entities as Who[], turn = g.clock.tick % EVERY, people = g.players.some((p) => !p.bot); spots.length = 0; for (const p of g.players) if (p.entity && !(p.bot && people)) { const { x, z } = p.entity.parent ? p.entity.place : p.entity.pos; spots.push(x, z, 0) } if (!spots.length) return
  // Through a door one sees what stands at its other end, as far off as both ways are long together.
  const gates = g.physics.gates?.all; if (gates?.length) for (let i = spots.length - 3; i >= 0; i -= 3) for (const { at, open, other } of gates) { const x = at.x - spots[i], z = at.z - spots[i + 1], d = Math.sqrt(x * x + z * z); if (open && d < FAR) spots.push(other.at.x, other.at.z, d) } lookouts.get(g)?.(spots)
  for (let i = 0; i < all.length; i++) {
    const e = all[i]; if (i % EVERY !== turn && (e.asleep || e.age > STEP)) continue; const may = idle(e); if (!e.asleep && !may) continue; let near = Infinity; for (let j = 0; j < spots.length; j += 3) { const x = spots[j] - e.pos.x, z = spots[j + 1] - e.pos.z; near = Math.min(near, Math.sqrt(x * x + z * z) + spots[j + 2]) }
    const k = Math.max(1, (e.half ? Math.max(e.half.x, e.half.y, e.half.z) * 2 : e.height ?? 0) / TALL), from = (e.asleep ? NEAR : FAR) * k; if (e.asleep ? near < from || !may : near > from) rest(e, !e.asleep)
  }
}
function rest(e: Entity, on: boolean) { e.asleep = on; if (on) { e.vel.set(0, 0, 0); e._hid = e.object.visible; e.object.visible = false } else if (e._hid) e.object.visible = true }
