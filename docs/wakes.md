# Wakes, tides, locks, and what floats
> Whatever moves in the water leaves real waves, and they carry whatever floats: a boat leaps over the wake of another one, a stone throws a crate aside, a quay sends them back. There is nothing to switch on. `buoy.float()` moors what is not loose, `await sea.rise(2, 40)` brings a flood.

## By themselves
- **Boats** (`g.vehicle('boat')`, `g.actor` on water) draw a wake, the higher the faster and longer they are, and leap off a crest: `boat.on('land', ({ air }) => …)` tells the seconds. **Swimmers, shots, blasts**, whatever falls in: rings.
- **Loose things** (`body: 'dynamic'`) tilt, right themselves and are carried off. Two to four metres beside a boat at full speed a duck goes 6 to 10 m straight away from it, a swimmer or creature 3 m, a boat at rest 1 m; beyond 6 m nobody. On a beach every crest takes them further up, onto the sand after two or three passes. Tag `'sinks'` for what goes down.
- **Walls, quays, gates** stop waves, posts let them pass, beaches swallow them.
- `g.water.height(x, z)` has all of it, as the picture has, the same online.
- Waves are there within 88 m of those who play, for five seconds and more; while nothing moves they cost nothing. Further off ships only draw a white trail.
- **Out of the water** climbs whoever swims against an edge: people up to 1 m, 2.4 m with [jump] and `skills: true`; creatures up to their own height. A `g.ladder` is taken by swimming at it.

## By hand
| | |
|---|---|
| `g.water.splash(at, power)` | crown, sound and rings: 0.2 a pebble, 1 a person, 2 a boulder. What floats is pushed away: a duck 1 m beside it by 2, 4 or 8 m (power 1, 2, 3), one 3 m off by 0, 2 or 5 |
| `g.water.press(at, { r, depth, seconds, foam })` | only the wave. `depth: -1` lifts the water, as what comes up from below does; in every step it is held there |
| `thing.float({ draught, bob, sway, drift })` | rides on the water: buoys, moored boats, rafts one can stand on. `draught` metres lie under it, `sway: 0` stands still, `drift: 2` may be pushed 2 m off its place and comes back |
| `duck.float()` on something loose | keeps its top side up, however it is thrown about |
| `await sea.rise(to, seconds)` | tide, flood, lock. `cancel()` on what it gives stops it. `water.level` sets it at once |

What `float()` holds may be moved by your code, `ferry.pos.x += 6 * dt`: it leaves a wake like a ship. A deck between rails needs a model with `{ shape: 'mesh' }`.

## Tides, floods and locks
- **A flood** in a street or a level: `const flood = g.water({ level: -1 }); await flood.rise(1.2, 20)`. Crates float off, people swim, `g.nav` finds other ways. Rising lava: the same with `kind: 'lava'`.
- **Low tide**: `await world.sea.rise(-1.5, 30)` leaves wet sand that mirrors the sky, and boats and buoys that lie on their side until the water is back.
- **A lock** is a pool of its own between two others, with `dig: false`, walls and two gates: `g.box({ size: [5, 5, 0.5], body: 'kinematic' })` and `g.tween(gate.pos, { y: -5 }, 3)`. The areas touch right under the gates. `await chamber.rise(canal.level, 10)` takes everybody up.

## Example: wake it home
```ts
import { game } from 'geco'
game({ title: 'Wake It Home', look: 'storybook', controls: { gas: true, brake: true }, play(g) {
  const world = g.world({ biome: 'beach', size: 180, waves: 0.15, landmarks: false }), sea = world.sea!; let s = 0; while (g.water.depth(0, s) < 1.6) s++
  const boat = g.vehicle('boat', { style: 'speed', control: true, pos: [-20, 0, s + 8] })
  const buoy = g.model((m) => { m.paint('#e8542a', 'gloss'); m.lathe([[0, -0.6], [0.5, 0], [0.4, 0.5], [0.1, 1.6]]); m.paint('#fff3c0', 'glow'); m.ball(0.14).at(0, 1.7) })
  for (const x of [-8, 8]) for (const z of [6, 16]) buoy.put({ pos: [x, s + z] }).float({ drift: 0.5 })
  const crate = g.prop('crate_wood', { pos: [0, 1, s + 34], body: 'dynamic', tag: 'crate' })
  g.hud.goal('Drive *past* the crate: only your wake may touch it', { at: crate })
  crate.on('touch', (who) => { if (who === boat) g.lose({ text: 'You have rammed it.' }) })
  g.update(() => { if (Math.abs(crate.pos.x) < 8 && crate.pos.z < s + 16) g.win({ text: 'Home on one wave.', best: { Time: g.time } }) })
  g.after(30, async () => { g.hud.toast('The tide goes out', { icon: 'waves' }); await sea.rise(sea.level - 1, 40) })
} })
```
A whole game of it: `examples/ducks`.

## Good to know
- To carry something drive past its far side at full speed, with a run-up of 25 m; turning beside it pushes it the wrong way. For phones `auto: false`: the boat waits for a thumb.
- Ships that throw others into the air: 15 m and longer, at 10 m/s; cross at full speed 15 to 35 m behind them.
- `[x, z]` on water is its surface for whatever floats or swims, its bed for all else.
- For another sort of ship: `half` and speed of a `g.actor` decide about its wake; `me.settle(dt)` lays it on the waves (page `actors`).
