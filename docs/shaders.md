# Shaders and pictures from code
> The engine draws with WebGPU, so shaders are WGSL. Browsers without it get the same ones through WebGL2. Rather change a ready material than write one.

```ts
import { game, THREE, hook, Shader } from 'geco'
game({ title: 'Reactor', play(g) {
  g.sky({ time: 'dusk' }); g.plane({ size: 60, mat: 'asphalt' }); g.box({ size: [6, 0.6, 1], pos: [0, 0.3, 5] })
  // 1. a ready material, changed: it keeps light, shadows, air, snow and tint
  const heat = { value: 1 }, rod = hook(g.mat('#7d848c').clone(), { name: 'hot', uniforms: { heat }, surface: `s.glow += vec3f(1.0, 0.2, 0.03) * m.heat * smoothstep(0.5, 2.0, v.at.y);` })
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3), rod), { pos: [-2, 1.5, 6] })
  // 2. a picture painted by the graphics card, for any material
  const tiles = g.render.paint('tiles', 256, `fn paint(uv: vec2f, px: vec2f) -> vec4f { let q = abs(fract(uv * 4.0) - 0.5); return vec4f(mix(vec3f(0.1, 0.5, 0.6), vec3f(0.9), step(0.45, max(q.x, q.y))), 1); }`)
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), new THREE.MeshStandardMaterial({ map: tiles })), { pos: [4, 0.75, 7] })
  // 3. an effect over the whole picture; tMap is the picture so far
  g.render.over('scan lines', `fn paint(uv: vec2f, px: vec2f) -> vec4f { let c = textureSampleLevel(tMap, tMapS, uv, 0); return vec4f(c.rgb * (0.94 + 0.06 * sin(px.y * 2.0)), 1); }`)
  // 4. a shader all of your own: a bubble that shines at its rim and where it touches things
  const bubble = new Shader({ name: 'bubble', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color('cyan') } }, code: `
#include object, air, behind
struct In { position: vec3f, normal: vec3f, slot: u32 }
struct Vary { at: vec3f, n: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.at = place(o, in.position); v.n = face(o, in.normal); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let rim = pow(1.0 - abs(dot(normalize(g.eye - v.at), normalize(v.n))), 3.0); let gap = behindDepth(screenUv(v.clip)) - dot(v.at - g.eye, g.look);
  return vec4f(m.color * (rim + smoothstep(0.4, 0.0, gap)) * (1.0 - airAmount(v.at, g.eye)), 1);
}` })
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1.4, 48, 32), bubble), { pos: [1.5, 1, 5] })
  g.frame(() => { heat.value = 2 + Math.sin(g.time * 3) })
} })
```

## Values
- **Yours**: `uniforms: { heat: { value: 1 } }`. Numbers, vectors, colours and lists are `m.heat`, textures `textureSample(name, nameS, uv)`. A texture that comes later and is not flat: `{ value: null, as: 'cube' }` (`block`, `layers`, `depth`).
- **The engine's**: `g.time g.eye g.look g.sunDir g.sunColor g.wind g.rain g.cover` (snow, wetness), `g.viewProj g.view g.proj g.size g.texel`. Depth is 1 near and 0 far: `behindDepth` gives metres.
- **Switches**: `flags: { STEPS: 8, FINE: 1 }` gives `$STEPS` in the text and lines `#if FINE` … `#else` … `#endif`.

## Places of a hook
Each piece is lines that may use these names.

| Piece | For |
|---|---|
| `vertex` | a corner in the thing's own metres: `p`, `n`, `uv`, `c` (colour) |
| `world` | the same corner in the world: `w`, `wn` |
| `surface` | `s.albedo s.alpha s.normal s.rough s.metal s.glow s.ao s.coat s.leaf s.sheen`, before light and snow. `v.at` is the place in the world, `spot.flat` the plain normal, `spot.depth` metres ahead |
| `lit`, `end` | `color` after the light, after the air |
| `vary`, `attrs`, `defs` | `'heat: f32'` handed from corners to pixels as `v.heat`; an attribute read as `in.heat`; functions |
| `holes` | lines that set `s.alpha` for shadows, with `flags: { CUTS: 1 }` |

Hooks on one material add up; materials that share a hook share its shader. Long ones may be files: `import glow from './glow.wgsl'`.

## Library: `#include a, b`
`maths` wrap (GLSL's mod), lum, turn, dots · `noise` hash21, noise2, noise3, fbm2(p, layers), fbm3 · `object` thing, place, aim, face · `air` airAt, airAmount, through(color, at) · `open` openAt (0 under a roof), cloudAt · `wind` windAt, pushAt · `sun` sunPlain(at, depth) · `lamps` lampCount, lampAt, lampLight · `shade` ambient(n), mirror(dir, rough) · `mirrors` mirrored(at, view, n, n, rough, 1, px): light, share · `behind` behindColor(uv), behindDepth(uv), screenUv(v.clip), behindPlace(v.clip, v.at) (the place seen behind this pixel), standsOut(v.clip, v.at, up) (how many metres it stands above a mark on the ground).

## Coming from GLSL
- `let` stays, `var` changes. `select(no, yes, condition)` for `? :`. `atan2(y, x)`, `inverseSqrt`, `dpdx`. Fractions need a point: `2.0 * x`, `f32(i)`.
- Never write several letters at once: `p = vec3f(q, p.z)`. `&&` with `||` wants brackets.
- `textureSample` only in pixels, outside branches; elsewhere `textureSampleLevel(t, tS, uv, 0)`.
- `target`, `from`, `move`, `self`, `use`, `final` … are taken as names.
- y on screen and `uv` run from the top.

## Good to know
- `THREE.ShaderMaterial` and `onBeforeCompile` are GLSL and are not drawn; neither are transmission, bump and displacement maps, morph targets (a warning names them). The rest of three.js works: materials, `InstancedMesh`, `BatchedMesh`, `CanvasTexture`, `DataTexture`, `Points`, `Sprite`.
- **A colour, a flash or a glow for one thing** needs no shader: `mesh.paint = { tint: new THREE.Vector4(r, g, b, much), flash, fill }`, for one copy in a `BatchedMesh` `mesh.each[i] = { paint }`. `there: 0.5` leaves half of it, as a fine grid of holes; say `there: 1` from the start.
- **Drawn after everything solid**: `g.render.pipeline.late`, or a transparent material. As in three.js it hides what is drawn behind it later, and it is a surface for focus, beams and ink lines, unless you say `depthWrite: false`: glows and dust should. `material.userData.skin = true` makes a surface of what does not hide anything, such as water.
- **A scene photographed into a texture**: `g.render.pipeline.picture(scene, camera, new THREE.RenderTarget(512, 512))`.
- **Level of detail (LOD), instancing and culling are done for you**: a shape that is small in the picture or in a shadow gets fewer triangles, and of copies (`InstancedMesh`, `BatchedMesh`) only those in sight are drawn. A hook that moves corners keeps its shape whole, unless it says `alike: true`: neighbours move alike, as in the wind. `geometry.userData.counts = { myAttribute: 8 }`: this one matters more.
- **Costs**: `g.render.info` (calls, triangles, shaders, megabytes). **Pixels**: `await g.render.pixels()`.
- **Compute shaders**: page `compute`. `g.render.gpu.device` is the bare `GPUDevice`; WebGL2 stands in where `g.render.gpu.card.kind` is 'webgl2'.
