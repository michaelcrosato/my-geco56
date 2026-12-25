// A party in a bathtub: arenas and races take turns in one match, every place counts, and at the end everybody stands round the podium.
import { game, vehicleControls, type Game, type Match } from 'geco'

const KINDS = ['frog', 'pig', 'penguin', 'octopus', 'crab', 'panda'] as const
const ROUNDS: [name: string, text: string][] = [['The Soap Dish', 'It melts where you stand'], ['Round the Taps', 'Two laps in a rubber duck'], ['The Brush', 'Jump, or be scrubbed'], ['Down the Drain', 'Whoever is there first stays dry']]

game({
  title: 'Soap & Glory', tagline: 'Four rounds. One bathtub. No towels.', look: 'candy', theme: { accent: '#ff5d8f' },
  controls: { ...vehicleControls('boat'), dash: true, jump: true }, players: { max: 4, bots: true },
  menu: {
    picks: { animal: { label: 'Bather', items: KINDS.map((id) => ({ id, model: id })) } }, options: { difficulty: ['Easy', 'Normal', 'Hard'] },
    howto: 'Shove the others off the soap with [dash], then beat them round the tub. Every place counts: 5, 3, 2, 1.',
  },
  play(g) {
    tub(g); g.music({ style: 'funk' })
    g.match({ places: [5, 3, 2, 1], seconds: 50, label: (n) => ROUNDS[n - 1], who: (p) => ({ kind: p.data.animal ?? KINDS[p.index] }), round: (n, m) => n % 2 ? soap(g, m, n > 1) : ducks(g, n > 2) })
  },
})

/** A cake of soap that melts under every foot, later with a brush that turns over it. */
function soap(g: Game, m: Match, brush: boolean) {
  m.own(g.floor({ r: 10.5, at: [0, 1.4, 0], style: 'ice', colors: brush ? ['#ffc4dd', '#ffe3ee'] : ['#c9f0e4', '#eafbf5'], crumble: { after: brush ? 1.8 : 1.5, back: 9 } })); if (brush) m.own(g.hazard('sweeper', { arms: 2, starts: 3 }))
  m.place([[-5, -5], [5, 5], [5, -5], [-5, 5]])
}
/** Everybody in a duck of their own colour: twice round, or straight for the plug hole. */
function ducks(g: Game, drain: boolean) {
  g.race({
    ...(drain ? { gates: [[-52, 16], [-26, 22], [0, 12], [16, -8], [38, -20], [54, -6], [40, 12], [18, 22]], closed: false } : { gates: [[-18, 24], [18, 24], [48, 13], [48, -13], [18, -24], [-18, -24], [-48, -13], [-48, 13]], laps: 2 }),
    width: 11, craft: (who) => g.vehicle(duck(g, who.color), { kind: 'boat', pos: who.pos, driver: false }),
  })
}
const duck = (g: Game, color: string) => g.model((m) => {
  m.paint(color, 'plastic'); m.blob([[0, 0.5, 0.1, 0.95], [0, 0.52, -0.75, 0.78], [0, 0.98, -1.55, 0.3], [0, 0.95, 0.85, 0.55], [0, 1.55, 1.08, 0.58]], 0.32)
  m.both(() => m.blob([[0.86, 0.72, 0.1, 0.3], [0.98, 0.84, -0.45, 0.24], [0.96, 1.02, -0.95, 0.13]], 0.22))
  m.part('seat', [0, 1.36, -0.2], () => { m.paint('#fff4e0', 'cloth'); m.box(0.85, 0.14, 0.85, 0.06).at(0, 1.38, -0.2) })   // whoever drives sits here
  m.paint('#ff8a2c', 'plastic'); m.ball(0.3).scale(1.15, 0.42, 1.2).at(0, 1.42, 1.7); m.paint('#1c2630', 'gloss'); m.both(() => m.ball(0.1).at(0.29, 1.72, 1.52))
})

function tub(g: Game) {
  g.sky({ indoor: '#bfe6ea' }); g.water({ area: { at: [0, 0], size: [150, 84] }, level: 0, dig: false, kind: 'lake', color: '#62d6de', deep: '#2596b2', clear: 7, plants: false })
  g.model((m) => { m.paint('#fdfbf6', 'gloss'); m.lathe([[0, -7], [33, -7], [39, -4], [42, 3.2], [45, 4], [47.5, 3.4], [48, 0.6], [75, 0.6]]).scale(1.75, 1, 1) }, { shape: 'mesh' }).put({ pos: [0, 0, 0] })
  for (const [x, z, w, d] of [[0, -78, 300, 2], [0, 78, 300, 2], [-118, 0, 2, 160], [118, 0, 2, 160]]) g.box({ pos: [x, 24, z], size: [w, 70, d], mat: { base: 'toy_tiles', color: '#d8f3f1', tile: 9 } })

  g.model((m) => {
    m.paint('#f4c552', 'gold'); m.pipe([[0, 0, 0], [0, 13, 0], [0, 16, 4], [0, 16, 11], [0, 12, 13]], 1.5, 3); m.ring(1.7, 0.4).at(0, 12, 13)
    m.both(() => { m.cylinder(1.1, 5).at(9, 2.5); m.around(4, 2.6, () => m.capsule(0.55, 1.6).turn(Math.PI / 2).at(0, 6)); m.paint('#fdfbf6', 'gloss'); m.ball(1.5).at(9, 6.2); m.paint('#f4c552', 'gold') })
  }).put({ pos: [0, 3.4, -44] })
  const bottle = (color: string) => g.model((m) => { m.paint(color, 'plastic'); m.lathe([[0, 0], [4, 0], [4.3, 1], [4.3, 11], [2, 14], [1.4, 14.3], [1.4, 16]]); m.paint('#fffaf0', 'paint'); m.cylinder(4.4, 5).at(0, 6); m.paint('#fffaf0', 'plastic'); m.cylinder(1.9, 2.6).at(0, 17) })
  bottle('#ef5d8f').put({ pos: [58, 3.6, -36] }); bottle('#7a6cf0').put({ pos: [70, 3.4, -28], scale: 0.75 }); bottle('#3fb98a').put({ pos: [-60, 3.6, -35], scale: 0.9 })
  // The duck of the house bobs where nobody races, and foam drifts about.
  const big = duck(g, '#ffd23c').put({ pos: [-62, 0, -2], rot: 1.2, scale: 5, body: 'none' }); g.frame(() => { big.object.position.y = Math.sin(g.time) * 0.4 - 1; big.object.rotation.z = Math.sin(g.time * 0.7) * 0.05 })
  const foam = g.model((m) => { m.paint('#ffffff', 'gloss'); m.blob(Array.from({ length: 9 }, () => [m.rng.range(-2.4, 2.4), m.rng.range(0, 0.7), m.rng.range(-1.6, 1.6), m.rng.range(0.6, 1.2)] as [number, number, number, number]), 0.5) })
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2; foam.put({ pos: [Math.sin(a) * 67, -0.4, Math.cos(a) * 36], rot: a, scale: 0.8 + (i % 3) * 0.3, body: 'none' }) }
  for (let i = 0; i < 6; i++) g.fx('bubbles', [g.range(-55, 55), 0.2, g.range(-30, 30)], { scale: 3 })
}
