import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { ROOT } from '../tools/build.mjs'
import { play } from './harness.mjs'

const STYLES = ['dungeon', 'castle', 'crypt', 'cave', 'temple', 'sewer', 'mine', 'house', 'tavern', 'village', 'scifi', 'station', 'lab', 'spaceship', 'office', 'city', 'warehouse', 'school', 'hospital', 'blocks', 'platformer', 'toy'], OPEN = ['village', 'city', 'blocks', 'platformer']
const MAP = ['##=###=###', '#...#....#', '=...+....=', '#...#..o.#', '##+####+##', '#..~~....#', '#..~~....#', '#####+####', '=........=', '#........#', '##=####=##']
const TOWN = ['............', '.####......_', '.####..##=#_', '.####..#..#_', '.......+..=.', '.___...#..#.', '.___...####.', '............']
/** Imports engine files that need no browser. */
const pure = async () => { const out = path.join(ROOT, '.cache', 'tests', `level-pure-${process.pid}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); await build({ stdin: { contents: `export * from './engine/world/level/plans'; export * from './engine/world/level/map'; export * from './engine/world/level/lattice'; export { Rng } from './engine/core/math'; export { Vector3 } from 'three'`, resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' }); const m = await import(pathToFileURL(out).href); fs.rmSync(out); return m }

test('every style builds, furnishes and draws without a complaint', async () => {
  const s = await play(`g.sky(); (g as any).make = (style: any) => g.level(${JSON.stringify(OPEN)}.includes(style) ? ${JSON.stringify(TOWN)} : ${JSON.stringify(MAP)}, { style }); const all = ${JSON.stringify(STYLES)}; g.state.n = all.length`)
  for (const style of STYLES) {
    const r = await s.eval(async (g, style) => { const l = g.make(style); g.camera.look(l.at(2, 2).setY(1.7), l.at(7, 6).setY(1.5), 70); await __geco.run(0.2); __geco.draw(); const out = { lamps: l.lamps.length, doors: l.doors.length, rooms: l.rooms.length, themes: l.rooms.every((q) => q.theme), calls: g.render.gl.info.render.calls }; l.remove(); return out }, style)
    assert.deepEqual(await s.errors(true), [], style); assert.ok(r.themes, `${style}: every room is for something`); if (!OPEN.includes(style)) { assert.equal(r.doors, 4, style); assert.equal(r.rooms, 4, style); assert.ok(r.lamps >= 4, `${style} has ${r.lamps} lamps`) } assert.ok(r.calls < 130, `${style}: ${r.calls} draw calls`)
  }
  await s.close()
})
test('walls close without gaps at corners, tees, crossings and ends', async () => {
  const m = await pure(), maps = [MAP, ['.......', '..###..', '...#...', '...#.#.', '..##.#.', '.......'], ['#######', '#..#..#', '#..#..#', '#######', '#..#..#', '#######']]
  for (const [i, map] of maps.entries()) for (const thick of [0.3, 1.4, 2.9]) {
    const read = m.readMap([map], { cell: 3, rise: 4, at: new m.Vector3(), known: () => undefined, closed: true }), runs = new m.Lattice(read.storeys[0], 3, thick).runs(), key = (x, z) => `${x.toFixed(2)},${z.toFixed(2)}`, starts = new Map(), ends = new Map()
    for (const r of runs) { const a = key(r.x, r.z), b = key(r.x + r.dx * r.len, r.z + r.dz * r.len); starts.set(a, (starts.get(a) ?? 0) + 1); ends.set(b, (ends.get(b) ?? 0) + 1) } assert.ok(runs.length > 8); assert.deepEqual([...starts].sort(), [...ends].sort(), `map ${i}, walls ${thick} m: each face begins where another ends`)
  }
})
test('a kit gets the right piece in every cell', async () => {
  const s = await play(`(g as any).l = g.level(['#######', '#..#..#', '#..+..#', '#######', '#.....#', '#..#..#', '#######'], { style: 'toy' })`), at = (c, r) => s.eval((g, k) => g.l.pieces.get(k)?.name, `${c},${r},0`)
  assert.equal(await at(0, 0), 'toy_wall_corner'); assert.equal(await at(6, 6), 'toy_wall_corner'); assert.equal(await at(3, 0), 'toy_wall_tee'); assert.equal(await at(0, 3), 'toy_wall_tee'); assert.equal(await at(3, 2), 'toy_wall_doorway'); assert.equal(await at(3, 5), 'toy_wall_half_endcap'); assert.match(await at(1, 0), /^toy_wall/)
  const turns = await s.eval((g) => ['0,0', '6,0', '6,6', '0,6'].map((k) => g.l.pieces.get(k + ',0').turns)); assert.equal(new Set(turns).size, 4, `four corners, four turns: ${turns}`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('people walk through every door, both ways', async () => {
  for (const style of ['dungeon', 'crypt', 'house', 'tavern', 'scifi', 'spaceship', 'toy', 'cave']) {
    const s = await play(`(g as any).l = g.level(${JSON.stringify(MAP.map((r) => r.replace('o', '.')))}, { style: '${style}' }); (g as any).h = g.character('${style === 'toy' ? 'toy_knight' : 'knight_m'}', { pos: (g as any).l.at(1, 1) })`)
    const stuck = await s.eval(async (g) => { const out = [], { l, h } = g; for (const d of l.doors) for (const e of [1, -1]) { const k = l.cell * 0.5 + 0.9, a = d.local(0, 0, -e * k), b = d.local(0, 0, e * k); h.pos.copy(a); h.vel.set(0, 0, 0); h._snap(); h.update = () => h.move(h.dirTo(b)); let t = 0; while (t++ < 40 && h.dist(b) > 0.5) await __geco.run(0.1); if (h.dist(b) > 0.5 || Math.abs(h.pos.y) > 0.05) out.push(`${d.pos.toArray()} from ${e}: at ${h.pos.toArray().map((v) => v.toFixed(2))}`) } return out })
    assert.deepEqual(stuck, [], style); await s.close()
  }
})
test('stairs lead up and down, and railings keep people from falling', async () => {
  const lower = ['########', '#......#', '#......#', '#..^...#', '#..^...#', '#..^...#', '#..^...#', '#......#', '########'], upper = lower.map((r) => r.replace('^', '.'))
  for (const style of ['dungeon', 'house', 'scifi', 'cave']) {
    const s = await play(`(g as any).l = g.level(${JSON.stringify([lower, upper])}, { style: '${style}', dress: 0 }); (g as any).h = g.character('knight_m', { pos: (g as any).l.at(3, 7) })`)
    const r = await s.eval(async (g) => { const { l, h } = g, go = async (c, r, f, sec) => { const b = l.at(c, r, f); h.update = () => h.move(h.dirTo(b)); let t = 0; while (t++ < sec * 10 && h.dist(b) > 0.45) await __geco.run(0.1); return +(h.pos.y - b.y).toFixed(2) }; h.pos.copy(l.at(3, 7)); h._snap(); const up = await go(3, 1, 1, 14), side = (await go(5, 4, 1, 6), await go(1, 4, 1, 4), +(h.pos.y - l.at(1, 4, 1).y).toFixed(2)); h.pos.copy(l.at(3, 1, 1)); h._snap(); const down = await go(3, 7, 0, 14); return { up, side, down } })
    assert.ok(Math.abs(r.up) < 0.05, `${style}: up, off by ${r.up}`); assert.ok(Math.abs(r.side) < 0.05, `${style}: the railing holds, off by ${r.side}`); assert.ok(Math.abs(r.down) < 0.05, `${style}: down, off by ${r.down}`); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
test('dungeon plans: same seed same map, every key before its lock, every room can be reached', async () => {
  const m = await pure(), plan = (seed, o = {}) => m.dungeonPlan(new m.Rng(seed), { rooms: 11, min: 2, max: 5, cols: 46, rows: 46, loops: 0.4, secrets: 1, keys: 2, ...o })
  assert.deepEqual(plan('a'), plan('a')); assert.notDeepEqual(plan('a').rows, plan('b').rows); let looped = 0
  for (let i = 0; i < 80; i++) {
    const p = plan(`s${i}`), g = p.rows, open = new Set(), at = (x, y) => g[y - p.y0]?.[x - p.x0] ?? ' '; assert.ok(p.rooms.length >= 10, `seed ${i}: ${p.rooms.length} rooms`); assert.equal(p.rooms.filter((r) => r.kind === 'end').length, 1); assert.ok(g.length <= 46 && g[0].length <= 46)
    // Walks from the start, picks up keys, comes back for the doors they open.
    for (let round = 0; round < 4; round++) { const seen = new Set(['1,1']), q = [[1, 1]]; for (const [x, y] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + a},${y + b}`, c = at(x + a, y + b); if (seen.has(k) || c === '#' || c === ' ' || (p.locks[c] && !open.has(p.locks[c]))) continue; seen.add(k); q.push([x + a, y + b]) } const had = open.size; for (const r of p.rooms) if (r.key && seen.has(`${r.x},${r.y}`)) open.add(r.key); if (round === 3) for (const r of p.rooms) assert.ok(seen.has(`${r.x},${r.y}`), `seed ${i}: room ${r.id} (${r.kind}) cannot be reached`); if (!round && Object.keys(p.locks).length) assert.ok(!seen.has(`${p.rooms.find((r) => r.kind === 'end').x},${p.rooms.find((r) => r.kind === 'end').y}`), `seed ${i}: the end lies behind a lock`); void had }
    if (g.join('').split('+').length - 1 + Object.keys(p.locks).length > p.rooms.filter((r) => r.kind !== 'secret').length - 1) looped++
  } assert.ok(looped > 20, 'some have loops')
})
test('a dungeon plays: the lock holds, the key opens it, secrets give way', async () => {
  const s = await play(`const d = g.dungeon({ style: 'dungeon', rooms: 7, seed: 2, enemy: (at) => { g.state.foes = (g.state.foes ?? 0) + 1 }, treasure: () => { g.state.gold = (g.state.gold ?? 0) + 1 }, exit: (at) => { g.state.exit = at.toArray() } }); (g as any).d = d; (g as any).h = g.character('knight_m', { pos: d.start, control: true, camera: false })`)
  const r = await s.eval(async (g) => { const { d, h } = g, lock = d.doors.find((x) => x.locked), secret = d.doors.find((x) => x.is('secret')), near = (door, k) => { h.pos.copy(door.local(0, 0, k)); h.vel.set(0, 0, 0); h._snap() }; near(lock, 1.2); await __geco.run(1); const shut = lock.t; h.pos.copy(d.keys[0].at); h._snap(); await __geco.run(0.3); const freed = !lock.locked; near(lock, 1.2); await __geco.run(1); const open = lock.t; near(secret, 1.05); await __geco.run(2.5); return { shut, freed, open, secret: secret.t, rooms: d.order.length, start: d.roomAt(d.start) === d.order[0], end: !!d.roomAt(d.end), ...g.state } })
  assert.equal(r.shut, 0); assert.ok(r.freed && r.open === 1, 'the key opens it'); assert.equal(r.secret, 1, 'the hidden door gives way'); assert.ok(r.start && r.end && r.rooms === 8, `${r.rooms} rooms with the secret one`); assert.ok(r.foes >= 5 && r.gold >= 1 && r.exit); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a level of 40 × 40 cells stays cheap', async () => {
  const s = await play(`const d = g.dungeon({ style: 'dungeon', rooms: 26, size: [40, 40], seed: 4 }); (g as any).d = d; g.camera.look(d.start.clone().setY(1.7), d.order[1].center.clone().setY(1.5), 74); console.log(JSON.stringify(d.ms), d.lamps.length)`, { tool: { quality: 'high' } }), look = () => s.eval(async (g) => { await __geco.run(0.3); __geco.draw(); const i = g.render.gl.info.render; return [i.calls, i.triangles] })
  const [calls, tris] = await look(); await s.eval((g) => g.camera.look([0, 90, 30], [0, 0, 0], 50)); const [above] = await look(); console.log(`    ${calls} draw calls and ${(tris / 1000).toFixed(0)}k triangles inside, ${above} from above; ${s.log.at(-1)}`)
  assert.ok(calls < 100, `${calls} draw calls inside`); assert.ok(above < 100, `${above} from above`); assert.ok(tris < 400000, `${tris} triangles`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('lava burns, pits give players back, lamps and doors obey', async () => {
  const s = await play(`const map = ['#######', '#..~~.#', '#..~~.#', '#.*...#', '###G###', '#.....#', '#######'], legend = { G: { door: 'gold' } }; (g as any).a = g.level(map, { style: 'dungeon', liquid: 'lava', legend, dress: 0 }); (g as any).b = g.level(map, { style: 'cave', liquid: 'pit', legend, at: [60, 0, 0], dress: 0 }); (g as any).h = g.character('knight_m', { pos: (g as any).a.at(1, 1), control: true, camera: false, hp: 100 }); (g as any).h.steers = false`)
  const r = await s.eval(async (g) => { const { a, b, h } = g, put = (p) => { h.pos.copy(p); h.vel.set(0, 0, 0); h._snap() }, out = {}; put(a.at(3, 1)); await __geco.run(1); out.burnt = h.hp; h.hp = 100; put(b.at(1, 3)); await __geco.run(0.5); put(b.at(3, 1)); await __geco.run(2.5); out.fell = [h.hp, h.pos.y, b.under(h.pos)?.kind]; out.lamps = a.lamps.some((l) => Math.hypot(l.pos.x - a.at(2, 3).x, l.pos.z - a.at(2, 3).z) < 0.1); const d = a.doors[0]; out.locked = [d.locked, d.open(h), d.t]; a.open('gold'); await __geco.run(1); out.open = d.t; g.camera.look(b.at(1, 3).setY(1.6), b.at(4, 5), 70); __geco.draw(); b.remove(); await __geco.run(0.2); __geco.draw(); return out })
  assert.ok(r.burnt < 100 && r.burnt > 0, `lava leaves ${r.burnt}`); assert.ok(r.fell[0] < 100 && Math.abs(r.fell[1]) < 0.1 && r.fell[2] === 'floor', `the pit: ${r.fell}`); assert.ok(r.lamps, '* is a lamp'); assert.deepEqual(r.locked, [true, false, 0]); assert.equal(r.open, 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('mistakes get answers that say what to do', async () => {
  const say = async (body, re) => { const s = await play(body), e = (await s.errors())[0] ?? ''; await s.close(); assert.match(e, re) }
  await say(`g.level(['####', '#.X#', '####'], { style: 'dungeon' })`, /row 1, column 2 of the map has "X"[\s\S]*Fix: Say what stands there: legend/); await say(`g.level(['####', '#..#', '####'], { style: 'dungoen' as any })`, /dungoen[\s\S]*Fix: .*dungeon/)
  await say(`g.level([['####', '#^.#', '####'], ['####', '####', '####']], { style: 'dungeon' })`, /stairs at column 1, row 1[\s\S]*where there is no floor/); await say(`g.level(['####', '#..#', '####'], { style: 'dungeon', wal: 'stone' } as any)`, /unknown option "wal"[\s\S]*"wall"/); await say(`g.hazard('spike' as any, { at: [0, 0] })`, /spike[\s\S]*spikes/)
})
test('a course carries, throws and hurts', async () => {
  const s = await play(`g.sky(); const h = g.character('knight_m', { pos: [0, 2, 0], control: true, camera: false, hp: 100 }); (g as any).h = h; h.steers = false; (g as any).lift = g.platform({ move: [[0, 1.5, 0], [8, 3.5, 0]], seconds: 2, wait: 0.2, size: [3, 3] }); g.spring({ at: [20, 0, 0], height: 5 }); g.plane({ size: [200, 0, 200], mat: 'olive' }); g.hazard('spikes', { at: [30, 0, 0], off: 0 }); (g as any).weak = g.platform({ at: [40, 3, 0], falls: 0.3 }); g.bridge([50, 2, 0], [50, 2, 12], { style: 'rope' }); g.stairs({ from: [60, 0, 0], to: [60, 3, 5] }); g.fence([[70, -5], [70, 5]], 'rails'); (g as any).a = g.arena({ at: [100, 0], r: 9, style: 'dungeon', cover: 4 })`)
  const r = await s.eval(async (g) => {
    const { h, lift, weak, a } = g, put = (x, y, z) => { h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap(); h.update = undefined }, walk = async (x, z, sec) => { h.update = () => h.move(h.dirTo([x, 0, z])); await __geco.run(sec); h.update = undefined; h.move({ x: 0, z: 0 }) }, out = {}
    await __geco.run(2); out.carried = Math.hypot(h.pos.x - lift.pos.x, h.pos.z - lift.pos.z); out.rode = h.pos.x; put(20, 1.2, 0); let top = 0; for (let i = 0; i < 12; i++) { await __geco.run(0.1); top = Math.max(top, h.pos.y) } out.top = top; put(30, 0.3, 0); await __geco.run(0.3); out.hp = h.hp; put(40, 3.1, 0); await __geco.run(1.6); out.fell = h.pos.y; await __geco.run(2.6); out.back = weak.pos.y; h.hp = 100
    put(50, 2.2, 0.5); await walk(50, 11.5, 4); out.bridge = [h.pos.y, h.pos.z]; put(60, 0, -0.5); await walk(60, 4.9, 2.5); out.stairs = h.pos.y; put(72, 0, 0); await walk(66, 0, 2); out.fence = h.pos.x; out.inside = Array.from({ length: 30 }, () => a.random()).every((p) => a.inside(p)); return out
  })
  assert.ok(r.carried < 1.2 && r.rode > 3, `rode the lift to ${r.rode}, ${r.carried} from its middle`); assert.ok(r.top > 4 && r.top < 7, `thrown to ${r.top}`); assert.ok(r.hp < 100, 'spikes hurt'); assert.ok(r.fell < 0.5, 'the weak platform broke'); assert.ok(Math.abs(r.back - 3) < 0.01, 'and came back'); assert.ok(r.bridge[0] > 1.7 && r.bridge[1] > 10.5, `over the bridge to ${r.bridge}`); assert.ok(r.stairs > 2.9, `up the stairs to ${r.stairs}`); assert.ok(r.fence > 70.2, `the fence stops at ${r.fence}`); assert.ok(r.inside); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('cities, villages and houses stand where they should', async () => {
  const s = await play(`g.sky(); const c = g.city({ blocks: [2, 2], seed: 1, cars: 5 }); (g as any).c = c`), r = await s.eval(async (g) => { const { c } = g, off = []; const a = c.traffic.map((t) => t.pos.clone()); for (let i = 0; i < 12; i++) { await __geco.run(0.5); for (const t of c.traffic) { const q = c.under(t.pos); if (!q || q.kind !== 'floor') off.push(t.pos.toArray().map((v) => +v.toFixed(1))) } } return { off, moved: c.traffic.filter((t, i) => t.pos.distanceTo(a[i]) > 3).length, streets: c.streets.length, calls: (__geco.draw(), g.render.gl.info.render.calls) } })
  assert.deepEqual(r.off, [], 'cars stay on the road'); assert.ok(r.moved >= 3, `${r.moved} of 5 cars drove`); assert.equal(r.streets, 8); assert.deepEqual(await s.errors(true), []); await s.close()
  const v = await play(`g.sky(); g.plane({ size: [300, 0, 300], mat: 'olive' }); (g as any).v = g.village({ houses: 10, seed: 3 }); (g as any).l = g.building({ style: 'village', enterable: true, floors: 2, size: [13, 11], at: [80, 0], rot: Math.PI / 2 }); (g as any).h = g.character('knight_m', { pos: [0, 0] })`)
  const q = await v.eval(async (g) => { const { v, l } = g, near = []; v.houses.forEach((a, i) => v.houses.forEach((b, j) => { if (j > i && a.dist(b) < (Math.min(a.size[0], a.size[2]) + Math.min(b.size[0], b.size[2])) / 2) near.push([i, j]) })); return { n: v.houses.length, near, floors: l.size.floors, doors: l.doors.length, rooms: l.rooms.filter((r) => !r.outside).length } })
  assert.equal(q.n, 10); assert.deepEqual(q.near, [], 'no house stands in another'); assert.equal(q.floors, 2); assert.ok(q.doors >= 3 && q.rooms >= 4, JSON.stringify(q)); assert.deepEqual(await v.errors(true), []); await v.close()
})
