import { game } from 'geco'

game({
  title: 'Emberwood: The Last Beacon', tagline: 'Five embers. One night.', look: 'storybook',
  controls: ['attack', 'block', 'roll', 'jump', 'sprint', 'interact'],
  menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] }, howto: 'Raise your shield just before a blow lands to parry it.' },
  play(g) {
    const NEED = 5, s = g.state; s.embers = 0
    const world = g.world({ biome: 'autumn', time: 'golden', size: 160, flat: [{ at: [0, 0], r: 9 }] })
    g.music({ style: 'orchestral' })

    const hero = g.character('ranger_f', { pos: [0, -5], control: true, hp: 100, hold: { right: 'sword_1', left: 'shield_round' }, fight: true })
    const beacon = g.model((m) => {                                    // your own models are what makes a game yours
      m.paint('#8d8578', 'stone'); m.cylinder(1.5, 0.5, { top: 1.25, sides: 10 }).at(0, 0.25); m.around(9, 1.2, () => m.rock(0.5, 0.4).at(0, 0.6))
      m.paint('wood'); m.around(6, 0.45, () => m.cylinder(0.11, 1.3).turn(-0.6).at(0, 1))
    }).put({ pos: [0, 2], tag: 'beacon' })
    const [hermitAt, ...places] = world.spots(NEED + 1, { from: 12, apart: 22, room: 3 })

    for (const at of places) {
      g.pickup({ shape: 'orb', color: '#ffb347', pos: at, get: () => {
        s.embers++; g.hud.toast(`Ember ${s.embers} of ${NEED}`, { icon: 'fire', kind: 'good' })
        if (s.embers === NEED) g.hud.goal('Light the *beacon*')
      } })
      for (let i = 0; i < 2; i++) g.character(i ? 'orc' : 'goblin', { pos: world.random({ near: at, r: 5 }), hp: i ? 45 : 25, tag: 'enemy', brain: { kind: 'melee', damage: i ? 14 : 8, roam: 5, leash: 25, signs: true } })
    }
    const hermit = g.character('monk', { name: 'Brother Ash', voice: 'george', pos: world.random({ near: [4, -3], r: 2 }), rot: 3 })   // the build records what he says
    g.use(hermit, { label: 'Talk', run: () => g.say(hermit, `The night takes what it can see. Bring me *${NEED} embers* and the beacon will burn again.`) })

    g.use(beacon, { label: 'Light the beacon', hold: 1, when: () => s.embers >= NEED, run: async () => {
      g.fx('bonfire', beacon.pos, { scale: 1.6 }); g.fx('levelup', hero); g.sky.set({ time: 'dawn' }, 4); hero.play('cheer')
      await g.wait(2.5); g.win({ text: 'The road is safe again.', stats: { Time: `${Math.round(g.time)} s`, Health: hero.hp }, stars: hero.hp > 60 ? 3 : hero.hp > 25 ? 2 : 1 })
    } })

    g.hud.bar('health', hero); g.hud.count('embers', { value: () => s.embers, max: NEED, icon: 'fire' })
    g.hud.goal('Find the *embers* in the wood', () => `${s.embers} / ${NEED}`)
    g.hud.minimap({ range: 45, icons: { enemy: '#ff5a4a', pickup: '#ffb347' } })
    g.on('death', 'enemy', (e) => g.pickup({ shape: 'heart', pos: e.pos, magnet: 3, life: 12, get: () => hero.heal(15) }))
    hero.on('death', () => g.lose({ text: 'The night took the wood.' }))
    g.update(() => g.music.mood(g.near(hero, 14, 'enemy').length ? 1 : 0.2))
    void hermitAt
  },
})
