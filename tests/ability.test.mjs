// Abilities: aimed, wound up, with a cooldown, on every device, for two people and for the computer; factors by name on a body, and powers with a dial.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
import { pilotCode } from '../tools/session.mjs'

const near = (a, b, by = 0.02, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)
const steps = (s, n) => s.page.evaluate((k) => window.__geco.tick(k).then(() => window.__geco.draw()), n)
const fine = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }
const CONTROLS = `controls: { slam: { key: 'q', icon: 'fist', label: 'Slam' }, dash: { key: 'e', icon: 'dash' }, ward: { key: 'r', icon: 'shield' } }`

test('factors by name: several at once, for walking, for damage taken and done, until their time is over', async () => {
  const s = await play(`
    g.plane({ size: [80, 0, 80] })
    const hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100 }), foe = g.box({ size: 1, pos: [9, 0], hp: 100, tag: 'enemy' }); Object.assign(g.state, { hero, foe })`)
  const speed = async () => { const [a, t] = await s.eval((g) => { g.input.set({ dir: { x: 0, z: 1 } }); return [g.player.entity.pos.z, g.time] }); await s.run(1); return s.eval((g, a) => g.player.entity.pos.z - a, a) }
  await s.run(0.6); await speed() /* he gathers it first */; const usual = await speed(); await s.eval((g) => { g.player.entity.mod('mud', { speed: 0.5 }) }); await s.run(0.4); near(await speed() / usual, 0.5, 0.06, 'half as fast')
  await s.eval((g) => g.player.entity.mod('wind', { speed: 2 })); await s.run(0.4); near(await speed() / usual, 1, 0.06, 'both together'); await s.eval((g) => g.player.entity.mod('mud', null)); await s.run(0.4); assert.ok(await speed() / usual > 1.5, 'faster than usual')
  assert.deepEqual(await s.eval((g) => { const { foe, hero } = g.state, out = []; foe.mod('hex', { taken: 1.5, seconds: 1 }); foe.hurt(10, { from: hero }); out.push(foe.hp); hero.mod('rage', { dealt: 2 }); foe.hurt(10, { from: hero }); out.push(foe.hp); foe.hurt(10); out.push(foe.hp); return out }), [85, 55, 40])
  await s.run(1.2); assert.equal(await s.eval((g) => { g.state.foe.hurt(10); return g.state.foe.hp }), 30, 'its time is over'); await fine(s)
})

test('powers: several at once with time and uses, warned before the end, over with a death and with the scene', async () => {
  const s = await play(`
    g.plane({ size: [80, 0, 80] }); const hero: any = g.character('knight_m', { pos: [0, 0], control: true, hp: 100 }), log: string[] = g.state.log = []
    g.on('power', (e: any, p: any) => log.push('+' + p.name)); g.on('powerend', (e: any, p: any) => log.push('-' + p.name))
    g.state.chilli = hero.power('chilli', { seconds: 3, speed: 1.5, icon: 'chili', start: () => log.push('hot'), end: () => log.push('cold') }); hero.power('snow', { uses: 2, icon: 'snowflake', slot: 'hand' })`)
  assert.deepEqual(await s.eval((g) => { const h = g.player.entity; return [h.powers.map((p) => p.name), h._slow, h.power('nothing') ?? null] }), [['chilli', 'snow'], 1.5, null]); await s.run(0.5)
  assert.equal(await s.eval((g) => document.querySelectorAll('.geco-powers .geco-dial').length), 2, 'a dial for each'); await s.eval((g) => { g.player.entity.power('snow').use() }); await s.run(0.1); assert.equal(await s.eval(() => [...document.querySelectorAll('.geco-dial > s')].map((x) => x.textContent).join()), ',1')
  // Another one of the same slot takes its place; the same one again starts afresh.
  await s.eval((g) => { g.player.entity.power('fire', { uses: 3, slot: 'hand' }); g.player.entity.power('chilli', { seconds: 3, speed: 1.5 }) }); await s.run(1.6); assert.equal(await s.eval(() => document.querySelectorAll('.geco-dial.ui-ends').length), 1, 'it blinks before its end')
  await s.run(1.6); assert.deepEqual(await s.eval((g) => [g.state.log, g.player.entity.powers.map((p) => p.name), g.player.entity._slow, g.state.chilli.use()]), [['hot', '+chilli', '+snow', '-snow', '+fire', 'cold', '-chilli'], ['fire'], 1, false])
  await s.eval((g) => g.player.entity.hurt(999)); await s.run(0.4); assert.equal(await s.eval((g) => g.state.log.at(-1)), '-fire', 'gone with him'); await s.run(0.5); assert.equal(await s.eval(() => document.querySelectorAll('.geco-dial').length), 0); await fine(s)
})

