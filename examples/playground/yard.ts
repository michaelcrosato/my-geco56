// What a station is, and where each stands. One record is five things: a place, a sign, an address (#flips), a test, and a ghost that shows
// how it is done. The yard is 88 x 76 m, walled, as he sees it from [0, -9] looking along +Z; left is +X. No move lives here.
import type { Game } from 'geco'

/** What a station builds with. Places are seen from its middle. */
export interface Yard { readonly g: Game; readonly at: readonly [number, number] }
export interface Station {
  /** Also its address: #flips. */ id: string
  /** Its middle, and the way he looks there, in radians. */ at: readonly [number, number]; face?: number
  /** Two or three words over it. The lines below are what its moves say. */ sign: string
  /** Moves by name (engine/char/motion/law.ts). */ moves: string[]
  /** A bell that only the right move reaches. */ bell?: readonly [number, number, number]
  build(y: Yard): void
  /** The presses that do it, for the test, the film and the ghost: 'crouch, jump'. */ show: string
}

/** One station. Whoever builds the yard (package 11) lets it stand, hangs up its sign and tries it here. */
export const station = (s: Station): Station => s

/** Every place of the plan: middle x and z, size along x and along z. Nothing overlaps. */
export const PLACES = {
  green: [0, 0, 24, 24], trail: [19, -17, 16, 4], house: [35.5, -25, 17, 20], handwork: [20, -28, 14, 12], beams: [35, -9, 7, 7], vault: [35, -3, 7, 5], ditch: [35, 4, 7, 9], hoop: [35, 15, 7, 13],
  wallrun: [24, -4, 7, 16], gaps: [16.5, -9, 7, 8], narrow: [16.5, 0, 7, 8], jumps: [22, 12.5, 16, 13], shaft: [35, 29, 7, 12], roof: [10, 32.5, 42, 7], ledges: [24, 26, 14, 5], ladders: [9.5, 26, 14, 5], cliff: [-5, 26, 14, 5], swing: [1, 18.5, 24, 9],
  hill: [-29, 23, 24, 22], lip: [-29, 8.5, 10, 7], hedges: [-29, -5, 8, 20], ice: [-18, 7, 10, 9], drops: [-18, -3, 9, 9], pond: [-28.5, -26.5, 30, 19], moving: [-6, -26.5, 13, 19], ring: [6.5, -28, 11, 14],
} as const
