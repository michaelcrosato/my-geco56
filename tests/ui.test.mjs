import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const SIZES = [[1280, 720], [1920, 1080], [844, 390], [667, 375], [390, 844], [768, 1024]]
const LOOKS = { clean: 'natural', storybook: 'storybook', cinematic: 'cinematic', comic: 'toon', candy: 'candy', craft: 'diorama', neon: 'neon', horror: 'horror', noir: 'noir', western: 'dusty', scifi: 'scifi', soft: 'dream', pixel: 'retro', tech: 'blueprint' }
/** A small game with everything the shell offers; g.state.log hears the action. */
const BODY = `g.plane({ size: 40, mat: 'olive' }); const hero = g.box({ pos: [0, 1, 0], hp: 100, name: 'Hero', body: 'none' }); g.player.entity = hero; g.camera.follow(hero, 'third'); g.state.jumps = 0
  g.update(() => { if (g.input.pressed('jump')) g.state.jumps++ }); g.state.params = g.sceneParams`
const CONFIG = `controls: { jump: true, attack: true }, menu: { levels: [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }, { id: 'three', label: 'Three' }], inOrder: true, options: { difficulty: { label: 'Difficulty', choices: ['Easy', 'Normal', 'Hard'], value: 'Normal' }, gore: { label: 'Gore', value: false } } }`
const title = (o = {}) => play(o.body ?? BODY, { config: o.config ?? CONFIG, ...o, tool: { scene: 'title', ...o.tool } })
const lit = (s) => s.eval((g) => g.ui.nav.top?.at?.textContent.trim())
const where = (s) => s.eval((g) => ({ scene: g.sceneName, demo: g.demo, paused: g.paused, over: g.over }))
const key = async (s, ...keys) => { for (const k of keys) { await s.page.keyboard.press(k); await s.run(1 / 30) } }
const wait = async (s, n = 3) => { for (let i = 0; i < n; i++) await s.run(0.4) }
/** Gives the window another size and waits until the game has noticed. */
const resize = async (s, width, height) => { await s.page.setViewportSize({ width, height }); await s.page.waitForFunction(([w, h]) => window.__geco.g.render.width === w && window.__geco.g.render.height === h, [width, height]) }

