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
  const cast = (time, off) => s.eval(async (g, [time, off]) => { g.sky.set({ time }, 0.01); await __geco.run(0.2); const p = g.render.sun.position, l = Math.hypot(p.x, p.z), x = -p.x / l, z = -p.z / l, y = g.groundAt(0, 0) + 2; g.camera.look([x * off, y, z * off], [x * 30, y - 1, z * 30], 60); await __geco.run(0.1); let n = 0; for (const q of g.state.w.plants.crowd.groups.values()) for (const m of q.shade.flat()) if (m.visible) n += m.count; return n }, [time, off])
  assert.equal(await cast(12, 18), 0); assert.equal(await cast(6.9, 12), 1); await s.close()
})

test('a crown between the eye and the player fades as a whole and comes back; trunk, shadow and body stay', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', size: 100, trees: 0, details: 0, landmarks: false, paths: false }); g.state.a = g.scatter('oak', { count: 1, from: [3, -3], r: 0.05 }).items[0]; g.state.b = g.scatter('oak', { count: 1, from: [20, -4], r: 0.05, tag: 'tree' }); g.character('knight_m', { control: true, pos: [3, 1], camera: { mode: 'iso', yaw: 0, distance: 14, pitch: 0.7, fov: 40 } })`)
  const look = () => s.eval((g) => { const t = g.find('tree'), group = g.state.a.item.group; let shade = 0; for (const m of group.shade.flat()) if (m.visible) shade += m.count; return { left: group.out.get(g.state.a.item) ?? 1, prop: t.slot.left ?? 1, shade, solid: !!g.state.a.body, aside: group.veiled.flat().filter((m) => m?.visible).length } })
  await s.run(0.5); let r = await look(); assert.equal(r.left, 0, 'the oak before the player keeps its crown'); assert.ok(r.aside > 0 && r.shade > 0 && r.solid); assert.equal(r.prop, 1)
  await s.eval((g) => { const h = g.player.entity; h.pos.set(20, g.groundAt(20, 1), 1); h._snap() }); await s.run(1.4); r = await look(); assert.equal(r.left, 1, 'its crown came back'); assert.equal(r.prop, 0, 'a tagged tree makes way too')
  // not at a stroke: a quarter of a second
  const half = await s.eval(async (g) => { g.batches.veil.hides = () => false; const seen = []; for (let i = 0; i < 24; i++) { await __geco.run(1 / 60); seen.push(g.find('tree').slot.left ?? 1) } return seen }); assert.ok(half.some((v) => v > 0.2 && v < 0.8) && half.at(-1) === 1, half.map((v) => v.toFixed(2)).join(' ')); assert.deepEqual(await s.errors(), []); await s.close()
})

test('with an overhead camera the wood keeps off the near side of paths and sites; other views and what a game plants stay as they are', async () => {
  const count = async (camera) => { const s = await play(`const w = g.state.w = g.world({ biome: 'forest', landmarks: false, flat: [{ at: [18, 20], r: 8 }], seed: 4 }); g.state.n = w.plants.taken.length; g.state.own = g.scatter('oak', { count: 2, from: [18, 9], r: 7 }).count; g.character('knight_m', { control: true, pos: [18, 20], camera: ${camera} })`); const r = await s.eval((g) => ({ gone: g.state.n + g.state.own - g.state.w.plants.taken.length, own: g.state.own })); assert.deepEqual(await s.errors(), []); await s.close(); return r }
  const third = await count(`'third'`), iso = await count(`{ mode: 'iso', yaw: 0 }`); assert.equal(third.gone, 0); assert.ok(iso.gone > 5, `only ${iso.gone} trees made room`); assert.ok(iso.own > 0)
})
