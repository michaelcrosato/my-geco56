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
  const look = async (i) => { await s.eval((g, i) => { const r = g.state.l.rooms.find((r) => r.theme === i); g.camera.look([r.min.x + 0.8, 1.6, r.min.z + 0.8], [r.max.x, 1, r.max.z], 70); g.render.pipeline.cut?.() }, i); await s.run(1.5); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), m = [0, 0, 0]; for (let k = 0; k < data.length; k += info.channels) for (let c = 0; c < 3; c++) m[c] += data[k + c]; return m.map((v) => v * info.channels / data.length) }
  const [r, g, b] = await look('greenhouse'); assert.ok(r > g * 1.25 && b > g * 1.1, `grow light is magenta: ${[r, g, b].map(Math.round)}`)
  const c = await look('coldstore'); assert.ok(c[2] > c[0] * 1.2, `the cold store is blue: ${c.map(Math.round)}`); const e = await look('genshed'); assert.ok(e[0] > e[2] * 1.5, `the generator hall glows: ${e.map(Math.round)}`)
  await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.6); const d = await look('comms'); assert.ok(d[0] > 3, `red lamps burn: ${d.map(Math.round)}`); assert.equal(await s.eval((g) => g.state.l.light.isOut), true); assert.deepEqual(await s.errors(), []); await s.close()
})
