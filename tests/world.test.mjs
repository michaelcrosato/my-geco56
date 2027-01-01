import fs from 'node:fs'
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
import { bare } from '../tools/bare.mjs'

const BIOMES = ['meadow', 'forest', 'pinewood', 'autumn', 'jungle', 'swamp', 'desert', 'canyon', 'savanna', 'beach', 'island', 'snow', 'tundra', 'volcano', 'alien', 'moon', 'farmland', 'graveyard', 'wasteland', 'mushroom', 'crystal', 'cherry']

test('the collider is the drawn ground, and the same seed makes the same world', async () => {
  const seen = []
  for (let i = 0; i < 2; i++) {
    const s = await play(`g.state.w = g.world({ biome: 'canyon', seed: 'same', size: 120 })`)
    const r = await s.eval((g) => {
      const w = g.state.w, t = w.terrain; let off = 0, sum = 0, n = 0; g.physics.flush()
      const rock = (c) => c.shape.type === g.physics.R.ShapeType.HeightField
      for (let k = 0; k < 900; k++) { const x = (((k * 7919) % 1000) / 1000 - 0.5) * 118, z = (((k * 104729) % 1000) / 1000 - 0.5) * 118, h = g.physics.world.castRay(new g.physics.R.Ray({ x, y: 300, z }, { x: 0, y: -1, z: 0 }), 600, true, undefined, undefined, undefined, undefined, rock); off = Math.max(off, Math.abs(300 - h.timeOfImpact - g.terrainHeight(x, z))); n++ }
      for (let k = 0; k < t.h.length; k++) sum = (Math.imul(sum, 31) + Math.round(t.h[k] * 1024)) | 0
      const items = w.plants.taken.map((p) => [p.x, p.z, p.r]); return { off, sum, n, nan: t.h.some((v) => !(Math.abs(v) < 1e4)), items: items.length, first: items.slice(0, 40) }
    })
    assert.ok(r.off < 0.002, `ground and collider differ by ${r.off} m`); assert.equal(r.nan, false); assert.ok(r.items > 60); seen.push(JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
  }
  assert.equal(seen[0], seen[1])
})

test('the drawn mesh has no cracks: every level of detail ends on the heights of the next', async () => {
  const s = await play(`g.state.w = g.world({ biome: 'pinewood', size: 200 })`)
  const r = await s.eval((g) => {
    // The same sums as the vertex shader, for points two patches share.
    const t = g.state.w.terrain, H = (i, j) => t.h[Math.min(t.T, Math.max(0, j)) * t.N + Math.min(t.T, Math.max(0, i))]
    g.render.rigs[0].three.position.set(t.xs[101], 30, t.xs[134]); g._frame(1 / 60, 1, false)
    const E = t.uniforms.uEyes.value[0], lod = t.uniforms.uLod.value, f = lod.x, a = t.patches.array, n = t.geo.instanceCount, at = new Map(); let worst = 0, shared = 0
    const y = (i, j, s) => { const d = Math.hypot(i - E.x, j - E.y), r = f * s, k = s >= 16 ? 0 : Math.min(1, Math.max(0, (d - lod.y * s) / (r * 0.985 - lod.y * s))), ox = (i / s) & 1, oy = (j / s) & 1; let h = H(i, j); if (k > 0 && ox + oy) h += (0.5 * (H(i - ox * s, j + oy * s) + H(i + ox * s, j - oy * s)) - h) * k; return h }
    const edges = []; for (let p = 0; p < n; p++) edges.push([a[p * 3], a[p * 3 + 1], a[p * 3 + 2]])
    // Follow each patch's border at the finest step and compare with whatever patch is on the other side.
    const find = (i, j) => edges.find(([x, z, s]) => i >= x && j >= z && i < x + 8 * s && j < z + 8 * s), on = (e, i, j, along) => { const s = e[2], b = along ? Math.floor((j - e[1]) / s) * s + e[1] : Math.floor((i - e[0]) / s) * s + e[0], q = ((along ? j : i) - b) / s; return along ? y(i, b, s) * (1 - q) + (q ? y(i, b + s, s) * q : 0) : y(b, j, s) * (1 - q) + (q ? y(b + s, j, s) * q : 0) }
    for (const e of edges) for (let q = 0; q < 8 * e[2]; q++) { const x = e[0] + 8 * e[2], z = e[1] + q, o = x < t.T && find(x, z); if (o) { worst = Math.max(worst, Math.abs(on(e, x, z, true) - on(o, x, z, true))); shared++ } const x2 = e[0] + q, z2 = e[1] + 8 * e[2], p = z2 < t.T && find(x2, z2); if (p) { worst = Math.max(worst, Math.abs(on(e, x2, z2, false) - on(p, x2, z2, false))); shared++ } }
    return { worst, shared, n, levels: [...new Set(edges.map((e) => e[2]))].length }
  })
  assert.ok(r.levels >= 3 && r.shared > 500); assert.ok(r.worst < 1e-3, `a gap of ${r.worst} m`); await s.close()
})

test('every biome builds, has a walkable middle, no NaN and stays in budget on weak devices', async () => {
  for (const b of BIOMES) {
    const s = await play(`g.state.w = g.world({ biome: '${b}' }); const y = g.groundAt(0, 0); g.camera.look([0, y + 1.8, -2], [0, y + 2, 30], 60)`)
    await s.run(0.2)
    const r = await s.eval((g) => { const w = g.state.w; let steep = 0, wet = 0, bad = 0; for (let k = 0; k < 64; k++) { const a = k * 2.4, d = 7 * Math.sqrt(k / 64), x = Math.cos(a) * d, z = Math.sin(a) * d; steep = Math.max(steep, w.slope(x, z)); if (w.level !== null && w.height(x, z) < w.level + 0.4) wet++ } for (const v of w.terrain.h) if (!(v > -500 && v < 900)) bad++; const i = g.render.info; return { steep, wet, bad, calls: i.calls, tris: i.triangles, surface: w.surface(0, 0), spots: w.spots(12, { from: 10 }).length, land: w.timing.land } })
    assert.ok(r.steep < 0.7, `${b}: the middle is steep (${r.steep})`); assert.equal(r.wet, 0, `${b}: the middle is under water`); assert.equal(r.bad, 0); assert.equal(r.spots, 12, `${b}: too few free places`); assert.equal(typeof r.surface, 'string')
    assert.ok(r.calls <= 95, `${b}: ${r.calls} draw calls on low`); assert.ok(r.tris <= 260000, `${b}: ${r.tris} triangles on low`); assert.deepEqual(await s.errors(), [], b); await s.close()
  }
})

test('flatten, clear, path and heights of your own change the world and its collider', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'forest', flat: [{ at: [40, -30], r: 8, height: 6 }], paths: [[[0, 0], [30, 5], [50, 40]]] }); g.state.own = g.scatter(['log', 'stump'], { count: 5, from: [40, -30], r: 7 }).count; g.state.y = w.flatten([-30, 20], 9); w.clear([10, -40], 7); w.path([[0, 0], [-40, -40]], { width: 4 })`)
  const r = await s.eval((g) => { const w = g.state.w, trees = (x, z, r) => w.plants.taken.filter((t) => (t.item || t.entity) && Math.hypot(t.x - x, t.z - z) < r).length; let flat = 0; for (let k = 0; k < 40; k++) { const a = k * 2.4, d = 8.5 * Math.sqrt(k / 40); flat = Math.max(flat, Math.abs(w.height(-30 + Math.cos(a) * d, 20 + Math.sin(a) * d) - g.state.y)) } g.physics.flush(); const hit = g.physics.world.castRay(new g.physics.R.Ray({ x: -30, y: 90, z: 20 }, { x: 0, y: -1, z: 0 }), 200, true); return { site: w.height(40, -30), flat, ray: 90 - hit.timeOfImpact - g.state.y, a: trees(-30, 20, 8), b: trees(10, -40, 6), c: trees(-20, -20, 1.6), path: w.surface(-20, -20), given: w.surface(30, 5), own: g.state.own } })
  assert.ok(Math.abs(r.site - 6) < 0.01); assert.ok(r.flat < 0.02); assert.ok(Math.abs(r.ray) < 0.02); assert.deepEqual([r.a, r.b, r.c], [0, 0, 0]); assert.equal(r.path, 'path'); assert.equal(r.given, 'path'); assert.equal(r.own, 5, 'the game may fill its own building site'); await s.close()
  const t = await play(`g.world({ biome: 'desert', size: 80, height: (x: number, z: number) => x * 0.1, trees: 0, details: 0 }); g.state.h = [g.groundAt(20, 5), g.groundAt(-20, -9)]`)
  assert.deepEqual((await t.eval((g) => g.state.h)).map((v) => Math.round(v * 100) / 100), [2, -2]); assert.deepEqual(await t.errors(), []); await t.close()
})

test('the ground sounds like what one sees: shingle round a pool and as high as the sea reaches; a lawn that lies as low, far from any water, is a lawn', async () => {
  const land = (height, water) => `const w = g.state.w = g.world({ biome: 'meadow', size: 120, water: false, landmarks: false, paths: false, trees: 0, details: 0, height: ${height} }); g.water(${water})`
  const s = await play(land('() => 0', '{ level: -0.2, area: { at: [30, 0], r: 8 } }')), r = await s.eval((g) => { const on = (i, d) => g.surfaceAt(30 + Math.cos(i * 0.2618) * d, Math.sin(i * 0.2618) * d), all = [...Array(24).keys()], edge = (i) => { let d = 4; while (on(i, d) === 'water') d += 0.1; return on(i, d + 0.1) }; return { shore: all.filter((i) => edge(i) !== 'grass').length, lawn: all.filter((i) => on(i, 14) === 'grass').length, far: g.surfaceAt(-20, 10), in: g.surfaceAt(30, 0) } })
  assert.ok(r.shore >= 18, `${r.shore} of 24 places at the edge are shore`); assert.deepEqual([r.lawn, r.far, r.in], [24, 'grass', 'water']); assert.deepEqual(await s.errors(), []); await s.close()
  const t = await play(land('(x: number) => x * 0.05', '{ level: 0 }')), up = await t.eval((g) => [-20, 4, 8, 30, 50].map((x) => g.surfaceAt(x, 0))); assert.equal(up[0], 'water'); assert.ok(up[1] === up[2] && up[1] !== 'grass', `${up}`); assert.deepEqual(up.slice(3), ['grass', 'grass']); await t.close()
})

test('whoever is given no place stands on the ground, whatever was made first, and who falls under the land is named', async () => {
  const LAND = `g.world({ biome: 'meadow', seed: 3, water: false, landmarks: false, trees: 0, details: 0, grass: 0, height: () => 9 });`, off = (s) => s.eval((g) => Object.fromEntries(Object.entries(g.state.l).map(([k, e]) => [k, e.pos.y - g.land.height(e.pos.x, e.pos.z)])))
  const [after, before, under, sea] = await Promise.all([
    play(`${LAND} const one = (e: any) => { const y = e.pos.y - g.land!.height(0, 0); e.remove(); return y }, make = { character: () => g.character('ranger_f'), creature: () => g.creature('fox'), hero: () => g.box({ control: true }), kart: () => g.vehicle('kart'), prop: () => g.prop('barrel'), flyer: () => g.creature('bee'), shape: () => g.box() }
      g.state.y = Object.fromEntries(Object.entries(make).map(([k, f]) => [k, one(f())])); g.water({ area: { at: [40, 40], r: 14 }, depth: 6 }); const b = g.vehicle('boat', { pos: [40, 40] }); g.state.boat = b.pos.y - g.water.height(40, 40); g.state.l = { character: g.character('ranger_f') }`),
    play(`g.state.l = { character: g.character('ranger_f'), creature: g.creature('fox', { pos: [6, 0] }), kart: g.vehicle('kart', { pos: [-6, 0] }), prop: g.prop('barrel', { pos: [8, 8] }), shape: g.box({ pos: [0, 8] }) }; ${LAND}`),
    play(`${LAND} g.character('ranger_f', { pos: [0, 0, 0] })`),
    play(`const b = g.vehicle('boat', { pos: [0, 85] }); g.world({ biome: 'island', landmarks: false, trees: 0, details: 0, grass: 0 }); g.state.boat = [b.pos.y - g.water.height(0, 85), g.water.depth(0, 85)]`),
  ])
  const { flyer, shape, ...made } = await after.eval((g) => g.state.y); for (const [k, y] of Object.entries(made)) assert.ok(Math.abs(y) < 0.05, `${k} made without a place is ${y} m off the ground`)
  assert.ok(flyer > 0.2 && flyer < 3, `the bee is ${flyer} m above the ground`); assert.ok(shape < -8, 'a plain shape sits at 0, 0, 0'); const boat = await after.eval((g) => g.state.boat); assert.ok(Math.abs(boat) < 0.3, `the boat starts ${boat} m off the water`); const [early0, deep] = await sea.eval((g) => g.state.boat); await sea.close(); assert.ok(deep > 1 && Math.abs(early0) < 0.3, `made before a sea ${deep} m deep, the boat starts ${early0} m off the water`)
  await Promise.all([after, before, under].map((s) => s.run(1.5))); assert.ok(Math.abs((await off(after)).character) < 0.05); const { shape: box, ...early } = await off(before); assert.ok(Math.abs(box - 0.5) < 0.05, `the box is ${box} m off`); for (const [k, y] of Object.entries(early)) assert.ok(Math.abs(y) < 0.1, `${k} made before the land is ${y} m off the ground`)
  for (const s of [after, before]) assert.deepEqual(await s.errors(true), []); assert.match((await under.errors(true)).join(), /"ranger_f" is under the land at \[0, 0\][\s\S]*Fix: Give its place as \[x, z\]/); for (const s of [after, before, under]) await s.close()
})

test('the land has no cracks where games put things: a ray down and people find it on every whole and half metre', async () => {
  const s = await play(`g.world({ biome: 'meadow', seed: 3, size: 160, water: false, landmarks: false, trees: 0, details: 0, grass: 0 }); g.state.all = [[10, 10], [-7, 10], [9, 9], [11, 11], [0, -9], [24, -16]].map((pos) => g.character('ranger_f', { pos: pos as [number, number] }))`)
  const r = await s.eval((g) => { let n = 0, missed = 0; const V = g.state.all[0].pos.constructor; for (let x = -40; x <= 40; x += 0.5) for (let z = -40; z <= 40; z += 0.5) { n++; if (!g.physics.ray(new V(x, g.land.height(x, z) + 0.3, z), new V(0, -1, 0), { max: 0.8, ignore: g.state.all })) missed++ } return { n, missed } })
  assert.ok(r.missed < 4, `${r.missed} of ${r.n} rays fall through the land`); await s.run(1); const feet = await s.eval((g) => g.state.all.map((e) => [e.grounded, Math.abs(e.pos.y - g.land.height(e.pos.x, e.pos.z)) < 0.02])); assert.deepEqual(feet, feet.map(() => [true, true])); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a floor that lies under the land is named, with its height; one on top of it, one that is carried and a foundation that shows are not', async () => {
  const LAND = `const w = g.world({ biome: 'meadow', seed: 3, water: false, landmarks: false, trees: 0, details: 0, grass: 0, height: () => 1.8 })`, [hidden, fine] = await Promise.all([
    play(`${LAND}; g.plane({ size: [20, 0, 20], pos: [4, 0.02, 0] })`), play(`${LAND}; g.plane({ size: [20, 0, 20], pos: [0, 1.9, 0] }); g.box({ size: [8, 2, 8], pos: [30, 1, 0] }); g.box({ size: [1, 1, 1], pos: [0, 0, 20] }); const b = g.box({ size: [4, 1, 4], pos: [0, 9, 30], body: 'none' }); b.attach(g.box({ size: [4, 0.2, 4], body: 'none' }), [0, 0, 0])`)])
  await Promise.all([hidden, fine].map((s) => s.run(1))); assert.match((await hidden.errors(true)).join(), /The plane at \[4, 0\] lies under the land[^]*1\.\d m high[^]*Fix: Lay it on top: pos: \[4, g\.groundAt\(4, 0\) \+ 0\.1, 0\]/); assert.deepEqual(await fine.errors(true), []); for (const s of [hidden, fine]) await s.close()
})

test('water: things float on the height it reports, and unseen walls keep people in', async () => {
  const s = await play(`g.state.w = g.world({ biome: 'island', trees: 0, details: 0, grass: 0 }); const w = g.state.w; let p = [0, 0]; for (let d = 20; d < 100; d++) if (g.water.depth(0, d) > 3) { p = [0, d]; break } g.state.hits = []; g.on('splash', (e: any, i: any) => g.state.hits.push(i.kind)); g.state.b = g.box({ pos: [p[0], 1.5, p[1]], size: 0.8, body: 'dynamic' }); g.state.runner = g.ball({ pos: [0, 40, -60], r: 0.5, body: 'dynamic', gravity: 0 }); g.update(() => { g.state.runner.vel.set(0, 0, -30) })`)
  await s.run(6)
  const r = await s.eval((g) => { const b = g.state.b; return { off: b.pos.y - g.water.height(b.pos.x, b.pos.z), depth: g.water.depth(b.pos.x, b.pos.z), z: g.state.runner.pos.z, half: g.state.w.size / 2, dry: g.water.depth(0, 0), same: g.water.height(3, 90, 2) === g.water.height(3, 90, 2), at: g.surfaceAt(b.pos.x, b.pos.z), hits: g.state.hits } })
  assert.equal(r.hits[0], 'ocean'); assert.ok(Math.abs(r.off) < 0.45, `floats ${r.off} m off the surface`); assert.ok(r.depth > 1); assert.equal(r.dry, 0); assert.ok(r.same); assert.equal(r.at, 'water'); assert.ok(r.z > -r.half - 1.5, `left the world: ${r.z}`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('scatter, grass and water also work without a world, and mistakes say how to fix them', async () => {
  const s = await play(`g.sky(); g.plane({ size: [60, 0, 60], mat: '#6a8f4a' }); const a = g.scatter(['oak', 'rock', 'fern'], { count: 24, r: 24, avoid: [[0, 0, 5]] }); const b = g.scatter('pine', { count: 5, r: 20, tag: 'tree', hp: 20 }); g.grass({ at: [0, 0], r: 6 }); g.water({ level: 0.2, area: { at: [15, 15], r: 4 } }); g.water({ kind: 'river', path: [[-20, 1, -20], [-10, 0.5, 0], [-20, 0.2, 20]] }); a.remove([10, 10], 3); g.state.n = [a.count, b.count, g.count('tree')]
    const say = (f: () => void) => { try { f(); return 'no error' } catch (e: any) { return e.message } }; g.state.says = [say(() => g.scatter('oka', { count: 3 })), say(() => g.world({ biome: 'medow' as any })), say(() => g.water({ kind: 'lav' as any })), say(() => g.world({ size: 9000 })), say(() => g.prop('rock_' + 'big', { pos: [0, 0] }))]`)
  await s.run(0.3); const r = await s.eval((g) => ({ n: g.state.n, says: g.state.says, river: g.water.height(-10, 0), pool: g.water.height(15, 15), none: g.water.height(0, 0) === -Infinity }))
  assert.ok(r.n[0] >= 18 && r.n[1] === 5 && r.n[2] === 5); assert.match(r.says[0], /oak/); assert.match(r.says[1], /meadow/); assert.match(r.says[2], /lava/); assert.match(r.says[3], /40 to 8000/); assert.match(r.says[4], /g\.scatter\('rock_big'/); assert.ok(Math.abs(r.river - 0.5) < 0.2 && Math.abs(r.pool - 0.2) < 0.2 && r.none); assert.deepEqual(await s.errors(), [])
  await s.eval((g) => { g.world({ biome: 'desert', size: 60, trees: 0, details: 0, landmarks: false }) }); assert.match((await s.errors(true)).join(), /g\.world\(\) came after g\.scatter\(\)[\s\S]*Fix: Call g\.world\(\) first/); await s.close()
})

test('what is scattered with a tag is counted, taken away and set down like all the rest, and gives its place back; a lawn can be taken away; no flowers stay none', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'meadow', size: 120, landmarks: false, trees: 0, details: 0, hills: 1.6 }); g.state.crates = g.scatter('barrel', { count: 9, from: [20, 10], r: 9, tag: 'crate', steep: 2 }); g.state.oaks = g.scatter('oak', { count: 9, from: [-24, 0], r: 12, tag: 'oak', steep: 2 }); g.state.lawn = g.grass({ at: [0, -20], r: 6 })`, { blind: true })
  const r = await s.eval(async (g) => {
    const { w, crates, oaks, lawn } = g.state, out = { first: [crates.count, oaks.count], fields: w.fields.length }, off = (tag) => Math.max(...g.all(tag).map((e) => Math.abs(e.pos.y - g.land.height(e.pos.x, e.pos.z)))), was = g.all('crate').map((e) => e.pos.y)
    w.flatten([20, 10], 2, w.height(20, 10) + 3); w.flatten([-24, 0], 2, w.height(-24, 0) + 3); await __geco.run(0.1); out.moved = g.all('crate').some((e, i) => Math.abs(e.pos.y - was[i]) > 0.5); out.off = [off('crate'), off('oak')]
    const one = g.all('crate')[0], x = one.pos.x, z = one.pos.z, free = () => w.plants.free(x, z, 0.1, false); out.free = [free()]; one.remove(); out.free.push(free()); out.count = crates.count - g.count('crate'); crates.remove(); oaks.remove(); await __geco.run(0.1); out.left = [crates.count, oaks.count, g.count('crate'), g.count('oak')]
    lawn.remove(); g.render.setQuality('medium'); await __geco.run(0.1); out.grown = w.fields.length; return out
  })
  assert.deepEqual(r.first, [9, 9]); assert.ok(r.moved && r.off[0] < 0.02 && r.off[1] < 0.3, `they stand ${r.off} m off the ground that was raised`); assert.deepEqual(r.free, [false, true]); assert.equal(r.count, 0); assert.deepEqual(r.left, [0, 0, 0, 0]); assert.equal(r.grown, r.fields); assert.deepEqual([...await s.errors(), ...s.complaints], []); await s.close()
})

