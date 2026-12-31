// What stands on the screen while playing: lessons, goals, signs, messages, reports, staged conversations, shops, and questions before something is lost.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const PEOPLE = `g.plane({ size: 60, mat: 'olive' }); const hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }), wren = g.character('monk', { pos: [1.6, 0.6], rot: 1.2, name: 'Wren', tag: 'npc' }); Object.assign(g.state, { hero, wren }); `
const BOX = `g.plane({ size: 60, mat: 'olive' }); const hero = g.box({ pos: [0, 1, 0], hp: 100, body: 'none' }); g.player.entity = hero; g.camera.follow(hero, 'iso'); `
const fine = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }
const rect = (s, q) => s.eval((_g, q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } }, q)
const apart = (a, b) => a.l >= b.r - 1 || a.r <= b.l + 1 || a.t >= b.b - 1 || a.b <= b.t + 1

test('buttons in running text stand on their line, touch no word and no other line, on every device', async () => {
  for (const device of [undefined, 'phone', 'portrait', 'large']) {
    const s = await play(BOX, { ...(device === 'large' ? { page: { width: 1920, height: 1080 } } : { device }), config: `controls: ['jump', 'dash', 'interact']` }); await s.run(0.2)
    await s.eval((g) => { const t = 'Use [move] to walk, [jump] to jump and [dash] to dash past a blow, then [jump] again for a long leap over the wide gaps'; g.hud.hint(t, { seconds: 60 }); g.hud.toast(t, { seconds: 60 }); g.hud.text('t', { value: t, at: 'left' }); g.hud.html('h', `<p style="width:20em">Press ${g.glyph('jump')} to jump over the wide gap and ${g.glyph('dash')} to go on quickly</p>`, { at: 'right' }) }); await s.run(0.6)
    const bad = await s.eval(() => { const out = []; for (const root of document.querySelectorAll('.ui-hint,.ui-toast,.ui-text,.ui-html')) {
      const words = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode; if (n.parentElement.closest('.geco-glyph')) continue; for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); words.push([m[0], r.getBoundingClientRect()]) } }
      for (const c of root.querySelectorAll('.geco-glyph')) { const g = c.getBoundingClientRect(), mid = (g.top + g.bottom) / 2, line = words.filter(([, w]) => Math.abs((w.top + w.bottom) / 2 - mid) < w.height * 0.5); if (!line.length) continue
        const w = line[0][1]; if (Math.abs((w.top + w.bottom) / 2 - mid) > w.height * 0.17) out.push(`${root.className}: ${c.dataset.g} is ${Math.round(mid - (w.top + w.bottom) / 2)} px off its line`)
        for (const [t, w] of words) { const letters = { top: w.top + w.height * 0.25, bottom: w.bottom - w.height * 0.2 }; if (g.left < w.right - 0.5 && g.right > w.left + 0.5 && g.top < letters.bottom && g.bottom > letters.top) out.push(`${root.className}: ${c.dataset.g} on "${t}"`) } } } return out })
    assert.deepEqual(bad, [], String(device)); await fine(s)
  }
})

test('text breaks at the dots between parts first, and the dot at the end of a line goes', async () => {
  const s = await play(BOX); await s.run(0.2)
  const r = await s.eval((g) => { const e = document.createElement('div'); e.style.cssText = 'width:150px;font-size:16px'; e.innerHTML = g.ui.rich('Not run yet · Star time 0:48 · Jewels 0/3'); g.ui.el.append(e); g.ui.flow(e); const tops = [...e.querySelectorAll('.ui-bit')].map((x) => x.offsetTop), ends = [...e.querySelectorAll('.ui-dot')].map((x) => x.classList.contains('geco-end')); e.style.width = '900px'; g.ui.flow(e); return { tops, ends, wide: [...e.querySelectorAll('.ui-dot.geco-end')].length } })
  assert.equal(new Set(r.tops).size, 3); assert.deepEqual(r.ends, [true, true]); assert.equal(r.wide, 0)
  assert.match(await s.eval((g) => g.ui.rich('Walk with [move], and look about')), /<span class="ui-bit">(?:(?!<\/span>, and).)*,<\/span> and/, 'no line begins with the comma behind a button'); await fine(s)
})

test('a lesson goes when its buttons were used, comes before older ones, and can be awaited', async () => {
  const s = await play(BOX + `const log: string[] = (g.state.log = []); g.state.ok = false
    void (async () => { await g.hud.hint('[jump] to jump'); log.push('jumped'); await g.hud.hint('Wake the bell', { done: () => g.state.ok }); log.push('woken') })()`, { config: `controls: ['jump', 'dash']` })
  const text = () => s.eval(() => document.querySelector('.ui-hint:not(.ui-out)')?.textContent ?? ''), press = (a) => s.eval((g, a) => { g.input.set({ press: [a] }) }, a)
  await s.run(3); assert.match(await text(), /to jump/); await press('dash'); await s.run(0.5); assert.deepEqual(await s.eval((g) => g.state.log), [])
  await press('jump'); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['jumped']); await s.run(1); assert.equal(await text(), 'Wake the bell')
  await s.eval((g) => { g.hud.hint('Low on health', { seconds: 1 }) }); await s.run(0.2); assert.equal(await text(), 'Low on health'); await s.run(2); assert.equal(await text(), 'Wake the bell', 'the older one comes back')
  await s.eval((g) => { g.state.ok = true }); await s.run(1.5); assert.deepEqual(await s.eval((g) => g.state.log), ['jumped', 'woken']); assert.equal(await text(), '')
  // Called on every step, as in a zone: it goes when done, and does not come back until the player has been away.
  await s.eval((g) => { g.state.in = true; g.update(() => { if (g.state.in) g.hud.hint('Dash with [dash]') }) }); await s.run(2); assert.match(await text(), /Dash/); await press('dash'); await s.run(3); assert.equal(await text(), ''); await s.eval((g) => { g.state.in = false }); await s.run(1); await s.eval((g) => { g.state.in = true }); await s.run(0.5); assert.match(await text(), /Dash/)
  assert.equal(await s.eval(() => document.querySelectorAll('.ui-hint').length), 1); await fine(s)
})

