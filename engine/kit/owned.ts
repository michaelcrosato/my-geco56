// What belongs to a mission or to a round of a match, and goes with it.
import { Object3D } from 'three'
import type { Game } from '../game'
import type { Player } from '../input/input'
import { Entity } from '../core/entity'
import { guard } from '../core/errors'
import { Vehicle } from './vehicle'

/** What can go again: a thing, whatever has remove(), cancel() or stop(), a three.js object, a function that runs at the end, or a list of these. */
export type Owned = Entity | Object3D | Element | { remove(): unknown } | { cancel(): unknown } | { stop(): unknown } | (() => unknown) | readonly Owned[]
/** Everybody who plays: the people themselves, also those who sit in something, or what they steer. */
export const people = (g: Game): { p: Player; e: Entity }[] => g.players.filter((p) => !p.bot || g.players.every((q) => q.bot)).flatMap((p) => p.entity ? [{ p, e: p.entity instanceof Vehicle && p.entity.rider || p.entity }] : [])
/** Takes something away, whatever it is. Nobody who plays goes with the car they sit in. */
export function away(g: Game, x: Owned, unseen = false): void {
  if (typeof x === 'function') { guard('own()', x as () => unknown); return } if (Array.isArray(x)) { for (const y of [...x].reverse()) away(g, y, unseen); return }
  if (x instanceof Entity) { if (x instanceof Vehicle && x.rider && people(g).some((q) => q.e === x.rider)) x.leave(); if (!g.entities.includes(x)) return; if (!unseen && x.visible && !x.is('corpse')) { const at = x.place; at.y += 0.5; g.fx?.('vanish', at, { sfx: false }) } x.remove(); return }
  if (x instanceof Element) { if (!g.ui.huds.some((h) => h.away(x))) x.remove(); return } if (x instanceof Object3D) { x.removeFromParent(); return }
  const o = x as Record<string, (() => void) | undefined>; for (const k of ['remove', 'cancel', 'stop']) if (typeof o[k] === 'function') { guard('own()', () => o[k]!()); return }
}