test('whoever stands on ground that is changed goes with it, up and down, in small lands and large ones; what stands on something else or was given a height of its own does not', async () => {
  for (const size of [300, 1600]) {
    const s = await bare(`const w = g.state.w = g.world({ biome: 'autumn', size: ${size}, hills: 1.5, trees: 0, details: 0, landmarks: false, water: false }); g.character('ranger_f', { control: true, pos: [0, 2], tag: 'hero', hp: 100 }); g.creature('wolf', { pos: [6, 4], tag: 'wolf' }); g.vehicle('car', { pos: [-7, 4], tag: 'car' }); g.prop('barrel', { pos: [3, -3], tag: 'barrel' }); g.box({ pos: [-3, -4], size: 0.7, body: 'dynamic', tag: 'loose' })
      const y = w.height(10, -8); g.box({ pos: [10, y + 5, -8], size: [4, 10, 4], body: 'static', tag: 'tower' }); g.character('knight_m', { pos: [10, y + 10, -8], tag: 'guard' })`, { config: `controls: ['hero']`, assets: '' }), { g } = s, { w } = g.state, who = ['hero', 'wolf', 'car', 'barrel', 'loose'].map((n) => g.find(n)), tower = g.find('tower'), guard = g.find('guard'), over = (e) => e.pos.y - w.height(e.pos.x, e.pos.z)
    const step = async (what, change) => { const was = who.map(over), at = [tower.pos.y, guard.pos.y], y = w.height(0, 0); change(); const by = w.height(0, 0) - y; assert.ok(Math.abs(by) > 1.5, `${what}, ${size} m: the ground hardly moves, ${by} m`); who.forEach((e, i) => assert.ok(Math.abs(over(e) - was[i]) < 0.02, `${what}, ${size} m: "${[...e.tags][0]}" is ${(over(e) - was[i]).toFixed(2)} m off`)); assert.deepEqual([tower.pos.y, guard.pos.y], at, what); await s.run(0.6); for (const e of who) assert.ok(Math.abs(over(e)) < 0.8, `${what}, ${size} m, later: "${[...e.tags][0]}" is ${over(e).toFixed(2)} m off`) }
    const high = w.height(0, 0); await step('a runway before the first step', () => { w.runway([20, 20], [20, 120], { height: high + 5 }) }); await s.run(1)
    await step('a level place', () => { w.flatten([0, 0], 14, w.height(0, 0) - 3) }); await step('a square', () => { g.pave('square', { at: [0, 0], r: 12, height: w.height(0, 0) + 2 }) }); assert.equal(g.find('hero').hp, 100, 'nobody has fallen')
    g.respawn(g.find('hero')); await s.run(0.3); assert.ok(Math.abs(over(g.find('hero'))) < 0.1, `he comes back ${over(g.find('hero')).toFixed(2)} m off the ground`)
    assert.deepEqual(s.errors(true), []); await s.close()
  }
  // What was there before the land is lifted once, and not once more by all that makes it.
  const s = await bare(`g.prop('barrel', { pos: [-3, 2], tag: 'barrel' }); g.state.w = g.world({ biome: 'autumn', size: 200, flat: [{ at: [0, 0], r: 9, height: 4, ground: 'square' }] })`), { pos } = s.g.find('barrel'); assert.ok(Math.abs(pos.y - s.g.state.w.height(pos.x, pos.z)) < 0.01, `${pos.y}`); await s.close()
})

