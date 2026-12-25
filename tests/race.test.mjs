// What a race promises: places, gaps and medals from the same numbers, rivals who race, one message at a time, a road that can be read.
import assert from 'node:assert/strict'
import { test } from './part.mjs'
import { play } from './harness.mjs'

const small = { page: { width: 320, height: 180 } }, clean = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }
const toy = `{ seed: 5, style: 'toy', scenery: 0, generate: { length: 340, turns: 5 } }`

test('who cannot be told apart shares a place, and everything says so', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track(${toy}), laps: 1, racers: 5, countdown: false, items: false, done: (l: any) => { g.state.l = l } })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, told = []; g.on('finish', (x, at) => told.push([x.name, at])); const at = [0.9995, 0.9995, 0.9985, 0.99, 0.98]
    // Two on the line in the same step, one a little later, two far behind; the one with the lower number must not win by it.
    r.racers.forEach((x, i) => { const p = r.track.at(at[i], (i - 2) * 2); x.vehicle.pos.copy(p.pos); x.vehicle.yaw = Math.atan2(p.dir.x, p.dir.z); x.vehicle.vel.copy(p.dir).multiplyScalar(20); r.track.nearest(x.vehicle.pos, -1, x.vehicle.near); x.vehicle._hint = x.vehicle.near.i; x._t = x.vehicle.near.t; x.progress = x.vehicle.near.t })
    for (let i = 0; i < 1500 && !g.state.l; i++) await window.__geco.tick(1)
    return { told, table: g.state.l.map((x) => [x.name, x.place, x.time, x.points]), order: r.order.map((x) => x.name), rows: r.rows(r.racers[0]).map((x) => [x.place, x.time]) }
  })
  assert.deepEqual([...r.told].sort(), r.table.slice(0, r.told.length).map((x) => [x[0], x[1]]).sort(), 'what was told at the line is what the table says')
  assert.deepEqual(r.order, r.table.map((x) => x[0])); for (let i = 1; i < r.table.length; i++) { const [a, b] = [r.table[i - 1], r.table[i]]; assert.ok(b[2] >= a[2], 'sorted by time'); const even = b[2] - a[2] < 0.005; assert.equal(b[1] === a[1], even, `${a} ${b}`); assert.equal(b[3] === a[3], even, 'the same points for the same place'); if (!even) assert.notEqual(r.rows[i][1], '+0.00', 'a gap that counts is shown') }
  await clean(s)
})

test('one person\'s finish is shown once more and ends the race on the same step for whoever looks on from elsewhere', async () => {
  const ends = []; for (const here of [true, false]) {
    const s = await play(`g.state.r = g.race({ track: g.track(${toy}), laps: 1, racers: 3, countdown: false, items: false, done: () => { g.state.at = g.clock.tick } })`, small)
    ends.push(await s.eval(async (g, here) => {
      const r = g.state.r; await window.__geco.tick(60); g.players[0].local = here // as on the machine of somebody who came late
      r.racers.forEach((x, i) => { const p = r.track.at(0.995 - i * 0.02, i - 1); x.vehicle.pos.copy(p.pos); x.vehicle.yaw = Math.atan2(p.dir.x, p.dir.z); x.vehicle.vel.copy(p.dir).multiplyScalar(20); r.track.nearest(x.vehicle.pos, -1, x.vehicle.near); x.vehicle._hint = x.vehicle.near.i; x._t = x.vehicle.near.t; x.progress = x.vehicle.near.t })
      let shown = 0; for (let i = 0; i < 1800 && !g.state.at; i++) { await window.__geco.tick(1); if (g.replay.playing) shown++ } return [g.state.at, shown]
    }, here)); assert.deepEqual(await s.errors(), []); await s.close()
  } assert.ok(ends[0][0] > 0 && ends[0][1] > 100, `${ends}`); assert.deepEqual(ends[0], ends[1])
})
test('rivals race: help is mild, goes with one word, and the field takes the measure of the player once', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track(${toy}), laps: 3, countdown: false, items: false })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, me = r.of(), pace = () => r.racers.filter((x) => x.driver).map((x) => x._pace), look = async (how) => { r.o.catchup = how; const out = []; for (const by of [-1, 1]) { r.racers.forEach((x) => { if (x !== me) x.progress = me.progress + by * 0.4 }); for (let i = 0; i < 240; i++) r.pack.tick(1 / 60); out.push(pace()) } return Math.max(...out[0].map((x, i) => x - out[1][i])) }
    r.time = 40; return { spread: Math.max(...pace()) - Math.min(...pace()), none: await look('none'), mild: await look('mild'), strong: await look('strong') }
  })
  assert.ok(r.none < 0.08, `without help only moods differ: ${r.none}`); assert.ok(r.mild > 0.03 && r.mild < 0.17, `mild: ${r.mild}`); assert.ok(r.strong > 0.2, `strong: ${r.strong}`); await clean(s)
})