/** A hero seen from above, four foes, three of them together, and three abilities. log: what was done, and how. */
const YARD = (more = '') => `
  g.plane({ size: [80, 0, 80] }); const hero: any = g.character('knight_m', { pos: [0, 0], control: true, hp: 100 }), log: any[] = g.state.log = []; g.camera.follow(hero, 'top')
  for (const [x, z] of [[4, 6], [5, 6.6], [4.6, 5.2], [-8, -3]]) g.box({ size: [0.8, 1.6, 0.8], pos: [x, z], hp: 90, tag: 'enemy', mat: 'crimson' })
  const n = (v: number) => +v.toFixed(1); g.state.kit = g.abilities(hero, {
    slam: { every: 4, aim: { size: 2.5, reach: 10 }, run: (at) => { log.push(['slam', n(at.x), n(at.z)]); g.explode(at, { r: 2.5, damage: 30, from: hero }) } },
    dash: { charge: 0.75, run: (_at, power) => { log.push(['dash', +power.toFixed(2)]) } },
    ward: { every: 2, stock: 2, when: () => g.state.mana !== 0 || 'No mana', run: () => { log.push(['ward']) } } }); ${more}`
const log = (s) => s.eval((g) => g.state.log.splice(0)), now = (s, name) => s.eval((g, n) => { const a = g.state.kit[n]; return [a.ready, +a.left.toFixed(1), a.stock] }, name)
/** Where on the page a place of the ground is. */
const page = (s, x, z) => s.eval((g, [x, z]) => { const p = g.render.toScreen({ x, y: 0, z }); return [p.x, p.y] }, [x, z])

test('keys and mouse: a tap strikes where most is caught, a held button is aimed with the mouse and let go, the right button means never mind', async () => {
  const s = await play(YARD(), { config: CONTROLS }), k = s.page.keyboard; await s.run(0.5)
  assert.equal(await s.eval(() => document.querySelectorAll('.geco-kit .geco-btn').length), 3, 'a button for each'); assert.match(await s.eval(() => document.querySelector('.geco-cell small').textContent), /Q/)
  await k.down('KeyQ'); await steps(s, 2); await k.up('KeyQ'); await steps(s, 3); const [[what, x, z]] = await log(s); assert.equal(what, 'slam'); near(x, 4.5, 0.6); near(z, 5.9, 0.8); assert.deepEqual((await now(s, 'slam'))[0], false)
  assert.equal(await s.eval((g) => g.all('enemy').filter((e) => e.hp < 90).length), 3, 'all three')
  // Not yet: the button says so, and nothing happens.
  await k.press('KeyQ'); await steps(s, 3); assert.deepEqual(await log(s), []); assert.equal(await s.eval(() => document.querySelectorAll('.geco-btn.ui-no').length), 1); assert.match(await s.eval(() => document.querySelector('.geco-kit .geco-btn > b').textContent), /^[34]$/)
  await s.run(4); assert.deepEqual(await now(s, 'slam'), [true, 0, 1])
  // Held: time goes slower, the mark goes with the mouse, and lands there. It does not jump to what is far.
  const at = await page(s, -3, 4); await k.down('KeyQ'); await steps(s, 20); await s.page.mouse.move(at[0] + 9, at[1]); await steps(s, 2); await s.page.mouse.move(...at); await steps(s, 14); near(await s.eval((g) => g.speed), 0.35, 0.02, 'slower')
  const aim = await s.eval((g) => { const a = g.inputs.devices.seat(g.player).aims; return a && a.own }); assert.equal(aim, 'slam'); await k.up('KeyQ'); await steps(s, 3); { const [[, x, z]] = await log(s); near(x, -3, 0.3); near(z, 4, 0.3) } await steps(s, 20); near(await s.eval((g) => g.speed), 1, 0.01, 'as before')
  await s.run(4); await k.down('KeyQ'); await steps(s, 20); await s.page.mouse.down({ button: 'right' }); await s.page.mouse.up({ button: 'right' }); await steps(s, 3); await k.up('KeyQ'); await steps(s, 3); assert.deepEqual(await log(s), [], 'never mind'); assert.deepEqual(await now(s, 'slam'), [true, 0, 1], 'and it costs nothing')
  await k.down('KeyQ'); await steps(s, 20); await k.press('Escape'); await steps(s, 3); await k.up('KeyQ'); await steps(s, 3); assert.deepEqual([await log(s), await s.eval((g) => g.paused)], [[], false], 'Escape takes it back and does not pause')
  // Two in stock, each comes back by itself; a reason is said.
  await k.press('KeyR'); await steps(s, 3); await k.press('KeyR'); await steps(s, 3); await k.press('KeyR'); await steps(s, 3); assert.deepEqual(await log(s), [['ward'], ['ward']]); await s.run(2.1); assert.equal((await now(s, 'ward'))[2], 1); await s.eval((g) => { g.state.mana = 0 }); await k.press('KeyR'); await steps(s, 3); assert.deepEqual(await log(s), []); assert.match(await s.eval((g) => g.hud.el.textContent), /No mana/); await fine(s)
})

