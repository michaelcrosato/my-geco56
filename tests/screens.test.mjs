// Screens over screens, seats, faces, messages: what stands on the screen and what lies on top.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const BOX = `g.plane({ size: 40, mat: 'olive' }); const e = g.box({ pos: [0, 1], tag: 'hero' }); g.player.entity = e; e.hp = e.maxHp = 100`
const KINDS = `const KINDS = ['panda', 'pig', 'penguin', 'frog', 'fox'].map((id, i) => ({ id, label: ['Bao', 'Truffle', 'Pip', 'Moss', 'Ember'][i], text: 'One line.', model: id, stats: { Speed: i / 5 } }))`
/** What lies on top in the middle of an element, and whether that element is it. */
const onTop = (q) => { const e = [...document.querySelectorAll(q)].filter((x) => !x.closest('.ui-out')).pop(); if (!e) return `no ${q}`; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(t) ? true : `${t?.className} over ${q}` }

test('the pause menu and all that is opened from it lie over whatever the game shows, and give it back', async () => {
  const s = await play(BOX); await s.run(0.3)
  const SHOWS = {
    report: `void g.report({ title: 'Day 3', rows: [{ label: 'Sold', value: 3 }] })`, scores: `void g.report({ title: 'Round 2', scores: [{ name: 'A', score: 3 }, { name: 'B', score: 1 }] })`, banner: `void g.hud.banner('Gorm', 'He wakes', { hold: true })`, strip: `void g.hud.banner('Wave 3')`,
    say: `void g.say('Tam', 'Hello there, friend.')`, ask: `void g.ask('Sure?', ['Yes', 'No'])`, menu: `void g.menu({ title: 'Shop', items: [{ id: 'a', icon: 'coin' }, { id: 'b', icon: 'star' }] })`, live: `void g.menu({ title: 'Shop', live: true, items: ['a', 'b'] })`, panel: `void g.ui.panel('<p>Own</p>', { title: 'Own' })`,
    standings: `g.hud.standings('Round 1', [{ name: 'A', score: 3 }, { name: 'B', score: 1 }], { seconds: 0 })`, own: `g.ui.el.insertAdjacentHTML('beforeend', '<div class="mine" style="position:absolute;inset:0;z-index:99;background:red;pointer-events:auto">Score</div>')`, root: `g.root.insertAdjacentHTML('beforeend', '<div class="mine" style="position:absolute;inset:0;z-index:99;background:red">Score</div>')`,
  }
  const bad = await s.eval(async (g, [SHOWS, top]) => {
    const onTop = eval(`(${top})`), S = g.ui.shell, out = [], nap = (ms = 40) => new Promise((r) => setTimeout(r, ms)), look = (what, q) => { const r = onTop(q); if (r !== true) out.push(`${what}: ${r}`) }, step = async () => { g._frame(0.3, 1, false); await nap() }
    const through = async (what) => {
      look(what, '.ui-pausescreen .ui-btn.ui-main'); for (const [open, q] of [['settings', '.ui-settings .ui-row'], ['howto', '.ui-howto h2']]) { S[open](); await step(); look(`${what}, ${open}`, q); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); look(`${what}, after ${open}`, '.ui-pausescreen .ui-btn.ui-main') }
      S.past = 99; S.sure('quit', () => {}); await step(); look(`${what}, quit`, '.ui-sure footer .ui-btn'); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); g.ui.nav.press('back', { hand: 'keyboard', id: 'keys' }); await step(); if (S.pausing) out.push(`${what}: still paused`)
    }
    for (const [name, code] of Object.entries(SHOWS)) for (const first of [true, false]) {
      const n = g.ui.nav.layers.length, run = () => new Function('g', code)(g), what = `${name} ${first ? 'before' : 'after'} the pause`; if (first) run(); await step(); S.pause(); await step(); if (!first) run(); await step(); await through(what)
      // What was there is there again, and has the buttons.
      const l = g.ui.nav.top; if (['report', 'scores', 'menu', 'panel'].includes(name)) { if (!l || g.ui.nav.layers.length !== n + 1) out.push(`${what}: it is gone`); else look(`${what}, given back`, '.ui-screen:not(.ui-out) h2,.ui-screen:not(.ui-out) .ui-panel') }
      for (const x of [...g.ui.nav.layers]) { x.el.remove(); g.ui.nav.close(x) } g.ui.talk.clear(); document.querySelectorAll('.mine,.ui-screen,.ui-banner').forEach((e) => e.remove()); g.hud.standings(null); g.ui.holds.clear(); g.paused = false; await step()
    } return out
  }, [SHOWS, String(onTop)]); assert.deepEqual(bad, []); assert.deepEqual(await s.errors(), []); await s.close()
})

