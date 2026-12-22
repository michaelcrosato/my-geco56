// Minds at work, one situation per scene: ./geco shot ai-yard --scene gang --at 4
import { game, type Game } from 'geco'
import { person } from './people'

const STONE = '#b9ab97', WOOD = '#a8743f', ROOF = '#b5533c'
const wall = (g: Game, x: number, z: number, w: number, d: number, h = 2.6, y = 0) => g.box({ pos: [x, y + h / 2, z], size: [w, h, d], mat: STONE })
const tree = (g: Game, x: number, z: number, s = 1) => { g.cylinder({ pos: [x, 0.7 * s, z], r: 0.2 * s, h: 1.4 * s, mat: '#7a5536' }); for (let i = 0; i < 3; i++) g.cone({ pos: [x, (1.9 + i * 0.85) * s, z], r: (1.35 - i * 0.33) * s, h: 1.5 * s, mat: i % 2 ? '#5f9a4c' : '#558f47', body: 'none' }) }
const ground = (g: Game, mat = '#8db35f') => { g.sky({ time: 16 }); g.plane({ size: [110, 0, 110], mat }); for (let i = 0; i < 46; i++) { const a = g.range(0, 6.28), r = g.range(24, 46); tree(g, Math.sin(a) * r, Math.cos(a) * r, g.range(0.9, 1.7)) } }

/** Two storeys, a door, stairs inside. Walkers find the way up by themselves. */
function house(g: Game, x: number, z: number) {
  wall(g, x, z + 4, 9, 0.3, 5.4); wall(g, x - 4.5, z, 0.3, 8, 5.4); wall(g, x + 4.5, z, 0.3, 8, 5.4); wall(g, x - 2.8, z - 4, 3.4, 0.3, 5.4); wall(g, x + 2.8, z - 4, 3.4, 0.3, 5.4); wall(g, x, z - 4, 2.2, 0.3, 3, 2.4)
  for (let i = 0; i < 13; i++) g.box({ pos: [x - 3.2 + i * 0.34, 0.1 * (i + 1), z + 3.1], size: [0.34, 0.2 * (i + 1), 1.4], mat: WOOD })
  g.box({ pos: [x, 2.5, z - 0.8], size: [8.7, 0.2, 6.1], mat: WOOD }); g.box({ pos: [x + 2.8, 2.5, z + 3.05], size: [3.1, 0.2, 1.6], mat: WOOD })
}

