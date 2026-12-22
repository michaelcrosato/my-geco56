# Reaching under the engine
> Everything is open: three.js, physics, sound, the page. Extend or replace any part with a plugin.

```ts
import { game, THREE, type Plugin } from 'geco'
const wind: Plugin = {
  name: 'my-wind',
  install(g) { (g as any).gust = (n: number) => { /* add your own methods to g */ } },
  tick(g, dt) { /* every step: rules */ }, frame(g, dt) { /* every picture: looks */ }, sceneStart(g) {}, sceneEnd(g) { /* clean up */ },
}
game({ title: 'Kites', plugins: [wind], play(g) {
  const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 120, 16), g.mat('gold'))
  const e = g.add(m, { pos: [0, 2, 0], body: 'dynamic', shape: 'hull' })   // your object as an entity
  g.scene.add(new THREE.AxesHelper(2))                                      // or straight into the scene
} })
```
- **Replace a part**: a plugin with the same name as a built-in one takes its place (`g.plugins.map((p) => p.name)`). The sources are in `engine/`, small and readable: copy one, change it, pass it in.
- **three.js**: `g.scene`, `g.render.gl` (WebGLRenderer), `g.camera.three`, `e.object`. Your own materials get the engine's air, wind and tint by themselves; a hand-written ShaderMaterial can `...globalUniforms()` and use `GLOBAL_PARS`.
- **The picture**: `g.render.pipeline.post` holds every number of the final image; change any of them at any time. `g.render.pipeline.late` is drawn after everything solid and may read its colour and depth.
- **Physics**: `g.physics.world` (Rapier). **Sound**: `g.audio`. **Page**: `g.root` is the element everything lives in; add HTML with `g.hud.html`.
- **Any npm library** you install in the game's folder can be imported; it is packed into the file. It must not load anything from the network.
- **Steps and pictures**: rules run at exactly 60 steps a second, whatever the screen does. Random numbers in rules come from the game's seed, `Math.random` included, so a run can be repeated. Keep `Date`, `performance.now` and `setTimeout` out of rules; use `g.time` and `g.after`.
- **Files**: a game may have as many `.ts` files as you like beside `main.ts`.
