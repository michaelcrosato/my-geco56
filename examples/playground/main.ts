// The Playground: a place to run about without a goal, where the flagship character shows all it can do.
import { game } from 'geco'
import { STATIONS } from './stations'

game({
  title: 'The Playground', tagline: 'Nothing to win. Run, jump, climb.', controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact'],
  play(g) {
    g.plane({ size: [88, 0, 76], mat: 'grass_lawn' })
    const hero = g.character('adventurer_f', { pos: [0, -9], control: true, skills: true }); hero.wear('cape', false)
    for (const s of STATIONS) s.build({ g, at: s.at })
  },
})