test('a goal about things marks what is left, points at the nearest from the edge, counts, and ends with the last', async () => {
  const s = await play(BOX + `for (const x of [-3, 3, 60]) g.box({ pos: [x, 1, 2], tag: 'key', data: { wound: false } }); g.hud.goal('Wind the keys', { of: 'key', done: (k) => k.data.wound })`)
  const see = () => s.eval(() => ({ signs: [...document.querySelectorAll('.ui-mark')].filter((e) => e.style.visibility !== 'hidden').length, edge: document.querySelectorAll('.ui-mark.ui-edge').length, text: document.querySelector('.ui-goal:not(.ui-done) b')?.textContent })), wind = (i) => s.eval((g, i) => { g.all('key')[i].data.wound = true }, i)
  await s.run(0.5); assert.deepEqual(await see(), { signs: 2, edge: 0, text: '0 / 3' }); await wind(0); await wind(1); await s.run(0.5); assert.deepEqual(await see(), { signs: 1, edge: 1, text: '2 / 3' }); await wind(2); await s.run(0.5); assert.deepEqual(await see(), { signs: 0, edge: 0, text: '3 / 3' })
  await s.eval((g) => { g.hud.goal('Take the gems', { of: 'gem' }); g.box({ pos: [2, 1, 0], tag: 'gem' }) }); await s.run(0.5); assert.equal((await see()).signs, 1); await s.eval((g) => { g.hud.goal(null) }); await s.run(0.3); assert.equal((await see()).signs, 0); await fine(s)
})

test('signs: one for one place, readable ink, beside the display and never on it, away while somebody talks', async () => {
  const s = await play(BOX + `g.hud.bar('health', hero); g.hud.goal('A goal that takes some room on the screen'); const e = g.box({ pos: [3, 1, 3], body: 'none' }); g.state.at = (x: number, z: number) => { e.pos.x = x; e.pos.z = z }
    g.hud.marker(e, { icon: 'flag', color: '#fff6dc' }); g.hud.marker(e, { icon: 'star', color: '#1a2a6a' }); g.hud.marker([3, 0, 3], { icon: 'heart' })`)
  await s.run(0.3); const marks = () => s.eval(() => [...document.querySelectorAll('.ui-mark')].map((e) => ({ on: e.style.visibility !== 'hidden', ink: getComputedStyle(e.querySelector('.ui-dot')).color, b: e.querySelector('.ui-dot').getBoundingClientRect() })))
  const m = await marks(); assert.equal(m.filter((x) => x.on).length, 1); assert.equal(m[0].ink, 'rgb(32, 36, 44)'); assert.equal(m[1].ink, 'rgb(255, 255, 255)')
  const panel = await rect(s, '.ui-at-tl'); for (let a = 0; a < 6.3; a += 0.3) { await s.eval((g, a) => { g.state.at(Math.cos(a) * 30, Math.sin(a) * 30) }, a); await s.run(0.1); for (const x of await marks()) if (x.on) assert.ok(apart({ l: x.b.left, t: x.b.top, r: x.b.right, b: x.b.bottom }, panel), `a sign on the display at ${a.toFixed(1)}`) }
  await s.eval((g) => { g.say('Old man', 'Hello there.') }); await s.run(0.5); assert.equal(await s.eval(() => getComputedStyle(document.querySelector('.ui-world')).visibility), 'hidden'); await fine(s)
})

test('html items get a plate unless they bring their own, and messages keep clear of what is really drawn', async () => {
  const s = await play(BOX + `g.hud.html('plain', '<b>0:12</b>'); g.hud.html('own', '<div style="background:#222;padding:4px">1 / 3</div>'); g.hud.html('dial', '<svg width="80" height="80"></svg>'); g.hud.html('off', 'x', { plate: false })
    g.hud.html('tip', '<div style="position:relative;width:0;height:0"><div style="position:absolute;left:-150px;top:0;width:300px;height:50px">Read me</div></div>', { at: 'top' }); g.hud.toast('Jewel 1 of 3', { seconds: 30 })`)
  await s.run(0.6); assert.deepEqual(await s.eval(() => [...document.querySelectorAll('.ui-at-tl .ui-html')].map((e) => e.classList.contains('ui-plate'))), [true, false, false, false])
  assert.ok(apart(await rect(s, '.ui-toast'), await rect(s, '.ui-at-t .ui-html div div'))); const told = await s.errors(true); assert.equal(told.length, 1); assert.match(told[0], /'tip'\) has no size[^]*g\.hud\.hint/); await s.close()
})

test('a banner with hold stops the game until it has gone; without it the game goes on', async () => {
  const s = await play(BOX + `g.state.go = async (hold: boolean) => { g.state.back = 0; await g.hud.banner('Marmalade', 'She is awake', { hold, seconds: 2 }); g.state.back = g.time }`); await s.run(0.3)
  await s.eval((g) => { void g.state.go(true) }); const t = await s.eval((g) => [g.paused, g.time]); assert.equal(t[0], true); for (let i = 0; i < 6; i++) await s.run(0.4); const r = await s.eval((g) => [g.paused, g.state.back]); assert.equal(r[0], false); assert.ok(r[1] > 0 && r[1] - t[1] < 2, String(r))
  await s.eval((g) => { void g.state.go(false) }); await s.run(1.6); assert.equal(await s.eval((g) => g.paused), false); assert.ok(await rect(s, '.ui-strip')); await s.run(1); assert.ok(await s.eval((g) => g.state.back > 0)); await fine(s)
})

