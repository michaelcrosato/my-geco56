# Racing
> `g.race({ track: g.track({ style: 'beach' }) })` is a whole kart race: eight karts with drivers, countdown, items, places, laps, map, results. The person at the device gets the red kart at the back of the grid. The road: `./geco docs tracks`.

```ts
import { game, vehicleControls } from 'geco'
game({
  title: 'Turbo Karts', controls: vehicleControls('kart', { item: true }), players: { max: 4, split: true }, music: { play: { style: 'synthwave' } },
  menu: { options: { difficulty: { label: 'Rivals', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } } },
  play(g) {
    const cup = g.cup({ name: 'Amber Cup', races: ['asphalt', 'beach', 'castle'] })
    const race = g.race({ track: g.track({ style: cup.now, ramps: 1, shortcuts: 1 }), laps: 3, racers: cup.racers, cup })
    g.every(9, () => { if (race.state === 'run' && !race.of()!.done) race.hazard({ ahead: race.of() }) })
  },
})
```
The cup shows tables, goes on by itself and ends on a podium. A race alone ends in the win panel (top three), or in `done: (results) => …` with `{ place, name, time, best, points, player }`.

| option | |
|---|---|
| `racers` | how many (8), or a list, people included |
| `kind` | any that drives: `'car'`, `'bike'`, `'hover'` … Without a `track` each gets one that suits it; cars need `width: 16` and `length: 1400` |
| `laps` `difficulty` `countdown` `intro` `hud` | `difficulty` follows a menu option of that name |
| `items` | `false`, `true`, or `{ only: ['boost', 'shot'], add: { … } }` |
| `ghost: 'name'` | saves the best run and races it against you; with `racers: 1, items: false` a time trial |

`race.of()` is your racer: `place`, `lap`, `progress`, `item`, `best`, `vehicle`. Events on `g`: `go`, `lap`, `item`, `strike` (racer, by, what), `rescue`, `finish` (racer, place), `results`. `race.strike(racer, { by, toss: 4 })` spins someone unless a shield protects them; `race.items.give(racer, 'boost')`.

## By itself
| | switch |
|---|---|
| The field stays together: two rivals run within 20 m of each person, now in front, now behind; the better somebody drives, the more of the others they leave behind | `catchup: 'none'` everybody for themselves, `'strong'` close to the line |
| Those behind draw stronger items; whoever was hit is spared for a while | `odds` |
| Pedal, drift and item are taught, each until used once | `lessons: false` |
| Messages take turns at the top, yours too: under five words | |
| The finish in slow motion, a lap of honour, the table | `done` |

On Normal a beginner comes home fifth, somebody who knows the game among the first three, an expert first.

## Racers of your own
```ts
const CAST = [
  { name: 'Pinch', color: '#e8452f', driver: { kind: 'crab', hat: 'crown' }, feel: { turn: 1.04, weight: 1.1 }, skill: 0.8, nerve: 0.7, rival: true },
  { name: 'Ada', color: '#2f7de0', driver: 'ranger_f', style: 'bolt', feel: { speed: 1.02, accel: 1.1 } },
]
g.race({ track: g.track(), racers: [...CAST, {}, {}, { player: true, driver: 'fox' }] })
```
`driver`: a built-in one (docs: vehicles), a creature, a character of the library, or a function that gives an entity. `feel` holds factors. `rival` names who stays close to the person.

## Dangers
```ts
race.hazard({ t: 0.3 })                                             // a mark on the road, then a rock falls on it and lies there for 2.5 s
race.hazard({ ahead: race.of(), r: 2 })                             // just where somebody will be
race.hazard({ t: 0.6, side: 2, from: 'ground', every: 5 })          // bursts out of the road, again and again
race.hazard({ t: 0.4, model: 'crab', path: 'across', r: 1.6 })      // walks from edge to edge until remove()
race.sweep({ by: racer }); race.sweep({ t: 0.5, speed: -20 })       // rolls along the road: jump over it, or past it at the edge
```
Computer drivers steer round. `model` takes what `driver` takes, and a `g.model`; `hit: (racer) => …` replaces the spin.

**Items**: boost triple shot homing trap shield star lightning bomb swap. Restyle or add:
```ts
g.race({ track, items: { add: {
  boost: { label: 'Chilli' },
  log: { label: 'Log', icon: 'wood', color: '#8a5a34', odds: [0, 1, 1.5], use: (race, me) => { race.sweep({ by: me }) }, when: (race, me) => me.place > 2 },   // odds: first, middle, last · when: for computer drivers
} } })
```

## The podium
`g.ceremony({ name: 'Harbour Cup', standings: [{ name: 'Ada', who: 'crab', points: 30, player: true }, …] })` ends a cup, a match, a whole game. `who` takes what `driver` takes. Three drop in, the others clap, then the last panel, whose "Again" starts the scene it was called from. One picture, also after a split screen. `around: { biome: 'beach' }` or a function builds another place, `trophy` another cup, `done` replaces the panel.

## Is it close?
`await t.drive({ skill: 0.4 })` drives the player's own buttons to the finish and tells `{ place, near, lead, swaps, hits … }`: 0.4 is a beginner, 0.75 knows the game, 1 is an expert. `./geco play my-game --auto` does it with all three on every difficulty and says what does not fit.

**For your How to play**: hold `drift` in a bend, let go for a boost (blue, orange, violet). Accelerate at 1 for a flying start, sit behind someone for a tow, press `drift` when leaving a ramp for a trick.
