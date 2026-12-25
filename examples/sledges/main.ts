// Down a mountain on sledges with rules of our own: the slope drives them, gates show the way, and the best run so far comes along as a ghost.
import { game, type Actor, type Game, type Input, type Shown } from 'geco'

const START = -300, APART = 48, middle = (z: number) => Math.sin(z / 78) * 30 + Math.sin(z / 31) * 7
/** Twenty metres down in a hundred, with waves to fly over, and higher to both sides. */
const hill = (x: number, z: number) => -z * 0.2 + Math.sin(z / 21) * 1.1 + Math.min(14, ((x - middle(z)) / 24) ** 2 * 2)
const GATES = Array.from({ length: 13 }, (_, i): [number, number] => { const z = START + i * APART; return [middle(z) + (i ? i % 2 ? 5 : -5 : 0), z] })

const sledge = (g: Game, color: string) => g.model((m) => {
  m.paint('#a8703c', 'wood'); for (const x of [-0.3, 0, 0.3]) m.box(0.24, 0.06, 1.7, 0.02).at(x, 0.4, -0.1); for (const z of [-0.75, 0.1, 0.65]) m.box(0.86, 0.07, 0.1, 0.02).at(0, 0.34, z)
  m.both(() => { m.paint(color, 'gloss'); m.tube([[0.4, 0.05, -1.05], [0.4, 0.05, 0.75], [0.4, 0.16, 1.1], [0.38, 0.46, 1.28], [0.3, 0.62, 1.1]], 0.045); for (const z of [-0.75, 0.1, 0.65]) m.tube([[0.4, 0.06, z], [0.36, 0.34, z]], 0.035) })
  m.part('seat', [0, 0.46, -0.25], () => { m.paint(color, 'cloth'); m.box(0.7, 0.1, 0.8, 0.05).at(0, 0.47, -0.3); m.box(0.7, 0.34, 0.1, 0.05).at(0, 0.62, -0.72) })
})

/** Runners hold it on its line, the slope pulls, whoever pushes gets going sooner, and nobody is faster than the air lets them. */
function slide(dt: number, input: Input, me: Actor) {
  const f = me.settle(dt), air = f.gap > 0.3; me.n.steer += (input.move.x - me.n.steer) * 7 * dt; me.yaw -= me.n.steer * (air ? 0.5 : 1.5) * dt
  let v = me.speed; if (!air) v += (10 * Math.sin(-f.pitch) + (input.down('gas') ? 5 : 0) - 7 * (v / me.top) ** 2 - (input.down('brake') ? 15 : 0)) * dt
  const hold = 1 - Math.exp(-(air ? 0.3 : 5) * dt); v = Math.max(0, v); me.vel.x += (Math.sin(me.yaw) * v - me.vel.x) * hold; me.vel.z += (Math.cos(me.yaw) * v - me.vel.z) * hold
}
const lean = (_dt: number, me: Shown) => { me.part('seat').rotation.z = me.n.steer * 0.3 }

game({
  title: 'Sledges',
  tagline: 'Twelve gates to the valley',
  look: 'storybook',
  controls: { move: true, gas: { label: 'Push' }, brake: true },
  players: { min: 1, max: 4, split: true },
  music: { play: { style: 'folk' } },
  play(g, { time = 'morning' }) {
    g.world({ biome: 'snow', size: 660, seed: 4, time, height: hill, paths: [GATES], width: 17, landmarks: false, edge: 'none', trees: 1.2 })
    g.state.race = g.race({
      gates: GATES, width: 11, closed: false, racers: 6, ghost: 'sledges', name: 'To the Valley',
      craft: (who) => g.actor(sledge(g, who.color), { pos: who.pos, rider: who.kind, speed: 25, numbers: { steer: 0 }, step: slide, frame: lean }),
    })
  },
})
