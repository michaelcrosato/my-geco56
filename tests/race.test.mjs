// What a race promises: places, gaps and medals from the same numbers, rivals who race, one message at a time, a road that can be read.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildGame, ROOT } from '../tools/build.mjs'
import { compile, openPlay } from '../tools/session.mjs'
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
test('a race stays close for a beginner, for somebody who knows the game and for an expert, and good driving pays', async () => {
  // Whole races, driven with the buttons of a person. The numbers over ten seeds and more tracks stand in pack.ts and docs/racing.md.
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Close', controls: vehicleControls('kart', { item: true }), play(g, p) { if (p.level) g.state.r = g.race({ track: g.track({ style: 'asphalt', seed: 1, width: 14, ramps: 1, scenery: 0 }), difficulty: p.level, countdown: false, hud: false, lessons: false, done: () => {} }) } })`, small)
  const race = (level, skill) => s.eval(async (g, [level, skill]) => { await g._enter('play', { level, seed: 5 }); const r = g.state.r, me = r.of(), p = g.race.drive({ skill }); let far = 0; for (let i = 0; i < 200 * 60 && !me.done; i++) { await window.__geco.tick(1); far = Math.max(far, ...r.racers.filter((x) => x.rival).map((x) => Math.abs(r.gap(me, x)))) } return { ...p.report, rivals: r.racers.filter((x) => x.rival).length, far } }, [level, skill])
  const got = {}; for (const [level, skill] of [['normal', 0.4], ['normal', 0.75], ['hard', 1]]) { const r = got[`${level} ${skill}`] = await race(level, skill); assert.ok(r.done, `${level} ${skill} came home`); assert.ok(r.near > 0.75, `${level}, ${skill}: somebody within 30 m for ${r.near.toFixed(2)} of the race`); assert.ok(r.swaps > 5 && r.late > 0, `${level}, ${skill}: places changed ${r.swaps} times, ${r.late} in the last third`); assert.ok(r.spread < 160, `the field lies ${r.spread} m apart`); assert.equal(r.rivals, 2) }
  assert.ok(got['normal 0.4'].time > Math.max(got['normal 0.75'].time, got['hard 1'].time) + 8, JSON.stringify(got)); assert.ok(got['normal 0.4'].place > 2, 'a beginner does not win on normal'); await clean(s)
})
test('catchup none leaves everybody to themselves; a game names the rivals; drivers who are far ahead take it easy', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track(${toy}), laps: 3, countdown: false, items: false, racers: [{ name: 'Nemesis', rival: true, skill: 0.3 }, {}, {}, {}, {}, {}, {}, { player: true }] })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, me = r.of(), crew = r.racers.filter((x) => x.driver), look = async (how) => { r.o.catchup = how; const out = []; for (const by of [-1, 1]) { crew.forEach((x) => { x.progress = me.progress + by * 0.4 }); for (let i = 0; i < 600; i++) { const m = r.pack.marks[0]; m.flow = m.form = 0.9; for (const c of m.crew) c.worth = 1; r.pack.tick(1 / 60) } /* nobody really drives */ out.push(crew.map((x) => x._pace)) } return [Math.min(...out[0].map((x, i) => x - out[1][i])), Math.max(...crew.map((x) => x.driver.push))] }
    r.time = 40; const rivals = crew.filter((x) => x.rival).map((x) => x.name), wind = (by) => { crew.forEach((x) => { x.progress = me.progress + by * 0.4 }); for (let i = 0; i < 300; i++) r.pack.tick(1 / 60); return r.pack.wind(me) }, back = [wind(1), wind(-1)]; return { rivals, back, none: await look('none'), mild: await look('mild'), strong: await look('strong') }
  })
  assert.ok(r.rivals.includes('Nemesis') && r.rivals.length === 2, r.rivals.join()); assert.ok(r.none[0] < 0.08 && r.none[1] === 0, `without help only moods differ: ${r.none}`); assert.ok(r.mild[0] > 0.2 && r.mild[1] < 0, `mild: ${r.mild}`); assert.ok(r.strong[0] > r.mild[0], `strong: ${r.strong}`); assert.ok(r.back[0] > 0.02 && r.back[0] < 0.05 && r.back[1] < 0.002, `whoever is left behind by everybody gets a little wind at their back: ${r.back}`); await clean(s)
})