test('the same words and the same effect at the same place do not pile up, and it is said once', async () => {
  const s = await play(BOX + `g.state.live = () => [...document.querySelectorAll('.ui-pop')].filter((e: any) => e.style.display !== 'none').length`); await s.run(0.2)
  await s.eval((g) => { g.state.spam = g.update(() => { g.hud.popup(g.player.entity, 'Golden!'); g.fx('levelup', g.player.entity) }) }); await s.run(1)
  const r = await s.eval((g) => ({ pops: g.state.live(), fx: g.fx.system.live.filter((e) => e.name === 'levelup').length })); assert.equal(r.pops, 1); assert.ok(r.fx <= 3, `${r.fx} effects`)
  const told = await s.errors(true); assert.equal(told.length, 2, told.join('\n')); assert.match(told.join('\n'), /popup\('Golden!'\)[^]*Call it on the change/); assert.match(told.join('\n'), /g\.fx\('levelup'\)[^]*Call it on the change/)
  await s.eval((g) => { g.state.spam() }); await s.run(3); await s.eval((g) => { for (let i = 0; i < 3; i++) g.hud.popup(g.player.entity, '-8'); g.hud.popup([5, 1, 0], '-8'); for (let i = 0; i < 3; i++) g.fx('sparks', [i * 2, 1, 0]) }); await s.run(0.1); const q = await s.eval((g) => [g.state.live(), g.fx.system.live.filter((e) => e.name === 'sparks').length]); assert.deepEqual(q, [4, 3], 'blows and other places stay'); await s.close()
})

test('a report counts row by row over the scene, waits for a press, and hurries when asked', async () => {
  const s = await play(BOX + `g.state.done = 0; g.state.go = async () => { await g.report({ title: 'Spring 3', rows: [{ icon: 'coin', label: 'Sold', value: 1240, kind: 'good' }, { label: 'Best', value: '1:23.4' }, { label: 'Thirsty', value: 1, kind: 'bad' }, { label: 'Harvest', value: '7 / 20' }], next: 'Good morning' }); g.state.done++ }`); await s.run(0.2)
  const rows = () => s.eval(() => [...document.querySelectorAll('.ui-line')].map((e) => e.classList.contains('ui-wait') ? '' : e.lastElementChild.textContent))
  await s.eval((g) => { g.tool.hold = false; void g.state.go() }); const frame = (dt) => s.eval((g, dt) => { g.ui.frame(dt) }, dt); await frame(0.4); await frame(0.1); let r = await rows(); assert.equal(await s.eval((g) => g.paused), true); assert.ok(r[0] !== '' && r[0] !== '1,240', r[0]); assert.deepEqual(r.slice(1), ['', '', ''])
  await s.eval((g) => { g.ui.nav.press('ok', { hand: 'keyboard', id: 'keys' }) }); assert.deepEqual(await rows(), ['1,240', '1:23.4', '1', '7 / 20']); await s.eval((g) => { g.ui.nav.press('ok', { hand: 'keyboard', id: 'keys' }); g.tool.hold = true }); await s.run(0.2); assert.deepEqual(await s.eval((g) => [g.state.done, g.paused]), [1, false]); await fine(s)
})

test('own title buttons: a shop over the title, the real save, and what the buttons say follows it', async () => {
  const s = await play(BOX, { config: `save: { gems: 25, coat: '' }, menu: { items: [{ id: 'coats', label: 'Paint box', icon: 'gem', note: (s) => s.gems + ' gems', run: (g) => g.shop({ keep: 'coat', title: 'Paint box', money: 'gems', items: [{ id: 'red', icon: 'heart' }, { id: 'gold', icon: 'star', cost: 20 }, { id: 'sky', icon: 'sun', cost: 20 }, { id: 'king', icon: 'crown', locked: (s) => s.wins ? false : 'Win once' }] }) }] }`, tool: { scene: 'title' } }); await s.run(0.5)
  const click = (t) => s.eval((_g, t) => { [...document.querySelectorAll('.ui-screen:not(.ui-out) [data-f]')].find((e) => e.textContent.includes(t)).click() }, t), cards = () => s.eval(() => [...document.querySelectorAll('.ui-card')].map((e) => `${e.querySelector('.ui-say').textContent}${e.classList.contains('ui-off') ? ' off' : ''}`))
  await click('Paint box'); await s.run(0.5); assert.deepEqual(await cards(), ['Red In use', 'Gold20', 'Sky20', 'KingWin once off']); await click('Gold'); await s.run(0.3); assert.deepEqual(await cards(), ['Red', 'Gold In use', 'Sky20 off', 'KingWin once off']); await click('Red'); await click('Sky'); await s.run(0.2); assert.deepEqual(await cards(), ['Red In use', 'Gold Yours', 'Sky20 off', 'KingWin once off'])
  await click('Back'); await s.run(0.5); assert.deepEqual(await s.eval((g) => ({ demo: g.demo, paused: g.paused, note: document.querySelector('[data-id=coats] small').textContent, saved: g.ui.shell.saved.coat, gems: g.ui.shell.saved.gems, copy: g.save !== g.ui.shell.saved })), { demo: true, paused: false, note: '5 gems', saved: 'red', gems: 5, copy: true })
  await s.eval((g) => { g.ui.shell.start() }); await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.sceneName, g.save.coat, g.save.gems]), ['play', 'red', 5]); await fine(s)
})

