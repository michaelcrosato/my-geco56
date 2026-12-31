// The keeper of space: whatever a game puts on the display at once, nothing lies on anything, on every device, in every part of a divided picture.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { esbuild as build } from '../tools/bundle.mjs'
import { play } from './harness.mjs'
import { pilotCode } from '../tools/session.mjs'

// The keeper itself knows nothing of a page.
const code = (await build({ entryPoints: [path.join(import.meta.dirname, '../engine/ui/room.ts')], bundle: true, write: false, format: 'esm' })).outputFiles[0].text, { Room, RANK, meet } = await import(`data:text/javascript,${encodeURIComponent(code)}`)
const luck = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647, AREA = { l: 0, t: 0, r: 800, b: 400 }
const some = (rnd, n) => Array.from({ length: n }, () => { const l = rnd() * 700, t = rnd() * 340; return { l, t, r: l + 20 + rnd() * 180, b: t + 12 + rnd() * 90 } })
test('the keeper finds the nearest free place, a row at the edge and the largest part that is free', () => {
  const rnd = luck(7); let none = 0; for (let i = 0; i < 400; i++) {
    const walls = some(rnd, 1 + i % 7), room = new Room(), w = 40 + rnd() * 160, h = 20 + rnd() * 70, x = rnd() * 760, y = rnd() * 380, cost = (a, b) => Math.abs(a - x) + 2 * Math.abs(b - y), p = room.find(AREA, w, h, { x, y, down: 2 }, walls), free = (l, t) => l >= 0 && t >= 0 && l + w <= 800 && t + h <= 400 && !walls.some((b) => meet({ l, t, r: l + w, b: t + h }, b, 7.4))
    let best = Infinity; for (let a = 0; a <= 800 - w; a += 9) for (let b = 0; b <= 400 - h; b += 9) if (free(a, b)) best = Math.min(best, cost(a, b)); if (!p) { none++; assert.equal(best, Infinity, `${i}: there was a place`); continue } assert.ok(free(p.x, p.y), `${i}: ${JSON.stringify(p)}`); assert.ok(p.far <= best + 2 /* it keeps a little more air */, `${i}: ${p.far} and not ${best}`)
    const down = room.find(AREA, w, h, { x, y, side: Infinity }, walls), fits = Array.from({ length: 200 }, (_, b) => b * 2).filter((b) => free(x, b)); if (down) assert.ok(down.x === x && free(x, Math.max(0, down.y)) && fits.every((b) => Math.abs(b - y) > down.far - 2), `${i}: ${JSON.stringify(down)}`); else assert.deepEqual(fits, [], `${i}: straight up or down there was a place`)
    const out = room.aside(AREA, x, y, 20, 20, 30, walls); if (room.find(AREA, 40, 50, { x, y, gap: 0 }, walls)) assert.ok(!walls.some((b) => meet({ l: out.x - 20, r: out.x + 20, t: out.y - 20, b: out.y + 30 }, b, -0.6)), `${i}: ${JSON.stringify(out)}`)
    const words = (width) => [Math.min(width, 300), 24 * Math.ceil(300 / width)], r = room.row(AREA, { from: 0, till: 300, mid: 400, most: 500, least: 90 }, walls, words); if (r) { assert.ok(!walls.some((b) => meet(r, b, 7.4)) && r.l >= 0 && r.r <= 800 && r.r - r.l <= r.width + 1, `${i}: ${JSON.stringify(r)}`); if (!walls.some((b) => b.t < 40)) assert.equal(r.t, 0) }
    room.hold('all', RANK.part, walls, true); const f = room.free(AREA); assert.ok(!walls.some((b) => meet(b, f, -0.6)), `${i}: ${JSON.stringify(f)} is not free`); let most = 0; const xs = [0, 800, ...walls.flatMap((b) => [b.l, b.r])], ys = [0, 400, ...walls.flatMap((b) => [b.t, b.b])]
    for (const l of xs) for (const t of ys) for (const r of xs) for (const b of ys) if (r - l > 96 && b - t > 48 && r <= 800 && b <= 400 && !walls.some((q) => meet(q, { l, t, r, b }, -0.01))) most = Math.max(most, (r - l) * (b - t)); assert.ok((f.r - f.l) * (f.b - f.t) >= most * 0.75, `${i}: ${JSON.stringify(f)} is small`)
  }
  assert.ok(none < 60, `${none} without a place`)
})
test('the keeper counts what moves, and apart from that what stays', () => {
  const room = new Room(), a = [{ l: 10, t: 10, r: 60, b: 30 }]; room.hold('bar', RANK.part, a, true); assert.deepEqual([room.turn, room.stood], [1, 1]); room.hold('bar', RANK.part, [{ ...a[0], r: 60.4 }], true); assert.deepEqual([room.turn, room.stood], [1, 1], 'nothing to speak of')
  room.hold('news', RANK.news, a); assert.deepEqual([room.turn, room.stood], [2, 1]); assert.equal(room.near(AREA, RANK.speech).length, 1); assert.equal(room.near(AREA, 0, 'bar').length, 1); room.hold('news', 0); room.hold('bar', 0); assert.deepEqual([room.turn, room.stood, room.near(AREA).length], [4, 2, 0]); assert.deepEqual(room.free(AREA), AREA)
})

