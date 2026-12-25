import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
test('a cutscene takes the controls, films, and gives them back; a crate shatters', async () => {
  const s = await play(`g.plane({ size: 60, mat: 'olive' }); const c = g.box({ pos: [0, 0.5, 5], size: 1, mat: 'peru', tag: 'crate' }); const log: string[] = (g.state.log = [])
    g.camera.follow(c, 'orbit'); (async () => { await g.wait(0.2); await g.cutscene(async () => { log.push('start'); await g.camera.shot([0, 3, -4], [3, 2, 0], c, c, 1); log.push('cut'); await g.camera.shot([5, 2, 5], [5, 4, 5], c, c, 1) }); log.push('end ' + g.time.toFixed(1)); g.shatter(c) })()`)
  await s.run(1); assert.equal(await s.eval((g) => g.filming), true); await s.run(2); assert.deepEqual(await s.eval((g) => g.state.log), ['start', 'cut', 'end 2.2']); assert.equal(await s.eval((g) => g.filming), false); assert.ok(await s.eval((g) => g.count('debris')) >= 8); await s.run(3.5); assert.equal(await s.eval((g) => g.count('debris')), 0); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a falling box breaks where it is, whenever the last picture was drawn', async () => {
  const s = await play(`g.state.go = (alpha: number) => { const b = g.box({ pos: [0, 9, 0], size: 1, body: 'dynamic' }); return async () => { await (window as any).__geco.tick(40); (g as any)._frame(1 / 60, alpha); const seed = g.rng.save(); g.rng.load([1, 2, 3, 4] as any); g.shatter(b); g.rng.load(seed); const l = g.all('debris').map((e) => [e.pos.x, e.pos.y, e.pos.z]); for (const e of g.all('debris')) e.remove(); return l } }`)
  const at = (alpha) => s.eval((g, alpha) => g.state.go(alpha)(), alpha), a = await at(0.05), b = await at(0.95); assert.ok(a.length > 5); a.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - b[i][k]) < 1e-6, `${v} and ${b[i][k]}`))); assert.deepEqual(await s.errors(), []); await s.close()
})
const FILM = `g.box({ size: [30, 1, 30], pos: [0, -0.5, 0], mat: 'olive' }); const hero = g.box({ pos: [0, 1, 0] }); g.player.entity = hero; g.camera.follow(hero, 'third'); g.state.film = () => { g.state.over = false; void g.cutscene(async () => { await g.say('Radio', 'One.'); await g.wait(20) }).then(() => { g.state.over = g.time }) }`
const finger = async (s) => { const cdp = await s.ctx.newCDPSession(s.page), send = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y]) => ({ x, y, id: 1 })) }); return { down: (x, y) => send('touchStart', [x, y]), up: () => send('touchEnd') } }
test('a cutscene is skipped by a finger held anywhere, by a tap on its Skip button, and by any key', async () => {
  const s = await play(FILM, { device: 'phone', config: `controls: { jump: true }` }), f = await finger(s), over = () => s.eval((g) => g.state.over)
  await s.run(0.2); await s.eval((g) => g.state.film()); await s.run(0.3)
  assert.equal(await s.eval(() => document.querySelector('.geco-bars button').textContent), 'Skip')
  await f.down(500, 150); await s.run(0.3); assert.equal(await s.eval((g) => g.hurry), 1); await s.page.waitForTimeout(550); await s.run(0.5); assert.equal(await s.eval((g) => g.hurry), 14); await f.up(); await s.run(21); assert.ok(await over())
  await s.eval((g) => g.state.film()); await s.run(0.6); const b = await s.eval(() => { const r = document.querySelector('.geco-bars button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.height] }); assert.ok(b[2] >= 30)
  await f.down(b[0], b[1]); await s.run(0.05); await f.up(); await s.page.waitForTimeout(60); await s.run(1); assert.equal(await s.eval((g) => g.hurry), 14); await s.run(21); assert.ok(await over())
  await s.run(0.5); assert.equal(await s.eval((g) => g.input.pointer.down), false); assert.deepEqual(await s.errors(), []); await s.close()
  const k = await play(FILM, { config: `controls: { jump: true }` }); await k.run(0.2); await k.eval((g) => g.state.film()); await k.run(0.3)
  await k.page.keyboard.down('KeyL'); await k.run(0.9); assert.equal(await k.eval((g) => g.hurry), 14); await k.page.keyboard.up('KeyL'); await k.run(21); assert.ok(await k.eval((g) => g.state.over)); await k.close()
})
test('the key that walked into a cutscene does not skip it, and a tap on Skip in its last moment leaves nothing pressed', async () => {
  const s = await play(`${FILM}; g.state.short = () => { g.state.over = false; void g.cutscene(async () => { await g.wait(1) }).then(() => { g.state.over = g.time }) }`, { config: `controls: { jump: true, attack: true }` }), hurry = () => s.eval((g) => g.hurry), K = s.page.keyboard
  await s.run(0.2); await K.down('KeyW'); await K.down('KeyJ'); await s.run(0.2); await s.eval((g) => g.state.film()); await s.run(1.5); assert.equal(await hurry(), 1)
  await K.up('KeyJ'); await K.up('KeyW'); await s.run(0.1); await K.down('KeyW'); await s.run(0.9); assert.equal(await hurry(), 14); await K.up('KeyW'); await s.close()
  const p = await play(`${FILM}; g.state.short = () => { g.state.over = false; void g.cutscene(async () => { await g.wait(1) }).then(() => { g.state.over = g.time }) }`, { device: 'phone', config: `controls: { jump: true }` }), f = await finger(p)
  await p.run(0.2); await p.eval((g) => g.state.short()); await p.run(0.7); const b = await p.eval(() => { const r = document.querySelector('.geco-bars button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await f.down(...b); await p.run(0.03); await f.up(); await p.page.waitForTimeout(60); await p.run(1.5); assert.ok(await p.eval((g) => g.state.over)); assert.equal(await p.eval((g) => g.input.pointer.down), false); await p.close()
})
test('E and a tap or click anywhere read on; a question waits for an answer', async () => {
  const body = `g.plane({ size: 30, mat: 'olive' }); const hero = g.character('toy_knight', { control: true }), npc = g.box({ pos: [0, 1, 1.4], name: 'Old Tom' }); g.state.said = 0; g.camera.follow(hero, 'third')
    g.use(npc, { label: 'Talk', run: async () => { await g.say(npc, 'One.'); g.state.said++; await g.say(npc, 'Two.'); g.state.said++; g.state.answer = await g.ask('Well?', ['Yes', 'No']) } })`
  const s = await play(body, { config: `controls: ['interact']` }), said = () => s.eval((g) => g.state.said), key = async (k) => { await s.page.keyboard.press(k); await s.run(0.5) }
  await s.run(0.5); assert.deepEqual(await s.errors(), []); await key('KeyE'); assert.equal(await s.eval((g) => g.ui.busy), true); await key('KeyE'); await key('KeyE'); assert.ok(await said() >= 1)
  while (await said() < 2) { await s.page.mouse.click(200, 120); await s.run(0.4) }
  await s.run(1); for (let i = 0; i < 4; i++) { await s.page.mouse.click(200, 120); await s.run(0.3) } assert.equal(await s.eval((g) => g.state.answer), undefined); await key('Enter'); assert.equal(await s.eval((g) => g.state.answer), 0); await s.close()
  const p = await play(body, { device: 'phone', config: `controls: ['interact']` }); await p.run(0.5); await p.eval((g) => g.input.set({ press: ['interact'] })); await p.run(0.5)
  for (let i = 0; i < 6 && await p.eval((g) => g.state.said) < 2; i++) { await p.page.touchscreen.tap(420, 90); await p.run(0.4) } assert.equal(await p.eval((g) => g.state.said), 2); assert.deepEqual(await p.errors(), []); await p.close()
})
test('a scripted press opens a shop or a talk once, like a real one', async () => {
  const s = await play(`g.plane({ size: 30, mat: 'olive' }); const hero = g.character('toy_knight', { control: true }), shop = g.box({ pos: [0, 1, 1.4] }); g.camera.follow(hero, 'third'); g.state.opened = 0; g.state.got = []
    g.use(shop, { label: 'Shop', run: async () => { g.state.opened++; g.state.got.push(await g.menu({ title: 'Shop', live: true, items: ['Sword', 'Bow'] })) } }); g.use(g.box({ pos: [0, 1, -6], tag: 'tom' }), { label: 'Talk', run: async () => { g.state.opened++; await g.say('Tom', 'A.'); await g.say('Tom', 'B.') } })`, { config: `controls: ['interact']` })
  const press = async () => { await s.eval((g) => g.input.set({ press: ['interact'] })); await s.run(0.3) }
  await s.run(0.5); assert.deepEqual(await s.errors(), []); await press(); assert.deepEqual(await s.eval((g) => [g.state.opened, g.state.got, g.ui.nav.layers.length]), [1, [], 1])
  await press(); assert.deepEqual(await s.eval((g) => [g.state.opened, g.state.got]), [1, ['Sword']])
  await s.eval((g) => { g.player.entity.pos.set(0, 0, -4.6); g.player.entity.yaw = Math.PI }); await s.run(0.3); await press(); await press()
  assert.equal(await s.eval((g) => g.state.opened), 2); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a film goes on by itself, with and without recorded lines', async () => {
  const s = await play(`g.plane({ size: 20 }); g.state.done = false; void (async () => { await g.cutscene(async () => { await g.say('Old Tom', 'Nobody has recorded this.'); await g.say('', 'Nor this.') }); g.state.done = true })()`)
  await s.run(12); assert.equal(await s.eval((g) => g.state.done), true); await s.close()
})
test('a film with a name plays once: whoever tries again is spared it', async () => {
  const s = await play(`g.plane({ size: 60 }); const c = g.box({ pos: [0, 0.5, 5] }); g.camera.follow(c, 'orbit'); const n = g.session.films ??= []; g.cutscene(async () => { n.push('intro'); await g.camera.shot([0, 3, -4], [3, 2, 0], c, c, 0.4) }, { once: 'intro' }).then(() => { n.push(g.filming) })`)
  await s.run(1); await s.eval((g) => { g.go('play') }); await s.run(1); assert.deepEqual(await s.eval((g) => g.session.films), ['intro', false, false], 'the second time the script does not run, and what waits for it goes on'); assert.deepEqual(await s.errors(true), []); await s.close()
})
