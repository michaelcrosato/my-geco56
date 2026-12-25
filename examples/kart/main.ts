// A complete kart racer: three circuits for points, eight drivers, items, dangers, split screen, podium.
import { game, vehicleControls } from 'geco'

const CIRCUITS = [
  { style: 'asphalt', seed: 1, ramps: 1, shortcuts: 1, name: 'Sunny Speedway' },
  { style: 'beach', seed: 2, ramps: 1, zones: [{ t: 0.3, kind: 'water', side: 3 }], name: 'Palm Bay' },
  { style: 'castle', seed: 7, ramps: 1, shortcuts: 1, gaps: 1, rocks: true, name: 'Amber Keep' },
] as const

game({
  title: 'Turbo Karts',
  tagline: 'Three circuits, eight drivers, no brakes',
  look: 'storybook',
  controls: vehicleControls('kart', { item: true, honk: true }),
  players: { min: 1, max: 4, split: true },
  music: { play: { style: 'synthwave' } },
  play(g) {
    const cup = g.cup({ name: 'Amber Cup', races: [...CIRCUITS] }), { name, rocks, ...circuit } = cup.now
    const race = g.race({ track: g.track({ ...circuit, width: 14 }), laps: 3, racers: cup.racers, cup })
    // In the keep stones fall, always in front of whoever leads.
    if (rocks) g.every(9, () => { if (race.state === 'run') race.hazard({ ahead: race.order[0] }) })
    g.state.race = race
  },
})
