// Levels as houses, seen from the land they stand on: closed over every plan, each with a face of its own, open to whoever walks in. Most of it needs no browser.
import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { bare } from '../tools/bare.mjs'
import { play } from './harness.mjs'

const STYLES = ['house', 'barn', 'tavern', 'manor', 'castle', 'dungeon', 'crypt', 'temple', 'cave', 'mine', 'sewer', 'winecellar', 'metro', 'asylum', 'hospital', 'office', 'school', 'lab', 'bunker', 'warehouse', 'plant', 'outpost', 'scifi', 'station', 'spaceship', 'toy']
const HUT = ['##=##', '#...#', '=...=', '#...#', '##+##'], PLANS = {
  L: ['###=##=###', '#..#.....#', '=..+.....=', '#..#.....#', '#####+#..#', '    =....#', '    #....=', '    ##+###'], U: ['###=####=###', '#..........#', '=..........=', '#...####...#', '#...#  #...#', '=...+  #...=', '#...#  #...#', '##=##  ##=##'],
  court: ['##=##+##=##', '#.........#', '=.........=', '#..#=+=#..#', '#..=   =..#', '+..+   +..=', '#..=   =..#', '#..#=+=#..#', '=.........=', '#.........#', '##=##=##=##'],
  step: [['##=###===###=##', '#....#...#....#', '=....+...+....=', '#....#.^.#....#', '##=###.^.###=##', '    #....#', '    ##+###'], ['    ##=####', '    #....#', '    =....=', '    #....#', '    #....#', '    ##=###']], over: [['  ##=##+##  ', '  #......#  ', '  =......=  ', '  ##=#####  '], ['####=##=####', '#..........#', '=..........=', '###=####=###']],
}
let field; after(() => field?.close())
/** A bare plane on which one house after the other is built. */
const land = async () => { field ??= await bare(`g.plane({ size: 900 }); const h: any = g.state.h = g.character('knight_m', { pos: [60, 60] }); g.state.names = ${JSON.stringify([...STYLES, 'village'])}; g.state.words = { outside: { walls: 'logs', roof: 'thatch', shape: 'hips' }, more: ['shingles', 'battlements'] }; (g as any).make = (map: any, o: any = {}) => g.level(map, { style: 'house', seed: 1, dress: 0, ...o }); void h`); return field.g }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** The triangles of what stands still, or of those whose mesh is wanted. */
const tris = (stills, want) => shape({ stills: { drawn: stills.drawn.filter((d) => want(d.mesh)) } }).T
/** All triangles of a house outside, and how many of them look another way than they are lit. */
function shape(H) {
  const T = []; let wrong = 0; const add = (A, B, C, n) => { const x = cross(sub(B, A), sub(C, A)); if (Math.hypot(...x) > 2e-7 && dot(x, n) < 0) wrong++; T.push(A, B, C) }
  for (const d of H.stills.drawn) { const G = d.mesh.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, I = G.index.array; for (const it of d.items) { const q = d.mesh._geometryInfo[it.geo[0]], m = it.still.m.elements, at = (i) => { const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; return [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]) }, nor = (i) => { const [x, y, z] = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]; return [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z) }
    for (let k = q.start ?? q.indexStart; k < (q.start ?? q.indexStart) + (q.count ?? q.indexCount); k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]], n = [nor(a), nor(b), nor(c)]; add(at(a), at(b), at(c), [0, 1, 2].map((e) => n[0][e] + n[1][e] + n[2][e])) } } }
  for (const m of H.hill?.meshes() ?? []) { const P = m.geometry.attributes.position.array, I = m.geometry.index.array, at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; for (let k = 0; k < I.length; k += 3) add(at(I[k]), at(I[k + 1]), at(I[k + 2]), [0, 1, 0]) } return { T, wrong }
}
/** How far a look goes from o along d before it meets the front of something; Infinity into the open. */
function look(T, o, d) {
  let best = Infinity; for (let k = 0; k < T.length; k += 3) {
    const A = T[k], B = T[k + 1], C = T[k + 2], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz; if (det < 1e-9) continue
    const x = o[0] - A[0], y = o[1] - A[1], z = o[2] - A[2], u = (x * px + y * py + z * pz) / det; if (u < 0 || u > 1) continue; const qx = y * uz - z * uy, qy = z * ux - x * uz, qz = x * uy - y * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue; const t = (vx * qx + vy * qy + vz * qz) / det; if (t > 0.02 && t < best) best = t
  } return best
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
  const n = field.errors(true).length; assert.equal(face({ at: [446, 0, 0] }), false); assert.match(field.errors(true).slice(n).join(), /the ground ends beside the house at \[446, 0\][\s\S]*outside: true/)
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
const STAIRS = {
  wall: [['##=####=##', '#........#', '=........=', '#.>>>....#', '##=##+##=#'], ['##=####=##', '#........#', '=........=', '#........#', '##=####=##']], hall: [['##=####=##', '#........#', '#..>>>...#', '=........=', '#........#', '##=##+##=#'], ['##=####=##', '#........#', '#........#', '=........=', '#........#', '##=####=##']],
}
test('from its rooms one sees the sky through windows and doors only, also beside and over the stairs', async () => {
  const g = await land(), holes = []; for (const [style, plan] of [['house', 'wall'], ['manor', 'hall'], ['castle', 'wall'], ['school', 'hall'], ['tavern', 'wall'], ['barn', 'hall']]) {
    const l = g.make(STAIRS[plan], { style }), H = l.front, T = [...shape(l).T, ...shape(H).T], out = (o, d) => [...H.panes.map((p) => [p.at, p.n, p.w, p.h]), ...l.doors.map((q) => [[q.pos.x, q.pos.y + q.tall / 2, q.pos.z], [Math.sin(q.yaw), 0, Math.cos(q.yaw)], q.width / 2, q.tall / 2])].some(([at, n, w, h]) => { const t = dot(sub(at, o), n) / dot(d, n), p = [0, 1, 2].map((k) => o[k] + d[k] * t); return t > 0 && Math.abs(p[1] - at[1]) < h + 0.2 && Math.hypot(p[0] - at[0], p[2] - at[2]) < w + 0.2 })
    for (const [i, c] of l.cells.filter((c) => c.kind === 'floor').entries()) if (i % 3 === 0) for (let k = 0; k < 16; k++) { const a = k * 0.3927 + i, up = [0.02, 0.35, -0.12, 0.9][k % 4], o = [c.pos.x, c.pos.y + 1.5, c.pos.z], d = [Math.sin(a), up, Math.cos(a)]; if (look(T, o, d) > 60 && !out(o, d)) holes.push(`${style}, storey ${c.floor}, column ${c.col}, row ${c.row}, towards ${d.map((v) => v.toFixed(1))}`) } l.remove()
  } assert.deepEqual(holes, [])
})
test('a landing round stairs is one room, and nobody gets a yard he did not ask for', async () => {
  const g = await land(); for (const style of ['house', 'manor', 'plant', 'outpost', 'asylum']) for (const seed of [1, 2, 3]) { const l = g.make(STAIRS.hall, { style, seed }); assert.equal(l.rooms.filter((r) => r.floor).length, 1, style); assert.ok(l.rooms.every((r) => !/yard$/.test(r.theme)), `${style} ${seed}: ${l.rooms.map((r) => r.theme)}`); l.remove() }
})
test('inside is under a ceiling: not on the roof, but up to the walls; a roof opens for whoever is under it, for his view alone', async () => {
  const g = await land(), l = g.make(HUT, { style: 'house' }), room = l.rooms[0], c = room.center, top = l.front.high(c.x, c.z), roof = l.origin.y + l.size.h - 0.1, { h } = g.state, rig = g.render.rigs[0], side = l.cells.find((q) => q.kind === 'wall' && q.row > 0 && q.row < 4 && !l.cells.some((n) => n.kind === 'window' && n.col === q.col && n.row === q.row)).pos, edge = [c.x + Math.sign(side.x - c.x) * (Math.abs(side.x - c.x) - l.skin.thick / 2 - 0.05), c.y, side.z]
  assert.ok(l.inside(c)); assert.equal(l.roomAt(edge), room, 'who leans on a wall is still in the room'); assert.equal(l.inside([c.x, top + 0.1, c.z]), false); assert.equal(l.roomAt([c.x, top + 0.1, c.z]), undefined)
  g.camera.follow(h, 'iso'); const at = (x, y, z) => { h.pos.set(x, y, z); h._snap(); rig.three.position.set(x + 9, y + 14, z + 9); return l.opens({ rig, from: rig.three.position }, roof) }
  assert.deepEqual([at(c.x, c.y + 0.05, c.z), at(c.x, top + 0.05, c.z), at(c.x + 30, 0.05, c.z)], [true, false, false]); g.camera.follow(h, 'third'); assert.equal(at(c.x, c.y + 0.05, c.z), false, 'whoever is followed closely keeps it'); at(60, 0, 60); l.remove()
})
test('panes stop who runs and the eye behind him, not shots and looks', async () => {
  const g = await land(), l = g.make(HUT, { style: 'office' }), p = l.front.panes.find((q) => q.room >= 0), from = [p.at[0] - p.n[0], p.at[1], p.at[2] - p.n[2]], { h } = g.state; assert.ok(!g.physics.ray(from, { x: p.n[0], y: 0, z: p.n[2] }, { max: 3 }), 'a shot goes through')
  h.pos.set(from[0], l.origin.y + 1, from[2]); h.vel.set(0, 0, 0); h._snap(); h.update = () => h.move({ x: p.n[0], y: 0, z: p.n[2] }, { run: true }); for (let i = 0; i < 12; i++) { if (i === 3) h.jump?.(); await field.run(0.1) } h.update = undefined; h.move({ x: 0, y: 0, z: 0 }); assert.ok(l.inside(h.pos), 'he is still in the room'); h.pos.set(60, 0, 60); h._snap(); l.remove()
})
test('stairs of the top storey lead through a door on to a flat roof', async () => {
  const g = await land(), { h } = g.state; for (const [style, o] of [['castle', {}], ['house', { outside: { roof: 'flat' } }]]) {
    const l = g.make(['#=##=##=#', '#.......#', '#.>>>...#', '#.......#', '##=#+#=##'], { style, ...o }), a = l.find('>')[0], roof = l.front.high(l.rooms[0].center.x, l.rooms[0].center.z - l.cell); h.pos.set(a.x - l.cell * 0.8, a.y + 0.05, a.z); h.vel.set(0, 0, 0); h._snap(); h.update = () => h.move({ x: 1, y: 0, z: 0 }); for (let i = 0; i < 30 && h.pos.y < roof - 0.3; i++) await field.run(0.4); h.update = undefined; h.move({ x: 0, y: 0, z: 0 })
    assert.ok(Math.abs(h.pos.y - roof) < 0.35 && !l.inside(h.pos), `${style}: he stands on the roof at ${roof.toFixed(1)} m, not at ${h.pos.y.toFixed(1)}`); h.pos.set(60, 0, 60); h._snap(); l.remove()
  }
})
test('what a sign says can be read from the place before the door', async () => {
  const g = await land(), bad = []; for (const [i, style] of ['house', 'tavern', 'manor', 'castle', 'crypt', 'asylum', 'scifi', 'bunker', 'temple', 'office', 'barn'].entries()) for (const porch of i % 2 ? ['porch', 'hood'] : [undefined]) {
    const l = g.make(PLANS.L, { style, seed: i + 1, outside: { sign: 'The Gilded Goose', ...(porch && { porch }) } }), H = l.front, W = tris(H.stills, (m) => H.words.includes(m.material.map)), T = shape(H).T, e = l.entrance, eye = [e.x - Math.sin(e.yaw) * 6, e.y + 1.7, e.z - Math.cos(e.yaw) * 6], lo = [0, 1, 2].map((k) => Math.min(...W.map((q) => q[k]))), hi = [0, 1, 2].map((k) => Math.max(...W.map((q) => q[k])))
    let seen = 0; for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const v of [0.3, 0.7]) { const p = [lo[0] + (hi[0] - lo[0]) * u, lo[1] + (hi[1] - lo[1]) * v, lo[2] + (hi[2] - lo[2]) * u], d = sub(p, eye), far = Math.hypot(...d); if (look(T, eye, d.map((x) => x / far)) > far - 0.12) seen++ } if (!W.length || seen < 9) bad.push(`${style} ${porch ?? ''}: ${W.length ? `${seen} of 10 places` : 'no sign'}`); l.remove()
  } assert.deepEqual(bad, [])
})
test('towers stand round their corner, out of the rooms; when the lamps of a room are out, the light they had thrown goes too', async () => {
  const g = await land(), l = g.make(HUT, { style: 'manor', outside: { towers: 4 } }), T = shape(l.front).T, c = l.rooms[0]; for (let i = 0; i < T.length; i += 3) { const m = [0, 1, 2].map((k) => (T[i][k] + T[i + 1][k] + T[i + 2][k]) / 3); assert.ok(!(m[0] > c.min.x + 0.12 && m[0] < c.max.x - 0.12 && m[2] > c.min.z + 0.12 && m[2] < c.max.z - 0.12 && m[1] > l.origin.y + 0.1 && m[1] < l.origin.y + l.tallOf(c) - 0.1), `something of its outside stands in the room at ${m.map((v) => v.toFixed(1))}`) }
  l.light.dim(1); assert.equal(l.light.left[c.id], 1); for (const q of l.lamps) if (q.room >= 0) q.on = false; l.light.dim(2); assert.ok(l.light.left[c.id] < 0.7, `${l.light.left[c.id]} of its soft light is left`); l.remove()
})
test('turned by quarters a house is the same one: its places, its stairs, its main door and who stands before it', async () => {
  const g = await land(); for (let q = 0; q < 4; q++) { const l = g.make([['##=#=##', '#.....#', '#..v..#', '#..v..#', '#.L...#', '##=+###'], ['##=#=##', '#.....#', '#.....#', '#.....#', '#.....#', '##=#=##']], { rot: q * Math.PI / 2, rooms: { L: 'living' } }), e = l.entrance, front = [Math.sin(q * Math.PI / 2), Math.cos(q * Math.PI / 2)], { x, z } = l.origin
    assert.ok(l.find('L')[0].distanceTo(l.at(2, 4)) < 1e-6); assert.ok((e.x - x) * front[0] + (e.z - z) * front[1] > 4, `turn ${q}: the way in is on the front`); assert.ok(Math.sin(e.yaw) * front[0] + Math.cos(e.yaw) * front[1] < -0.99, 'and one looks at it'); assert.equal(l.at(3, 4, 1).y > 2, true); l.remove() }
  assert.throws(() => g.make(HUT, { rot: NaN }), /rot" is NaN/)
})
test('on a land: neighbours lift no earth into a house, trails lead round it to its door, and nothing of it stays when it goes', async () => {
  const s = await bare(`g.level(['####', '#..#', '##+#'], { style: 'house', at: [40, 0, 40], outside: false }); g.world({ biome: 'meadow', size: 170, seed: 'd', trees: 0.3 }); g.state.names = ['house']; (g as any).make = (map: any, o: any = {}) => g.level(map, { style: 'house', seed: 1, dress: 0, ...o })`), { g } = s, M = ['#=##=##=#', '#...#...#', '=...+...=', '#...#...#', '##+###=##'], W = g.land
  assert.match(s.errors(true).join(), /g\.world\(\) came after g\.level\(\)[\s\S]*Call g\.world\(\) first/); const earth = (l) => Math.max(...l.cells.filter((c) => c.room).map((c) => g.terrainHeight(c.pos.x, c.pos.z) - c.pos.y)), was = W.plants.taken.length
  const a = g.make(M, { at: [-26, -4], outside: { green: 1 } }), { w, d } = a.size, { x, z } = a.origin, e = a.entrance; let path = 0; for (let i = 0; i < 160; i++) { const f = i / 40, k = Math.floor(f), u = (f - k) * 2 - 1, p = k === 0 ? [x + u * w / 2, z + d / 2 + 0.8] : k === 1 ? [x + w / 2 + 0.8, z + u * d / 2] : k === 2 ? [x - u * w / 2, z - d / 2 - 0.8] : [x - w / 2 - 0.8, z - u * d / 2]; if (Math.hypot(p[0] - e.x, p[1] - e.z) > 4 && W.surface(...p) === 'path') path++ } assert.ok(path < 5, `trails touch ${path} of 160 places at its walls`); assert.equal(W.surface(e.x, e.z), 'path')
  const more = [[-8, -6], [-26, 14], [-42, -4]].map((at, i) => g.make(['#=##=##', '#.....#', '=.....=', '##+####'], { at, seed: i + 2 })); for (const l of [a, ...more]) assert.ok(earth(l) < 0, `${earth(l).toFixed(2)} m of earth in a room`); assert.ok(a.front.planted.length > 3); const own = [...a.front.planted]; a.remove(); assert.ok(own.every((t) => t.gone)); void was; s.close()
})
test('houses of a city that one can enter have faces, and a game that names nothing else has all they are made of', async () => {
  const s = await bare(`g.plane({ size: 300 }); g.state.l = g.building({ style: 'city', enterable: true, at: [0, -20], size: [14, 11], floors: 2 })`), l = s.g.state.l; assert.deepEqual(s.errors(true), []); assert.equal(l.homes.length, 1); assert.equal(l.homes[0].look.roof.form, 'flat'); const { T, wrong } = shape(l.front); assert.equal(wrong, 0); assert.equal(open(l, T), 0); s.close()
})
test('houses, stalls and carts of the library are solid as one sees them, and the catalogue has what their plans give now', async () => {
  const { solids, off } = await import('../pipeline/solids.mjs'), at = new URL('../assets/catalog/models-hero.json', import.meta.url), { assets } = JSON.parse(fs.readFileSync(at, 'utf8')), all = await solids(); assert.equal(all.size, 30)
  const lots = [...fs.readFileSync(new URL('../engine/world/level/styles.ts', import.meta.url), 'utf8').matchAll(/houses: \[([^\]]+)\]/g)].flatMap((m) => m[1].match(/\w+/g)); assert.ok(lots.length > 20); for (const name of lots) assert.ok(all.has(name), `${name} stands in streets and has no pieces`)
  for (const [name, list] of all) { const { solid } = assets[`model:${name}`]; assert.deepEqual(solid, list, `${name}: node pipeline/solids.mjs writes its pieces anew`); if (!/house|build|tavern|chapel|smithy|stable|mill|tower/.test(name)) continue
    for (const [i, r] of (await off(name, list, () => {})).entries()) assert.ok(r.low > -0.32 && r.high < 0.28 && r.air < 0.13 && r.gone < 0.11, `${name} from ${i ? 'the sides' : 'above'}: ${JSON.stringify(r)}`) }
})
test('every house of a city is solid where it stands, also one that nobody has made pieces for', async () => {
  const s = await bare(`delete (g.assets.model('building_depot', 'test').meta as any).solid; g.state.c = g.city({ blocks: [4, 4], seed: 2, cars: 0, people: 0 }); g.character('casual_f_3', { control: true, pos: g.state.c.start })`), { g } = s, c = g.state.c, P = g.physics; await s.tick(2); assert.deepEqual(s.errors(true), []); const kinds = new Set(c.masses.map((m) => m.model)); assert.ok(kinds.has('building_brick_small') && kinds.has('building_depot') && kinds.size > 6, [...kinds].join())
  for (const m of c.masses) { const k = Math.cos(m.yaw), n = Math.sin(m.yaw), at = (x, y, z) => ({ x: m.at.x + (x * k + z * n) * m.scale.x, y: m.at.y + y, z: m.at.z + (z * k - x * n) * m.scale.x }), q = P.world.projectPoint(at(0, 1.2, -1.5), true); assert.ok(q.isInside, `${m.model} at ${m.at.x.toFixed()}, ${m.at.z.toFixed()} is hollow`) } s.close()
})
test('in a village of the library roofs carry, eaves hold hands, walls and shut doors stop; lamps and doors stand clear of all houses, and whoever goes from door to door arrives', async () => {
  const s = await bare(`g.plane({ size: 400 }); g.state.v = g.village({ houses: 13, seed: 4, models: ['house_1', 'chapel', 'house_4', 'smithy', 'house_small_2', 'stable', 'tavern', 'house_2'] }); g.character('adventurer_f', { control: true, skills: true, pos: [150, 150] }); g.state.folk = Array.from({ length: 10 }, (_, i) => g.character('knight_m', { pos: [Math.sin(i) * 6, Math.cos(i) * 6] }))`, { config: `controls: ['jump', 'sprint', 'crouch']` }), { g } = s, { v, folk } = g.state, h = g.player.entity, i = g.player.input, P = g.physics, one = (n) => v.houses.find((x) => x.name === n)
  const put = async (e, x, y, z, steps = 40) => { const p = e.local(x, 0, z); i.set({ move: [0, 0], hold: [] }); h.pos.set(p.x, y, p.z); h.vel.set(0, 0, 0); h._snap(); await s.tick(steps) }, push = async (e, x, z, steps) => { const a = e.local(0, 0, 0), b = e.local(x, 0, z), l = Math.hypot(b.x - a.x, b.z - a.z); i.set({ dir: { x: (b.x - a.x) / l, z: (b.z - a.z) / l } }); await s.tick(steps) }
  const own = (e) => { const c = Math.cos(e.yaw), n = Math.sin(e.yaw), x = h.pos.x - e.pos.x, z = h.pos.z - e.pos.z; return [x * c - z * n, h.pos.y, x * n + z * c] }
  // On the ridge of a house and of its wing, on the nave of the chapel: there he stands, and nowhere else.
  for (const [name, x, z, high] of [['house_1', 0, 0, 10.8], ['house_4', 0, 0, 10.8], ['house_4', 5.5, 1, 6.65], ['chapel', 0, -2, 10.8], ['tavern', 0, 0, 11.95]]) { await put(one(name), x, high + 0.6, z); const [, y] = own(one(name)); assert.ok(h.grounded && Math.abs(y - high) < 0.25, `${name} at ${x}, ${z}: he stands at ${y.toFixed(2)}, its ridge is at ${high}`) }
  // Into the side of the wing of house_4, and into the shut doors of the chapel.
  await put(one('house_4'), 9, 0.1, 0.7); await push(one('house_4'), -1, 0, 100); assert.ok(own(one('house_4'))[0] > 7.2 && own(one('house_4'))[0] < 7.8, `at the wing: ${own(one('house_4'))}`)
  await put(one('chapel'), 0, 0.1, 11.5); await push(one('chapel'), 0, -1, 100); assert.ok(own(one('chapel'))[2] > 8.2, `at the doors of the chapel: ${own(one('chapel'))}`)
  // Past the eaves with the stick at the house: his hands are where the roof ends, and with it held he is up on the tiles.
  await put(one('house_small_2'), 3.62, 1.5, 0.5, 0); h.vel.y = 1; let held = 0; const e = one('house_small_2'), b = e.local(-1, 0, 0); i.set({ dir: { x: b.x - e.pos.x, z: b.z - e.pos.z } }); for (let n = 0; n < 50; n++) { await s.tick(1); if (['hang', 'pull'].includes(h.doing)) held = Math.max(held, h.skills.by.b.brim) } assert.ok(Math.abs(held - 2.8) < 0.12, `his hands are at ${held}`); await s.tick(40); assert.ok(h.pos.y > 3 && h.grounded, `then he is at ${own(e)}`)
  i.set({ dir: { x: 0, z: 0 } }); h.pos.set(150, 0, 150); const by = (x, y, z) => { const q = P.world.projectPoint({ x, y, z }, true, P.R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, (c) => v.houses.includes(P.owners.get(c.handle))); return q.isInside ? 0 : Math.hypot(q.point.x - x, q.point.y - y, q.point.z - z) }
  for (const d of v.doors) assert.ok(by(d.x, 0.9, d.z) > 0.4, `the place before a door is ${by(d.x, 0.9, d.z).toFixed(2)} m from a wall`); const lamps = [...g.entities].filter((e) => e.is('lamp')); assert.ok(lamps.length > 9); for (const { pos: p } of lamps) assert.ok(by(p.x, 0.9, p.z) > 0.35)
  let trips = 0, came = 0; folk.forEach(async (c, k) => { for (let n = k; ; n += 3) { trips++; if (await c.goTo(v.doors[n % v.doors.length], { near: 1.2, seconds: 40 })) came++ } }); await s.tick(60 * 30); assert.ok(came > 30 && trips - came <= folk.length, `${came} of ${trips} ways were gone to their end`); assert.deepEqual(s.errors(true), []); s.close()
})