const GAME = `g.ui.studio.portrait = () => true /* nobody looks at faces here */; g.plane({ size: 60, mat: 'olive' }); if (g.sceneParams.hunt) { const hero = g.character('ranger_f', { control: true, hp: 500 }); g.state.orc = g.character('orc', { pos: [0, 9], hp: 100, tag: 'enemy', brain: { kind: 'melee', damage: 1 } }); g.ai.truce = 0; void hero; return }
  g.players.forEach((p, i) => { const e = g.box({ pos: [i * 3, 1, 0], size: [0.6, 2, 0.6], hp: 100, body: 'none' }); p.entity = e; p.camera.follow(e, 'third') }); g.state.boss = g.box({ pos: [1, 1.5, 7], size: [1, 3, 1], hp: 300, name: 'Gorm the Tall', body: 'none' })`
const ONE = { width: 1280, height: 720 }, PHONE = { width: 844, height: 390 }, UPRIGHT = { width: 390, height: 844 }
const open = {}
/** A round that has just begun, in one page for all tests with a mouse and one for all with a finger. The pilot is there too: it knows how to fill a display and what lies on what. */
const on = async (size, { players = 1, touch = false, ...params } = {}) => {
  let s = open[touch]; if (!s || s.page.isClosed()) { s = open[touch] = await play(GAME, { device: touch ? 'phone' : undefined, config: `controls: ['attack', 'block', 'roll', 'jump', 'interact'], players: { max: 4, split: true }, assets: ['font:*', 'sword', 'heart', 'coin', 'flag', 'star']` }); await s.page.addScriptTag({ content: await pilotCode() }) }
  await s.page.setViewportSize(size); await s.page.waitForFunction((o) => window.__geco.g.render.width === o.width && window.__geco.g.render.height === o.height, size)
  await s.eval((g, p) => { g.ui.theme('clean'); document.querySelectorAll('.own').forEach((e) => e.remove()); return g._enter('play', g.ui.shell.chosen('play', p)) }, { players, ...params }); await s.run(0.5); return s
}
const lies = (s) => s.eval(() => window.__gecoAudit().out.map((x) => x.split('|')[0]))
const boxes = (s, q) => s.eval((_g, q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, text: e.textContent } }), q)
const one = async (s, q) => { const l = await boxes(s, q); assert.equal(l.length, 1, `${q}: ${l.length}`); return l[0] }
const apart = (a, b) => a.l >= b.r - 1 || a.r <= b.l + 1 || a.t >= b.b - 1 || a.b <= b.t + 1
const fine = async (s) => assert.deepEqual(await s.errors(true), [])

