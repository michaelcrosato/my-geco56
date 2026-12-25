import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

test('bodies fall and land; the same seed plays out the same way', async () => {
  const code = `g.plane({ size: 40, mat: 'olive' }); for (let i = 0; i < 12; i++) g.box({ pos: [g.range(-1, 1), 3 + i * 1.2, g.range(-1, 1)], size: 0.8, body: 'dynamic', tag: 'crate' })`
  const pos = []
  for (let i = 0; i < 2; i++) { const s = await play(code); await s.run(4); pos.push(await s.eval((g) => g.all('crate').map((e) => [e.pos.x, e.pos.y, e.pos.z]))); assert.deepEqual(await s.errors(), []); await s.close() }
  assert.ok(pos[0].every((p) => p[1] > -0.2 && p[1] < 12)); assert.deepEqual(pos[0], pos[1])
})
test('what is made, seen by a ray and taken away before the first step does no harm', async () => {
  for (const end of ['a.remove()', 'a.body.sleep(); a.remove()', 'b.remove(); a.remove()']) {
    const s = await play(`const a = g.box({ pos: [0, 3, 0], body: 'dynamic' }), b = g.character('knight_m', { pos: [5, 0] }), c = g.box({ pos: [9, 3, 0], body: 'dynamic' }); g.state.seen = !!g.ray([0, 9, 0], [0, -1, 0]); ${end}; g.state.c = c; g.plane({ size: [60, 0, 60] })`)
    await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.state.seen, g.state.c.pos.y < 1]), [true, true], end); assert.deepEqual(await s.errors(), [], end); await s.close()
  }
})
test('events, tags, timers, tweens and async code run in game time', async () => {
  const s = await play(`
    const log: string[] = (g.state.log = [])
    const a = g.box({ pos: [0, 1, 0], tag: 'door', hp: 10 })
    g.after(0.5, () => log.push('after'))
    g.on('hurt', 'door', (d: any, info: any) => log.push('hurt ' + info.amount))
    g.on('death', 'door', () => log.push('death'));
    (async () => { await g.wait(1); log.push('waited'); await g.tween(a.pos, { y: 4 }, 0.5); log.push('y' + a.pos.y); a.hurt(4); a.hurt(20); log.push('count' + g.count('door')) })()`)
  await s.run(2); assert.deepEqual(await s.eval((g) => g.state.log), ['after', 'waited', 'y4', 'hurt 4', 'hurt 20', 'death', 'count0']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('an error in game code is reported with its line and the game goes on', async () => {
  const s = await play(`g.box({ pos: [0, 1, 0], tag: 'a' })\ng.update(() => { if (g.time > 0.5) (undefined as any).boom() })`)
  await s.run(1.5); const e = await s.errors(); assert.equal(e.length, 1); assert.match(e[0], /main\.ts:4:/); assert.ok(await s.eval((g) => g.time) > 1.4); await s.close()
})
test('input can be played by code', async () => {
  const s = await play(`g.state.jumps = 0; g.update(() => { if (g.input.pressed('jump')) g.state.jumps++ })`, { config: `controls: ['jump']` })
  await s.eval((g) => g.input.set({ dir: { x: 0, z: 1 }, press: ['jump'] })); await s.run(0.5)
  assert.equal(await s.eval((g) => g.state.jumps), 1); assert.ok(await s.eval((g) => g.input.dir.z) > 0.98); await s.close()
})

test('[x, z] stands on top of thick ground, on the floor of a room and on a rock', async () => {
  const s = await play(`g.box({ pos: [0, -1, 0], size: [18, 2, 18] }); g.cylinder({ pos: [30, -3, 0], r: 6, h: 6 }); g.plane({ pos: [60, 0, 0], size: 20 }); g.box({ pos: [60, 3, 0], size: [8, 0.4, 8] }); g.ball({ pos: [66, 0.5, 6], r: 1.5 })`)
  const r = await s.eval((g) => [g.groundAt(3, 3), g.groundAt(31, 1), g.groundAt(60, 0), g.groundAt(66, 6)].map((v) => +v.toFixed(2))); assert.deepEqual(r, [0, 0, 0.01, 2]); await s.close()
})
test('a tween reports its progress under every name people try', async () => {
  const s = await play(`g.box({ pos: [0, 0, 0] }); g.state.n = [0, 0, 0]; const o = { x: 0 }; g.tween(o, { x: 1 }, 0.2, { step: () => { g.state.n[0]++ } }); g.tween(o, { x: 1 }, 0.2, { update: () => { g.state.n[1]++ } }); g.tween(o, { x: 1 }, 0.2, { onUpdate: () => { g.state.n[2]++ } })`)
  await s.run(0.5); const n = await s.eval((g) => g.state.n); assert.ok(n[0] > 8 && n[0] === n[1] && n[1] === n[2]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('the display keeps the time that is played, in many short runs as in one long one', async () => {
  const s = await play(`g.box({ pos: [0, 1] }); g.state.shown = 0; g.frame((dt) => { g.state.shown += dt })`), go = (sec, n) => s.eval(async (g, [sec, n]) => { const t = g.time, was = g.state.shown; for (let i = 0; i < n; i++) await window.__geco.run(sec); return (g.state.shown - was) / (g.time - t) }, [sec, n])
  for (const [sec, n] of [[0.05, 20], [1 / 60, 30], [1, 1], [0.1, 10]]) { const k = await go(sec, n); assert.ok(Math.abs(k - 1) < 0.07, `${n} runs of ${sec.toFixed(3)} s: shown ${k.toFixed(2)} of it`) } await s.close()
})
