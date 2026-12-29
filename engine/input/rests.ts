// What a kit says of a player's buttons, for the display at this device alone: it is no part of the rules, so it does not lie in player.data.
import type { Player } from './input'

/** Actions that have nothing to do just now: turning furniture with nothing in the hand. A thumb does without their buttons. */
export const rests = new WeakMap<Player, readonly string[]>()
/** Those whose item button says what somebody else has written on it than the bag. */
export const lent = new WeakSet<Player>()
