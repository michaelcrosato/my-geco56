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
  assert.equal(await s.eval((g) => g.missions.won('The bell')), 1); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('whoever fails is asked once and begins again: at the start, with what they had, and as if the first try had never been', async () => {
  const s = await play(`${YARD} hero.arm('pistol', { ammo: 30 }); S.at = [0, 0]; S.gun = hero.gun; S.gun.loaded = 6; S.scene = g.scene.uuid; S.ticks = 0; S.tries = 0
    S.run = g.mission('Night delivery', async (m) => {
      S.tries++; g.box({ pos: [3, 0.5, 3], size: 1, tag: 'crate' }); g.update(() => { S.ticks++ }); g.on('ping', () => S.log.push(m.tries)); g.after(6, () => S.log.push('late')); m.limit(5); m.pay(30); m.goal('Bring it to the pier', { at: [0, 30] }); await m.near([0, 30], 4)
    }); S.run.then((won) => S.log.push(won))`, CONFIG)
  await s.run(1); await s.eval((g) => { const h = g.state.hero; h.pos.set(9, 0, 9); h.hp = 20; h.gun.loaded = 0; g.state.old = g.find('crate') }); assert.equal(await s.eval((g) => g.state.money), 80); assert.ok(await s.eval((g) => g.hud.items.has('$mission1')), 'a clock')
  await s.run(4.2); assert.ok(await until(s, (g) => !!g.ui.nav.top), 'a panel'); assert.match(await s.eval((g) => g.ui.nav.top.el.textContent), /Night delivery.*Time is up\..*Try again.*Leave it/); assert.equal(await s.eval((g) => g.missions.list.length), 1)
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
    await: () => g.mission('A', async (m) => { m.goal('x', { at: [4, 4] }); m.until(() => false) }), later: () => g.mission('B', async (m) => { await m.wait(0.2); void m.near([90, 90]) }), still: () => g.mission('C', async (m) => { g.on('ping', () => m.goal('again')); await m.wait(0.2) }),
    strange: () => g.mission('D', async (m) => { await g.wait(0.3); await m.wait(0.1) }), nothing: () => { try { g.mission('E') } catch (e) { S.log.push(e.message) } }, own: () => g.mission('F', async (m) => { try { m.own(undefined) } catch (e) { S.log.push(e.message) } await m.wait(0.1) }),
    goal: () => { try { g.hud.goal('Go', { at: undefined }) } catch (e) { S.log.push(e.message) } }, guide: () => { try { g.guide(undefined) } catch (e) { S.log.push(e.message) } }, throws: () => g.mission('G', async (m) => { await m.wait(0.1); null.x }), option: () => { try { g.mission('H', async () => {}, { retries: 3 }) } catch (e) { S.log.push(e.message) } } }`, CONFIG)
  for (const k of ['await', 'later', 'still', 'strange', 'nothing', 'own', 'goal', 'guide', 'throws', 'option']) { await s.eval((g, k) => { void g.state.tries[k]() }, k); await s.run(0.6) } await s.eval((g) => g.emit('ping')); await s.run(0.1)
  const said = [...await s.errors(true), ...await s.eval((g) => g.state.log)].join('\n'); for (const x of [/mission "A" came to its end while it still waited.*\n.*await in front of m\.until/, /mission "B" came to its end while it still waited/, /mission "C" is over, but something that began in it still calls m\.goal\(\).*\n.*m\.own\(g\.on/, /mission "D" waited for something without m.*\n.*m\.wait\(2\) for g\.wait/, /g\.mission\(\) needs a name and a script/, /m\.own\(undefined\) has nothing to own/, /at is undefined\.\n.*Make the thing first/, /g\.guide\(undefined\): there is nothing to lead to/, /mission "G".*null/, /unknown option "retries".*\n.*retry/]) assert.match(said, x)
  assert.equal(await s.eval((g) => g.missions.list.length), 0); await s.close()
})
test('what fails again as soon as it begins is not asked about for ever, and g.lose() in a mission is told about', async () => {
  const s = await play(`${YARD} S.van = g.box({ pos: [4, 0.5, 4], size: 1, hp: 10 }); S.run = g.mission('Van', async (m) => { m.fail(() => !S.van.alive, 'The van is gone.'); await m.wait(60) })`, CONFIG)
  await s.run(1); await s.eval((g) => g.state.van.die()); await s.run(0.5); await answer(s, 'again'); await s.run(0.5); assert.equal(await s.eval((g) => g.missions.list.length), 0); assert.match((await s.errors(true)).join('\n'), /fails again as soon as it begins: The van is gone.*\n.*Make it in the script/)
  await s.eval((g) => { g.state.hero.on('death', () => g.lose()); g.mission('Last', async (m) => { await m.wait(60) }) }); await s.run(0.3); await s.eval((g) => g.state.hero.die()); await s.run(0.3); assert.match((await s.errors(true)).join('\n'), /ended the round with g\.lose\(\).*\n.*if \(!g\.missions\.now\) g\.lose\(\)/); assert.equal(await s.eval((g) => g.missions.list.length), 0); await s.close()
})