for (const [name, touch, views] of [
  ['a computer, for one, two and four', false, [['one', 1, ONE], ['two', 2, ONE], ['four', 4, ONE], ['a small window', 1, { width: 900, height: 560 }]]],
  ['a phone held both ways, and two people at one', true, [['on its side', 1, PHONE], ['a small one', 1, { width: 667, height: 375 }], ['upright', 1, UPRIGHT], ['two', 2, PHONE]]],
]) test(`everything at once on ${name}: goal, clock, boss, lesson, news, speech, popups and a button, in three themes`, async () => {
  const bad = []; let s; for (const [view, players, size] of views) for (const theme of ['clean', 'cinematic', 'comic']) for (const busy of [false, true]) {
    s = await on(size, { players, touch }); const at = `${view}, ${theme}${busy ? ', busy' : ''}`, look = async (what) => { for (const x of await lies(s)) bad.push(`${at}${what}: ${x}`); const left = await s.eval((g) => g.ui.huds.flatMap((h) => h.left).join()); if (left && !(view === 'two' && touch && /^(coins|minimap)(,(coins|minimap))*$/.test(left))) bad.push(`${at}${what}: no room for ${left}`); const far = await s.eval((g) => Math.max(0, ...g.ui.huds.flatMap((h) => h.pops.filter((p) => p.live && +p.el.style.opacity > 0).map((p) => Math.hypot(p.ax, p.ay) / h.u)))); if (far > 240) bad.push(`${at}${what}: a popup ${far.toFixed(0)} from where it belongs`) } // two on one phone: what they own together finds no room between goal and clock, and a map stays away from a half that has none
    await s.eval((g, [t, b]) => { g.ui.theme(t); g.hud.busy = b; g.hud.minimap(); g.hud.count('coins', { value: () => 1280, icon: 'coin' }); for (const p of g.players) p.hud.bar('health', { value: () => 62, max: 100, icon: 'heart', number: true }) }, [theme, busy]); await s.run(0.3); assert.equal(await s.eval(() => window.__gecoCrowd()), true); await look('')
    await s.eval((g) => { g.hud.banner('Harrow Hill', 'Mind the steep path at night', 6) }); await s.run(0.4); await look(', with lettering'); await s.eval((g) => { g.hud.warning('The gate is falling', { seconds: 9 }) }); await s.run(0.3); await look(', with a warning')
  }
  assert.deepEqual(bad, []); await fine(s)
})

test('the free part of the screen is what nothing covers that stays: messages do not count, it is the same until something moves, and asking costs nothing', async () => {
  let s = await on(ONE); const free = (n) => s.eval((g, n) => g.hud.free(n === undefined ? undefined : g.players[n]), n)
  await s.eval((g) => { g.hud.bar('health', g.player.entity) }); await s.run(0.2); const a = await free(); assert.ok(a.left === 0 && a.right === 1280 && a.bottom === 720 && a.top > 20 && a.top < 80, JSON.stringify(a))
  await s.eval((g) => { g.hud.toast('A message', { seconds: 60 }); g.hud.hint('Press [jump]'); g.hud.prompt('Open', 'interact'); g.say('Ann', 'Hello', { seconds: 60 }) }); await s.run(0.5); assert.deepEqual(await free(), a, 'what passes moves no camera')
  const measured = await s.eval((g) => { let n = 0; const own = g.ui.snug; g.ui.snug = function (e) { n++; return own.call(this, e) }; for (let i = 0; i < 20; i++) { g.ui.room.turn++; g.ui.seat() } const still = n; g.hud.toast('Another message', { seconds: 60 }); g.ui.seat(); delete g.ui.snug; return [still, n] }); assert.equal(measured[0], 0, 'nobody is measured again for whom all is as it was'); assert.ok(measured[1] > 0 && measured[1] < 30, `${measured[1]} times for one message`)
  await s.eval((g) => { g.hud.slots('bag', { items: () => [{ icon: 'sword' }] }); g.hud.minimap() }); await s.run(0.2); const b = await free(); for (const x of [...await boxes(s, '.ui-slots'), ...await boxes(s, '.ui-map')]) assert.ok(apart(x, { l: b.left, t: b.top, r: b.right, b: b.bottom }), JSON.stringify([x, b]))
  assert.ok((b.right - b.left) * (b.bottom - b.top) > 1280 * 720 * 0.5); const ms = await s.eval((g) => { let n = 0; const l = []; for (let k = 0; k < 10; k++) { const t = performance.now(); for (let i = 0; i < 2000; i++) n += g.hud.free().left; l.push(performance.now() - t) } return l.sort((a, b) => a - b)[3] * 10 + n * 0 }); console.log(`# ${(ms / 20).toFixed(3)} µs a call`); assert.ok(ms < 400, `${ms} ms for 20000 calls`)
  assert.equal(await s.eval((g) => g.hud.free() === g.hud.free()), true); await assert.rejects(s.eval((g) => g.hud.free('left')), /not a player[\s\S]*g\.players\[1\]/); assert.ok(await s.eval((g) => { const f = g.hud.free(undefined, 4); return (f.right - f.left) / (f.bottom - f.top) }) > 1.5)
  // It is right at once in a scene that is just being built, and each part of a divided picture has its own.
  s = await on(ONE, { players: 2 }); assert.ok(await s.eval((g) => { for (const p of g.players) p.hud.bar('health', p.entity); return g.hud.free(g.players[0]).top > 20 }), 'asked before the next picture'); const [p, q] = [await free(0), await free(1)]; assert.ok(p.right <= 640 && q.left >= 640, JSON.stringify([p, q])); await fine(s)
})