test('one message at a time, the most important first, off the kart, in each half', async () => {
  for (const [people, page] of [[1, { width: 844, height: 390 }], [2, { width: 844, height: 390 }], [1, { width: 390, height: 844 }]]) {
    const s = await play(`import { game, vehicleControls } from 'geco'
      game({ title: 'Talk', controls: vehicleControls('kart', { item: true }), players: { min: ${people}, max: ${people}, split: true }, play(g) { g.state.r = g.race({ track: g.track(${toy}), countdown: false, items: false, lessons: false }) } })`, { page, sees: true })
    const seen = await s.eval(async (g) => {
      await window.__geco.run(1); const r = g.state.r, vis = () => [...document.querySelectorAll('.ui-toast,.ui-strip,.h-hint,.ui-alarm,.ui-banner')].map((e) => ({ e, b: e.getBoundingClientRect() })).filter((x) => x.b.width > 4 && x.b.height > 4).map((x) => ({ text: x.e.textContent, l: x.b.left, r: x.b.right, t: x.b.top, b: x.b.bottom }))
      g.hud.toast('A gate is open'); g.hud.hint('Watch the road'); g.hud.banner('High water!', 'Mind the lagoon'); for (const h of r.huds) h.call('Final lap!', 2, false, 4); await window.__geco.run(0.4); const first = vis(); await window.__geco.run(2.2); return { first, then: vis(), huds: r.huds.length, w: innerWidth, h: innerHeight }
    })
    assert.equal(seen.huds, people); assert.deepEqual(seen.first.map((x) => x.text), Array(people).fill('Final lap!')); assert.equal(seen.then.length, people, JSON.stringify(seen.then)); assert.match(seen.then[0].text, /High water/)
    for (const x of [...seen.first, ...seen.then]) { assert.ok(x.b < seen.h * 0.52, `above the kart: ${JSON.stringify(x)}`); if (people === 2) assert.ok(x.r <= seen.w / 2 + 2 || x.l >= seen.w / 2 - 2, 'inside its half') } await clean(s)
  }
})

test('a circuit has a covered stretch, a solid landmark ahead of its big bends, and edges on every road', async () => {
  const s = await play(`g.state.t = g.track({ style: 'asphalt', seed: 3 })`, small), r = await s.eval((g) => { const T = g.state.t, tall = []; T.root.traverse((o) => { if (o.name.startsWith('landmark')) tall.push([o.name, o.position.x, o.position.z]) }), base = (x, z) => { let y = Infinity; for (let i = 0; i < 8; i++) y = Math.min(y, g.groundAt(x + Math.cos(i) * 12, z + Math.sin(i) * 12)); return y }; return { tunnels: T.tunnels, in: T.covered(T.tunnels[0].from + 10), out: T.covered(T.tunnels[0].from - 10), kinds: new Set(tall.map((x) => x[0])).size, clear: Math.min(...tall.map((x) => T.nearest({ x: x[1], y: 0, z: x[2] }).dist)), airy: tall.filter(([n, x, z], i) => !/balloon|planet/.test(n) && tall.findIndex((q) => q[0] === n) === i && !g.physics.ray([x + 14, base(x, z) + 5, z], { x: -1, y: 0, z: 0 }, { max: 14 })).map((x) => x[0]) } })
  assert.equal(r.tunnels.length, 1); assert.ok(r.in && !r.out); assert.ok(r.kinds >= 3, `${r.kinds} kinds`); assert.ok(r.clear > 5, `landmarks stand ${r.clear} m from the road`); assert.deepEqual(r.airy, []); await clean(s)
})

