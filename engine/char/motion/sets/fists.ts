// Blows of whoever has nothing in his hand. Package 14.
import { t as text } from '../../../ui/lines'
import type { MoveSet } from '../move'
import { blow } from './blade'

export const fists: MoveSet = {
  jab: blow(text`[attack] with empty hands.`, [-0.25, 0.2], { clip: 'punch' }),
  cross: blow(text`[attack] again.`, [0.5, 0.1], { clip: 'punch2' }),
  boot: blow(text`[attack] a third time.`, [0, 0.3], { clip: 'kick_side' }),
  haymaker: blow(text`Swings his whole body round: hero.strike({ move: 'hook' }).`, [0.9, 0.1], { clip: 'hook' }),
  roundhouse: blow(text`[heavy] with empty hands.`, [0.9, 0.2], { clip: 'kick_spin' }),
}
