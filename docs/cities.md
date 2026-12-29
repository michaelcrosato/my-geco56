# Cities that live: traffic, people, police
> `g.city({ blocks: [4, 4] })` lives by itself. `take: true` lets players take any car by its door, `g.wanted()` brings the police.

```ts
import { game, cityControls } from 'geco'
game({
  title: 'Borrowed Wheels', controls: cityControls(),   // on foot and at the wheel
  play(g) {
    g.sky({ time: 21, weather: 'rain' })
    const city = g.city({ blocks: [4, 4], take: true }), [start, , , shop] = city.streets
    const hero = g.character('casual_f_3', { control: true, pos: [start.x, start.z + 7], hp: 100 })
    const law = g.wanted({ most: 3 })
    g.hud.minimap({ range: 70, icons: { police: '#5aa0ff' } })
    g.hud.goal('Borrow a *van* and bring it to the shop', { at: () => hero.parent ? shop : city.traffic.nearest(hero, 'real_van') })
    g.on('wanted', (player, stars) => g.music.mood(stars ? 1 : 0.3))
    g.update(() => { const van = hero.parent as any; if (van?.dist(shop) < 8 && van.kmh < 3 && !law.level()) g.win({ stars: van.damage < 0.1 ? 3 : 1 }) })
  },
})
```
A whole game of it: `examples/cab`.

## What happens by itself
| | Switch |
|---|---|
| Cars keep lanes and distance, stop at lights, give way, queue, honk, drive round what stands there | `cars: 0` |
| People wait at the kerb, cross, chat, look into shops, leap out of the way, call after you, run from shots; umbrellas in the rain | `people: 0`, `calls: false` |
| Cars at the kerb | `level: { cars: 0 }` |
| None of it | `level: { traffic: false }` |

As many as fit, near the players; far away they are forgotten. The same for everybody online.

**Your own maps**: streets of `g.level(map, { style: 'city' })` are found and live too. Make them four cells wide or more; `,` is pavement anywhere.
**Other roads**: `g.traffic({ cars: 20, people: 30, walk: 2 })` after building them: roads of `g.world`, a `g.track`, `g.roads.add([[0, 0], [90, 0]], 9)`. Eight metres carry two lanes. `left: true` drives on the left, `speed` is in metres per second. In a city the same options go into `level: { traffic: { … } }`.

## Cars
- What somebody runs into, or takes, becomes a real vehicle: `hero.parent.kmh`, `.damage` (0 to 1), `.mend()`, `.lights({ hazard: true })`.
- `car.board(hero)` gets in by the door: `g.use(car, { label: 'Drive', run: (who) => car.board(who) })`; interact gets out the same way. `car.enter(hero)` is at once.
- `g.vehicle('car', { body: 'real_sedan', breaks: true })`: blows dent it, doors and lids come loose and fly off, lamps go out. `car.on('dent', ({ speed, part, total }) => …)`.
- `car.on('nearmiss', ({ other, speed }) => …)`: past another car by a hand's breadth.
- `city.traffic.nearest(hero, 'taxi')`, `'bus'`, `'police'` or a model: `real_sedan real_pickup real_van real_jeep real_truck real_bus`.

## People
They fall, get up and complain. `level: { traffic: { mortal: true } }`: they can die, and are `g.all('pedestrian')` while near. `city.traffic.scare(place, 20)` makes them run. Whoever has a part to play is a `g.character` of yours.

## Police
A deed counts when the police see it, or when somebody who saw it has made a call: no witness, no stars. They come to where they knew you last, chase, get out and seize whoever lets them come near. Out of sight they search and give up; they know the car you were seen in, not the next one.

`g.wanted({ most: 3, patience: 14, cars: 4, crimes: { struck: 0 }, shoots: 3, busted: (player) => … })`. Without `busted` whoever is seized is back where he began. `law.level()`, `law.seen()`, `law.crime(player, 'theft')` or a number of stars, `law.pardon()`.

## Events
| | |
|---|---|
| `theft` | `{ who, car, driven }`: somebody sat in it |
| `crashed` | `{ car, by, speed }` |
| `struck` | `{ who, by, speed }`: somebody was run over |
| `wanted` `escaped` `busted` | `(player, stars)`, `(player)` |

## The computer drives
`g.bot(player, 'driver')` drives where `g.guide` or a goal leads, or anywhere, by the rules of the road. `t.mission('…')` and `t.goTo(place)` in tests do so too.

## Pitfalls
- Streets lie on two sides of every block. `city.streets[i]` is the middle of one: with an even number the pavement of its block is at `z + 7`, with an odd one at `x + 7`.
- Before you put a car or somebody on the road: traffic brakes, but a building does not move.
- Say `g.sky` before `g.city`: at night windows and street lamps are lit from the start.
- One traffic for all roads of a scene: build them all first.
