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
test('no room swims in a colour, with power or without; red lamps take the place of the others', async () => {
  const s = await play(level('outpost', KINDS.outpost), { config: "look: 'horror'", sees: true, page: { width: 320, height: 180 } }); await s.run(0.3)
  const look = async (i) => { await s.eval((g, i) => { const r = g.state.l.rooms.find((r) => r.theme === i); g.camera.look([r.min.x + 0.8, 2.2, r.min.z + 0.8], [r.max.x, 1, r.max.z], 70); g.render.pipeline.cut?.() }, i); await s.run(1.5); const { data, info } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), m = [0, 0, 0]; for (let k = 0; k < data.length; k += info.channels) for (let c = 0; c < 3; c++) m[c] += data[k + c]; return m.map((v) => v * info.channels / data.length) }
  for (const room of ['coldstore', 'genshed', 'comms', 'messhut']) { const c = await look(room), most = Math.max(...c); assert.ok(most > 8, `${room} is black`); assert.ok(Math.min(...c) > most * 0.5, `${room} swims in a colour: ${c.map(Math.round)}`) }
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
test('nothing hangs in anything else on a wall, and no picture comes twice into a room', async () => {
  const s = await play(`const FLAT = /picture|portrait|poster|postcards|clock|(white|black|notice_|wall_)board|first_aid|payphone|screen_wall|kitchen_wall|wall_(number|sign|plan|hooks|dial|switch)/; g.state.styles = ['house', 'office', 'school', 'hospital', 'lab', 'manor']
    g.state.walls = (style, seed) => { const l = g.level(\`${MAP.replace(/[A-Z]/g, '.')}\`, { style, seed }), bad = []; let n = 0
      for (const r of l.rooms) { const on = l.things.filter((t) => t.room === r && !t.base && FLAT.test(t.name)).map((t) => ({ name: t.name, box: new THREE.Box3().setFromObject(l.lift(t)) })); n += on.length
        on.forEach((a, i) => { for (const b of on.slice(i + 1)) { if (a.box.intersectsBox(b.box)) bad.push(r.theme + ': ' + a.name + ' in ' + b.name); if (r.kind === 'room' && a.name === b.name && /picture|portrait|poster|postcards/.test(a.name)) bad.push(r.theme + ': ' + a.name + ' twice') } }) }
      const each = n / l.rooms.length; l.remove(); return { bad, each } }`)
  for (const style of await s.eval((g) => g.state.styles)) for (const seed of [1, 2, 3]) { const r = await s.eval((g, [style, seed]) => g.state.walls(style, seed), [style, seed]); assert.deepEqual(r.bad, [], `${style}, seed ${seed}`); assert.ok(r.each > 3, `${style}, seed ${seed}: ${r.each.toFixed(1)} things on the walls of a room`) }
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('a thing is found by a word, used, lifted out and taken away; wrong names are told what there is', async () => {
  const s = await play(HAS('bunker', { A: ['real_generator', 'real_radio_field'] }) + `; const h = g.character('ranger_f', { pos: l.find('S')[0], control: true }); g.state.h = h; g.use(l.thing('radio', { room: 'A' }), { label: 'Listen', run: () => { g.state.heard = true } })`, { config: "controls: ['interact']" }); await s.run(0.1)
  const r = await s.eval((g) => { const l = g.state.l, gen = l.thing('generator', { room: 'A' }), desk = l.thing('radio', { room: 'A' }).base, n = l.things.length, held = desk.holds.length, lamp = desk.holds.find((t) => t.lamp)?.lamp, at = desk.pos.clone(), o = gen.object; const near = l.thing('lamp', { near: l.find('B')[0] }); desk.take(); return { gone: n - l.things.length, held, off: !lamp || !lamp.on, free: l.free(at, 0.2), own: o.parent === g.scene, near: near.name, at: at.toArray() } })
  assert.equal(r.gone, r.held + 1); assert.ok(r.held >= 1 && r.off && r.free && r.own, JSON.stringify(r)); assert.match(r.near, /lamp/); await s.run(0.1); assert.equal(await s.eval((g, [x, , z]) => !!g.physics.ray([x, 1.4, z], { x: 0, y: -1, z: 0 }, { max: 1.2 }), r.at), false, 'nothing is left to bump into'); assert.deepEqual(await s.errors(), []); await s.close()
  for (const [code, say] of [["l.thing('throne', { room: 'A' })", /throne[\s\S]*genshed[\s\S]*real_generator/], ["l.thing('radio', { room: 'Z' })", /no room 'Z'/]]) { const w = await play(HAS('bunker', { A: ['real_generator'] }) + '; ' + code); assert.match((await w.errors()).join(' '), say); await w.close() }
  const w = await play(HAS('bunker', { A: ['real_generater'] })); assert.match((await w.errors()).join(' '), /real_generator/); await w.close(); const q = await play(HAS('bunker', { Q: ['real_generator'] })); assert.match((await q.errors()).join(' '), /no "Q"/); await q.close()
})
test('a device or a hiding place at a wall makes room on its own side of it only', async () => {
  const s = await play(level('bunker', KINDS.bunker), { config: "controls: ['interact']" }); await s.run(0.1)
  const r = await s.eval((g) => { const l = g.state.l, wrong = []; let n = 0; for (const [c, row] of [[1, 2], [4, 2], [6, 2], [9, 2], [11, 2], [14, 2], [1, 8], [4, 8], [6, 8], [9, 8], [11, 8]]) for (const make of [(at) => g.device('lever', { at }), (at) => g.hide({ at })]) { const was = l.things.filter((t) => t.here), room = l.roomAt(l.at(c, row)); make(l.at(c, row)); for (const t of was) if (!t.here && !t.base) { n++; if (t.room !== room) wrong.push(`${t.name} of ${t.room?.theme} for ${c}, ${row}`) } } return { wrong, n } })
  assert.deepEqual(r.wrong, []); assert.ok(r.n > 3, `${r.n} made room`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the seed decides what lies where, the picture quality does not', async () => {
  const names = async (seed, quality) => { const s = await play(HAS('asylum', {}, `, seed: ${seed}`).replace('seed: 5, ', ''), { tool: { quality } }); await s.run(0.1); const r = await s.eval((g) => g.state.l.things.map((t) => `${t.name} ${t.pos.x.toFixed(3)} ${t.pos.y.toFixed(3)} ${t.pos.z.toFixed(3)}`).join()); await s.close(); return r }
  const [a, b, c] = [await names(1, 'high'), await names(1, 'low'), await names(2, 'low')]; assert.equal(a, b); assert.notEqual(a, c)
})
test('twelve furnished rooms stay within what a phone can draw', async () => {
  for (const style of ['asylum', 'plant', 'outpost']) { const s = await play(level(style, KINDS[style]), { page: { width: 640, height: 360 } }); await s.run(0.2); const most = await s.eval((g) => { let c = 0, t = 0, at = ''; for (const r of g.state.l.rooms) for (const k of [0, 1]) { const a = k ? r.max : r.min, b = k ? r.min : r.max; g.camera.look([a.x + (k ? -0.6 : 0.6), 1.6, a.z + (k ? -0.6 : 0.6)], [b.x, 1, b.z], 74); window.__geco.run(0.1); for (let q = 0; q < 8; q++) window.__geco.draw(); const i = g.render.info; c = Math.max(c, i.calls); if (i.triangles > t) { t = i.triangles; const m = {}; for (const d of g.state.l.stills.drawn) for (const q of d.items) if (q.shown) { const n = g.state.l.things.find((x) => x.stills.includes(q.still))?.name ?? 'walls'; m[n] = (m[n] ?? 0) + q.still.shape.lods[Math.min(q.lod, q.still.shape.lods.length - 1)].index.count / 3 } at = `${r.theme}: ${Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${Math.round(v / 1000)}k`).join(', ')}` } } return [c, t, at] }); assert.ok(most[0] < 120 && most[1] < 125000, `${style}: ${most[0]} draw calls, ${most[1]} triangles in ${most[2]}`); await s.close() }
})

const ALL = { asylum: 'old_ward operating bathhall isolation records dispensary dayroom morgue', bunker: 'command barracks radio arsenal generators stores infirmary holding', outpost: 'bunkroom messhut wetlab comms coldshop coldstore genshed leader', plant: 'boilers controls pumps switchroom washroom foreman valves partstore', manor: 'drawing banquet master nursery library_old scullery attic music', hospital: 'ward surgery reception medstore waiting', office: 'desks meeting boss servers lounge archive', school: 'classroom library science staff canteen', house: 'living kitchen bedroom bathroom study dining', warehouse: 'racks loading workshop', lab: 'biolab servers medbay meeting', station: 'bridge cargo crew core armory medbay servers mess', spaceship: 'bridge cargo crew core armory medbay servers mess' }
test('every room of every realistic style is built from what its style alone packs', async () => {
  for (const [style, list] of Object.entries(ALL)) {
    const rooms = list.split(' '), map = `\n${'#'.repeat(rooms.length * 5 + 1)}\n#${rooms.map((_, i) => String.fromCharCode(65 + i) + '...').join('#')}#\n#${rooms.map(() => '....').join('#')}#\n#${rooms.map(() => '....').join('#')}#\n#${rooms.map(() => '#+##').join('#')}#\n#${'.'.repeat(rooms.length * 5 - 1)}#\n${'#'.repeat(rooms.length * 5 + 1)}`
    const s = await play(`g.state.l = g.level(\`${map}\`, { style: '${style}', seed: 3, rooms: { ${rooms.map((r, i) => `${String.fromCharCode(65 + i)}: '${r}'`).join(', ')} } })`); await s.run(0.1)
    assert.deepEqual(await s.errors(), [], style); const bare = await s.eval((g) => g.state.l.rooms.filter((r) => r.kind === 'room' && !g.state.l.things.some((t) => t.room === r)).map((r) => r.theme)); assert.deepEqual(bare, [], `${style}: rooms with nothing in them`); await s.close()
  }
})
const HALL = `\n${['#'.repeat(14), ...Array.from({ length: 6 }, (_, i) => i === 2 ? '#.....A......#' : '#............#'), '##+####+####+#', '#............#', '#'.repeat(14)].join('\n')}`
test('a hall has pillars and things to walk round in its middle, and ways through it', async () => {
  for (const [style, room] of [['outpost', 'messhut'], ['asylum', 'old_ward'], ['station', 'crew'], ['spaceship', 'medbay']]) {
    const s = await play(`g.state.l = g.level(\`${HALL}\`, { style: '${style}', seed: 4, rooms: { A: '${room}' } })`); await s.run(0.1); assert.deepEqual(await s.errors(), [])
    const r = await s.eval((g) => { const l = g.state.l, r = l.rooms.find((r) => r.kind === 'room'), mid = (p) => Math.abs(p.x - r.center.x) < r.size[0] * 0.36 && Math.abs(p.z - r.center.z) < r.size[1] * 0.32; let free = 0, all = 0; for (let x = r.min.x + 0.5; x < r.max.x; x += 0.5) for (let z = r.min.z + 0.5; z < r.max.z; z += 0.5) { all++; if (l.free([x, z], 0.4)) free++ } return { mid: l.things.filter((t) => t.room === r && !t.base && t.size[1] > 0.4 && mid(t.pos)).length, posts: l.posts.length, free: free / all } })
    assert.ok(r.mid >= 5, `${style} ${room}: ${r.mid} things in the middle`); assert.ok(r.free > 0.42, `${style} ${room}: only ${(r.free * 100).toFixed(0)} % is free`); if (style !== 'station' && style !== 'spaceship') assert.ok(r.posts >= 2, `${style}: ${r.posts} pillars`); await s.close()
  }
})
test('without power an old house has its oil lamps, and the night over a yard stays as bright as it was', async () => {
  const m = await play(level('manor', KINDS.manor)); await m.run(0.1); const lit = () => m.eval((g) => { const l = g.state.l; return l.rooms.filter((r) => !r.outside && l.lamps.some((q) => q.room === r.id && q.backup && q.on && q.live > 0.5)).length / l.rooms.filter((r) => !r.outside).length }); assert.equal(await lit(), 0); await m.eval((g) => { g.state.l.power = 0 }); await m.run(0.6); assert.ok(await lit() > 0.8, `${await lit()} of the rooms`); await m.close()
  const s = await play(level('plant', KINDS.plant), { config: "look: 'horror'", sees: true, page: { width: 320, height: 180 } }); await s.run(0.3)
  const sky = async () => { await s.eval((g) => { const r = g.state.l.rooms.find((r) => r.theme === 'roofyard'); g.camera.look([r.center.x, 4.6, r.center.z], [r.center.x + 1, 6.4, r.center.z], 50); g.render.pipeline.cut?.() }); await s.run(0.5); const { data } = await sharp(await s.page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return data.reduce((a, b) => a + b, 0) / data.length }
  const on = await sky(); await s.eval((g) => { g.state.l.power = 0 }); await s.run(0.6); const off = await sky(); assert.ok(off > 5 && off > on * 0.6 && off < on * 1.6, `${on.toFixed(1)} with power, ${off.toFixed(1)} without`); await s.close()
})
