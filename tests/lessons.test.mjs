// Lessons: one thing after the other, each until it is done, everybody in their own part of the picture; and hints that wait for their moment.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { play } from './harness.mjs'

const YARD = `g.plane({ size: 200, mat: '#6f9a55' }); const hero = g.hero = g.character('ranger_f', { pos: [0, 0], control: true, hp: 100 }), S = g.state; S.log = []; `
const CONFIG = { config: `controls: ['jump', 'sprint', 'attack', 'interact']` }
const line = (s, i = 0) => s.eval((g, i) => { const h = g.ui.huds[i].hints?.querySelector('.ui-hint:not(.ui-done):not(.ui-out)') ?? [...document.querySelectorAll('.ui-hint:not(.ui-done):not(.ui-out)')][i]; return h?.textContent.replace(/\s+/g, ' ').trim() ?? '' }, i)
const press = (s, a, sec = 0.1, p = 0) => s.eval(async (g, [a, sec, p]) => { const i = g.players[p].input; i.set({ hold: [a] }); await window.__geco.run(sec); i.set({ hold: [] }); await window.__geco.run(0.1) }, [a, sec, p])

test('one lesson after the other: pressed so often, held so long, walked, reached, or by a test', async () => {
  const s = await play(`${YARD} g.lessons([{ say: 'Press [jump]', times: 2 }, { say: 'Hold [sprint] to run', seconds: 1 }, { say: 'Walk with [move]' }, { say: 'Come here', at: [0, 12], begin: () => g.box({ pos: [3, 0.5, 12], size: 1, tag: 'post' }) }, { say: 'Wait for it', until: () => S.ok }], { once: 'steps' }).then((taught) => S.log.push(taught))`, CONFIG)
  await s.run(0.6); const now = () => s.eval((g) => g.lessons.of(g.player)?.say ?? null); assert.equal(await now(), 'Press [jump]'); assert.match(await s.eval(() => document.querySelector('.ui-hint')?.textContent ?? ''), /1 \/ 5/)
  await press(s, 'jump'); await s.run(0.3); assert.equal(await now(), 'Press [jump]'); await press(s, 'jump'); await s.run(0.7); assert.equal(await now(), 'Hold [sprint] to run'); await press(s, 'sprint', 0.5); await s.run(0.5); assert.equal(await now(), 'Hold [sprint] to run'); await press(s, 'sprint', 0.6); await s.run(0.7); assert.equal(await now(), 'Walk with [move]')
  await s.eval((g) => { g.player.input.set({ move: [0, 1] }) }); await s.run(0.5); await s.eval((g) => { g.player.input.set({ move: [0, 0] }) }); await s.run(0.7); assert.equal(await now(), 'Come here'); assert.deepEqual(await s.eval((g) => [g.count('post'), Math.round(g.guide.now.at().z)]), [1, 12]); await s.eval((g) => { g.hero.pos.set(0, 0, 11) }); await s.run(0.8)
  assert.deepEqual([await now(), await s.eval((g) => [g.count('post'), g.guide.now ?? null, g.state.log])], ['Wait for it', [0, null, []]]); await s.eval((g) => { g.state.ok = true }); await s.run(0.7); assert.deepEqual(await s.eval((g) => [g.lessons.of(g.player) ?? null, g.state.log, g.save.$taught]), [null, [true], ['steps']])
  assert.equal(await s.eval(async (g) => { let v; g.lessons([{ say: 'Press [jump]' }], { once: 'steps' }).then((x) => { v = x }); await window.__geco.run(0.2); return v }), false, 'who knows it is not taught again'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('what was held before counts once it was let go; whoever is slow is told again; the pause menu skips them', async () => {
  const s = await play(`${YARD} g.player.input.set({ hold: ['jump'] }); g.after(0.3, () => { g.lessons([{ say: 'Press [jump]' }, { say: 'Press [attack]' }]).then((t) => S.log.push(t)) })`, CONFIG)
  await s.run(1.2); assert.equal(await s.eval((g) => g.lessons.of(g.player).say), 'Press [jump]'); const seen = () => s.eval(() => [...document.querySelectorAll('.ui-hint')].filter((x) => x.isConnected && !x.classList.contains('ui-done') && getComputedStyle(x).opacity > 0.2).length)
  await s.eval((g) => { g.player.input.set({ hold: [] }) }); await s.run(14); assert.equal(await seen(), 0, 'after a while it is quiet'); await s.run(13); assert.equal(await seen(), 1, 'and comes back'); await press(s, 'jump'); await s.run(0.7); assert.equal(await s.eval((g) => g.lessons.of(g.player).say), 'Press [attack]')
  await s.eval((g) => { g.pause() }); await s.run(0.1); assert.match(await s.eval((g) => g.ui.nav.top.el.textContent), /Skip the lessons/); await s.eval((g) => { g.resume(); g.lessons.skip() }); await s.run(0.2); assert.deepEqual(await s.eval((g) => [g.lessons.of(g.player) ?? null, g.state.log]), [null, [true]]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('in a divided picture everybody learns for themselves; on one picture together', async () => {
  const body = `g.plane({ size: 200, mat: 'olive' }); g.players.forEach((p, i) => g.character('ranger_f', { pos: [i * 4, 0], control: p })); g.state.log = []; g.lessons([{ say: 'Press [jump]' }, { say: 'Press [interact]' }]).then(() => g.state.log.push('all'))`, both = (s) => s.eval((g) => g.players.map((p) => g.lessons.of(p)?.say ?? null))
  const s = await play(body, { config: `controls: ['jump', 'interact'], players: { min: 2, max: 2, split: true }` }); await s.run(0.4); await press(s, 'jump', 0.1, 1); await s.run(0.7); assert.deepEqual(await both(s), ['Press [jump]', 'Press [interact]']); await press(s, 'interact', 0.1, 1); await s.run(0.7); assert.deepEqual([await both(s), await s.eval((g) => g.state.log)], [['Press [jump]', null], []])
  await press(s, 'jump'); await s.run(0.7); await press(s, 'interact'); await s.run(0.7); assert.deepEqual(await s.eval((g) => g.state.log), ['all']); assert.deepEqual(await s.errors(true), []); await s.close()
  const t = await play(body, { config: `controls: ['jump', 'interact'], players: { min: 2, max: 2 }` }); await t.run(0.4); await press(t, 'jump', 0.1, 1); await t.run(1); assert.deepEqual(await both(t), ['Press [jump]', null]); await t.run(6); assert.deepEqual(await both(t), ['Press [interact]', 'Press [interact]'], 'nobody waits for ever for somebody else'); await t.close()
})
test('mistakes in lessons name the way out', async () => {
  const s = await play(`${YARD} S.no = (l) => { try { g.lessons(l); return 'fine' } catch (e) { return e.message } }`, CONFIG); const no = (l) => s.eval((g, l) => g.state.no(l), l)
  assert.match(await no([]), /needs a list of lessons/); assert.match(await no([{ say: 'Look around you' }]), /has no end[^]*do: 'jump'/); assert.match(await no([{ say: 'Go', do: 'jmp' }]), /no action called "jmp"[^]*jump/); assert.match(await no([{ say: 'Go', until: 3 }]), /until/); assert.match(await no([{ say: '[jump]', tims: 2 }]), /unknown option "tims"[^]*times/); await s.close()
})
test('a hint waits for its moment and is learnt once and for all', async () => {
  const s = await play(`${YARD} void g.hud.hint('Hold [sprint] to flee', { done: 'sprint', when: () => S.hunted, once: 'flee' })`, CONFIG); const seen = () => s.eval(() => [...document.querySelectorAll('.ui-hint:not(.ui-done):not(.ui-out)')].length)
  await s.run(1); assert.equal(await seen(), 0); await s.eval((g) => { g.state.hunted = true }); await s.run(0.4); assert.equal(await seen(), 1); await press(s, 'sprint', 0.3); await s.run(1.5); assert.deepEqual([await seen(), await s.eval((g) => g.save.$taught)], [0, ['flee']])
  await s.eval((g) => { void g.hud.hint('Hold [sprint] to flee', { done: 'sprint', once: 'flee' }) }); await s.run(1); assert.equal(await seen(), 0); assert.deepEqual(await s.errors(true), []); await s.close()
})
