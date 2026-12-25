// The Playground: a place to run about without a goal, where the flagship character shows all it can do.
import { game } from 'geco'
import { STATIONS } from './stations'
import { TOOLS, tools } from './tools'
import { yard } from './yard'

game({
  title: 'The Playground', tagline: 'Nothing to win. Run, jump, climb.', look: 'storybook', theme: { base: 'clean', title: 'fredoka', accent: '#ffb400' }, 
  controls: { jump: true, roll: { key: ['KeyQ', 'mouse2'] }, crouch: { key: 'KeyC', pad: 'lt' }, sprint: { pad: 'rt' }, interact: true, ...TOOLS },
  play(g, { at }) {
    const place = yard(g, STATIONS), { pos, yaw } = place.start(at ?? location.hash.slice(1))
    const hero = g.character('adventurer_f', { pos, rot: yaw, control: true, skills: true, camera: { mode: 'third', pitch: 0.2 } }); hero.wear('cape', false)
    tools(g, place)
  },
})
