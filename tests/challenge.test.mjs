// Challenges: the table and its mistakes, every kind with every end, what is the same for everybody, the way through the screens, several people, and what check says.
import test from './part.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { build } from 'esbuild'
import { ROOT, buildGame, findGame } from '../tools/build.mjs'
import { testFiles } from '../tools/check.mjs'
import { verdict } from '../tools/dares.mjs'
import { openPlay } from '../tools/session.mjs'
import { play } from './harness.mjs'

test('the table: every default written out, and each mistake says how to put it right', async () => {
  const { tableOf, VERBS, reports } = await import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents: `export * from './engine/kit/challenge/table'; export { reports } from './engine/core/errors'`, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2022' })).outputFiles[0].text).toString('base64'))
  const one = (o) => tableOf([{ id: 'x', verb: 'jump', goal: 'Jump', ...o }])[0], short = ({ size, seconds, kind, target, label, scene, players, bots, icon }) => [size, seconds, kind, target, label, scene, players, bots, icon]
  assert.deepEqual(short(one({})), ['moment', 10, 'reach', 1, '', 'play', 1, 0, 'jump_across']); assert.deepEqual(short(one({ size: 'short' })).slice(0, 2), ['short', 150]); assert.deepEqual([4, 15, 16, 150, 151, 300, 301, 600].map((seconds) => one({ seconds }).size), ['moment', 'moment', 'short', 'short', 'medium', 'medium', 'long', 'long'])
  assert.equal(one({ kind: 'hold', seconds: 12 }).target, 12, 'the seconds are the target'); assert.equal(one({ to: 'tree' }).target, 100); assert.equal(one({ of: 'coin', label: 'coins' }).target, 0, 'as many as there will be'); assert.equal(Object.keys(VERBS).length, 30)
  for (const [o, ...says] of [
    [{ id: 'Three Coins!' }, "the id is 'Three Coins!'", "id: 'three-coins'"], [{ verb: 'drfit' }, 'drfit', 'drift'], [{ gaol: 'x' }, 'gaol', 'goal'], [{ seconds: 20, size: 'moment' }, 'lasts 20 seconds', '3 to 15', 'Leave size out'], [{ seconds: 2 }, 'lasts 2 seconds'], [{ seconds: 7.5 }, 'whole seconds'], [{ seconds: 900 }, '5 to 600'],
    [{ score: () => 1, of: 'coin', label: 'a' }, 'score and of', 'One of them counts'], [{ kind: 'hold', score: () => 1 }, "is to 'hold', and has score", 'lost: (g) =>'], [{ kind: 'hold', seconds: 9, target: 3 }, 'leave target out'], [{ kind: 'most', score: () => 1, label: 'a' }, 'has no target', 'what a good first try makes'], [{ target: 3 }, 'nothing counts', 'score: (g) =>'], [{ score: () => 1, target: 3 }, 'does not say what its score counts', "label: 'corners'"], [{ score: () => 1, target: 0 }, 'has target: 0', 'above 0'], [{ players: 5 }, 'players: 5'],
  ]) assert.throws(() => one(o), (e) => says.every((x) => e.message.includes(x)) && /Fix: /.test(e.message) || assert.fail(`${JSON.stringify(o)}: ${e.message}`))
  assert.throws(() => tableOf([{ id: 'a', verb: 'hit', goal: 'b' }, { id: 'a', verb: 'hit', goal: 'c' }]), /two are called 'a'/); assert.throws(() => tableOf({}), /should be a list/); assert.equal(reports.length, 0)
  one({ goal: 'Go up to the mill, round it twice, take the sack and come back before noon' }); assert.match(reports[0].text, /has 74 letters.*\n.*At most 60/)
})
test('what check says: who has made it in time, who has not, and what is met by doing nothing', () => {
  const x = (score, target, more = {}) => ({ over: true, cleared: score >= target, score, target, time: 4.24, ...more }), c = (id, more = {}) => ({ id, verb: 'hit', kind: 'reach', size: 'moment', seconds: 10, label: 'coins', ...more })
  const { line, notes } = verdict({ list: [c('won'), c('tested'), c('open'), c('idle', { kind: 'hold', label: '' }), c('soft', { kind: 'most' }), c('stuck'), c('way', { to: true }), c('late', { seconds: 600 })], tries: { won: { idle: x(0, 3), hand: x(3, 3) }, tested: { idle: x(0, 3), hand: x(1, 3) }, open: { idle: x(0, 3), hand: x(2, 3) }, idle: { idle: x(10, 10), hand: x(4, 10) }, soft: { idle: x(0, 4), hand: x(20, 4) }, stuck: { idle: x(0, 3, { over: false }), hand: x(0, 3) }, way: { idle: x(0, 100), hand: x(64, 100) } } }, new Set(['tested']))
  assert.equal(line, 'Challenges: 8, 3 can be made in time: the computer made won (4.2 of 10 s) and soft; a test made tested. There was no time left for the computer to try late: ./geco play my-game --auto --each challenges'); const all = notes.join('\n')
  assert.match(all, /The clock of stuck stood still/); assert.match(all, /Whoever does nothing clears idle\.\n  Fix: To hold out needs something that threatens/); assert.match(all, /asks for little: soft 4, and the computer makes 20\.\n  Fix: .*target: 14/)
  assert.match(all, /Nobody has made these challenges in time yet: open \(the computer: 2 of 3 coins\), way \(the computer: 64% of the way\)\.\n  Fix: .*t\.start\('challenge', 'open'\)/); assert.equal(notes.length, 4)
  assert.deepEqual(verdict({ list: [c('a')], tries: { a: { idle: x(0, 3), hand: x(3, 3) } } }), { line: 'Challenges: 1, and all of them can be made in time: the computer made a (4.2 of 10 s).', notes: [] })
})

