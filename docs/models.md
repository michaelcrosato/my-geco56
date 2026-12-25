# Your own models
> `g.model((m) => …)`: painted, bevelled, softly shaded models in a few lines, as cheap to draw as library ones.

Use it for whatever makes the game *yours*: towers, shrines, gadgets, furniture, signs, food, ships. The engine adds bevels, creases, light-to-dark fade and small colour differences, so simple pieces look crafted.
```ts
const tower = g.model((m) => {
  m.paint('#b7a68c', 'stone'); m.cylinder(1.1, 2.6, { top: 0.92, sides: 12 }).at(0, 1.3)
  m.paint('wood'); m.cylinder(1.35, 0.22).at(0, 2.7)
  m.around(10, 1.22, () => m.box(0.3, 0.42, 0.16).at(0, 2.98))          // battlements
  m.paint('#c8452f'); m.cone(1.5, 1.2, 12).at(0, 3.78).to('#ff7a4d')      // roof, lighter at the top
  m.paint('lamp'); m.box(0.3, 0.45, 0.05).at(0, 1.6, 1.05)               // lit window
  m.part('flag', [0, 4.35, 0], () => { m.paint('#ffd23f', 'cloth'); m.plate([[0, 0], [0.7, 0.18], [0, 0.4]], 0.03).at(0, 4.35) })
})
const t = tower.put({ pos: [4, 2], rot: 0.5 }); tower.put({ pos: [-6, 3], scale: 0.8 })
g.frame(() => { t.part('flag').rotation.y = Math.sin(g.time * 2) * 0.4 })
```
**Paint** applies to the pieces that follow: `m.paint(colour, surface?)` or a surface alone. Surfaces: matte wood stone paint gloss plastic rubber cloth clay metal iron gold copper chrome glow neon lamp, and for ships and machines `hull` (plates, seams, stains, chipped edges) and `windows` (the same with rows of lit windows, which makes a hull look huge).

**Pieces** (metres, centred on the origin): `box(w, h, d, bevel?) ball(r) cylinder(r, h, { top, sides, bevel }) cone(r, h, sides) capsule(r, h) ring(r, thick)` (lies flat) `lathe([[radius, y]…]) plate([[x, y]…], thick) tube([[x, y, z]…], r | (t) => r) rock(w, h) blob([[x, y, z, r]…], blend) geometry(threeGeometry)`. `top` of a cylinder is its upper radius, in metres.

**Bodies**: `loft([[z, width, height, y?]…], { square, belly, cap, part, arc, grow })` skins slices from back to front; `square` 2 is round, 6 boxy, and `part`, `arc`, `grow` lay stripes and canopies on the same slices. `wing(span, root, tip, { sweep, rise, thick })` grows from x = 0 to one side: use it in `both`. `pipe([[x, y, z]…], r, bend)` has straight runs and round bends.

**Each piece** can be chained: `.at(x, y, z) .turn(rx, ry, rz) .scale() .taper(k) .twist(a) .bend(a) .bulge(k) .noise(metres, detail) .color(c, surface) .to(topColour) .facets()`. Turn before you move.

**Groups**: `group(fn)`, `around(n, radius, fn)`, `row(n, step, fn, axis)`, `both(fn)` (mirrored), `part(name, hinge, fn)` for things that move later. `m.rng` gives random numbers that stay the same.

**Options** (second argument): `shade`, `fade`, `vary`, `wobble` (hand-made look), `plates` (metres between seams) and `wear` for `hull`, `shape` for collisions (`'hull'` by default, `'mesh'` to walk inside), `seed`.

`tower.copy()` gives a plain three.js object, for `g.pickup({ model })`, a character's hand, or anything else. `<img src="${g.picture(tower)}">` shows it on a card or a ticket (docs: ui). Look at your model alone: `./geco shot game --view 6,4,6:0,2,0`.

**A fighter and a boat**, front along +Z, ready for `g.vehicle(model, { kind: 'ship' })` or `{ kind: 'boat' }` (its waterline at y = 0):
```ts
const fighter = g.model((m) => {
  const body = [[-3.2, 1.2, 0.8], [-1.8, 1.7, 1.15], [0.2, 1.5, 1.05], [2, 0.95, 0.66], [4.3, 0.24, 0.18, -0.16]]
  m.paint('#d4d7db', 'hull'); m.loft(body, { square: 3.2, cap: [0, 0.2] })
  m.paint('#e0712c', 'hull'); m.loft(body, { square: 3.2, part: [0.22, 0.27], grow: 0.012 })                      // a stripe
  m.paint('#0e1a28', 'gloss'); m.loft([[-0.6, 0.5, 0.3], [0.3, 0.86, 0.86], [2.1, 0.4, 0.1]]).at(0, 0.45)           // the canopy
  m.both(() => {
    m.paint('#c3c7cc', 'hull'); m.wing(3.9, 2.7, 1, { sweep: 1.5, rise: -0.7 }).at(0.7, 0, -0.7); m.wing(1.4, 1.5, 0.7, { sweep: 1 }).turn(0, 0, 1.15).at(0.6, 0.45, -2.1)
    m.paint('metal'); m.cylinder(0.42, 1.6).turn(Math.PI / 2).at(1.1, -0.1, -2.4); m.paint('#7fd4ff', 'neon'); m.cylinder(0.32, 0.06).turn(Math.PI / 2).at(1.1, -0.1, -3.2)
  })
})
const boat = g.model((m) => {
  const hull = [[-2.6, 1.7, 1.1, 0.2], [0, 2, 1.2, 0.22], [1.8, 1.3, 1.25, 0.32], [3, 0.1, 1.3, 0.5]]
  m.paint('#2f6f8f', 'paint'); m.loft(hull, { square: 5, belly: 1.8 }); m.paint('#f2ead8'); m.loft(hull, { square: 5, belly: 1.8, arc: [0.94, 1], grow: 0.03 }); m.paint('wood'); m.box(1.5, 0.08, 4).at(0, 0.8, -0.5)
  m.paint('#f2ead8'); m.box(1.1, 0.9, 1.3, 0.1).at(0, 1.25, 0.2); m.paint('lamp'); m.box(0.8, 0.35, 0.04).at(0, 1.4, 0.86); m.paint('iron'); m.pipe([[0, 1.6, -0.2], [0, 2.4, -0.2], [0, 2.4, -0.5]], 0.09)
})
```
