# Tracks and racing
> `g.race({ track: g.track({ style: 'beach' }) })` is a whole kart race: circuit, landscape, eight karts with drivers, countdown, items, places, laps, map, results. The person at the device gets the red kart at the back of the grid.

```ts
import { game, vehicleControls } from 'geco'
game({
  title: 'Turbo Karts', controls: vehicleControls('kart', { item: true }), players: { max: 4, split: true }, music: { play: { style: 'synthwave' } },
  menu: { options: { difficulty: { label: 'Rivals', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' } } },
  play(g) {
    const cup = g.cup({ name: 'Amber Cup', races: ['asphalt', 'beach', 'castle'] })
    g.race({ track: g.track({ style: cup.now, ramps: 1, shortcuts: 1 }), laps: 3, racers: cup.racers, cup })
  },
})
```
The cup shows tables, goes on to the next race and ends on a podium. Without `cup` a race ends in the usual win panel (top three), or in `done: (results) => …` with `{ place, name, time, best, points, player }`.

## Tracks
`g.track({ style, seed, width: 13 })` invents a circuit. `generate: { length: 800, turns: 9, hills: 1, bridge: true }` shapes it (`bridge` makes a figure of eight). Styles: asphalt city dirt desert beach jungle snow ice castle lava toy candy neon space rainbow. Natural ones make their own landscape; call `g.world()` first to choose another, and the road is cut into it, with bridges over water and valleys.
Your own: `points: [[0, 0], [80, 10], [90, 90], [10, 70]]`, as a ring, or `closed: false` for a road. `[x, y, z]` gives heights, and roads that cross get a bridge.
`time: 'night'` (or 'dusk', 'golden', 14.5) is the hour; set it here, not with `g.sky` before the track.
Also `kerbs`, `barriers: 'tyres' | 'rail' | 'wall' | 'fence' | 'none' …`, `banking`, `pads: 3`, `boxes: 4`, `ramps: 1`, `shortcuts: 1`: a number finds good places, a list sets them: `pads: [{ t: 0.3, side: -2 }]`. `dodge: 3` puts obstacles on the road to steer round: blocks, rollers, puddles (by itself one every 230 m, 0: none). `tunnels: 1` covers a stretch (default one from 600 m on), each style in its own way: rock, ice, glass, timber, hoops of light.
By itself every road has painted edges, kerbs, posts, a landmark ahead of each big bend, gates to drive under, people who cheer (`track.crowds`), and things that move: balloons, a blimp, a cableway, dolphins, a dragon, geysers, saucers. By night it is lit. `scenery: 0` leaves all that out. Your own landmarks: `track.at(t, side)`, `side` beyond ±16.

Ask it: `track.at(t, side)` gives `{ pos, dir, right, up, width, bank }` (`t` 0 to 1 round the lap, `side` metres to the right), `track.along(metres, side)`, `track.nearest(pos)` gives `{ t, side, dist }` (`dist` 0 on the road), `track.outline` is `[[x, z], …]` for a map, `track.length`, `track.grid(i)`.

## Races
| option | |
|---|---|
| `racers` | how many (default 8), or a list: `{ name, color, driver: 'fox', style: 'bolt', skill: 0.9, nerve: 0.4 }`; `player: true` marks yours |
| `kind` | any that drives: `'car'`, `'bike'`, `'hover'`, `'truck'` … Without a `track` each gets one that suits it; your own should be `width: 16` and `length: 1400` for cars |
| `laps`, `difficulty`, `countdown`, `hud` | `difficulty` follows a menu option of that name |
| `catchup` | `'mild'` (default: up to 6 % of speed on easy, 4.5 on normal, 2.5 on hard, half in the last lap), `'none'`, `'strong'` |
| `items` | `false`, `true`, or `{ only: ['boost', 'shot'], add: { … } }` |
| `ghost: 'name'` | saves the best run and races it against you; with `racers: 1, items: false` a time trial |

`race.of()` is your racer: `place`, `lap`, `progress`, `item`, `best`, `vehicle`. `place` is shared by those who cross within 5 ms, in the call at the line, the table and the points alike. Events on `g`: `go`, `lap`, `item`, `strike`, `rescue`, `finish` (racer, place), `results`. `race.strike(racer, { by, toss: 4 })` spins someone unless a shield or star protects them.

**Messages** come one at a time at the top, the most important first, in each half of a split screen: `g.hud.toast`, `hint`, `banner` and `warning` of your game join that line by themselves. Keep them under five words.

The kit teaches pedal, drift and item, each until used once (`lessons: false` stops that): no hints of your own for those.

**The end**: the finish once more in slow motion (one person), a lap of honour from cameras beside the road, the table, a podium after a cup.

**Items**: boost triple shot homing trap shield star lightning bomb swap. Those behind draw stronger ones. Restyle or add:
```ts
g.race({ track, items: { add: {
  boost: { label: 'Chilli' },
  whirl: { label: 'Whirlwind', icon: 'wind', color: '#58b8a0', odds: [0, 1, 1.5],   // first, middle, last
    use(race, me) { for (const r of race.racers) if (r !== me && r.vehicle.pos.distanceTo(me.vehicle.pos) < 12) race.strike(r, { by: me, toss: 6 }) },
    when: (race, me) => me.place > 2 },   // when computer drivers use it
} } })
```

**How it plays**: hold `drift` in a bend, steer in or out, let go for a boost (blue, orange, violet). Accelerate at the right moment of the countdown for a flying start. Sit behind someone for a tow. Press `drift` when leaving a ramp for a trick. `vehicle.on('nearmiss')`: past somebody or something with a hand's breadth to spare. The computer drivers take the measure of the player in the first lap, then drive their own race: on normal a good driver wins, a clumsy one comes in the middle.

**Your own race game** without `g.race`: put vehicles on `track.grid(i)`, let a computer driver steer with `new Driver(v, track, { skill: 0.8, nerve: 0.5, lane: 0 }, 'seed').think(dt, { vehicles: g.vehicles, hazards: [], boxes: [], wants: false })` in `g.update`.

**Pitfalls**
- One track and one landscape in each scene. For the next circuit use `g.go` or a cup.
- Corners tighter than the road is wide are opened out, with a warning: use fewer points, further apart.
- Fly and sail without `g.race`: its computer drivers need a road.
- `racers` includes the people. In split screen everybody here gets a seat, a view and a display.
