# Races without a road
> `g.race({ gates: [[0, 0], [70, 10], [60, 110]] })` is a whole race over water, snow or grass, or through rings in the air: gates in order, laps, places, drivers, map, ghost, results. Races on a road: `./geco docs racing`.

```ts
import { game, vehicleControls } from 'geco'
const ISLES = [[60, 60, 30], [-45, 85, 24]]                                 // x, z, how large
game({
  title: 'Skerry Cup', controls: vehicleControls('boat'), players: { max: 4, split: true },
  play(g) {
    g.world({ biome: 'island', size: 380, landmarks: false, paths: false, height: (x, z) => Math.max(-6, ...ISLES.map(([a, b, r]) => 5 - Math.hypot(x - a, z - b) / r * 7)) })
    const race = g.race({ gates: [[0, 0], [70, 10], [125, 60], [60, 125], [-20, 125], [-95, 85], [-70, 20]], width: 16, laps: 2, racers: 6, ghost: 'skerries' })
    g.on('gate', (racer, gate, ok) => { if (ok && racer.missed === 0) racer.vehicle.boost(0.4) })   // a clean run is quicker
    g.state.race = race
  },
})
```
The first gate is the start line, with an arch. `[x, z]` rests on the ground or the water, `[x, y, z]` hangs in the air. What most gates are over decides the rest: buoys and boats on water, poles and buggies on land, rings and planes in the air. Leave 25 m and more between two.

| option | |
|---|---|
| `gates` | places, or `{ at: [120, 20], width: 9, yaw: 0 }`; without `yaw` a gate stands across the way from the one before to the one after |
| `width` | metres from post to post (14); in the air the width of a ring, 24 and more for planes |
| `closed` | `true` goes round for `laps` (3), `false` ends at the last gate |
| `penalty` | seconds for a missed gate (2), or `'back'`: one has to go back through it |
| `posts` | `'buoys'`, `'poles'`, `'rings'`, your own `g.model` (stands on both sides), `false` |
| `kind` `craft` | what they race with: any vehicle, or whatever you make |
| `racers` `difficulty` `catchup` `ghost` `cup` `intro` `done` … | as on a road (docs: racing) |

## By itself
| | switch |
|---|---|
| The next gate has a sign with its distance, a curtain of light, lamps by night, and its place on the map | `posts: false`, `hud: false` |
| Gone through: a chime that climbs with every gate in a row. Missed: a word, and the seconds, more where leaving it out has saved time, so cutting never pays | `penalty` |
| Seconds owed count in the places at once and are waited out at the finish: the place one is told is final | |
| Drivers take a smooth way through the gates, each in a lane of its own, round islands, rocks, trees and houses, and round whatever comes into the way later. They slow down before bends | `racers: [{ skill, nerve }]` |
| Where there is no way to a gate, a message says between which two | |
| Whoever is stuck or lost is set down at the last gate | |
| Behind the last gate of an open course they come to rest side by side; planes go round above it | |
| The field stays together as on a road | `catchup: 'none'` |

`race.of()` is your racer: `gate` (the next one: `pos`, `yaw`, `i`), `missed`, `place`, `lap`, `progress`, `time`, `vehicle`, `who`. Events on `g`: `go`, `gate` (racer, gate, ok), `lap`, `rescue`, `finish` (racer, place), `results`. They come when everything has its new state: in `gate`, `racer.gate` is already the next one.

## With a craft of your own, or on foot
`craft` makes one for each. `who` has `name`, `color`, `kind` (a creature, or what the racer's `driver` says), `pos`, `yaw`, `index`, `player`.
```ts
g.race({ gates, craft: (who) => g.actor(sledge(who.color), { pos: who.pos, rider: who.kind, speed: 24, step }) })   // your own rules: docs actors
g.race({ gates, width: 8, craft: (who) => g.creature(who.kind, { pos: who.pos }) })                                // on foot, or swimming
g.race({ gates, craft: (who) => g.vehicle('real_boat', { kind: 'boat', pos: who.pos }) })                          // a boat of the library
g.race({ gates: [[0, 40, 0], [170, 55, 30], [280, 70, 170], [60, 45, 210]], width: 26, laps: 1 })                   // planes through rings
```
In a round of `g.match` it is a race of everybody who plays (docs: match). Drivers steer all of them. In your own step take `me.top` for the top speed: the race slows drivers down with it to keep the field together. The camera, places, ghosts, `t.drive({ skill: 0.4 })` and split screen need nothing more.

## The best run
`ghost: 'name'` keeps the best run and lets it go along, see-through. `race.run` is what the person here has done, as a recording: `g.replay({ of: race.run })` films it, `g.save.last = race.run.text()` keeps it (docs: actors).

A whole game, sledges down a mountain with a ghost: `examples/sledges`.

**For your How to play**: go through the lit gate. A missed one costs seconds.
