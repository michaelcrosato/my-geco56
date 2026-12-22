import { game } from 'geco'
game({
  title: 'Walk', look: 'storybook', controls: ['jump', 'attack', 'heavy', 'roll', 'sprint', 'crouch', 'block', 'interact', 'lock'],
  play(g) {
    g.sky({ time: 15.5 })
    g.plane({ size: [120, 0, 120], mat: '#8fb56b' })
    for (let i = 0; i < 7; i++) g.box({ pos: [6, 0.15 + i * 0.3, 4 + i * 0.5], size: [3, 0.3, 0.5], mat: '#b9a58a' })
    g.box({ pos: [6, 1.05, 10], size: [3, 2.1, 5], mat: '#b9a58a' })
    g.ramp({ pos: [-6, 1, 8], size: [3, 2, 6], mat: '#9aa5b5' })
    g.box({ pos: [0, 1.5, 12], size: [6, 3, 0.6], mat: '#c98' })
    for (let i = 0; i < 6; i++) g.box({ pos: [-3 + i * 0.7, 0.4, 7], size: 0.6, mat: 'orange', body: 'dynamic', mass: 12 })
    const hero = g.character('toy_knight', { pos: [0, 0], hp: 100, control: true, fight: { stamina: 100 }, hold: { right: 'toy_sword_steel', left: 'toy_shield_round' } })
    g.character('toy_mage', { pos: [2.5, 2], rot: 2 }).look(hero)
    g.character('toy_barbarian', { pos: [0, 3.4], rot: 3.1, hp: 45, team: 'foe', tag: 'enemy', hold: 'toy_axe_double' })
    const kinds = ['coin', 'gem', 'heart', 'star', 'orb', 'key', 'crystal'] as const
    kinds.forEach((shape, i) => g.pickup({ shape, pos: [-4.5 + i * 1.1, -2.5], get: () => { g.state.got = (g.state.got ?? 0) + 1 } }))
  },
})