test('winding up: strength grows while the button is held, whoever does it goes slower, and a stun ends it', async () => {
  const s = await play(YARD(), { config: CONTROLS }), k = s.page.keyboard; await s.run(0.5); await k.press('KeyE'); await steps(s, 3); { const [[, p]] = await log(s); near(p, 0.12, 0.02, 'a tap is a weak one') }
  await k.down('KeyE'); await steps(s, 24); near(await s.eval((g) => g.state.kit.dash.charge), 0.5, 0.08); assert.equal(await s.eval((g) => +g.player.entity._slow.toFixed(2)), 0.6); await k.up('KeyE'); await steps(s, 3); { const [[, p]] = await log(s); near(p, 0.53, 0.08) } assert.equal(await s.eval((g) => g.player.entity._slow), 1)
  await k.down('KeyE'); await steps(s, 90); assert.equal(await s.eval(() => document.querySelectorAll('.geco-btn.ui-full').length), 1); await k.up('KeyE'); await steps(s, 3); assert.deepEqual(await log(s), [['dash', 1]])
  // Whoever stands bends the knees, whoever walks does it with the upper half only, and afterwards nothing of it is left.
  const pose = () => s.eval((g) => { const h = g.player.entity; return h.anim.actions.filter((a) => !a.ending && a.clip === h.clip('power_up')).map((a) => a.upper) }); assert.deepEqual(await pose(), []); await k.down('KeyE'); await steps(s, 20); assert.deepEqual(await pose(), [0]); await k.down('KeyW'); await steps(s, 20); assert.deepEqual(await pose(), [0.5]); await k.up('KeyW'); await k.up('KeyE'); await steps(s, 3); assert.deepEqual(await pose(), []); await log(s); await s.run(0.5)
  await k.down('KeyQ'); await steps(s, 20); assert.deepEqual(await pose(), [0], 'and whoever aims'); await k.up('KeyQ'); await steps(s, 3); assert.deepEqual([await pose(), (await log(s)).length], [[], 1])
  await k.down('KeyE'); await steps(s, 30); await s.eval((g) => { g.emit('stun', g.player.entity) }); await steps(s, 3); await k.up('KeyE'); await steps(s, 3); assert.deepEqual(await log(s), [])
  // The same for any action, without an ability.
  await fine(s); const t = await play(`g.state.log = []; g.update(() => { if (g.input.released('bump')) g.state.log.push(+g.input.charge('bump').toFixed(2)) })`, { config: `controls: { bump: { key: 'b', charge: 0.5 } }` }); await t.page.keyboard.down('KeyB'); await steps(t, 15); near(await t.eval((g) => g.input.charge('bump')), 0.48, 0.05); await t.page.keyboard.up('KeyB'); await steps(t, 3); { const [p] = await log(t); near(p, 0.5, 0.06) } await fine(t)
})