const LOBBY = (more = '') => ({ before: KINDS, config: `controls: ['jump'], players: { max: 4, bots: true }, menu: { levels: ['Mill', 'Quarry', 'Beacon', 'Marsh', 'Gate'], options: { difficulty: ['Easy', 'Hard'] }, picks: { animal: { label: 'Animal', items: KINDS } } }${more}`, tool: { scene: 'title' } })
const key = async (s, ...keys) => { for (const k of keys) { await s.page.keyboard.press(k); await s.run(0.05) } }
const seats = (s) => s.eval(() => [...document.querySelectorAll('.ui-lobby:not(.ui-out) .ui-seat')].map((e) => `${e.className.replace(/\bui-(seat|eye|shut|ready)\b/g, '').replace(/ui-/g, '').trim() || 'person'} ${e.querySelector('b').textContent} ${e.querySelector('.geco-pick>span')?.textContent ?? ''}`.trim()))

test('screens use the room there is: cards and seats fill most of the width, and text is large enough on large screens', async () => {
  for (const [w, h, least] of [[1280, 720, 16], [1920, 1080, 24]]) {
    const s = await play(BOX, { ...LOBBY(), page: { width: w, height: h } }); await s.run(0.5)
    const look = (q) => s.eval((g, q) => { const all = [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()), small = []; for (const e of document.querySelectorAll('.ui-root *')) { const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); if (own && e.getClientRects().length && !e.closest('.ui-tl,.geco-glyph,kbd') && +getComputedStyle(e).opacity > 0.1) { const z = parseFloat(getComputedStyle(e).fontSize); if (z < 15.9 * innerHeight / 720) small.push(`${e.className || e.tagName}: ${e.textContent.slice(0, 20)} ${z}`) } } return { part: all.length ? (Math.max(...all.map((r) => r.right)) - Math.min(...all.map((r) => r.left))) / innerWidth : 0, small: [...new Set(small)] } }, q)
    assert.ok(least); let r = await look('.geco-x'); assert.deepEqual(r.small, [], 'title'); await s.eval((g) => g.ui.shell.begin()); await s.run(0.4); r = await look('.ui-card'); assert.ok(r.part > 0.75 && r.part < 0.95, `cards fill ${r.part}`); assert.deepEqual(r.small, [], 'levels')
    await s.eval((g) => { g.ui.nav.top.back(); g.ui.shell.seats(undefined, undefined, []) }); await s.run(0.4); r = await look('.ui-seat'); assert.ok(r.part > 0.75 && r.part < 0.95, `seats fill ${r.part}`); assert.deepEqual(r.small, [], 'lobby')
    for (const open of ['settings', 'howto', 'credits']) { await s.eval((g, o) => { g.ui.nav.top.back?.(); g.ui.shell[o]() }, open); await s.run(0.3); assert.deepEqual((await look('.geco-x')).small, [], open) } assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('one lobby: the computer shows whom it plays and can be changed, rules are set there, and nobody joins by accident', async () => {
  const s = await play(BOX, LOBBY()); await s.run(0.5); await s.eval((g) => { g.ui.nav.from = { hand: 'keyboard', id: 'keys' }; g.ui.shell.seats(undefined, undefined, []) }); await s.run(0.3)
  let all = await seats(s); assert.equal(all.length, 4); assert.match(all[0], /^person Player 1 Bao$/); for (const x of all.slice(1)) assert.match(x, /^cpu Computer (Truffle|Pip|Moss|Ember)$/); assert.equal(new Set(all.map((x) => x.split(' ').pop())).size, 4)
  // W A S D and then Enter is one person, as is the other way round.
  await key(s, 'KeyD'); const mine = (await seats(s))[0]; assert.match(mine, /Truffle/); assert.equal((await seats(s)).filter((x) => /Truffle/.test(x)).length, 1, 'the computer gives way')
  // Down to the computer players, change one; down to the rules, change one.
  await key(s, 'ArrowDown', 'ArrowRight'); const was = (await seats(s))[2]; await key(s, 'Enter'); assert.notEqual((await seats(s))[2], was); assert.equal((await seats(s))[0], mine)
  await key(s, 'ArrowDown', 'ArrowLeft', 'Enter'); assert.equal(await s.eval((g) => g.option('difficulty')), 'Hard'); await key(s, 'ArrowLeft', 'Enter'); assert.equal((await seats(s)).filter((x) => /^cpu/.test(x)).length, 0); await key(s, 'Enter', 'Enter'); assert.equal((await seats(s)).filter((x) => /^cpu/.test(x)).length, 2)
  all = await seats(s); await key(s, 'ArrowUp', 'ArrowUp', 'KeyA', 'Enter'); await s.run(0.5); await s.run(0.5)
  const now = await s.eval((g) => [g.sceneName, g.players.map((p) => [p.name, p.bot, p.data.animal])]); assert.equal(now[0], 'play'); assert.equal(now[1].length, 3); assert.deepEqual(now[1][0], ['Player 1', false, 'panda']); for (const p of now[1].slice(1)) { assert.equal(p[1], true); assert.ok(/^(Truffle|Pip|Moss|Ember)$/.test(p[0]), p[0]) } assert.deepEqual(await s.errors(), []); await s.close()
})
test('a keyboard beside a controller: J lets it in, the arrows choose, and its card names a key that works', async () => {
  const s = await play(BOX, LOBBY()); await s.run(0.5); await s.eval((g) => { g.ui.nav.from = { hand: 'gamepad', id: 'pad:0' }; g.ui.shell.seats(undefined, undefined, []) }); await s.run(0.3)
  const tails = () => s.eval(() => [...document.querySelectorAll('.ui-lobby:not(.ui-out) .ui-seat:not(.ui-cpu):not(.ui-empty)')].map((e) => `${e.querySelector('.ui-tail').textContent.trim()}${e.classList.contains('ui-ready') ? ' yes' : ''}`))
  await key(s, 'KeyJ'); assert.deepEqual(await tails(), ['1 AReady!', 'EnterReady!']); const was = (await seats(s))[1]; await key(s, 'ArrowRight'); assert.notEqual((await seats(s))[1], was, 'the arrows choose')
  await key(s, 'Enter'); assert.deepEqual(await tails(), ['1 AReady!', 'Ready! yes']); await key(s, 'Escape'); assert.deepEqual(await tails(), ['1 AReady!', 'EnterReady!']); await key(s, 'Escape'); assert.equal((await tails()).length, 1); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a tap on a card lets a second person in, and the two share the screen', async () => {
  const s = await play(`for (const p of g.players) p.entity = g.box({ pos: [p.index * 3, 1], body: 'none' }); g.state.did = []; g.update(() => { for (const p of g.players) if (!p.bot && p.input.pressed('jump')) g.state.did.push(p.index) })`, { ...LOBBY(), device: 'phone' }); await s.run(0.5)
  await s.eval((g) => { g.ui.nav.use('touch'); g.ui.nav.from = { hand: 'touch', id: 'touch' }; g.ui.shell.seats(undefined, undefined, []) }); await s.run(0.3)
  const tap = async (q) => { const r = await s.eval((_g, q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.3] }, q); await s.page.touchscreen.tap(...r); await s.run(0.1) }
  await tap('.ui-seat:nth-child(2)'); assert.match((await seats(s))[1], /^person Player 2/); await tap('.ui-seat:nth-child(3)'); assert.match((await seats(s))[2], /^cpu/, 'two at most'); await tap('.ui-lobby .ui-main'); await s.run(0.5); await s.run(0.5); assert.equal(await s.eval((g) => g.sceneName), 'play')
  const r = await s.eval((g) => { const D = g.inputs.devices, W = innerWidth / 2; return [D.touch.rects().every((r) => r.x + r.w <= W + 1), D.touch2.rects().every((r) => r.x >= W - 1), D.touch2.rects().length] }); assert.deepEqual(r.slice(0, 2), [true, true]); assert.ok(r[2] > 1)
  await s.eval((g) => { const D = g.inputs.devices, c = D.canvas; [D.touch, D.touch2].forEach((T, i) => { const b = T.buttons.find((x) => x.a.name === 'jump').spot; c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 40 + i, pointerType: 'touch', clientX: b.x, clientY: b.y, bubbles: true, cancelable: true })) }) }); await s.run(0.1); assert.deepEqual((await s.eval((g) => g.state.did)).sort(), [0, 1]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a list of results shows faces, who moved and what was won, and the own row stays in view on a phone', async () => {
  const s = await play(BOX, { ...LOBBY(), tool: { params: {} }, device: 'phone' }); await s.run(0.5)
  const names = (n) => Array.from({ length: n }, (_, i) => ({ name: `Racer ${i + 1}`, score: 100 - i, me: i === n - 1 }))
  await s.eval((g, l) => { g.hud.standings('Race 1', l) }, names(3)); await s.run(0.2); assert.equal(await s.eval(() => document.querySelectorAll('.ui-board em').length), 0)
  await s.eval((g, l) => { l[2].score = 130; g.hud.standings('Race 2', l) }, names(3)); await s.run(0.3); assert.deepEqual(await s.eval(() => [...document.querySelectorAll('.ui-board:not(.ui-out) .ui-table>div')].map((e) => [e.querySelector('.ui-pl').textContent, e.querySelector('.ui-nm').textContent, e.querySelector('em')?.className.slice(3) ?? '', e.querySelector('u').textContent].join('|'))), ['1|Racer 3|up|+32', '2|Racer 1|dn|', '3|Racer 2|dn|'])
  await s.eval((g) => { g.hud.standings(null); g.win({ title: 'Player 1 wins!', scores: g.players, delay: 0 }) }); await s.run(0.1); for (let i = 0; i < 12; i++) await s.run(0.1); assert.deepEqual(await s.eval((g) => [document.querySelectorAll('.ui-end .ui-face').length, document.querySelectorAll('.ui-end .ui-face img').length, document.querySelector('.ui-end .ui-me .ui-nm').textContent, g.players.slice(1).every((p) => /^(Bao|Truffle|Pip|Moss|Ember)$/.test(p.name))]), [4, 4, 'Player 1', true])
  const t = await play(BOX, { device: 'phone' }); await t.run(0.3); await t.eval((g, l) => { g.win({ title: 'Results', scores: l, stars: 1, stats: { Time: '1:20' }, delay: 0 }) }, names(12)); await t.run(0.1); await t.run(0.8)
  const r = await t.eval(() => { const me = document.querySelector('.ui-end .ui-me').getBoundingClientRect(), box = document.querySelector('.ui-end .ui-table').getBoundingClientRect(), b = document.querySelector('.ui-end .ui-btns').getBoundingClientRect(); return [me.top >= box.top - 1, me.bottom <= box.bottom + 1, b.bottom <= innerHeight, box.left > innerWidth * 0.4] }); assert.deepEqual(r, [true, true, true, true]); assert.deepEqual(await t.errors(), []); await t.close(); await s.close()
})
test('eight rows stand whole beside a title of two lines, and what does not fit is reached with the arrows', async () => {
  for (const [n, how, page] of [[8, 'lose', { width: 1280, height: 720 }], [8, 'lose', { width: 1920, height: 1080 }], [12, 'report', { width: 1280, height: 720 }], [16, 'lose', { width: 1280, height: 720 }], [20, 'report', { width: 1280, height: 720 }]]) {
    const s = await play(BOX, { page }), look = () => s.eval(() => { const t = document.querySelector('.ui-table'), b = t.getBoundingClientRect(), r = [...t.children].map((e) => e.getBoundingClientRect()), fits = (x) => x.top > b.top - 1 && x.bottom < b.bottom + 1; return { all: r.every(fits), last: fits(r.at(-1)), low: r[1].height / innerHeight * 720, over: t.classList.contains('ui-over'), lit: document.querySelector('.ui-btns .ui-on')?.textContent ?? '' } })
    await s.run(0.3); await s.eval((g, [n, how]) => { const scores = Array.from({ length: n }, (_, i) => ({ name: `Racer ${i + 1}`, score: 90 - i, me: i === 3 })); if (how === 'lose') g.lose({ title: '4th in the Amber Cup', text: 'The top three stand on the podium.', scores, delay: 0 }); else void g.report({ title: 'Round 2', scores }) }, [n, how]); await s.run(0.1); await s.run(1)
    const first = await look(), what = `${n} rows, ${how}, ${page.height}: ${JSON.stringify(first)}`; assert.equal(first.all, n < 13, what); assert.equal(first.over, n > 12, what); assert.ok(first.low > 26, what)
    if (n > 12) { await s.eval(() => { const t = document.querySelector('.ui-table'); t.scrollBy = (o) => { t.scrollTop += o.top } /* at once, not softly */ }); for (let i = 0; i < 40 && !(await look()).last; i++) { await s.page.keyboard.press('ArrowDown'); await s.run(0.1) } const end = await look(); assert.equal(end.last, true, `down to the end: ${what}`); assert.equal(end.lit, first.lit) } assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('hints go after a while and make room for warnings; two messages at a time; names do not lie on people', async () => {
  const s = await play(BOX + `; g.state.log = []; g.state.done = false`, { config: `controls: ['jump']` }); await s.run(0.2); const seen = (q) => s.eval((_g, q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length && !e.closest('.ui-out')).length, q)
  await s.eval((g) => { g.hud.hint('Ring the bell', { done: () => g.state.done }).then(() => g.state.log.push('done')) }); await s.run(0.3); assert.equal(await seen('.ui-hint'), 1); await s.eval((g) => { g.hud.warning('Wrong way!') }); await s.run(0.1); assert.deepEqual([await seen('.ui-hint'), await seen('.ui-alarm')], [0, 1]); await s.run(2); await s.run(0.1); assert.deepEqual([await seen('.ui-hint'), await seen('.ui-alarm')], [1, 0])
  await s.run(11); await s.run(0.5); assert.equal(await seen('.ui-hint'), 0, 'twelve seconds are enough'); assert.deepEqual(await s.eval((g) => g.state.log), []); await s.eval((g) => { g.state.done = true }); await s.run(0.2); assert.deepEqual(await s.eval((g) => g.state.log), ['done'])
  await s.eval((g) => { g.hud.hint('[jump] now'); for (const x of ['a', 'b', 'c']) g.hud.toast(x); }); await s.run(0.1); assert.equal(await seen('.ui-hint') + await seen('.ui-toast'), 2)
  await s.eval((g) => { g.hud.bar('health', g.player.entity); g.hud.timer('t', { from: 4 }) }); await s.run(0.5); assert.match(await s.eval(() => document.querySelector('.ui-alarm').textContent), /^[45]$/); await s.eval((g) => { g.hud.toast('Later') }); for (let i = 0; i < 30; i++) { await s.run(0.05); assert.equal(await seen('.ui-toast') + await seen('.ui-hint'), 0, 'nothing flashes up between two numbers') } await s.run(3.5); await s.eval((g) => { g.player.entity.hp = 10 }); await s.run(0.1); await s.run(0.1); assert.match(await s.eval(() => document.querySelector('.ui-alarm').textContent), /Low health/)
  const t = await play(`g.camera.follow([0, 1, 0], { mode: 'orbit', distance: 9, pitch: 0.2, yaw: 0, spin: 0 }); for (const [i, z] of [[0, 0], [1, 2], [2, -2]]) { const e = g.box({ pos: [0, z ? 1.2 : 0.2, z], size: [1, 2, 1], body: 'none', hp: 10, name: 'Name ' + i }); g.hud.health(e, { name: true, always: true }) }`); await t.run(0.4); assert.ok(await t.eval(() => document.querySelectorAll('.ui-tag.ui-faint').length) >= 1); await t.close(); assert.deepEqual(await s.errors(), []); await s.close()
})
test('signs keep off all the buttons under a thumb', async () => {
  const s = await play(BOX + `; g.camera.follow(e, 'third'); for (let i = 0; i < 12; i++) g.hud.marker([Math.sin(i / 2) * 30, Math.cos(i / 2) * 30], { icon: 'flag' })`, { device: 'phone', config: `controls: ['attack', 'jump', 'roll', 'block', 'interact']` }); await s.run(0.8)
  for (let i = 0; i < 6; i++) { await s.eval((g, i) => { g.player.input.set({ yaw: i }); g.camera.yaw = i }, i); await s.run(0.2); const r = await s.eval((g) => { const T = g.inputs.touchRects(), M = [...document.querySelectorAll('.ui-mark')].filter((e) => e.style.visibility !== 'hidden').map((e) => e.querySelector('.ui-dot').getBoundingClientRect()); return [M.length, M.filter((m) => T.some((t) => m.left < t.x + t.w && m.right > t.x && m.top < t.y + t.h && m.bottom > t.y)).length] }); assert.equal(r[1], 0, `turned ${i}: ${r}`) } assert.deepEqual(await s.errors(), []); await s.close()
})
test('how to play is made of cards, and the settings show only what the game has', async () => {
  const s = await play(`g.camera.follow([0, 0, 0], { mode: 'orbit', distance: 9, spin: 0 }); g.hud.count('gems', { value: () => 0, icon: 'star' }); g.hud.goal('Find the *gems*')`, { config: `controls: ['jump', 'dash'], menu: { howto: ['Gather all gems before the lamp goes out, for nobody comes back from the dark and nobody asks why. [dash] slips through walls. The lamp drinks oil.', { title: 'Oil', icon: 'heart', text: 'Feeds the lamp' }] }` , tool: { scene: 'title' } }); await s.run(0.4)
  await s.eval((g) => { g.ui.shell.howto() }); await s.run(0.4); const r = await s.eval(() => ({ lead: document.querySelector('.ui-how-lead').textContent, cards: [...document.querySelectorAll('.ui-how-card')].map((e) => e.querySelector('b').textContent + (e.querySelector('small') ? '+' : '')), tips: [...document.querySelectorAll('.ui-how-tips p')].map((e) => e.textContent) })); assert.match(r.lead, /^Gather all gems/); assert.deepEqual(r.cards, ['Move', 'Jump', 'Dash+', 'Oil+'], 'a name alone explains nothing'); assert.deepEqual(r.tips, ['The lamp drinks oil.'])
  await s.eval((g) => { g.ui.nav.top.back(); g.ui.shell.settings() }); await s.run(0.4); const rows = await s.eval(() => [...document.querySelectorAll('.ui-settings .ui-row>b')].map((e) => e.textContent)); for (const no of ['Look speed', 'Invert up and down', 'Music', 'Voices', 'Left-handed']) assert.ok(!rows.includes(no), `${no} in ${rows}`); assert.ok(rows.includes('Volume') && rows.includes('Quality')); assert.deepEqual(await s.errors(), []); await s.close()
})
