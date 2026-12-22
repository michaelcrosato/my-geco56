// How landscapes are drawn: the ground cover on every device and lens, shadows, crowns in the way, depth, tints and the picture settings.
import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

test('grass and flowers reach every lens: an overhead camera far away sees the same meadow as a person, within the budget', async () => {
  for (const quality of ['low', 'high']) {
    const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', landmarks: false }), y = g.groundAt(0, 14); g.state.eye = () => g.camera.look([0, y + 1.7, 8], [0, y, 14], 58); g.state.iso = () => g.camera.look([0, y + 22, -12], [0, y, 14], 24); g.state.eye()`, { tool: { quality } })
    const see = (view) => s.eval(async (g, view) => { g.state[view](); await __geco.run(0.1); const w = g.state.w, i = g.render.gl.info.render; return { calls: i.calls, tris: i.triangles, fields: w.fields.map((f) => f.triangles), mid: w.fields.map((f) => f.rings.findIndex((r) => r.n > 0)) } }, view)
    const eye = await see('eye'), iso = await see('iso'), most = quality === 'low' ? [80, 220000] : [160, 1000000]
    for (const [n, v] of [['eye', eye], ['iso', iso]]) { assert.ok(v.fields.every((t) => t > 0), `${quality} ${n}: a kind of plant is missing: ${v.fields}`); assert.ok(v.calls <= most[0] && v.tris <= most[1], `${quality} ${n}: ${v.calls} calls, ${v.tris} triangles`) }
    assert.ok(iso.mid.every((l) => l < 3), `${quality}: overhead, the plants are drawn as if they were far away: rings ${iso.mid}`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})

test('a tree behind the camera casts its shadow into the picture when the sun is low, and costs nothing at noon', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'desert', trees: 0, details: 0, landmarks: false, sky: false }); g.sky({ time: 'noon', weather: 'clear' }); g.scatter('oak', { count: 1, from: [0, 0], r: 0.1 })`, { tool: { quality: 'high' } })
  const cast = (time) => s.eval(async (g, time) => { g.sky.set({ time }, 0.01); await __geco.run(0.2); const p = g.render.sun.position, l = Math.hypot(p.x, p.z), x = -p.x / l, z = -p.z / l, y = g.groundAt(0, 0) + 2; g.camera.look([x * 9, y, z * 9], [x * 30, y - 1, z * 30], 60); await __geco.run(0.1); let n = 0; for (const q of g.state.w.plants.crowd.groups.values()) for (const m of q.shade.flat()) if (m.visible) n += m.count; return n }, time)
  assert.equal(await cast(12), 0); assert.equal(await cast(6.9), 1); await s.close()
})
