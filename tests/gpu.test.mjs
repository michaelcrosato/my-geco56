// The renderer itself: what a game may do with shaders, pictures and geometries, both ways of drawing, and a graphics card that goes away.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { play } from './harness.mjs'
import { openGame } from '../tools/browser.mjs'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { glsl, mistake } from '../tools/wgsl.mjs'

const SMALL = { sees: true, page: { width: 240, height: 135 } }
/** Mean of all numbers of the picture, and how far two pictures lie apart. */
const looks = (s) => s.eval(async (g) => { const { w, h, data } = await g.render.pixels(), at = (x, y) => [...data.slice((Math.floor(y * h) * w + Math.floor(x * w)) * 4, (Math.floor(y * h) * w + Math.floor(x * w)) * 4 + 3)]; let sum = 0; for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum += data[i]; return { mean: sum / (w * h * 3), middle: at(0.5, 0.5), left: at(0.25, 0.5), right: at(0.75, 0.5), all: Array.from(data.filter((_, i) => i % 64 < 3)), info: g.render.info } })
const apart = (a, b) => a.all.reduce((n, x, i) => n + Math.abs(x - b.all[i]), 0) / a.all.length
const STILL = `g.render.pipeline.post.grain = 0; g.camera.look([0, 1.6, -4], [0, 1, 0], 60)`

