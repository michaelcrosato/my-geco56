// Light in the air and banks of fog: what rules may count on, the same with every card and none; and that light is seen on its way, with shadows in it, quiet, without a trail and without a veil over everything.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected ${b}`)

// ---- fog as a rule ----
test('fog is as thick at a place, and hides as much, at every quality; it thins out upwards and to its sides', async () => {
  const all = []; for (const quality of ['low', 'high']) {
    const s = await play(`g.sky(); g.plane({ size: 80, mat: 'olive' }); g.state.m = g.mist({ at: [0, 10], size: [12, 2, 8] }); g.state.ball = g.mist({ at: [30, 0], r: 3, density: 2 })`, { tool: { quality } }); await s.run(0.5)
    all.push(await s.eval((g) => { const m = g.state.m, at = (x, y, z) => +m.at([x, y, z]).toFixed(4); return { foot: at(0, 0.1, 10), half: at(0, 1.2, 10), top: at(0, 1.9, 10), side: at(5.6, 0.1, 10), out: at(0, 0.1, 20), sum: +g.mist.at([30, 2.5, 0]).toFixed(4), through: +g.mist.clear([0, 0.3, 0], [0, 0.3, 20]).toFixed(4), over: g.mist.clear([0, 2.5, 0], [0, 2.5, 20]), short: +g.mist.clear([0, 0.3, 8], [0, 0.3, 10]).toFixed(4), sees: g.canSee([0, 0.3, 0], [0, 0.3, 20]), above: g.canSee([0, 2.5, 0], [0, 2.5, 20]) } })); assert.deepEqual(await s.errors(true), []); await s.close()
  }
  const a = all[0]; assert.deepEqual(a, all[1]); assert.equal(a.foot, 1); assert.ok(a.half < 1 && a.half > 0.05 && a.top === 0 && a.side < 0.6 && a.out === 0, JSON.stringify(a)); assert.equal(a.sum, 2)
  assert.ok(a.through < 0.12 && a.over === 1 && a.short > 0.4 && a.short < 0.5, JSON.stringify(a)); assert.deepEqual([a.sees, a.above], [false, true])
})
test('a guard sees somebody in the open, nobody in the fog, and somebody who stands up out of it', async () => {
  const s = await play(`g.sky(); g.plane({ size: 80, mat: 'olive' }); const guy = (z: number, tag: string) => g.capsule({ pos: [0, 0.9, z], r: 0.35, h: 1.8, body: 'kinematic', hp: 50, tag })
    const e = guy(0, 'guard'), me: any = guy(9, 'player'); me.team = 'us'; g.brain(e, { kind: 'melee', sight: 16, notice: 0.2, speed: 0.01 }); g.state.b = e.brain; g.state.me = me; g.state.m = g.mist({ at: [0, 9], size: [16, 3, 12], density: 1.2 })`)
  const seen = () => s.eval((g) => { const b = g.state.b; return [b.senses.canSee(g.state.me), b.level] }); await s.run(2); assert.deepEqual(await seen(), [false, 'calm'], 'deep in the fog'); await s.eval((g) => { g.state.m.size.y = 0.9 }); assert.equal((await seen())[0], true, 'the fog reaches only to the knees')
  await s.eval((g) => { g.state.m.size.y = 3; g.state.m.density = 0 }); await s.run(1.5); assert.deepEqual(await seen(), [true, 'alert'], 'no fog'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('smoke comes, stays and goes; a bank moves, changes and ends; a level has fog on its floors', async () => {
  const s = await play(`g.sky(); const l = g.state.l = g.level('#####\\n#...#\\n#...#\\n#####', { style: 'crypt', mist: 0.5 }); g.state.c = l.at(2, 1); g.state.smoke = null`); await s.run(1)
  const at = (y = 0.2) => s.eval((g, y) => g.mist.at([g.state.c.x, g.state.c.y + y, g.state.c.z]), y); assert.ok(await at() > 0.8 && await at(1.5) === 0, `on the floor ${await at()}`); await s.eval((g) => { g.state.l.mist = 0 }); assert.equal(await at(), 0); await s.eval((g) => { g.state.l.mist = 1 }); assert.ok(await at(0.4) > 1, `up to the hips ${await at(0.4)}`); await s.eval((g) => { g.state.l.mist = 0 })
  await s.eval((g) => { g.state.smoke = g.mist({ at: [40, 1, 40], r: 2, density: 3, seconds: 4 }) }); const smoke = () => s.eval((g) => +g.state.smoke.at([40, 2.7, 40]).toFixed(2)), life = [await smoke()]; for (const t of [0.7, 1, 1.6, 1]) { await s.run(t); life.push(await smoke()) }
  assert.ok(life[0] === 0 && life[1] === 3 && life[2] === 3 && life[3] < 2 && life[3] > 0 && life[4] === 0, life.join()); assert.equal(await s.eval((g) => g.state.smoke.alive), false)
  await s.eval((g) => { const m = g.state.m = g.mist({ at: [60, 0, 0], size: [4, 2, 4] }); m.pos.x = 70 }); await s.run(3); assert.deepEqual(await s.eval((g) => [g.mist.at([60, 0.1, 0]), g.mist.at([70, 0.1, 0])]), [0, 1]); await s.eval((g) => g.state.m.remove(1)); await s.run(0.5); const going = await s.eval((g) => g.mist.at([70, 0.1, 0])); assert.ok(going > 0.2 && going < 0.8, `going: ${going}`); await s.run(1); assert.equal(await s.eval((g) => g.state.m.alive), false)
  await s.eval((g) => g.state.l.remove()); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('mistakes about fog say how to mend them', async () => {
  const s = await play(`g.sky()`), wrong = async (o) => s.eval((g, o) => { try { g.mist(o); return 'it was fine' } catch (e) { return e.message } }, o)
  assert.match(await wrong({ size: [1, 1, 1] }), /needs a place[\s\S]*at: \[0, 8\]/); assert.match(await wrong({ at: [0, 0], size: [3, 1, 3], r: 2 }), /size and r/); assert.match(await wrong({ at: [0, 0], size: [3, 0, 3] }), /three lengths/); assert.match(await wrong({ at: [0, 0], thickness: 2 }), /thickness/); assert.match(await wrong({ at: [0, 0], pos: [1, 1] }), /pos/); await s.close()
})
test('every shader of the air is sound, in rooms and outside, and is ready before the scene is shown', async () => {
  for (const place of [`g.sky({ time: 'golden' }); g.plane({ size: 50, mat: 'olive' })`, `g.level('#####\\n#.*.#\\n#...#\\n#####', { style: 'asylum' })`]) {
    const s = await play(`${place}; g.mist({ at: [0, 0], size: [4, 1, 4] }); g.camera.look([0, 1.5, 0], [0, 1, 5], 60)`, { tool: { quality: 'high' }, blind: true }); await s.run(0.3); assert.deepEqual(await s.eval((g) => { const A = g.render.pipeline.air; return [A.on, A.banks.length, g.render.gpu.turns.AIR, g.render.info.late] }), [true, 1, true, []]); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
