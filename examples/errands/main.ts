// Three errands before the fair begins. Each is a mission: plain code that waits, from top to bottom. The goal says what to do and leads there by itself.
import { game, type Game, type Mission } from 'geco'

const MILL: [number, number] = [47, -34], ROAD: [number, number][] = [[7, -5], [20, -9], [30, -20], [40, -30]]

game({
  title: 'Errands', tagline: 'Three things to do before the fair', look: 'storybook', theme: { accent: '#ffc53d' },
  controls: { jump: true, sprint: true, interact: true, gas: { touch: false }, brake: true },
  play(g) {
    const w = g.world({ biome: 'meadow', style: 'toy', size: 150, hills: 0.5, trees: 0.7, time: 9.5, seed: 'fair', flat: [{ at: [0, 0], r: 16 }, { at: MILL, r: 10 }], paths: [ROAD], width: 5 })
    village(g); g.music({ style: 'folk', mood: 'bright' })
    const hero = g.character('toy_farmer', { pos: [0, 7], rot: Math.PI, control: true, hp: 100 }), mira = g.character('toy_queen', { pos: [0, -3.4], name: 'Mira', control: false })
    const truck = g.vehicle('truck', { style: 'pickup', color: '#e2553d', driver: false, pos: [9.5, 1], rot: 2.4, speed: 17 }); g.use(truck, { label: 'Drive', when: () => !truck.rider, run: (who) => truck.enter(who) })

    // What there is to pick up gets a sign each, the nearest also at the edge of the screen: { of }.
    const bells = async (m: Mission) => {
      const all = m.own(w.spots(3, { from: 18, apart: 24, room: 2 }).map((at) => g.pickup({ model: 'toy_bell', pos: at, tag: 'bell' })))
      m.goal('Find the *three bells* that the magpie took', { of: 'bell' }); await m.until(() => all.every((b) => !b.alive))
      m.goal('Bring them to Mira', { at: mira }); await m.near(mira); m.pay(20)
    }
    // Somebody who runs about: the way there follows them.
    const sheep = async (m: Mission) => {
      const woolly = m.own(g.creature('sheep', { pos: [-16, 9], name: 'Woolly', speed: 6.4 })), run = [[-34, 4], [-30, -24], [-12, -30]] as const; let to: readonly [number, number] | undefined
      woolly.update = () => { woolly.move(to && woolly.dist(to as [number, number]) > 1 ? woolly.dirTo(to as [number, number]) : null, true) }
      m.goal('Catch *Woolly*', { at: woolly }); for (const next of run) { await m.near(woolly, 3.4); woolly.emote('laugh'); to = next } await m.near(woolly, 2); woolly.emote('love'); to = undefined
      woolly.update = () => { woolly.move(woolly.dist(hero) > 2.4 ? woolly.dirTo(hero) : null, true) }
      m.goal('Lead her home', { at: [-7, 5] }); await m.until(() => woolly.dist([-7, 5]) < 4); m.pay(30)
    }
    // At the wheel the way lies on the road. A clock runs, and too many bumps lose the flour.
    const flour = async (m: Mission) => {
      m.goal('Get into the *truck*', { at: truck }); await m.until(() => truck.rider === hero); m.limit(75, 'The fair has begun without bread.')
      m.goal('Drive to the mill', { at: MILL }); await m.near(MILL, 7); m.goal(null); await m.wait(0.8)
      const sacks = m.own([-0.45, 0.45, 0].map((x, i) => truck.attach(g.prop('toy_sack_loot_1', { body: 'none', scale: 0.8 }), [x, 1.15 + (i > 1 ? 0.4 : 0), -1.3]) as { remove(): void })); let left = sacks.length
      m.own(truck.on('crash', ({ speed }: { speed: number }) => { if (speed > 7 && left > 0) { sacks[--left].remove(); g.hud.toast('A sack of flour is gone', { kind: 'warn' }) } })); m.fail(() => !left, 'All the flour lies on the road.')
      m.goal('Bring the *flour* to the square', { at: [2, 1], value: () => `${left} / 3` }); await m.near([2, 1], 6); m.pay(20 * left)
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

/** The square with its tents, and the mill on its hill. */
function village(g: Game) {
  const put = (name: string, x: number, z: number, rot = 0, scale = 1) => g.prop(name, { pos: [x, z], rot, scale })
  put('toy_house_1_red', -12, -9, 0.7); put('toy_house_2_blue', 13, -13, -0.6); put('toy_house_1_yellow', -14, 7, 1.7); put('toy_well_red', 5, 5, 0.3); put('toy_windmill_red', MILL[0] + 3, MILL[1] - 4, -0.7, 1.3)
  put('toy_market_blue', -4.5, -6.5, 0.35); put('toy_market_yellow', 4.5, -6.5, -0.35); put('toy_market_green', -6.5, -1, 1.2); for (const [i, a] of [0.4, 1.3, 2.2, 3.1, 4, 5.2].entries()) put(['toy_flag_1_red', 'toy_flag_1_blue', 'toy_flag_1_yellow'][i % 3], Math.sin(a) * 12.5, Math.cos(a) * 12.5, a)
}
