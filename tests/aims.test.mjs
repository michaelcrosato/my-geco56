// The computer plays what a game asks for: missions, goals, guides and lessons. So every mission can be tested, filmed and offered as a challenge.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { signs } from '../tools/check.mjs'
import { pilotCode } from '../tools/session.mjs'
import { play } from './harness.mjs'

const WATCH = path.join(import.meta.dirname, '../tools/watch.js')
const open = async (body, o) => { const s = await play(body, o); await s.page.evaluate(await pilotCode()); await s.run(0.3); return s }
/** Lets the computer do something with the player's own buttons, as a test of a game does, and gives back what came of it or why not. */
const bot = (s, fn) => s.page.evaluate(async (code) => { let out; const r = await window.__gecoPilot(async (t, g) => { out = await (0, eval)(`(${code})`)(t, g) }); return r.error ? r.error.message : out }, String(fn))

test('a mission on foot: talk, fetch, fight, wait there, and what only the game can explain', async () => {
  const s = await open(`g.plane({ size: 200, mat: 'olive' }); const S = g.state, hero = S.hero = g.character('knight_m', { pos: [0, 0], control: true, hp: 200, fight: { damage: 40 }, hold: 'sword_1' }), ann = g.character('villager_f_1', { pos: [6, 8], name: 'Ann', control: false }); S.log = []
    g.use(ann, { label: 'Talk', run: () => { S.talked = true } }); g.box({ pos: [0, 1, 12], size: [14, 2, 0.6] })
    S.run = g.mission('Errand', async (m) => {
      m.goal('Talk to Ann', { at: ann }); await m.until(() => S.talked); S.log.push('talked')
      const list = m.own([[-6, 5], [-9, 9], [-4, 16]].map((p) => g.pickup({ shape: 'gem', pos: p, tag: 'gem' }))); m.goal('Find the gems', { of: 'gem' }); await m.until(() => list.every((x) => !x.alive)); S.log.push('gems')
      const foe = m.own(g.character('goblin', { pos: [8, 22], hp: 60, team: 'foe', tag: 'enemy' })); m.goal('Beat the goblin', { at: foe }); await m.until(() => !foe.alive); S.log.push('beaten')
      m.goal('Hold the hill', { at: [0, 26] }); let t = 0; g.update((dt) => { if (hero.dist([0, 26]) < 3) t += dt }); await m.until(() => t > 5); S.log.push('held')
      m.goal('Jump three times', { play: async (g, bot) => { for (let i = 0; i < 3; i++) { await bot.jump(); await bot.wait(0.6) } } }); let n = 0; m.own(hero.on('jump', () => { n++ })); await m.until(() => n > 2)
    })`, { config: `controls: ['jump', 'attack', 'interact', 'block', 'sprint']` })
  const r = await bot(s, (t) => t.mission('Errand', 200)); assert.deepEqual([r, await s.eval((g) => g.state.log)], [true, ['talked', 'gems', 'beaten', 'held']]); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a mission with a car: in, along the roads and round the houses, out again', async () => {
  const s = await open(`g.plane({ size: 400, mat: 'olive' }); g.roads.add([[0, 0], [80, 0], [80, 80], [0, 80]], 9); g.box({ pos: [30, 3, 40], size: [70, 6, 50] }); const S = g.state, hero = S.hero = g.character('ranger_f', { pos: [-4, -4], control: true }), van = S.van = g.vehicle('car', { pos: [2, 0], rot: Math.PI / 2, speed: 22 }); S.log = []
    g.use(van, { label: 'Drive', when: () => !van.rider, run: (who) => van.enter(who) }); const bell = g.box({ pos: [2, 0.5, 92], size: 1 }); g.use(bell, { label: 'Ring', run: () => { S.rung = true } }); let wide = 0; g.update(() => { if (van.rider && g.roads.near(van) > 9) wide++; S.wide = wide })
    S.run = g.mission('Van', async (m) => { m.goal('Get into the van', { at: van }); await m.until(() => van.rider === hero); S.log.push('in'); m.goal('Drive to the end of the road', { at: [4, 80] }); await m.near([4, 80], 6); S.log.push(Math.round(m.time)); m.goal('Ring the bell', { at: bell }); await m.until(() => S.rung) })`, { config: `controls: { ...vehicleControls('car'), interact: true, jump: true }`, imports: 'vehicleControls' })
  const r = await bot(s, (t) => t.mission(undefined, 200)), S = await s.eval((g) => ({ log: g.state.log, wide: g.state.wide, out: !g.state.van.rider })); assert.equal(r, true, JSON.stringify(S)); assert.equal(S.log[0], 'in'); assert.ok(S.log[1] < 45, `it took ${S.log[1]} s`); assert.ok(S.wide < 120, `off the road for ${S.wide} steps`); assert.ok(S.out, 'it got out to ring'); assert.deepEqual(await s.errors(), []); await s.close()
})
test('a mission that fails is told, and one nobody can solve names what is missing', async () => {
  const s = await open(`g.plane({ size: 100, mat: 'olive' }); const S = g.state; S.hero = g.character('ranger_f', { pos: [0, 0], control: true }); S.late = () => g.mission('Late', async (m) => { m.limit(3); m.goal('Run', { at: [0, 48] }); await m.near([0, 48]) }); S.odd = () => g.mission('Odd', async (m) => { m.goal('Think of a number'); await m.wait(1000) })`, { config: `controls: ['jump', 'interact']` })
  await s.eval((g) => { g.state.late() }); assert.equal(await bot(s, (t) => t.mission()), false); assert.equal(await s.eval((g) => g.missions.list.length), 0); await s.eval((g) => { g.state.odd() }); const said = await bot(s, (t) => t.mission('Odd', 60)); assert.match(said, /could not finish the mission "Odd"[^]*Fix: Say in the goal where it is, \{ at/)
  assert.match(await bot(s, (t) => t.mission('Other')), /the mission "Other" begins; "Odd" is on/); await s.close()
})
test('goals of the display, guides and lessons are followed too', async () => {
  const s = await open(`g.plane({ size: 100, mat: 'olive' }); const S = g.state, hero = S.hero = g.character('ranger_f', { pos: [0, 0], control: true }); S.log = []; void (async () => { await g.lessons([{ say: 'Press [jump]', times: 2 }, { say: 'Hold [sprint]', seconds: 1 }, { say: 'Go there', at: [8, 8] }]); S.log.push('taught'); g.hud.goal('Go', { at: [-10, 10] }); await g.until(() => hero.dist([-10, 10]) < 2); S.log.push('goal'); g.hud.goal(null); g.guide([12, -12]); await g.until(() => g.guide.now.there()); S.log.push('guide'); g.win() })()`, { config: `controls: ['jump', 'sprint', 'interact']` })
  const r = await bot(s, (t) => t.explore({ seconds: 90 })); assert.deepEqual([r.end, await s.eval((g) => g.state.log)], ['won', ['taught', 'goal', 'guide']], JSON.stringify(r)); await s.close()
})
test('check sees a goal that shows nobody where, and a sign that lies behind', async () => {
  const s = await play(`g.plane({ size: 400, mat: 'olive' }); const S = g.state, hero = S.hero = g.character('ranger_f', { pos: [0, 0], control: true }); g.camera.follow(hero, 'third'); g.hud.goal('Find the *gate*')`, { config: `controls: ['jump', 'interact']` }); await s.page.addScriptTag({ path: WATCH }); await s.eval(() => { window.__gecoWatch() })
  const ways = () => s.eval(() => window.__gecoSeen().ways), walk = (sec) => s.eval(async (g, sec) => { g.player.input.set({ move: [0, 1] }); await window.__geco.run(sec); g.player.input.set({ move: [0, 0] }) }, sec)
  await s.run(12); assert.match(signs([await ways()]).join('\n'), /The goal "Find the gate" stood there for 10 s, and nothing showed where\.\n {2}Fix: .*\{ at: miller \}/); await s.eval((g) => { g.hud.goal('Find the *gate*', { at: null }) })
  await s.page.evaluate(await pilotCode()); await s.eval(async (g) => { g.hud.goal('Home', { at: [0, 3] }); await window.__gecoMonkey(14) }); assert.doesNotMatch(signs([await ways()]).join(), /lay behind/, 'random play goes nowhere in particular'); await s.eval((g) => { g.state.hero.pos.set(0, 0, 0); g.player.camera.yaw = 0 })
  await s.eval((g) => { g.hud.goal('To the gate', { at: [0, 6] }) }); await walk(14); const said = signs([await ways()]).join('\n'); assert.match(said, /lay behind for \d+ of the \d+ s in which the player ran, and they had been there before\.\n {2}Fix: .*g\.guide\(next\)/); await s.close()
  assert.deepEqual(signs([{ bare: [['Win', 4]], led: [{ name: 'x', first: 30, min: 2, last: 2, run: 20, back: 3, away: false }] }, undefined]), [])
})
