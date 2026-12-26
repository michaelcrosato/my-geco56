// Boards, choosing, building and sieges: what games seen from above stand on.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const ROAD = `[[-13, -4], [-6, -4], [-3, 1], [3, 3], [6, -2], [13, -1]]`, PLOTS = `[[-7, -1.4], [-1.6, -2.4], [0.4, 0], [3, -0.8], [8, 1.6], [-5, 3.6], [-10.6, 6.2], [10.6, -6.4]]`
const BOARD = `const board = g.board({ size: [24, 16], paths: [${ROAD}], plots: ${PLOTS} });`, CONTROLS = `controls: { pointer: true, confirm: true, cancel: true }`
const steps = (s, n) => s.page.evaluate((n) => __geco.run(n / 60), n), beads = (s) => s.page.evaluate(() => document.querySelectorAll('.geco-wheel>button').length)
/** Where something of the world is on the page. */
const onPage = (s, i) => s.eval((g, i) => { const p = g.render.toScreen(g.boards[0].plots[i].pos.clone()); return [p.x, p.y] }, i)

test('a board keeps roads, plots and water free, says where things are, and is the same every time', async () => {
  const code = `const board = g.board({ size: [24, 16], paths: [${ROAD}], plots: ${PLOTS}, water: [[[-13, 0.6], [-9, 1], [-12, 3]], { at: [-9, -6.4], r: 0.9 }] }); (g as any).b = board; g.scatter('rock', { count: 12, scale: [0.3, 0.4], tag: 'mine' })`, sums = []
  for (const quality of ['low', 'high']) {
    const s = await play(code, { config: CONTROLS, tool: { quality } }); await s.run(20)
    const r = await s.eval((g) => { const b = g.b, bad = []; for (const t of b.plants.taken) if (b.toRoad(t.x, t.z) < 0 || b.toWater(t.x, t.z) < 0) bad.push([t.x, t.z]); for (const t of b.taken) if (b.toRoad(t.x, t.z) < t.r * 0.8) bad.push(['house', t.x, t.z]); for (const w of b.life.walkers) if (b.toRoad(w.p.x, w.p.z) < -0.1 || b.toWater(w.p.x, w.p.z) < 0) bad.push(['walker', w.p.x, w.p.z]); for (const e of g.all('mine')) if (b.toRoad(e.pos.x, e.pos.z) < 0) bad.push(['mine', e.pos.x]); return { bad, mine: g.count('mine'), folk: b.life.walkers.length, sights: b.life.sights.length, plots: b.plots.length, routes: b.routes.length, onRoad: b.toRoad(-6, -4) < 0, wet: b.toWater(-9, -6.4) < 0, ground: g.groundAt(-6, -4), sum: [b.height(3.3, 5.1), b.height(-8, 2), b.plants.taken.length, g.groundAt(1, 5)] } })
    assert.deepEqual(r.bad, []); assert.equal(r.mine, 12); assert.ok(r.folk >= 4 && r.sights >= 3, `${r.folk} live there, ${r.sights} scenes`); assert.deepEqual([r.plots, r.routes, r.onRoad, r.wet], [8, 1, true, true]); assert.ok(Math.abs(r.ground) < 0.1); sums.push(r.sum); assert.deepEqual(await s.errors(true), []); await s.close()
  }
  assert.deepEqual(sums[0], sums[1])
})
test('a board shows its roads and plots as near as they fit on every shape of screen, turned on upright phones', async () => {
  for (const [width, height] of [[1280, 720], [844, 390], [390, 844], [1920, 1080]]) {
    const s = await play(BOARD, { config: CONTROLS, page: { width, height } }); await s.page.mouse.move(width / 2, height / 2) /* a mouse in the corner would push the view along */; await s.run(0.5)
    const r = await s.eval((g) => { const out = []; for (const x of [-12, 12]) for (const z of [-8, 8]) { const p = g.render.toScreen(g.boards[0].plots[0].pos.clone().set(x, 0, z)); out.push([p.x / g.render.width, p.y / g.render.height]) } return out }); for (const [x, y] of r) assert.ok(x > -0.03 && x < 1.03 && y > 0.03 && y < 1.08, `${width} × ${height}: a corner is at ${x.toFixed(2)}, ${y.toFixed(2)}`); assert.ok(Math.max(...r.map((q) => q[0])) - Math.min(...r.map((q) => q[0])) > 0.75, 'it fills the picture'); const core = await s.eval((g) => { const b = g.boards[0], l = b.plots.map((p) => p.pos.clone()); for (const r of b.routes) for (let d = 1.5; d < r.length - 1.5; d += 1) l.push(r.at(d).pos.clone()); return l.map((q) => { const p = g.render.toScreen(q); return [p.x / g.render.width, p.y / g.render.height] }) }); assert.deepEqual(core.filter(([x, y]) => x < 0.01 || x > 0.99 || y < 0.08 || y > 0.97), [], 'no road and no plot leaves the picture'); await s.close()
  }
})
test('the ring hides neither the plot nor the display and stays on the screen, whatever the device', async () => {
  for (const [width, height, device] of [[1280, 720], [1920, 1080], [844, 390, 'phone'], [390, 844, 'portrait']]) {
    const s = await play(`${BOARD} g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: {}, ballista: {}, tesla: {} } }); g.siege({ waves: 4 })`, { config: CONTROLS, device, page: device ? undefined : { width, height } }); await s.run(0.5)
    for (let i = 0; i < 8; i++) {
      await s.eval((g, i) => { void g.builders[0].open(g.boards[0].plots[i]) }, i); await steps(s, 24); assert.equal(await beads(s), 6)
      const bad = await s.eval((g, i) => {
        const W = g.render.width, H = g.render.height, p = g.boards[0].plots[i].pos, c = g.render.toScreen(p.clone()), e = g.render.toScreen(p.clone().add({ x: 0.8, y: 0, z: 0 })), r = Math.hypot(e.x - c.x, e.y - c.y) * 0.7, out = [], B = [...document.querySelectorAll('.geco-wheel>button')].map((b) => b.getBoundingClientRect()), hud = [...document.querySelectorAll('.ui-count,.geco-siege,.ui-pause')].map((b) => b.getBoundingClientRect())
        B.forEach((b, k) => { const m = 6; if (b.left < 0 || b.top < 0 || b.right > W || b.bottom > H) out.push(`bead ${k} leaves the screen`); if (b.left + m < c.x + r && b.right - m > c.x - r && b.top + m < c.y + r && b.bottom - m > c.y - r) out.push(`bead ${k} lies on the plot`); for (const h of hud) if (b.left + m < h.right && b.right - m > h.left && b.top + m < h.bottom && b.bottom - m > h.top) out.push(`bead ${k} lies on the display`); for (let q = 0; q < k; q++) if (Math.hypot(B[q].x - b.x, B[q].y - b.y) < b.width * 0.9) out.push(`beads ${q} and ${k} overlap`) }); return out
      }, i); assert.deepEqual(bad, [], `${width} × ${height}, plot ${i}`); await s.page.keyboard.press('Escape'); await steps(s, 6); assert.equal(await beads(s), 0)
    } await s.close()
  }
})
test('building with the mouse, with keys and with a finger; greyed choices say why; selling is held', async () => {
  const code = `${BOARD} g.state.gold = 100; g.builder({ kinds: { archer: {}, cannon: {}, tesla: {} } })`, s = await play(code, { config: CONTROLS, page: { width: 1280, height: 720 } }), gold = () => s.eval((g) => g.state.gold), built = () => s.eval((g) => g.builders[0].built.map((b) => [b.kind, b.stage])), k = s.page.keyboard, m = s.page.mouse
  await s.run(0.5); await m.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 3); await k.press('Digit3'); await steps(s, 8); assert.match(await s.page.evaluate(() => document.querySelector('.geco-wheel p').textContent), /20 more needed/); assert.equal(await beads(s), 3)
  // A press beside the ring closes it, and opens the next one where it lands on a plot.
  await m.click(...await onPage(s, 4)); await steps(s, 24); assert.equal(await beads(s), 3); await k.press('Digit1'); await steps(s, 6); assert.deepEqual([await gold(), await built()], [50, [['archer', 1]]]); assert.equal(await s.eval((g) => g.builders[0].built[0].site === g.boards[0].plots[4]), true)
  await s.eval((g) => { g.state.gold = 500 }); await steps(s, 80); await m.click(...await onPage(s, 4)); await steps(s, 12); const up = await s.page.evaluate(() => { const r = document.querySelector('.geco-wheel>button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await m.click(...up); await steps(s, 60); assert.deepEqual(await built(), [['archer', 2]]); assert.equal(await gold(), 440)
  await m.click(...await onPage(s, 4)); await steps(s, 12); assert.equal(await beads(s), 4, 'two paths, whom it aims at, and selling'); await k.down('Digit4'); await steps(s, 12); assert.equal((await built()).length, 1); await steps(s, 60); await k.up('Digit4'); await steps(s, 6); assert.deepEqual(await built(), []); assert.equal(await gold(), 440 + 77); assert.deepEqual(await s.errors(true), []); await s.close()
  const t = await play(code, { config: CONTROLS, device: 'phone' }); await t.run(0.5); await t.page.touchscreen.tap(...await onPage(t, 2)); await steps(t, 14); const at = await t.page.evaluate(() => { const r = document.querySelector('.geco-wheel>button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await t.page.touchscreen.tap(...at); await steps(t, 8); assert.equal(await beads(t), 3, 'the first touch only shows'); assert.match(await t.page.evaluate(() => document.querySelector('.geco-wheel p').textContent), /Archers/); await t.page.touchscreen.tap(...at); await steps(t, 8); assert.deepEqual(await t.eval((g) => g.builders[0].built.map((b) => b.kind)), ['archer']); assert.deepEqual(await t.eval((g) => g.inputs.touchRects()), [], 'no OK and Cancel buttons on the board'); await t.close()
})
test('starting again while a ring is open leaves nothing behind', async () => {
  const s = await play(`${BOARD} g.builder({ kinds: { archer: {} } })`, { config: CONTROLS, page: { width: 1280, height: 720 } }); await s.run(0.3); await s.page.mouse.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 1)
  await s.eval((g) => { g.restart(0) }); await steps(s, 30); assert.equal(await beads(s), 0); await s.page.mouse.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 1); await s.page.keyboard.press('Digit1'); await steps(s, 8); assert.equal(await s.eval((g) => g.builders[0].built.length), 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two players at one machine have a ring each; arrows and stick step from plot to plot', async () => {
  const s = await play(`${BOARD} g.state.gold = 400; g.builder({ kinds: { archer: {}, cannon: {} } })`, { config: `${CONTROLS}, players: { min: 2, max: 2 }`, page: { width: 1280, height: 720 } }); await s.run(0.3)
  await s.eval((g) => { g.players.forEach((p, i) => { void g.builders[0].open(g.boards[0].plots[i ? 5 : 3], p) }) }); await steps(s, 10); assert.equal(await s.page.evaluate(() => document.querySelectorAll('.geco-wheel').length), 2)
  const press = (i, m) => s.eval((g, [i, m]) => { g.ui.nav.press(m, { hand: 'gamepad', id: 'pad:' + i }, false, g.players[i]) }, [i, m]); await s.eval((g) => { document.querySelectorAll('.geco-wheel').forEach((w, i) => g.ui.nav.focus(w.querySelectorAll('button')[i ? 1 : 0])) }); await press(1, 'ok'); await steps(s, 4); assert.deepEqual(await s.eval((g) => g.builders[0].built.map((b) => b.kind)), ['cannon']); assert.equal(await s.page.evaluate(() => document.querySelectorAll('.geco-wheel').length), 1); await press(0, 'ok'); await steps(s, 4); assert.equal(await s.eval((g) => g.builders[0].built.length), 2)
await s.close()
  const t = await play(`${BOARD} (g as any).pk = g.picker({ from: 'plot', pick: (e) => { g.state.got = board.plots.indexOf(e) } })`, { config: CONTROLS }); await t.run(0.2)
  const way = await t.eval(async (g) => { const p = g.player, out = [], go = async (x, y) => { p.input.set({ move: [x, y] }); await __geco.run(0.05); p.input.set({ move: [0, 0] }); await __geco.run(0.05); out.push(g.pk.hovered && [g.pk.hovered.pos.x, g.pk.hovered.pos.z]) }; await go(1, 0); await go(1, 0); await go(-1, 0); await go(0, 1); p.input.set({ press: ['confirm'] }); await __geco.run(0.05); return [out, g.state.got] })
  assert.ok(way[0].every(Boolean)); assert.ok(way[0][1][0] < way[0][0][0], 'to the right on the screen is -X'); assert.ok(way[0][2][0] > way[0][1][0]); assert.ok(way[0][3][1] > way[0][2][1]); assert.ok(way[1] >= 0); assert.deepEqual(await t.errors(true), []); await t.close()
})
test('kinds of your own: stages, numbers in proportion, refusals, income, a grid; mistakes name the way out', async () => {
  const s = await play(`const grid = g.grid({ cols: 5, rows: 4, cell: 2 }); g.state.coins = 300; const box = g.model((m) => { m.box(1).at(0, 0.5) }); const b = g.builder({ on: grid, purse: 'coins', can: (c) => c.r > 0 || 'Too wet', kinds: { hut: { model: box, cost: 40, earns: [5, 2], stages: [{ cost: 60, earns: [12, 2] }] }, strong: { like: 'archer', cost: 100, turret: { damage: 18 } }, tent: { model: () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), needs: () => 'Needs a hut' } } }); (g as any).b = b; (g as any).q = grid`, { config: CONTROLS }); await s.run(0.1)
  const r = await s.eval(async (g) => { const { b, q } = g, a = b.build(q.at(0, 0), 'hut'), h = b.build(q.at(1, 1), 'hut'), twice = b.build(q.at(1, 1), 'hut'), t = b.build(q.at(2, 2), 'tent'), early = b.upgrade(h); await __geco.run(1.2); const piece = q.at(1, 1).piece === h, up = b.upgrade(h); await __geco.run(4.05); return { a: !a, twice: !twice, t: !t, early, piece, up, coins: g.state.coins, steps: [...b.kinds.strong.stages, ...b.kinds.strong.paths.hunters.stages].map((x) => x.turret.damage), stage: h.stage } })
  assert.deepEqual([r.a, r.twice, r.t, r.early, r.piece, r.up, r.stage], [true, true, true, false, true, true, 2]); assert.equal(r.coins, 300 - 40 - 60 + 12); assert.deepEqual(r.steps, [18, 26, 60, 96]); await s.close()
  for (const [code, says] of [[`g.builder({ kinds: { archr: {} } })`, /archr has no model.*like/s], [`g.builder({ kinds: { a: { like: 'canon' as any } } })`, /cannon/], [`${BOARD} g.siege({ waves: ['8 grunts'] })`, /grunt/], [`${BOARD} g.siege({ waves: [] })`, /nobody comes/], [`g.siege()`, /no road/], [`${BOARD} g.siege({ foes: { x: { hp: 3 } } })`, /no look/], [`g.board({ size: [2, 2] })`, /out of range/], [`g.board({ biome: 'medow' as any })`, /meadow/], [`g.scatter('oak', { count: 2 }); g.board()`, /first/]]) { const e = await play(code, { config: CONTROLS }); assert.match((await e.errors()).join('\n'), says, code); await e.close() }
})
test('a gun on something that moves shoots at who is near it there, and at the car, not at who sits in it', async () => {
  const s = await play(`g.plane({ size: [200, 0, 200] }); const S = g.state, foe = (x: number, z: number) => g.box({ pos: [x, 1, z], size: [1, 2, 1], body: 'none', hp: 1000, tag: 'enemy' }), boat = g.box({ size: [3, 1, 6], pos: [60, 0.5, 60], rot: 2, body: 'none' }), gun = g.box({ size: [0.5, 1, 0.5], body: 'none' }); S.near = foe(65, 60); S.far = foe(5, 0); boat.attach(gun, [0, 1, 0]); gun.turret({ range: 10, rate: 2 })
    S.car = g.vehicle('car', { pos: [-60, 0, 60], hp: 1000 }); S.man = g.creature('fox', { pos: [-58, 60], hp: 100, tag: 'guest' }); S.car.tags.add('guest'); g._retag(S.car); S.car.enter(S.man); for (const x of [6, -66]) g.box({ size: 1, pos: [x, 0.5, 60 * +(x < 0)], body: 'none' }).turret({ at: 'guest', range: 9, rate: 2 })`, { config: CONTROLS })
  await s.run(3); const r = await s.eval((g) => Object.fromEntries(['near', 'far', 'car', 'man'].map((k) => [k, g.state[k].hp]))); assert.ok(r.near < 1000 && r.car < 1000, JSON.stringify(r)); assert.deepEqual([r.far, r.man], [1000, 100], JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever has come to the end of a route is steered by their player again', async () => {
  const s = await play(`g.plane({ size: [80, 0, 80] }); const S = g.state, hero: any = S.hero = g.creature('fox', { pos: [0, 0], control: true }); S.steps = []; hero.follow(g.route([[0, 0], [0, 4]]), { speed: 4, done: () => { S.steps.push('there') } })`, { config: `controls: ['jump']` })
  const x = () => s.eval((g) => g.state.hero.pos.x); await s.eval((g) => { g.input.set({ dir: { x: 1, z: 0 } }) }); await s.run(0.6); assert.ok(Math.abs(await x()) < 0.01); await s.run(1.5); assert.ok(await x() > 1.5, `${await x()}`); assert.deepEqual(await s.eval((g) => g.state.steps), ['there']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('foes are grown before they come, once each; faces share one shader', async () => {
  const s = await play(`${BOARD} g.builder({ kinds: { archer: {} } }); g.siege({ lives: 99, waves: ['3 grunt', '3 runner, 2 bat', '2 slime'] })`, { config: CONTROLS }); await s.eval(() => { performance.now = () => 0 }) /* after each piece it rests by the clock: on a busy machine for too long */; await s.run(0.1)
  // Every new shape is a new geometry, and those are counted.
  const r = await s.eval(async (g) => {
    const s = g.sieges[0], probe = g.box({ pos: [0, 40], body: 'none' }).object.geometry?.constructor ?? g.herd.mesh.geometry.constructor, mark = () => new probe().id, come = (k) => { const a = mark(); for (let i = 0; i < 12; i++) s.spawn(k); return mark() - a - 1 }, out = { grunt: come('grunt') }
    await __geco.run(15); for (const k of ['runner', 'bat', 'slime', 'swarm']) out[k] = come(k); for (const e of [...s.foes]) e.remove(); await __geco.run(0.1); for (const [k, x] of [...g.herd.grown]) if (!x.users) { for (const id of x.ids) g.herd.mesh.deleteGeometry(id); g.herd.grown.delete(k) } out.again = come('grunt')
    g.portrait('panda'); const n = g.render.info.shaders; g.portrait('fox'); g.portrait('frog'); out.shaders = g.render.info.shaders - n; return out
  })
  for (const [k, n] of Object.entries(r)) assert.ok(n <= (k === 'shaders' ? 0 : 1), `${k}: ${n} new`) /* one: the common buffer of all bodies grew */; assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a board with nine towers and a wave stays within what a weak phone draws; its sun is drawn once', async () => {
  const s = await play(`g.state.gold = 4000; const b = g.board({ paths: [${ROAD}], plots: 9 }), t = g.builder({ kinds: { archer: {}, cannon: {}, mage: {} } }); const s = g.siege({ lives: 99, waves: ['12 grunt'] }); b.plots.forEach((p, i) => t.build(p, ['archer', 'cannon', 'mage'][i % 3])); s.call()`, { config: CONTROLS, device: 'phone' }); await s.run(6)
  const r = await s.eval((g) => { __geco.draw(); const i = g.render.info, sun = g.render.sun; return { tris: i.triangles, calls: i.calls, one: sun.single, map: [sun.size, sun.size], ends: sun.parts.slice(0, sun.single ? 1 : sun.count).map((p) => p.end), parts: sun.single ? 1 : sun.count } })
  assert.ok(r.tris < 300e3, `${r.tris} triangles`); assert.ok(r.calls < 135, `${r.calls} calls`); assert.equal(r.one, true); assert.equal(r.map[0], r.map[1]); assert.equal(r.parts, 1, 'one map for all of it'); assert.deepEqual(await s.errors(true), []); await s.close()
})

test('a siege: order, calling early, armour, splitting, healing, lives, losing with advice', async () => {
  const s = await play(`${BOARD} g.state.gold = 0; const siege = g.siege({ level: 'normal', lives: 6, calm: 10, waves: ['2 grunt, 1 runner', '3 grunt', '1 brute'] }); (g as any).s = siege`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, out = {}; S.call(); const again = S.call(); await __geco.run(4); out.first = S.foes.map((f) => f.data.kind); out.again = again; for (const f of [...S.foes]) f.hurt(999, { force: true }); await __geco.run(0.3); out.clear = S.next < 10 && S.next > 9; out.paid = g.state.gold; const b = S.bonus; S.call(); out.bonus = g.state.gold - out.paid - b
    const t = S.spawn('shell', 0, 5); t.hurt(10); out.armour = +(t.maxHp - t.hp).toFixed(2); t.hurt(10, { kind: 'magic' }); out.magic = +(t.maxHp - t.hp).toFixed(2); S.spawn('slime', 0, 6).hurt(9999); out.split = S.foes.filter((f) => f.alive && f.data.kind === 'swarm').length; const g1 = S.spawn('ghost', 0, 5); out.slow = g1.afflict('slow'); t.hurt(30, { kind: 'magic' }); const low = t.hp; S.spawn('healer', 0, 5); await __geco.run(2.2); out.healed = t.hp > low;     const lives = g.state.lives, k = S.spawn('brute', 0, S.roads[0].length - 1.5); await __geco.run(2.5); out.harm = lives - g.state.lives; out.gone = !k.alive; await __geco.run(40); out.over = [g.over, g.won, S.ended]; out.text = S.advice(); return out
  })
  assert.deepEqual(r.first, ['grunt', 'grunt', 'runner']); assert.equal(r.again, false); assert.ok(r.clear); assert.equal(r.paid, 6 * 3 + 3 + 10, 'three foes, a row of three, the wave'); assert.equal(r.bonus, 0); assert.equal(r.armour, 3.5); assert.equal(r.magic, 13.5); assert.equal(r.split, 3); assert.equal(r.slow, false); assert.ok(r.healed); assert.equal(r.harm, 2); assert.ok(r.gone); assert.deepEqual(r.over, [true, false, true]); assert.match(r.text, /got through/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the computer can play it: a careful builder wins, nobody building loses', async () => {
  const code = `${BOARD} g.builder({ kinds: { archer: {}, cannon: {}, mage: {} } }); g.siege({ level: 'easy', waves: 4 })`, s = await play(code, { config: CONTROLS }); await s.run(0.2)
  const waves = await s.eval((g) => g.sieges[0].waves.map((w) => w.foes)); assert.equal(waves.length, 4); assert.ok(waves[3].some(([k]) => ['warlord', 'drake'].includes(k)), 'a boss at the end')
  const won = await s.eval(async (g) => { const B = g.builders[0], P = g.boards[0].plots; g.state.gold = 900; [2, 3, 1, 0].forEach((i, n) => B.build(P[i], ['archer', 'mage', 'cannon', 'archer'][n])); await __geco.run(1); for (const b of B.built) B.upgrade(b); for (let i = 0; i < 200 && !g.over; i++) { g.sieges[0].call(); await __geco.run(1) } return [g.over, g.won] }); assert.deepEqual(won, [true, true]); await s.close()
  const lazy = await play(`${BOARD} g.siege({ level: 'normal', lives: 8, calm: 3, waves: ['6 grunt', '9 grunt'] })`, { config: CONTROLS }); await lazy.run(120); assert.deepEqual(await lazy.eval((g) => [g.over, g.won]), [true, false]); await lazy.close()
})
test('dark words on a plate have no shadow, bare words on the picture have one', async () => {
  const s = await play(`g.hud.html('card', '<div style="background:#fff;color:#222;padding:8px">Paper</div>'); g.hud.html('plate', '<b>Dark plate</b>'); g.hud.html('bare', '<b>Bare</b>', { plate: false }); g.hud.html('own', '<div style="background:#fff;color:#222;padding:8px">Mine</div>', { plate: false })`, { page: { width: 640, height: 360 } }); await s.run(0.5)
  assert.deepEqual(await s.page.evaluate(() => [...document.querySelectorAll('.ui-html')].map((e) => getComputedStyle(e).textShadow === 'none')), [true, true, false, true]); await s.close()
})

test('every biome has its own hour, plate and undergrowth; streams fall over the rim; a wrong place for a name is told', async () => {
  const hours = new Set(); for (const biome of ['meadow', 'snow', 'volcano']) {
    const s = await play(`g.board({ biome: '${biome}', edge: 'table', name: 'Old Hill', size: [24, 16], paths: [${ROAD}], water: [[[-14, 7], [-9, 5], [-6, 9.5]]], plots: 5 })`, { config: CONTROLS }); await s.run(0.5)
    const r = await s.eval((g) => { const n = {}; g.scene.traverse((o) => { n[o.name] = (n[o.name] ?? 0) + 1 }); return { n, hour: Math.round(g.sky.now.hour) } }); hours.add(r.hour); for (const k of ['board plate', 'board plinth', 'board things', 'board falls']) assert.equal(r.n[k], 1, `${biome}: ${k}`); assert.ok(r.n.puppets > 5); assert.deepEqual(await s.errors(true), []); await s.close()
  } assert.equal(hours.size, 3)
  const t = await play(`g.board({ edge: 'sea', name: 'Old Hill' })`, { config: CONTROLS }); assert.match((await t.errors(true)).join('\n'), /edge: 'table'/)
})
test('a press beside an open ring closes it and does what it hit: Start, pause', async () => {
  for (const [what, done] of [['.geco-siege button:not(.ui-p)', (g) => g.sieges[0].n === 1], ['.ui-pause', (g) => !!g.ui.shell.pausing]]) for (const device of [undefined, 'phone']) {
    const s = await play(`${BOARD} g.builder({ kinds: { archer: {}, cannon: {} } }); g.siege({ waves: 3 })`, { config: CONTROLS, device, page: device ? undefined : { width: 1280, height: 720 } }); await s.run(0.5); await s.eval((g) => { void g.builders[0].open(g.boards[0].plots[3]) }); await steps(s, 24); assert.equal(await beads(s), 2)
    const at = await s.page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, what); if (device) await s.page.touchscreen.tap(...at); else await s.page.mouse.click(...at); await steps(s, 12); assert.equal(await beads(s), 0); assert.ok(await s.eval(done), `${what} on ${device ?? 'computer'}`); await s.close()
  }
})

const CROWD = `g.state.gold = 900; const b = g.builder({ kinds: { archer: {}, cannon: {}, frost: {} } }), s = g.siege({ level: 'normal', waves: ['14 grunt', '6 shell', '4 brute'] }); (g as any).b = b; (g as any).s = s; [2, 3, 4].forEach((i, n) => b.build(board.plots[i], ['archer', 'cannon', 'frost'][n], undefined, true));`
test('a board on a table puts its houses in the same places on a weak device', async () => {
  const seen = []; for (const quality of ['low', 'high']) { const s = await play(`g.state.b = g.board({ edge: 'table', paths: [[[-13, -4], [-4, -4], [-2, 2], [4, 4], [6, -3], [13, -2]]], plots: 9 })`, { config: CONTROLS, tool: { quality } }); seen.push(await s.eval((g) => [g.state.b.taken.map((t) => [t.x, t.z, t.r]), g.state.b.plots.map((p) => [p.pos.x, p.pos.z])])); await s.close() }
  assert.ok(seen[0][0].length > 3); assert.deepEqual(seen[0], seen[1])
})
test('a storm moves the road: foes, plots and trees go along, and it is the same on every machine', async () => {
  const sums = []; for (const quality of ['low', 'high']) {
    const s = await play(`${BOARD} ${CROWD} (g as any).w = s.storm({ waves: [] })`, { config: CONTROLS, tool: { quality } }); await s.run(1.2)
    const r = await s.eval(async (g) => {
      const B = g.boards[0], R = B.routes[0], was = R.pts.map((p) => p.clone()), S = g.s; S.call(); await __geco.run(8); const n = S.foes.length, started = g.w.now(), twice = g.w.now(); await __geco.run(2.4); const mid = g.w.on; await __geco.run(3.2); const bad = []
      for (const [i, p] of B.plots.entries()) if (R.near(p.pos).dist < B.width / 2 + 0.7) bad.push(['plot', i, +R.near(p.pos).dist.toFixed(2)]); for (const f of S.foes) if (R.near(f.pos).dist > 0.7) bad.push(['foe', +R.near(f.pos).dist.toFixed(2)]); for (const t of B.plants.taken) if (t.item && B.toRoad(t.x, t.z) < 0) bad.push(['tree', t.x]); for (const [i, p] of B.plots.entries()) if (!B.toRoad || B.toRoad(p.pos.x, p.pos.z) < 0.6) bad.push(['road', i])
      return { n, started, twice, mid, on: g.w.on, far: Math.max(...R.pts.map((p, i) => p.distanceTo(was[i]))), bad, end: S.to[0] < R.length && S.to[0] > R.length - 4, sum: [R.length, ...S.foes.map((f) => f.along), g.state.gold, g.state.lives] }
    })
    assert.ok(r.n > 5); assert.deepEqual([r.started, r.twice, r.mid, r.on, r.end], [true, false, true, false, true]); assert.ok(r.far > 1.4, `it moves ${r.far.toFixed(2)} m`); assert.deepEqual(r.bad, []); assert.deepEqual(await s.errors(true), []); sums.push(r.sum); await s.close()
  } assert.deepEqual(sums[0], sums[1])
})
test('a giant grabs the best tower until it is tapped away; as a friend it smashes a crowd; a train runs over what stands on its line', async () => {
  const s = await play(`${BOARD} ${CROWD} (g as any).w = { foe: s.giant({ waves: [], taps: 3 }), friend: s.giant({ side: 'friend', damage: 500 }), train: s.train({ every: 0 }) }`, { config: CONTROLS }); await s.run(1.2)
  const r = await s.eval(async (g) => {
    const S = g.s, out = {}; S.call(); await __geco.run(7); out.grabs = g.w.foe.now(); await __geco.run(2.3); const T = g.b.built.find((b) => b.held); out.held = !!T && T.gun.paused; const gold = g.state.gold; S.foes.forEach((f) => { f.haste = 0 }); for (const b of g.b.built) b.gun.paused = true
    for (let i = 0; i < 3; i++) await g.b.open(T); out.free = !T.gun.paused && !T.held; out.paid = g.state.gold - gold; T.gun.paused = true; await __geco.run(1.2); out.gone = !g.w.foe.on; const n = S.foes.length; out.helps = g.w.friend.now(); await __geco.run(2); out.smashed = n - S.foes.length; await __geco.run(1.5)
    const f = S.spawn('brute', 0, 4), c = S.spawn('bat', 0, 4); const R = S.roads[0]; let d = 0, best = 9; const line = g.scene.children.filter((o) => o.name === 'rails').length; out.rails = line > 0; g.on('train', (way) => { for (let q = 0; q < R.length; q += 0.1) { const k = way.near(R.at(q).pos).dist; if (k < best) { best = k; d = q } } }); f.haste = c.haste = 0; out.goes = g.w.train.now(); f.along = c.along = d; await __geco.run(9); out.hurt = f.maxHp - f.hp > 100 || !f.alive; out.bat = c.hp === c.maxHp; out.done = !g.w.train.on; return out
  })
  assert.deepEqual({ ...r, smashed: r.smashed > 0 }, { grabs: true, held: true, free: true, paid: 15, gone: true, helps: true, smashed: true, rails: true, goes: true, hurt: true, bat: true, done: true }); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a giant and a rider share a tower: its own gun rests until both have let go; a ride ends with its round', async () => {
  const s = await play(`${BOARD} ${CROWD} (g as any).w = s.ride({ seconds: 6 }); (g as any).x = s.giant({ waves: [], seconds: 2 })`, { config: CONTROLS }); await s.run(1.2)
  const r = await s.eval(async (g) => { const out = [], now = () => { const T = g.T; out.push([!!T.held, g.w.on, T.gun.paused]) }; g.x.now(); await __geco.run(2.1); g.T = g.b.built.find((b) => b.held); g.x.stop(); await __geco.run(3.5); const y = g.s.giant({ waves: [], seconds: 2 }); y.now(); g.w.take(g.T); await __geco.run(2.2); now(); await __geco.run(2.2); now(); await __geco.run(3); now(); return out })
  assert.deepEqual(r, [[true, true, true], [false, true, true], [false, false, false]])
  await s.eval((g) => { g.restart(0) }); await s.run(1.2); await s.eval((g) => { g.w.take(g.b.built[0]) }); await s.run(0.3); await s.eval((g) => { g.restart(0) }); await s.run(1.2); await s.eval((g) => { void g.b.open(g.boards[0].plots[0]) }); await s.run(0.3); assert.ok(await beads(s) > 0, 'one can build again'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a foe of your own joins the ready ones; what a builder lacks is told', async () => {
  const s = await play(`${BOARD} g.builder({ kinds: { archer: {} } }); const w = g.siege({ foes: { wasp: { like: 'bat', hp: 60 } }, waves: ['7 grunt, 2 slime', '3 wasp'] }); g.state.k = Object.keys(w.kinds); w.spawn('brute'); try { w.spawn('grunnt') } catch (e: any) { g.state.no = e.message }`, { config: `controls: ['jump']` })
  assert.deepEqual(await s.eval((g) => g.state.k), ['wasp', 'grunt', 'slime', 'swarm']); assert.match(await s.eval((g) => g.state.no), /"grunnt"[\s\S]*grunt/); assert.match((await s.errors(true)).join(), /g\.builder\(\) needs controls for choosing[\s\S]*pointer: true, confirm: true, cancel: true/); await s.close()
})
test('a ride asked for before there are towers says what is missing', async () => {
  const s = await play(`g.board({ paths: [[[-13, 0], [13, 0]]], plots: 3 }); const s = g.siege({ waves: ['2 grunt'] }); s.ride(); g.builder({ kinds: { archer: {} } })`, { config: CONTROLS }); assert.match((await s.errors(true)).join(), /ride\(\): there are no towers yet[^]*Call g\.builder\(\) before/); await s.close()
})
test('a player takes over a tower: it shoots faster where he points, and gives the view back', async () => {
  const s = await play(`${BOARD} ${CROWD} (g as any).w = s.ride({ seconds: 5, every: 10 })`, { config: CONTROLS, page: { width: 1280, height: 720 } }); await s.run(1.2)
  const r = await s.eval(async (g) => { const S = g.s, T = g.b.built[0], out = {}, d = g.camera.distance; S.call(); await __geco.run(5); const e = S.foes[0]; e.maxHp = e.hp = 1e5; e.haste = 0; e.pos.copy(T.pos); e.along = S.roads[0].near(T.pos).d; await __geco.run(0.5); let n = 0; T.on('fire', () => { n++ }); await __geco.run(2); const slow = n; n = 0; out.took = g.w.take(T); out.again = g.w.take(g.b.built[1]); for (let i = 0; i < 40; i++) { g.player.input.set({ point: e.pos.clone() }); await __geco.run(0.05) } out.faster = n > slow * 1.7; out.mode = g.camera.mode; await __geco.run(4); out.back = g.camera.mode === 'top' && Math.abs(g.camera.distance - d) < 0.1; out.auto = !T.gun.paused; out.on = g.w.on; return { ...out, n, slow } })
  assert.deepEqual([r.took, r.again, r.faster, r.mode, r.back, r.auto, r.on], [true, false, true, 'free', true, true, false], JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the keys of the game work while a ring is open; a phone gets a tray with every name; an upgrade says what it changes', async () => {
  const s = await play(`${BOARD} g.state.gold = 500; g.builder({ kinds: { archer: {}, cannon: {} } }); g.siege({ waves: 3 })`, { config: CONTROLS, page: { width: 1280, height: 720 } }); await s.run(1.4)
  await s.eval((g) => { void g.builders[0].open(g.boards[0].plots[3]) }); await steps(s, 12); await s.page.keyboard.press('KeyF'); await s.page.keyboard.press('KeyN'); await steps(s, 4); assert.deepEqual(await s.eval((g) => [g.speed, g.sieges[0].n]), [2, 1]); assert.equal(await beads(s), 2, 'the ring stays')
  await s.page.keyboard.press('Digit1'); await steps(s, 80); await s.eval((g) => { void g.builders[0].open(g.builders[0].built[0]) }); await steps(s, 8); await s.eval((g) => { g.ui.nav.focus(document.querySelector('.geco-wheel>button')) }); await steps(s, 4); assert.match(await s.page.evaluate(() => document.querySelector('.geco-wheel p').textContent), /Archers II.*Damage a second14 → 26.*Reach4\.6 m → 5\.1 m/s); await s.close()
  for (const device of ['phone', 'portrait']) { const t = await play(`${BOARD} g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: {}, ballista: {}, tesla: {}, mortar: {}, fire: {} } })`, { config: CONTROLS, device }); await t.run(0.5); await t.eval((g) => { void g.builders[0].open(g.boards[0].plots[2]) }); await steps(t, 24); const bad = await t.page.evaluate(() => { const W = innerWidth, H = innerHeight, out = [], B = [...document.querySelectorAll('.geco-wheel>button')], E = B.map((b) => b.querySelector('em').getBoundingClientRect()); if (!document.querySelector('.geco-wheel.ui-tray')) out.push('no tray'); E.forEach((e, i) => { if (e.left < 0 || e.right > W || e.bottom > H) out.push(`name ${i} leaves the screen`); if (B[i].querySelector('em').scrollWidth > e.width + 1.5) out.push(`name ${i} is cut`); for (let k = 0; k < i; k++) if (Math.min(E[k].right, e.right) - Math.max(E[k].left, e.left) > 1 && Math.min(E[k].bottom, e.bottom) - Math.max(E[k].top, e.top) > 1) out.push(`names ${k} and ${i} overlap`) }); return out }); assert.deepEqual(bad, [], device); await t.close() }
})
test('elements work together, rows of foes have a name and pay, a lost wave brings relief, the end says what to do better', async () => {
  const s = await play(`${BOARD} g.state.gold = 0; g.builder({ kinds: { archer: {}, frost: {} } }); (g as any).s = g.siege({ level: 'normal', lives: 20, calm: 5, waves: ['5 grunt', '3 runner'] })`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => { const S = g.s, out = {}, a = S.spawn('brute', 0, 5), b = S.spawn('brute', 0, 8); a.afflict('slow'); a.hurt(20, { kind: 'explosion' }); b.hurt(20, { kind: 'explosion' }); out.shatter = [a.maxHp - a.hp, b.maxHp - b.hp]; const c = S.spawn('brute', 0, 6), d0 = c.along; c.hurt(80); await __geco.run(0.2); out.reels = c.along - d0 < 0.05; for (const f of [a, b, c]) f.remove(); await __geco.run(0.1); g.state.gold = 0
    S.call(); await __geco.run(5); for (const f of [...S.foes]) f.hurt(999, { force: true }); out.row = [S.fray.best, g.state.gold]; await __geco.run(0.2); S.call(); await __geco.run(3); g.state.gold = 0; const L = S.roads[0].length; for (const f of S.foes) f.along = L - 0.4; await __geco.run(0.3); out.lives = g.state.lives; out.text = S.advice(); return out })
  assert.deepEqual(r.shatter, [28, 20]); assert.ok(r.reels); assert.deepEqual(r.row, [5, 5 * 6 + 3 + 5]); assert.equal(r.lives, 17); assert.match(r.text, /Runner.*Frost/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whoever goes from thing to thing is told that the gate starts a wave and the castle rings the bell, others where the buttons are', async () => {
  for (const [hand, gate, bell] of [['gamepad', 'Choose the purple gate to start the wave', 'Ring the bell: choose the castle and press A'], [undefined, '', 'Ring the bell: press B or click the castle'], ['phone', '', 'Ring the bell: its button is at the top']]) {
    const s = await play(`${BOARD} g.builder({ kinds: { archer: {} } }); g.siege({ waves: ['1 grunt', '3 grunt', '1 grunt'], power: { label: 'Ring the bell', icon: 'bell', run: () => {} } })`, { config: CONTROLS, device: hand === 'phone' ? hand : undefined }), hint = () => s.eval(() => document.querySelector('.ui-hint:not(.ui-done):not(.ui-out)')?.textContent ?? '')
    if (hand === 'gamepad') await s.eval((g) => { g.inputs.devices.heard(g.player, 'gamepad') })
    await s.run(1); await s.eval((g) => { g.builders[0].build(g.boards[0].plots[0], 'archer', g.player) }); await s.run(2); assert.equal(await hint(), gate, `${hand}`)
    await s.eval((g) => { const P = g._pickers[0]; P.choose(g.player, P.list().find((e) => e.is('gate') && !e.is('keep'))) }); await s.run(1); assert.deepEqual([await s.eval((g) => g.sieges[0].n), await hint()], [1, '']); await s.eval((g) => { const S = g.sieges[0]; S.todo.length = 0; for (const f of S.foes) f.hurt(1e4); S.call() }); await s.run(0.5); await s.eval((g) => { g.sieges[0].call() }); await s.run(6.5); assert.equal(await hint(), bell, `${hand}`)
    await s.eval((g) => { const P = g._pickers[0]; P.choose(g.player, P.list().find((e) => e.is('keep'))) }); await s.run(1); assert.deepEqual([await s.eval((g) => g.sieges[0].rest > 0), await hint()], [true, '']); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
test('How to play shows every tower in a picture, ready ones and models of your own', async () => {
  const s = await play(`${BOARD} const hut = g.model((m) => { m.paint('wood'); m.box(1, 1, 1).at(0, 0.5) }); g.builder({ kinds: { archer: {}, tesla: {}, hut: { model: hut, text: 'Keeps the rain off.' }, stage: { model: () => hut, text: 'Made anew.' }, tub: { model: 'barrel', text: 'Full of water.' } } }); g.siege({ waves: 2 })`, { config: CONTROLS }); await s.run(0.3)
  await s.eval((g) => { g.ui.shell.pause(); g.ui.shell.howto() }); for (let i = 0; i < 6; i++) await s.run(0.1); const cards = await s.eval(() => [...document.querySelectorAll('.ui-things .ui-how-card')].map((e) => [e.querySelector('b').textContent, !!e.querySelector('.ui-art>img,.ui-art>svg')]))
  assert.deepEqual(cards, ['Lives', 'Coins', 'Archers', 'Tesla', 'Hut', 'Stage', 'Tub'].map((n) => [n, true])); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('foes walk two by two and pass a slowed one beside him; the view comes near for a crowd and rests when it is over; a mouse at the rim moves nothing', async () => {
  const s = await play(`${BOARD} g.state.gold = 0; g.builder({ kinds: { archer: {} } }); (g as any).s = g.siege({ level: 'normal', waves: ['8 grunt', '1 grunt'], calm: 60 }); g.on('wave', () => {})`, { config: CONTROLS, page: { width: 960, height: 540 } }); await s.run(0.5)
  const r = await s.eval(async (g) => { const S = g.s, out = {}, c = g.camera, far = c.three.position.y; out.rim = c.o.edge; S.call(); await __geco.run(5); const side = S.foes.map((f) => Math.sign(f._route.o.side)); out.two = [side.filter((x) => x > 0).length, side.filter((x) => x < 0).length]; out.near = c.three.position.y / far
    const a = S.foes[0], b = S.foes[2]; a.haste = 0; let least = 9; const l = []; for (let i = 0; i < 50; i++) { await __geco.run(0.1); for (const x of S.foes) if (x !== a) { const d = Math.hypot(a.pos.x - x.pos.x, a.pos.z - x.pos.z); l.push(+d.toFixed(2)); least = Math.min(least, d) } } out.passed = b.along > a.along; out.least = least; out.road = Math.max(...S.foes.map((f) => Math.abs(f._route.o.side)))
    for (const f of [...S.foes]) f.hurt(9999, { force: true }); await __geco.run(5); out.back = c.three.position.y / far; return out })
  assert.equal(r.rim, false); assert.ok(r.two[0] >= 2 && r.two[1] >= 2, JSON.stringify(r)); assert.ok(r.near < 0.9, JSON.stringify(r)); assert.ok(r.passed && r.least > 0.85 && r.road <= 0.85, JSON.stringify(r)); assert.ok(r.back > 0.96, JSON.stringify(r)); assert.deepEqual(await s.errors(true), []); await s.close()
})
