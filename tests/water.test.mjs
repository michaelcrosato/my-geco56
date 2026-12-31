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

test('of two waters the lower one is drawn first: nobody sees the lake that goes on under the bed of a pool, and a flood covers the pool', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 160, landmarks: false, trees: 0, height: (x, z, n) => 1.4 }); g.water({ area: { at: [0, 10], r: 7 } })`, { blind: true }), order = () => s.eval((g) => { const [lake, pool] = g.water.all; return [lake.open, pool.open, pool.level - lake.level, pool.mesh.renderOrder - lake.mesh.renderOrder].map((x) => typeof x === 'number' ? Math.sign(x) : x) })
  await s.run(0.1); assert.deepEqual(await order(), [true, false, 1, 1]); await s.eval((g) => { g.water.all[0].level = 9 }); await s.run(0.1); assert.deepEqual(await order(), [true, false, -1, -1]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('every kind of water has shaders that can be translated, in every shape and at every quality', async () => {
  for (const quality of ['low', 'medium', 'high']) {
    const s = await play(`g.world({ biome: 'beach', size: 120, landmarks: false, trees: 0, details: 0 }); const at = (i: number): [number, number] => [(i % 4) * 14 - 21, -14 - Math.floor(i / 4) * 14]
      ;(['lake', 'river', 'swamp', 'toxic', 'slime', 'lava', 'ice'] as const).forEach((kind, i) => { g.water({ kind, area: { at: at(i), r: 4 } }); g.water({ kind, path: [[i * 14 - 40, 12], [i * 14 - 36, 20]], width: 3 }) })
      g.water({ kind: 'ocean', level: 40, area: { at: [0, 0], size: [8, 6] }, dig: false }); g.water({ kind: 'lake', level: 50, area: { at: [0, 0], r: 3 }, dig: false }); g.camera.look([0, 30, -40], [0, 0, 0]); g.render.pipeline.post.ink = 1 /* then the depth of all water is drawn as well */`, { blind: true, tool: { quality } })
    await s.run(0.2); await s.eval(() => window.__geco.draw(1 / 60)); assert.deepEqual([...await s.errors(), ...s.complaints], [], quality); await s.close()
  }
})

test('what a game scatters wins over what grew there by itself, at a shore as in a meadow', async () => {
  const s = await play(`const w = g.world({ biome: 'meadow', landmarks: false, paths: false, water: false }); g.water({ area: { at: [0, 16], r: 7 } }); const wild = w.plants.taken.filter((t) => t.wild).length; const reeds = g.scatter('reeds', { count: 24, from: [0, 16], r: 9, avoid: [[0, 16, 6.6]], body: 'none' }), bushes = g.scatter('bush', { count: 8, area: [14, 4, 24, 14] }); const near = (t: any) => w.plants.taken.filter((u) => u !== t && u.wild && !u.tree && u.r < 1.3 && Math.hypot(u.x - t.x, u.z - t.z) < u.r + t.r * 0.8).length; g.state.r = { reeds: reeds.count, bushes: bushes.count, wild, left: w.plants.taken.filter((t) => t.wild).length, crowd: [...reeds.items, ...bushes.items].reduce((n, t) => n + near(t), 0) }`)
  await s.run(0.2); const r = await s.eval((g) => g.state.r); assert.equal(r.reeds, 24); assert.equal(r.bushes, 8); assert.equal(r.crowd, 0); assert.ok(r.left < r.wild && r.left > r.wild * 0.8, `${r.left} of ${r.wild} wild ones left`); assert.deepEqual(await s.errors(), []); await s.close()
})

// ---- how water moves and looks ----
const SMALL = { sees: true, page: { width: 320, height: 180 } }
/** Mean colour of a part of the picture: left, top, right, bottom as shares of it. */
const part = (s, box) => s.eval(async (g, [x0, y0, x1, y1]) => { const { w, h, data } = await g.render.pixels(), c = [0, 0, 0]; let n = 0; for (let y = Math.floor(y0 * h); y < y1 * h; y++) for (let x = Math.floor(x0 * w); x < x1 * w; x++, n++) for (let k = 0; k < 3; k++) c[k] += data[(y * w + x) * 4 + k]; return c.map((v) => v / n) }, box)
const bright = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11

test('a tide takes its wet shore and the free places along; pools spread as they fill, streams rise, and everybody floats higher', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'beach', size: 140, landmarks: false, trees: 0, details: 0 }); g.state.p = g.water({ area: { at: [0, -44], r: 5 } }); g.state.b = g.water({ path: [[-40, -40], [-30, -36], [-20, -40]], width: 3 }); g.camera.look([0, 6, 0], [0, 0, 30])`, { imports: 'GLOBALS', before: 'Object.assign(globalThis, { GLOBALS })' })
  const look = () => s.eval((g) => { const { w, p, b } = g.state, at = b.line[Math.floor(b.line.length / 2)], u = w.ground.uniforms.uTide.value, near = w.spots(30, { shore: true, apart: 2 }).map((q) => q.y); return { level: w.level, tide: [u.x, u.y], wet: GLOBALS.gTide.value.x, low: Math.min(...near), dry: Math.min(...w.spots(30, { apart: 2 }).map((q) => q.y)), pool: g.water.height(0, -44) - p.level, top: g.water.height(0, -44), out: p.height(p.shore.reach(0) + 0.9, -44), lies: p.mesh.position.y, wide: p.mesh.scale.x, bank: w.terrain.seaAt(4.5, -44) - p.level, stream: g.water.height(at.x, at.z) - at.y } })
  await s.run(0.1); const a = await look(); await s.eval((g) => { const { w, p, b } = g.state; w.sea.level += 1.2; p.level += 0.3; b.level += 0.2 }); await s.run(0.1); const b = await look()
  assert.equal(a.lies, 0); assert.equal(a.wide, 1); assert.equal(a.out, -Infinity); assert.ok(Math.abs(b.level - a.level - 1.2) < 1e-6 && b.tide[1] === b.level && b.tide[0] === a.level && b.wet === b.level, JSON.stringify(b))
  assert.ok(b.low - a.low > 1 && b.dry > b.level + 0.3, `the shore begins at ${a.low}, then at ${b.low}; dry from ${b.dry}`)
  assert.ok(Math.abs(b.lies - 0.3) < 1e-6 && Math.abs(b.top - a.top - 0.3) < 0.06 && b.wide > 1.1 && b.out > a.top + 0.2, 'the pool rises, on the picture and for the rules'); assert.ok(Math.abs(b.bank) < 1e-3 && Math.abs(a.bank) < 1e-3, 'its banks know'); assert.ok(Math.abs(b.stream - a.stream - 0.2) < 1e-6)
  assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a sea has the same waves for whoever comes in late: they run with the wind of its own scene, whatever was drawn before and whichever was made first', async () => {
  const s = await play(`import { game } from 'geco'
const sea = (first: boolean) => (g: any) => { if (first) g.water({ kind: 'ocean' }); g.sky({ windYaw: 2.5 }); if (!first) g.water({ kind: 'ocean' }) }
game({ title: 'Seas', play: sea(false), scenes: { again: sea(false), late: sea(true), plain(g: any) { g.water({ kind: 'ocean' }) } } })`, { blind: true })
  const at = () => s.eval((g) => [[3, 9], [40, -12], [-31, 77]].map(([x, z]) => g.water.height(x, z, 5))), go = async (name) => { await s.eval(async (g, name) => { g.go(name, {}, 0); await __geco.run(0.2) }, name); return at() }
  await s.run(0.2); const first = await at(), plain = await go('plain'); for (const name of ['again', 'late']) assert.deepEqual(await go(name), first, name); assert.notDeepEqual(plain, first); assert.deepEqual(await go('plain'), plain); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('water that is taken away is gone: no murk, no lamp, no wet sand, dry ground for the rules, and nothing that floated on it; a sea can be poured in its place', async () => {
  const s = await play(`const w = g.state.w = g.world({ biome: 'jungle', size: 140, water: -1.2, landmarks: false, trees: 0, height: (x: number, z: number, n: number) => n * 0.2 - Math.max(0, x - 14) * 0.25 }); g.state.lava = g.water({ kind: 'lava', area: { at: [-30, 0], r: 4 } }); g.state.pool = g.water({ area: { at: [-10, 24], r: 6 } }); g.state.pads = g.scatter(['lily', 'reeds'], { count: 30, from: [-10, 24], r: 9 }); g.state.trees = g.scatter('bush', { count: 12, from: [-10, 24], r: 11 }); g.state.brook = g.water({ path: [[-30, -40], [-20, -36], [-6, -42]], width: 3 })
    g.character('ranger_f', { pos: [-24, 0], control: true, camera: false }); g.camera.look([50, -3, 0], [60, -3, 0])`, { blind: true, tool: { quality: 'medium' }, imports: 'GLOBALS', before: 'Object.assign(globalThis, { GLOBALS })' })
  const look = () => s.eval((g) => { const { w } = g.state, { pipeline: P } = g.render; return { murk: !!P.air.sea, lamps: g.render.lamps.filter((l) => l.power > 0).length, copies: P.needsCopy, wet: GLOBALS.gTide.value.y > 0, level: w.level, at: [[50, 0], [-10, 24], [-20, -36], [-30, 0]].map(([x, z]) => g.surfaceAt(x, z) === 'water'), afloat: w.plants.taken.filter((t) => t.afloat).length, deep: w.ground.uniforms.uTide.value.y, all: g.water.all.length } })
  await s.run(0.3); const a = await look(); assert.deepEqual([a.murk, a.lamps, a.copies, a.wet, a.level, a.all], [true, 1, 3, true, -1.2, 4]); assert.deepEqual(a.at, [true, true, true, true]); assert.ok(a.afloat > 0, 'lilies float on the pool')
  assert.deepEqual(await s.eval((g) => { const { w, pool, trees, pads } = g.state, deep = (t) => pool.covers(t.x, t.z) ? pool.level - w.height(t.x, t.z) : 0; return [trees.count > 6, trees.items.some((t) => deep(t) > 0), pads.items.some((t) => !t.afloat && deep(t) > 0.42), pads.items.some((t) => t.afloat && deep(t) < 0.1)] }), [true, false, false, false], 'bushes keep to dry land, reeds to the edge, lilies to the water')
  // They rise with it, and flat ground beside it does not drown them.
  const lily = () => s.eval((g) => { const { w, pool } = g.state, { plants: p } = w, l = p.taken.filter((t) => t.afloat && pool.covers(t.x, t.z)).map((t) => p.lies(t) - pool.level); return [Math.min(...l), Math.max(...l)] })
  await s.eval((g) => { g.state.pool.level += 0.3; g.state.w.flatten([2, 26], 4) }); await s.run(0.1); for (const d of await lily()) assert.ok(Math.abs(d - 0.02) < 1e-3, `a lily lies ${d} m over its pool`)
  await s.eval((g) => { const { w, lava, pool, brook } = g.state; for (const x of [lava, pool, brook, w.sea]) x.remove() }); await s.run(0.3)
  const b = await look(); assert.deepEqual([b.murk, b.lamps, b.copies, b.wet, b.level, b.afloat, b.all], [false, 0, 0, false, null, 0, 0]); assert.deepEqual(b.at, [false, false, false, false]); assert.ok(b.deep < -999)
  await s.eval((g) => { g.render.setQuality('low'); g.state.new = g.water({ level: -2, kind: 'ocean' }) }); await s.run(0.1); await s.eval((g) => g.render.setQuality('medium')); await s.run(0.1)
  const c = await look(); assert.deepEqual([c.murk, c.copies, c.level, c.deep, c.at[0], c.at[1]], [true, 1, -2, -2, true, false]); assert.deepEqual([...await s.errors(true), ...s.complaints], [])
  await s.eval((g) => { g.water({ level: -2 }) }); assert.match((await s.errors(true)).join(), /water at that height already[\s\S]*Fix: Change the one that is there, world\.sea/); await s.close()
})