/** Pretend controllers: pad(0, { buttons: { 2: 1 }, axes: [x, y, x, y] }), null pulls it out. */
const pads = async (s) => {
  await s.page.evaluate(() => {
    window.pads = [null, null, null, null]; navigator.getGamepads = () => window.pads
    window.pad = (i, o) => { const was = window.pads[i], b = Array.from({ length: 17 }, (_, k) => { const v = o.buttons?.[k] ?? 0; return { value: v, pressed: v > 0.1, touched: v > 0 } }); window.pads[i] = { index: i, connected: true, id: 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', mapping: 'standard', axes: o.axes ?? [0, 0, 0, 0], buttons: b, vibrationActuator: { playEffect: () => Promise.resolve('complete') } }; if (!was) dispatchEvent(new Event('gamepadconnected')) }
  }); return (i, o = {}) => s.page.evaluate(([a, b]) => window.pad(a, b), [i, o])
}
/** Fingers: await t.down(1, x, y), t.move(1, x, y), t.up(1). */
const fingers = async (s) => {
  const cdp = await s.ctx.newCDPSession(s.page), on = new Map(), send = (type, list = on) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...list].map(([id, [x, y]]) => ({ id, x, y })) })
  return { down: (id, x, y) => { on.set(id, [x, y]); return send('touchStart') }, move: (id, x, y) => { on.set(id, [x, y]); return send('touchMove') }, up: (id) => { const at = [[id, on.get(id)]]; on.delete(id); return send('touchEnd', at) } }
}
/** The middle of a button under the thumb, and its size. */
const thumb = (s, name) => s.eval((g, n) => { const b = g.inputs.devices.touch.buttons.find((x) => x.a.name === n).spot; return [b.x, b.y, b.r] }, name)

test('a finger: pulled out of the button it aims, back on the button it means never mind, a tap strikes by itself', async () => {
  const s = await play(YARD(), { config: CONTROLS, device: 'phone' }), t = await fingers(s); await s.run(0.5); assert.equal(await s.eval(() => document.querySelectorAll('.geco-kit').length), 0, 'no row: the buttons are under the thumb')
  const [x, y, r] = await thumb(s, 'slam'); assert.ok(r > 28, 'large'); await t.down(1, x, y); await steps(s, 3); await t.up(1); await steps(s, 3); { const [[what, x, z]] = await log(s); assert.equal(what, 'slam'); near(x, 4.5, 0.6); near(z, 5.9, 0.8) }
  await s.run(4.2); await t.down(1, x, y); await steps(s, 4); await t.move(1, x + 20, y); await t.move(1, x + 30, y); await steps(s, 12); assert.equal(await s.eval(() => document.querySelectorAll('.geco-pull.ui-on').length), 1); await t.up(1); await steps(s, 3); assert.equal(await s.eval(() => document.querySelectorAll('.geco-pull.ui-on').length), 0, 'the ring goes with the finger')
  // To the right as the camera sees it, not all the way: the mark lies on that side, nearer than its reach.
  { const [[, ax, az]] = await log(s), right = await s.eval((g) => { const y = g.camera.yaw; return [-Math.cos(y), Math.sin(y)] }), along = ax * right[0] + az * right[1]; assert.ok(along > 2 && along < 6, `${ax} ${az}: ${along} metres to the right`) }
  await s.run(4.2); await t.down(1, x, y); await steps(s, 4); await t.move(1, x - 60, y - 60); await steps(s, 10); await t.move(1, x - 4, y); await steps(s, 4); assert.equal(await s.eval(() => document.querySelectorAll('.geco-btn.ui-back').length), 1); await t.up(1); await steps(s, 3); assert.deepEqual(await log(s), []); assert.deepEqual(await now(s, 'slam'), [true, 0, 1])
  // The finger is torn away by a call: nothing goes off.
  await t.down(1, x, y); await steps(s, 20); await s.page.evaluate(() => dispatchEvent(new Event('blur'))); await steps(s, 3); assert.deepEqual(await log(s), []); await fine(s)
  // Over the shoulder an upright phone shows little of what lies to the side: a mark that is pulled to the rim takes the view along, one before the hero does not.
  const u = await play(YARD().replace("'top'", "'third'"), { config: CONTROLS, device: 'portrait' }), f = await fingers(u); await u.run(0.5); const b = await thumb(u, 'slam'), yaw = () => u.eval((g) => g.camera.yaw), turn = async (dx, dy) => { const was = await yaw(); await f.down(1, b[0], b[1]); await steps(u, 4); await f.move(1, b[0] + dx, b[1] + dy); for (let i = 0; i < 20; i++) await steps(u, 3); const d = await yaw() - was; await f.up(1); await u.run(4.2); return d }
  near(await turn(0, -60), 0, 0.02, 'ahead'); const left = await turn(-70, 0); assert.ok(left > 0.25 && left < 1.6, `${left} to the left`)
  // The camera looks over his shoulder meanwhile, and only meanwhile.
  await f.down(1, b[0], b[1]); await steps(u, 12); assert.equal(await u.eval((g) => g.camera.duel), 1); await f.up(1); await u.run(0.4); assert.equal(await u.eval((g) => g.camera.duel), 0); await fine(u)
})

