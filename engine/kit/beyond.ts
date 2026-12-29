// Where a sign has to point if what it is for lies at another time or under a hatch.
import type { Vector3 } from 'three'
import type { Game } from '../game'

/** What lies between somebody and a place he is led to: years, or a ladder. */
export type Beyond = 'time' | 'down' | 'up'
/** Of a place at another time of a level (level.cross) where it lies in the time of whoever looks, for nobody can follow a sign through the rock between them; of one under a hatch or up a ladder where he climbs. */
export function folded(g: Game, to: Vector3, from: Vector3): { at: Vector3; by: Beyond } | undefined {
  const all = ((g as any)._levels?.() ?? []) as { apart?(to: Vector3, from: Vector3): { at: Vector3 } | undefined; leads?(to: Vector3, from: Vector3): { at: Vector3; down: boolean } | undefined }[]; let out: { at: Vector3; by: Beyond } | undefined
  for (let n = 0, at = to; n < 4; n++) { let next: typeof out; for (const l of all) { const c = l.leads?.(at, from), q = c ? undefined : l.apart?.(at, from); if (c || q) { next = { at: (c ?? q!).at, by: c ? c.down ? 'down' : 'up' : 'time' }; break } } if (!next) return out; out = next; at = next.at } return out
}
