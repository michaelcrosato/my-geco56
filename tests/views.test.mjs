// Whoever looks at the scene besides the first camera: other people on the same screen, mirrors, monitors, portals. Each of them has its own rooms, air, roof and light, and costs nothing when nobody can see it.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const TWO = `controls: ['jump'], players: { min: 2, max: 2, split: true }`, SHADERS = `import { GLOBALS } from 'geco/gpu/globals'; import { LV } from 'geco/world/level/wgsl'; Object.assign(globalThis, { GLOBALS, LV })`
/** What the shaders are told for each picture of one frame: ask(g) runs in the page just before each. */
const told = (s, ask) => s.eval(`(g) => { const P = g.render.pipeline, { render } = P, out = []; P.render = function (...a) { out.push((${ask})(g)); return render.apply(this, a) }; __geco.draw(); delete P.render; return out }`)

test('on a shared screen everybody has the air, the dark and the light of the room and the house they are in', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 120, landmarks: false, trees: 0, grass: 0, details: 0, time: 'golden' }); const L = g.state.l = [g.level(['#############', '#A....#B....#', '#.....#.....#', '#.....+.....#', '#############'], { style: 'asylum', rooms: { A: 'morgue', B: 'bathhall' }, at: [0, 0], dress: 0 }), g.level(['####', '#..#', '#+##'], { style: 'crypt', at: [0, -40], dress: 0 })]
    g.state.at = [L[0].at(2, 2), L[0].at(9, 2), L[1].at(1, 1), new THREE.Vector3(0, g.groundAt(0, -18), -18)]`, { config: TWO + `, look: 'horror'`, before: SHADERS, blind: true })
  const seen = async (...where) => { await s.eval((g, w) => w.forEach((k, i) => { const a = g.state.at[k]; g.players[i].camera.look([a.x, a.y + 1.6, a.z], [a.x + 1, a.y + 1.5, a.z + 0.2]) }), where); await s.run(4); return told(s, `() => ['gFog', 'gFogColor', 'gEnv'].map((k) => GLOBALS[k].value.toArray().slice(0, 3).map((v) => +v.toFixed(3)).join()).concat(LV.lean.value.toArray().map((v) => +v.toFixed(2)).join(), LV.box.value.toArray().map((v) => +v.toFixed(1)).join())`) }
  const alone = []; for (const k of [0, 1, 2, 3]) { const [a, b] = await seen(k, k); assert.deepEqual(a, b, `both at ${k}`); alone.push(a) } assert.equal(new Set(alone.map(String)).size, 4)
  for (const [a, b] of [[0, 1], [1, 0], [0, 2], [2, 1], [3, 0], [2, 3]]) assert.deepEqual(await seen(a, b), [alone[a], alone[b]], `${a} beside ${b}`)
  assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('looked at from above, a house opens for each eye as far as whoever it follows is up, and stays shut for who walks past', async () => {
  const s = await play(`g.world({ biome: 'meadow', size: 120, landmarks: false, trees: 0, grass: 0, details: 0 }); const l = g.state.l = g.level([['######', '#....#', '#..^.#', '#..^.#', '#....#', '##+###'], ['######', '#....#', '#..v.#', '#..v.#', '#....#', '######']], { style: 'house', at: [0, 0], dress: 0 })
    g.state.at = [l.at(1, 1, 0), l.at(1, 1, 1), { x: 16, y: g.groundAt(16, 9), z: 9 }]; g.state.who = g.players.map((p, i) => g.character('monk', { pos: g.state.at[i], control: p }))`, { config: TWO, before: SHADERS, blind: true })
  assert.deepEqual(await s.errors(true), []); const seen = async (...w) => { await s.eval((g, w) => w.forEach(([k, mode], i) => { const a = g.state.at[k], c = g.state.who[i]; c.pos.set(a.x, a.y + 0.05, a.z); c.vel.set(0, 0, 0); c._snap(); g.players[i].camera.follow(c, { mode }) }), w); await s.run(1.5); return told(s, `(g) => { const l = g.state.l, top = l.front.stills.drawn.filter((d) => d.top); return [LV.cut.value.x > 0.5 ? +(LV.cut.value.z - l.origin.y).toFixed(1) : -1, top.filter((d) => d.mesh.visible).length === top.length ? 'shut' : 'open'].join() }`) }
  const low = '0,open', shut = '-1,shut', up = (await seen([1, 'top'], [1, 'top']))[0]; assert.match(up, /^[2-4]\.\d,open$/); assert.deepEqual(await seen([0, 'top'], [0, 'iso']), [low, low])
  for (const [a, b, want] of [[[0, 'top'], [1, 'top'], [low, up]], [[1, 'iso'], [0, 'iso'], [up, low]], [[2, 'top'], [0, 'top'], [shut, low]], [[0, 'iso'], [2, 'third'], [low, shut]], [[1, 'third'], [1, 'top'], [shut, up]]]) assert.deepEqual(await seen(a, b), want, JSON.stringify([a, b]))
  assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})

/** Two walls, and an opening in each. */
const WALLS = `g.plane({ size: 300 }); for (const x of [0, 40]) g.box({ size: [9, 5, 0.5], pos: [x, 2.5, 6.25] }); const p = g.state.p = g.portal({ at: [0, 5.98], yaw: Math.PI }, { at: [40, 5.98], yaw: Math.PI }, { size: [2, 2.4] })`, JUMPS = { config: `controls: ['jump']`, blind: true }
/** Plays so many seconds in steps of a tenth, and gives what a function of the page says after each. each: what is done before. */
const watch = async (s, seconds, ask, each) => { const out = []; for (let i = 0; i < seconds * 10; i++) { if (each) await s.eval(each); await s.run(0.1); out.push(await s.eval(ask)) } return out }

test('whoever walks into one end of a portal comes out of the other as fast as before, turned as that is; his camera goes with him, and both machines agree to the bit', async () => {
  const s = await play(`${WALLS}; g.state.h = g.character('monk', { pos: [0.3, 2], rot: 0, control: true, camera: 'third' }); g.state.n = 0; g.on('portal', (e: any, from: any) => { g.state.n += e === g.state.h && from === p[0] ? 1 : 100 })`, JUMPS); await s.run(0.5)
  const at = await watch(s, 2, (g) => { const { pos: p, vel: v, yaw } = g.state.h; return { x: p.x, y: p.y, z: p.z, v: Math.hypot(v.x, v.z), yaw, cam: g.camera.yaw } }, (g) => g.player.input.set({ move: [0, 1] })), there = at.findIndex((a) => a.x > 30), [was, now, end] = [at[there - 1], at[there], at.at(-1)]
  assert.ok(there > 4 && was.z > 5.2, JSON.stringify(was)); assert.ok(Math.abs(now.x - 39.7) < 0.02 && now.z < 6 && now.z > 5.2 && Math.abs(now.y - was.y) < 0.02, JSON.stringify(now)); assert.ok(at.slice(4).every((a) => Math.abs(a.v - 5.5) < 0.05), 'he never slows down')
  assert.ok(Math.abs(Math.abs(end.yaw) - Math.PI) < 0.02 && Math.abs(Math.abs(end.cam) - Math.PI) < 0.02 && end.z < 0.5, JSON.stringify(end)); assert.equal(await s.eval((g) => g.state.n), 1); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('what falls into the floor flies out of a wall; loose things, shots and bullets go through, and what does not hit the opening meets the wall', async () => {
  const s = await play(`g.plane({ size: 300 }); g.box({ size: [9, 9, 1], pos: [40, 4.5, 6.5] }); const p = g.state.p = g.portal({ at: [0, 0], pitch: -Math.PI / 2 }, { at: [40, 5, 5.98], yaw: Math.PI }, { size: [2.4, 2.4] })
    g.state.ball = g.ball({ r: 0.3, pos: [0.2, 9, 0.1], body: 'dynamic' }); g.state.h = g.character('monk', { pos: [-20, 0], hp: 100 }); g.state.foe = g.character('orc', { pos: [40, 0, -6], hp: 1000, } as any); g.state.log = []; g.on('hurt', (e: any) => g.state.log.push(e === g.state.foe ? 'foe' : 'other'))`, JUMPS); assert.deepEqual(await s.errors(true), [])
  const fall = await watch(s, 2, (g) => { const { pos: p, vel: v } = g.state.ball; return { x: p.x, y: p.y, z: p.z, v: v.length(), vz: v.z } }), k = fall.findIndex((a) => a.x > 30); assert.ok(k > 5 && fall[k].v > 11 && fall[k].vz < -10 && fall[k].y > 4, JSON.stringify(fall[k]))
  assert.ok(fall.at(-1).z < 0, 'it flies on'); const shoot = (o) => s.eval((g, o) => { g.shoot({ from: g.state.h, damage: 5, ...o }) }, o)
  // Down into the floor, out of the wall at five metres, and on to whoever stands before that.
  await shoot({ pos: [0, 4, 0], dir: [0, -1, 0.25], speed: 0 }); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['foe']); await shoot({ pos: [0, 4, 0], dir: [0, -1, 0.25], speed: 30 }); await s.run(1); assert.deepEqual(await s.eval((g) => g.state.log), ['foe', 'foe'])
  await shoot({ pos: [3, 3, 0], dir: [0, -1, 0], speed: 0 }); await s.run(0.2); assert.equal((await s.eval((g) => g.state.log)).length, 2); const ray = (through) => s.eval((g, through) => { const h = g.ray([0, 3, 0], [0, -1, 0], { max: 60, through }); return h && [+h.dist.toFixed(1), Math.round(h.point.x), h.via?.length ?? 0] }, through)
  assert.deepEqual(await ray(false), [3, 0, 0]); assert.equal(await ray(true), undefined); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
})
test('through a portal one is heard and followed: a foe in a closed room takes that way, a car drives it, and a sound comes from the opening', async () => {
  const s = await play(`const l = g.level(['########', '#..1...#', '#......#', '########', '#......#', '#..2...#', '########'], { style: 'lab', dress: 0, legend: { 1: (at: any) => { g.state.a = at }, 2: (at: any) => { g.state.b = at } } }); void l; const { a, b } = g.state, h = g.state.h = g.character('monk', { pos: a, control: true, camera: 'third', hp: 100 }), ray = (q: any, x: number) => g.ray([q.x, q.y + 1.2, q.z], [x, 0, 0], { max: 40, ignore: h })
    const p = g.state.p = g.portal(); g.state.put = [p[0].put(ray(a, -1)), p[1].put(ray(b, 1)), p[0].put(undefined)]; g.state.dog = g.creature('dog', { pos: [b.x + 1, b.y, b.z] }); g.state.log = []; g.on('portal', (e: any) => g.state.log.push(e === g.state.dog ? 'dog' : e === h ? 'hero' : 'car'))`, { config: `controls: ['jump']`, blind: true }); assert.deepEqual(await s.errors(true), [])
  assert.deepEqual(await s.eval((g) => [...g.state.put, g.state.p[0].open]), [true, true, false, true]); assert.equal(await s.eval((g) => g.nav.reachable(g.state.b, g.state.a)), true); await s.eval((g) => { g.state.dog.goTo(g.state.a) }); await s.run(7); assert.deepEqual(await s.eval((g) => [g.state.log, g.state.dog.dist(g.state.h) < 2]), [['dog'], true])
  // What sounds in the other room is as far as the way through the opening is long; without one it is behind a wall and farther off.
  const hears = () => s.eval((g) => { const M = g.audio.mixer, b = g.state.b; g.camera.look([g.state.a.x, 1.6, g.state.a.z], [g.state.a.x - 3, 1.6, g.state.a.z]); M.listen(); const { far, through, toward } = M.hearer({ x: b.x + 6, y: 1.2, z: b.z, clone() { return this } }); return [+far.toFixed(1), through, +toward.x.toFixed(1)] }); const [far, through, x] = await hears(); assert.ok(through && far > 12 && far < 12.6 && x > 10, JSON.stringify([far, through, x]))
  await s.eval((g) => { g.state.p[0].open = false }); const shut = await hears(); assert.ok(!shut[1] && shut[0] > 14, JSON.stringify(shut)); assert.equal(await s.eval((g) => g.nav.reachable(g.state.b, g.state.a)), false); assert.deepEqual([...await s.errors(true), ...s.complaints], []); await s.close()
  const c = await play(`g.plane({ size: 300 }); for (const x of [0, 60]) g.box({ size: [14, 5, 0.6], pos: [x, 2.5, 30.3] }); g.portal({ at: [0, 29.98], yaw: Math.PI }, { at: [60, 29.98], yaw: Math.PI }, { size: [5, 4] }); g.state.v = g.vehicle('kart', { pos: [0, 0, 0], control: true })`, JUMPS); await c.run(0.5); await c.eval((g) => { g.player.input.set({ move: [0, 1] }) }); await c.run(1.7); const was = await c.eval((g) => [g.state.v.pos.x, g.state.v.speed]); await c.run(0.6)
  const now = await c.eval((g) => [g.state.v.pos.x, g.state.v.speed, g.state.v.pos.z]); assert.ok(was[0] < 1 && now[0] > 59 && now[1] > was[1] - 0.5 && now[2] < 29, JSON.stringify([was, now])); assert.deepEqual([...await c.errors(true), ...c.complaints], []); await c.close()
})
