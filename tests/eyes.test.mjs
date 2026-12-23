// First person: hands that close round what they hold, torch, dread, papers, hiding, dying.
import test from 'node:test'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const ROOM = `g.plane({ size: [40, 0, 40] }); const hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); g.state.hero = hero; `
const config = `look: 'horror', controls: ['fire', 'aim', 'reload', 'light', 'interact', 'sprint', 'journal']`
const KINDS = ['pistol', 'revolver', 'smg', 'rifle', 'shotgun', 'sniper', 'launcher', 'plasma', 'crossbow', 'melee']

test('hands close round every kind of gun', async () => {
  const s = await play(`${ROOM} hero.arm('pistol')`, { config })
  for (const k of KINDS) {
    await s.eval((g, k) => { g.state.hero.arm(k) }, k); await s.run(0.2)
    const r = await s.eval((g) => { const f = g.state.hero._fp; return { on: f.on, fine: f.right.want.flat().every(Number.isFinite), bent: f.right.want[2][0] + f.right.want[2][1], left: f.left.root.visible } })
    assert.ok(r.on && r.fine, k); assert.ok(r.bent > 0.6, `${k}: the fingers stay open (${r.bent})`); assert.equal(r.left, k !== 'melee', `${k}: left hand`)
  }
})
const look = (g) => { const p = g.render.pipeline.post; return { post: [p.vignette, p.saturation, p.rush, p.fringe, p.exposure], edges: [...document.querySelectorAll('.g-dread i')].map((x) => +x.style.opacity) } }
const same = (a, b, what) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.01, `${what}: ${x} and not ${b[i]}`))
test('pain and dread show, and leave nothing behind after healing, dying and starting again', async () => {
  const s = await play(ROOM, { config }); await s.run(0.3); const was = await s.eval(look)
  await s.eval((g) => { g.dread(1); g.dread(0.8, 'poison'); g.state.hero.hp = 10 }); await s.run(2); const mid = await s.eval(look)
  assert.ok(mid.post[0] > was.post[0] && mid.post[1] < was.post[1]); assert.ok(mid.edges[0] > 0.3 && mid.edges[1] > 0.5 && mid.edges[2] > 0.3, mid.edges.join())
  await s.eval((g) => { g.dread(0); g.dread(0, 'poison'); g.state.hero.hp = 100 }); await s.run(6); const after = await s.eval(look); same(after.post, was.post, 'healed'); assert.ok(after.edges.every((x) => x === 0), after.edges.join())
  await s.eval((g) => { g.dread(1) }); await s.run(1); await s.eval((g) => { g.go(g.sceneName) }); await s.run(0.5); const again = await s.eval(look); same(again.post, was.post, 'started again'); assert.ok(again.edges.every((x) => x === 0))
})
test('a battery runs down, a locker hides, a killer is named', async () => {
  const s = await play(`${ROOM} g.state.torch = hero.torch({ battery: 1 }); g.state.hide = g.hide({ at: [0, 1.4], rot: Math.PI }); g.state.it = g.character('zombie_m', { pos: [0, 9], hp: 50, name: 'Bed Four', brain: { kind: 'melee' } }); hero.on('death', () => g.lose({ tip: 'Hide.' }))`, { config })
  await s.run(1.3); assert.deepEqual(await s.eval((g) => [g.state.torch.on, g.state.torch.charge]), [false, 0])
  await s.page.keyboard.down('KeyE'); await s.run(0.2); await s.page.keyboard.up('KeyE'); await s.run(0.6)
  assert.ok(await s.eval((g) => g.state.hero.hiding === g.state.hide.entity), 'got in'); assert.equal(await s.eval((g) => g.state.it.senses?.canSee(g.state.hero) ?? false), false)
  await s.page.keyboard.down('KeyE'); await s.run(0.2); await s.page.keyboard.up('KeyE'); await s.run(0.3); assert.ok(await s.eval((g) => !g.state.hero.hiding && g.state.hero.steers), 'got out')
  await s.eval((g) => { const h = g.state.hero; h.safe = 0; h.hurt(500, { from: g.state.it }) }); await s.run(2); const eye = await s.eval((g) => [g.camera.three.position.y, g.state.hero.alive, g.camera.mode]); assert.ok(eye[0] < 0.6, `lies on the floor: ${eye}`); await s.run(1.5)
  const end = await s.eval(() => document.querySelector('.ui-end')?.textContent ?? ''); assert.match(end, /Killed by Bed Four/); assert.match(end, /Hide\./)
})
test('a paper is read, put away and kept in the journal', async () => {
  const s = await play(ROOM, { config, page: { width: 1000, height: 640 } }); await s.run(0.2)
  await s.eval((g) => { g.state.done = false; g.read({ title: 'Ward 6', look: 'report', date: '14 March 1987, 02:40', stamp: 'CONFIDENTIAL', stained: true, by: 'Dr. E. Harrow', text: 'The patient in bed four stopped breathing at 01:10. At 01:25 he asked for *water*.\n\nHe hears everything. The lockers hold, if you keep still.' }).then(() => { g.state.done = true }) })
  await s.page.waitForSelector('.ui-paper .txt'); const px = await s.eval(() => parseFloat(getComputedStyle(document.querySelector('.ui-paper .body')).fontSize)); assert.ok(px >= 18, `${px}px`)
  if (process.env.SHOT) { await s.page.waitForTimeout(700); await s.page.screenshot({ path: process.env.SHOT }) }
  assert.equal(await s.eval((g) => g.state.done), false); await s.page.keyboard.press('Escape'); await s.run(0.5); assert.equal(await s.eval((g) => g.state.done), true)
  await s.eval((g) => { g.journal() }); await s.page.waitForSelector('.ui-journal .list > *'); assert.match(await s.eval(() => document.querySelector('.ui-journal .list').textContent), /Ward 6/)
})
