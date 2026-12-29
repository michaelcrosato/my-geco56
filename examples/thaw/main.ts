// The land itself is the opponent, and the prize: winter lies over a valley and creeps back wherever no fire holds it off. A white hound follows your prints through the snow; on thawed ground you leave none. The page about it: ./geco docs regions
import { game, type Entity, type Game, type Place } from 'geco'

const FIRES: { name: string; text: string; at: [number, number] }[] = [
  { name: 'Ferry Cross', text: 'Where the last cart turned back', at: [0, 6] }, { name: 'Heron Mere', text: 'Frozen since Martinmas', at: [38, 26] }, { name: 'Nine Elms', text: 'There were ten', at: [26, -34] },
  { name: 'The Old Fold', text: 'The sheep went first', at: [-34, -26] }, { name: 'Saint Oda’s Rest', text: 'She promised them a spring', at: [-32, 34] },
]
/** An iron basket on three legs. */
const brazier = (g: Game, at: Place) => g.model((m) => { m.paint('#2b2d31', 'metal'); m.around(3, 0.34, () => m.box(0.06, 0.95, 0.06).turn(0.2, 0, 0).at(0, 0.45)); m.lathe([[0.26, 0.8], [0.5, 1.02], [0.56, 1.24], [0.5, 1.24], [0.42, 1.04], [0, 0.96]]); m.paint('#4a3322', 'wood'); m.around(5, 0.18, () => m.box(0.09, 0.5, 0.09).turn(0.5, 0.4, 0).at(0, 1.2)) }).put({ pos: at, tag: 'fire', body: 'static' })

