// Boards, choosing, building and sieges: what games seen from above stand on.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const ROAD = `[[-13, -4], [-6, -4], [-3, 1], [3, 3], [6, -2], [13, -1]]`, PLOTS = `[[-7, -1.4], [-1.6, -2.4], [0.4, 0], [3, -0.8], [8, 1.6], [-5, 3.6], [-10.6, 6.2], [10.6, -6.4]]`
const BOARD = `const board = g.board({ size: [24, 16], paths: [${ROAD}], plots: ${PLOTS} });`, CONTROLS = `controls: { pointer: true, confirm: true, cancel: true }`
const steps = (s, n) => s.page.evaluate((n) => __geco.run(n / 60), n), beads = (s) => s.page.evaluate(() => document.querySelectorAll('.g-wheel>button').length)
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
test('a board shows all of itself on every shape of screen, turned on upright phones', async () => {
  for (const [width, height] of [[1280, 720], [844, 390], [390, 844], [1920, 1080]]) {
    const s = await play(BOARD, { config: CONTROLS, page: { width, height } }); await s.page.mouse.move(width / 2, height / 2) /* a mouse in the corner would push the view along */; await s.run(0.5)
    const r = await s.eval((g) => { const out = []; for (const x of [-12, 12]) for (const z of [-8, 8]) { const p = g.render.toScreen(g.boards[0].plots[0].pos.clone().set(x, 0, z)); out.push([p.x / g.render.width, p.y / g.render.height]) } return out }); for (const [x, y] of r) assert.ok(x > -0.03 && x < 1.03 && y > 0.05 && y < 1, `${width} × ${height}: a corner is at ${x.toFixed(2)}, ${y.toFixed(2)}`); assert.ok(Math.max(...r.map((q) => q[0])) - Math.min(...r.map((q) => q[0])) > 0.75, 'it fills the picture'); await s.close()
  }
})
test('the ring hides neither the plot nor the display and stays on the screen, whatever the device', async () => {
  for (const [width, height, device] of [[1280, 720], [1920, 1080, 'tv'], [844, 390, 'phone'], [390, 844, 'portrait']]) {
    const s = await play(`${BOARD} g.builder({ kinds: { archer: {}, cannon: {}, mage: {}, frost: {}, ballista: {}, tesla: {} } }); g.siege({ waves: 4 })`, { config: CONTROLS, device, page: device ? undefined : { width, height } }); await s.run(0.5)
    for (let i = 0; i < 8; i++) {
      await s.eval((g, i) => { void g.builders[0].open(g.boards[0].plots[i]) }, i); await steps(s, 24); assert.equal(await beads(s), 6)
      const bad = await s.eval((g, i) => {
        const W = g.render.width, H = g.render.height, p = g.boards[0].plots[i].pos, c = g.render.toScreen(p.clone()), e = g.render.toScreen(p.clone().add({ x: 0.8, y: 0, z: 0 })), r = Math.hypot(e.x - c.x, e.y - c.y) * 0.7, out = [], B = [...document.querySelectorAll('.g-wheel>button')].map((b) => b.getBoundingClientRect()), hud = [...document.querySelectorAll('.h-count,.g-siege,.ui-pause')].map((b) => b.getBoundingClientRect())
        B.forEach((b, k) => { const m = 6; if (b.left < 0 || b.top < 0 || b.right > W || b.bottom > H) out.push(`bead ${k} leaves the screen`); if (b.left + m < c.x + r && b.right - m > c.x - r && b.top + m < c.y + r && b.bottom - m > c.y - r) out.push(`bead ${k} lies on the plot`); for (const h of hud) if (b.left + m < h.right && b.right - m > h.left && b.top + m < h.bottom && b.bottom - m > h.top) out.push(`bead ${k} lies on the display`); for (let q = 0; q < k; q++) if (Math.hypot(B[q].x - b.x, B[q].y - b.y) < b.width * 0.9) out.push(`beads ${q} and ${k} overlap`) }); return out
      }, i); assert.deepEqual(bad, [], `${width} × ${height}, plot ${i}`); await s.page.keyboard.press('Escape'); await steps(s, 6); assert.equal(await beads(s), 0)
    } await s.close()
  }
})
test('building with the mouse, with keys and with a finger; greyed choices say why; selling is held', async () => {
  const code = `${BOARD} g.state.gold = 100; g.builder({ kinds: { archer: {}, cannon: {}, tesla: {} } })`, s = await play(code, { config: CONTROLS, page: { width: 1280, height: 720 } }), gold = () => s.eval((g) => g.state.gold), built = () => s.eval((g) => g.builders[0].built.map((b) => [b.kind, b.stage])), k = s.page.keyboard, m = s.page.mouse
  await s.run(0.5); await m.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 3); await k.press('Digit3'); await steps(s, 8); assert.match(await s.page.evaluate(() => document.querySelector('.g-wheel p').textContent), /20 more needed/); assert.equal(await beads(s), 3)
  // A press beside the ring closes it, and opens the next one where it lands on a plot.
  await m.click(...await onPage(s, 4)); await steps(s, 24); assert.equal(await beads(s), 3); await k.press('Digit1'); await steps(s, 6); assert.deepEqual([await gold(), await built()], [50, [['archer', 1]]]); assert.equal(await s.eval((g) => g.builders[0].built[0].site === g.boards[0].plots[4]), true)
  await s.eval((g) => { g.state.gold = 500 }); await steps(s, 80); await m.click(...await onPage(s, 4)); await steps(s, 12); const up = await s.page.evaluate(() => { const r = document.querySelector('.g-wheel>button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }); await m.click(...up); await steps(s, 60); assert.deepEqual(await built(), [['archer', 2]]); assert.equal(await gold(), 440)
  await m.click(...await onPage(s, 4)); await steps(s, 12); await k.down('Digit3'); await steps(s, 12); assert.equal((await built()).length, 1); await steps(s, 60); await k.up('Digit3'); await steps(s, 6); assert.deepEqual(await built(), []); assert.equal(await gold(), 440 + 77); assert.deepEqual(await s.errors(true), []); await s.close()
  const t = await play(code, { config: CONTROLS, device: 'phone' }); await t.run(0.5); await t.page.touchscreen.tap(...await onPage(t, 2)); await steps(t, 14); const at = await t.page.evaluate(() => { const r = document.querySelector('.g-wheel>button').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await t.page.touchscreen.tap(...at); await steps(t, 8); assert.equal(await beads(t), 3, 'the first touch only shows'); assert.match(await t.page.evaluate(() => document.querySelector('.g-wheel p').textContent), /Archers/); await t.page.touchscreen.tap(...at); await steps(t, 8); assert.deepEqual(await t.eval((g) => g.builders[0].built.map((b) => b.kind)), ['archer']); assert.deepEqual(await t.eval((g) => g.inputs.touchRects()), [], 'no OK and Cancel buttons on the board'); await t.close()
})
test('starting again while a ring is open leaves nothing behind', async () => {
  const s = await play(`${BOARD} g.builder({ kinds: { archer: {} } })`, { config: CONTROLS, page: { width: 1280, height: 720 } }); await s.run(0.3); await s.page.mouse.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 1)
  await s.eval((g) => { g.restart(0) }); await steps(s, 30); assert.equal(await beads(s), 0); await s.page.mouse.click(...await onPage(s, 2)); await steps(s, 12); assert.equal(await beads(s), 1); await s.page.keyboard.press('Digit1'); await steps(s, 8); assert.equal(await s.eval((g) => g.builders[0].built.length), 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two players at one machine have a ring each; arrows and stick step from plot to plot', async () => {
  const s = await play(`${BOARD} g.state.gold = 400; g.builder({ kinds: { archer: {}, cannon: {} } })`, { config: `${CONTROLS}, players: { min: 2, max: 2 }`, page: { width: 1280, height: 720 } }); await s.run(0.3)
  await s.eval((g) => { g.players.forEach((p, i) => { void g.builders[0].open(g.boards[0].plots[i ? 5 : 3], p) }) }); await steps(s, 10); assert.equal(await s.page.evaluate(() => document.querySelectorAll('.g-wheel').length), 2)
  const press = (i, m) => s.eval((g, [i, m]) => { g.ui.nav.press(m, { hand: 'gamepad', id: 'pad:' + i }, false, g.players[i]) }, [i, m]); await s.eval((g) => { document.querySelectorAll('.g-wheel').forEach((w, i) => g.ui.nav.focus(w.querySelectorAll('button')[i ? 1 : 0])) }); await press(1, 'ok'); await steps(s, 4); assert.deepEqual(await s.eval((g) => g.builders[0].built.map((b) => b.kind)), ['cannon']); assert.equal(await s.page.evaluate(() => document.querySelectorAll('.g-wheel').length), 1); await press(0, 'ok'); await steps(s, 4); assert.equal(await s.eval((g) => g.builders[0].built.length), 2)
await s.close()
  const t = await play(`${BOARD} (g as any).pk = g.picker({ from: 'plot', pick: (e) => { g.state.got = board.plots.indexOf(e) } })`, { config: CONTROLS }); await t.run(0.2)
  const way = await t.eval(async (g) => { const p = g.player, out = [], go = async (x, y) => { p.input.set({ move: [x, y] }); await __geco.run(0.05); p.input.set({ move: [0, 0] }); await __geco.run(0.05); out.push(g.pk.hovered && [g.pk.hovered.pos.x, g.pk.hovered.pos.z]) }; await go(1, 0); await go(1, 0); await go(-1, 0); await go(0, 1); p.input.set({ press: ['confirm'] }); await __geco.run(0.05); return [out, g.state.got] })
  assert.ok(way[0].every(Boolean)); assert.ok(way[0][1][0] < way[0][0][0], 'to the right on the screen is -X'); assert.ok(way[0][2][0] > way[0][1][0]); assert.ok(way[0][3][1] > way[0][2][1]); assert.ok(way[1] >= 0); assert.deepEqual(await t.errors(true), []); await t.close()
})
test('kinds of your own: stages, numbers in proportion, refusals, income, a grid; mistakes name the way out', async () => {
  const s = await play(`const grid = g.grid({ cols: 5, rows: 4, cell: 2 }); g.state.coins = 300; const box = g.model((m) => { m.box(1).at(0, 0.5) }); const b = g.builder({ on: grid, purse: 'coins', can: (c) => c.r > 0 || 'Too wet', kinds: { hut: { model: box, cost: 40, earns: [5, 2], stages: [{ cost: 60, earns: [12, 2] }] }, strong: { like: 'archer', cost: 100, turret: { damage: 18 } }, tent: { model: () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), needs: () => 'Needs a hut' } } }); (g as any).b = b; (g as any).q = grid`, { config: CONTROLS }); await s.run(0.1)
  const r = await s.eval(async (g) => { const { b, q } = g, a = b.build(q.at(0, 0), 'hut'), h = b.build(q.at(1, 1), 'hut'), twice = b.build(q.at(1, 1), 'hut'), t = b.build(q.at(2, 2), 'tent'), early = b.upgrade(h); await __geco.run(1.2); const piece = q.at(1, 1).piece === h, up = b.upgrade(h); await __geco.run(4.05); return { a: !a, twice: !twice, t: !t, early, piece, up, coins: g.state.coins, steps: b.kinds.strong.stages.map((x) => x.turret.damage), stage: h.stage } })
  assert.deepEqual([r.a, r.twice, r.t, r.early, r.piece, r.up, r.stage], [true, true, true, false, true, true, 2]); assert.equal(r.coins, 300 - 40 - 60 + 12); assert.deepEqual(r.steps, [18, 26, 36]); await s.close()
  for (const [code, says] of [[`g.builder({ kinds: { archr: {} } })`, /archr has no model.*like/s], [`g.builder({ kinds: { a: { like: 'canon' as any } } })`, /cannon/], [`${BOARD} g.siege({ waves: ['8 grunts'] })`, /grunt/], [`g.siege()`, /no road/], [`${BOARD} g.siege({ foes: { x: { hp: 3 } } })`, /no look/], [`g.board({ size: [2, 2] })`, /out of range/], [`g.board({ biome: 'medow' as any })`, /meadow/], [`g.scatter('oak', { count: 2 }); g.board()`, /first/]]) { const e = await play(code, { config: CONTROLS }); assert.match((await e.errors()).join('\n'), says, code); await e.close() }
})
test('a siege: order, calling early, armour, splitting, healing, lives, losing with advice', async () => {
  const s = await play(`${BOARD} g.state.gold = 0; const siege = g.siege({ level: 'normal', lives: 6, calm: 10, waves: ['2 grunt, 1 runner', '3 grunt', '1 brute'] }); (g as any).s = siege`, { config: CONTROLS }); await s.run(0.2)
  const r = await s.eval(async (g) => {
    const S = g.s, out = {}; S.call(); const again = S.call(); await __geco.run(4); out.first = S.foes.map((f) => f.data.kind); out.again = again; for (const f of [...S.foes]) f.hurt(999, { force: true }); await __geco.run(0.3); out.clear = S.next < 10 && S.next > 9; out.paid = g.state.gold; const b = S.bonus; S.call(); out.bonus = g.state.gold - out.paid - b
    const t = S.spawn('shell', 0, 5); t.hurt(10); out.armour = +(t.maxHp - t.hp).toFixed(2); t.hurt(10, { kind: 'magic' }); out.magic = +(t.maxHp - t.hp).toFixed(2); S.spawn('slime', 0, 6).hurt(9999); out.split = S.foes.filter((f) => f.alive && f.data.kind === 'swarm').length; const g1 = S.spawn('ghost', 0, 5); out.slow = g1.afflict('slow'); t.hurt(30, { kind: 'magic' }); const low = t.hp; S.spawn('healer', 0, 5); await __geco.run(2.2); out.healed = t.hp > low;     const lives = g.state.lives, k = S.spawn('brute', 0, S.roads[0].length - 1.5); await __geco.run(2.5); out.harm = lives - g.state.lives; out.gone = !k.alive; await __geco.run(40); out.over = [g.over, g.won, S.ended]; out.text = S.advice(); return out
  })
  assert.deepEqual(r.first, ['grunt', 'grunt', 'runner']); assert.equal(r.again, false); assert.ok(r.clear); assert.equal(r.paid, 6 * 3 + 10); assert.equal(r.bonus, 0); assert.equal(r.armour, 3.5); assert.equal(r.magic, 13.5); assert.equal(r.split, 3); assert.equal(r.slow, false); assert.ok(r.healed); assert.equal(r.harm, 2); assert.ok(r.gone); assert.deepEqual(r.over, [true, false, true]); assert.match(r.text, /Most got through/); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('the computer can play it: a careful builder wins, nobody building loses', async () => {
  const code = `${BOARD} g.builder({ kinds: { archer: {}, cannon: {}, mage: {} } }); g.siege({ level: 'easy', waves: 4 })`, s = await play(code, { config: CONTROLS }); await s.run(0.2)
  const waves = await s.eval((g) => g.sieges[0].waves.map((w) => w.foes)); assert.equal(waves.length, 4); assert.ok(waves[3].some(([k]) => ['warlord', 'drake'].includes(k)), 'a boss at the end')
  const won = await s.eval(async (g) => { const B = g.builders[0], P = g.boards[0].plots; g.state.gold = 900; [2, 3, 1, 0].forEach((i, n) => B.build(P[i], ['archer', 'mage', 'cannon', 'archer'][n])); await __geco.run(1); for (const b of B.built) B.upgrade(b); for (let i = 0; i < 200 && !g.over; i++) { g.sieges[0].call(); await __geco.run(1) } return [g.over, g.won] }); assert.deepEqual(won, [true, true]); await s.close()
  const lazy = await play(`${BOARD} g.siege({ level: 'normal', lives: 8, calm: 3, waves: ['6 grunt', '9 grunt'] })`, { config: CONTROLS }); await lazy.run(120); assert.deepEqual(await lazy.eval((g) => [g.over, g.won]), [true, false]); await lazy.close()
})
test('dark words on a plate have no shadow, bare words on the picture have one', async () => {
  const s = await play(`g.hud.html('card', '<div style="background:#fff;color:#222;padding:8px">Paper</div>'); g.hud.html('plate', '<b>Dark plate</b>'); g.hud.html('bare', '<b>Bare</b>', { plate: false }); g.hud.html('own', '<div style="background:#fff;color:#222;padding:8px">Mine</div>', { plate: false })`, { page: { width: 640, height: 360 } }); await s.run(0.5)
  assert.deepEqual(await s.page.evaluate(() => [...document.querySelectorAll('.h-html')].map((e) => getComputedStyle(e).textShadow === 'none')), [true, true, false, true]); await s.close()
})

test('every biome has its own hour, plate and undergrowth; streams fall over the rim; a wrong place for a name is told', async () => {
  const hours = new Set(); for (const biome of ['meadow', 'snow', 'volcano']) {
    const s = await play(`g.board({ biome: '${biome}', edge: 'table', name: 'Old Hill', size: [24, 16], paths: [${ROAD}], water: [[[-14, 7], [-9, 5], [-6, 9.5]]], plots: 5 })`, { config: CONTROLS }); await s.run(0.5)
    const r = await s.eval((g) => { const n = {}; g.scene.traverse((o) => { n[o.name] = (n[o.name] ?? 0) + 1 }); return { n, hour: Math.round(g.sky.now.hour) } }); hours.add(r.hour); for (const k of ['board plate', 'board plinth', 'board things', 'board falls']) assert.equal(r.n[k], 1, `${biome}: ${k}`); assert.ok(r.n.puppets > 5); assert.deepEqual(await s.errors(true), []); await s.close()
  } assert.equal(hours.size, 3)
  const t = await play(`g.board({ edge: 'sea', name: 'Old Hill' })`, { config: CONTROLS }); assert.match((await t.errors(true)).join('\n'), /edge: 'table'/)
})
test('a press beside an open ring closes it and does what it hit: Start, pause', async () => {
  for (const [what, done] of [['.g-siege button:not(.p)', (g) => g.sieges[0].n === 1], ['.ui-pause', (g) => !!g.ui.shell.pausing]]) for (const device of [undefined, 'phone']) {
    const s = await play(`${BOARD} g.builder({ kinds: { archer: {}, cannon: {} } }); g.siege({ waves: 3 })`, { config: CONTROLS, device, page: device ? undefined : { width: 1280, height: 720 } }); await s.run(0.5); await s.eval((g) => { void g.builders[0].open(g.boards[0].plots[3]) }); await steps(s, 24); assert.equal(await beads(s), 2)
    const at = await s.page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, what); if (device) await s.page.touchscreen.tap(...at); else await s.page.mouse.click(...at); await steps(s, 12); assert.equal(await beads(s), 0); assert.ok(await s.eval(done), `${what} on ${device ?? 'computer'}`); await s.close()
  }
})
