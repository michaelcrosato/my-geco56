# Physics
> `body: 'dynamic'` makes anything fall, roll and collide; `g.ray` and touches answer questions.

```ts
const ball = g.ball({ pos: [0, 4, 0], r: 0.4, mat: 'tomato', body: 'dynamic', mass: 2, bounce: 0.7, tag: 'ball' })
ball.vel.set(3, 6, 0)                                  // set speed at any time
g.on('touch', 'ball', 'goal', () => score())           // also 'untouch', and 'impact' with { other, speed }
```
- **Options** (props, shapes, `g.add`): `body` static dynamic kinematic sensor none · `shape` auto box ball capsule cylinder cone hull mesh · `mass friction grip bounce drag spinDrag gravity upright fast ghost`. `fast` for small quick things, `upright` for things that must not tip, `ghost` lets characters pass, `grip` is what feet do on it: 0.15 ice, 2 glue (docs arenas).
- **Moving platforms**: `body: 'kinematic'` and write `e.pos` in update; whoever stands on it rides along and keeps its speed in a jump. `g.platform` (docs: levels) does this for you. `e.data.belt = { x: 2, z: 0 }` makes any ground a conveyor, `e.data.through = 0` lets heroes jump up through it (its top is that far above `pos`).
- **Pushing**: `e.push(vec(0, 5, 0))`, `e.body!.impulse(v, at)`, `e.body!.force(v)` each step, `e.body!.twist(x, y, z)`.
- **Asking**: `g.ray(from, dir, { max, ignore, tag, glass }) → { point, normal, dist, entity }`, `g.canSee(a, b)`, `g.groundAt(x, z)`, `g.physics.sweep(from, dir, radius)`, `g.physics.overlap(at, r)`, `g.near(at, r, tag)`, `g.nearest(at, tag)`.
- **Gravity** is 20 because it feels better than 9.8; change `g.physics.gravity`.
- **Joints and everything else**: `g.physics.world` is the Rapier world, `g.physics.R` the library, `e.body!.rb` the body.

## Pitfalls
- Rules belong in `g.update` (60 steps a second, always), never in `g.frame` (drawing).
- A kinematic or static thing does not get `impact`; listen on the thing that moves.
- Things that fall for ever slow the game: give them `life: 5` or remove them below some height.
