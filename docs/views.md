# Mirrors, cameras and monitors, portals, shared screens
> `g.mirror(…)`, `g.view(…)`, `g.portal(…)`: the same world seen from elsewhere, painted only while somebody can see it.

```ts
import { game } from 'geco'
game({ title: 'Nobody There', look: 'horror', controls: ['light', 'interact'], play(g) {
  const l = g.level(`
    #########
    #...#...#
    #.A.+.B.#
    #...#...#
    #########`, { style: 'manor', rooms: { A: 'nursery', B: 'library_old' } })
  const hero = g.character('real_guard_m', { pos: l.at(3, 1), control: true, camera: 'first' }), ghost = g.character('real_waif', { pos: l.at(1, 1), speed: 2 })
  const glass = g.mirror({ wall: l.at(1, 3), size: [1.1, 2.1], frame: 'gold', shows: ghost })   // she is in the mirror and nowhere else
  const tv = g.prop('real_television', { pos: l.at(6, 2) }), cam = g.view({ from: [l.at(3, 3).x, 2.8, l.at(3, 3).z], at: l.at(2, 2), on: tv, look: 'night', shows: ghost })
  const [a, b] = g.portal({ wall: l.at(5, 1) }, { wall: l.at(2, 1) }, { look: 'frame' })   // whatever stands before those walls makes way
  g.every(2, () => { if (glass.sees(hero, ghost)) g.sfx('child_laugh', { at: ghost }) })
} })
```
A whole game: `./geco new x --from haunted`.

## Mirrors
`g.mirror({ wall: l.at(3, 1) })` hangs one on the nearest free wall of that room, before its panels; `{ at, yaw, pitch }` anywhere, `[x, z]` on the ground, looking where an entity with that `yaw` looks; `size`, `round`, `frame`, `tint`, `age`. `mirror.put(g.ray(hero.eyes, hero.aim, { ignore: hero }))` hangs it on what that meets. `g.mirror(thing)` makes one of the flat front of what is there: `toy_mirror_gothic`, a box, `l.thing('wardrobe')`.
- `mirror.shows(ghost)`: seen there and nowhere else. She has no body then, for walkers or for shots, unless `solid: true`. `hides(vampire)` not seen there, `forgets()` as before.
- `mirror.sees(hero, ghost)`: he looks towards the glass and nothing is in between; `{ anywhere: true }` wherever he looks. Is it dark there? `g.lit(ghost)`.
- A torch held to it lights the room. Strong devices have real ones over basins, mantelpieces and on `real_` cars by themselves.

## Cameras
`g.view({ from, at, on })` shows on the flat or domed front of `on`, its screen if it has one, what a camera sees.

| | |
|---|---|
| `from` `at` | a place or an entity: `at: hero` follows him, `from: car` rides along |
| `off: [right, up, ahead]` `yaw` `pitch` | from the middle of the entity it rides on, and turned off its way |
| `fov` | 60; 90 a wide room, 8 a scope |
| `look` | `'camera'` lines and noise, `'night'` green, sees in the dark, `'clean'` |
| `every` | seconds between two pictures, 0.1; `Infinity` one that stays |
| `on: tv` or `view.map` | on a thing, or in your own material: `g.mat({ map: view.map })` |

It leaves out what it is mounted on (not cars) and whoever's eyes it looks out of. `view.on`, `view.every` and `view.camera` may change later, its look not. `view.sees(hero)`: is he in its picture? `view.camera.follow(hero, { mode: 'top' })` makes a live map.
```ts
const back = g.view({ from: car, off: [0, 1.2, -1.4], yaw: Math.PI, flip: true, fov: 20, every: 0, look: 'clean', on: car.attach(glassBox, [0, 1.3, 0.6]) })   // rear mirror; the box has rot: Math.PI
const eye = g.view({ from: [4, 2.8, 4], at: [0, 1, 0], on: monitor }); g.update(() => { if (eye.on && eye.sees(hero)) alarm() })   // a security camera …
g.use(box, { label: 'Hack', hold: 2, run: () => { eye.on = false } })                                                              // … and its end
const photo = g.view({ on: frame, look: 'clean', every: Infinity }); photo.camera.look(hero.eyes, face, 35); photo.take()   // blank until then
```

## Portals
`const [a, b] = g.portal({ wall: l.at(5, 1) }, { at: [40, -3], yaw: 0 })`: people, creatures, cars, balls, bullets, light (`g.lit` counts it) and sound go through, the camera follows. Foes see through and come; `goTo` and signs of goals know the way.
- `pitch: -Math.PI / 2` lies in the floor, `Math.PI / 2` hangs under the ceiling. A fall keeps its speed.
- `a.put(g.ray(hero.eyes, hero.aim, { ignore: hero }))` puts an end on the wall that this meets, where `g.hud.crosshair('dot')` shows: it slides to where it fits. False where there is no room: `a.why` says `'nothing'`, `'small'`, `'blocked'` or `'taken'`. A ray from inside somebody meets nothing. `a.open = false` shuts both.
- `size` 1.4 by 2.3, a car wants `[4, 3]`; `look: 'ring' | 'frame' | 'none'`; `color: ['blue', 'orange']`; `walk: false` is a window to elsewhere.
- `e.on('portal', (from, self, by) => …)`, once for each passage; `by` carried it. `g.ray(p, dir, { through: true })` goes through.
- **Endless corridor**: `const [a] = g.endless(l.at(5, 1))` in a straight one; `hero.on('portal')` counts the laps, `a.remove()` ends it.

## Several on one screen
Of three players the free quarter shows all: `g.render.fourth = 'all' | 'map' | 'score' | 'title'`, or a camera: `new CameraRig(g)`.

## What it costs
A picture costs as many draw calls as the room in it, 40 to 120. At most two are painted for each picture of the game (one on phones), more doors and mirrors while the card has time: all in view take turns, large and near ones more often, and none is older than a second. Hidden ones cost nothing.
- `fine: 0.5` halves the pixels, `every: 0.3` is enough for most cameras. Weak devices show them coarser: nothing in them may have to be read.