game({
  title: 'Thaw', tagline: 'Five fires against one winter.', look: 'storybook', music: { style: 'dungeon' }, players: { max: 2, split: true },
  controls: { jump: true, interact: true, map: true },
  menu: { options: { view: ['Behind her', 'From above'], hour: ['Dusk', 'Night', 'Day'] }, howto: 'Your lantern burns down in the snow and fills up at a fire. The hound follows your prints, but keeps off while the lantern is bright. Thawed ground keeps no prints, and falling snow fills them.' },
  play(g) {
    const s = g.state, LIT = 15, day = g.option('hour') === 'Day', burning: string[] = s.burning ??= [] /* a checkpoint keeps it */
    const land = g.world({ biome: 'meadow', time: day ? 'afternoon' : g.option('hour') === 'Night' ? 'night' : 'dusk', size: 150, seed: 7, landmarks: false, trees: 0.8, flat: FIRES.map((f) => ({ at: f.at, r: 7 })) }); g.water({ area: { at: [50, 34], r: 13 }, depth: 2.6 }); g.pave('square', { at: FIRES[0].at, r: 5.5 })
    const winter = g.veil('snow', { grows: 0.6, freezes: true }); winter.fill()

    const heroes = g.players.map((p) => {
      const h = g.character(p.index ? 'ranger_m' : 'ranger_f', { pos: [p.index * 2 - 1, -4], control: p, hp: 100 }), lamp = g.light({ on: h, pos: [0.5, 0.95, 1], color: '#ffb45a', range: 9 }); h.data.oil = 1; p.camera.follow(h, g.option('view') === 'From above' ? { mode: 'iso', distance: 34 } : 'third')
      g.frame(() => { lamp.power = 0.15 + h.data.oil }); p.hud.bar('lantern', { value: () => h.data.oil, icon: 'lantern', color: '#ffb45a' }); p.hud.bar('health', h); h.on('death', () => { if (g.players.every((q) => !q.entity?.alive)) g.lose({ text: 'In spring they found the lantern.' }) }); return h
    })

    // ---- the fires ----
    for (const f of FIRES) {
      const fire = brazier(g, f.at), burns = (seconds: number) => {
        winter.clear(fire, { r: LIT, seconds, edge: '#ff8a2a' }); g.fx('bonfire', [f.at[0], fire.pos.y + 0.95, f.at[1]], { scale: 0.6 }); g.light({ pos: [f.at[0], fire.pos.y + 2.2, f.at[1]], color: '#ff9a4a', power: 2, range: 18, flicker: 0.3 })
      }; g.zone({ pos: f.at, r: 17, name: f.name, text: f.text, icon: 'campfire' }); fire.data.name = f.name; if (burning.includes(f.name)) burns(0)
      g.use(fire, { label: 'Light the fire', hold: 0.7, r: 2.4, when: (who) => !burning.includes(f.name) && who.data.oil > 0, run: (who) => {
        burning.push(f.name); who.data.oil = 1; burns(7); g.sfx('fire_ignite', { at: fire }); g.music.stinger('discovery'); g.checkpoint(f.name, { at: [f.at[0], f.at[1] - 2.5] })
        if (burning.length === FIRES.length) spring(); else if (burning.length % 2) hunt(); else g.sky.set({ weather: 'snow' }, 6)
      } })
    }
    g.hud.goal('Light the *fires*', { of: 'fire', done: (f) => burning.includes(f.data.name), value: () => `${burning.length} / ${FIRES.length}`, icon: 'campfire' }); g.hud.minimap({ range: 60, icons: { hound: '#dff2ff' } })

    // ---- the lantern, and legs: snow is cold and deep, and winter grows harder with every fire ----
    g.update((dt) => { for (const h of heroes) if (h.alive && !g.over) {
      const cold = winter.at(h) > 0.5, by = g.near(h, LIT, 'fire').some((f) => burning.includes(f.data.name)); h.speed = cold ? 4.4 : 6.2; h.data.oil = Math.min(1, Math.max(0, h.data.oil + dt * (by ? 0.5 : cold ? -1 / (44 - 5 * burning.length) : 0))); if (!h.data.oil && cold && g.clock.tick % 60 === 0) h.hurt(12, { kind: 'cold', soft: true })
    } })

    // ---- the hound: it begins at the far end of your trail, has it as long as you leave one, and keeps off light ----
    const hunt = () => {
      const old = heroes.flatMap((h) => g.prints.of(h)).filter((p) => p.left > 0.2 && g.near(p.place, 24, 'player').length === 0).pop(), far = old?.place ?? land.spots(1, { from: 45, room: 3 })[0], hound = g.creature('wolf', { name: 'The Hound of Winter', pos: far, tall: 2, hp: 400, tag: 'hound', eyes: 'glow', lids: -0.4, mouth: 'jagged', teeth: 'fangs', tuft: 'mane', sizes: { legs: 1.3, snout: 1.2 }, colors: { main: '#f2f8ff', second: '#a9c6e2', accent: '#dff0ff', eyes: '#5fd8ff' } })
      g.brain(hound, 'melee', { tracks: true, sight: 10, damage: 24, speed: 5.6, roam: 26, notice: 0.5, light: day ? undefined : 'flee' }); g.sfx('wolf_howl_1', { at: hound, range: 120 }); hound.on('notice', (n) => { if (n.what === 'print') { g.sfx('bison_growl_1', { at: hound }); g.hud.toast('It has your trail') } })
      // Ice carries it, until the fire at the mere is lit.
      const over = g.update(() => { if (g.water.depth(hound.pos.x, hound.pos.z) > 0.8) { over(); g.fx('plunge', hound.pos); g.water.splash(hound.pos, 2); g.hud.banner('The mere has it', 'Winter keeps no friends'); s.sunk = (s.sunk ?? 0) + 1; hound.remove(); g.after(35, () => { if (!g.over && burning.length < FIRES.length) hunt() }) } })
    }

    if (burning.length) g.after(4, hunt)

    // ---- the last fire ----
    const spring = async () => {
      const last = heroes.find((h) => h.alive) as Entity; for (const w of g.all('hound')) { g.fx('vanish', w.pos); w.remove() } winter.grows = 0; winter.clear([0, 0], { r: 130, seconds: 9, edge: '#ffd27a' }); g.veil('grown').spread([0, 0], { r: 130, seconds: 11 })
      g.sky.set({ time: 'dawn', weather: 'fair' }, 8); g.music({ style: 'folk' }, { fade: 3 }); void g.camera.shot([last.pos.x + 26, last.pos.y + 20, last.pos.z - 26], [last.pos.x + 34, last.pos.y + 34, last.pos.z - 34], last, last, 8)
      await g.wait(9); g.win({ text: 'The mere cracked like a bell, and then the larks began.', stats: { 'Hounds drowned': s.sunk ?? 0 }, stars: g.time < 150 ? 3 : g.time < 240 ? 2 : 1, best: { Time: g.time } })
    }
  },
})
