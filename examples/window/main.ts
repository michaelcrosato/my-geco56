import { game, type Place } from 'geco'
// A house in the woods at dusk. From outside its windows show what burns behind them: put out every lamp you find, go home, and look back once.
game({
  title: 'One Window Too Many', tagline: 'Put out the lamps. Go home.', look: 'storybook', controls: ['jump', 'sprint', 'interact'],
  play(g) {
    const s = g.state; s.left = 3; g.world({ biome: 'pinewood', time: 'dusk', size: 170, seed: 11, trees: 0.8 }); g.music({ style: 'calm' })
    const house = g.level(`
      ##=###=######
      #.....#.....#
      =..B..+..K..=
      #.....#.....#
      ###+####+####
      #.......#...#
      =...L...%.S.#
      #.......#...#
      ##=##+##=#=##`, { style: 'house', at: [0, 0], seed: 4, outside: { walls: 'logs', roof: 'shingles', porch: 'porch', trim: '#e9dcc0', door: '#a8452f' }, rooms: { L: 'living', K: 'kitchen', B: 'bedroom', S: 'study' } })
    const [living, kitchen, bedroom, secret] = ['L', 'K', 'B', 'S'].map((c) => house.roomAt(house.find(c)[0])!), lamps = (room: typeof secret) => house.lamps.filter((l) => l.room === room.id), door = house.at(5, 8), gate: Place = [door.x, door.z + 26]
    // The room that nobody knows of has a light of its own colour, and its door stays shut until somebody has seen that from outside.
    const wall = house.doors.find((d) => d.is('secret'))!, cat = g.creature('cat', { pos: secret.center, tall: 0.6 }), hero = g.character('ranger_f', { pos: [door.x, door.z + 9], rot: Math.PI, control: true }); wall.lock(); for (const l of lamps(secret)) l.color.set('#7fe0d0')
    for (const room of [living, kitchen, bedroom]) g.use(g.prop('toy_candle_lit_large', { pos: house.nearest(room.center), body: 'static', tag: 'candle' }), { label: 'Put out the light', once: true, run: () => {
      for (const l of lamps(room)) l.on = false; g.sfx('switch'); if (--s.left) g.hud.goal(`Put out the *lamps*: ${s.left} left`, { at: null }); else g.hud.goal('All dark. Go *home*, down the path', { at: gate })
    } })
    g.zone({ pos: gate, r: 7, enter: async () => {
      if (s.left || s.seen) return; s.seen = true; await g.cutscene(async () => { const y = g.groundAt(door.x, door.z + 27), light = house.at(10, 8); await g.camera.shot([door.x - 2, y + 2.4, door.z + 27], [door.x - 1, y + 2, door.z + 20], light, light, 4) }); wall.unlock(); g.hud.goal('One window is *still lit*. Which room is that?', { at: null })
    } })
    g.zone({ pos: secret.center, r: 2.2, once: true, enter: async () => { cat.look(hero); g.sfx('cat_meow_1'); await g.say(cat, 'You looked back. Hardly anybody ever looks back.'); g.win({ text: 'It was only the cat. She likes to read late.' }) } })
    g.hud.goal('Put out the *lamps*: 3 left', { at: null })
  },
})
