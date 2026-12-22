# Strategy: routes, turrets, choosing, building
> Things that march along roads, towers that shoot them, and picking or building with any device.

```ts
const way = g.route([[-14, -4], [-5, -3], [0, 4], [6, 0], [14, 3]]); way.road({ width: 1.6, mat: 'dirt', edge: '#8a6a44' })
const e = g.character('toy_skeleton_minion', { hp: 30, tag: 'enemy' }); e.follow(way, { speed: 1.8, side: g.range(-0.4, 0.4), done: () => { g.state.lives--; e.remove() } })
```
- `e.along` metres travelled, `e.haste = 0.5` slows it, 0 holds it. `follow({ height: 2 })` for fliers. `route.at(d) → { pos, dir }`, `route.near(place) → { d, dist }`, `route.length`.
- **Turret**: `tower.turret({ range: 5, rate: 1.5, damage: 8, pick: 'first'|'near'|'strong'|'weak', can: (t) => !t.is('flying'), turns: 'turret' (a part's name) | false, muzzle: [0, 2, 0], shot: { model: 'arrow', speed: 20 } })`. Change `tower._turret.o.damage` through the returned object: `const t = tower.turret(…); t.o.range += 1`. `fire: (target, self) => …` replaces the shot.

**Choosing things** with mouse, touch, stick, arrows or remote alike (`controls: { pointer: true, confirm: true, cancel: true }`):
```ts
g.picker({ from: 'pad', pick: async (pad) => {
  const id = await g.wheel(pad, [
    { id: 'archer', icon: 'bow_arrow', label: 'Archers', cost: 50, text: 'Quick. Hits fliers.', off: gold < 50 },
    { id: 'cannon', icon: 'cannon', label: 'Cannon', cost: 80, text: 'Slow. Hits crowds.', off: gold < 80 } ])
  if (id) build(pad, id)
} })
```
`from` is a tag, a list or a function. `miss: (place) => …` gets presses on empty ground, for "walk here" orders. `g.wheel` gives the id or null.

**Camera** for boards: `g.camera.follow([0, 0], { mode: 'top', distance: 26, pitch: 0.95, pan: true, zoom: [12, 40], bounds: [-20, -20, 20, 20] })`.

**Waves** of enemies: `g.waves` (docs: ai). **Boards with cells**: docs boards. **Speed**: `g.speed = 2` runs the game twice as fast.
