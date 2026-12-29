// The life of cities. First its sums alone, in Node, minutes of it in a second; then all of it in games.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { esbuild } from '../tools/bundle.mjs'
import { buildGame } from '../tools/build.mjs'
import { net } from '../tools/net.mjs'
import { play } from './harness.mjs'
import './part.mjs'

const ROOT = path.resolve(import.meta.dirname, '..'), { Net, Flow, Folk, Car, Person, Rng } = await import('data:text/javascript;base64,' + Buffer.from((await esbuild({ stdin: { contents: "export * from './net'; export * from './flow'; export * from './folk'; export { Rng } from '../../core/math'", resolveDir: path.join(ROOT, 'engine/kit/traffic'), loader: 'ts' }, bundle: true, format: 'esm', write: false, nodePaths: [path.join(ROOT, 'node_modules')], logLevel: 'error' })).outputFiles[0].contents).toString('base64'))
/** Streets on a grid, as a city has them: from kerb to kerb, a pavement, room to park. */
const grid = (xs, zs, o = {}) => { const s = { width: 12, walk: 3, park: 2.4, kerb: 0.14, ...o }; return [...xs.map((x) => ({ ...s, pts: [{ x, y: 0, z: zs[0] }, { x, y: 0, z: zs.at(-1) }] })), ...zs.map((z) => ({ ...s, pts: [{ x: xs[0], y: 0, z }, { x: xs.at(-1), y: 0, z }] }))] }
const TOWN = grid([0, 45, 90, 135], [0, 42, 88, 130]), CAR = { len: 4.8, wide: 1.94, base: 2.8, top: 14, pull: 2.6 }, BUS = { len: 10.7, wide: 2.5, base: 5.9, top: 10, pull: 1.2 }, DT = 1 / 60
function life(streets, { cars = 0, people = 0, seed = 'a', lights, left } = {}) {
  const net = new Net(streets, left ? -1 : 1, { limit: 11, lights }), rng = new Rng(seed), flow = new Flow(net, rng), folk = new Folk(net, rng), road = net.lanes.filter((l) => !l.turn && l.len > 9), ways = net.walks.filter((w) => !w.over)
  for (let t = 0; flow.cars.length < cars && t < 9000; t++) { const l = rng.pick(road), f = flow.cars.length % 17 === 5 && Flow.fits(BUS, l) ? BUS : CAR; if (Flow.fits(f, l)) flow.put(new Car(0, f, rng.range(0.85, 1.15)), l, rng.range(3, l.len - 3)) } assert.equal(flow.cars.length, cars, 'all cars find a place')
  for (let i = 0; i < people; i++) { const w = rng.pick(ways); folk.put(new Person(0, rng.range(1.1, 1.7), rng.range(0.7, 1.3)), w, rng.range(0, w.len), rng.chance(0.5) ? 1 : -1) } return { net, flow, folk, step: (threats = []) => { folk.astray((p, x, y, z, r, vx, vz) => flow.block(p, x, y, z, r, vx, vz)); flow.step(DT); folk.step(DT, threats, () => true) } }
}
/** Is a place inside a car, or do two cars touch? */
const inside = (c, x, z, more = 0) => { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return Math.abs(dx * s + dz * k) < c.half + more && Math.abs(dx * k - dz * s) < c.frame.wide / 2 + more }
const touch = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) for (const u of [-1, -0.33, 0.33, 1]) for (const v of [-1, 1]) { const s = Math.sin(p.yaw), k = Math.cos(p.yaw), l = u * (p.half - 0.12), w = v * (p.frame.wide / 2 - 0.1); if (inside(q, p.x + s * l + k * w, p.z + k * l - s * w, -0.1)) return true } return false }

