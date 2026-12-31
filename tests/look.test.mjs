// How landscapes are drawn: the ground cover on every device and lens, shadows, crowns in the way, depth, tints and the picture settings.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

test('grass and flowers reach every lens: an overhead camera far away sees the same meadow as a person, within the budget', async () => {
  for (const quality of ['low', 'high']) {
    const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', landmarks: false }), y = g.groundAt(0, 14); g.state.eye = () => g.camera.look([0, y + 1.7, 8], [0, y, 14], 58); g.state.iso = () => g.camera.look([0, y + 22, -12], [0, y, 14], 24); g.state.eye()`, { tool: { quality } })
    const see = (view) => s.eval(async (g, view) => { g.state[view](); await __geco.run(0.1); const w = g.state.w, i = g.render.info; return { calls: i.calls, tris: i.triangles, fields: w.fields.map((f) => f.triangles), mid: w.fields.map((f) => f.rings.findIndex((r) => r.n > 0)) } }, view)
    const eye = await see('eye'), iso = await see('iso'), most = quality === 'low' ? [80, 220000] : [160, 1000000]
    for (const [n, v] of [['eye', eye], ['iso', iso]]) { assert.ok(v.fields.every((t) => t > 0), `${quality} ${n}: a kind of plant is missing: ${v.fields}`); assert.ok(v.calls <= most[0] && v.tris <= most[1], `${quality} ${n}: ${v.calls} calls, ${v.tris} triangles`) }
    assert.ok(iso.mid.every((l) => l < 3), `${quality}: overhead, the plants are drawn as if they were far away: rings ${iso.mid}`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})

test('with WebGPU the card grows the meadow: it draws only plants in sight, grass stays down where somebody walked, and a lost card takes nothing along', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', size: 80, seed: 3, trees: 0, landmarks: false, water: false, paths: false }), y = g.groundAt(0, 14); g.camera.look([0, y + 1.7, 8], [0, y, 14], 58); g.box({ pos: [0, 14], size: [0.5, 1.7, 0.5], body: 'none', tag: 'walker' })`, { sees: true, page: { width: 240, height: 135 } })
  const read = () => s.eval(async (g) => {
    await __geco.run(0.1); const { device } = g.render.gpu, F = g.state.w.fields, take = async (from) => { const b = device.createBuffer({ size: from.size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), e = device.createCommandEncoder(); e.copyBufferToBuffer(from, 0, b, 0, from.size); device.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); return new Uint32Array(b.getMappedRange()) }
    const grown = []; for (const f of F) { const a = await take(f.beds.argsOn); let t = 0; for (let i = 0; i < a.length; i += 5) t += a[i] / 3 * a[i + 1]; grown.push([t, f.triangles]) }
    const map = await take(F[0].beds.sow.o.lists.trail.buffer); let down = 0; for (let i = 0; i < map.length; i += 2) if (map[i]) down++; return { grown, down }
  })
  const fair = ({ grown }) => { assert.ok(grown.every(([t]) => t > 0), `triangles of each kind: ${grown}`); const [t, about] = [0, 1].map((k) => grown.reduce((n, x) => n + x[k], 0)); assert.ok(t > about * 0.2 && t < about * 2, `${t} triangles drawn, about ${about} expected`) }
  await s.eval((g) => { g.find('walker').grounded = true }); const a = await read(); fair(a); assert.ok(a.down > 4, `${a.down} points of the map lie down`)
  await s.eval((g) => { const w = g.find('walker'); w.pos.x += 3; w._snap() }); const b = await read(); assert.ok(b.down > a.down * 1.5, `${b.down} after ${a.down}: what was trodden before still lies`)
  await s.eval((g) => g.render.lose()); const c = await read(); fair(c); assert.ok(c.down > 4 && c.down < b.down); await s.close()
})

test('mown grass is as thick as the meadow and a quarter as high, and nobody mows a land that has no lawn', async () => {
  const s = await play(`g.state.w = g.world({ biome: 'meadow', size: 80, seed: 3, trees: 0, landmarks: false, water: false, paths: false, lawn: 0.12 }); const y = g.groundAt(0, 14); g.camera.look([0, y + 1.7, 8], [0, y, 14], 58)`, { sees: true, page: { width: 240, height: 135 } })
  // What the card has grown nearest to the eye: how many blades, and how high they are.
  const read = () => s.eval(async (g) => {
    await __geco.run(0.1); const { device } = g.render.gpu, { beds } = g.state.w.fields[0], [plants,,, args] = beds.buffers, take = async (from, size) => { const b = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), e = device.createCommandEncoder(); e.copyBufferToBuffer(from, 0, b, 0, size); device.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); return new Uint32Array(b.getMappedRange()) }
    const half = (h) => { const e = (h >> 10) & 31, m = h & 1023; return e ? (1 + m / 1024) * 2 ** (e - 15) : m / 1024 * 2 ** -14 }, n = (await take(args, 40))[6], from = beds.sow.uniforms.uFirst.value.y, all = await take(plants, (from + n) * 40); let sum = 0; for (let i = from; i < from + n; i++) sum += half(all[i * 10 + 3] & 0xffff); return { n, tall: sum / n }
  })
  const meadow = await read(); await s.eval((g) => { g.state.w.lawn([0, 14], 16) }); const lawn = await read(); assert.ok(meadow.n > 200 && lawn.n > meadow.n * 0.7, `${lawn.n} blades after ${meadow.n}`); assert.ok(lawn.tall > 0.05 && lawn.tall < 0.2 && meadow.tall > lawn.tall * 2, `${lawn.tall} m after ${meadow.tall}`)
  assert.deepEqual(await s.errors(true), []); await s.close(); const t = await play(`g.world({ biome: 'meadow', size: 80, trees: 0 }).lawn([0, 0], 5)`); assert.match((await t.errors(true)).join(), /how high to leave the grass.*\n.*lawn: 0\.12/); await t.close()
})