test('a counter wears the icon that is called like it, unless it is told another or none', async () => {
  const s = await play(`g.state.signs = [g.hud.count('coins', () => 1), g.hud.count('kills', () => 2), g.hud.count('waves', () => 3), g.hud.count('gems', { value: () => 4, icon: 'star' }), g.hud.count('keys', { value: () => 5, icon: '' })].map((e) => e.querySelector('svg path')?.getAttribute('d') ?? '')`)
  assert.deepEqual(...await s.eval((g) => { const all = g.assets.manifest['data:icons'].inline; return [g.state.signs, [all.coins.d, all.kill.d, '', all.star.d, '']] })); await s.close()
})
test('keyboard: title, levels, play, pause, settings and back', async () => {
  const s = await title(); await s.run(1)
  assert.deepEqual(await where(s), { scene: 'title', demo: true, paused: false, over: false }); assert.equal(await lit(s), 'Play')
  await key(s, 'ArrowDown'); assert.notEqual(await lit(s), 'Play'); await key(s, 'ArrowUp'); assert.equal(await lit(s), 'Play')
  await key(s, 'Enter'); await s.run(0.3); assert.match(await lit(s), /One/)
  await key(s, 'ArrowRight', 'Enter'); await s.run(0.3); assert.equal((await where(s)).scene, 'title', 'level two is locked')
  await key(s, 'Escape'); await s.run(0.3); assert.equal(await lit(s), 'Play'); await key(s, 'Enter', 'Enter'); await wait(s)
  assert.deepEqual(await where(s), { scene: 'play', demo: false, paused: false, over: false }); assert.equal(await s.eval((g) => g.state.params.level), 'one')
  await key(s, 'Escape'); assert.equal((await where(s)).paused, true); assert.equal(await lit(s), 'Resume')
  await key(s, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter'); await s.run(0.2); assert.match(await lit(s), /Difficulty/)
  await key(s, 'ArrowRight'); assert.equal(await s.eval((g) => g.option('difficulty')), 'Hard')
  await key(s, 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'); assert.equal(await s.eval((g) => Math.round(g.save.$sound * 10)), 7)
  await key(s, 'Escape'); await s.run(0.2); assert.equal(await lit(s), 'Settings'); await key(s, 'Escape'); await s.run(0.1); assert.equal((await where(s)).paused, false)
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('the press that closes a menu does not reach the game', async () => {
  const s = await play(BODY, { config: CONFIG }); await s.run(0.3); await key(s, 'Escape'); assert.equal((await where(s)).paused, true)
  await s.page.keyboard.down('Space'); await s.run(0.3); assert.equal((await where(s)).paused, false); assert.equal(await s.eval((g) => g.state.jumps), 0)
  await s.page.keyboard.up('Space'); await s.run(0.1); await s.page.keyboard.down('Space'); await s.run(0.1); assert.equal(await s.eval((g) => g.state.jumps), 1); await s.page.keyboard.up('Space')
  assert.deepEqual(await s.errors(), []); await s.close()
})

/** Puts pretend controllers into the page. pads[i].b is the set of buttons held. */
const fakePads = (n) => { const pads = Array.from({ length: n }, (_, index) => ({ index, id: 'Test pad (STANDARD GAMEPAD)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], held: [], get buttons() { return Array.from({ length: 17 }, (_, i) => ({ pressed: this.held.includes(i), touched: false, value: this.held.includes(i) ? 1 : 0 })) } })); window.__pads = pads; navigator.getGamepads = () => pads }
const pad = async (s, i, button) => { await s.page.evaluate(([p, b]) => { window.__pads[p].held = [b] }, [i, button]); await s.run(1 / 30); await s.page.evaluate((p) => { window.__pads[p].held = [] }, i); await s.run(1 / 30) }

test('controller: every menu without a keyboard', async () => {
  const s = await title(); await s.page.evaluate(fakePads.toString().replace(/^/, '(') + ')(1)'); await s.run(0.5)
  await pad(s, 0, 13); assert.notEqual(await lit(s), 'Play'); await pad(s, 0, 12); assert.equal(await lit(s), 'Play')
  await pad(s, 0, 0); await s.run(0.3); await pad(s, 0, 0); await wait(s); assert.equal((await where(s)).scene, 'play')
  await pad(s, 0, 9); assert.equal((await where(s)).paused, true); await pad(s, 0, 1); assert.equal((await where(s)).paused, false)
  await pad(s, 0, 9); await s.page.evaluate(() => { window.__pads[0].axes = [0, 1, 0, 0] }); await s.run(0.1); await s.page.evaluate(() => { window.__pads[0].axes = [0, 0, 0, 0] }); await s.run(0.1); assert.equal(await lit(s), 'Restart')
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('touch: play, pause button, buttons big enough for a thumb', async () => {
  const s = await title({ device: 'phone', config: `controls: { jump: true }` }); await s.run(1.5)
  const tap = async (sel) => { const b = await s.eval((_g, q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height] }, sel); assert.ok(b[2] >= 36 && b[3] >= 36, `${sel} is ${b[2]} × ${b[3]}`); await s.page.touchscreen.tap(b[0], b[1]); await s.run(0.1) }
  await tap('.ui-btn.ui-main'); await wait(s); assert.equal((await where(s)).scene, 'play'); await tap('.ui-pause'); assert.equal((await where(s)).paused, true); await tap('.ui-btn.ui-main'); await s.run(0.2); assert.equal((await where(s)).paused, false)
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('winning: stars are kept, the next level opens, nothing is chosen by accident; losing: try again', async () => {
  const s = await title(); await s.run(0.5); await key(s, 'Enter'); await s.run(0.3); await key(s, 'Enter'); await wait(s)
  await s.eval((g) => { g.win({ stars: 2, stats: { Coins: 40, Time: '1:23' }, delay: 0.2 }); g.lose() }); await s.run(0.4)
  assert.equal(await s.eval(() => document.querySelectorAll('.ui-end').length), 1); await key(s, 'Space'); assert.ok(await s.eval(() => !!document.querySelector('.ui-end')), 'a press right away does nothing')
  await s.run(2.5); assert.deepEqual(await s.eval(() => [...document.querySelectorAll('.ui-stat b')].map((e) => e.textContent)), ['40', '1:23']); assert.equal(await s.eval(() => document.querySelectorAll('.ui-stars .ui-y').length), 2)
  assert.equal(await lit(s), 'Next'); await key(s, 'Enter'); await wait(s); assert.equal(await s.eval((g) => g.state.params.level), 'two'); assert.equal(await s.eval((g) => g.save.$won.one.stars), 2)
  await s.eval((g) => g.lose({ delay: 0 })); await s.run(1.2); assert.equal(await lit(s), 'Try again'); await key(s, 'Enter'); await wait(s); assert.equal(await s.eval((g) => g.state.params.level), 'two'); assert.equal((await where(s)).over, false)
  await s.eval((g) => g.lose({ delay: 0 })); await s.run(1.2); await key(s, 'ArrowRight', 'Enter'); await wait(s); assert.equal((await where(s)).scene, 'title'); await key(s, 'Enter'); await s.run(0.3); assert.match(await lit(s), /Two/)
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('settings and options are there again after a reload', async () => {
  const s = await title(); await s.run(0.3); await s.eval((g) => { g.ui.shell.setOption('difficulty', 'Easy'); g.save.$music = 0.3 }); await s.page.waitForTimeout(350)
  await s.page.reload(); await s.page.waitForFunction(() => window.__geco?.ready); await s.run(0.3)
  assert.deepEqual(await s.eval((g) => [g.option('difficulty'), g.save.$music, g.option('gore')]), ['Easy', 0.3, false]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('dialogue, questions and shops answer in order, in game time', async () => {
  const s = await play(BODY + `
    const log: any[] = g.state.log = []; (async () => { await g.say('Tam', 'Hello there.'); log.push('said'); await g.say('Tam', 'Again.'); log.push('again'); log.push(await g.ask('Well?', ['Yes', 'No'])); log.push(await g.menu({ title: 'Shop', money: 10, items: [{ id: 'a', label: 'A', icon: 'sword', cost: 50 }, { id: 'b', label: 'B', icon: 'shield', cost: 5 }] })); log.push(g.time > 0) })()`, { config: CONFIG })
  await s.run(0.1); const log = () => s.eval((g) => g.state.log); assert.equal(await s.eval(() => document.querySelectorAll('.ui-words s.ui-y').length < 12), true)
  await key(s, 'Space'); assert.deepEqual(await log(), []); await key(s, 'Space'); assert.deepEqual(await log(), ['said']); await s.run(1.5); await key(s, 'Enter'); await s.run(1.5); assert.equal(await lit(s), 'Yes')
  await key(s, 'ArrowRight', 'Enter'); await s.run(0.4); assert.equal(await s.eval((g) => g.paused), true); assert.match(await lit(s), /B/); await key(s, 'ArrowLeft', 'Enter'); await s.run(0.1); assert.equal((await log()).length, 3, 'too dear to buy')
  await key(s, 'ArrowRight', 'Enter'); await s.run(0.2); assert.deepEqual(await log(), ['said', 'again', 1, 'b', true]); assert.equal(await s.eval((g) => g.state.jumps), 0); assert.deepEqual(await s.errors(), []); await s.close()
})

test('two people on one keyboard join, choose different things, and bots fill the rest', async () => {
  const items = ['fox', 'owl', 'cat', 'hen'].map((id) => `{ id: '${id}', label: '${id}', icon: '${id}' }`).join(', ')
  const s = await title({ body: `g.plane({ size: 20 }); g.state.who = g.players.map((p) => [p.bot, p.data.animal])`, config: `players: { min: 1, max: 4, bots: true }, menu: { picks: { animal: { label: 'Choose', items: [${items}] } } }` })
  await s.run(0.5); const who = await s.eval((g) => g.state.who); assert.equal(who.length, 4); assert.ok(who.every((p) => p[0]) && new Set(who.map((p) => p[1])).size === 4, 'the title plays itself')
  await key(s, 'Enter'); await s.run(0.3); await key(s, 'ArrowRight'); await key(s, 'KeyJ'); await s.run(0.2); await key(s, 'KeyD', 'Enter', 'Space'); await wait(s, 8)
  const now = await s.eval((g) => [g.sceneName, g.players.map((p) => p.bot), g.state.who.map((p) => p[1])]); assert.equal(now[0], 'play'); assert.deepEqual(now[1], [false, false, true, true]); assert.equal(new Set(now[2]).size, 4)
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('a title button or a mode for one person starts a scene without lobby and computer players', async () => {
  const s = await title({ body: `g.plane({ size: 20 }); g.state.n = g.players.length`, config: `players: { min: 1, max: 4, bots: true }, scenes: { dojo(g: any) { g.plane({ size: 20 }); g.state.n = g.players.map((p: any) => p.bot) } }, menu: { items: [{ id: 'learn', label: 'Dojo', run: (g: any) => g.go('dojo') }], modes: [{ id: 'party', label: 'Party' }, { id: 'practice', label: 'Practice', scene: 'dojo', alone: true }] }` })
  await s.run(0.5); await s.eval((g) => { const S = g.ui.shell; void S.act(S.o.items[0]) }); await wait(s, 5); assert.deepEqual(await s.eval((g) => [g.sceneName, g.state.n]), ['dojo', [false]]); await s.eval((g) => { g.restart() }); await wait(s, 3); assert.deepEqual(await s.eval((g) => g.state.n), [false], 'also after a restart')
  await s.eval((g) => { g.go('title') }); await wait(s, 3); await s.eval((g) => { const S = g.ui.shell; S.start(S.o.modes.find((m) => m.id === 'practice')) }); await wait(s, 4); assert.deepEqual(await s.eval((g) => [g.sceneName, g.state.n]), ['dojo', [false]]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('at the end every button stays on the screen, however much there is to tell', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40], mat: '#ffffff' })`, { config: `theme: 'clean', assets: ['font:*']` })
  await s.eval((g) => { g.win({ stars: 3, text: 'The valley is safe again, and so is everybody who lives in it.', stats: { Hearts: '20 / 20', Beaten: 213, 'Best tower': 'Longbow', 'Longest row': 19 }, next: { label: 'Next valley' }, delay: 0 }) }); await s.run(4)
  for (const [w, h] of SIZES) {
    await resize(s, w, h); await s.page.waitForTimeout(30)
    const bad = await s.eval((g, [themes, W, H]) => { const out = []; for (const t of themes) { g.ui.theme(t); __geco.draw(1); for (const e of document.querySelectorAll('.ui-end .ui-btn,.ui-end .ui-stat')) { const b = e.getBoundingClientRect(); if (b.bottom > H + 1 || b.top < 0 || b.left < -1 || b.right > W + 1) out.push([t, W, H, e.textContent, Math.round(b.top), Math.round(b.bottom)].join(' ')) } } return out }, [Object.keys(LOOKS), w, h])
    assert.deepEqual(bad, [])
  }
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('titles of any length fit every screen in every theme, clear of the menu', async () => {
  const names = ['Go', 'Stormhold', 'Pogo Party', 'The Legend of the Seven Sleeping Mountains', 'Donaudampfschifffahrtsgesellschaft', 'Łódź Über Ænigma: a very long second line that goes on for a while', 'Hollowmere: The Last Lamplighter of the Drowned Valley']
  const s = await title({ config: `theme: 'clean', assets: ['font:*']` })
  for (const [w, h] of SIZES) {
    await resize(s, w, h); await s.page.waitForTimeout(30)
    const bad = await s.eval((g, [list, themes, W, H]) => { const out = []; themes.forEach((t, i) => { for (const n of [list[i % 3], list[3 + (i + W) % 4]]) { g.config.title = n; g.config.tagline = 'Light the harbour lamps'; g.ui.theme(t); __geco.draw(1); const m = document.querySelector('.ui-btn.ui-main').getBoundingClientRect(); for (const e of document.querySelectorAll('.ui-logo>*')) { const a = e.getBoundingClientRect(); if (a.left < -2 || a.right > W + 2 || a.top < -4 || a.bottom > m.top + 6 || a.width < 40 || m.bottom > H) out.push(`${t} ${W}x${H} "${n.slice(0, 20)}" ${e.className}: ${[a.left, a.top, a.right, a.bottom].map(Math.round)} menu ${Math.round(m.top)}-${Math.round(m.bottom)}`) } } }); return out }, [names, Object.keys(LOOKS), w, h])
    assert.deepEqual(bad, [])
  }
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('nothing on the display overlaps, with touch controls and a pause button, on any screen', async () => {
  const s = await play(BODY + `
    g.inputs.touchRects = () => { const w = g.ui.w, h = g.ui.h; return g.ui.touch ? [{ x: 20, y: h - 140, w: 120, h: 120 }, { x: w - 100, y: h - 100, w: 80, h: 80 }, { x: w - 190, y: h - 80, w: 60, h: 60 }, { x: w - 90, y: h - 180, w: 60, h: 60 }] : [] }
    g.hud.bar('health', { value: () => hero.hp, max: 100, icon: 'heart' }); g.hud.bar('stamina', { value: () => 0.5, icon: 'lightning' }); g.hud.goal('Wind up the three mills before the night is over', () => '1 / 3')
    g.hud.count('coins', { value: () => 1234, icon: 'coin' }); g.hud.minimap({ icons: {} }); g.hud.timer('time'); g.hud.boss(hero, 'The Guardian of the Gate'); g.hud.text('left', { value: 'Left side', at: 'left' }); g.hud.text('right', { value: 'Right side', at: 'right' })
    g.hud.count('ammo', { value: () => 24, max: 90, icon: 'bullets', at: 'bottom-right' }); g.hud.count('keys', { value: () => 2, icon: 'key', at: 'bottom-left' }); g.hud.slots('bag', { items: () => [{ icon: 'sword' }, { icon: 'bow' }, { icon: 'bomb' }, null] }); g.hud.prompt('Open the chest', 'attack')`, { config: CONFIG, device: 'phone' })
  for (const [w, h] of SIZES) {
    await resize(s, w, h); await s.run(0.3); await s.page.waitForTimeout(60); await s.run(0.3)
    const bad = await s.eval((g, [W, H]) => { const box = (e, n) => { const r = e.getBoundingClientRect(); return { n, l: r.left, t: r.top, r: r.right, b: r.bottom } }, list = [...document.querySelectorAll('.ui-at')].filter((e) => e.childElementCount).map((e) => box(e, e.className)), all = [...list, box(document.querySelector('.ui-pause'), 'pause'), ...g.inputs.touchRects().map((t, i) => ({ n: 'touch' + i, l: t.x, t: t.y, r: t.x + t.w, b: t.y + t.h }))], out = []; for (const a of list) { if (a.l < -1 || a.t < -1 || a.r > W + 1 || a.b > H + 1) out.push(`${a.n} leaves ${W}x${H}`); for (const b of all) if (a !== b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1) out.push(`${W}x${H}: ${a.n} on ${b.n}`) } return out }, [w, h])
    assert.deepEqual(bad, [])
  }
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('text is never too small: 13 px on phones, 24 px in a window of 1080 lines', async () => {
  for (const [device, least] of [['phone', 13], ['portrait', 13], [undefined, 24]]) {
    const s = await title(device ? { device } : { page: { width: 1920, height: 1080 } }); await s.run(0.5); const small = () => s.eval((_g, m) => { const px = (e) => parseFloat(getComputedStyle(e).fontSize) * (e.ownerSVGElement ? e.getScreenCTM().a : 1); return [...document.querySelectorAll('.ui-root *')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && e.getClientRects().length && px(e) < m - 0.1).map((e) => `${e.getAttribute('class')} ${px(e).toFixed(1)} ${e.textContent}`) }, least)
    assert.deepEqual(await small(), []); for (const open of ['settings', 'howto', 'credits']) { await s.eval((g, o) => { g.ui.shell[o]() }, open); await s.run(0.3); assert.deepEqual(await small(), [], `${device ?? 'large window'} ${open}`); await key(s, 'Escape'); await s.run(0.2) } await s.close()
  }
})

test('sixty things on the display cost little', async () => {
  const s = await play(BODY + `
    for (let i = 0; i < 12; i++) { g.hud.bar('b' + i, { value: () => 0.5 + 0.5 * Math.sin(g.time * 3 + i), at: i % 2 ? 'top-left' : 'left' }); g.hud.count('c' + i, { value: () => Math.floor(g.time * 7) + i, at: 'top-right' }) }
    for (let i = 0; i < 20; i++) { const e = g.box({ pos: [i % 5 * 2 - 4, 1, 4 + Math.floor(i / 5) * 2], hp: 100, body: 'none', tag: 'enemy' }); g.hud.health(e, { always: true }); if (i < 10) g.hud.marker(e, { icon: 'skull', distance: true }) }
    g.every(0.1, () => { for (const e of g.all('enemy')) e.hurt(0.5); g.hud.popup(g.pick(g.all('enemy')), 12) }); g.hud.minimap({ icons: { enemy: 'red' } })`, { config: CONFIG, page: { width: 1280, height: 720 } })
  await s.run(2); const ms = await s.eval((g) => { let best = 1e9; for (let r = 0; r < 12; r++) { let sum = 0; for (let i = 0; i < 30; i++) { for (const p of g.plugins) if (p.name === 'render') p.frame(g, 1 / 60); const t = performance.now(); g.hud.frame(1 / 60); sum += performance.now() - t } best = Math.min(best, sum / 30) } return best })
  console.log(`# ${ms.toFixed(3)} ms per frame`); assert.ok(ms < 0.6, `${ms} ms`); assert.deepEqual(await s.errors(), []); await s.close()
})

test('the scene behind the title keeps nothing and leads nowhere', async () => {
  const s = await title({ body: `g.plane({ size: 20 }); g.save.runs = (g.save.runs ?? 0) + 1; g.session.seen = true; g.save.list = [1]; g.after(0.3, () => { g.save.best = 9; g.go('other'); g.win() }); g.state.mine = g.save.runs`, config: `scenes: { other(g) { g.plane({ size: 5 }) } }` })
  await s.run(2); assert.equal((await where(s)).scene, 'title'); assert.equal(await s.eval((g) => g.state.mine), 1); await s.eval((g) => g.go('play')); await s.run(1)
  assert.deepEqual(await s.eval((g) => [g.sceneName, g.save.runs, g.session.seen, g.demo]), ['play', 1, true, false]); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a clock that is taken away or started again does nothing; scripts read on by pressing actions', async () => {
  const s = await play(`const log: any[] = (g.state.log = []); g.plane({ size: 20 }); g.hud.timer('bomb', { from: 1, done: () => log.push('boom') }); g.hud.timer('late', { from: 1, done: () => log.push('early') }); g.after(0.5, () => { g.hud.remove('bomb'); g.hud.timer('late', { from: 1, done: () => log.push('late') }) })
    void (async () => { await g.say('Ann', 'One.'); log.push('read'); log.push(await g.ask('Well?', ['Yes', 'No'])); log.push(await g.menu({ title: 'Shop', items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] })) })()`, { config: `controls: ['jump']` })
  await s.run(1.2); assert.deepEqual(await s.eval((g) => g.state.log), []); await s.run(0.6); assert.deepEqual(await s.eval((g) => g.state.log), ['late'])
  const press = async () => { await s.eval((g) => { g.paused = false; g.player.input.set({ press: ['jump'] }) }); await s.run(0.2) }; for (let i = 0; i < 5; i++) await press()
  assert.deepEqual(await s.eval((g) => g.state.log), ['late', 'read', 0, 'a']); assert.deepEqual(await s.errors(), []); await s.close()
})

test('a cutscene hides the display but not its words, any key reads on, and skipping runs through them', async () => {
  const s = await play(`const log: any[] = (g.state.log = []); g.plane({ size: 20 }); g.hud.bar('hp', { value: () => 1, icon: 'heart' }); (g as any).filming = true; g.emit('filming', true); g.hud.banner('Hollowmere')
    void (async () => { for (const t of ['One', 'Two', 'Three', 'Four']) { await g.say('Ann', t + ', and a good many words after it.'); log.push(t) } (g as any).filming = false; g.emit('filming', false) })()`, { config: `controls: ['jump']` })
  const seen = (q) => s.eval((g, q) => { const e = document.querySelector(q); return !!e && getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > 0.5 }, q)
  await s.run(0.5); await s.run(0.2); assert.equal(await seen('.ui-bar'), false); assert.equal(await seen('.ui-banner'), true); assert.equal(await seen('.ui-box'), true); assert.equal(await s.eval((g) => g.ui.busy), false, 'the game keeps its buttons, so that holding one can skip')
  for (const log of [[], ['One'], ['One']]) { await s.page.keyboard.press('KeyQ'); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), log) }
  await s.eval((g) => { g.hurry = 14 }); await s.run(0.5); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['One', 'Two', 'Three', 'Four']); await s.run(0.4); assert.equal(await seen('.ui-bar'), true); assert.deepEqual(await s.errors(), []); await s.close()
})

test('mistakes are explained', async () => {
  const s = await play(BODY + `
    const say: string[] = g.state.say = [], t = (f: () => any) => { try { const r = f(); if (r?.catch) r.catch((e: any) => say.push(e.message)) } catch (e: any) { say.push(e.message) } }
    t(() => g.hud.bar('hp', { value: () => 1, colour: 'red' } as any)); t(() => g.hud.count('n', { value: () => 1, at: 'topleft' as any })); t(() => g.option('dificulty')); t(() => g.ui.theme('stroybook' as any)); t(() => g.menu({ title: 'x' } as any)); t(() => g.ask('x', [] as any)); t(() => g.hud.crosshair('dott' as any)); t(() => g.ui.theme({ accent: 'red' })); t(() => g.hud.show('hpp')); t(() => g.hud.bar('x', 5 as any))`, { config: CONFIG })
  await s.run(0.1); const say = await s.eval((g) => g.state.say); assert.equal(say.length, 10, say.join('\n---\n')); for (const m of say) assert.match(m, /Fix: ./); assert.match(say[0], /Use "color"/); assert.match(say[1], /top-left/); assert.match(say[2], /difficulty/); assert.match(say[3], /storybook/); await s.close()
})

test('short forms: a number of levels, plain words for modes, choices and things to pick', async () => {
  const s = await play(`g.plane({ size: 20 }); g.state.got = g.sceneParams; g.state.pick = () => g.menu({ title: 'Which way?', items: ['North', 'South'] }).then((x) => { g.state.way = x }); let n = 3; g.hud.count('n', () => n); g.hud.bar('b', () => 0.5); g.hud.text('t', () => 'Seven'); g.hud.timer('c', 75)`, { tool: { scene: 'title' }, config: `menu: { levels: 12, inOrder: true, options: { difficulty: ['Easy', 'Normal'], bigHeads: {} }, picks: { hat: ['Crown', 'Cap'] } }` })
  assert.deepEqual(await s.eval((g) => [g.option('difficulty'), g.option('bigHeads')]), ['Easy', false]); await s.run(0.3); await key(s, 'Enter'); await s.run(0.4)
  assert.deepEqual(await s.eval(() => [document.querySelectorAll('.ui-card').length, document.querySelectorAll('.ui-card.ui-off').length]), [12, 11]); await key(s, 'Enter'); await s.run(0.4); assert.match(await s.eval(() => [...document.querySelectorAll('.ui-pickscreen')].pop().textContent), /Hat.*Crown.*Cap/); await key(s, 'ArrowRight'); await key(s, 'Enter'); await s.run(1)
  assert.deepEqual(await s.eval((g) => [g.sceneName, g.state.got.level, g.player.data.hat]), ['play', 1, 'Cap']); assert.match(await s.eval(() => document.querySelector('.ui-hud').textContent), /1:1[45]/); await s.eval((g) => { g.state.pick() }); await s.run(0.3); await key(s, 'ArrowDown'); await key(s, 'Enter'); await s.run(0.3); assert.equal(await s.eval((g) => g.state.way), 'South')
  await s.eval((g) => { g.win({ stars: 2 }) }); await s.run(1.3); await s.run(0.9); assert.deepEqual(await s.eval((g) => g.save.$won), { 1: { stars: 2 } }); await key(s, 'Enter'); await s.run(1); assert.equal(await s.eval((g) => g.state.got.level), 2); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('mistakes inside lists are found before anything is shown', async () => {
  for (const [menu, what] of [[`levels: [{ id: 'mill', name: 'Mill Lane' }]`, /levels\[0\]: unknown option "name".*Use "label"/s], [`modes: ['Story', 'Story']`, /two entries have the id "Story"/], [`options: { speed: { choices: ['Slow'], value: 'Fast' } }`, /speed: value is "Fast".*Choices: Slow/s], [`picks: { car: { items: [{ id: 'a', cots: 3 }] } }`, /car → items\[0\]: unknown option "cots".*cost/s]]) {
    const s = await play(`g.plane({ size: 20 })`, { config: `menu: { ${menu} } as any` }); assert.equal(s.state, 'failed'); assert.match((await s.errors()).join('\n'), what); await s.close()
  }
})
test('cards and choices say what the save knows, and records are kept for each level', async () => {
  const s = await title({ config: `controls: { jump: true }, save: { gems: 2 }, menu: { levels: [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two', text: (save: any) => save.gems + ' gems', note: 'New', locked: (save: any) => save.gems >= 5 ? false : 'Find 5 gems' }],
    options: { paint: { choices: ['Red', { id: 'gold', label: 'Gold', locked: (save: any) => save.gems >= 5 ? false : 'Needs 5 gems' }] } }, picks: { hat: { items: [{ id: 'cap' }, { id: 'crown', locked: (save: any) => save.gems < 5 && 'Needs 5 gems' }] } } }` })
  const card = (id) => s.eval((g, id) => { const c = document.querySelector(`.ui-card[data-id="${id}"]`); return [c.textContent.replace(/\s+/g, ' ').trim(), c.classList.contains('ui-off')] }, id)
  await s.run(0.5); await s.eval((g) => g.ui.shell.begin()); await s.run(0.5); assert.deepEqual(await card('two'), ['2Two NewFind 5 gems', true]); assert.deepEqual(await card('one'), ['1One', false])
  // Play it: a time, a better one, a worse one.
  const play = async (time, win = true) => { await s.eval(async (g) => { g.ui.shell.start(undefined, g.config.menu.levels[0]); await __geco.run(1.2) }); await s.eval((g, [t, w]) => { g[w ? 'win' : 'lose']({ best: { Time: t, Score: 100 * t }, delay: 0 }) }, [time, win]); await wait(s); return s.eval((g) => [g.best('Time'), g.best('Score'), document.querySelectorAll('.ui-stat.ui-fresh').length, document.querySelector('.ui-stat.ui-best').textContent]) }
  assert.deepEqual(await play(24.6), [24.6, 2460, 0, '24.6 sTime']); assert.deepEqual(await play(83.25), [24.6, 8325, 1, '1:23.2TimeBest 24.6 s']); assert.deepEqual((await play(21)).slice(0, 3), [21, 8325, 1]); assert.deepEqual((await play(3, false)).slice(0, 3), [21, 8325, 0])
  await s.eval((g) => { g.save.gems = 6; return g.ui.shell.quit() }); await wait(s, 4); await s.eval((g) => g.ui.shell.begin()); await s.run(0.5)
  assert.match((await card('one'))[0], /One ?21\.0 s · Score 8,325/); assert.deepEqual(await card('two'), ['2Two New6 gems', false]); await s.close()
  // A locked choice can be looked at and is not taken.
  const t = await title({ config: `controls: { jump: true }, save: { gems: 2 }, menu: { options: { paint: { choices: ['Red', { id: 'gold', label: 'Gold', locked: (save: any) => save.gems >= 5 ? false : 'Needs 5 gems' }] } } }` }), pick = () => t.eval(() => document.querySelector('.ui-pick>span').textContent)
  await t.run(0.5); await t.eval((g) => g.ui.shell.settings()); await t.run(0.3); await key(t, 'ArrowRight'); assert.equal(await pick(), 'GoldNeeds 5 gems'); assert.equal(await t.eval((g) => g.option('paint')), 'Red'); await key(t, 'ArrowDown'); assert.equal(await pick(), 'Red')
  await t.eval((g) => { g.ui.shell.saved.gems = 5 }); await key(t, 'ArrowUp', 'ArrowRight'); assert.equal(await t.eval((g) => g.option('paint')), 'gold'); assert.deepEqual(await t.errors(), []); await t.close()
})
test('the first win replaces the times that defeats have left, and a wrong record ends nothing', async () => {
  const d = await play(`g.plane({ size: 9 }); g.state.end = (w: boolean, best: any) => { g[w ? 'win' : 'lose']({ best, delay: 0 }); return [g.best('Time'), g.best('Time left')] }`), end = (won, best) => d.eval((g, [w, b]) => { const r = g.state.end(w, b); g.over = false; return r }, [won, best])
  assert.deepEqual(await end(false, { Time: 5 }), [5, undefined]); assert.deepEqual(await end(false, { Time: 9 }), [9, undefined]); assert.deepEqual(await end(true, { Time: 40, 'Time left': 20 }), [40, 20]); assert.deepEqual(await end(false, { Time: 90 }), [40, 20]); assert.deepEqual(await end(true, { Time: 30, 'Time left': 30 }), [30, 30])
  await d.eval((g) => { try { g.win({ best: { Time: NaN } }) } catch { /* said below */ } }); assert.equal(await d.eval((g) => g.over), false); await d.close()
})
test('big lettering stands below the messages, remarks clear of the thumbs, and touch buttons show whole names', async () => {
  for (const device of ['phone', 'portrait', 'desktop']) {
    const s = await play(BODY, { device, config: `controls: { jump: { label: 'Jump, glide' }, attack: { label: 'Dash through' }, roll: true, use: { icon: 'hand' } }` }); await s.run(0.5)
    await s.eval((g) => { g.hud.timer('t'); g.hud.toast('Checkpoint reached', { kind: 'good' }); g.hud.banner('Wave 3', 'Fliers incoming', 6); g.state.quick = !document.querySelector('.ui-banner'); g.hud.toast('The bridge is out', { kind: 'warn' }); g.say('Radio', 'Did you hear that? Something moved behind the mill, and it was not the wind.', { seconds: 6 }) }); await wait(s, 1)
    const r = await s.eval((g) => { const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }, sub = b('.ui-sub'); return { toasts: b('.ui-toasts'), banner: g.state.quick ? null : b('.ui-banner'), sub, hit: g.inputs.touchRects().filter((x) => sub.l < x.x + x.w && sub.r > x.x && sub.t < x.y + x.h && sub.b > x.y).length, labels: [...document.querySelectorAll('.geco-btn>span')].map((e) => e.textContent), W: innerWidth } })
    if (device !== 'desktop') assert.equal(r.banner, null, 'on a phone it is a strip at once'); else assert.ok(r.banner.t >= r.toasts.b, `${device}: the banner starts at ${r.banner.t}, the messages end at ${r.toasts.b}`); await wait(s, 3); assert.ok(await s.eval(() => !document.querySelector('.ui-banner') && document.querySelector('.ui-toasts>.ui-strip').textContent === 'Wave 3Fliers incoming'), 'a strip after a second'); assert.equal(r.hit, 0, `${device}: words under a thumb`); assert.ok(r.sub.l >= 0 && r.sub.r <= r.W)
    if (device !== 'desktop') { assert.ok(r.labels.includes('Jump,\nglide') && r.labels.includes('Dash\nthrough'), r.labels.join('|')) }
    assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('a level can be started by its number, whatever its name is', async () => {
  const s = await play(`g.state.got = null`, { config: `menu: { levels: [{ id: 'bench', label: 'A' }, { id: 'clock', label: 'B' }] }` }); assert.equal(await s.eval((g) => g.ui.shell.chosen('play', { level: 2 }).level), 'clock'); assert.equal(await s.eval((g) => g.ui.shell.chosen('play', { level: 'bench' }).level), 'bench'); await s.close()
})
