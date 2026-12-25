// The jumps of somebody who enjoys himself. Package 5; rows 9 to 12.
import { t as text } from '../../../ui/lines'
import { later, type MoveSet } from '../move'

export const tricks: MoveSet = {
  double: later, triple: later, backflip: later, sideflip: later, whirl: later, spin_jump: later,
  long: { of: 'tricks', like: 'jump', say: text`Run, press [crouch], then [jump] at once.`,
    starts: { jump: 'ground' }, when: (b) => b.pad.since('crouch') > 0.3 ? 'no crouch just before' : b.speed < 0.7 * b.run ? 'too slow' : undefined,
    keep: 1.12, least: 1.64, rise: 0.85, air: 0.3, then: { land: 'go', wall: 'bonk' },
    look: { clip: 'jump_run', by: 'rise', side: 'foot', hips: 'level', stance: 'arms_back_to_ahead' } },
}
