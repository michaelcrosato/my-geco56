// Three errands before the fair begins. Each is a mission: plain code that waits, from top to bottom. The goal says what to do and leads there by itself.
import { game, type Game, type Mission } from 'geco'

type Spot = [number, number]
const MILL: Spot = [48, -34], SQUARE: Spot = [4, -1], HOME: Spot = [-9, 5], ROAD: Spot[] = [[8, -5], [20, -9], [30, -21], [41, -30]]

game({
  title: 'Errands', tagline: 'Three things to do before the fair', look: 'storybook', theme: { accent: '#ffc53d' },
  controls: { jump: true, sprint: true, interact: true, gas: { touch: false }, brake: true },
  play(g) {
    const w = g.world({ biome: 'meadow', style: 'toy', size: 150, hills: 0.5, trees: 0.7, time: 9.5, seed: 'fair', flat: [{ at: [0, 0], r: 18 }, { at: MILL, r: 10 }], paths: [ROAD], width: 5 })
    village(g); g.music({ style: 'folk', mood: 'bright' })
    const hero = g.character('toy_farmer', { pos: [-5, 3.4], rot: 2.19, control: true, hp: 100 }), mira = g.character('toy_queen', { pos: [4.6, -3.2], rot: -0.9, name: 'Mira', control: false })
    const truck = g.vehicle('truck', { style: 'pickup', color: '#e2553d', driver: false, pos: [10, 0.5], rot: 2.2, speed: 17 }); g.use(truck, { label: 'Drive', when: () => !truck.rider, run: (who) => truck.enter(who) })

    // What there is to pick up gets a sign each, the nearest also at the edge of the screen: { of }.
    const bells = async (m: Mission) => {
      const all = m.own(w.spots(3, { from: 18, apart: 24, room: 2 }).map((at) => g.pickup({ model: 'toy_bell', pos: at, tag: 'bell' })))
      m.goal('Find the *three bells* that the magpie took', { of: 'bell' }); await m.until(() => all.every((b) => !b.alive))
      m.goal('Bring them to Mira', { at: mira }); await m.near(mira); m.pay(20)
    }
    // Somebody who runs away: the way there follows them.
    const sheep = async (m: Mission) => {
      const woolly = m.own(g.creature('sheep', { pos: [-24, 12], name: 'Woolly', brain: { kind: 'animal', speed: 4 } }))
      m.goal('Catch *Woolly*', { at: woolly }); await m.near(woolly, 1.8); woolly.emote('love'); g.brain(woolly, 'companion')
      m.goal('Lead her home', { at: HOME }); await m.until(() => woolly.dist(HOME) < 4); m.pay(30)
    }
    // At the wheel the way lies on the road. A clock runs, and too many bumps lose the flour.
    const flour = async (m: Mission) => {
      m.goal('Get into the *truck*', { at: truck }); await m.until(() => truck.rider === hero); m.limit(75, 'The fair has begun without bread.')
      m.goal('Drive to the mill', { at: MILL }); await m.near(MILL, 7); m.goal(null); await m.wait(0.8)
      const sacks = m.own([-0.45, 0.45, 0].map((x, i) => truck.attach(g.prop('toy_sack_loot_1', { body: 'none', scale: 0.8 }), [x, 1.15 + (i > 1 ? 0.4 : 0), -1.3]) as { remove(): void })); let left = sacks.length
      m.own(truck.on('crash', ({ speed }: { speed: number }) => { if (speed > 7 && left > 0) { sacks[--left].remove(); g.hud.toast('A sack of flour is gone', { kind: 'warn' }) } })); m.fail(() => !left, 'All the flour lies on the road.')
      m.goal('Bring the *flour* to the square', { at: SQUARE, value: () => `${left} / 3` }); await m.near(SQUARE, 6); m.pay(20 * left)
    }

    // Mira has one errand after the other. This goal stands whenever no mission is on.
    const jobs: [string, string, (m: Mission) => Promise<void>][] = [['The bells', 'The bells for the fair are gone! That *magpie* again.', bells], ['The sheep', 'Good! Now *Woolly* has gone for a walk, and she is to win a prize today.', sheep], ['The flour', 'One more: no flour, no pies. The *mill* is up on the hill.', flour]]; let next = 0
    g.hud.goal('See what *Mira* wants', { at: mira }); g.use(mira, { label: 'Talk', when: () => !g.missions.now && next < jobs.length, run: async () => {
      const [name, line, job] = jobs[next]; await g.say(mira, line); if (!await g.mission(name, job) || jobs[++next]) return
      g.fx('confetti', [0, 4, 0]); await g.say(mira, 'You are a treasure. The fair is open!'); g.win({ title: 'The fair is open', stats: { Earned: g.state.money } })
    } })
    g.hud.count('money', { value: () => g.state.money ?? 0, icon: 'coin' }); g.hud.minimap({ range: 45 })
  },
})

/** The square, open towards the mill on its hill. */
function village(g: Game) {
  const put = (name: string, x: number, z: number, rot = 0, scale = 1) => g.prop(name, { pos: [x, z], rot, scale }), flags = ['toy_flag_1_red', 'toy_flag_1_blue', 'toy_flag_1_yellow']
  put('toy_windmill_red', MILL[0] + 4, MILL[1] - 5, -0.7, 1.4); put('toy_market_blue', -7, -17, 0.55); put('toy_house_2_yellow', 13, 12, -2.4); put('toy_house_1_red', 2, 19, 3); put('toy_house_1_green', -18, 0, 1.6); put('toy_well_blue', -8, -6, 0.4); put('toy_tent_circus', 11, -12, -0.6, 1.2); put('toy_bench_plank', 6.5, 6.5, -2.5)
  for (let i = 0; i < 7; i++) { const a = 0.2 + i * 0.9; put(flags[i % 3], Math.sin(a) * 13, Math.cos(a) * 13, a) }
}
