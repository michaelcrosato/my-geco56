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
hero.pos.copy(house.entrance)                                    // outside, before its main door
```
**Every style has a face**: house (boards, plaster or brick), tavern (timber, thatch), manor, castle, dungeon, crypt (a chapel), temple (columns all round), asylum, hospital, office, school, lab, warehouse, plant (saw roof, tall chimney), outpost, scifi, station, spaceship, toy. Caves, mines and sewers lie under a hill, a bunker behind earth. `seed` gives each its own: a dozen houses beside each other are a dozen different ones. `wear` ages them.

| `outside` | |
|---|---|
| `walls` | plaster boards planks logs timber brick stone blocks sandstone concrete iron panels hull |
| `roof` | tiles clay slate shingles thatch iron metal copper turf flat battlements |
| `shape` | gables hips half mansard barn vault saw flat |
| `color` `top` `trim` `door` | colours of walls, roof, frames, doors and shutters |
| `porch` | porch hood portico none |
| `chimneys` `dormers` `towers` | how many |
| `shutters` `bars` | true or false |
| `sign` | words over the door |
| `green` | bushes at its walls, a trodden way to its door: 0 to 1 |
| `seed` | another face for the same rooms |

`outside: false`: bare walls, for what nobody sees from outside. `outside: true`: a face also where no ground lies round it, as on a floating island.

**Its plan decides the roof**: wings, courts and storeys of different size get gables, valleys and hips of their own; a higher room rises out of it; a door upstairs opens on to a terrace. Rooms `courtyard snowyard roofyard` lie under the real sky behind a wall.

**It belongs to the world**: `at: [x, z]` levels the ground, moves trees away and leads a path to the nearest trail. Roofs keep off rain and snow, carry snow, throw shadows and can be stood on. They vanish for whoever looks in from above (cameras `iso`, `top`). A chimney smokes while a fire burns in its hearth.

**Windows show what burns behind them**, and throw it on the grass at night:
```ts
const room = house.roomAt(house.find('L')[0])!
for (const l of house.lamps) if (l.room === room.id) l.on = false   // from outside this window is dark now
```
`./geco new my-game --from window`: a house in the woods at dusk, with one lit window more than rooms.

**In a village** (`style: 'village'`, `g.building({ enterable: true })`) every house with rooms gets a face of its own, too. Closed houses for whole streets: `g.village`, `g.city` (docs levels); a town that grows: docs towns.

**Cost**: some fifteen draw calls close by, one from afar.
