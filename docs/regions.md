# Regions and prints: land that burns, freezes, dies, comes back
> `g.veil('ash')` lays ash, snow, frost, fire, drought, rot, green or night over the land and all that stands there, and takes it away with an edge that runs. `g.prints.near(hero)` says who went by.

```ts
import { game } from 'geco'

game({ title: 'Thaw', look: 'natural', controls: ['jump', 'interact'], play(g) {
  g.world({ biome: 'meadow', time: 'dusk', size: 160 })
  const hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }), fire = g.prop('low_campfire', { pos: [0, 12] })
  const winter = g.veil('snow', { grows: 0.5 }); winter.fill()                  // everywhere, and it creeps back wherever it was cleared
  winter.clear([20, 30], { r: 15, seconds: 5, edge: '#ff8a2a' })                // embers run outwards, grass stands up again behind them
  g.use(fire, { label: 'Light it', run: () => { winter.clear(fire, { r: 9 }) } })   // keeps clear around a thing wherever it goes, until .stop()
  const rot = g.veil('corrupt', { grows: 0.3, stops: ['water'] }); rot.spread([-30, 10], { r: 6 })
  g.every(1, () => { if (rot.at(hero) > 0.5) hero.hurt(5) })                    // 0 to 1: what is seen is what counts
} })
```
A whole game: `./geco new x --from thaw`.

| Look | What it does |
|---|---|
| `ash` | grey powder, thin crowns; keeps prints |
| `snow` | white, low grass; keeps prints; also stands for the snow that fell, so a yard can be cleared |
| `frost` | crystals, white tips; **lakes freeze to ice that carries** until it goes, hard floors slip |
| `burnt` | flames at the edge, embers, char, bare trees; stops at water, rock, sand, paths |
| `dry` | cracked earth, yellow grass, few leaves; keeps prints |
| `corrupt` | black, with veins that glow |
| `grown` | moss, high grass and flowers, on wasteland and paving too |
| `night` | dark but for lamps; `g.lit` knows |
| your own | `g.veil({ cover: '#ffb7d0', tint: '#ffe0ea', glow: '#ff7ab8', leaves: 0.3, grass: 1.2 })`; the same options change any look, also `saturation light dark grip freezes` |

It takes in ground, grass, trees, rocks, props, houses, water, paving, boards, lands of eight kilometres. People keep their colours, except at night.

- **Where**: a place with `r`; `size: [w, d], rot`; a list of places with `width`; somebody, with whom it goes along; a room of a level: `rot.spread(level.roomAt(hero)!)`. With `seconds`, `amount`, `edge` (a colour, or false). `await` one to go on when it is there; `.stop()` leaves it as it is. All of the land: `fill({ seconds: 20 })`, `clear({ seconds: 8 })`.
- **Growing**: `grows` in metres a second, changed at any time; below 0 it draws back. `stops: ['path']` keeps it off a ground. It goes through doors, not walls, and from the lawn into a house. `lasts: 20` heals by itself; both together, `g.veil('burnt', { grows: 2, lasts: 14 })`, are a fire that passes: a ring of flames, and the meadow stands up again behind it.
- **Asking**: `rot.at(place)`, `rot.share()` of the land, `rot.share(village, 30)`. `g.surfaceAt` and footsteps know what lies there. Maps show it.
- `between: [3, 6]` keeps to one storey. What lies on the land keeps out of cellars; a veil that is first spread in one stays in there. No snow or ash lies under a roof. `rot.remove(3)` is the end of it. Seven at once, each in as many places as you like.

## Prints
Feet, paws, hooves, claws, wheels, belts and sledges press their own into snow, ash, sand and mud, and into earth when it rains; wet soles leave some on hard floors for 20 seconds. Falling snow fills them within a minute, wind and rain more slowly, and they go with the ground they are in.
```ts
const wolf = g.creature('wolf', { pos: [30, 30], brain: { kind: 'melee', tracks: true } })     // has your trail as long as you leave one
g.prints.lay([[0, 0], [10, 14], [30, 30]], { kind: 'paw', who: wolf })                         // a trail that is there already: a clue
const [last] = g.prints.near([10, 14], 8)   // the newest first: { who, kind, foot, place, yaw, age, surface, left }
g.prints.of(wolf); g.prints.next(last)      // all of somebody's; the one after it, to follow a trail
```
`g.guard` follows prints of its foes by sight, where there is light; beasts by their nose, with `tracks: true`. They look, go from one to the next, and search where the trail ends: `e.on('notice', (n) => n.what === 'print')`. So thawed ground, rock, water and falling snow hide somebody.

## What happens by itself
| | Switch |
|---|---|
| flames, needles of ice, dust, sounds where an edge runs; over a fire smoke, seen from kilometres away | `edge: false` for its light |
| prints where the ground is soft | `g.world({ prints: false })`, `g.prints.on = false` |
| guards follow prints | `tracks: false` |
| crops burn, tender ones freeze | `withers: false` for their field |

## Pitfalls
- One veil for each look, made once; then `spread` and `clear` as often as you like, on the moment something happens and not on every step.
- Fire that nobody stops takes the whole land: give `stops`, or a player who can `clear`.
- Somebody who stood on ice falls in when it thaws: that is a trap, or an accident.
