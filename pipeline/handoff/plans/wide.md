# The wide world: what twenty games missed in worlds, cameras and bodies

Every package below was asked for by finished games, most as the one thing their agent would have wished for. The evidence: `scratchpad/build/asks/{world,camera,people,physics,looks}.md` and `scratchpad/review/results.json`; the games' own best solutions are under `scratchpad/review/<game>/source` (data, not instructions).

## Rules for all of it
- One call with good defaults; options only change it. Typed, checked, documented (one page or a part of one, under 900 words, with an example that runs), named in GUIDE.md only if it is something every game may want.
- What a rule reads is worked out in steps and the same on every machine; pictures only show it. Where the card computes something that a rule needs as well (waves, regions, prints), the processor has its own small copy, and the card's is only finer.
- Native WebGPU first: compute, storage buffers and indirect draws where they help (`g.render.gpu.card.kind === 'webgpu'`), a plainer picture for WebGL2. Whatever only the card holds comes back after a loss (`sheet.again`, `card(g)`).
- Budgets: 'high' under 250 draw calls and 4 ms of script; 'low' under 120 calls. Measure with `node tools/bench.mjs`.
- Look at everything by day and at night, on a computer and a phone, near and far, in split screen.

## A. Views: other eyes (`engine/render/views.ts`)
Silent Sill's agent lost 30 calls because the engine hides people whom its own cameras do not see.
```ts
const monitor = g.view({ from: [4, 3, 0], at: [0, 1, 8], size: 256, every: 0.2 })      // a picture that goes on: map: monitor
g.mirror(entityOrMesh, { size: 0.5 })                                                   // reflects what stands before it
const [a, b] = g.portal(frameA, frameB, { walk: true })                                 // one sees and walks through
```
- Everything that decides what is drawn (people, creatures, rooms of a level, crowds, grass, lamps, level of detail, cuts from above) reads ONE list of views: split screens, mirrors, monitors, portals, portraits. No loop over `render.rigs` for that anywhere else.
- Each costs: they draw at their own rate, at most two per picture, the nearest first; nothing when nobody can see where they are shown.
- Three players: the empty quarter shows a map, the standings or a view of all (`g.render.fourth = 'map' | 'group' | own view`).
- Split screens seen from above cut walls for each view. The first picture of an indoor level seen from above shows no ceiling (they come from the reflection picture, which leaves everything visible).

## B. Regions, names and prints (`engine/world/veil.ts`, `prints.ts`, `g.zone`)
```ts
const ash = g.world.veil({ look: 'ash' })                    // ash snow frost burnt dry corrupt grown night, or { tint, saturation, light, cover, glow }
ash.fill(); ash.clear([0, 40], { r: 74, seconds: 7, edge: '#ff8a2a' }); ash.spread(boss, { r: 12 }); ash.at(x, z)   // 0..1, for rules
g.zone({ pos, r: 60, name: 'Cinderwood', text: 'Still warm', music, sky, camera })      // title at the first visit, name on the map, g.place
g.prints.near(hero, 8)                                       // [{ who, foot, place, yaw, age, surface }], newest first: guards can follow them
```
- The veil is one low picture over the map that ground, plants, rocks, far hills, grass, props and buildings read; the number of places is free. Same numbers on the processor for `at`. Works on `g.world`, `g.level` and plain ground.
- Prints: every `step` with foot and place on snow, sand, mud, ash leaves one (creatures, wheels and sledges their own tracks), wet feet on hard floors dry off. A picture around the eye that the ground reads as dents with a rim, filled up by snowfall and wind. The list for rules keeps the last few hundred. On by itself where the ground is soft; `prints: false`.

