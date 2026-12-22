// Creatures grown from a word: play one in a meadow full of others, or look at them all.
// ./geco shot creatures --scene front   also: side, back, toon, storybook, natural, seeds, colors, hats, moves, faces, crowd
import { game, deg, KINDS, type CreatureKind, type CreatureOptions, type Game, type LookName } from 'geco'

const kinds = Object.keys(KINDS) as CreatureKind[]
const stage = (g: Game, look: LookName = 'candy', floor = '#a9d08a') => { g.look(look); g.sky({ time: 14.5 }); g.plane({ size: 200, mat: floor }) }
/** Rows of creatures facing the camera, each row a step higher than the one before. */
function rows(g: Game, list: [CreatureKind | object, CreatureOptions?][], { across = 10, turn = 0, tall = 1.2, gap = 1.45 } = {}) {
  const n = Math.ceil(list.length / across), out = list.map(([k, o], i) => {
    const r = Math.floor(i / across), at: [number, number, number] = [(i % across - (across - 1) / 2) * gap, r * 0.62, -r * 1.5]
    return g.creature(k as CreatureKind, { pos: at, rot: turn, tall, physics: 'none', ...o })
  })
  for (let r = 1; r < n; r++) g.box({ pos: [0, r * 0.31, -r * 1.5 - 20], size: [across * gap + 1, r * 0.62, 41.5], mat: '#93bf78' })
  const deep = (n - 1) * 1.5, high = (n - 1) * 0.62 + 1.4, fit = 2 * Math.tan(deg(12)), away = Math.max((across * gap + 0.3) / (g.render.width / g.render.height), high + deep * 0.1) / fit, up = deg(13)
  g.camera.look([0, high / 2 + Math.sin(up) * away, Math.cos(up) * away], [0, high / 2 - 0.1, -deep / 2], 24); return out
}
const line = (turn: number, look?: LookName) => (g: Game) => { stage(g, look); rows(g, kinds.map((k) => [k]), { turn }) }

game({
  title: 'Creatures', look: 'candy', controls: ['jump', 'dash', 'attack', 'next', 'taunt'],
  scenes: {
    front: line(0), side: line(deg(65)), back: line(deg(150)), toon: line(deg(20), 'toon'), storybook: line(deg(20), 'storybook'), natural: line(deg(20), 'natural'),
    seeds(g) { stage(g); rows(g, Array.from({ length: 36 }, (_, i) => [{ seed: i + 1 }]), { across: 12 }) },
    colors(g) { stage(g); rows(g, (['cat', 'dragon', 'rabbit', 'monster'] as const).flatMap((k) => ['tomato', 'orange', 'gold', 'yellowgreen', 'turquoise', 'dodgerblue', 'mediumpurple', 'hotpink', 'ivory', '#5a4a48'].map((color) => [k, { color }] as [CreatureKind, CreatureOptions])), { across: 10 }) },
    hats(g) { stage(g); rows(g, (['crown', 'party', 'top', 'wizard', 'cap', 'beanie', 'cowboy', 'viking', 'halo', 'bow', 'flower', 'chef', 'helmet', 'headphones'] as const).map((hat, i) => [kinds[i], { hat }]), { across: 7 }) },
    faces(g) { stage(g); const f = ['happy', 'joy', 'sad', 'angry', 'surprised', 'scared', 'sleepy', 'love', 'dizzy', 'star', 'wink', 'smug']; rows(g, (['bear', 'monster', 'robot'] as const).flatMap((k) => f.map(() => [k] as [CreatureKind])), { across: 12 }).forEach((c, i) => c.expression(f[i % 12])) },
    /** Film strips: every copy is a little further into the same move. */
    moves(g) {
      stage(g); const list: [CreatureKind, string, number][] = [['fox', 'cheer', 1], ['bear', 'attack', 0.5], ['slime', 'attack', 0.8], ['dinosaur', 'attack', 0.55], ['cow', 'attack', 0.6], ['penguin', 'dance', 1.8], ['pig', 'die', 1], ['cat', 'wave', 1.3]], n = 10
      rows(g, list.flatMap(([k]) => Array.from({ length: n }, () => [k] as [CreatureKind])), { across: n, turn: deg(35), gap: 1.6 }).forEach((c, i) => { const [, move, len] = list[Math.floor(i / n)]; g.after(2 - (i % n) / (n - 1) * len, () => { c.play(move) }) })
      g.after(2, () => { g.speed = 0 })
    },
    crowd(g) { stage(g, 'storybook'); g.camera.look([0, 10, 19], [0, 0, 0], 42); for (let i = 0; i < 60; i++) wander(g, g.creature(g.pick(kinds), { pos: [g.range(-12, 12), g.range(-9, 7)], seed: i })) },
    play(g) {
      stage(g); for (let i = 0; i < 5; i++) g.box({ pos: [g.range(-9, 9), 0.25 + i * 0.12, g.range(-9, 9)], size: [2.4, 0.5 + i * 0.24, 2.4], mat: g.pick(['#e07a5f', '#81b29a', '#f2cc8f']) })
      for (let i = 0; i < 16; i++) { const c = wander(g, g.creature(g.pick(kinds), { pos: [g.range(-12, 12), g.range(-12, 12)], seed: i, tag: 'friend', hp: 30 })); c.on('hurt', () => c.expression('sad', 2)) }
      let at = 0; const hero = g.creature('panda', { pos: [0, 0], control: true, camera: 'third' })
      g.update(() => {
        if (g.input.pressed('next')) { at = (at + 1) % kinds.length; hero.restyle({ kind: kinds[at] }); hero.play('appear') }
        if (g.input.pressed('taunt')) { hero.play(g.pick(['wave', 'dance', 'cheer', 'laugh', 'roar'])); for (const f of g.near(hero, 5, 'friend')) f.play('cheer', { loop: false }) }
        for (const f of g.all('friend')) f.look(f.dist(hero) < 4 ? hero : null)
      })
    },
  },
})
/** Strolls about, stops, looks round, shows off. */
function wander<C extends ReturnType<Game['creature']>>(g: Game, c: C): C {
  let wait = g.range(0, 2)
  c.update = (dt) => { if ((wait -= dt) > 0) return; wait = g.range(0.8, 3); const r = g.rng.next(); if (r < 0.35) { c.move(null); if (r < 0.14) c.play(g.pick(['wave', 'hop', 'stretch', 'sniff', 'shake', 'yes', 'dance']), { loop: false }) } else { const home = Math.hypot(c.pos.x, c.pos.z) > 12, a = g.range(0, 6.3); c.move(home ? c.dirTo([0, 0]) : { x: Math.sin(a), z: Math.cos(a) }, r > 0.8) } }
  return c
}
