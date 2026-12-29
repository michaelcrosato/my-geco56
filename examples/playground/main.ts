// The Playground: a place to run about without a goal, where the flagship character shows all it can do.
import { game } from 'geco'
import { bot } from './keys'
import { LAP, run } from './lap'
import { STATIONS } from './stations'
import { TOOLS, tools } from './tools'
import { arrive, title } from './views'
import { yard } from './yard'

game({
  title: 'The Playground', tagline: 'Nothing to win. Run, jump, climb.', look: 'storybook', theme: { base: 'clean', title: 'fredoka', accent: '#ffb400' }, music: 'lake_boat_guitar',
  controls: { hero: true, dash: { key: 'KeyV', pad: 'y', touch: 'small' }, show: { label: 'Show me', icon: 'play', key: 'KeyH', pad: 'lb', touch: 'small' }, ...TOOLS },
  attract: [{ name: 'up the tower', skip: 8, play: (g) => g.state.yard.way('tower') }, { name: 'off the ground', play: (g) => g.state.yard.way('chain') }, { name: 'the lap', skip: 9, play: (g) => g.state.yard.lap() }], // whoever leaves the title alone sees what is possible here
  play(g, { at }) {
    const place = yard(g, STATIONS), { id, pos, yaw, look, pitch = 0.15 } = place.start(at)
    const hero = g.character('adventurer_f', { pos, rot: yaw, control: true, skills: true, handling: 'flow', camera: { mode: 'third', pitch, yaw: look } }); hero.wear('cape', false)
    if (g.demo) { title(g); hero.possess(bot(g, run(LAP, 'round')), false) } else if (!id && !g.attract.now) void arrive(g) // behind the title she runs the lap by herself
    tools(g, place)
  },
})
