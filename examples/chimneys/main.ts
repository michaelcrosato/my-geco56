// Chimney Green: a sweep grows a garden on the roofs of an old town. Earth beside a chimney stays warm for as long as somebody below has a fire, so
// who feeds the neighbours in autumn has the only green roofs in winter. Fields, days, a bag and furniture: ./geco docs gardens bags
import { game, type Entity, type Field, type Game } from 'geco'
import { ROOFS, build, chimney, hoist, letterbox, roofAt, topHat } from './town'

/** Who lives below, where their chimney stands and the bed beside it, and what they would like, one after the other. */
const NEIGHBOURS = [
  { name: 'Tilda', at: [-5.6, 3.9], bed: [-2.4, 3.7], wants: [['radish', 4, 'four radishes'], ['carrot', 6, 'six carrots'], ['leek', 4, 'four leeks'], ['pea', 6, 'a bowl of peas']], thanks: 'Soup! I shall keep the stove going.' },
  { name: 'Mr Ambrose', at: [20.4, 4.6], bed: [16.9, 4.2], wants: [['turnip', 4, 'four turnips'], ['beet', 4, 'four beetroots'], ['kale', 3, 'some kale'], ['strawberry', 5, 'five strawberries']], thanks: 'Most kind. I had been burning my chairs.' },
  { name: 'The twins', at: [6, 17.4], bed: [2.3, 17], wants: [['carrot', 4, 'four carrots'], ['pumpkin', 1, 'a pumpkin'], ['tomato', 4, 'four tomatoes'], ['sunflower', 1, 'a sunflower']], thanks: 'We are baking! Can you smell it?' },
] as const
const CROPS = ['radish', 'carrot', 'turnip', 'beet', 'leek', 'kale', 'pumpkin', 'lettuce', 'pea', 'strawberry', 'tomato', 'sunflower', 'tulip'] as const
/** Days for which one gift keeps a stove burning. */ const BURNS = 3