test('everything the guide names exists, in both styles', async () => {
  const guide = fs.readFileSync(new URL('../docs/world.md', import.meta.url), 'utf8'), list = (from, to) => [...guide.split(from)[1].split(to)[0].matchAll(/`([^`]+)`/g)].flatMap((m) => m[1].split(' ')), plants = list('these grown plants:', 'They are scenery'), sights = guide.match(/ends of the trails: `([^`]+)`/)[1].split(' ')
  assert.ok(plants.length > 50 && sights.length > 20); for (const b of BIOMES) assert.ok(guide.includes('`' + b + '`'), `${b} is not in the guide`)
  for (const style of ['hero', 'toy']) {
    const s = await play(`g.state.w = g.world({ biome: 'pinewood', style: '${style}', landmarks: ${JSON.stringify(sights)}, size: 320, trees: 0.2 }); g.state.n = ${JSON.stringify(plants)}.map((n) => g.scatter(n, { count: 1 }).count)`)
    await s.run(0.3); const r = await s.eval((g) => ({ n: g.state.n, marks: g.state.w.landmarks.length, map: g.worldMap.canvas.width })); assert.deepEqual(r.n.filter((n) => n !== 1), []); assert.equal(r.marks, sights.length); assert.equal(r.map, 512); assert.deepEqual(await s.errors(), [], style); await s.close()
  }
})

test('plants keep their size from one level of detail to the next, in both styles', async () => {
  const s = await play(`import { game, THREE } from 'geco'
import { SPECIES } from 'geco/world/species'
import { Shape } from 'geco/world/flora'
game({ title: 'Sizes', play(g) { const bad: string[] = [], v = new THREE.Vector3(); let n = 0
  for (const toy of [false, true]) for (const [name, sp] of Object.entries(SPECIES)) for (let k = 0; k < (sp.variants ?? 1); k++) { Shape.toy = toy; const size = [0, 1, 2].map((l) => { const o = sp.make(k, l); n++; if ([...o.attributes.position.array].some((x) => !(Math.abs(x) < 200))) bad.push(name + ' has wild points'); return o.boundingBox!.getSize(v).toArray() }); for (const l of [1, 2]) for (const a of [0, 1, 2]) { const q = (size[l][a] + 0.25) / (size[0][a] + 0.25); if (q > 1.6 || q < 0.38) bad.push(name + '/' + k + (toy ? ' toy' : '') + ' level ' + l + ' axis ' + a + ': ' + size[0][a].toFixed(1) + ' to ' + size[l][a].toFixed(1)) } }
  Shape.toy = false; g.state.bad = bad; g.state.n = n } })`)
  const r = await s.eval((g) => [g.state.n, g.state.bad]); assert.ok(r[0] > 300, `only ${r[0]}`); assert.deepEqual(r[1], []); await s.close()
})

test('people swim in deep water, leap out of it and walk ashore', async () => {
  const s = await play(`g.world({ biome: 'beach', size: 140, seed: 3 }); g.character('casual_m_1', { pos: [0, 0], control: true, tag: 'h' })`, { config: `controls: ['jump']` })
  const r = await s.eval(async (g) => { const h = g.find('h'), over = () => h.pos.y - g.water.height(h.pos.x, h.pos.z); let z = 0; while (z < 69 && g.water.depth(0, z) < 0.3) z += 1; h.pos.set(0, g.groundAt(0, z - 4), z - 4); h._snap(); g.player.camera.yaw = 0; g.input.set({ dir: { x: 0, z: 1 } }); await __geco.run(7); const out = { swims: h.swimming, high: over() }; g.input.set({ dir: { x: 0, z: 0 } }); await __geco.run(1); g.input.set({ press: ['jump'] }); await __geco.run(0.25); out.leaps = over(); g.input.set({ dir: { x: 0, z: -1 } }); await __geco.run(12); out.ashore = !h.swimming && h.mover.grounded; return out })
  assert.ok(r.swims, 'swims'); assert.ok(Math.abs(r.high) < 0.5, `floats at the surface: ${r.high}`); assert.ok(r.leaps > 0.15, `leaps out: ${r.leaps}`); assert.ok(r.ashore, 'walks ashore'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a landscape is solid in the same places every time it is built, and online at every picture quality', async () => {
  const solids = (g) => { const out = []; g.physics.world.forEachCollider((c) => { const t = c.translation(), v = c.shape.vertices ?? c.shape.heights ?? []; let h = v.length; for (let i = 0; i < v.length; i++) h = Math.imul(h ^ Math.round(v[i] * 1e4), 0x9e3779b1); out.push([t.x, t.y, t.z, h >>> 0].join()) }); return out }, all = []
  for (const quality of ['high', 'low']) {
    const s = await play(`g.world({ biome: 'graveyard' })`, { config: `seed: 5, players: { max: 4, online: true }`, tool: { quality } }); all.push(await s.eval(solids))
    await s.eval((g) => g._enter('play', {})); all.push(await s.eval(solids)); await s.close()
  }
  assert.ok(all[0].length > 100); for (const x of all.slice(1)) assert.deepEqual(x, all[0])
})
test('nobody walks off the end of a landscape', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 80, trees: 0, grass: 0 }); g.character('ranger_f', { pos: [0, 25], control: true })`, { config: `controls: ['sprint']` })
  for (const move of [[0, 1], [1, 1]]) { await s.eval((g, m) => { g.player.input.set({ move: m, hold: ['sprint'] }) }, move); await s.run(8); const p = await s.eval((g) => g.player.entity.pos.toArray()); assert.ok(Math.abs(p[0]) < 41 && Math.abs(p[2]) < 41 && p[1] > -5, `stands at ${p}`) }
  await s.close()
})
test('a minimap shows its land in the first picture that somebody takes', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 90, trees: 4, landmarks: false }); g.hud.minimap({ range: 30 })`, { sees: true, page: { width: 320, height: 180 }, tool: { quality: 'low' } }); await s.run(0.1)
  const green = await s.page.evaluate(() => { const c = document.querySelector('.ui-map canvas'), d = c.getContext('2d').getImageData(c.width * 0.3, c.height * 0.3, 20, 20).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 60 && d[i + 1] > d[i + 2] * 1.2) n++; return n / 400 }); assert.ok(green > 0.5, `${(green * 100).toFixed(0)} % of it are land`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('what stands far away can be chosen, so that a low sun is seen over snow', async () => {
  const high = async (more) => { const s = await play(`g.world({ biome: 'snow', size: 120, trees: 0, landmarks: false, ${more} })`), r = await s.eval((g) => { let most = 0; g.scene.traverse((o) => { if (o.name !== 'horizon') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) most = Math.max(most, Math.atan2(p.getY(i) - 2, Math.hypot(p.getX(i), p.getZ(i)))) }); return most * 180 / Math.PI }); await s.close(); return r }
  const peaks = await high(''), plain = await high(`edge: 'none', horizon: 'plain'`); assert.ok(peaks > 8, `peaks reach ${peaks.toFixed(1)} degrees up`); assert.ok(plain < 3.5, `a plain ${plain.toFixed(1)}`)
  const s = await play(`g.world({ horizon: 'peeks' })`); assert.match((await s.errors(true)).join(), /peeks[\s\S]*peaks/); await s.close()
})