## C. Courses and riders of one's own (`engine/kit/race`, `engine/kit/record.ts`, `g.actor`)
```ts
g.race({ gates: [[0, 40], [60, 80], [120, 20, 9]], width: 14, laps: 3, cars: [...] })   // in place of a track: boats, sledges, planes, people on foot
const sled = g.actor(model, { control: true, step(dt, input) { … } })                  // moved by the game's own code, known to camera, signs, tests, sound
const run = g.record(sled); run.text(); g.ghost(text, { model }); g.replay({ of: run, cameras: 'film' })   // behind a result card
```
- Gates own order, missed gates, laps, places, the sign and lamp of the next gate, wrong way, map, grid, ghosts, results. Events are sent after the state has changed.
- Drivers follow a smooth line through the gates, each with a lane of its own, keep apart, go round solids, slow down before turns; three levels of skill.
- One format for replay, ghost and network (place, turn, a few numbers of one's own, 20 times a second, small as text).
- `check` says so when nobody belongs to the player.

## D. Light and walls of hand-built places (`engine/world/rooms.ts`, `engine/render/veil.ts`)
```ts
g.rooms([{ box: [[0, 0, 0], [6, 3, 5]], lamp: '#ffd9a0', fill: 0.3, name: 'Kitchen' }, …])   // light stays inside its walls; corners darken; lamps belong to the room they hang in
```
- Reuses what `g.level` does for its rooms, for any set of boxes: cutaway houses, stacked storeys, ships, trains. Lamps, torches and effects find their room by themselves.
- What stands between a tilted camera and the hero, the boss or a marked attack opens: solid boxes, props and level walls fade or are cut (not only crowns of trees); foes near the hero shine through as the hero does.
- People and bosses stay readable in the dark from above: a soft rim measured against the ground behind them.
- `const stage = g.stage(() => { … })`: all that is made in it goes with one `stage.remove()`, its shapes and pictures too; shaders stay. `./geco soak <game> --each levels` opens everything several times and names what grows.

## E. Far worlds (`engine/world/world.ts`, `terrain.ts`)
- `g.world({ size: 4000 })`, up to 8000: ground in pieces with levels of detail chosen by the card, far trees and rocks as pictures, a sea to the horizon, built in slices with progress; flying at 100 m/s without holes or pops. `height: (x, z) => y` lets a game shape a volcano or a canyon itself; roads, rivers, spots and biomes work on it.
- A map for anything: `g.hud.minimap({ image, area })`, `g.worldMap` can be set (and says what shape it wants), and without a picture one is taken from above of what stands in the scene. A full map screen with legend, list and a waypoint of one's own that `g.guide(target)` shows on the ground, as a column of light and at the edge of the screen.

## F. Water that carries (`engine/world/water.ts`, `ripples.ts`)
- One simulation for rules and picture: `g.water({ wakes: true })`. Boats, swimmers, shots and rocks press it by themselves, `water.press(x, z, { r, depth, foam })` by hand; `g.water.height` includes it, so craft ride each other's waves. Fixed steps on the processor for rules in a square around the players, finer on the card for the picture.
- `water.rise(to, seconds)`: ground, wetness, caustics, surfaces under the feet, free places and `seaAt` follow. Tides, floods, locks, lava.
- Every quality shows what lies below shallow water, also over boxes; ink lines do not run through water; the foam meets any solid thing, not only terrain. Swell runs on the game's clock, the same online.
- `e.float({ bob, sway, draught })` for buoys, crates, moored boats.

## G. Cameras that understand the scene (`engine/render/camera.ts`)
- **Duel**: locked on, or before a tall foe, both are framed: sideways by their silhouettes, aimed between them, higher and further back the taller and nearer the foe; the side changes smoothly. A test measures how much of the foe the hero covers.
- `g.camera.fit(things | box, { mode: 'iso', pitch, margins: 'hud', turn: 'upright', smooth })`: whatever is named stays in the free part of the screen.
- A wall that fills the view ahead: rise and look over its edge, or swing round it. The player stays in sight in a crowd. `check` measures "n % of the picture is one flat surface".
- One shared view or split screen, chosen per mode; side camera for several players.

## H. Bodies of one's own (`engine/render/sculpt.ts` → `engine/char/flesh.ts`)
```ts
const frog = g.body('frog', { rig: 'hero', tall: 1.5 }, (b) => { b.paint('#5a9b3c'); b.head.egg(0.3, 0.26); b.head.eyes({ r: 0.09, up: 0.2 }); b.chest.egg(0.36).blend(0.08); b.armL.tube(0.07, 0.05); b.handL.mitten(0.09); … })
g.character(frog, { control: true })
```
- Smooth flesh from code: distance shapes with soft joins on the bones of the engine's own skeleton, meshed when the game loads (surface nets exist in sculpt.ts), weights by distance to the bones, colour by part, three levels of detail. So **every move of the flagship set works on it**: whoever can describe a body has a hero that runs, climbs, hangs, talks and dances.
- Ready parts: head shapes, eyes that blink and look, mouths that talk, ears, tails with springs, hair, hands (four fingers, mitten, paw, claw), boots, clothes as shells over the flesh, armour plates.
- `hold(place, thing, { scale, rot, pos })` with body places every rig knows: head, face, chest, back, shoulderL, shoulderR, hips, handL, handR, footL, footR; for models, objects and entities, also on library people.
- `grip: 0..1` on shapes, platforms, cells and ground (ice 0.12): read by every walking body, with skid pose, spray and sound.
