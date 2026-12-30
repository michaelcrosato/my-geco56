# Going your own way
> Everything is open: three.js, physics, sound, the page. Things that your own rules move: `./geco docs actors`.

```ts
import { game, THREE, vec, type Game, type Plugin } from 'geco'
declare module 'geco' { interface Game { gust(n: number): void } }        // types for what a plugin adds
const wind: Plugin = { name: 'my-wind',
  install(g) { g.gust = (n) => { g.camera.shake(n) } }, sceneStart(g) {}, sceneEnd(g) {},
  tick(g, dt) { /* every step: rules */ }, frame(g, dt) { /* every picture: looks */ } }
game({ title: 'Kites', plugins: [wind], controls: { look: true, fire: true }, play(g) {
  g.sky({ time: 'golden' }); g.plane({ size: 400, mat: 'olive' })
  const at = vec(0, 3, 0)                                                  // your own camera, turned by mouse, stick and thumb
  g.camera.follow(at, { mode: 'free', turn: true, pitchLimits: [-1.4, 1.4] })
  g.update((dt) => { at.addScaledVector(g.input.dir, 8 * dt); if (g.input.pressed('fire')) g.gust(0.3) })
  g.frame(() => { const { three, yaw, pitch } = g.camera; three.position.copy(at); three.rotation.set(-pitch, yaw + Math.PI, 0, 'YXZ') })
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 120, 16), g.mat('gold'))
  g.add(knot, { pos: [0, 4, 12], body: 'dynamic', shape: 'hull' })         // your object as an entity
} })
```

## Camera and picture
- **How far it sees** (view distance): `g.camera.three.far = 14000; g.camera.three.near = 1`. Default 0.1 to 1200. Haze closes shortly before `far`; `g.sky({ haze: 0 })` takes it away.
- **Moving it yourself**: `g.camera.look(from, at, fov)` in `g.frame` every time, or `mode: 'free'` as above. Rules read `g.input.yaw`, `pitch`, `look` (turn of this step), never `g.camera`: online every machine has its own camera.
- **Endless turning** (space): `pitchLimits: [-1e6, 1e6]`, and turn your own quaternion by `g.input.look`.
- **Every number of the final picture** (bloom, contrast, warmth …): `post: { bloom: 0.4 }` in `game()`, or `g.render.pipeline.post` at any time (`./geco docs PostSettings`).
- **World to screen**: `g.render.toScreen(pos)` → `{ x, y, front, inside }` in page pixels.
- **What the device affords**: `g.render.quality.name` is low, medium, high or ultra. For looks only. What a picture costs: `g.render.info`.

## Light, materials, shaders
- **What lights the scene**: sun `g.render.sun`, lamps `g.light`, and the sky as environment map. Your own surroundings: `g.render.setEnvironment(textureOrScene, 1)` after `g.sky()`; a sky that changes (`cycle`, `set`) puts its own back.
- **three.js materials** get the engine's air, wind, tint and shadows by themselves (`mesh.receiveShadow = false` keeps shadows off); what you `g.add` throws a shadow unless you say `shadow: false`. three.js lights shine too; up to four spot or directional ones throw shadows (`castShadow`).
- **What shows up later** (a boss, another vehicle) would come a moment late, because its shaders are made then. `g.prepare(() => { spawnBoss() })` in `play` gets it ready: all that the function makes is gone again at once. `g.render.info.late` names what came unprepared.
- **A shader of your own**, a material changed, a picture painted by the graphics card, an effect over the screen: `./geco docs shaders`.
- **Your material on a `g.model` shape**: `const o = ship.copy(); o.traverse((m) => { if (m instanceof THREE.Mesh) m.material = mine }); g.add(o)`. One mesh per `m.part`. Vertex attributes: `color`, and `gMat` = roughness, metal, glow.
- **Drawn after everything solid**, reading its colour and depth: add to `g.render.pipeline.late`.

## Files of your own
- Everything in the game's `assets` folder is packed; no list needed. `g.assets.texture('name')` (its `image` is a tiny copy: `g.assets.paint('name', canvas)` draws all of it), `await g.assets.json('data', 'name')`, `await g.assets.bytes(kind, 'name')`. Models `g.prop('name')`, sounds `g.sfx('name')`.
- **A picture in HTML**: `img.src = URL.createObjectURL(new Blob([await g.assets.bytes('texture', 'name')]))`.
- **npm libraries** installed in the game's folder can be imported if they load nothing from the network, and all of three.js: `import { clone } from 'three/addons/utils/SkeletonUtils.js'`. Your `.ts` files may also lie beside the game's folder: `../shared/art`.
- **Head tags, icon, loading screen, a script before the engine**: docs page.

## Interface
- **Own HTML**: `g.hud.html(id, html, { at })` stays, `g.ui.panel(html, { title })` waits in our frame, `g.ui.screen(html, { do })` without one (page `html`); or add to `g.ui.el`: it goes with the scene.
- **CSS**: `theme: { css: '.my{font-size:16t;padding:8u}' }`. `u` is the interface unit (1 px on a laptop, grows with the window), `t` a text size that stays readable. In inline styles: `calc(var(--g-u)*8px)`.
- **Theme values**: `--g-ink --g-paper --g-line --g-accent --g-accent-ink --g-good --g-warn --g-bad --g-font --g-title --g-round`; edges of the safe area `--g-top --g-right --g-bottom --g-left`. Classes: `ui-btn ui-main`, `ui-btn ui-minor`; those of the engine all begin with `ui-` or `geco-`. Icons: `g.ui.icon('heart')` gives HTML.
- **Buttons**: `data-f` on the element, then `el.addEventListener('pick', fn)` on it (the event does not bubble). In a panel every device reaches them; in `g.hud.html` only mouse and finger, so give the rest an action for it.

## Rounds and rules
- **What ends a round**: only `g.win()` and `g.lose()`, or `g.go`. How scenes begin, change and pause, and what stays: docs scenes.
- **Without entities**: keep your state in plain arrays, step it in `g.update`, draw it in `g.frame` (`THREE.InstancedMesh` in `g.scene`), blend steps with `g.alpha`.
- **Repeatable**: `g.range`, `g.pick`, `g.rng.next()` and `Math.random` in rules come from the seed. No `Date`, `performance.now` or `setTimeout`. A land, dungeon or model that comes out the same at every visit (`seed: 7`) also opens sooner from the second one on: the browser keeps it.
- **Own events**: `g.emit('wave', 3)`, `g.on('wave', (n) => …)`.
- **Physics**: `g.physics.world` (Rapier). **Sound**: `g.audio`.

## Changing the engine
- **Replace a part**: a plugin with the name of a built-in one takes its place (`g.plugins.map((p) => p.name)`). Copy its file from `engine/`, change it, pass it in.
- **Add to a class**: `Entity.prototype.panic = …` with `declare module 'geco/core/entity' { interface Entity { panic: number } }`.
