// One picture on every device: weak ones show it softer, not darker, brighter or in other colours. And what a torch and the lamps of a place promise.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'
import { browser } from '../tools/browser.mjs'

const card = (await browser()).gpu !== 'software'

const MAP = `
  ###########
  #A...#B...#
  #....#....#
  #....#....#
  ##+####+###
  #S........#
  ##+####+###
  #C...#D...#
  #....#....#
  #....#....#
  ###########`
const W = 480, H = 270, body = (style, more = '') => `const l = g.state.l = g.level(\`${MAP}\`, { style: '${style}', seed: 5, legend: { S: 'mark', A: 'mark', B: 'mark', C: 'mark', D: 'mark' } }); for (const q of l.lamps) if (q.flicker >= 0.9) q.flicker = 0; const h = g.state.h = g.character('ranger_f', { pos: l.find('S')[0], rot: Math.PI / 2, control: true }); g.camera.follow(h, { mode: 'first', yaw: Math.PI / 2, pitch: 0.12 }); g.state.torch = h.torch({ on: false }); ${more}`
/** The picture as the player sees it, in 4 by 3 parts: brightness of all, of the brightest hundredth, and the colour of each part. */
const look = async (s) => {
  await s.page.evaluate(() => { __geco.g.render.pipeline.cut(); __geco.draw(); __geco.draw() }); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), n = info.width * info.height, parts = Array.from({ length: 12 }, () => [0, 0, 0]), all = []
  for (let i = 0; i < n; i++) { const p = i * info.channels, k = Math.floor((i % info.width) / info.width * 4) + 4 * Math.floor(Math.floor(i / info.width) / info.height * 3); all.push(data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722); for (let c = 0; c < 3; c++) parts[k][c] += data[p + c] * 12 / n }
  all.sort((a, b) => a - b); return { mean: all.reduce((a, b) => a + b, 0) / n, top: all[n * 0.99 | 0], parts }
}
const near = (a, b, slack = 6) => Math.abs(a - b) <= Math.max(a, b) * 0.27 + slack

test('every quality shows the same picture: with power, without, and by torchlight', async () => {
  const seen = {}, on = card ? { asylum: ['low', 'medium', 'high', 'ultra'], outpost: ['low', 'high'] } : { asylum: ['low', 'high'], outpost: ['low', 'high'] } /* the processor would draw for minutes */, styles = Object.keys(on); await Promise.all(['low', 'medium', 'high', 'ultra'].map(async (q) => {
    for (const style of styles) {
      if (!on[style].includes(q)) continue
      const s = await play(body(style), { config: "look: 'horror', controls: ['light']", sees: true, page: { width: W, height: H }, tool: { quality: q } }); await s.run(0.6); assert.deepEqual(await s.errors(), []); seen[`${style} on ${q}`] = await look(s)
      await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.6); seen[`${style} off ${q}`] = await look(s); await s.eval((g) => { g.state.torch.on = true }); await s.run(0.8); seen[`${style} torch ${q}`] = await look(s); assert.deepEqual(await s.errors(), []); await s.close()
    }
  }))
  const bad = []; for (const style of styles) for (const how of ['on', 'off', 'torch']) { const a = seen[`${style} ${how} high`]; for (const q of on[style]) { const b = seen[`${style} ${how} ${q}`]; if (!near(a.mean, b.mean, 2)) bad.push(`${style} ${how} ${q}: mean ${b.mean.toFixed(1)}, on high ${a.mean.toFixed(1)}`); if (!near(a.top, b.top, 8)) bad.push(`${style} ${how} ${q}: brightest ${b.top.toFixed(0)}, on high ${a.top.toFixed(0)}`); b.parts.forEach((p, i) => { if (!p.every((v, c) => near(v, a.parts[i][c], 9))) bad.push(`${style} ${how} ${q}: part ${i} is ${p.map(Math.round)}, on high ${a.parts[i].map(Math.round)}`) }) } }
  assert.deepEqual(bad, [])
})

test('a torch is the brightest thing in the dark, white, reaches far, and neither burns a wall close by nor leaves it dim', async () => {
  const s = await play(body('bunker', "l.power = 0"), { config: "look: 'horror', controls: ['light']", sees: true, page: { width: W, height: H } }); await s.run(0.4); const dark = await look(s)
  await s.eval((g) => { g.state.torch.on = true }); await s.run(0.8); const lit = await look(s); assert.ok(lit.top > dark.top * 2, `brightest ${lit.top.toFixed(0)}, without a torch ${dark.top.toFixed(0)}`)
  const mid = async () => { await s.page.evaluate(() => { __geco.g.render.pipeline.cut(); __geco.draw(); __geco.draw() }); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().extract({ left: W / 2 - 40, top: H / 2 - 30, width: 80, height: 60 }).raw().toBuffer({ resolveWithObject: true }), m = [0, 0, 0]; for (let i = 0; i < data.length; i += info.channels) for (let c = 0; c < 3; c++) m[c] += data[i + c] * info.channels / data.length; return m }
  for (const far of [0.5, 1.2, 2.2]) {
    await s.eval((g, far) => { const l = g.state.l, r = l.roomAt(l.find('S')[0]), h = g.state.h; h.pos.set(l.cells ? r.min.x + (r.max.x - r.min.x) * 0.42 : 0, 0, r.max.z - far); h.yaw = 0; g.camera.yaw = 0; g.camera.pitch = 0 }, far); await s.run(1.2); const c = await mid(), y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
    assert.ok(y > 70 && y < 238, `a wall ${far} m away is ${y.toFixed(0)} of 255`); assert.ok(Math.min(...c) > Math.max(...c) * 0.6, `the beam has a colour: ${c.map(Math.round)}`)
    const hands = await s.eval((g) => { const T = g.state.torch, c = g.camera.three; return T.bounce.power / T.who.aim.clone().multiplyScalar(0.25).add(c.position).distanceToSquared(T.bounce.pos) }); assert.ok(hands < 0.1, `what the wall throws back burns the hands ${far} m before it: ${hands.toFixed(2)}`)
  }
  assert.equal(await s.eval((g) => g.render.lamps.filter((x) => x.cone).length), 1, 'one light draws beam and spill'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('lamps that are switched off while playing go dark on weak devices too, and the player can set the brightness', async () => {
  const s = await play(body('asylum'), { config: "look: 'horror', controls: ['light']", sees: true, page: { width: W, height: H }, tool: { quality: 'low' } }); await s.run(0.5); const on = await look(s)
  await s.eval((g) => { g.save.$bright = 1 }); await s.run(0.1); const more = await look(s); await s.eval((g) => { g.save.$bright = -1 }); await s.run(0.1); const less = await look(s); await s.eval((g) => { g.save.$bright = 0 })
  assert.ok(more.mean > on.mean * 1.25 && less.mean < on.mean * 0.9 && less.mean > on.mean * 0.4, `brightness ${[less, on, more].map((x) => x.mean.toFixed(0))}`)
  await s.eval((g) => { for (const l of g.state.l.lamps) l.on = false }); await s.run(0.3); const off = await look(s); assert.ok(off.mean < on.mean * 0.8, `lamps off: ${off.mean.toFixed(0)}, on: ${on.mean.toFixed(0)}`); assert.deepEqual(await s.errors(), []); await s.close()
})
