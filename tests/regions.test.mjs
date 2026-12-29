// Regions of the land: the rules know exactly what is seen, all machines agree, a front runs as fast as it was told, walls stop it, frost carries, places have names, and nothing of it is left in the next round.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const BLIND = { blind: true }, LAND = `g.world({ biome: 'meadow', size: 120, landmarks: false, trees: 0, details: 0, water: false, paths: false, flat: [{ at: [0, 0], r: 50 }] });`, ME = `g.state.a = g.character('toy_knight', { pos: [0, 0] });`

test('what a rule reads at a place is what the card draws there, for regions and for prints', async () => {
  const s = await play(`${LAND} g.state.Work = Work; const v = g.state.v = g.veil('snow'); v.fill({ amount: 0.6 }); v.clear([10, 6], { r: 9, seconds: 0 }); v.spread([10, 6], { r: 4, seconds: 0 }); v.clear([[-30, -20], [0, -24], [20, -10]], { width: 5, seconds: 0 }); v.spread([-20, 12], { size: [12, 6], rot: 0.6, seconds: 0 }); ${ME}`, { sees: true, imports: 'Work' })
  const r = await s.eval(async (g) => {
    const { a, v, Work } = g.state; a.pos.set(-20, 3, 12); a.goTo([-20, 30]); g.camera.look([-20, 12, 8], [-20, 3, 20]); await __geco.run(1.5); __geco.draw(1 / 60)
    const { gpu } = g.render, d = gpu.device, N = 512, U = GPUBufferUsage, ask = new Float32Array(N * 4), l = g.prints.of(a); for (let i = 0; i < N; i++) { const p = i < 256 ? [((i * 37) % 97) - 48.3, ((i * 61) % 89) - 44.1, 0] : (() => { const q = l[(i >> 1) % l.length]; return [q.place.x + (i % 2 ? 0.45 : 0), q.place.z, q.place.y] })(); ask.set([p[0], p[1], p[2], 0], i * 4) }
    const buf = (usage) => d.createBuffer({ size: N * 16, usage }), spots = buf(U.STORAGE | U.COPY_DST), said = buf(U.STORAGE | U.COPY_SRC), back = buf(U.MAP_READ | U.COPY_DST); d.queue.writeBuffer(spots, 0, ask)
    const w = new Work(gpu, { name: 'ask', flags: { LENT: 1, VEIL: 1, PRINTS: 1 }, lists: { landBook: { buffer: gpu.book.buffer, type: 'array<u32>' }, spots: { buffer: spots, type: 'array<vec4f>' }, said: { buffer: said, type: 'array<vec4f>', write: true } }, code: '#include veil, prints\n@compute @workgroup_size(1) fn run(@builtin(global_invocation_id) id: vec3u) { let p = spots[id.x]; let t = floor(p.xy / 0.8); let at = printTile(p.xzy, t); var deep = 0.0; if (at > 0u) { let i = vec2u((p.xy / 0.8 - t) * 58.0) + 1u; deep = printCell(at, i.y * 60u + i.x) * printLeft(at); } said[id.x] = vec4f(veilAt(0u, p.xy), deep); }' })
    for (let i = 0; i < 60 && !w.ready; i++) await new Promise((f) => setTimeout(f, 50)); w.run(N); __geco.draw(1 / 60); const e = d.createCommandEncoder(); e.copyBufferToBuffer(said, 0, back, 0, N * 16); d.queue.submit([e.finish()]); await back.mapAsync(1); const got = new Float32Array(back.getMappedRange())
    let most = 0, some = 0; for (let i = 0; i < 256; i++) { const at = v.at(ask[i * 4], ask[i * 4 + 1]); most = Math.max(most, Math.abs(at - got[i * 4])); if (at > 0.01 && at < 0.99) some++ } let on = 0, off = 0, n = 0; for (let i = 256; i < N; i++) { if (i % 2) off = Math.max(off, got[i * 4 + 3]); else { n++; if (got[i * 4 + 3] > 0.5) on++ } } return { most, some, on, n, off, prints: l.length }
  })
  assert.ok(r.most < 0.002 && r.some > 60, JSON.stringify(r)); assert.ok(r.prints > 3 && r.on === r.n && r.off < 0.5, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('two machines agree to the last bit, however finely and however often each of them draws, and nothing is left after a restart', async () => {
  const code = `${LAND} g.sky({ time: 'noon', weather: 'snow' }); const v = g.state.v = g.veil('burnt', { grows: 1.2, stops: ['path'] }); v.spread([5, 5], { r: 4 }); const w = g.state.w = g.veil('snow'); ${ME} w.clear([-20, -10], { r: 6 }); g.state.x = g.veil('dry', { grows: 2, lasts: 3 }); g.state.x.spread([-8, 20], { r: 3 }); g.after(3, () => { v.clear([12, 5], { r: 5 }); v.grows = -0.5 }); g.state.a.goTo([20, 20])`
  const run = async (quality, often) => {
    const s = await play(code, { ...BLIND, tool: { quality } }); const r = await s.eval(async (g, often) => {
      for (let i = 0; i < 420; i++) { await __geco.tick(1); if (i % often === 0) __geco.draw(1 / 60) } const { v, w, x } = g.state, sum = (c) => { let h = 0; for (const t of c.tiles) if (t) { const b = new Uint32Array(t.a.buffer); for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) } for (const x of new Uint32Array(c.even.buffer)) h = Math.imul(h ^ x, 16777619); return h }
      const now = [sum(v._cells), sum(w._cells), v.share(), w.share(), sum(x._cells), x.share(), g.prints.last, g.prints.of(g.state.a).map((p) => [p.place.x, p.left])]; g.go('play', {}, 0); do await __geco.tick(1); while (g.time > 0.1) return { now, after: [g._veils.length, g.state.v.at(5, 5), g.prints.last, g.prints.near([10, 10], 60).length] }
    }, often); assert.deepEqual(await s.errors(true), []); await s.close(); return r
  }
  const a = await run('high', 3), b = await run('low', 50); assert.ok(a.now[2] > 0.002 && a.now[3] > 0.5 && a.now[5] > 0.02 && a.now[6] > 5, JSON.stringify(a.now.slice(0, 7))); assert.deepEqual(b.now, a.now); assert.deepEqual(a.after, [3, 0, 0, 0])
})

test('a front that grows runs as fast as it was told, stops where it must not grow, draws back, heals by itself; the edge of a stroke is where it was asked for, and share, surface and light know of it', async () => {
  const s = await play(`${LAND} g.state.w = g.land; const v = g.state.v = g.veil('corrupt', { grows: 2, stops: ['path'] }); g.land.path([[-50, 20], [50, 20]], { width: 6 }); v.spread([0, 0], { r: 3, seconds: 0 }); g.state.n = g.veil('night'); g.state.h = g.veil('dry', { lasts: 4 }); g.sky({ time: 'noon', weather: 'clear' })`, BLIND)
  const r = await s.eval(async (g) => {
    const { v, n, h } = g.state, far = (dx, dz) => { let d = 0; while (d < 60 && v.at(dx * d, dz * d) > 0.5) d += 0.25; return d }; const was = far(1, 0); await __geco.run(6); const now = [far(1, 0), far(-1, 0), far(0, -1)], at = g.surfaceAt(2, 0); await __geco.run(8); const over = v.at(0, 27), before = v.at(0, 14); v.grows = -3; await __geco.run(4); const back = far(1, 0)
    const lit = g.lit([30, -30]); n.spread([30, -30], { r: 10, seconds: 0 }); const dark = g.lit([30, -30]); h.spread([-30, -30], { r: 6, seconds: 0 }); const share = h.share([-30, -30], 6), full = h.at(-30, -30); await __geco.run(5); return { was, now, at, over, before, back, lit, dark, share, full, healed: h.share([-30, -30], 6) }
  })
  for (const d of r.now) assert.ok(d - r.was > 9.5 && d - r.was < 15, JSON.stringify(r)); assert.equal(r.at, 'mud'); assert.ok(r.before > 0.9 && r.over < 0.05, JSON.stringify(r)); assert.ok(r.back < 20, JSON.stringify(r)); assert.ok(r.lit > 0.8 && r.dark < 0.2 && r.share > 0.8 && r.full === 1 && r.healed < 0.01, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('what somebody holds clear stays so when all of the land is filled, and whoever waits for an edge goes on when the region is taken away', async () => {
  const s = await play(`${LAND} g.state.box = g.box({ pos: [10, 0.5, 10] }); g.state.v = g.veil('snow')`, BLIND)
  const r = await s.eval(async (g) => { const { v, box } = g.state, at = (d) => +v.at(10 + d, 10).toFixed(2); v.clear(box, { r: 4, seconds: 0 }); v.fill(); await __geco.run(0.5); const held = [at(0), at(9)]; box.pos.x = -10; box._snap(); await __geco.run(0.5); const moved = [at(-20), at(0)]; let went = 0; void v.spread([10, 10], { r: 4, seconds: 60 }).then(() => { went = 1 }); await __geco.run(0.2); v.clear({ seconds: 2 }); await __geco.run(1); const half = at(9); await __geco.run(1.2); const none = at(9); v.remove(1); await __geco.run(2); return { held, moved, went, half: half > 0.3 && half < 0.7, none, left: g._veils.length } })
  assert.deepEqual(r, { held: [0, 1], moved: [0, 0], went: 1, half: true, none: 0, left: 0 }); await s.close()
})

test('a fire that grows and lasts passes over the land as a ring: it comes back behind it, does not burn again at once, and in the end all of it is out', async () => {
  const s = await play(`${LAND} const v = g.state.v = g.veil('burnt', { grows: 3, lasts: 5 }); v.spread([0, 0], { r: 3, seconds: 0 })`, BLIND)
  const r = await s.eval(async (g) => { const { v } = g.state, look = () => { let ring = 0, inside = 0; for (let a = 0; a < 6.2; a += 0.4) { let out = 0; for (let d = 0; d < 50; d += 0.5) if (v.at(Math.cos(a) * d, Math.sin(a) * d) > 0.9) out = d; ring += out / 16; inside = Math.max(inside, v.at(Math.cos(a) * 6, Math.sin(a) * 6)) } return [+ring.toFixed(1), +inside.toFixed(2)] }; await __geco.run(5); const early = look(); await __geco.run(8); const later = look(); await __geco.run(45); return { early, later, left: v.share(), grows: v._cells.growing } })
  assert.ok(r.early[0] > 10 && r.early[1] > 0.4, JSON.stringify(r)); assert.ok(r.later[0] > r.early[0] + 15 && r.later[1] < 0.05, JSON.stringify(r)); assert.ok(r.left < 0.001 && !r.grows, JSON.stringify(r)); await s.close()
})

test('frost lays ice on a lake: whoever walks over it does not get wet, and falls in where it thaws; it goes up and down with the water, and away with it', async () => {
  const s = await play(`g.world({ biome: 'pinewood', size: 100, landmarks: false, trees: 0, details: 0, water: false, flat: [{ at: [0, 0], r: 40 }] }); g.state.w = g.water({ area: { at: [0, 14], r: 9 }, depth: 2.4 }); g.water({ area: { at: [26, -20], r: 7 }, depth: 2 }); g.veil('snow', { freezes: true }).spread([26, -20], { r: 12, seconds: 0 }); ${ME} const v = g.state.v = g.veil('frost'); v.spread([0, 14], { r: 16, seconds: 1 })`, BLIND)
  const r = await s.eval(async (g) => { const { a, v, w } = g.state, deep = g.water.depth(0, 14); await __geco.run(2); const now = g.water.depth(0, 14), on = g.surfaceAt(0, 14), under = [g._iced(26, -20) !== undefined, g.surfaceAt(26, -20)]; a.goTo([0, 14]); await __geco.run(4); const stood = [a.swimming, +a.pos.z.toFixed(1)]; v.clear([0, 14], { r: 6, seconds: 1 }); await __geco.run(2.5); const swims = a.swimming, again = g.water.depth(0, 14)
    v.spread([0, 14], { r: 16, seconds: 0 }); await __geco.run(1.5); const ice = () => { const y = g._iced(3, 14); return y === undefined ? 'none' : +(y - w.level).toFixed(2) }, iced = [ice()]; w.rise(w.level - 0.5, 0.5); await __geco.run(2); iced.push(ice(), +(g.physics.ray([3, w.level + 5, 14], [0, -1, 0])?.dist ?? 0).toFixed(1)); w.remove(); await __geco.run(2); iced.push(ice()); return { deep, now, on, under, stood, swims, again, iced } })
  assert.ok(r.deep > 1.5 && r.now === 0 && r.on === 'ice', JSON.stringify(r)); assert.deepEqual(r.under, [true, 'snow'], 'every region that freezes has ice of its own'); assert.ok(!r.stood[0] && Math.abs(r.stood[1] - 14) < 1, JSON.stringify(r)); assert.ok(r.swims && r.again > 1.5, JSON.stringify(r)); assert.deepEqual(r.iced, [0, 0, 5, 'none']); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a room fills up to its walls and not behind them; what grows finds the door, however thin the walls are, and from the lawn the way into a house', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 90, landmarks: false, trees: 0, details: 0, water: false, flat: [{ at: [0, 0], r: 34 }] }); const map = \`\n#########\n#...#...#\n#.A.#.B.#\n#...+...#\n#...#...#\n#########\n#.......#\n#...C...+\n#########\`, o = { style: 'office', legend: { A: 'mark', B: 'mark', C: 'mark' } }
    g.state.l = g.level(map, { ...o, at: [-14, 0] }); g.state.m = g.level(map, { ...o, at: [14, 0] }); const v = g.state.v = g.veil('corrupt'); v.spread(g.state.l.roomAt(g.state.l.find('A')[0]), { seconds: 0 })`, BLIND)
  const r = await s.eval(async (g) => {
    const { l, m, v } = g.state, [a] = l.find('A'), [b] = l.find('B'), R = l.roomAt(a), corner = v.at(R.min.x + 0.5, R.min.z + 0.5), now = [v.at(a), v.at(b)]; let leak = 0; for (let z = R.min.z; z < R.max.z; z += 0.5) leak = Math.max(leak, v.at(l.roomAt(b).min.x + 0.5, z)); v.grows = 2; await __geco.run(12); const rooms = [v.at(b), v.at(l.find('C')[0])]
    v.clear(); v.spread([m.entrance.x + 3, m.entrance.z], { r: 2, seconds: 0 }); await __geco.run(16); return { corner, now, leak, rooms, house: [v.at(m.find('C')[0]), v.at(m.find('A')[0]), v.at(m.origin.x, m.origin.z - m.size.d / 2)] }
  })
  assert.ok(r.corner > 0.9 && r.now[0] === 1 && r.now[1] === 0 && r.leak < 0.1, JSON.stringify(r)); assert.ok(r.rooms[0] > 0.9 && r.rooms[1] === 0, JSON.stringify(r)); assert.ok(r.house[0] > 0.9 && r.house[1] === 0 && r.house[2] > 0.8, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a cellar has its own regions: what lies on the land keeps out of it, what is spread in it keeps to it, and no snow lies under a roof', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, details: 0, water: false, flat: [{ at: [0, 0], r: 30 }] }); const inn = g.state.inn = g.level('########\\n#......#\\n#.H....#\\n#......+\\n########', { style: 'tavern', at: [0, 6], legend: { H: 'hatch' } }), low = g.state.low = g.level('##########\\n#...#....#\\n#.L.+..T.#\\n#...#....#\\n##########', { style: 'winecellar', under: inn, legend: { L: 'ladder', T: 'mark' } }); ${ME}
    const v = g.state.v = { snow: g.veil('snow'), corrupt: g.veil('corrupt'), dry: g.veil('dry', { grows: 1.5 }) }; v.snow.fill(); v.corrupt.fill(); v.dry.spread(low.roomAt(low.find('T')[0]), { seconds: 0 })`, { ...BLIND, config: 'controls: { interact: true }' })
  const r = await s.eval(async (g) => {
    const { inn, low, a, v } = g.state, [T] = low.find('T'), [L] = low.find('L'), put = async (p) => { a.pos.copy(p); a._snap(); await __geco.run(0.2); return [v.snow, v.corrupt, v.dry].map((x) => Math.round(x.at(a))).join('') + ' ' + g._lies(a.pos.x, a.pos.z, a.pos.y) }, share = v.dry.share()
    const yard = await put({ x: T.x, y: g.terrainHeight(T.x, -8) + 0.1, z: -8 }), swept = (v.snow.clear(a.pos, { r: 3, seconds: 0 }), v.snow.at(a)), room = await put(inn.find('H')[0].clone().add({ x: 3, y: 0.1, z: 0 })), below = await put(T.clone()), beside = v.dry.at(L); await __geco.run(8); const floor = v.dry._floor(T.x, T.z) - T.y; v.corrupt.spread(T, { r: 2 }); return { yard, swept, room, below, share, beside, later: v.dry.at(L), floor }
  })
  assert.deepEqual([r.yard, r.room, r.below], ['110 mud', '010 mud', '001 dirt'], JSON.stringify(r)); assert.ok(r.swept < 0.1 && r.share > 0.3 && r.share < 0.8 && r.beside < 0.1 && r.later > 0.9 && Math.abs(r.floor) < 0.2, JSON.stringify(r)); assert.match((await s.errors(true)).join('\n'), /this veil lies on the land, and that place in a cellar/); await s.close()
})

test('a zone with a name greets at the first visit only, tells the rules, and brings its own sky, which goes with it', async () => {
  const s = await play(`${LAND} g.sky({ time: 'noon', weather: 'clear' }); const a = g.state.a = g.character('toy_knight', { pos: [0, 0], control: true }); g.state.log = []; g.state.found = []; g.on('place', (who, now, was) => g.state.log.push([now ?? '', was ?? ''])); g.on('found', (p) => g.state.found.push(p.name)); g.zone({ pos: [0, 40], r: 14, name: 'Old mill', text: 'Nobody has ground here for years', sky: { weather: 'fog' }, seconds: 1, enter: () => { g.state.in = true } }); g.zone({ pos: [0, 44], r: 4, name: 'Cellar' })`, BLIND)
  const r = await s.eval(async (g) => { const { a } = g.state, go = async (z) => { a.pos.set(0, g.groundAt(0, z), z); await __geco.run(2) }; await go(0); const before = [g.place() ?? '', g.sky.now.weather]; await go(30); const mill = [g.place(a), g.sky.now.weather, g.state.in]; await go(44); const cellar = [g.place(), g.sky.now.weather]; await go(0); await go(30); await go(0); return { before, mill, cellar, after: [g.place() ?? '', g.sky.now.weather], log: g.state.log.length, found: g.state.found, map: g.map.places.map((p) => [p.name, p.found]), else: g.place([0, 44]) } })
  assert.deepEqual([r.before, r.mill, r.cellar, r.after], [['', 'clear'], ['Old mill', 'fog', true], ['Cellar', 'fog'], ['', 'clear']]); assert.deepEqual([r.log, r.found, r.map, r.else], [5, ['Old mill', 'Cellar'], [['Old mill', true], ['Cellar', true]], 'Cellar']); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('ground is laid in one word, level and firm, by whatever name somebody calls it; mistakes say how to go on', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 120, landmarks: false, water: false, flat: [{ at: [-30, 0], r: 8, ground: 'square' }] }); g.state.e = g.pave('plaza', { at: [0, 20], r: 9 }); g.state.d = g.pave('deck', { at: [30, 0], size: [8, 5], rot: 0.5 }); g.pave('earth', { at: [-30, 30], r: 7 }); g.state.try = (f) => { try { f(); return 'no error' } catch (e) { return e.message } }`, BLIND)
  const r = await s.eval((g) => { const { e, d, try: t } = g.state, flat = [[0, 20], [6, 22], [-5, 15]].map(([x, z]) => +(g.groundAt(x, z) - e.pos.y).toFixed(3)); return { flat, under: [g.surfaceAt(0, 20), g.surfaceAt(30, 0), g.surfaceAt(-30, 0), g.surfaceAt(-30, 30)], beside: +(g.groundAt(33.5, 3.4) - d.pos.y).toFixed(2), wrong: [t(() => g.pave('sqare')), t(() => g.land.path([[0, 0]])), t(() => g.veil('snoow')), t(() => g.veil('ash').clear([0, 0], { r: 0 })), t(() => g.zone({ name: '' })), t(() => g.zone({ sky: { time: 'night' } }))] } })
  assert.deepEqual(r.flat, [0, 0, 0]); assert.deepEqual(r.under, ['stone', 'wood', 'stone', 'path']); assert.ok(r.beside < -0.05, JSON.stringify(r)); for (const [i, word] of ['square', 'g.pave', 'snow', 'r: 12', 'The old mill', 'g.sky.set'].entries()) assert.ok(r.wrong[i].includes(word) && r.wrong[i].includes('Fix'), r.wrong[i]); await s.close()
})

test('on a card as strict as the rules allow nothing is refused, and all of it is there again on another card', async () => {
  const s = await play(`g.world({ biome: 'meadow', time: 'dusk', size: 140, landmarks: false }); g.water({ area: { at: [20, 14], r: 8 } }); g.pave('square', { at: [-14, 6], r: 6 }); g.pave('dancefloor', { at: [-14, 24], size: [6, 6] }); const h = g.state.h = g.character('toy_knight', { pos: [0, 0], control: true }); g.camera.follow(h, 'third'); g.state.v = g.veil('ash', { grows: 0.4 }); g.state.v.spread([0, 14], { r: 10, seconds: 0 }); g.prints.lay([[0, 8], [0, 20]], { who: h }); g.veil('frost').spread([20, 14], { r: 12 }); g.veil('night').spread([0, 40], { r: 12 })`, { ...BLIND, live: true, tool: { quality: 'high', mute: true } })
  const r = await s.eval(async (g) => {
    const R = g.render, next = () => new Promise(requestAnimationFrame), wait = async (n) => { for (let i = 0; i < n; i++) await next() }, { h, v } = g.state; await wait(60); const was = R.gpu.book.buffer, tiles = g.prints.stamps.tiles.length; __blind.lose(); while (!R.gone) await next(); while (R.gone) await next(); await wait(40)
    let sent = 0; const q = R.gpu.device.queue, real = q.writeBuffer; q.writeBuffer = function (b, ...a) { if (b === R.gpu.book.buffer) sent++; return real.call(this, b, ...a) }; v.spread([10, 0], { r: 3 }); await wait(20); q.writeBuffer = real; return { other: R.gpu.book.buffer !== was, tiles, sent, prints: g.prints.of(h).length, on: [R.gpu.turns.VEIL, R.gpu.turns.PRINTS] }
  })
  assert.ok(r.other && r.tiles > 3 && r.sent > 0 && r.prints > 2, JSON.stringify(r)); assert.deepEqual(r.on, [true, true]); assert.deepEqual(await s.errors(), []); await s.close()
})