test('HTML of a game marked data-solid keeps its place: messages, speech, signs and the display keep clear of it, also when it moves', async () => {
  const s = await on(ONE), words = async (where) => { await s.run(0.5); const own = await one(s, '.own'); for (const q of ['.ui-hint', '.ui-toast', '.ui-sub', '.ui-mark .ui-dot', '.ui-at-tl']) for (const x of await boxes(s, q)) assert.ok(apart(x, own), `${where}: ${q} at ${JSON.stringify(x)}`); assert.equal((await boxes(s, '.ui-hint')).length, 1) }
  await s.eval((g) => { const e = g.state.own = document.createElement('div'); e.dataset.solid = ''; e.textContent = 'Steam 80 %'; e.className = 'own'; e.style.cssText = 'position:absolute;left:480px;top:10px;width:320px;height:90px;background:#123'; g.root.append(e) })
  await s.eval((g) => { g.hud.bar('health', g.player.entity); g.hud.hint('Raise your shield with [block]', { done: () => false }); g.hud.toast('A message', { seconds: 60 }); g.say('Ann', 'Did you hear that?', { seconds: 60 }); g.hud.marker([0, 0, 60], { icon: 'flag' }); g.hud.marker([-60, 0, 0], { icon: 'star' }) }); await words('at the top')
  await s.eval((g) => { Object.assign(g.state.own.style, { left: '400px', top: '600px', width: '480px' }) }); await words('at the bottom'); await s.eval((g) => { Object.assign(g.state.own.style, { left: '0px', top: '0px' }) }); await words('in the corner')
  await s.eval((g) => { g.state.own.style.display = 'none' }); await s.run(0.5); assert.ok((await one(s, '.ui-at-tl')).l < 60, 'the display takes its place again'); await fine(s)
})

test('while somebody is hunted the name of a place is a line, and messages are small and come one at a time; g.hud.busy says it for a game', async () => {
  const s = await on(ONE, { hunt: true }), shown = () => s.eval(() => [...document.querySelectorAll('.ui-toasts>*')].filter((e) => e.getClientRects().length).map((e) => e.textContent))
  await s.eval((g) => { g.state.orc.brain.on = false }); await s.run(3); assert.equal(await s.eval((g) => g.hud.busy), false); await s.eval((g) => { g.hud.banner('Harrow Hill', '', 3) }); await s.run(0.2); assert.equal((await boxes(s, '.ui-banner')).length, 1, 'at leisure it is large'); await s.run(4)
  await s.eval((g) => { g.state.orc.brain.on = true }); await s.run(4); assert.equal(await s.eval((g) => g.hud.busy), true, 'somebody is after them')
  await s.eval((g) => { g.hud.banner('Reed Hollow', 'The dew is on the grass', 3); g.hud.toast('One'); g.hud.toast('Two') }); await s.run(0.2); assert.equal((await boxes(s, '.ui-banner')).length, 0); assert.deepEqual(await shown(), ['Reed HollowThe dew is on the grass']); await s.run(6); assert.equal((await shown()).length <= 1, true)
  await s.eval((g) => { g.hud.busy = false }); await s.run(0.3); await s.eval((g) => { g.hud.toast('Three'); g.hud.toast('Four') }); await s.run(0.3); assert.deepEqual(await shown(), ['Three', 'Four'], 'the game says that there is time')
  await s.eval((g) => { g.state.cooking = true; g.hud.busy = () => g.state.cooking }); await s.run(0.3); assert.equal((await shown()).length, 1); assert.equal(await s.eval((g) => { g.state.cooking = false; return g.hud.busy }), false); await fine(s)
})

