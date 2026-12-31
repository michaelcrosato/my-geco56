// The Playground: a place to run about without a goal, where the flagship character shows all it can do.
import { game, type Character } from 'geco'
import { bot } from './keys'
import { LAP, run } from './lap'
import { STATIONS } from './stations'
import { TOOLS, tools } from './tools'
import { arrive, title } from './views'
import { yard } from './yard'

game({
  title: 'The Playground', tagline: 'Nothing to win. Run, jump, climb.', look: 'storybook', theme: { base: 'clean', title: 'fredoka', accent: '#ffb400' }, music: 'lake_boat_guitar', players: { min: 1, max: 2, split: true },
  controls: { hero: true, dash: { key: 'KeyV', pad: 'y', touch: 'small' }, show: { label: 'Show me', icon: 'play', key: 'KeyH', pad: 'lb', touch: 'small' }, ...TOOLS },
  attract: [{ name: 'up the tower', skip: 8, play: (g) => g.state.yard.way('tower') }, { name: 'off the ground', play: (g) => g.state.yard.way('chain') }, { name: 'the lap', skip: 9, play: (g) => g.state.yard.lap() }], // whoever leaves the title alone sees what is possible here
  play(g, { at }) {
    const place = yard(g, STATIONS), { id, pos: [x, y, z], yaw, look, pitch = 0.15 } = place.start(at)
    for (const p of g.players) {
      const side = p.index - (g.players.length - 1) / 2 // two of them stand side by side
      g.character(p.index ? 'adventurer_m' : 'adventurer_f', { pos: [x + Math.cos(yaw) * side, y, z - Math.sin(yaw) * side], rot: yaw, control: p, skills: true, handling: 'flow', camera: { mode: 'third', pitch, yaw: look } }).wear('cape', false)
    }
    if (g.demo) { title(g, place); (g.player.entity as Character).possess(bot(g, run(LAP, 'round')), false) } else if (!id && !g.attract.now) arrive(g) // behind the title she runs the lap by herself
    tools(g, place) // for whoever builds moves: slow motion, the skeleton, another body. Leave it out of a game of your own
  },
})