test('a round that has gone on for a while is not thrown away without a question', async () => {
  const s = await play(BOX + `g.state.mine = 1`, { config: `menu: { words: { sure: 'The last {n} minutes on the farm are lost.', lose: 'The farm is gone' } }` }), click = (t) => s.eval((_g, t) => { [...document.querySelectorAll('.ui-screen:not(.ui-out):not(.ui-under) [data-f]')].filter((e) => e.textContent.includes(t)).at(-1).click() }, t)
  await s.run(5); await s.eval((g) => g.pause()); await s.run(0.3); await click('Restart'); await s.run(1.5); assert.ok(await s.eval((g) => g.time < 2), 'a young round starts again at once')
  await s.run(125); await s.eval((g) => { g.save.day = 3; g.state.mine = 2; g.pause() }); await s.run(0.3); await click('Restart'); await s.run(0.3); assert.match(await s.eval(() => document.querySelector('.ui-sure').textContent), /The last 2 minutes on the farm are lost\. What has been saved stays\./)
  await click('Keep playing'); await s.run(1); assert.deepEqual(await s.eval((g) => [g.paused, g.state.mine]), [false, 2]); await s.eval((g) => g.pause()); await s.run(0.3); await click('Quit'); await s.run(0.3); await click('Quit'); await s.run(1.5); assert.equal(await s.eval((g) => g.sceneName), 'title')
  await s.eval((g) => g.go('play')); await s.run(1); await s.eval((g) => { g.lose() }); await s.run(3); assert.match(await s.eval(() => document.querySelector('.ui-end').textContent), /The ?farm ?is ?gone/); await fine(s) // lose is the headline, as anybody would think
})

test('level cards show facts, and the records of g.win take their place', async () => {
  const s = await play(BOX, { config: `save: { jewels: 1 }, menu: { levels: [{ id: 'a', label: 'One', facts: { Best: '–', Star: '0:48', Jewels: (s) => s.jewels + ' / 3' } }, { id: 'b', label: 'Two', facts: { Star: 48 } }] }`, tool: { scene: 'title' } }); await s.run(0.4)
  const facts = () => s.eval(() => [...document.querySelectorAll('.ui-screen:not(.ui-out) .ui-card')].map((e) => [...e.querySelectorAll('.ui-facts>div')].map((d) => [...d.children].map((x) => x.textContent).join(' ')).join(', ')))
  await s.eval((g) => { g.save.$best = { a: { Time: 21.5 }, b: { Time: 60, Score: 1200 } }; g.ui.shell.begin() }); await s.run(0.3); assert.deepEqual(await facts(), ['Best 0:21.5, Star 0:48, Jewels 1 / 3', 'Time 1:00.0, Score 1,200, Star 48']); await fine(s)
})

test('a conversation is staged: the camera comes near, both are seen, they turn to each other, and all goes back', async () => {
  for (const [mode, device] of [['iso'], ['third'], ['top'], ['iso', 'portrait']]) {
    const s = await play(PEOPLE + `g.camera.follow(hero, '${mode}')`, { device }); await s.run(1)
    const look = () => s.eval((g) => { const c = g.camera.three, { hero, wren } = g.state, on = (e) => { const p = e.pos.clone(); p.y += e.height * 0.85; return g.render.toScreen(p) }, a = on(hero), b = on(wren); return { d: c.position.distanceTo(wren.pos), a: [a.x / innerWidth, a.y / innerHeight], b: [b.x / innerWidth, b.y / innerHeight], yaw: wren.yaw, own: hero.yaw, faces: Math.abs(Math.atan2(Math.sin(wren.yaw - Math.atan2(hero.pos.x - wren.pos.x, hero.pos.z - wren.pos.z)), Math.cos(wren.yaw - Math.atan2(hero.pos.x - wren.pos.x, hero.pos.z - wren.pos.z)))) } })
    const before = await look(); await s.eval((g) => { g.say(g.state.wren, 'Good morning. The dew settles on flowers.') }); await s.run(1.6); const during = await look(); assert.ok(during.d < before.d * 0.85, `${mode}: ${before.d} → ${during.d}`)
    for (const [x, y] of [during.a, during.b]) assert.ok(x > 0.05 && x < 0.95 && y > 0.03 && y < 0.6, `${mode}: a face at ${x.toFixed(2)}, ${y.toFixed(2)}`); assert.ok(Math.abs(during.a[0] - during.b[0]) > (device ? 0.1 : 0.05), `${mode}: one hides the other`); assert.ok(during.faces < 0.25, `turned away by ${during.faces}`)
    await s.eval((g) => { g.ui.talk.skip() }); await s.run(3); const after = await look(); assert.ok(Math.abs(after.d - before.d) < 0.3, `${mode}: back at ${after.d} instead of ${before.d}`); assert.ok(Math.abs(after.yaw - before.yaw) < 0.1 && Math.abs(after.own - before.own) < 0.1, 'both stand as before'); await fine(s)
  }
})

test('no staging with camera: false, while something attacks, or for remarks in passing', async () => {
  const s = await play(PEOPLE + `g.camera.follow(hero, 'iso'); g.state.orc = () => { hero.hp = 1e5; g.character('orc', { pos: [4, 4], hp: 500, tag: 'enemy', brain: { kind: 'melee', damage: 1 } }) }`); await s.run(1); const far = () => s.eval((g) => g.camera.three.position.distanceTo(g.state.hero.pos)), was = await far()
  const say = async (o) => { await s.eval((g, o) => { g.say(g.state.wren, 'Hello.', o) }, o); await s.run(1.5); const d = await far(); await s.eval((g) => { g.ui.talk.skip() }); await s.run(3); return Math.abs(d - was) }
  assert.ok(await say({ camera: false }) < 0.3); assert.ok(await say({ seconds: 1 }) < 0.3); assert.ok(await say({}) > 5)
  await s.eval((g) => { g.state.orc() }); await s.run(3); assert.ok(await say({}) < 2.5); await s.close()
})