test('a stream is heard beside whoever walks along it, one sound for all of its length, and not once it is gone; lava crackles, ice is still', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 200, ambience: false, landmarks: false, trees: 0 }); g.state.brook = g.water({ path: [[-60, 6], [0, 10], [60, 4]], width: 3 }); g.water({ path: [[-60, 60], [60, 60]], width: 3, sfx: false }); g.water({ path: [[-60, 90], [60, 90]], width: 4, kind: 'lava' }); g.water({ path: [[-60, -60], [60, -60]], width: 4, kind: 'ice' }); g.character('adventurer_f', { pos: [-50, 0], control: true })`, { blind: true })
  const hear = (at, wait = 2.5) => s.eval(async (g, [at, wait]) => { const h = g.player.entity; h.pos.set(at[0], g.groundAt(...at), at[1]); for (let i = 0; i < wait * 30; i++) { await __geco.run(1 / 30); __geco.draw(1 / 30) } return [...g.audio.mixer.sounds, ...g.audio.mixer.resting].filter((x) => x._loop && x.playing).map((x) => ({ name: x.def.name, off: Math.hypot(x._at.x - h.pos.x, x._at.z - h.pos.z) })) }, [at, wait])
  for (const x of [-50, -20, 20, 50]) { const l = await hear([x, 1]); assert.equal(l.length, 1, JSON.stringify(l)); assert.equal(l[0].name, 'river'); assert.ok(l[0].off < 11, `it murmurs ${l[0].off} m away`) }
  assert.deepEqual(await hear([0, 40]), [], 'out of hearing, and the one that shall be silent'); assert.deepEqual((await hear([0, 84])).map((x) => x.name), ['fire_loop']); assert.deepEqual(await hear([0, -56]), [])
  assert.equal((await hear([0, 4])).length, 1); await s.eval((g) => g.state.brook.remove()); assert.deepEqual(await hear([0, 4], 1), [], 'the dry bed'); assert.deepEqual(await s.errors(true), []); await s.close()
  // The river of a landscape, too: until its water is taken away.
  const w = await play(`const w: any = g.world({ biome: 'forest', size: 160, landmarks: false, trees: 0 }), r = w.land.river; g.state.w = w; const p = r[r.length >> 1]; g.character('adventurer_f', { pos: [p.x + 7, p.z], control: true })`, { blind: true }), loops = () => w.eval(async (g) => { for (let i = 0; i < 40; i++) { await __geco.run(1 / 30); __geco.draw(1 / 30) } return [...g.audio.mixer.sounds, ...g.audio.mixer.resting].filter((x) => x._loop && x.playing && x.def.name === 'river').map((x) => x.def.name) })
  assert.deepEqual(await loops(), ['river']); await w.eval((g) => g.state.w.sea.remove()); assert.deepEqual(await loops(), []); assert.deepEqual(await w.errors(true), []); await w.close()
})
test('of two people on one screen only the one who has dived sees murk', async () => {
  const s = await play(`g.sky(); const w = g.state.w = g.water({ level: 0, kind: 'ocean', waves: 0 }); g.camera.look([0, -2, 0], [0, -2, 9])`, { blind: true }), under = () => s.eval((g) => { const out = [], off = g.on('view', () => out.push(g.state.w.veil.material.uniforms.uEye.value.x)); __geco.draw(); off(); return out })
  await s.run(0.1); assert.deepEqual(await under(), [1]); await s.eval((g) => { g.render.split(2); g.render.rigs[1].look([9, 0.2, 0], [9, 0, 9]) }); await s.run(0.1); assert.deepEqual(await under(), [1, 0]); await s.eval((g) => { g.render.rigs[1].look([9, -0.2, 0], [9, 0, 9]) }); await s.run(0.1); assert.deepEqual(await under(), [1, 1]); assert.deepEqual([...await s.errors(), ...s.complaints], []); await s.close()
})

test('ways follow the water: a flood cuts the valley off, the ebb opens it again', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 100, water: false, landmarks: false, paths: false, trees: 0, height: (x: number) => 2 - 3.4 * Math.max(0, 1 - Math.abs(x) / 14) })`, { blind: true }), way = async (fn) => { if (fn) await s.eval(fn); await s.run(0.1); return s.eval((g) => g.nav.reachable([-25, 0], [25, 0])) }
  assert.deepEqual([await way(), await way((g) => { g.state.sea = g.water({ level: 0.6 }) }), await way((g) => { g.state.sea.level = -0.8 }), await way((g) => { g.state.sea.level = 0.6 }), await way((g) => { g.state.sea.remove() })], [true, false, true, false, true]); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a frozen river draws and carries people', async () => {
  const s = await play(`g.world({ biome: 'snow', size: 120, landmarks: false, trees: 0.2, water: false }); const r = g.state.r = g.water({ kind: 'ice', path: [[-24, 4], [-6, 8], [10, 4], [24, 9]], width: 5 }); const at = r.line[Math.floor(r.line.length / 2)]; g.state.at = at; g.camera.look([at.x, at.y + 6, at.z - 9], [at.x, at.y, at.z])`, SMALL)
  await s.run(0.2); await s.eval(() => window.__geco.draw()); const r = await s.eval((g) => { const { at } = g.state; return { on: g.surfaceAt(at.x, at.z), deep: at.y - g.groundAt(at.x, at.z), wet: g.water.depth(at.x, at.z) } }); assert.equal(r.on, 'ice'); assert.ok(r.deep > 0 && r.deep < 0.08, `${r.deep} m above its bed`); assert.equal(r.wet, 0); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