/** All shapes of a scene by their names, the heights of its land and the light of its rooms, each as a number. */
const SHAPES = (g) => {
  const sum = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let h = 7; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h >>> 0 }, out = {}, { l } = g.state
  g.scene.traverse((o) => { const q = o.geometry; if (!o.isMesh || !q?.attributes.position || !/^(horizon|crowd:)/.test(o.name)) return; (out[`${o.name} ${q.attributes.position.count}`] ??= []).push(Object.entries(q.attributes).map(([n, a]) => n + sum(a.array ?? a.data.array)).join() + (q.index ? sum(q.index.array) : '')) })
  for (const k in out) out[k].sort(); if (g.terrainHeight) out.heights = sum(Float64Array.from({ length: 1600 }, (_, i) => g.terrainHeight((i % 40 - 20) * 4, (Math.floor(i / 40) - 20) * 4))); if (l) Object.assign(out, { day: sum(l.light.day), dark: sum(l.light.dark), grid: sum(l.light.grid) }); return out
}
test('a scene that starts again has the land, the horizon, the plants and the light that it had the first time, whatever was built meanwhile; and a scene that differs has its own', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Again', play(g, p: any) { g.world({ biome: 'meadow', size: 70, seed: p?.seed ?? 4, ...(p?.toy ? { style: 'toy', landmarks: ['shroom_ring'] } : {}), ...(p?.flat ? { flat: [{ at: [10, 10], r: 9 }] } : {}) } as any) },
  scenes: { cellar(g, p: any) { g.state.l = g.level(['########', '#..o...#', '#..#.o.#', '########'], { style: 'asylum', seed: p?.seed ?? 3, wear: 0.6 }) } } })`), at = async (name, p) => { await s.eval((g, [name, p]) => void g.go(name, p, { fade: 0 }), [name, p]); await s.run(0.5); return s.eval(SHAPES) }
  const land = await at('play'), cellar = await at('cellar'); assert.ok(land.heights && Object.keys(land).length > 15 && cellar.day && cellar.dark, JSON.stringify([land, cellar]))
  const flat = await at('play', { flat: true }), other = await at('play', { seed: 5 }); assert.notEqual(flat.heights, land.heights); assert.notEqual(other.heights, land.heights); assert.notEqual((await at('cellar', { seed: 4 })).day, cellar.day)
  assert.deepEqual(await at('play'), land); assert.deepEqual(await at('cellar'), cellar); assert.deepEqual(await at('play', { flat: true }), flat)
  const sight = async () => { await at('play', { toy: true }); return s.eval((g) => { const out = []; g.scene.traverse((o) => { const a = o.isMesh && o.geometry?.attributes; if (a?.position && !/^(horizon|crowd:)/.test(o.name)) out.push(Object.entries(a).map(([n, x]) => `${n} ${x.count} ${[...(x.array ?? x.data.array)].reduce((p, q) => p * 0.999 + q, 0).toFixed(2)}`).join()) }); return out.sort() }) }, ring = await sight(); assert.ok(ring.length > 0); assert.deepEqual(await sight(), ring, 'what stands there looks as it did'); assert.deepEqual(await s.errors(), [])
})