game({
  title: 'The yard', tagline: 'Minds at work', look: 'storybook', controls: ['jump', 'attack', 'block', 'roll', 'interact'],
  scenes: {
    /** Everything at once. Walk about and see who minds. */
    play(g) {
      ground(g); house(g, -13, 9); for (const [x, z, w, d] of [[7, 13, 14, 0.5], [14, 6, 0.5, 14], [0.2, 10, 0.5, 6.4], [0.2, 1.4, 0.5, 5], [7, -0.9, 14, 0.5]] as const) wall(g, x, z, w, d, 1.7)
      for (const [x, z] of [[5, 6], [8.6, 9.4], [10, 3.4]] as const) g.box({ pos: [x, 0.5, z], size: [1.5, 1, 1.2], rot: x, mat: WOOD })
      const hero = person(g, 'hero', [-3, -6], { hp: 100, control: true })
      // Raiders camp behind the wall; one of them walks a round.
      for (const [x, z] of [[6, 8], [8, 6]] as const) { const e = person(g, 'raider', [x, z], { tag: 'enemy' }); g.brain(e, 'melee', { sight: 11, signs: true }) }
      const watch = person(g, 'guard', [12, 11], { tag: 'enemy' }); g.brain(watch, 'guard', { sight: 11, signs: true, patrol: [[2.4, 11.4], [12.2, 11.4], [12.2, 1], [2.4, 1]] })
      const bow = person(g, 'archer', [11.6, 5.5], { tag: 'enemy' }); g.brain(bow, 'ranged', { sight: 13, range: 11, signs: true })
      // The keeper of the house goes up and down all day.
      person(g, 'folk', [-13, 6], { tag: 'keeper' }).patrol([[-13, 0, 4], [-10.5, 2.6, 7], [-15.5, 2.6, 7.5], [-13, 0, 8]], { wait: 1.5 })
      const places: [number, number][] = [[-5, 2], [-9, -3], [-17, -2], [-4, -11], [-12, -9]]; for (let i = 0; i < 5; i++) g.brain(person(g, 'folk', places[i]), 'villager', { places })
      for (let i = 0; i < 6; i++) g.brain(person(g, 'sheep', [8 + i % 3 * 1.6, -11 - Math.floor(i / 3) * 1.8], { tag: 'sheep' }), 'animal')
      g.camera.yaw = 0.35; void hero
    },
    /** Forty people, one gate, two ways. */
    crowd(g) {
      ground(g, '#c2b184'); for (const s of [-1, 1]) wall(g, s * 9.2, 0, 16.4, 0.8); g.box({ pos: [0, 2.9, 0], size: [3.4, 0.5, 1], mat: ROOF })
      const spot = (i: number, turn: number): [number, number] => [-6.3 + (i >> 1) % 10 * 1.4, (i % 2 ? turn : -turn) * (5 + Math.floor(i / 20) * 1.8)]
      const all = Array.from({ length: 40 }, (_, i) => person(g, i % 2 ? 'folk' : 'guard', spot(i, 1), { tag: 'crowd' }))
      let turn = -1; const send = () => { all.forEach((e, i) => e.goTo(spot(i, turn), { speed: 3 })); turn = -turn }; send(); g.every(16, send)
      g.camera.look([0, 17, -17], [0, 0, 0.5], 46)
    },
    /** Eight against one. They take turns, spread out, and the healer hides behind them. */
    gang(g) {
      ground(g); for (const [x, z] of [[-7, 3], [6, 6], [2, -8], [-5, -7]] as const) g.box({ pos: [x, 0.6, z], size: [1.8, 1.2, 1.3], rot: x, mat: WOOD })
      const hero = person(g, 'hero', [0, 0], { hp: 400, control: true })
      for (let i = 0; i < 5; i++) { const e = person(g, 'raider', [-4 + i * 2, 9], { hp: 45, tag: 'enemy', rot: Math.PI }); g.brain(e, 'melee', { damage: 6 }) }
      for (const x of [-7, 7]) g.brain(person(g, 'archer', [x, 11], { hp: 25, tag: 'enemy', rot: Math.PI }), 'ranged', { damage: 4 })
      g.brain(person(g, 'monk', [0, 12], { hp: 25, tag: 'enemy', rot: Math.PI }), 'healer')
      g.bot(g.player, 'fighter') // the computer fights for you; take this line away to do it yourself
      g.camera.follow(hero, { mode: 'top', distance: 13, pitch: 0.62, yaw: 0.4 })
    },
    /** Guards with eyes and ears. A stone in the corner draws them away. */
    sneak(g) {
      ground(g, '#7f9a68'); for (const [x, z, w, d] of [[-5, 0, 0.5, 9], [5, 2, 0.5, 9], [0, 7, 6, 0.5], [0, -5, 5, 0.5], [9, -4, 5, 0.5], [-10, 5, 5, 0.5]] as const) wall(g, x, z, w, d, 1.9)
      const rounds: [number, number][][] = [[[-8, -7], [8, -7], [8, -1], [-8, -1]], [[-8, 9], [8, 9]], [[1.5, 0], [-2, 4]]]; for (const r of rounds) { const e = person(g, 'guard', r[0], { tag: 'enemy' }); g.brain(e, 'guard', { patrol: r, sight: 9, notice: 1.2, cone: true, signs: true }) }
      const beast = person(g, 'beast', [12, 6], { tag: 'enemy', tall: 2.1 }); g.brain(beast, 'hunter', { signs: true })
      const hero = person(g, 'hero', [-12, -11], { hp: 60, control: true }); g.after(6, () => { g.ai.mark([12, -10], 1.2, 0.6, '#8fd0ff'); g.noise([12, -10], 22, hero) })
      g.camera.look([0, 21, -18], [0, 0, -0.5], 46)
    },
    /** A boss with patterns to learn, marked on the ground before they land. */
    boss(g) {
      ground(g, '#a99f8c'); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.cylinder({ pos: [Math.sin(a) * 15, 1.6, Math.cos(a) * 15], r: 0.7, h: 3.2, mat: STONE }) }
      const hero = person(g, 'hero', [0, -7], { hp: 500, control: true }), boss = person(g, 'beast', [0, 6], { hp: 600, tag: 'enemy', tall: 3.4 })
      g.brain(boss, 'boss', { phases: [{ below: 1, pattern: ['slam', 'volley', 'charge', 'rest'] }, { below: 0.5, pace: 1.3, pattern: ['leap', 'spin', 'volley', 'slam', 'rest'] }] }); g.bot(g.player, 'fighter'); g.camera.follow([hero, boss], { mode: 'group', pitch: 0.65, yaw: 0.5, zoom: [15, 30] })
    },
    /** Three waves out of the woods; the player's bot holds the hill. */
    waves(g) {
      ground(g); const hero = person(g, 'hero', [0, 0], { hp: 300, control: true }); g.box({ pos: [0, 0.2, 0], size: [7, 0.4, 7], mat: STONE }); hero.pos.y = 0.4; g.bot(g.player, 'fighter'); g.camera.follow(hero, { mode: 'top', distance: 17, pitch: 0.7 })
      g.waves([{ enemies: '4 raider' }, { enemies: '4 raider, 2 archer', group: 3 }, { enemies: '1 beast, 5 raider' }], { spawn(name, at) { const e = person(g, name, at, { tag: 'enemy', tall: name === 'beast' ? 2.6 : undefined, hp: name === 'beast' ? 90 : 25 }); g.brain(e, name === 'archer' ? 'ranged' : name === 'beast' ? 'charger' : 'melee'); return e }, onWave: (n) => console.log(`wave ${n}`), onDone: () => console.log('all beaten') })
    },
  },
})
