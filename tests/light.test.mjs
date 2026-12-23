// One picture on every device: weak ones show it softer, not darker, brighter or in other colours. And what a torch and the lamps of a place promise.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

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
  all.sort((a, b) => a - b); return { mean: all.reduce((a, b) => a + b, 0) / n, top: all[n * 0.99 | 0], black: all.findIndex((x) => x >= 10) / n, parts }
}
const near = (a, b, slack = 6) => Math.abs(a - b) <= Math.max(a, b) * 0.27 + slack

test('every quality shows the same picture: with power, without, and by torchlight', async () => {
  const styles = ['asylum', 'outpost'], seen = {}; await Promise.all(['low', 'medium', 'high', 'ultra'].map(async (q) => {
    for (const style of styles) {
      const s = await play(body(style), { config: "look: 'horror', controls: ['light']", sees: true, page: { width: W, height: H }, tool: { quality: q } }); await s.run(0.6); assert.deepEqual(await s.errors(), []); seen[`${style} on ${q}`] = await look(s)
      await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.6); seen[`${style} off ${q}`] = await look(s); await s.eval((g) => { g.state.torch.on = true }); await s.run(0.8); seen[`${style} torch ${q}`] = await look(s); assert.deepEqual(await s.errors(), []); await s.close()
    }
  }))
  const bad = []; for (const style of styles) for (const how of ['on', 'off', 'torch']) { const a = seen[`${style} ${how} high`]; if (process.env.SAY) console.log(style, how, ...['low', 'medium', 'high', 'ultra'].map((q) => { const b = seen[`${style} ${how} ${q}`]; return `${q} ${b.mean.toFixed(1)}/${b.top.toFixed(0)}/${(b.black * 100).toFixed(0)}%` })); for (const q of ['low', 'medium', 'ultra']) { const b = seen[`${style} ${how} ${q}`]; if (!near(a.mean, b.mean, 2)) bad.push(`${style} ${how} ${q}: mean ${b.mean.toFixed(1)}, on high ${a.mean.toFixed(1)}`); if (!near(a.top, b.top, 8)) bad.push(`${style} ${how} ${q}: brightest ${b.top.toFixed(0)}, on high ${a.top.toFixed(0)}`); b.parts.forEach((p, i) => { if (!p.every((v, c) => near(v, a.parts[i][c], 9))) bad.push(`${style} ${how} ${q}: part ${i} is ${p.map(Math.round)}, on high ${a.parts[i].map(Math.round)}`) }) } }
  assert.deepEqual(bad, [])
})
