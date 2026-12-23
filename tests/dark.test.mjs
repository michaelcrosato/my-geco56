// Dark places that one can still read: what the lamps, the night light and the exposure leave visible, and where eyes look and stand.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const MAP = `
  ##########
  #S...#...#
  #....+...#
  #....#...#
  ##+#######
  #........#
  ##########`
/** Share of a picture darker than an ordinary screen shows, in percent, and its middle brightness. */
const dark = async (s) => { await s.page.evaluate(() => { __geco.g.render.pipeline.cut(); __geco.draw(); __geco.draw() }); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const v = []; for (let i = 0; i < data.length; i += info.channels) v.push(data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722); v.sort((a, b) => a - b); return { black: v.findIndex((x) => x >= 12) / v.length * 100, middle: v[v.length >> 1] } }

test('worn rooms can be read at first glance in the look horror, stay shapes without power, and come back to life with it', async () => {
  for (const style of ['asylum', 'plant', 'manor']) {
    const s = await play(`const l = g.state.l = g.level(\`${MAP}\`, { style: '${style}', seed: 5, legend: { S: 'mark' } }); const h = g.character('ranger_f', { pos: l.find('S')[0], control: true }); g.camera.follow(h, { mode: 'first' })`, { config: "look: 'horror'", sees: true, page: { width: 480, height: 270 } }); await s.run(0.5)
    const on = await dark(s); await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.5); const off = await dark(s); await s.eval((g) => { g.render.pipeline.post.local = 0 }); const raw = await dark(s)
    assert.ok(on.black < 12, `${style}: ${on.black.toFixed(0)} % of the lit room is black`); assert.ok(off.black < 45, `${style}: ${off.black.toFixed(0)} % is black without power`); assert.ok(on.middle > off.middle * 1.4, `${style}: the power makes little difference, ${off.middle.toFixed(0)} to ${on.middle.toFixed(0)}`); assert.ok(raw.black > off.black, `${style}: local exposure lifts nothing`)
    assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('the look horror is a photograph at night: hardly any colour in the shadows or under lamps, and the two lie far apart', async () => {
  const s = await play(`const l = g.level(\`${MAP}\`, { style: 'asylum', seed: 5, legend: { S: 'mark' }, rooms: { S: 'old_ward' } }); for (const q of l.lamps) q.flicker = 0; void (0); const h = g.character('ranger_f', { pos: l.find('S')[0], control: true }); g.camera.follow(h, { mode: 'first' })`, { config: "look: 'horror'", sees: true, page: { width: 480, height: 270 } }); await s.run(0.5)
  await s.page.evaluate(() => { __geco.g.render.pipeline.cut(); __geco.draw(); __geco.draw() }); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), px = []
  for (let i = 0; i < data.length; i += info.channels) { const [r, g, b] = data.subarray(i, i + 3); px.push([r * 0.2126 + g * 0.7152 + b * 0.0722, r, g, b]) } px.sort((a, b) => a[0] - b[0])
  const mean = (from, to) => { const l = px.slice(px.length * from | 0, px.length * to | 0); return [0, 1, 2, 3].map((k) => l.reduce((n, p) => n + p[k], 0) / l.length) }, low = mean(0.05, 0.3), high = mean(0.85, 0.97), line = (v) => (v / 255) ** 2.2
  const lean = (c) => (Math.max(c[1], c[2], c[3]) - Math.min(c[1], c[2], c[3])) / Math.max(c[1], c[2], c[3]); assert.ok(lean(low) < 0.25, `shadows ${low.map(Math.round)} have a colour`); assert.ok(lean(high) < 0.3 && high[1] >= high[3], `lit parts ${high.map(Math.round)} are not a warm white`); assert.ok(line(high[0]) / line(low[0]) > 6, `contrast ${(line(high[0]) / line(low[0])).toFixed(1)}`)
  // Doors come from a pool of copies: each has to keep the shader that paints it.
  assert.ok(await s.eval((g) => { let all = 0, own = 0; g.scene.traverse((o) => { if (o.name === 'pool:metal_painted_rusty') { all++; if (Object.prototype.hasOwnProperty.call(o.material, 'onBeforeCompile')) own++ } }); return all > 0 && all === own }), 'doors lost their paint')
  await s.eval((g) => g.dread(1, 'cold')); await s.run(1.5); assert.deepEqual(await s.eval(() => { const e = document.querySelector('.g-dread .c'); return [+e.style.opacity > 0.5, e.style.backgroundImage.split('url(').length - 1, /gradient/.test(getComputedStyle(e).backgroundImage)] }), [true, 4, false])
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('no place in a worn room is far from a lamp that works, signs shine over the ways out, and flames go out with the power', async () => {
  for (const style of ['asylum', 'bunker', 'outpost', 'plant', 'manor']) {
    const s = await play(`g.state.l = g.level(\`${MAP}\`, { style: '${style}', seed: 3, legend: { S: 'mark' } })`); await s.run(0.2)
    const r = await s.eval((g) => { const l = g.state.l, dim = ['isolation', 'holding', 'switchroom', 'genshed', 'coldstore', 'attic']; return { far: l.rooms.filter((r) => !dim.includes(r.theme)).map((r) => [r.theme, Math.max(...r.cells.filter((c) => c.kind === 'floor').map((c) => Math.min(...l.lamps.filter((q) => q.room === r.id && q.on && !q.backup && !q.always).map((q) => Math.hypot(q.pos.x - c.pos.x, q.pos.z - c.pos.z)))))]), signs: l.lamps.filter((q) => q.always).length } })
    for (const [theme, far] of r.far) assert.ok(far < 7.6, `${style} ${theme}: ${far.toFixed(1)} m to the nearest lamp`); assert.equal(r.signs > 0, ['asylum', 'bunker', 'plant'].includes(style), `${style}: ${r.signs} signs`); await s.close()
  }
  const s = await play(`g.state.l = g.level(\`${MAP}\`, { style: 'crypt', legend: { S: 'mark' } })`); await s.run(0.2); const lit = () => s.eval((g) => { let n = 0; g.scene.traverse((o) => { if (o.name === 'flames') { const c = o.geometry.attributes.aCol; for (let i = 0; i < c.count; i++) if (c.getX(i) > 0) n++ } }); return n })
  assert.ok(await lit() > 3); await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.2); assert.equal(await lit(), 0); await s.eval((g) => { g.state.l.power = 1 }); await s.run(0.6); assert.ok(await lit() > 3); await s.close()
})
test('the first look is down a free view, unless the game has said where to look', async () => {
  const start = async (hero, camera = '') => { const s = await play(`const l = g.level(\`${MAP.replace('S', '.').replace('........', '.......S')}\`, { style: 'bunker', legend: { S: 'mark' } }), h = g.state.h = g.character('ranger_f', { pos: l.find('S')[0], control: true${hero} }); g.camera.follow(h, { mode: 'first'${camera} })`); await s.run(0.1); const r = await s.eval((g) => { const h = g.state.h, a = g.camera.yaw; return { yaw: a, pitch: g.camera.pitch, free: g.ray([h.pos.x, h.pos.y + 1.6, h.pos.z], [Math.sin(a), 0, Math.cos(a)], { ignore: h })?.dist ?? 99 } }); await s.close(); return r }
  const own = await start(''); assert.ok(own.free > 8, `it looks at something ${own.free.toFixed(1)} m away`); assert.ok(Math.abs(own.pitch) < 0.1)
  assert.ok(Math.abs((await start(', rot: 0')).yaw) < 0.01, 'rot is what the game says'); assert.ok(Math.abs((await start('', ', yaw: 0.5')).yaw - 0.5) < 0.01, 'yaw is what the game says')
})
test('eyes stay out of walls and out of faces, and what is near does not vanish', async () => {
  const s = await play(`g.floor?.(); g.box({ pos: [0.62, 1.5, 0], size: [0.3, 3, 8], body: 'static' }); const h = g.state.h = g.character('ranger_f', { pos: [0, 0], rot: 0, control: true }); g.camera.follow(h, { mode: 'first' }); g.state.foe = g.character('real_gaunt', { pos: [0, 0.75], rot: Math.PI, hp: 50, tag: 'foe' })`); await s.run(0.5)
  const r = await s.eval((g) => { let head; g.state.foe._ob.traverse((o) => { if (!head && o.isBone && /head$/i.test(o.name)) head = o }); const c = g.camera.three, m = head.matrixWorld.elements, was = [g.state.foe.pos.x, g.state.foe.pos.z]; return { near: c.near, head: Math.hypot(m[12] - c.position.x, m[13] - c.position.y, m[14] - c.position.z), x: c.position.x, was } })
  assert.ok(r.near <= 0.05); assert.ok(r.head > 0.55, `a face ${r.head.toFixed(2)} m before the eyes`); assert.ok(r.x < 0.32, `the eye is at ${r.x}`); assert.deepEqual(await s.errors(), []); await s.close()
})
