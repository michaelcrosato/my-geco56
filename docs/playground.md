# Playground: a castle, houses and a town to copy
> `examples/playground`: a walled garden by a lake, a castle, a town that nobody tells of, and a spot for every move that `skills: true` knows, for one or two. All of it is made to be taken apart: a tower to climb, a house, a lane of doors, or the whole.

## A tower to climb
```
mkdir -p games/my-game && cp examples/playground/{builder,mason,lights,letters,notes,sizes,bells,castle,hours}.ts games/my-game/
```
```ts
import { game } from 'geco'
import { site } from './builder'
import { tower } from './castle'
import { evening } from './hours'

game({
  title: 'The Bell of Fallow Wood', look: 'storybook', controls: { hero: true },
  play(g) {
    g.world({ biome: 'autumn', time: 15, flat: [{ at: [0, 52], r: 14 }] })   // level ground, as wide as it stands
    const y = site(g, { at: [0, 52], turn: 0.5 })                            // where, and how far it is turned to the left
    tower(y); evening(y.turned([-9, 0, -7]))                                 // evening: a sundial, and lamps from dusk on
    y.done()                                                                 // once, when all of it stands: now it is drawn
    g.character('adventurer_f', { pos: [0, 4], control: true, skills: true, handling: 'flow' })
    g.on('great', () => g.win({ text: 'The whole valley has heard it.' }))    // the bell at its top
  },
})
```
24 m: ivy, an edge for hands, bars, a pole, a plank. `tower(y, { line: [[-18, 11, -34], [-49, 4, -63]] })` adds a line to ride down on, over these places.

## A house, a lane
```
mkdir -p games/my-game && cp examples/playground/{builder,mason,lights,letters,notes,sizes,houses}.ts games/my-game/
```
```ts
import { game } from 'geco'
import { site } from './builder'
import { house, lane } from './houses'

game({
  title: 'Four Doors', look: 'storybook', controls: { hero: true },
  play(g) {
    g.world({ biome: 'meadow', time: 'golden', flat: [{ at: [4, 22], r: 20 }] })
    const y = site(g, { at: [0, 22], turn: Math.PI }), h = y.turned([-11, 0, 2], 0.3)   // h: a place on that site, turned a little more

    lane(y, 14, [[5, 'wood', 1.2], [0, 'manor', 2.2], [-5, 'wood', 1.2]])                 // doors that fly open for whoever sprints
    house(h, { size: [6.4, 5.2], walls: ['wxdxw', '/w\\', 'x.w.x', '/w\\'], rise: 2.3 })   // front, right, back, left: w window, d door, / \ x braces
    h.door({ at: [0, 0, 2.6], look: 'wood' }); h.hint({ at: [0, 1, 0], r: 3.4, pitch: 0.6, distance: 5.4 }); h.lamp([1.9, 1.5, 1.2], { range: 6 })
    y.done()
    g.character('adventurer_f', { pos: [0, 4], control: true, skills: true, handling: 'flow' })
  },
})
```
Roof and walls make way for each player's view by itself, for as long as they stand between it and whom it follows.

## All of it
`./geco new my-game --from playground`, then take away what you do not need:

| Away with | in |
|---|---|
| slow motion, skeleton, next body, and their keys | `main.ts`: `tools(g, place)` and `...TOOLS` |
| stations | `stations/index.ts`: a file, or one record in it. Its sign and its address (`#flips`) go with it |
| title clips | `main.ts`: `attract`. "off the ground" needs the stations rope, bars, highbar and rail |
| signs and "Show me" | `yard.ts`: `signs(all, place)`; `main.ts`: `show` |
| the town, the evening | `yard.ts`: `town(all)`, `evening(all)` |

## Building with it
`site(g, { at, turn })` gives a place to build on. All has its place in metres from its middle: x to the left of whoever looks along +z, y up from its floor, z ahead; `y.turned([x, y, z], turn)` is another such place on it. All of this turns along:

| | |
|---|---|
| shapes | `block(mat, at, size, { turn, tip, air })` `drum` `ring` `prism` `shape`: solid unless `air`, and grass keeps out |
| to climb | `ivy ladder pole rope bar bars rail` as those of `g`, places as `[x, y, z]` |
| to see | `lit` windows, `lamp` (both from dusk on), `flag`, `paint` words in chalk, `plant`, `model` |
| the rest | `door`, `hint` for the camera, `notes` in the air, `over(way, build)`: thins out before the eye; a house, for whoever is inside |

- **Surfaces**: `MAT` in `mason.ts`. What has one `base` is one draw call for the whole site, however much of it stands there. Blue is run on, yellow takes hands, red pushes back: so nobody needs a sign.
- **One site** for all that stands together, and one `done()`: without it nothing is drawn, and an error says so.
- **Height**: the floor of a site is the ground at its middle, so the land has to be level: `flat` in `g.world`, or `world.flatten(at, r)`.
- **Sizes**: `sizes.ts` holds the heights that a body of 1.78 m with a leap of 1.5 m can do.

## What it tells your game
`g.on('great', (bell, who) => …)` the great bell; `g.on('bell', (place, who) => …)` a small one; `g.on('leap', (metres, who) => …)` a leap over chalk lines.

## Presses in words
`keys.ts` plays a line of words by the player's own buttons, for tests, title clips, a bot that shows the way; `lap.ts` writes a run as places instead of times.
```ts
import { drive, keys } from './keys'

await drive(g, keys('run 0.6, jump 0.3, until rope, run 0.5, jump 0.3, until land'))
```
