// A complete kart racer: three circuits for points, eight drivers, items, split screen, podium. And challenges out of its parts.
import { game, vehicleControls, type Game } from 'geco'

const CIRCUITS = [
  { style: 'asphalt', seed: 1, ramps: 1, shortcuts: 1, name: 'Sunny Speedway' },
  { style: 'beach', seed: 2, ramps: 1, name: 'Palm Bay' },
  { style: 'castle', seed: 7, ramps: 1, shortcuts: 1, name: 'Amber Keep' },
] as const

/** Puts the player on the road at a part of the lap (0..1), already rolling. */
function roll(g: Game, t: number, speed = 18) {
  const { race } = g.state, { vehicle } = race.of(), { pos, dir } = race.track.at(t); vehicle.reset(pos, Math.atan2(dir.x, dir.z)); vehicle.vel.copy(dir).multiplyScalar(speed)
}

game({
  title: 'Turbo Karts',
  tagline: 'Three circuits, eight drivers, no brakes',
  look: 'storybook',
  controls: vehicleControls('kart', { item: true, honk: true }),
  players: { min: 1, max: 4, split: true },
  music: { play: { style: 'synthwave' } },
  challenges: [
    { id: 'boost', verb: 'drift', seconds: 12, goal: 'Get a boost out of a drift', tip: 'Hold [drift] into the bend, let go when sparks fly', params: { racers: 1 }, start: (g) => roll(g, 0.2), score: (g) => g.state.boosts },
    { id: 'pass-three', verb: 'race', seconds: 15, goal: 'Overtake three karts', target: 3, label: 'karts', score: (g) => g.state.passed },
    { id: 'on-the-road', verb: 'steer', kind: 'hold', seconds: 15, goal: 'Stay on the road, whatever comes', params: { racers: 1, circuit: 2 }, start: (g) => roll(g, 0.05, 24), lost: (g) => g.state.off > 0.6 },
    { id: 'one-lap', verb: 'race', seconds: 75, goal: 'Come in third or better after one lap', params: { laps: 1 } },
  ],
  play(g, { laps = 3, racers, circuit = 0 }) {
    const cup = g.cup({ name: 'Amber Cup', races: [...CIRCUITS] }), { name, ...road } = g.challenge ? CIRCUITS[circuit as number] : cup.now, s = g.state
    const race = s.race = g.race({ track: g.track({ ...road, width: 14 }), laps, racers: racers ?? cup.racers, cup })
    // What the challenges count. Behind the title nobody drives.
    const me = race.of(); if (!me) return
    const grid = me.place; s.boosts = s.passed = s.off = 0; me.vehicle.on('miniturbo', () => { s.boosts++ })
    g.update((dt) => { s.passed = grid - me.place; s.off = me.vehicle.near.dist > race.track.width / 2 ? s.off + dt : 0 })
  },
})
