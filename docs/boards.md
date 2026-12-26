# Boards
> `g.board({ biome, paths, plots })` is a finished land seen from above, with people at work, beasts, birds, smoke and water. `g.grid({ cols, rows })` lays squares or hexagons on it, or on anything else.

## g.board
```ts
const b = g.board({ biome: 'autumn', size: [26, 16], paths: [[[-14, -4], [-3, 0], [3, 1], [14, 2]]], water: [[[-14, 7], [0, 5], [14, 7]], { at: [8, -5], r: 1.8 }], plots: 8 })
foe.follow(b.route, { speed: 2 }); b.plots[0].pos                      // roads are routes, plots are entities with the tag 'plot'
```
- **biome** brings its own hours, light, ground, plants, landmarks and things on the table: `meadow` a whole day · `autumn` golden, falling leaves · `cherry` morning, pagoda · `snow` a winter night, lamps, ice floes · `desert` long shadows, pyramid, caravan · `jungle` temple · `swamp` dusk, fireflies, witch's hut · `volcano` glowing cracks, ash · `graveyard` moonlight, crypt. Give levels biomes that differ.
- **style** `toy` chunky and bright · `painted` · `real` muted. The look of the game decides: diorama, candy, clay, toon → toy; storybook, dream → painted; natural, cinematic, dusty → real.
- **edge** what lies around: `table` (a slab on a plinth, lamplit wood, streams fall over the rim) · `sea` with boats · `land` that goes on · `clouds`.
- **name** on the brass plate of a table: by itself the level's label; `false` for none.
- **sights** stand where there is room: `['village', 'farm', 'mill', 'woodcutters', 'mine', 'camp', 'market', 'shrine', 'graves', 'harbour', 'castle', 'stones', 'pumpkins', 'pagoda', 'fir', 'igloo', 'pyramid', 'caravan', 'bones', 'temple', 'hut', 'volcano', 'skull', 'crypt']`. `[]` for none.
- `life: 0…2` people, beasts, birds; `plants: 0…2` trees, flowers and small things; `day: 14` minutes through the hours of the biome, `false` stands still, `b.hour(0…1)` sets them (a siege does, wave by wave).
- Beside the roads the ground is calm and little grows; towards the edge it gets rich. Roads are clearly lighter or darker than their land, in every biome and at every hour. So foes and road are the clearest thing on it.
- Roads, plots and water stay free. Keep more free with `free: [[x, z, radius]]`, for a grid or your own buildings.
- The **camera** shows all roads and plots as near as they fit on every screen, clear of the display, and sharp (upright phones see them turned); players zoom with wheel or two fingers, and drag. The **sky** comes along. `camera: false`, `sky: false` leave them to you.
- Ask it: `b.height(x, z)`, `b.toRoad(x, z)`, `b.toWater`, `b.toEdge` (metres, below 0 is on, in, outside), `b.room(x, z)`.
- The people cheer on `g.emit('wave_clear')` and hurry on `g.emit('wave')`.

About 24 by 16 metres suits things 1 to 2.5 m tall. Coordinates: `[0, 0]` is the middle, +Z the far side, +X on the left.

## g.grid
```ts
const q = g.grid({ cols: 8, rows: 8, cell: 1.2, pick: async (cell) => {
  if (cell.piece?.is('mine')) { chosen = cell.piece; q.mark('reach', q.reach(cell, 3).keys(), '#58b7ff') }
  else if (chosen && q.reach(q.of(chosen)!, 3).has(cell)) { q.mark('reach', []); await q.move(chosen, q.path(q.of(chosen)!, cell)!, { hop: 0.3 }) }
} })
let chosen: any
const knight = g.prop('chess_knight_white', { body: 'none', tag: 'mine' }); q.put(knight, q.at(2, 0))
```
- A **cell** has `c, r, pos, piece, data` (yours). `q.at(c, r)`, `q.under(place)`, `q.of(entity)`, `q.cells`.
- **Moving**: `put` at once, `await move(piece, cell | cells, { seconds, hop })`, `lift` off the board.
- **Finding**: `beside(cell, diagonals)`, `dist(a, b)`, `reach(from, steps, can, cost)` → Map of cell to steps, `path(from, to, can, cost)`, `runs(same, 3)` for match-three.
- **Showing**: `mark(name, cells, colour)`, `mark(name, [])` clears. `tiles` colours soft plates in all cells, `lines` the lines.
- **Dragging**: `drop: (piece, from, to) => legal(…)`; return false and it goes back.
- `hex: true` for hexagons; `can: (cell) => …` limits what can be highlighted. `pick(cell, player)` says who.
- Building on it: `g.builder({ on: q, kinds })` (docs strategy).
- On its own: `g.camera.follow([0, 0], { mode: 'top', distance: 14, pitch: 1 })`, `g.sky({ indoor: true })`.

A town on a board:
```ts
import { game } from 'geco'
game({ title: 'Millbrook', look: 'storybook', controls: { pointer: true, confirm: true, cancel: true }, play(g) {
  g.state.coins = 120
  g.board({ edge: 'land', size: [22, 15], free: [[-3, 0, 4.6], [3, 0, 4.6]] })
  const grid = g.grid({ cols: 7, rows: 4, cell: 1.7 })
  const hut = g.model((m) => { m.paint('#f6ead0'); m.box(1.1, 0.8, 1).at(0, 0.4); m.paint('#d2553a'); m.cone(0.95, 0.7, 4).turn(0, 0.785).at(0, 1.15) })
  g.builder({ on: grid, purse: 'coins', kinds: { hut: { label: 'Hut', text: 'Brings coins.', model: hut, cost: 40, earns: [6, 4], stages: [{ cost: 70, earns: [15, 4] }] }, guard: { like: 'archer' } } })
} })
```

## Pitfalls
- Call `g.board` before `g.scatter`, and not together with `g.world`.
- Use `controls: { pointer: true, confirm: true, cancel: true }`. Stick and arrows move the highlight.