test('one sees through shallow water at every quality, whatever lies in it, and what stands in the sea is wet', async () => {
  for (const quality of ['low', 'medium']) {
    const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.water({ level: 0, kind: 'ocean', waves: 0 }); g.box({ pos: [-2, -0.75, 5], size: [3, 1, 3], mat: '#ff3010', body: 'none' }); g.box({ pos: [2.5, 0, 6], size: [2, 3, 2], mat: '#d8d0c0', body: 'none' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 5, -1], [0, 0, 5.5], 60)`, { ...SMALL, tool: { quality } })
    await s.run(0.2); const at = (x, y, z) => s.eval((g, p) => { const q = g.render.toScreen({ x: p[0], y: p[1], z: p[2], isVector3: true }); return [q.x / g.render.width, q.y / g.render.height] }, [x, y, z]), look = async (x, y, z, r = 0.012) => { const [u, v] = await at(x, y, z); return part(s, [u - r, v - r * 1.6, u + r, v + r * 1.6]) }
    const box = await look(-2, -0.25, 5), sea = await look(-4.6, 0, 5); assert.ok(box[0] > sea[0] + 25 && box[0] / box[2] > sea[0] / sea[2] * 1.5, `${quality}: the box shows ${box.map(Math.round)}, the sea beside it ${sea.map(Math.round)}`)
    const dry = await look(2.5, 1, 5), wet = await look(2.5, 0.06, 5, 0.006); assert.ok(bright(wet) < bright(dry) * 0.9, `${quality}: wet ${wet.map(Math.round)}, dry ${dry.map(Math.round)}`)
    assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  }
})

test('still water mirrors what stands on its far side, wherever that is', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.water({ level: 0, kind: 'lake', waves: 0 }); g.box({ pos: [0, 2, 14], size: [5, 4, 1], mat: '#ff2010', body: 'none' }); g.render.pipeline.post.grain = 0; g.camera.look([0, 1.6, 0], [0, 0.4, 14], 55)`, { ...SMALL, tool: { quality: 'medium' } }); await s.run(0.3)
  const red = (x) => s.eval(async (g, x) => { const q = g.render.toScreen({ x, y: 0, z: 6.2, isVector3: true }), { w, h, data } = await g.render.pixels(), u = Math.round(q.x / g.render.width * w), v = Math.round(q.y / g.render.height * h); let r = 0, b = 0; for (let y = v - 6; y <= v + 6; y++) for (let x = u - 6; x <= u + 6; x++) { r += data[(y * w + x) * 4]; b += data[(y * w + x) * 4 + 2] } return r / b }, x)
  const [mid, side] = [await red(0), await red(4)]; assert.ok(mid > side * 1.3, `red to blue is ${mid.toFixed(2)} where the box is mirrored, ${side.toFixed(2)} beside it`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

test('whoever dives keeps his colours near the eye, and no bright line runs round him, from behind, beside and further off', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.plane({ size: 200, mat: '#6b6a5c', pos: [0, -6, 0] } as any); g.state.w = g.water({ level: 0, kind: 'lake', waves: 0 }); const h = g.state.h = g.character('villager_m_1', { pos: [0, -2.6, 0], control: true, skills: true, colors: { top: '#a01c14', legs: '#2a2420', hair: '#1c1714', skin: '#4a3020' } }); g.render.pipeline.post.grain = 0; void h`, { ...SMALL, config: `controls: ['jump', 'crouch', 'sprint']`, tool: { quality: 'high' } })
  await s.eval((g) => { g.player.input.set({ dir: { x: 0, z: 1 }, hold: ['crouch'] }) }); await s.run(1.2)
  const r = await s.eval(async (g) => {
    const { h } = g.state, out = {}, rig = g.render.rigs[0], shot = async () => { const { w, h: H, data } = await g.render.pixels(); return { w, H, data: data.slice() } }, seen = (on) => h.model.traverse((o) => { if (o.isMesh) o.layers[on ? 'enable' : 'disable'](0) })
    for (const [name, d, a] of [['behind', 3.4, 0], ['beside', 2.6, 1.2], ['far', 8, 0.9]]) {
      g.camera.follow(h, { mode: 'third', distance: d }); rig.yaw = a; rig.pitch = 0.2; rig.cut(); await __geco.run(1 / 30); const A = await shot(); seen(false); const B = await shot(); seen(true)
      // The same picture when the water does not know of him, and leaves out what it does for whoever dives.
      const { w: sea } = g.state, was = sea.viewed; sea.viewed = function (eye) { was.call(this, eye); this.u.uEye.value.x = Math.min(1, this.u.uEye.value.x) }; const C = await shot(); sea.viewed = was
      const { w, H } = A, off = (i) => Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24, more = (i) => (A.data[i] + A.data[i + 1] + A.data[i + 2] - C.data[i] - C.data[i + 1] - C.data[i + 2]) / 3, at = (x, y) => (y * w + x) * 4; const tops = []; let n = 0, red = 0
      for (let x = 0; x < w; x++) for (let y = 3; y < H - 6; y++) {
        const i = at(x, y); if (!off(i)) continue; n++; if (A.data[i] > A.data[i + 2] * 1.35 && A.data[i] > A.data[i + 1] * 1.35) red++
        // At his upper edge: how much brighter does it make that than the water over it, and than what lies further in?
        if (!off(at(x, y - 1)) && off(at(x, y + 4))) tops.push(Math.max(more(i), more(at(x, y + 1))) - Math.max(more(at(x, y - 3)), more(at(x, y + 4))))
      }
      tops.sort((a, b) => a - b); out[name] = { tops: tops.length, line: Math.round(tops[Math.floor(tops.length * 0.7)]), red: +(red / n).toFixed(3) }
    } return { ...out, y: h.pos.y, on: h.motion.name }
  })
  assert.ok(r.y < -1, `he is at ${r.y}, ${r.on}`); for (const k of ['behind', 'beside', 'far']) assert.ok(r[k].tops > 8 && r[k].line < 30, `${k}: ${JSON.stringify(r)}`); assert.ok(r.beside.red > 0.08 && r.behind.red > 0.12 && r.far.red > 0.015, JSON.stringify(r)); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

test('ink lines run round what stands in water, not round what lies under it', async () => {
  const s = await play(`g.sky({ time: 'noon', weather: 'clear' }); g.water({ level: 0, kind: 'lake', waves: 0, clear: 6 }); g.state.boxes = [0, 1, 2, 3].map((i) => g.box({ pos: [i * 1.6 - 2.4, 0, 5], size: [0.9, 1, 0.9], mat: '#e8e0d0', body: 'none' })); g.camera.look([0, 1.6, -1], [0, 0, 5], 50)`, { ...SMALL, tool: { quality: 'medium' } })
  /** Pixels that ink makes darker with the boxes at a height. */ const inked = async (y) => { await s.eval((g, y) => { for (const b of g.state.boxes) b.pos.y = y }, y); await s.run(0.1); return s.eval(async (g) => { const P = g.render.pipeline.post, shot = async (ink) => { P.ink = ink; return (await g.render.pixels()).data }, a = await shot(0), b = await shot(2); let n = 0; for (let i = 0; i < a.length; i += 4) if (b[i] + b[i + 1] + b[i + 2] < (a[i] + a[i + 1] + a[i + 2]) * 0.7) n++; return n }) }
  const horizon = await inked(-60), under = await inked(-1.1) - horizon, over = await inked(0.3) - horizon; assert.ok(over > 100 && Math.abs(under) < over * 0.1, `${under} pixels of ink round boxes under water, ${over} round boxes that stand in it, ${horizon} along the horizon`); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

test('what comes in fast throws water to its sides, never larger than a jump does, and none of it near an eye', async () => {
  const s = await play(`g.sky(); g.water({ level: 0, kind: 'lake' }); g.camera.look([0, 6, -12], [0, 0, 4]); const all: any[] = g.state.all = []; const fx = g.fx; g.fx = Object.assign((n: any, at: any, o: any) => { if (/plunge|splash|spray/.test(n)) all.push([n, o?.scale ?? 1, o?.dir?.[0] ?? 0]); return fx(n, at, o) }, fx) as any; g.ball({ pos: [0, 0.6, 0], r: 1, body: 'dynamic', tag: 'fast' }).vel.set(0, -2, 26); g.ball({ pos: [6, 2, 0], r: 0.4, body: 'dynamic' })`)
  await s.run(1.2); const all = await s.eval((g) => g.state.all), fast = all.filter((x) => x[0] === 'spray'), slow = all.filter((x) => x[0] === 'plunge'); assert.ok(fast.length === 2 && fast[0][2] * fast[1][2] < 0, JSON.stringify(all)); assert.ok(slow.length >= 1); assert.ok(all.every((x) => x[1] <= 1), JSON.stringify(all))
  const away = await s.eval((g) => ['splash', 'plunge', 'spray'].map((n) => g.fx.recipe(n).layers.filter((l) => l.sprite !== 'ring').every((l) => l.away === 3))); assert.deepEqual(away, [true, true, true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
