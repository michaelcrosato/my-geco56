// In, on, under and out of water. Swimming on the surface with today's numbers; package 8 goes on from here; rows 43 and 44.
import { t as text } from '../../../ui/lines'
import type { Body } from '../body'
import { later, type MoveSet } from '../move'
import { leapOut } from '../people'

export const water: MoveSet = {
  swim: { of: 'go', like: 'swim', on: 'water', say: text`Go where the water is deep.`, starts: { world: 'water' }, cut: { jump: false }, step: (b) => b.go(), look: { clip: 'swim', by: 'way', feet: 'free' } },
  leap_out: { of: 'go', like: 'jump', say: text`[jump] in the water.`, starts: { jump: 'water' }, tap: true, air: 1, begin: (b: Body) => { b.how = 'ground'; leapOut(b) }, look: { clip: 'jump', by: 'rise', hips: 'level' } },
  dive_in: later, sink: later, kick_up: later, climb_out: later,
}
