// Hands of a person in scripts: real keys, mouse, fingers and controllers in seconds of the game, for games with controls and menus of their own; finished files.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { buildGame, findGame, ROOT } from '../tools/build.mjs'
import { closeBrowser } from '../tools/browser.mjs'
import { compile, openPlay } from '../tools/session.mjs'

const dirs = []; let n = 0
test.after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
function make(main, files = {}) { const dir = path.join(ROOT, '.cache', 'tests', `hands-${process.pid}-${++n}`); dirs.push(dir); for (const [f, text] of Object.entries({ 'main.ts': main, ...files })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text) } return dir }
const geco = (...args) => new Promise((res) => { const p = spawn(process.execPath, ['tools/cli.mjs', ...args], { cwd: ROOT }); let out = ''; p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d }); p.on('close', (code) => res({ out, code })) })
const open = async (main, o = {}) => { const s = await openPlay(await buildGame(findGame(make(main))), { sees: false, tool: { scene: 'play', quality: 'low', ...o.tool }, ...o }); assert.equal(s.state, 'ready', JSON.stringify(await s.problems())); return s }
const run = async (s, src, o) => { const r = await s.pilot(await compile(src, 'x.js'), o); assert.equal(r.error, undefined, JSON.stringify(r.error)); return r.lines }
const stop = async (s, src) => (await s.pilot(await compile(src, 'x.js'))).error?.message ?? 'it did not stop'

