import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { ROOT } from '../tools/build.mjs'
import { play } from './harness.mjs'

const STYLES = ['dungeon', 'castle', 'metro', 'winecellar', 'crypt', 'cave', 'temple', 'sewer', 'mine', 'house', 'barn', 'tavern', 'village', 'scifi', 'station', 'lab', 'spaceship', 'office', 'city', 'warehouse', 'school', 'hospital', 'blocks', 'platformer', 'toy'], OPEN = ['village', 'city', 'blocks', 'platformer']
const MAP = ['##=###=###', '#...#....#', '=...+....=', '#...#..o.#', '##+####+##', '#..~~....#', '#..~~....#', '#####+####', '=........=', '#........#', '##=####=##']
const TOWN = ['............', '.####......_', '.####..##=#_', '.####..#..#_', '.......+..=.', '.___...#..#.', '.___...####.', '............']
/** Imports engine files that need no browser. */
const pure = async () => { const out = path.join(ROOT, '.cache', 'tests', `level-pure-${process.pid}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); await build({ stdin: { contents: `export * from './engine/world/level/plans'; export * from './engine/world/level/map'; export * from './engine/world/level/lattice'; export { Rng } from './engine/core/math'; export { Vector3 } from 'three'`, resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' }); const m = await import(pathToFileURL(out).href); fs.rmSync(out); return m }

test('every style builds, furnishes and draws without a complaint', async () => {
  const s = await play(`g.sky(); (g as any).make = (style: any) => g.level(${JSON.stringify(OPEN)}.includes(style) ? ${JSON.stringify(TOWN)} : ${JSON.stringify(MAP)}, { style }); const all = ${JSON.stringify(STYLES)}; g.state.n = all.length`)
  for (const style of STYLES) {
    const r = await s.eval(async (g, style) => { const l = g.make(style); g.camera.look(l.at(2, 2).setY(1.7), l.at(7, 6).setY(1.5), 70); await __geco.run(0.2); __geco.draw(); const out = { lamps: l.lamps.length, doors: l.doors.length, rooms: l.rooms.length, themes: l.rooms.every((q) => q.theme), calls: g.render.info.calls }; l.remove(); return out }, style)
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
  } assert.ok(looped > 20, 'some have loops'); assert.equal(plan('one', { rooms: 1 }).rooms.length, 1, 'a single room is a plan as well')
})
test('after a cut the first picture already shows all of the new place: its walls and furniture, and whoever is there', async () => {
  const room = ['######', '#....#', '#....#', '#....#', '######'], s = await play(`g.plane({ size: 1800, pos: [0, -0.1, 0] }); const l = g.state.l = g.level(${JSON.stringify(room.map((r) => r + ' '.repeat(24) + r))}, { style: 'dungeon' }); g.state.here = l.at(2, 2); g.state.there = l.at(32, 2)
    g.state.man = g.character('knight_m', { pos: l.at(33, 2) }); g.state.fox = g.creature('fox', { pos: [800, 0], physics: 'none' }); g.character('knight_m', { pos: l.at(1, 1), control: true })`, { config: "assets: ['knight_m']", tool: { quality: 'high' } })
  const r = await s.eval(async (g) => {
    const { l, here, there, man, fox } = g.state, rig = g.camera, seen = () => ({ level: l.stills.drawn.flatMap((d) => d.items.map((i) => +(d.mesh.visible && i.shown))).join(''), man: man.levels.some((m) => m?.visible) && man.pivot.visible, fox: !fox.unseen }), out = [], to = (p, back = 3) => { rig.director = (cam, aim) => { cam.position.set(p.x - back, p.y + 2.2, p.z); aim.copy(p).y += 1; return 60 }; rig.cut() }
    await __geco.run(0.5); for (const [p, back] of [[here, -3], [there], [here, -3], [fox.pos, 6]]) { to(p, back); __geco.draw(1e-4); const first = seen(); for (let i = 0; i < 8; i++) __geco.draw(1e-4); out.push([first, seen()]) } return out
  }); for (const [first, later] of r) assert.ok([...later.level].every((x, i) => x === '0' || first.level[i] === '1'), 'a wall or a thing comes later'); assert.deepEqual(r.map(([, b]) => [b.man, b.fox]), [[false, false], [true, false], [false, false], [false, true]]); assert.ok(r[1][0].man && r[3][0].fox); assert.notEqual(r[0][1].level, r[1][1].level); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a dungeon plays: the lock holds, the key opens it, secrets give way', async () => {
  const s = await play(`const d = g.dungeon({ style: 'dungeon', rooms: 7, seed: 2, enemy: (at) => { g.state.foes = (g.state.foes ?? 0) + 1 }, treasure: () => { g.state.gold = (g.state.gold ?? 0) + 1 }, exit: (at) => { g.state.exit = at.toArray() } }); (g as any).d = d; (g as any).h = g.character('knight_m', { pos: d.start, control: true, camera: false })`)
  const r = await s.eval(async (g) => { const { d, h } = g, lock = d.doors.find((x) => x.locked), secret = d.doors.find((x) => x.is('secret')), near = (door, k) => { h.pos.copy(door.local(0, 0, k)); h.vel.set(0, 0, 0); h._snap() }; near(lock, 1.2); await __geco.run(1); const shut = lock.t; h.pos.copy(d.keys[0].at); h._snap(); await __geco.run(0.3); const freed = !lock.locked; near(lock, 1.2); await __geco.run(1); const open = lock.t; near(secret, 1.05); await __geco.run(2.5); return { shut, freed, open, secret: secret.t, rooms: d.order.length, start: d.roomAt(d.start) === d.order[0], end: !!d.roomAt(d.end), ...g.state } })
  assert.equal(r.shut, 0); assert.ok(r.freed && r.open === 1, 'the key opens it'); assert.equal(r.secret, 1, 'the hidden door gives way'); assert.ok(r.start && r.end && r.rooms === 8, `${r.rooms} rooms with the secret one`); assert.ok(r.foes >= 5 && r.gold >= 1 && r.exit); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a level of 40 × 40 cells stays cheap', async () => {
  const s = await play(`const d = g.dungeon({ style: 'dungeon', rooms: 26, size: [40, 40], seed: 4 }); (g as any).d = d; g.camera.look(d.start.clone().setY(1.7), d.order[1].center.clone().setY(1.5), 74); console.log(JSON.stringify(d.ms), d.lamps.length)`, { tool: { quality: 'high' } }), look = () => s.eval(async (g) => { await __geco.run(0.3); __geco.draw(); const i = g.render.info; return [i.calls, i.triangles] })
  const [calls, tris] = await look(); await s.eval((g) => g.camera.look([0, 90, 30], [0, 0, 0], 50)); const [above] = await look(); console.log(`    ${calls} draw calls and ${(tris / 1000).toFixed(0)}k triangles inside, ${above} from above; ${s.log.at(-1)}`)
  assert.ok(calls < 100, `${calls} draw calls inside`); assert.ok(above < 100, `${above} from above`); assert.ok(tris < 400000, `${tris} triangles`); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('lava burns, pits give players back, lamps and doors obey', async () => {
  const s = await play(`const map = ['#######', '#..~~.#', '#..~~.#', '#.*...#', '###G###', '#.....#', '#######'], legend = { G: { door: 'gold' } }; (g as any).a = g.level(map, { style: 'dungeon', liquid: 'lava', legend, dress: 0 }); (g as any).b = g.level(map, { style: 'cave', liquid: 'pit', legend, at: [60, 0, 0], dress: 0 }); (g as any).h = g.character('knight_m', { pos: (g as any).a.at(1, 1), control: true, camera: false, hp: 100 }); (g as any).h.steers = false`)
  const r = await s.eval(async (g) => { const { a, b, h } = g, put = (p) => { h.pos.copy(p); h.vel.set(0, 0, 0); h._snap() }, out = {}; put(a.at(3, 1)); await __geco.run(1); out.burnt = h.hp; h.hp = 100; put(b.at(1, 3)); await __geco.run(0.5); put(b.at(3, 1)); await __geco.run(2.5); out.fell = [h.hp, h.pos.y, b.under(h.pos)?.kind]; out.lamps = a.lamps.some((l) => Math.hypot(l.pos.x - a.at(2, 3).x, l.pos.z - a.at(2, 3).z) < 0.1); const d = a.doors[0]; out.locked = [d.locked, d.open(h), d.t]; a.open('gold'); await __geco.run(1); out.open = d.t; g.camera.look(b.at(1, 3).setY(1.6), b.at(4, 5), 70); __geco.draw(); b.remove(); await __geco.run(0.2); __geco.draw(); return out })
  assert.ok(r.burnt < 100 && r.burnt > 0, `lava leaves ${r.burnt}`); assert.ok(r.fell[0] < 100 && Math.abs(r.fell[1]) < 0.1 && r.fell[2] === 'floor', `the pit: ${r.fell}`); assert.ok(r.lamps, '* is a lamp'); assert.deepEqual(r.locked, [true, false, 0]); assert.equal(r.open, 1); assert.deepEqual(await s.errors(true), []); await s.close()
  const far = await play(`g.level(['#####', '#~~~#', '#~~~#', '#~~~#', '#####'], { style: 'dungeon', liquid: 'lava', dress: 0, at: [0, 2, 0] }); g.plane({ size: 300, pos: [0, -0.2, 0] }); const h = g.state.h = g.character('ranger_f', { pos: [40, 40], control: true, hp: 100 }); g.vehicle('car', { pos: [42, 40] }).enter(h)`); await far.run(1.5); assert.equal(await far.eval((g) => g.state.h.hp), 100, 'whoever drives far away does not burn'); await far.close()
})
test('mistakes get answers that say what to do', async () => {
  const say = async (body, re) => { const s = await play(body), e = (await s.errors())[0] ?? ''; await s.close(); assert.match(e, re) }
  await say(`g.level(['####', '#QX#', '####'], { style: 'dungeon' })`, /the map has "Q" \(row 1, column 1\), "X" \(row 1, column 2\), which mean nothing yet[\s\S]*Fix: What the room is for: rooms: \{ Q: [\s\S]*legend: /); await say(`g.level(['####', '#..#', '####'], { style: 'dungoen' as any })`, /dungoen[\s\S]*Fix: .*dungeon/)
  await say(`g.level([['####', '#^.#', '####'], ['####', '####', '####']], { style: 'dungeon' })`, /stairs at column 1, row 1[\s\S]*where there is no floor/); await say(`g.level(['####', '#..#', '####'], { style: 'dungeon', wal: 'stone' } as any)`, /unknown option "wal"[\s\S]*"wall"/); await say(`g.hazard('spike' as any, { at: [0, 0] })`, /spike[\s\S]*spikes/)
  const s = await play(`g.level(['####', '#A.#', '####'], { style: 'house', rooms: { A: 'library', Q: 'library' } })`); assert.match((await s.errors(true)).join(), /rooms\.Q: there is no Q on the map[\s\S]*inside the room/); await s.close()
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
test('the windows of a village are dark by day and lit from dusk on', async () => {
  const s = await play(`g.sky({ time: 14 }); g.plane({ size: [120, 0, 120], mat: 'olive' }); g.village({ houses: 3, seed: 3 })`), shine = () => s.eval((g) => { window.__geco.draw(); return Math.min(...g.scene.children.filter((o) => /^pool:/.test(o.name) && o.material.emissiveMap).map((o) => o.material.emissiveIntensity)) })
  assert.equal(await shine(), 0); await s.eval((g) => { g.sky.set({ time: 21 }) }); await s.run(0.1); assert.ok(await shine() > 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('cities, villages and houses stand where they should', async () => {
  const s = await play(`g.sky(); const c = g.city({ blocks: [2, 2], seed: 1, cars: 5 }); (g as any).c = c`), r = await s.eval(async (g) => { const { c } = g, off = []; const { cars } = c.traffic, a = cars.map((t) => [t.x, t.z]); for (let i = 0; i < 12; i++) { await __geco.run(0.5); for (const t of cars) { const q = c.under([t.x, t.y, t.z]); if (!q || q.kind !== 'floor') off.push([t.x, t.y, t.z].map((v) => +v.toFixed(1))) } } return { off, moved: cars.filter((t, i) => Math.hypot(t.x - a[i][0], t.z - a[i][1]) > 3).length, streets: c.streets.length, calls: (__geco.draw(), g.render.info.calls) } })
  assert.deepEqual(r.off, [], 'cars stay on the road'); assert.ok(r.moved >= 3, `${r.moved} of 5 cars drove`); assert.equal(r.streets, 8); assert.deepEqual(await s.errors(true), []); await s.close()
  const v = await play(`g.sky(); g.plane({ size: [300, 0, 300], mat: 'olive' }); (g as any).v = g.village({ houses: 10, seed: 3 }); (g as any).l = g.building({ style: 'village', enterable: true, floors: 2, size: [13, 11], at: [80, 0], rot: Math.PI / 2 }); (g as any).h = g.character('knight_m', { pos: [0, 0] })`)
  const q = await v.eval(async (g) => { const { v, l } = g, near = []; v.houses.forEach((a, i) => v.houses.forEach((b, j) => { if (j > i && a.dist(b) < (Math.min(a.size[0], a.size[2]) + Math.min(b.size[0], b.size[2])) / 2) near.push([i, j]) })); const lean = g.all('prop').filter((e) => ['barrel', 'crate_wood', 'barrel_rack', 'sack', 'crate_apples'].includes(e.name)); return { lean: lean.length, stuck: lean.filter((e) => v.houses.some((h) => h.feet.some(([x0, z0, x1, z1]) => { const dx = e.pos.x - h.pos.x, dz = e.pos.z - h.pos.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw), X = dx * c - dz * s, Z = dx * s + dz * c; return X > x0 && X < x1 && Z > z0 && Z < z1 }))).length, shut: lean.filter((e) => v.doors.some((d) => Math.hypot(d.x - e.pos.x, d.z - e.pos.z) < 1.5)).length, n: v.houses.length, near, floors: l.size.floors, doors: l.doors.length, rooms: l.rooms.filter((r) => !r.outside).length } })
  assert.equal(q.n, 10); assert.deepEqual(q.near, [], 'no house stands in another'); assert.ok(q.lean >= 8, `${q.lean} barrels, crates and sacks lean on ten houses`); assert.deepEqual([q.stuck, q.shut], [0, 0], 'none in a wall, none before a door'); assert.equal(q.floors, 2); assert.ok(q.doors >= 3 && q.rooms >= 4, JSON.stringify(q)); assert.deepEqual(await v.errors(true), []); await v.close()
})
const TWO = `const l: any = g.level(['#########', '#...#...#', '#...+...#', '#...#...#', '#########'], { style: 'castle', dress: 0 }); g.state.l = l; const hero = g.character('knight_m', { pos: l.at(1, 2), control: true, hp: 100 }); g.state.hero = hero\n`
test('from above, walls in front of the room are cut low, its back wall stays, other rooms step back; behind somebody nothing changes', async () => {
  const s = await play(TWO + `g.camera.follow(hero, { mode: 'top' })`); await s.run(0.5)
  // How high things may stand (metres, 9 and more is all of it) and how bright they are, at a place of the map.
  const at = (c, r) => s.eval((g, [c, r]) => { const l = g.state.l, C = l.cuts[0], p = l.read.storeys[0].at(c, r).pos, i = Math.floor((p.z - C.z0) * C.k) * C.nx + Math.floor((p.x - C.x0) * C.k); return [Math.round(C.to[i * 2] / 255 * C.high * 10) / 10, C.to[i * 2 + 1]] }, [c, r])
  const [front, , left, right] = [await at(2, 0), 0, await at(2, 2), await at(6, 2)], back = await at(2, 4); assert.ok(front[0] < 0.7 && back[0] > 5, `front ${front}, back ${back}`); assert.ok(left[1] > right[1] * 1.8, 'the other room is quieter')
  await s.eval((g) => { const p = g.state.l.at(6, 2); g.state.hero.pos.set(p.x, p.y, p.z) }); await s.run(0.3); const a = await at(2, 2), b = await at(6, 2); assert.ok(b[1] > a[1] * 1.8); assert.deepEqual(await s.errors(), []); await s.close()
  for (const how of [`g.camera.follow(hero, { mode: 'third' })`, `g.camera.follow(hero, { mode: 'top' })`]) { const q = await play(TWO.replace('dress: 0', how.includes('top') ? 'dress: 0, cut: false' : 'dress: 0') + how); await q.run(0.3); assert.equal(await q.eval((g) => g.state.l.cuts.length), 0); await q.close() }
})
test('the first picture from above has its walls cut already, and so has the first one after a jump; a room close behind the back wall takes nothing from it', async () => {
  const s = await play(`const l: any = g.level(['#######', '#.....#', '#.....#', '#######', '#######', '#.....#', '#.....#', '#######'], { style: 'house', dress: 0 }); g.state.l = l; g.state.hero = g.character('knight_m', { pos: l.at(3, 6), control: true, camera: 'iso', hp: 100 })`)
  // How high a wall may stand in this very picture, in metres, at a place of the map.
  const wall = (c, r) => s.eval((g, [c, r]) => { const l = g.state.l, [C] = l.cuts, p = l.at(c, r), i = (Math.floor((p.z - C.z0) * C.k) * C.nx + Math.floor((p.x - C.x0) * C.k)) * 4, D = C.now, k = C.t * C.t * (3 - 2 * C.t); return +((D[i] + (D[i + 2] - D[i]) * k) / 255 * C.high).toFixed(1) }, [c, r])
  const look = async (back, before, side, what) => { assert.ok(await wall(3, back) > 2.6, `${what}: its back wall`); assert.ok(await wall(3, before) < 0.7, `${what}: the wall before it`); assert.ok(await wall(0, side) < 0.7, `${what}: the wall beside it`) }
  await look(4, 7, 6, 'first'); await s.eval((g) => { g.state.hero.pos.copy(g.state.l.at(3, 2)); g.state.hero._snap(); g.camera.cut() }); await s.run(1 / 30); await look(0, 3, 2, 'after a jump'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('inside, nearest and free agree about walls and rock; whoever gets behind a wall comes back, whoever leaves by the door may go', async () => {
  const s = await play(TWO.replace(`'#########'], {`, `'##+######'], {`) + `g.plane({ pos: [0, -0.02, 0], size: 200 }); g.state.cave = g.level(['######', '#....#', '#....#', '######'], { style: 'cave', at: [60, 0, 0] })`)
  const r = await s.eval((g) => { const l = g.state.l, c = g.state.cave, wall = l.at(0, 2), out = [wall.x - 1.4, 0, wall.z], n = l.nearest(out), bad = []; for (let i = 0; i < 400; i++) { const p = [60 + (g.rng.next() - 0.5) * 20, 0, (g.rng.next() - 0.5) * 14]; if (c.free(p) && !c.inside(p)) bad.push(p) } return { room: l.inside(l.at(1, 1)), wall: l.inside(out), door: l.inside(l.at(4, 2)), near: l.inside(n) && l.free(n), far: Math.hypot(n.x - out[0], n.z - out[2]) < 3.5, bad: bad.length, some: c.free(c.at(2, 1)) || c.free(c.at(3, 2)) } })
  assert.deepEqual(r, { room: true, wall: false, door: true, near: true, far: true, bad: 0, some: true }); await s.run(0.5)
  const out = () => s.eval((g) => { const w = g.state.l.at(0, 2); g.state.hero.pos.set(w.x - 1.2, 0, w.z) }), back = () => s.eval((g) => g.state.l.inside(g.state.hero.pos)), here = () => s.eval((g) => { g.state.hero.pos.copy(g.state.l.at(1, 2)) })
  await out(); await s.run(1); assert.equal(await back(), false, 'who can walk back in through the door may stay outside'); await here(); await s.run(0.5); await s.eval((g) => { g.state.l.doors.find((d) => d.pos.z > g.state.l.at(1, 3).z).lock() }); await s.run(0.5)
  await out(); await s.run(1); assert.equal(await back(), true, 'behind a wall, and no way in'); await s.eval((g) => { g.state.l.doors.find((d) => d.pos.z > g.state.l.at(1, 3).z).unlock() })
  await s.eval((g) => { const d = g.state.l.at(2, 4); g.state.d = d; g.state.hero.pos.set(d.x, 0, d.z - 2); g.input.set({ dir: { x: 0, z: 1 } }) }); await s.run(2); assert.ok(await s.eval((g) => g.state.hero.pos.z > g.state.d.z + 2), 'walked out'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a held room shuts behind the player, opens when its enemies are beaten, and leaves other locks alone', async () => {
  const s = await play(`const l: any = g.level(['#########', '#...#...#', '#...:...#', '#...#...G', '#########'], { style: 'dungeon', dress: 0, legend: { G: { door: 'gold' } } }); g.state.l = l; const hero = g.character('knight_m', { pos: l.at(1, 2), control: true, hp: 100 }); g.state.hero = hero; const log: string[] = g.state.log = []
    g.state.hold = l.hold(l.roomAt(l.at(6, 2)), { enter: () => { log.push('enter'); for (const c of [6, 7]) g.box({ pos: [l.at(c, 1).x, 0.5, l.at(c, 1).z], hp: 5, tag: 'enemy' }) }, clear: () => log.push('clear') })`)
  await s.run(1); assert.equal(await s.eval((g) => g.state.hold.state), 'open'); const go = (c, r) => s.eval((g, [c, r]) => { const p = g.state.l.at(c, r); g.state.hero.pos.set(p.x, 0, p.z) }, [c, r]); await go(4, 2); await s.run(0.5); assert.equal(await s.eval((g) => g.state.hold.state), 'open', 'not while somebody stands in the archway')
  await go(6, 2); await s.run(1); assert.deepEqual(await s.eval((g) => [g.state.hold.state, g.state.log, g.nav.reachable(g.state.hero, g.state.l.at(1, 1))]), ['shut', ['enter'], false])
  await s.eval((g) => { for (const e of g.all('enemy')) e.hurt(9) }); await s.run(2.5); assert.deepEqual(await s.eval((g) => [g.state.hold.state, g.state.log, g.nav.reachable(g.state.hero, g.state.l.at(1, 1)), g.state.l.doors[0].locked]), ['clear', ['enter', 'clear'], true, true]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a held room waits for waves and for what enter still has to do, counts who stands in the doorway, and lets back in who came to life outside', async () => {
  const s = await play(`const l: any = g.level(['#########', '#...#...#', '#...+...#', '#...#...#', '#########'], { style: 'dungeon', dress: 0 }); g.state.l = l; const hero = g.character('knight_m', { pos: l.at(1, 2), control: true, hp: 100 }), log: string[] = g.state.log = [], room = l.roomAt(l.at(6, 2)); g.state.hero = hero
    const spawn = (_: string, at: any) => { log.push('foe ' + (l.roomAt(at) === room)); return g.box({ pos: [at[0], 0.5, at[2]], hp: 5, tag: 'enemy' }) }
    g.state.hold = l.hold(room, { enter: async () => { log.push('enter'); await g.wait(1); g.waves([{ enemies: '1 a' }, { enemies: '1 b', delay: 1 }], { spawn }); await g.wait(1) }, clear: () => log.push('clear') })`, { config: `controls: ['jump']` })
  const go = (c, r) => s.eval((g, [c, r]) => { const p = g.state.l.at(c, r); g.state.hero.pos.set(p.x, 0, p.z) }, [c, r]), now = () => s.eval((g) => [g.state.hold.state, g.state.log.join(), g.count('enemy')]), kill = () => s.eval((g) => { for (const e of g.all('enemy')) e.hurt(9) })
  await s.run(0.3); await go(6, 2); await s.run(3.5); assert.deepEqual(await now(), ['shut', 'enter,foe true', 1])
  await s.eval((g) => { const d = g.state.l.at(4, 2); g.all('enemy')[0].pos.set(d.x + 0.4, 0.5, d.z) }); await s.run(1); assert.equal((await now())[0], 'shut', 'one stands in the doorway')
  await go(1, 2); await s.run(1); assert.equal((await now())[0], 'open', 'everybody is outside'); await go(6, 2); await s.run(1); assert.deepEqual(await now(), ['shut', 'enter,foe true', 1])
  await kill(); await s.run(0.5); assert.equal((await now())[0], 'shut', 'the second wave is still to come'); await s.run(2); assert.deepEqual(await now(), ['shut', 'enter,foe true,foe true', 1]); await kill(); await s.run(1); assert.deepEqual(await now(), ['clear', 'enter,foe true,foe true,clear', 0]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a place that is taken away takes along what was its own: doorsteps, keys, traffic, bars, what became of its things, a foundation, the light of an arena', async () => {
  const s = await play(`g.box({ pos: [500, 0.5, 0], size: [8, 1, 40] }); g.state.count = () => ({ things: g.entities.length, lamps: g.render.lamps.length, solid: g.physics.world.colliders.len(), drawn: g.scene.children.filter((o: any) => !o.name.startsWith('pool:')).length })
    g.state.make = () => { const l = g.level(['#####', '#.A.+', '#...:', '#####'], { style: 'dungeon', at: [0, 300], has: { A: ['barrel'] } }), t = l.thing('barrel'); void t.object; g.use(t, { label: 'Open', run() {} }); l.hold(l.rooms[0]).shut()
      return [l, g.dungeon({ style: 'dungeon', rooms: 5, keys: 1, seed: 3 }), g.city({ blocks: [1, 1], cars: 3, shops: 0, level: { at: [300, 0], around: false } }), g.arena({ at: [-300, 0], cover: 2 }), g.building({ at: [503, 0] })] }`, { blind: true, config: `controls: ['interact']` })
  await s.run(0.2); const [a, b, c, houses] = await s.eval(async (g) => { const { count, make } = g.state, a = count(), all = make(); await __geco.run(0.2); const b = count(), houses = g.count('building'); for (const x of all) x.remove(); await __geco.run(0.2); return [a, b, count(), houses] })
  for (const k in a) assert.ok(b[k] > a[k], `${k}: ${a[k]}, then ${b[k]}`); assert.deepEqual(c, a); assert.equal(houses, 1, 'a foundation is no house'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a castle on a land leaves the land its sun, its sky and its air, and is a room only for who is in it; elsewhere it gives back the sky that was there, and no scene inherits its power cut', async () => {
  const MAP = `['#######', '#.....#', '#.....=', '#.....#', '###+###']`, s = await play(`import { game } from 'geco'
import { GLOBALS } from 'geco/gpu/globals'
Object.assign(globalThis, { GLOBALS })
game({ title: 'Castle', play(g: any) { g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, grass: 0, details: 0, time: 'golden' }); g.state.l = g.level(${MAP}, { style: 'castle', at: [16, 14], dress: 0 }) }, scenes: { alone(g: any) { g.sky({ time: 'golden' }); g.state.l = g.level(${MAP}, { style: 'castle', dress: 0 }) }, after(g: any) { g.sky({ time: 'golden' }); g.plane({ size: 20 }) } } })`, { blind: true })
  const look = async (from) => { await s.eval((g, from) => { const l = g.state.l, a = from === 'in' ? l.at(3, 2) : null; a ? g.camera.look([a.x, a.y + 1.7, a.z], [a.x + 5, a.y + 1.6, a.z]) : g.camera.look([-6, g.groundAt(-6, -14) + 3, -14], [14, 3, 12]) }, from); await s.run(0.1); return s.eval((g) => { const r = g.render, P = r.pipeline, F = GLOBALS.gFogMix.value; return { sun: r.sunPower > 2, room: P.room, dim: P.dim, thick: F.x, low: F.z > 0, hour: +g.sky.now.hour.toFixed(1) } }) }
  const open = { sun: true, room: 0, dim: 1, thick: 1, low: true, hour: 17.6 }; assert.deepEqual(await look('out'), open); assert.deepEqual(await look('in'), { ...open, room: 1, thick: 0.9 }); assert.deepEqual(await look('out'), open); await look('in'); await s.eval((g) => g.state.l.remove()); assert.deepEqual(await look('out'), open)
  await s.eval((g) => { g.go('alone', {}, 0) }); await s.run(0.1); await s.eval((g) => { g.state.l.power = 0 }); assert.deepEqual(await look('in'), { sun: false, room: 1, dim: 0, thick: 0.9, low: false, hour: 15 }); await s.eval((g) => g.state.l.remove()); assert.deepEqual(await look('out'), open)
  await s.eval((g) => { g.go('alone', {}, 0) }); await s.run(0.1); await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.1); await s.eval((g) => { g.go('after', {}, 0) }); await s.run(0.1); assert.deepEqual(await look('out'), open); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('in split screen each eye has the air of where it is: one in the castle, another in front of it, and the sky may change meanwhile', async () => {
  const s = await play(`import { game } from 'geco'
