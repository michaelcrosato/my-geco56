// A small arena for one to four people and computer players: shove everybody off the cake. The match finds the floor, says who pushed whom, and gives those who are out a cloud.
import { game } from 'geco'

const KINDS = ['panda', 'pig', 'penguin', 'frog'] as const
game({
  title: 'Crumble', tagline: 'Four friends, one cake', look: 'candy',
  controls: { dash: { label: 'Shove', touch: 'big' }, jump: true },
  players: { min: 1, max: 4, bots: true, online: true },
  menu: { picks: { animal: { label: 'Animal', items: KINDS.map((id) => ({ id, model: id })) } }, howto: '[dash] into the others to shove them off. Whoever is out blows from a cloud.' },
  play(g) {
    g.sky({ time: 'afternoon' }); g.water({ level: -5 }); g.music({ style: 'funk' })
    // Pretty rocks all round: whoever lands on one is just as out as in the water.
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3, r = 13 + (i % 3) * 3; g.cylinder({ pos: [Math.sin(a) * r, -3.6 + (i % 3) * 0.7, Math.cos(a) * r], r: 1.6 + (i % 2) * 0.7, h: 4, mat: ['#8fd3c8', '#ffb3c7', '#c9b6ff'][i % 3] }) }
    const cake = g.cylinder({ pos: [0, -1.2, 0], r: 8.5, h: 2.4, mat: '#ffd98a', name: 'cake' })
    g.cylinder({ pos: [0, 0.03, 0], r: 8.6, h: 0.12, mat: '#ff9ec4', body: 'none' }).parent = cake
    g.camera.follow([0, 0, 0], { mode: 'group' })
    g.state.match = g.match({
      to: 3, seconds: 45,
      round(n, m) {
        cake.scale.setScalar(1)
        m.place([[-5.2, 0.1, -5.2], [5.2, 0.1, 5.2], [5.2, 0.1, -5.2], [-5.2, 0.1, 5.2]], (p, at) => {
          const c = g.creature((p.data.animal as typeof KINDS[number]) ?? KINDS[p.index % 4], { pos: at, scale: 1.7, physics: 'ball', mass: 60, control: p, camera: false })
          if (p.bot) g.bot(p, 'brawler', { skill: 0.35 + n * 0.1, middle: [0, 0] })
          return c
        })
        g.camera.follow(g.players.map((p) => p.entity!), { mode: 'group' })
      },
    })
  },
})