test('ten minutes at busy crossings, with lights and without, on the right and on the left: nothing locks up, nobody touches, nobody is run over', () => {
  for (const [name, o] of Object.entries({ lights: { cars: 55, people: 130 }, none: { cars: 55, people: 130, lights: false, seed: 'b' }, left: { cars: 30, people: 130, left: true, seed: 'c' }, wide: { streets: grid([0, 80, 160], [0, 80, 160], { width: 18 }), cars: 60, people: 90, seed: 'd' }, narrow: { streets: grid([0, 40, 80], [0, 40, 80], { width: 7, park: 0, walk: 2 }), cars: 16, people: 60, seed: 'e' } })) {
    const L = life(o.streets ?? TOWN, o), near = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 130; let hit = 0, run = 0, wait = 0, crossed = 0; const gone = new Map(L.flow.cars.map((c) => [c, 0]))
    for (let i = 0; i < 36000; i++) {
      L.step(); for (const c of L.flow.cars) if (c.wait > wait) wait = c.wait; if (i % 20) continue; const { cars } = L.flow; for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) if (near(cars[a], cars[b]) && touch(cars[a], cars[b])) hit++
      for (const p of L.folk.people) { if (p.walk.over && p.mood === 'walk') crossed++; if (p.walk.over) for (const c of cars) if (c.v > 0.5 && inside(c, p.x, p.z)) run++ } if (i === 28800) for (const c of cars) gone.set(c, c.gone)
    }
    // Buses may brush a queue on a wide road; nobody else touches anybody.
    assert.ok(hit <= (name === 'wide' ? 12 : 0), `${name}: ${hit} times two cars touched`); assert.equal(run, 0, `${name}: somebody was run over`); assert.ok(wait < (name === 'wide' ? 240 : 130), `${name}: somebody waited ${wait.toFixed(0)} s`); assert.ok(crossed > 500, `${name}: people cross (${crossed})`)
    for (const [c, m] of gone) assert.ok(c.gone - m > 40, `${name}: car ${c.id} drove ${(c.gone - m).toFixed(0)} m in the last two minutes, ${c.why}`)
  }
})
test('a queue dissolves when what stood there is gone, and where there is room cars drive round it', () => {
  const L = life(TOWN, { cars: 40, seed: 'q' }), lane = L.net.lanes.find((l) => !l.turn && l.edge.from.arms.length > 2 && l.edge.to.arms.length > 2), at = lane.path.at(lane.len * 0.85, {}), wall = {}, queue = () => L.flow.cars.filter((c) => c.lane === lane && c.v < 0.3).length
  for (const s of [10.4, 3.2]) L.flow.put(new Car(0, CAR), lane, s, 4)
  let most = 0; for (let i = 0; i < 60 * 90; i++) { for (const s of [-1.9, 1.9, 5.6]) L.flow.block(wall, at.x + at.dz * s, 0, at.z - at.dx * s, 1.2, 0, 0); L.step(); most = Math.max(most, queue()) } assert.ok(most >= 2, `only ${most} stood in front of it`); assert.ok(L.flow.news.some((n) => n.what === 'honk'), 'and said so')
  for (let i = 0; i < 60 * 40; i++) L.step(); assert.ok(L.flow.cars.every((c) => c.wait < 40), 'all are on their way again')
  const M = life(TOWN, { cars: 40, seed: 'r' }), l = M.net.lanes.find((x) => !x.turn && x.edge.from.arms.length > 2 && x.edge.to.arms.length > 2), p = l.path.at(l.len * 0.55, {}), yaw = Math.atan2(p.dx, p.dz), was = new Map(); let past = 0; for (const c of [...l.cars]) M.flow.drop(c)
  for (let i = 0; i < 60 * 300; i++) { M.flow.block(wall, p.x, 0, p.z, 1, 0, 0, 2.4, yaw); M.step(); for (const c of M.flow.cars) { if (c.lane === l) { if (was.get(c) < l.len * 0.55 && c.s >= l.len * 0.55) past++; was.set(c, c.s) } else was.delete(c); assert.ok(!inside(c, p.x, p.z, 0.6), 'nobody scrapes it') } } assert.ok(past >= 4, `${past} went round it`)
})
test('wrecks on lanes and in the middle of crossings hold up nobody for long: cars drive round them, and turn round where nobody gets through', () => {
  for (const [seed, o] of Object.entries({ u: {}, v: { lights: false }, w: { left: true } })) {
    const L = life(TOWN, { cars: 40, people: 90, seed, ...o }), { net, flow } = L, rng = new Rng(seed), wrecks = [], cross = net.nodes.filter((n) => n.arms.length > 3), put = (x, z, yaw) => wrecks.push({ x, z, yaw }), roads = net.lanes.filter((l) => !l.turn && l.edge.from.arms.length > 2 && l.edge.to.arms.length > 2)
    put(cross[0].x + 0.5, cross[0].z - 1, 0.8); put(cross[2].x - 2, cross[2].z + 1.5, 1.4) // one car slantwise in the middle of a crossing, one at its rim
    for (const [k, s, side, turn] of [[2, 0.5, 0, 0.2], [9, 0.6, -0.4, -0.3]]) { const l = roads[k], p = l.path.at(l.len * s, {}, side); put(p.x, p.z, Math.atan2(p.dx, p.dz) + turn) }
    const shut = roads.find((l) => wrecks.every((w) => Math.abs(l.path.near(w.x, w.z).side) > 5)), at = shut.path.at(shut.len * 0.5, {}, -1.8 * net.side), yaw = Math.atan2(at.dx, at.dz); put(at.x, at.z, yaw + Math.PI / 2); for (const l of [shut, shut.back]) l.kerb.push({ s: l.len * 0.5, side: 3 * net.side, half: 2.4, wide: 1, v: 0, who: 'parked' }) // and one across a street, between parked cars
    for (const c of [...flow.cars]) if (wrecks.some((w) => Math.hypot(w.x - c.x, w.z - c.z) < 10)) flow.drop(c)
    let over = 0, turned = 0, hit = 0, wait = 0; const near = new Set(), about = new Set(), busy = (c) => Math.hypot(c.x - cross[0].x, c.z - cross[0].z) < 6
    for (let i = 0; i < 60 * 420; i++) {
      for (const w of wrecks) flow.block(w, w.x, 0, w.z, 0.98, 0, 0, 2.45, w.yaw); L.step(); if (i % 10) continue; for (const c of flow.cars) { wait = Math.max(wait, c.wait); if (busy(c) && c.v > 1) { if (!near.has(c)) over++; near.add(c) } else near.delete(c); if (c.about) { if (!about.has(c)) turned++; about.add(c) } else about.delete(c); for (const w of wrecks) if (Math.hypot(w.x - c.x, w.z - c.z) < 7 && touch(c, { ...w, half: 2.45, frame: { wide: 1.96 } })) hit++; assert.ok(Math.abs(c.side) < 9, `car ${c.id} is ${c.side} m beside its lane`) }
    }
    assert.ok(wait < 180, `${seed}: somebody waited ${wait.toFixed(0)} s`); assert.ok(over > 20, `${seed}: ${over} cars got over the crossing with a wreck on it in seven minutes`); assert.ok(turned > 0, `${seed}: ${turned} turned round before a street where nobody gets through`); assert.equal(hit, 0, `${seed}: ${hit} times one touched a wreck`)
  }
})
test('people leap out of the way, those who are struck get up again, and whoever is frightened runs', () => {
  const L = life(TOWN, { people: 200, seed: 'p' }); for (let i = 0; i < 120; i++) L.step(); const on = (w) => L.folk.people.filter((p) => p.walk === w).length, w = L.net.walks.filter((x) => !x.over && x.len > 20 && Math.abs(x.path.at(0, {}).dx - x.path.at(x.len, {}).dx) < 0.01).sort((a, b) => on(b) - on(a))[0], q = w.path.at(0, {})
  const said = []; for (let s = -20; s < w.len + 6; s += 13 * DT) { w.path.at(s, q); L.step([{ who: 'me', x: q.x, y: q.y, z: q.z, vx: q.dx * 13, vz: q.dz * 13, speed: 13, long: 2.3, wide: 0.95 }]); said.push(...L.folk.news.splice(0).map((n) => n.what)) } assert.ok(said.filter((x) => x === 'leap').length >= 2, said.join()); assert.ok(said.filter((x) => x === 'struck').length * 3 <= said.filter((x) => x === 'leap').length, `most get away: ${said}`)
  for (let i = 0; i < 60 * 14; i++) { L.step(); said.push(...L.folk.news.splice(0).map((n) => n.what)) } assert.ok(said.includes('call'), 'and say what they think'); assert.ok(L.folk.people.every((p) => p.mood !== 'down' && p.mood !== 'dead'), 'all are on their feet')
  const p = L.folk.people.find((x) => x.calm && !x.walk.over), d = Math.hypot; L.folk.scare(p.x, p.z, 10); const x = p.x, z = p.z; for (let i = 0; i < 180; i++) L.step(); assert.ok(d(p.x - x, p.z - z) > 6, 'away from there')
})
test('cars, people and their moves come with streets, not with the word city', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `needs-${process.pid}`), entry = path.join(dir, 'main.ts'); fs.mkdirSync(dir, { recursive: true }); const got = async (code) => { fs.writeFileSync(entry, `import { game } from 'geco'\ngame({ title: 'Needs', play(g) { g.character('knight_m'); ${code} } })\n`); const k = [...(await buildGame({ dir, entry, name: 'needs' }, { quick: true })).why.keys()]; return ['model:casual_f_1', 'model:real_sedan'].map((x) => k.includes(x)).concat(k.some((x) => /^clip:.*insult/i.test(x))) }
  try { assert.deepEqual(await got(`g.track({ style: 'city' }); g.board({ biome: 'meadow' })`), [false, false, false]); for (const code of [`g.level(['###'], { style: 'city' })`, `g.city()`, `g.roads.add([[0, 0], [90, 0]], 9); g.traffic()`]) assert.deepEqual(await got(code), [true, true, true], code) } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