test('what stands beside a road is the same on every device, moves, and leaves the road free', async () => {
  const at = {}; for (const quality of ['low', 'high']) for (const style of ['asphalt', 'city', 'neon']) {
    const s = await play(`g.state.t = g.track({ style: '${style}', seed: 3, time: 'dusk' })`, { ...small, tool: { quality } })
    const r = await s.eval(async (g) => {
      const T = g.state.t, solid = []; g.physics.world.forEachCollider((c) => { if (c.shape.halfExtents || c.shape.halfHeight) { const p = c.translation(); solid.push([+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]) } })
      const life = []; T.root.traverse((o) => { if (o.name === 'track life') life.push(o) }); const where = () => life.map((o) => (o.isInstancedMesh ? Array.from(o.instanceMatrix.array) : o.position.toArray()).join()), was = where(); await window.__geco.run(1); const now = where()
      const inWay = solid.filter(([x, y, z]) => T.nearest({ x, y, z }).dist <= 0.3 && Math.abs(T.level(T.nearest({ x, y, z })) - y) < 3).length
      return { solid, crowds: T.crowds.length, life: life.length, moved: now.filter((x, i) => x !== was[i]).length, inWay }
    })
    assert.ok(r.life > 0 && r.moved === r.life, `${style}: ${r.moved} of ${r.life} things move`); assert.equal(r.inWay, 0, `${style}: nothing solid on the road`); if (style === 'asphalt') assert.ok(r.crowds > 6, `${r.crowds} crowds`)
    if (at[style]) assert.deepEqual(r.solid, at[style], `${style}: solid things stand at the same places on low and high`); else at[style] = r.solid; await clean(s)
  }
})

test('a stick pushed ahead drives, and whoever finds no pedal is told', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Pedal', controls: vehicleControls('kart'), play(g) { g.state.r = g.race({ track: g.track(${toy}), countdown: false, items: false }) } })`, small), r = await s.eval(async (g) => {
    const said = [], hint = g.hud.hint; g.hud.hint = (t, o) => { said.push(t); return hint.call(g.hud, t, o) }; const v = g.state.r.of().vehicle; await window.__geco.run(2.5); const still = v.speed
    const pad = { index: 0, connected: true, id: 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', mapping: 'standard', axes: [0, -1, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 1 }; navigator.getGamepads = () => [pad]; dispatchEvent(new Event('gamepadconnected')); await window.__geco.run(2.5); return { said, still, fast: v.speed, device: g.player.device }
  })
  assert.ok(r.said.some((x) => /\[gas\]/.test(x)), JSON.stringify(r.said)); assert.ok(r.still < 1 && r.fast > 6, JSON.stringify(r)); await clean(s)
})

test('on touch How to play says that a kart drives by itself, and how to drive one that does not', async () => {
  for (const auto of [`'touch'`, 'false']) {
    const s = await play(`import { game } from 'geco'
      game({ title: 'Thumb', controls: { gas: true, brake: true, look: false }, play(g) { g.plane({ size: [300, 0, 300] }); g.state.v = g.vehicle('kart', { control: true, auto: ${auto} }) } })`, { device: 'phone' })
    await s.run(2); const r = await s.eval((g) => [g.inputs.help()[0].how, g.state.v.speed > 3]); assert.match(r[0], auto === 'false' ? /^Hold the left side to drive/ : /^It drives by itself/); assert.equal(r[1], auto !== 'false', 'and so it is'); await clean(s)
  }
})

test('only the player\'s own drift is praised and ends the lesson, not one of the computer that drives on after the finish', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Lesson', controls: vehicleControls('kart'), play(g) { g.state.r = g.race({ track: g.track(${toy}), laps: 1, countdown: false, items: false }) } })`, small)
  const r = await s.eval(async (g) => {
    const said = [], hint = g.hud.hint; g.hud.hint = (t, o) => { said.push(t); return hint.call(g.hud, t, o) }; const r = g.state.r, me = r.of(), v = me.vehicle, T = r.track, praise = [], h = r.huds[0], call = h.call; h.call = (t, ...a) => { praise.push(t); return call.call(h, t, ...a) }
    const put = (t) => { const p = T.at(t); v.pos.copy(p.pos); v.yaw = Math.atan2(p.dir.x, p.dir.z); v.vel.copy(p.dir).multiplyScalar(12); T.nearest(v.pos, -1, v.near); v._hint = v.near.i; me._t = v.near.t; me.progress = v.near.t }, drifts = () => { v.emit('miniturbo', { level: 1 }); return [g.save.$drift ?? 0, praise.includes('Drift boost!')] }
    delete g.save.$drift; for (let t = 0.05; t < 0.95 && !said.some((x) => /drift/.test(x)); t += 0.03) { put(t); await window.__geco.run(0.2) }
    const back = v.near.t; put(0.998); for (let i = 0; i < 60 && !me.done; i++) await window.__geco.run(0.05); const after = [me.done, ...drifts()]; me.done = false; me.driver = undefined; put(back); return { said, after, own: drifts() }
  })
  assert.ok(r.said.some((x) => /\[drift\]/.test(x)), JSON.stringify(r.said)); assert.deepEqual(r.after, [true, 0, false]); assert.deepEqual(r.own, [1, true]); await clean(s)
})