/** A yard with five coins in a row, for up to four people and computer players. Every round writes down what it got. */
const YARD = `import { game } from 'geco'
game({ title: 'Yard', controls: ['jump', 'use'], players: { max: 4, bots: true }, save: { coins: 3 }, menu: { levels: ['one', 'two'], options: { difficulty: ['Easy', 'Hard'] }, settings: [{ id: 'hum', label: 'Hum', slide: [0.8, 0, 1] }] },
  challenges: [
    { id: 'three', verb: 'collect', seconds: 10, goal: 'Collect three coins', of: 'coin', target: 3, label: 'coins', tip: 'Walk with [move]' },
    { id: 'all', verb: 'collect', seconds: 60, goal: 'Collect every coin', of: 'coin', label: 'coins' },
    { id: 'stay', verb: 'survive', kind: 'hold', seconds: 5, goal: 'Stay on the plate' },
    { id: 'gate', verb: 'defend', kind: 'hold', seconds: 5, goal: 'Keep the gate', lost: (g) => g.state.gate <= 0 },
    { id: 'most', verb: 'score', kind: 'most', seconds: 6, target: 4, goal: 'As many as you can', label: 'points', score: (g) => g.state.points },
    { id: 'tree', verb: 'reach', seconds: 9, goal: 'Get to the tree', to: 'tree', at: [2, -3], yaw: 0, start: (g) => { g.state.began = [g.time, g.player.entity!.pos.z]; g.box({ pos: [2, 9], tag: 'tree' }) } },
    { id: 'win', verb: 'stop', seconds: 4, goal: 'Stop it', params: { level: 'two', difficulty: 'Hard' } },
    { id: 'pair', verb: 'collect', seconds: 12, goal: 'Collect every coin', of: 'coin', label: 'coins', players: 2, bots: 1, at: [5, 0, -2], yaw: 0 },
    { id: 'film', verb: 'dodge', kind: 'hold', seconds: 5, goal: 'Stay alive', params: { film: true }, start: (g) => { g.state.began = [g.time, g.state.answer] } },
    { id: 'door', verb: 'escape', seconds: 10, goal: 'Get out with four coins', of: 'coin', target: 4, label: 'coins', params: { door: true } },
    { id: 'none', verb: 'find', goal: 'Find it', of: 'nothing', label: 'things' }, { id: 'wrong', verb: 'find', goal: 'Find it', score: () => NaN, target: 3, label: 'things' },
  ],
  scenes: {
    play(g, p) {
      ;((window as any).seen ??= []).push({ scene: g.sceneName, level: p.level, hard: g.option('difficulty'), hum: g.option('hum'), coins: g.save.coins, bag: g.session.bag, who: g.players.map((x) => (x.bot ? 'cpu ' : '') + x.name).join(), dice: g.int(0, 1e9) }); g.save.coins++; g.session.bag = 1; g.on('challenge', (r) => ((window as any).ends ??= []).push(r))
      Object.assign(g.state, { points: 0, gate: 9 }); g.plane({ size: [90, 0, 90] }); for (const x of g.players) g.box({ size: [0.6, 1.6, 0.6], pos: [x.index * 2, 0], control: x, hp: 10, tag: 'hero' })
      for (let i = 0; i < 5; i++) g.pickup({ shape: 'coin', pos: [0, 1, 3 + i * 2], tag: 'coin', get: () => {} }); g.hud.goal('Win the whole game'); void g.hud.hint('[jump] to jump')
      if (p.film) void (async () => { await g.cutscene(async () => { await g.camera.shot([0, 5, 9], [4, 3, 6], [0, 0, 0], [0, 0, 0], 3); await g.say('Tom', 'Run!') }); await g.say('Tom', 'The gate has not been opened in years.'); g.state.answer = await g.ask('Shall I?', ['Yes', 'No']) })()
      if (p.door) { const stop = g.update(() => { if (g.count('coin') < 4) { stop(); g.go('cave') } }) }
    },
    cave(g) { g.on('challenge', (r) => (window as any).ends.push(r)); g.plane({ size: [90, 0, 90] }); g.box({ size: [0.6, 1.6, 0.6], control: true, hp: 10 }); for (let i = 0; i < 4; i++) g.pickup({ shape: 'coin', pos: [0, 1, 3 + i * 2], tag: 'coin', get: () => {} }) },
  } })
`
const begin = (s, id, params) => s.eval(async (g, [id, params]) => { await g._enter(g.challenges.get(id).scene, { ...params, challenge: id }) }, [id, params]), end = (s) => s.eval(() => window.ends?.at(-1)), seen = (s) => s.eval(() => window.seen.at(-1)), walk = (s, i = 0) => s.eval((g, i) => { g.autopilot(g.players[i]).goTo([0, 0, 40]) }, i)
/** What one reads there, in its order; big lettering is a word again. */
const text = (s, q) => s.eval((_, q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length).map((e) => { const out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n, was; (n = w.nextNode());) { const big = n.parentElement.closest('[aria-label]'); if (big && e.contains(big)) { if (big !== was) out.push((was = big).getAttribute('aria-label')) } else out.push(n.textContent) } return out.join(' ') }).join(' | ').replace(/\s+/g, ' ').trim(), q)

