# Houses: a level seen from outside
> A `g.level` that stands on a `g.world` or a `g.plane` is a whole house by itself: walls, a roof, windows through which one sees the lit rooms, a door with a lamp that is found from fifty metres. Nothing to write; `outside: { … }` changes it.

```ts
g.world({ biome: 'pinewood', time: 'dusk' })                     // the land first, then the house
const house = g.level(`
  ##=##==##
  #..#....#
  =.B+.L..=
  #..#....#
  ####+#=##`, { style: 'house', at: [0, -20], outside: { walls: 'logs', roof: 'shingles', door: '#a8452f', sign: 'Gate House' } })
const { entrance } = house                                       // outside, before its main door; its yaw looks at the door. B and L are only places: house.find('L')
g.character('ranger_f', { pos: entrance, rot: entrance.yaw, control: true })
```
**Every style has a face**: house (boards, plaster or brick), barn, tavern (timber, thatch), manor, castle, dungeon, crypt (a chapel), temple (columns all round), asylum, hospital, office, school, lab, warehouse, plant (saw roof, tall chimney), outpost, scifi, station, spaceship, toy. Caves, mines, sewers, metros and wine cellars lie under a hill, a bunker behind earth. `seed` gives each its own: a dozen houses beside each other are a dozen different ones. `wear` ages them.

| `outside` | |
|---|---|
| `walls` | plaster boards planks logs timber brick stone blocks sandstone concrete iron panels hull |
| `roof` | tiles clay slate shingles thatch iron metal copper turf flat battlements |
| `shape` | gables hips half mansard barn vault saw flat |
| `color` `top` `trim` `door` | colours of walls, roof, frames, doors and shutters |
| `porch` | porch hood portico none |
| `chimneys` `dormers` `towers` | how many |
| `shutters` `bars` | true or false |
| `sign` | words over the door, lit at night |
| `green` | bushes at its walls: 0 to 1 |
| `seed` | another face for the same rooms |

`outside: false`: bare walls, for what nobody sees from outside. `outside: true`: a face also where no ground lies round it, as on a floating island.

**Its plan decides the roof**: wings, courts and storeys of different size get gables, valleys and hips of their own; a higher room rises out of it; a door upstairs opens on to a terrace. Rooms `courtyard snowyard roofyard` lie under the real sky behind a wall.

**The main door** has the porch, the lamp and the sign: of those at the bottom of the map the one that opens into the most rooms. `rot: Math.PI / 2` turns the whole house by a quarter, that door then looks along +X; `house.at(col, row)` still counts on the map as you drew it.

**Stairs** go up the way the letter points: two or three `^` in a row (a warning says how many), floor at their upper end on the next map. On the top storey they lead out through a door on to the roof, if that is `flat` or has `battlements`.

**It belongs to the world**: `at: [x, z]` makes level and bare ground; trails go round it to its door. Houses near each other share a height or get a step between them. Roofs keep off rain and snow, carry snow, throw shadows and can be stood on: `house.inside(hero)` is true under them, not on them. For whoever looks in from above (cameras `iso`, `top`) roof and ceilings open while he is inside, in split screen for his view alone. Windows are closed: people and cameras stay in, looks and shots go through. A chimney smokes while a fire burns in its hearth. `house.remove()` takes all of it away.

**Windows show what burns behind them**, and throw it on the grass at night:
```ts
const room = house.roomAt(house.find('L')[0])!
for (const l of house.lamps) if (l.room === room.id) l.on = false   // from outside this window is dark now
```
Lamps over its doors have `room` -1 and burn in the dark. `./geco new my-game --from window`: a house in the woods at dusk, with one lit window more than rooms.

**A farm**: `style: 'barn'` with rooms `haybarn stable hayloft`: posts and beams, hay in bales and heaps, stalls along the walls, on both sides from 3 cells across. A castle or a tavern can have a `stable`, too.
```ts
for (const m of barn.things.filter((t) => t.name === 'manger')) g.creature('horse', { pos: m.front, rot: m.yaw + Math.PI })   // one in every stall
```

**In a village or a city** (`style: 'village'`, `g.building({ enterable: true, rot })`) every house with rooms gets a face of its own, too. Closed houses for whole streets: `g.village`, `g.city` (docs levels); a town that grows: docs towns.

**Cost**: its outside takes some twenty-five draw calls close by, shadows included, and about five from afar; its rooms cost what a level costs while one sees into them. To build one takes about 0.1 s: do it in `play(g)` or while something else holds the eye.