import { GLOBALS, PICTURES } from 'geco/gpu/globals'
Object.assign(globalThis, { GLOBALS, PICTURES })
game({ title: 'Two', controls: ['jump'], players: { min: 2, max: 2, split: true }, play(g: any) { g.world({ biome: 'meadow', size: 100, landmarks: false, trees: 0, grass: 0, details: 0, time: 'golden' }); g.state.l = g.level(['#######', '#.....#', '#.....=', '#.....#', '###+###'], { style: 'castle', at: [16, 14], dress: 0 }); g.level(['####', '#..#', '#+##'], { style: 'house', at: [-16, -20], dress: 0 }) } })`, { blind: true })
  const look = async (...where) => { await s.eval((g, where) => { const a = g.state.l.at(3, 2); where.forEach((w, i) => { const c = g.players[i].camera; w === 'in' ? c.look([a.x, a.y + 1.7, a.z], [a.x + 5, a.y + 1.6, a.z]) : c.look([-6, g.groundAt(-6, -14) + 3, -14], [14, 3, 12]) }) }, where); await s.run(0.1); return s.eval((g) => { const P = g.render.pipeline, { render } = P, now = () => { const G = GLOBALS; return [G.gFogMix.value.x, +G.gFog.value.x.toFixed(5), +G.gFog.value.z.toFixed(2), G.gFogColor.value.toArray().map((v) => +v.toFixed(3)).join(), P.room, +P.dust.toFixed(4), PICTURES.envMap.value?.name ?? '', +G.gEnv.value.x.toFixed(2)].join(' ') }, out = []; P.render = function (...a) { out.push(now()); return render.apply(this, a) }; __geco.draw(); delete P.render; return [...out, now()] }) }
  const [out, , sky] = await look('out', 'out'), [room] = await look('in', 'in'); assert.notEqual(out, room); assert.equal(sky, out); for (const [a, b] of [['in', 'out'], ['out', 'in']]) assert.deepEqual(await look(a, b), [a === 'in' ? room : out, b === 'in' ? room : out, out], `${a} and ${b}`)
  await s.eval((g) => g.sky.set({ haze: 3 }, 0)); await s.run(0.3); const [, hazy] = await look('in', 'out'); assert.notEqual(hazy, out); assert.deepEqual(await look('out', 'out'), [hazy, hazy, hazy]); await look('in', 'out'); await s.eval((g) => { g.state.l.remove() }); assert.deepEqual(await look('out', 'out'), [hazy, hazy, hazy]); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('a level lights the land it stands on, seen from above as well, and no shader reads more pictures than every card allows', async () => {
  const s = await play(`import { game } from 'geco'