test('no sky shines through the middle of a crown, however far away it stands and however coarse the picture', async () => {
  const s = await play(`g.sky({ time: 12, weather: 'clear', haze: 0 }); g.plane({ size: 300, mat: 'olive' }); g.prop('tree_oak_1', { pos: [0, 0] }); g.camera.look([0, 5.4, -46], [0, 5.4, 0], 26); Object.assign(g.render.pipeline.post, { grain: 0, bloom: 0 })`, { sees: true, page: { width: 320, height: 180 }, tool: { quality: 'high' } }); await s.run(0.2)
  const blue = () => s.eval(async (g) => { // pixels of the middle of the crown that are nearer to the sky than to leaves
    __geco.draw(); __geco.draw(); const { w, h, data } = await g.render.pixels(), at = (x, y) => { const p = g.render.toScreen(g.camera.three.position.clone().set(x, y, 0)); return [p.x / g.render.width * w, p.y / g.render.height * h] }, [x0, y0] = at(1.1, 6.1), [x1, y1] = at(-1.1, 4.7); let n = 0, sky = 0
    for (let y = Math.floor(Math.min(y0, y1)); y < Math.max(y0, y1); y++) for (let x = Math.floor(Math.min(x0, x1)); x < Math.max(x0, x1); x++) { const i = (y * w + x) * 4; n++; if (data[i + 2] > data[i + 1]) sky++ } return [sky / n, n]
  })
  const [far, n] = await blue(); assert.ok(n > 150, `${n} pixels`); assert.ok(far < 0.04, `through ${(far * 100).toFixed(0)} % of it`); await s.eval((g) => { g.render.pipeline.post.pixel = 3 }); await s.run(0.1); const [coarse] = await blue(); assert.ok(coarse < 0.06, `in a coarse picture through ${(coarse * 100).toFixed(0)} %`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a tree behind the camera casts its shadow into the picture when the sun is low, and costs nothing at noon', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'desert', trees: 0, details: 0, landmarks: false, sky: false }); g.sky({ time: 'noon', weather: 'clear' }); g.scatter('oak', { count: 1, from: [0, 0], r: 0.1 })`, { tool: { quality: 'high' } })
  const cast = (time, off) => s.eval(async (g, [time, off]) => { g.sky.set({ time }, 0.01); await __geco.run(0.2); const p = g.render.sun.position, l = Math.hypot(p.x, p.z), x = -p.x / l, z = -p.z / l, y = g.groundAt(0, 0) + 2; g.camera.look([x * off, y, z * off], [x * 30, y - 1, z * 30], 60); await __geco.run(0.1); let n = 0; for (const q of g.state.w.plants.crowd.groups.values()) for (const c of q.stand.copies.choices) if (c.shadow && c.frame === g.render.gpu.frame) n = Math.max(n, c.many.reduce((a, b) => a + b, 0)); return n }, [time, off])
  assert.equal(await cast(12, 18), 0); assert.equal(await cast(6.9, 12), 1); await s.close()
})

test('a crown between the eye and the player fades as a whole and comes back; trunk, shadow and body stay', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', size: 100, trees: 0, details: 0, landmarks: false, paths: false }); g.state.a = g.scatter('oak', { count: 1, from: [3, -3], r: 0.05 }).items[0]; g.state.b = g.scatter('oak', { count: 1, from: [20, -4], r: 0.05, tag: 'tree' }); g.character('knight_m', { control: true, pos: [3, 1], camera: { mode: 'iso', yaw: 0, distance: 14, pitch: 0.7, fov: 40 } })`)
  const look = () => s.eval((g) => { const t = g.find('tree'), { item } = g.state.a, { stand } = item.group; let shade = 0; for (const c of stand.copies.choices) if (c.shadow && c.frame === g.render.gpu.frame) shade += c.many.reduce((a, b) => a + b, 0); return { left: stand.out.get(item.index)?.k ?? 1, prop: t.slot.left?.k ?? 1, shade, solid: !!g.state.a.body, aside: stand.aside.flatMap((l) => l.meshes).filter((m) => m.visible && m.count).length } })
  await s.run(0.5); let r = await look(); assert.equal(r.left, 0, 'the oak before the player keeps its crown'); assert.ok(r.aside > 0 && r.shade > 0 && r.solid); assert.equal(r.prop, 1)
  await s.eval((g) => { const h = g.player.entity; h.pos.set(20, g.groundAt(20, 1), 1); h._snap() }); await s.run(1.4); r = await look(); assert.equal(r.left, 1, 'its crown came back'); assert.equal(r.prop, 0, 'a tagged tree makes way too')
  // from above also when it only hangs in beside the lens: half a metre is not enough room, three are
  assert.deepEqual(await s.eval((g) => { const V = g.batches.veil, e = V.eyes[0], c = { y: 0, r: 2, h: 2, base: 0 }, side = e.look.clone().cross({ x: 0, y: 1, z: 0 }).normalize(), at = (d) => { const p = e.at.clone().addScaledVector(side, 2 + d).addScaledVector(e.look, -0.5); return V.hides([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.x, p.y, p.z, 1], 0, c) }; return [at(2) > 0, at(6) > 0] }), [true, false], 'leaves beside the lens')
  // not at a stroke: a quarter of a second
  const half = await s.eval(async (g) => { g.batches.veil.hides = () => 0; const seen = []; for (let i = 0; i < 24; i++) { await __geco.run(1 / 60); seen.push(g.find('tree').slot.left?.k ?? 1) } return seen }); assert.ok(half.some((v) => v > 0.2 && v < 0.8) && half.at(-1) === 1, half.map((v) => v.toFixed(2)).join(' ')); assert.deepEqual(await s.errors(), []); await s.close()
})

