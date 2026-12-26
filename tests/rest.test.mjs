// Fires to rest at, a flask with too few sips, shells that only the right blow breaks: what they do by the rules, what is kept, and what is said to whoever gets it wrong.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { pilotCode } from '../tools/session.mjs'
import { play } from './harness.mjs'

/** Runs a script with the pilot, as ./geco play does. */
const pilot = (s, fn, arg) => pilotCode().then((code) => s.page.evaluate(code)).then(() => s.page.evaluate(async ([code, arg]) => { let out; const r = await window.__gecoPilot(async (t, g) => { out = await (0, eval)(`(${code})`)(t, g, arg) }); if (r.error) throw new Error(r.error.message); return out }, [String(fn), arg]))
const CONFIG = { config: `controls: ['jump', 'flask', 'interact', 'attack', 'heavy', 'block', 'roll']` }
const HERO = `g.plane({ size: 80, mat: 'olive' }); const S = g.state, log: any[] = S.log = [], hero = S.hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 100, hold: 'sword_1', fight: true })\n`

test('a sip takes a moment, heals halfway through, and is kept when a blow or a roll comes first; empty is empty, and the computer drinks when it is hurt', async () => {
  const s = await play(HERO + `hero.flask = { of: 2, heals: 30, drunk: () => log.push('drunk') }; hero.hp = 20; hero.on('drink', () => log.push('drink'))`, CONFIG); await s.run(0.2)
  const r = await pilot(s, async (t, g) => {
    const h = g.state.hero, f = h.flask, out = {}, press = async (sec) => { t.press('flask'); await t.wait(sec) }
    await press(0.4); out.early = [h.hp, f.left, f.drinking > 0]; await t.wait(0.8); out.sip = [h.hp, f.left, f.drinking]; await press(0.3); h.hurt(5); await t.wait(1); out.struck = [h.hp, f.left]; await press(0.2); t.move(0, 1); t.press('roll'); await t.wait(1); t.move(0, 0); out.rolled = [h.hp, f.left]
    await press(1.2); out.last = [h.hp, f.left]; await press(1.2); out.empty = [h.hp, f.left, document.querySelector('.ui-pop span')?.textContent]; f.fill(); f.of++; out.more = [f.left, f.of]; h.hp = 100; await press(0.5); out.well = [f.left, f.drinking]; f.left = 1; await t.wait(2); out.stays = f.left; return out
  })
  assert.deepEqual(r.early, [20, 1, true]); assert.deepEqual(r.sip, [50, 1, 0]); assert.deepEqual(r.struck, [45, 1]); assert.deepEqual(r.rolled, [45, 1]); assert.deepEqual(r.last, [75, 0]); assert.deepEqual(r.empty.slice(0, 2), [75, 0]); assert.match(r.empty[2], /Empty/); assert.deepEqual(r.more, [3, 3]); assert.deepEqual(r.well, [3, 0]); assert.equal(r.stays, 1, 'nothing comes back by itself')
  // In other hands: a foe that is told to, and a hero whom the computer plays.
  await s.eval((g) => { const h = g.state.hero; h.flask.fill(); h.hp = 30; const o = g.state.orc = g.creature('slime', { pos: [9, 9], hp: 80 }); o.hp = 10; o.flask = { of: 1, heals: 50 }; g.state.took = [o.flask.drink(), o.flask.drink()]; void g.autopilot(); g.player.data.$fights = 1e9; g.player.input.set({ hold: [] }) }); await s.run(4)
  const o = await s.eval((g) => [g.state.took, g.state.orc.hp, g.state.orc.flask.left, g.state.hero.hp]); assert.deepEqual(o.slice(0, 3), [[true, false], 60, 0]); assert.ok(o[3] >= 60, `the computer drank: ${o[3]}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever rests is whole, has a full flask, and finds the foes where they stood, with all a game has hung on them; bosses and the dead of a wave stay away', async () => {
  const s = await play(HERO + `hero.flask = { of: 2 }; S.shards = 40; const foe = (x: number, name: string, o: any = {}) => { const e = g.character('orc', { pos: [x, 12], rot: 1, hp: 30, name, tag: ['enemy', ...(o.tag ?? [])], brain: o.brain ?? 'melee' }); e.on('hurt', () => log.push(name)); return e }
    Object.assign(S, { orc: foe(0, 'orc'), boss: foe(5, 'boss', { tag: ['boss'] }), once: foe(-5, 'once', { tag: ['once'] }), wolf: g.creature('wolf', { pos: [9, 14], hp: 20, tag: 'enemy', brain: 'melee' }), live: foe(-12, 'live') }); S.orc.ward({ breaks: 'fire' })
    S.fire = g.rest([0, 4], { name: 'Mill Bridge', money: 'shards', travel: true, upgrades: [{ id: 'heart', icon: 'heart', text: (n) => 'Level ' + n, cost: [10, 20], run: (who, n) => { who.maxHp = 100 + 25 * n; log.push('heart ' + n) } }] }); S.far = g.rest([30, 4], { name: 'Top', lit: true, saves: false }); S.bed = g.rest(g.box({ pos: [-9, 0.3, 0], size: [1, 0.6, 2] }), { flame: false, label: 'Sleep', heals: 10, foes: false, saves: false }); for (const n of ['lit', 'rest', 'checkpoint'] as const) g.on(n, () => log.push(n))`, CONFIG); await s.run(0.3)
  const r = await pilot(s, async (t, g) => {
    const S = g.state, h = S.hero, out = {}; out.asks = g.player.data.$use?.o.label; out.lit = [S.fire.lit, S.far.lit, S.bed.lit]; for (const n of ['orc', 'boss', 'once', 'wolf']) S[n].die(); S.live.hp = 5; S.live.pos.set(-12, 0, 6); h.hp = 40; h.flask.left = 0; await t.wait(6.5); out.gone = [S.orc.visible, g.all('enemy').length]
    h.pos.set(0, 0, 2.2); await t.use('Mill Bridge'); await t.wait(3.4); out.rested = [h.hp, h.flask.left, S.fire.lit, h.steers]; const at = (e) => e.alive && [Math.round(e.pos.x), Math.round(e.pos.z), e.hp]; out.back = ['orc', 'boss', 'once', 'wolf', 'live'].map((n) => at(S[n])); out.mind = [S.orc.brain.on, S.orc.ward().on, S.orc.visible]
    await t.click('heart'); await t.wait(0.3); await t.click('heart'); await t.wait(0.3); out.bought = [h.maxHp, S.shards, S.upgrades.heart, document.querySelector('[data-id=heart]')?.classList.contains('ui-off')]; await t.click('Go to another fire'); await t.wait(0.3); await t.click('Top'); await t.wait(1.5); out.there = [Math.round(h.dist(S.far.entity)), h.pos.x > 25, h.steers, g.ui.busy]
    S.orc.hurt(3, { from: h }); out.log = [...S.log]; h.pos.set(-7.4, 0, 0); h.hp = 50; await t.wait(0.3); out.bed = g.player.data.$use?.o.label; S.orc.die(); await t.use(S.bed.entity); await t.wait(2); out.slept = [h.hp, S.orc.alive, h.steers]; t.move(0, 1); await t.wait(0.3); t.move(0, 0); out.up = [h.steers, h.rest]; return out
  })
  assert.equal(r.asks, undefined, 'too far away'); assert.deepEqual(r.lit, [false, true, true]); assert.deepEqual(r.gone, [false, 1]); assert.deepEqual(r.rested, [100, 2, true, false]); assert.deepEqual(r.back, [[0, 12, 30], false, false, [9, 14, 20], [-12, 12, 30]]); assert.deepEqual(r.mind, [true, true, true])
  assert.deepEqual(r.bought, [150, 10, 2, true]); assert.deepEqual(r.there, [2, true, true, false]); assert.deepEqual(r.log.filter((x) => /lit|rest|check|heart|orc/.test(x)), ['lit', 'checkpoint', 'rest', 'heart 1', 'heart 2', 'orc']); assert.equal(r.bed, 'Sleep'); assert.deepEqual(r.slept, [60, false, false]); assert.deepEqual(r.up, [true, 'idle'])
  // Death: "Try again" stands him at the fire. Another day the fire still burns and what he had bought is his.
  await s.eval((g) => { g.state.hero.hurt(1e4, { force: true }); g.lose({ delay: 0 }) }); await s.run(1.2); await s.eval(() => { [...document.querySelectorAll('.ui-end .ui-btn')].find((b) => /Try again/.test(b.textContent)).click() }); await s.run(1.4); assert.deepEqual(await s.eval((g) => { const { hero: h, fire } = g.state; return [h.alive, h.dist(fire.entity) < 3, h.flask.left] }), [true, true, 2])
  await s.eval((g) => { g.go('title') }); await s.run(1.2); await s.eval(() => { document.querySelector('.ui-home .ui-btn[data-id=continue]').click() }); await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.state.fire.lit, g.state.hero.maxHp, g.state.shards]), [true, 150, 10]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a shell keeps off what does not break it, says what does, breaks with a jolt, and comes back', async () => {
  const s = await play(HERO + `const foe = S.foe = g.creature('slime', { pos: [0, 1.7], hp: 200, tag: 'enemy' }); foe.on('ward', (w) => log.push([w.on, +g.time.toFixed(1)])); g.brain(foe, { kind: 'melee', attacks: [async () => {}] })`, CONFIG); await s.run(0.2)
  const r = await pilot(s, async (t, g) => {
    const { hero, foe: e } = g.state, out = {}; e.brain.end(); const with_ = (o) => { e.hp = 200; e.safe = 0; return e.ward(o) }, hit = (kind, more = {}) => +e.hurt(20, { from: hero, kind, ...more }).toFixed(2)
    let w = with_({ breaks: 'fire', back: 1 }); out.wrong = [hit('strike'), w.on]; out.said = document.querySelector('.ui-pop span')?.textContent; out.right = [hit('fire'), w.on]; out.open = hit('strike'); await t.wait(1.2); out.again = w.on
    // What burns or explodes is fire as well, and so is a blow that sets alight, however little of it gets through.
    out.kinds = ['explosion', 'burn', 'ice', 'shot'].map((k) => { w = with_({ breaks: 'fire', blocks: 1 }); hit(k); return w.on }); w = with_({ breaks: 'fire', blocks: 1 }); hero.strike({ damage: 5, afflict: 'burn' }); await t.wait(0.6); out.burning = w.on
    w = with_({ breaks: 'heavy', blocks: 1 }); t.press('attack'); await t.wait(1); out.light = [w.on, e.hp]; t.press('heavy'); await t.wait(1.3); out.heavy = [w.on, e.hp < 200]; w = with_({ breaks: ['ice', 'bell'], holds: 50 }); out.holds = [hit('bell') < 5, w.on, hit('bell') < 5, w.on, hit('bell'), w.on]
    w = with_({ holds: 30 }); out.any = [hit('strike') < 5, w.on, hit('shot'), w.on]; w = with_({ breaks: 'parry', blocks: 1 }); g.emit('parry', hero, e); out.parry = w.on; w = with_({ breaks: 'hook' }); e.ward(null); out.off = [e.ward() === undefined, hit('strike')]; out.log = g.state.log.length; return out
  })
  assert.deepEqual(r.wrong, [4, true]); assert.match(r.said, /Only fire/); assert.deepEqual(r.right, [20, false]); assert.equal(r.open, 20); assert.equal(r.again, true); assert.deepEqual(r.kinds, [false, false, true, true]); assert.equal(r.burning, false); assert.deepEqual(r.light, [true, 200]); assert.deepEqual(r.heavy, [false, true]); assert.deepEqual(r.holds, [true, true, true, true, 20, false]); assert.deepEqual(r.any, [true, true, 20, false]); assert.equal(r.parry, false); assert.deepEqual(r.off, [true, 20]); assert.ok(r.log > 12)
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('whoever asks for something impossible hears what to do', async () => {
  const s = await play(`g.plane({ size: 20, mat: 'olive' }); const say = g.state.say = [] as string[], wrong = (fn: () => void) => { try { fn(); say.push('') } catch (x: any) { say.push(x.message) } }, hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 5 }), rock = g.box({ pos: [3, 1] })
    wrong(() => { hero.flask = { of: 3 } }); wrong(() => g.rest([1, 1])); wrong(() => rock.ward({ breaks: 'fire' })); wrong(() => hero.ward({ blocks: 80 })); wrong(() => hero.ward({ weakness: 'fire' } as any)); wrong(() => { hero.flask = { charges: 3 } as any })`, { config: `controls: ['jump']` })
  const say = await s.eval((g) => g.state.say); [/no action called "flask"[\s\S]*controls/, /"interact" action[\s\S]*controls/, /no health[\s\S]*hp: 40/, /blocks is 80[\s\S]*0\.8/, /"weakness"[\s\S]*"breaks"/, /"charges"[\s\S]*"of"/].forEach((r, i) => assert.match(say[i], r)); await s.close()
  const t = await play(`g.plane({ size: 20, mat: 'olive' }); g.character('knight_m', { pos: [0, 0], control: true, hp: 5 }); const say = g.state.say = [] as string[]; try { g.rest([1, 1], { upgrades: [{ id: 'a' } as any] }) } catch (x: any) { say.push(x.message) } g.rest([4, 4], { name: 'A', upgrades: [{ id: 'a', cost: 4, run: () => {} }] }); g.rest([8, 4], { name: 'A' })`, { config: `controls: ['interact']` })
  assert.match((await t.eval((g) => g.state.say))[0], /upgrade[\s\S]*run/); const w = (await t.errors(true)).join('\n'); assert.match(w, /paid with[\s\S]*money/); assert.match(w, /two places are called "A"/); await t.close()
})
