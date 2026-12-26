import { type Creature, type Entity, type Floor, type Game } from 'geco'

export const GOLD = '#ffc233', RED = '#ff3b2f', PLUM = '#3b2358', CREAM = '#f7ead2', TEAL = '#2c8c8a', PINK = '#f79fb9'
export interface Arena { n: number; r: number; /** Metres round the middle where nothing may lie: a needle turns there. */ core: number; floor: Floor; remove(): void }

/** A child's room at night, where the piggy bank has woken up. It stays the same in every round. */
export function shelf(g: Game): Creature {
  g.sky({ indoor: '#2a1b45' })
  g.light({ pos: [-14, 16, -6], color: '#9fb4ff', power: 3, range: 60 })      // the moon through the window
  g.light({ pos: [9, 20, -9], toward: [0, 0, 1], cone: 1.1, color: '#fff0d2', power: 9, range: 60, shadow: true })      // the night lamp over the table
  g.light({ pos: [17, 9, 9], color: '#ffb469', power: 3, range: 40 })
  g.model((m) => {
    m.paint('#7a4a32', 'wood'); m.box(96, 1, 70, 0.2).at(0, -3.5, -10)                                      // the board
    // Four walls, though play sees only one: clips look around.
    const wall = (long: number, far: number, turn: number) => m.group(() => {
      m.paint('#4a2f6e'); m.box(long, 40, 1).at(0, 14, far); m.paint('#553880'); m.row(Math.floor(long / 6), 6, () => m.box(2.4, 40, 0.1).at(0, 14, far - 0.55))
      m.paint('#e9dcc4', 'paint'); m.box(long, 1.4, 1.4, 0.3).at(0, -2.3, far - 1)
    }).turn(0, turn, 0)
    wall(96, 24, 0); wall(96, 44, Math.PI); wall(70, 47, Math.PI / 2); wall(70, 47, -Math.PI / 2)
  }, { fade: 0 }).put({ body: 'none' })
  const books = g.model((m) => {
    for (const [i, [c, h, w]] of ([['#d9574a', 9, 1.8], ['#3f7fb0', 10.5, 2.4], ['#e9b44c', 8.4, 1.5], ['#4f9a6b', 11, 2.8], ['#8a5fae', 9.6, 1.9]] as const).entries()) {
      const x = [0, 2.2, 4.3, 6.6, 9.1][i]
      m.paint(c, 'cloth'); m.box(w, h, 7, 0.12).at(x, h / 2); m.paint(CREAM); m.box(w * 0.8, h * 0.96, 0.1).at(x, h / 2, -3.5)
      m.paint(GOLD, 'gold'); m.box(w * 1.01, 0.18, 7.02).at(x, h * 0.82); m.box(w * 1.01, 0.18, 7.02).at(x, h * 0.2)
    }
  })
  for (const [x, z, rot] of [[15, 17, 0], [-26, 17, 0], [36, -4, -Math.PI / 2], [-36, 2, Math.PI / 2], [12, -34, Math.PI]]) books.put({ pos: [x, -3, z], rot, body: 'none' })
  const coins = g.model((m) => { m.paint(GOLD, 'gold'); for (let i = 0; i < 7; i++) m.cylinder(1.5, 0.42, { sides: 24 }).at(m.rng.range(-0.25, 0.25), 0.21 + i * 0.43, m.rng.range(-0.25, 0.25)) })
  for (const [x, z, k] of [[-12, 9, 1], [-14.5, 12, 0.7], [12.5, 10, 0.8], [15, 8, 0.5], [-11, 13, 0.45]]) coins.put({ pos: [x, -3, z], scale: k, rot: k * 5, body: 'none' })
  g.prop('real_clock_alarm', { pos: [-19, -3, 13], scale: 40, rot: Math.PI - 0.4 })
  g.fx('motes', [0, 5, 4], { scale: 4 })
  const pig = g.creature('pig', { pos: [0, -7, 13.4], rot: Math.PI, tall: 12.5, physics: 'none', material: 'smooth', color: PINK, plan: 'biped' })
  pig.rest = 'sit'
  return pig
}