test('a controller: the hero stands while the stick moves the mark; letting go strikes, the button beside it means never mind', async () => {
  const s = await play(YARD(), { config: CONTROLS }), pad = await pads(s); await s.run(0.4); await pad(0); await steps(s, 2)
  const b = await s.eval((g) => { const PAD = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt']; return PAD.indexOf(g.inputs.actions.find((a) => a.name === 'slam').pads[0]) }); assert.ok(b >= 0 && b !== 1, `slam is on button ${b}`)
  const at = await s.eval((g) => g.player.entity.pos.toArray()); await pad(0, { buttons: { [b]: 1 } }); await steps(s, 20); await pad(0, { buttons: { [b]: 1 }, axes: [0, -1, 0, 0] }); await steps(s, 20); assert.deepEqual(await s.eval((g) => g.player.entity.pos.toArray().map((v) => +v.toFixed(2))), at.map((v) => +v.toFixed(2)), 'he stands')
  await pad(0, { axes: [0, 0, 0, 0] }); await steps(s, 3); assert.equal((await log(s))[0][0], 'slam'); await s.run(4.2)
  await pad(0, { buttons: { [b]: 1 } }); await steps(s, 20); await pad(0, { buttons: { [b]: 1, 1: 1 } }); await steps(s, 3); await pad(0); await steps(s, 3); assert.deepEqual(await log(s), []); await fine(s)
})

test('a board without a hero: a click on the button keeps the mark until a click says where; it lies on the road, waits for nobody and can be taken back', async () => {
  const s = await play(`
    g.board({ size: [22, 14], paths: [[[-11, 0], [0, 0], [11, 3]]] }); g.state.log = []; g.state.kit = g.abilities(g.player, { slam: { every: 3, aim: { size: 2.4, snap: 'road', valid: (at) => at.x < 6 || 'Too far out' }, run: (at) => { g.state.log.push(['slam', +at.x.toFixed(1), +at.z.toFixed(1)]) } } })`, { config: `controls: { pointer: true, slam: { key: 'q', icon: 'fist', label: 'Slam' } }` }), m = s.page.mouse
  await s.run(0.5); const b = await s.eval(() => { const r = document.querySelector('.geco-kit .geco-btn').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await m.move(...b); await m.down(); await steps(s, 2); await m.up(); await steps(s, 4); assert.equal(await s.eval((g) => !!g.inputs.devices.seat(g.player).aims?.stays), true, 'the mark stays'); assert.match(await s.eval(() => document.querySelector('.geco-kit .geco-btn').textContent), /Cancel/)
  const p = await page(s, -4, 0.7); await m.move(p[0] + 5, p[1]); await steps(s, 2); await m.move(...p); await steps(s, 12); await m.down(); await steps(s, 2); await m.up(); await steps(s, 3); { const [[, x, z]] = await log(s); near(x, -4, 0.4); near(z, 0, 0.35, 'on the road') }
  await s.run(3.1); await s.page.keyboard.press('KeyQ'); await steps(s, 10); const far = await page(s, 8.5, 2.4); await m.move(...far); await steps(s, 8); await m.down(); await steps(s, 2); await m.up(); await steps(s, 3); assert.deepEqual(await log(s), [], 'not there'); assert.match(await s.eval((g) => g.hud.el.textContent), /Too far out/)
  await s.page.keyboard.press('KeyQ'); await steps(s, 3); assert.equal(await s.eval((g) => !!g.inputs.devices.seat(g.player).aims), false, 'pressed again: taken back')
  // Pulled out of the button with the mouse: it goes where the mouse lets go, and back on the button nowhere.
  const pull = async (x, y) => { await m.move(...b); await m.down(); await steps(s, 8); await m.move(...p); await steps(s, 12); await m.move(x, y); await steps(s, 8); await m.up(); await steps(s, 3); return log(s) }; { const [[, x]] = await pull(...p); near(x, -4, 0.4) } await s.run(3.1); assert.deepEqual(await pull(...b), []); assert.deepEqual(await now(s, 'slam'), [true, 0, 1]); await fine(s)
})

test('whoever is taken out of the world takes buttons, mark and strength along; each body has its own, and they recover while he is in another', async () => {
  const s = await play(YARD(`const second: any = g.character('knight_m', { pos: [6, -6], hp: 100, tag: 'second' }); second.player = undefined; g.state.swap = () => { const p = g.player; p.entity = p.entity === hero ? second : hero }; g.player.entity = second; second.player = g.player; g.state.other = g.abilities(second, { ward: { every: 9, run: () => { log.push(['other']) } } }); g.player.entity = hero`), { config: CONTROLS }), k = s.page.keyboard; await s.run(0.4)
  const row = () => s.eval(() => document.querySelectorAll('.geco-kit .geco-btn').length); assert.equal(await row(), 3); await k.press('KeyQ'); await steps(s, 3); await s.eval((g) => g.state.swap()); await s.run(0.3); assert.equal(await row(), 1, 'the other one has one'); await k.press('KeyR'); await steps(s, 3); assert.deepEqual((await log(s)).map((x) => x[0]), ['slam', 'other'])
  await s.run(4.2); await s.eval((g) => g.state.swap()); await s.run(0.2); assert.deepEqual([await row(), (await now(s, 'slam'))[0]], [3, true], 'it has recovered meanwhile')
  await k.down('KeyQ'); await steps(s, 20); assert.equal(await s.eval(() => document.querySelectorAll('.geco-pin').length), 1); await s.eval((g) => g.player.entity.remove()); await s.run(0.4); await k.up('KeyQ'); await steps(s, 3); assert.deepEqual([await row(), await s.eval(() => document.querySelectorAll('.geco-pin').length), await log(s), await s.eval((g) => +g.speed.toFixed(2))], [0, 0, [], 1]); await fine(s)
})

test('g.aim asks for a place and gives it, or null', async () => {
  const s = await play(`g.board({ size: [22, 14], paths: [[[-11, 0], [11, 0]]] }); g.state.got = []; g.after(0.2, async () => { for (;;) { const at = await g.aim({ size: 2, snap: false, text: 'Where shall it rain?' }); g.state.got.push(at && [+at.x.toFixed(1), +at.z.toFixed(1)]); await g.wait(0.3) } })`, { config: `controls: { pointer: true }` }), m = s.page.mouse
  await s.run(0.5); assert.match(await s.eval((g) => g.hud.el.textContent), /Where shall it rain\\?.*Cancel/s); const p = await page(s, 3, 4); await m.move(p[0] - 5, p[1]); await steps(s, 2); await m.move(...p); await steps(s, 8); await m.down(); await steps(s, 2); await m.up(); await steps(s, 4); { const [[x, z]] = await s.eval((g) => g.state.got); near(x, 3, 0.2); near(z, 4, 0.2) }
  await s.run(0.6); await s.page.click('.geco-ask button'); await steps(s, 4); assert.equal(await s.eval((g) => g.state.got[1]), null); await fine(s)
})

test('nothing of it goes further than it should: a question of the old scene, an end that runs twice, what was spent while somebody aimed', async () => {
  const s = await play(`g.plane({ size: [80, 0, 80] }); const S = g.state, hero: any = S.hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100 }); S.log = []; S.mana = 10
    S.kit = g.abilities(hero, { slam: { every: 4, aim: { size: 2, reach: 8 }, when: () => S.mana >= 10 || 'No mana', run: () => { S.mana -= 10; S.log.push('slam') } } })
    const W = globalThis as any, id = W.scenes = (W.scenes ?? 0) + 1; W.asked = []; if (g.sceneParams.ask) void (async () => { for (;;) { W.asked.push(id); await g.aim({ size: 2 }) } })()`, { config: CONTROLS })
  await s.eval((g) => { g.input.set({ hold: ['slam'] }) }); await steps(s, 20); await s.eval((g) => { g.state.kit.slam.use(); g.input.set({ hold: [] }) }); await steps(s, 4); assert.deepEqual(await s.eval((g) => [g.state.mana, g.state.kit.slam.stock, g.state.log.splice(0)]), [0, 0, ['slam']], 'once, not twice')
  assert.deepEqual(await s.eval((g) => { const { hero: h, log } = g.state; h.power('stone', { taken: 0 }); h.hurt(30); const hp = h.hp; h.power('stone').end(); h.power('a', { end: () => { log.push('a'); h.power('b')?.end() } }); h.power('b', { end: () => log.push('b') }); h.power('c', { end: () => log.push('c') }); h.die(); return hp }), 100, 'nothing hurts a stone')
  await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['a', 'b', 'c'], 'each ends once')
  await s.eval((g) => { g.go('play', { ask: 1 }, 0) }); await s.run(0.5); await s.eval((g) => { g.restart() }); await s.run(1.5); assert.deepEqual(await s.eval(() => [globalThis.scenes, ...globalThis.asked]), [3, 3], 'only the new scene asks, and once'); await fine(s)
})

test('two people at one screen aim each for themselves, and time does not go slower', async () => {
  const s = await play(`
    g.plane({ size: [60, 0, 60] }); const log: any[] = g.state.log = []; g.players.forEach((p, i) => { const h: any = g.character('knight_m', { pos: [i * 14 - 7, 0], control: p, hp: 100, camera: 'top' }); g.abilities(h, { slam: { every: 4, aim: { reach: 8 }, run: (at) => { log.push([i, +at.x.toFixed(1), +at.z.toFixed(1)]) } } }) })
    g.box({ pos: [-7, 5], hp: 50, tag: 'enemy' }); g.box({ pos: [7, -5], hp: 50, tag: 'enemy' })`, { config: `players: { min: 2, max: 2, split: true }, ${CONTROLS}`, tool: { players: 2 } }), pad = await pads(s); await s.run(0.3); await pad(0); await pad(1); await steps(s, 3)
  const kinds = await s.eval((g) => g.players.map((p) => [p.bot, p.local, p.device])); assert.equal(kinds.length, 2, JSON.stringify(kinds)); assert.equal(await s.eval(() => document.querySelectorAll('.geco-kit').length), 2)
  await s.eval((g) => { for (const p of g.players) p.input.set({ hold: ['slam'] }) }); await steps(s, 20); assert.equal(await s.eval((g) => g.speed), 1); await s.eval((g) => { g.players[0].input.set({ hold: [] }) }); await steps(s, 4); assert.deepEqual((await log(s)).map((x) => x[0]), [0]); await s.eval((g) => { g.players[1].input.set({ hold: [] }) }); await steps(s, 4); { const l = await log(s); assert.deepEqual(l.map((x) => x[0]), [1]); near(l[0][1], 7, 0.5); near(l[0][2], -5, 0.5) } await fine(s)
})

test('computer players use what they have: they aim at where it tells, wind up, heal when hurt, and leave alone what is not for them', async () => {
  const s = await play(`
    g.plane({ size: [60, 0, 60] }); const log: any[] = g.state.log = []; const [me, bot] = g.players; const a: any = g.character('knight_m', { pos: [0, 4], control: me, hp: 400, team: 'a' }), b: any = g.character('knight_m', { pos: [0, -4], control: bot, hp: 400, team: 'b' }); g.camera.follow(a, 'top')
    g.bot(bot, 'fighter', { skill: 0.9 }); g.state.kit = g.abilities(b, { slam: { every: 3, aim: { size: 2.5, reach: 9 }, run: (at) => { log.push(['slam', +at.distanceTo(a.pos).toFixed(1)]) } }, dash: { every: 2, charge: 0.6, run: (_at, k) => { log.push(['dash', k]) } }, ward: { every: 3, run: () => { log.push(['ward', b.hp / b.maxHp]); b.heal(150) } }, never: { bot: false, run: () => { log.push(['never']) } } })`, { config: `players: { min: 1, max: 2, bots: true }, controls: { attack: true, slam: true, dash: true, ward: true, never: true }`, tool: { players: 1 } })
  assert.deepEqual(await s.eval((g) => g.players.map((p) => p.bot)), [false, true]); await s.run(14); const l = await log(s), of = (n) => l.filter((x) => x[0] === n); assert.ok(of('slam').length >= 3, `${of('slam').length} slams in 14 seconds`); assert.ok(of('slam').every((x) => x[1] < 3.4), `aimed at somebody: ${of('slam').map((x) => x[1])}`); assert.equal(of('never').length, 0); assert.equal(of('ward').length, 0, 'not while it is well')
  await s.eval((g) => { g.players[1].entity.hp = 60 }); await s.run(4); assert.ok((await log(s)).some((x) => x[0] === 'ward' && x[1] < 0.5), 'it heals when it is hurt'); await fine(s)
})

for (const [name, device, views] of [
  ['a computer', undefined, [['one', 1, { width: 1280, height: 720 }], ['a small window', 1, { width: 900, height: 560 }], ['two', 2, { width: 1280, height: 720 }], ['four', 4, { width: 1280, height: 720 }]]],
  ['a phone', 'phone', [['on its side', 1, { width: 844, height: 390 }], ['upright', 1, { width: 390, height: 844 }]]],
]) test(`a display that is full to the brim has room for buttons and dials: ${name}`, async () => {
  const s = await play(`g.ui.studio.portrait = () => true; g.plane({ size: 60 }); g.players.forEach((p, i) => { const h: any = g.box({ pos: [i * 3, 1, 0], size: [0.6, 2, 0.6], hp: 100, body: 'none' }); p.entity = h; p.camera.follow(h, 'third'); p.hud.bar('health', h)
    g.abilities(p, { slam: { every: 9, aim: true, run() {} }, dash: { every: 4, charge: 0.7, run() {} }, ward: { every: 8, stock: 2, run() {} } }).slam.use(); h.power('Chilli', { seconds: 60, icon: 'chili' }); h.power('Snow', { uses: 3, icon: 'snowflake' }) })
    g.state.boss = g.box({ pos: [1, 1.5, 7], size: [1, 3, 1], hp: 300, body: 'none' })`, { device, config: `${CONTROLS}, players: { max: 4, split: true }, assets: ['font:*']` }), bad = []; await s.page.addScriptTag({ content: await pilotCode() })
  for (const [view, players, size] of views) {
    await s.page.setViewportSize(size); await s.page.waitForFunction((o) => window.__geco.g.render.width === o.width && window.__geco.g.render.height === o.height, size); await s.eval((g, p) => g._enter('play', g.ui.shell.chosen('play', p)), { players }); await s.run(0.5)
    for (const full of [false, true]) { if (full) await s.eval(() => window.__gecoCrowd()); await s.run(0.3); for (const x of await s.eval(() => window.__gecoAudit().out)) bad.push(`${view}${full ? ', full' : ''}: ${x}`) }
    const n = await s.eval(() => [document.querySelectorAll('.geco-kit').length, document.querySelectorAll('.geco-powers .geco-dial').length]); assert.deepEqual(n, [device ? 0 : players, players * 2], view)
  }
  assert.deepEqual(bad, []); await fine(s)
})

test('mistakes name the way out', async () => {
  const s = await play(`g.plane({ size: [20, 0, 20] }); g.state.hero = g.character('knight_m', { pos: [0, 0], control: true })`, { config: CONTROLS }); const say = (fn) => s.eval(`(g) => { try { (${String(fn)})(g, g.state.hero) } catch (e) { return e.message } return 'no error' }`)
  assert.match(await say((g, h) => g.abilities(h, { slan: { run() {} } })), /no action called "slan"[^]*slam[^]*controls/); assert.match(await say((g, h) => g.abilities(h, { slam: { every: 3 } })), /"run" is missing/); assert.match(await say((g, h) => g.abilities(h, { slam: { aim: { shape: 'square' }, run() {} } })), /square/); assert.match(await say((g, h) => g.abilities(h, { slam: { aim: { snap: 'road' }, run() {} } })), /no road[^]*board/)
  assert.match(await say((g) => g.abilities(g.box({ pos: [3, 3] }), { slam: { run() {} } })), /somebody who is played[^]*control/); assert.match(await say((g, h) => h.power('x', { seconds: 0 })), /seconds is 0/); assert.match(await say((g, h) => h.mod('x', { speed: -1 })), /factor/); assert.match(await say((g, h) => g.abilities(h, { slam: { evry: 3, run() {} } })), /evry[^]*every/); await s.close()
})
