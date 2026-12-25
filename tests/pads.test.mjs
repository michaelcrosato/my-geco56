// What controllers can do beyond buttons. The DualSense in here is made up: reports are written and read as Linux does it (drivers/hid/hid-playstation.c), so what is proven is that
// the engine speaks that language, and what it says when. How it feels in the hand only a real one can tell.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { ROOT } from '../tools/build.mjs'

const near = (a, b, by = 0.02, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)
const fine = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }
/** A report as the controller sends it: field after field in the order of struct dualsense_input_report, so that it knows nothing of the places the engine reads. */
function report({ buttons = [], hat = 8, gyro = [0, 0, 0], accel = [0, 8192, 0], fingers = [], phones = false } = {}, bluetooth = false) {
  const out = [], u8 = (...v) => out.push(...v.map((x) => x & 255)), u16 = (v) => u8(v, v >> 8), has = (b) => +buttons.includes(b), none = (n) => u8(...Array(n).fill(0)); if (bluetooth) u8(0)
  u8(128, 128, 128, 128, has('l2') * 255, has('r2') * 255, 7) // sticks, triggers, count
  u8(hat | has('square') << 4 | has('cross') << 5 | has('circle') << 6 | has('triangle') << 7, has('l1') | has('r1') << 1 | has('l2') << 2 | has('r2') << 3 | has('create') << 4 | has('options') << 5 | has('l3') << 6 | has('r3') << 7, has('ps') | has('pad') << 1 | has('mute') << 2, 0)
  none(4); gyro.forEach(u16); accel.forEach(u16); none(4 + 1) // reserved, motion, time, reserved
  for (let i = 0; i < 2; i++) { const f = fingers[i]; if (f) u8(f.id & 127, f.x, f.x >> 8 & 15 | (f.y & 15) << 4, f.y >> 4); else u8(128, 0, 0, 0) }
  none(12); u8(0, +phones, 0); none(8); if (bluetooth) none(13); return out
}
/** The parts of a report to it, as struct dualsense_output_report_common names them. */
const parts = (hex, bluetooth) => { const b = [...hex.matchAll(/../g)].map((m) => parseInt(m[0], 16)).slice(bluetooth ? 2 : 0), x = (a, n) => b.slice(a, a + n).map((v) => v.toString(16).padStart(2, '0')).join(''); return { flag0: b[0], flag1: b[1], right: x(10, 11), left: x(21, 11), flag2: b[38], setup: b[41], rgb: x(44, 3) } }
const NONE = '0500000000000000000000'