test('a game draws the same with WebGL2 where a browser has no WebGPU: lamps, shadows, glass, copies, shaders of its own', async () => {
  const code = `g.sky({ time: 'dusk', weather: 'clear' }); g.plane({ size: 30, mat: '#777777' }); ${STILL}
    g.light({ pos: [1.5, 1.6, -1], color: '#ffaa55', power: 2 }); g.box({ pos: [-1.2, 0.5, 0.5], mat: '#cc3322' })
    const many = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), new THREE.MeshStandardMaterial({ color: '#66aa44' }), 12); for (let i = 0; i < 12; i++) many.setMatrixAt(i, new THREE.Matrix4().setPosition(i * 0.4 - 2.2, 0.3, 2)); many.castShadow = true; g.scene.add(many)
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.05), new THREE.MeshStandardMaterial({ color: '#88ccff', transparent: true, opacity: 0.4 })), { pos: [0.3, 0.7, -1] })
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), hook(new THREE.MeshStandardMaterial({ color: '#333333' }), { name: 'warm', uniforms: { heat: { value: 0.6 } }, surface: 's.glow += vec3f(1.0, 0.3, 0.1) * m.heat * step(0.5, fract(v.at.y * 4.0));' })), { pos: [1.2, 0.5, 0.6] })`, out = []
  for (const webgl of [false, true]) { const s = await play(code, { ...SMALL, imports: 'hook', tool: { webgl } }); await s.run(0.3); assert.equal(await s.eval((g) => g.render.gpu.card.kind), webgl ? 'webgl2' : 'webgpu'); out.push(await looks(s)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close() }
  assert.ok(out[0].mean > 10 && apart(...out) < 1.5, `mean ${out[0].mean} and ${out[1].mean}, apart ${apart(...out)}`); assert.deepEqual([out[1].info.calls, out[1].info.triangles], [out[0].info.calls, out[0].info.triangles])
})
test('a see-through thing throws a shadow if it is told to, the panes of something solid do not', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.plane({ size: 30, mat: '#999999' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 9, -0.1], [0, 0, 0], 40); const glass = () => new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.1, side: 2 }), panes = new THREE.PlaneGeometry(1, 1); panes.addGroup(0, 6, 1)
    g.state.flat = [[2, true, glass()], [0, false, glass()], [-2, true, [new THREE.MeshStandardMaterial(), glass()], panes]].map(([x, own, mat, geo]: any) => { const m = new THREE.Mesh(geo ?? new THREE.PlaneGeometry(1, 1), mat); m.rotation.x = -Math.PI / 2; m.castShadow = own; m.position.x = x; g.scene.add(m); return m })`, SMALL)
  await s.run(0.1); await s.eval((g) => { const d = g.render.sun.position; for (const m of g.state.flat) m.position.set(m.position.x + d.x / d.y * 30, 30, d.z / d.y * 30) }); await s.run(0.1) // high above the eye: only their shadows lie in the picture
  const [told, not, pane, free] = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); return [2, 0, -2, 1].map((x) => { const q = g.render.toScreen(g.camera.three.position.clone().set(x, 0, 0)); return data[(Math.floor(q.y / g.render.height * h) * w + Math.floor(q.x / g.render.width * w)) * 4 + 1] }) })
  assert.ok(told < free - 25, `in its shadow ${told}, beside it ${free}`); assert.ok(Math.abs(not - free) < 12 && Math.abs(pane - free) < 12, JSON.stringify({ told, not, pane, free })); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('the sun shines through leaves, and through all that is cut out of a thin sheet', async () => {
  const s = await play(`${STILL}; g.sky({ time: 16, weather: 'clear' }); const full = g.render.paint('full', 4, 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(1); }')
    g.state.sheets = [0.5, 0].map((alphaTest, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#557733', map: full, alphaTest, side: 2 })); m.userData.x = i * 1.2 - 0.6; g.scene.add(m); return m })`, SMALL)
  await s.run(0.1); await s.eval((g) => { const d = g.render.sun.position.clone().normalize(), up = g.scene.up; for (const m of g.state.sheets) { m.lookAt(d); m.position.crossVectors(up, d).normalize().multiplyScalar(m.userData.x) } g.camera.look(d.multiplyScalar(-2.6), [0, 0, 0], 50) }); await s.run(0.1) // seen from where the sun does not shine
  const [leaf, board] = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); return g.state.sheets.map((m) => { const q = g.render.toScreen(m.position), i = (Math.floor(q.y / g.render.height * h) * w + Math.floor(q.x / g.render.width * w)) * 4; return [...data.slice(i, i + 3)] }) })
  assert.ok(leaf[1] > board[1] * 1.25 && leaf[1] > leaf[2] * 1.5, `a leaf ${leaf}, a board ${board}`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
for (const webgl of [false, true]) test(`what one looks through covers what lies behind it, shows both its sides, and has ink lines round it (${webgl ? 'WebGL2' : 'WebGPU'})`, async () => {
  const s = await play(`${STILL}; Object.assign(g.render.pipeline.post, { ink: 1, vignette: 0, bloom: 0 }); g.camera.look([0, 1, -4], [0, 1, 0], 60); const flat = (o: object) => new THREE.MeshBasicMaterial({ fog: false, ...o }), put = (m: THREE.Mesh, x: number, z: number) => { m.position.set(x, 1, z); m.rotation.y = Math.PI; g.scene.add(m) }
    // two squares in one shape: the near one, red, comes first in the list, the far one, green, after it
    const two = (turned: boolean) => { const at: number[] = [], color: number[] = []; for (const [z, c, back] of [[0, [1, 0, 0], false], [-0.5, [0, 1, 0], turned]] as any) for (const [x, y] of back ? [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { at.push(x * 0.4, y * 0.4, z); color.push(...c) } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); return q }
    put(new THREE.Mesh(new THREE.PlaneGeometry(9, 9), flat({ color: '#000000' })), 3.5, 2); put(new THREE.Mesh(new THREE.PlaneGeometry(9, 9), flat({ color: '#bbbbbb' })), -5.5, 2)
    put(new THREE.Mesh(two(false), flat({ vertexColors: true, transparent: true })), 0, 0); put(new THREE.Mesh(two(true), flat({ vertexColors: true, transparent: true, opacity: 0.5, side: 2 })), 1.2, 0); put(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), flat({ color: '#bbbbbb', transparent: true, opacity: 0.9 })), -1.8, 0)`, { ...SMALL, tool: { webgl } })
  await s.run(0.2); const [solid, both, line, wall] = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(), at = (x, y = 1) => { const q = g.render.toScreen(g.camera.three.position.clone().set(x, y, 0)), i = (Math.floor(q.y / g.render.height * h) * w + Math.floor(q.x / g.render.width * w)) * 4; return [...data.slice(i, i + 3)] }, row = Array.from({ length: 60 }, (_, i) => at(-1.8 + i * 0.01 + 0.1)[1]); return [at(0), at(1.2), Math.min(...row), at(-1.8)[1]] })
  assert.ok(solid[0] > 120 && solid[1] < 60, `the near square hides the far one: ${solid}`); assert.ok(both[0] > 60 && both[1] > 40 && both[0] > both[1] * 1.2, `both are seen, the near one stronger: ${both}`); assert.ok(line < wall * 0.7, `a line round it: ${line} beside ${wall}`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('the fallback copies one buffer into another, as shapes that grow need it', async () => {
  const s = await play(`g.sky()`, { ...SMALL, tool: { webgl: true } }), got = await s.eval((g) => {
    const { device: d, card } = g.render.gpu, make = () => d.createBuffer({ size: 16, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }), a = make(), b = make(), e = d.createCommandEncoder(); d.queue.writeBuffer(a, 0, new Uint16Array([1, 2, 3, 4, 5, 6, 7, 8])); e.copyBufferToBuffer(a, 0, b, 4, 8); d.queue.submit([e.finish()])
    const gl = card.canvas.getContext('webgl2'), out = new Uint16Array(8); gl.bindBuffer(gl.COPY_READ_BUFFER, b.gl); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out); return [gl.getError(), ...out]
  }); assert.deepEqual(got, [0, 0, 0, 1, 2, 3, 4, 0, 0]); await s.close()
})
for (const webgl of [false, true]) test(`the picture comes back when the graphics card is lost (${webgl ? 'WebGL2' : 'WebGPU'})`, async () => {
  const s = await play(`g.sky({ time: 'afternoon' }); g.plane({ size: 30, mat: 'brick_old' }); ${STILL}; g.box({ pos: [0, 0.5, 0], mat: '#cc3322' })
    const t = g.render.paint('stripes', 64, 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(step(0.5, fract(uv.x * 4.0)), 0.6, 0.2, 1); }'); g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: t })), { pos: [1.6, 0.5, 0] })`, { ...SMALL, tool: { webgl } })
  await s.run(0.2); const was = await looks(s); await s.eval(async (g) => { await g.render.lose(); await g.assets.settled() }); await s.run(0.1); const now = await looks(s)
  assert.ok(was.mean > 40 && apart(was, now) < 2, `mean ${was.mean} before, ${now.mean} after, apart ${apart(was, now)}`); assert.deepEqual(await s.errors(), []); assert.equal(await s.eval(() => document.querySelectorAll('.geco-lost').length), 0)
  // Whoever takes a picture in that very moment gets the game, not the notice that the picture stopped. Whoever comes when there is another card already gets it too: while the tools hold time nothing else would have drawn on that one.
  const seen = async () => (await sharp(await s.page.screenshot()).stats()).channels.slice(0, 3).map((c) => c.mean), before = await seen()
  for (const [when, lose] of [['in the middle of it', (g) => { void g.render.lose() }], ['with the next card', (g) => g.render.lose()]]) { await s.eval(lose); const after = await seen(); assert.ok(before.every((v, i) => v > 20 && Math.abs(v - after[i]) < 2), `${before} before, ${after} ${when}`) }
  assert.equal(await s.eval((g) => { const b = g.render.gpu.device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }); void g.render.lose(); return b.mapAsync(GPUMapMode.READ).then(() => 'a picture', () => 'nothing') }), 'nothing', 'whoever asks a card that is lost for what it has drawn gets no black picture'); await s.close()
})
test('pictures packed on the card take a quarter of the room and look the same', async () => {
  const code = `${STILL}; g.render.pipeline.post.auto = 0; g.sky({ time: 'noon', clouds: 0, wind: 0 }); g.plane({ size: 30, mat: 'brick_old' })`, out = []; for (const pack of [false, true]) { const s = await play(code, { ...SMALL, tool: { pack } }); await s.run(0.1); out.push({ ...await looks(s), at: await s.eval((g) => { const P = g.render.gpu.pictures, t = g.assets.texture('brick_old/color'), p = P.use(t).tex; return { format: p.format, bytes: P.bytes, side: p.width } }) }); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close() }
  const [a, b] = out; assert.match(b.at.format, /^(bc7|astc)/); assert.equal(a.at.format, 'rgba8unorm-srgb'); assert.ok(b.at.side >= a.at.side, 'at least as sharp'); assert.ok(apart(a, b) < 3, `apart ${apart(a, b)}`)
  // Who plays does not wait for the packer: at first the textures lie there as they came, and are packed while the game runs.
  const s = await play(code, { ...SMALL, live: true, tool: { pack: true } }); await s.page.waitForFunction(() => { const P = window.__geco?.g?.render?.gpu.pictures; return P && !P.loose.length && /^(bc7|astc)/.test(P.use(window.__geco.g.assets.texture('brick_old/color')).tex.format) }, null, { timeout: 60000 }); await s.page.waitForTimeout(300)
  const c = await looks(s); assert.ok(apart(b, c) < 4, `apart ${apart(b, c)}`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('geometries of every kind are drawn: whole numbers, shared buffers, parts, copies in one batch, points, lines, and corners that move', async () => {
  const s = await play(`${STILL}; g.sky.set({ time: 'noon' }, 0); const flat = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), quad = [-0.4, 0, 0, 0.4, 0, 0, 0.4, 0.8, 0, -0.4, 0.8, 0], ix = [0, 1, 2, 0, 2, 3], put = (o: THREE.Object3D, x: number, y: number) => { o.position.set(x, y, 0); g.scene.add(o); return o }
    const small = new THREE.BufferGeometry(); small.setAttribute('position', new THREE.BufferAttribute(new Int16Array(quad.map((v) => v * 1000)), 3)); small.setIndex(ix); put(new THREE.Mesh(small, flat('#ff0000')), -1.6, 0.6).scale.setScalar(0.001)
    const pool = new THREE.InterleavedBuffer(new Int16Array([...Array(4).keys()].flatMap((i) => [0, 1, 2].map((k) => Math.round(quad[i * 3 + k] * 32767)).concat(0))), 4), mixed = new THREE.BufferGeometry(); mixed.setAttribute('position', new THREE.InterleavedBufferAttribute(pool, 3, 0, true)); mixed.setIndex(ix); put(new THREE.Mesh(mixed, flat('#00ff00')), -0.55, 0.6)
    const parts = new THREE.PlaneGeometry(0.8, 0.8); parts.clearGroups(); parts.addGroup(0, 3, 0); parts.addGroup(3, 3, 1); put(new THREE.Mesh(parts, [flat('#0000ff'), flat('#ffff00')]), 0.5, 1)
    const batch = new THREE.BatchedMesh(4, 100, 200, flat('#ffffff')), id = batch.addGeometry(new THREE.PlaneGeometry(0.3, 0.3)); for (let i = 0; i < 4; i++) { const n = batch.addInstance(id); batch.setMatrixAt(n, new THREE.Matrix4().setPosition(i * 0.35, 0, 0)); batch.setColorAt(n, new THREE.Color(i / 3, 0, 1)) } put(batch, 1.1, 1)
    put(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)]), new THREE.LineBasicMaterial({ color: '#ff00ff' })), 0, 0.3); put(new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), new THREE.PointsMaterial({ color: '#00ffff', size: 0.3 })), 0, 0.25)
    const moves = new THREE.PlaneGeometry(0.2, 0.2); put(new THREE.Mesh(moves, flat('#ff8800')), 0, 1.9); g.state.moves = moves`, SMALL)
  await s.run(0.1); const find = (rgb, near = 60) => s.eval(async (g, [rgb, near]) => { const { data } = await g.render.pixels(); let n = 0; for (let i = 0; i < data.length; i += 4) if (rgb.every((c, k) => c ? data[i + k] > 140 : data[i + k] < 256 - 140 + near)) n++; return n }, [rgb, near])
  for (const [what, rgb] of [['whole numbers', [1, 0, 0]], ['shared buffer', [0, 1, 0]], ['first part', [0, 0, 1]], ['second part', [1, 1, 0]], ['line and batch', [1, 0, 1]], ['points', [0, 1, 1]]]) assert.ok(await find(rgb) > 8, `${what}: ${await find(rgb)} pixels`)
  const wide = () => s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); let n = 0; for (let y = 0; y < h * 0.45; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i] > 150 && data[i + 1] > 60 && data[i + 1] < 190 && data[i + 2] < 110) n++ } return n }), was = await wide(); await s.eval((g) => { const p = g.state.moves.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * 3); p.needsUpdate = true }); await s.run(0.05); assert.ok(await wide() > was * 1.8, `${was} pixels, then ${await wide()}`)
  assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('a batch draws each copy where it stands and in its own colour, with a ready material and with a shader of the game', async () => {
  const mats = `new THREE.MeshBasicMaterial({ side: 2 }), new Shader({ name: 'own', side: 2, code: '#include object\\nstruct In { position: vec3f, slot: u32 }\\nstruct Vary { color: vec4f }\\n@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.color = o.color; v.clip = g.viewProj * vec4f(place(o, in.position), 1); return v; }\\n@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(v.color.rgb, 1); }' })`
  for (const webgl of [false, true]) {
    const s = await play(`${STILL}; g.scene.background = new THREE.Color(0); g.state.batches = [${mats}].map((mat, k) => { const b = new THREE.BatchedMesh(3, 100, 200, mat), flat = b.addGeometry(new THREE.PlaneGeometry(1, 1)), round = b.addGeometry(new THREE.CircleGeometry(0.6, 12))
      for (const [i, c] of ['#ff0000', '#00ff00', '#0000ff'].entries()) { const n = b.addInstance(i === 1 ? round : flat); b.setMatrixAt(n, new THREE.Matrix4().setPosition(2.05 - i * 2.05, 1.7 - k * 1.4, 0)); b.setColorAt(n, new THREE.Color(c)) } g.scene.add(b); return b })`, { ...SMALL, imports: 'Shader', tool: { webgl } })
    await s.run(0.1); const { at, calls, pieces } = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(), at = [0.35, 0.65].map((y) => [0.25, 0.5, 0.75].map((x) => { const i = (Math.floor(y * h) * w + Math.floor(x * w)) * 4; return [...data.slice(i, i + 3)] })), all = g.render.info.calls, { pieces } = g.render.gpu.shown; for (const b of g.state.batches) b.visible = false; await __geco.run(0.1); return { at, calls: all - g.render.info.calls, pieces: pieces - g.render.gpu.shown.pieces } })
    at.forEach((row, k) => row.forEach((c, i) => c.forEach((v, j) => assert.ok(j === i ? v > 120 : v < 90, `${webgl ? 'WebGL2' : 'WebGPU'}, ${k ? 'own shader' : 'ready material'}, copy ${i}: ${c}`)))); assert.deepEqual([pieces, calls], [4, 2], 'copies of one shape are drawn at once, and a batch counts as one call'); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  }
})
test('one copy in a batch may be tinted alone, and a skin whose bones are mirrored still shows its outside', async () => {
  const s = await play(`${STILL}; g.sky.set({ time: 'noon' }, 0); const b = new THREE.BatchedMesh(2, 100, 200, new THREE.MeshStandardMaterial({ color: '#999999', side: 2 })), flat = b.addGeometry(new THREE.PlaneGeometry(1, 1)); for (const x of [2.05, -2.05]) b.setMatrixAt(b.addInstance(flat), new THREE.Matrix4().setPosition(x, 1.7, 0)); g.scene.add(Object.assign(b, { each: [, { paint: { tint: new THREE.Vector4(1, 0, 0, 1) } }] }))
    for (const x of [2.05, -2.05]) { // a box, green in front and red elsewhere, that hangs on one bone
      const q = new THREE.BoxGeometry(0.9, 0.9, 0.9), n = q.attributes.position.count, bone = new THREE.Bone(), m = new THREE.SkinnedMesh(q, new THREE.MeshBasicMaterial({ vertexColors: true })); q.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); q.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4))
      q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => q.attributes.normal.getZ(i) < 0 ? [0, 1, 0] : [1, 0, 0]).flat(), 3)); m.position.set(x, 0.3, 0); m.add(bone); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton([bone])); bone.scale.x = Math.sign(x); g.scene.add(m) }`, SMALL)
  await s.run(0.1); const [plain, tinted, right, left] = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); return [[0.25, 0.35], [0.75, 0.35], [0.25, 0.65], [0.75, 0.65]].map(([x, y]) => { const i = (Math.floor(y * h) * w + Math.floor(x * w)) * 4; return [...data.slice(i, i + 3)] }) })
  assert.ok(Math.abs(plain[0] - plain[1]) < 30 && tinted[0] > tinted[1] + 60, JSON.stringify([plain, tinted])); for (const c of [right, left]) assert.ok(c[1] > 120 && c[0] < 90, JSON.stringify([right, left])); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('mistakes in shaders and materials name the line and the way out', async () => {
  const s = await play(`g.add(new THREE.Mesh(new THREE.BoxGeometry(), hook(new THREE.MeshStandardMaterial(), { name: 'odd', surface: 's.albedo *= nonsense;' })), { pos: [0, 1, 0] })
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ fragmentShader: 'void main() {}' })), { pos: [2, 1, 0] }); const old = new THREE.MeshBasicMaterial(); old.onBeforeCompile = () => {}; g.add(new THREE.Mesh(new THREE.BoxGeometry(), old), { pos: [4, 1, 0] })
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new Shader({ name: 'wants more', code: 'struct In { position: vec3f, heat: f32 }\\n@vertex fn corner(in: In) -> @builtin(position) vec4f { return vec4f(in.position * in.heat, 1); }\\n@fragment fn paint() -> @location(0) vec4f { return vec4f(1); }' })), { pos: [6, 1, 0] })
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), hook(new THREE.MeshStandardMaterial({ name: 'sunny' }), { name: 'clash', flags: { SUN: 1 } })), { pos: [-2, 1, 0] })`, { imports: 'hook, Shader' })
  let said = ''; for (let i = 0; i < 40 && !/nonsense/.test(said); i++) { await s.run(0.1); await s.page.waitForTimeout(100); said = (await s.errors(true)).join('\n') } // a real card tells about shaders when it has got to them
  for (const x of [/nonsense[\s\S]*line \d+: s\.albedo \*= nonsense/, /ShaderMaterial[\s\S]*new Shader\(/, /onBeforeCompile[\s\S]*hook\(material/, /wants the attribute "heat", but the geometry has only "position"/, /"sunny": SUN is a switch that the engine turns[\s\S]*another name/]) assert.match(said, x)
  assert.match(await s.eval((g) => { try { return String(g.render.gl) } catch (e) { return e.message } }), /no g\.render\.gl[\s\S]*g\.render\.gpu\.device/); await s.close()
})
test('no game in this repository brings GLSL, which nothing draws any more', () => {
  const at = path.join(import.meta.dirname, '..'), games = ['examples', 'eval/results'].flatMap((d) => fs.readdirSync(path.join(at, d), { recursive: true }).filter((f) => f.endsWith('.ts') && !/(^|\/)(dist|node_modules)\//.test(f)).map((f) => path.join(d, f))); assert.ok(games.some((f) => f.includes('turbo-tides')))
  assert.deepEqual(games.filter((f) => /ShaderMaterial|onBeforeCompile|ShaderChunk|gl_FragColor/.test(fs.readFileSync(path.join(at, f), 'utf8'))), [])
})
test('no power is asked of less than nothing: a normal that is a hair too long leaves a number behind, in shaders of the engine and of games', async () => {
  const s = await play(`g.camera.look([0, 0, -3], [0, 0, 0]); g.render.pipeline.post.grain = 0; g.add(new THREE.Mesh(new THREE.BoxGeometry(9, 9, 1), new Shader({ name: 'rim', code: \`#include object
struct In { position: vec3f, slot: u32 }
struct Vary { n: vec3f }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.clip = g.viewProj * vec4f(place(thing(in.slot), in.position), 1); v.n = vec3f(0, 0, 1.0000005); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let a = pow(1.0 - v.n.z, 3.0); let b = pow(sin(3.14159 * pow(1.0 - v.n.z, max(2.0, 1.0))), 0.8); return vec4f(vec3f(0.2, 0.6, 0.2) + a + b, 1); }\` })), { pos: [0, 0, 1] })`, { imports: 'Shader', sees: true, page: { width: 64, height: 64 } })
  await s.run(0.2); assert.deepEqual(await s.errors(true), []); const [r, green, b] = await s.eval(async (g) => { __geco.draw(); const { w, data } = await g.render.pixels(); return [...data.subarray((32 * w + 32) * 4, (32 * w + 32) * 4 + 3)] }); assert.ok(green > r + 30 && green > b + 30, `${[r, green, b]}`); await s.close()
  const t = await play(`g.sky({ time: 9 }); g.world({ biome: 'beach', size: 80 }); g.fx('fire', [0, 1, 4])`, { blind: true, tool: { quality: 'high' } }), bare = await t.page.evaluate(() => __blind.shaders().flatMap((x) => [...x.matchAll(/(?<![\w.])pow\((?!abs\()/g)].map((m) => x.slice(m.index, m.index + 60)))); assert.deepEqual(bare.slice(0, 5), []); await t.close()
})
test('shaders that a game brings can be said in GLSL too, and wrong ones are found without a card', async () => {
  assert.equal(await mistake('@fragment fn a() -> @location(0) vec4f { return vec4f(1); }'), undefined); const bad = await mistake('@fragment fn a() -> @location(0) vec4f {\n  return vec4f(b);\n}'); assert.deepEqual([bad.line, /`?b`?/.test(bad.why)], [2, true])
  assert.match(await glsl('@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: sampler;\n@fragment fn a(@location(0) uv: vec2f) -> @location(0) vec4f { return textureSample(t, s, uv); }', 'a', true), /^t _group_0_binding_0_fs 0 0 0 1\n[\s\S]*#version 300 es/m)
})
test('one draw call more or less for every thing, and what a picture costs is told', async () => {
  const s = await play(`g.state.add = (n: number) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial()); m.position.set((i % 20) * 0.2 - 2, 1 + Math.floor(i / 20) * 0.2, 4); g.scene.add(m) } }; g.camera.look([0, 1.6, 0], [0, 1.4, 4], 60)`)
  await s.run(0.1); const [a, b] = await s.eval(async (g) => { const a = g.render.info; g.state.add(100); await __geco.run(0.1); return [a, g.render.info] }); assert.equal(b.calls - a.calls, 100); assert.equal(b.triangles - a.triangles, 1200); assert.ok(b.shaders - a.shaders <= 2, 'all of them share their shader'); assert.deepEqual(Object.keys(b), ['calls', 'triangles', 'things', 'passes', 'waits', 'views', 'shaders', 'pictures', 'shapes', 'late', 'mb', 'ms']); await s.close()
})

test('what is prepared leaves no trace, and its shaders are there when it comes', async () => {
  const scene = (ready) => `g.state.make = () => { const m = new THREE.MeshPhysicalMaterial({ color: '#4af', clearcoat: 1, side: THREE.DoubleSide, flatShading: true }); return g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.5, 0.2), m), { pos: [0, 2, 0], tag: 'late', body: 'dynamic' }) }
    g.box({ pos: [0, 0.5, 4], size: 1 }); g.camera.look([0, 2, -6], [0, 1, 0]); ${ready ? 'g.prepare(() => { g.state.make(); g.after(1, () => { g.state.ghost = 1 }); g.update(() => { g.state.ghost = 2 }); g.light({ pos: [0, 3, 0] }); g.range(0, 1); g.sfx("explosion"); g.fx("explosion", [0, 1, 0]) }); g.state.log = g.audio.log.length' : ''}; g.state.dice = [g.range(0, 1), g.range(0, 1)]`
  const run = async (ready) => { const s = await play(scene(ready)); await s.run(1.5); const was = await s.eval((g) => ({ things: g.count('late'), dice: g.state.dice, ghost: g.state.ghost ?? 0, lamps: g.render.lamps.length, bodies: g.physics.world.bodies.len(), late: g.render.info.late.length, log: g.state.log ?? 0 })); await s.eval((g) => { g.state.make() }); await s.run(0.1); const late = await s.eval((g) => g.render.info.late.length); assert.deepEqual(await s.errors(true), []); await s.close(); return { was, late } }
  const [a, b] = [await run(false), await run(true)]; assert.deepEqual(a.was, b.was); assert.equal(b.was.things, 0); assert.ok(a.late > 0, 'unprepared things are named'); assert.equal(b.late, 0)
})
test('props and sculpted models can be prepared too, although batches draw them', async () => {
  const late = []; for (const ready of [false, true]) {
    const s = await play(`g.box({ pos: [0, 0.5, 4], size: 1 }); g.camera.look([0, 2, -6], [0, 1, 0]); const urn = g.model((m) => { m.paint('gold'); m.ball(0.4).at(0, 0.4) }); g.state.make = () => { urn.put({ pos: [0, 0], tag: 'late' }); g.prop('barrel', { pos: [2, 0], tag: 'late' }) }; ${ready ? 'g.prepare(g.state.make)' : ''}`)
    await s.run(1.5); assert.equal(await s.eval((g) => g.count('late')), 0); await s.eval((g) => { g.state.make() }); await s.run(0.1); late.push(await s.eval((g) => g.render.info.late.length)); assert.deepEqual(await s.errors(true), []); await s.close()
  } assert.ok(late[0] > 0, 'unprepared they are named'); assert.equal(late[1], 0)
})
test('ready shapes in a plain colour, such as shots and loot, may come at any moment without coming late', async () => {
  const s = await play(`g.sky(); g.camera.look([0, 2, -6], [0, 1, 0])`); await s.run(1.5); await s.eval((g) => { g.box({ pos: [0, 1, 0], mat: '#ff4444' }); g.ball({ pos: [1, 1, 0], mat: 'gold' }); for (const [i, shape] of ['coin', 'gem', 'heart', 'star', 'orb', 'key', 'crystal'].entries()) g.pickup({ shape, pos: [i - 3, 2, 0], get() {} }) })
  await s.run(0.1); assert.deepEqual(await s.eval((g) => g.render.info.late), []); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what leaves its batch goes on with the shader of the batch, so that it is never missing', async () => {
  const s = await play(`g.sky(); for (let i = 0; i < 4; i++) { g.prop('barrel', { pos: [i - 2, 0], tag: 'barrel' }); g.box({ pos: [i - 2, 2.5, 0], size: 0.6, mat: 'gold', tag: 'box' }) } g.camera.look([0, 2, -6], [0, 1.2, 0])`); await s.run(1.5)
  const [was, now] = await s.eval(async (g) => { const was = g.render.info; g.find('barrel').tint('#ff0000', 0.8); g.find('box').object.rotation.y = 0.5; await __geco.run(0.1); return [was, g.render.info] }); assert.equal(now.shaders, was.shaders); assert.deepEqual(now.late, []); assert.ok(now.calls > was.calls); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a material that is changed in play has its new shader ready for whoever rests in it; who is in sight goes on as before until it is there', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.camera.look([0, 2, -6], [0, 1, 0], 50); g.state.all = ['one', 'two', 'awake'].map((name, i) => { const m = Object.assign(new THREE.MeshStandardMaterial({ color: '#cc4433' }), { name }), b = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m), { visible: i > 1, rests: true }); b.position.set(i * 1.5 - 1.5, 1, 0); g.scene.add(b); return b })
    g.state.change = (i: number) => hook(g.state.all[i].material, { name: 'dim', surface: 's.albedo *= 0.' + (5 + i) + ';' })`, { imports: 'hook' }), late = () => s.eval((g) => g.render.info.late), calls = () => s.eval((g) => g.render.info.calls)
  await s.run(1.5); for (const [i, patient] of [true, false].entries()) { // as tools draw, and as players see it
    await s.eval((g, [i, patient]) => { g.render.gpu.patient = patient; g.state.change(i) }, [i, patient]); await s.run(0.1)
    // A player's shaders come behind the game's back: once they are there, whoever steps into sight is drawn in the same picture.
    await s.eval(async (g) => { for (let n = 0; n < 500 && g.render.gpu.pending(true).length; n++) await new Promise((r) => setTimeout(r, 10)) }); const was = await calls(); await s.eval((g, i) => { g.state.all[i].visible = true }, i); await s.run(0.02); assert.deepEqual([await calls(), await late()], [was + 1, []])
  }
  const [was, now] = await s.eval(async (g) => { const d = g.render.gpu.device, real = d.createRenderPipelineAsync.bind(d), was = g.render.info.calls; d.createRenderPipelineAsync = async (x) => { await new Promise((r) => setTimeout(r, 400)); return real(x) }; g.state.change(2); await __geco.run(0.05); return [was, g.render.info.calls] })
  assert.ok(was > 3 && now === was, `${was} draw calls, ${now} while the card is busy with the new shader`); assert.match((await late()).join(), /^awake(, one sample)?$/, 'and yet it is told'); assert.deepEqual(await s.errors(true), []); await s.close()
})
for (const webgl of [false, true]) test(`a batch that gets another shape in play shows it, and goes on with the shader it has (${webgl ? 'WebGL2' : 'WebGPU'})`, async () => {
  const s = await play(`${STILL}; const b = new THREE.BatchedMesh(2, 100, 200, new THREE.MeshBasicMaterial({ vertexColors: true, side: 2, fog: false })), square = (c: number[]) => { const q = new THREE.PlaneGeometry(1, 1); q.setAttribute('color', new THREE.Float32BufferAttribute([...c, ...c, ...c, ...c], 3)); return q }
    g.state.put = (c: number[], x: number) => { b.setMatrixAt(b.addInstance(b.addGeometry(square(c))), new THREE.Matrix4().setPosition(x, 1, 0)) }; g.state.put([1, 0, 0], 2.05); g.scene.add(b)`, { ...SMALL, tool: { webgl } })
  await s.run(1.2); await s.eval((g) => { g.state.put([0, 1, 0], -2.05) }); await s.run(0.1); const { left, right, info } = await looks(s) // +X is on the left
  assert.ok(left[0] > 120 && left[1] < 90 && right[1] > 120 && right[0] < 90, `red as before: ${left}, and green beside it: ${right}`); assert.deepEqual(info.late, []); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('own things throw shadows, unless their maker has thought of that', async () => {
  const s = await play(`const box = (m: any) => new THREE.Mesh(new THREE.BoxGeometry(), m), lit = () => new THREE.MeshStandardMaterial(), two = new THREE.Group().add(box(lit()), box(lit())); two.children[0].castShadow = true
    const glass = lit(); glass.transparent = true; g.state.s = [g.add(box(lit())), g.add(box(new THREE.MeshBasicMaterial())), g.add(box(glass)), g.add(box(lit()), { shadow: false }), g.add(two)].map((e) => { const l: boolean[] = []; e.object.traverse((x: any) => { if (x.isMesh) l.push(x.castShadow) }); return l.map(Number).join('') }); g.state.drop = g.add(box(lit()), { shadow: 'drop' }).dropShadow`)
  assert.deepEqual(await s.eval((g) => [g.state.s, g.state.drop]), [['1', '0', '0', '0', '10'], true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
/** Red, green and blue where a place in the world is seen. */
const seenAt = (s, ...places) => s.eval(async (g, places) => { const { w, h, data } = await g.render.pixels(); return places.map(([x, y, z]) => { const q = g.render.toScreen(g.camera.three.position.clone().set(x, y, z)), i = (Math.floor(q.y / g.render.height * h) * w + Math.floor(q.x / g.render.width * w)) * 4; return [...data.slice(i, i + 3)] }) }, places)
test('a spot light and a directional light of the game throw shadows if they say castShadow, on every mesh that does not say receiveShadow = false', async () => {
  const s = await play(`g.sky({ indoor: '#000000' }); g.plane({ size: 30, mat: '#999999' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 9, -0.1], [0, 0, 0], 40); const box = (x: number, y: number, size: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, 0.1, size), new THREE.MeshStandardMaterial({ color: '#999999' })); m.position.set(x, y, 0); g.scene.add(m); return m }
    for (const x of [1.3, -1.3]) box(x, 12, 1.4).castShadow = true; g.state.two = [box(1.5, 0.1, 0.7), box(-1.5, 0.1, 0.7)]; g.state.two[1].receiveShadow = false // the two that throw them hang above the eye
    const spot = new THREE.SpotLight('#ffffff', 9000, 0, 0.12); spot.position.set(0, 60, 0); const wide = new THREE.DirectionalLight('#ffffff', 3); wide.position.set(0, 60, 0); for (const l of g.state.lights = [spot, wide]) { l.castShadow = true; g.scene.add(l) } wide.visible = false; g.state.bulb = new THREE.PointLight('#ffffff', 1)`, SMALL)
  await s.run(0.1); for (const kind of ['spot', 'directional']) {
    const [under, not, floor, free] = (await seenAt(s, [1.5, 0.15, 0], [-1.5, 0.15, 0], [1, 0, 0], [0, 0, 0])).map((c) => c[1]); assert.ok(under < free * 0.5 && floor < free * 0.5 && not > free * 0.9, `${kind}: ${JSON.stringify({ under, not, floor, free })}`)
    await s.eval((g) => { g.state.two[1].receiveShadow = true }); const [now] = await seenAt(s, [-1.5, 0.15, 0]); assert.ok(now[1] < free * 0.5, `${kind}: told to take shadows it is ${now[1]}, beside it ${free}`); await s.eval((g) => { g.state.two[1].receiveShadow = false; for (const l of g.state.lights) l.visible = !l.visible })
  }
  assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.eval((g) => { g.state.bulb.castShadow = true; g.scene.add(g.state.bulb) }); await s.run(0.1); assert.match((await s.errors(true)).join(), /PointLight has castShadow.*Fix: Take a SpotLight/s); await s.close()
})
test('the maps of the sun hold only what can shade the picture, and it is the same to the last pixel as with everything in them', async () => {
  const s = await play(`g.sky({ time: 17, weather: 'clear' }); g.plane({ size: 300, mat: '#8a8a80' }); g.render.pipeline.post.grain = 0; const mat = new THREE.MeshStandardMaterial({ color: '#a08060' }); for (let i = 0; i < 90; i++) { const a = i * 2.4, m = new THREE.Mesh(new THREE.BoxGeometry(1, 2 + i % 5, 1), mat); m.castShadow = true; m.position.set(Math.sin(a) * (3 + i * 0.6), 1, Math.cos(a) * (3 + i * 0.6)); g.scene.add(m) }
    g.state.shots = async (eye: any, at: any) => { g.camera.look(eye, at, 50); const P = g.render.pipeline, S = Object.getPrototypeOf(g.render.sun.parts[0].sight), { within, fell } = S, one = async () => { P.cut(); const { data } = await g.render.pixels(); return { data, calls: g.render.info.calls } }; const some = await one(); S.within = S.fell = () => {}; const all = await one(); Object.assign(S, { within, fell }); return { saved: all.calls - some.calls, apart: some.data.reduce((n, x, i) => Math.max(n, Math.abs(x - all.data[i])), 0) } }`, SMALL); await s.run(0.1)
  const seen = await s.eval(async (g) => [await g.state.shots([0, 2, -6], [4, 1, 6]), await g.state.shots([0, 2, -6], [-8, 1, -20]), await g.state.shots([0, 30, -1], [0, 0, 0])]); assert.ok(seen.every((x) => x.apart === 0) && seen.reduce((n, x) => n + x.saved, 0) > 30, JSON.stringify(seen))
  assert.deepEqual(await s.eval((g) => { const u = g.render.sun, maps = (focus) => { u.focus = focus; u.count = 3; u.place(g.camera.three); return u.taken }; return [maps(5), maps(80)] }), [3, 2], 'a view from far away takes fewer maps'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a sprite stands where its middle says, and can be as large far away as near by', async () => {
  const s = await play(`${STILL}; g.scene.background = new THREE.Color(0); const put = (color: string, x: number, z: number, size: number, o: object) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ color, fog: false, ...o })); q.position.set(x, 1, z); q.scale.setScalar(size); g.scene.add(q); return q }
    put('#ff0000', 1.5, 0, 0.8, {}); put('#00ff00', 0, 0, 0.8, {}).center.set(0.5, 0); for (const z of [0, 8]) put('#0000ff', -1.4 - z * 0.6, z, 0.12, { sizeAttenuation: false })`, SMALL)
  await s.run(0.1); const lit = (c, k) => c[k] > 120 && c[(k + 1) % 3] < 90, [a, b, c, d, e, f, h, i] = await seenAt(s, [1.5, 0.75, 0], [1.5, 1.25, 0], [0, 1.6, 0], [0, 0.8, 0], [-1.4, 1.17, 0], [-1.4, 1.35, 0], [-6.2, 1.6, 8], [-6.2, 1.9, 8]) // 0.12 of the way there is half a metre four metres ahead, and a metre and a half after twelve
  assert.ok(lit(a, 0) && lit(b, 0), `round its middle ${a} ${b}`); assert.ok(lit(c, 1) && !lit(d, 1), `on its foot ${c}, below it ${d}`); assert.ok(lit(e, 2) && !lit(f, 2) && lit(h, 2) && !lit(i, 2), `as large everywhere ${[e, f, h, i].join(' | ')}`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('the sun has sharp shadows near and coarse ones far away, further for games in the air; far ones are drawn less often', async () => {
  const s = await play(`g.sky({ time: 14, shadows: 600 }); g.plane({ size: 900 }); g.camera.look([0, 3, -8], [0, 1, 0])`, { tool: { quality: 'high' } }); await s.run(0.1)
  const r = await s.eval((g) => { const u = g.render.sun, P = g.render.pipeline, count = () => { __geco.draw(); return g.render.info.passes }; const ends = u.parts.slice(0, u.count).map((p) => p.end), size = u.parts.slice(0, u.count).map((p) => p.r), all = count(); P.lazy = true; const seen = []; for (let i = 0; i < 9; i++) seen.push(all - (g.tool.hold = false, count())); g.tool.hold = true; return { ends, size, seen } })
  assert.equal(r.ends.length, 3); assert.equal(r.ends[2], 600); assert.ok(r.ends[0] < 60 && r.ends[1] > r.ends[0] * 2); assert.ok(r.size[0] < r.size[1] && r.size[1] < r.size[2]); assert.ok(r.seen.some((n) => n === 2) && r.seen.some((n) => n < 2), `passes saved: ${r.seen}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the quality can change while a game runs, and the window too: the picture stays, as bright as it was', async () => {
  const s = await play(`g.sky({ time: g.sceneParams.time }); g.plane({ size: 200, mat: '#7f8f5a' }); g.box({ pos: [0, 1, 6], size: 2, mat: '#c44' }); g.camera.look([0, 2, -6], [0, 1, 4], 60)`, { ...SMALL, tool: { quality: 'high', params: { time: 11 } } })
  const bright = () => s.eval(async (g) => { await window.__geco.run(0.2); const { data } = await g.render.pixels(); let n = 0; for (let i = 0; i < data.length; i += 4) n += data[i] + data[i + 1] + data[i + 2]; return n / data.length }), was = await bright(); assert.ok(was > 60, `${was}`)
  for (const q of ['low', 'high', 'medium']) { await s.eval((g, q) => g.render.setQuality(q), q); const now = await bright(); assert.ok(Math.abs(now / was - 1) < 0.05, `${q}: ${now.toFixed(1)}, it was ${was.toFixed(1)}`) }
  // At night nothing draws shafts of light: a new size must not leave the old ones in use.
  await s.eval((g) => { g.render.setQuality('high'); g.sky.set({ time: 23 }, 0) }); const night = await bright(); await s.page.setViewportSize({ width: 200, height: 150 }); const small = await bright(); assert.ok(small > night * 0.8 && small < night * 1.25, `${small.toFixed(1)}, it was ${night.toFixed(1)}`)
  assert.deepEqual(await s.errors(true), []); await s.close()
})

test('compute shaders work in the middle of a picture and paint; a view knows where things were in its last one', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.plane({ size: 40, mat: '#808080' }); g.box({ pos: [0, 1, 6], size: [2, 2, 2], mat: '#c03030' }); g.camera.look([0, 1, 0], [0, 1, 6], 60)
    const P = g.render.pipeline, out = g.state.out = g.render.gpu.pictures.sheet('test', 8, 8, 'rgba16float', { storage: true }), work = new Work(g.render.gpu, { name: 'look', uniforms: { at: { value: vec(0, 1, 5) } }, onto: { to: { sheet: out } }, code: \`#include before, behind
@compute @workgroup_size(4, 4) fn look(@builtin(global_invocation_id) id: vec3u) { let uv = (vec2f(id.xy) + 0.5) / 8.0; if (id.y < 4u) { textureStore(to, id.xy, vec4f(behindDepth(uv), g.frame, 0, 0)); } else { textureStore(to, id.xy, vec4f(beforeAt(m.at), g.fresh)); } }\` })
    g.state.fresh = 0; P.stages.solid.push((p) => { g.state.fresh += p.anew ? 1 : 0; p.work(work, [2, 2], 3) })`, { ...SMALL, imports: 'Work, vec' })
  const r = await s.page.evaluate(async () => {
    const api = window.__geco, { g } = api, half = (b) => [...new Uint16Array(b.buffer)].map((h) => { const e = h >> 10 & 31, f = h & 1023; return (h >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24) }), got = []
    const draw = async () => { api.draw(1 / 60); const a = half(await g.render.gpu.pictures.read(g.state.out.tex)), px = (x, y) => a.slice((y * 8 + x) * 4, (y * 8 + x) * 4 + 4); got.push({ mid: px(4, 3)[0], corner: px(0, 0)[0], was: px(4, 6) }) }
    g.state.fresh = 0; g.render.pipeline.cut(); await draw(); await draw(); g.camera.look([1, 1, 0], [1, 1, 6], 60); await draw(); await draw(); await api.run(0.5, false); await draw(); return { got, fresh: g.state.fresh }
  })
  const [first, still, moved, after, late] = r.got; assert.ok(first.was[3] === 1 && first.was[2] < 0, 'the first picture has none before it'); assert.ok(Math.abs(first.mid - 5) < 0.05 && first.corner > 5, `the box is 5 m ahead, not ${first.mid}`)
  assert.ok(Math.abs(still.was[0] - 0.5) < 0.01 && Math.abs(still.was[1] - 0.5) < 0.01 && still.was[3] === 0, `a thing in the middle was in the middle: ${still.was}`); assert.ok(Math.abs(moved.was[0] - 0.5) < 0.01, `it is asked for the picture before the camera moved: ${moved.was}`)
  assert.ok(Math.abs(after.was[0] - 0.5) > 0.05 && Math.abs(after.was[0] - 0.5) < 0.3, `one metre to the side, once the camera has moved: ${after.was}`); assert.equal(late.was[3], 1, 'after half a second without a picture it starts anew'); assert.equal(r.fresh, 2); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a shader may have functions of the same names as the library, and two hooks of the same names as each other', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.plane({ size: 40, mat: '#808080' }); ${STILL}
    const red = hook(new THREE.MeshStandardMaterial({ color: '#ffffff' }), { name: 'one', defs: 'fn lum(x: f32) -> vec3f { return vec3f(x, 0, 0); }\\nfn hash21(p: vec2f) -> f32 { return 1.0; }', surface: 's.albedo = lum(hash21(v.at.xz)) * 0.8;' }); hook(red, { name: 'two', defs: '#include noise\\nfn lum(x: f32) -> vec3f { return vec3f(0, x, 0); }', surface: 's.albedo += lum(0.2) * hash21(vec2f(1));' })
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.2), red), { pos: [-0.9, 1, 1] })
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.2), new Shader({ name: 'own', code: \`#include object, maths
struct In { position: vec3f, slot: u32 }
struct Vary { turn: f32 }
fn turn(a: f32) -> f32 { return a * 2.0; }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.turn = turn(0.25); v.clip = g.viewProj * vec4f(place(o, in.position), 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(0, 0, v.turn, 1); }\` })), { pos: [0.9, 1, 1] })`, { ...SMALL, imports: 'hook, Shader' })
  await s.run(0.2); const [a, b] = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(), at = (x) => [...data.slice((Math.floor(0.55 * h) * w + Math.floor(x * w)) * 4, (Math.floor(0.55 * h) * w + Math.floor(x * w)) * 4 + 3)]; return [at(0.4), at(0.6)] })
  assert.ok(a[2] > 120 && a[0] < 60 && b[0] > 120 && b[2] < 90, `a blue board and a red one: ${a} and ${b}`); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a shader with a mistake leaves its own thing out, not the whole picture', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.plane({ size: 40, mat: '#808080' }); ${STILL}; g.box({ pos: [-0.9, 1, 1], size: [1.4, 1.4, 0.2], mat: '#d02020' })
    g.state.wrong = () => { g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.2), new Shader({ name: 'wrong', code: \`#include object
struct In { position: vec3f, slot: u32 }
struct Vary { q: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.q = 1.0; v.clip = g.viewProj * vec4f(place(o, in.position), 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(v.q, nothing, 0, 1); }\` })), { pos: [0.9, 1, 1] }); g.render.over('wrong too', 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(textureSampleLevel(tMap, tMapS, uv).rgb, 1); }') }`, { ...SMALL, imports: 'Shader' })
  await s.run(0.2); const before = await looks(s); await s.eval((g) => g.state.wrong()); await s.run(0.1); let said = ''
  for (let i = 0; i < 100 && !(/of "wrong" has/.test(said) && /wrong too/.test(said)); i++) { await s.page.waitForTimeout(100); said = (await s.errors(true)).join('\n') } await s.run(0.2); const after = await looks(s) // a real card tells about shaders when it has got to them; the game stands still meanwhile, or its clouds would move on
  assert.ok(before.mean > 40 && apart(before, after) < 1.5, `the picture stays: mean ${before.mean} and ${after.mean}, apart ${apart(before, after)}`); assert.match(said, /shader of "wrong" has a mistake[\s\S]*nothing/); assert.match(said, /wrong too/); await s.close()
})

