// The Playground: a place to run about without a goal, where the flagship character shows all it can do.
import { game } from 'geco'
import { bot } from './keys'
import { LAWN, run } from './lap'
import { STATIONS } from './stations'
import { TOOLS, tools } from './tools'
import { yard } from './yard'

game({
  title: 'The Playground', tagline: 'Nothing to win. Run, jump, climb.', look: 'storybook', theme: { base: 'clean', title: 'fredoka', accent: '#ffb400' }, music: 'lake_boat_guitar',
  controls: { hero: true, dash: { key: 'KeyV', pad: 'y', touch: 'small' }, show: { label: 'Show me', icon: 'play', key: 'KeyH', pad: 'lb', touch: 'small' }, ...TOOLS },
  play(g, { at }) {
    const place = yard(g, STATIONS), { pos, yaw, look } = place.start(at)
    const hero = g.character('adventurer_f', { pos, rot: yaw, control: true, skills: true, camera: { mode: 'third', pitch: 0.15, yaw: look } }); hero.wear('cape', false)
    if (g.demo) { hero.yaw = 2.07; hero.possess(bot(g, run(LAWN, 'round')), false) } // behind the title she plays by herself, before the town
    tools(g, place)
  },
})
