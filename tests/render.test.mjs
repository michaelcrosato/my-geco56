// What holds for every picture, whatever is in it: what a pass is drawn with, what each view keeps for itself, what ends with a scene, and what a device gives up that cannot keep up.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const YARD = `g.sky({ time: 9, weather: 'clear' }); g.plane({ size: 60 }); const hero = g.state.hero = g.character('ranger_f', { control: true, pos: [0, 0] })`

test('every pass is drawn with the values and pictures it has now: the first picture, the next, two views, another quality', async () => {
  const s = await play(`${YARD}; g.render.pipeline.post.rays = 1; g.render.over('own', 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return textureSampleLevel(tMap, tMapS, uv, 0); }')`, { tool: { quality: 'high' }, page: { width: 640, height: 360 } })
  const bad = await s.eval((g) => {
    const r = g.render, P = r.pipeline, { gpu } = r, { run, work } = P, bad = [], seen = new Set(); let when
    P.work = function (x, ...a) { work.call(this, x, ...a); seen.add(x.o.name); const was = x.block.data.slice(); if (x.block.fill(x.uniforms)) bad.push(`${when}: numbers of ${x.o.name}`); x.block.data.set(was); for (const p of x.pics) if (gpu.picture(p.u.value, p.type).stamp !== p.stamp) bad.push(`${when}: a picture of ${x.o.name}`) }
    P.run = function (x, ...a) { run.call(this, x, ...a); seen.add(x.name); const d = gpu.dress(x), was = d.block.data.slice(); if (d.block.write(d.fields)) bad.push(`${when}: numbers of ${x.name}`); d.block.data.set(was); for (const p of d.pics) if (gpu.picture(p.u.value, p.type).stamp !== p.stamp) bad.push(`${when}: ${p.name} of ${x.name}`) }
    const look = (rig, a) => { const d = r.sun.position.clone().normalize().applyAxisAngle(g.scene.up, a); rig.look([0, 1.6, 0], [d.x * 20, 1.6 + d.y * 20, d.z * 20]) }
    for (const [name, change] of [['one view', () => look(g.camera, 0.1)], ['turned', () => look(g.camera, 0.2)], ['two views', () => { r.split(2); look(r.rigs[0], 0.3); look(r.rigs[1], -0.3) }], ['two again', () => {}], ['low quality', () => { r.split(1); r.setQuality('low') }]]) { when = name; change(); __geco.draw() }
    P.run = run; P.work = work; return { bad, seen: ['sun mask', 'sun rays', 'own', 'grade', 'light meter'].filter((n) => !seen.has(n)) }
  })
  assert.deepEqual(bad, { bad: [], seen: [] }); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('every eye gets used to the light by itself, also in a picture of another size', async () => {
  const s = await play(YARD, { blind: true /* only that card says whose picture a view is */, tool: { quality: 'medium' }, page: { width: 640, height: 360 } })
  const r = await s.eval((g) => {
    const r = g.render, P = r.pipeline, { work } = P, log = []; P.work = function (x, ...a) { if (x.o.name === 'light meter') log.push({ was: x.uniforms.tPrev.value, now: x.onto.to.sheet, speed: x.uniforms.speed.value }); return work.call(this, x, ...a) }
    r.split(2); for (let i = 0; i < 3; i++) __geco.draw(1 / 60); r.scale = 0.7; r.resize(); __geco.draw(1 / 60); P.cut(); __geco.draw(1 / 60); P.work = work
    return log.map((x, i) => ({ own: i < 2 ? null : x.was === log[i - 2].now, other: i > 0 && x.was === log[i - 1].now, speed: x.speed }))
  })
  assert.equal(r.length, 10); assert.ok(r.slice(2).every((x) => x.own && !x.other), JSON.stringify(r)); assert.deepEqual(r.map((x) => x.speed === 1), [false, true, ...Array(6).fill(false), true, true], 'at once when it opens and after a cut, slowly in between'); await s.close()
})

test('stages, effects and painted pictures end with their scene, those of a plugin stay, and a plugin may light a scene that begins', async () => {
  const s = await play(`import { game, THREE, Work } from 'geco'
const paint = 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(uv, 0, 1); }', same = 'fn paint(uv: vec2f, px: vec2f) -> vec4f { return textureSampleLevel(tMap, tMapS, uv, 0); }', kept: any = {}
game({ title: 'Ends', plugins: [{ name: 'mine', install(g) { g.render.pipeline.stages.late.push(() => {}); g.render.over('always', same) }, sceneStart(g) { g.light({ pos: [0, 2, 0] }); g.render.over('begins', same) } }], play(g) {
  const P = g.render.pipeline; g.plane({ size: 20 }); P.stages.solid.push(() => {}); P.keeps.picture++; P.needsCopy++; g.render.over('own', same)
  const show = (map: THREE.Texture) => g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map })), { pos: [0, 1, 4] }); show(g.render.paint('mine', 64, paint)); show(kept.shown ??= g.render.paint('kept', 64, paint)); kept.later ??= g.render.paint('for later', 64, paint); g.state.show = () => show(kept.later); g.state.kept = kept
} })`), r = []
  const look = () => s.eval((g) => { const P = g.render.pipeline; return { stages: Object.values(P.stages).map((l) => l.filter((f) => !f.stays /* the engine's own */).length), after: P.after.map((x) => x.name), keeps: P.keeps.picture, needs: P.needsCopy, lamps: g.render.lamps.length, pictures: g.render.info.pictures } })
  for (let i = 0; i < 5; i++) { await s.run(0.2); r.push(await look()); if (i < 4) await s.eval(async (g) => { g.go('play', {}, 0); await __geco.run(0.1) }) }
  for (const x of r) { const { pictures, ...rest } = x; assert.deepEqual(rest, { stages: [0, 1, 1], after: ['always', 'begins', 'own'], keeps: 1, needs: 1, lamps: 1 }) } assert.ok(r[4].pictures <= r[1].pictures, r.map((x) => x.pictures).join())
  const cards = () => s.eval((g) => [!!g.state.kept.shown.card, !!g.state.kept.later.card]); assert.deepEqual(await cards(), [true, false], 'what the next scene shows stays'); await s.eval((g) => { g.state.show() }); await s.run(0.1); assert.deepEqual(await cards(), [true, true], 'and what it shows later comes again'); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('what a compute shader was asked for last does not hold up the next scene when it is gone with its sheets', async () => {
  const s = await play(`import { game, Work } from 'geco'
game({ title: 'Work', play(g) { g.plane({ size: 20 }); const { gpu } = g.render, sheet = gpu.pictures.sheet('heat', 32, 32, 'rgba16float', { storage: true }), w = new Work(gpu, { name: 'heat', onto: { to: { sheet } }, code: '@compute @workgroup_size(8, 8) fn go(@builtin(global_invocation_id) id: vec3u) { textureStore(to, id.xy, vec4f(1)); }' }); g.update(() => w.run(4, 4)); g.onEnd(() => { w.dispose(); sheet.dispose() }) }, scenes: { next(g) { g.plane({ size: 20 }) } } })`)
  await s.eval(async (g) => { for (let i = 0; i < 6; i++) { await __geco.tick(1); __geco.draw() } g.go('next', {}, 0); for (let i = 0; i < 4; i++) await __geco.tick(1); __geco.draw() }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('materials with pictures and colours of their own go with the scene that asked for them, those that come again stay the same', async () => {
  const s = await play(`g.plane({ size: 20 }); const map = new THREE.CanvasTexture(document.createElement('canvas')); ((window as any).maps ??= []).push(new WeakRef(map)); g.box({ pos: [0, 1], mat: { map } }); g.box({ pos: [2, 1], mat: g.pick(['#111111', '#222222']) + g.int(16, 99) }); g.state.red = g.mat('#cc3322'); g.state.wood = g.mat('brick_old'); const blue = g.mat('#2233cc') as any; g.state.blue = [blue.opacity, blue.color.getHexString(), blue.hooks?.length ?? 0]; blue.opacity = 0.2; blue.color.set('red'); hook(blue, { name: 'hot', uniforms: { heat: { value: 1 } }, surface: 's.glow += m.heat;' }); const green = g.mat('#22cc33') as any; g.state.green = Object.keys(green.userData).join(); green.userData.late = true`, { imports: 'hook' })
  const same = await s.eval(async (g) => { const out = []; for (let i = 0; i < 6; i++) { const { red, wood } = g.state; g.go('play', {}, 0); await __geco.run(0.2); out.push(g.state.red === red && g.state.wood === wood, `${g.state.blue}` === '1,2233cc,0', !g.state.green.includes('late')) } return out }); assert.ok(same.every(Boolean), `the same description, the same material, as it was made: ${same}`)
  const cdp = await s.page.context().newCDPSession(s.page); let left; for (let i = 0; i < 6 && (!left || left.slice(0, 4).includes(true)); i++) { await cdp.send('HeapProfiler.collectGarbage'); left = await s.eval(async () => { await new Promise((r) => setTimeout(r, 60)); return window.maps.map((r) => !!r.deref()) }) }
  assert.equal(left.length, 7); assert.deepEqual(left.slice(0, 4), [false, false, false, false], left.join()); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a level without power leaves no darkness behind for the scene after it', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Dark', play(g) { const l = g.level('#####\\n#S..#\\n#...#\\n#####', { legend: { S: 'mark' } }); l.power = 0 }, scenes: { hill(g) { g.sky(); g.plane({ size: 40 }) } } })`)
  const at = () => s.eval((g) => { const P = g.render.pipeline; return [P.dim, P.room] }); await s.run(0.2); assert.equal((await at())[0], 0); await s.eval(async (g) => { g.go('hill', {}, 0); await __geco.run(0.2) }); assert.deepEqual(await at(), [1, 0]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a player who steps out of the first level into the open sees that at once, while the shaders of the open are still on their way', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Out', play(g) { g.level('#####\\n#S..#\\n#...#\\n#####', { legend: { S: 'mark' } }); g.camera.look([2, 1.5, 2], [6, 1, 5]) }, scenes: { hill(g) { g.sky(); g.plane({ size: 40 }); g.camera.look([0, 2, -6], [0, 1, 0]) } } })`, { live: true, blind: true, tool: { slow: 300, quality: 'high' }, page: { width: 320, height: 180 } })
  await s.page.waitForFunction(() => __geco.g.render.pipeline.bounce?.good, null, { timeout: 90000 }); await s.eval((g) => { g.go('hill', {}, 0) }); await s.page.waitForFunction(() => __geco.g.sceneName === 'hill' && __geco.g.time > 0.5 && !__geco.g.render.pipeline.bounce.good.o.common, null, { timeout: 90000 }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the picture fits its place on the page when only that changes, and a window that goes to a sharper display', async () => {
  const s = await play(YARD, { tool: { quality: 'high' }, page: { width: 640, height: 360 } }), size = () => s.eval((g) => { __geco.draw(); const { width, height } = g.render.canvas; return [width, height, +g.camera.three.aspect.toFixed(3)] }); assert.deepEqual(await size(), [640, 360, 1.778])
  await s.eval((g) => { g.root.style.width = '320px' }); await s.page.waitForFunction(() => __geco.g.render.stale, null, { timeout: 20000 }); assert.deepEqual(await size(), [320, 360, 0.889]); await s.eval((g) => { g.root.style.width = '' }); await s.page.waitForFunction(() => __geco.g.render.stale, null, { timeout: 20000 })
  const cdp = await s.page.context().newCDPSession(s.page); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 2, mobile: false }); await s.page.waitForFunction(() => devicePixelRatio === 2); assert.deepEqual(await size(), [1280, 720, 1.778]); assert.deepEqual(await s.errors(true), []); await s.close()
})

/** What a device does in so many seconds whose card needs so many milliseconds for a picture: at full quality, after one step down, after two. clock: does it say so itself? cap: the browser shows a picture every so many milliseconds at best. */
const budget = (s, cost, { seconds = 180, clock = false, cap = 1000 / 60 } = {}) => s.eval((g, [cost, seconds, clock, cap]) => {
  const r = g.render, { hold } = g.tool, out = []; g.tool.hold = false; r.setQuality('high'); r.fps = 60; r.slow = 0; let was = '0 1'
  for (let t = 0; t < seconds;) { const ms = cost[r.lean] * r.scale ** 2, dt = Math.max(cap, ms) / 1000; r.gpu.time = clock ? ms : 0; r.gpu.took = ms + 1; r.measure(Math.min(0.1, dt)); t += dt; const now = `${r.lean} ${+r.scale.toFixed(2)}`; if (now !== was) out.push([Math.round(t), was = now]) }
  g.tool.hold = hold; r.setQuality('high'); return out
}, [cost, seconds, clock, cap])
test('a device that cannot keep up gives up what it must once, and does not try the same again and again; one that shows few pictures to save power gives up nothing', async () => {
  const s = await play(YARD, { tool: { quality: 'high' }, page: { width: 1600, height: 900 } })
  for (const clock of [false, true]) {
    const poor = await budget(s, [22, 10, 6], { clock }), ends = poor.at(-1)[1]; assert.ok(poor.length > 0 && poor.length < 9 && ends === '1 1', `clock ${clock}: ${JSON.stringify(poor)}`)
    assert.deepEqual(await budget(s, [9, 6, 4], { clock, cap: 1000 / 30 }), [], 'thirty pictures a second, and the card rests'); assert.deepEqual(await budget(s, [12, 8, 5], { clock }), [])
    const slow = await budget(s, [60, 40, 30], { clock, seconds: 60 }); assert.ok(+slow.at(-1)[1].split(' ')[1] < 0.8, `${JSON.stringify(slow)}`)
  }
  // The first steps give up shadows and beams: the pictures they were drawn on go with them.
  const mb = await s.eval((g) => { const r = g.render, out = []; for (const lean of [0, 1, 0]) { r.lean = lean; r.afford(); __geco.draw(); out.push([r.info.mb, r.pipeline.sets.size]) } return out }); assert.ok(mb[1][0] < mb[0][0] - 20 && mb.every((x) => x[1] === 1), JSON.stringify(mb)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what a picture was drawn on in another size is given back when nobody draws on it any more, and the wires of a fence stay wires at every quality', async () => {
  const s = await play(`${YARD}; g.box({ pos: [3, 1], mat: 'fence_chainlink' })`, { tool: { quality: 'high' }, page: { width: 640, height: 360 } }), sizes = () => s.eval((g) => [...g.render.pipeline.sets.values()].map((t) => t.w))
  await s.eval((g) => { const r = g.render; r.split(2); __geco.draw(); r.whole = true; __geco.draw(); r.whole = false; __geco.draw() }); assert.deepEqual(await sizes(), [640, 320]); await s.eval(() => { for (let i = 0; i < 310; i++) __geco.draw() }); assert.deepEqual(await sizes(), [320])
  const m = await s.eval((g) => { const m = g.mat('fence_chainlink'); return [m.alphaToCoverage, m.alphaTest] }); assert.ok(m[0] && m[1] > 0, m.join()); await s.close()
})
test('a page that has no size yet does not decide how finely edges are drawn when it is large', async () => {
  const s = await play(YARD, { tool: { quality: 'low' }, page: { width: 1280, height: 720 } })
  const r = await s.eval(async (g) => { const r = g.render, { style } = g.root, was = style.cssText, all = []; for (const [w, h] of [[1, 1], [400, 300], [0, 0]]) { style.cssText = w ? `${was};width:${w}px;height:${h}px` : was; r.resize(); r.setQuality('low'); all.push(r.quality.msaa) } style.cssText = `${was};width:300px;height:200px`; r.setQuality('low'); style.cssText = was; r.resize(); await r.warm(); all.push(r.quality.msaa); return all })
  assert.deepEqual(r, [0, 4, 0, 0]); await s.close()
})

test('a view goes on with what it kept, however fast the game runs on however slow a card; every stage is called in every picture; what three.js can be told of a scene and nobody draws is said', async () => {
  const s = await play(`${YARD}; g.state.late = 0; g.render.pipeline.stages.late.push(() => { g.state.late++ }); g.scene.fog = new THREE.Fog('#aabbcc', 5, 50); g.scene.environment = new THREE.Texture()`, { tool: { quality: 'high' }, page: { width: 320, height: 180 } })
  const r = await s.eval((g) => { const { gpu, pipeline: P } = g.render, row = () => P.seens.get(g.camera.three).row, out = []; g.state.late = 0; for (const patient of [false, true]) { gpu.patient = patient; P.cut(); for (let i = 0; i < 5; i++) { g.render.frame(1 / 60); P.now = 100 + i * 0.2; g.render.draw(1 / 60) } out.push(row()) } return { out, late: g.state.late } })
  assert.deepEqual(r, { out: [4, 0], late: 10 }); const said = (await s.errors(true)).join('\n'); assert.match(said, /scene\.fog[^]*g\.sky[^]*scene\.environment[^]*setEnvironment/); await s.close()
})

test('of many lamps the nearest glow and throw shadows, for everybody at the screen; one that flickered shines as before', async () => {
  const s = await play(`${YARD}; for (let i = 0; i < 60; i++) g.light({ pos: [30, 2, 60 - i], glow: true, power: 0.2 }); for (let i = 0; i < 6; i++) g.light({ pos: [i * 0.1, 3, 0], toward: [0, 0, 5], shadow: true }); g.state.far = g.light({ pos: [30, 3, 0], toward: [30, 0, 5], shadow: true }); g.state.lamp = g.light({ pos: [0, 2, 9], flicker: 1 })`, { page: { width: 640, height: 360 } })
  const r = await s.eval(async (g) => {
    const r = g.render, H = r.halos, nearest = () => { let z = Infinity; for (let i = 0; i < H.n; i++) z = Math.min(z, H.at.array[i * 4 + 2]); return z }, out = {}
    r.split(2); r.rigs[0].look([0, 2, -4], [0, 1, 0]); r.rigs[1].look([30, 2, -4], [30, 1, 0]); for (let i = 0; i < 20; i++) __geco.draw(1 / 60); out.nearest = nearest(); out.shade = g.state.far._shine.shade
    g.state.lamp.flicker = 0; for (let i = 0; i < 60; i++) __geco.draw(1 / 60); out.lamp = g.state.lamp._f; return out
  })
  assert.equal(r.nearest, 1); assert.ok(r.shade >= 0, 'the lamp before the second player has a shadow'); assert.ok(r.lamp > 0.99, `${r.lamp}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a lamp and the camera go along with whoever is carried by somebody else', async () => {
  const s = await play(`const ship = g.box({ pos: [10, 1, 5], rot: Math.PI / 2 }), gun = g.box({ size: 0.4 }); ship.attach(gun, [0, 2, 1]); g.state.l = g.light({ on: gun, pos: [0, 0, 1], toward: [0, 0, 5] })
    g.state.b = g.box({ pos: [40, 1, 42] }); g.state.cart = g.box({ pos: [40, 1, 40], body: 'none' }); g.camera.follow([g.box({ pos: [38, 1, 38] }), g.state.b], 'group')`)
  await s.run(0.1); const r = await s.eval((g) => { __geco.draw(); const { _w, _d } = g.state.l; return [..._w.toArray(), ..._d.toArray()].map((v) => Math.round(v * 100) / 100 + 0) }); assert.deepEqual(r, [12, 3, 5, 1, 0, 0])
  const far = () => s.eval((g) => { for (let i = 0; i < 60; i++) g._frame(1 / 60, 1, false); return g.camera.focus }), was = await far(); await s.eval((g) => { g.state.cart.attach(g.state.b, [0, 1, 0]) }); const now = await far(); assert.ok(Math.abs(now - was) < 2, `both in view from ${was} m, and once the one is carried from ${now} m`); await s.close()
})
test('no number that is none gets into the picture, and whoever let it in is told: lamps, settings of the picture; a lamp that is turned by hand keeps its width', async () => {
  const s = await play(`${YARD}; g.state.Point = THREE.PointLight; g.state.l = [0, 1].map((i) => g.light({ pos: [i, 3, 0], toward: [i, 0, 5] }))`), at = (fn) => s.eval(fn)
  assert.deepEqual(await at((g) => { const [a, b] = g.state.l; a.dir.set(3, -4, 0); b.pos.x = NaN; const l = new g.state.Point('#ffffff', 3); l.position.x = NaN; g.scene.add(l); g.render.pipeline.post.exposure = 0 / 0; g.render.pipeline.post.bloom = undefined; g.render.pipeline.post.flash = [1, 0, 0, 0 / 0]; __geco.draw(); const { post, shines, lights } = g.render.pipeline; return [lights.n, shines.length, shines[0].dir.toArray().map((v) => +v.toFixed(3)), post.exposure, post.bloom, post.flash[3]] }), [1, 1, [0.6, -0.8, 0], 1, 0.35, 0])
  const said = (await s.errors(true)).join('\n'); assert.match(said, /lamp is nowhere[^]*post\.exposure is NaN[^]*post\.bloom is undefined[^]*post\.flash/); await s.close()
})
test('the picture is sharp where the camera looks, or where the game says', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Sharp', post: { dof: 0.6 }, play(g) { g.plane({ size: 20 }); g.box({ pos: [0, 1] }); g.camera.look([0, 1, -7], [0, 1, 0]) }, scenes: { near(g) { g.plane({ size: 20 }); g.camera.look([0, 1, -7], [0, 1, 0]); g.render.pipeline.post.focus = 3 } } })`, { tool: { quality: 'high' } }), focus = () => s.eval((g) => { __geco.draw(); __geco.draw(); return g.render.pipeline.post.focus })
  await s.run(0.1); assert.equal(await focus(), 7); await s.eval((g) => { g.camera.look([0, 1, -9], [0, 1, 0]) }); assert.equal(await focus(), 9); const go = (n) => s.eval(async (g, n) => { g.go(n, {}, 0); await __geco.run(0.1) }, n); await go('near'); assert.equal(await focus(), 3); await go('play'); assert.equal(await focus(), 7); await s.close()
})
test('two views that look in different ways draw their shadows into the same maps', async () => {
  const s = await play(YARD, { tool: { quality: 'low' }, page: { width: 640, height: 360 } })
  const made = await s.eval((g) => { const r = g.render, P = r.gpu.pictures, { sheet } = P, made = []; r.split(2); r.rigs[0].follow(g.state.hero, 'top'); r.rigs[1].follow(g.state.hero, 'third'); __geco.draw(); P.sheet = function (name, ...a) { made.push(name); return sheet.call(this, name, ...a) }; for (let i = 0; i < 3; i++) __geco.draw(); P.sheet = sheet; return made })
  assert.deepEqual(made, []); await s.close()
})
test('a portrait taken beside the game leaves its picture alone: the cones of its lamps, and what its view has kept', async () => {
  const s = await play(`g.sky({ time: 'night' }); g.plane({ size: 60 }); const l = new THREE.SpotLight('#ffffff', 200, 30, 0.4); l.position.set(0, 6, 0); g.scene.add(l, l.target)`, { tool: { quality: 'high' }, page: { width: 640, height: 360 } })
  await s.run(0.3); const r = await s.eval(async (g) => { const P = g.render.pipeline, seen = () => { const p = P.seens.get(g.camera.three); return p.kept && p.row }; for (let i = 0; i < 240; i++) { if (i % 40 < 6) g.portrait('panda', { turn: i / 1000, size: 64 + (i % 40) * 16 }); await __geco.tick(1); __geco.draw() } return { cones: g.render.gpu.turns.CONES, row: seen() } })
  const maps = await s.eval((g) => { const { pipeline: P, sun, gpu } = g.render, { place } = sun, out = []; sun.place = function (...a) { const l = place.apply(this, a); out.push(l.length === this.taken); return l }; gpu.clock = (end) => { if (!end) out.push('timed') }; g.sky({ time: 'noon' }); P.lazy = true; for (const k of ['dragon', 'panda']) g.portrait(k, { view: 'body', turn: 0.2 }); delete sun.place; delete gpu.clock; return out }); assert.deepEqual(maps, [true, true], 'no shadow of the one falls into the picture of the other, and the clock of the card is for the game')
  assert.equal(r.cones, true); assert.ok(r.row >= 240, `${r.row} pictures in a row`); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('in a pause the camera stands still, whatever the hero was doing', async () => {
  const s = await play(YARD); const r = await s.eval(async (g) => {
    const c = g.camera, h = g.state.hero, out = {}; for (const mode of ['first', 'third']) {
      c.follow(h, mode); for (let i = 0; i < 40; i++) { await __geco.tick(1); __geco.draw() } c.yaw = 0; g.paused = true; h.vel.set(5, 0, 1); __geco.draw(); const at = c.three.position.clone(), q = c.three.quaternion.clone(); let far = 0; for (let i = 0; i < 240; i++) { __geco.draw(1 / 60); far = Math.max(far, at.distanceTo(c.three.position) + q.angleTo(c.three.quaternion)) } g.paused = false; out[mode] = far
    } return out
  })
  assert.ok(r.first < 1e-3 && r.third < 1e-3, JSON.stringify(r)); await s.close()
})
test('in a pause a game may still send the camera to another view, as a shop or a menu of its own does: it glides there and turns round it', async () => {
  const s = await play(YARD); const [far, near, turned] = await s.eval(async (g) => {
    const c = g.camera, shop = g.box({ pos: [30, 0] }), away = () => c.three.position.distanceTo(shop.pos), show = (n) => { for (let i = 0; i < n; i++) __geco.draw(1 / 60) }; c.follow(g.state.hero, 'third'); await __geco.run(0.5); show(5); const time = g.time, far = away(); g.paused = true; c.follow(shop, 'orbit'); show(120); const near = away(), was = c.yaw; show(60); const turned = c.yaw - was; g.paused = false; if (g.time !== time) throw new Error('the world went on'); return [far, near, turned]
  })
  assert.ok(far > 20 && near < 15, `it stands ${near} m away, and stood ${far} m away`); assert.ok(turned > 0.05, `it turned by ${turned}`); await s.close()
})

test('whoever comes too close to a pair of eyes is drawn as far off in split screen as alone', async () => {
  const s = await play(`g.plane({ size: 40 }); g.state.all = [[0, 0], [0, 0.62], [9, 0]].map((pos) => g.character('ranger_f', { pos }))`, { page: { width: 640, height: 360 } })
  const far = (n) => s.eval((g, n) => { const r = g.render, [a, b, c] = g.state.all; r.split(n); r.rigs[0].follow(a, 'first'); if (n > 1) r.rigs[1].follow(c, 'first'); for (let i = 0; i < 60; i++) __geco.draw(1 / 60); return b._ob.position.z - b.pos.z }, n)
  const alone = await far(1), two = await far(2); assert.ok(alone > 0.05, `${alone}`); assert.ok(Math.abs(alone - two) < 0.01, `${alone} m alone, ${two} m beside another view`); await s.close()
})

test('every picture of a material lies where its own offset and repeat put it, on points as well, and with the map if it says nothing; what is not drawn is told', async () => {
  const s = await play(`const { MeshBasicMaterial: Flat, Mesh, PlaneGeometry } = THREE, half = (a: number[], b: number[], moved = true) => { const t = new THREE.DataTexture(new Uint8Array([...a, 255, ...b, 255]), 2, 1); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (moved) { t.repeat.set(0.5, 1); t.offset.set(0.5, 0) } t.needsUpdate = true; return t }
    const R = [255, 0, 0], G = [0, 255, 0], K = [0, 0, 0], W = [255, 255, 255], glow = (o: any) => new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', ...o }), plane = (m: any, z = 0) => { const x = new Mesh(new PlaneGeometry(1.6, 1.6), m); x.rotation.y = Math.PI; x.position.z = z; return x }, points = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]), new THREE.PointsMaterial({ map: half(R, G), size: 1.6 }))
    const L: any[][] = [[plane(glow({ emissiveMap: half(R, G) }))], [plane(new Flat({ color: '#ff0000', alphaMap: half(W, K), transparent: true })), plane(new Flat({ color: '#00ff00' }), 0.4)], [plane(glow({ map: half(G, G, false), emissiveMap: half(R, G) }))], [points], [plane(glow({ map: half(K, K), emissiveMap: half(R, G, false) }))]]
    L.forEach((l, i) => { const o = new THREE.Group(); o.add(...l); o.position.x = 4 - i * 2; g.scene.add(o) }); g.camera.look([0, 0, -10], [0, 0, 0], 40)
    g.state.told = () => { g.scene.add(plane(new Flat({ blending: THREE.AdditiveBlending })), plane(new Flat({ stencilWrite: true })), new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1)]), new THREE.LineDashedMaterial())) }`, { sees: true, page: { width: 320, height: 180 } })
  const seen = await s.eval(async (g) => { const { w, h, data } = await g.render.pixels(); return [4, 2, 0, -2, -4].map((x) => { const p = g.camera.three.position.clone().set(x, 0, 0).project(g.camera.three), i = (Math.round((1 - p.y) / 2 * h) * w + Math.round((p.x + 1) / 2 * w)) * 4; return [...data.slice(i, i + 3)] }) })
  assert.deepEqual(await s.errors(true), []); assert.ok(seen.every(([r, g, b]) => g > 150 && r < 90 && b < 90), `all of them green: ${seen.join(' | ')}`)
  await s.eval((g) => { g.state.told(); __geco.draw(); __geco.draw() }); const said = (await s.errors(true)).join('\n'); assert.match(said, /mixes with what lies behind it[^]*transparent: true/); assert.match(said, /stencilWrite[^]*renderOrder/); assert.match(said, /dashSize, which is not drawn/); await s.close()
})

test('a torch switched on in play is no bare bulb until the shaders for it are there, and where a game has a button for one they are there from the start', async () => {
  const see = async (config) => { const s = await play(`g.plane({ size: 20 }); g.box({ pos: [0, 0.5, 0] }); g.camera.look([0, 3, 6], [0, 0, 0])`, { config, blind: true, live: true, tool: { slow: 60 } }), out = await s.eval(async (g) => {
    const P = g.render.pipeline, next = () => new Promise((r) => requestAnimationFrame(r)), first = P.gpu.turns.CONES; for (let i = 0; i < 600 && (P.gpu.pending(true).length || i < 30); i++) await next()
    const l = g.light({ pos: [0, 2, 3], toward: [0, 0, 0], cone: 1.4, power: 1, color: '#ffffff', shadow: true }), seen = []; for (let i = 0; i < 400 && seen.filter((x) => x[0]).length < 20; i++) { await next(); if (l._level === 1 && P.lights.n === 1) seen.push([P.gpu.turns.CONES, P.lights.list[4] / 60]) } return { first, seen } }); assert.deepEqual(await s.errors(), []); await s.close(); return out }
  const plain = await see(''), before = plain.seen.filter(([on]) => !on), after = plain.seen.filter(([on]) => on); assert.equal(plain.first, false); assert.ok(before.length && after.length, `some pictures without them and some with: ${before.length}, ${after.length}`)
  for (const [, power] of before) assert.ok(power > 0.05 && power < 0.2, `as much light as the cone holds: ${power}`); for (const [, power] of after) assert.ok(Math.abs(power - 1) < 1e-6, `all of it: ${power}`)
  const torch = await see(`controls: ['light']`); assert.equal(torch.first, true); assert.ok(torch.seen.length && torch.seen.every(([on, power]) => on && Math.abs(power - 1) < 1e-6), JSON.stringify(torch.seen.slice(0, 5)))
})
