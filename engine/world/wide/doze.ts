// In a land of kilometres a game puts people everywhere, and most of them are never met. Whoever is far from everybody who plays rests: takes no steps, thinks nothing, is not drawn. That hangs on the places
// of those who play, on doors to elsewhere and on cameras that stand somewhere, so it is the same on every machine; and they are up again long before anybody could make out what they do.
import type { Game } from '../../game'
import type { Entity } from '../../core/entity'
import type { Maker } from '../../char/skills'

/** Metres to the nearest player at which a person lies down, and gets up again: he is four pixels tall there. Whoever is larger, a giant, a ship or a parked plane, does so as much farther off. Everybody is asked every so many steps. */
const FAR = 420, NEAR = 370, EVERY = 12, TALL = 2.2
type Who = Entity & { height?: number; half?: { x: number; y: number; z: number }; player?: unknown; _legs?: { order: { kind: string } | null }; brain?: { kind: string; o: { leader?: Entity } }; rider?: unknown; flies?: boolean; skills?: { by?: Maker } }
/** Orders without an end: nobody waits for whoever strolls about or makes his rounds. */ const ROUNDS = new Set(['wander', 'patrol'])
/** Is he on his way somewhere or after somebody for the game, or making a move that it has asked him for? */
const errand = (e: Who) => { const o = e._legs?.order; return !!o && !ROUNDS.has(o.kind) || !!e.skills?.by?.asked }
/** Whom he goes with, wherever that is: who carries him or has him by the hand, and with whom a companion stays. He is up as long as that one is, and somebody who plays always is. */
const goesWith = (g: Game, e: Who) => { const L = e.skills?.by?.host ?? (e.brain?.kind === 'companion' ? e.brain.o.leader ?? g.player?.entity : undefined); return L?.alive ? L : undefined }
/** May it rest? Whoever is on an errand for the game arrives, wherever that is, and what flies or drives goes on. */
const idle = (e: Who) => e.sleeps !== false && !e.parent && !e.player && e.alive && (e.actor ? !!e.brain || !errand(e) : e.tags.has('vehicle') && !e.rider && !e.brain && !e.flies && e.vel.lengthSq() < 0.5) && !(e.children as Who[]).some((c) => c.player)
/** Other places from which people are looked at: a kit adds them to the list, x, z and metres to add, three numbers each. */
export const lookouts = new WeakMap<Game, (to: number[]) => void>()
const spots: number[] = []
export function doze(g: Game) {
  const all = g.entities as Who[]; spots.length = 0; for (const p of g.players) if (p.entity && !p.bot) { const { x, z } = p.entity.parent ? p.entity.place : p.entity.pos; spots.push(x, z, 0) } if (!spots.length) return
  // Through a door one sees what stands at its other end, as far off as both ways are long together.
  const gates = g.physics.gates?.all; if (gates?.length) for (let i = spots.length - 3; i >= 0; i -= 3) for (const { at, open, other } of gates) { const x = at.x - spots[i], z = at.z - spots[i + 1], d = Math.sqrt(x * x + z * z); if (open && d < FAR) spots.push(other.at.x, other.at.z, d) } lookouts.get(g)?.(spots)
  for (let i = g.clock.tick % EVERY; i < all.length; i += EVERY) {
    // Whoever is wanted is up at once, also if he has rested until now: a friend who is called, or whose friend is far away.
    const e = all[i]; if (!idle(e)) { if (e.asleep) rest(e, false); continue } const L = goesWith(g, e); if (L) { if (e.asleep !== L.asleep) rest(e, L.asleep); continue } let near = Infinity; for (let j = 0; j < spots.length; j += 3) { const x = spots[j] - e.pos.x, z = spots[j + 1] - e.pos.z; near = Math.min(near, Math.sqrt(x * x + z * z) + spots[j + 2]) }
    const k = Math.max(1, (e.half ? Math.max(e.half.x, e.half.y, e.half.z) * 2 : e.height ?? 0) / TALL), from = (e.asleep ? NEAR : FAR) * k; if (e.asleep ? near < from : near > from) rest(e, !e.asleep)
  }
}
function rest(e: Entity, on: boolean) { e.asleep = on; if (on) { e.vel.set(0, 0, 0); e._hid = e.object.visible; e.object.visible = false } else if (e._hid) e.object.visible = true }
