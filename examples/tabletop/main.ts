// A little town on a grid: homes bring coins, farms feed homes, mills help farms. Every device, several players on one board.
import { game, type Game } from 'geco'

const PRICE = { home: 40, farm: 30, mill: 70, well: 25 }
/** What the clips build, from the middle outwards. */
const LANES: [col: number, row: number, kind: keyof typeof PRICE][] = [[3, 1, 'home'], [4, 1, 'farm'], [5, 1, 'home'], [4, 2, 'mill'], [2, 1, 'well'], [3, 2, 'farm'], [2, 2, 'home'], [5, 2, 'home'], [1, 1, 'home'], [6, 1, 'farm'], [6, 2, 'home'], [1, 2, 'farm'], [3, 0, 'home'], [4, 3, 'home'], [5, 0, 'well'], [2, 3, 'home']]
/** Builds along the lanes, and some homes higher. */
async function grow(g: Game, wait: (seconds: number) => Promise<unknown>, floors = 0) {
  const T = g.builders[0]; g.state.coins = 3000; for (const [i, [col, row, kind]] of LANES.entries()) { T.build(g.state.grid.at(col, row), kind); if (i >= 16 - floors * 2) for (const b of T.built.filter((x) => x.kind === 'home' && T.next(x) !== undefined).slice(0, 2)) T.upgrade(b); await wait(floors ? 0.12 : 0.6) }
}
game({
  title: 'Millbrook', tagline: 'Room for twenty before the evening.', look: 'storybook',
  controls: { pointer: true, confirm: true, cancel: true }, players: { max: 2 },
  page: { about: 'Build a little town on a grid. Homes bring coins, farms feed them, mills help the farms: make room for twenty people.', icon: 'windmill', color: '#5b8f4e' },
  hub: { genre: 'Strategy', tags: 'cozy, tycoon', goal: 'Make room for twenty people first', play: ['parallel', 'same-screen co-op 2'], score: (g) => g.state.people, label: 'people', minutes: 5, model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code' },
  attract: [{ name: 'a street', seconds: 11, play: (g, bot) => grow(g, (s) => bot.wait(s)) }, { name: 'more floors', skip: 1, seconds: 8, play: (g, bot) => grow(g, (s) => bot.wait(s), 6) }],
  menu: { howto: 'Homes bring coins, more beside a well. Farms beside a home double what it brings. Mills help every farm around.' },
  play(g) {
    const GOAL = 20, s = g.state; s.coins = 160; s.people = 0
    g.board({ biome: 'meadow', edge: 'land', size: [22, 15], water: [[[-14, 5], [-8, 5.6], [0, 5.2], [8, 6], [14, 5]]], free: [[-4.4, -1.2, 3.6], [0, -1.2, 3.8], [4.4, -1.2, 3.6]], sights: ['woodcutters', 'camp', 'mine'] })
    const grid = s.grid = g.grid({ cols: 8, rows: 4, cell: 1.7, at: [0, -1.2], lines: '#3d5a22' })

    const roofs = ['#d2553a', '#4f7fb5', '#e08a3a']
    const home = [0, 1, 2].map((n) => g.model((m) => {
      m.paint('#b7a992', 'stone'); m.box(1.2, 0.16, 1.1).at(0, 0.08); m.paint('#f6ead0'); m.box(1.05, 0.5 + n * 0.34, 0.95, 0.04).at(0, 0.4 + n * 0.17)
      m.paint(roofs[n]); for (const x of [-1, 1]) m.box(0.78, 0.09, 1.15, 0.03).turn(0, 0, x * -0.72).at(x * 0.27, 0.9 + n * 0.34, 0); m.paint('lamp'); for (let i = 0; i <= n; i++) m.both(() => m.box(0.18, 0.2, 0.04, 0.01).at(0.28, 0.45 + i * 0.32, -0.48))
      m.paint('#8a5a34', 'wood'); m.box(0.24, 0.38, 0.05).at(0, 0.33, -0.48); m.paint('#9c9484', 'stone'); m.box(0.16, 0.5, 0.16).at(0.3, 1.1 + n * 0.34, 0.2)
    }, { shape: 'none' }))
    const farm = g.model((m) => { m.paint('#7d5230'); m.box(1.45, 0.08, 1.45, 0.03).at(0, 0.03); m.row(5, 0.27, () => { m.paint('#8d5f39'); m.box(0.16, 0.1, 1.3, 0.04).at(0, 0.1); m.row(6, 0.2, () => { m.paint(m.rng.chance(0.5) ? '#e2b63f' : '#8fbf45'); m.cone(0.07, 0.3, 6).at(0, 0.28) }, 'z') }) }, { shape: 'none' })
    const well = g.model((m) => { m.paint('stone'); m.around(9, 0.34, () => m.box(0.24, 0.34, 0.13, 0.03).at(0, 0.17)); m.paint('#3f93c9', 'gloss'); m.cylinder(0.3, 0.03).at(0, 0.24); m.paint('wood'); m.both(() => m.box(0.06, 0.9, 0.06).at(0.36, 0.45)); m.paint('#b8433f'); m.cone(0.58, 0.34, 4).turn(0, 0.785).at(0, 1.05) }, { shape: 'none' })
    const mill = g.model((m) => { m.paint('#d8ccb4', 'stone'); m.cylinder(0.55, 1.6, { top: 0.38, sides: 10 }).at(0, 0.8); m.paint('#8f3f2e'); m.cone(0.52, 0.55, 10).at(0, 1.85); m.part('spin', [0, 1.45, 0], () => { m.paint('#fbf3e0', 'cloth'); m.around(4, 0.42, () => m.box(0.22, 0.04, 0.62, 0.01).at(0, 1.72)) }) }, { shape: 'none' })

    const beside = (b: any, kind: string) => grid.beside(b.site, true).filter((c) => (c.piece as any)?.kind === kind).length
    const town = g.builder({
      on: grid, purse: 'coins',
      kinds: {
        home: { label: 'Home', text: 'Brings coins.', model: (n) => home[n - 1], cost: PRICE.home, stages: [{ cost: 60, text: 'One more floor' }, { cost: 110, text: 'And another' }] },
        farm: { label: 'Farm', text: 'Homes beside it earn twice.', model: farm, cost: PRICE.farm },
        well: { label: 'Well', text: 'Homes beside it earn 2 more.', model: well, cost: PRICE.well },
        mill: { label: 'Mill', text: 'Farms beside it feed better.', model: mill, cost: PRICE.mill, needs: () => town.built.some((b) => b.kind === 'farm') ? undefined : 'Needs a farm first' },
      },
      onBuild: (b) => { if (b.kind === 'home') { s.people += 1; g.hud.popup(b, '+1', { icon: 'user' }) } if (s.people >= GOAL) g.win({ stats: { Coins: s.coins, Homes: town.built.filter((x) => x.kind === 'home').length }, best: { Time: g.time } }) },
    })
    g.every(4, () => { for (const b of town.built) if (b.kind === 'home' && b.ready) { const farms = grid.beside(b.site as any, true).filter((c) => (c.piece as any)?.kind === 'farm'), fed = farms.reduce((n, c) => n + 1 + beside(c.piece, 'mill') * 0.5, 0); town.earn(Math.round(b.stage * 3 * (1 + fed) + beside(b, 'well') * 2), b.pos) } })
    g.hud.count('people', { value: () => s.people, max: GOAL, icon: 'user' }); g.hud.goal(`Make room for *${GOAL}*`); g.music({ style: 'folk', mood: 0.3 })
  },
})