test('popups stay on the screen and beside messages and the display; two at one place climb', async () => {
  const s = await on(ONE); await s.eval((g) => { g.camera.follow([0, 1, 0], { mode: 'orbit', distance: 12, pitch: 0.2, yaw: Math.PI, spin: 0, blend: 0 }); g.hud.bar('health', g.player.entity) }); await s.run(0.3)
  await s.eval((g) => { for (const x of [-9, 9]) g.hud.popup([x, 1, 0], 'Perfect catch! +12', { crit: true }); g.hud.popup([0, 1, 0], '-20'); g.hud.popup([0, 1, 0], 'Block!'); g.hud.popup([0, 1, 0], '+5'); g.hud.toast('A message', { seconds: 60 }) })
  for (let i = 0; i < 6; i++) { await s.run(0.1); const all = (await boxes(s, '.ui-pop>span')); assert.equal(all.length, 5); for (const [k, x] of all.entries()) { assert.ok(x.l >= 0 && x.r <= 1280 && x.t >= 0, JSON.stringify(x)); for (const q of [...await boxes(s, '.ui-toast'), ...await boxes(s, '.ui-at-tl')]) assert.ok(apart(x, q)); if (i > 1) for (const y of all.slice(k + 1)) assert.ok(apart({ ...x, t: x.t + 5, b: x.b - 5 }, { ...y, t: y.t + 5, b: y.b - 5 }), `${x.text} on ${y.text}`) } } await fine(s)
})

test('a boss in the big bar has none over the head; how far a thing is stands above a sign that points down; names and lines are told apart', async () => {
  const s = await on(ONE), bars = async () => (await boxes(s, '.ui-hp')).length; await s.eval((g) => { g.hud.health(g.state.boss, { always: true }) }); await s.run(0.5); assert.equal(await bars(), 1)
  await s.eval((g) => { g.hud.boss(g.state.boss) }); await s.run(0.3); assert.equal(await bars(), 0); await s.eval((g) => { g.hud.remove('boss') }); await s.run(0.3); assert.equal(await bars(), 1)
  await s.eval((g) => { g.camera.follow(g.player.entity, { mode: 'top', distance: 14, blend: 0 }) }); await s.run(0.3); await s.eval((g) => { const c = g.camera.three, d = c.up.clone().applyQuaternion(c.quaternion).setY(0).normalize(); g.hud.marker([-d.x * 40, 0, -d.z * 40], { icon: 'flag', distance: true }) }); await s.run(0.4)
  const dot = await one(s, '.ui-mark .ui-dot'), far = await one(s, '.ui-mark .ui-far'); assert.ok(dot.t > 500, 'it waits at the lower edge'); assert.ok(far.b <= dot.t + 2, JSON.stringify([far, dot])); await s.eval((g) => { g.say('Ann', 'Finn?', { seconds: 9 }) }); await s.run(0.2)
  assert.match(await s.eval(() => getComputedStyle(document.querySelector('.ui-sub>b'), '::after').content), /:/); await fine(s)
})

