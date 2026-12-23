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

test('a circuit has a covered stretch, a landmark ahead of its big bends, and edges on every road', async () => {
  const s = await play(`g.state.t = g.track({ style: 'asphalt', seed: 3 })`, small), r = await s.eval((g) => { const T = g.state.t, tall = []; T.root.traverse((o) => { if (o.name.startsWith('landmark')) tall.push([o.name, o.position.x, o.position.z]) }); return { tunnels: T.tunnels, in: T.covered(T.tunnels[0].from + 10), out: T.covered(T.tunnels[0].from - 10), kinds: new Set(tall.map((x) => x[0])).size, clear: Math.min(...tall.map((x) => T.nearest({ x: x[1], y: 0, z: x[2] }).dist)) } })
  assert.equal(r.tunnels.length, 1); assert.ok(r.in && !r.out); assert.ok(r.kinds >= 3, `${r.kinds} kinds`); assert.ok(r.clear > 5, `landmarks stand ${r.clear} m from the road`); await clean(s)
})
