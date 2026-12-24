// The rhythm of hunters in the look horror: a sign, a visit, peace; one at a time; and somebody clumsy gets through.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'
const MAP = `g.level('#########################\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#.......#.......#.......#\\n####+#######+#######+####\\n#.......................#\\n#.......................#\\n####+#######+#######+####\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#.......#.......#.......#\\n#########################', { style: 'asylum', dress: 0 })`
const HOUSE = `const l = ${MAP}, S = g.state; S.log = []; S.most = 0; const hero = S.hero = g.character('real_nurse_f', { pos: l.at(4, 2), control: true, camera: 'first', hp: 100, speed: 3.4 }); S.at = (c, r) => l.at(c, r)
  const foe = (at, brain) => g.character('real_gaunt', { pos: at, hp: 200, team: 'foe', tag: 'enemy', brain }); S.a = foe(l.at(20, 9), { kind: 'hunter', damage: 30, ...S.more }); S.b = foe(l.at(12, 9), { kind: 'melee', damage: 30 })
  g.on('hunt', (what, e) => S.log.push([what, +g.time.toFixed(1), e === S.a ? 'a' : 'b'])); hero.on('hurt', () => S.log.push(['hurt', +g.time.toFixed(1)])); hero.on('death', () => { S.log.push(['death', +g.time.toFixed(1)]) })
  g.update(() => { S.most = Math.max(S.most, g.ai.brains.filter((b) => b.level === 'alert').length); if (S.first === undefined && g.ai.brains.some((b) => b.level === 'alert')) S.first = g.time }); `
const config = (d = 'Normal') => `look: 'horror', controls: ['interact', 'sprint', 'light'], menu: { options: { difficulty: ['Easy', 'Normal', 'Hard'] } }`