test('streets are found on any map, and roads of one’s own have traffic too', async () => {
  const s = await play(`g.sky(); const W = '#'.repeat(34), O = '#' + '.'.repeat(32) + '#', B = '#....########....########....####'.padEnd(34, '#'); g.state.l = g.level([W, O, O, O, O, B, B, B, B, B, O, O, O, O, W], { style: 'city', at: [0, 0] })`, { blind: true }); await s.run(3)
  const r = await s.eval((g) => { const l = g.state.l, T = g.roads.streets(); return { n: l.roads.length, wide: l.roads.every((x) => x.width === 6 && x.walk === 3), all: T.length } }); assert.equal(r.n, 5, JSON.stringify(r)); assert.ok(r.wide); assert.deepEqual(await s.errors(true), []); await s.close()
  const o = await play(`g.sky(); g.plane({ size: 300 }); g.roads.add([[-60, 0], [60, 0]], 9).add([[0, -60], [0, 60]], 9); g.state.T = g.traffic({ cars: 12, people: 20, walk: 2 }); g.character('casual_m_1', { pos: [8, 8], control: true })`, { blind: true }); await o.run(12); const q = await o.eval((g) => { const T = g.state.T; return { cars: T.cars.length, people: T.people.length, drove: T.cars.filter((c) => c.gone > 20).length } }); assert.deepEqual([q.cars, q.people], [12, 20]); assert.ok(q.drove > 8, JSON.stringify(q)); assert.deepEqual(await o.errors(true), []); await o.close()
})
test('on hills and in banked bends cars lie on the road, nose and tail', async () => {
  for (const [what, code] of Object.entries({ hills: `g.world({ biome: 'meadow', size: 400, seed: 4, paths: [[[-150, -40], [-60, -20], [0, 0], [70, 30], [150, 20]], [[0, 0], [10, 80], [-30, 150]]], width: 9 }); g.state.high = (x: number, _y: number, z: number) => g.land!.height(x, z)`, track: `const road = g.track({ style: 'asphalt', seed: 4, width: 12, pads: 0, boxes: 0 }); g.state.high = (x: number, y: number, z: number) => road.level(road.nearest({ x, y, z }))` })) {
    const s = await play(`g.sky(); ${code}; g.state.T = g.traffic({ cars: 24 }); g.character('casual_m_1', { pos: [8, 8], control: true })`, { blind: true }); await s.run(4)
    const r = await s.eval((g) => g.state.T.cars.map((c) => { const k = c.frame.base / 2, x = Math.sin(c.yaw) * k, z = Math.cos(c.yaw) * k, { high } = g.state, off = (m) => Math.abs(c.y - Math.sin(c.pitch) * k * m - high(c.x + x * m, c.y, c.z + z * m)); return { off: Math.max(off(1), off(-1)), pitch: Math.abs(c.pitch) } }))
    assert.ok(r.length > 20 && r.every((x) => x.off < 0.16), `${what}: ${Math.max(...r.map((x) => x.off)).toFixed(2)} m off the road`); assert.ok(r.some((x) => x.pitch > 0.02), `${what} goes up and down`); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
test('cars at the kerb stand on their wheels in the third city as in the first, whoever had their room on the card before them', async () => {
  const s = await play(`g.sky(); for (let i = 0; i < 12; i++) g.character('casual_m_1', { pos: [i - 6, 3] }); g.state.c = g.city({ blocks: [2, 2], seed: 3, level: { at: [0, 0, 60] } })`, { blind: true, live: true }); for (let i = 0; i < 3; i++) {
    const r = await s.eval(async (g, i) => { if (i) g.go('play', {}, 0); await __geco.run(0.5); __geco.draw(0); const F = g.state.c.traffic.fleet, all = [...F.shown].filter((o) => !o.car); return { all: all.length, tilted: all.filter((o) => { const C = F.stands[o.stand].stand.copies, at = (C.base + o.slot * C.each + 2) * 4; return g.render.gpu.bones.slice(at, at + 4).some((x) => x !== 0) }).length } }, i)
    assert.ok(r.all > 10, JSON.stringify(r)); assert.equal(r.tilted, 0, `city ${i + 1}: ${JSON.stringify(r)}`)
  } assert.deepEqual(await s.errors(true), []); await s.close()
})
const CITY = `const c = g.city({ blocks: [3, 3], seed: 3, take: true }), hero = g.character('casual_m_3', { control: true, pos: c.streets[4], hp: 100 }); Object.assign(g.state, { c, T: c.traffic, hero, said: [] }); for (const e of ['theft', 'crashed', 'struck', 'wanted', 'escaped', 'busted']) g.on(e, (a: any, b: any) => g.state.said.push([e, typeof b === 'number' ? b : 0]))`, CONTROLS = { blind: true, imports: 'vehicleControls', config: `controls: vehicleControls('car', { look: true, sprint: true, interact: true })` }
/** The nearest car that stands on its lane, with the hero beside its door. */
const BESIDE = async (g) => { const { T, hero } = g.state; let a; for (let i = 0; i < 80 && !a; i++) { for (const [c, x] of T.near.autos) if (x.car === c && c.v < 0.1 && c.frame.len < 6 && (!a || hero.dist(x) < hero.dist(a))) a = x; if (!a) await __geco.run(0.5) } hero.pos.set(a.pos.x + Math.cos(a.yaw) * 2.2, a.pos.y + 0.1, a.pos.z - Math.sin(a.yaw) * 2.2) }
test('a car is taken by its door, whoever sat in it lies on the road and gets up, and blows dent it', async () => {
  const s = await play(CITY, CONTROLS); await s.run(1); const near = await s.eval((g) => { const { T } = g.state, d = (e) => Math.min(...T.near.eyes.map((v) => Math.hypot(v.x - e.pos.x, v.z - e.pos.z))); return { autos: T.near.autos.size, all: T.cars.length + T.parked.length, far: Math.max(...[...T.near.autos.values()].map(d)), people: T.near.walkers.size, walk: T.people.length } })
  assert.ok(near.autos > 3 && near.autos < near.all && near.far < 60, JSON.stringify(near)); assert.ok(near.people < near.walk, 'only those who are near have bodies')
  await s.eval(BESIDE); await s.run(0.1); const was = await s.eval((g) => { const { T, hero } = g.state; g.player.input.set({ press: ['interact'] }); return T.cars.length } ); await s.run(1); const mid = await s.eval((g) => ({ down: g.state.T.people.filter((p) => p.mood === 'down').length, in: !!g.state.hero.parent })); await s.run(1.2)
  const r = await s.eval((g) => { const { T, hero, said } = g.state, v = hero.parent; g.player.input.set({}); return { v: !!v, rider: v?.rider === hero, robbed: T.people.filter((p) => p.data.robbed).length, said: said.map((x) => x[0]), body: v?.rig.motor?.name } }); assert.ok(mid.down >= 1 && !mid.in, JSON.stringify(mid)); assert.ok(r.v && r.rider, JSON.stringify(r)); assert.equal(r.robbed, 1); assert.ok(was > 20); assert.ok(r.said.includes('theft'))
  const d = await s.eval(async (g) => { const { T, hero } = g.state, v = hero.parent; let a; for (const x of T.near.autos.values()) if (x.is('parked') && (!a || v.dist(x) < v.dist(a))) a = x; v.pos.set(a.pos.x - Math.sin(a.yaw) * 9, a.pos.y + 0.05, a.pos.z - Math.cos(a.yaw) * 9); v.yaw = a.yaw; v.vel.set(Math.sin(a.yaw) * 14, 0, Math.cos(a.yaw) * 14); v._snap(); await __geco.run(1.2); return { damage: v.damage, loose: T.near.loose.length, said: g.state.said.map((x) => x[0]) } }); assert.ok(d.damage > 0.05, JSON.stringify(d)); assert.ok(d.loose >= 2 && d.said.includes('crashed'))
  await s.eval((g) => { g.state.hero.parent.vel.set(0, 0, 0); g.player.input.set({ press: ['interact'] }) }); await s.run(1.6); assert.equal(await s.eval((g) => !g.state.hero.parent && g.player.entity === g.state.hero), true, 'and out again by the door'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the police come when somebody tells them, seize whoever stays, and give up on whoever is gone', async () => {
  const s = await play(CITY + `; g.state.law = g.wanted()`, CONTROLS); await s.run(1); await s.eval((g) => g.state.law.crime(g.player, 'theft')); assert.equal(await s.eval((g) => g.state.law.level()), 0, 'nobody of them has seen it'); await s.run(6); assert.equal(await s.eval((g) => g.state.law.level()), 1, 'but somebody has told them')
  const t = await s.eval(async (g) => { const { law, said, hero } = g.state; for (let i = 0; i < 90 && !said.some((x) => x[0] === 'busted'); i++) await __geco.run(1); return { said: said.map((x) => x[0]), level: law.level(), t: g.time } }); assert.ok(t.said.includes('busted'), JSON.stringify(t)); assert.equal(t.level, 0)
  const r = await s.eval(async (g) => { const { law, said, hero, c } = g.state; said.length = 0; hero.pos.copy(c.parks[0] ?? c.streets[0]); law.crime(g.player, 2); law.suspects[0].heat = 2; law.suspects[0].last.copy(c.streets.at(-1)); hero.pos.set(c.streets[0].x, c.streets[0].y + 60, c.streets[0].z); hero.body.rb.setEnabled(false); hero._move = () => {}; for (let i = 0; i < 150 && law.level(); i++) await __geco.run(1); return { said: said.map((x) => x[0]), level: law.level() } }); assert.equal(r.level, 0); assert.ok(r.said.includes('escaped'), JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('on a phone a car that one can get out of goes only while a thumb is on the stick', async () => {
  const s = await play(`g.plane({ size: 300 }); const hero = g.character('casual_m_3', { control: true, pos: [0, 0] }), v = g.state.v = g.vehicle('car', { pos: [3, 0] }); v.enter(hero)`, { device: 'phone', imports: 'cityControls', config: 'controls: cityControls()' }), kmh = () => s.eval((g) => Math.round(g.state.v.kmh)), cdp = await s.ctx.newCDPSession(s.page), touch = (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l })
  await s.run(2); assert.equal(await kmh(), 0, 'nobody touches it'); const { width, height } = s.page.viewportSize(), at = { id: 1, x: width * 0.15, y: height * 0.7 }; await touch('touchStart', [at]); await touch('touchMove', [{ ...at, y: at.y - 30 }]); await s.run(2); const fast = await kmh(); assert.ok(fast > 15, `${fast} km/h with a thumb on the stick`)
  await touch('touchEnd', []); await s.run(4); const slow = await kmh(); assert.ok(slow < fast * 0.7, `it rolls out: ${fast}, then ${slow}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('three machines, each as fast as it is, see the same city: somebody takes a car and drives like mad, somebody runs over the road, the computer drives, the police come', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `traffic-${process.pid}`), out = [], { log } = console; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'main.ts'), `import { game, cityControls } from 'geco'
game({ title: 'Net city', controls: cityControls(), players: { max: 3, bots: true, online: true }, play(g) {
  g.sky({ time: 20, weather: 'rain' }); const c = g.city({ blocks: [2, 2], cars: 18, people: 50, seed: 3, take: true }), T = c.traffic as any, law = g.wanted({ shoots: 2 }), [mad, runs, calm] = g.players
  const heroes = g.players.map((p) => g.character(p.index % 2 ? 'casual_f_3' : 'casual_m_3', { control: p, pos: [c.streets[p.index].x + p.index, c.streets[p.index].z], hp: 900 }))
  g.after(1, () => { const a = [...T.near.autos.values()].sort((x: any, y: any) => heroes[0].dist(x) - heroes[0].dist(y))[0]; heroes[0].pos.set(a.pos.x + Math.cos(a.yaw) * 2.2, a.pos.y + 0.1, a.pos.z - Math.sin(a.yaw) * 2.2); void T.near.take(a, heroes[0]) }); g.after(3, () => { law.crime(mad, 3) })
  mad.think = () => mad.input.set({ hold: ['gas'], move: [Math.sin(g.time * 1.3), 1] }); runs.think = () => runs.input.set({ dir: { x: Math.sin(g.time * 0.4), y: 0, z: Math.cos(g.time * 0.7) }, hold: ['sprint'] })
  g.vehicle('car', { body: 'real_van', breaks: true, pos: [c.streets[2].x, c.streets[2].z + 8] }).enter(heroes[2]); g.bot(calm, 'driver')
} })`)
  let good; console.log = (...a) => out.push(a.join(' ')); try { good = await net({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }, { seconds: 12, players: 3 }) } finally { console.log = log; fs.rmSync(dir, { recursive: true, force: true }) } assert.equal(good, true, out.join('\n'))
})
