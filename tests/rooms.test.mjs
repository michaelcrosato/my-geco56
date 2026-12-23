// Rooms that are all different places: heights, surfaces, landmarks, places outside, red lamps when the power is gone.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const MAP = `
  ################
  #A...#B...#C...#
  #....#....#....#
  #....#....#....#
  ##+####+####+###
  #S.............#
  ##+####+####+###
  #D...#E...#F...#
  #....#....#....#
  #....#....#....#
  ################`
const KINDS = { asylum: ['bathhall', 'morgue', 'isolation', 'oratory', 'laundry', 'courtyard'], bunker: ['shaft', 'garage', 'grotto', 'cinema', 'command', 'holding'], outpost: ['snowyard', 'coldstore', 'greenhouse', 'messhut', 'genshed', 'comms'], plant: ['boilers', 'controls', 'pumps', 'roofyard', 'valves', 'switchroom'], manor: ['library_old', 'attic', 'music', 'banquet', 'nursery', 'scullery'] }
const level = (style, rooms, more = '') => `const l = g.state.l = g.level(\`${MAP}\`, { style: '${style}', seed: 5, legend: { S: 'mark' }, rooms: { ${rooms.map((r, i) => `${'ABCDEF'[i]}: '${r}'`).join(', ')} }${more} })`

