# Landscapes, plants and water
> `const world = g.world({ biome: 'forest' })` is a finished landscape in one line, with sky, landmarks and birdsong; `g.scatter`, `g.grass` and `g.water` add plants and water anywhere.

200 × 200 m, level and open around `[0, 0]`; nobody can walk out of it.

## Biomes
- green: `meadow` (flowers, lake, peaks), `forest` (old trees, river, waterfall), `pinewood` (steep, misty), `autumn`, `jungle`, `cherry` (blossom, torii), `farmland` (wheat, barn)
- dry: `desert` (dunes, mesas), `canyon` (red terraces), `savanna` (tall grass, acacias), `wasteland` (toxic pools)
- water: `beach` (sea along +Z), `island` (sea all around), `swamp` (pools, willows)
- cold: `snow` (frozen lake to walk on), `tundra` (heather, lakes)
- strange: `volcano` (lava river), `alien`, `mushroom` (giant, glowing), `crystal` (night), `graveyard` (night, fog), `moon` (space sky)

Change what you need: `{ size: 120, seed: 'b', hills: 0.4, trees: 0.5, grass: 0.6, time: 'sunset', weather: 'snow', water: false, edge: 'cliffs' }`. Any biome takes any weather: `'snow'` settles on ground, trees and far hills. `style: 'toy'` makes everything round and plain, for `toy_` and `low_` models; `materials: { path: 'cobblestone' }` takes ground from the library. `landmarks: ['arch', 'ruin']` picks what stands at the ends of the trails: `giant_tree giant_autumn giant_cherry ruin temple arch stone_circle cairn waterfall camp hut farm hay graves torii oasis kopje spires crystal_heart ice_crystals shroom_ring tree_circle baobab_lone cabin_rocks`.

## Realistic
```ts
const w = g.world({ biome: 'pinewood', style: 'real' })
w.road([[0, -60], [3, 0], [0, 80]], { fence: true })   // puddles, poles, wires
w.place('cabin', [14, 26], { rot: -1.4 })   // to enter; also 'camp', 'pier' (at the shore)
```
For `real_` people and things, all scanned: `forest pinewood autumn snow tundra swamp farmland beach desert canyon graveyard`. Name them in quotes. For `g.scatter`: `real_oak_1` to `_3`, also `beech birch pine fir fir_snow tree_dead hazel`. At night: `hero.torch()`.

## Placing things
`[x, z]` always means "on the ground". Ask for places instead of guessing numbers:
```ts
const [camp, ...caches] = world.spots(6, { from: 25, apart: 30, room: 3 })   // walkable, dry, free
const jetty = world.spots(1, { shore: true })[0]
world.random({ near: hero, r: 12 })
world.landmarks                                      // [{ name: 'waterfall', x, z, r }]
world.flatten([30, 20], 9)                           // level and bare, returns the height
world.path([[0, 0], [15, 12], [30, 20]], { width: 3 })
world.clear([10, 5], 4)                              // no plants here
```
Sites and roads you know belong in `g.world({ flat: [{ at: [30, 20], r: 9 }], paths: [[[0, 0], [30, 20]]] })`; trees then grow around them. 

Questions: `g.groundAt(x, z)`, `world.normal`, `world.slope` (rise per metre; people walk up to about 1), `world.surface(x, z)` → `'grass' 'path' 'rock' 'sand' 'water' …`, `world.inside(x, z)`.

Crowns before the player fade, and for an `'iso'`, `'top'` or `'side'` camera the wood opens by itself; for a camera you move yourself call `world.open(yaw, pitch)`.

## More plants
`g.scatter(names, { count, r, from, area, avoid, scale, on, tag, hp })` takes library models and these grown plants:
- trees `oak oak_big maple birch poplar apple oak_gold maple_red birch_gold cherry_tree willow acacia baobab jungle_tree palm tree_dead tree_black tree_teal tree_violet pine pine_tall pine_small pine_snow cypress bamboo`
- low `bush bush_flower bush_dry hedge fern fern_big banana monstera agave heather reeds lily saguaro barrel_cactus shroom_red shroom_glow giant_shroom bulbs coil pod`
- stone and wood `rock rock_big rock_tall rock_flat slab cliff spire stones crystal crystal_giant log stump`

They are scenery. With `tag` each becomes an entity, to chop: `g.scatter('oak', { count: 20, tag: 'tree', hp: 30 })`.
`g.grass({ at, r, kind: 'grass' | 'wheat' | 'daisy' | 'flower' | 'tulip' | 'lavender' | 'bell' | 'reed' | 'clover' })` grows a patch on any floor.

## Water
```ts
g.water({ area: { at: [10, 25], r: 7 } })                    // a pool digs its own bed, with shore, stones, reeds
g.water({ path: [[-30, 10], [0, 14], [30, 8]], width: 4 })   // a stream runs downhill in a bed of its own
g.water({ path: [[0, 14, -20], [0, 13, 0], [1, 2, 2]] })     // your own heights; steep parts are waterfalls
g.water({ level: 0, kind: 'ocean', waves: 0.8 })             // floods all land below that height
```
Leave out a pool's `level`: it fits the land. Make water before what stands beside it. `depth` and `plants: false` change the bed; `dig: false` with a `level` fills a basin you built.

Kinds: `lake river ocean swamp toxic slime lava ice`; ice carries people, lava lights its banks. `color`, `deep` and `clear` (metres you can see) change it. `g.water.height(x, z)` is the surface with its waves (`-Infinity` where dry), `g.water.depth(x, z)` how deep it is. Dynamic bodies float, unless tagged `'sinks'`. Falling in is an event, which is also how lava burns:
```ts
g.on('splash', 'player', (hero, { kind, speed }) => { if (kind === 'lava') hero.hurt(1000) })
```

## Example: a camp by the forest path
```ts
import { game } from 'geco'
game({ title: 'Camp', look: 'storybook', controls: ['jump', 'interact'], play(g) {
  const w = g.world({ biome: 'pinewood', time: 'golden', flat: [{ at: [18, 26], r: 8 }], paths: [[[0, 0], [8, 14], [18, 22]]] })
  g.scatter(['log', 'rock'], { count: 8, from: [18, 26], r: 8, avoid: [[18, 26, 4]] })
  for (const p of w.spots(12, { from: 20, apart: 14 })) g.pickup({ shape: 'coin', pos: p })
  g.character('ranger_f', { control: true, pos: [0, 0] })
} })
```
Your own land: `height: (x, z, natural) => natural + …`.

## Pitfalls
- One `g.world` per scene. It calls `g.sky` itself; pass `time` and `weather`, or `sky: false`.
- `g.hud.minimap` draws the map by itself; for your own there is `g.worldMap` (`image, x, z, w, h`). The picture appears on `image` a moment after you first ask, so draw it anew every frame.