test('moving is drawn as it is used: A D or the arrows, four keys in a row, a two-way pad', async () => {
  const seen = (s) => s.eval((g) => { const e = document.createElement('div'); e.innerHTML = g.glyph('move'); return [...e.querySelectorAll('.geco-key')].map((k) => k.textContent).join(' ') })
  const s = await play(PEOPLE + `g.camera.follow(hero, 'side')`); await s.run(0.3); assert.equal(await seen(s), 'A D'); await s.page.keyboard.press('ArrowRight'); await s.run(0.1); assert.equal(await seen(s), '← →'); await s.eval((g) => { g.camera.follow(g.state.hero, 'third') }); assert.equal(await seen(s), '↑ ← ↓ →'); await s.page.keyboard.press('KeyD'); await s.run(0.1); assert.equal(await seen(s), 'W A S D'); await fine(s)
  const t = await play(BOX, { config: `controls: { move: 'sideways', jump: true }`, device: 'phone' }); await t.run(0.3); assert.equal(await t.eval(() => document.querySelector('.geco-stick').classList.contains('ui-two')), true); assert.ok(await t.eval((g) => { const r = g.inputs.touchRects()[0]; return r.w > r.h * 1.3 && r.x > 0 })); await fine(t)
})

test('in a divided display each of two people has touch buttons over their own half', async () => {
  for (const device of ['phone', 'portrait']) {
    const s = await play(`g.plane({ size: 40, mat: 'olive' }); for (const p of g.players) { p.entity = g.box({ pos: [p.index * 3, 1, 0], body: 'none' }); p.camera.follow(p.entity, 'third') }`, { device, config: `controls: ['jump', 'fire', 'interact'], players: { min: 2, max: 2, split: true }` }); await s.run(0.5)
    const r = await s.eval((g) => { const D = g.inputs.devices; let n = 0, out = 0; for (const [i, T] of [D.touch, D.touch2].entries()) { const [x, y, w, h] = g.render.rects()[D.touchers[i].view], top = g.render.height - y - h; for (const r of T.rects()) { n++; if (r.x < x - 1 || r.x + r.w > x + w + 1 || r.y < top - 1 || r.y + r.h > top + h + 1) out++ } } return { n, out } }); assert.ok(r.n >= 8); assert.equal(r.out, 0, device); await fine(s)
  }
})

test('lobby texts can be read in every theme', async () => {
  const s = await play(BOX, { config: `players: { max: 4 }, assets: ['font:*']`, tool: { scene: 'title' } }); await s.run(0.3)
  const bad = await s.eval((g, themes) => { const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }, hex = (h) => `${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)}`, out = []
    for (const t of themes) { g.ui.theme(t); g.ui.shell.play(); for (const e of document.querySelectorAll('.ui-screen:not(.ui-out) .ui-seat:not(.ui-empty)>b')) { const a = lum(getComputedStyle(e).color) + 0.05, b = lum(hex(g.ui.plain)) + 0.05, k = a > b ? a / b : b / a; if (k < 3) out.push(`${t}: ${e.textContent} ${k.toFixed(1)}`) } g.ui.nav.top.press('back', g.ui.nav.from) } return out }, ['clean', 'storybook', 'cinematic', 'comic', 'candy', 'craft', 'neon', 'horror', 'noir', 'western', 'scifi', 'soft', 'pixel', 'tech'])
  assert.deepEqual(bad, []); await s.close()
})

test('messages and big lettering find a place beside a display that takes the middle, and cards that are too many shrink', async () => {
  const s = await play(BOX + `g.hud.html('radio', '<div style="background:#000;width:430px;height:60px">Radio</div>'); g.hud.toast('A hauler is hit, stay close to her', { seconds: 30 }); g.hud.toast('Stay close', { seconds: 30 })`, { device: 'phone', config: `controls: ['jump', 'fire', 'dash', 'interact', 'roll', 'reload']` }); await s.run(0.6)
  const radio = await rect(s, '.ui-html'); for (const q of ['.ui-toast', '.ui-toast+.ui-toast']) assert.ok(apart(await rect(s, q), radio), q); assert.ok((await rect(s, '.ui-toast')).r <= 844); await fine(s)
  const t = await play(BOX, { page: { width: 1920, height: 1080 } }); await t.run(0.2); await t.eval((g) => { g.menu({ title: 'Coats', text: 'Pick one', items: ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, text: 'A coat', cost: i })), money: 9 }) }); await t.run(0.6); assert.deepEqual(await t.eval(() => { const b = document.querySelector('.ui-cards'), r = b.getBoundingClientRect(); return [b.classList.contains('ui-over'), b.scrollHeight <= b.clientHeight + 4, r.width > innerWidth * 0.75] }), [false, true, true]); await fine(t)
})

test('buttons and icons in a conversation can be seen on every device, also those that are only a drawing', async () => {
  for (const device of [undefined, 'phone']) {
    const s = await play(BOX, { device, config: `controls: ['jump']` }); await s.run(0.3); await s.eval((g) => { g.say('Old man', 'Press [jump] and pay a :coin: now') }); await s.run(0.1); const seen = () => s.eval(() => [...document.querySelectorAll('.ui-words .geco-glyph,.ui-words .ui-ic')].map((e) => +getComputedStyle(e).opacity))
    assert.deepEqual(await seen(), [0, 0], 'they come in their turn'); await s.run(3); assert.deepEqual(await seen(), [1, 1], String(device)); await fine(s)
  }
})

