// Waves that things make: they run as real ones do, carry whatever floats, are the same on every machine, and nothing feeds on them.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const CALM = `g.sky({ time: 'noon', weather: 'clear' }); const sea = g.state.sea = g.water({ level: 0, kind: 'ocean', waves: 0.5 }); sea.waves = 0;`, BLIND = { blind: true }
/** In the page: how high the highest wave stands anywhere, and a number that changes with the last bit of any of them. */
const HELP = () => { window.waves = () => { let most = 0, sum = 0, n = 0; for (const t of __geco.g._wakes.waves.tiles) { const bits = new Uint32Array(t.e.buffer); for (let i = 0; i < bits.length; i++) { most = Math.max(most, Math.abs(t.e[i])); sum = Math.imul(sum ^ bits[i], 16777619) + i | 0 } n++ } return { most, sum, tiles: n } } }

test('a stone leaves rings: alike in all directions, long waves ahead of short ones, no higher than the blow, and at last calm water that costs nothing', async () => {
  const s = await play(`${CALM} g.water.press([0, 0], { r: 1.5, depth: 1.5 })`, BLIND); await s.eval(HELP)
  const r = await s.eval(async (g) => {
    const h = (x, z) => g.water.height(x, z), top = [0, 0, 0, 0, 0], out = []; let front = []
    for (let i = 0; i < 90; i++) { await __geco.run(1 / 30); const t = g.time; for (const d of [5, 10]) { const a = [h(d, 0), h(0, d), h(-d, 0), h(d * 0.7071, d * 0.7071), h(-d * 0.7071, d * 0.7071)]; if (Math.abs(a[0]) > 0.004 && !front[d]) front[d] = t; if (d === 5) a.forEach((y, i) => { top[i] = Math.max(top[i], y) }); out.push(Math.abs(a[0])) } }
    const most = waves().most; for (let i = 0; i < 12; i++) await __geco.run(2); return { uneven: Math.max(...top) / Math.min(...top), high: Math.max(...out), front: [front[5], front[10]], most, after: waves() }
  })
  assert.ok(r.high > 0.05 && r.high < 0.6, JSON.stringify(r)); assert.ok(r.uneven < 1.3, `the ring is ${r.uneven} times as high on one side`); assert.ok(r.front[0] < r.front[1] && r.front[1] < 3); assert.deepEqual([r.after.tiles, r.after.most], [0, 0]); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('the same waves on every machine: whatever is drawn, how finely, how often and from where', async () => {
  const code = `const w = g.world({ biome: 'beach', size: 120, landmarks: false, trees: 0 }); let s = 0; while (g.water.depth(0, s) < 0.7) s++; const b = g.vehicle('boat', { pos: [-20, 0, s + 10], rot: 1.3, control: true }); g.vehicle('boat', { pos: [-26, 0, s + 6], rot: 1.5 }).drive({ gas: 1, steer: 0.2 }); b.control(false); b.drive({ gas: 1, steer: -0.1 }); for (let i = 0; i < 5; i++) g.prop('barrel', { pos: [-6 + i * 2, 1, s + 5], body: 'dynamic' }); g.box({ pos: [8, 0, s + 6], size: [1, 4, 9] }); w.sea!.rise(w.sea!.level + 0.6, 5); g.after(2, () => g.explode([0, w.sea!.level, s + 9], { r: 3 }))`
  const run = async (tool, look) => { const s = await play(code, { ...BLIND, tool }); await s.eval(HELP); const r = await s.eval(async (g, look) => { for (let i = 0; i < 60; i++) { await __geco.run(0.1); if (look) { if (i % 7 === 3) g.camera.look([i, 30, -i], [0, 0, 20]); __geco.draw(1 / 60) } } return [waves().sum, ...g.entities.flatMap((e) => e.pos.toArray()), g.water.height(3, 20)] }, look); assert.deepEqual(await s.errors(), []); await s.close(); return r }
  const a = await run({ quality: 'high' }, false); assert.ok(a[0] !== 0); assert.deepEqual(await run({ quality: 'low' }, true), a); assert.deepEqual(await run({ quality: 'high' }, true), a)
})

test('a crate rides the wake of a boat and is carried off a little; a second boat leaps over it, and over calm water does not', async () => {
  const s = await play(`${CALM} g.state.a = g.vehicle('boat', { pos: [0, 0, -40] }); g.state.b = g.vehicle('boat', { pos: [-60, 0, -8], rot: Math.PI / 2 }); g.state.c = g.box({ pos: [5, 0.2, 0], size: 0.8, body: 'dynamic' }); g.state.b.drive({ gas: 1 })`, BLIND)
  const cross = (wake) => s.eval(async (g, wake) => {
    const { a, b, c } = g.state; if (!wake) { a.pos.x = 300; b.reset([-60, -8], Math.PI / 2) } else a.drive({ gas: 1 }); let air = 0, high = 0, low = 9, up = -9; const x = c.pos.x
    for (let i = 0; i < 480; i++) { await __geco.tick(1); if (Math.abs(b.pos.x) < 14) { if (!b.grounded) air++; high = Math.max(high, b.pos.y) } if (i > 60) { up = Math.max(up, c.pos.y); low = Math.min(low, c.pos.y) } } return { air, high, rode: up - low, off: c.pos.x - x }
  }, wake)
  const over = await cross(true); await s.run(12); const flat = await cross(false); assert.ok(over.air > 6 && over.high > flat.high + 0.1 && flat.air === 0, `${JSON.stringify(over)}, over calm water ${JSON.stringify(flat)}`); assert.ok(over.rode > 0.15 && over.off > 0.1, JSON.stringify(over)); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('nothing pumps itself up: what lies still calms the water, and a boat that races round a basin for a minute leaves no more than waves', async () => {
  const s = await play(`${CALM} g.state.b = g.vehicle('boat', { pos: [0, 0, 0] }); g.vehicle('boat', { style: 'speed', pos: [7, 0, 0] }); for (let i = 0; i < 6; i++) g.box({ pos: [i * 2 - 5, 0.6, 5], size: 0.5 + i * 0.2, body: 'dynamic' }); g.ball({ pos: [0, 1, 8], r: 0.5, body: 'dynamic' }); g.box({ pos: [-8, 0, 0], size: [2, 1, 3], body: 'none', tag: 'raft' }).float({ drift: 1 }); g.character('adventurer_f', { pos: [3, 0, 9] }); for (const [x, z, w, d] of [[-14, 0, 1, 29], [14, 0, 1, 29], [0, -14, 29, 1], [0, 14, 29, 1]]) g.box({ pos: [x, 0, z], size: [w, 5, d] })`, BLIND); await s.eval(HELP); await s.run(25)
  const still = await s.eval((g) => ({ ...waves(), speed: Math.max(...g.entities.map((e) => e.alive && e.body?.kind === 'dynamic' ? Math.hypot(e.vel.x, e.vel.z) : 0)) })); assert.ok(still.speed < 0.12, `something still drifts at ${still.speed} m/s`)
  const heights = () => s.eval((g) => { let a = 0; for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) a = Math.max(a, Math.abs(g.water.height(x, z))); return a }), calm = await heights(); assert.ok(calm < 0.06, `after 25 s the water still stands ${calm} m high somewhere`)
  await s.eval((g) => g.state.b.drive({ gas: 1, steer: 0.9 })); let most = 0; for (let i = 0; i < 30; i++) { await s.run(2); most = Math.max(most, await heights()) } const outside = await s.eval((g) => { let a = 0; for (let x = -40; x <= 40; x += 2) a = Math.max(a, Math.abs(g.water.height(x, 20))); return a }); assert.ok(most > 0.15 && most < 2.4, `${most} m`); assert.ok(outside < most * 0.12, `${outside} m outside the walls`)
  assert.ok(await s.eval((g) => g.entities.every((e) => Number.isFinite(e.pos.x + e.pos.y + e.pos.z) && Math.abs(e.pos.y) < 4))); await s.eval((g) => { g.state.b.drive({ gas: 0, steer: 0 }) }); await s.run(30); assert.ok(await heights() < 0.1); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a wall keeps waves out until its gate is gone; far from those who play there are none', async () => {
  const s = await play(`${CALM} g.box({ pos: [-20, 0, 4], size: [36, 4, 0.6] }); g.box({ pos: [20, 0, 4], size: [36, 4, 0.6] }); g.state.gate = g.box({ pos: [0, 0, 4], size: [4, 4, 0.6], body: 'kinematic' }); g.box({ pos: [0, 3, 0], size: [2, 1, 2] }); g.character('adventurer_f', { pos: [0, 3.6, 0], control: true })`, BLIND)
  const high = () => s.eval(async (g) => { let a = 0, b = 0; for (let i = 0; i < 100; i++) { if (i < 40) g.water.press([0, -3], { r: 2, depth: i % 20 < 10 ? 1.2 : -0.6 }); await __geco.tick(2); a = Math.max(a, Math.abs(g.water.height(0, 1))); b = Math.max(b, Math.abs(g.water.height(0, 7))) } return [a, b] })
  const [near, behind] = await high(); assert.ok(near > 0.12 && behind < near * 0.12, `${near} m before the wall, ${behind} m behind it`); await s.eval((g) => { g.tween(g.state.gate.pos, { y: -6 }, 1) }); await s.run(3); const [, open] = await high(); assert.ok(open > behind * 3 && open > 0.02, `${open} m through the open gate`)
  await s.eval(async (g) => { g.water.press([400, 0], { r: 3, depth: 2 }); await __geco.run(0.3) }); assert.equal(await s.eval((g) => g.water.height(400, 0)), 0); await s.close()
})

test('rise: a flood lifts what stands in the street, can be awaited, stopped and called back; a lock takes a boat up', async () => {
  const s = await play(`g.sky(); g.plane({ size: 60 }); g.state.crate = g.box({ pos: [2, 0.4, 3], size: 0.8, body: 'dynamic' }); g.state.sea = g.water({ level: -0.5 }); g.state.told = []; g.state.sea.rise(1.2, 4).then(() => g.state.told.push(g.time)); g.water({ level: 5, area: { at: [90, 0], size: [8, 20] }, dig: false }); const lock = g.state.lock = g.water.all[1]; g.state.boat = g.vehicle('boat', { pos: [90, 5, 0] })`, BLIND)
  await s.run(1); assert.ok(await s.eval((g) => g.state.crate.pos.y) < 0.42); await s.run(4); const up = await s.eval((g) => ({ told: g.state.told[0], y: g.state.crate.pos.y, level: g.state.sea.level, at: g.surfaceAt(0, 0) })); assert.ok(Math.abs(up.told - 4) < 0.1 && up.level === 1.2 && Math.abs(up.y - 1.2) < 0.35 && up.at === 'water', JSON.stringify(up))
  const back = await s.eval(async (g) => { const h = g.state.sea.rise(-1, 4); await __geco.run(2); h.cancel(); const mid = g.state.sea.level; await __geco.run(1); const kept = g.state.sea.level; g.state.sea.rise(-1, 1); g.state.lock.rise(7.5, 3); await __geco.run(5); return { mid, kept, dry: g.surfaceAt(0, 0), y: g.state.crate.pos.y, boat: g.state.boat.pos.y } })
  assert.ok(back.mid === back.kept && back.mid > -0.9 && back.mid < 1, JSON.stringify(back)); assert.ok(back.dry !== 'water' && Math.abs(back.y - 0.4) < 0.1 && Math.abs(back.boat - 7.5) < 0.2, JSON.stringify(back)); assert.match(await s.eval((g) => { try { g.state.sea.rise(NaN) } catch (e) { return e.message } }), /rise\(\) was given NaN[\s\S]*Fix: Give the height/); await s.close()
})

test('float: a buoy lies at its waterline, leans with the waves, is pushed off by a blow and comes back; without water it says so', async () => {
  const s = await play(`${CALM} const buoy = () => g.model((m) => { m.lathe([[0, -0.6], [0.7, 0], [0.5, 0.6], [0.12, 1.6]]) }); g.state.b = buoy().put({ pos: [3, 0, 0] }).float({ drift: 1.5 }); g.state.fixed = buoy().put({ pos: [-3, 0, 0] }).float({ sway: 0 }); g.state.box = g.box({ pos: [0, 0, 9], size: 1 }).float({ draught: 0.3 }); g.state.prop = g.prop('barrel', { pos: [0, 0, -9] }).float()`, BLIND); await s.run(2)
  const lies = await s.eval((g) => ['b', 'box', 'prop'].map((k) => g.state[k].pos.y)); assert.ok(Math.abs(lies[0]) < 0.03 && Math.abs(lies[1] - 0.2) < 0.03 && lies[2] < -0.1 && lies[2] > -0.6, lies.join())
  const r = await s.eval(async (g) => { const { b, fixed } = g.state; let lean = 0, stiff = 0, far = 0; g.water.press([0, 0], { r: 2, depth: 1.8, seconds: 0.3 }); for (let i = 0; i < 300; i++) { await __geco.tick(1); lean = Math.max(lean, 1 - new b.pos.constructor(0, 1, 0).applyQuaternion(b.quat).y); stiff = Math.max(stiff, 1 - new b.pos.constructor(0, 1, 0).applyQuaternion(fixed.quat).y); far = Math.max(far, b.pos.x - 3) } await __geco.run(25); return { lean, stiff, far, back: Math.hypot(b.pos.x - 3, b.pos.z) } })
  assert.ok(r.lean > 0.002 && r.stiff < 1e-6 && r.far > 0.05 && r.far < 2 && r.back < 0.15, JSON.stringify(r)); assert.match(await s.eval((g) => { g.state.sea.remove(); return g.after(0.1, () => {}) && 'gone' }), /gone/); await s.run(0.2); assert.match(await s.eval((g) => { try { g.state.box.float() } catch (e) { return e.message } }), /no water at \[0, 9\][\s\S]*Fix: Make the water first/); await s.close()
})

test('a shot that comes down in the water jumps up where it goes in, a blast lifts the sea, and one under water does neither', async () => {
  const s = await play(`${CALM} const all: any[] = g.state.all = [], fx = g.fx; g.fx = Object.assign((n: any, at: any, o: any) => { if (/plunge|spray/.test(n)) all.push([n, at.x ?? at[0], at.y ?? at[1], at.z ?? at[2]]); return fx(n, at, o) }, fx) as any; g.shoot({ pos: [0, 2, 0], dir: [0, -0.2, 1], speed: 40 }); g.shoot({ pos: [6, 2, 0], dir: [0, -0.5, 1], speed: 0 }); g.shoot({ pos: [12, -1, 0], dir: [0, -0.2, 1], speed: 40 })`, BLIND); await s.run(0.6)
  const all = await s.eval((g) => g.state.all.splice(0)); assert.equal(all.length, 2, JSON.stringify(all)); const [a, b] = [all.filter((x) => Math.abs(x[1]) < 1), all.filter((x) => Math.abs(x[1] - 6) < 1)]; assert.ok(a.length && b.length && Math.abs(a[0][3] - 10) < 0.5 && Math.abs(b[0][3] - 4) < 0.5 && [...a, ...b].every((x) => Math.abs(x[2]) < 0.2), JSON.stringify(all))
  const high = await s.eval(async (g) => { g.explode([0, 0, 30], { r: 4 }); let a = 0; for (let i = 0; i < 60; i++) { await __geco.tick(1); a = Math.max(a, Math.abs(g.water.height(0, 26))) } return a }); assert.ok(high > 0.15, `${high} m`); await s.close()
})
