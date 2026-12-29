# Levels: rooms, dungeons, houses, cities, courses
> `g.level(map, { style })` builds a furnished place from letters; `g.dungeon`, `g.city`, `g.village`, `g.arena` draw it for you.

```ts
const l = g.level(`
  ###=####=###
  #..L.#...~~#
  #....+.E.~~#
  #S...#.....#
  ###+###G####
  #..........#
  ############`, {
  style: 'castle', // in quotes: the build packs it
  legend: { S: (at) => hero.pos.copy(at), E: { model: 'orc', hp: 30, tag: 'enemy' }, G: { door: 'gold' } },
  rooms: { L: 'library' },
})
```
**Letters**: `#` wall, `.` floor, `+` door, `:` arch, `=` window, `~` water, `^ v < >` stairs up that way, 2 or 3 of them, `o` pillar, `*` lamp, `%` hidden door, `_` second floor (carpet, grass), `,` pavement, space nothing. Others need a legend entry: `(at, cell) =>`, a model name, `{ model, …options }`, `{ door: 'key name' }`, `'mark'`. Storeys: maps, lowest first. Best: rooms of 2 to 5 cells.

| style, metres a cell | rooms |
|---|---|
| dungeon, castle 3 | store guard library prison ritual smithy sleep treasure hall ruin · throne feasthall royal |
| crypt, temple 3 | tomb ossuary chapel ritual ruin · shrine statues treasure urns |
| cave, mine 3 | cavern den camp · dig minestore camp |
| sewer, winecellar 3 | pump drains den store · casks bottles tasting press |
| tavern 2.5, warehouse 3 | taproom kitchen sleep cellar · racks loading workshop |
| house 1.6, barn 2.5 | living kitchen bedroom bathroom study dining · haybarn stable hayloft |
| office 1.8, school 2 | desks meeting boss servers lounge archive · classroom library science staff canteen |
| hospital 1.8, lab 3 | ward surgery reception medstore waiting · biolab servers medbay meeting |
| scifi, station 4, spaceship 3 | bridge cargo crew core armory medbay servers mess biolab |
| **asylum** 1.9 | old_ward operating bathhall isolation records dispensary dayroom morgue |
| **bunker** 1.9 | command barracks radio arsenal generators stores infirmary holding |
| **outpost** 1.8 | bunkroom messhut wetlab comms coldshop coldstore genshed leader |
| **plant** 2.2 | boilers controls pumps switchroom washroom foreman valves partstore |
| **manor** 2.1 | drawing banquet master nursery library_old scullery attic music |
| **metro** 3 | tickethall controls switchroom stores washroom foreman pumps |
| toy 4 | toytavern toystore toylibrary toysleep toyarms toytreasure toycrypt |
| village, city, blocks, platformer | open air: `##` are houses, `_` is grass · cubes · platforms |

**Real places** (bold): each room has its own walls, light, furniture and name over the door: `rooms: { A: 'morgue', B: { theme: 'stores', sign: 'COLD 3' } }`. Anywhere modern `greenhouse shaft garage laundry cinema oratory grotto`, outside `snowyard courtyard roofyard`. `wear` 0 (new) to 1 (abandoned), `blood`, `mould`, `light`, for all or for one room. `g.tween(l, { power: 0 }, 1.5)` cuts the power: red lamps come on.

**Under the ground** (metro, winecellar, crypt, sewer; `vault: true`) ceilings are round. In a metro `~` is a track, also through `:`, floor beside it a platform, `sign: 'ALDER STREET'` its name, `legend: { C: 'carriage' }` among five `~` a carriage to walk through. In a sewer's corridors runs water.

**A room at two times** is drawn twice, with what lies behind its doors:
```ts
g.level(map, { style: 'asylum', rooms: { A: { theme: 'old_ward', wear: 0 }, a: { twin: 'A', wear: 1 } } })
if (g.input.pressed('cross')) l.cross(hero) // the same step, years later
chest.pos.copy(l.twin(crate.pos)!)         // left there, found here
```

**What stands there**: `radio = l.thing('radio', { room: 'A' })` or `{ near: hero }`, then `g.use(radio, { label: 'Take', run: () => radio.take() })`. `has: { A: ['real_generator'] }` makes sure of it. `l.things`: `name room pos yaw size top front lamp holds object twin`.

**From outside**, on a `g.world` or `g.plane`, it is a house: docs houses. **From above** ceilings vanish, front walls are cut low (`cut: false`).

**Options**: `dress` 0 to 2, `night`, `wall`, `floor`, `roof`, `lamps: '#f88'`, `door: 'scifi'`, `liquid: 'lava' | 'acid' | 'slime' | 'pit'`, `ceiling: false`, `cell`, `tall`, `at`, `rot` (quarters), `seed`.

`l.at(col, row, floor)`, `l.find('E')`, `l.rooms` (`theme center min max next cells`), `l.roomAt(p)`, `l.random({ room, from, away })`, `l.free(p, r)`, `l.inside(p)`, `l.nearest(p)`, `l.doors`, `l.open(door | place | 'gold')`, `l.unlock('gold')`, `l.lamps` (`power color on`), `l.power`, `l.remove()`.

**Rooms that lock**: `l.hold(room, { enter: () => spawn(), clear: () => reward() })` shuts it once every player is in, until each `enemy` there and all `g.waves` of `enter` are beaten.

**Doors** open by themselves. `g.door({ at, look: 'bars', lock: 'red', auto: false })`: `.open() .close() .lock({ says }) .unlock()`.

**Drawn for you**:
```ts
const d = g.dungeon({ style: 'crypt', rooms: 10, keys: 2, secrets: 1, // d.start .end .order (rooms) .keys .spots .map
  enemy: (at, depth) => spawn(at, 20 + depth * 40), treasure: (at, value) => chest(at, value), exit: (at) => boss(at) })
g.village({ houses: 12, at: [40, -20] }); g.city({ blocks: [4, 3], shops: 2 })
g.building({ size: [14, 10], floors: 2, enterable: true, at: [0, 30] })
const a = g.arena({ shape: 'round', r: 16, gates: 3 }) // a.gates[0].open(), a.random()
```

**Courses**: `g.island({ at, r })`, `g.platform({ at, move: [[…]], seconds })` carries people, `g.spring({ at, height })`, `g.bridge(a, b)`, `g.stairs({ from, to })`, `g.fence(points)`, `g.hazard('saw', { at, on, off, move })`. More: docs arenas.
