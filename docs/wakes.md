# Wakes, tides, locks, and what floats
> Whatever moves in the water leaves real waves, and they carry whatever floats: a boat leaps over the wake of another one, a stone rocks the crate beside it, a quay throws them back. There is nothing to switch on. `buoy.float()` moors what is not loose, `await sea.rise(2, 40)` brings a flood.

## By themselves
- **Boats** (`g.vehicle('boat')`, `g.actor` on water) draw a wake that is the higher the faster, longer and deeper they are; at speed they leap off a crest. **Swimmers, waders, shots, blasts** and whatever falls in leave rings.
- **Loose things** (`body: 'dynamic'`) lie in the water corner by corner: they tilt, right themselves, slide down a wave and are carried off by it. A toy duck two to four metres beside a boat at full speed rides its wake for 6 to 10 m, straight away from it; beyond 6 m hardly at all. Tag `'sinks'` for what goes down.
- **Walls, quays, gates** stop waves, posts let them pass, beaches swallow them. A gate that opens lets them through.
- `g.water.height(x, z)` has all of it, and so has the picture: what carries is what is seen, the same on every machine and in online play.
- Waves run as on deep water, the longer the faster. Crests that get too steep break and turn white. They are there within 88 m of those who play, and cost nothing while nothing moves.

## By hand
| | |
|---|---|
| `g.water.splash(at, power)` | crown, sound and rings: 0.2 a pebble, 1 a person, 2 a boulder |
| `g.water.press(at, { r, depth, seconds, foam })` | only the wave. `depth: -1` lifts the water, as something that comes up from below does; in every step it is held there |
| `thing.float({ draught, bob, sway, drift })` | rides on the water: buoys, moored boats, rafts one can stand on, lilies. `draught` metres lie under it, `sway: 0` stands still, `drift: 2` may be pushed 2 m off its place and comes back |
| `duck.float()` on something loose | keeps its top side up, however it is thrown about |
| `await sea.rise(to, seconds)` | tide, flood, lock. `cancel()` on what it gives stops it. `water.level` sets it at once |

What `float()` holds may be moved by your code as well, `ferry.pos.x += 6 * dt`: then it leaves a wake like a ship.

## Tides, floods and locks
- **A flood** in a street or a level: `const flood = g.water({ level: -1 }); await flood.rise(1.2, 20)`. Water that comes up quickly boils, crates float off, people swim, `g.nav` finds other ways.
- **Low tide**: `await world.sea.rise(-1.5, 30)` leaves wet sand that mirrors the sky and dries from the top, wet walls, and boats that lie on their side until the water is back.
- **A lock** is a pool of its own between two others, with `dig: false`, walls and two gates: `g.box({ size: [5, 5, 0.5], body: 'kinematic' })` and `g.tween(gate.pos, { y: -5 }, 3)`. `await chamber.rise(canal.level, 10)` takes everybody up.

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
A whole game of it, with a ferry, a lock and a flooded village: `examples/ducks`.

## Good to know
- To carry something somewhere drive past it on the far side, at full speed, with a run-up of 25 m. Turning beside it pushes it the wrong way: come slowly. For phones `auto: false`: then the boat waits for a thumb.
- A wake goes on for five seconds and more. In a small basin waves come back from its walls.
- Ships that throw others into the air: 15 m and longer, at 10 m/s; cross 20 m behind them.
- `water.height` in a step of yours: for a hull ask at bow, stern and sides, or take `me.settle(dt)` (page `actors`).
- For another sort of ship: `half` and speed of a `g.actor` decide about its wake. `tracks: false` takes only its foam streaks away.
