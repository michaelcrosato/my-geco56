import { game } from 'geco'

game({
  title: 'Kettlewood: Supper for a Giant', tagline: 'Five mushrooms. One hungry giant.', look: 'storybook',
  controls: ['attack', 'block', 'roll', 'jump', 'sprint', 'interact'],
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Raise your shield just before a blow lands to parry it.' },
  play(g) {
    const NEED = 5, s = g.state; s.found = 0
    const world = g.world({ biome: 'autumn', time: 'golden', size: 160, flat: [{ at: [0, 0], r: 9 }] })
    g.music({ style: 'orchestral' })

    const hero = g.character('ranger_f', { pos: [0, -5], control: true, hp: 100, hold: { right: 'sword_1', left: 'shield_round' }, fight: true })
    const kettle = g.model((m) => {   // your own models make a game yours
      m.paint('#8d8578', 'stone'); m.cylinder(1.5, 0.5, { top: 1.25, sides: 10 }).at(0, 0.25); m.around(9, 1.2, () => m.rock(0.5, 0.4).at(0, 0.6))
      m.paint('#3c4148', 'metal'); m.lathe([[0.5, 0.5], [0.95, 0.85], [0.9, 1.45], [1, 1.5]]); m.paint('#c9722f', 'gloss'); m.cylinder(0.89, 0.05).at(0, 1.3)
    }).put({ pos: [0, 2], tag: 'kettle' })
    const places = world.spots(NEED, { from: 12, apart: 22, room: 3 })

    for (const at of places) {
      g.pickup({ model: 'low_mushroom_red', pos: at, get: () => {
        s.found++; g.hud.toast(`Mushroom ${s.found} of ${NEED}`, { icon: 'mushroom', kind: 'good' })
        if (s.found === NEED) g.hud.goal('Cook the *soup*', { at: kettle })
      } })
      for (let i = 0; i < 2; i++) g.character(i ? 'orc' : 'goblin', { pos: world.random({ near: at, r: 5 }), hp: i ? 45 : 25, tag: 'enemy', brain: { kind: 'melee', damage: i ? 14 : 8, roam: 5, leash: 25, signs: true } })
    }
    const hermit = g.character('monk', { name: 'Brother Thyme', voice: 'george', pos: world.random({ near: [4, -3], r: 2 }), rot: 3 })   // the build records what he says
    g.use(hermit, { label: 'Talk', run: () => g.say(hermit, `The giant wakes hungry at dawn. Bring me *${NEED} mushrooms* and there will be soup.`) })

    g.use(kettle, { label: 'Cook the soup', hold: 1, when: () => s.found >= NEED, run: async () => {
      g.fx('steam', [0, 1.5, 2], { scale: 1.6 }); g.fx('levelup', hero); g.sky.set({ time: 'dawn' }, 4); hero.play('cheer')
      await g.wait(2.5); g.win({ text: 'The giant ate, and went back to sleep.', stats: { Time: `${Math.round(g.time)} s`, Health: hero.hp }, stars: hero.hp > 60 ? 3 : hero.hp > 25 ? 2 : 1 })
    } })

    g.hud.bar('health', hero); g.hud.count('mushrooms', { value: () => s.found, max: NEED, icon: 'mushroom' })
    g.hud.goal('Find the *mushrooms* in the wood', () => `${s.found} / ${NEED}`)
    g.hud.minimap({ range: 45, icons: { enemy: '#ff5a4a', pickup: '#ffb347' } })
    g.on('death', 'enemy', (e) => g.pickup({ shape: 'heart', pos: e.pos, magnet: 3, life: 12, get: () => hero.heal(15) }))
    hero.on('death', () => g.lose({ text: 'Nobody made the soup.' }))
    g.update(() => g.music.mood(g.near(hero, 14, 'enemy').length ? 1 : 0.2))
  },
})
