import { game } from 'geco'

game({
  title: 'Firefly Supper', look: 'storybook', controls: ['jump', 'sprint'],
  play(g) {
    const world = g.world({ biome: 'mushroom', time: 'dusk' })
    const gecko = g.creature('dinosaur', {
      plan: 'quadruped', color: 'limegreen', tall: 1.5,
      pos: [0, 0], control: true, hp: 100,
    })
    let eaten = 0

    for (const pos of world.spots(9, { from: 10, apart: 10 })) {
      g.pickup({ shape: 'orb', color: 'gold', pos, get: () => {
        if (++eaten === 9) g.win({ text: 'Full to the tail.' })
      } })
      g.creature('spider', {
        pos, tall: 1.1, color: 'crimson', team: 'hungry',
        brain: { kind: 'melee', damage: 12 },
      })
    }

    g.hud.count('fireflies', { value: () => eaten, max: 9, icon: 'fly' })
    gecko.on('death', () => g.lose({ text: 'Somebody else ate them.' }))
    g.music({ style: 'orchestral' })
  },
})