game({
  title: 'Chimney Green', tagline: 'A garden above the town', look: 'storybook', controls: ['hero', 'bag', 'placing'], players: { max: 2, split: true },
  menu: { howto: ['The *spade* digs, the *can* waters, *seeds* are sown: [interact] does what you hold. Hold it to go on along the row. An empty hand does whatever is due.', 'Send your neighbours what they like: their stoves keep your earth warm, in winter too.', 'Sleep when you are done, by day with the button held. Everything is kept.'] },
  play(g) {
    const S = g.state, windows = build(g); S.fires = [2, 0, 0]; S.gifts = [0, 0, 0]
    const bag = g.bag({ start: { spade: 1, can: 1, radish_seeds: 6, carrot_seeds: 6 }, money: 40 }), home = g.placing({ area: (at) => roofAt(at) >= 0 || 'That would fall into the street.' })
    const beds = NEIGHBOURS.map(({ bed: [x, z] }, i) => g.field({ at: [x, ROOFS[i].y, z], size: [5, 3], crops: [...CROPS], bed: i === 1 ? 'stones' : 'planks' }))
    home.put('bed', [5.6, 0, 4], { yaw: Math.PI }); home.put('chest', [3.4, 0, 5.2], { yaw: Math.PI }); home.put('lamp', [6.6, 0, -0.4]); home.put('bench', [-3.4, 0, -5.1]); home.put('pot', [-6.7, 0, -1.2]); home.put('lantern', [-0.6, 0.9, 11.6]); home.put('lamp', [12.2, 0.5, -2.6])
    const box = letterbox(g).put({ pos: [-6.6, 0, -4.6], rot: 0.5, body: 'static' }), market = hoist(g).put({ pos: [2.6, 0, -4.9], body: 'static' })
    const days = g.days({
      minutes: 7, length: 5, seasons: ['autumn', 'winter', 'spring', 'summer'], letterbox: box,
      letters: [
        { day: 1, from: 'Tilda, below', text: 'My chimney runs *right through your garden*. Keep me in soup and I will keep your earth warm. Four radishes would do nicely, just drop them in.' },
        { day: 2, from: 'Mr Ambrose', text: 'Over the planks, the *tall chimney*. I am told you grow turnips.', gives: { turnip_seeds: 5 } },
        { day: 3, from: 'The twins', text: 'Ours is the one at the back!! We like carrots, and we have an *oven*.', gives: { leek_seeds: 4 } },
        { day: 6, from: 'Tilda, below', text: 'Snow. Whoever still has a fire on the *longest night*, let us all meet on your roof.' },
      ],
      feasts: [{ label: 'The longest night', season: 'winter', date: 3, icon: 'moon_stars', text: 'Everybody with a fire comes up at dusk.' }],
    })
    g.sky({ time: 6, weather: 'fair' }); Object.assign(S, { $days: days, $beds: beds, $home: home, $bag: bag }) // for its test
    const heroes = g.players.map((p, i) => { const h = g.character(['villager_m_2', 'villager_f_3'][i], { pos: [i * 1.4 - 0.6, 0, -1.6], rot: 0, control: p, camera: 'third' }); h.hold('head', topHat(g)); return h })
    g.use(market, { label: 'Market', run: (who) => void bag.trade({ who, title: 'Up from the market', sells: ['radish_seeds', ...CROPS.slice(1).filter((c) => beds[0].crops.get(c)!.seasons.includes(days.season)).map((c) => `${c}_seeds`), 'lamp', 'lantern', 'bench', 'table', 'pot', 'fence', 'path', 'rug', 'long_can', 'broad_spade'] }) })

    const stoves = NEIGHBOURS.map((n, i) => {
      const y = ROOFS[i].y, e = chimney(g).put({ pos: [n.at[0], y, n.at[1]], rot: Math.PI, body: 'static', name: `the chimney of ${n.name}` }), wish = () => n.wants[S.gifts[i] % n.wants.length]
      g.use(e, {
        label: 'Send down', r: 1.5, needs: () => { const [crop, k, said] = wish(); return !bag.has(crop, k) && `${n.name} would like *${said}*.` }, run: (who: Entity) => {
          const [crop, k] = wish(), worth = Math.round(bag.item(crop).price! * k * 1.6) + 10; bag.take(crop, k); bag.money += worth; S.gifts[i]++; S.fires[i] = Math.min(6, Math.max(0, S.fires[i]) + BURNS); g.fx('coins', e, { to: who }); g.sfx('fireball', { at: e, volume: 0.4 }); void g.say(n.name, n.thanks, { seconds: 5 })
        },
      })
      const top = vec3(n.at, y + 3), lamp = g.light({ pos: vec3(n.at, y + 3.3), color: '#ff9a4a', power: 0.8, range: 7, flicker: 0.4 }); let smoke: { stop(): void } | undefined
      return () => { const on = S.fires[i] > 0; beds[i].warm = on; lamp.enabled = on && g.sky.now.dark > 0.3; if (on && !smoke) smoke = g.fx('smoke', top, { scale: 0.7, color: '#d9d4cc' }); else if (!on && smoke) { smoke.stop(); smoke = undefined } }
    })
    g.on('morning', () => { S.fires.forEach((n: number, i: number) => { S.fires[i] = Math.max(0, n - 1); if (n === 1) g.hud.toast(`${NEIGHBOURS[i].name}'s stove has gone out.`, { icon: 'snowflake', kind: 'warn' }) }) })
    g.on('dusk', () => { if (days.feasts().length && !S.met) void party(g, beds) })
    g.update(() => { for (const s of stoves) s(); for (const h of heroes) if (h.pos.y < -4) { h.pos.set(0, 0.1, -1.6); h.vel.set(0, 0, 0); g.hud.toast('Tilda’s washing line has caught you.', { icon: 'shirt' }) } })
    g.frame(() => windows(g.sky.now.dark > 0.25))
    g.hud.count('stoves', { value: () => S.fires.filter((n: number) => n > 0).length, max: 3, icon: 'flame', label: 'stoves' }); if (!g.continued) void g.hud.hint('*Tilda* wants radishes: dig, then take the seeds, then the can. Hold [interact] along the row.', { once: 'row' })
  },
})
const vec3 = ([x, z]: readonly [number, number], y: number): [number, number, number] => [x, y, z]

/** The longest night: who has a fire comes up. */
async function party(g: Game, beds: Field[]) {
  const S = g.state, come = NEIGHBOURS.filter((_, i) => S.fires[i] > 0), n = come.length; S.met = true
  const guests = come.map((who, i) => { const e = g.character(['villager_f_4', 'villager_m_3', 'villager_f_2'][NEIGHBOURS.indexOf(who)], { pos: [-3 + i * 2.4, 0, -3.2], rot: Math.PI, name: who.name }); g.fx('appear', e.pos); return e })
  if (n) { await g.wait(1); g.fx('fireworks', [0, 9, -8]); await g.say(guests[0], n === 3 ? 'All of us, on one roof! Look how green it is.' : 'It is good to be warm. Next year there will be more of us.') }
  const green = beds.reduce((k, b) => k + b.count('growing') + b.count('ripe'), 0)
  await g.report({ title: 'The longest night', text: n === 3 ? 'From tomorrow the days grow longer.' : n ? 'Some chimneys stayed cold.' : 'Nobody came. The stoves are out.', rows: [{ icon: 'flame', label: 'Neighbours who came', value: n, kind: n ? 'good' : undefined }, { icon: 'leaf', label: 'Green in the snow', value: green }, { icon: 'gift', label: 'Gifts sent down', value: S.gifts.reduce((a: number, b: number) => a + b, 0), kind: 'total' }], next: 'Good night' })
}
