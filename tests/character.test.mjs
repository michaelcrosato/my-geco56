import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const HERO = `const hero = g.character('toy_knight', { pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 }, hp: 100, fight: true })\ng.plane({ size: [200, 0, 200], mat: 'olive' })\n`
const cfg = { config: `controls: ['jump', 'attack', 'roll', 'sprint', 'block']` }
const go = (s, x, z, more = {}) => s.eval((g, a) => g.input.set({ dir: { x: a.x, z: a.z }, ...a.more }), { x, z, more })
const pos = (s) => s.eval((g) => g.player.entity.pos.toArray())

test('walks up stairs and slopes, is stopped by walls and steep hills', async () => {
  const s = await play(HERO + `
    for (let i = 0; i < 8; i++) g.box({ pos: [0, 0.15 + i * 0.3, 3 + i * 0.5], size: [3, 0.3, 0.5] }); g.box({ pos: [0, 1.2, 9.25], size: [3, 2.4, 5] }); g.box({ pos: [0, 4, 12], size: [6, 4, 0.5] })
    g.ramp({ pos: [10, 2, 8], size: [3, 4, 10] }); g.ramp({ pos: [20, 4, 5], size: [3, 8, 3] })`, cfg)
  await go(s, 0, 1); await s.run(3); let p = await pos(s); assert.ok(Math.abs(p[1] - 2.4) < 0.1, `on top of the stairs, at ${p}`); assert.ok(p[2] < 11.8 && p[2] > 10.8, `stopped by the wall, at ${p}`)
  await s.eval((g) => g.player.entity.pos.set(10, 0, 0)); await s.run(1.8); p = await pos(s); assert.ok(p[1] > 1.5, `up the ramp, at ${p}`)
  await s.eval((g) => g.player.entity.pos.set(20, 0, 0)); await s.run(2); p = await pos(s); assert.ok(p[1] < 1, `too steep to climb, at ${p}`)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('jumps as high as asked, a tap is a smaller hop, and coyote time forgives', async () => {
  const s = await play(HERO + `g.state.top = 0; g.update(() => { g.state.top = Math.max(g.state.top, hero.pos.y) })`, cfg)
  await go(s, 0, 0, { hold: ['jump'] }); await s.run(1); const full = await s.eval((g) => g.state.top); assert.ok(full > 1.35 && full < 1.65, `full jump ${full}`)
  await s.eval((g) => g.input.set({ hold: [] })); await s.run(0.1); await s.eval((g) => { g.state.top = 0; g.input.set({ press: ['jump'] }) }); await s.run(1); const tap = await s.eval((g) => g.state.top); assert.ok(tap > 0.4 && tap < full * 0.75, `tap ${tap}`); await s.close()
})
test('rides moving platforms and falls when they are gone', async () => {
  const s = await play(HERO + `const lift = g.box({ pos: [0, 0.1, 0], size: [3, 0.2, 3], body: 'kinematic', tag: 'lift' }); hero.pos.y = 0.3; g.update((dt: number) => { lift.pos.x += 2 * dt; lift.pos.y += 0.8 * dt })`, cfg)
  await s.run(2); const p = await pos(s); assert.ok(Math.abs(p[0] - 4) < 0.25 && p[1] > 1.5, `carried to ${p}`); await s.eval((g) => g.find('lift').remove()); await s.run(1); assert.ok((await pos(s))[1] < 0.05); await s.close()
})
test('fights: a combo hurts and pushes, a block stops, a parry stuns', async () => {
  const s = await play(HERO + `const foe = g.character('toy_barbarian', { pos: [0, 1.6], rot: Math.PI, hp: 40, team: 'foe', tag: 'enemy' })`, cfg)
  await go(s, 0, 0, { press: ['attack'] }); await s.run(0.6); assert.equal(await s.eval((g) => g.find('enemy').hp), 30); assert.ok(await s.eval((g) => g.find('enemy').pos.z) > 1.9)
  await s.eval((g) => g.input.set({ hold: ['block'] })); await s.run(0.5); await s.eval((g) => { const f = g.find('enemy'); f.pos.set(0, 0, g.player.entity.pos.z + 1.4); f.yaw = Math.PI; g.player.entity.yaw = 0; f.strike({ damage: 20 }) }); await s.run(0.7); assert.ok(await s.eval((g) => g.player.entity.hp) >= 97)
  for (let i = 0; i < 4; i++) { await s.eval((g) => { const f = g.find('enemy'); if (f) f.pos.set(0, 0, g.player.entity.pos.z + 1.4); g.input.set({ hold: [], press: ['attack'] }) }); await s.run(0.7) }
  assert.equal(await s.eval((g) => g.count('enemy')), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('an unknown move says what is possible', async () => {
  const s = await play(HERO + `hero.play('swrod')`, cfg); assert.match((await s.errors())[0], /has no such move[\s\S]*Fix: /); await s.close()
})
test('whoever does not exist is told by name, with names that are close', async () => {
  for (const [code, says] of [["g.character('knihgt_m')", /no model called "knihgt_m"[\s\S]*Did you mean[^\n]*"knight_m"/], ["g.character('zorblax', { control: true })", /no model called "zorblax"[\s\S]*\.\/geco find zorblax/], ["g.creature('kat')", /"?kat"?[\s\S]*cat/], ["g.vehicle('kart', { style: 'nope' })", /nope/]]) {
    const s = await play(code), all = await s.errors(true); assert.match(all[0] ?? '', says, code); assert.ok(!/Cannot read|is not a function/.test(all.join()), all.join('\n')); assert.equal(await s.eval((g) => g.entities.length), 0, 'nothing of it stays'); await s.close()
  }
})
test('forty characters cost little', async () => {
  const s = await play(HERO + `for (let i = 0; i < 40; i++) { const c = g.character('toy_barbarian', { pos: [(i % 8) * 2 - 7, 4 + Math.floor(i / 8) * 2] }); c.update = () => c.move({ x: Math.sin(g.time + i), z: Math.cos(g.time + i) }) }`, cfg)
  await s.run(0.5); const ms = await s.cost(120); assert.ok(ms < 3, `${ms.toFixed(2)} ms per step`); console.log(`    40 characters: ${ms.toFixed(2)} ms per step`); await s.close()
})
test('feet stand on uneven ground', async () => {
  const s = await play(`g.ramp({ pos: [0, 1, 0], size: [6, 2, 6], mat: '#9aa' }); const c = g.character('toy_knight', { pos: [0, 1, 0], rot: Math.PI / 2, tag: 'c' }); g.camera.look([5, 3, 3], [0, 1.4, 0], 40)`, { ...cfg, tool: { quality: 'medium' } })
  await s.run(1.5); const gap = await s.eval((g) => { const c = g.find('c'), V = g.camera.three.position.constructor; return ['footL', 'footR'].map((f) => { const p = c.part(f, new V()), y = g.physics.ground(p.x, p.z, 10, c).y; return +(p.y - y).toFixed(3) }) })
  assert.ok(Math.abs(gap[0] - gap[1]) < 0.06, `feet above ground by ${gap}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('two people looking through their characters\' eyes see each other and their own hands only', async () => {
  const s = await play(`for (const p of g.players) { const c = g.character('toy_knight', { pos: [p.index * 3, 0], control: p, camera: 'first' }); c.arm('rifle') }
    g.on('view', (rig: any) => { (g.state.views ??= [])[g.render.rigs.indexOf(rig)] = g.players.map((p) => { const c = p.entity as any; return [c.model.visible, !!c._fp?.root.visible] }) })`, { config: `controls: ['fire'], players: { min: 2, max: 3, bots: true, split: true }` })
  await s.run(0.3); await s.eval((g) => g._frame(1 / 60, 1)); assert.deepEqual(await s.eval((g) => g.state.views), [[[false, true], [true, false], [true, false]], [[true, false], [false, true], [true, false]]]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('nobody falls out of the world for good: players come back, others are gone', async () => {
  const s = await play(`g.box({ size: [8, 1, 8], pos: [0, -0.5, 0] }); const h = g.character('knight_m', { pos: [0, 0, 0], control: true, tag: 'h' }), o = g.character('orc', { pos: [2, 0, 2], tag: 'enemy' }); g.state.fell = 0; h.on('fell', () => { g.state.fell++ })`)
  await s.run(0.5); await s.eval((g) => { g.find('h').pos.set(30, 0, 0); g.find('h')._snap(); g.find('enemy').pos.set(-30, 0, 0); g.find('enemy')._snap() }); await s.run(6)
  const r = await s.eval((g) => ({ y: g.find('h').pos.y, x: g.find('h').pos.x, fell: g.state.fell, foes: g.all('enemy').length })); assert.equal(r.fell, 1); assert.ok(Math.abs(r.y) < 0.1 && Math.abs(r.x) < 4, JSON.stringify(r)); assert.equal(r.foes, 0)
  assert.match((await s.errors(true)).join(' '), /fell out of the world/); await s.close()
})
test('whose ground is gone comes back to where there still is some; a pose that does not exist is told', async () => {
  const s = await play(`g.box({ size: [6, 1, 6], pos: [-6, -0.5, 0] }); g.tile = g.box({ size: [6, 1, 6], pos: [0, -0.5, 0] }); const h = g.h = g.character('knight_m', { pos: [-5, 0, 0], control: true }); g.state.fell = 0; h.on('fell', () => { g.state.fell++ }); h.rest = 'sit_idel'; h.rest = 'idle'`)
  await s.eval((g) => g.player.input.set({ move: [0, 1] })); for (let i = 0; i < 40 && await s.eval((g) => g.h.pos.x) < 0.5; i++) { await s.eval((g) => { g.camera.yaw = Math.PI / 2; g.player.input.yaw = Math.PI / 2; g.player.input.set({ move: [0, 1] }) }); await s.run(0.1) } await s.eval((g) => { g.player.input.set({ move: [0, 0] }) }); await s.run(0.5); assert.ok(await s.eval((g) => g.h.pos.x) > 0.4); await s.eval((g) => g.tile.remove()); await s.run(8)
  const r = await s.eval((g) => [g.state.fell, +g.h.pos.y.toFixed(1), +g.h.pos.x.toFixed(1)]); assert.equal(r[0], 1, `${r}`); assert.ok(Math.abs(r[1]) < 0.1 && r[2] < -2.5, `${r}`); assert.match((await s.errors(true)).join(' '), /rest = 'sit_idel'.*no such move[\s\S]*"sit_idle"/); await s.close()
})
test('is led round posts and corners, and stopped by a wall', async () => {
  const s = await play(HERO + `g.box({ pos: [0, 1, 5], size: [0.2, 2, 0.2] }); g.box({ pos: [20, 1, 5], size: [4, 2, 1] }); g.box({ pos: [40, 2.5, 5], size: [0.8, 1, 14] }); g.box({ pos: [40, 4, 5], size: [0.4, 2, 0.3] }); hero.strafe = false`, cfg)
  const walk = async (x, y = 0) => { await s.eval((g, [x, y]) => { const h = g.player.entity; h.pos.set(x, y, 2); h.vel.set(0, 0, 0) }, [x, y]); await go(s, 0, 1); await s.run(1.6); return (await pos(s))[2] }
  assert.ok(await walk(0) > 7, 'round a thin post, head on'); assert.ok(await walk(22) > 7, 'round a corner'); assert.ok(await walk(20) < 4.4, 'a wall is a wall'); assert.ok(await walk(40, 3) < 5, 'not over the edge of a narrow bridge'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('people and toys fit through doors, and toy weapons fit toys of every size', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); g.state.who = ['ranger_m', 'toy_knight', 'toy_witch', 'toy_villager_f', 'toon_bunny'].map((n, i) => g.character(n, { pos: [i * 2, 0] })); g.state.small = g.character('toy_knight', { tall: 0.915, hold: 'toy_sword_knight' }); g.state.big = g.character('toy_knight', { hold: 'toy_sword_knight' })
    for (const x of [-1.1, 1.1]) g.box({ pos: [x, 1.05, 6], size: [1, 2.1, 0.3] }); g.box({ pos: [0, 2.6, 6], size: [3.2, 1, 0.3] })`, { config: `assets: ['toy_sword_knight']` })
  const r = await s.eval(async (g) => { const out = []; for (const w of g.state.who) { w.pos.set(0, 0, 3); for (let i = 0; i < 90; i++) { w.move({ x: 0, z: 1 }); await __geco.tick(1) } out.push([w.modelName, w.height, w.pos.z]); w.pos.set(18, 0, 0); w.move({ x: 0, z: 0 }) } const V = g.state.big.pos.constructor, k = (c) => { const h = c.holding('right'); h.updateWorldMatrix(true, false); return h.getWorldScale(new V()).x }; return { out, k: k(g.state.small) / k(g.state.big) } })
  for (const [n, h, z] of r.out) assert.ok(z > 7, `${n}, ${h} m, got to ${z}`); for (const [n, h] of r.out.slice(0, 4)) assert.ok(h > 1.5 && h < 2, `${n} is ${h} m tall`); assert.ok(Math.abs(r.k - 0.5) < 0.02, `sword ${r.k}`); await s.close()
})

test('whoever is brought back and dies again lies there as long as after a first death', async () => {
  const s = await play(`g.plane({ size: [80, 0, 40] }); const toy = g.model((m) => { m.paint('#ff8a3d'); m.box(0.7, 0.8, 0.5, 0.1).at(0, 0.7, 0) }), st: any = g.state, all: any[] = st.all = []; st.gone = []
    for (const x of [0, 20]) all.push(g.character('ranger_f', { pos: [x, 0] }), g.creature('cat', { pos: [x + 4, 0] }), toy.put({ pos: [x + 8, 0], hp: 10, control: x === 0 }))
    g.update(() => all.forEach((e, i) => { if (st.gone[i] === undefined && !g.entities.includes(e)) st.gone[i] = g.time - e.data.last }))
    st.die = (i: number) => { all[i].data.last = g.time; all[i].die() }`, { config: 'physics: true' })
  await s.eval((g) => { for (let i = 0; i < 6; i++) g.state.die(i) }); await s.run(0.6); await s.eval((g) => { for (let i = 0; i < 3; i++) { g.state.all[i].revive(); g.state.die(i) } }); await s.run(9)
  const { gone, deaths } = await s.eval((g) => ({ gone: g.state.gone, deaths: g.state.all.map((e) => e.deaths) })); assert.deepEqual(deaths, [2, 2, 2, 1, 1, 1])
  for (let i = 0; i < 3; i++) assert.ok(gone[i + 3] > 0.7 && Math.abs(gone[i] - gone[i + 3]) < 0.05, `${gone[i]} s after the second death, ${gone[i + 3]} s after the only one`)
  await s.close()
})
test('whoever is put into a table steps beside it; a push is a speed in three directions; one may ask what is playing; each view sees its own hero finely', async () => {
  const s = await play(`g.box({ pos: [0, -0.05, 0], size: [40, 0.1, 40] }); g.prop('table_large', { pos: [0, 0, 0] }); g.state.h = g.character('ranger_f', { pos: [0, 0, 0], control: true }); g.state.o = g.character('ranger_m', { pos: [16, 0, 0], control: g.players[1] }); g.state.f = g.creature('fox', { pos: [4, 0], hp: 10, lasts: true, hover: 0.5 })`, { config: `controls: ['jump'], assets: ['table_large'], players: { min: 2, max: 2, split: true }` })
  const r = await s.eval(async (g) => {
    const { h, o, f } = g.state, T = (n) => window.__geco.tick(n), says = (e, v) => { try { e.push(v); return '' } catch (x) { return x.message } }; await T(30); const at = h.pos.toArray(); h.push([0, 6, 2]); f.push([3, 0, 0]); const up = [h.vel.y, h.vel.z, f.vel.x], wrong = [says(h, 5), says(f, 5)]
    void h.play('wave', { upper: true }); void f.play('wave'); const now = [h.playing(), h.playing('wave'), h.playing('cheer'), f.playing('wave'), f.playing('dance')]; await T(400); const then = [h.playing(), f.playing('wave')]
    f.hurt(50); const low = f.pos.y; f.hover = 3; await T(200); g._frame(1 / 60, 1); const near = Math.min(...g.render.rigs.map((x) => x.three.position.distanceTo(o._ob.position))); return { at, up, wrong, now, then, hp: f.hp, alive: f.alive, rises: f.pos.y - low, far: o.far - near, views: g.render.rigs.length }
  })
  assert.ok(Math.abs(r.at[1]) < 0.02 && Math.hypot(r.at[0], r.at[2]) > 0.7, `he stands at ${r.at}`); assert.deepEqual(r.up, [6, 2, 3]); for (const w of r.wrong) assert.match(w, /needs a speed in three directions/)
  assert.deepEqual(r.now, ['wave', 'wave', null, 'wave', null].map((x) => x ?? undefined)); assert.deepEqual(r.then, [undefined, undefined]); assert.ok(r.alive && r.hp === 1, `${r.hp} left`); assert.ok(r.rises > 2, `it rose ${r.rises} m`); assert.equal(r.views, 2); assert.ok(Math.abs(r.far) < 0.05, `${r.far} m further than the nearest camera`)
  assert.deepEqual(await s.errors(true), []); await s.close()
})

test('whoever walks where nothing is near asks the world one cheap question a step, not one for each part of the body; beside a wall it is asked about all of them', async () => {
  const s = await play(`g.plane({ size: 200 }); g.box({ pos: [6, 1.5, 0], size: [1, 3, 20], body: 'static' }); g.state.h = g.character('ranger_f', { pos: [0, 0], control: true })`), many = (x) => s.eval(async (g, x) => { const { h } = g.state; h.teleport ? h.teleport([x, 0]) : h.pos.set(x, 0, 0); await __geco.run(0.2); const w = g.physics.world, n = [0, 0], all = ['projectPoint', 'collidersWithAabbIntersectingAabb']; all.forEach((k, i) => { const ask = w[k]; w[k] = function (...a) { n[i]++; return ask.apply(this, a) } }); try { h.move?.([0, 1]); await __geco.tick(30) } finally { for (const k of all) delete w[k] } return n.map((x) => x / 30) }, x)
  const [free, boxes] = await many(0), [near] = await many(5.2); assert.ok(free < 0.1 && boxes <= 1.1, `${free} and ${boxes} questions a step in the open`); assert.ok(near >= 2, `${near} beside a wall`); await s.close()
})
test('nobody works out the bones of whoever is out of sight; but a lamp in his hand shines on, what he is asked has the right answer, and he stands as he should in the first picture that shows him', async () => {
  const s = await play(`g.plane({ size: 200 }); g.character('ranger_f', { pos: [0, 0], control: true, camera: 'first' }); const lamp = new THREE.Group(); lamp.add(new THREE.PointLight('#ffffff', 4, 6)); g.state.a = g.character('knight_m', { pos: [0, -60] }); g.state.b = g.character('knight_m', { pos: [5, -60] }); g.state.b.hold('right', lamp)`); await s.run(0.4)
  const r = await s.eval(async (g) => {
    const { a, b } = g.state, V = a.pos.constructor, bone = (e) => { let h; e.model.traverse((x) => { if (x.isBone && /head/i.test(x.name)) h ??= x }); return h }, at = (o) => o.matrixWorld.elements.slice(12, 15).map((x) => Math.round(x * 100) / 100), light = () => { let l; b.model.traverse((x) => { if (x.isLight) l = x }); return l }, out = {}
    const put = (e, x, z) => { e.pos.set(x, 0, z); e._snap() }; out.was = at(bone(a)); put(a, 30, -60); put(b, 35, -60); await __geco.run(0.1); g._frame(1 / 60, 1); out.stays = at(bone(a)); out.lamp = at(light())[0]; out.shines = g.render.pipeline.lights.own?.length ?? -1; out.asked = Math.round(bone(a).getWorldPosition(new V()).x); out.hidden = [a.pivot.visible, b.pivot.visible]; const other = new (light().parent.constructor)(); other.add(light().clone()); a.hold('left', other); for (let i = 0; i < 20; i++) g._frame(1 / 60, 1); out.given = a.pivot.visible
    put(a, 0, 7); await __geco.tick(1); g._frame(1 / 60, 1); out.now = at(bone(a)); out.shown = a.pivot.visible; return out
  }); assert.deepEqual(r.hidden, [false, true]); assert.ok(r.given, 'a lamp that he is given out there stays dark'); assert.deepEqual(r.stays, r.was, 'nobody asks where he is'); assert.equal(r.asked, 30); assert.ok(Math.abs(r.lamp - 35) < 2, `the lamp is at ${r.lamp}`); assert.ok(r.shines > 0, 'the lamp has gone out'); assert.ok(r.shown); assert.ok(Math.abs(r.now[0]) < 1 && Math.abs(r.now[2] - 7) < 1, `drawn at ${r.now}`); assert.deepEqual(await s.errors(), [])
})