test('every kind of room has walls, a ceiling and a height of its own, and one can neither jump through its ceiling nor bump into another', async () => {
  for (const [style, rooms] of Object.entries(KINDS)) {
    const s = await play(level(style, rooms)); await s.run(0.2)
    const r = await s.eval((g) => { const l = g.state.l; return l.rooms.filter((r) => r.kind === 'room').map((r) => { const p = l.shell.paint(r.id), hit = g.physics.ray([r.center.x + 0.9, 0.05 + l.tallOf(r) - 0.6, r.center.z + 0.9], { x: 0, y: 1, z: 0 }, { max: 3 }); return { theme: r.theme, tall: l.tallOf(r), face: JSON.stringify([p.wall, p.ceil]), gap: hit ? Math.abs(hit.point.y - l.tallOf(r)) : 9 } }) })
    assert.equal(new Set(r.map((q) => q.face)).size, 6, `${style}: two rooms look alike`); assert.ok(new Set(r.map((q) => q.tall)).size >= 4, `${style}: heights ${r.map((q) => q.tall)}`)
    for (const q of r) assert.ok(q.gap < 0.75, `${style} ${q.theme}: the ceiling is ${q.gap.toFixed(2)} m from where it is drawn`)
    assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('rooms of one kind beside each other are painted differently; tall and roof of the game win', async () => {
  const s = await play(level('hospital', ['ward', 'ward', 'ward', 'ward', 'ward', 'ward'])); await s.run(0.1)
  const same = await s.eval((g) => { const l = g.state.l, face = (r) => { const p = l.shell.paint(r.id); return JSON.stringify([p.wall, p.ceil]) }, row = l.rooms.filter((r) => r.kind === 'room').sort((a, b) => a.center.z - b.center.z || a.center.x - b.center.x); return [[0, 1], [1, 2], [3, 4], [4, 5]].filter(([a, b]) => face(row[a]) === face(row[b])).length }); assert.equal(same, 0); await s.close()
  const o = await play(level('asylum', ['bathhall', 'morgue', 'isolation', 'records', 'dayroom', 'operating'], ', tall: 3.4')); await o.run(0.1); assert.deepEqual([...new Set(await o.eval((g) => g.state.l.rooms.map((r) => g.state.l.tallOf(r))))], [3.4]); await o.close()
})
test('a room of any realistic place can be named in every other one, and a wrong name is told which there are', async () => {
  const s = await play(level('station', ['greenhouse', 'grotto', 'shaft', 'crew', 'bridge', 'mess'])); await s.run(0.2); assert.deepEqual(await s.errors(), []); await s.close()
  const w = await play(level('plant', ['greenhose', 'pumps', 'pumps', 'pumps', 'pumps', 'pumps'])); assert.match((await w.errors()).join(' '), /greenhouse/); await w.close()
})
test('palettes differ in the picture, and without power red lamps take the place of the others', async () => {
  const s = await play(level('outpost', KINDS.outpost), { config: "look: 'horror'", sees: true, page: { width: 320, height: 180 } }); await s.run(0.3)
  const look = async (i) => { await s.eval((g, i) => { const r = g.state.l.rooms.find((r) => r.theme === i); g.camera.look([r.min.x + 0.8, 2.2, r.min.z + 0.8], [r.max.x, 1, r.max.z], 70); g.render.pipeline.cut?.() }, i); await s.run(1.5); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), m = [0, 0, 0]; for (let k = 0; k < data.length; k += info.channels) for (let c = 0; c < 3; c++) m[c] += data[k + c]; return m.map((v) => v * info.channels / data.length) }
  const [r, g, b] = await look('greenhouse'); assert.ok(r > g * 1.25 && b > g * 1.1, `grow light is magenta: ${[r, g, b].map(Math.round)}`)
  const c = await look('coldstore'); assert.ok(c[2] > c[0] * 1.2, `the cold store is blue: ${c.map(Math.round)}`); const e = await look('genshed'); assert.ok(e[0] > e[2] * 1.5, `the generator hall glows: ${e.map(Math.round)}`)
  await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.6); const d = await look('comms'); assert.ok(d[0] > 3, `red lamps burn: ${d.map(Math.round)}`); assert.equal(await s.eval((g) => g.state.l.light.isOut), true); assert.deepEqual(await s.errors(), []); await s.close()
})

const HAS = (style, has, more = '') => `const l = g.state.l = g.level(\`${MAP}\`, { style: '${style}', seed: 5, legend: { S: 'mark' }, rooms: { A: 'genshed', B: 'greenhouse', C: 'comms', D: 'leader', E: 'wetlab', F: 'stores' }, has: ${JSON.stringify(has)}${more} })`
test('a room has what the game asks for, one can stand before it, and what lies on tables neither floats nor sinks in', async () => {
  const s = await play(HAS('outpost', { A: ['real_generator', 'real_radio_field', 'real_fuse_box', 'real_television'], C: ['real_bed_iron', 'real_desk_metal', 'real_payphone'] })); await s.run(0.1); assert.deepEqual(await s.errors(), [])
  const r = await s.eval((g) => { const l = g.state.l, find = (n, room) => { const t = l.thing(n, { room }), f = t.front, b = t.base ?? t; return { n: t.name, theme: t.room.letter ?? l.roomAt(l.find(room)[0]) === t.room, gap: Math.hypot(f.x - b.pos.x, f.z - b.pos.z) - b.size[2] / 2, free: l.free(f, 0.3) } }
    const on = l.things.filter((t) => t.base).map((t) => { const b = t.base; return { n: t.name, b: b.name, y: t.pos.y - b.pos.y, h: b.size[1], out: Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) - Math.hypot(b.size[0], b.size[2]) / 2 } })
    return { found: [...['generator', 'radio', 'fuse box', 'tv'].map((n) => find(n, 'A')), ...['bed', 'desk', 'telephone'].map((n) => find(n, 'C'))], on, all: l.things.length } })
  for (const f of r.found) { assert.ok(f.theme, `${f.n} stands in another room`); assert.ok(f.free && f.gap < 1.3, `one can stand before ${f.n}: ${f.gap.toFixed(2)} m`) }
  assert.ok(r.on.length > 25, `${r.on.length} things lie on others`); for (const t of r.on) assert.ok(t.y > 0.1 && t.y <= t.h + 0.02 && t.out < 0.02, `${t.n} on ${t.b}: ${JSON.stringify(t)}`); await s.close()
})
test('a thing is found by a word, used, lifted out and taken away; wrong names are told what there is', async () => {
  const s = await play(HAS('bunker', { A: ['real_generator', 'real_radio_field'] }) + `; const h = g.character('ranger_f', { pos: l.find('S')[0], control: true }); g.state.h = h; g.use(l.thing('radio', { room: 'A' }), { label: 'Listen', run: () => { g.state.heard = true } })`, { config: "controls: ['interact']" }); await s.run(0.1)
  const r = await s.eval((g) => { const l = g.state.l, gen = l.thing('generator', { room: 'A' }), desk = l.thing('radio', { room: 'A' }).base, n = l.things.length, held = desk.holds.length, lamp = desk.holds.find((t) => t.lamp)?.lamp, at = desk.pos.clone(), o = gen.object; const near = l.thing('lamp', { near: l.find('B')[0] }); desk.take(); return { gone: n - l.things.length, held, off: !lamp || !lamp.on, free: l.free(at, 0.2), own: o.parent === g.scene, near: near.name, at: at.toArray() } })
  assert.equal(r.gone, r.held + 1); assert.ok(r.held >= 1 && r.off && r.free && r.own, JSON.stringify(r)); assert.match(r.near, /lamp/); await s.run(0.1); assert.equal(await s.eval((g, [x, , z]) => !!g.physics.ray([x, 1.4, z], { x: 0, y: -1, z: 0 }, { max: 1.2 }), r.at), false, 'nothing is left to bump into'); assert.deepEqual(await s.errors(), []); await s.close()
  for (const [code, say] of [["l.thing('throne', { room: 'A' })", /throne[\s\S]*genshed[\s\S]*real_generator/], ["l.thing('radio', { room: 'Z' })", /no room 'Z'/]]) { const w = await play(HAS('bunker', { A: ['real_generator'] }) + '; ' + code); assert.match((await w.errors()).join(' '), say); await w.close() }
  const w = await play(HAS('bunker', { A: ['real_generater'] })); assert.match((await w.errors()).join(' '), /real_generator/); await w.close(); const q = await play(HAS('bunker', { Q: ['real_generator'] })); assert.match((await q.errors()).join(' '), /no "Q"/); await q.close()
})
test('the seed decides what lies where, the picture quality does not', async () => {
  const names = async (seed, quality) => { const s = await play(HAS('asylum', {}, `, seed: ${seed}`).replace('seed: 5, ', ''), { tool: { quality } }); await s.run(0.1); const r = await s.eval((g) => g.state.l.things.map((t) => `${t.name} ${t.pos.x.toFixed(3)} ${t.pos.y.toFixed(3)} ${t.pos.z.toFixed(3)}`).join()); await s.close(); return r }
  const [a, b, c] = [await names(1, 'high'), await names(1, 'low'), await names(2, 'low')]; assert.equal(a, b); assert.notEqual(a, c)
})
test('twelve furnished rooms stay within what a phone can draw', async () => {
  for (const style of ['asylum', 'plant', 'outpost']) { const s = await play(level(style, KINDS[style]), { page: { width: 640, height: 360 } }); await s.run(0.2); const most = await s.eval((g) => { let c = 0, t = 0, at = ''; for (const r of g.state.l.rooms) for (const k of [0, 1]) { const a = k ? r.max : r.min, b = k ? r.min : r.max; g.camera.look([a.x + (k ? -0.6 : 0.6), 1.6, a.z + (k ? -0.6 : 0.6)], [b.x, 1, b.z], 74); window.__geco.run(0.1); for (let q = 0; q < 8; q++) window.__geco.draw(); const i = g.render.gl.info.render; c = Math.max(c, i.calls); if (i.triangles > t) { t = i.triangles; const m = {}; for (const d of g.state.l.stills.drawn) for (const q of d.items) if (q.shown) { const n = g.state.l.things.find((x) => x.stills.includes(q.still))?.name ?? 'walls'; m[n] = (m[n] ?? 0) + q.still.shape.lods[Math.min(q.lod, q.still.shape.lods.length - 1)].index.count / 3 } at = `${r.theme}: ${Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${Math.round(v / 1000)}k`).join(', ')}` } } return [c, t, at] }); assert.ok(most[0] < 120 && most[1] < 125000, `${style}: ${most[0]} draw calls, ${most[1]} triangles in ${most[2]}`); await s.close() }
})
