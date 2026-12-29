# Shapes, props and materials
> Boxes, balls, ramps and library models with one line each; colours and 160 surfaces by name.

```ts
g.box({ pos: [0, 1, 0], size: [4, 2, 1], mat: 'brick_red' })            // centred on pos
g.ball({ pos: [3, 5, 0], r: 0.5, mat: 'gold', body: 'dynamic' })         // falls and rolls
g.prop('barrel', { pos: [2, 4], rot: 0.6 })                              // library model standing on the ground
```
- **pos**: `[x, y, z]` is exact. `[x, z]` rests it on whatever ground is there. Shapes are centred on pos; props, characters and your own models stand on it. Without pos, characters, creatures, vehicles and props rest on the ground at the origin; shapes and your own models sit at 0, 0, 0.
- **Shapes**: `g.box g.ball g.cylinder g.cone g.capsule g.ramp g.ring g.plane`, and `g.mesh(geometry, o)` for any three.js geometry. Edges are bevelled a little (`round`).
- **Repeats are cheap.** Copies of the same thing are drawn together: hundreds of props cost a few draw calls. For scenery use `g.scatter` (docs: world).
- **They are solid** by default and never move. `body: 'dynamic'` falls and is pushed; `'kinematic'` is moved by your code and carries people; `'sensor'` only reports touches; `'none'` is air. More: docs physics.
- **Move them** by writing `e.pos`, `e.yaw`, `e.scale`, or with `g.tween(e.pos, { y: 3 }, 0.6)`.
- **Movable parts** of some models (chests, doors, wheels, turrets): `chest.part('lid').rotation.x = -1.2`. `./geco find chest` lists them.

## Materials (`mat`)
A colour (`'#d9694a'`, `'tomato'`), a library surface (`'planks_oak'`; `./geco find --kind material wood`), or options:
```ts
g.box({ mat: { base: 'metal_painted', color: '#ff8a00', tile: 1.5 } })   // surface tinted, 1.5 m per repeat
g.ball({ mat: { color: '#dfe8ff', metal: 1, rough: 0.15 } })             // polished metal
g.box({ mat: { color: '#111', glow: '#ff5522', power: 4 } })             // light strip; above 1 it blooms
g.box({ mat: { color: '#9fd8ff', glass: true } })                        // window
```

## What mirrors
Whatever is smooth shows the people and things around it by itself: water, ice, glass, metal, lacquer (`coat: 1`), floors with `rough` below 0.35 (`'marble_black'`, `'tiles_checker'`, `'terrazzo'`, `'parquet_oak'`), and in rain every street. The rougher, the longer it draws out lamps and signs.
```ts
import { game } from 'geco'
game({ title: 'Closing time', play(g) {
  g.sky({ time: 'night', weather: 'rain' }); g.plane({ size: 90, mat: 'asphalt' }); g.box({ size: [30, 9, 6], pos: [0, 4.5, 14], mat: 'brick_red' })
  for (const [x, glow] of [[-6, '#ff2f6d'], [0, '#28e0ff'], [6, '#ffd23a']] as [number, string][]) g.box({ size: [3, 1, 0.2], pos: [x, 3, 10.8], mat: { color: '#111', glow, power: 5 } })
  g.camera.follow(g.character('ranger_f', { pos: [0, 4], control: true }), { mode: 'third' })
} })
```
- Dark ground and bright things show it best: a wet road at night. A pale floor in full light hardly mirrors, as in life.
- Only what is in the picture is mirrored; the sky, or the room in a level, fills the rest.
- Phones and weak devices mirror the sky and the room alone: nothing a player must know may be seen only there. `post: { mirrors: 0 }` leaves it out everywhere.

## Lamps
`g.light({ pos: [0, 3, 0], color: '#ffb36b', power: 1, range: 9, flicker: 0.4 })`. Place as many as you like: those nearest to the eye shine, 96 at a time on a computer, 32 on a phone, 12 on a weak one. `toward: [x, y, z], cone: 0.8, shadow: true` makes a spotlight. `on: entity` carries it. The result has `.power`, `.color`, `.enabled`, `.remove()`.

## Pitfalls
- A dynamic body cannot be a hollow mesh; it gets a hull. Build hollow things from several static boxes.
- `e.object` gives the three.js object to change by hand, but takes that copy out of the shared batch.

## What it costs
**Level of detail (LOD), instancing and culling are done for you**, also for models and shapes of your own: thousands of `g.prop`, `g.box` or copies in an `InstancedMesh` are a few draw calls, only what is in sight is drawn, and what is small in the picture or in a shadow gets fewer triangles, so few that nobody sees it change. Never build simpler versions by hand. `g.render.info` counts what is really drawn. What costs then is many different models, many people, and see-through things that lie over each other.