/** Reads every device itself, and has a title, a pause and a shop of its own. */
const OWN = `import { game } from 'geco'
const down = new Set<string>(), log: string[] = []; let g0: any
const say = (what: string) => { log.push(what + ' ' + (g0?.time ?? 0).toFixed(2)) }
addEventListener('keydown', (e) => { if (e.repeat) { log.push('again'); return } down.add(e.code); say('+' + e.code); if (e.code === 'Escape') show('Paused', ['Resume', 'Shop']) }); addEventListener('keyup', (e) => { down.delete(e.code); say('-' + e.code) })
addEventListener('mousedown', (e) => say('mouse' + e.button + ' ' + e.clientX + ',' + e.clientY)); addEventListener('mouseup', () => say('mouse up')); addEventListener('wheel', (e) => { log.push('wheel ' + Math.sign(e.deltaY)) })
addEventListener('touchstart', (e) => say('fingers ' + e.touches.length)); addEventListener('touchmove', (e) => { log.push('at ' + Math.round(e.touches[0].clientX)) }); addEventListener('touchend', (e) => say('left ' + e.touches.length))
addEventListener('gamepadconnected', (e) => { log.push('pad ' + e.gamepad.index + ' ' + e.gamepad.id.split(' ')[0]) })
const box = document.body.appendChild(document.createElement('div')); box.id = 'own'; box.style.cssText = 'position:fixed;inset:0;display:none;background:#234;color:#fff;font:20px sans-serif;z-index:50;padding:40px'
function show(title: string, all: string[]) { box.style.display = title ? 'block' : 'none'; box.innerHTML = '<h1>' + title + '</h1>' + all.map((x) => '<div class="item" style="cursor:pointer;margin:12px;padding:12px;background:#456;width:200px">' + x + '</div>').join('') }
box.addEventListener('pointerdown', (e) => { const x = (e.target as HTMLElement).closest('.item')?.textContent; if (!x) return; log.push('chose ' + x); if (x === 'Shop') show('Shop', ['Sword', 'Back']); else if (x === 'Back') show('Paused', ['Resume', 'Shop']); else if (x !== 'Sword') { show('', []); if (g0) g0.state.on = true } })
game({ title: 'Own', menu: false, controls: false, play(g) {
  g0 = g; Object.assign(window, { log }); show('Own hands', ['Start', 'Shop']); g.sky({ time: 'noon' }); g.plane({ size: [60, 0, 60], mat: 'olive' }); const hero = g.box({ pos: [0, 0.5, 0], mat: 'red' }); g.camera.look([0, 12, -12], [0, 0, 0]); g.state.on = false; g.state.hero = hero; g.state.buttons = 0
  g.update((dt) => { if (!g.state.on) return; const p = navigator.getGamepads()[0]; if (p?.buttons[0].pressed) g.state.buttons += dt; const x = (down.has('KeyA') ? 1 : 0) - (down.has('KeyD') ? 1 : 0) - (p?.axes[0] ?? 0), z = (down.has('KeyW') ? 1 : 0) - (down.has('KeyS') ? 1 : 0) - (p?.axes[1] ?? 0); hero.pos.x += x * 4 * dt; hero.pos.z += z * 4 * dt })
} })
`
test('real keys, mouse and controllers are held for seconds of the game', async () => {
  const s = await open(OWN)
  const out = await run(s, `await t.click('Start'); t.expect(g.state.on, 'its own button hears a press'); log.length = 0
    await t.key('KeyW', 1); t.near(g.state.hero.pos.z, 4, 0.2); await t.key('ShiftLeft+KeyD', 0.5); t.near(g.state.hero.pos.x, -2, 0.2); t.log(log.filter((x) => x !== 'again').map((x) => x.split(' ')[0]).join(' '), log.filter((x) => x === 'again').length)
    await t.key('w', true); await t.wait(0.5); await t.key('w', false); await t.wait(0.5); t.near(g.state.hero.pos.z, 6, 0.3); log.length = 0
    await t.mouse(0.5, 0.25, 0.2, 'right'); await t.wheel(2); t.log(log.map((x) => x.replace(/ [\\d.]+$/, '')).join(' | ')); log.length = 0
    const z = g.state.hero.pos.z; t.pad(0).move(0, 1); await t.wait(1); t.pad(0).move(); t.near(g.state.hero.pos.z, z + 4, 0.3); await t.pad(0).press('cross', 0.5); t.near(g.state.buttons, 0.5, 0.05); t.pad(3, 'playstation').hold('r2', 0.4); const all = navigator.getGamepads(); t.equal(all.map((p) => !!p), [true, false, false, true]); t.equal(all[3].buttons[7].value, 0.4)
    const old = navigator.getGamepads()[0]; t.pad(0).hold('a'); t.expect(!old.buttons[0].pressed, 'a look at a controller does not change afterwards'); t.pad(0).release(); await t.pad(3).unplug(); t.equal(navigator.getGamepads()[3], null); t.log(log.join(' | '))`)
  assert.equal(out[0], '+KeyW -KeyW +ShiftLeft +KeyD -KeyD -ShiftLeft 5'); assert.equal(out[1], 'mouse2 640,180 | mouse up | wheel -1'); assert.equal(out[2], 'pad 0 Xbox | pad 3 DualSense')
  assert.match(await stop(s, "await t.key('Jump')"), /t\.key\('Jump'\): there is no such key\.\n {2}Fix: Keys are named by their place: KeyJ/); assert.match(await stop(s, "t.pad(4).hold('a')"), /four controllers, counted from 0/); assert.match(await stop(s, "await t.pad(0).press('fire')"), /no button 'fire'[\s\S]*Buttons: a b x y/); assert.match(await stop(s, 't.pad(0).move(0, 90)'), /a stick goes from -1 to 1/)
  assert.match(await stop(s, 'await t.touch(0.5, 0.5)'), /a computer has no touch screen[\s\S]*--device phone/); assert.match(await stop(s, 'await t.mouse(640, 360, 0.1)'), /no place on the screen[\s\S]*0 to 1/); await s.close()
})
test('fingers stay, wander and leave one by one; buttons of the game itself are pressed where they are, or it says why they cannot be', async () => {
  const s = await open(OWN, { device: 'phone' })
  const out = await run(s, `await t.click('Start'); t.expect(g.state.on); log.length = 0; const f = await t.touch(0.25, 0.8, true); await t.wait(0.5); await t.touch(0.9, 0.5); t.expect(log.some((x) => x.startsWith('left 1')), 'the second finger is off the glass before the first one moves'); for (let i = 0; i < 18; i++) await t.touch(0.9, 0.5); log.splice(3); await f.to(0.5, 0.8, 0.3); await f.up(); t.log(log.filter((x) => !/^at/.test(x)).map((x) => x.replace(/ [\\d.]+$/, '')).join(' | '), log.filter((x) => /^at/.test(x)).at(-1))
    document.getElementById('own').style.display = 'block'; document.getElementById('own').innerHTML = '<button style="width:120px;height:40px">Buy</button>'; const lid = document.body.appendChild(document.createElement('p')); lid.textContent = 'Lid'; lid.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;margin:0;z-index:99;background:#000'`)
  assert.equal(out[0], 'fingers 1 | fingers 2 | left 1 | left 0 at 422'); assert.match(await stop(s, "await t.click('Buy')"), /click\('Buy'\): it is there, but no player can press it: "Lid" lies over it/); assert.match(await stop(s, "await t.click('Sell')"), /no such button\. Buttons on screen: Buy/); await s.close()
})
test('random play goes through menus of the game itself and presses the keys that its code names', async () => {
  const dir = make(OWN), b = await buildGame(findGame(dir)), { ownHands } = await import('../tools/critic.mjs'), own = ownHands(b); assert.equal(own.why, 'controls: false'); assert.deepEqual(own.codes, ['KeyA', 'KeyD', 'KeyW', 'KeyS'])
  const s = await openPlay(b, { sees: false, tool: { quality: 'low' } }); await s.page.evaluate((o) => { window.__gecoOwn = o }, own); await run(s, 'await t.mash(8)'); const { log, far } = await s.page.evaluate(() => ({ log: window.log, far: window.__geco.g.state.hero.pos.length() })); await s.close()
  assert.ok(log.some((x) => x === 'chose Start') && log.some((x) => /^\+Key[WASD]/.test(x)) && log.some((x) => /^mouse0/.test(x)) && far > 1, `${far} ${log.join(' | ')}`)
})
test('a finished file is played as well, with its size, its address and in real time', async () => {
  const dir = make(OWN), out = path.join(dir, 'ship', 'own.html'); assert.equal((await geco('build', dir, '--out', out, '--fast')).code, 0); fs.writeFileSync(path.join(dir, 'a.js'), "t.log(innerWidth, innerHeight, location.search, g.sceneName); await t.click('Start'); const a = performance.now(); await t.key('KeyW', 0.4); t.log(performance.now() - a >= 400, g.state.hero.pos.z > 0.5); await t.shot('there')") // small, because a machine without a graphics card needs seconds for a picture
  const r = await geco('play', out, path.join(dir, 'a.js'), '--size', '360x240', '--query', 'room=7', '--real', '--quality', 'low'); assert.equal(r.code, 0, r.out); assert.match(r.out, /360 240 \?room=7 play\ntrue true\n/); assert.match(r.out, /pictures a second/); assert.ok(fs.existsSync(path.join(dir, 'ship', 'own-shots', 'play.jpg')), r.out); assert.match((await geco('play', out, 't.log(1)', '--size', 'big')).out, /--size big is no size/)
})
const PLAY = (play, config = "controls: ['interact', 'jump']") => `import { game } from 'geco'\ngame({ title: 'Pilot', ${config}, play(g) {\n${play}\n} })\n`
test('a camera from above stays as it is when a script looks at something or uses it; the hero turns, and the stick goes as the picture shows it', async () => {
  const s = await open(PLAY(`g.plane({ size: [60, 0, 60] }); const hero = g.character('ranger_f', { control: true, pos: [0, 0], camera: 'iso' }); g.use(g.box({ tag: 'chest', pos: [6, 0.5, 2], size: 1 }), { label: 'Open', run: () => { g.state.open = true } }); void hero`))
  const out = await run(s, `const c = g.camera, was = [c.yaw, c.pitch]; await t.use('chest'); t.expect(g.state.open); await t.wait(1); t.near(c.pitch, was[1], 1e-3); t.near(c.yaw, was[0], 1e-3)
    await t.goTo([0, 0]); await t.look('chest'); const q = t.hero.dirTo(g.find('chest')); t.expect(t.hero.forward.dot(q) > 0.95, 'the hero looks there'); t.near(c.pitch, was[1], 1e-3)
    const a = t.hero.pos.clone(), p = g.render.toScreen(a), x = p.x; t.move(1, 0); await t.wait(1); t.move(); const b = g.render.toScreen(t.hero.pos); t.log(t.hero.pos.distanceTo(a) > 1.5); t.near(t.hero.pos.clone().sub(a).normalize().dot(new (t.hero.pos.constructor)(-Math.cos(c.yaw), 0, Math.sin(c.yaw))), 1, 0.05)`)
  assert.deepEqual(out, ['true']); await s.close()
})
test('a tap on a thing waits for a view that still glides, and a button that is missing after it says where the tap went', async () => {
  const s = await open(PLAY(`g.plane({ size: [60, 0, 60] }); g.box({ tag: 'plot', pos: [4, 0.5, 3], size: 1 }); g.update(() => { const k = Math.min(1, g.time / 1.5) * 6; g.camera.look([k, 14, -8], [k, 0, 0]) })`), { sees: true, size: { width: 480, height: 270 } })
  const out = await run(s, `const at = () => g.render.toScreen(g.find('plot').pos), early = at().x; await t.wait(0.5); await t.tap('plot'); t.expect(g.time > 1.4, 'it has waited: ' + g.time); t.expect(Math.abs(at().x - early) > 40, 'the view has gone on'); t.near(t.tapped.x, at().x, 1); t.near(t.tapped.y, at().y, 1); try { await t.click('Archers') } catch (e) { t.log(/no such button.*The tap before it went to \\d+, \\d+, and that place is at \\d+, \\d+ now/s.test(e.message)) }`)
  assert.deepEqual(out, ['true']); await s.close()
})
test('of two things side by side the hand takes the one that is meant; a paper in the way is named and can be read; Escape needs no action', async () => {
  const s = await open(PLAY(`g.plane({ size: [40, 0, 40] }); g.character('ranger_f', { control: true, pos: [0, 0] }); g.box({ pos: [0, 0.4, 5], size: [2, 0.8, 0.6] })
    g.paper({ at: [0.12, 0.81, 4.8], title: 'Petra, driller', text: 'The third floor is flooded.' }); const fuse = g.box({ tag: 'fuse', pos: [-0.12, 0.9, 4.8], size: 0.15, body: 'none' }); g.use(fuse, { label: 'Take', run: () => { g.state.fuse = (g.state.fuse ?? 0) + 1 } }); g.box({ tag: 'far', pos: [0, 0.5, -12], size: 1 })`))
  await run(s, `await t.use('fuse'); t.equal(g.state.fuse, 1); t.expect(!g.ui.busy, 'the letter stays where it is'); await t.goTo([0, 0]); await t.use('paper'); await t.wait(0.3); t.expect(g.ui.busy)`)
  assert.match(await stop(s, "await t.goTo('far')"), /The paper "Petra, driller" is open and holds the game: nothing goes on before it is read: await t\.read\(\)/)
  assert.match((await run(s, 't.log(await t.read()); t.expect(!g.ui.busy); await t.goTo("far")'))[0], /Petra, driller.*The third floor is flooded/)
  await run(s, `t.press('pause'); await t.wait(0.2); t.expect(g.paused && !!g.ui.shell.pausing); await t.click('Settings'); await t.key('Escape'); t.press('pause'); await t.wait(0.3); t.expect(!g.paused)`); assert.deepEqual((await s.problems()).map((p) => p.text), []); await s.close()
})
test('every menu is gone through once, and what breaks, does nothing or cannot be reached is named', async () => {
  const s = await open(PLAY(`g.plane({ size: [40, 0, 40], mat: 'olive' }); g.box({ pos: [0, 0.5, 0] })`, `controls: ['jump'], menu: { levels: ['one', { id: 'two', scene: 'cave' }], pause: [{ label: 'Field guide', run: (g) => { void g.ui.sheet({ title: 'Guide', rows: [{ label: 'Birds', run: () => { void g.ui.sheet({ title: 'Birds', rows: [{ text: 'A gull.' }] }) } }] }) } }],
      items: [{ id: 'hats', label: 'Hats', run: async (g) => { g.save.hat = await g.menu({ title: 'Hats', items: ['Cap', 'Crown'] }) } }, { id: 'dead', label: 'Dead end', run: () => {} }, { id: 'bad', label: 'Broken', run: () => { throw new Error('no such page') } }] }, scenes: { cave(g) { g.plane({ size: [9, 0, 9] }) } }`), { tool: { scene: undefined } })
  const [json] = await run(s, 't.log(JSON.stringify(await t.menus({ seconds: 600 })))', { limit: 600 }), r = JSON.parse(json); assert.deepEqual(r.left, [], json); assert.deepEqual(r.bad.map((x) => [x.text, x.error]), [['Title → Broken: menu.items \'bad\': Error: no such page', true], ['"Dead end" on the title does nothing that one could see.', false]], json)
  for (const x of ['the title', 'Choose a level', 'How to play', 'Settings', 'Credits', 'Hats', 'the pause menu', 'Guide', 'Birds', 'the end of a round']) assert.ok(r.screens.includes(x), `${x} in ${r.screens.join(', ')}`); assert.ok(r.starts >= 4, json); await s.close()
})
test('menus of the game itself are gone through as well, also when only a press of the mouse is heard', async () => {
  const s = await open(OWN.replace("['Start', 'Shop']", "['Start', 'Shop', 'Nothing']").replace("else if (x !== 'Sword')", "else if (x !== 'Sword' && x !== 'Nothing')"), { tool: {} }), [json] = await run(s, 't.log(JSON.stringify(await t.menus({ seconds: 600 })))', { limit: 600 }), r = JSON.parse(json)
  assert.deepEqual(r.bad.map((x) => x.text).sort(), ['"Nothing" on Own hands does nothing that one could see.', '"Sword" on Shop does nothing that one could see.'], json); assert.deepEqual([...r.screens].sort(), ['Own hands', 'Paused', 'Shop']); assert.ok(r.starts >= 1, json); await s.close()
})
/** Menus of its own with g.ui.screen: a title with one page behind it, a button on the display, and a pause that only Escape opens. */
const HALT = `import { game } from 'geco'
game({ title: 'Own', menu: false, scenes: { title(g) { g.ui.screen('<h1>Own</h1><button data-do="go">Go</button><button data-do="help">Help</button>', { title: true, do: { go: () => g.go('play'), help: () => g.ui.screen('<h2>Help</h2>') } }) } },
  play(g) {
    g.plane({ size: 20, mat: 'olive' }); g.box({ pos: [0, 0.5, 0], mat: 'red' }); g.on('pause', async () => { if (await g.ui.screen('<h2>Halt</h2><button data-do="out">Out</button><button data-do="on">On</button>') === 'out') g.go('title') })
    const b = g.ui.el.appendChild(document.createElement('button')); b.textContent = 'Turn it'; b.style.cssText = 'position:absolute;left:20px;top:200px;pointer-events:auto'; b.onclick = () => { b.textContent = b.textContent === 'Turn it' ? 'Turn back' : 'Turn it' }
  } })`