/** What the thieves stand on. 1 a tin that holds still, 2 a saucer that tips, 3 a record that turns under its needle. */
export function arena(g: Game, n: number): Arena {
  const made: Entity[] = [], r = [8.4, 8, 8.4][n - 1]
  const keep = <E extends Entity>(e: E) => { made.push(e); return e }
  if (n === 1) keep(g.model((m) => {
    m.paint(TEAL, 'paint'); m.cylinder(8.6, 2.6, { sides: 48 }).at(0, -1.7); m.paint(GOLD, 'gold'); m.ring(8.6, 0.16).at(0, -0.02); m.ring(8.62, 0.12).at(0, -2.8)
    m.paint(CREAM, 'paint'); m.around(16, 8.6, () => m.ball(0.42).scale(1, 1, 0.2).at(0, -1.5))
  }).put({ body: 'none' }))
  if (n === 2) keep(g.model((m) => {
    m.paint(CREAM, 'gloss'); m.lathe([[2, -3], [2.4, -2.9], [4.4, -1.6], [4.9, -0.9]]); m.paint('#3f7fb0', 'gloss'); m.ring(4.8, 0.14).at(0, -1.1)
  }).put({ body: 'none' }))
  if (n === 3) keep(g.model((m) => {
    m.paint('#8a5a34', 'wood'); m.box(23, 2, 19, 0.4).at(0, -2, 0); m.paint('metal'); m.cylinder(8.6, 0.35, { sides: 48 }).at(0, -0.9)
    m.paint(CREAM); m.cylinder(0.6, 0.5).at(9.8, -0.8, -7.6); m.cylinder(0.6, 0.5).at(-9.8, -0.8, -7.6)
  }).put({ body: 'none' }))
  const floor = keep(g.floor({
    shape: 'disc', r, h: 0.5, lean: n === 2 ? 0.16 : 0, spin: n === 3 ? 0.45 : 0,
    model: (m) => {
      if (n === 1) { m.paint(CREAM, 'paint'); m.cylinder(r, 0.4, { sides: 48 }).at(0, -0.2); m.paint('#f1cf9a'); m.cylinder(5.4, 0.02, { sides: 40 }).at(0, 0); m.paint(CREAM); m.cylinder(5, 0.03, { sides: 40 }).at(0, 0); m.paint(TEAL); m.cylinder(1.6, 0.04, { sides: 32 }).at(0, 0) }
      if (n === 2) { m.paint('#fbf6ec', 'gloss'); m.cylinder(r, 0.4, { top: r, sides: 48 }).at(0, -0.2); m.paint('#3f7fb0'); m.cylinder(7.4, 0.02, { sides: 48 }).at(0, 0); m.paint('#fbf6ec'); m.cylinder(6.9, 0.03, { sides: 48 }).at(0, 0); m.paint('#8fb8d8'); m.around(12, 5.6, () => m.cylinder(0.5, 0.04).at(0, 0)) }
      if (n === 3) { m.paint('#27222e', 'plastic'); m.cylinder(r, 0.4, { sides: 48 }).at(0, -0.2); for (let i = 0; i < 6; i++) { m.paint(i % 2 ? '#27222e' : '#3a3345', 'plastic'); m.cylinder(7.9 - i * 0.7, 0.01 + i * 0.006, { sides: 48 }).at(0, 0) } m.paint(PINK); m.cylinder(2.6, 0.07, { sides: 40 }).at(0, 0); m.paint(CREAM); m.box(3.4, 0.09, 0.4).at(0, 0, 1.2) }
    },
  }))
  if (n === 3) keep(g.hazard('sweeper', { arms: 1, starts: 6 }))
  return { n, r, core: n === 3 ? 4 : 0, floor, remove: () => { for (const e of made) e.remove() } }
}
