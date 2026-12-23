# Towns: villages, cities, colonies, management
> `game({ title, town: { land: 'bay' } })` is a whole town builder: land, roads, houses that grow by themselves, people with a day of their own, goods, money, seasons, events, ten goals, display, saving, on every device. Change what you like.

```ts
import { game } from 'geco'
game({
  title: 'Saltmere', look: 'storybook', menu: { modes: ['Story', 'Free play'], options: { difficulty: ['Easy', 'Normal', 'Hard'] } },
  town: {
    family: 'village', land: 'bay', adviser: { name: 'Old Wenna' },
    goods: { salt: { label: 'Salt', icon: 'salt_shaker', price: 7 } },
    kinds: {
      saltpan: { like: 'fish', label: 'Salt pan', text: 'Sun and patience.', cost: 60, makes: { salt: 9 }, opens: 12 },
      bakery: { takes: { flour: 15, salt: 2 } }, castle: false,
    },
  },
})
```
A mode named "Free …" has no goals, all open. The title shows a town and offers to continue yours.

## Options
- **family** `village` cosy, with harbour · `city` streets, cars, towers · `colony` pods and domes. Words, houses, people and vehicles change, the ids below do not.
- **land** `river` `bay` `island` `valley` `desert` `snow` `planet`; `size: 48` cells of 2 m, `seed`.
- `money: 400`, `start: { wood: 50 }`, `day: 120` seconds, `seasonDays: 3`, `season`, `ease: 1`, `often: 1` (events), `people: 60` (stands already), `life: 1`, `keep: 'town'` (name in g.save), `hud camera sky music: false`.

## Kinds
| | |
|---|---|
| Ways | `road` (bridges by itself) `wall` (against high water) · colony: `pipe` carries water |
| Homes, food | `home` `fish` `farm` with `field`, `mill` `bakery` |
| Work | `wood` `stone` `workshop` `store` `harbour` `station` |
| Town | `well` `market` `shop` `tavern` `fire` `school` `doctor` `theatre` `hall` |
| Green, great | `tree` `park` `power` · landmarks `lighthouse` `cathedral` `castle`: three steps, the last wins |

Goods: `wood stone fish grain flour bread tools`. Each row is a table of plain numbers; say only what differs:
```ts
const inn = {
  like: 'tavern', label: 'Inn', text: 'Beds and ballads.', icon: 'bed', group: 'town', cost: 120, goods: { wood: 12 }, size: [2, 1], opens: 30,   // people the town must have had
  makes: { ale: 12 }, takes: { grain: 10 }, workers: 3, upkeep: 5, stores: 40, sells: ['ale'],                       // a day, with everybody at work
  serves: 'fun', reach: 9, joy: 3, near: 'water', model: (stage: number) => houses[stage - 1],                          // steps by road; joy around it
}
```
`homes: [3, 5, 8, 12]` people by stage, `taxes`, and `needs: [['road', 'food'], ['water'], ['food:2', 'fun', 'tools'], ['school', 'health', 'joy:62']]` what each stage asks for: goods, services (any word another kind `serves`), joy. `lay: 'line' | 'area'` draws, `stages: [{ cost, goods, text }]` are further steps, `landmark: true` wins. Models: 2 m to a cell, front towards -Z; parts named `roof_dye` take each house's colour, `flag`, `spin` and `sail` move, `paint('lamp')` is a window that lights at night.

## Goals and events
```ts
const town = g.town({
  goals: (ready) => [...ready.slice(0, 6), { title: 'Salt road', text: 'The abbey wants salt.', tasks: [{ label: 'Salt', kind: 'saltpan', have: (t) => t.stock('salt'), need: 20 }], reward: { money: 150 } }],
  events: { storm: false, whale: {
    label: 'A whale', icon: 'whale', text: 'A whale in the bay! {n} guests come to look.', from: 20, seasons: ['summer'], warn: 20, lasts: 60,
    plan: (t, e) => { e.data.n = 5 + t.pop }, choices: [{ label: 'Build a stand', cost: 30, run: (t, e) => { e.data.stand = true } }],
    end: (t, e) => { if (e.data.stand) { t.money += e.data.n * 6; return 'They paid well.' } return 'It swam away.' },
  } },
})
```
Ready: `fire flood storm festival visitor order`; `town.begin('fire')` starts one. Rules inside get the simulation `t`: `money pop joy season day hour`, `count(kind)`, `stock(good)`, `give({ wood: 10 })`, `take`, `houses`, `people`, `mood.push({ joy, until, why })`, `rng`. Keep only plain values in `e.data`: it is saved.

## From your code
Write `play(g) { const town = g.town({ … }) }` and leave `town: true` (or some options) in `game()`: that sets the controls.
- `town.build('home', { c, r })` or a place in metres → the house, or a line why not; `{ free: true }`. `town.line('road', from, to)`, `town.at(place)`, `town.place(house)`.
- `town.why(house)` → what it lacks and what helps, in words. `town.sim.served(house, 'water')` → who gives it.
- `town.speed = 2`, `town.fly(house, 14)`, `town.map('joy')`, `town.advise('…')`, `town.choose(house)`, `town.undo()`, `town.store()`.
- Heard as `g.on('town_built', (house) => …)`: `site built grown shrunk gone arrive leave ship event strike over goal day loan won lost`.
- `onWin(town, house)`, `onLose(town, why)` replace the end panels.

## Balance
`./geco play my-game --auto --seeds 1-3` lets a careful and a careless mayor run it on every difficulty and says `Fits` or what is too easy or too hard. The careful one should finish in 15 to 40 days, the careless one should muddle on. A person eats 0.7 a day; 12 fields feed a mill, a mill two bakeries, a bakery 40 people.

## Pitfalls
- Change a chain at both ends: what is made must be taken, sold or shipped. `town.why` tells when nobody fetches it.
- Rules never read the picture: walkers are for the eye, `t.people` and `t.trips` count.
- One town to a scene; not together with `g.world` or `g.board`.
