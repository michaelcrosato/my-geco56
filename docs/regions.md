# Regions and prints: land that burns, freezes, dies, comes back
> `g.veil('ash')` lays ash, snow, frost, fire, drought, rot, green or night over the land and all that stands there, and takes it away with an edge that runs. `g.prints.near(hero)` says who went by.

```ts
import { game } from 'geco'

game({ title: 'Thaw', look: 'natural', controls: ['jump', 'interact'], play(g) {
  g.world({ biome: 'meadow', time: 'dusk', size: 160 })
  g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }); const basket = g.prop('low_campfire', { pos: [0, 12] })
  const winter = g.veil('snow', { grows: 0.5 }); winter.fill()     // everywhere, and it creeps back where it was cleared
  winter.clear([20, 30], { r: 15, seconds: 5, edge: '#ff8a2a' })   // embers run outwards, grass stands up again behind them
  g.use(basket, { label: 'Light it', run: () => { winter.clear(basket, { r: 9 }) } })   // goes along with it, until .stop()
  const rot = g.veil('corrupt', { grows: 0.3, stops: ['water'], hurts: 5 }); rot.spread([-30, 10], { r: 6 })
  const fire = g.veil('burnt', { grows: 2, lasts: 14, hurts: 20, clears: [rot, winter] }); fire.spread([-50, 0], { r: 2 })   // a ring of flames eats both
} })
```
A whole game: `./geco new x --from thaw`.

| Look | What it does |
|---|---|
| `ash` | grey powder, thin crowns; keeps prints |
| `snow` | white, low grass; keeps prints; stands for fallen snow too: a yard can be cleared |
| `frost` | crystals, white tips; **lakes freeze to ice that carries** until it goes, hard floors slip |
| `burnt` | flames, smoke and light at its edge; char, bare trees, sooty houses, lamps out. Stops at water, stone, sand, paths: a paved square is a fire-break |
| `dry` | cracked earth, yellow grass, few leaves; keeps prints |
| `corrupt` | black, with veins that glow, as do prints |
| `grown` | moss, high grass, flowers, even on paving |
| `night` | dark but for lamps; `g.lit` knows |
| your own | `g.veil({ cover: '#ffb7d0', tint: '#ffe0ea', glow: '#ff7ab8', leaves: 0.3, grass: 1.2 })`; these options change any look, also `saturation light dark grip freezes` |

Boards and lands of kilometres take it too. People keep their colours but at night.

- **Where**: a place with `r`; `size: [w, d], rot`; a list of places with `width`; somebody, with whom it goes along; a room, `level.roomAt(hero)!`. `seconds` until its edge is there, `amount`, `edge` (a colour, or false). `await` or `.stop()` it. All of the land: `fill({ seconds: 20 })`, `clear({ seconds: 8 })`.
- **The last word counts**: what is cleared stays clear though an older edge or a slow `fill` still runs.
- **Growing**: `grows` metres a second, at any time another number; below 0 it draws back. `stops: ['path']` keeps it off a ground; walls stop it, doors do not. `lasts: 20` heals by itself; with `grows` it passes, a ring.
- **Several** in one place: the youngest lies on top. `clears: [rot]` eats rot and keeps it off; wet ground, `clears: [fire]`, stops a fire.
- **Asking**: `rot.at(hero) > 0.5`: what is seen is what counts. `fire.front(hero) > 0.3`: flames just now, not the char they leave. `rot.share()` of the land, `share(village, 30)`, `share(room)`. `g.surfaceAt(hero)`. Maps show it.
- **Hurting**: `hurts` a second. Fire sets alight whom its flames catch, unless they leap over; others hurt whoever stands in them. `by: 'player'`: nobody else.
- `between: [3, 6]` keeps to one storey. What lies on the land keeps out of cellars, and snow from under roofs: make a veil for those, and tell it of the room first. `rot.remove(3)` ends it. Seven at once, each in many places.

## Prints
Feet, paws, hooves, wheels, belts and sledges leave theirs in snow, ash, sand, mud, dry and rotten ground, and in earth when it rains; wet soles on hard floors for 20 seconds. Snow that falls fills them within a minute, wind and rain more slowly.
```ts
const wolf = g.creature('wolf', { pos: [30, 30], brain: { kind: 'melee', tracks: true } })   // has your trail as long as you leave one
g.prints.lay([[0, 0], [10, 14], [30, 30]], { kind: 'paw', who: wolf })   // a trail that is there already: a clue
const [last] = g.prints.near([10, 14], 8)   // the newest first: { who, kind, foot, place, yaw, age, surface, left }
g.fx('sparkle', last.place); g.prints.of(wolf); g.prints.next(last)   // a vector; all of somebody's; the one after it
```
`g.guard` follows prints of its foes by sight, where there is light; beasts by their nose, with `tracks: true`. Where it ends they search. `e.on('notice', (n) => n.what === 'print')`. Thawed ground, rock, water, falling snow hide somebody.

## Switches
`edge: false`: no light at an edge. `g.world({ prints: false })`, `g.prints.on = false`. `tracks: false`: a guard reads no prints. In a field fire kills all that grows, frost only tender plants (page `crops`), snow none; `withers: false`: nothing.

## Pitfalls
- Make one veil for each look, once; then `spread` and `clear` when something happens, not every step.
- Fire takes the whole land: give it squares, paths, or players who `clear`.
- Who stands on ice that thaws falls in.
- A checkpoint and `g.days` keep regions. Only what goes along with somebody is yours to lay again: `if (s.lit) winter.clear(basket, { r: 9 })`.
