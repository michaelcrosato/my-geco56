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
**Paint** applies to the pieces that follow: `m.paint(colour, surface?)` or a surface alone. Surfaces: matte wood stone paint gloss plastic rubber cloth clay metal iron gold copper chrome glow neon lamp.

**Pieces** (metres, centred on the origin): `box(w, h, d, bevel?) ball(r) cylinder(r, h, { top, sides, bevel }) cone(r, h, sides) capsule(r, h) ring(r, thick) lathe([[radius, y]…]) plate([[x, y]…], thick) tube([[x, y, z]…], r | (t) => r) rock(w, h) blob([[x, y, z, r]…], blend) geometry(threeGeometry)`.

**Each piece** can be chained: `.at(x, y, z) .turn(rx, ry, rz) .scale() .taper(k) .twist(a) .bend(a) .bulge(k) .noise(metres, detail) .color(c, surface) .to(topColour) .facets()`. Turn before you move.

**Groups**: `group(fn)`, `around(n, radius, fn)`, `row(n, step, fn, axis)`, `both(fn)` (mirrored), `part(name, hinge, fn)` for things that move later. `m.rng` gives random numbers that stay the same.

**Options** (second argument): `shade`, `fade`, `vary`, `wobble` (hand-made look), `shape` for collisions (`'hull'` by default, `'mesh'` to walk inside), `seed`.

`tower.copy()` gives a plain three.js object, for `g.pickup({ model })`, a character's hand, or anything else. Look at your model alone: `./geco shot game --view 6,4,6:0,2,0`.
