# Cities that live: traffic, people, police
> `g.city({ blocks: [4, 4] })` lives by itself. `take: true` lets players take any car by its door, `g.wanted()` brings the police.

```ts
import { game, cityControls } from 'geco'
game({
  title: 'Borrowed Wheels', controls: cityControls(),   // on foot and at the wheel
  play(g) {
    g.sky({ time: 21, weather: 'rain' })
    const city = g.city({ blocks: [4, 4], take: true }), shop = city.streets[3]
    const hero = g.character('casual_f_3', { control: true, pos: city.start, rot: city.start.yaw, hp: 100 })
    const law = g.wanted({ most: 3 })
    g.hud.minimap({ range: 70, icons: { police: '#5aa0ff' } })
    g.hud.goal('Borrow a *van* and bring it to the shop', { at: () => hero.vehicle ? shop : city.traffic.nearest(hero, 'real_van') })
    g.on('wanted', (player, stars) => g.music.mood(stars ? 1 : 0.3))
    hero.on('death', () => g.lose())   // cars and police can kill
    g.update(() => { const van = hero.vehicle; if (van && van.dist(shop) < 8 && van.kmh < 3) g.win({ stars: law.level() || van.damage > 0.1 ? 1 : 3 }) })
  },
})
```
A whole game of it: `examples/cab`.

## What happens by itself
| | Switch |
|---|---|
| Cars keep lanes and distance, stop at lights, give way, queue, honk, drive round what stands there, turn round where nobody gets through | `cars: 0` |
| People wait at the kerb, cross, chat, look into shops, leap out of the way, call after you, run from shots; umbrellas in the rain | `people: 0`, `calls: false` |
| Cars at the kerb | `level: { cars: 0 }` |
| None of it | `level: { traffic: false }` |

As many as fit, most of them near the players. The same for everybody online.

**Places**: `city.start` is on the pavement by a crossing, `.yaw` looks at it. `city.crossings` (`at`, `r`, `light(car)`: `'green' 'yellow' 'red' 'none'`), `city.streets` (the middle of each stretch, on the road), `city.parks`. To sit and watch: `for (const b of city.things) if (b.name === 'bench') g.use(b, { label: 'Sit', run() {} })`.

**Your own maps**: streets of `g.level(map, { style: 'city' })` live too, from four cells wide on; `,` is pavement.
**Other roads**: `g.traffic({ cars: 20, people: 30, walk: 2 })` after building them: roads of `g.world`, a `g.track`, `g.roads.add([[0, 0], [90, 0]], 9)`. Eight metres carry two lanes. `left: true` drives on the left, `speed` is in metres per second. In a city the same options go into `level: { traffic: { … } }`.

## Cars
- What somebody runs into, or takes, becomes a real vehicle: `hero.vehicle` (undefined on foot) has `kmh`, `damage` (0 to 1), `mend()`, `lights({ hazard: true })`. While he drives, `g.player.entity` and `t.hero` are the car.
- `g.use(car, { label: 'Drive', run: (who) => car.board(who) })` gets in by the door, interact out again. `car.enter(hero)` is at once.
- `g.vehicle('car', { body: 'real_sedan', breaks: true })`: blows dent it, doors and lids fly off, lamps go out. `car.on('dent', ({ speed, part, total }) => …)`.
- `car.on('nearmiss', ({ other, speed }) => …)`: past another car by a hand's breadth.
- `city.traffic.nearest(hero, 'taxi')`, `'bus'`, `'police'` or a model: `real_sedan real_pickup real_van real_jeep real_truck real_bus`. Rather one at the kerb than one that drives away.
- The last car a player drove waits for him; other left cars and wrecks go once nobody sees them.

## People
They fall, get up and complain. `level: { traffic: { mortal: true } }`: they can die, and are `g.all('pedestrian')` while near. `city.traffic.people` has `mood`, `v`, `yaw` of each (docs Passer), `city.traffic.scare(place, 20)` makes them run. Whoever has a part to play is a `g.character` of yours.

## Police
A deed counts when the police see it, or when somebody who saw it has made a call: no witness, no stars. They come to where they knew you last, chase, get out and seize whoever lets them come near. Out of sight they search, then give up; they know the car you were seen in, not the next one.

`g.wanted({ most: 3, patience: 14, cars: 4, shoots: 3, fine: 50, station: [20, 8] })`. Whoever is seized puts his hands up, pays, and stands before the `station`, or where his round began. `busted: (player) => …` does something else instead. `law.level()`, `law.seen()`, `law.crime(player, 'theft')` or a number of stars, `law.pardon()`.

`crimes: { red: 0.5, speed: 0.5, struck: 0 }`: what each deed costs, in stars. Theft, people struck, cars rammed, shots and deaths count by themselves; `red` lights and `speed` when you say so, and before the eyes of the police.

## Events
| | |
|---|---|
| `theft` | `{ who, car, driven }`: somebody sat in it |
| `crashed` | `{ car, by, speed }`: `by` whoever ran into it |
| `struck` | `{ who, by, speed }`: somebody was run over |
| `redlight` | `{ who, car, crossing }`: a player ran a red light |
| `wanted` `escaped` `busted` | `(player, stars)`, `(player)` |

## The computer drives
`g.bot(player, 'driver')` drives where `g.guide` or a goal leads, or anywhere, by the rules of the road. In tests `t.mission('…')`, `t.goTo(place)`, and `t.use(city.traffic.nearest(t.hero))` to get into a car.

## Pitfalls
- Say `g.sky` before `g.city`: at night windows and street lamps are lit from the start.
- One traffic for all roads of a scene: build them all first.
