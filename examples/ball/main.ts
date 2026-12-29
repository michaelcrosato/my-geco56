import { game, type Character } from 'geco'
import { BODIES } from './people'
// The Gramophone Ball: five guests and a conductor made with g.body (people.ts). Whoever you are, bring the others onto the floor.
/** How each of them is called, dances, and answers. */
const GUESTS = {
  pip: { name: 'Pip', dance: 'dance_roll', first: 'Is it a real ball? With *cake*?', yes: 'I can spin until I fall over. Look!' },
  granny: { name: 'Granny Oda', dance: 'dance_charleston', first: 'My knees? My knees were champions once.', yes: 'Hold my shawl, dear. No, wait. I need it.' },
  prince: { name: 'Prince Quill', dance: 'dance_hips', first: 'One asks a prince properly. With a *bow*.', yes: 'Charming. You may watch me.' },
  captain: { name: 'Captain Brack', dance: 'dance2', first: 'Dance? On *one* leg? Ha! Hold my hook.', yes: 'She rolls, she rolls! What a sea!' },
  kettle: { name: 'Kettle', dance: 'moonwalk', first: 'Bzz. Spring at four per cent. Please *wind*.', yes: 'Ding! Tea is ready. So am I.' },
} as const
type Guest = keyof typeof GUESTS
const ids = Object.keys(GUESTS) as Guest[]

game({
  title: 'The Gramophone Ball', tagline: 'Nobody sits when the maestro turns his head', look: 'storybook', controls: ['jump', 'sprint', 'interact'], bodies: BODIES,
  menu: { picks: { who: { label: 'Who are you?', items: ids.map((id) => ({ id, label: GUESTS[id].name, model: id })) } }, howto: ['Ask every guest to dance: [interact]. When all are on the floor, the maestro plays.'] },
  play(g) {
    g.sky({ time: 19.4, clouds: 0.3 }); g.plane({ size: 90, mat: 'cobblestone_fan' }); g.cylinder({ pos: [0, 0.1, 0], r: 6.2, h: 0.2, mat: 'planks_oak' }); g.cylinder({ pos: [0, 0.35, 7.6], r: 1.5, h: 0.7, mat: 'wood_dark' })
    // Eight masts around the floor, with lamps on strings between them.
    const mast = (i: number) => [Math.sin((i + 0.5) * Math.PI / 4) * 8.8, Math.cos((i + 0.5) * Math.PI / 4) * 8.8] as const
    g.model((m) => { for (let i = 0; i < 8; i++) { const [x, z] = mast(i), [u, w] = mast(i + 1); m.paint('wood'); m.cylinder(0.07, 4.2).at(x, 2.1, z); m.paint('#3a2f2a'); m.tube([[x, 4.1, z], [(x + u) / 2, 3.2, (z + w) / 2], [u, 4.1, w]], 0.012); for (let j = 1; j < 6; j++) { const t = j / 6; m.paint(['#ffd27a', '#ff9d6b', '#ffe9b0'][j % 3], 'lamp'); m.ball(0.09).at(x + (u - x) * t, 4.03 - 3.6 * t * (1 - t), z + (w - z) * t) } } }).put({ pos: [0, 0], body: 'none' })
    for (let i = 0; i < 4; i++) { const [x, z] = mast(i * 2 + 1); g.light({ pos: [x * 0.7, 3.2, z * 0.7], color: '#ffb468', power: 5, range: 12 }) }
    for (let i = 0; i < 15; i++) { const a = i * Math.PI * 2 / 15; g.prop((['house_1', 'house_2', 'house_3', 'house_4'] as const)[i % 4], { pos: [Math.sin(a) * 18, Math.cos(a) * 18], rot: a + Math.PI }) }
    const cake = g.model((m) => { for (let i = 0; i < 3; i++) { m.paint(['#f3d8c0', '#d98a9a', '#f3d8c0'][i]); m.cylinder(0.52 - i * 0.13, 0.24).at(0, 0.12 + i * 0.24); m.paint('#fff6ec'); m.ring(0.5 - i * 0.13, 0.035).at(0, 0.24 + i * 0.24) } m.paint('#c0392b', 'gloss'); m.around(9, 0.34, () => m.ball(0.045).at(0, 0.52)); m.ball(0.07).at(0, 0.78) })
    for (const x of [8.6, -8.6]) { g.prop('toy_table_round_1', { pos: [x, 1.8] }); cake.put({ pos: [x, 1, 1.8], body: 'none' }) }
    g.music('witch_waltz', { volume: 0.25 })

    const me = (g.player.data.who as Guest) ?? 'pip', hero = g.character(me, { pos: [0, -4.4], control: true, name: GUESTS[me].name }), maestro = g.character('maestro', { pos: [0, 0.7, 7.6], rot: Math.PI })
    const guests = ids.filter((id) => id !== me), floor = guests.map((_, i): [number, number] => [Math.sin(i * Math.PI / 2 + 0.8) * 3.2, Math.cos(i * Math.PI / 2 + 0.8) * 3.2]), seats: [number, number, number][] = [[7.2, 3.1, 3.6], [7.3, -0.4, 4.6], [-7.2, 0.6, 1.4], [-7, 3.6, 2.2]]
    const dances = (who: Character, id: Guest) => { who.feel('joy', 0); void who.play(GUESTS[id].dance, { loop: true }) }; let on = 0
    guests.forEach((id, i) => {
      const { name, first, yes, dance } = GUESTS[id], [x, z, rot] = seats[i], e = g.character(id, { pos: [x, z], rot, name, tag: 'guest' })
      g.use(e, { label: id === 'kettle' ? 'Wind up' : 'Ask to dance', hold: id === 'kettle' ? 1.2 : 0, once: true, run: async () => {
        await g.say(e, first); if (id === 'prince') await hero.play('bow'); await g.say(e, yes); e.data.dances = true; next(); await e.goTo(floor[i]); e.face(hero); void e.play(dance, { loop: true, speed: 0.8 }); g.hud.toast(`${name} dances`); if (++on === guests.length) void ball()
      } })
    })
    const next = () => { const e = g.all('guest').find((x) => !x.data.dances); if (e) g.hud.goal(`Ask *${e.name}* to dance`, { at: e }) }; next()
    const ball = async () => {
      await g.cutscene(async () => {
        hero.pos = [0, 0.2, 0.4]; hero.face(maestro)
        await g.camera.shot([2.6, 2.2, 3.4], [1.4, 2.6, 4.6], maestro, maestro, 2.4); void maestro.play('bow'); await g.wait(1.4)
        g.music('witch_waltz', { volume: 1 }); void maestro.play('cast_loop', { loop: true }); dances(hero, me); g.fx('confetti', [0, 4, 0]); await g.camera.shot([-7.5, 2.4, -6.5], [7, 3, -7], [0, 1, 0], [0, 1, 0], 9)
      }); g.win({ title: 'What a night!' })
    }
  },
})
