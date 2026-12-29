# Water: seas, lakes, streams
> `g.water({ level: 0, kind: 'ocean' })` is a sea to the horizon, with waves, foam and surf; `g.water({ area: { at: [10, 25], r: 7 } })` digs a pond. Landscapes bring their own: `g.world({ biome: 'beach' })`.

```ts
g.water({ area: { at: [10, 25], r: 7 } })                    // a pool digs its bed, with shore, stones, reeds
g.water({ path: [[-30, 10], [0, 14], [30, 8]], width: 4 })   // a stream runs downhill
g.water({ level: 0, kind: 'ocean', waves: 0.8 })             // floods all below that height
```
**A waterfall** lies where the land falls, in heights of your own:
```ts
g.world({ biome: 'forest', water: false, height: (x, z) => z < 0 ? 9 : z < 3 ? 9 - z * 2 : 3 })
g.water({ path: [[0, 8.8, -40], [0, 8.6, -1], [0, 2.7, 3], [4, 2.5, 40]], width: 6, flow: 2 })
```
Leave out a pool's `level`: it fits the land. Make water before what stands beside it. `depth` and `plants: false` change the bed; `dig: false` with a `level` fills a basin you built.

Kinds: `lake river ocean swamp toxic slime lava ice`; ice carries people, lava lights its banks. `color`, `deep` and `clear` (metres you can see) change it.

## The sea
- **`waves`** is their height in metres: 0 a mirror, 0.2 a harbour, 0.5 a fresh day, 1.5 a storm, 3 what sinks ships. A landscape takes it too: `g.world({ biome: 'island', waves: 1 })`.
- **It changes in play**: `g.tween(sea, { waves: 1.5 }, 30)` brings a storm up. Make the sea with the highest waves it will have, for how long they are follows from that, and lower them at once: `sea.waves = 0.3`. A landscape's own is `world.sea`.
- **The wind of the sky** ripples it, turns it grey and blows foam off its crests: `g.sky.set({ weather: 'storm' }, 30)`. It leaves the height of the waves to you.
- **What floats and what is seen agree.** `g.water.height(x, z)` is the surface with its waves, the same on every machine. The graphics card adds ten thousand finer waves, whitecaps and the net of light on whatever lies below (caustics); they lift nothing.
- It goes on to the horizon from any height, a beach or a plane, and never repeats. An eye underwater sees murk, shafts of light and the bright window above. On weak devices the finer waves are painted.

## Asking and floating
- `g.water.depth(x, z)`: metres to the ground, 0 where it is dry. An open sea needs no ground: people swim there. `g.water.height(x, z)`: its surface, also inside an island; `-Infinity` where no water reaches. `g.water.at(x, z)`: which water.
- **What floats, wakes, rings, tides, locks**: page `wakes`. Boats, swimmers and stones leave real waves by themselves, and those carry crates, buoys and other boats.
- `g.water.splash(at, power)`: rings, spray and sound; 0.2 a pebble, 1 a person, 2 a boulder.
- **Currents**: `flow` is metres per second in the middle of a stream, slower at its banks. Ducks, rafts and swimmers go as fast, who stands gives way slowly. `g.water.flow(x, z)` tells it; `pool.current.x = 1` moves a pool.
- Streams murmur beside whoever walks along their banks, lava crackles. `sfx: 'bubbles'` is something else, `sfx: false` silence.
- Falling in is an event; so lava burns:
```ts
g.on('splash', 'player', (hero, { kind, speed }) => { if (kind === 'lava') hero.hurt(1000) })
```
- **Tides and floods**: `await sea.rise(2, 40)`; `world.sea.level` is the tide. Wet sand, free places and whatever floats follow. `water.remove()` leaves a dry bed.

## Example: out before the storm
```ts
import { game } from 'geco'
game({ title: 'Out Before the Storm', look: 'cinematic', controls: { gas: true, brake: true }, play(g) {
  g.sky({ time: 'golden', weather: 'clear' }); const sea = g.water({ level: 0, kind: 'ocean', waves: 1.4 }); sea.waves = 0.3
  const boat = g.vehicle('boat', { control: true, pos: [0, 0, 0] }), home = g.box({ pos: [0, 0.4, -20], size: [6, 1.4, 14], mat: 'wood_oak' })
  let left = 3; for (const at of [[60, 90], [-40, 170], [30, 260]] as const) {
    const buoy = g.model((m) => { m.paint('#e8542a', 'gloss'); m.lathe([[0, -0.6], [0.7, 0], [0.5, 0.6], [0.12, 1.6]]); m.paint('#fff3c0', 'glow'); m.ball(0.16).at(0, 1.7) }).put({ pos: [at[0], 0, at[1]], body: 'none', tag: 'buoy' }).float()
    g.zone({ pos: [at[0], 0, at[1]], r: 9, enter: () => { if (!buoy.alive) return; buoy.remove(); g.hud.toast(`${--left} lanterns left`); g.water.splash([at[0], at[1]], 1); if (!left) g.hud.goal('Home, *quick*', { at: home }) } })
  }
  g.hud.goal('Put out the *lanterns*', () => `${3 - left} / 3`)
  g.after(20, () => { g.sky.set({ weather: 'storm', time: 'dusk' }, 40); g.tween(sea, { waves: 1.4 }, 40); g.hud.toast('Wind from the west', { icon: 'wind' }) })
  g.update(() => { if (!left && boat.dist(home) < 16) g.win({ text: 'The harbour bell says you are late.', best: { Time: g.time } }) })
} })
```

## Good to know
- A big lake is a pool with a large `r`, or `kind: 'lake'` without an `area`, which floods all that lies below its `level`.
- Clear, shallow water over pale sand looks best: `clear: 6`. For a deep, dark one `deep: '#06222e'`, `clear: 2`.
- `g.render.info.ms` tells what the card needs for a picture. Water costs by how much of the screen it fills.