test('behind the title nobody plays: the field stays together and overtakes all the same', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Backdrop', controls: vehicleControls('kart', { item: true }), play(g) { g.session.r = g.race({ track: g.track(${toy}) }) } })`, { ...small, tool: { scene: 'title' } })
  const r = await s.eval(async (g) => { const r = g.session.r; let swaps = 0, was = '', far = 0; for (let i = 0; i < 50 * 60; i++) { await window.__geco.tick(1); const now = r.order.map((x) => x.index).join(); if (i > 600 && now !== was) swaps++; was = now; if (i > 600) far = Math.max(far, r.gap(r.order.at(-1), r.order[0])) } return { demo: g.demo, people: r.people, swaps, far, laps: r.order[0].progress } })
  assert.deepEqual([r.demo, r.people], [true, 0]); assert.ok(r.laps > 2, `${r.laps} laps`); assert.ok(r.swaps > 8, `${r.swaps} changes`); assert.ok(r.far < 220, `${r.far.toFixed(0)} m from the first to the last`); await clean(s)
})

test('shortcuts, pads and ramps open and shut by a rule of the game: with a barrier, on the map, and drivers count on it', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Ways', controls: vehicleControls('kart'), play(g, p) { const base = { style: 'castle', seed: 7, width: 14, scenery: 0, dodge: 0 } as const, S = g.session, open = () => !!S.open; g.state.r = g.race({ track: g.track(p.cut ? { ...base, shortcuts: [{ ...p.cut, open }], pads: [{ t: 0.12, open }], ramps: [{ t: 0.3, open }] } : { ...base, shortcuts: 1 }), racers: p.cut ? 6 : 1, laps: 2, countdown: false, items: false, catchup: 'none' }) } })`, small)
  const r = await s.eval(async (g) => {
    const { from, to } = g.state.r.track.cuts[0], out = {}, drive = async (open) => {
      g.session.open = open; await g._enter('play', { cut: { from, to }, seed: 3 }); const r = g.state.r, T = r.track, map = document.querySelector('.ui-rc-map [data-way^=cuts]'); let took = 0, seen = new Set(), boosts = 0; for (const x of r.racers) if (x.driver) { Object.defineProperty(x.driver, 'push', { get: () => 2, set() {} }); x.vehicle.on('pad', () => boosts++) }
      for (let i = 0; i < 48 * 60; i++) { await window.__geco.tick(1); for (const x of r.racers) { const on = x.vehicle.near.cut >= 0 && x.driver; if (on && !seen.has(x)) { took++; seen.add(x) } else if (!on) seen.delete(x) } } g._frame(1 / 60, 1)
      return { took, boosts, open: [T.cuts[0].open, T.pads[0].open, T.ramps[0].open], map: map.getAttribute('stroke') }
    }
    out.open = await drive(true); out.shut = await drive(false)
    // Whoever drives in all the same is stopped at the barrier.
    const r = g.state.r, T = r.track, v = r.of().vehicle, L = T.cuts[0].line, far = () => { let b = 0, bd = 1e9; for (let q = 0; q < L.n; q++) { const d = (L.x[q] - v.pos.x) ** 2 + (L.z[q] - v.pos.z) ** 2; if (d < bd) { bd = d; b = q } } return bd < 60 ? b / L.n : 0 }
    const into = async () => { const a = T.cutAt(0, 0.01); v.reset([a.pos.x, a.pos.y, a.pos.z], Math.atan2(a.dir.x, a.dir.z)); T.nearest(v.pos, -1, v.near); v._hint = v.near.i; v.vel.copy(a.dir).multiplyScalar(12); let most = 0; for (let i = 0; i < 200; i++) { const to = T.cutAt(0, Math.min(1, far() + 8 / L.length)).pos, e = v.yaw - Math.atan2(to.x - v.pos.x, to.z - v.pos.z); g.input.set({ hold: ['gas'], move: [Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2.5)), 0] }); await window.__geco.tick(1); most = Math.max(most, far()) } return most }
    out.stopped = await into(); g.session.open = true; await window.__geco.tick(60); out.through = await into(); return out
  })
  assert.ok(r.open.took >= 5, `${r.open.took} drivers took the open one`); assert.equal(r.shut.took, 0); assert.ok(r.open.boosts > 0); assert.equal(r.shut.boosts, 0, 'a pad that is off boosts nobody'); assert.deepEqual([r.open.open, r.shut.open], [[true, true, true], [false, false, false]]); assert.notEqual(r.open.map, r.shut.map)
  assert.ok(r.stopped < 0.3 && r.through > 0.5, `${r.stopped} and ${r.through} of the way`); await clean(s)
})

