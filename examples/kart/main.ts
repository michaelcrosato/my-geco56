// A complete kart racer: three circuits for points, eight drivers, items, dangers, split screen, podium. And challenges out of its parts.
import { game, vehicleControls, type Game } from 'geco'

const CIRCUITS = [
  { style: 'asphalt', seed: 1, ramps: 1, shortcuts: 1, name: 'Sunny Speedway' },
  { style: 'beach', seed: 2, ramps: 1, zones: [{ t: 0.3, kind: 'water', side: 3 }], name: 'Palm Bay' },
  { style: 'castle', seed: 7, ramps: 1, shortcuts: 1, gaps: 1, rocks: true, name: 'Amber Keep' },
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
  page: { about: 'Eight karts on three circuits. Drift for a boost, throw what you find, and be home first.', icon: 'flag_checkered', color: '#e2542f' },
  hub: { genre: 'Racing', tags: 'arcade, vehicles, party', goal: 'Three laps: cross the line first', play: ['ghost 2-4', 'parallel', 'shared-world versus 2-4', 'split-screen versus 2-4'], params: { circuit: [0, 1, 2] }, minutes: 3, source: 'Mario Kart 64', model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code' },
  challenges: [
    { id: 'boost', verb: 'drift', seconds: 12, goal: 'Get two boosts out of drifts', target: 2, label: 'boosts', tip: 'Hold [drift] into the bend, let go when sparks fly', params: { racers: 1 }, start: (g) => roll(g, 0.2), score: (g) => g.state.boosts },
    { id: 'pass-three', verb: 'race', seconds: 15, goal: 'Overtake three karts', target: 3, label: 'karts', score: (g) => g.state.passed },
    { id: 'on-the-road', verb: 'steer', kind: 'hold', seconds: 15, goal: 'Full speed, and stay on the road', params: { racers: 1, circuit: 2 }, start: (g) => roll(g, 0.05, 24), lost: (g) => g.state.off > 0.6 || g.state.slow > 1.5 },
    { id: 'one-lap', verb: 'race', seconds: 75, goal: 'Come in third or better after one lap', params: { laps: 1 } },
  ],
  play(g, { laps = 3, racers, circuit = 0 }) {
    const cup = g.cup({ name: 'Amber Cup', races: [...CIRCUITS] }), { name, rocks, ...road } = g.challenge ? CIRCUITS[circuit as number] as (typeof CIRCUITS)[number] & { rocks?: boolean } : cup.now, s = g.state
    const race = s.race = g.race({ track: g.track({ ...road, width: 14 }), laps, racers: racers ?? cup.racers, cup })
    // In the keep stones fall, always in front of whoever leads.
    if (rocks && !g.challenge) g.every(9, () => { if (race.state === 'run') race.hazard({ ahead: race.order[0] }) })
    // What the challenges count. Behind the title nobody drives.
    const me = race.of(g.players[0]); if (!me) return // not "whoever plays here": that is somebody else on every machine
    const grid = me.place; s.boosts = s.passed = s.off = s.slow = 0; me.vehicle.on('miniturbo', () => { s.boosts++ })
    g.update((dt) => { s.passed = grid - me.place; s.off = me.vehicle.near.dist > race.track.width / 2 ? s.off + dt : 0; s.slow = me.vehicle.speed < 14 ? s.slow + dt : 0 })
  },
})
