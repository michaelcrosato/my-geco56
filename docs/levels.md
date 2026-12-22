# Levels: rooms, dungeons, houses, cities, courses
> `g.level(map, { style })` builds a furnished, lit place from letters; `g.dungeon()`, `g.city()`, `g.village()`, `g.arena()` draw the map for you.

```ts
const l = g.level(`
  ###=####=###
  #..L.#.....#
  #....+..E..#
  #S...#..~~.#
  ###+##..~~G#
  #.........##
  ###########`, {
  style: 'castle',                                  // write the style in quotes: the build packs what it finds there
  legend: { S: (at) => hero.pos.copy(at), E: { model: 'orc', hp: 30, tag: 'enemy' }, G: { door: 'gold' } },
  rooms: { L: 'library' },                          // what a room is for; the rest is chosen to suit the style
})
```
**Letters**: `#` wall, `.` floor, `+` door, `:` archway, `=` window, `~` water (or `liquid: 'lava' | 'acid' | 'slime' | 'pit'`), `^ v < >` stairs up that way, `o` pillar, `%` hidden door, `_` second floor (carpet, grass), space nothing. Any other letter needs a legend entry: a function `(at, cell) =>`, a model name, `{ model, …options }`, `{ door: 'key name' }` or `'mark'`. Storeys: an array of maps, lowest first; stairs need floor above where they end. Walls are added round open floor, so a sketch is enough. Rooms two to five cells wide look best; `#` is one cell thick.

| style | cell, height | rooms for `rooms: {}` |
|---|---|---|
| dungeon | 3, 4.2 | store guard library prison ritual smithy sleep treasure hall ruin |
| castle | 3, 5.6 | throne feasthall library royal guard store hall |
| crypt · temple | 3, 3.5 · 6.4 | tomb ossuary chapel ritual ruin · shrine statues treasure urns |
| cave · mine | 3, 5 · 3.7 | cavern den camp · dig minestore camp |
| sewer | 3, 3.8 | pump drains den store |
| tavern | 2.5, 3.3 | taproom kitchen sleep cellar |
| house | 1.6, 2.7 | living kitchen bedroom bathroom study dining |
| office · school | 1.8 · 2, 3 | desks meeting boss servers lounge archive · classroom library science staff canteen |
| hospital | 1.8, 3 | ward surgery reception medstore waiting |
| warehouse | 3, 7 | racks loading workshop |
| scifi · station · spaceship | 4 · 4 · 3, 5 · 5 · 3.2 | bridge cargo crew core armory medbay servers mess biolab |
| lab | 3, 3.2 | biolab servers medbay meeting |
| toy | 4, 4 | toytavern toystore toylibrary toysleep toyarms toytreasure toycrypt |
| village · city | 2.5 · 3 | under the sky: `##` blocks become whole houses, rooms behind a door get roofs and furniture, `_` is grass |
| blocks · platformer | 2 · 4 | under the sky, made of cubes or floating platforms; space is air |

**Options**: `dress: 0..2` furniture, `light`, `lamps: '#f88'`, `night: true` (moonlight in the windows), `wall`, `floor`, `roof` (materials), `door: 'scifi'`, `ceiling: false` (open to the sky), `cell`, `tall`, `at`, `seed`.

**What you get**: `l.at(col, row, floor)`, `l.find('E')` → places, `l.rooms` (`theme center min max next cells`), `l.roomAt(p)`, `l.random({ room, from, away })` free place, `l.free(p, r)`, `l.doors`, `l.open(door | place | 'gold')`, `l.unlock('gold')`, `l.lamps` (each `power color on`), `l.power` (`g.tween(l, { power: 0.1 }, 2)` dims all), `l.size`, `l.remove()`.

Light, soft shadows and reflections are done: do not add lamps for general light. Any number of level lamps shine at once; `g.light` is for what moves. Seen from above, ceilings vanish by themselves.

**Doors** open for whoever comes near. `g.door({ at, look: 'bars', lock: 'red', auto: false })` anywhere; `door.on('open', …)`, `.open() .close() .lock() .unlock()`. People up to 2.5 m tall fit through doors of old, sci-fi and toy styles, up to 2.1 m elsewhere.

**Generated**
```ts
const d = g.dungeon({ style: 'crypt', rooms: 10, keys: 2, secrets: 1, seed: 7,
  enemy: (at, depth) => spawn(at, 20 + depth * 40), treasure: (at, value) => chest(at, value), exit: (at) => boss(at) })
// d.start d.end d.order (rooms) d.keys d.treasures d.spots d.map — keys lie before their locks and work by themselves
g.city({ blocks: [4, 3], cars: 10, parks: 0.2, shops: 2 })            // .streets .parks .traffic
g.village({ houses: 12, at: [40, -20] })                              // on any ground; .houses .doors .spots
g.building({ style: 'village', size: [14, 10], floors: 2, enterable: true, at: [0, 30] })   // or a closed one: { model: 'tavern' }
const a = g.arena({ shape: 'round', r: 16, style: 'temple', gates: 3, cover: 5 })            // a.gates[0].open(), a.random()
```

**Courses**: `g.island({ at, r, style })`, `g.platform({ at, move: [[…], […]], seconds, size, style, spin, falls, waits })` carries people, `g.spring({ at, height })`, `g.bridge(a, b, { style: 'rope' })`, `g.stairs({ from, to })`, `g.fence(points, 'picket')`, `g.hazard('spikes' | 'saw' | 'crusher' | 'blade' | 'roller' | 'fire' | 'laser', { at, on, off, phase, move })` hurts whoever touches it.

**A crawl**
```ts
import { game } from 'geco'
game({ title: 'Keep', look: 'cinematic', controls: ['attack', 'block', 'roll'], play(g) {
  const d = g.dungeon({ style: 'dungeon', rooms: 8, treasure: (at) => { g.pickup({ shape: 'gem', pos: at, get: () => g.state.gems++ }) },
    enemy: (at) => { const e = g.character('goblin', { pos: at, hp: 20, tag: 'enemy' }); e.update = () => { if (d.roomAt(e.pos) === d.roomAt(hero.pos)) e.move(e.dirTo(hero)) } } })
  const hero = g.character('knight_m', { pos: d.start, control: true, hp: 100, fight: true }); g.state.gems = 0
} })
```
**A climb**
```ts
import { game } from 'geco'
game({ title: 'Climb', look: 'candy', controls: ['jump'], play(g) {
  g.sky({ time: 15 }); g.island({ at: [0, 0, 0], r: 6 })
  for (let i = 0; i < 12; i++) { const p: [number, number, number] = [Math.sin(i) * 3, 1 + i * 1.1, 8 + i * 4]; g.platform({ at: p, move: i % 3 ? undefined : [[p[0] + 4, p[1], p[2]]] }); if (i % 4 === 3) g.hazard('saw', { at: p, move: [[p[0] + 1, p[1], p[2]]] }) }
  g.character('toy_knight', { pos: [0, 0, 0], control: true, hp: 4 })
} })
```
Examples: `examples/levels`, `examples/dungeon`, `examples/course`.
