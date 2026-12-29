// Levels as houses, seen from the land they stand on: closed over every plan, each with a face of its own, open to whoever walks in. Most of it needs no browser.
import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { play } from './harness.mjs'

const STYLES = ['house', 'barn', 'tavern', 'manor', 'castle', 'dungeon', 'crypt', 'temple', 'cave', 'mine', 'sewer', 'asylum', 'hospital', 'office', 'school', 'lab', 'bunker', 'warehouse', 'plant', 'outpost', 'scifi', 'station', 'spaceship', 'toy']
const HUT = ['##=##', '#...#', '=...=', '#...#', '##+##'], PLANS = {
  L: ['###=##=###', '#..#.....#', '=..+.....=', '#..#.....#', '#####+#..#', '    =....#', '    #....=', '    ##+###'], U: ['###=####=###', '#..........#', '=..........=', '#...####...#', '#...#  #...#', '=...+  #...=', '#...#  #...#', '##=##  ##=##'],
  court: ['##=##+##=##', '#.........#', '=.........=', '#..#=+=#..#', '#..=   =..#', '+..+   +..=', '#..=   =..#', '#..#=+=#..#', '=.........=', '#.........#', '##=##=##=##'],
  step: [['##=###===###=##', '#....#...#....#', '=....+...+....=', '#....#.^.#....#', '##=###.^.###=##', '    #....#', '    ##+###'], ['    ##=####', '    #....#', '    =....=', '    #....#', '    #....#', '    ##=###']], over: [['  ##=##+##  ', '  #......#  ', '  =......=  ', '  ##=#####  '], ['####=##=####', '#..........#', '=..........=', '###=####=###']],
}
let field; after(() => field?.close())
/** A bare plane on which one house after the other is built. */
const land = async () => { field ??= await bare(`g.plane({ size: 900 }); const h: any = g.state.h = g.character('knight_m', { pos: [60, 60] }); g.state.names = ${JSON.stringify([...STYLES, 'village'])}; g.state.words = { outside: { walls: 'logs', roof: 'thatch', shape: 'hips' }, more: ['shingles', 'battlements'] }; (g as any).make = (map: any, o: any = {}) => g.level(map, { style: 'house', seed: 1, dress: 0, ...o }); void h`); return field.g }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** All triangles of a house outside, and how many of them look another way than they are lit. */
function shape(H) {
  const T = []; let wrong = 0; const add = (A, B, C, n) => { const x = cross(sub(B, A), sub(C, A)); if (Math.hypot(...x) > 2e-7 && dot(x, n) < 0) wrong++; T.push(A, B, C) }
  for (const d of H.stills.drawn) { const G = d.mesh.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, I = G.index.array; for (const it of d.items) { const q = d.mesh._geometryInfo[it.geo[0]], m = it.still.m.elements, at = (i) => { const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; return [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]) }, nor = (i) => { const [x, y, z] = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]; return [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z) }
    for (let k = q.start ?? q.indexStart; k < (q.start ?? q.indexStart) + (q.count ?? q.indexCount); k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]], n = [nor(a), nor(b), nor(c)]; add(at(a), at(b), at(c), [0, 1, 2].map((e) => n[0][e] + n[1][e] + n[2][e])) } } }
  for (const m of H.hill?.meshes() ?? []) { const P = m.geometry.attributes.position.array, I = m.geometry.index.array, at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; for (let k = 0; k < I.length; k += 3) add(at(I[k]), at(I[k + 1]), at(I[k + 2]), [0, 1, 0]) } return { T, wrong }
}
/** Rooms of a level into which somebody sees who looks straight down. */
function open(l, T) {
  const down = (x, z) => { let best = -Infinity; for (let k = 0; k < T.length; k += 3) { const [A, B, C] = [T[k], T[k + 1], T[k + 2]]; if (x < Math.min(A[0], B[0], C[0]) || x > Math.max(A[0], B[0], C[0]) || z < Math.min(A[2], B[2], C[2]) || z > Math.max(A[2], B[2], C[2])) continue; const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (d > -1e-9) continue; const u = ((x - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (z - A[2])) / d, v = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d; if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) best = Math.max(best, A[1] + u * (B[1] - A[1]) + v * (C[1] - A[1])) } return best }
  return l.cells.filter((c) => c.room && !c.room.outside && [[0.03, 0.05], [-0.41, 0.37]].some(([a, b]) => down(c.pos.x + a * l.cell, c.pos.z + b * l.cell) < l.origin.y + c.floor * l.shell.rise + l.tallOf(c.room) - 0.4)).length
}