game({ title: 'Lit land', play(g: any) { g.box() }, scenes: { land(g: any, p: any) { g.world({ biome: p.biome, size: 80, landmarks: false, seed: 4 }); const l = g.level(['######', '#....#', '#....+', '#....#', '######'], { style: 'castle', at: [0, 6] }); g.character('knight_m', { pos: l.at(2, 2), control: true, camera: 'top' }) } } })`, { blind: true, tool: { quality: 'high' } })
  for (const biome of ['meadow', 'crystal' /* which glows */]) {
    await s.eval((g, biome) => { g.go('land', { biome }, 0) }, biome); await s.run(0.4)
    assert.deepEqual(await s.eval((g) => { const G = g.render.gpu, lit = [...G.dresses.values()].filter((d) => d.common).map((d) => d.m.name); return [G.turns.LV_CUT, ...['ground', 'stone', 'grass grass'].map((n) => lit.includes(n))] }), [true, true, true, true], biome)
  }
  assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('who goes into a castle seen from above finds its walls cut low and the land around it as it was; from outside the walls stand', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 80, landmarks: false, trees: 0, grass: 0, details: 0, seed: 4, time: 12 }); const l = g.state.l = g.level(['#####', '#...#', '#...#', '##+##'], { style: 'castle', at: [0, 0], dress: 0 }); g.state.hero = g.character('knight_m', { pos: [20, 20], control: true, camera: false }); g.camera.look([0, 28, -16], [0, 0, 0], 60)`, { sees: true, page: { width: 160, height: 120 } })
  const look = async () => { await s.run(0.4); return s.eval(async (g) => { const { w, h, data } = await g.render.pixels(), sum = [0, 0, 0]; let n = 0; for (let y = Math.floor(h * 0.3); y < h * 0.7; y++) for (let x = 0; x < w * 0.14; x++, n++) for (let k = 0; k < 3; k++) sum[k] += data[(y * w + x) * 4 + k]; return [g.render.gpu.turns.LV_CUT, ...sum.map((v) => Math.round(v / n))] }) }
  const out = await look(); await s.eval((g) => { g.state.hero.pos.copy(g.state.l.at(2, 1)) }); const inside = await look(); await s.eval((g) => { g.state.hero.pos.set(20, g.groundAt(20, 20), 20); g.state.l.remove() }); const bare = await look()
  for (const l of [out, inside]) assert.ok([1, 2, 3].every((k) => Math.abs(l[k] - bare[k]) < 12), JSON.stringify({ out, inside, bare })); assert.deepEqual([out[0], inside[0]], [false, true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two people on two halves of the screen both see the doors near them, and walls are cut low for each of them', async () => {
  const s = await play(`g.plane({ size: 900 }); const l = g.state.l = g.level(['#########', '#...#...#', '#...+...#', '#...#...#', '#########'], { style: 'dungeon', dress: 0 }); g.state.far = g.door({ at: [200, 0, 0] }); g.players.forEach((p, i) => g.character('knight_m', { pos: l.at(2 + i * 4, 2), control: p, camera: 'top' }))`, { config: `players: { min: 2, max: 2, split: true }`, tool: { players: 2 }, blind: true })
  const seen = () => s.eval((g) => [g.render.rigs.length, ...[g.state.l.doors[0], g.state.far].map((d) => d.leaves[0].slot.shown)]); await s.run(0.5); assert.deepEqual(await seen(), [2, true, false]); assert.equal(await s.eval((g) => g.state.l.cuts.length), 2, 'walls are cut for each of them')
  await s.eval((g) => { g.players[1].entity.pos.set(200, 0, 3) }); await s.run(1.5); assert.deepEqual(await seen(), [2, true, true]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a portrait stands free, sees the whole body and gives the camera back; a shot out of a wall is called out', async () => {
  const s = await play(TWO + `const boss = g.character('orc', { pos: [l.at(3, 1).x + 0.6, 0, l.at(3, 1).z - 0.6], rot: 0.7, tall: 3.6, hp: 9 }); g.state.boss = boss; g.camera.follow(hero, { mode: 'top' }); g.after(0.5, async () => { await g.camera.portrait(boss, { seconds: 1 }); g.state.done = true })`); await s.run(0.9)
  const r = await s.eval((g) => { g._frame(0.016, 1); const c = g.camera.three, b = g.state.boss, V = c.position.constructor, y = (h) => new V(b.pos.x, b.pos.y + h, b.pos.z).project(c).y; return { in: g.state.l.inside(c.position), low: c.position.y < 5.6, clear: g.physics.clear(c.position.toArray(), [b.pos.x, 1.8, b.pos.z]), head: y(3.6), feet: y(0) } })
  assert.ok(r.in && r.low && r.clear, JSON.stringify(r)); assert.ok(r.head < 1 && r.head > 0.4 && r.feet > -1 && r.feet < -0.4, JSON.stringify(r)); await s.run(1); assert.deepEqual(await s.eval((g) => [g.state.done, g.camera.inShot]), [true, false]); assert.deepEqual(await s.errors(true), [])
  await s.eval((g) => { const p = g.state.l.at(0, 2); void g.camera.shot([p.x, 1.5, p.z], [g.state.boss.pos.x - 3, 2, g.state.boss.pos.z + 3], g.state.boss, g.state.boss, 0.5) }); await s.run(0.2); assert.match((await s.errors(true)).join(), /starts at .* inside wall[\s\S]*portrait/); await s.close()
})

test('worn places: every kind of room builds, lamps fail but one works where the player starts, backup lamps wait for a power cut', async () => {
  const p = await play(`
    const out: any = (window as any).out = {}, map = '#=====###=====#\\n#.....#.#.....#\\n#..S..+.+.....#\\n#.....#.#.....#\\n###############'
    for (const [i, style] of (['asylum', 'bunker', 'outpost', 'plant', 'manor'] as const).entries()) { const l = g.level(map, { style, at: [0, 0, i * 60], blood: 0.5, mould: 0.3, legend: { S: 'mark' }, seed: i }); out[style] = { rooms: l.rooms.map((r) => r.theme), lamps: l.lamps.filter((q) => !q.backup).length, backup: l.lamps.filter((q) => q.backup).length, wear: l.wear, dark: l.rooms.filter((r) => !l.lamps.some((q) => q.on && !q.backup && q.room === r.id)).length }; if (style !== 'manor') l.remove(); else { (window as any).l = l; (window as any).hero = g.character('ranger_f', { pos: l.find('S')[0], control: true }) } }
    const h = g.level(map, { style: 'hospital', wear: 1, legend: { S: 'mark' }, at: [80, 0, 0] }); out.hospital = h.wear`)
  await p.run(0.3); const o = await p.eval(() => window.out); assert.deepEqual(await p.errors(), [])
  for (const s of ['asylum', 'bunker', 'outpost', 'plant', 'manor']) { assert.ok(o[s].lamps >= 2 && o[s].dark === 0, `${s} ${JSON.stringify(o[s])}`); assert.ok(new Set(o[s].rooms).size === o[s].rooms.length, 'rooms differ'); assert.ok(o[s].wear > 0.4) }
  assert.ok(o.asylum.backup > 0 && o.hospital === 1)
  const q = await p.eval((g) => { const l = window.l, at = window.hero.pos, r = l.roomAt(at); return l.lamps.filter((x) => x.room === r.id && x.on && !x.backup && x.flicker < 0.9).length }); assert.ok(q > 0, 'a steady lamp at the start'); await p.close()
})
test('wear outside 0 to 1 says so', async () => { const p = await play(`g.level('###\\n#.#\\n###', { style: 'asylum', wear: 7 })`); assert.match((await p.errors()).join(), /wear goes from 0/); await p.close() })
test('in the dark the eye sees what is near, and nothing is lost to a bad number', async () => {
  const p = await play(`const l = g.level('########\\n#......#\\n#S.....#\\n#......#\\n########', { style: 'bunker', light: 0, legend: { S: 'mark' } }); const h = g.character('ranger_f', { pos: l.find('S')[0], rot: 1.57, control: true }); g.camera.follow(h, { mode: 'first' })`, { sees: true, config: `look: 'cinematic'`, page: { width: 320, height: 180 } })
  await p.run(0.6); const [low, high] = await p.eval(async (g) => { const { w, h, data: b } = await g.render.pixels(); let floor = 0, n = 0, white = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = b[(y * w + x) * 4 + 1]; if (y > h * 0.85) { floor += v; n++ } if (v > 235) white++ } return [floor / n, white / (w * h)] })
  assert.ok(low > 6, `floor before the feet: ${low}`); assert.ok(high < 0.02, `white: ${high}`); await p.close()
})
test('film grain stays noise after an hour', async () => {
  const p = await play(`g.render.setLook('natural' as any, { grain: 0.14, vignette: 0 }); g.scene.background = new THREE.Color('#777777'); g.state.clock = GLOBALS.gTime`, { sees: true, imports: 'GLOBALS', page: { width: 320, height: 180 } }).catch(() => null); assert.ok(p)
  const r = await p.eval(async (g) => { const at = []; for (const t of [0, 3099]) { g.render.pipeline.post.grain = 0.14; await window.__geco.run(0.05); if (t) g.state.clock.value = t; const { w, h, data: b } = await g.render.pixels(); const f = (x, y) => b[(y * w + x) * 4 + 1]; const near = (dx, dy) => { let s = 0, q = 0, n = 0; for (let y = 90; y < 150; y++) for (let x = 60; x < 260; x++) { const m = (f(x - 9, y) + f(x + 9, y) + f(x, y - 9) + f(x, y + 9)) / 4; const a = f(x, y) - m, c = f(x + dx, y + dy) - m; s += a * c; q += a * a; n++ } return q ? s / q : 1 }; at.push([near(5, 5), near(7, 2), near(3, -3), near(8, 0)]) } return at })
  for (const l of r) for (const c of l) assert.ok(Math.abs(c) < 0.45, `grains far apart have nothing to do with each other: ${JSON.stringify(r)}`); await p.close()
})
test('in a game that can be played online a cave is the same rock on a weak device', async () => {
  const seen = []; for (const quality of ['low', 'high']) {
    const s = await play(`g.level('\\n########\\n#......#\\n#......#\\n########', { style: 'cave' })`, { config: `players: { max: 2, online: true }`, tool: { quality } })
    seen.push(await s.eval((g) => { const l = []; g.physics.world.forEachCollider((c) => { const v = c.shape.vertices; if (v) l.push([v.length, +c.volume().toFixed(6)]) }); return l })); await s.close()
  } assert.ok(seen[0].some((x) => x[0] > 300)); assert.deepEqual(seen[0], seen[1])
})