test('every kind with every end: reached, held, as many as possible, time up, lost, dead, given up', async () => {
  const s = await play(YARD), of = (r) => r && [r.how, r.won, r.cleared, r.score, r.target, r.label, Math.round(r.time * 10) / 10], go = async (id, seconds, then) => { await begin(s, id); await then?.(); await s.run(seconds); return of(await end(s)) }
  assert.deepEqual(await s.eval((g) => [g.challenge, g.challenges.list.length]), [undefined, 12])
  const three = await go('three', 4, () => walk(s)), all = await go('all', 8, () => walk(s)); assert.deepEqual([three.slice(0, 6), all.slice(0, 6)], [['target', true, true, 3, 3, 'coins'], ['target', true, true, 5, 5, 'coins']]); assert.ok(three[6] > 1 && three[6] < all[6], `${three[6]} s, ${all[6]} s`)
  assert.deepEqual(await go('three', 11), ['time', false, false, 0, 3, 'coins', 10], 'whoever does nothing')
  assert.deepEqual(await go('stay', 6), ['time', true, true, 5, 5, 'seconds', 5]); assert.deepEqual(await go('stay', 3, async () => { await s.run(1.5); await s.eval((g) => { g.player.entity.die() }) }), ['death', false, false, 1.5, 5, 'seconds', 1.5])
  assert.deepEqual(await go('gate', 3, async () => { await s.run(1); await s.eval((g) => { g.player.entity.die(); g.after(1, () => { g.state.gate = 0 }) }) }), ['lost', false, false, 2, 5, 'seconds', 2], 'with a rule of its own a death alone does not lose it')
  assert.deepEqual(await go('most', 7, () => s.eval((g) => { g.every(1, () => { g.state.points++ }); g.after(5.5, () => { g.state.points = 1 }) })), ['time', undefined, true, 5, 4, 'points', 6], 'the furthest counts'); assert.deepEqual(await go('most', 7), ['time', undefined, false, 0, 4, 'points', 6])
  await begin(s, 'tree'); assert.deepEqual(await s.eval((g) => [g.state.began, g.state.$checkpoint, g.player.entity.pos.toArray(), [g.time]].map((l) => l.map(Math.round))), [[0, -3], [2, 0, -3, 0], [2, 0, -3], [0]]); await s.eval((g) => { g.autopilot(g.player).goTo([2, 9]) }); await s.run(1.5); const way = await s.eval((g) => g.challenge.score); assert.ok(way > 5 && way < 95, `${way}% of the way`); await s.run(4); assert.deepEqual(of(await end(s)).slice(0, 6), ['target', true, true, 100, 100, 'percent of the way'])
  assert.deepEqual(await go('win', 2, () => s.eval((g) => { g.after(1, () => g.win({ stars: 3 })) })), ['win', true, true, 1, 1, 'done', 1]); assert.deepEqual(await go('win', 2, () => s.eval((g) => { g.after(1, () => g.lose()) })), ['lose', false, false, 0, 1, 'done', 1]); assert.deepEqual(await go('three', 2, () => s.eval((g) => { g.after(1, () => g.win()) })), ['win', false, false, 0, 3, 'coins', 1], 'where something counts, g.win() only ends it')
  assert.deepEqual(await go('win', 3, () => s.eval((g) => { g.after(1, () => g.restart()) })), ['lose', false, false, 0, 1, 'done', 1], 'the second try of the game itself'); assert.deepEqual(await s.eval((g) => [g.time > 2.9, g.over, g.sceneName]), [true, true, 'play'], 'and it does not come')
  assert.deepEqual(await s.errors(), [])
  // Mistakes that only show when it is played.
  await begin(s, 'none'); await begin(s, 'wrong'); await s.run(0.5); const bad = (await s.errors(true)).join('\n'); assert.match(bad, /'none'.*counts 'nothing', but nothing with that tag is there.*\n.*Give the things tag: 'nothing'/); assert.match(bad, /The score of the challenge 'wrong' is null/); assert.match(await s.eval(async (g) => { try { g.challenges.start('tre') } catch (e) { return e.message } }), /no challenge 'tre'.\n {2}Fix: Did you mean .*"three"/); await s.close()
})
test('the same for everybody, and nothing in it is kept but the record; settings of the device stay', async () => {
  const s = await play(YARD), go = async (id, params) => { await begin(s, id, params); return seen(s) }; await s.eval((g) => { g.save.coins = 50; g.save.$sound = 0.3; g.ui.shell.setOption('difficulty', 'Hard'); g.ui.shell.setOption('hum', 0.2); g.save.$won = { one: { stars: 3 } }; g.session.bag = 7 })
  const a = await go('three'), b = await go('three'); assert.deepEqual(a, b); assert.deepEqual([a.coins, a.hard, a.hum, a.bag, a.who, a.level], [3, 'Easy', 0.2, undefined, 'Player 1', undefined]); assert.notEqual((await go('all')).dice, a.dice, 'every one has its own luck')
  assert.deepEqual(await s.eval((g) => [g.save.$sound, g.save.$won, Object.hasOwn(g.save, 'coins')]), [0.3, undefined, true]); await s.eval((g) => { g.save.$sound = 0.9; g.save.coins = 999; g.ui.shell.setOption('hum', 0.6); g.ui.shell.setOption('difficulty', 'Hard') })
  const two = await go('win'); assert.deepEqual([two.level, two.hard], ['two', 'Hard']); assert.deepEqual((await go('pair', { players: 2 })).who, 'Player 1,Player 2,cpu CPU 1'); assert.deepEqual(await s.eval((g) => g.players.map((p) => p.entity.pos.toArray().map((v) => Math.round(v)))), [[5, 0, -2], [6, 0, -2], [4, 0, 0]], 'side by side')
  // One of two is dead: the other plays on. Nobody left: a while later it is over, and the time of the death counts.
  await s.run(1); await s.eval((g) => { g.players[0].entity.die() }); await s.run(3); assert.equal(await s.eval((g) => g.challenge.state), 'run'); await s.eval((g) => { g.players[1].entity.die() }); await s.run(2); assert.equal(await s.eval((g) => g.challenge.state), 'run', 'somebody may bring them back'); await s.run(1); { const r = await end(s); assert.deepEqual([r.how, Math.round(r.time)], ['death', 4]) }
  await s.eval(async (g) => { await g._enter('play', {}) }); const n = await seen(s); assert.deepEqual([n.coins, n.hard, n.hum, n.bag], [50, 'Hard', 0.6, 7], 'the game goes on as it was'); assert.deepEqual(await s.eval((g) => [g.challenge, g.save.$sound, g.save.$won, Object.keys(g.save.$challenges), !!document.querySelector('.ui-goal')]), [undefined, 0.9, { one: { stars: 3 } }, ['pair'], true])
  // Films, talks and questions pass before anybody sees it; a door leads on with the same clock and count.
  await begin(s, 'film'); const [t, answer] = await s.eval((g) => g.state.began); assert.ok(t > 3 && answer === 0, `${t} ${answer}`); assert.deepEqual(await s.eval((g) => [g.filming, g.ui.busy, g.challenge.time, g.challenge.state, !!document.querySelector('.ui-goal,.ui-hint')]), [false, false, 0, 'run', false])
  await begin(s, 'door'); await walk(s); await s.run(1.5); assert.deepEqual(await s.eval((g) => [g.sceneName, g.challenge?.id, g.challenge?.state]), ['cave', 'door', 'run']); const at = await s.eval((g) => [g.challenge.score, g.challenge.time]); assert.ok(at[0] >= 2 && at[1] > 1.3); await walk(s); await s.run(3); { const r = await end(s); assert.deepEqual([r.how, r.score], ['target', 4]) }
  assert.deepEqual(await s.errors(), []); await s.close()
})
test('as somebody plays it: the list on the title, a cue while the world stands, the clock, the end, again at one key, the list, and home', async () => {
  const s = await play(YARD, { tool: { scene: undefined } }), key = (k) => s.page.keyboard.press(k), click = (t) => s.eval((_, t) => { const b = [...document.querySelectorAll('#geco [data-f]')].filter((x) => x.getClientRects().length).find((x) => x.textContent.includes(t)); if (!b) throw new Error('no button ' + t); b.click() }, t), now = () => s.eval((g) => ({ scene: g.sceneName, id: g.challenge?.id, state: g.challenge?.state, time: g.time, top: g.ui.nav.top?.el.className ?? '' }))
  await s.run(1); assert.match(await text(s, '.ui-home'), /Challenges 0 \/ 12/); await click('Challenges'); await s.run(0.3); const cards = await text(s, '.ui-pickscreen'); for (const x of ['Challenges', 'Moments', 'Collect 10 s Collect three coins', 'Short', 'Collect 1:00 Collect every coin']) assert.ok(cards.includes(x), `${x} in ${cards}`)
  await key('Enter'); await s.run(0.1); assert.match(await text(s, '.ui-cue'), /^Collect! Collect three coins Walk with/, 'at once, while the scene is built'); await s.run(1); let n = await now(); assert.deepEqual([n.scene, n.id, n.state, n.time], ['play', 'three', 'ready', 0], 'the world stands')
  await s.eval((g) => { window.stood = [g.rng.state, g.player.entity.pos.z] }); await s.page.keyboard.down('KeyW'); await s.run(0.5); assert.deepEqual(await s.eval((g) => [g.time, JSON.stringify([g.rng.state, g.player.entity.pos.z]) === JSON.stringify(window.stood)]), [0, true], 'whatever one holds'); await s.page.keyboard.up('KeyW'); await s.run(1.3); n = await now(); assert.equal(n.state, 'run'); assert.ok(n.time > 0 && n.time < 1); await s.run(0.5); assert.equal(await text(s, '.ui-cue'), ''); assert.match(await text(s, '.ui-task'), /^(10|9) Collect three coins 0 \/ 3/); await key('Escape'); await s.run(0.2); assert.match(await text(s, '.ui-pausescreen'), /Resume Restart All challenges .*Quit to title/); await key('Escape'); await s.run(11); n = await now(); assert.equal(n.state, 'over'); const panel = await text(s, '.ui-end'); assert.match(panel, /Time is up! .*Walk with .*\/ 3 coins .*Try again Next All challenges/)
  await key('Enter'); await s.run(0.5); assert.match(await text(s, '.ui-cue'), /Collect!/); await s.run(1.4); n = await now(); assert.deepEqual([n.id, n.state], ['three', 'run'], 'again, and sooner than the first time'); await walk(s); await s.run(5); assert.match(await text(s, '.ui-end'), /Cleared! 3 \/ 3 coins [\d.]+ s Time .*Next Play again All challenges/)
  await key('KeyR'); await s.run(2); assert.deepEqual([(await now()).id, (await now()).state], ['three', 'run'], 'R plays it again'); await walk(s); await s.run(5); await key('Enter'); await s.run(3); assert.equal((await now()).id, 'all', 'the next one that is still open'); await s.eval((g) => { g.lose() }); await s.run(2); await key('Escape'); await s.run(0.4); const list = await text(s, '.ui-pickscreen'); assert.match(list, /Collect 10 s Best [\d.]+ s Collect three coins/)
  await key('Escape'); await s.run(2); n = await now(); assert.deepEqual([n.scene, n.id], ['title', undefined]); assert.match(await text(s, '.ui-home'), /Challenges 1 \/ 12/); assert.deepEqual(await s.eval((g) => [g.save.coins, g.ui.shell.kept.$challenges.three.n]), [4, 3], 'the one behind the title found one, in a copy')
  // Two at one machine take their places first; whoever plays again keeps them.
  await s.eval((g) => { g.challenges.start('pair') }); await s.run(0.5); assert.match((await now()).top, /ui-lobby/); await s.close()
})
test('a player reads the cue while the scene behind it is built, however long that takes; the menu is gone by then', async () => {
  const s = await play(YARD.replace('    play(g, p) {', '    async play(g: any, p: any) { if (!g.demo) { await new Promise((r) => setTimeout(r, 300)); (window as any).shown = [".ui-cue", ".ui-pickscreen"].map((q) => { const e = document.querySelector(q); return e && +getComputedStyle(e).opacity }) }'), { live: true, tool: { scene: undefined } }), click = (t) => s.page.locator('#geco [data-f]:visible', { hasText: t }).first().click()
  await click('Challenges'); await click('Collect three coins'); await s.page.waitForFunction(() => window.shown); const [cue, menu] = await s.page.evaluate(() => window.shown); assert.ok(cue > 0.95, `the cue shows by ${cue}`); assert.ok(!(menu > 0.05), `the menu still shows by ${menu}`); assert.deepEqual(await s.errors(), []); await s.close()
})
test('sent from outside: it stands where the title would, waits, starts when told and tells once how it went; in a clip it begins at once and is not kept', async () => {
  const s = await play(YARD.replace('  scenes: {', `  attract: [{ name: 'dare', params: { challenge: 'three' } }], plugins: [{ name: 'outside', install(g) { const send = (window as any).send = (id: string, seed?: string) => { (window as any).stands = 0; void g.challenges.stage({ id, seed, done: (r) => ((window as any).told ??= []).push(r) }).then(() => { (window as any).stands = 1 }) }; send('three', 'hers') } }],
  scenes: {`), { tool: { scene: undefined } }), now = () => s.eval((g) => [g.sceneName, g.challenge?.id, g.challenge?.state, g.time, g.seed, window.stands, document.querySelectorAll('.ui-cue,.ui-end,.ui-home').length])
  assert.deepEqual(await now(), ['play', 'three', 'ready', 0, 'hers', 1, 0]); await s.run(2); assert.deepEqual((await now()).slice(2, 4), ['ready', 0], 'it waits, set up'); await s.eval((g) => { g.challenges.go() }); await walk(s); await s.run(4)
  await s.run(1.5); assert.deepEqual(await s.eval((g) => [window.told.length, window.told[0].won, window.told[0].score, document.querySelector('.ui-end'), g.save.$challenges]), [1, true, 3, null, undefined], 'neither panel nor record')
  // Time is called: whoever holds out has done it, whoever has something left has not.
  for (const [id, won, score] of [['stay', true, 5], ['three', false, 0]]) { await s.eval((_, id) => { window.send(id) }, id); await s.run(0.2); assert.deepEqual((await now()).slice(1, 6), [id, 'ready', 0, id, 1]); await s.eval((g) => { g.challenges.go() }); await s.run(1); await s.eval((g) => { g.challenges.stop(); g.challenges.stop() }); const r = await s.eval(() => [window.told.length, window.told.at(-1)]); assert.deepEqual([r[1].id, r[1].won, r[1].score, r[1].how], [id, won, score, 'time']) } assert.equal(await s.eval(() => window.told.length), 3, 'once each')
  await s.eval(() => { void window.attract.play('dare') }); for (let i = 0; i < 40 && !await s.eval((g) => g.attract.now && g.attract.time > 0); i++) await s.run(0.1); assert.deepEqual((await now()).slice(0, 3), ['play', 'three', 'run']); await s.run(9); assert.deepEqual(await s.eval((g) => [g.save.$challenges, !!document.querySelector('.ui-end')]), [undefined, false]); assert.deepEqual(await s.errors(), []); await s.close()
})
for (const name of ['course', 'kart', 'arena', 'towers', 'piggy']) test(`${name}: each of its challenges is made by a script with the buttons of a player`, async () => {
  const game = findGame(name), built = await buildGame(game, { tests: testFiles(game).filter((f) => path.basename(f) === 'challenges.ts') }), s = await openPlay(built, { sees: false, tool: { quality: 'low', scene: 'play', lenient: true } }), list = await s.page.evaluate(() => { window.__gecoWatch(); return window.__gecoTests.map((t) => t.name) })
  for (const [i, what] of list.entries()) { const r = await s.pilot(`window.__gecoTests[${i}].fn`, { limit: 240 }); assert.equal(r.error?.message, undefined, what) }
  assert.deepEqual(await s.page.evaluate(() => { const { dares } = window.__gecoSeen(); return window.__geco.g.challenges.list.map((c) => c.id).filter((id) => !dares.includes(id)) }), [], 'nobody has made these'); await s.close()
})
