// Whom the yard has been tried with: a woman, a man, a toy, an animal, and somebody made of a few balls. All of them know the same moves.
import type { Game, Player } from 'geco'
import type { Body } from './keys'

export interface BodyOptions { pos: [number, number, number]; rot: number; control: true | Player; skills: true; camera?: false; handling?: 'flow' }
export const BODIES: readonly (readonly [string, (g: Game, o: BodyOptions) => Body])[] = [
  ['Adventurer', (g, o) => g.character('adventurer_f', o).wear('cape', false)], ['Her brother', (g, o) => g.character('adventurer_m', o)], ['Toy knight', (g, o) => g.character('toy_knight', o)], ['Fox', (g, o) => g.creature('fox', { ...o, tall: 1.3 })],
  ['Bean', (g, o) => g.model((m) => {
    m.paint('#2f86dd', 'cloth'); m.ball(0.36).scale(1, 1.25, 0.9).at(0, 0.85, 0); m.paint('#ffd9b0'); m.ball(0.29).at(0, 1.42, 0.02); m.paint('#23405f', 'gloss'); m.both(() => m.ball(0.045).at(0.1, 1.47, 0.27)); m.paint('#ffb400', 'cloth'); m.lathe([[0, 0.3], [0.16, 0.26], [0.3, 0.05], [0.33, 0], [0.28, 0]]).at(0, 1.5, 0)
    for (const [n, s] of [['l', 1], ['r', -1]] as const) { m.part('leg_' + n, [s * 0.15, 0.5, 0], () => { m.paint('#23405f', 'cloth'); m.capsule(0.09, 0.46).at(s * 0.15, 0.3, 0); m.ball(0.12).scale(1, 0.7, 1.4).at(s * 0.15, 0.08, 0.05) }); m.part('arm_' + n, [s * 0.36, 1.08, 0], () => { m.paint('#2f86dd', 'cloth'); m.capsule(0.08, 0.5).at(s * 0.42, 0.86, 0); m.paint('#ffd9b0'); m.ball(0.09).at(s * 0.43, 0.6, 0) }) }
  }).put(o)],
]
/** Another of whoever somebody plays now. The second one is her brother, dressed as in main.ts. */
export const another = (g: Game, o: BodyOptions, p = g.player): Body => p.index ? g.character('adventurer_m', o).wear('cape', false) : BODIES[g.state.body ?? 0][1](g, o)
