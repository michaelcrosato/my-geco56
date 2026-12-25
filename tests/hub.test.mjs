// 52in1: the table hub in game(), what the build writes into the page, and rounds in the hub's own harness. Time is held in those, so a busy machine changes nothing.
import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { buildGame, ROOT } from '../tools/build.mjs'
import { esbuild } from '../tools/bundle.mjs'
import { browser, closeBrowser, roomy } from '../tools/browser.mjs'
import { headFor, round, roundsOf, serve } from '../tools/hub.mjs'

const dirs = []; after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
async function made(name, code) {
  const dir = path.join(ROOT, '.cache', 'tests', `hub-${process.pid}-${name}`); fs.mkdirSync(dir, { recursive: true }); dirs.push(dir); fs.writeFileSync(path.join(dir, 'main.ts'), code); return buildGame({ dir, entry: path.join(dir, 'main.ts'), name })
}
const GAME = { title: 'Rust Rally', tagline: 'Four laps of mud', controls: { jump: true, dash: { label: 'Shove' } }, players: { max: 4 }, page: { about: 'Old cars in deep mud.' } }, HUB = { genre: 'Racing', goal: 'Be home first', model: 'Claude Opus 5.6' }
const tagsOf = async (hub, more = {}) => Object.fromEntries((await headFor({ ...GAME, ...more, hub: { ...HUB, ...hub } })).tags)

