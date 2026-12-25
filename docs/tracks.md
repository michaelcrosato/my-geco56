# Tracks
> `g.track({ style: 'beach' })` invents a circuit with road, edges, barriers, arch, crowd, landmarks and a landscape of its own. Give points for yours. Races on it: `./geco docs racing`.

```ts
import { game, vehicleControls } from 'geco'
game({
  title: 'Two Ways Home', controls: vehicleControls('kart', { item: true }),
  play(g) {
    const bridge = { down: true }
    const track = g.track({
      style: 'desert', seed: 5, gaps: 1, ramps: 1, pads: [{ t: 0.12, side: -3 }, { t: 0.45, open: () => !bridge.down }],
      zones: [{ t: 0.3, kind: 'mud', side: 3, width: 6 }], shortcuts: [{ from: 0.52, to: 0.66, open: () => bridge.down }], free: [{ t: 0.2, side: 30, r: 14 }],
    })
    g.every(20, () => { bridge.down = !bridge.down; g.hud.toast(bridge.down ? 'The short way is open' : 'The short way is shut') })
    g.race({ track, laps: 3 })
  },
})
```

## The road
`generate: { length: 800, turns: 9, hills: 1, bridge: true }` shapes what is invented (`bridge` makes a figure of eight); `width: 13` suits karts, 9 a bike, 18 fast cars; `seed` is another circuit. Yours: `points: [[0, 0], [80, 10], [90, 90], [10, 70]]`, as a ring, or `closed: false` for a road. `[x, y, z]` gives heights, and roads that cross get a bridge.

**Styles**: asphalt city dirt desert beach jungle snow ice castle lava toy candy neon space rainbow. Natural ones make their own landscape; call `g.world()` first to choose another, and the road is cut into it, with bridges over water and valleys. `time: 'night'` (or 'dusk', 'golden', 14.5) is the hour: set it here, not with `g.sky` before the track.

Also `kerbs`, `banking`, `barriers: 'tyres' | 'rail' | 'wall' | 'fence' | 'none' …`.

## What lies on it
A number finds good places, a list sets them: `pads: 3` or `pads: [{ t: 0.3, side: -2 }]`. `t` is 0 to 1 round the lap, `side` metres to the right.

| option | |
|---|---|
| `pads` `ramps` | boosts, jumps (`height` 1.5) |
| `boxes` | rows of item boxes, `[0.2, 0.6]` |
| `dodge` | things to steer round: `kind` 'blocks', 'roller', 'puddle' |
| `zones` | patches: `kind` 'ice' and 'oil' slide, 'mud' and 'water' hold back; `length`, `width`. Drivers go round them, or slowly over |
| `gaps` | the road is missing for `length` metres (8), with a ramp before it; a ravine is dug below. Whoever falls in goes on behind it |
| `shortcuts` | narrow ways that cut a bend: `1`, or `{ from, to, points, width, style }` |
| `tunnels` | covered stretches, each style in its own way |

**Ways that open and shut**: give a pad, a ramp or a shortcut `open: () => boolean`, asked on every step. A shortcut gets lamps, a barrier and a colour on the map; a pad goes dark; a ramp sinks into the road. Computer drivers count on it. `track.cuts[0].open` tells how it stands.

## By itself
| | off |
|---|---|
| 3 pads, 4 rows of boxes, a thing to dodge every 230 m, a tunnel from 600 m on | `pads: 0` `boxes: 0` `dodge: 0` `tunnels: 0` |
| painted edges, posts, a landmark ahead of each big bend, gates, people who cheer (`track.crowds`), things that move, lamps at night | `scenery: 0` |
| scenery keeps off everything your `play` has put into the world | |
| narrower where it bends | `slim: false` |

`free: [{ t, side, r }]` keeps a place clear for what comes later. A landmark of yours stands at `track.at(t, side)`, `side` beyond ±16.

## Ask it
`track.at(t, side)` gives `{ pos, dir, right, up, width, bank }`, `track.along(metres, side)` the same by metres, `track.nearest(pos)` gives `{ t, side, dist }` (`dist` 0 on the road). `track.outline` is `[[x, z], …]` for a map, `track.length` metres, `track.grid(i)` a starting place, `track.cutAt(k, 0.5)` a place on a shortcut, `track.gapAt(metres)`, `track.zoneAt(metres, side)`.

**Without `g.race`**: put vehicles on `track.grid(i)`, let a computer driver steer with `new Driver(v, track, { skill: 0.8, nerve: 0.5, lane: 0 }, 'seed').think(dt, { vehicles: g.vehicles, hazards: [], boxes: [], wants: false })` in `g.update`.

**Pitfalls**
- One track and one landscape in each scene. For the next circuit use `g.go` or a cup.
- Corners tighter than the road is wide are opened out, with a warning: use fewer points, further apart.
- A gap needs ground that can be dug or a road in the air: not in the style 'city'.
- `open` is a rule: read state that is the same on every machine, not the camera or the page.
