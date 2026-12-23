// Larkhaven: a village at a river mouth that wants to fly. The town, its tools, people, seasons and goals are the engine's; the balloon, the silk and the wind are the game's own.
import { game, type Game } from 'geco'

const SILK = ['#e2583d', '#f4b83f', '#f8efdc', '#3f8f8a']
/** The great balloon: a deck, then the basket and ropes, then it rises. */
const balloon = (g: Game) => [1, 2, 3].map((step) => g.model((m) => {
  m.paint('#a87c4c', 'wood'); m.cylinder(1.75, 0.3, { sides: 24 }).at(0, 0.15); m.around(12, 1.62, () => m.box(0.09, 0.5, 0.09).at(0, 0.5)); m.ring(1.62, 0.035).at(0, 0.74)
  m.around(4, 1.3, () => { m.paint('#7a5236', 'wood'); m.cylinder(0.05, 1.5).at(0, 1); m.paint('lamp'); m.box(0.16, 0.2, 0.16).at(0, 1.8) })
  if (step < 2) return
  m.paint('#c9985a', 'wood'); m.box(0.95, 0.6, 0.95, 0.08).at(0, 0.75); m.paint('#7a5236', 'wood'); m.box(1.05, 0.1, 1.05).at(0, 1.05); m.paint('#e8dcc0'); for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) m.cylinder(0.02, step > 2 ? 1.7 : 0.8).at(x, step > 2 ? 1.9 : 1.4, z)
  if (step < 3) { for (let i = 0; i < 4; i++) { m.paint(SILK[i], 'cloth'); m.ball(0.42).scale(1.3, 0.45, 1).at(Math.cos(i * 1.57) * 1.05, 0.42, Math.sin(i * 1.57) * 1.05) } return }
  const silk = [[-1.95, 0.55, 0.55], [-1.3, 1.9, 1.9], [-0.3, 3.25, 3.25], [0.7, 3.3, 3.3], [1.45, 2.2, 2.2], [1.8, 0.7, 0.7], [1.86, 0.02, 0.02]] as [number, number, number][]
  for (let i = 0; i < 12; i++) { m.paint(SILK[i % 4], 'cloth'); m.loft(silk, { arc: [i / 12, (i + 1) / 12] }).turn(-Math.PI / 2).at(0, 4.7) }
  m.paint(SILK[1], 'cloth'); m.ring(1.66, 0.06).at(0, 4.7); m.paint('#ffb347', 'glow'); m.ball(0.16).at(0, 2.5)
}))

game({
  title: 'Larkhaven', tagline: 'A river, a hall, and a balloon to be sewn.', look: 'storybook', theme: { base: 'storybook', accent: '#c8492f' },
  menu: {
    modes: [{ id: 'story', label: 'New town', text: 'From the first hut to the great flight', icon: 'house' }, { id: 'free', label: 'Free play', text: 'All is open, nobody counts the days', icon: 'sun' }],
    options: { difficulty: ['Easy', 'Normal', 'Hard'] },
    howto: 'Draw roads, set homes beside them, and give people what they ask for: tap a home to read it. Weavers make silk from wares. Three steps of silk, and Larkhaven flies.',
  },
  town: { land: 'river', seed: 7, adviser: { name: 'Ada Quill' } },
  play(g) {
    const steps = balloon(g)
    g.town({
      goods: { silk: { label: 'Silk', icon: 'sewing_string', price: 9 } },
      kinds: {
        castle: false, cathedral: false, lighthouse: false,
        weaver: { like: 'workshop', label: 'Weaver', text: 'Weaves silk from wares. Ships pay well, and the balloon needs it.', icon: 'spinning_wheel', cost: 120, takes: { tools: 5 }, makes: { silk: 7 }, joy: 1, opens: 45 },
        balloon: {
          label: 'Great balloon', text: 'The whole town will wave.', icon: 'balloon', group: 'great', model: (step: number) => steps[step - 1], size: [2, 2], cost: 260, goods: { wood: 40, stone: 20 }, landmark: true, most: 1, joy: 9, reach: 9, opens: 70, seconds: 16,
          stages: [{ cost: 340, goods: { wood: 30, silk: 15 }, text: 'Basket and ropes' }, { cost: 480, goods: { silk: 40, tools: 10 }, text: 'Forty bales of silk' }],
        },
      },
      events: {
        larks: {
          label: 'The larks are back', icon: 'bird', text: 'Larks over the river! They stay where trees are. Plant ten, and the children will have a holiday.', from: 14, seasons: ['spring', 'summer'], warn: 1, lasts: 150,
          plan: (t, e) => { e.data.need = t.count('tree') + 10 }, during: (t, e) => { if (t.count('tree') < e.data.need) return false; e.data.ok = true; return true },
          end: (t, e) => { if (!e.data.ok) return 'The larks have flown on. There will be another spring.'; t.mood.push({ joy: 9, until: t.days + 3, why: 'Larks in the morning' }); return 'They have built their nests here. Nobody sleeps late, and nobody minds.' },
        },
      },
      goals: (ready) => [...ready.slice(0, 7),
        { title: 'Softer than wool', text: 'I have a drawing in my desk, forty years old: a balloon. A weaver could make the silk for it. Shall we?', tasks: [{ label: 'Weaver', kind: 'weaver', have: (t) => t.count('weaver') }, { label: 'Silk in the stores', have: (t) => t.stock('silk'), need: 10 }], reward: { money: 180 } },
        { title: 'The great flight', text: 'Find it a place where everybody can see it. Three steps, and then we shall look at Larkhaven from above.', tasks: [{ label: 'The balloon has risen', kind: 'balloon', have: (t) => t.houses.filter((h) => h.kind === 'balloon' && h.stage > 2 && h.up >= 1).length }] }],
      onWin: (town, balloon) => { g.after(3, () => town.fly(balloon, 14, 5)); g.win({ title: 'Larkhaven flies!', text: 'From up there the river looks like a ribbon somebody dropped.', stats: { Days: town.sim.day, People: town.sim.pop, Joy: Math.round(town.sim.joy) }, stars: town.sim.joy > 74 ? 3 : town.sim.joy > 58 ? 2 : 1, best: { Days: town.sim.day }, delay: 8, next: { label: 'Go on building', scene: 'play', params: { load: true, free: true } } }) },
    })
  },
})