test('the table becomes the tags of 52in1', async () => {
  const t = await tagsOf({ play: ['parallel', 'ghost 2-4', 'shared-world versus 2-4', 'split-screen versus 2'], tags: 'vehicles, !touch', minutes: 4, rounds: { versus: { goal: 'Push the others into the ditch' } } })
  assert.equal(t['hub:multiplayer'], 'parallel 1-4, ghost 2-4, shared-world versus 2-4, split-screen versus 2'); assert.equal(t['hub:session'], '1'); assert.equal(t['hub:session-mode'], 'parallel'); assert.equal(t['hub:session-players'], '1-4'); assert.equal(t['hub:players'], '1-4')
  assert.equal(t['hub:tags'], 'vehicles, 3d, gamepad, race, versus'); assert.equal(t['hub:session-goal-versus'], 'Push the others into the ditch'); assert.equal(t['hub:session-minutes'], '4'); assert.equal(t.description, 'Old cars in deep mud.')
  assert.match(t['hub:session-howto'], /^WASD or left stick to move; Space or Cross to jump/); assert.ok(t['hub:session-howto'].length <= 80 && t['hub:controls'].length <= 160)
  const alone = await tagsOf({ play: [] }, { players: 1 }); assert.equal(alone['hub:session'], '0'); assert.equal(alone['hub:multiplayer'], undefined)
})
test('challenges join by themselves', async () => {
  const small = (n) => Array.from({ length: n }, (_, i) => ({ id: `gate-${i}`, verb: 'race', seconds: 9, goal: 'Through the *gate*' })), five = await headFor({ ...GAME, challenges: [...small(5), { id: 'lap', verb: 'drift', seconds: 80, goal: 'One lap' }], hub: HUB }), t = Object.fromEntries(five.tags)
  assert.match(t['hub:multiplayer'], /moments 1-4/); assert.equal(t['hub:moment'].length, 5); assert.equal(t['hub:moment'][0], 'gate-0 race 9 Through the gate'); assert.deepEqual(t['hub:short'], ['lap drift One lap'])
  const few = await headFor({ ...GAME, challenges: small(3), hub: HUB }); assert.match(few.warnings.join(), /at least five, and this one has 3/); assert.doesNotMatch(Object.fromEntries(few.tags)['hub:multiplayer'], /moments/)
})
test('every mistake in the table says how to mend it', async () => {
  for (const [hub, says, more] of [
    [{ genre: 'Race' }, /genre/], [{ play: ['versus 2-4'] }, /does not say where they play[\s\S]*shared-world versus 2-4/], [{ play: ['shared-world 2-4'] }, /does not say how they play/], [{ play: ['ghost versus 2'] }, /everybody plays for themselves/], [{ play: ['shared-world versus 2-6'] }, /one to four players/],
    [{ play: ['shared-world co-op 2-4'] }, /places for 1[\s\S]*players: \{ max: 4 \}/, { players: 1 }], [{ play: ['parallel', 'parallel'] }, /twice/], [{ goal: 'x'.repeat(70) }, /70 letters[\s\S]*At most 60/], [{ tags: 'karts' }, /no tag 'karts'/], [{ model: 'claude-opus-5-6' }, /Claude Opus/], [{ scene: 'race' }, /does not exist/], [{ rounds: { 'co-op': {} } }, /has no such way/], [{ color: 'red' }, /#rrggbb/], [{ tags: 'race' }, /'ghost'/],
  ]) await assert.rejects(headFor({ ...GAME, ...more, hub: { ...HUB, ...hub } }), (e) => { assert.match(e.message, says); assert.match(e.message, /Fix: \S/); return true }, JSON.stringify(hub))
})

const COINS = `import { game } from 'geco'
game({
  title: 'Coin Meadow', tagline: 'Ten coins', controls: ['jump'], players: { max: 4 }, page: { about: 'Robots race for coins.', color: '#d98a2b' },
  hub: { genre: 'Platformer', goal: 'Take all ten coins first', play: ['parallel', 'ghost 2-4', 'shared-world versus 2-4', 'same-screen versus 2-4'], label: 'coins', model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code', rounds: { versus: { kind: 'most', seconds: 90, goal: 'Take the most coins' } } },
  challenges: [
    { id: 'three', verb: 'collect', seconds: 10, goal: 'Take three coins', of: 'coin', target: 3, label: 'coins' }, { id: 'stay', verb: 'survive', kind: 'hold', seconds: 6, goal: 'Stay on the lawn' }, { id: 'most', verb: 'score', kind: 'most', seconds: 9, goal: 'As many as you can', of: 'coin', target: 4, label: 'coins' },
    { id: 'pole', verb: 'reach', seconds: 8, goal: 'Get to the pole', to: [0, 0, 12] }, { id: 'jump', verb: 'jump', seconds: 7, goal: 'Jump twice', score: (g) => g.state.jumps, target: 2, label: 'jumps' }, { id: 'all', verb: 'collect', seconds: 60, goal: 'Take all ten', of: 'coin', target: 10, label: 'coins' },
  ],
  play(g) {
    g.plane({ size: 60, mat: 'olive' }); g.state.jumps = 0; const wall = g.box({ pos: [7, 1, 7], size: [5, 2, 1], mat: 'gray' }), lift = g.box({ pos: [-8, 0.2, 5], size: [4, 0.4, 4], body: 'kinematic', mat: 'tan' }); lift.update = () => { lift.pos.x = -8 + Math.sin(g.time) * 2 }; void wall
    for (const p of g.players) { const e = g.creature('robot', { pos: [p.index * 3 - 4, 0, -2], control: p, color: p.color }); e.on('jump', () => { g.state.jumps++ }) }
    for (let i = 0; i < 10; i++) { const a = g.range(0, 6.28), r = g.range(3, 13); g.pickup({ shape: 'coin', tag: 'coin', pos: [Math.sin(a) * r, Math.cos(a) * r], get: (who) => { if (!who.player) return; who.player.score++; if (g.hub.mode !== 'shared-world' && g.player.score === 10) g.win() } }) }
  },
})`
let coins; const game = () => coins ??= made('coins', COINS)

test('the page of a game passes the checker of 52in1, and carries its client unchanged', async () => {
  const b = await game(), said = JSON.parse(spawnSync(process.execPath, [path.join(ROOT, 'tools/hub/catalogue-check.mjs'), '--offline', '--json', b.file], { encoding: 'utf8', maxBuffer: 1e8 }).stdout), all = said.games.flatMap((x) => x.problems); assert.deepEqual(all.map((x) => `${x.level}: ${x.text}`), [])
  const client = fs.readFileSync(path.join(ROOT, 'tools/hub/session.js'), 'utf8'); assert.match(client, /aihub-session 1\.5\.0/); assert.equal(b.html.slice(b.html.indexOf('<script>') + 8).slice(0, client.length), client, 'the first script of the page is the client, letter for letter')
})
test('outside 52in1 the game opens as always, and tells the page around it when somebody plays', async () => {
  const b = await game(), { openGame } = await import('../tools/browser.mjs'), s = await openGame(b, { sees: false, tool: { quality: 'low', scene: undefined } }); try {
    assert.equal(s.state, 'ready'); assert.deepEqual(await s.page.evaluate(() => [__geco.g.sceneName, __geco.g.hub.mode ?? null, AIHub.active]), ['title', null, false]); await s.page.evaluate(() => { window.__heard = 0; addEventListener('52in1:playing', () => { window.__heard++ }) }); await s.page.evaluate(() => __geco.run(1)); assert.equal(await s.page.evaluate(() => window.__heard), 0)
    await s.page.evaluate(() => { __geco.g.go('play', {}, 0) }); await s.page.evaluate(() => __geco.run(1)); assert.equal(await s.page.evaluate(() => window.__heard), 1); assert.deepEqual((await s.problems()).map((p) => p.text), [])
  } finally { await s.close() }
})

/** One round of the coin game in the harness, over its poor network. */
async function plays(b, only, o) {
  const [r] = roundsOf(b.page.hub.table, ['moment', 'short'], only), ctx = await roomy(await browser(), 1, b.file), { server, port } = await serve(b.file)
  try { const x = await round(ctx, port, r, o); assert.ok(x.pass, x.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join('\n') + '\n' + x.log.slice(-30).join('\n')); assert.deepEqual(x.errors.filter((e) => !/pointer-lock/.test(e)), []); assert.equal(x.apart, 0, 'the worlds are not the same any more'); return x } finally { server.close(); await ctx.close() }
}
const worst = (x, f) => Math.max(...x.smooth.pictures.filter((p) => p.judged).map(f))
test('parallel: two play for themselves, and the first who leaves ends nothing', async () => { await plays(await game(), { mode: 'parallel', run: 'host-leave' }) })
test('ghost: three see each other move smoothly', async () => { const x = await plays(await game(), { mode: 'ghost', players: 3 }); assert.ok(worst(x, (p) => p.still) < 0.05); assert.ok(worst(x, (p) => p.jumps) < 0.5); assert.ok(worst(x, (p) => p.lag - p.network) < 220) })
test('challenges: every one opens by its name and gives a result that adds up', async () => { await plays(await game(), { mode: 'moments', run: 'every' }) })
test('one world for three, run by the second of them: everybody moves smoothly, and oneself at once', async () => {
  const x = await plays(await game(), { mode: 'versus', run: 'host' }); assert.ok(worst(x, (p) => p.still) < 0.08); assert.ok(worst(x, (p) => p.jumps) < 0.8); for (const p of x.smooth.pictures.filter((p) => p.judged && p.viewer === 'p1')) assert.ok(p.lag > 50, `${p.owner} sees itself move ${Math.round(p.lag)} ms before the host does`)
})
test('one world, run by a copy that nobody plays on', async () => { await plays(await game(), { mode: 'versus', run: 'server' }) })

test('how somebody answers to the stick is found out by watching', async () => {
  const code = (await esbuild({ stdin: { contents: "export { Habit } from './habit'; export { Vector3 } from 'three'", resolveDir: path.join(ROOT, 'engine/net/hub'), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' })).outputFiles[0].text, { Habit, Vector3 } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  for (const [name, rule] of Object.entries({ 'a speed that is set': (v, d) => d * 6, 'one that is led there': (v, d) => v + (d * 7 - v) * 0.15, 'a push against a drag': (v, d) => (v + d * 0.5) * 0.96 })) {
    const h = new Habit(), e = { pos: new Vector3(), vel: new Vector3(), _p0: new Vector3(), _v0: new Vector3() }, v = { x: 0, z: 0 }, dir = new Vector3(), step = (o, v) => { v.x = rule(v.x, dir.x); v.z = rule(v.z, dir.z); o.x += v.x / 60; o.z += v.z / 60 }
    for (let i = 0; i < 240; i++) { const a = Math.floor(i / 25) * 1.9; dir.set(i % 50 < 40 ? Math.sin(a) : 0, 0, i % 50 < 40 ? Math.cos(a) : 0); e._p0.copy(e.pos); step(e.pos, v); h.see(e, dir) }
    assert.ok(h.sure > 0.8, `${name}: ${h.sure}`); const ahead = { pos: e.pos.clone(), vel: e.vel }, w = { ...v }; h.begin(); for (let i = 0; i < 30; i++) { dir.set(Math.sin(i / 9), 0, Math.cos(i / 9)); step(e.pos, w); h.go(ahead, dir) } assert.ok(ahead.pos.distanceTo(e.pos) < 0.05, `${name}: ${ahead.pos.distanceTo(e.pos).toFixed(3)} m off after half a second`)
  }
})
