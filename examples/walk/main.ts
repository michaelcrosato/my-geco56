import { game } from 'geco'
game({
  title: 'Walk', look: 'storybook', controls: ['jump', 'attack', 'roll', 'sprint', 'crouch', 'block'],
  play(g) {
    g.sky({ time: 15.5 })
    g.plane({ size: [120, 0, 120], mat: '#8fb56b' })
    for (let i = 0; i < 7; i++) g.box({ pos: [6, 0.15 + i * 0.3, 4 + i * 0.5], size: [3, 0.3, 0.5], mat: '#b9a58a' })
    g.box({ pos: [6, 1.05, 10], size: [3, 2.1, 5], mat: '#b9a58a' })
    g.ramp({ pos: [-6, 1, 8], size: [3, 2, 6], mat: '#9aa5b5' })
    g.box({ pos: [0, 1.5, 12], size: [6, 3, 0.6], mat: '#c98' })
    for (let i = 0; i < 6; i++) g.box({ pos: [-3 + i * 0.7, 0.4, 7], size: 0.6, mat: 'orange', body: 'dynamic', mass: 12 })
    const hero = g.character('toy_knight', { pos: [0, 0], control: true, hold: { right: 'sword_1handed', left: 'shield_round' } })
    g.character('toy_mage', { pos: [2.5, 2], rot: 2 }).look(hero)
    g.character('toy_barbarian', { pos: [-2.5, 2.5], rot: -2, hold: 'axe_2handed' }).play('cheer', { loop: true })
  },
})
