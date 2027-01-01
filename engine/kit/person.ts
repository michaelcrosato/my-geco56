// Who somebody is who plays. At the wheel a player steers the car: that is the entity of his player then, and he himself sits in it. What he drives goes by the one. His health, his guns, his bag and what he has found go by the other.
import type { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import type { Vehicle } from './vehicle'

/** What can be sat in: a vehicle, or what moves by rules of the game's own (kit/actor). */
export type Seat = Entity & { rider?: Entity; player?: Player; leave(): Entity | undefined; control(p: false): unknown }
/** A vehicle, or what moves by rules of the game's own: somebody may sit in it. */
export const craft = (e: any): e is Vehicle => typeof e?.drive === 'function' && typeof e.leave === 'function'
/** What somebody sits in, if they do. */
export const seatOf = (e: Entity): Seat | undefined => { const s = e.parent as Seat | undefined; return s?.rider === e ? s : undefined }
/** Who plays somebody: a character knows it by itself, also at the wheel; a box that was made the player's body does not. */
export const playerOf = (e: Entity): Player | undefined => (e as { player?: Player }).player ?? e.g.players.find((p) => p.entity === e)
/** Who a player is: the person, also while they sit in something; or what they steer, if it is that they are. */
export const selfOf = (p: Player | undefined): Entity | undefined => { const e = p?.entity; return craft(e) && e.rider && playerOf(e.rider) === p ? e.rider : e }
/** Everybody who plays, each as a person. */
export const people = (g: Entity['g']): { p: Player; e: Entity }[] => g.players.filter((p) => !p.bot || g.players.every((q) => q.bot)).flatMap((p) => { const e = selfOf(p); return e ? [{ p, e }] : [] })
/** Where somebody is who will come back there: for whoever hides the place from which he stepped in, for nobody can do that inside a locker. A copy. */
export const standing = (e: Entity): Vector3 => ((e as { hiding?: Entity }).hiding?.data.$hideout?._from.pos as Vector3 | undefined)?.clone() ?? e.place
/** Brings somebody back to a place. Whoever sits in something is there with it. Whoever is on foot now and had flown there stands on the ground below it, or is in the water. Gives what was put there: him, or what he sits in. */
export function putBack(e: Entity, { x, y, z }: { x: number; y: number; z: number }, yaw: number): Entity {
  const b = seatOf(e) ?? e, { physics, water } = e.g, low = craft(b) ? y : Math.max(physics.ground(x, z, y + 0.5, e)?.y ?? -Infinity, water?.height(x, z) ?? -Infinity)
  b.vel.set(0, 0, 0); b.pos.set(x, (isFinite(low) && y - low > HIGH ? low : y) + 0.02, z); b.yaw = yaw; (b as { _snap?(): void })._snap?.(); return b
}
/** Metres from which on nobody has only leapt. */ const HIGH = 3
