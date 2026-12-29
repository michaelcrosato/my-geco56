# Under the ground: metros, sewers, crypts, cellars, and rooms at two times
> `style: 'metro' | 'sewer' | 'crypt' | 'winecellar' | 'mine'` builds them, `under: house` puts one below a house, `level.cross(hero)` leads into another year.

```ts
import { game } from 'geco'
game({ title: 'Elm Row', look: 'horror', controls: { interact: true, light: true, flare: true, blink: { label: 'Blink', key: 'Q', pad: 'y' } }, play(g) {
  const l = g.level(`
    ################
    #..........#...#
    #S...P.....+.T.#
    #..........#...#
    #~~~~~~~~~~:~~~#
    ##############~#
    #~~~~~C~~~~~~~~#
    ################
    #..........#...#
    #....p.....+.F.#
    #..........#...#
    #~~~~~~~~~~#####
    ############`, { style: 'metro', legend: { S: 'mark', F: 'mark', C: 'carriage' }, rooms: {
      P: { theme: 'platform', sign: 'ELM ROW', wear: 1 }, T: 'tickethall', p: { twin: 'P', wear: 0 } } })   // the same platform in its good years
  const hero = g.character('real_casual_f', { pos: l.find('S')[0], rot: Math.PI / 2, control: true, camera: 'first' }); hero.torch({ battery: 240 })
  const flares = g.supply('flare', { count: 2 }); flares.drop(l.find('F')[0]); g.hud.goal('Find what is left of *1961*', { at: l.find('F')[0] })
  g.update(() => { if (g.input.pressed('blink')) l.cross(hero, { look: 'dark' }) })
} })
```
A whole one, with a gate, a key of another year and a creature: `./geco new x --from bend`.

## What the map means there
| | |
|---|---|
| metro | `~` is a track, 0.9 m deep, also through `:` and round bends; one cell wide with walls beside it a tunnel, with floor beside it a platform: `rooms: { P: { theme: 'platform', sign: 'ELM ROW' } }`; `C: 'carriage'` one to walk through: five in a row, six at a platform, its letter counts |
| | A train stands at every platform with room for it, unless the map has a `carriage` of its own, or `train: false` in its room |
| sewer | A passage **one cell wide** has a channel in its middle, with kerbs. Wider ones stay dry: draw `~`. It carries off what floats, nobody who stands |
| crypt, winecellar | Vaults on ribs and pillars; `vault: true` gives them to any style with plain walls, `false` takes them away |
| mine | Rock, props, rails |

A locked door across a track is a grille. All of them have an outside too: docs houses.

## Below a house
```ts
const inn = g.level(INN, { style: 'tavern', at: [20, 0], legend: { H: 'hatch' } })
const cellar = g.level(CELLAR, { style: 'winecellar', under: inn, legend: { L: 'ladder' } })
hero.on('climb', (way) => { if (way === 'down') g.music.mood(0.2) })
```
A land has no holes, so the cellar is built deep below, without `at`, and whoever climbs is there after a moment of dark. The first hatch leads to the first ladder, the second to the second. Foes, friends and `goTo` know the way; a goal down there shows the hatch. `cellar.entrance` is before the ladder. Two maps in one `g.level([LOW, HIGH])` are storeys: they go up from the land.

## A room at two times
Draw it twice, anywhere on the map, and say so: `a: { twin: 'A', wear: 1 }`. It gets the same things in the same places, as the years have left them, and so does all that lies behind its doors, if that is drawn alike. Floor, pillars and water must be the same; doors, windows and your letters may differ. A letter in the second copy needs a meaning too, or leave it out.
```ts
g.level(map, { style: 'asylum', rooms: { A: { theme: 'old_ward', wear: 0 }, a: { twin: 'A', wear: 1 } } })
if (g.input.pressed('cross')) l.cross(hero) // the same step, years later; nothing where a room is there once
chest.pos.copy(l.twin(crate.pos)!)          // left there, found here
```
- `wear` under 0.2 is new: clean walls, made beds, warm lamps. 1 is given up. More than two times: `l.cross(hero, { to: 'b' })`.
- `look: 'flash' | 'dark' | 'none'`, `sfx`. Two players can be in two times at once.
- A goal at the other time shows its place with an hourglass, on the paper map as well. Tests and computer players cross by what crossed before.

## Dark
`l.power = 0` leaves red lamps. The torch shines where one looks; from above and from the side it lies on the ground ahead. A flare lights ten metres round it for 25 s (docs supplies). `light: 'seek'` goes to the brightest thing it sees, and that is your torch until you switch it off; `'flee'` keeps out of the light of both. `g.lit(hero)` tells how bright it is.

## Pitfalls
- `l.at(col, row)` is the middle of a cell, `room.center` may be on top of a table: `l.nearest(room.center)`.
- Ways of 40 m are long in the dark: three bends, one lamp that still burns, a room every 20 m.
- From above vaults and ceilings are gone: what hangs from them as well.