test('in a divided picture everything stands where it was asked to in each part, also what was made before it was divided; what all share is told in every part', async () => {
  const s = await on(ONE, { players: 2 }); await s.eval((g) => { g.render.split(1); for (const p of g.players) p.hud.html('gauge', `<b>Gauge ${p.index}</b>`, { at: 'top-left' }) }); await s.run(0.3)
  const corners = async () => (await boxes(s, '.ui-html')).sort((a, b) => a.text < b.text ? -1 : 1).map((b) => b.l); const [a, b] = await corners(); assert.ok(a < 100 && b > 1000, 'on one picture each has a corner'); await s.eval((g) => { g.render.split(2) }); await s.run(0.3); const [c, d] = await corners(); assert.ok(c < 100 && d > 640 && d < 740, `${c} ${d}`)
  await s.eval((g) => { g.hud.toast('Night falls', { seconds: 60 }); g.hud.hint('[jump] to fly') }); await s.run(0.3); const said = [...await boxes(s, '.ui-toast'), ...await boxes(s, '.ui-hint')]; assert.equal(said.length, 4); for (const x of said) assert.ok(x.r <= 641 || x.l >= 639, 'nothing across the seam')
  await s.run(1.5); await s.eval((g) => { g.players[1].input.set({ press: ['jump'] }) }); await s.run(1.5); assert.equal((await boxes(s, '.ui-hint')).length, 0, 'done once, it goes for everybody'); await fine(s)
})