test('hundreds of things along a track are a few draw calls, and nothing that is thrown, burns or shields gets its shader in the middle of a race', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ seed: 1 }), laps: 1, racers: 4, countdown: false })`, { ...small, tool: { quality: 'high' } }); await s.run(1.5)
  const r = await s.eval(async (g) => {
    const R = g.state.r, me = R.racers[0], v = me.vehicle; let meshes = 0, copies = 0; R.track.furniture.root.traverse((o) => { if (o.isMesh) meshes++; if (o.isBatchedMesh) copies += o.instanceCount }); g.render.gpu.late.clear()
    me.shield = 5; for (const k of ['shot', 'homing']) R.items.shoot(me, k); R.items.throwBomb(me); R.items.drop(me); v.boost(1.5); R.burst('charge', v, '#ffffff', 5); await window.__geco.run(0.3); return { meshes, copies, late: g.render.info.late, flames: v.rig.flames.filter((f) => f.visible).length }
  }); assert.ok(r.copies > 500 && r.meshes < 45, `${r.copies} things in ${r.meshes} meshes`); assert.ok(r.flames > 0, 'it burns'); assert.deepEqual(r.late, []); await clean(s)
})

test('a road that runs into the sea is wet as high as the waves reach', async () => {
  const s = await play(`const t = g.state.t = g.track({ seed: 3, style: 'beach', scenery: 0, pads: 0, boxes: 0, dodge: 0, tunnels: 0, ramps: 0 }), a = t.along(4, 3).pos, b = t.along(20).pos; g.camera.look([a.x, a.y + 1.9, a.z], [b.x, b.y + 0.2, b.z])`, { ...small, sees: true })
  // One spot of it: far above the water, and then just out of its reach but not out of its waves'.
  const look = (above) => s.eval(async (g, above) => {
    const at = g.state.t.along(9).pos; g.water.all[0].level = at.y - above; await window.__geco.run(0.3); const p = at.clone().project(g.render.rigs[0].three), { w, h, data } = await g.render.pixels(), x = Math.round((p.x + 1) / 2 * w), y = Math.round((1 - p.y) / 2 * h); let sum = 0
    for (let j = -4; j <= 4; j++) for (let i = -8; i <= 8; i++) for (let k = 0; k < 3; k++) sum += data[((y + j) * w + x + i) * 4 + k]; return sum / (9 * 17 * 3)
  }, above), dry = await look(3), wet = await look(0.12); assert.ok(dry > 60 && wet < dry * 0.85, `${dry} dry, ${wet} wet`); await clean(s)
})

test('a race on a weak phone draws what is near: rows of cones and stands on the other side of the circuit cost nothing', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ seed: 5, style: 'beach', scenery: 0.4 }), laps: 1, racers: 8, countdown: false })`, { device: 'phone' }); await s.run(2)
  const r = await s.eval((g) => {
    __geco.draw(); const i = g.render.info, out = { tris: i.triangles, wide: [] }
    g.state.r.track.furniture.root.traverse((o) => { if (!o.isInstancedMesh || o.name === 'rollers' || o.name === 'puddles') return; const t = o.geometry.index.count / 3 * o.count; if (!o.boundingSphere) o.computeBoundingSphere(); if (t > 4000 && (!o.frustumCulled || o.boundingSphere.radius > 130)) out.wide.push([o.name, o.count, t]) }); return out
  }); assert.deepEqual(r.wide, []); assert.ok(r.tris < 340e3, `${r.tris} triangles`); await clean(s)
})
