// Lands of kilometres: the same for everybody whoever looks at what first, without a gap between their pieces, solid under whoever is fast, and as exact at their far end as in the middle.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const LAND = (o = '') => `g.state.w = g.world({ biome: 'pinewood', size: 4000, seed: 'far', sky: false, ambience: false, ${o} })`

test('a large land is the same on two machines, whoever goes where first: ground, masks, water, trunks', async () => {
  const seen = [], look = `(g, turned) => {
    const w = g.state.w, l = [], soil = w.soil; for (let k = 0; k < 160; k++) l.push([(((k * 7919) % 1000) / 1000 - 0.5) * 3900, (((k * 104729) % 1000) / 1000 - 0.5) * 3900]); for (const p of w.land.trails) l.push([p.pts[40].x, p.pts[40].z]); for (const r of w.land.rivers) l.push([r[90].x, r[90].z])
    // One comes from the one side, the other from the other, and flies over half of it before; the first one also forgets on the way what it has seen.
    const all = l.map((_, i) => i); if (turned) { all.reverse(); for (let x = -1900; x < 1900; x += 130) { g.camera.look([x, 260, x * 0.4], [x + 60, 200, x * 0.4], 60); g._frame(1 / 60, 1, false) } } else for (let i = 0; i < 520; i++) w.height((i % 24 - 12) * 150, ((i / 24 | 0) - 11) * 150)
    const out = []; for (const i of all) { const [x, z] = l[i], trunks = []; soil.trunks(x - 20, z - 20, x + 20, z + 20, (...t) => trunks.push(t)); out[i] = [w.height(x, z), soil.read(0, x, z), soil.read(1, x, z), soil.read(3, x, z), soil.seaAt(x, z), w.surface(x, z), trunks.sort((a, b) => a[0] - b[0] || a[2] - b[2])] }
    return { out, marks: w.landmarks, rivers: w.land.rivers.length, trunks: out.reduce((n, o) => n + o[6].length, 0) } }`
  for (const turned of [false, true]) { const s = await play(LAND(), { blind: true }); seen.push(await s.page.evaluate(`(${look})(window.__geco.g, ${turned})`)); assert.deepEqual(await s.errors(), []); await s.close() }
  const [a, b] = seen; assert.ok(a.rivers > 1 && a.marks.length > 5 && a.trunks > 60, JSON.stringify([a.rivers, a.marks.length, a.trunks])); assert.deepEqual(a, b)
})
test('its pieces meet: neighbours have the same heights along their border, near and far, and a coarser one passes through the points of a finer one', async () => {
  const s = await play(LAND(), { blind: true })
  const r = await s.eval((g) => {
    const { soil, land } = g.state.w, SIDE = 69, PAD = 2, at = (t, i, j) => t.h[(j + PAD) * SIDE + i + PAD]; let worst = 0, n = 0, apart = 0, sum = 0, m = 0; const spots = [[0, 0], [1300, -900], [-1700, 1500]]; for (const q of land.trails) spots.push([q.pts[60].x, q.pts[60].z]); for (const q of land.rivers) spots.push([q[60].x, q[60].z]); for (const q of g.state.w.landmarks) spots.push([q.x, q.z])
    for (const [x, z] of spots) for (let level = 0; level < soil.top; level++) {
      const side = 64 << level, i = Math.floor((x + soil.reach) / side), j = Math.floor((z + soil.reach) / side), a = soil.piece(level, i, j), b = soil.piece(level, i + 1, j), c = soil.piece(level, i, j + 1); for (let k = 0; k <= 64; k++) { worst = Math.max(worst, Math.abs(at(a, 64, k) - at(b, 0, k)), Math.abs(at(a, k, 64) - at(c, k, 0))); n += 2 }
      // Where people walk the next coarser piece is the same land with fewer points: whoever goes there sees nothing jump.
      if (!level) { const up = soil.piece(level + 1, i >> 1, j >> 1), ox = (i & 1) * 32, oz = (j & 1) * 32; for (let k = 0; k <= 32; k += 4) for (let l = 0; l <= 32; l += 4) { const d = Math.abs(at(a, k * 2, l * 2) - at(up, ox + k, oz + l)); apart = Math.max(apart, d); sum += d; m++ } }
    } return { worst, n, apart, mean: sum / m, m }
  }); assert.ok(r.n > 5000 && r.m > 1000); assert.equal(r.worst, 0, `a gap of ${r.worst} m`); assert.ok(r.apart < 1.8 && r.mean < 0.05, `the next coarser piece lies ${r.apart} m off, ${r.mean} on average`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('nobody falls through: not from the sky at 100 m/s, not along the ground, not at the far end; and nothing trembles there', async () => {
  const s = await play(`${LAND('trees: 0, details: 0, flat: [{ at: [1800, 1800], r: 9 }]')}; const w = g.state.w, S = g.state; S.all = []; const put = (x: number, z: number, up: number, vel: [number, number, number]) => { const e = g.ball({ r: 0.4, pos: [x, w.height(x, z) + up, z], body: 'dynamic' }); e.vel.set(...vel); S.all.push(e) }
    for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 250 + i * 140; put(Math.cos(a) * d, Math.sin(a) * d, 60, [0, -100, 0]); put(Math.cos(a) * d * 0.8, Math.sin(a) * d * 0.8, 3, [Math.cos(a + 2) * 100, -4, Math.sin(a + 2) * 100]) }
    S.hero = g.character('ranger_f', { pos: [1800, 1800], control: true }); S.box = g.box({ size: 0.08, pos: [1798, w.height(1798, 1800) + 0.05, 1800], body: 'dynamic' })`, { blind: true })
  await s.eval((g) => { g.state.low = 0; g.update(() => { for (const e of g.state.all) g.state.low = Math.min(g.state.low, e.pos.y - g.state.w.height(e.pos.x, e.pos.z)) }) }); await s.run(6)
  const r = await s.eval((g) => ({ low: g.state.low, far: Math.max(...g.state.all.map((e) => Math.hypot(e.pos.x, e.pos.z))), hero: g.state.hero.pos.toArray(), box: g.state.box.pos.toArray(), solid: g.physics.brief.size })); assert.ok(r.low > -0.45, `a ball was ${r.low} m below the ground`); assert.ok(r.solid < 200, `${r.solid} pieces are solid at once`)
  await s.run(2); const now = await s.eval((g) => ({ hero: g.state.hero.pos.toArray(), box: g.state.box.pos.toArray() })); for (const k of ['hero', 'box']) assert.ok(now[k].every((v, i) => Math.abs(v - r[k][i]) < 1e-5), `${k}: ${now[k]} was ${r[k]}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever is far from every player rests: takes no steps and thinks nothing, and is up again before anybody comes near; what must go on says so', async () => {
  const s = await play(`${LAND('trees: 0, details: 0')}; const S = g.state; g.character('ranger_f', { pos: [0, 0], control: true }); const guard = (x: number, o = {}) => g.character('orc', { pos: [x, 30], brain: { kind: 'guard', patrol: [[x, 30], [x + 9, 30]] }, ...o })
    S.near = guard(60); S.far = guard(900); S.keen = guard(-900, { sleeps: false }); S.car = g.vehicle('car', { pos: [1250, 60] }) /* four metres long: so it may be seen from farther off */`, { blind: true }); await s.run(1.5)
  const look = () => s.eval((g) => { const { near, far, keen, car } = g.state; return { asleep: [near, far, keen, car].map((e) => e.asleep), x: far.pos.x, seen: far.visible } }), a = await look(); await s.run(3); const b = await look(); assert.deepEqual(b.asleep, [false, true, false, true]); assert.equal(a.x, b.x)
  await s.eval((g) => { g.player.entity.pos = [900 - 380, g.groundAt(520, 30), 30] }); await s.run(0.3); assert.equal((await look()).asleep[1], true, 'still too far to be made out'); await s.eval((g) => { g.player.entity.pos = [900 - 350, g.groundAt(550, 30), 30] }); await s.run(3); const c = await look(); assert.deepEqual(c.asleep, [true, false, false, false]); assert.notEqual(c.x, b.x, 'and goes on with what it did'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('four kilometres out a picture is the same as at the origin, shadows and small things as well', async () => {
  const shots = []; for (const X of [0, 4096]) {
    const s = await play(`g.sky({ time: 'morning', weather: 'clear', motes: [], wind: 0, clouds: 0 } as any); g.plane({ size: [30, 0, 30], pos: [${X}, 0, ${X}], mat: '#9a8a70' }); g.box({ size: 0.4, pos: [${X}, 0.2, ${X}], mat: '#7a4a2c' }); g.prop('barrel', { pos: [${X} + 0.9, 0, ${X}] }); g.camera.look([${X} + 0.2, 1.1, ${X} - 1.6], [${X}, 0.5, ${X}], 50)`, { sees: true, page: { width: 480, height: 270 } }); await s.run(0.6)
    shots.push(await s.eval(async (g) => Array.from((await g.render.pixels()).data))); assert.deepEqual(await s.errors(), []); await s.close()
  }
  const [a, b] = shots; let sum = 0, big = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += d; if (d > 24) big++ } const n = a.length / 4; assert.ok(sum / n < 0.6 && big < n * 0.001, `${(sum / n).toFixed(2)} levels apart on average, ${big} of ${n} points clearly`)
})
test('nowhere does the sky shine through the land: not at rest, near or from high above, and not in flight, while pieces come and go', async () => {
  const s = await play(LAND('trees: 0, details: 0, grass: 0'), { sees: true, page: { width: 480, height: 270 } }); await s.run(0.2)
  // Only the land is drawn, on nothing: whatever is empty afterwards is a gap. All these views look down so far that no horizon is in them.
  const gaps = await s.eval(async (g) => {
    const { pipeline, gpu } = g.render, { w } = g.state, land = w.soil, cam = g.render.rigs[0].three, out = [], sheet = gpu.pictures.sheet('gaps', 480, 270, 'rgba8unorm'), depth = gpu.pictures.sheet('gaps, depth', 480, 270, 'depth32float'), look = async (at, to) => {
      g.camera.look(at, to, 60); await __geco.run(1 / 60); let ok = false; for (let k = 0; k < 90 && !ok; k++) { ok = pipeline.picture(g.scene, cam, { w: 480, h: 270, colors: [sheet.faces[0]], fine: [], depth: depth.faces[0], formats: [sheet.made], depthFormat: depth.made, samples: 1 }, { want: (o) => o === land.mesh }); if (!ok) await new Promise((r) => setTimeout(r, 30)) }
      const px = await gpu.pictures.read(sheet.tex); let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 128) n++; out.push(ok ? n : -1) }
    for (const [x, z, up, down] of [[0, 0, 30, 0.9], [400, -300, 160, 0.8], [-1200, 900, 420, 1.1], [1500, 1500, 90, 0.7], [700, 700, 900, 1.5]]) { const y = g.groundAt(x, z) + up; await look([x, y, z], [x + Math.cos(down) * 50, y - Math.sin(down) * 50, z + 1]) }
    // Eight metres a picture, with hardly any time for new pieces: they come late, and fade in beside others that are there.
    w.slice = 1.5; let y = 0, busy = 0; for (let i = 0; i < 120; i++) { const x = -1000 + i * 8, z = 300 + Math.sin(i * 0.05) * 300, h = g.groundAt(x, z) + 90; y = i ? y + (Math.max(h, y - 3) - y) * 0.3 : h; if (i % 6) { g.camera.look([x, y, z], [x + 40, y - 38, z + 6], 60); await __geco.run(1 / 60) } else await look([x, y, z], [x + 40, y - 38, z + 6]); busy += [...land.sheets.on.values()].some((l) => l.young) }
    return { out, busy }
  }); assert.ok(gaps.busy > 60, `pieces were fading in on ${gaps.busy} pictures`); assert.deepEqual(gaps.out.filter((n) => n), [], 'points without land, picture by picture'); assert.equal(gaps.out.length, 25); assert.deepEqual(await s.errors(), []); await s.close()
})
test('behind the loading screen all that one sees is made before the game begins, and in play a thread works pieces out ahead: to the last bit as the game would have', async () => {
  const s = await play(`${LAND()}; const { soil } = g.state.w, S = g.state, nature = soil.nature; S.helped = 0; soil.nature = (t: any, given: any) => { if (given) S.helped++; nature(t, given) }; S.first = 0; let x = 0; g.camera.look([0, 260, 0], [60, 200, -20], 60); g.frame((dt) => { if (!g.time) return; S.first ||= soil.sheets.done.join(); x += dt * 160; g.camera.look([x, 260, -x * 0.5], [x + 60, 200, -x * 0.5 - 20], 60) })`, { live: true, page: { width: 480, height: 270 } })
  await s.page.waitForFunction(() => window.__geco.g.time > 3, undefined, { timeout: 60000 })
  const r = await s.eval((g) => { const { soil } = g.state.w; let off = 0, n = 0; soil.given.clear(); for (const t of soil.tiles.values()) { const a = soil.make(t.level, t.i, t.j); for (let k = 0; k < a.h.length; k++) if (a.h[k] !== t.h[k] || a.sea[k] !== t.sea[k]) off++; for (let k = 0; k < a.mask.length; k++) if (a.mask[k] !== t.mask[k]) off++; n++ } return { off, n, helped: g.state.helped, first: g.state.first } })
  const [all, there] = r.first.split(',').map(Number); assert.ok(all > 30 && there === all, `${there} of ${all} pieces were there at the first picture`); assert.ok(r.helped > 8, `a thread has made ${r.helped}`); assert.ok(r.n > 60); assert.equal(r.off, 0, 'numbers that differ'); assert.deepEqual(await s.errors(), []); await s.close()
})
// The colours of the ground are painted from its layers and a noise, all of which only the card has: once they came back in the wrong order, and peaks lost their snow.
for (const [size, webgl] of [[4000, false], [4000, true], [400, false]]) test(`a land of ${size} m looks the same again after the graphics card was lost (${webgl ? 'WebGL2' : 'WebGPU'})`, async () => {
  const s = await play(`${LAND().replace('4000', size)}; g.sky({ time: 'morning', wind: 0 }); g.camera.look([0, 160, 0], [200, 40, 160], 60)`, { sees: true, page: { width: 480, height: 270 }, tool: { webgl } }); await s.run(0.5); assert.equal(await s.eval((g) => g.render.gpu.card.kind), webgl ? 'webgl2' : 'webgpu')
  const look = () => s.eval(async (g) => { const { data } = await g.render.pixels(), l = []; for (let i = 0; i < data.length; i += 4 * 37) l.push((data[i] + data[i + 1] + data[i + 2]) / 3); return l }), was = await look(), mean = was.reduce((a, v) => a + v, 0) / was.length
  await s.eval(async (g) => { await g.render.lose(); await g.assets.settled() }); await s.run(0.1); const now = await look(), apart = was.reduce((a, v, i) => a + Math.abs(v - now[i]), 0) / was.length
  assert.ok(mean > 40 && apart < 3 /* grain and a hair of brightness are about 1.5; the wrong order made 5.5 */, `${mean} bright before, ${apart} apart after`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a path laid from bank to bank gets a bridge, and whoever walks over it stays dry; the ice of a snowy land carries him too', async () => {
  const s = await play(`${LAND()}; const w = g.state.w, r = w.land.rivers[0], k = 90, dx = r[k + 1].z - r[k - 1].z, dz = r[k - 1].x - r[k + 1].x, n = Math.hypot(dx, dz), at = (d) => [r[k].x + dx / n * d, r[k].z + dz / n * d]; const had = w.land.bridges.length; w.path([at(-45), at(45)], { width: 4 })
    if (w.land.bridges.length !== had + 1) throw new Error('no bridge'); const c = w.land.bridges.at(-1), long = Math.hypot(c.b.x - c.a.x, c.b.z - c.a.z), ux = (c.b.x - c.a.x) / long, uz = (c.b.z - c.a.z) / long, from = [c.a.x - ux * 6, c.a.z - uz * 6], to = [c.b.x + ux * 6, c.b.z + uz * 6]; const e = g.character('knight_m', { pos: from }); g.state.low = 99; g.state.deep = c.a.y - w.height(c.a.x + ux * long / 2, c.a.z + uz * long / 2)
    g.update(() => { const x = to[0] - e.pos.x, z = to[1] - e.pos.z, d = g.state.left = Math.hypot(x, z); if (d > 1) e.move({ x: x / d, z: z / d }); if (Math.hypot(e.pos.x - (c.a.x + c.b.x) / 2, e.pos.z - (c.a.z + c.b.z) / 2) < long / 2) g.state.low = Math.min(g.state.low, e.pos.y - c.water) })`, { blind: true })
  await s.run(9); const { low, left, deep } = await s.eval((g) => ({ low: g.state.low, left: g.state.left, deep: g.state.deep })); assert.ok(deep > 1.5 && low > 0.5 && low < 9 && left < 2.5, `the deck is ${deep} m above the bed, he ${low} m above the water at least, and ${left} m from the other side`); assert.deepEqual(await s.errors(), []); await s.close()
  const f = await play(`const w = g.state.w = g.world({ biome: 'snow', size: 3000, seed: 'ice', sky: false, ambience: false }); let at; for (let i = 0; i < 90 && !at; i++) for (let j = 0; j < 90 && !at; j++) { const x = (i - 45) * 32, z = (j - 45) * 32; if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => w.surface(x + a, z + b) === 'ice')) at = [x, z] } g.state.at = at; g.state.e = g.character('knight_m', { pos: [at[0], 30, at[1]] })`, { blind: true })
  await f.run(4); const on = await f.eval((g) => ({ y: g.state.e.pos.y, stands: g.state.e.grounded, swims: g.state.e.swimming, ice: g.state.w.surface(g.state.e.pos.x, g.state.e.pos.z) })); assert.ok(on.stands && on.swims === false && Math.abs(on.y) < 0.1 && on.ice === 'ice', JSON.stringify(on)); assert.deepEqual(await f.errors(), []); await f.close()
})
test('whoever shapes a large land beside a house leaves its floor alone, also in a piece that is made anew later on', async () => {
  const s = await play(`${LAND()}; const w = g.state.w; g.level('\\n#=##+##\\n=.....#\\n#.....=\\n##=#=##', { style: 'house', at: [1200, 700], outside: { walls: 'logs' } }); const f = w.floors[0], all = (dx, dz) => { const l = []; for (let x = f.x - f.w / 2 - dx; x <= f.x + f.w / 2 + dx; x += 1) for (let z = f.z - f.d / 2 - dz; z <= f.z + f.d / 2 + dz; z += 1) l.push(w.height(x, z)); return l }
    const was = all(0, 0), wide = all(20, 20); w.flatten([f.x + f.w / 2 + 7, f.z], 9, was[0] + 5); w.path([[f.x - 30, f.z - 9], [f.x + 30, f.z + 9]], { width: 4 }); const now = all(0, 0), round = all(20, 20); w.soil.tiles.clear(); w.soil.last = undefined; g.state.r = { up: Math.max(...now.map((y, i) => y - was[i])), changed: Math.max(...round.map((y, i) => Math.abs(y - wide[i]))), same: JSON.stringify(all(20, 20)) === JSON.stringify(round), n: w.floors.length }`, { blind: true })
  const r = await s.eval((g) => g.state.r); assert.ok(r.n === 1 && r.up < 0.02 && r.changed > 3 && r.same, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('rivers run downhill in beds without grass, and out into open water', async () => {
  const s = await play(`g.state.w = g.world({ biome: 'island', size: 3000, seed: 'mouth', sky: false, ambience: false })`, { blind: true }), l = await s.eval((g) => { const { w } = g.state; return w.land.rivers.map((r) => {
    let up = -9, dry = -9, grass = 0; for (let i = 1; i < r.length; i++) up = Math.max(up, r[i].y - r[i - 1].y); for (let i = 4; i < r.length; i += 7) { dry = Math.max(dry, w.height(r[i].x, r[i].z) - Math.max(r[i].y, w.level)); grass = Math.max(grass, w.soil.read(3, r[i].x, r[i].z)) }
    const e = r.at(-1); let open = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, d = e.w / 2 + 1.2; if (w.height(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d) < w.level) open++ } return { up, dry, grass, open } }) })
  assert.ok(l.length > 1, `${l.length} rivers`); for (const r of l) assert.ok(r.up <= 0 && r.dry < 0 && r.grass < 0.1 && r.open >= 6, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})
// Pictures come at other moments on every machine, and somebody who joins late runs through all steps with hardly any. Once the next picture after flatten() made the ground solid a second time, and crates lay a tenth of a millimetre apart.
for (const size of [400, 4000]) test(`crates on a land of ${size} m that is reshaped in play lie the same on a machine that draws and on one that does not`, async () => {
  const seen = []; for (const draws of [true, false]) {
    const s = await play(`${LAND().replace('4000', size)}; const w = g.state.w; for (let i = 0; i < 6; i++) g.box({ size: 0.7, pos: [33 + i * 0.4, w.height(33, 3) + 1 + i, 3], body: 'dynamic' }); const e = g.character('knight_m', { pos: [30, 0] }); g.update(() => { const a = Math.floor(g.clock.tick / 40) * 1.7; e.move({ x: Math.sin(a), z: Math.cos(a) }) }); g.every(1, () => { w.flatten([44, g.clock.tick % 120 ? 0 : 6], 3) })`, { blind: true })
    seen.push(await s.page.evaluate(async (draws) => { const { g } = window.__geco, P = g.physics, flush = P.flush; P.flush = function () { if (g._inTick) flush.call(this) } /* tools may do that at any time, games only within a step */; let inner = 0; const step = P.world.step; P.world.step = function (...a) { inner++; return step.apply(this, a) }; for (let i = 0; i < 300; i++) { await g._tick(); if (draws) g._frame(1 / 60, 1, false) } return { inner, all: g.entities.map((e) => [...e.pos.toArray(), ...e.quat.toArray()]) } }, draws)); assert.deepEqual(await s.errors(), []); await s.close()
  }
  assert.ok(seen[0].all.length === 7 && seen[0].all.every(([, y]) => y > -5)); assert.deepEqual(seen[0], seen[1])
})
// A wall in the open sky: planes once broke on nothing, 200 m before the edge of the land.
for (const [size, biome] of [[4000, 'island'], [4000, 'meadow'], [700, 'island'], [700, 'meadow']]) test(`over a land of ${size} m (${biome}) whoever flies goes on beyond its border, unhurt, and is turned round far out; whoever walks is stopped, and let in again from outside`, async () => {
  const s = await play(`${LAND(biome === 'meadow' ? 'height: () => 5' : '').replace('4000', size).replace('pinewood', biome)}; const S = g.state, H = ${size / 2}; S.hits = 0; S.log = {}
    const craft = (kind: 'plane' | 'heli' | 'ship' | 'boat', x: number, o = {}) => { const v = g.vehicle(kind, { pos: [x, kind === 'boat' ? 0.2 : ${size > 1200 && biome === 'meadow' ? 700 : 190}, H - 60], rot: 0, ...o }); v.on('crash', () => S.hits++); S.log[kind + x] = { v, most: 0 }; return v }
    craft('plane', 0); craft('plane', 150, { steerBy: 'look' }); craft('heli', 300); craft('ship', -150); if (${size > 1200 && biome === 'island'}) craft('boat', -300)
    const walker = S.walker = g.character('knight_m', { pos: [H * 0.9, 60] }), stray = S.stray = g.character('knight_m', { pos: [-H - 12, 60] })
    g.update((dt) => { for (const k in S.log) { const l = S.log[k], v = l.v; v.drive({ gas: 1, pitch: v.kind === 'heli' ? 1 : 0, steer: 0 }); l.most = Math.max(l.most, v.pos.z) } walker.move({ x: 1, z: 0 }); stray.move({ x: 1, z: 0 }) })`, { blind: true })
  const rim = await s.eval((g) => ({ from: g.land.rim.from, far: g.land.rim.far })); await s.run(size > 1000 ? 80 : 40)
  const r = await s.eval((g) => ({ hits: g.state.hits, craft: Object.entries(g.state.log).map(([k, { v, most }]) => ({ k, most, low: v.pos.y - g.groundAt(v.pos.x, v.pos.z), z: v.pos.z })), walker: g.state.walker.pos.x, stray: g.state.stray.pos.x }))
  assert.equal(r.hits, 0, `${r.hits} crashes on nothing`); for (const c of r.craft) assert.ok(c.most > size / 2 + 100 && c.most < rim.far + 60, `${c.k} came ${c.most.toFixed(0)} m far, the wind lets go on up to ${rim.far.toFixed(0)}: ${JSON.stringify(c)}`)
  if (size < 1200 || biome === 'meadow') assert.ok(r.walker < size / 2 + 2, `on foot ${r.walker}`) /* in a sea of kilometres one swims on */; assert.ok(r.stray > -size / 2 + 20, `from outside ${r.stray}`); assert.deepEqual(await s.errors(), []); await s.close()
})
