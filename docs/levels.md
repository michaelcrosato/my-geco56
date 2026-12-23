# Levels: rooms, dungeons, houses, cities, courses
> `g.level(map, { style })` builds a furnished, lit place from letters; `g.dungeon`, `g.city`, `g.village`, `g.arena` draw the map for you.

```ts
const l = g.level(`
  ###=####=###
  #..L.#...~~#
  #....+.E.~~#
  #S...#.....#
  ###+###G####
  #..........#
  ############`, {
  style: 'castle',                                 // in quotes, so that the build packs it
  legend: { S: (at) => hero.pos.copy(at), E: { model: 'orc', hp: 30, tag: 'enemy' }, G: { door: 'gold' } },
  rooms: { L: 'library' },                         // what a room is for
})
```
**Letters**: `#` wall, `.` floor, `+` door, `:` archway, `=` window, `~` water, `^ v < >` stairs up that way (out, on the top storey), `o` pillar, `*` lamp, `%` hidden door, `_` second floor (carpet, grass), space nothing. Other letters need a legend entry: a function `(at, cell) =>`, a model name, `{ model, …options }`, `{ door: 'key name' }` or `'mark'`. Storeys: an array of maps, lowest first. Rooms two to five cells wide look best.

| style | cell, height | rooms |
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
| **asylum** | 2.2, 3.2 | old_ward operating bathhall isolation records dispensary dayroom morgue |
| **bunker** | 2.4, 2.9 | command barracks radio arsenal generators stores infirmary holding |
| **outpost** (snow outside) | 2.2, 2.7 | bunkroom messhut wetlab comms coldshop coldstore genshed leader |
| **plant** | 2.6, 4 | boilers controls pumps switchroom washroom foreman valves partstore |
| **manor** | 2.4, 3.5 | drawing banquet master nursery library_old scullery attic music |
| toy | 4, 4 | toytavern toystore toylibrary toysleep toyarms toytreasure toycrypt |
| village · city | 2.5 · 3 | open air: `##` blocks become houses, `_` is grass |
| blocks · platformer | 2 · 4 | open air: cubes, or platforms over nothing |

**Real and frightening**: the five bold styles. Rooms you do not name differ by themselves. `wear` 0 (new) to 1 (abandoned) works in every style: stains, flaking paint, rust, rubble, lamps that fail; `blood` and `mould` 0 to 1 only if you ask. Every room gets lamps for its size; only isolation, holding, switchroom, genshed, coldstore and attic stay dim. Power cut: `g.tween(l, { power: 0 }, 1.5)`: lamps stutter out, red ones come on, shapes stay visible. Example: page `looks`.

**Options**: `dress` 0 to 2 (furniture), `light`, `lamps: '#f88'`, `night`, `wall`, `floor`, `roof` (materials), `door: 'scifi'`, `liquid: 'lava' | 'acid' | 'slime' | 'pit'` (lava and acid burn), `ceiling: false`, `cell`, `tall`, `at`, `seed`.

**You get** `l.at(col, row, floor)`, `l.find('E')` (places), `l.rooms` (`theme center min max next cells`), `l.roomAt(p)`, `l.random({ room, from, away })`, `l.free(p, r)`, `l.inside(p)`, `l.nearest(p)`, `l.doors`, `l.open(door | place | 'gold')`, `l.unlock('gold')`, `l.lamps` (`power color on`), `l.power` (all: `g.tween(l, { power: 0.1 }, 2)`), `l.size`, `l.remove()`.

**From above** (`'top'`, `'iso'`) ceilings vanish, walls before the floor are cut low, other rooms are quieter (`cut: false`: not).

**Rooms that lock**: `l.hold(room, { enter: () => spawn(), clear: () => reward() })` shuts all ways once every player is inside, until no `enemy` is left there and the `g.waves` that `enter` began are over.

**Doors** open for whoever comes near. `g.door({ at, look: 'bars', lock: 'red', auto: false })` stands anywhere: `.open() .close() .lock() .unlock()`, `on('open')`.

**Drawn for you** (`at: [x, z]` levels a `g.world`):
```ts
const d = g.dungeon({ style: 'crypt', rooms: 10, keys: 2, secrets: 1, seed: 7,
  enemy: (at, depth) => spawn(at, 20 + depth * 40), treasure: (at, value) => chest(at, value), exit: (at) => boss(at) })
// d.start d.end d.order (rooms) d.keys d.spots d.map; keys work by themselves
g.city({ blocks: [4, 3], cars: 10, parks: 0.2, shops: 2 })         // .streets .parks .traffic
g.village({ houses: 12, at: [40, -20] })                           // .houses .doors .spots
g.building({ style: 'village', size: [14, 10], floors: 2, enterable: true, at: [0, 30] })   // or closed: { model: 'tavern' }
const a = g.arena({ shape: 'round', r: 16, style: 'temple', gates: 3, cover: 5 })           // a.gates[0].open(), a.random()
```

**Courses**: `g.island({ at, r, style })`, `g.platform({ at, move: [[…]], seconds, size, style, spin, falls, waits, through, belt })` carries people, ladders, ropes: docs heroes, `g.spring({ at, height })`, `g.bridge(a, b, { style: 'rope' })`, `g.stairs({ from, to })`, `g.fence(points, 'picket')`, `g.hazard('spikes' | 'saw' | 'crusher' | 'blade' | 'roller' | 'fire' | 'laser', { at, on, off, phase, move })`.