test('dangers are announced, hit whoever stays, are gone afterwards, and drivers steer round them', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ style: 'asphalt', seed: 1, width: 14, scenery: 0, dodge: 0, boxes: 0, pads: 0 }), countdown: false, items: false, catchup: 'none' })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, T = (n) => window.__geco.tick(n), me = r.of(), v = me.vehicle, out = { hits: 0, names: [] }, seen = r.items.hazards; await T(400); g.on('strike', (x, by, name) => { if (x === me) out.hits++; out.names.push(name) }); v.safe = 0
    const h = r.hazard({ t: v.near.t, side: v.near.side, warn: 1, seconds: 1, name: 'rock' }); await T(55); out.before = [out.hits, seen.length]; await T(20); out.after = out.hits; await T(80); out.gone = [h.gone, seen.length, g.entities.filter((e) => e.is('hazard')).length]
    // Nothing for whoever is above it; its own effect instead of a spin.
    v.safe = 0; let own = 0; r.hazard({ t: v.near.t, side: v.near.side, warn: 0.2, seconds: 0.3, hit: () => own++ }); await T(40); out.own = own; v.safe = 0; const was = out.hits; r.hazard({ t: v.near.t, side: v.near.side, warn: 0.2, seconds: 0.3 }); await T(8); v.pos.y += 9; await T(24); out.above = out.hits - was
    const again = r.hazard({ t: 0.5, every: 2, warn: 0.4, seconds: 0.4 }); let times = 0, on = false; for (let i = 0; i < 480; i++) { await T(1); if (again.live && !on) times++; on = again.live } again.remove(); out.times = times; const a = r.hazard({ ahead: r.order[0] }); out.ahead = ((a.t - r.order[0].vehicle.near.t + 1) % 1) * r.track.length
    const crab = r.hazard({ t: 0.4, model: 'crab', path: 'across', r: 1.6 }), sides = []; for (let i = 0; i < 8; i++) { await T(60); sides.push(crab.side) } out.walks = [Math.min(...sides), Math.max(...sides), crab.e.actor]; crab.remove(); a.remove()
    // Two laps past five things that stand there: hardly anybody hits one.
    out.names.length = 0; for (const t of [0.15, 0.35, 0.55, 0.75, 0.9]) r.hazard({ t, side: t > 0.5 ? 2 : -2, from: 'there', r: 1.6, name: 'post' }); await T(75 * 60); out.posts = out.names.filter((n) => n === 'post').length; out.laps = r.racers.filter((x) => x.driver).reduce((n, x) => n + x.progress, 0); return out
  })
  assert.deepEqual(r.before, [0, 1]); assert.equal(r.after, 1); assert.deepEqual(r.gone, [true, 0, 0]); assert.equal(r.own, 1); assert.equal(r.above, 0); assert.ok(r.times >= 3 && r.times <= 5, `${r.times} times`); assert.ok(r.ahead > 20 && r.ahead < 70, `${r.ahead} m ahead`)
  assert.ok(r.walks[0] < -2 && r.walks[1] > 2 && r.walks[2], `${r.walks}`); assert.ok(r.posts <= 8, `${r.posts} hits in ${r.laps.toFixed(1)} laps past five posts`); await clean(s)
})
test('something that sweeps along the road takes each once, spares whoever sent it and whoever jumps', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ style: 'asphalt', seed: 1, width: 14, scenery: 0, dodge: 0, boxes: 0 }), countdown: false, items: { only: ['boost'], add: { log: { label: 'Log', use: (race: any, me: any) => { race.sweep({ by: me, width: 14 }) } } } } })`, small)
  const r = await s.eval(async (g) => {
    const r = g.state.r, T = r.track, hit = [], [a, b, c, d] = r.racers, put = (x, s, y = 0) => { const p = T.along(s, 0), v = x.vehicle; v.reset([p.pos.x, p.pos.y, p.pos.z], Math.atan2(p.dir.x, p.dir.z)); v.safe = 0; v.held = true; v.pos.y = p.pos.y + y; T.nearest(v.pos, -1, v.near); v._hint = v.near.i; x._t = v.near.t; x.progress = v.near.t }; g.on('strike', (x, by, name) => hit.push([x.name, by?.name, name]))
    await window.__geco.tick(30); put(a, 100); put(b, 120); put(c, 135); put(d, 150); for (const x of r.racers.slice(4)) put(x, 400); r.items.give(a, 'log'); await window.__geco.tick(3); d.vehicle.jump(9); await window.__geco.tick(20); a.vehicle.held = false; const used = r.items.use(a); for (let i = 0; i < 160; i++) { d.vehicle.pos.y = T.along(150).pos.y + 4; await window.__geco.tick(1) }
    const first = [...hit]; hit.length = 0; for (const x of [b, c]) x.vehicle.safe = 0; const w = r.sweep({ t: 160 / T.length, speed: -25, length: 60, side: 5, width: 3 }); await window.__geco.tick(200); return { first, used, names: [a.name, b.name, c.name, d.name], second: hit.length, gone: w.gone, left: g.entities.filter((e) => e.is('hazard')).length }
  })
  assert.ok(r.used); assert.deepEqual(r.first, [[r.names[1], r.names[0], 'sweep'], [r.names[2], r.names[0], 'sweep']]); assert.equal(r.second, 0, 'a narrow one at the edge passes them'); assert.ok(r.gone); assert.equal(r.left, 0); await clean(s)
})

test('patches slow and slide, gaps are jumped at speed, and whoever falls in goes on behind them', async () => {
  const s = await play(`const T = g.state.t = g.track({ style: 'desert', seed: 5, width: 14, scenery: 0, dodge: 0, gaps: 1, zones: [{ t: 0.03, kind: 'mud', width: 14, length: 30 }, { t: 0.62, kind: 'oil', side: 3 }] }); g.state.r = g.race({ track: T, laps: 2, countdown: false, items: false, catchup: 'none' })`, { ...small, imports: 'vehicleControls', config: `controls: vehicleControls('kart')` })
  const r = await s.eval(async (g) => {
    const r = g.state.r, T = r.track, q = T.gaps[0], out = { rescues: 0, jumps: 0 }, me = r.of(), v = me.vehicle; g.on('rescue', (x) => { if (x !== me) out.rescues++ }); const over = new Set(); out.mud = T.surfaceAt({ ...v.near, t: 0.035, side: 0, dist: 0, cut: -1 }); out.oil = [T.surfaceAt({ ...v.near, t: 0.625, side: 3, dist: 0, cut: -1 }), T.surfaceAt({ ...v.near, t: 0.625, side: -4, dist: 0, cut: -1 })]
    for (let i = 0; i < 62 * 60; i++) { await window.__geco.tick(1); for (const x of r.racers) { if (T.gapAt(x.vehicle.near.t * T.length) && x !== me) { if (!over.has(x)) out.jumps++; over.add(x) } else over.delete(x) } }
    const mid = T.along(q.s + q.l / 2).pos; out.deep = mid.y - g.groundAt(mid.x, mid.z)
    const a = T.along(q.s - 14, 0); v.reset([a.pos.x, a.pos.y, a.pos.z], Math.atan2(a.dir.x, a.dir.z)); T.nearest(v.pos, -1, v.near); v._hint = v.near.i; me._t = v.near.t; me.progress = v.near.t; v.tune.speed = 9; let low = 0; for (let i = 0; i < 480; i++) { const to = T.along(v.near.t * T.length + 8, 0).pos, e = v.yaw - Math.atan2(to.x - v.pos.x, to.z - v.pos.z); g.input.set({ hold: ['gas'], move: [Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2.5)), 0] }); await window.__geco.tick(1); low = Math.min(low, v.pos.y - T.level(v.near)) }
    out.slow = { low, past: v.near.t * T.length - q.s - q.l, drift: Math.abs(me.progress - v.near.t) * T.length }; return out
  })
  assert.equal(r.mud, 'mud'); assert.deepEqual(r.oil, ['oil', 'packed']); assert.ok(r.deep > 4, `the ground lies ${r.deep.toFixed(1)} m below`); assert.ok(r.jumps >= 7, `${r.jumps} jumps`); assert.ok(r.rescues <= 1, `${r.rescues} drivers fell in`); assert.ok(r.slow.low < -2 && r.slow.past > 0, JSON.stringify(r.slow)); assert.ok(r.slow.drift < 2, 'progress follows'); await clean(s)
})

test('whoever has got behind a barrier is put back on the road, people and computer drivers', async () => {
  const s = await play(`g.state.r = g.race({ track: g.track({ style: 'asphalt', seed: 1, width: 14, scenery: 0, dodge: 0 }), countdown: false, items: false, racers: 2 })`, { ...small, imports: 'vehicleControls', config: `controls: vehicleControls('kart')` })
  const r = await s.eval(async (g) => {
    const r = g.state.r, T = r.track, out = []; await window.__geco.tick(30); g.input.set({ hold: ['gas'] }); let i = 0; while (!T.walls[1][i] || !T.walls[1][(i + 12) % T.line.n]) i++
    for (const x of r.racers) { const v = x.vehicle, a = T.along(i * T.line.step, T.line.half[i] + T.verge[i] + 1.4); v.reset([a.pos.x, a.pos.y + 0.3, a.pos.z], Math.atan2(a.dir.x, a.dir.z)); T.nearest(v.pos, -1, v.near); v._hint = v.near.i; x._t = v.near.t; x.progress = v.near.t; out.push([T.behind(v.near)]) }
    await window.__geco.tick(300); r.racers.forEach((x, k) => out[k].push(T.behind(x.vehicle.near), x.vehicle.near.dist < 3)); return out
  })
  assert.deepEqual(r, [[true, false, true], [true, false, true]]); await clean(s)
})

test('a script drives with the buttons of a person, in a race and on any track, and tells how it went; g.bot does it for good', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `drive-${process.pid}`); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.ts'), `import { game, vehicleControls } from 'geco'
    const track = { style: 'toy', seed: 5, scenery: 0, generate: { length: 420, turns: 5 } } as const
    game({ title: 'Drive', controls: vehicleControls('kart', { item: true }), players: { max: 2 }, scenes: {
      play(g) { g.state.r = g.race({ track: g.track(track), laps: 2, racers: 5 }) },
      free(g) { const t = g.track(track), a = t.grid(0); g.state.v = g.vehicle('kart', { control: true, pos: a.pos, rot: a.yaw }) },
      two(g) { const t = g.track(track); g.state.v = g.vehicle('kart', { control: g.players[1], pos: t.grid(0).pos, rot: t.grid(0).yaw }); g.bot(g.players[1], 'racer', { skill: 1 }) } } })`)
  const s = await openPlay(await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'drive' }), { tool: { scene: 'play', quality: 'low' } }), run = async (src) => s.pilot(await compile(src, 'script')); try {
    const r = await run(`const a = await t.drive({ skill: 0.9, seconds: 14 }), at = g.race.now.of().progress; await t.wait(1); const b = await t.drive({ skill: 0.9 }); t.log(a.done, at > 0.2, b.done, b.of, b.place >= 1 && b.place <= 5, b.near > 0.5, b.time > a.time); t.equal(g.race.now.of().place, b.place)
      await t.start('free'); const from = t.hero.near.t; await t.drive({ skill: 0.6, until: () => t.hero.near.t > 0.3 && t.hero.near.t < 0.6 }); t.log(from > 0.9, t.hero.near.dist < 3)
      await t.start('two', { players: 2 }); await t.wait(9); t.log(g.state.v.speed > 12)
      await t.start('play'); const went = await t.explore({ seconds: 15 }); t.log(went.end, t.hero.speed > 8)`)
    assert.equal(r.error, undefined, JSON.stringify(r.error)); assert.deepEqual(r.lines, ['false true true 5 true true true', 'true true', 'true', 'time true'])
    assert.match((await run('await t.start("free"); await t.drive()')).error.message, /no g\.race[\s\S]*seconds: 20/); assert.match((await run('await t.drive({ speed: 3 })')).error.message, /no option "speed"/); assert.match((await run('await t.drive({ skill: 4, seconds: 1 })')).error.message, /From 0 to 1/)
  } finally { await s.close(); fs.rmSync(dir, { recursive: true, force: true }) }
})

test('racers of the game\'s own: a creature or a person at the wheel, factors of feel; a cup brings them back and one picture shows them on the podium after a split screen', async () => {
  const s = await play(`import { game, vehicleControls } from 'geco'
    game({ title: 'Own', controls: vehicleControls('kart'), players: { min: 2, max: 2, split: true }, play(g) {
      const cup = g.cup({ name: 'Tiny Cup', races: ['toy', 'toy'] }); g.state.cup = cup
      g.state.r = g.race({ track: g.track(${toy}), laps: 1, countdown: false, intro: false, items: false, cup, racers: cup.racers ?? [{ name: 'Pinch', driver: { kind: 'crab', color: '#e8452f' }, feel: { speed: 1.05, weight: 2 }, color: '#e8452f' }, { name: 'Ada', driver: 'ranger_f' }, { name: 'Bot', driver: 'robot' }, { player: true, driver: 'fox' }, { name: 'Two' }] })
    } })`, small)
  const r = await s.eval(async (g) => {
    const look = (r) => r.racers.map((x) => [x.name, x.vehicle.rider?.name ?? x.vehicle.look.driver, +(x.vehicle.tune.speed / 28).toFixed(2), +(x.vehicle.tune.weight / 260).toFixed(2)]).sort((a, b) => a[0] < b[0] ? -1 : 1), out = { views: [g.render.rigs.length] }, over = async () => { const r = g.state.r; for (const x of r.racers) { const p = r.track.at(0.99 - x.index * 0.01, (x.index % 3 - 1) * 2), v = x.vehicle; v.pos.copy(p.pos); v.yaw = Math.atan2(p.dir.x, p.dir.z); v.vel.copy(p.dir).multiplyScalar(18); v._snap(); r.track.nearest(v.pos, -1, v.near); v._hint = v.near.i; x._t = v.near.t; x.progress = v.near.t } g.players.forEach((p) => p.input.set({ hold: ['gas'] })); const was = g.state; for (let i = 0; i < 3600 && g.state === was; i++) { if (i === 700) g.players[0].input.set({ press: ['drift'] }); await window.__geco.tick(1) } await window.__geco.tick(5) }
    await window.__geco.tick(5); out.first = look(g.state.r); await over(); out.scene = g.sceneName; out.again = look(g.state.r); out.points = g.state.cup.standings.length; await over(); out.views.push(g.render.rigs.length); out.end = g.sceneName; for (let i = 0; i < 1500 && !g.over; i++) await window.__geco.tick(1)
    out.stand = g.entities.filter((e) => e.is('vehicle')).length; out.over = g.over; out.back = g.sceneName; return out
  })
  const pinch = r.first.find((x) => x[0] === 'Pinch'); assert.deepEqual(pinch, ['Pinch', 'crab', 1.05, 2]); assert.ok(r.first.some((x) => x[0] === 'Ada' && x[1] !== undefined && x[1] !== 'racer'), JSON.stringify(r.first)); assert.deepEqual(r.again, r.first, 'the same field comes back'); assert.equal(r.points, 5)
  assert.deepEqual(r.views, [2, 1], 'the podium is one picture'); assert.equal(r.end, 'podium'); assert.equal(r.stand, 3); assert.ok(r.over); assert.equal(r.back, 'play', '"Again" starts the cup'); await clean(s)
})
test('a cup counts everybody for themselves, also two of one name; a way with an end is finished once; second of two hears what wins; no boxes, no cost; an ending of its own has the camera', async () => {
  const s = await play(`const S = g.state, quiet = { intro: false, countdown: false, hud: false, lessons: false } as const; S.log = []; g.on('finish', (r: any) => S.log.push(r.name)); const lose = g.lose; g.lose = ((o: any) => { S.said = o.text; return lose.call(g, o) }) as any
    if (g.sceneParams.end) { S.r = g.race({ ...quiet, track: g.track({ style: 'dirt', points: [[0, 0], [0, 30], [0, 60], [0, 90]], closed: false, width: 16 }), kind: 'racer', racers: 3, done: () => { S.done = true; g.camera.look([0, 60, 0], [0, 0, 1]) } }); return }
    const n = g.render.pipeline.needsCopy; S.cup = g.sceneParams.cup && g.cup({ races: ['a', 'b'] }); S.r = g.race({ ...quiet, track: g.track({ ...${toy}, boxes: [0.3, 0.6] }), racers: S.cup ? 16 : 2, laps: 1, cup: S.cup, items: false }); S.cost = [g.render.pipeline.needsCopy - n, S.r.items.boxes.length]`, small)
  await s.run(0.3); assert.deepEqual(await s.eval((g) => g.state.cost), [0, 0]); await s.eval((g) => { const { r } = g.state; r.racers.find((x) => !x.player).progress = 1; r.of().progress = 0.999 }); await s.run(0.1); await s.eval((g) => { g.state.r.of().progress = 1 }); assert.ok(await s.eval(async (g) => { for (let i = 0; i < 90 && !g.state.said; i++) await window.__geco.run(0.5); return g.state.said }) === 'Finish first to win.', await s.eval((g) => `${g.state.said} ${g.state.log}`))
  await s.eval((g) => { g.go('play', { cup: 1 }, 0) }); await s.run(0.5); const c = await s.eval(async (g) => { g.state.r.end(); await window.__geco.tick(3); const { cup, r } = g.state; return { n: cup.standings.length, back: cup.racers.length, names: new Set(r.racers.map((x) => x.name)).size, points: cup.standings.reduce((a, x) => a + x.points, 0) } }); assert.deepEqual(c, { n: 16, back: 16, names: 16, points: 58 })
  await s.eval((g) => { g.go('play', { end: 1 }, 0) }); await s.run(0.4); await s.eval((g) => { for (const { vehicle: v } of g.state.r.racers) v.vel.copy(v.forward).multiplyScalar(60) }); await s.run(4); const l = await s.eval((g) => g.state.log); assert.ok(l.length === 3 && new Set(l).size === 3, l.join())
  const home = await s.eval(async (g) => { let n = 0; g.on('rescue', () => n++); await window.__geco.run(9); return [n, ...g.state.r.racers.map((x) => Math.round(x.vehicle.vel.length()))] }); assert.deepEqual(home, [0, 0, 0, 0], 'who has driven over the end of the road stands there, or in a place of their own')
  assert.equal(await s.eval(async (g) => { for (let i = 0; i < 60 && !g.state.done; i++) await window.__geco.run(0.5); for (let i = 0; i < 5; i++) { await window.__geco.tick(1); window.__geco.draw(1 / 60) } return Math.round(g.camera.three.position.y) }), 60, 'an ending of its own has the camera'); await clean(s)
})
test('a ceremony takes anybody: creatures, people, models; one picture; its own ending', async () => {
  const s = await play(`import { game } from 'geco'
    game({ title: 'End', controls: ['jump'], players: { min: 2, max: 2, split: true }, scenes: { finale(g) { g.plane({ size: [20, 0, 20] }) } }, play(g, p) { g.state.done = 0; if (p.go) g.ceremony({ name: 'Last Day', standings: [{ name: 'Ada', who: 'crab', points: 9, player: true }, { name: 'Bo', points: 7 }, { name: 'Cy', place: 2, points: 7 }, { name: 'Di', who: g.model((m) => { m.ball(0.5).at(0, 0.5) }) }], who: (one) => one.name === 'Bo' ? { kind: 'fox', hat: 'crown' } : undefined, trophy: false, around: (g) => { g.plane({ size: [90, 0, 90] }) }, done: () => { g.session.done = g.sceneName } }) } })`, small)
  const r = await s.eval(async (g) => { await g._enter('play', { go: true }); await window.__geco.tick(90); const out = { scene: g.sceneName, views: g.render.rigs.length }; await window.__geco.tick(500); const at = Object.fromEntries(g.entities.filter((e) => e.name).map((e) => [e.name, e.pos.toArray()])), sign = document.querySelector('.ui-rc-title b')?.textContent; await window.__geco.tick(260); return { ...out, at, sign, done: g.session.done } })
  assert.equal(r.scene, 'podium'); assert.equal(r.views, 1); assert.equal(r.done, 'play'); assert.equal(r.sign, 'You win!', 'nobody says "You wins!"'); assert.ok(r.at.Ada[1] > r.at.Bo[1] && r.at.Bo[1] > r.at.Cy[1], JSON.stringify(r.at)); assert.ok(Math.abs(r.at.Ada[0]) < 0.1 && r.at.Bo[0] > 1.5 && r.at.Cy[0] < -1.5); await clean(s)
  const bad = await play(`g.plane({ size: [9, 0, 9] })`, small), said = await bad.eval((g) => { const say = (f) => { try { f(); return 'no error' } catch (e) { return e.message } }; const track = g.track({ seed: 5, style: 'toy', scenery: 0, generate: { length: 340, turns: 5 } }); return [say(() => g.ceremony({ standings: [] })), say(() => g.race({ track, racers: [{ feel: { speeed: 2 } }] })), say(() => g.race({ track, racers: [{ driver: 'octopuss' }] })), say(() => g.race({ track }).hazard({})), say(() => g.race.now.sweep({ t: 0.2, speed: 0 }))] })
  assert.match(said[0], /who came where/); assert.match(said[1], /speed/); assert.match(said[2], /octopus/); assert.match(said[3], /race\.of\(\)/); assert.match(said[4], /towards everybody/); await bad.close()
})
test('scenery keeps off what the game has placed, and off the places it wants free', async () => {
  const s = await play(`const make = (o: any) => g.track({ style: 'city', seed: 9, width: 14, ...o }); g.state.t = make((g.sceneParams as any).free ? { free: [{ t: 0.3, side: 26, r: 22 }] } : {}); const a = g.state.t.at(0.62, -26).pos; if ((g.sceneParams as any).own) g.state.own = g.box({ size: [30, 8, 30], pos: [a.x, 4, a.z] })`, small)
  const r = await s.eval(async (g) => {
    const near = (T, p, r) => { let n = 0; T.root.updateMatrixWorld(true); T.root.traverse((o) => { if (!o.isInstancedMesh || o.name === 'road') return; const m = o.matrixWorld.clone(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); const e = m.elements, half = o.name === 'towers' ? Math.min(Math.hypot(e[0], e[2]), Math.hypot(e[8], e[10])) / 2 : 0; if (Math.hypot(e[12] - p.x, e[14] - p.z) - half < r) n++ } }); return n }
    const look = async (params) => { await g._enter('play', params); const T = g.state.t; return [near(T, T.at(0.3, 26).pos, 20), near(T, T.at(0.62, -26).pos, 14)] }; return { plain: await look({}), free: await look({ free: true }), own: await look({ own: true }) }
  })
  assert.ok(r.plain[0] > 0 && r.plain[1] > 0, `there is something without: ${r.plain}`); assert.equal(r.free[0], 0); assert.equal(r.own[1], 0); await clean(s)
})

test('one message at a time, the most important first, off the kart, in each half', async () => {
  for (const [people, page] of [[1, { width: 844, height: 390 }], [2, { width: 844, height: 390 }], [1, { width: 390, height: 844 }]]) {
    const s = await play(`import { game, vehicleControls } from 'geco'
      game({ title: 'Talk', controls: vehicleControls('kart', { item: true }), players: { min: ${people}, max: ${people}, split: true }, play(g) { g.state.r = g.race({ track: g.track(${toy}), countdown: false, items: false, lessons: false }) } })`, { page, sees: true })
    const seen = await s.eval(async (g) => {
      await window.__geco.run(1); const r = g.state.r, vis = () => [...document.querySelectorAll('.ui-toast,.ui-strip,.ui-hint,.ui-alarm,.ui-banner')].map((e) => ({ e, b: e.getBoundingClientRect() })).filter((x) => x.b.width > 4 && x.b.height > 4).map((x) => ({ text: x.e.textContent, l: x.b.left, r: x.b.right, t: x.b.top, b: x.b.bottom }))
      const parts = () => [...document.querySelectorAll('.ui-rc-place,.ui-rc-lap,.ui-rc-time,.ui-rc-map,.gauge')].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return { text: e.className + e.textContent, l: b.left, r: b.right, t: b.top, b: b.bottom } })
      for (const p of g.players) p.hud.html('gauge', '<b class="gauge">Gauge 60 %</b>', { at: 'top-left' }); g.hud.toast('A gate is open'); g.hud.hint('Watch the road'); g.hud.banner('High water!', 'Mind the lagoon'); for (const h of r.huds) h.call('Final lap!', 2, false, 4); await window.__geco.run(0.4); const first = vis(); await window.__geco.run(2.2); for (const a of document.getAnimations()) try { a.finish() } catch { /* one without an end */ } return { first, then: vis(), parts: parts(), huds: r.huds.length, w: innerWidth, h: innerHeight }
    })
    assert.equal(seen.huds, people); assert.deepEqual(seen.first.map((x) => x.text), Array(people).fill('Final lap!')); assert.equal(seen.then.length, people, JSON.stringify(seen.then)); assert.match(seen.then[0].text, /High water/)
    for (const x of seen.parts) for (const y of seen.then) assert.ok(x.l >= y.r - 1 || x.r <= y.l + 1 || x.t >= y.b - 1 || x.b <= y.t + 1, `${people}: ${JSON.stringify([x, y])}`)
    if (people === 2) { const [a, b] = seen.parts.filter((x) => /gauge/.test(x.text)); assert.ok(Math.abs(b.l - a.l - seen.w / 2) < 12, 'a gauge of the game stands at the same place in each half') }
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