test('reports of a DualSense, byte for byte as the driver of Linux has them', async () => {
  const out = path.join(ROOT, '.cache', 'tests', `${process.pid}-dualsense.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); await build({ entryPoints: [path.join(ROOT, 'engine', 'input', 'dualsense.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' })
  const D = await import(pathToFileURL(out).href); fs.rmSync(out); const hex = (u) => Buffer.from(u).toString('hex'), view = (l) => new DataView(Uint8Array.from(l).buffer)
  assert.equal(D.crc32([...'123456789'].map((c) => c.charCodeAt(0))), 0xcbf43926, 'the check value of CRC-32')
  // Zones and forces worked out apart from the engine, by the rules of the known tables: the ninth part of the way is one zone, forces go from 0 to 7.
  assert.equal(hex(D.effect({ kind: 'resist', from: 2 / 9, force: 4 / 7 })), '21fc030049922400000000'); assert.equal(hex(D.effect({ kind: 'weapon', from: 3 / 9, to: 5 / 9, force: 1 })), '2528000700000000000000'); assert.equal(hex(D.effect({ kind: 'vibrate', from: 1 / 9, force: 3 / 7, rate: 30 })), '26fe03d8b66d1b00001e00')
  assert.equal(hex(D.effect(null)), NONE); assert.equal(hex(D.effect({ force: 0 })), NONE)
  const [a, usb] = D.encode({ light: '#123456', right: { kind: 'weapon', from: 3 / 9, to: 5 / 9, force: 1 } }, false); assert.equal(a, 2); assert.equal(hex(usb), '0404000000000000000025280007000000000000000000000000000000000000000000000000000000000000123456')
  const [b, air] = D.encode({ light: '#ff0010' }, true, 3); assert.equal(b, 0x31); assert.equal(hex(air), '30100004000000000000000000000000000000000000000000000000000000000000000000000000000000000000ff0010000000000000000000000000000000000000000000000000404af18f')
  assert.equal(hex(D.encode({ begin: true }, false)[1]), '0000000000000000000000000000000000000000000000000000000000000000000000000000020000020000000000'); assert.equal(hex(D.encode({ speaker: true }, false)[1]), 'a080000000640030000000000000000000000000000000000000000000000000000000000002000000000000000000')
  // What it says, over the cable and through the air.
  for (const air of [false, true]) {
    const said = D.decode(air ? 0x31 : 1, view(report({ buttons: ['cross', 'r1', 'options', 'pad'], hat: 1, gyro: [1638, -3277, 0], accel: [0, 8192, -4096], fingers: [{ id: 5, x: 960, y: 540 }, { id: 6, x: 1919, y: 1079 }], phones: true }, air)))
    assert.deepEqual([...Array(18).keys()].filter((i) => said.buttons >> i & 1), [0, 5, 9, 12, 15, 17], 'buttons as the Gamepad API counts them'); near(said.turn.x, 100, 0.1); near(said.turn.y, -200, 0.1); near(said.pull.y, 1); near(said.pull.z, -0.5); assert.equal(said.phones, true)
    assert.deepEqual(said.fingers.map((f) => [f.id, +f.x.toFixed(2), +f.y.toFixed(2)]), [[5, 0.5, 0.5], [6, 1, 1]])
  }
  const all = D.decode(1, view(report({ buttons: ['cross', 'circle', 'square', 'triangle', 'l1', 'r1', 'l2', 'r2', 'create', 'options', 'l3', 'r3', 'ps'] }))); assert.equal(all.buttons, 0x10fff); assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((hat) => D.decode(1, view(report({ hat }))).buttons >> 12), [1, 9, 8, 10, 2, 6, 4, 5], 'the direction pad')
  assert.equal(D.decode(1, view(Array(9).fill(0))), undefined, 'short reports, as over Bluetooth before it is asked for more, are left alone')
})

/** Controllers for the page: a list of made-up DualSenses, each a gamepad and a device that can be opened. */
const FAKE = (how = '', gamepads = 1) => `
const report = ${report}
class Device extends EventTarget {
  vendorId = 0x054c; productId = 0x0ce6; opened = false; sent: string[] = []; collections: any[]; asked: number[] = []
  constructor(readonly air = false) { super(); this.collections = [{ outputReports: [{ reportId: air ? 0x31 : 2 }] }] }
  async open() { this.opened = true } async receiveFeatureReport(id: number) { this.asked.push(id); return new DataView(new ArrayBuffer(41)) }
  async sendReport(_id: number, d: Uint8Array) { this.sent.push([...d].map((b) => b.toString(16).padStart(2, '0')).join('')) }
  say(o: any) { this.dispatchEvent(Object.assign(new Event('inputreport'), { reportId: this.air ? 0x31 : 1, data: new DataView(Uint8Array.from(report(o, this.air)).buffer) })) }
}
const W = window as any, hid: any = new EventTarget(); W.report = report; W.devices = []; W.allowed = []; W.now = 5000; W.shakes = []; performance.now = () => W.now
hid.getDevices = async () => W.allowed; hid.requestDevice = async (o: any) => { W.filters = o.filters; if (W.refuses) throw new DOMException('no gesture', 'SecurityError'); return W.devices }; W.hid = hid
Object.defineProperty(navigator, 'hid', { value: ${/nohid/.test(how) ? 'undefined' : 'hid'}, configurable: true })
W.pads = Array.from({ length: ${gamepads} }, (_, index) => ({ index, id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], held: [], get buttons() { return Array.from({ length: 18 }, (_, i) => ({ pressed: this.held.includes(i), value: +this.held.includes(i) })) }, vibrationActuator: { playEffect: async (_t: string, e: any) => { W.shakes.push([index, +e.strongMagnitude.toFixed(2), +e.weakMagnitude.toFixed(2), Math.round(e.duration)]) } } }))
navigator.getGamepads = () => W.pads; for (let i = 0; i < ${gamepads}; i++) W.devices.push(new Device(${/air/.test(how)})); ${/new/.test(how) ? '' : 'W.allowed = W.devices'}`
const FLOOR = `g.plane({ size: 60, mat: 'olive', tag: 'ground' }); const hero: any = g.box({ pos: [0, 1], hp: 100 }); g.player.entity = hero; g.camera.follow(hero, 'third'); const log: string[] = (g.state.log = []); g.update(() => { for (const a of g.inputs.actions) if (g.input.pressed(a.name)) log.push(a.name) })`
/** Some steps, each a sixtieth of a second for the clock of the page too. */
const steps = async (s, n = 1, each = '') => { await s.page.evaluate(async ([n, each]) => { const f = each && new Function('i', each); for (let i = 0; i < n; i++) { window.now += 1000 / 60; if (f) f(i); await window.__geco.tick(1); window.__geco.draw(1 / 60) } }, [n, each]) }
/** Somebody takes the controller in hand. */ const take = async (s, i = 0) => { await s.page.evaluate((i) => { window.pads[i].held = [3] }, i); await steps(s, 2); await s.page.evaluate((i) => { window.pads[i].held = [] }, i); await steps(s, 40) }
const sent = async (s, i = 0, air = false) => (await s.page.evaluate((i) => window.devices[i].sent.splice(0), i)).map((x) => parts(x, air))

test('a DualSense: its light shows the player and that it hurts, triggers follow the gun, the game can have both, and at a pause it lets go', async () => {
  const s = await play(`g.plane({ size: 60, mat: 'olive', tag: 'ground' }); const hero = g.character('soldier_m', { control: true, camera: 'third', hp: 100 }); hero.arm('pistol'); hero.arm('rifle'); hero.draw(0); g.state.hero = hero`, { before: FAKE(), config: `controls: ['fire', 'aim', 'jump']` })
  assert.deepEqual((await sent(s)).map((p) => [p.flag0, p.flag1, p.flag2, p.setup]), [[0, 0, 2, 2]], 'first it hands over the light, and nothing else'); assert.deepEqual(await s.eval((g) => g.player.pad.has), { rumble: false, light: false, triggers: false, tilt: false, touch: false, speaker: false, mic: false }, 'nobody has it in hand yet')
  await take(s); assert.deepEqual(await s.eval((g) => g.player.pad.has), { rumble: true, light: true, triggers: true, tilt: true, touch: true, speaker: false, mic: false })
  const all = await sent(s), accent = await s.eval((g) => g.ui.current.accent.slice(1)), last = (l, k, flag, bit) => l.filter((p) => p[flag] & bit).at(-1)?.[k]; assert.equal(last(all, 'rgb', 'flag1', 4), accent); assert.match(last(all, 'right', 'flag0', 4), /^25/, 'a pistol gives way'); assert.match(last(all, 'left', 'flag0', 8), /^21/, 'aiming pushes back a little')
  await steps(s, 60); assert.deepEqual(await sent(s), [], 'what has not changed is not sent again')
  // It hurts: white for a moment, then red and dark in turn while little is left.
  await s.eval((g) => g.state.hero.hurt(80)); await steps(s, 2); assert.equal(last(await sent(s), 'rgb', 'flag1', 4), 'ffffff'); await steps(s, 60); assert.deepEqual([...new Set((await sent(s)).filter((p) => p.flag1 & 4).map((p) => p.rgb))].sort(), ['300200', 'ff1606'])
  // The rifle buzzes as fast as it fires, and with nothing loaded it is loose.
  await s.eval((g) => { g.state.hero.heal(100); g.state.hero.draw(1) }); await steps(s, 10); assert.match(last(await sent(s), 'right', 'flag0', 4), /^25/); await s.page.evaluate(() => { window.pads[0].held = [7] }); await steps(s, 20); const buzz = last(await sent(s), 'right', 'flag0', 4); assert.match(buzz, /^26/); assert.equal(parseInt(buzz.slice(18, 20), 16), 9, 'nine times a second')
  await s.page.evaluate(() => { window.pads[0].held = [] }); await s.eval((g) => { const { gun } = g.state.hero; gun.loaded = 0; gun.spare = 0 }); await steps(s, 5); assert.equal(last(await sent(s), 'right', 'flag0', 4), NONE)
  // The game's own wishes come first, and null gives them back.
  await s.eval((g) => { g.player.pad.light('#00ff80'); g.player.pad.trigger('both', { kind: 'vibrate', from: 0, force: 1, rate: 50 }) }); await steps(s, 2); let now = await sent(s); assert.equal(last(now, 'rgb', 'flag1', 4), '00ff80'); assert.match(last(now, 'right', 'flag0', 4), /^26ff03/); assert.match(last(now, 'left', 'flag0', 8), /^26ff03/)
  // Paused, it is a controller like any other; going on, it has everything again.
  await s.eval((g) => g.ui.shell.pause()); await steps(s, 2); now = await sent(s); assert.deepEqual([last(now, 'rgb', 'flag1', 4), last(now, 'right', 'flag0', 4), last(now, 'left', 'flag0', 8)], ['0000ff', NONE, NONE]); await s.eval((g) => g.ui.shell.resume()); await steps(s, 20); assert.equal(last(await sent(s), 'rgb', 'flag1', 4), '00ff80')
  await s.eval((g) => { g.player.pad.light(null); g.player.pad.trigger('both', null) }); await steps(s, 3); now = await sent(s); assert.equal(last(now, 'rgb', 'flag1', 4), accent); assert.equal(last(now, 'right', 'flag0', 4), NONE)
  // Switched off in the settings, and pulled out.
  await s.eval((g) => { g.inputs.settings.light = false; g.inputs.settings.triggers = false }); await steps(s, 2); now = await sent(s); assert.equal(last(now, 'rgb', 'flag1', 4), '0000ff'); await s.page.evaluate(() => { window.hid.dispatchEvent(Object.assign(new Event('disconnect'), { device: window.devices[0] })) }); await steps(s, 3); assert.equal(await s.eval((g) => g.player.pad.has.light), false)
  for (const [code, says] of [[(g) => g.player.pad.trigger('top', null), /no such trigger/], [(g) => g.player.pad.trigger('left', { kind: 'gun' }), /"kind" cannot be "gun"[\s\S]*resist, weapon, vibrate/], [(g) => g.player.pad.trigger('left', { strength: 1 }), /strength/], [(g) => g.player.pad.rumble(-1), /rumble/]]) await assert.rejects(s.eval(code), says)
  await fine(s)
})

test('a DualSense: turning it aims without creeping, swipes and shaking are buttons, and somebody who drives steers with it', async () => {
  const s = await play(FLOOR, { before: FAKE('air'), config: `controls: { jump: true, dash: { pad: ['swipe_left', 'b'] }, map: { pad: ['select', 'touchpad'] }, wake: { pad: ['y', 'shake'] }, gas: true }` }); assert.deepEqual(await s.page.evaluate(() => window.devices[0].asked), [5], 'over Bluetooth it is asked for whole reports'); await take(s); await s.eval((g) => { g.state.log.length = 0 })
  const said = await sent(s, 0, true); assert.ok(said.some((p) => p.flag1 & 4), 'the light goes through the air as well'); const yaw = () => s.eval((g) => g.camera.yaw)
  // At rest it says half a degree a second. That moves nothing, not even in a minute, and is known after a moment.
  const y0 = await yaw(); await s.eval((g) => { g.inputs.settings.motion = 1 }); await steps(s, 600, 'if (i % 2) window.devices[0].say({ gyro: [8, 8 + (i % 5), -8] })'); assert.equal(await yaw(), y0)
  near(await s.eval((g) => g.player.pad.tilt.y), 0, 0.004); await steps(s, 60, 'window.devices[0].say({ gyro: [8, 498, -8] })'); near((await yaw() - y0) * 180 / Math.PI, 28, 1.5, 'a second at 30 degrees a second, to the left, as far as this lens lets a hand turn'); near(await s.eval((g) => g.player.pad.tilt.y), 30 * Math.PI / 180, 0.02)
  await s.eval((g) => { g.inputs.settings.motion = 0 }); const y1 = await yaw(); await steps(s, 30, 'window.devices[0].say({ gyro: [0, 900, 0] })'); assert.equal(await yaw(), y1, 'only for who wants it')
  // A finger that wanders over the pad is no swipe; a quick one is, once.
  await steps(s, 60, 'window.devices[0].say({ fingers: [{ id: 1, x: 1500 - i * 10, y: 500 }] })'); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), []); near((await s.eval((g) => g.player.pad.touch))[0].x, 0.474, 0.01)
  await steps(s, 4, 'window.devices[0].say({})'); await steps(s, 12, 'window.devices[0].say({ fingers: [{ id: 2, x: 1500 - i * 90, y: 500 + i * 9 }] })'); await steps(s, 20, 'window.devices[0].say({})'); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), ['dash'])
  await steps(s, 30, 'window.devices[0].say({ accel: [0, i % 6 < 3 ? 22000 : -14000, 0] })'); await steps(s, 60, 'window.devices[0].say({})'); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), ['wake'], 'shaken once'); await steps(s, 2, 'window.devices[0].say({ accel: [0, 26000, 0] })'); await steps(s, 10, 'window.devices[0].say({})'); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), [], 'a bump is not shaking')
  await s.page.evaluate(() => { window.pads[0].held = [17] }); await steps(s, 3); await s.page.evaluate(() => { window.pads[0].held = [] }); await steps(s, 3); assert.deepEqual(await s.eval((g) => g.state.log.splice(0)), ['map']); assert.deepEqual(await s.eval((g) => g.inputs.actions.map((a) => a.pads[0])), ['a', 'b', 'select', 'y', 'rt'], 'prompts show the button that everybody has')
  // Leaning it is a stick: to the right, and away from how it was held at first.
  const lean = async (accel) => { await steps(s, 2, `window.devices[0].say({ accel: ${JSON.stringify(accel)} })`); return s.eval((g) => { const { x, y } = g.player.pad.lean; return [+x.toFixed(1), +y.toFixed(1)] }) }; await lean([0, 7000, -4200]); assert.deepEqual(await lean([0, 7000, -4200]), [0, 0], 'most hold it slanted'); assert.deepEqual(await lean([-4700, 6710, 0]), [1, 0.9]); assert.deepEqual(await lean([1423, 7000, -4200]), [-0.3, 0])
  await s.eval((g) => { g.inputs.settings.motion = 1; g.player.entity.controls = { gas: 0, brake: 0, steer: 0 } }); await steps(s, 3, 'window.devices[0].say({ accel: [-2500, 7800, 0] })'); near(await s.eval((g) => g.input.move.x), 0.56, 0.04, 'at the wheel it steers'); await steps(s, 3, 'window.devices[0].say({ accel: [-150, 8100, 0] })'); assert.equal(await s.eval((g) => g.input.move.x), 0, 'held nearly level it goes straight on'); assert.equal(await s.eval((g) => g.inputs.options().find((o) => o.id === 'motion').label), 'Aim and steer by tilting'); await fine(s)
  const bad = await play(FLOOR, { config: `controls: { dash: { pad: 'swipe_left' } }` }); assert.match((await bad.errors()).join('\n'), /only a DualSense has "swipe_left"[\s\S]*pad: \['b', 'swipe_left'\]/); await bad.close()
})

test('two DualSenses: each player has the light of their own, found by the buttons they press', async () => {
  const s = await play(`g.plane({ size: 60 })`, { before: FAKE('', 2).replace('W.allowed = W.devices', 'W.allowed = [...W.devices].reverse()'), config: `controls: ['jump', 'attack'], players: { min: 2, max: 2 }` })
  await steps(s, 5); assert.deepEqual(await s.eval((g) => g.players.map((p) => p.pad.has.light)), [false, false], 'which is which is not known yet')
  for (const i of [0, 1]) { await s.page.evaluate((i) => { window.pads[i].held = [i]; window.devices[i].say({ buttons: [['cross', 'circle'][i]] }) }, i); await steps(s, 3); await s.page.evaluate((i) => { window.pads[i].held = []; window.devices[i].say({}) }, i); await steps(s, 30) }
  assert.deepEqual(await s.eval((g) => g.players.map((p) => p.pad.has.light)), [true, true]); const colors = await s.eval((g) => g.players.map((p) => p.color.slice(1))); for (const i of [0, 1]) assert.equal((await sent(s, i)).filter((p) => p.flag1 & 4).at(-1).rgb, colors[i]); await fine(s)
})

test('the lobby: a second controller takes the next seat, and everybody sees the signs of their own', async () => {
  const s = await play(FLOOR, { before: `${FAKE('nohid', 3)}; W.pads[1].id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'; W.pads[2].id = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'`, config: `controls: ['jump'], players: { min: 1, max: 4 }`, tool: { scene: 'title' } }), press = async (i, k) => { await s.page.evaluate(([i, k]) => { window.pads[i].held = [k] }, [i, k]); await steps(s, 3); await s.page.evaluate((i) => { window.pads[i].held = [] }, i); await steps(s, 12) }
  await steps(s, 60); await press(0, 0); await steps(s, 30); const seats = () => s.eval(() => [...document.querySelectorAll('.ui-lobby:not(.ui-out) .ui-seat')].filter((e) => !/ui-(empty|cpu)/.test(e.className)).map((e) => { const t = e.querySelector('.ui-tail'); return t.querySelector('path[d="M9 9l14 14M23 9L9 23"]') ? 'cross' : t.querySelector('.geco-pad')?.textContent ?? t.textContent.trim() })); assert.equal((await seats()).length, 1)
  await press(1, 0); assert.deepEqual(await seats(), ['cross', 'A']); await press(2, 1); assert.deepEqual(await seats(), ['cross', 'A', 'A'], 'its A is on the right'); await fine(s)
})

test('settings: signs for the buttons, how hard it shakes, and one row that asks for a DualSense', async () => {
  const s = await play(FLOOR, { before: FAKE('new'), config: `controls: ['jump', 'fire']` }); await take(s); const ids = () => s.eval((g) => g.inputs.options().map((o) => o.id)); assert.deepEqual(await ids(), ['sensitivity', 'invert', 'signs', 'rumble', 'assist'])
  const chip = () => s.eval((g) => { const e = document.createElement('div'); e.innerHTML = g.glyph('jump'); return e.querySelector('path[d="M9 9l14 14M23 9L9 23"]') ? 'cross' : e.textContent }); assert.equal(await chip(), 'cross'); await s.eval((g) => { g.inputs.settings.signs = 'xbox' }); assert.equal(await chip(), 'A'); await s.eval((g) => { g.inputs.settings.signs = 'nintendo' }); assert.equal(await chip(), 'B', 'the bottom one has another letter there'); await s.eval((g) => { g.inputs.settings.signs = 'auto' })
  // Shaking: the heavy motor and the fine one, times what the player wants. What was saved as on or off still counts.
  const shake = async (code) => { await steps(s, 60); await s.eval(code); return s.page.evaluate(() => window.shakes.splice(0)) }
  assert.deepEqual(await shake((g) => g.player.pad.rumble(0.8, 0.3, 0.2)), [[0, 0.8, 0.3, 200]]); await s.eval((g) => { g.inputs.settings.rumble = 0.5 }); assert.deepEqual(await shake((g) => g.player.pad.rumble(0.8, 0.3, 0.2)), [[0, 0.4, 0.15, 200]]); assert.deepEqual(await shake((g) => g.input.rumble(0.5, 0.1)), [[0, 0.25, 0.3, 100]]); await s.eval((g) => { g.save.$controls = { rumble: false } }); assert.deepEqual(await shake((g) => g.input.rumble(0.5, 0.1)), []); assert.equal(await s.eval((g) => g.inputs.settings.rumble), 0); await s.eval((g) => { g.inputs.settings.rumble = true }); assert.equal(await s.eval((g) => g.inputs.settings.rumble), 1)
  await assert.rejects(s.eval((g) => { g.inputs.settings.signs = 'sega' }), /one of: auto, playstation, xbox, nintendo/)
  // The row in the settings. Refused, it says so; allowed, it goes, and switches for light and triggers come.
  const rows = () => s.eval(() => [...document.querySelectorAll('.ui-settings .ui-row')].map((r) => r.querySelector('b').firstChild.textContent)), pick = (t) => s.eval((g, t) => { const e = [...document.querySelectorAll('.ui-settings .ui-row')].find((r) => r.textContent.includes(t)); g.ui.nav.focus(e); e.dispatchEvent(new CustomEvent('pick')) }, t)
  await s.eval((g) => { g.ui.shell.pause(); g.ui.shell.settings() }); await steps(s, 5); assert.ok((await rows()).includes('Light, triggers and motion')); await s.page.evaluate(() => { window.refuses = true }); await pick('Light, triggers'); await steps(s, 20); assert.match(await s.eval(() => document.querySelector('.ui-settings').textContent), /does not allow it on this page/)
  await s.page.evaluate(() => { window.refuses = false }); await pick('Light, triggers'); await steps(s, 20); assert.deepEqual(await s.page.evaluate(() => window.filters), [{ vendorId: 0x054c, productId: 0x0ce6 }, { vendorId: 0x054c, productId: 0x0df2 }]); const now = await rows(); assert.ok(!now.includes('Light, triggers and motion') && now.includes('Light of the controller') && now.includes('Triggers push back') && now.includes('Aim by tilting'), now.join(', ')); await fine(s)
})

/** The hub of 52in1 as a game finds it. What a game reads of the motion is counted: the hub then stops turning the stick. */
const HUB = `
const W2 = window as any, told: any[] = (W2.told = []); let reads = 0; W2.reads = () => { const n = reads; reads = 0; return n }
W2.AIHubSettings = { music: 0.5, effects: 0.25, vibration: 1, mic: false, addEventListener(_type: string, fn: () => void) { W2.hubChange = fn }, openMicrophone: async () => { W2.listened = (W2.listened ?? 0) + 1; const c = new AudioContext(), d = c.createMediaStreamDestination(); return d.stream }, dualsense: {
  connected: true, lightbar: true, triggers: true, motion: true, touchpad: true, speaker: true, aim: false, touches: [], get gyro() { reads++; return { x: 0, y: 30, z: 0 } }, get accel() { reads++; return { x: 0, y: 1, z: 0 } },
  light(c: any) { told.push(['light', c]) }, trigger(w: string, e: any) { told.push([w, e]) }, openSpeaker: async (ctx: any) => { W2.out = ctx.createGain(); return W2.out } } }`
test('in 52in1 the hub holds the controller: the game asks nobody, uses what is allowed there, and leaves the motion to it', async () => {
  const s = await play(FLOOR.replace('const log', `g.state.ask = () => g.player.pad.mic; const log`), { before: FAKE('') + HUB, config: `controls: ['jump', 'fire']` }); await take(s)
  assert.deepEqual(await s.page.evaluate(() => [window.devices[0].opened, window.told.filter((t) => t[0] === 'light').at(-1)]), [false, ['light', await s.eval((g) => g.ui.current.accent)]], 'no device is opened here')
  await steps(s, 60); assert.equal(await s.page.evaluate(() => window.reads()), 0, 'the motion is the hub\u2019s until the game wants it'); assert.deepEqual(await s.eval((g) => g.inputs.options().map((o) => o.id)), ['sensitivity', 'invert', 'signs', 'rumble', 'assist'], 'light and triggers are switched there')
  await s.eval((g) => { g.player.pad.trigger('right', { kind: 'weapon', from: 0.3, to: 0.6, force: 0.8 }) }); await steps(s, 2); assert.deepEqual(await s.page.evaluate(() => window.told.at(-1)), ['right', { kind: 'weapon', from: 0.3, to: 0.6, strength: 0.8 }]); await s.eval((g) => { g.ui.shell.pause() }); await steps(s, 3); assert.deepEqual(await s.page.evaluate(() => window.told.slice(-2)), [['light', null], ['right', null]]); await s.eval((g) => { g.ui.shell.resume() }); await steps(s, 20)
  await s.eval((g) => g.player.pad.tilt); await steps(s, 1); near(await s.eval((g) => g.player.pad.tilt.y), 30 * Math.PI / 180, 0.02); assert.ok(await s.page.evaluate(() => window.reads()) > 0)
  // Volumes: the game's own times the hub's.
  const loud = () => s.eval((g) => { const b = g.audio.mixer.graph.bus, a = g.audio; return a.vol.slice(1).map((v) => +v.toFixed(3)) }); assert.deepEqual(await loud(), [0.5, 0.25, 0.25]); await s.page.evaluate(() => { window.AIHubSettings.music = 1 }); await s.eval((g) => { g.save.$sfx = 0 }); await steps(s, 2); assert.deepEqual(await loud(), [1, 0, 0]); await s.eval((g) => { delete g.save.$sfx })
  // Its speaker, where there is sound at all.
  if (await s.eval((g) => !!g.audio.live)) { assert.equal(await s.eval((g) => { g.player.pad.speaker('coin'); return g.audio.log.at(-1).bus }), 'sfx', 'with all others until it is open'); await s.page.waitForTimeout(30); await steps(s, 20); assert.equal(await s.eval((g) => { g.player.pad.speaker('coin'); return g.audio.log.at(-1).bus }), 'pad') }
  // The microphone: a row that says where to allow it, once the game has asked for it.
  const mic = async () => { await steps(s, 20); return s.eval(() => [...document.querySelectorAll('.ui-settings .ui-row')].find((r) => /Microphone/.test(r.textContent))?.textContent) }
  await s.eval((g) => { g.ui.shell.pause(); g.ui.shell.settings() }); assert.equal(await mic(), undefined); await s.eval((g) => g.state.ask()); assert.match(await mic(), /Allow it in the settings of 52in1/); await s.page.evaluate(() => { window.AIHubSettings.mic = window.AIHubSettings.micLater = true }); assert.match(await mic(), /Open the game again/); assert.equal(await s.eval((g) => g.player.pad.mic), 0); assert.equal(await s.page.evaluate(() => window.listened), undefined, 'nobody listens before it is allowed')
  // Taken away in the hub's settings while the game is open: the row that says where to connect it is there at once.
  const connect = () => s.eval(() => /Connect it in the settings of 52in1/.test(document.querySelector('.ui-settings').textContent)); assert.equal(await connect(), false); await s.page.evaluate(() => { window.AIHubSettings.dualsense.connected = false; window.hubChange() }); await steps(s, 3); assert.equal(await connect(), true); assert.equal(await s.eval((g) => g.player.pad.has.light), false); await fine(s)
})

test('without any of it: keys, other controllers and computer players can be asked for everything, and nothing happens', async () => {
  const s = await play(`${FLOOR}; for (const p of g.players) { const { pad } = p; pad.light('red'); pad.trigger('both', { kind: 'vibrate' }); pad.rumble(1, 1, 0.2); pad.speaker('click'); g.state[p.index] = [pad.has, pad.tilt, pad.lean, pad.touch, pad.mic] }`, { config: `controls: ['jump', 'fire'], players: { min: 1, max: 2, bots: true }` }); await s.run(0.5)
  const none = [{ rumble: false, light: false, triggers: false, tilt: false, touch: false, speaker: false, mic: false }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0 }, [], 0]; assert.deepEqual(await s.eval((g) => [g.state[0], g.state[1]]), [none, none]); assert.equal(await s.eval((g) => Promise.race([g.player.pad.connect(), new Promise((r) => setTimeout(() => r('asked'), 1500))])) || 'asked', 'asked', 'a browser with a window shows its list and waits, the others say no'); await fine(s)
})
