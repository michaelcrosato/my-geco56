// Plays small games with real key, mouse and touch events and with pretend controllers.
import test from './part.mjs'
import assert from './assert.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { bare } from '../tools/bare.mjs'
import { ROOT } from '../tools/build.mjs'
import { browser, patience, unseen } from '../tools/browser.mjs'

/** Loads an engine file into node, for parts that need no page. */
const load = async (file) => {
  const out = path.join(ROOT, '.cache', 'tests', `${process.pid}-${path.basename(file, '.ts')}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true })
  await build({ entryPoints: [path.join(ROOT, 'engine', file)], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' }); const m = await import(pathToFileURL(out).href); fs.rmSync(out); return m
}

const near = (a, b, by = 0.02, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)
/** A place to walk about in, with a hero the camera follows and a log of what was pressed. */
const HERO = (camera = `'third'`) => `
  g.plane({ size: [200, 0, 200], mat: 'olive', tag: 'ground' })
  const hero: any = g.add(new THREE.Object3D(), { pos: [0, 0, 0], tag: 'hero' }); g.player.entity = hero
  g.camera.follow(hero, ${camera}); const log: string[] = (g.state.log = [])
  g.update((dt: number) => { hero.pos.addScaledVector(g.input.dir, 6 * dt); for (const a of g.inputs.actions) { if (g.input.pressed(a.name)) log.push('+' + a.name); if (g.input.released(a.name)) log.push('-' + a.name) } })`
const start = async (controls, o = {}) => { const s = await play(o.code ?? HERO(o.camera), { ...o, config: `controls: ${controls}${o.config ? ', ' + o.config : ''}` }); assert.equal(s.state, 'ready', s.state); return s }
const steps = (s, n) => s.page.evaluate((k) => window.__geco.tick(k).then(() => window.__geco.draw()), n)
const log = (s) => s.eval((g) => g.state.log.splice(0))
const fine = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }
/** Pretend controllers: pad(i, { buttons: { 0: 1 }, axes: [x, y, x, y] }) */
const pads = async (s) => {
  await s.page.evaluate(() => {
    window.pads = [null, null, null, null]; window.shakes = []; navigator.getGamepads = () => window.pads
    window.pad = (i, o) => {
      const was = window.pads[i]; if (o === null) { window.pads[i] = null; dispatchEvent(new Event('gamepaddisconnected')); return }
      const n = o.count ?? was?.buttons.length ?? 17, b = Array.from({ length: n }, (_, k) => { const v = o.buttons?.[k] ?? 0; return { value: v, pressed: v > 0.1, touched: v > 0 } })
      window.pads[i] = { index: i, connected: true, id: o.id ?? was?.id ?? 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', mapping: o.mapping ?? was?.mapping ?? 'standard', axes: o.axes ?? [0, 0, 0, 0], buttons: b, vibrationActuator: { playEffect: (t, e) => { window.shakes.push([i, t, e.strongMagnitude, e.duration]); return Promise.resolve('complete') } } }
      if (!was) dispatchEvent(new Event('gamepadconnected'))
    }
  })
  return (i, o) => s.page.evaluate(([a, b]) => window.pad(a, b), [i, o])
}
/** Fingers: await t.down(1, x, y), t.move(1, x, y), t.up(1) */
const fingers = async (s) => {
  const cdp = await s.ctx.newCDPSession(s.page), on = new Map(), send = (type, list = on, timestamp) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...list].map(([id, [x, y]]) => ({ id, x, y })), ...(timestamp && { timestamp }) })
  return { down: (id, x, y, at) => { on.set(id, [x, y]); return send('touchStart', on, at) }, move: (id, x, y) => { on.set(id, [x, y]); return send('touchMove') }, moves: (list) => { for (const [id, x, y] of list) on.set(id, [x, y]); return send('touchMove') }, up: (id, when) => { const at = [[id, on.get(id)]]; on.delete(id); return send('touchEnd', at, when) } }
}
const spot = (s, name) => s.eval((g, n) => { const r = g.inputs.touchRects(), i = g.inputs.devices.order.filter((a) => a.touch && !(a.touch === 'stick' && g.inputs.usesMove)).findIndex((a) => a.name === n), b = r[i + (g.inputs.usesMove ? 1 : 0)]; return [b.x + b.w / 2, b.y + b.h / 2] }, name)

test('keyboard: walking, quick taps, holding, two keys at once, letting go when the window loses focus', async () => {
  const s = await start(`{ jump: true, attack: true, sprint: true }`), k = s.page.keyboard
  await k.down('KeyW'); await steps(s, 60); await k.up('KeyW')
  near(await s.eval((g) => g.player.entity.pos.z), 6, 0.2); await k.down('ArrowRight'); await steps(s, 60); await k.up('ArrowRight'); near(await s.eval((g) => g.player.entity.pos.x), -6, 0.2, 'right is -X when looking along +Z')
  await steps(s, 2); await log(s)
  // A tap that starts and ends between two steps still counts, once, and so do two of them.
  await k.press('Space'); await steps(s, 4); assert.deepEqual(await log(s), ['+jump', '-jump'])
  await k.press('Space'); await k.press('Space'); await steps(s, 6); assert.deepEqual(await log(s), ['+jump', '-jump', '+jump', '-jump'])
  await k.down('KeyA'); await k.down('KeyD'); await steps(s, 1); assert.equal(await s.eval((g) => g.input.move.x), 1, 'the last of two opposite keys wins'); await k.up('KeyD'); await steps(s, 1); assert.equal(await s.eval((g) => g.input.move.x), -1)
  await k.down('ShiftLeft'); await steps(s, 30); near(await s.eval((g) => g.input.held('sprint')), 0.483, 0.03)
  await s.page.evaluate(() => dispatchEvent(new Event('blur'))); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.x, g.input.down('sprint')]), [0, false])
  await k.up('KeyA'); await k.up('ShiftLeft')
  // Typing in a field is not playing.
  await log(s); await s.page.evaluate(() => { const i = document.createElement('input'); i.id = 'field'; document.getElementById('geco').append(i); i.focus() }); await k.type('jump over'); await steps(s, 3)
  assert.deepEqual(await log(s), []); assert.equal(await s.page.evaluate(() => document.getElementById('field').value), 'jump over'); await fine(s)
})

test('mouse: raw look, sensitivity and invert, buttons, wheel for next and previous', async () => {
  const s = await start(`{ attack: true, heavy: true, next: true, prev: true }`), m = s.page.mouse, look = () => s.eval((g) => [g.camera.yaw, g.camera.pitch])
  await m.move(400, 300); await steps(s, 1); const a = await look(); await m.move(500, 300); await steps(s, 1); const b = await look(); near(b[0], a[0] - 0.24 * 0.924, 0.01, 'right turns right'); near(b[1], a[1], 1e-6)
  await m.move(500, 340); await steps(s, 1); const c = await look(); assert.ok(c[1] > b[1] + 0.05, 'down looks down')
  await s.eval((g) => { g.inputs.settings.sensitivity = 2; g.inputs.settings.invert = true }); await m.move(550, 380); await steps(s, 1); const d = await look(); near(c[0] - d[0], (b[0] - a[0]) * -1, 0.01, 'twice as fast'); assert.ok(d[1] < c[1], 'inverted')
  assert.deepEqual(await s.eval((g) => [g.save.$controls.sensitivity, g.save.$controls.invert]), [2, true])
  const turned = await s.eval((g) => g.input.look.x); near(turned, 0, 0.3)
  await m.down(); await steps(s, 1); await m.up(); await m.click(550, 380, { button: 'right' }); await steps(s, 4); assert.deepEqual(await log(s), ['+attack', '-attack', '+heavy', '-heavy'])
  await m.wheel(0, 100); await steps(s, 3); await s.page.waitForTimeout(80); await m.wheel(0, -100); await steps(s, 3); assert.deepEqual(await log(s), ['+next', '-next', '+prev', '-prev']); await fine(s)
})

test('the mouse is held on a click, let go by Escape with the pause menu, and held again after it', async () => {
  const s = await start(`{ attack: true }`, { tool: { look: 'lock' }, live: true, code: `${HERO()}\n;(g as any).pause = () => { g.paused = true; g.state.pauses = (g.state.pauses ?? 0) + 1 }` }), held = () => s.page.evaluate(() => !!document.pointerLockElement)
  const soon = { timeout: await patience(6000) }
  // The test tool counts as a click, so the game may have taken the mouse already.
  await s.page.waitForTimeout(500); await s.eval((g) => g.inputs.devices.keys.unlock()); await s.page.waitForFunction(() => !document.pointerLockElement); await log(s)
  await s.page.mouse.move(300, 300); await s.page.mouse.click(300, 300); await s.page.waitForFunction(() => __geco.g.inputs.devices.keys.locked, null, soon)
  assert.deepEqual(await log(s), [], 'the click that takes the mouse is not an attack')
  await s.page.mouse.down(); await s.page.mouse.up(); await s.page.waitForFunction(() => __geco.g.state.log.length > 1, null, soon); assert.deepEqual(await log(s), ['+attack', '-attack'])
  await s.page.keyboard.press('Escape'); await s.page.waitForFunction(() => !document.pointerLockElement && __geco.g.paused, null, soon); assert.equal(await held(), false); assert.deepEqual(await s.eval((g) => [g.paused, g.state.pauses]), [true, 1])
  await s.page.evaluate(() => { const b = document.createElement('button'); b.id = 'go'; b.style.cssText = 'position:absolute;left:9px;top:9px;width:90px;height:40px;z-index:50'; b.onclick = () => { __geco.g.paused = false }; document.getElementById('geco').append(b) })
  await s.page.click('#go'); await s.page.waitForFunction(() => document.pointerLockElement, null, soon); await fine(s)
})

test('the mouse is never held in pointer games or where the camera does not turn', async () => {
  for (const [controls, camera] of [[`{ pointer: true }`, `'third'`], [`['jump']`, `'side'`]]) {
    const s = await start(controls, { tool: { look: 'lock' }, live: true, camera }); await s.page.mouse.click(300, 300); await s.page.waitForTimeout(200); assert.equal(await s.page.evaluate(() => !!document.pointerLockElement), false); await fine(s)
  }
})

test('controllers: plugged in any time, dead zone, triggers, direction pad, sprint, shaking', async () => {
  const s = await start(`{ jump: true, gas: true, brake: true, sprint: true }`), pad = await pads(s)
  await steps(s, 2); assert.equal(await s.eval((g) => g.player.device), 'keyboard')
  await pad(0, { axes: [0.1, -0.1, 0, 0] }); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.x, g.input.move.y, g.player.device]), [0, 0, 'keyboard'], 'a worn stick does nothing')
  await pad(0, { axes: [0, -1, 0, 0] }); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.y, g.player.device]), [1, 'gamepad'])
  await pad(0, { axes: [0.4, 0, 0, 0] }); await steps(s, 2); const half = await s.eval((g) => g.input.move.x); assert.ok(half > 0.15 && half < 0.4, `${half}`)
  await pad(0, { buttons: { 7: 0.5 } }); await steps(s, 2); const gas = await s.eval((g) => g.input.value('gas')); near(gas, 0.48, 0.03); assert.equal(await s.eval((g) => g.input.down('gas')), true)
  await pad(0, { buttons: { 15: 1, 12: 1 } }); await steps(s, 2); near(await s.eval((g) => g.input.move.x), 0.707, 0.02, 'direction pad walks')
  await log(s); await pad(0, { buttons: { 10: 1 }, axes: [0, -1, 0, 0] }); await steps(s, 2); await pad(0, { axes: [0, -1, 0, 0] }); await steps(s, 20); assert.equal(await s.eval((g) => g.input.down('sprint')), true, 'one click sprints on'); await pad(0, {}); await steps(s, 2); assert.equal(await s.eval((g) => g.input.down('sprint')), false)
  const yaw = await s.eval((g) => g.camera.yaw); await pad(0, { axes: [0, 0, 1, 0] }); await s.run(0.5); const turned = yaw - await s.eval((g) => g.camera.yaw); assert.ok(turned > 1 && turned < 2.6, `turned ${turned}`)
  await s.eval((g) => { g.input.rumble(0.8, 0.2); g.input.rumble(0.1, 0.5) }); assert.deepEqual(await s.page.evaluate(() => window.shakes), [[0, 'dual-rumble', 0.8, 200]])
  await pad(0, null); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.x, g.input.down('gas')]), [0, false]); await fine(s)
})

test('controllers no browser knows are put in order, and look like themselves', async () => {
  const s = await start(`{ jump: true, attack: true, roll: true }`), pad = await pads(s)
  /** Pulls the plug, which pauses the game, and plugs another one in. */
  const swap = async (o) => { await pad(0, null); await s.eval((g) => { g.resume?.() }); await pad(0, o) }
  const family = () => s.eval((g) => g.inputs.devices.pads.connected[0].family), glyph = (a) => s.eval((g, x) => g.glyph(x), a)
  await pad(0, { id: '045e-028e-Microsoft X-Box 360 pad', mapping: '', count: 11, axes: [0, -1, -1, 0, 0, -1, 0, 0] }); await steps(s, 2); assert.equal(await s.eval((g) => g.input.move.y), 1); assert.deepEqual(await s.eval((g) => { const v = g.inputs.devices.pads.connected[0].v; return [v[6], v[7]] }), [0, 0], 'triggers rest at -1')
  await pad(0, { count: 11, axes: [0, 0, -1, 0, 0, 1, 1, 0], buttons: { 0: 1 } }); await steps(s, 2); assert.deepEqual(await s.eval((g) => { const v = g.inputs.devices.pads.connected[0].v; return [v[0], v[7], v[15]] }), [1, 1, 1])
  await swap({ id: '054c-0ce6-DualSense Wireless Controller', mapping: '', count: 13, axes: [0, 0, 0, 0, 0, 0, 0, 0], buttons: { 3: 1 } }); await steps(s, 2); assert.equal(await family(), 'playstation'); assert.equal(await s.eval((g) => g.input.down('attack')), true, 'the square button is 3 on Linux'); assert.match(await glyph('jump'), /stroke="#8ab4ff"/)
  await swap({ id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', mapping: 'standard', count: 17, buttons: { 0: 1 } }); await steps(s, 2); assert.equal(await family(), 'nintendo'); assert.match(await glyph('jump'), />B</, 'the bottom button says B'); assert.match(await glyph('ok'), />A</)
  await swap({ id: 'USB Gamepad (Vendor: 1234 Product: abcd)', mapping: '', count: 12, axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, -1], buttons: { 1: 1 } }); await steps(s, 2); assert.deepEqual(await s.eval((g) => { const v = g.inputs.devices.pads.connected[0].v; return [v[0], v[12], v[13]] }), [1, 1, 0], 'direction pad on one axis'); await fine(s)
})

test('touch: stick where the thumb lands, looking on the right, buttons at the same time, taps on panels left alone', async () => {
  const s = await start(`{ attack: true, jump: true, sprint: true }`, { device: 'phone' }), t = await fingers(s), look = () => s.eval((g) => [g.camera.yaw, g.camera.pitch])
  await steps(s, 2); assert.equal(await s.eval((g) => g.player.device), 'touch'); assert.equal(await s.page.evaluate(() => getComputedStyle(document.querySelector('.geco-touch')).visibility), 'visible')
  await t.down(1, 210, 250); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.x, g.input.move.y]), [0, 0], 'landing does not walk')
  await t.move(1, 210, 198); await steps(s, 2); near(await s.eval((g) => g.input.move.y), 1, 0.12); assert.equal(await s.eval((g) => g.input.down('sprint')), false)
  await t.move(1, 210, 160); await steps(s, 2); assert.equal(await s.eval((g) => g.input.down('sprint')), true, 'pushing past the rim runs')
  const a = await look(); await t.down(2, 560, 150); await t.move(2, 520, 150); await t.move(2, 480, 170); await steps(s, 2); const b = await look(); assert.ok(b[0] > a[0] + 0.3, 'dragging left looks left'); assert.ok(b[1] > a[1] + 0.05); near(await s.eval((g) => g.input.move.y), 1, 0.05, 'still walking')
  const [x, y] = await spot(s, 'jump'); await t.down(3, x + 10, y - 8); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.down('jump'), g.input.down('attack'), g.input.down('sprint')]), [true, false, true]); await t.up(3); await steps(s, 2)
  // Rolling the thumb off a button turns the view instead of pressing the next one.
  const [ax, ay] = await spot(s, 'attack'); await t.up(2); await log(s); await t.down(4, ax, ay); await t.move(4, ax - 60, ay - 40); await steps(s, 2); await t.up(4); await t.up(1); await steps(s, 3); assert.deepEqual(await log(s), ['+attack', '-attack', '-sprint']); assert.deepEqual(await s.eval((g) => [g.input.move.x, g.input.move.y]), [0, 0])
  // A button of the interface on top of the stick side gets its own taps.
  await s.page.evaluate(() => { const e = document.createElement('button'); e.id = 'hud'; e.style.cssText = 'position:absolute;left:180px;top:220px;width:60px;height:60px;z-index:20'; e.onclick = () => { window.taps = (window.taps ?? 0) + 1 }; document.getElementById('geco').append(e) })
  await s.page.touchscreen.tap(210, 250); await steps(s, 2); assert.equal(await s.page.evaluate(() => window.taps), 1); assert.equal(await s.eval((g) => g.inputs.devices.touch.fingers.size), 0)
  // Keys hide the touch controls, a touch brings them back.
  await s.page.keyboard.press('KeyW'); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.player.device, g.inputs.touchRects().length]), ['keyboard', 0]); await s.page.touchscreen.tap(600, 60); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.player.device, g.inputs.touchRects().length]), ['touch', 3]); await fine(s)
})

test('the buttons of the wheel and of the feet take turns as somebody gets in and out; what the game itself asks for stays, and so do abilities', async () => {
  const s = await play(`g.plane({ size: 200 }); const hero = g.character('ranger_f', { control: true, fight: true }), kart = g.vehicle('kart', { pos: [3, 0] }); g.state.in = () => kart.enter(hero); g.state.out = () => kart.leave(); g.update(() => { if (g.input.pressed('jump')) g.state.n = 1 }); g.hud.hint('Hold [drift] in a bend'); void g.lessons([{ say: 'Press [roll]' }]); g.abilities(hero, { dash: { run: () => {} } })`, { device: 'phone', imports: 'vehicleControls', config: `controls: { ...vehicleControls('kart'), jump: true, dash: true, roll: true, attack: true, interact: true }` })
  const there = () => s.eval((g) => g.inputs.devices.touch.buttons.map((b) => b.a.name).filter((n) => n[0] !== '$').sort().join(' ')); await s.eval((g) => { g.input.set({ press: ['drift'] }) }); await s.run(1.5); await s.eval((g) => { g.input.free() }); await s.run(0.1); const feet = await there(); await s.eval((g) => { g.state.in() }); await s.run(1.5); const wheel = await there(); await s.eval((g) => { g.state.out() }); await s.run(1.5)
  assert.equal(feet, 'attack dash interact jump roll'); assert.equal(wheel, 'dash drift interact jump'); assert.equal(await there(), feet); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whoever gets into a plane and out again has the usual keys on foot: Space and the lower button jump there, the same ones work the plane here, and a phone shows no button for jumping beside the stick', async () => {
  const code = `g.plane({ size: 900 }); const hero = g.state.hero = g.character('ranger_f', { control: true, pos: [0, 0] }), plane = g.state.plane = g.vehicle('plane', { driver: false, pos: [5, 0] }); g.use(plane, { label: 'Fly', r: 9, when: () => !plane.rider, run: (who) => plane.enter(who) })`, o = { imports: 'vehicleControls', config: `controls: vehicleControls('plane', { move: true, look: true, jump: true, interact: true, sprint: true, map: true })` }
  const s = await play(code, o), pad = await pads(s), high = async () => { let y = 0; for (let i = 0; i < 24; i++) { await steps(s, 1); y = Math.max(y, await s.eval((g) => g.state.hero.pos.y)) } return y }, keys = await s.eval((g) => Object.fromEntries(g.inputs.devices.order.map((a) => [a.name, [a.keys.join(), a.pads.join()]])))
  await s.run(0.3); await s.page.keyboard.down('Space'); assert.ok(await high() > 0.6, `Space: ${JSON.stringify(keys)}`); await s.page.keyboard.up('Space'); await s.run(1); await pad(0, { buttons: { 0: 1 } }); assert.ok(await high() > 0.6, 'the lower button'); await pad(0, {}); await s.run(1)
  assert.match(keys.sprint[0], /Shift/); assert.match(keys.gas[0], /Shift/); await s.eval((g) => { g.state.plane.enter(g.state.hero) }); await s.run(0.5); await s.page.keyboard.down('Shift'); await s.run(1); assert.ok(await s.eval((g) => g.input.down('gas') && g.state.plane.speed > 3), 'Shift is the throttle'); await s.page.keyboard.up('Shift')
  await s.page.keyboard.press('Space'); await s.run(0.3); assert.ok(await s.eval((g) => g.state.plane.rider === g.state.hero && g.state.plane.grounded), 'nobody jumps in the cockpit'); assert.deepEqual(await s.errors(true), []); await s.close()
  const p = await play(code, { ...o, device: 'phone' }), there = () => p.eval((g) => g.inputs.devices.touch.buttons.map((b) => b.a.name)); await p.run(0.3); assert.ok((await there()).includes('jump')); await p.eval((g) => { g.state.plane.enter(g.state.hero) }); await p.run(1.5); const wheel = await there(); assert.ok(!wheel.includes('jump') && wheel.includes('boost'), wheel.join(' ')); assert.deepEqual(await p.errors(true), []); await p.close()
})
test('touch buttons never overlap, stay inside the safe area and off the stick, on every screen', async () => {
  const { placeButtons } = await load('input/touch.ts'), bad = []; let n = 0
  for (const [w, h] of [[667, 375], [844, 390], [932, 430], [568, 320], [320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 1024]]) for (let count = 1; count <= 12; count++) for (const quiet of [0, 1, 2, 3]) for (const bigs of [1, 2, 3]) for (const size of [0.7, 1, 1.3]) for (const lefty of [false, true]) {
    if (quiet >= count || (size > 1 && (count > 7 || Math.min(w, h) < 375)) || (Math.min(w, h) < 360 && count > 8)) continue
    const side = w > h ? 44 : 0, list = Array.from({ length: count }, (_, i) => ({ big: i < bigs, quiet: i >= count - quiet })), { buttons, stick } = placeButtons(list, { w, h, top: 0, right: side, bottom: 21, left: side, size, stick: true, lefty }), tag = [w, h, count, quiet, bigs, size].join(); n++
    buttons.forEach((b, i) => {
      if (b.x - b.r < side - 1 || b.x + b.r > w - side + 1 || b.y - b.r < 0 || b.y + b.r > h - 20) bad.push(tag + ' outside ' + i)
      if (Math.hypot(b.x - stick.x, b.y - stick.y) < b.r + stick.r) bad.push(tag + ' on the stick ' + i)
      for (let k = 0; k < i; k++) if (Math.hypot(b.x - buttons[k].x, b.y - buttons[k].y) < b.r + buttons[k].r + 1.5) bad.push(tag + ' overlap ' + i + ' ' + k)
    })
  }
  assert.ok(n > 1500, `${n}`); assert.deepEqual(bad.slice(0, 9), [], `${bad.length} of ${n}`)
})

/** A table seen from above with three towers, one of them only a picture without a body. */
const TABLE = (camera = `{ mode: 'iso', distance: 34, pan: true, zoom: [10, 60], bounds: [-40, -40, 40, 40] }`) => `
  g.plane({ size: [200, 0, 200], mat: 'olive', tag: 'ground' }); g.camera.follow([0, 0, 0], ${camera})
  const clicks: string[] = (g.state.clicks = []), log: string[] = (g.state.log = [])
  for (const [n, x, z] of [['a', 0, 0], ['b', 6, 0], ['c', 0, 6]] as const) g.box({ pos: [x, 0.75, z], size: 1.5, tag: ['tower', n], body: n === 'c' ? 'none' : 'static' }).on('click', (p: any) => clicks.push(n + ' ' + p.name))
  g.update(() => { const p = g.input.pointer; if (p.tap) log.push('tap'); if (p.alt) log.push('alt'); if (p.pressed) log.push('down'); if (p.released) log.push('up'); if (g.state.take && p.pressed) p.taken = true; g.state.dragX = (g.state.dragX ?? 0) + p.dragX; g.state.zoom = (g.state.zoom ?? 0) + p.zoom; g.state.turn = (g.state.turn ?? 0) + p.turn })`
const where = (s, at) => s.eval((g, p) => { const v = g.camera.three.position.clone().set(...p), r = g.render.toScreen(v); return [r.x, r.y] }, at)

test('pointing with the mouse: what is under it, clicks, dragging the map, zooming to a point', async () => {
  const s = await start(`{ pointer: true, build: true }`, { code: TABLE() }), m = s.page.mouse; await steps(s, 3)
  const [x, y] = await where(s, [6, 0.75, 0]); await m.move(x, y); await steps(s, 2); assert.deepEqual(await s.eval((g) => { const p = g.input.pointer; return [p.over?.is('b'), p.active, p.down] }), [true, true, false]); near(await s.eval((g) => g.input.pointer.ground.x), 6, 1)
  await m.click(x, y); await steps(s, 4); assert.deepEqual(await s.eval((g) => g.state.clicks), ['b Player 1']); assert.deepEqual(await log(s), ['down', 'tap', 'up'])
  const [cx, cy] = await where(s, [0, 0.75, 6]); await m.click(cx + 2, cy); await steps(s, 4); assert.deepEqual(await s.eval((g) => g.state.clicks.splice(0)), ['b Player 1', 'c Player 1'], 'a thing without a body')
  await log(s); await m.click(cx, cy, { button: 'right' }); await steps(s, 3); assert.deepEqual(await log(s), ['alt'])
  // Dragging the ground keeps the same spot under the mouse.
  const [gx, gy] = await where(s, [-3, 0, -3]); await m.move(gx, gy); await m.down(); await steps(s, 1); await m.move(gx + 60, gy + 30, { steps: 3 }); await steps(s, 1); await m.move(gx + 160, gy + 50, { steps: 5 }); await steps(s, 1); const [nx, ny] = await where(s, [-3, 0, -3]); near(nx, gx + 160, 9, 'dragged x'); near(ny, gy + 50, 9, 'dragged y'); await m.up(); await steps(s, 2); assert.deepEqual((await log(s)).filter((l) => l === 'tap'), [])
  await s.run(1.5); const at = await s.eval((g) => ({ x: g.camera.target.x, z: g.camera.target.z })); await s.eval((g) => { g.state.take = true }); await m.move(400, 300); await m.down(); await steps(s, 1); await m.move(500, 330, { steps: 4 }); await steps(s, 2); await m.up(); await steps(s, 3); assert.deepEqual(await s.eval((g) => ({ x: g.camera.target.x, z: g.camera.target.z })), at, 'taken: the camera stays')
  assert.ok(await s.eval((g) => g.state.dragX) > 0.05); const spotAt = [300, 420], ground = () => s.eval((g) => g.input.pointer.ground.toArray()); await m.move(...spotAt); await steps(s, 2); const a = await ground(), d0 = await s.eval((g) => g.camera.distance)
  for (let i = 0; i < 4; i++) { await m.wheel(0, -100); await steps(s, 6) } await s.run(0.6); await m.move(spotAt[0] + 1, spotAt[1]); await steps(s, 2); const b = await ground(); assert.ok(await s.eval((g) => g.camera.distance) < d0 * 0.75); near(a[0], b[0], 0.6, 'zooms to the mouse'); near(a[2], b[2], 0.6); near(await s.eval((g) => g.state.zoom), 4, 0.05); await fine(s)
})

test('pointing with fingers: taps beside small things, long touch, pinch, two fingers turning', async () => {
  const s = await start(`{ pointer: true, build: true }`, { code: TABLE(), device: 'phone' }), t = await fingers(s); await steps(s, 3)
  const [x, y] = await where(s, [0, 0.75, 0]); await s.page.touchscreen.tap(x + 20, y - 12); await steps(s, 4); assert.deepEqual(await s.eval((g) => g.state.clicks.splice(0)), ['a Player 1'], 'a near miss of a thumb')
  await log(s); await t.down(1, 400, 120); for (let i = 0; i < 40; i++) await steps(s, 1); assert.deepEqual(await log(s), ['down', 'up', 'alt']); await t.up(1); await steps(s, 2); assert.deepEqual(await log(s), [], 'lifting after a long touch is not a tap')
  await t.down(1, 400, 120); await steps(s, 1); await s.page.waitForTimeout(600); await t.up(1); await steps(s, 2); assert.deepEqual(await log(s), ['down', 'tap', 'up'], 'where a tool holds the time a tap may take a while on the clock')
  const d0 = await s.eval((g) => g.camera.distance); await t.down(1, 380, 200); await steps(s, 1); await t.down(2, 460, 200); await steps(s, 1); for (let i = 1; i <= 6; i++) { await t.moves([[1, 380 - i * 8, 200], [2, 460 + i * 8, 200]]); await steps(s, 1) } await s.run(0.5); const d1 = await s.eval((g) => g.camera.distance); near(d1 / d0, 80 / 176, 0.06, 'spreading by 2.2 comes 2.2 times closer')
  await s.eval((g) => { g.state.turn = 0 }); for (let i = 1; i <= 5; i++) { const a = i * 0.12; await t.moves([[1, 420 - Math.cos(a) * 88, 200 - Math.sin(a) * 88], [2, 420 + Math.cos(a) * 88, 200 + Math.sin(a) * 88]]); await steps(s, 1) } near(await s.eval((g) => g.state.turn), 0.6, 0.05); await t.up(1); await t.up(2); await steps(s, 3); assert.deepEqual((await log(s)).filter((l) => l === 'tap'), []); await fine(s)
})

test('the mouse finds whoever stands there by their height and anything else by its size, also where it has been made bigger or smaller', async () => {
  const s = await start(`{ pointer: true }`, { code: `g.plane({ size: [200, 0, 200], mat: 'olive' }); g.camera.follow([0, 0, 0], { mode: 'top', distance: 40 }); g.character('knight_m', { pos: [0, 0], tag: 'man' }); g.creature('wolf', { pos: [8, 0], tag: 'wolf' }); g.box({ pos: [-8, 0.5, 0], size: 1, scale: 4, tag: 'big', body: 'none' }).on('click', () => {}); g.box({ pos: [0, 0.5, 9], size: 4, scale: 0.25, tag: 'small', body: 'none' }).on('click', () => {}); g.state.thing = () => g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), { pos: [-9, 0.5, -9], tag: 'big' })` }); await steps(s, 3)
  const over = async (at) => { const [x, y] = await where(s, at); await s.page.mouse.move(x, y); await steps(s, 2); return s.eval((g) => { const e = g.input.pointer.over; return ['man', 'wolf', 'big', 'small'].find((t) => e?.is(t)) ?? null }) }
  assert.deepEqual([await over([0, 0.9, 0]), await over([8, 0.4, 0]), await over([-8, 0.5, 0]), await over([-9.6, 0.5, 1.6]), await over([0, 0.5, 9]), await over([0, 0.5, 14]), await over([14, 0, -9])], ['man', 'wolf', 'big', 'big', 'small', null, null])
  // Whoever is small when the mouse first finds them and grows later, and a thing that is there for a step before the picture shows it.
  await s.eval(async (g) => { const e = g.state.cub = g.creature('wolf', { pos: [0, -9], tall: 3, tag: 'small', physics: 'none', hp: 3 }); e.scale.setScalar(0.4); const p = g.state.pop = g.state.thing(); p.scale.setScalar(0.01); await __geco.tick(2) }); await steps(s, 2); await s.eval((g) => { g.state.cub.scale.setScalar(1); g.state.pop.scale.setScalar(4) }); await steps(s, 3)
  assert.deepEqual([await over([0, 1.5, -9]), await over([2.2, 1.5, -9]), await over([-9, 0.5, -9]), await over([-10.5, 0.5, -7.4])], ['small', null, 'big', 'big']); await fine(s)
})

test('dragging a scene that turns takes hold of it: it goes the way of the fingers', async () => {
  const s = await start(`{ pointer: true }`, { code: TABLE(`{ mode: 'iso', distance: 34, turn: true, pitch: 1.1 }`), device: 'phone' }), t = await fingers(s), yaw = () => s.eval((g) => g.camera.yaw); await s.run(0.3)
  const a = await yaw(); await t.down(1, 400, 200); await steps(s, 1); await t.move(1, 440, 200); await steps(s, 1); await t.move(1, 480, 200); await steps(s, 2); await t.up(1); const b = await yaw(); assert.ok(b > a + 0.2, `${a} ${b}`); await s.run(0.2)
  // The spot of ground under one of two turning fingers stays under it.
  const [cx, cy] = await where(s, [0, 0.5, 0]), R = 90, at = (g) => [cx + Math.cos(g) * R, cy + Math.sin(g) * R]
  await t.down(1, ...at(0)); await steps(s, 1); const spot = await s.eval((g) => g.input.pointer.ground.toArray()); await t.down(2, ...at(Math.PI)); await steps(s, 1); for (let i = 1; i <= 6; i++) { await t.moves([[1, ...at(i * 0.1)], [2, ...at(Math.PI + i * 0.1)]]); await steps(s, 1) } await steps(s, 1)
  const [x, y] = await where(s, spot), [wx, wy] = at(0.6); near(x, wx, 16, 'turned with the finger, x'); near(y, wy, 16, 'turned with the finger, y'); await t.up(1); await t.up(2); await steps(s, 2); await fine(s)
})

test('thumbs get help: the view slows over a target in sight, not behind a wall, and can be left alone', async () => {
  const code = `${HERO(`{ mode: 'first' }`)}; const foe = g.box({ pos: [0, 1, 12], size: [1, 2, 1], tag: 'foe', hp: 5 }); g.state.wall = () => g.box({ pos: [0, 2, 6], size: [6, 4, 0.4], body: 'static' }); void foe`
  const s = await start(`{ fire: true }`, { code }), pad = await pads(s); await pad(0, { buttons: { 3: 1 } }); await s.run(0.4); await pad(0, {}); const turn = async () => { await s.eval((g) => { g.camera.yaw = 0; g.camera.pitch = -0.02 }); await s.run(0.3); const a = await s.eval((g) => g.camera.yaw); await pad(0, { axes: [0, 0, 0.5, 0] }); await steps(s, 2); await pad(0, {}); return a - await s.eval((g) => g.camera.yaw) }
  const slow = await turn(); await s.eval((g) => { g.inputs.settings.assist = false }); await s.run(0.3); const free = await turn(); await s.eval((g) => { g.inputs.settings.assist = true; g.state.wall() }); await s.run(0.3); const hidden = await turn(); assert.ok(slow < free * 0.7, `${slow} ${free}`); near(hidden, free, free * 0.05, 'a wall between'); await fine(s)
})

test('a controller points with a cursor, and presses buttons of the page with it', async () => {
  const s = await start(`{ pointer: true, build: true, speed: true }`, { code: TABLE() }), pad = await pads(s); await steps(s, 3)
  await pad(0, { axes: [1, 0, 0, 0] }); await s.run(0.25); const x = await s.eval((g) => g.input.pointer.x); assert.ok(x > 0.58 && x < 0.8, `${x}`); await pad(0, {})
  await s.eval((g) => { const v = g.camera.three.position.clone().set(6, 0.75, 0), r = g.render.toScreen(v), q = g.inputs.devices.seat(g.player).point; q.x = r.x / 1280; q.y = r.y / 720 }); await steps(s, 2); await pad(0, { buttons: { 0: 1 } }); await steps(s, 3); await pad(0, {}); await steps(s, 3); assert.deepEqual(await s.eval((g) => g.state.clicks.splice(0)), ['b Player 1'])
  assert.equal(await s.page.evaluate(() => document.querySelector('.geco-cursor.ui-on') !== null), true); assert.equal(await s.eval((g) => g.inputs.actions.some((a) => a.pads.includes('a'))), false, 'the bottom button is for clicking')
  await s.page.evaluate(() => { const b = document.createElement('button'); b.style.cssText = 'position:absolute;left:600px;top:320px;width:90px;height:80px;z-index:20'; b.onclick = () => { window.pressed = 1 }; document.getElementById('geco').append(b) }); await s.eval((g) => { const q = g.inputs.devices.seat(g.player).point; q.x = 0.5; q.y = 0.5; g.state.clicks.length = 0 })
  await steps(s, 2); await pad(0, { buttons: { 0: 1 } }); await steps(s, 2); await pad(0, {}); await steps(s, 3); assert.equal(await s.page.evaluate(() => window.pressed), 1); assert.deepEqual(await s.eval((g) => [...g.state.clicks, g.inputs.devices.kind(g.player)]), ['gamepad'], 'that was nobody\'s finger')
  const t0 = await s.eval((g) => g.camera.target.toArray()); await pad(0, { axes: [0, 0, 0, -1] }); await s.run(0.4); const t1 = await s.eval((g) => g.camera.target.toArray()); assert.ok(Math.hypot(t1[0] - t0[0], t1[2] - t0[2]) > 1, 'the right stick moves the map'); await pad(0, {}); await fine(s)
})

test('code that steps through things with the stick gets the stick, not a cursor', async () => {
  const code = `${TABLE()}; g.state.on = true; g.state.moves = []; g.update(() => { if (!g.state.on) return; const m = g.input.move; if (Math.hypot(m.x, m.y) > 0.5) g.state.moves.push([Math.round(m.x), Math.round(m.y)]); if (g.input.pressed('confirm')) log.push('confirm') })`
  const s = await start(`{ pointer: true, confirm: true, cancel: true }`, { code }), pad = await pads(s), moves = () => s.eval((g) => g.state.moves.splice(0)[0]), cursor = () => s.page.evaluate(() => document.querySelector('.geco-cursor.ui-on') !== null)
  await pad(0, {}); await steps(s, 2); await pad(0, { buttons: { 15: 1 } }); await steps(s, 2); assert.deepEqual(await moves(), [1, 0]); await pad(0, { axes: [0, -1, 0, 0] }); await steps(s, 2); assert.deepEqual(await moves(), [0, 1]); assert.equal(await cursor(), false)
  await log(s); await pad(0, { buttons: { 0: 1 } }); await steps(s, 2); await pad(0, {}); await steps(s, 3); assert.deepEqual(await log(s), ['confirm']); assert.match(await s.eval((g) => g.glyph('confirm')), /ui-xbox geco-a/)
  await s.page.keyboard.press('ArrowLeft'); await steps(s, 2); assert.deepEqual(await moves(), [-1, 0]); const at = await s.eval((g) => g.camera.target.toArray()); await s.page.keyboard.down('KeyW'); await s.run(0.3); await s.page.keyboard.up('KeyW'); assert.equal(await moves(), undefined); assert.notDeepEqual(await s.eval((g) => g.camera.target.toArray()), at, 'W A S D still move the map')
  // When it stops, for aiming at the ground say, the cursor is back.
  await s.eval((g) => { g.state.on = false }); await pad(0, { axes: [0.6, 0, 0, 0] }); await s.run(0.5); assert.equal(await cursor(), true); await pad(0, {}); await steps(s, 2); await log(s); await pad(0, { buttons: { 0: 1 } }); await steps(s, 2); await pad(0, {}); await steps(s, 2); assert.deepEqual(await log(s), ['down', 'tap', 'up']); await fine(s)
})

test('the touch button says what can be used, and steps aside in cutscenes', async () => {
  const s = await start(`{ attack: true, interact: true }`, { device: 'phone' }), text = () => s.page.evaluate(() => document.querySelectorAll('.geco-btn span')[1].textContent), shown = () => s.page.evaluate(() => document.querySelector('.geco-touch').classList.contains('ui-show')); await steps(s, 2); assert.equal(await text(), 'Use')
  await s.eval((g) => g.emit('usable', g.player, { label: 'Open', action: 'interact' })); assert.equal(await text(), 'Open'); await s.eval((g) => g.emit('usable', g.player, null)); assert.equal(await text(), 'Use')
  await s.eval((g) => { g.filming = true }); await steps(s, 1); assert.equal(await shown(), false); const t = await fingers(s), [x, y] = [700, 320]; await t.down(1, x, y); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.pointer.down, g.input._now]), [true, 0], 'holding a finger anywhere can skip'); await t.up(1); await steps(s, 2)
  await s.eval((g) => { g.filming = false; g.inputs.button('interact', { show: false }) }); await steps(s, 1); assert.equal(await shown(), true); assert.equal((await s.eval((g) => g.inputs.touchRects())).length, 2); await s.eval((g) => g.restart(0)); await steps(s, 3); assert.equal((await s.eval((g) => g.inputs.touchRects())).length, 3, 'a new scene has all its buttons'); await fine(s)
  // In first person the button to throw is away while the game says that there is nothing left. The next round begins with everything.
  const f = await start(`['throw', 'jump']`, { device: 'phone', code: `g.plane({ size: 60 }); g.character('ranger_f', { control: true, camera: 'first' }); if (g.state.last = !g.session.on) { g.session.on = true; g.after(0.3, () => g.inputs.button('throw', { count: 0 })) }` }), away = () => f.eval((g) => [g.state.last, g.inputs.devices.touch.idle.has('throw')])
  await f.run(1); assert.deepEqual(await away(), [true, true]); await f.eval((g) => g.restart(0)); await f.run(1); assert.deepEqual(await away(), [false, false]); await fine(f)
})

test('a button that is known loses its name, but never the word for what can be done here', async () => {
  const s = await start(`{ attack: true, interact: true }`, { device: 'phone' }), offer = (label) => s.eval((g, l) => g.emit('usable', g.player, l && { label: l, action: 'interact' }), label)
  const reads = () => s.page.evaluate(() => { const e = document.querySelectorAll('.geco-btn span')[1]; for (const a of e.getAnimations()) a.finish(); return +getComputedStyle(e).opacity > 0.5 ? e.textContent : '' })
  await steps(s, 2); const at = await spot(s, 'interact'), tap = async () => { await s.page.touchscreen.tap(...at); await steps(s, 2) }; assert.equal(await reads(), 'Use'); for (let i = 0; i < 3; i++) await tap(); assert.equal(await reads(), '')
  await offer('Hide'); assert.equal(await reads(), 'Hide'); await tap(); await offer('Get out'); assert.equal(await reads(), 'Get out'); await s.eval((g) => g.inputs.devices.touch.build(true)); assert.equal(await reads(), 'Get out', 'also when the buttons are made anew'); await offer(null); assert.equal(await reads(), ''); await fine(s)
})

test('on touch the free space is a button when there is nothing to look at', async () => {
  const tap = async (s, x, y) => { await s.page.touchscreen.tap(x, y); await steps(s, 4); return (await log(s)).filter((l) => l[0] === '+') }
  const one = await start(`{ move: false, look: false, jump: true }`, { device: 'phone', camera: `'side'` }); await steps(one, 2); assert.deepEqual([await tap(one, 100, 80), await tap(one, 500, 300)], [['+jump'], ['+jump']]); await fine(one)
  const two = await start(`{ move: false, look: false, left: { label: 'Left' }, right: { label: 'Right' } }`, { device: 'portrait', camera: `'fixed'` }); await steps(two, 2); assert.deepEqual([await tap(two, 60, 300), await tap(two, 330, 300)], [['+left'], ['+right']]); await fine(two)
  const side = await start(`{ jump: true, attack: true }`, { device: 'phone', camera: `'side'` }), t = await fingers(side); await steps(side, 2); assert.deepEqual(await tap(side, 560, 120), ['+attack'], 'the button in the corner'); await t.down(1, 150, 250); await t.move(1, 200, 250); await steps(side, 2); assert.ok(await side.eval((g) => g.input.move.x) > 0.8); await t.up(1); await fine(side)
})

test('seen from above, mouse, right stick and right thumb all aim around the hero', async () => {
  const code = HERO(`'top'`), s = await start(`{ fire: true }`, { code }), pad = await pads(s); await s.run(0.5)
  const ground = () => s.eval((g) => [g.input.pointer.active, ...g.input.pointer.ground.toArray().map((v) => Math.round(v * 10) / 10)])
  const [x, y] = await where(s, [-4, 0, 3]); await s.page.mouse.move(x - 5, y); await s.page.mouse.move(x, y); await steps(s, 2); const m = await ground(); assert.equal(m[0], true); near(m[1], -4, 0.4); near(m[3], 3, 0.4)
  await pad(0, { axes: [0, 0, 1, 0] }); await steps(s, 3); const p = await ground(); assert.equal(p[0], true); assert.ok(p[1] < -2 && Math.abs(p[3]) < 1.5, `right is -X: ${p}`); await pad(0, {}); await s.page.waitForTimeout(220); await steps(s, 2); assert.equal((await ground())[0], false); await fine(s)
  const f = await start(`{ fire: true, throw: true }`, { code, device: 'phone' }), t = await fingers(f); await f.run(0.4); const [bx, by] = await spot(f, 'fire'); await t.down(1, bx, by); await t.move(1, bx - 20, by - 5); await t.move(1, bx, by - 60); await steps(f, 2)
  const a = await f.eval((g) => [g.input.pointer.active, g.input.down('fire'), ...g.input.pointer.ground.toArray()]); assert.deepEqual(a.slice(0, 2), [true, true]); assert.ok(a[4] > 2 && Math.abs(a[2]) < 1.5, `up is +Z: ${a}`); await t.up(1); await steps(f, 2); assert.equal(await f.eval((g) => g.input.pointer.active), true, 'still aimed on the step it lets go'); await fine(f)
})

test('going back on a phone opens the pause menu and closes it again; on a computer the page is left alone', async () => {
  const s = await start(`{ jump: true }`), url = s.page.url(), b = await browser()
  for (const [phone, steps] of [[true, [true, false, true]], [false, []]]) {
    const ctx = await b.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : {}), p = await ctx.newPage(); await unseen(p); await p.goto(url); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: await patience(30000) })
    const before = await p.evaluate(() => history.length); await p.evaluate(() => { window.__geco.g.go('play') }); await p.waitForFunction(() => window.__geco.g.sceneName === 'play' && window.__geco.g.time > 0.1, null, { timeout: await patience(30000) })
    assert.equal(await p.evaluate(() => history.length) - before, phone ? 1 : 0); for (const paused of steps) { await p.evaluate(() => { history.back() }); await p.waitForFunction((x) => window.__geco.g.paused === x, paused, { timeout: await patience(10000) }) } await ctx.close()
  }
  await s.close()
})
test('several players at one machine: controllers first, then halves of the keyboard; views are split', async () => {
  const code = `g.plane({ size: 60, mat: 'olive' }); g.state.cams = g.players.map((p: any) => { const e = g.add(new THREE.Object3D(), { pos: [p.index * 4, 0, 0] }); p.entity = e; p.camera.follow(e, 'third'); return p.view })`
  const s = await start(`['jump', 'attack']`, { code, config: `players: { min: 3, max: 3, split: true }` }), pad = await pads(s), k = s.page.keyboard; await steps(s, 2)
  assert.deepEqual(await s.eval((g) => [g.state.cams, g.render.rigs.length]), [[0, 1, 2], 3]); const now = () => s.eval((g) => g.players.map((p) => [p.input.move.x, p.input.move.y, +p.input.down('jump'), +p.input.down('attack')]))
  await k.down('KeyW'); await k.down('ArrowLeft'); await k.down('Space'); await steps(s, 2); assert.deepEqual(await now(), [[0, 1, 1, 0], [-1, 0, 0, 0], [0, 0, 0, 0]]); for (const c of ['KeyW', 'ArrowLeft', 'Space']) await k.up(c)
  await k.down('Enter'); await k.down('ShiftRight'); await k.down('KeyF'); await steps(s, 2); assert.deepEqual((await now()).map((x) => x.slice(2)), [[0, 1], [1, 1], [0, 0]]); for (const c of ['Enter', 'ShiftRight', 'KeyF']) await k.up(c)
  // Two controllers: the first person keeps the whole keyboard, the others get the controllers.
  await pad(0, {}); await pad(1, { buttons: { 0: 1 }, axes: [0, -1, 0, 0] }); await steps(s, 2); await k.down('ArrowUp'); await steps(s, 2); assert.deepEqual(await now(), [[0, 1, 0, 0], [0, 0, 0, 0], [0, 1, 1, 0]]); await k.up('ArrowUp'); assert.deepEqual(await s.eval((g) => g.players.map((p) => p.device)), ['keyboard', 'gamepad', 'gamepad'])
  assert.match(await s.eval((g) => g.glyph('jump', g.players[1])), /geco-pad ui-xbox geco-a/); assert.match(await s.eval((g) => g.glyph('jump', g.players[0])), />Space</); await fine(s)
})

test('a lobby: press a button to join, with controllers and both halves of the keyboard', async () => {
  const s = await start(`['jump']`, { code: `g.plane({ size: 60 }); g.state.seen = []; g.state.stop = g.inputs.joining((d: any) => { const p = g.inputs.join(d); g.state.seen.push([d.id, d.kind, d.name, p?.index]) }); g.inputs.menu((key: any, p: any, d: any) => g.state.seen.push([key, p?.index, d.id]))`, config: `players: { min: 1, max: 4, bots: true }` }), pad = await pads(s), k = s.page.keyboard, seen = () => s.eval((g) => g.state.seen.splice(0)); await steps(s, 1)
  assert.deepEqual(await s.eval((g) => g.players.map((p) => p.bot)), [false, true, true, true])
  await pad(2, {}); await steps(s, 1); await pad(2, { buttons: { 0: 1 } }); await steps(s, 1); await pad(2, {}); await steps(s, 1); assert.deepEqual(await seen(), [['pad:2', 'gamepad', 'Controller 3', 0]])
  await k.press('Enter'); await k.press('Space'); await steps(s, 1); assert.equal(await s.eval((g) => g.players.filter((p) => !p.bot).length), 2, 'keys that belong to somebody add nobody'); await k.press('KeyJ'); await steps(s, 1); assert.deepEqual((await seen()).filter((x) => x.length === 4), [['keys:right', 'keyboard', 'Keyboard, arrow keys', 1], ['keys:left', 'keyboard', 'Keyboard, W A S D', 2]])
  assert.deepEqual(await s.eval((g) => g.players.map((p) => [p.bot, p.device])), [[false, 'gamepad'], [false, 'keyboard'], [false, 'keyboard'], [true, 'bot']]); await k.press('ArrowLeft'); await k.press('KeyD'); await pad(2, { buttons: { 13: 1 } }); await steps(s, 1); await pad(2, { buttons: { 1: 1 } }); await steps(s, 1); assert.deepEqual(await seen(), [['left', 1, 'keys:right'], ['right', 2, 'keys:left'], ['down', 0, 'pad:2'], ['back', 0, 'pad:2']])
  await s.eval((g) => g.inputs.leave(g.players[1])); assert.deepEqual(await s.eval((g) => g.players.map((p) => p.bot)), [false, true, false, true]); await fine(s)
})

test('in a lobby of a game\'s own every controller lets somebody in, and one that is pulled out later says whose it was', async () => {
  const s = await start(`['jump']`, { code: `g.plane({ size: 60 }); g.state.seen = []; g.state.stop = g.inputs.joining((d: any) => { g.state.seen.push([d.id, g.inputs.join(d)?.index]) })`, config: `players: { min: 1, max: 4 }` }), pad = await pads(s), seen = () => s.eval((g) => g.state.seen.splice(0)); await steps(s, 1)
  const press = async (i) => { await pad(i, {}); await steps(s, 1); await pad(i, { buttons: { 0: 1 } }); await steps(s, 1); await pad(i, {}); await steps(s, 1) }; await press(0); await press(1); await press(3); await press(1); assert.deepEqual(await seen(), [['pad:0', 0], ['pad:1', 1], ['pad:3', 2]])
  await s.eval((g) => { g.state.stop(); g.on('pause', (p) => { g.state.who = p.name }) }); await pad(1, null); await steps(s, 2); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.paused, g.state.who, document.querySelector('.ui-pausescreen>.ui-txt')?.textContent]), [true, 'Player 2', 'Player 2: Controller lost']); await pad(1, {}); await steps(s, 1); await s.run(0.1); assert.equal(await s.eval(() => document.querySelector('.ui-pausescreen>.ui-txt')), null, 'it is back'); await fine(s)
})

test('a menu that one player closes takes nothing out of the hands of the others, and whose controller died plays on with a spare one', async () => {
  const s = await start(`['jump', 'attack']`, { code: `g.plane({ size: 60 }); for (const p of g.players) p.entity = g.add(new THREE.Object3D(), { pos: [p.index * 4, 0, 0] })`, config: `players: { min: 2, max: 2, split: true }` }), pad = await pads(s), A = { buttons: { 0: 1 } }, down = () => s.eval((g) => g.players.map((p) => p.input.down('jump')))
  for (const i of [0, 1, 2]) await pad(i, {}); await steps(s, 2); await s.eval((g) => { g.players.forEach((p, i) => g.inputs.join(g.inputs.devices.controller(`pad:${i}`), p)); g.state.shut = g.inputs.menu(() => {}, { player: g.players[1] }) })
  await pad(0, A); await steps(s, 2); await pad(1, A); await steps(s, 1); await s.eval((g) => g.state.shut()); await steps(s, 2); assert.deepEqual(await down(), [true, false], 'only what closed the menu waits until it is let go'); for (const i of [0, 1]) await pad(i, {}); await steps(s, 2)
  await pad(2, A); await steps(s, 2); assert.deepEqual(await down(), [false, false], 'nobody has it'); await pad(2, {}); await pad(1, null); await steps(s, 2); await s.eval((g) => g.resume()); await steps(s, 2); await pad(2, A); await steps(s, 2); assert.deepEqual(await down(), [false, true]); await pad(2, {}); await pad(1, {}); await steps(s, 2); await pad(1, A); await steps(s, 2); assert.deepEqual(await down(), [false, true], 'and their own counts again'); await fine(s)
})

test('menus: every device moves through them, the game hears nothing, and a button that chose something waits', async () => {
  const s = await start(`{ jump: true, attack: true }`), pad = await pads(s), k = s.page.keyboard; await steps(s, 1)
  await s.eval((g) => { const d = document.createElement('div'); d.id = 'menu'; d.style.cssText = 'position:absolute;inset:100px;z-index:30;display:grid;grid-template-columns:100px 100px;gap:20px'; d.innerHTML = [1, 2, 3, 4].map((i) => `<button style="height:60px">${i}</button>`).join('') + '<input type="range" min="0" max="10" value="5">'; for (const b of d.querySelectorAll('button')) b.onclick = () => { window.chosen = b.textContent }; g.root.append(d); g.state.keys = []; g.state.close = g.inputs.menu((key) => g.state.keys.push(key), { inside: d }) })
  const at = () => s.page.evaluate(() => document.activeElement.textContent || document.activeElement.value); assert.equal(await at(), '1'); await k.press('ArrowRight'); assert.equal(await at(), '2'); await k.press('KeyS'); assert.equal(await at(), '4'); await k.press('Enter'); assert.equal(await s.page.evaluate(() => window.chosen), '4')
  await pad(0, {}); await steps(s, 1); await pad(0, { axes: [-1, 0, 0, 0] }); await steps(s, 1); assert.equal(await at(), '3'); await steps(s, 1); assert.equal(await at(), '3', 'one push is one move'); await pad(0, {}); await steps(s, 1); await pad(0, { buttons: { 13: 1 } }); await steps(s, 1); assert.equal(await at(), '5'); await pad(0, { buttons: { 15: 1 } }); await steps(s, 1); assert.equal(await at(), '6', 'a slider moves'); await pad(0, { buttons: { 1: 1 } }); await steps(s, 1)
  assert.deepEqual(await s.eval((g) => g.state.keys), ['back']); await k.down('KeyW'); await steps(s, 2); assert.deepEqual(await s.eval((g) => [g.input.move.y, g.state.log.length]), [0, 0], 'the game hears nothing'); await k.up('KeyW')
  // The button that closes the menu does not jump; pressed again it does.
  await pad(0, {}); await steps(s, 1); await pad(0, { buttons: { 0: 1 } }); await steps(s, 1); await s.eval((g) => { g.state.close(); document.getElementById('menu').remove() }); await steps(s, 5); assert.deepEqual(await log(s), []); await pad(0, {}); await steps(s, 2); await pad(0, { buttons: { 0: 1 } }); await steps(s, 2); assert.deepEqual(await log(s), ['+jump'])
  // Only one of two players is in a menu; and a menu ends with its scene.
  await s.eval((g) => { g.inputs.menu(() => {}); g.restart(0) }); await steps(s, 3); await k.down('KeyW'); await steps(s, 2); assert.equal(await s.eval((g) => g.input.move.y), 1); await fine(s)
})

test('without a menu of ours, controllers work the buttons of any page', async () => {
  const s = await start(`{ jump: true }`), pad = await pads(s); await steps(s, 1); await s.eval((g) => { g.paused = true; const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:100px;z-index:30'; d.innerHTML = '<button>Resume</button><br><br><button>Quit</button>'; for (const b of d.querySelectorAll('button')) b.onclick = () => { window.chosen = b.textContent }; g.root.append(d); addEventListener('keydown', (e) => { (window.heard ??= []).push(e.key) }) })
  const draw = () => s.page.evaluate(() => window.__geco.draw()); await pad(0, {}); await draw(); for (const b of [13, 13, 0]) { await pad(0, { buttons: { [b]: 1 } }); await draw(); await pad(0, {}); await draw() }
  assert.equal(await s.page.evaluate(() => window.chosen), 'Quit'); assert.deepEqual(await s.page.evaluate(() => window.heard), ['ArrowDown', 'ArrowDown', 'Enter']); await fine(s)
})

test('changing keys: the next press is taken, a clash is swapped, it is kept, and it can be undone', async () => {
  const s = await start(`{ jump: true, attack: true, interact: true }`), k = s.page.keyboard, bind = async (action, slot, press) => { await s.eval((g, a) => { g.state.done = undefined; g.inputs.rebind(a[0], a[1]).then((r) => { g.state.done = r }) }, [action, slot]); await press(); await s.page.waitForFunction(() => __geco.g.state.done !== undefined); return s.eval((g) => g.state.done) }
  assert.equal(await bind('jump', 'key', () => k.press('KeyE')), true); await steps(s, 2); await k.press('KeyE'); await steps(s, 3); assert.deepEqual(await log(s), ['+jump', '-jump']); await k.press('Space'); await steps(s, 3); assert.deepEqual(await log(s), ['+interact', '-interact'], 'they swapped')
  assert.equal(await bind('attack', 'key', () => k.press('Escape')), false); const pad = await pads(s); await pad(0, {}); await steps(s, 1); assert.equal(await bind('attack', 'pad', async () => { await pad(0, { buttons: { 5: 1 } }); await steps(s, 1); await pad(0, {}); await steps(s, 1) }), true); assert.match((await s.eval((g) => g.inputs.bindings())).find((b) => b.action === 'attack').pad, />RB</)
  assert.match((await s.eval((g) => g.inputs.bindings()))[0].key, />E</); await s.page.waitForFunction(() => Object.values(localStorage).some((x) => x.includes('"rb"'))); assert.deepEqual(await s.page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((x) => x.startsWith('geco:')))).$controls), { keys: { interact: ['Space'], jump: ['KeyE'] }, pads: { attack: ['rb'] } })
  await s.eval((g) => g.inputs.resetBindings()); await k.press('Space'); await steps(s, 3); assert.deepEqual(await log(s), ['+jump', '-jump']); await fine(s)
})

test('a key is let go also where a text field has opened meanwhile, and a page of buttons that is closed waits for none', async () => {
  const s = await start(`{ jump: true, attack: true }`), k = s.page.keyboard, walk = () => s.eval((g) => g.input.move.y); await k.down('KeyW'); await steps(s, 3); assert.equal(await walk(), 1)
  await s.page.evaluate(() => { const i = document.createElement('input'); i.id = 'name'; document.getElementById('geco').append(i); i.focus() }); await k.up('KeyW'); await k.type('w'); assert.equal(await s.page.evaluate(() => { const i = document.getElementById('name'); i.remove(); return i.value }), 'w'); await steps(s, 3); assert.equal(await walk(), 0)
  await s.eval((g) => { g.pause(); __geco.draw(); g.ui.shell.rebind(); __geco.draw(); [...document.querySelectorAll('.ui-row')].find((e) => /Jump/.test(e.textContent)).click(); __geco.draw() }); assert.ok(await s.eval((g) => !!g.inputs.devices.waiting))
  await s.eval((g) => { [...document.querySelectorAll('.ui-x')].at(-1).click(); g.resume(); __geco.draw() }); await k.down('KeyW'); await steps(s, 3); assert.deepEqual([await walk(), await s.eval((g) => g.inputs.actions[0].keys)], [1, ['Space']], 'the next key does what it always did'); await k.up('KeyW'); await fine(s)
})

test('prompts and help show the device in use, with the letters of the layout', async () => {
  const s = await start(`{ jump: true, attack: true, sprint: true }`), pad = await pads(s); await steps(s, 1); await s.eval((g) => { const d = document.createElement('p'); d.id = 'prompt'; d.innerHTML = g.glyph('jump') + g.glyph('move'); g.root.append(d) })
  const html = () => s.page.evaluate(() => document.getElementById('prompt').innerHTML); assert.match(await html(), />Space</); await pad(0, { buttons: { 3: 1 } }); await steps(s, 1); assert.match(await html(), /geco-pad ui-xbox geco-a/, 'the prompt already on the page changes'); await pad(0, null)
  await s.page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'z' }))); await s.page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'z' }))); assert.match(await html(), />Z</, 'a French keyboard')
  assert.deepEqual((await s.eval((g) => g.inputs.help())).map((r) => [r.action, r.label]), [['move', 'Move'], ['look', 'Look'], ['jump', 'Jump'], ['attack', 'Attack'], ['sprint', 'Sprint'], ['pause', 'Pause']]); assert.deepEqual((await s.eval((g) => g.inputs.options())).map((o) => o.id), ['sensitivity', 'invert']); await fine(s)
})

test('a stick to press shows which of the two it is, on every controller', async () => {
  const s = await start(`{ sprint: true, crouch: true }`), pad = await pads(s)
  for (const id of ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)']) {
    await pad(0, { id, buttons: { 0: 1 } }); await steps(s, 2); const [move, look, sprint, crouch] = await s.eval((g) => ['move', 'look', 'sprint', 'crouch'].map((n) => { const e = document.createElement('p'); e.innerHTML = g.glyph(n); return [e.textContent, e.innerHTML.replace(/data-g="\w+"/, '')] }))
    assert.deepEqual([move[0], look[0], sprint[0], crouch[0]], ['L', 'R', 'L', 'R']); assert.equal(new Set([move, look, sprint, crouch].map((x) => x[1])).size, 4, 'moving a stick is not pressing it'); await pad(0, null)
  }
  await fine(s)
})

test('steps are bytes: the same bytes play the same for someone else, and code can point and tap', async () => {
  const s = await start(`{ pointer: true, gas: true }`, { code: TABLE() }); await steps(s, 2)
  await s.eval((g) => { const b = g.find('b'); g.input.set({ point: b, tap: true, hold: ['gas'], move: [0.5, -0.25], yaw: 1, pitch: 0.2 }) }); await steps(s, 1); assert.deepEqual(await s.eval((g) => { const p = g.input.pointer; return [p.pressed, p.down, p.tap, p.over.is('b'), +p.ground.x.toFixed(2)] }), [true, true, false, true, 6])
  await steps(s, 1); assert.deepEqual(await s.eval((g) => [g.input.pointer.tap, g.input.pointer.released, g.state.clicks]), [true, true, ['b Player 1']]); const [a, b] = await s.eval((g) => { const f = g.inputs.sample(g.player).slice(); g.inputs.setPlayers(2); const q = g.players[1]; q.local = false; g.inputs.apply(q, f); g.inputs.apply(g.player, f); return [g.player, q].map((p) => [p.input.move.x, p.input.move.y, p.input.yaw, p.input.pitch, p.input.down('gas'), p.input.pointer.ground.x, p.device]) })
  assert.deepEqual(a, b); near(a[2], 1, 1e-3); near(a[0], 0.5, 0.01); assert.equal(await s.eval((g) => g.inputs.sample(g.player).length), 41); await fine(s)
})

test('over a shoulder nobody looks for what the middle of the picture is on before a rule asks; whoever asks hears it at once, and from then on it is always known', async () => {
  const s = await play(`g.plane({ size: 60 }); g.box({ name: 'wall', pos: [0, 10, 9], size: [40, 20, 1], body: 'static' }); g.character('knight_m', { control: true, camera: { mode: 'third', pitch: 0 } })`, { config: `controls: ['jump']` }); await s.run(0.3)
  const r = await s.eval(async (g) => { let n = 0; const P = g.physics, { ray } = P, i = g.input; P.ray = function (from, dir, o) { if (o?.max === 600) n++; return ray.call(this, from, dir, o) }; await __geco.run(0.2); const before = n, first = i.pointer.over?.name, z = i.pointer.ground.z, asked = n; await __geco.run(0.2); return { before, first, z, asked, after: n, now: i.pointer.over?.name } })
  assert.equal(r.before, 0); assert.equal(r.first, 'wall'); assert.ok(Math.abs(r.z - 8.5) < 0.05, `${r.z}`); assert.equal(r.asked, 1, 'once for both'); assert.ok(r.after > 4, `${r.after}`); assert.equal(r.now, 'wall'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes in the controls say how to fix them', async () => {
  const { resolveActions } = await load('input/actions.ts'), t = (o, uses = { move: true, pointer: false }) => { try { return resolveActions(o, uses) } catch (e) { return e.message } }, names = (l) => Object.fromEntries(l.map((a) => [a.name, `${a.pads.join('+')} ${a.keys.join('+')}`]))
  assert.match(t({ jump: { key: 'Spce' } }), /no key called "Spce"[\s\S]*Did you mean "Space"/); assert.match(t({ jump: { key: 'Escape' } }), /pause menu/); assert.match(t({ jump: { pad: 'cross' } }), /"pad" cannot be "cross"|no controller button/); assert.match(t({ jump: { icn: 'x' } }), /unknown option "icn"[\s\S]*icon/)
  assert.deepEqual(names(t({ jump: 'e', dash: 'x', shoot: { key: ['f', 'left mouse', 'mouse0'].slice(2) } })), { jump: 'a KeyE', dash: 'x ShiftLeft', shoot: 'b mouse0' })
  // Everybody keeps a button they are known by, whatever the order.
  assert.deepEqual(names(t({ roll: true, sprint: true, jump: true, attack: true, heavy: true, block: true, interact: true, lock: true })), { roll: 'b KeyC', sprint: 'l3 ShiftLeft', jump: 'a Space', attack: 'x mouse0+KeyJ', heavy: 'y mouse2+KeyK', block: 'lb KeyF+KeyL', interact: 'rb KeyE', lock: 'r3 Tab+mouse1' })
  for (const l of [t(Object.fromEntries(Object.keys((await load('input/actions.ts')).KNOWN).slice(0, 32).map((n) => [n, true])))]) { assert.ok(Array.isArray(l), l); assert.ok(l.every((a) => a.keys.length), 'every action has a key') }
})

test('the ready-made controls keep one button for one thing, whatever stands beside them: only what feet do and what wheels do may share one', async () => {
  const { resolveActions, FEET, WHEELS } = await load('input/actions.ts'), { vehicleControls, flightControls, cityControls } = await load('input/sets.ts'), { warn } = console, bad = new Map(), words = ['hero', 'bag', 'placing', 'attack', 'heavy', 'block', 'lock', 'map']; console.warn = () => {} /* a controller has only so many buttons */
  const sets = { ...Object.fromEntries(['kart', 'car', 'board', 'tank', 'heli', 'plane', 'ship'].map((k) => [k, (m) => vehicleControls(k, m)])), city: cityControls, fighter: (m) => flightControls('ship', m), 'war plane': (m) => flightControls('plane', m), foot: (m) => m }
  for (const [name, make] of Object.entries(sets)) for (let n = 0; n < 1 << words.length; n++) {
    const more = Object.fromEntries(words.filter((_, i) => n >> i & 1).map((w) => [w, true])), all = resolveActions(make(more), { move: true, pointer: false }), flies = all.some((a) => a.name === 'up'), feet = (a) => FEET.includes(a.name) && !(flies && a.name === 'roll'), wheel = (a) => WHEELS.includes(a.name) && !(a.name === 'item' && (more.bag || more.placing))
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) if ([...a.pads, ...a.keys].some((k) => b.pads.includes(k) || b.keys.includes(k)) && !(feet(a) && wheel(b) || feet(b) && wheel(a))) bad.set(`${name}: ${a.name} and ${b.name}`, Object.keys(more).join(' ')) })
    // What a hand does all the time lies under a finger beside wheels and wings too, and not on the cross, as long as it does not do two more such things, or sets things down, which takes four buttons.
    if (more.attack && !more.placing && !/fighter|war/.test(name) /* these have weapons of their own */ && !!more.heavy + !!more.block + !!more.lock < 2 && /^(up|down|left|right)$/.test(all.find((a) => a.name === 'attack').pads[0])) bad.set(`${name}: attack on the cross`, Object.keys(more).join(' '))
  } console.warn = warn; assert.deepEqual([...bad], [])
})
test('where a game has use and attack on one button, what is near decides: a chest before him is opened and not struck, away from it the same click strikes', async () => {
  const s = await play(`g.plane({ size: 60, mat: 'olive' }); const S = g.state; S.did = []; const h = S.h = g.character('knight_m', { control: true, hp: 50, fight: true }); g.use(g.box({ pos: [0, 0.4, 1.3], size: 0.8 }), { label: 'Open', run: () => S.did.push('open') }); h.on('strike', () => S.did.push('strike'))`, { config: `controls: { hero: true, attack: { key: ['mouse0', 'J'] }, interact: 'mouse0' }` }), did = () => s.eval((g) => g.state.did.splice(0)), click = async () => { await s.page.mouse.down(); await steps(s, 3); await s.page.mouse.up(); await steps(s, 60); return did() }
  await s.page.mouse.move(300, 200); await steps(s, 20); assert.deepEqual(await click(), ['open']); await s.page.keyboard.press('KeyJ'); await steps(s, 60); assert.deepEqual(await did(), ['strike'], 'the other key of it is only for that'); await s.eval((g) => { g.state.h.pos.set(6, 0, 6) }); await steps(s, 20); assert.deepEqual(await click(), ['strike']); await fine(s)
})
test('the examples of the guide run as written, and the example games play', async () => {
  const blocks = [...fs.readFileSync(path.join(ROOT, 'docs/controls.md'), 'utf8').matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => b.startsWith('game(')); assert.equal(blocks.length, 3)
  for (const b of blocks) { const s = await play(`import { game } from 'geco'\n${b}`); await s.run(1.5); assert.ok(await s.eval((g) => g.entities.length) > 1); await fine(s) }
  const example = (n, o) => play(fs.readFileSync(path.join(ROOT, 'examples', n, 'main.ts'), 'utf8'), o)
  const yard = await example('controls'), k = yard.page.keyboard; await yard.run(0.5); const top = () => yard.eval((g) => Math.max(...g.all('crate').map((c) => c.pos.y))); const before = await top(); assert.ok(before > 3.5)
  await k.down('KeyW'); await yard.run(1.8); await k.up('KeyW'); await k.press('KeyJ'); await yard.run(1.2); assert.ok(await top() < before - 0.8, 'the crates fell'); await fine(yard)
  const table = await example('pointing', { device: 'phone' }), t = await fingers(table), at = (p) => where(table, p); await table.run(0.5); await table.page.touchscreen.tap(...await at([2, 0.2, 1])); await table.run(0.6); assert.equal(await table.eval((g) => g.count('tower')), 1)
  const [px, py] = await at([0, 0.95, 7]), look = () => table.eval((g) => g.camera.target.toArray()), was = await look(); await t.down(1, px, py); await steps(table, 1); for (let i = 1; i <= 5; i++) { await t.move(1, px + i * 12, py - i * 6); await steps(table, 1) } await t.up(1); await steps(table, 2)
  assert.ok(await table.eval((g) => Math.hypot(g.find('pawn').pos.x, g.find('pawn').pos.z - 7)) > 2, 'the pawn was dragged'); assert.deepEqual(await look(), was, 'and the table was not'); await fine(table)
  const couch = await example('couch'), pad = await pads(couch); await couch.run(1); await pad(0, {}); await steps(couch, 1); await pad(0, { buttons: { 0: 1 } }); await steps(couch, 1); await pad(0, {}); await couch.page.keyboard.press('Space'); await couch.run(1); assert.deepEqual(await couch.eval((g) => g.players.map((p) => p.bot)), [false, false, true, true]); await fine(couch)
})
const TAPS = (camera = `'iso'`) => `
  g.plane({ size: [90, 0, 90], mat: 'olive' }); const s = g.state; s.used = 0; const h = s.hero = g.character('toy_knight', { pos: [0, 0], control: true, camera: ${camera}, hp: 100, team: 'us', fight: true })
  g.box({ pos: [0, 1, 3], size: [7, 2, 0.5] }); s.chest = g.box({ pos: [3, 0.4, 7], size: 0.8, tag: 'chest' }); g.use(s.chest, { label: 'Open', hold: 0.3, run: () => { s.used++ } })
  s.foe = g.creature('slime', { pos: [-4, 6], hp: 20, tag: 'enemy', team: 'wild', speed: 0 })`
const aim = (s, at) => s.eval((g, a) => { const V = g.state.hero.pos.constructor, c = g.render.toScreen(Array.isArray(a) ? new V(a[0], 0, a[1]) : g.state[a].pos.clone().setY(0.4)); return [c.x, c.y] }, at)
test('tapToWalk: a finger or a click sends the hero round walls, uses and fights; buttons, the stick and drags never do; the stick takes over', async () => {
  const s = await start(`{ jump: true, attack: true, interact: true, tapToWalk: true }`, { code: TAPS(), device: 'phone' }), t = await fingers(s), at = () => s.eval((g) => { const p = g.state.hero.pos; return [p.x, p.z] })
  const tap = async (x, y) => { const now = Date.now() / 1000; await t.down(1, x, y, now); await steps(s, 2); await t.up(1, now + 0.08); await steps(s, 2) } /* its own times: a busy machine must not make a tap a long press */; await steps(s, 5)
  await tap(...await aim(s, [0, 5])); await steps(s, 20); assert.ok(await s.eval((g) => g.fx.system.decals.list.some((d) => d._kind === 7)), 'a mark shows where'); await steps(s, 220); let p = await at(); near(p[0], 0, 0.5, 'x'); near(p[1], 5, 0.5, 'round the wall')
  assert.ok(!await s.eval((g) => g.fx.system.decals.list.some((d) => d._kind === 7 && d._life === Infinity)), 'the mark goes')
  await tap(...await aim(s, 'chest')); await steps(s, 150); assert.equal(await s.eval((g) => g.state.used), 1, 'uses what was tapped, holding the button if it must'); await tap(...await aim(s, 'foe')); await steps(s, 420); assert.equal(await s.eval((g) => g.state.foe.alive), false, 'fights')
  p = await at(); const jump = await spot(s, 'jump'); await tap(...jump); await steps(s, 60); let q = await at(); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05, 'a button is not the ground'); const rest = await s.eval((g) => { const r = g.inputs.touchRects()[0]; return [r.x + r.w / 2, r.y + r.h / 2] }); await tap(...rest); await steps(s, 60); q = await at(); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05, 'nor is the stick')
  await tap(...await aim(s, [p[0] + 3, p[1] - 1])); await steps(s, 10); await t.down(2, rest[0], rest[1]); await t.move(2, rest[0] + 40, rest[1]); await steps(s, 30); await t.up(2); await steps(s, 40); p = await at(); await steps(s, 60); q = await at(); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05, 'the stick ends the walk'); await fine(s)
})
test('tapToWalk with the mouse: click, hold to be led, keys take over; attack moves to a key; scripts can tap; from the side it goes along its line', async () => {
  const s = await start(`{ jump: true, attack: true, interact: true, tapToWalk: true }`, { code: TAPS() }), m = s.page.mouse, x = () => s.eval((g) => g.state.hero.pos.toArray()); await steps(s, 5)
  assert.ok(await s.eval((g) => !g.inputs.actions.some((a) => a.keys.includes('mouse0')) && g.inputs.actions.find((a) => a.name === 'attack').keys.length > 0))
  // The two halves of a click carry their own times: a page that is busy in between hears of the second one late, and it is a click all the same.
  const cdp = await s.ctx.newCDPSession(s.page), click = async (px, py) => { const now = Date.now() / 1000, half = (type, buttons, timestamp) => cdp.send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons, clickCount: 1, timestamp }); const down = half('mousePressed', 1, now); await s.page.evaluate(() => { const t = performance.now(); while (performance.now() < t + 700); }); await down; await half('mouseReleased', 0, now + 0.08) }
  const two = await aim(s, [2, 0]); await m.move(...two); await click(...two); await steps(s, 60); near((await x())[0], 2, 0.45, 'clicked'); await m.down(); await steps(s, 40); await m.move(...await aim(s, [-3, 0])); await steps(s, 90); await m.up(); near((await x())[0], -3, 0.8, 'led'); await steps(s, 60)
  await s.eval((g) => g.input.set({ point: [0, 0, 1], tap: true })); await steps(s, 90); const p = await x(); near(p[0], 0, 0.4, 'by script'); near(p[2], 1, 0.4); await s.eval((g) => g.input.free()); await fine(s)
  const f = await start(`{ jump: true, interact: true, tapToWalk: true }`, { code: TAPS(`'side'`).replace('[0, 1, 3]', '[0, 1, 9]') }); await steps(f, 5); await f.eval((g) => g.input.set({ point: [4, 0, 0], tap: true })); await steps(f, 90); near(await f.eval((g) => g.state.hero.pos.x), 4, 0.5, 'along the line'); await fine(f)
})
test('what a step says goes over the wire whole: that a script gave the way, how often a portal has turned somebody and through whose eyes he looks do not get into each other\'s bits', async () => {
  const s = await bare("g.plane({ size: 40 }); g.character('ranger_f', { control: true })", { config: "controls: ['jump']" }), { g } = s, p = g.player, i = p.input, seen = new Set()
  for (const by of [0, 1, 2, 3]) for (const way of [false, true]) {
    i.free(); if (way) i.set({ dir: { x: 0, y: 0, z: 1 } }); else i.set({ move: [0, 1] }); i.turns = by; const f = g.inputs.sample(p); assert.equal(f.length, 41); g.inputs.apply(p, f); assert.equal(i.blind, way, `turned ${by} times, ${way ? 'a script' : 'a hand'}`); assert.ok(i.move.y > 0.9 || way); seen.add(f[37] >> 6)
  }
  assert.deepEqual([...seen], [0, 1, 2, 3]); g.inputs.apply(p, g.inputs.sample(p, new Uint8Array(40))); assert.equal(i.blind, false, 'a packet of forty bytes, as they were before, is taken as well'); await s.close()
})