test('banners, menus and results that stop the game at once may end in any order', async () => {
  const s = await play(BOX), wait = async (n) => { for (let i = 0; i < n; i++) await s.run(0.5) }, state = () => s.eval((g) => [g.paused, +g.time.toFixed(1)]); await s.run(0.3)
  await s.eval((g) => { g.hud.banner('Boss', '', { hold: true }); g.menu({ title: 'Shop', items: ['a', 'b'] }) }); await wait(10); assert.deepEqual(await state(), [true, 0.3], 'the menu is still open'); await s.eval(() => document.querySelector('.ui-pickscreen [data-f]').click()); await wait(2); assert.equal((await state())[0], false, 'and then it goes on')
  await s.eval((g) => { g.report({ title: 'Day 1', rows: [] }); g.hud.banner('Boss', '', { hold: true }); g.restart() }); await wait(3); assert.deepEqual(await s.eval((g) => [g.paused, g.time > 0.5, document.querySelectorAll('.ui-screen,.ui-banner').length]), [false, true, 0], 'a restart takes everything along'); await fine(s)
})

test('whoever waits for a lesson goes on when another takes its place, and a button that does not exist is named', async () => {
  const s = await play(BOX, { config: `controls: ['jump']` }); await s.run(0.2); await s.eval((g) => { const log = g.state.log = []; g.hud.hint('Collect coins').then(() => log.push('coins')); g.hud.hint('Then [jump]').then(() => log.push('jump')) }); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['coins'])
  await s.eval((g) => { g.hud.hint(null) }); await s.run(0.1); assert.deepEqual(await s.eval((g) => g.state.log), ['coins', 'jump']); assert.deepEqual(await s.errors(true), []); await s.eval((g) => { g.hud.hint('Use [jupm]') }); assert.match((await s.errors(true)).join(), /no button called "jupm"[^]*"jump"/); await s.close()
})

test('a goal may change what it is about, be written anew on every step, and says when nothing has its tag', async () => {
  const s = await play(BOX + `for (const x of [-3, 3]) g.box({ pos: [x, 1, 2], tag: 'key' }); g.state.seen = new Set(); g.frame(() => { for (const e of document.querySelectorAll('.ui-mark')) g.state.seen.add(e) })`), see = () => s.eval((g) => [document.querySelector('.ui-goal:not(.ui-done) b').textContent, document.querySelectorAll('.ui-mark').length, g.state.seen.size])
  await s.eval((g) => { g.hud.goal('Go') }); await s.run(0.3); await s.eval((g) => { g.hud.goal('Go', { of: 'key' }) }); await s.run(0.3); assert.deepEqual(await see(), ['0 / 2', 2, 2]); await s.eval((g) => { g.hud.goal('Go', () => 'soon') }); await s.run(0.3); assert.deepEqual(await see(), ['soon', 0, 2])
  await s.eval((g) => { g.state.seen.clear(); g.state.stop = g.update(() => { g.hud.goal('Go', { of: [[4, 4], [-4, 4]] }) }) }); await s.run(2); assert.deepEqual(await see(), ['0 / 2', 2, 2], 'the same two signs all the time'); await s.eval((g) => { g.state.stop(); g.hud.goal('There', { of: [[4, 4]] }) }); await s.run(0.5); assert.equal((await see())[0], '', 'one thing is not counted')
  assert.deepEqual(await s.errors(true), []); await s.eval((g) => { g.hud.goal('Keys', { of: 'kye' }) }); await s.run(7); assert.match((await s.errors(true)).join(), /"kye"[^]*Did you mean "key"/); await s.close()
})

test('title buttons may report, talk and wait, and one that fails leaves the title as it was', async () => {
  const s = await play(BOX, { config: `menu: { items: [{ id: 'r', label: 'Diary', run: async (g) => { await g.report({ title: 'Diary', rows: [{ label: 'Days', value: 3 }] }); await g.wait(0.5); g.save.read = 1 } }, { id: 'e', label: 'Broken', run: () => { throw new Error('boom') } }] }`, tool: { scene: 'title' } }); await s.run(0.5)
  const click = (id) => s.eval((_g, id) => { document.querySelector(`[data-id=${id}]`).click() }, id), now = () => s.eval((g) => [g.ui.shell.acting, g.paused, g.ui.shell.saved.read ?? 0]); await click('r'); for (let i = 0; i < 6; i++) await s.run(0.5); assert.ok(await rect(s, '.ui-report')); await s.eval((g) => { g.ui.nav.press('ok', { hand: 'keyboard', id: 'keys' }) }); await s.run(1); await s.run(1); await s.run(1); assert.deepEqual(await now(), [false, false, 1])
  assert.deepEqual(await s.errors(true), []); await click('e'); await s.run(0.3); assert.deepEqual(await now(), [false, false, 1]); assert.match((await s.errors()).join(), /menu\.items 'e'[^]*boom/); await s.eval((g) => { g.ui.shell.start() }); await s.run(2); assert.equal(await s.eval((g) => g.time > 0.3), true); await s.close()
})

test('wrong rows, a misspelt purse, and words of your own for a short round', async () => {
  const s = await play(BOX, { config: `save: { gems: 5 }, menu: { words: { sure: 'Der Tag ist verloren.' } }` }); await s.run(0.2); assert.match(await s.eval((g) => g.report({ title: 'x', rows: [['Carrots', 12]] }).catch((e) => e.message)), /rows\[0\] is \["Carrots",12\], not a row[^]*label:/)
  await s.eval((g) => { g.shop({ keep: 'hat', money: 'gmes', items: [{ id: 'a' }, { id: 'b', cost: 3 }] }) }); await s.run(0.3); assert.match((await s.errors(true)).join(), /g\.save\.gmes[^]*"gems"/); await s.eval(() => document.querySelector('.ui-backbtn').click()); await s.run(45); await s.eval((g) => g.pause()); await s.run(0.3)
  await s.eval(() => [...document.querySelectorAll('.ui-pausescreen [data-f]')].find((e) => e.textContent.includes('Restart')).click()); await s.run(0.3); assert.match(await s.eval(() => document.querySelector('.ui-sure').textContent), /Der Tag ist verloren/); await s.close()
})

