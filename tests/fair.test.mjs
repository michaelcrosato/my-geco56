// Frightening but fair: questions stop the world, no blow out of nowhere, checkpoints that give back something to play on with.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
import { PLAY_SCREENS, TITLE_SCREENS } from '../tools/screens.mjs'
const ROOMS = `const l = g.level('#################\\n#.......#.......#\\n#.......#.......#\\n#.......#.......#\\n####+#######+####\\n#...............#\\n#...............#\\n########+########\\n#...............#\\n#...............#\\n#################', { style: 'asylum', dress: 0 }), S = g.state, hero = g.char = g.character('real_nurse_f', { pos: l.at(2, 2), rot: Math.PI / 2, control: true, camera: 'first', hp: 100 }); g.at = (c, r) => l.at(c, r); `
const config = `look: 'horror', controls: ['interact', 'light', 'sprint']`

test('a question stops the world, belongs to one life, and nobody is hurt over it', async () => {
  const s = await play(`${ROOMS} S.got = []; g.n = 0; g.update(() => { g.n++ }); g.put = async () => { S.got.push(await g.ask('The code?', ['1', '2'])) }; g.put2 = async () => { S.got.push(await g.ask('The code?', ['1', '2'], { live: true })) }; g.back = async () => { S.got.push(await g.ask('Leave?', ['Yes', 'No'], { cancel: 1, live: true })) }`, { config })
  await s.run(1); await s.eval((g) => { void g.put() }); const n = await s.eval((g) => g.n); await s.run(1); assert.ok(await s.eval((g) => g.n) - n < 3, 'the world waits'); await s.eval((g) => g.ui.nav.focus(document.querySelectorAll('.ui-choices .ui-btn')[1])); await s.eval(() => document.querySelectorAll('.ui-choices .ui-btn')[1].click()); await s.run(0.5)
  assert.deepEqual(await s.eval((g) => [g.state.got, g.paused, g.ui.busy]), [[1], false, false])
  // The old life takes its questions along: one that Back can answer is answered so, the other never.
  await s.eval((g) => { void g.put2() }); await s.run(0.1); await s.eval((g) => { g.char.die() }); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.state.got.length, g.paused, g.ui.talk.busy]), [1, false, false])
  await s.eval((g) => { g.char.revive(); void g.back() }); await s.run(0.1); await s.eval((g) => g.char.die()); await s.run(0.3); assert.deepEqual(await s.eval((g) => g.state.got), [1, 1])
  // A talk lets the world live until somebody strikes.
  await s.eval((g) => { g.char.revive(); g.char.hp = 100; void g.say('Ada', 'Listen to me for a while.') }); await s.run(0.3); assert.equal(await s.eval((g) => g.paused), false); await s.eval((g) => { g.char.safe = 0; const e = g.box({ pos: [g.char.pos.x + 1, 0, g.char.pos.z] }); g.char.hurt(20, { from: e }) }); assert.deepEqual(await s.eval((g) => [g.paused, g.char.hp]), [true, 100])
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('the world goes on where the game says so', async () => {
  const s = await play(`${ROOMS} g.n = 0; g.update(() => { g.n++ }); void g.ask('Now?', ['Yes'], { live: true })`, { config }); const n = await s.eval((g) => g.n); await s.run(1); assert.ok(await s.eval((g) => g.n) - n > 50); await s.close()
})
test("blows of the game's own creatures are fair in first person", async () => {
  const s = await play(`${ROOMS} const it = g.it = g.creature('spider', { pos: [hero.pos.x - 1.3, 0, hero.pos.z], hp: 50 }); S.log = []; g.on('windup', (e, i) => S.log.push(['sign', +g.time.toFixed(2), i.seconds])); hero.on('hurt', (i) => S.log.push(['hurt', +g.time.toFixed(2), Math.round(i.amount)]))`, { config })
  await s.run(0.5); await s.eval((g) => { g.char.safe = 0; g.char.hurt(60, { from: g.it }) }); assert.equal(await s.eval((g) => g.char.hp), 100, 'from behind it is announced first'); await s.run(1)
  const [sign, hurt] = await s.eval((g) => g.state.log); assert.equal(sign[0], 'sign'); assert.equal(hurt[0], 'hurt'); assert.ok(hurt[1] - sign[1] >= 0.69, `${hurt[1] - sign[1]} s of warning`); assert.equal(hurt[2], 33, 'no more than a third')
  await s.eval((g) => { g.it.pos.x = g.char.pos.x + 1.3; g.char.safe = 0; g.char.hurt(10, { from: g.it }); g.char.hurt(10, { from: g.it }) }); assert.equal(Math.round(await s.eval((g) => g.char.hp)), 57, 'in view it lands at once, and only one'); await s.run(0.9); await s.eval((g) => g.char.hurt(10, { from: g.it })); assert.equal(Math.round(await s.eval((g) => g.char.hp)), 57); await s.run(0.2); await s.eval((g) => g.char.hurt(10, { from: g.it })); assert.equal(Math.round(await s.eval((g) => g.char.hp)), 47)
  await s.close(); const t = await play(`${ROOMS} g.it = g.creature('spider', { pos: [hero.pos.x - 1.3, 0, hero.pos.z], hp: 50 })`, { config: config + ', fair: false' }); await t.eval((g) => g.char.hurt(60, { from: g.it })); assert.equal(await t.eval((g) => g.char.hp), 40); await t.close()
})
test('a checkpoint comes by itself and gives back something to play on with', async () => {
  const s = await play(`${ROOMS} const t = hero.torch({ on: true }); const foe = g.foe = g.character('real_gaunt', { pos: l.at(6, 5), hp: 200, team: 'foe', tag: 'enemy', brain: { kind: 'melee', relentless: true } }), own = g.own = g.creature('spider', { pos: l.at(13, 9), tag: 'enemy', hp: 50 }); S.dead = false; S.tries = 0; hero.on('death', () => { S.dead = true; S.tries++; g.lose({ delay: 0.1 }) }); g.kept = 0; g.on('checkpoint', () => g.kept++); foe.brain.on = false; g.cell = (e) => +e.pos.distanceTo(hero.pos).toFixed(1); g.torch = t; g.hud.goal('Find it')`, { config })
  await s.run(12); assert.equal(await s.eval((g) => g.kept), 0, 'where it begins nobody is told'); await s.eval((g) => { g.hud.goal('Bring it back') }); await s.run(1.5); assert.equal(await s.eval((g) => g.kept), 1, 'an aim was reached'); assert.equal(await s.eval((g) => g.save.$point), undefined, 'the title offers only what the game itself keeps')
  await s.eval((g) => { g.foe.brain.on = true })
  for (let i = 1; i <= 3; i++) {
    await s.eval((g) => { g.torch.charge = 0.02; for (const e of [g.foe, g.own]) { e.pos.set(g.char.pos.x + 1.5, 0, g.char.pos.z); e._snap?.() } g.char.safe = 0; g.char.die({ amount: 0, from: g.own }) }); await s.run(3); await s.eval((g) => { [...document.querySelectorAll('.ui-end .ui-btn')][0].click() }); await s.run(1.2)
    const r = await s.eval((g) => ({ hp: g.char.hp, torch: g.torch.charge, foe: g.cell(g.foe), own: g.cell(g.own), level: g.foe.brain.level, dead: g.state.dead, tries: g.state.tries, over: g.over, slow: g.foe._legs.speed })); assert.ok(r.hp >= 60 && r.torch >= 0.38 && r.foe >= 10 && r.own >= 10 && r.level === 'calm' && !r.over, JSON.stringify(r)); assert.equal(r.dead, false, 'what was noted at the death is taken back'); assert.equal(r.tries, i); if (i === 1) s.slow = r.slow; if (i === 3) assert.ok(r.slow < s.slow * 0.9, 'slower after three')
  }
  // Out of time, but alive: no way to put that right from here.
  await s.eval((g) => { g.lose({ delay: 0.1 }) }); await s.run(2); assert.equal(await s.eval((g) => document.querySelector('.ui-end .ui-btn small')?.textContent ?? ''), ''); await s.eval(() => document.querySelector('.ui-end .ui-btn').click()); await s.eval((g) => new Promise((r) => { let n = 0; const f = () => g._leaving || g.next || ++n > 60 ? r() : setTimeout(f, 20); f() })); assert.deepEqual(await s.errors(), []); await s.close()
})
test('what somebody looks at is offered, and a long pull goes on where it stopped', async () => {
  const s = await play(`${ROOMS} hero.pos.copy(l.at(3, 2)); const x = hero.pos.x, z = hero.pos.z; g.use(g.lever = g.box({ pos: [x + 1.6, 0.8, z], size: 0.3 }), { label: 'Pull', hold: 2, run: () => { S.done = g.time } }); g.use(g.box({ pos: [x + 1.2, 0.8, z + 1], size: 0.3 }), { label: 'Read', run() {} }); g.use(g.box({ pos: [x + 1.9, 0.8, z], size: 0.3 }), { label: 'Behind', run() {} }); g.on('usable', (p, u) => { S.label = u?.label })`, { config })
  await s.run(0.3); await s.eval((g) => { const p = g.player, c = p.camera; c.yaw = p.input.yaw = Math.PI / 2; c.pitch = 0.3 }); await s.run(0.3); assert.equal(await s.eval((g) => g.state.label), 'Pull')
  const hold = (on) => s.eval((g, on) => { g.player.input.set({ hold: on ? ['interact'] : [] }) }, on); await hold(true); await s.run(1.2); await hold(false); await s.run(14); assert.equal(await s.eval((g) => g.state.done), undefined); await hold(true); await s.run(0.9); assert.ok(await s.eval((g) => g.state.done), 'the rest was enough'); await s.close()
})
test('credits open, whatever the parts of a game name as their source', async () => {
  const s = await play(`${ROOMS} g.assets.manifest['model:test_scan'] = { ...Object.values(g.assets.manifest)[0], src: ['motors', 'polyhaven'] }`, { config: config + `, menu: { credits: ['Me', { music: 'You' }] }` }); const text = await s.eval((g) => { const x = g.ui.shell.credits(); return x.el.textContent }); assert.match(text, /Polyhaven|Poly Haven/i); assert.match(text, /You/); await s.close()
})
test('check and tour open every screen of the menu, and name the one that breaks', async () => {
  const s = await play(`${ROOMS}`, { config: config + `, menu: { items: [{ id: 'more', label: 'Endings', run: (g) => { g.ui.panel('<p>None yet</p>') } }], options: { difficulty: ['Easy', 'Normal'] } }`, tool: { scene: 'title' } }), told = () => s.eval(() => window.__geco.reports.filter((r) => /The screen/.test(r.text)).map((r) => r.text))
  await s.run(0.5); await s.page.evaluate(`(${TITLE_SCREENS})()`); assert.deepEqual(await told(), []); await s.eval((g) => { g.ui.shell.credits = () => { throw new Error('d.replace is not a function') } }); await s.page.evaluate(`(${TITLE_SCREENS})()`); assert.match((await told()).join(), /"credits" of the menu does not open as it should: d\.replace/)
  await s.eval((g) => { delete g.ui.shell.credits; window.__geco.reports.length = 0; return g._enter('play', {}) }); await s.run(0.5); await s.page.evaluate(`(${PLAY_SCREENS})()`); assert.deepEqual(await told(), []); assert.equal(await s.eval((g) => g.paused), false); await s.close()
})
