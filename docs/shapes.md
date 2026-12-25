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

## Lamps
`g.light({ pos: [0, 3, 0], color: '#ffb36b', power: 1, range: 9, flicker: 0.4 })`. Place as many as you like: those nearest to the eye shine, 96 at a time on a computer, 32 on a phone, 12 on a weak one. `toward: [x, y, z], cone: 0.8, shadow: true` makes a spotlight. `on: entity` carries it. The result has `.power`, `.color`, `.enabled`, `.remove()`.

## Pitfalls
- A dynamic body cannot be a hollow mesh; it gets a hull. Build hollow things from several static boxes.
- `e.object` gives the three.js object to change by hand, but takes that copy out of the shared batch.
