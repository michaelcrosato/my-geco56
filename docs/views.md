# Mirrors, cameras and monitors, portals, shared screens
> `g.mirror(…)`, `g.view(…)`, `g.portal(…)`: the same world seen from elsewhere, painted only while somebody can see it.

```ts
import { game } from 'geco'
game({ title: 'Nobody There', look: 'horror', controls: ['light', 'interact'], play(g) {
  const l = g.level(`
    #########
    #...#...#
    #.A.+.B.#
    #m..#..d#
    #########`, { style: 'manor', rooms: { A: 'nursery', B: 'library_old' }, legend: { m: 'mark', d: 'mark' } })   // marks stay free of furniture
  const [m] = l.find('m'), [d] = l.find('d'), hero = g.character('real_guard_m', { pos: l.at(3, 1), control: true, camera: 'first' })
  const ghost = g.character('real_waif', { pos: l.at(1, 1), speed: 2 })
  const glass = g.mirror({ at: [m.x, m.z], yaw: 2.4, size: [1.1, 2.1], frame: 'gold', shows: ghost })   // she is in the mirror and nowhere else
  const tv = g.prop('real_television', { pos: [d.x - 1, d.z], rot: Math.PI / 2 }), cam = g.view({ from: [l.at(3, 3).x, 2.8, l.at(3, 3).z], at: l.at(2, 2), on: tv, look: 'night', shows: ghost })
  const [a, b] = g.portal(null, null, { look: 'frame' }); a.put(g.ray([d.x, 1.2, d.z], [0, 0, 1])); b.put(g.ray([m.x, 1.2, m.z], [0, 0, 1]))
  g.every(2, () => { if (glass.sees(hero, ghost)) g.sfx('child_laugh', { at: ghost }) })
} })
```
A whole game, with a wall of monitors and photographs: `./geco new x --from haunted`.

## Mirrors
`g.mirror({ at, yaw, pitch, size, round, frame, tint, age })` hangs a new one; `[x, z]` stands it on the ground; it looks where an entity with that `yaw` looks. `g.mirror(thing)` makes one of the flat front of what is there: `toy_mirror_gothic`, `real_mirror_ornate`, a box, `l.thing('wardrobe')`.
- `mirror.shows(ghost)` seen there and nowhere else, `hides(vampire)` not seen there, `forgets()` as everybody.
- `mirror.sees(hero, ghost)`: is there a way from his eyes to the glass and on to her? A rule, the same on every machine.
- Over basins, over a mantelpiece and on the doors of `real_` cars seen from the driver's seat they are there by themselves, on strong devices.

## Cameras
`g.view({ from, at, on })` shows on the flat or domed front of `on` what a camera sees.

| | |
|---|---|
| `from` `at` | a place or an entity: `at: hero` follows him, `from: car` rides along |
| `off: [right, up, ahead]` `yaw` `pitch` | from the middle of the entity it rides on, and turned off its way |
| `fov` | 60; 90 a wide room, 8 a scope |
| `look` | `'camera'` lines and noise, `'night'` green, sees in the dark, `'clean'` |
| `every` | seconds between two pictures, 0.1; `Infinity` one that stays |
| `on: tv` or `view.map` | on a thing, or in your own material: `g.mat({ map: view.map })` |

`view.on = false` switches it off, `view.sees(hero)` asks whether he is in its picture, `view.camera.follow(hero, { mode: 'top' })` makes it a live map.
```ts
const back = g.view({ from: car, off: [0, 1.2, -1.4], yaw: Math.PI, flip: true, fov: 20, every: 0, look: 'clean', on: car.attach(glassBox, [0, 1.3, 0.6]) })   // rear mirror; the box has rot: Math.PI
const eye = g.view({ from: [4, 2.8, 4], at: [0, 1, 0], on: monitor }); g.update(() => { if (eye.on && eye.sees(hero)) alarm() })   // a security camera …
g.use(box, { label: 'Hack', hold: 2, run: () => { eye.on = false } })                                                              // … and its end
const photo = g.view({ on: frame, look: 'clean', every: Infinity }); photo.camera.look(hero.eyes, face, 35); photo.take()   // taken now, seen or not
```

## Portals
`const [a, b] = g.portal({ at: [0, 5], yaw: Math.PI }, { at: [40, -3] })`: people, creatures, cars, balls, bullets, light and sound go through; the camera follows without a cut; whoever stands in one is seen on both sides; `goTo` and foes know the way.
- `pitch: -Math.PI / 2` lies in the floor, `Math.PI / 2` hangs under the ceiling. The speed of a fall is kept: out of a wall it throws one far.
- `a.put(g.ray(hero.eyes, hero.aim, { ignore: hero }))` puts an end on whatever that hits; false where there is no room. `a.open = false` shuts both.
- `size` 1.4 by 2.3, a car wants `[4, 3]`; `look: 'ring' | 'frame' | 'none'`; `color: ['blue', 'orange']`; `walk: false` is a window to elsewhere.
- `e.on('portal', (from) => …)`; `g.ray(p, dir, { through: true })` goes through.
- **Endless corridor**: one at each end, facing each other, `look: 'none'`, as wide and high as the corridor.
- In walls and floors, or free in the air. Guards do not see through them.

## Several on one screen
Each part has its own rooms, dark, air and cut walls. With three players the free quarter shows all: `g.render.fourth = 'all' | 'map' | 'score' | 'title'`, or a camera: `new CameraRig(g)`.

## What it costs
A picture costs as many draw calls as the room in it, 40 to 120. At most two are painted for each picture of the game (one on phones), the largest first, small ones seldom, and nothing while a wall, a back or distance hides them. So ten monitors are fine and take turns. Strong devices show mirrors in mirrors.
- `fine: 0.5` halves the pixels, `every: 0.3` is enough for most cameras.
- On weak devices they are coarser and without soft shade: put nothing small in them that must be read.