test('a level of detail that is not shown yet is made ready too, and is not called late', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.plane({ size: 40, mat: '#808080' }); const l = new THREE.LOD(), fine = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), n = fine.attributes.position.count; fine.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.5), 3))
    l.addLevel(new THREE.Mesh(fine, new THREE.MeshStandardMaterial({ vertexColors: true })), 0); l.addLevel(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 'red' })), 10); l.position.set(0, 1, 0); g.scene.add(l); g.camera.look([0, 2, -20], [0, 1, 0], 50); g.state.l = l
    g.state.other = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 'blue' })); m.position.set(2, 1, 0); g.scene.add(m) }`, { ...SMALL })
  const shown = () => s.eval((g) => g.state.l.children.map((x) => x.visible)); await s.run(1.5); assert.deepEqual(await shown(), [false, true]); await s.eval((g) => g.camera.look([0, 2, -5], [0, 1, 0], 50)); await s.run(0.2); assert.deepEqual(await shown(), [true, false]); assert.deepEqual(await s.eval((g) => g.render.info.late), [])
  await s.eval((g) => g.state.other()); await s.run(0.2); assert.equal((await s.eval((g) => g.render.info.late)).length, 1, 'what nobody could know is still told'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('glass behind the eye and the first after-images of every player, whatever their bodies are, are made ready too', async () => {
  const s = await play(`g.sky({ time: 15 }); g.plane({ size: 60 }); g.prop('toy_hourglass', { pos: [0, 0, -9], scale: 4 }); g.players.forEach((p, i) => g.character(['ranger_f', 'fox'][i], { pos: [i * 2 - 1, 5], control: p })); g.camera.look([0, 2, 0], [0, 1, 6], 60)`, { config: `controls: ['jump'], players: { min: 2, max: 2 }`, tool: { players: 2, quality: 'high' } }); await s.run(1.5)
  const late = () => s.eval((g) => [...g.render.gpu.late.keys()]); assert.deepEqual(await late(), []); await s.eval((g) => g.players.forEach((p) => g.ghost(p.entity, { count: 2 }))); await s.run(0.3); assert.deepEqual(await late(), [], 'after a dash of both')
  await s.eval((g) => g.camera.look([0, 2, 0], [0, 1, -9], 60)); await s.run(0.3); assert.deepEqual(await late(), [], 'after a look back at the glass'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the page shows the picture that was drawn, whatever draws it and after a change of size', async () => {
  const s = await play(`g.sky(); g.plane({ size: 30, mat: 'olive' }); g.box({ pos: [0, 1], mat: 'red' }); g.camera.look([3, 3, 6], [0, 1, 0])`, { sees: true, page: { width: 320, height: 180 } }); await s.page.addStyleTag({ content: '#geco > :not(canvas) { visibility: hidden !important }' })
  /** The mean colour of 8 × 6 fields. */ const fields = (d, w, h, n) => Array.from({ length: 48 }, (_, i) => { const sum = [0, 0, 0]; let k = 0; for (let y = Math.floor((i >> 3) * h / 6); y < Math.floor(((i >> 3) + 1) * h / 6); y++) for (let x = Math.floor((i & 7) * w / 8); x < Math.floor(((i & 7) + 1) * w / 8); x++, k++) for (let c = 0; c < 3; c++) sum[c] += d[(y * w + x) * n + c]; return sum.map((v) => v / k) })
  for (const size of [{ width: 320, height: 180 }, { width: 240, height: 200 }]) {
    await s.page.setViewportSize(size); await s.page.waitForFunction((k) => { const { width, height } = __geco.g.render.canvas; return Math.abs(width / height - k) < 0.02 }, size.width / size.height); await s.run(0.2); const { w, h, text } = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); let text = ''; for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192)); return { w, h, text: btoa(text) } }); assert.ok(Math.abs(w / h - size.width / size.height) < 0.02, `${w} × ${h}`)
    const shown = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), a = fields(Buffer.from(text, 'base64'), w, h, 4), b = fields(shown.data, shown.info.width, shown.info.height, shown.info.channels), off = Math.max(...a.flatMap((x, i) => x.map((v, c) => Math.abs(v - b[i][c])))); assert.ok(off < 4, `a field differs by ${off.toFixed(1)}`)
  }
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('effects that rest are made ready too, at the start and when a switch of all shaders turns: the first blow is seen at once', async () => {
  const s = await play(`g.sky({ time: 'noon' }); g.plane({ size: 40, mat: '#808080' }); const h = g.character('knight_m', { pos: [0, 0] }); g.camera.look([0, 3, -9], [0, 1, 0], 55); g.state.lamp = () => g.light({ pos: [2, 4, 0], cone: 0.6, toward: [2, 0, 0] })
    g.state.bang = () => { g.explode([2, 0, 2]); g.shockwave([0, 0, 1]); g.trail(h); g.fx('hit', h); g.decal('crack', [1, 0]) }`), late = () => s.eval((g) => g.render.info.late)
  await s.eval((g) => { g.render.gpu.patient = false }); await s.run(1.5); await s.eval((g) => g.state.bang()); await s.run(2.5); assert.deepEqual(await late(), [])
  await s.eval((g) => g.state.lamp()); for (let i = 0; i < 200 && !await s.eval((g) => g.render.gpu.turns.CONES); i++) { await s.run(0.05); await new Promise((r) => setTimeout(r, 20)) } assert.ok(await s.eval((g) => g.render.gpu.turns.CONES), 'the switch has turned')
  await s.eval((g) => g.state.bang()); await s.run(1); assert.deepEqual(await late(), []); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('light brighter than white: displays that can show it get back what the film curve rolls off, and nothing else changes', async () => {
  const code = `g.sky({ time: 'night', weather: 'clear' }); g.plane({ size: 60, mat: '#8a8a8a' }); g.box({ pos: [-2, 1, 0], size: 2, mat: '#c04030' }); g.ball({ pos: [2, 1.4, 0], r: 1.2, mat: { color: '#ffd9a0', glow: '#ffd9a0', power: 14 } }); g.light({ pos: [0, 4, -5], power: 2, range: 20 }); g.camera.look([0, 2, -9], [0, 1.2, 0], 40); Object.assign(g.render.pipeline.post, { grain: 0, bloom: 0, vignette: 0, auto: 0, local: 0 })`, at = [[0.33, 0.47], [0.67, 0.5], [0.5, 0.93]] // the ball is on the left: +X
  const seen = async (tool) => {
    const s = await play(code, { sees: true, page: { width: 320, height: 180 }, tool: { quality: 'medium', ...tool } }); await s.run(0.3)
    const r = await s.eval(async (g, at) => {
      const R = g.render, raw = new Promise((r) => R.asked.push(r)); R.draw(0); const { width: w, height: h } = R.canvas, b = await raw, { glow } = R.gpu.card, half = new Uint16Array(b.buffer), num = (i) => { if (!glow) return b[i] / 255; const v = half[i]; return v & 0x8000 ? 0 : 2 ** ((v >> 10) - 15) * (1 + (v & 1023) / 1024) }
      const plain = await R.pixels(); return { glow, at: at.map(([x, y]) => { const i = (Math.floor(y * h) * w + Math.floor(x * w)) * 4; return Math.max(num(i), num(i + 1), num(i + 2)) }), kind: plain.data.length === w * h * 4 }
    }, at)
    if (tool.glow) { await s.eval((g) => { g.settings.hdr = false }); await s.run(0.1); r.off = await s.eval(async (g, at) => { const { w, h, data } = await g.render.pixels(); return at.map(([x, y]) => Math.max(...data.slice((Math.floor(y * h) * w + Math.floor(x * w)) * 4).slice(0, 3)) / 255) }, at) }
    assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.page.screenshot(); await s.close(); return r
  }
  const [a, b] = [await seen({}), await seen({ glow: true })]; assert.deepEqual([a.glow, b.glow, a.kind, b.kind], [false, true, true, true])
  assert.ok(a.at[0] <= 1 && a.at[0] > 0.9 && b.at[0] > 1.2 && b.at[0] < 1.45, `the lamp: ${a.at[0]} and ${b.at[0]}`); for (const i of [1, 2]) assert.ok(Math.abs(a.at[i] - b.at[i]) < 0.02 && a.at[i] < 0.95, `what is only lit: ${a.at[i]} and ${b.at[i]}`)
  for (const i of [0, 1, 2]) assert.ok(Math.abs(b.off[i] - a.at[i]) < 0.03, `switched off by the player: ${b.off[i]}, not ${a.at[i]}`)
})

test('on a card that has never seen a shader the first picture still has everybody in it, and no shader is forced through', async () => {
  for (const [name, slow] of [['dungeon', 200], ['town', 200], ['sea', 450]]) { // each shader takes a fifth of a second: whoever is not asked for in time is missing when the curtain opens; or so long that the title's menu comes before its picture
    const s = await openGame(await buildGame(findGame(path.join(ROOT, 'examples', name))), { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow } })
    const r = await s.page.evaluate(() => { const { first, asked: all } = window.__blind; return { things: first.things, waits: first.waits, forced: all.filter((x) => x.forced && !/^halve/.test(x.name)).map((x) => x.name), asked: all.length } })
    assert.ok(r.things > 10 && r.asked > 40, JSON.stringify(r)); assert.deepEqual([r.waits, r.forced], [0, []], name); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error'), []); await s.close()
  }
})
test('a card that is lost while a game is being unpacked, and the next one while its first scene is made ready: the game begins all the same, and says nothing but that', async () => {
  const s = await openGame(await buildGame(findGame(path.join(ROOT, 'examples', 'starter'))), { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow: 40, loses: ['unpacked', 'rehearsed'] } }); assert.equal(s.state, 'ready')
  await s.page.waitForFunction(() => { const R = __geco.g.render; return __blind.cards === 3 && !R.gone && !R.gpu.pending().length && R.info.calls > 20 }); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error').map((p) => p.text), []); assert.deepEqual(await s.page.evaluate(() => [__geco.g.render.info.waits, document.querySelectorAll('.geco-lost').length]), [0, 0])
  // Lost once more while the game runs: time stands still until everybody can be drawn again.
  const r = await s.page.evaluate(async () => { const { g } = __geco, R = g.render, next = () => new Promise(requestAnimationFrame), had = R.info.things; __blind.lose(); while (!R.gone) await next(); const t = g.time, from = performance.now(); while (R.gone) await next(); const still = g.time - t < 0.2, gone = performance.now() - from; await next(); await next(); return { still, gone, had, things: R.info.things, waits: R.info.waits } })
  assert.ok(r.still && r.gone > 300 && r.waits === 0 && r.things > r.had * 0.5 /* what the card chooses, and photographs of far trees, take some pictures more */, JSON.stringify(r)); await s.close()
})
test('a card that can do no more than it must, as many phones, draws all the same: a level with water, a land with grass and a sea', async () => {
  const tool = { quality: 'high', lacks: ['float32-filterable', 'float32-blendable', 'rg11b10ufloat-renderable', 'depth32float-stencil8', 'indirect-first-instance'] }
  for (const it of [`const l = g.level(['#######', '#..~~.#', '#.*..o#', '#######'], { style: 'dungeon' }); g.character('knight_m', { pos: l.at(1, 1), control: true, camera: 'third' })`, `g.world({ biome: 'island', size: 160 }); g.camera.look([0, 12, -30], [0, 2, 20])`]) {
    const s = await play(it, { blind: true, tool }); await s.run(0.3); assert.ok(await s.eval((g) => g.render.info.calls) > 10); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('a copy of a texture of the library is as sharp as the texture itself, whichever is worn first, and on the next card too', async () => {
  const s = await play(`g.sky(); const own = g.assets.texture('brick_old/color'), copy = own.clone(); copy.repeat.set(4, 1); g.state.wear = (k: string) => g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ map: k === 'own' ? own : copy })), { pos: [k === 'own' ? 2 : -2, 1, 6] }); g.state.wide = () => [own, copy].map((t) => (g.render.gpu.pictures.use(t) as any)?.tex.width)`, { blind: true })
  const wide = (k) => s.eval(async (g, k) => { if (k) g.state.wear(k); await __geco.run(0.2); await g.assets.settled(); await __geco.run(0.2); return g.state.wide() }, k)
  const [, first] = await wide('copy'), both = await wide('own'); assert.ok(first >= 512, String(first)); assert.deepEqual(both, [first, first]); await s.eval((g) => g.render.lose()); assert.deepEqual(await wide(), both); assert.deepEqual(await s.errors(), []); await s.close()
})
test('nothing is drawn with what has been thrown away: copies that grow in number are renewed in the picture and in its shadows, and a shader that comes late is not tried out on somebody who has gone', async () => {
  const s = await play(`g.sky({ time: 10 }); g.plane({ size: 40 }); g.camera.look([0, 2, -6], [0, 0, 4]); const S = g.state as any, many = (at: number, n: number) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'copies ' + at, flatShading: at > 0 }), n); for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i - n / 2, at * 2, 6)); m.castShadow = true; g.scene.add(m); return m }; S.a = many(0, 6); S.b = many(1, 6); S.more = () => new THREE.InstancedBufferAttribute(new Float32Array(16 * 40), 16)`, { live: true, blind: true, tool: { slow: 400, mute: true, quality: 'high' } })
  const all = await s.page.evaluate(async () => {
    const S = __geco.g.state, there = () => __blind.asked.filter((x) => /copies/.test(x.name)), { g } = __geco, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const C = g.state.c = S.a.clone(); C.material = S.a.material.clone(); C.material.name = 'copies late'; C.material.roughness = 0.3; C.material.vertexColors = true; C.geometry = S.a.geometry.clone(); C.geometry.setAttribute('color', C.geometry.attributes.normal.clone())
    g.scene.add(C); for (let i = 0; i < 100 && !there().some((x) => /late/.test(x.name)); i++) await wait(10) // its shader is asked for, and takes a while
    C.removeFromParent(); C.dispose(); S.b.instanceMatrix = S.more(); S.b.count = 40; S.b.visible = false; await wait(1500); S.b.visible = true; await wait(300); for (let i = 0; i < 4; i++) { const M = S.a.instanceMatrix; M.array = new Float32Array(16 * (10 + i)).fill(1); M.count = S.a.count = 10 + i; M.needsUpdate = true; S.a.position.y += 0.2 /* it moves, so its shadow is drawn anew */; await wait(150) } return there().length
  })
  assert.ok(all >= 2, `${all} shaders`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('where shaders are translated in the way of the picture, those that nobody needs yet leave it room: the game runs, and they come all the same', async () => {
  const s = await openGame(await buildGame(findGame(path.join(ROOT, 'examples', 'shapes'))), { sees: false, blind: true, live: true, tool: { quality: 'high', mute: true, slow: 150, blocks: true, scene: 'play' } })
  const r = await s.page.evaluate(async () => { // eight seconds of play, once all is there that the first pictures need: how much of it stands still, and how many shaders come meanwhile?
    const { gpu } = __geco.g.render; for (let i = 0; i < 400 && gpu.pending().length; i++) await new Promise((f) => setTimeout(f, 50)); window.__GECO_TOOL.slow = 400 // so long that it stands out on a machine that is busy with other tests as well
    const from = performance.now(), had = __blind.asked.length; let last = from, still = 0, n = 0; await new Promise((done) => { const f = (t0) => { const t = performance.now(), gap = t - last; last = t; n++; if (gap > 300 /* a shader; pictures of a busy machine take a third of that */) still += gap; if (t - from < 8000) requestAnimationFrame(f); else done() }; requestAnimationFrame(f) }); return { still: still / 8000, pictures: n, came: __blind.asked.length - had }
  }); assert.ok(r.came > 2 && r.still < 0.5, JSON.stringify(r)); assert.deepEqual((await s.problems()).filter((p) => p.level === 'error'), []); await s.close()
})
test('a scene that has ended is let go at once: nothing of it is held by the renderer, however often one starts again', async () => {
  const s = await play(`g.sky({ time: 'golden' }); g.plane({ size: 60, mat: 'grass_lawn' }); const all: any = g.state.all = [g.character('ranger_f', { pos: [0, 0], control: true }), g.creature('fox', { pos: [3, 2] }), g.vehicle('kart', { pos: [-4, 3] }), g.prop('barrel', { pos: [2, 5] }), g.box({ pos: [5, 1, 5], mat: 'brick_red' }), g.text3d ? g.text3d('Hello', { pos: [0, 3, 6] }) : g.ball({ pos: [0, 3, 6] })]
    g.fx('fire', [3, 0, 7]); g.hud.marker?.(all[1], {})`, { config: 'physics: true', page: { width: 320, height: 180 } })
  const cdp = await s.page.context().newCDPSession(s.page), clean = async () => { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6 }
  const again = (n) => s.eval(async (g, n) => { for (let i = 0; i < n; i++) { await g.go('play', {}); for (let k = 0; k < 130; k++) { await window.__geco.tick(1); window.__geco.draw() } } }, n)
  await s.run(0.5); await s.eval((g) => { window.__old = g.state.all.flatMap((e) => { const l = [e]; e.object?.traverse?.((o) => { l.push(o); if (o.isSkinnedMesh) l.push(o.skeleton) }); return l }).map((x) => [x.constructor.name + ' ' + (x.name ?? ''), new WeakRef(x)]) })
  await again(1); await clean(); assert.deepEqual(await s.page.evaluate(() => [window.__old.length > 20, window.__old.filter(([, r]) => r.deref()).map(([n]) => n)]), [true, []], 'nobody holds them')
  await again(8) /* until then the browser still learns to run the code faster, which takes memory as well */; const a = await clean(); await again(6); const b = await clean(); assert.ok(b - a < 1.5, `${a.toFixed(1)} MB, after six more rounds ${b.toFixed(1)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