test('a goal takes the width there is on an upright phone, and numbers on thin bars are whole', async () => {
  const s = await on(UPRIGHT, { touch: true }); await s.eval((g) => { g.hud.goal('Make the boat ready: oars, rope, lamp', () => '0 / 3'); g.hud.count('coins', { value: () => 1280, icon: 'coin' }); g.hud.bar('health', { value: () => 62, max: 100, icon: 'heart', number: true }) })
  for (const theme of ['clean', 'cinematic', 'horror', 'noir']) { await s.eval((g, t) => { g.ui.theme(t); g.hud.calm = false }, theme); await s.run(0.3); const rows = await s.eval(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.ui-goal>span:last-child')); return new Set([...r.getClientRects()].map((x) => Math.round(x.top / 6))).size }); assert.ok(rows <= 3, `${theme}: ${rows} lines`); assert.deepEqual((await lies(s)).filter((x) => /cut|column/.test(x)), [], theme) } await fine(s)
})

test('a box is as wide as its words, and no line breaks anew for that, whatever buttons stand in it', async () => {
  const s = await on(ONE), bad = await s.eval((g) => {
    const out = [], e = document.createElement('div'); e.className = 'ui-hint'; e.style.animation = 'none'; g.ui.huds[0].el.append(e)
    for (const text of ['Raise your shield with [block] just before a blow lands', 'Press [jump] twice to glide over the gap', '[roll] to dodge, [attack] to strike back at once']) for (let w = 190; w < 640; w += 9) {
      e.innerHTML = `<span>${g.ui.rich(text)}</span>`; e.style.width = ''; e.style.maxWidth = `${w}px`; const h = e.offsetHeight; g.ui.snug(e); const r = document.createRange(); r.selectNodeContents(e.firstChild); const css = getComputedStyle(e), all = [...r.getClientRects()], air = e.clientWidth - parseFloat(css.paddingLeft) * 2 - (Math.max(...all.map((x) => x.right)) - Math.min(...all.map((x) => x.left)))
      if (e.offsetHeight > h) out.push(`${text} in ${w}: ${h} to ${e.offsetHeight} high`); if (e.offsetWidth > w + 1) out.push(`${text} in ${w}: ${e.offsetWidth} wide`); if (air > 24) out.push(`${text} in ${w}: ${air.toFixed(0)} px of air`)
    } e.remove(); return out
  }); assert.deepEqual(bad, []); await fine(s)
})

test('a name that comes after the end stands beside the result, not under it', async () => {
  const s = await on(ONE); await s.eval((g) => { g.win({ title: 'Victory!', stars: 2, delay: 0 }) }); await s.run(0.6); await s.eval((g) => { g.hud.banner('Harrow Hill', 'Mind the steep path at night', 6) }); await s.run(0.4)
  const res = await one(s, '.ui-end .ui-res'), said = [...await boxes(s, '.ui-banner>.ui-tl'), ...await boxes(s, '.ui-strip')]; assert.equal(said.length, 1); assert.ok(apart(said[0], res), JSON.stringify([said[0], res])); await fine(s)
})

test('a lesson that was done while another message stood there does not come back', async () => {
  const s = await on(ONE), text = () => s.eval(() => document.querySelector('.ui-hint:not(.ui-out)')?.textContent ?? ''); await s.eval((g) => { g.hud.hint('[roll] to dodge'); g.hud.hint('Wait for the bell', { done: () => g.state.bell }) }); await s.run(0.3); assert.match(await text(), /bell/)
  await s.eval((g) => { g.input.set({ press: ['roll'] }) }); await s.run(0.3); await s.eval((g) => { g.state.bell = true }); await s.run(2); assert.equal(await text(), ''); await fine(s)
})

test('letters are not called cut because a round font says it is taller than it is', async () => {
  const s = await on(ONE); await s.eval((g) => { g.ui.theme('candy'); g.hud.standings('Round 1', [{ name: 'Panda', score: 3, text: '1 KO' }, { name: 'Octopus', score: 1 }]); return document.fonts.ready.then(() => 1) }); await s.run(0.8)
  const [tall, size] = await s.eval(() => { const e = document.querySelector('.ui-board .ui-nm'), r = document.createRange(); r.selectNodeContents(e); return [r.getClientRects()[0].height, parseFloat(getComputedStyle(e).fontSize)] }); assert.ok(tall > size * 1.4, `${tall} px for letters of ${size}: this font shows nothing`)
  assert.deepEqual((await lies(s)).filter((x) => /cut/.test(x)), []); await fine(s)
})

test('the critic names what the keeper cannot help with: HTML that says nothing of itself, letters that are cut, words above each other', async () => {
  const s = await on(ONE), out = () => s.eval(() => window.__gecoAudit().out), put = (id, css, text) => s.eval((g, [id, css, text]) => { const e = document.createElement('div'); e.id = id; e.className = 'own'; e.textContent = text; e.style.cssText = `position:absolute;font-size:20px;color:#fff;background:#123;${css}`; g.root.append(e) }, [id, css, text])
  await s.eval((g) => { g.hud.goal('Make the boat ready') }); await s.run(0.3); assert.deepEqual(await out(), []); await put('steam', 'left:20px;top:10px;width:200px;height:60px', 'Steam 80 %'); await s.run(0.3)
  const bare = (await out()).filter((x) => /lies on/.test(x)); assert.equal(bare.length, 1, bare.join()); assert.match(bare[0], /your HTML #steam "Steam 80 %".*\|Write data-solid on your element/i); await s.eval(() => { document.getElementById('steam').dataset.solid = '' }); await s.run(0.5); assert.deepEqual(await out(), [], 'now the display makes way')
  await put('half', 'left:600px;top:300px;height:12px;overflow:hidden', 'Half of me'); await put('slim', 'left:700px;top:400px;width:60px', 'Bring oars, rope and lamp down'); await s.run(0.2); const l = (await out()).join('\n'); assert.match(l, /The text "Half of me" is cut/); assert.match(l, /"Bring oars, rope and lamp down" stands in a column of single words/); await fine(s)
})
test('on one picture for several, a warning for one of them and a message for all stand apart', async () => {
  const s = await play(`g.plane({ size: 40, mat: 'olive' }); g.players.forEach((p, i) => { p.entity = g.box({ pos: [i * 2, 1, 0], body: 'none' }) }); g.camera.follow(g.players.map((p) => p.entity!), 'group')`, { device: 'portrait', config: `controls: ['jump'], players: { min: 2, max: 2 }` })
  await s.eval((g) => { g.hud.toast('Boom! Fox pays for everybody', { icon: 'star' }) }); await s.run(0.3); await s.eval((g) => { g.players[1].hud.warning('Pass it on!', { seconds: 5 }) }); await s.run(0.3)
  const news = await one(s, '.ui-toast'), warning = await one(s, '.ui-alarm'); assert.deepEqual(await s.eval((g) => { const p = g.players[1]; p.bot = true; p.hud.warning(null); p.hud.warning('For nobody'); p.hud.toast('For nobody either'); return [p.hud.alarm ?? null, [...g.root.querySelectorAll('.ui-toast')].length] }), [null, 1], 'what is said to a computer player alone, nobody reads'); assert.ok(apart(news, warning), JSON.stringify([news, warning])); await fine(s); await s.close()
})