test('somebody clumsy reaches the third room in four of five rounds, and hunters come one at a time', async () => {
  let through = 0; const told = []
  for (let seed = 1; seed <= 5; seed++) {
    const s = await play(`${HOUSE} S.rooms = 0
      ;(async () => { const pilot = g.autopilot(g.player); for (const [c, r] of [[4, 3], [12, 2], [20, 2]]) { for (const [x, z] of [[c + 2, r === 3 ? 1 : 3], [c - 2, 2], [c, r]]) { await pilot.goTo(l.at(x, z), { near: 0.8, timeout: 40 }); await g.wait(g.range(5, 9)) } S.rooms++; await g.wait(6) } })()`, { config: config(), tool: { seed } })
    for (let i = 0; i < 16; i++) { await s.run(12); if (await s.eval((g) => g.state.rooms >= 3 || !g.state.hero.alive)) break }
    const r = await s.eval((g) => ({ rooms: g.state.rooms, alive: g.state.hero.alive, most: g.state.most, first: g.state.first ?? 999, log: g.state.log, t: g.time })); told.push(`${seed}: rooms ${r.rooms} ${r.alive ? 'alive' : 'dead'} ${r.t.toFixed(0)} s, first ${r.first.toFixed?.(0)}, ${r.log.map((x) => x.join(' ')).join(', ')}`)
    if (process.env.PACE) console.log(told.at(-1)); if (r.rooms >= 3 && r.alive) through++; assert.ok(r.first > 60, `nobody in the first minute: ${told.at(-1)}`); assert.ok(r.most <= 1, `one at a time: ${told.at(-1)}`); assert.ok(r.log.some((x) => x[0] === 'sign'), `it announces itself: ${told.at(-1)}`)
    assert.deepEqual(await s.errors(), []); await s.close()
  }
  assert.ok(through >= 4, `${through} of 5 came through\n${told.join('\n')}`)
})
test('visits are followed by peace, a blow ends one, and difficulty stretches it', async () => {
  const run = async (level, seconds) => {
    const s = await play(`${HOUSE} hero.on('death', () => {}); g.update(() => { if (hero.hp < 70) hero.hp = 100 })
      ;(async () => { const pilot = g.autopilot(g.player); for (;;) for (const [x, z] of [[4, 2], [12, 6], [12, 2], [20, 2], [20, 6], [4, 6], [4, 9], [12, 9]]) { await pilot.goTo(l.at(x, z), { near: 0.8, timeout: 40 }); await g.wait(g.range(3, 8)) } })()`, { config: config(), tool: { seed: 3, params: {} } })
    await s.eval((g, v) => { g.ai.skill = v }, level); for (let t = 0; t < seconds; t += 30) await s.run(30)
    const log = await s.eval((g) => g.state.log), most = await s.eval((g) => g.state.most); assert.deepEqual(await s.errors(), []); await s.close(); return { log, most }
  }
  const [normal, hard] = await Promise.all([run(0.5, 360), run(0.8, 360)]), of = (r, what) => r.log.filter((x) => x[0] === what); if (process.env.PACE) console.log(normal.log.join(' | '), '\nHARD', hard.log.join(' | '))
  for (const [r, k] of [[normal, 1], [hard, 0.6]]) {
    assert.ok(r.most <= 1); assert.ok(of(r, 'visit').length >= 3, 'they do come'); assert.ok(of(r, 'hurt').length >= 1, 'and strike')
    r.log.forEach((x, i) => { if (x[0] !== 'leave') return; const next = r.log.slice(i + 1).find((y) => y[0] === 'sign'); if (next) assert.ok(next[1] - x[1] > 19 * k, `peace after ${x}: ${next}`) })
    for (const h of of(r, 'hurt')) assert.ok(r.log.some((x) => x[0] === 'leave' && x[1] >= h[1] && x[1] < h[1] + 2), `it goes after its blow at ${h[1]}`)
  }
  assert.ok(of(hard, 'sign').length > of(normal, 'sign').length, `more on Hard: ${of(hard, 'sign').length}, ${of(normal, 'sign').length}`)
})
test('a calm hunter with somebody in its only doorway neither treads on the spot nor stands there like a statue, and harms nobody before its time', async () => {
  for (const [seed, who, room] of [[1, 'real_gaunt', '#.....##'], [2, 'real_husk', '#.....##'], [3, 'real_gaunt', '#..#####']]) {
    const s = await play(`const l = g.level(['########', '${room}', '${room}', '${room}', '##+#####', '#......#', '#......#', '########'].join('\\n'), { style: 'asylum', dress: 0 }), S = g.state; const hero = S.hero = g.character('real_nurse_f', { pos: l.at(2, 4), control: true, camera: 'first', hp: 100 }); S.it = g.character('${who}', { pos: l.at(1, 1), hp: 200, team: 'foe', tag: 'enemy', brain: 'melee' })`, { config: config(), tool: { seed } })
    const r = await s.eval(async (g) => {
      const { it, hero } = g.state, at = hero.pos.clone(), was = [], out = { treads: 0, stands: 0, path: 0, close: 0 }; let treads = 0, stands = 0; g.player.input.set({ move: [0, 1] }); await window.__geco.run(0.05); g.player.input.set({ move: [0, 0] })
      for (let i = 0; i < 550; i++) { await window.__geco.run(0.1); hero.pos.copy(at); const p = it.pos.clone(), q = was[0] ?? p; was.push(p); if (was.length > 10) was.shift(); out.path += p.distanceTo(was.at(-2) ?? p); if (it.dist(hero) < 2.6) out.close += 0.1; const on = it.legs.moving; treads = on && was.length > 9 && p.distanceTo(q) < 0.3 ? treads + 0.1 : 0; stands = on ? 0 : stands + 0.1; out.treads = Math.max(out.treads, treads); out.stands = Math.max(out.stands, stands) }
      return { ...out, level: it.brain.level, hp: hero.hp, t: g.time }
    }), what = `${who}, seed ${seed}: ${JSON.stringify(r)}`; if (process.env.PACE) console.log(what)
    assert.ok(r.treads < 1.7, `walks on the spot: ${what}`); assert.ok(r.stands < 9, `stands still: ${what}`); assert.ok(r.path > 15, `goes about: ${what}`); assert.ok(r.close < 12, `leaves them room: ${what}`); assert.deepEqual([r.level, r.hp], ['calm', 100], what); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('relentless knows no mercy, hunts brings the rhythm elsewhere, waves do not wait', async () => {
  const at = (look, brain, more = '') => play(`g.plane({ size: [80, 0, 80] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 1e5 }); ${more || `g.state.it = g.character('real_gaunt', { pos: [0, 9], rot: Math.PI, hp: 99, team: 'foe', brain: ${brain} })`}`, { config: `look: '${look}'` })
  const level = async (s) => { await s.run(4); const v = await s.eval((g) => g.ai.brains.map((b) => b.level)); assert.deepEqual(await s.errors(), []); await s.close(); return v }
  assert.deepEqual(await level(await at('horror', `{ kind: 'melee', relentless: true }`)), ['alert']); assert.deepEqual(await level(await at('horror', `'melee'`)), ['calm'])
  assert.deepEqual(await level(await at('neon', `'melee'`)), ['alert']); assert.deepEqual(await level(await at('neon', `{ kind: 'melee', hunts: true }`)), ['calm'])
  assert.ok((await level(await at('horror', '', `g.waves([{ enemies: '2 real_husk' }], { at: [[0, 9], [3, 9]], spawn: (n, p) => g.character(n, { pos: p, hp: 9, team: 'foe', tag: 'enemy', brain: 'melee' }) })`))).every((x) => x === 'alert'))
})
test('a scene that grows dark in the middle calls nobody off; guards and guns act on what they see in every look', async () => {
  const s = await play(`g.plane({ size: [80, 0, 80] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, hp: 1e5 }); for (const x of [-3, 0, 3]) g.character('orc', { pos: [x, 9], rot: Math.PI, hp: 1e5, tag: 'enemy', brain: 'melee' })
    g.after(1, () => { g.look('horror'); g.character('real_gaunt', { pos: [0, 12], rot: Math.PI, hp: 1e5, tag: 'enemy', team: 'enemy', brain: 'melee' }) }); g.on('hunt', () => { g.state.hunt = true }); void hero`, { config: `look: 'cinematic'` })
  await s.eval((g) => { g.player.input.set({ move: [0.2, 0] }) }); await s.run(9); assert.deepEqual(await s.eval((g) => [g.ai.brains.map((b) => b.level), g.state.hunt, g.state.hero.hp < 1e5]), [['alert', 'alert', 'alert', 'alert'], undefined, true]); assert.deepEqual(await s.errors(), []); await s.close()
  const t = await play(`g.plane({ size: [80, 0, 80] }); g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, hp: 1e5 }); g.character('real_guard_m', { pos: [-4, 8], rot: Math.PI, hp: 90, team: 'foe', brain: { kind: 'guard', sight: 14, notice: 0.5 } }); const r = g.character('real_soldier_m', { pos: [4, 8], rot: Math.PI, hp: 90, team: 'foe', brain: 'melee' }); (r as any).arm('rifle')
    g.character('real_husk', { pos: [0, 12], rot: Math.PI, hp: 90, team: 'foe', brain: 'melee' })`, { config: `look: 'horror'` })
  await t.eval((g) => { g.player.input.set({ move: [0.1, 0] }) }); await t.run(5); assert.deepEqual(await t.eval((g) => g.ai.brains.map((b) => b.level)), ['alert', 'alert', 'calm']); assert.deepEqual(await t.errors(), []); await t.close()
})
test('nobody comes nearer to the eye than three quarters of a metre, not even dead', async () => {
  for (const [who, kind] of [['real_gaunt', 'melee'], ['real_hound', 'swarm'], ['real_husk', 'zombie'], ['real_brute', 'hunter'], ['real_guard_m', 'melee']]) {
    const s = await play(`g.plane({ size: [80, 0, 80] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 1e6 }); g.state.it = g.character('${who}', { pos: [0, 4], rot: Math.PI, hp: 99, team: 'foe', brain: { kind: '${kind}', sight: 12, relentless: true, range: 1.2 } }); g.state.hits = 0; hero.on('hurt', () => g.state.hits++); hero.speed = 3; g.update(() => { if (g.state.push) hero.move({ x: 0, z: 1 }) })`, { config: `look: 'horror', controls: ['interact']` })
    const near = (seconds) => s.eval(async (g, sec) => { const V = new g.scene.position.constructor(); let body = 9, hand = 9; for (let i = 0; i < sec * 20; i++) { await window.__geco.run(0.05); g._frame(1 / 60, 1, true); const eye = g.player.camera.three.position; g.state.it._ob.updateMatrixWorld(true); g.state.it._ob.traverse((b) => { if (!b.isBone) return; const d = V.setFromMatrixPosition(b.matrixWorld).distanceTo(eye); if (/arm|hand|finger|thumb|index|middle|ring|pinky|paw|elbow|wrist/i.test(b.name)) hand = Math.min(hand, d); else body = Math.min(body, d) }) } return [+body.toFixed(2), +hand.toFixed(2), g.state.hits] }, seconds)
    const alive = await near(7); await s.eval((g) => { g.state.it.hp = 1; g.state.it.hurt(9, { from: g.state.hero }) }); const dead = await near(1.5); if (process.env.PACE) console.log(who, kind, alive, dead)
    assert.ok(alive[0] >= 0.72, `${who}: body ${alive[0]} m`); assert.ok(dead[0] >= 0.72, `${who} dead: ${dead[0]} m`); assert.ok(alive[2] > 0, `${who} still strikes`); assert.deepEqual(await s.errors(), []); await s.close()
  }
})
test('a hit only stops the ring for a moment, and what was reached stays', async () => {
  const s = await play(`g.plane({ size: [40, 0, 40] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); const box = g.box({ pos: [0, 1.4], size: [0.5, 1, 0.3] }); g.state.n = 0; g.use(box, { label: 'Pull', hold: 2, run: () => { g.state.n++ } })`, { config: `look: 'horror', controls: ['interact']` })
  const n = () => s.eval((g) => g.state.n), down = (v) => s.page.keyboard[v ? 'down' : 'up']('KeyE'); await s.run(0.3); await down(true); await s.run(1.5); await s.eval((g) => { g.state.hero.hurt(8) }); await s.run(0.4); assert.equal(await n(), 0); await s.run(0.8); assert.equal(await n(), 1, 'goes on after the blow')
  await s.run(3); assert.equal(await n(), 1, 'once for each press'); await down(false); await s.run(0.1); await down(true); await s.run(1.5); await down(false); await s.run(6); await down(true); await s.run(0.7); assert.equal(await n(), 2, 'kept'); await down(false)
  await s.run(0.1); await down(true); await s.run(1.5); await down(false); await s.run(11); await down(true); await s.run(0.9); assert.equal(await n(), 3, 'kept, however long somebody was driven off'); assert.deepEqual(await s.errors(), []); await s.close()
})
const SCREEN = `g.plane({ size: [60, 0, 60] }); const hero = g.state.hero = g.character('soldier_m', { pos: [0, 0], control: true, camera: 'first', hp: 100 }); g.state.n = 1; g.hud.goal('Find the *key*'); g.hud.count('bottles', { value: () => g.state.n, icon: 'star' }); g.hud.count('coins', { value: () => 3, icon: 'coin', keep: true }); g.hud.bar('health', hero); `
test('a calm screen: things show when they change, with Tab, or when the game keeps them', async () => {
  const s = await play(SCREEN, { config: `look: 'horror', controls: ['interact']` }), rests = () => s.eval((g) => ['goal', 'bottles', 'coins', 'health'].map((id) => g.hud.items.get(id).el.classList.contains('ui-rest')))
  await s.run(1); assert.deepEqual(await rests(), [false, false, false, false]); await s.run(7); assert.deepEqual(await rests(), [true, true, false, true]); await s.eval((g) => { g.state.n = 2; g.state.hero.hurt(20) }); await s.run(0.3); assert.deepEqual(await rests(), [true, false, false, false])
  await s.run(6); await s.page.keyboard.down('Tab'); await s.run(0.2); assert.deepEqual(await rests(), [false, false, false, false]); await s.page.keyboard.up('Tab'); await s.run(0.2); assert.deepEqual(await rests(), [true, true, false, true])
  await s.eval((g) => { g.hud.goal('Open the *gate*') }); await s.run(0.3); assert.equal((await rests())[0], false); await s.run(7); assert.equal((await rests())[0], true); await s.run(56); assert.equal((await rests())[0], false, 'lost for a minute')
  await s.eval((g) => { void g.hud.banner('The Cellar') }); await s.run(0.2); assert.equal(await s.eval(() => [!!document.querySelector('.ui-banner'), document.querySelector('.ui-place')?.textContent].join()), 'false,The Cellar'); await s.eval((g) => { g.hud.calm = false }); await s.run(0.2); assert.deepEqual(await rests(), [false, false, false, false])
  const cap = () => s.eval(() => { const c = document.querySelector('.ui-caps'); return `${c?.textContent ?? ''}|${c?.dataset.at ?? ''}` }), sound = (name, side, back) => s.eval((g, [n, a, b]) => { const h = g.state.hero, y = g.player.camera.yaw; g.sfx(n, { at: [h.pos.x + Math.cos(y) * a - Math.sin(y) * b, h.pos.z - Math.sin(y) * a - Math.cos(y) * b] }) }, [name, side, back])
  await sound('growl', 6, 0); await sound('break_glass', -6, 0); await s.run(0.2); assert.equal(await cap(), '[growling]|left'); await s.run(1.7); assert.equal((await cap())[0], '|'); await sound('growl', 6, 0); await s.run(0.1); assert.equal((await cap())[0], '|', 'not again so soon'); await sound('break_glass', 0, 6); await s.run(0.1); assert.equal(await cap(), '[glass breaks]|behind'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('touch buttons come when there is something to do with them, and How to play fits a phone', async () => {
  const s = await play(`${SCREEN} g.update(() => { if (g.input.pressed('throw')) g.state.n-- })`, { device: 'phone', config: `look: 'horror', controls: ['fire', 'aim', 'reload', 'next', 'throw', 'light', 'sprint', 'crouch', 'interact', 'journal', 'map'], menu: { howto: 'He hears you. Walk and hide. Hold [sprint] to hold your breath. The keys lie where he sleeps.' }` })
  const there = () => s.eval((g) => { const t = g.inputs.devices.touch; return t.buttons.filter((b) => t.there(b) || b.fold).map((b) => b.a.name).filter((n) => n !== '$more').sort().join(' ') }); await s.eval((g) => { g.state.n = 0; g.inputs.devices.touchers[0] ??= g.player }); await s.page.touchscreen.tap(300, 200); await s.run(0.8)
  assert.equal(await there(), 'crouch'); await s.eval((g) => { g.state.hero.torch(); g.state.n = 2 }); await s.run(0.6); assert.equal(await there(), 'crouch light throw'); await s.eval((g) => { g.state.hero.arm('pistol') }); await s.run(0.6); assert.equal(await there(), 'aim crouch fire light reload throw')
  assert.deepEqual(await s.errors(), []); await s.close()
  for (const [width, height] of [[844, 390], [667, 375], [390, 844]]) {
    const s = await play(SCREEN, { device: 'phone', page: { width, height }, config: `look: 'horror', controls: ['fire', 'aim', 'reload', 'next', 'throw', 'light', 'sprint', 'crouch', 'interact', 'journal', 'map'], menu: { howto: 'He hears you. Walk and hide. Hold [sprint] to hold your breath. The keys lie where he sleeps.' }` })
    await s.run(0.3); await s.eval((g) => { g.ui.shell.pause() }); await s.page.getByText('How to play').first().click(); await s.page.waitForSelector('.ui-how-parts'); await s.page.waitForFunction(() => { const b = document.querySelector('.ui-how-parts').parentElement; return b.clientHeight > 50 && b.scrollHeight <= b.clientHeight + 2 }, null, { timeout: 8000 }); await s.close()
  }
})
