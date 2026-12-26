// Missions, guides and lessons: what they show, how they fail and begin again, and that nothing of them stays behind.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const YARD = `g.plane({ size: 200, mat: '#6f9a55' }); const hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }), S = g.state; S.hero = hero; S.log = []; g.state.money = 50; `
const CONFIG = { config: `controls: ['jump', 'sprint', 'interact', 'attack']` }
const until = (s, fn, arg, most = 20) => s.eval(async (g, [fn, arg, most]) => { const f = new Function('g', 'a', `return (${fn})(g, a)`); for (let t = 0; t < most; t += 0.1) { const v = f(g, arg); if (v) return v; await window.__geco.run(0.1) } return false }, [String(fn), arg ?? null, most])
/** Answers the panel that asks whether to try again. */
const answer = async (s, id) => { assert.ok(await until(s, (g) => !!g.ui.nav.top?.el.querySelector('[data-id="again"]')), 'it asks'); await s.eval((g, id) => { g.ui.nav.top.el.querySelector(`[data-id="${id}"]`).click() }, id); await s.run(0.1); await s.run(1.2) }

test('a mission reads from top to bottom, leads there, pays, and leaves nothing behind but what it made to stay', async () => {
  const s = await play(`${YARD} g.hud.goal('Find the way home', () => '1 / 2'); S.bell = g.box({ pos: [0, 0.5, 8], size: 1, tag: 'bell' })
    S.run = g.mission('The bell', async (m) => {
      const crate = m.own(g.box({ pos: [3, 0.5, 3], size: 1, tag: 'crate' })); g.box({ pos: [6, 0.5, 3], size: 1, tag: 'bridge' }); m.own(() => S.log.push('put right')); g.hud.bar('mill', { value: () => 1 })
      m.goal('Go to the bell', { at: S.bell }); const who = await m.near(S.bell, 2.5); S.log.push(who === hero ? 'near' : 'who?'); m.goal('Wait', { value: () => 'now' }); await m.wait(1); m.pay(200, 'Bell')
      S.log.push(await m.until(() => 'yes'), await m.until(() => false, 0.5), await m.wait(Promise.resolve(7)))
    }); S.run.then((won) => S.log.push(won))`, CONFIG)
  await s.run(0.4); const look = () => s.eval((g) => ({ goal: g.hud.given?.text, at: g.guide.now?.at()?.tags && [...g.guide.now.at().tags][0], r: g.guide.now?.reach(g.guide.now.at()), n: ['crate', 'bridge'].map((t) => g.count(t)), bar: g.hud.items.has('mill'), log: g.state.log, money: g.state.money, on: g.missions.list.length }))
  assert.deepEqual(await look(), { goal: 'Go to the bell', at: 'bell', r: 2.5, n: [1, 1], bar: true, log: [], money: 50, on: 1 })
  await s.eval((g) => { g.state.hero.pos.set(0, 0, 6) }); await s.run(0.2); assert.equal((await look()).goal, 'Wait'); await s.run(2)
  assert.deepEqual(await look(), { goal: 'Find the way home', at: undefined, r: undefined, n: [0, 1], bar: false, log: ['near', 'yes', false, 7, 'put right', true], money: 250, on: 0 })
  assert.equal(await s.eval((g) => g.missions.won('The bell')), 1)
  await s.eval((g) => { g.mission('Own words', async (m) => { m.goal('A', { at: [9, 9] }); await m.wait(0.3) }); g.after(0.1, () => g.hud.goal('What the game says')) }); await s.run(0.6); assert.equal((await look()).goal, 'What the game says', 'what the game has put there since stays'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whoever fails is asked once and begins again: at the start, with what they had, and as if the first try had never been', async () => {
  const s = await play(`${YARD} hero.arm('pistol', { ammo: 30 }); S.at = [0, 0]; S.gun = hero.gun; S.gun.loaded = 6; S.scene = g.scene.uuid; S.ticks = 0; S.tries = 0
    S.run = g.mission('Night delivery', async (m) => {
      S.tries++; g.box({ pos: [3, 0.5, 3], size: 1, tag: 'crate' }); g.update(() => { S.ticks++ }); g.on('ping', () => S.log.push(m.tries)); g.after(6, () => S.log.push('late')); m.limit(5); m.pay(30); m.goal('Bring it to the pier', { at: [0, 30] }); await m.near([0, 30], 4)
    }); S.run.then((won) => S.log.push(won))`, CONFIG)
  await s.run(1); await s.eval((g) => { const h = g.state.hero; h.pos.set(9, 0, 9); h.hp = 20; h.gun.loaded = 0; g.state.old = g.find('crate') }); assert.equal(await s.eval((g) => g.state.money), 80); assert.ok(await s.eval((g) => g.hud.items.has('$mission1')), 'a clock')
  await s.run(4.2); assert.ok(await until(s, (g) => !!g.ui.nav.top), 'a panel'); assert.equal(await s.eval(() => document.querySelectorAll('.ui-strip').length), 0, 'its name, that waited while the last seconds were counted, is not said any more'); assert.match(await s.eval((g) => g.ui.nav.top.el.textContent), /Night delivery.*Time is up\..*Try again.*Leave it/); assert.equal(await s.eval((g) => g.missions.list.length), 1)
  const t = await s.eval((g) => [g.state.ticks, g.time]); await answer(s, 'again')
  const now = await s.eval((g) => { const h = g.state.hero; g.emit('ping'); return { x: Math.hypot(h.pos.x, h.pos.z) < 0.2, hp: h.hp, shots: h.gun.loaded, same: h.gun === g.state.gun, crates: g.count('crate'), old: g.state.old.alive, money: g.state.money, tries: g.state.tries, scene: g.scene.uuid === g.state.scene, log: g.state.log, goal: g.hud.given.text, clock: g.hud.items.get('$mission1').el.textContent, rate: g.state.ticks } })
  assert.equal(now.rate - t[0] < 90, true, `one loop goes on, not two: ${now.rate - t[0]} steps`); delete now.rate; delete now.clock; assert.deepEqual(now, { x: true, hp: 100, shots: 6, same: true, crates: 1, old: false, money: 80, tries: 2, scene: true, log: [2], goal: 'Bring it to the pier' })
  await s.run(4.5); await answer(s, 'leave'); assert.deepEqual(await s.eval((g) => [g.state.log.at(-1), g.count('crate'), g.missions.list.length, g.hud.given ?? null, g.hud.items.has('$mission1'), g.missions.won('Night delivery')]), [false, 0, 0, null, false, 0])
  await s.run(3); assert.ok(!(await s.eval((g) => g.state.log)).includes('late'), 'timers of a try that failed do not go off'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('it fails by a rule, by a word and by the death of the hero, who stands up again; a rule can end', async () => {
  const s = await play(`${YARD} const go = (name, fn, o) => { S.run = g.mission(name, fn, o); S.run.then((won) => S.log.push([name, won, S.run.why])) }
    S.rule = () => go('rule', async (m) => { const off = m.fail(() => S.bad, 'Broken.'); S.off = off; await m.wait(60) }, { retry: false }); S.word = () => go('word', async (m) => { g.after(0.2, () => m.fail('Seen!')); await m.wait(60) }, { retry: false }); S.death = () => go('death', async (m) => { m.goal('Live', { at: [0, 9] }); await m.wait(60) }); S.quit = () => go('quit', async (m) => { await m.wait(0.2); m.quit() }); S.no = () => go('no', async (m) => { await m.wait(0.2); return false })`, CONFIG)
  for (const k of ['rule', 'word']) { await s.eval((g, k) => { g.state.bad = false; g.state[k]() }, k); await s.run(0.1); await s.eval((g) => { g.state.bad = true }); await s.run(0.4) }
  await s.eval((g) => { g.state.bad = false; g.state.rule() }); await s.run(0.1); await s.eval((g) => { g.state.off(); g.state.bad = true }); await s.run(0.3); assert.equal(await s.eval((g) => g.missions.list.length), 1); await s.eval((g) => g.missions.now.quit()); await s.run(0.1)
  await s.eval((g) => { g.state.hero.pos.set(0, 0, 4); g.state.death(); g.state.hero.pos.set(9, 0, 9); g.state.hero.die() }); await s.run(0.5); assert.ok(!await s.eval((g) => !!g.ui.nav.top), 'the fall is seen first'); await s.run(1.5); assert.match(await s.eval((g) => g.ui.nav.top.el.textContent), /You did not make it/)
  await answer(s, 'again'); assert.deepEqual(await s.eval((g) => { const h = g.state.hero; return [h.alive, h.hp, Math.round(h.pos.z), g.over, g.missions.now.tries] }), [true, 100, 4, false, 2])
  await s.eval((g) => { g.state.hero.pos.set(9, 0, 9); g.state.hero.die() }); await s.run(1.8); await answer(s, 'leave'); assert.deepEqual(await s.eval((g) => { const h = g.state.hero; return [h.alive, Math.round(h.pos.z), g.missions.list.length] }), [true, 4, 0])
  for (const k of ['quit', 'no']) { await s.eval((g, k) => g.state[k](), k); await s.run(0.5) }
  assert.deepEqual(await s.eval((g) => g.state.log), [['rule', false, 'Broken.'], ['word', false, 'Seen!'], ['rule', false, ''], ['death', false, 'You did not make it.'], ['quit', false, ''], ['no', false, '']]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('every mistake with a mission says how to mend it', async () => {
  const s = await play(`${YARD} const S2 = S; S.tries = {
    await: () => g.mission('A', async (m) => { m.goal('x', { at: [4, 4] }); m.until(() => false) }), later: () => g.mission('B', async (m) => { await m.wait(0.2); void m.near([90, 90]) }), still: () => g.mission('C', async (m) => { void (async () => { await g.wait(1); m.goal('again'); m.pay(5); m.fail('No'); S.log.push('quiet') })(); await m.wait(0.2) }),
    strange: () => g.mission('D', async (m) => { await g.wait(0.3); await m.wait(0.1) }), nothing: () => { try { g.mission('E') } catch (e) { S.log.push(e.message) } }, own: () => g.mission('F', async (m) => { try { m.own(undefined) } catch (e) { S.log.push(e.message) } await m.wait(0.1) }),
    goal: () => { try { g.hud.goal('Go', { at: undefined }) } catch (e) { S.log.push(e.message) } }, guide: () => { try { g.guide(undefined) } catch (e) { S.log.push(e.message) } }, throws: () => g.mission('G', async (m) => { await m.wait(0.1); null.x }), option: () => { try { g.mission('H', async () => {}, { retries: 3 }) } catch (e) { S.log.push(e.message) } } }`, CONFIG)
  for (const k of ['await', 'later', 'still', 'strange', 'nothing', 'own', 'goal', 'guide', 'throws', 'option']) { await s.eval((g, k) => { void g.state.tries[k]() }, k); await s.run(0.6) } await s.eval((g) => g.emit('ping')); await s.run(0.1)
  const said = [...await s.errors(true), ...await s.eval((g) => g.state.log)].join('\n'); for (const x of [/mission "A" came to its end while it still waited.*\n.*await in front of m\.until/, /mission "B" came to its end while it still waited/, /quiet/, /mission "D" waited for something without m.*\n.*m\.wait\(2\) for g\.wait/, /g\.mission\(\) needs a name and a script/, /m\.own\(undefined\) has nothing to own/, /at is undefined\.\n.*Make the thing first/, /g\.guide\(undefined\): there is nothing to lead to/, /mission "G".*null/, /unknown option "retries".*\n.*retry/]) assert.match(said, x)
  assert.equal(await s.eval((g) => g.missions.list.length), 0); await s.close()
})
test('what fails again as soon as it begins is not asked about for ever, and g.lose() in a mission is told about', async () => {
  const s = await play(`${YARD} S.van = g.box({ pos: [4, 0.5, 4], size: 1, hp: 10 }); S.run = g.mission('Van', async (m) => { m.fail(() => !S.van.alive, 'The van is gone.'); await m.wait(60) })`, CONFIG)
  await s.run(1); await s.eval((g) => g.state.van.die()); await s.run(0.5); await answer(s, 'again'); await s.run(0.5); assert.equal(await s.eval((g) => g.missions.list.length), 0); assert.match((await s.errors(true)).join('\n'), /fails again as soon as it begins: The van is gone.*\n.*Make it in the script/)
  await s.eval((g) => { g.state.hero.on('death', () => g.lose()); g.mission('Last', async (m) => { await m.wait(60) }) }); await s.run(0.3); await s.eval((g) => g.state.hero.die()); await s.run(0.3); assert.match((await s.errors(true)).join('\n'), /ended the round with g\.lose\(\).*\n.*if \(!g\.missions\.now\) g\.lose\(\)/); assert.equal(await s.eval((g) => g.missions.list.length), 0); await s.close()
})
test('what listens, repeats, waits or is shown ends with it, done or not; what it has built stays and works', async () => {
  const s = await play(`${YARD} const n = (k) => () => { S.n[k] = (S.n[k] ?? 0) + 1 }; const ann = S.ann = g.character('villager_f_1', { pos: [2, 2], control: false })
    S.go = (fail) => { S.n = {}; g.mission('Many', async (m) => {
      g.on('ping', n('on')); hero.on('jolt', n('hero')); ann.on('jolt', n('ann')); g.update(n('loop')); g.frame(n('frame')); g.every(0.1, n('every')); g.after(1, n('late')); g.use(ann, { label: 'Ask', run: n('use') }); g.guide([5, 5]); g.hud.marker([9, 9], { icon: 'star' }); g.light({ pos: [0, 3, 0], power: 1 })
      const box = g.box({ pos: [4, 0.5, 0], size: 1, tag: 'box' }); g.use(box, { label: 'Open', run: n('open') }); g.pickup({ shape: 'gem', pos: [12, 0], tag: 'gem', get: n('gem') }); m.own(g.pickup({ shape: 'coin', pos: [0, 14], tag: 'coin' })); await m.wait(0.5); if (fail) m.fail('No')
    }, { retry: false }) }`, CONFIG)
  const jolt = () => s.eval((g) => { for (const e of [g.state.hero, g.state.ann]) e.emit('jolt'); g.emit('ping') }), counts = () => s.eval((g) => ({ ...g.state.n })), left = () => s.eval((g) => ({ uses: g._usable.filter((u) => u.e.alive).map((u) => u.o.label), n: ['box', 'gem', 'coin'].map((t) => g.count(t)), signs: g.ui.huds.flatMap((h) => h.marks.filter((m) => m.alive)).length, lamps: g.render.lamps.filter((l) => !l._looks).length, loops: g.updates.length }))
  const before = await left(); await s.eval((g) => { g.state.go() }); await s.run(0.3); await jolt(); const on = await counts(); assert.deepEqual([on.on, on.hero, on.ann, on.loop > 5, on.every > 1], [1, 1, 1, true, true]); await s.run(0.4)
  const over = await counts(); await jolt(); await s.run(1); assert.deepEqual(await counts(), over); assert.deepEqual(await left(), { uses: ['Open'], n: [1, 1, 0], signs: 0, lamps: before.lamps + 1, loops: before.loops + 1 }, 'the loop of the gem goes on')
  await s.eval((g) => { g.state.hero.pos.set(12, 0, 0) }); await s.run(0.5); assert.deepEqual([(await counts()).gem, (await left()).n[1]], [1, 0], 'what it has laid there can still be taken')
  await s.eval((g) => { g.state.hero.pos.set(0, 0, 0); g.find('box').remove(); g.state.go(true) }); await s.run(0.9); const again = await counts(); await jolt(); await s.run(0.5); assert.deepEqual(await counts(), again); assert.deepEqual(await left(), { uses: [], n: [0, 0, 0], signs: 0, lamps: before.lamps + 1, loops: before.loops }, 'and with the gem its loop'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('jobs run side by side: one is shown, the others wait their turn, and each has its own things, clock and start', async () => {
  const s = await play(`${YARD} S.a = g.mission('Letters', async (m) => { m.limit(40); m.goal('Bring the letters', { at: [0, 30] }); g.box({ pos: [1, 0.5, 1], size: 0.4, tag: 'letter' }); await m.wait(0.5); g.box({ pos: [2, 0.5, 1], size: 0.4, tag: 'letter' }); await m.near([0, 30], 4) })
    hero.pos.set(5, 0, 5); S.b = g.mission('Milk', async (m) => { m.goal('Bring the milk', { at: [30, 0] }); await m.wait(0.5); g.box({ pos: [-1, 0.5, 1], size: 0.4, tag: 'milk' }); m.fail(() => S.spilt, 'It is spilt.'); await m.near([30, 0], 4) }, { retry: false }); S.c = g.mission('Side', async (m) => { m.goal('Beside', { at: [0, -30] }); await m.near([0, -30], 4) }, { follow: false })`, CONFIG)
  const look = () => s.eval((g) => ({ now: g.missions.now?.name ?? null, goal: g.hud.given?.text ?? null, to: g.guide.now?.at()?.toArray().map(Math.round) ?? null, clock: g.hud.items.get('$mission1')?.el.textContent.replace(/\d+$/, '') ?? null, n: ['letter', 'milk'].map((t) => g.count(t)), start: g.state.$checkpoint?.slice(0, 3).map(Math.round) ?? null }))
  await s.run(1); assert.deepEqual(await look(), { now: 'Milk', goal: 'Bring the milk', to: [30, 0, 0], clock: 'Letters0:', n: [2, 1], start: [5, 0, 5] })
  await s.eval((g) => { g.state.spilt = true }); await s.run(0.4); assert.deepEqual(await look(), { now: 'Side', goal: 'Beside', to: [0, 0, -30], clock: 'Letters0:', n: [2, 0], start: [5, 0, 5] }); await s.eval((g) => g.missions.follow(g.state.a)); await s.run(0.2); assert.deepEqual(await look(), { now: 'Letters', goal: 'Bring the letters', to: [0, 0, 30], clock: '0:', n: [2, 0], start: [5, 0, 5] })
  await s.eval((g) => { g.state.hero.pos.set(0, 0, 30) }); await s.run(0.3); assert.equal((await look()).now, 'Side'); await s.eval((g) => { g.state.hero.pos.set(0, 0, -30) }); await s.run(0.3); assert.deepEqual(await look(), { now: null, goal: null, to: null, clock: null, n: [2, 0], start: null }); assert.deepEqual(await s.eval((g) => [g.state.a.won, g.state.b.won, g.state.c.won]), [true, false, true]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whoever sits in a car is found in it, and both stand at the start again; what was moved goes back too', async () => {
  const s = await play(`${YARD} const van = S.van = g.vehicle('car', { pos: [4, 0], hp: 100 }), crate = S.crate = g.box({ pos: [8, 0.5, 8], size: 1, body: 'dynamic' }); g.use(van, { label: 'Drive', when: () => !van.rider, run: (who) => van.enter(who) })
    S.run = g.mission('Van', async (m) => { m.goal('Get in', { at: van }); await m.until(() => van.rider === hero); S.log.push('in'); m.goal('Drive', { at: [0, 60] }); m.fail(() => S.wet, 'It is wet.'); const who = await m.near([0, 60], 8); S.log.push(who === hero, Math.round(hero.dist([0, 60]))) })`, { config: `controls: { ...vehicleControls('car'), interact: true }`, imports: 'vehicleControls' })
  await s.run(0.5); await s.eval((g) => { g.state.van.enter(g.state.hero) }); await s.run(0.3); await s.eval((g) => { g.state.van.pos.set(0, 0, 40); g.state.crate.pos.set(20, 0.5, 20); g.state.wet = true }); await s.run(0.3); await s.eval((g) => { g.state.wet = false }); await answer(s, 'again')
  assert.deepEqual(await s.eval((g) => { const { hero: h, van: v, crate: c } = g.state, r = (p) => [Math.round(p.x), Math.round(p.z)]; return [!!h.parent, r(h.pos), r(v.pos), r(c.pos), g.hud.given.text, v.rider === undefined] }), [false, [0, 0], [4, 0], [8, 8], 'Get in', true])
  await s.eval((g) => { g.state.van.enter(g.state.hero) }); await s.run(0.3); await s.eval((g) => { g.state.van.pos.set(0, 0, 55) }); await s.run(0.3); assert.deepEqual(await s.eval((g) => g.state.log), ['in', 'in', true, 5]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('nobody goes with a boat of the mission they sit on, and whom its script has beaten does not lie there for ever', async () => {
  const s = await play(`${YARD} const foe = S.foe = g.creature('crab', { pos: [8, 0], hp: 10 }); hero.on('remove', () => S.log.push('hero gone'))
    S.run = () => g.mission('Row', async (m) => { const boat = m.own(g.actor('crab', { pos: [3, 0], step: (dt, _i, me) => { me.settle(dt) } })); await m.wait(0.1); boat.enter(hero); await m.wait(0.3); S.on = g.player.entity === boat; foe.die(); await m.wait(0.1) })`, CONFIG)
  await s.eval((g) => { void g.state.run().then((won) => g.state.log.push(won)) }); await s.run(4)
  assert.deepEqual(await s.eval((g) => { const { hero: h, foe, on, log } = g.state; return [on, log, g.entities.includes(h), g.player.entity === h, !!h.parent, g.entities.includes(foe)] }), [true, [true], true, true, false, false]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what its script begins when it hears that something is gone ends with it too; how a body goes away does not', async () => {
  const s = await play(`${YARD} S.n = { early: 0, late: 0 }; const foe = S.foe = g.creature('crab', { pos: [8, 0], hp: 10 }), begin = () => { g.after(0.2, () => { S.n.early++ }); g.after(3, () => { S.n.late++ }) }
    S.run = () => g.mission('Crates', async (m) => {
      const box = g.box({ pos: [4, 0.5, 0], size: 1, hp: 5 }), van = g.vehicle('car', { pos: [0, 6], hp: 5 }), hull = g.box({ pos: [-9, 1, 0], size: 2, hp: 50, body: 'static' }), gun = g.mount(hull, { at: [0, 2, 0], hp: 5 }); box.on('remove', begin); van.on('remove', begin); hull.on('lost', begin); g.on('remove', (e: any) => { if (e === box) begin() })
      await m.wait(0.1); for (const e of [box, van, gun, foe]) e.die(); await m.wait(0.5)
    })`, CONFIG)
  await s.eval((g) => { void g.state.run().then((won) => g.state.log.push(won)) }); await s.run(7); assert.deepEqual(await s.eval((g) => [g.state.log, g.state.n, g.entities.includes(g.state.foe)]), [[true], { early: 4, late: 0 }, false]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('two who share a mission: it fails when both are down, and both stand up at their own place', async () => {
  const s = await play(`g.plane({ size: 200, mat: 'olive' }); S = g.state; S.two = g.players.map((p, i) => g.character('ranger_f', { pos: [i * 4, 0], control: p, hp: 50 })); S.run = g.mission('Both', async (m) => { m.goal('Go', { at: [0, 40] }); S.who = await m.near([0, 40], 3) })`.replace('S = g.state', 'const S: any = g.state'), { config: `controls: ['jump'], players: { min: 2, max: 2, split: true }` })
  await s.run(0.4); await s.eval((g) => { g.state.two[0].pos.set(20, 0, 20); g.state.two[0].die() }); await s.run(2); assert.equal(await s.eval((g) => g.missions.now.now.on), true, 'one goes on alone'); await s.eval((g) => { g.state.two[1].die() }); await s.run(1.8); await answer(s, 'again')
  assert.deepEqual(await s.eval((g) => g.state.two.map((e) => [e.alive, Math.round(e.pos.x), Math.round(e.pos.z)])), [[true, 0, 0], [true, 4, 0]]); await s.eval((g) => { g.state.two[1].pos.set(0, 0, 39) }); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.state.run.won, g.state.who === g.state.two[1]]), [true, true]); assert.deepEqual(await s.eval((g) => g.players.map((p) => p.hud.el.querySelector('.ui-strip')?.textContent)), ['BothDone', 'BothDone'], 'each part of the picture says it'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('somebody else may call it off: the pause menu, the end of the round, another scene', async () => {
  const s = await play(`import { game } from 'geco'\ngame({ title: 'Off', controls: ['jump'], scenes: { play(g) { g.plane({ size: 60, mat: 'olive' }); g.character('ranger_f', { control: true }); (g.session as any).log ??= []; const go = (n: string) => g.mission(n, async (m) => { m.goal(n, { at: [0, 20] }); m.own(() => (g.session as any).log.push(n)); await m.wait(60) }); go('One'); go('Two') }, other(g) { g.plane({ size: 20 }) } } })`, {})
  await s.run(0.3); await s.eval((g) => { g.pause() }); await s.run(0.1); const rows = await s.eval((g) => g.ui.nav.top.el.textContent); assert.match(rows, /Missions/); assert.match(rows, /Give up this mission/); await s.eval((g) => { g.resume(); g.missions.now.quit() }); await s.run(0.2); assert.deepEqual(await s.eval((g) => [g.missions.now.name, g.session.log]), ['One', ['Two']])
  await s.eval((g) => { g.win() }); await s.run(0.3); assert.deepEqual(await s.eval((g) => [g.missions.list.length, g.session.log, g.hud.given ?? null]), [0, ['Two', 'One'], null]); await s.eval((g) => { g.go('play') }); await s.run(0.5); await s.eval((g) => { g.go('other') }); await s.run(0.5); assert.deepEqual(await s.eval((g) => [g.missions.list.length, g.hud.given ?? null, g.guide.now ?? null, g.state.$checkpoint ?? null]), [0, null, null, null]); assert.deepEqual(await s.errors(true), []); await s.close()
})