test('big lettering stands there at once while somebody plays, and no sign shines through it', async () => {
  const s = await play(BOX + `for (let x = -9; x <= 9; x += 3) for (let z = 2; z < 24; z += 4) g.hud.marker([x, 2, z], { icon: 'star' })`, { config: `theme: 'horror'` }); await s.run(0.4); await s.eval((g) => { g.hud.calm = false }); await s.eval((g) => { g.hud.banner('The long night') }); await s.run(0.5)
  const b = await rect(s, '.ui-banner .ui-tl'), marks = await s.eval(() => [...document.querySelectorAll('.ui-mark')].filter((e) => !e.matches('.ui-lost') && e.style.visibility !== 'hidden').map((e) => { const r = e.querySelector('.ui-dot').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }))
  assert.equal(await s.eval(() => document.querySelector('.ui-banner .ui-tl').classList.contains('ui-in')), false); assert.ok(await s.eval(() => document.querySelectorAll('.ui-mark.ui-lost').length) > 0); for (const m of marks) assert.ok(apart(m, b)); await s.run(1.5); assert.equal(await s.eval(() => document.querySelectorAll('.ui-mark.ui-lost').length), 0); await fine(s)
})

test('a remark in passing ends by itself and leaves the conversation alone', async () => {
  const s = await play(`g.plane({ size: 40, mat: 'olive' }); g.state.said = []; void (async () => { await g.say('Old man', 'The tide comes twice a day.'); g.state.said.push('one'); await g.say('Old man', 'It does not wait.'); g.state.said.push('two') })(); g.after(0.5, () => { void g.say('Radio', 'Storm from the west.', { seconds: 1 }).then(() => g.state.said.push('radio')) })`, { config: `controls: ['jump']` }); await s.run(2.5)
  assert.deepEqual(await s.eval((g) => [g.state.said, document.querySelector('.ui-box .ui-words').textContent]), [['radio'], 'The tide comes twice a day.']); await s.page.keyboard.press('Enter'); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.state.said, document.querySelector('.ui-box .ui-words').textContent]), [['radio', 'one'], 'It does not wait.']); await fine(s)
})

test('in a divided display what one player reads leaves the other their signs, and shared things stay clear of both', async () => {
  const s = await play(`g.plane({ size: 40, mat: 'olive' }); for (const p of g.players) { p.entity = g.box({ pos: [p.index * 3, 1, 0], body: 'none' }); p.camera.follow(p.entity, 'third') } g.hud.timer('t'); g.hud.goal('Go', { of: [[2, 5], [-2, 5]] })`, { config: `controls: ['jump'], players: { min: 2, max: 2, split: true }` }); await s.run(0.5)
  await s.eval((g) => { g.players[0].hud.toast('Key found', { seconds: 30 }); g.hud.toast('Night falls over the whole valley', { seconds: 30 }) }); await s.run(0.5); const [a, b] = await s.eval(() => [...document.querySelectorAll('.ui-toast')].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })); assert.ok(apart(a, b))
  await s.eval((g) => { g.say('Old man', 'Hello', { player: g.players[1] }) }); await s.run(0.5); assert.deepEqual(await s.eval((g) => g.players.map((p) => getComputedStyle(p.hud.el.querySelector('.ui-world')).visibility)), ['visible', 'hidden']); await s.eval((g) => { g.ui.talk.skip(); g.report({ title: 'Round 1', player: g.players[0], rows: [{ label: 'Coins', value: 3 }] }) }); await s.run(0.6)
  assert.deepEqual(await s.eval((g) => g.players.map((p) => p.hud.el.classList.contains('ui-away'))), [true, false]); await fine(s)
})

test('a bar waits for its value, a count may be endless, a clock falls silent at the end, and the crosshair has the size of the window', async () => {
  const s = await play(`${BOX}; const S = g.state; g.hud.bar('fuel', { value: () => S.fuel, keep: true }); g.hud.count('ammo', { value: () => S.ammo ?? Infinity }); g.hud.timer('left', { from: 6 }); g.hud.crosshair('cross')`), shown = () => s.eval(() => [document.querySelector('.ui-bar .ui-fill').style.transform, document.querySelector('.ui-count').textContent]), ticks = () => s.eval((g) => g.audio.log.filter((h) => h.name === 'tick').length), arm = () => s.eval((g) => Math.round(document.querySelector('.ui-aim i').getBoundingClientRect().width / g.ui.u))
  await s.run(0.3); assert.deepEqual(await shown(), ['translateX(-100%)', '∞']); await s.eval((g) => { g.state.fuel = 0.7; g.state.ammo = 5 }); await s.run(1.5); assert.deepEqual(await shown(), ['translateX(-30%)', '5'])
  const wide = await arm(); await s.page.setViewportSize({ width: 2400, height: 1400 }); await s.page.waitForFunction(() => __geco.g.render.width === 2400); await s.run(0.1); assert.equal(await arm(), wide)
  const n = await ticks(); assert.ok(n > 1); await s.eval((g) => g.win()); await s.run(3); assert.equal(await ticks(), n); await fine(s)
})

