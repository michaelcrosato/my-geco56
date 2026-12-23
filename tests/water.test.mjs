// Water that belongs to its land: beds, shores, streams, ice, and what the check says about bad pools.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

test('one line makes a pond in the land: deep enough, under its rim, bare bed, reeds at the edge, same every time', async () => {
  const seen = []
  for (const b of ['meadow', 'autumn', 'desert', 'meadow']) {
    const s = await play(`const w = g.world({ biome: '${b}', water: ${b === 'meadow' ? 'false' : 'undefined'}, landmarks: false, hills: 1.5, size: 140 }); g.state.w = w; const at = b1(); g.state.at = at; g.state.p = g.water({ area: { at, r: 8 } }); function b1(): [number, number] { return [24, 20] }`)
    const r = await s.eval((g) => {
      const { w, p, at: [x, z] } = g.state, s = p.shore, rim = [], wet = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, c = Math.cos(a), d = Math.sin(a), q = s.reach(a); for (const e of [1.2, 1.6, 2]) rim.push(g.groundAt(x + c * (q + e), z + d * (q + e)) - p.level); wet.push(g.water.depth(x + c * (q - 1.6), z + d * (q - 1.6))) }
      const inside = w.plants.taken.filter((t) => t.item && s.edge(t.x, t.z) < -1).map((t) => t.item.group.name.split('/')[0]), near = w.plants.taken.filter((t) => t.item && Math.abs(s.edge(t.x, t.z)) < 1.2).length
      return { depth: g.water.depth(x, z), rim: Math.min(...rim), wet: Math.min(...wet), inside: [...new Set(inside)], near, grass: w.terrain.read(3, x, z), mud: w.terrain.read(2, x, z), far: [s.near, s.far], level: p.level, spots: w.spots(20, { near: [x, z], r: 14, apart: 1 }).filter((q) => s.edge(q.x, q.z) < 0).length, shore: w.spots(3, { shore: true, near: [x, z], r: 14, apart: 3 }).map((q) => s.edge(q.x, q.z)), surface: g.surfaceAt(x, z) }
    })
    assert.ok(r.depth > 1.5 && r.depth < 2.6, `${b}: ${r.depth} m deep`); assert.ok(r.rim > 0, `${b}: the rim lies ${r.rim} m over the water`); assert.ok(r.wet > 0.15, `${b}: ${r.wet} m near the edge`); assert.ok(r.inside.every((n) => /lily|reeds/.test(n)), `${b}: in the water stand ${r.inside}`); assert.ok(r.near > 5, `${b}: ${r.near} things at the shore`)
    assert.ok(r.grass < 0.02 && r.mud > 0.8); assert.ok(r.far[0] > 6 && r.far[1] < 10.5, r.far.join()); assert.equal(r.spots, 0, 'free places lie on land'); assert.ok(r.shore.length === 3 && r.shore.every((e) => e > 0 && e < 7.5), `shore: ${r.shore}`); assert.equal(r.surface, 'water'); assert.deepEqual(await s.errors(true), []); if (b === 'meadow') seen.push(JSON.stringify(r)); await s.close()
  }
  assert.equal(seen[0], seen[1])
})

