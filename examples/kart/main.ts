// A complete kart racer: three circuits for points, eight drivers, items, split screen, podium.
import { game, vehicleControls } from 'geco'

const CIRCUITS = [
  { style: 'asphalt', seed: 1, ramps: 1, name: 'Sunny Speedway' },
  { style: 'beach', seed: 2, ramps: 1, name: 'Palm Bay' },
  { style: 'castle', seed: 7, ramps: 1, name: 'Amber Keep' },
] as const

game({
  title: 'Turbo Karts',
  tagline: 'Three circuits, eight drivers, no brakes',
  look: 'storybook',
  controls: vehicleControls('kart', { item: { key: ['KeyE', 'ShiftLeft'], touch: 'big' }, honk: true }),
  players: { min: 1, max: 4, split: true },
  play(g) {
    const cup = g.cup({ name: 'Amber Cup', races: [...CIRCUITS] }), { name, ...circuit } = cup.now
    const race = g.race({ track: g.track({ ...circuit, width: 14 }), laps: 3, racers: cup.racers, cup })
    g.on('go', () => race.huds.forEach((h) => h.call(name, 2.5)))
  },
})
