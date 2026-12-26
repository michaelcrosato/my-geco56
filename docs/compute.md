# Compute: work the graphics card does by itself
> A shader that draws nothing and fills pictures and lists: flowing heat, a field of a hundred thousand sparks, a pond of real waves. Only browsers with WebGPU have it: ask `g.render.gpu.card.kind === 'webgpu'` and show something simpler elsewhere. Only for looks: rules cannot read what the card made.

```ts
import { game, THREE, Work } from 'geco'
game({ title: 'Embers', play(g) {
  g.sky({ time: 'dusk' }); g.plane({ size: 40, mat: 'asphalt' }); const { gpu, pipeline } = g.render; if (gpu.card.kind !== 'webgpu') return
  // two pictures that take turns: each is made from the other
  const sheets = [0, 1].map((i) => gpu.pictures.sheet(`heat ${i}`, 128, 128, 'rgba16float', { storage: true })), at = { value: new THREE.Vector2(0.5, 0.5) }, was = { value: sheets[0] as THREE.Texture }
  const heat = new Work(gpu, { name: 'heat', uniforms: { at, was }, onto: { to: { sheet: sheets[1] } }, code: `#include globals
@compute @workgroup_size(8, 8) fn heat(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 128.0; var h = 0.0; for (var i = 0; i < 5; i++) { h += textureSampleLevel(was, wasS, uv + vec2f(f32(i % 3) - 1.0, f32(i / 2) - 1.0) / 128.0, 0).r; }
  h = h / 5.0 * 0.985 + smoothstep(0.06, 0.0, distance(uv, m.at)); textureStore(to, id.xy, vec4f(vec3f(h, h * h * 0.35, h * h * h * 0.05), 1));
}` })
  const glow = new THREE.MeshStandardMaterial({ color: '#181412', emissive: '#ffffff', emissiveIntensity: 2, emissiveMap: sheets[1] }); g.add(new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 4), glow), { pos: [0, 0.2, 6] })
  let n = 0; g.frame(() => { at.value.set(0.5 + Math.sin(g.time * 2) * 0.3, 0.5 + Math.cos(g.time * 3) * 0.3); const [a, b] = n++ % 2 ? sheets : [sheets[1], sheets[0]]; was.value = a; heat.onto.to.sheet = b; glow.emissiveMap = b; heat.run(16, 16) })
  g.onEnd(() => { heat.dispose(); for (const s of sheets) s.dispose() })   // what you made on the card stays there until you give it back
} })
```

- **`new Work(g.render.gpu, o)`**: `name`, `code` with one `@compute @workgroup_size(x, y, z) fn …`, and what it reads and writes. `work.run(x, y, z)` does it in so many groups once before the next picture; `ceil(size / workgroup)` groups cover a picture.
- **Reads**: `uniforms` as in every shader: numbers and vectors as `m.at`, pictures as `textureSampleLevel(was, wasS, uv, 0)`; `#include globals` and all other parts (page `shaders`).
- **Writes pictures**: `onto: { to: { sheet, mip: 0 } }`, in the code `textureStore(to, id.xy, colour)`. A sheet that is written needs `{ storage: true }` and one of `rgba16float`, `rgba8unorm`, `r32float`; `{ dim: '3d', layers: 32 }` makes a block. Any material can wear a sheet as its texture. The same sheet cannot be read and written at once: take two in turns, as above.
- **Writes lists**: `lists: { spots: { buffer, type: 'array<vec4f>', write: true } }`, buffers from `g.render.gpu.device.createBuffer(…)`.
- **In the middle of a picture**: `pipeline.stages.solid.push((p) => p.work(work, [16, 16]))` runs for every view once all that is solid has been drawn, with that eye, the sun's shadow and the depth: `#include behind, sun, lamps, before` gives `behindDepth(uv)`, `sunPlain(at, depth)`, `lampAt(i)`, `beforeAt(at)` (where a place was in the last picture). `stages.lit` comes before anything is drawn, `stages.late` before what is seen through (with `pipeline.needsCopy++` it can read the colours too: `behindColor(uv)`). The last picture itself (`colorBefore(uv)`, `depthBefore(uv)`) is kept while somebody asks for it: `pipeline.keeps.picture++`. In a picture without a last one (`p.anew`: the first, after a cut) do at once what else would gather over several: `p.work(work, groups, round)` with rounds 1, 2, 3.
- **When the scene ends** its stages, its `keeps` and `needsCopy` end with it. Sheets, works and buffers of your own do not: give them back in `g.onEnd` with `sheet.dispose()`, `work.dispose()`, `buffer.destroy()`, or every restart costs memory.
- A lost graphics card takes what you computed with it. Works, sheets and their lists come back by themselves, but empty: `g.on('card', () => …)` starts anew what gathers over many pictures.