test('from behind only the leaves on the line of sight make way: he is seen, and the tree still stands', async () => {
  const s = await play(`g.sky({ time: 12, weather: 'clear', haze: 0 }); g.plane({ size: 300, mat: 'olive' }); g.prop('tree_oak_1', { pos: [0, -2.2], body: 'none', shadow: false, tag: 'oak' }); g.character('knight_m', { control: true, pos: [0, 0.6], camera: { mode: 'third', yaw: 0, pitch: 0.75, distance: 6 }, habits: false }); Object.assign(g.render.pipeline.post, { grain: 0, bloom: 0 })`, { sees: true, page: { width: 320, height: 180 }, tool: { quality: 'high' } }); await s.run(1)
  // How much of the picture is other than without the tree: in the middle, where he stands, and round it.
  const shot = () => s.eval(async (g) => { g.render.pipeline.cut?.(); __geco.draw(); __geco.draw(); const { w, h, data } = await g.render.pixels(); return { w, h, data: Array.from(data) } }), full = await shot(), at = await s.eval((g) => { const p = g.player.entity.pos, q = g.render.toScreen(p.clone().setY(p.y + 1.1)); return [q.x / g.render.width, q.y / g.render.height] })
  await s.eval((g) => { g.find('oak').visible = false }); await s.run(0.1); const bare = await shot(), part = (inside) => { let n = 0, off = 0; for (let y = 0; y < full.h; y++) for (let x = 0; x < full.w; x++) { const near = Math.hypot((x / full.w - at[0]) * 16, (y / full.h - at[1]) * 9) < 1.1; if (near !== inside) continue; n++; const i = (y * full.w + x) * 4; if (Math.abs(full.data[i] - bare.data[i]) + Math.abs(full.data[i + 1] - bare.data[i + 1]) + Math.abs(full.data[i + 2] - bare.data[i + 2]) > 60) off++ } return off / n }
  assert.ok(part(true) < 0.25, `leaves hide ${(part(true) * 100).toFixed(0)} % of him`); assert.ok(part(false) > 0.12, `of the tree only ${(part(false) * 100).toFixed(0)} % of the picture is left`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('with an overhead camera the wood keeps off the near side of paths and sites; other views and what a game plants stay as they are', async () => {
  const count = async (camera) => { const s = await play(`const w = g.state.w = g.world({ biome: 'forest', landmarks: false, flat: [{ at: [18, 20], r: 8 }], seed: 4 }); g.state.own = g.scatter('oak', { count: 2, from: [18, 9], r: 7 }).count; g.state.n = w.plants.taken.length; g.character('knight_m', { control: true, pos: [18, 20], camera: ${camera} })`); const r = await s.eval((g) => ({ gone: g.state.n - g.state.w.plants.taken.length, own: g.state.own })); assert.deepEqual(await s.errors(), []); await s.close(); return r }
  const third = await count(`'third'`), iso = await count(`{ mode: 'iso', yaw: 0 }`); assert.equal(third.gone, 0); assert.ok(iso.gone > 5, `only ${iso.gone} trees made room`); assert.ok(iso.own > 0)
})

/** Average colour of a part of the picture, each channel 0..1, and how much its brightness varies. */
const patch = async (s, x, y, w, h) => { const { data, info } = await sharp(await s.page.screenshot()).extract({ left: x, top: y, width: w, height: h }).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let r = 0, g = 0, b = 0, q = 0; const n = info.width * info.height; for (let i = 0; i < data.length; i += 3) { r += data[i]; g += data[i + 1]; b += data[i + 2]; q += ((data[i] + data[i + 1] + data[i + 2]) / 3) ** 2 } r /= n; g /= n; b /= n; const m = (r + g + b) / 3; return { r: r / 255, g: g / 255, b: b / 255, l: m / 255, vary: Math.sqrt(Math.max(0, q / n - m * m)) / 255 } }

test('a tint keeps light and shade, a flash lies over them, and both end', async () => {
  const s = await play(`g.sky({ indoor: '#14141a' }); g.plane({ size: [40, 0, 40], mat: '#333' }); g.light({ pos: [3, 3, 2], color: '#ffffff', power: 1.5, range: 12 }); g.box({ pos: [0, 1, 6], size: 2, mat: '#c8c0b0', tag: 'b' }); g.box({ pos: [60, 1, 6], size: 2, tag: 'far' }); g.camera.look([0, 1, 0], [0, 1, 6], 40)`, { config: 'post: { local: 0 }', page: { width: 640, height: 360 } , sees: true })
  const at = (fn) => s.eval(new Function('g', `const b = g.find('b'); ${fn}; return __geco.run(0.02)`)).then(() => patch(s, 280, 140, 80, 80)); await s.run(0.5)
  const plain = await at(''), red = await at(`b.tint('#ff2020')`), dark = await at(`b.tint('#ff2020'); g.lamps = g.render.lamps.slice(); for (const l of g.render.lamps) l.enabled = false`)
  assert.ok(red.r > red.g * 2 && red.r > 0.2, JSON.stringify(red)); await s.run(0.4); const night = await patch(s, 280, 140, 80, 80); assert.ok(night.l < red.l * 0.6, `tinted things go dark with the lamp: ${night.l} of ${red.l}`); void dark
  const flash = await at(`b.flash('#ffffff', 0.9, 0.1)`); assert.ok(flash.l > night.l * 2.5, `${flash.l} of ${night.l}`); await s.run(0.25); const after = await patch(s, 280, 140, 80, 80); assert.ok(Math.abs(after.l - night.l) < 0.04, 'the flash is over, the tint is not lost'); assert.ok(after.r > after.g)
  await at(`for (const l of g.render.lamps) l.enabled = true; b.tint(null)`); await s.run(0.5); const back = await patch(s, 280, 140, 80, 80); assert.ok(Math.abs(back.l - plain.l) < 0.03 && Math.abs(back.r - plain.r) < 0.03); assert.deepEqual(await s.errors(), []); await s.close()
})

for (const [where, sky] of [['outdoors', `g.sky({ time: 'noon', weather: 'clear' })`], ['in a room', `g.sky({ indoor: '#8a8580' }); g.light({ pos: [2, 4, 1], power: 2, range: 16 })`]]) test(`wear ages things of every make ${where}, stays on them when they move, and can be undone`, async () => {
  const s = await play(`${sky}; g.plane({ size: [40, 0, 40], mat: '#777' }); g.state.car = g.model((m) => { m.paint('#d02818'); m.box(2.4, 2, 2).at(0, 1, 0) }).put({ pos: [0, 6], tag: 'own', body: 'kinematic' }); g.prop('barrel', { pos: [4, 6], tag: 'prop' }); g.camera.look([0, 1.2, 0], [0, 1, 6], 40); g.state.says = []; try { g.find('own').wear(3) } catch (e: any) { g.state.says.push(e.message) }`, { page: { width: 640, height: 360 } , sees: true })
  await s.run(0.4); const fresh = await patch(s, 270, 130, 100, 100); await s.eval((g) => { g.find('own').wear(0.9); g.find('prop').wear(0.6) }); await s.run(0.1); const old = await patch(s, 270, 130, 100, 100)
  assert.ok(old.vary > fresh.vary + 0.02, `no stains: ${old.vary} after ${fresh.vary}`); assert.ok(old.r - old.b < (fresh.r - fresh.b) * 0.8, 'the paint is faded')
  const spot = () => s.eval((g) => { const m = g.find('own'), u = []; m.object.traverse((o) => { const h = o.material?.hooks?.find((h) => h.name === 'age'); if (h) u.push(h.uniforms.wearM.value) }); const v = new (m.pos.constructor)(m.pos.x + 0.5, 1, m.pos.z).applyMatrix4(u[0]); return v.toArray().map((x) => Math.round(x * 100) / 100) }); const a = await spot(); await s.eval((g) => { g.find('own').pos.x += 7 }); await s.run(0.1); assert.deepEqual(await spot(), a)
  await s.eval((g) => { g.find('own').pos.x -= 7; g.find('own').wear(0) }); await s.run(0.2); const again = await patch(s, 270, 130, 100, 100); assert.ok(Math.abs(again.vary - fresh.vary) < 0.01); assert.match((await s.eval((g) => g.state.says))[0], /0 is new/); assert.deepEqual(await s.errors(), []); await s.close()
})

test('what a scene does to the picture ends with the scene; the look and the settings of the game stay', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Post', look: 'storybook', post: { bloom: 0.77 }, play(g) { const p = g.render.pipeline.post; g.state.start = [p.saturation, p.vignette, p.bloom, p.warmth]; g.update(() => { p.saturation = 0.2; p.vignette = 0.9; p.bloom = 0.1; p.shadows[0] = 1 }) }, scenes: { cave(g) { g.look('horror', { vignette: 0.33 }) }, hill() {} } })`)
  const post = () => s.eval((g) => { const p = g.render.pipeline.post; return [p.saturation, p.vignette, p.bloom, p.warmth, p.shadows[0]].map((v) => Math.round(v * 100) / 100) }), go = (n) => s.eval(async (g, n) => { await g._enter(n, {}); await __geco.run(0.05) }, n)
  const start = (await s.eval((g) => g.state.start)).map((v) => Math.round(v * 100) / 100); assert.equal(start[2], 0.77); await s.run(0.1); assert.equal((await post())[0], 0.2)
  await go('hill'); assert.deepEqual((await post()).slice(0, 4), start); assert.equal((await post())[4], 0.47); await go('cave'); assert.equal((await post())[1], 0.33); await go('hill'); assert.deepEqual((await post()).slice(0, 4), start); assert.equal(await s.eval((g) => g.render.lookName), 'storybook'); await s.close()
})

test('the backdrop fades by itself for the side camera and where a device cannot blur, and leaves the play layer alone', async () => {
  const body = (extra) => `g.sky({ time: 'noon', weather: 'clear', haze: 0 }); g.plane({ size: [200, 0, 200], mat: '#888' }); const h = g.ball({ pos: [0, 1.4, 0], r: 0.1, body: 'none' }); ${extra}; g.after(0.2, () => { const c = g.camera, s = Math.sin(c.yaw), z = Math.cos(c.yaw); g.box({ pos: [-z * 2, 1.8, s * 2], size: 1.6, mat: '#d02020', tag: 'near' }); g.box({ pos: [s * 24 + z * 7, 7, z * 24 - s * 7], size: 12, mat: '#d02020', tag: 'far' }) })`
  const take = async (extra, config = '', quality = 'low') => { const s = await play(body(extra), { config, page: { width: 640, height: 360 }, tool: { quality } , sees: true }); await s.run(0.6); const r = await s.eval((g) => ({ back: g.render.pipeline.backdrop, at: ['near', 'far'].map((n) => { const p = g.render.toScreen(g.find(n).pos); return [Math.round(p.x) - 6, Math.round(p.y) - 6] }) })), [near, far] = [await patch(s, ...r.at[0], 12, 12), await patch(s, ...r.at[1], 12, 12)]; assert.deepEqual(await s.errors(), []); await s.close(); return { back: r.back, near: near.r - near.b, far: far.r - far.b } }
  const side = await take(`g.camera.follow(h, 'side')`), off = await take(`g.camera.follow(h, 'side')`, `post: { backdrop: 0 }`); assert.equal(side.back, 0.5); assert.equal(off.back, 0)
  assert.ok(off.far > 0.12 && side.far < off.far * 0.8, `behind: ${side.far} of ${off.far}`); assert.ok(Math.abs(side.near - off.near) < 0.03, `in the play layer: ${side.near} of ${off.near}`)
  const view = `g.camera.look([0, 2, -14], [0, 1.4, 0], 40)`, blur = `post: { dof: 0.6 }`; assert.ok((await take(view, blur)).back > 0.6); assert.equal((await take(view, blur, 'medium')).back, 0); assert.equal((await take(view)).back, 0)
})

test('lava and crystals light the ground beside them, follow what is dug or mined, and light who stands there', async () => {
  const s = await play(`g.world({ biome: 'meadow', time: 'night', trees: 0, details: 0, grass: 0, landmarks: false, paths: false, water: false, flat: [{ at: [0, 0], r: 60 }] }); g.scatter('crystal', { count: 1, from: [-20, 0], r: 0.05, tag: 'gem' }); g.character('knight_m', { control: true, pos: [9, 0], rot: 0 })`)
  const at = (x, z) => s.eval((g, [x, z]) => { const t = g.land.terrain, k = (Math.round(t.at(z)) * t.N + Math.round(t.at(x))) * 4, d = t.shine; return Math.max(d[k], d[k + 1], d[k + 2]) }, [x, z])
  await s.run(0.5); const gem = await s.eval((g) => { const p = g.find('gem').pos; return [p.x, p.z] }); assert.ok(await at(gem[0] + 1, gem[1]) > 40, 'crystals shine'); assert.equal(await at(20, 0), 0)
  await s.eval((g) => { g.water({ kind: 'lava', area: { at: [14, 0], r: 4 } }) }); await s.run(0.6); const edge = await s.eval((g) => { const w = g.water.all[0]; return 14 - w.shore.reach(Math.PI) })
  const near = await at(edge - 1, 0), far = await at(edge - 5, 0); assert.ok(near > far && far > 0, `${near} beside the lava, ${far} four metres on`); assert.equal(await at(edge - 12, 0), 0); assert.ok(await s.eval((g) => g.render.lamps.some((l) => l.alive && l.enabled && l.power > 0.3)), 'a lamp for the people')
  await s.eval((g) => { g.find('gem').remove() }); await s.run(0.5); assert.equal(await at(gem[0] + 1, gem[1]), 0, 'a crystal that is gone shines no more'); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a side view is a stage: nothing wild and tall stands before the hero, whatever the game planted stays', async () => {
  const body = (mode) => `const w = g.world({ biome: 'forest', landmarks: false }); g.state.oaks = g.scatter('oak', { count: 3, from: [30, 7], r: 6 }).items.filter((t) => t.z > 0 && t.z < 14).length; g.character('ranger_f', { control: true, pos: [0, 0], camera: '${mode}' })`
  const count = (s) => s.eval((g) => { const r = g.render.rigs[0], dx = Math.sin(r.yaw), dz = Math.cos(r.yaw); let wild = 0, own = 0; for (const t of g.land.plants.taken) { if (!t.item) continue; const a = t.x * dx + t.z * dz, m = t.item.group.mat, o = t.item.index * 16; if (a > -14 && a < 0 && t.item.group.kind.radius * Math.hypot(m[o + 4], m[o + 5], m[o + 6]) > 1) t.wild ? wild++ : own++ } return { wild, own, planted: g.state.oaks } })
  const s = await play(body('side')); await s.run(0.6); const side = await count(s); await s.close(); const t = await play(body('third').replace("camera: 'third'", "camera: { mode: 'third' }")); await t.run(0.6); await t.eval((g) => { g.render.rigs[0].yaw = Math.PI }); const third = await count(t); await t.close()
  assert.equal(side.wild, 0); assert.ok(side.planted > 0); assert.equal(side.own, side.planted); assert.ok(third.wild > 10, `a third person view keeps its wood: ${third.wild}`)
})

test('firelight on red things is orange, not red, and red things stay red by day', async () => {
  const shot = async (body, x, y) => { const s = await play(body, { page: { width: 640, height: 360 } , sees: true }); await s.run(0.6); const p = await patch(s, x, y, 40, 20); await s.close(); return p }
  const floor = `g.plane({ size: [30, 0, 30], mat: '#8a2c14' }); g.camera.look([0, 4, -5], [0, 0, 1], 45)`
  const fire = await shot(`g.sky({ indoor: '#08080a' }); ${floor}; g.light({ pos: [0, 1, 1], color: '#ffb066', power: 2.4, range: 12 })`, 300, 170), day = await shot(`g.sky({ time: 'noon', weather: 'clear' }); ${floor.replace('#8a2c14', '#c81818')}`, 300, 170)
  assert.ok(fire.r > 0.5 && fire.g > fire.r * 0.5 && fire.b < fire.g, `fire: ${JSON.stringify(fire)}`); assert.ok(day.g < day.r * 0.45, `day: ${JSON.stringify(day)}`)
})

test('someone in dark clothes can be made out at night and from far away', async () => {
  const see = async (time, cam) => { const s = await play(`g.world({ biome: 'meadow', time: '${time}', trees: 0, landmarks: false, details: 0, grass: 0 }); const h = g.character('ranger_f', { pos: [0, 0], rot: 3.1 }); h.anim.speed = 0; ${cam}`, { page: { width: 960, height: 540 } , sees: true }); await s.run(0.8); const [x, y, k] = await s.eval((g) => { const h = g.entities.find((e) => e.height > 1), up = (y) => { const p = h.pos.clone(); p.y += y; return g.render.toScreen(p) }, a = up(0.8), b = up(1.5); return [a.x, a.y, Math.max(4, Math.abs(a.y - b.y) * 0.25)].map(Math.round) }); const p = await patch(s, x - (k >> 1), y - k, k, k); await s.close(); return p.l }
  const night = await see('night', `g.camera.look([0, g.groundAt(0, 0) + 1.8, -4], [0, g.groundAt(0, 0) + 1, 0], 45)`), far = await see('noon', `g.camera.look([10, g.groundAt(0, 0) + 14, -10], [0, g.groundAt(0, 0) + 0.8, 0], 30)`)
  assert.ok(night > 0.075, `at night ${night}`); assert.ok(far > 0.2, `from far away ${far}`)
})