test("a site keeps the pit its game digs in it, and still levels the game's hills", async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 120, water: false, landmarks: false, paths: false, flat: [{ at: [-26, 0], r: 12 }, { at: [30, 0], r: 9 }], height: (x: number, z: number) => Math.sin(x * 0.2) * 1.6 * (x > 5 ? 1 : 0) - 2 * Math.max(0, Math.min(1, (8 - Math.hypot(x + 26, z)) / 3)) })`)
  const r = await s.eval((g) => ({ pit: g.groundAt(-26, 0) - g.groundAt(-26, 10.5), site: [22, 26, 30, 34, 38].map((x) => g.groundAt(x, 0)) }))
  assert.ok(r.pit < -1.9, `the pit is ${r.pit} m`); assert.ok(Math.max(...r.site) - Math.min(...r.site) < 0.02, r.site.join()); await s.close()
})

test('streams run downhill in a bed of their own and end in the pond; heights that are given stay', async () => {
  const s = await play(`g.world({ biome: 'pinewood', size: 160, landmarks: false, water: false }); g.state.pond = g.water({ area: { at: [6, 20], r: 6 } }); g.state.b = g.water({ path: [[2, 21], [-10, 26], [-24, 30], [-40, 44]], width: 3 }); g.state.fall = g.water({ path: [[30, 30, 0], [30, 29, 2], [30, 20, 4]], width: 2 }); g.state.h = g.groundAt(30, 4)`)
  const r = await s.eval((g) => { const l = g.state.b.line, up = Math.max(...l.slice(1).map((p, i) => p.y - l[i].y)), mid = l.slice(4, -4).map((p) => p.y - g.terrainHeight(p.x, p.z)); return { up, low: Math.min(...mid), end: l.at(-1).y - g.state.pond.level, first: l[0].y >= l.at(-1).y, fall: g.water.height(30, 1), ground: g.groundAt(30, 4) } })
  assert.ok(r.up < 0.01, `rises ${r.up} m`); assert.ok(r.low > 0.15, `${r.low} m deep`); assert.ok(Math.abs(r.end) < 0.4, `ends ${r.end} m from the pond`); assert.ok(r.first); assert.ok(r.fall > 28 && r.fall < 30); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a sea floods a dry land and clears what it covers, ice carries people, a fountain leaves the ground alone', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'desert', size: 140, height: (x: number, z: number, n: number) => n * 0.4 - Math.max(0, x - 14) * 0.2 }); g.water({ level: -1, kind: 'ocean' }); const y = g.groundAt(-20, 0); g.state.y = y; g.water({ level: y + 1, area: { at: [-20, 0], r: 2 }, dig: true }); g.state.after = g.groundAt(-20, 0); g.water({ kind: 'ice', area: { at: [-20, 24], r: 6 } })`)
  const r = await s.eval((g) => { const w = g.state.w; return { level: w.level, under: w.plants.taken.filter((t) => t.item && !t.rock && g.groundAt(t.x, t.z) < -1.6).length, deep: g.water.depth(50, 0), dug: g.state.after - g.state.y, ice: [g.surfaceAt(-20, 24), g.water.depth(-20, 24)] } })
  assert.equal(r.level, -1); assert.equal(r.under, 0); assert.ok(r.deep > 2); assert.equal(r.dug, 0); assert.deepEqual(r.ice, ['ice', 0]); assert.deepEqual(await s.errors(), []); await s.close()
  const f = await play(`g.state.w = g.world({ biome: 'snow', size: 160 })`); const i = await f.eval((g) => { const l = g.state.w.land.lakes[0]; return { ice: g.surfaceAt(l.x, l.z), off: g.groundAt(l.x, l.z) - g.state.w.level, slope: g.state.w.slope(l.x + 5, l.z) } }); assert.equal(i.ice, 'ice'); assert.ok(Math.abs(i.off) < 0.05 && i.slope < 0.01); await f.close()
})

test('the check says when a pool is a puddle or hangs in the air, and nothing about a good one', async () => {
  const catalog = { model: [] }, said = async (code) => { const s = await play(code, { tool: { catalog } }); await s.run(0.6); const e = (await s.errors(true)).filter((t) => t.includes('g.water')); await s.close(); return e.join('\n') }
  assert.match(await said(`g.sky(); g.plane({ size: [60, 0, 60] }); g.water({ level: 0.1, area: { at: [0, 6], r: 4 } })`), /only 0\.(09|10) m deep[\s\S]*Fix: Raise its level to 0\.6/)
  assert.match(await said(`g.world({ biome: 'meadow', size: 100, landmarks: false, water: false }); g.water({ dig: false, level: g.groundAt(0, 14) + 1, area: { at: [0, 14], r: 5 } })`), /hangs over its rim[\s\S]*Fix: Leave out level and dig/)
  assert.equal(await said(`g.world({ biome: 'meadow', size: 100, landmarks: false, water: false }); g.water({ area: { at: [0, 14], r: 5 } }); g.water({ area: { at: [20, 14], size: [8, 5] }, depth: 0.3 }); const y = g.groundAt(-20, 10); g.cylinder({ pos: [-20, y + 0.1, 10], r: 2.4, h: 0.2 }); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; g.box({ pos: [-20 + Math.cos(a) * 2.1, y + 0.5, 10 + Math.sin(a) * 2.1], rot: -a, size: [0.3, 1, 0.8] }) } g.water({ level: y + 0.85, area: { at: [-20, 10], r: 2 } })`), '')
})

test('what a game scatters wins over what grew there by itself, at a shore as in a meadow', async () => {
  const s = await play(`const w = g.world({ biome: 'meadow', landmarks: false, paths: false, water: false }); g.water({ area: { at: [0, 16], r: 7 } }); const wild = w.plants.taken.filter((t) => t.wild).length; const reeds = g.scatter('reeds', { count: 24, from: [0, 16], r: 9, avoid: [[0, 16, 6.6]], body: 'none' }), bushes = g.scatter('bush', { count: 8, area: [14, 4, 24, 14] }); const near = (t: any) => w.plants.taken.filter((u) => u !== t && u.wild && !u.tree && u.r < 1.3 && Math.hypot(u.x - t.x, u.z - t.z) < u.r + t.r * 0.8).length; g.state.r = { reeds: reeds.count, bushes: bushes.count, wild, left: w.plants.taken.filter((t) => t.wild).length, crowd: [...reeds.items, ...bushes.items].reduce((n, t) => n + near(t), 0) }`)
  await s.run(0.2); const r = await s.eval((g) => g.state.r); assert.equal(r.reeds, 24); assert.equal(r.bushes, 8); assert.equal(r.crowd, 0); assert.ok(r.left < r.wild && r.left > r.wild * 0.8, `${r.left} of ${r.wild} wild ones left`); assert.deepEqual(await s.errors(), []); await s.close()
})