test('behind a title of its own a round is gone through as well: the buttons of its display, and a pause that only Escape opens', async () => {
  const s = await open(HALT, { tool: { scene: undefined } }), [json] = await run(s, 't.log(JSON.stringify(await t.menus({ seconds: 600 })))', { limit: 600 }), r = JSON.parse(json)
  assert.deepEqual([r.bad, r.left], [[], []], json); assert.deepEqual([...r.screens].sort(), ['Halt', 'Help', 'Own', 'the display'], json); await s.close()
})
test('tour: every screen that a game has made itself is on the sheet, its pause too', async () => {
  const { out, code } = await geco('tour', make(HALT), '--quality', 'low'); assert.equal(code, 0, out); assert.match(out, / 6 pictures/, out) // loading, title, Help, Halt, the start of the round and five seconds later
})
test('a page that dies ends the script with the reason, and scene and players of a script begin anew', async () => {
  const s = await open(PLAY(`g.plane({ size: [9, 0, 9] })`, `menu: false, players: { max: 2, split: true }`)); assert.deepEqual(await run(s, `await t.start('play', { players: 2 }); t.log(g.players.length); await t.start('title'); t.log(g.players.length, g.sceneName)`), ['2', '1 play'])
  const lost = s.pilot(await compile('await t.wait(1e5)', 'x.js')); await new Promise((r) => setTimeout(r, 500)); s.page.goto('chrome://crash').catch(() => {}); const r = await lost; assert.equal(r.crashed, true); assert.match(r.error.message, /the page died.*out of memory/); await s.close()
})
test('after an errand a real key counts again, a stick that the script still holds is named, and in an open map time passes for a key that is held', async () => {
  const s = await open(`import { game } from 'geco'
game({ title: 'Errand', controls: { jump: true, interact: true, map: true }, play(g) { g.plane({ size: 400 }); const hero = g.state.hero = g.character('ranger_f', { control: true }), chest = g.state.chest = g.box({ pos: [6, 0.5, 0] }); g.use(chest, { label: 'Open', run: () => { g.state.open = true } }) } })`)
  const out = await run(s, `await t.use(g.state.chest); t.expect(g.state.open, 'the chest is open'); await t.key('Space', 0.2); t.expect(!g.state.hero.grounded, 'a real key is heard after an errand'); await t.wait(1.5)
    for (const [what, first] of [['t.look', () => t.look(0.4, 0.1)], ['t.move and t.release', async () => { t.move(0, 1); await t.wait(0.2); await t.release() }]]) { await first(); await t.wait(0.3); await t.key('Space', 0.2); t.expect(!g.state.hero.grounded, 'a real key is heard after ' + what); await t.wait(1.5) }
    t.move(0, 1); await t.wait(0.2); await t.key('Space', 0.2); t.expect(g.state.hero.grounded, 'nobody hears it while the script holds the stick'); await t.release(); await t.wait(0.3)
    const near = async (hold) => { g.map(); await t.wait(0.4); if (hold) await t.key('KeyE', hold); await t.key('Escape'); await t.wait(0.4); return g._atlasK.k }; t.log(await near(0), await near(2))`)
  assert.match(out.join('\n'), /t\.key\(\): this script holds the stick \(t\.hold, t\.move\)[\s\S]*await t\.release\(\)/); const [was, now] = out.at(-1).split(' ').map(Number); assert.ok(now > was * 3, `two seconds on E bring ${was} pixels a metre up to ${now}`); await s.close()
})