test('in a divided picture everybody has a crosshair in their own part, and what one reads goes along when the window is turned', async () => {
  const s = await play(`g.plane({ size: 60 }); for (const p of g.players) { const h: any = p.entity = g.add(new THREE.Object3D(), { pos: [p.index * 4, 0, 0] }); p.camera.follow(h, 'third') } g.hud.crosshair('dot'); void g.menu({ title: 'Shop', items: ['One', 'Two'], player: g.players[1] })`, { config: `controls: ['fire', 'jump'], players: { min: 2, max: 2, split: true }` })
  const where = () => s.eval((g) => { const parts = g.render.rects().map(([x, y, w, h]) => [x, g.render.height - y - h, w, h]), box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }, of = ([x, y]) => parts.findIndex((p) => Math.hypot(p[0] + p[2] / 2 - x, p[1] + p[3] / 2 - y) < 3); return [[...document.querySelectorAll('.ui-aim')].map((e) => of(box(e))), parts.findIndex((p) => String(p) === String(box(document.querySelector('.ui-part'))))] })
  await s.run(0.3); assert.deepEqual(await where(), [[0, 1], 1]); await s.page.setViewportSize({ width: 700, height: 1000 }); await s.page.waitForFunction(() => __geco.g.render.height === 1000); await s.run(0.1); assert.deepEqual(await where(), [[0, 1], 1], 'one above the other'); await fine(s)
})

test('the world waits for a menu of the game\'s own also after a pause over it, and the end comes where time stands still', async () => {
  const s = await play(`${BOX}; const el = document.createElement('div'); el.innerHTML = '<button>One</button>'; g.ui.el.append(el); g.state.open = () => { g.paused = true; g.state.shut = g.ui.nav.over(el) }`, { config: `controls: ['jump']` }), world = () => s.eval((g) => [!!g.ui.shell.pausing, g.paused]), press = async () => { await s.page.keyboard.press('KeyP'); await s.run(0.1) }
  await s.run(0.2); await s.eval((g) => g.state.open()); await press(); assert.deepEqual(await world(), [true, true]); await press(); assert.deepEqual(await world(), [false, true]); await s.eval((g) => { g.state.shut(); g.paused = false }); await press(); await press(); assert.deepEqual(await world(), [false, false])
  for (const how of ['speed', 'paused']) {
    assert.deepEqual(await s.eval((g, how) => { if (how === 'speed') g.speed = 0; else g.paused = true; g.lose(); const seen = () => !!document.querySelector('.ui-end'), at = [seen()]; for (let i = 0; i < 7; i++) g._frame(0.5, 1); return [...at, seen()] }, how), [false, true], how)
    await s.page.keyboard.press('Enter'); await s.run(1); assert.deepEqual(await s.eval((g) => [g.over, g.paused, g.speed]), [false, false, 1], 'and its buttons work')
  }
  await fine(s)
})

test('the game waits while a phone is held the wrong way round', async () => {
  const start = (device) => play(`g.plane({ size: 60 }); g.player.entity = g.box({ pos: [0, 1, 0], body: 'none' })`, { device, live: true, config: `controls: ['jump'], orientation: 'landscape'` }), look = (s) => s.eval((g) => [!!document.querySelector('.ui-turn'), g.paused]), s = await start('phone'), now = () => look(s), { width, height } = s.page.viewportSize(), turned = (on, of = s) => of.page.waitForFunction((on) => !!document.querySelector('.ui-turn') === on, on)
  assert.deepEqual(await now(), [false, false]); await s.page.setViewportSize({ width: height, height: width }); await turned(true); assert.deepEqual(await now(), [true, true]); await s.eval((g) => g.restart(0)); await s.page.waitForFunction(() => __geco.g.sceneName && !__geco.g._leaving && __geco.g.time < 0.5); await s.page.waitForTimeout(500); assert.deepEqual(await now(), [true, true], 'and also when another round has begun meanwhile')
  await s.page.setViewportSize({ width, height }); await turned(false); assert.deepEqual(await now(), [false, false]); await fine(s)
  const t = await start('portrait'); assert.deepEqual(await look(t), [true, true]); await t.page.setViewportSize({ width, height }); await turned(false, t); assert.deepEqual(await look(t), [false, false], 'opened that way it goes on as well'); await fine(t)
})

test('every word of a long speech stands on the screen, and in the part of whoever hears it', async () => {
  for (const [device, n] of [[undefined, 1], ['phone', 1], ['portrait', 1], [undefined, 2]]) {
    const s = await play(`${PEOPLE}; g.players.forEach((p, i) => { if (i) p.entity = g.box({ pos: [i * 3, 1, 0], body: 'none' }) })`, { device, config: `controls: ['jump']${n > 1 ? ', players: { min: 2, max: 2, split: true }' : ''}` }); await s.run(0.3)
    const say = (long) => s.eval(async (g, [long, n]) => { const text = 'You have come a long way, and the road behind you was no easy one. '; void g.say(g.state.wren, text.repeat(long), n > 1 ? { player: g.players[1] } : {}); await __geco.run(0.1); __geco.draw(0.5); const b = document.querySelector('.ui-box').getBoundingClientRect(), [x, y, w, h] = g.render.rects()[n - 1], out = { over: Math.round(Math.max(innerHeight - y - h - b.top, x - b.left, b.right - x - w)), px: parseFloat(getComputedStyle(document.querySelector('.ui-box .ui-words')).fontSize) }; while (g.ui.talk.busy) g.ui.talk.skip(); await __geco.run(0.1); return out }, [long, n])
    const short = await say(1), long = await say(20), what = `${device ?? n}: ${JSON.stringify([short, long])}`; assert.ok(short.over < 0 && long.over < 0, what); assert.ok(long.px >= 10 && long.px <= short.px, what); assert.equal((await say(1)).px, short.px, what)
    const asks = await s.eval(async (g, n) => { void g.ask('You have come a long way, and the road behind you was no easy one. '.repeat(9), ['Yes, by all means', 'No, never in my life', 'Tell me more about it'], n > 1 ? { player: g.players[1] } : {}); await __geco.run(0.1); __geco.draw(0.5); const b = document.querySelector('.ui-box').getBoundingClientRect(), [, y, , h] = g.render.rects()[n - 1]; return innerHeight - y - h - b.top }, n); assert.ok(asks < 0, `${what} ${asks}`); await fine(s)
  }
})