test('every style closes over every plan: nobody looks into a room from above, and every face is lit from the side one sees', async () => {
  const g = await land(), bad = []; for (const [i, style] of STYLES.entries()) for (const [k, name] of ['L', 'U', 'court', 'step', 'over'].entries()) {
    if ((i + k) % 5 > 1 && name !== 'step') continue; const l = g.make(PLANS[name], { style, seed: i + k * 7 }), H = l.front, { T, wrong } = shape(H), holes = open(l, T); if (wrong || holes || H.stills.calls > 26 || !H.main) bad.push(`${style} ${name}: ${wrong} faces the wrong way, ${holes} rooms open, ${H.stills.calls} draw calls, ${H.main ? '' : 'no way in'}`); l.remove()
  } assert.deepEqual(bad, [])
})
test('only what somebody can see from outside has a face, and nothing of it stays behind', async () => {
  const g = await land(), kids = () => g.scene.children.length, solid = () => g.physics.world.colliders.len(), was = [kids(), solid(), g.entities.length], face = (o, map = HUT) => { const l = g.make(map, o), f = !!l.front; l.remove(); return f }
  assert.deepEqual([face({}), face({ outside: false }), face({ at: [0, -30, 0] }), face({ at: [0, 40, 0] }), face({ at: [0, 40, 0], outside: true }), face({ ceiling: false }), face({ style: 'village' })], [true, false, false, false, true, false, false])
  assert.deepEqual([kids(), solid(), g.entities.length], was)
})
test('houses of a village that one can enter have faces of their own, each another one', async () => {
  const g = await land(), l = g.make([['..............', '.##=##..##=##.', '.#...#..#...#.', '.=...=..=.^.=.', '.#...#..#.^.#.', '.##+##..##+##.', '..............'], ['              ', '        ##=## ', '        #...# ', '        =...= ', '        #...# ', '        ##=## ', '              ']], { style: 'village', around: false }), H = l.front, { T, wrong } = shape(H)
  assert.equal(l.homes.length, 2); assert.notDeepEqual(l.homes[0].look.main, l.homes[1].look.main); assert.equal(wrong, 0); assert.equal(open(l, T), 0, 'stairs lie under the roof too'); assert.ok(H.stills.calls < 26); l.remove()
  const bare = g.make(['.....', '.###.', '.#.#.', '.#+#.', '.....'], { style: 'village', around: false, outside: false }); assert.equal(bare.front, undefined); bare.remove()
})
test('one word changes a house, and a wrong one is told the right ones', async () => {
  const g = await land(), look = (outside, o = {}) => { const l = g.make(HUT, { outside, ...o }), k = l.front.look; l.remove(); return k }
  assert.equal(look({ walls: 'logs' }).walls, 'logs'); assert.equal(look({ roof: 'flat' }).roof.form, 'flat'); assert.equal(look({ roof: 'thatch' }).roof.form, 'half', 'thatch has a shape of its own'); assert.equal(look({ shape: 'hips' }).roof.form, 'hips'); assert.equal(look({ chimneys: 3 }).chimneys, 3); assert.ok(look({ roof: 'battlements' }, { style: 'manor' }).roof.parapet.merlon)
  assert.throws(() => look({ walls: 'brik' }), /brick/); assert.throws(() => look({ roof: 'thach' }), /thatch/); assert.throws(() => look({ wals: 'brick' }), /walls/); assert.throws(() => look({ porch: 'big' }), /portico/)
  const faces = new Set(Array.from({ length: 12 }, (_, i) => { const k = look({}, { seed: i + 1 }); return [k.walls, k.main.tint, k.roof.cover.map, k.roof.form, k.leaf.tint, k.porch].join() })); assert.ok(faces.size > 9, `${faces.size} faces of twelve houses`); assert.deepEqual(look({}, { seed: 5 }), look({}, { seed: 5 }))
})
test('one walks in from the meadow, stands on the roof, and climbs the hill over a cave', async () => {
  const g = await land(), { h } = g.state, to = async (x, y, z) => { h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap() }, door = (l, d) => { const { r, s } = l.front.main; return [r.x + r.dx * s + r.nx * d, l.origin.y + 0.05, r.z + r.dz * s + r.nz * d] }
  for (const o of [{ style: 'house' }, { style: 'castle' }, { style: 'temple' }, { style: 'cave' }]) {
    const l = g.make(PLANS.L, o), [x, , z] = door(l, -2.5), out = door(l, 7); await to(...out); const goal = h.pos.clone().set(x, 0, z); h.update = () => h.move(h.dirTo(goal)); for (let i = 0; i < 40 && !l.roomAt(h.pos); i++) await field.run(0.1); h.update = undefined; h.move(goal.set(0, 0, 0)); assert.ok(l.roomAt(h.pos), `${o.style}: walked in, not only to ${h.pos.toArray().map((v) => v.toFixed(1))}`)
    const c = l.rooms.reduce((a, b) => b.cells.length > a.cells.length ? b : a).center, high = l.front.high(c.x, c.z); assert.ok(high > l.origin.y + 2, o.style); await to(c.x, high + 1.5, c.z); await field.run(1.2); assert.ok(h.pos.y > l.origin.y + 2.2, `${o.style}: he stands on it, at ${h.pos.y.toFixed(2)} m`)
    const wall = l.cells.find((q) => q.kind === 'wall' && !l.inside(q.pos)).pos; await to(wall.x, l.front.high(wall.x, wall.z) + 0.3, wall.z); await field.run(0.8); assert.ok(h.pos.y > l.origin.y + 2 || Math.hypot(h.pos.x - wall.x, h.pos.z - wall.z) > 1, `${o.style}: who was inside before stays on the roof over its walls`); l.remove()
  } await to(60, 0, 60)
})
test('windows show the lamps behind them, and a yard lies under the sky', async () => {
  const g = await land(), l = g.make(['##=##=##+##=##', '#....#...#...#', '=....+YYY+...=', '#....#YYY#...#', '##=###YYY#####', '     #YYY#    ', '     ##+##    '], { rooms: { Y: 'courtyard' } }), H = l.front, yard = l.rooms.find((r) => r.theme === 'courtyard'), room = l.rooms.find((r) => r !== yard && H.panes.some((p) => p.room === r.id)), light = () => { const c = H.lightOf(H.panes.find((p) => p.room === room.id)); return c.r + c.g + c.b }
  assert.ok(light() > 0.3); for (const q of l.lamps) if (q.room === room.id) q.on = false; assert.equal(light(), 0); assert.equal(l.ceiling(yard.center), Infinity); assert.ok(l.ceiling(room.center) < 9); assert.ok(H.high(yard.center.x, yard.center.z) < 0, 'no roof over it'); l.remove()
})
test('a house on a land draws without a complaint by day and by night, near and far, and opens for whoever looks in from above', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 200, time: 'dusk', trees: 0.1 }); (g as any).l = g.level(${JSON.stringify(PLANS.L)}, { style: 'house', at: [0, 0], outside: { sign: 'Gate House', roof: 'thatch' } }); (g as any).h = g.character('knight_m', { pos: [0, 16], control: true })`)
  const seen = await s.eval(async (g) => { const { l, h } = g, H = l.front, o = l.origin, out = {}, look = async (d) => { g.camera.look([o.x + d, o.y + 6, o.z + d], [o.x, o.y + 2, o.z], 50); await __geco.run(0.3); __geco.draw() }; await look(14); out.near = H.stills.root.visible; out.glow = H.glass.sun.x; await look(120); out.far = [H.stills.root.visible, H.distant.visible]; const c = l.rooms[0].center; h.pos.set(c.x, c.y + 0.1, c.z); g.camera.follow(h, 'iso'); await __geco.run(1.5); __geco.draw(); out.above = l.above; out.lid = H.stills.drawn.filter((d) => d.top).some((d) => d.mesh.visible); return out })
  assert.deepEqual(seen, { near: true, glow: seen.glow, far: [false, true], above: true, lid: false }); assert.ok(seen.glow > 0.6, 'windows glow at dusk'); assert.deepEqual(await s.errors(true), []); await s.close()
})
