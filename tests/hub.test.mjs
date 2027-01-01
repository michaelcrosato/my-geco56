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
  assert.equal((await tagsOf({}, { controls: ['jump', 'dash'], players: 1 }))['hub:controls'], 'WASD or left stick to move; Space or Cross to jump; Shift or Circle to dash')
  const kart = await made('sets', `import { game, vehicleControls } from 'geco'\ngame({ title: 'Mud', players: 2, controls: vehicleControls('kart', { honk: true }), hub: { genre: 'Racing', goal: 'Be home first', about: 'Mud.', model: 'Claude Opus 5.6', play: ['parallel', 'split-screen versus 2'] }, play(g) { void g } })`)
  assert.equal(Object.fromEntries(kart.page.hub.tags)['hub:dualsense'], 'light bar, adaptive triggers'); assert.equal(Object.fromEntries((await game()).page.hub.tags)['hub:dualsense'], 'light bar', 'no button of this game lies on a trigger')
  assert.match(Object.fromEntries(kart.page.hub.tags)['hub:controls'], /^WASD, or left stick and R2, to drive; arrows to drive for a second player at the keyboard; Space or R1 to drift/)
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

const COINS = `import { game, t } from 'geco'
game({
  title: 'Coin Meadow', tagline: 'Ten coins', controls: ['jump'], players: { max: 4 }, page: { about: 'Robots race for coins.', color: '#d98a2b' },
  hub: { genre: 'Platformer', goal: 'Take all ten coins first', play: ['parallel', 'ghost 2-4', 'shared-world versus 2-4', 'same-screen versus 2-4'], label: 'coins', model: 'Claude Opus 5.6', effort: 'high', harness: 'Claude Code', rounds: { versus: { kind: 'most', seconds: 90, goal: 'Take the most coins' } } },
  challenges: [
    { id: 'three', verb: 'collect', seconds: 10, goal: 'Take three coins', of: 'coin', target: 3, label: 'coins' }, { id: 'stay', verb: 'survive', kind: 'hold', seconds: 6, goal: 'Stay on the lawn' }, { id: 'most', verb: 'score', kind: 'most', seconds: 9, goal: 'As many as you can', of: 'coin', target: 4, label: 'coins' },
    { id: 'pole', verb: 'reach', seconds: 8, goal: 'Get to the pole', to: [0, 0, 12] }, { id: 'jump', verb: 'jump', seconds: 7, goal: 'Jump twice', score: (g) => g.state.jumps, target: 2, label: 'jumps' }, { id: 'all', verb: 'collect', seconds: 60, goal: 'Take all ten', of: 'coin', target: 10, label: 'coins' },
  ],
  play(g) {
    g.hud.html('tip', t\`Take every coin\`); g.plane({ size: 60, mat: 'olive' }); g.state.jumps = 0; const wall = g.box({ pos: [7, 1, 7], size: [5, 2, 1], mat: 'gray' }), lift = g.box({ pos: [-8, 0.2, 5], size: [4, 0.4, 4], body: 'kinematic', mat: 'tan' }); lift.update = () => { lift.pos.x = -8 + Math.sin(g.time) * 2 }; void wall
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

test('--shots films one round of each way, out of those that were asked for', () => {
  const online = [['parallel', [1, 8]], ['ghost', [2, 6]], ['moments', [1, 8]]].map(([where, seats]) => ({ where, word: where, seats })), film = (only) => roundsOf({ online }, ['moment'], { ...only, film: true }).map((r) => `${r.way.word} ${r.n}${r.more.scenario ? ' ' + r.more.scenario : ''}`)
  assert.deepEqual(film({}), ['parallel 2', 'ghost 2', 'moments 2']); assert.deepEqual(film({ players: '3' }), ['ghost 3']); assert.deepEqual(film({ mode: 'moments', run: 'every' }), ['moments 1 every']); assert.deepEqual(film({ players: '9' }), [])
})
/** One round of the coin game in the harness, over its poor network. */
async function plays(b, only, o) {
  const [r] = roundsOf(b.page.hub.table, ['moment', 'short'], only), ctx = await roomy(await browser(), 1, b.file), { server, port } = await serve(b.file)
  try { const x = await round(ctx, port, r, o); assert.ok(x.pass, x.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join('\n') + '\n' + x.log.slice(-30).join('\n')); assert.deepEqual(x.errors.filter((e) => !/pointer-lock/.test(e)), []); assert.equal(x.apart, 0, 'the worlds are not the same any more'); return x } finally { server.close(); await ctx.close() }
}
test('a page that the system ends is no round that the game has lost', async () => {
  const b = await game(), [r] = roundsOf(b.page.hub.table, ['moment', 'short'], { mode: 'parallel' }), ctx = await roomy(await browser(), 1, b.file), { server, port } = await serve(b.file)
  ctx.on('page', (p) => p.on('framenavigated', (f) => { if (/harness/.test(f.url())) void ctx.newCDPSession(p).then((c) => c.send('Page.crash')).catch(() => {}) }))
  try { await assert.rejects(round(ctx, port, r), /crashed/) } finally { server.close(); await ctx.close() }
})
const worst = (x, f) => Math.max(...x.smooth.pictures.filter((p) => p.judged).map(f))
test('parallel: two play for themselves, the first who leaves ends nothing, and once it is over nothing moves, is heard or answers', async () => {
  const { told } = await plays(await game(), { mode: 'parallel', run: 'host-leave' }, { tell: `new Promise((r) => { const { g } = window.__geco, { tick } = g.clock; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); setTimeout(() => r([g.clock.tick - tick, g.input.move.y, g.audio.ctx?.state === 'running' && !g.audio.hushed]), 400) })` })
  assert.ok(told.length); for (const x of told) assert.deepEqual(x, [0, 0, false])
})
test('ghost: three see each other move smoothly', async () => { const x = await plays(await game(), { mode: 'ghost', players: 3 }); assert.ok(worst(x, (p) => p.still) < 0.05); assert.ok(worst(x, (p) => p.jumps) < 0.5); assert.ok(worst(x, (p) => p.lag - p.network) < 220) })
test('challenges: every one opens by its name and gives a result that adds up', async () => { await plays(await game(), { mode: 'moments', run: 'every' }) })
test('one world for three, run by the second of them: everybody moves smoothly, and oneself at once, whatever language they read', async () => {
  const x = await plays(await game(), { mode: 'versus', run: 'host' }, { langs: ['en', 'en-XA', 'ar-XB'], tell: `[document.documentElement.lang, document.querySelector('.ui-task-goal').textContent]` })
  const [b, c] = x.told.slice(-2) /* the harness has closed the first page by then */; assert.deepEqual([b[0], c[0]], ['en-XA', 'ar-XB']); assert.match(b[1], /^\[.*\]$/); assert.doesNotMatch(c[1], /^\[|^Take/); assert.ok(worst(x, (p) => p.still) < 0.08); assert.ok(worst(x, (p) => p.jumps) < 0.8); for (const p of x.smooth.pictures.filter((p) => p.judged && p.viewer === 'p1')) assert.ok(p.lag > 50, `${p.owner} sees itself move ${Math.round(p.lag)} ms before the host does`)
})
test('one world, run by a copy that nobody plays on', async () => { await plays(await game(), { mode: 'versus', run: 'server' }) })

const VOLLEY = `import { game } from 'geco'
game({
  title: 'Volley', tagline: 'Two rifles', controls: { fire: { key: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] /* the harness presses arrows, w, a and d at random; were it one of them, a slow machine would hardly shoot */ } }, players: { max: 2 }, page: { about: 'Two riflemen.' }, hub: { genre: 'Shooter', goal: 'Hit the other', play: ['shared-world versus 2'], kind: 'most', seconds: 60, model: 'Claude Opus 5.6' },
  play(g) {
    g.plane({ size: 80, mat: 'olive' }); const n = g.session.n = { fired: [0, 0], shown: [0, 0] }, fx = g.fx, near = (at) => g.players.map((p) => p.entity).sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at))[0].player.index
    g.fx = Object.assign((name, at, o) => { if (name === 'muzzle') n.shown[near(at)]++; return fx(name, at, o) }, fx); g.on('fire', (c) => { n.fired[c.player.index]++ })
    for (const p of g.players) { const h = g.character('knight_m', { pos: [p.index * 24 - 12, 0], control: p, hp: 1000, speed: 2 }); h.arm('rifle'); h.on('hurt', (i) => { if (i.from?.player) i.from.player.score++ }) }
  },
})`
test('a shot of one\'s own is seen at once and only once, and the rules hear of it when the world gets there', async () => {
  const { told: [host, guest] } = await plays(await made('volley', VOLLEY), { mode: 'versus', run: 'round' }, { tell: 'window.__geco.g.session.n' }); assert.ok(host.fired[1] > 4, JSON.stringify([host, guest]))
  for (const i of [0, 1]) { assert.ok(Math.abs(guest.fired[i] - host.fired[i]) <= 4, JSON.stringify([host, guest])); assert.ok(Math.abs(guest.shown[i] - guest.fired[i]) <= 4, JSON.stringify([host, guest])); assert.equal(host.shown[i], host.fired[i]) }
})

// As over a poor line the world gets the buttons 26 steps late, and Ahead at once. Where that has the hero then has to be where the world gets to in the end.
const FORESEEN = `import { game, vec } from 'geco'
import { Ahead } from ${JSON.stringify(path.join(ROOT, 'engine/net/hub/ahead'))}
const LATE = 26
game({
  title: 'Foreseen', tagline: 'Where one is going to be', controls: { jump: true, dash: true, attack: true, roll: true, sprint: true, fire: true, hook: true },
  play(g, { kind }) {
    const cake = kind === 'cake' && g.floor({ at: [0, 12, 0], r: 6, style: 'cake', pieces: 1.7, layers: 4, gap: 3 }); if (cake) g.every(1.6, () => { cake.drop(p.entity, { warn: 0.8 }) }); g.plane({ size: 200, mat: 'olive' }); if (kind !== 'cake') for (let i = 0; i < 12; i++) g.box({ pos: [Math.sin(i * 0.9) * (6 + i % 3 * 3), 0.6, Math.cos(i * 0.9) * (6 + i % 3 * 3)], rot: i, size: [3, 1.2, 1], mat: 'gray' })
    const p = g.player, at = { pos: cake ? [0, 12.1, 0] : [0, 0], control: p }, own = { r: 0.4, h: 1.6, pos: [0, 0.8, 0] }, e = p.entity = /character|hook/.test(kind) ? g.character('knight_m', { ...at, fight: true }) : kind === 'gun' ? g.character('knight_m', at) : kind === 'creature' ? g.creature('pig', at) : /ball|charge|cake/.test(kind) ? g.creature('pig', { ...at, physics: 'ball', mass: 60 }) : kind === 'kart' ? g.vehicle('kart', at) : kind === 'actor' ? g.actor('fox', { ...at, speed: 14, ahead: true, step(dt, i, me) { me.settle(dt); me.n.way = (me.n.way ?? 0) - i.move.x * 1.6 * dt; me.yaw = me.n.way; me.go(me.speed + ((i.move.y > 0 ? me.top : 0) - me.speed) * 0.8 * dt, 5) } }) : g.capsule({ ...own, ...(kind === 'loose' ? { body: 'dynamic', upright: true, mass: 60 } : { body: 'kinematic' }) })
    if (kind === 'hook') { g.state.caught = 0; e.on('hook', () => { g.state.caught++ }); g.hook(e); for (let i = 0; i < 22; i++) g.hook.post([Math.sin(i * 2.4) * (3 + i * 1.6), i % 3 ? 6 + i % 4 : 0, Math.cos(i * 2.4) * (3 + i * 1.6)]) }
    if (kind === 'gun') e.arm('rifle'); if (kind === 'charge') g.abilities(e, { dash: { every: 0.6, charge: 0.4, ahead: true, run: (_at, power) => { e.dash({ speed: 8 + 6 * power }) } } }); if (kind === 'moved') g.update((dt) => { e.pos.addScaledVector(p.input.dir, 6 * dt) }); if (kind === 'loose') g.update(() => { for (const k of ['x', 'z']) e.vel[k] += (p.input.dir[k] * 6 - e.vel[k]) * 0.15 })
    if (!g.$line) { const tick = g._tick.bind(g); g._tick = async () => { await tick(); g.emit('stepped') }; g.$line = { A: new Ahead(g), way: [], seq: 0 } }
    const L = g.$line, { A, way } = L, first = L.seq, off = g.state.off = [], tips = new Map(), dice = (k) => { const x = Math.sin(k * 127.1 + 3) * 43758.5453; return x - Math.floor(x) }
    g.inputs.source = (local) => {
      const n = L.seq - first, k = Math.floor(n / 24), a = dice(k) * 6.28, still = cake || /asked/.test(kind), go = dice(k + 0.5) > 0.2 && !still ? 1 : 0; p.input.set({ dir: vec(Math.sin(a) * go, 0, Math.cos(a) * go), press: n % 24 === 5 && !still ? [(kind === 'hook' ? ['hook', 'jump', 'hook', 'dash'] : ['jump', 'dash', 'attack', 'roll'])[Math.floor(dice(k + 0.7) * 4)]] : [], hold: kind === 'hook' && n % 48 > 4 && n % 48 < 34 ? ['hook'] : kind === 'charge' ? n % 48 > 8 && n % 48 < 34 ? ['dash'] : [] : k % 3 ? [] : ['fire', 'sprint'] })
      const f = g.inputs.sample(p, new Uint8Array(41)); A.press(++L.seq, f); way.push(f); return [way.length > LATE ? way.shift() : new Uint8Array(41)]
    }
    g.on('stepped', () => { const used = Math.max(0, L.seq - LATE), then = tips.get(used), before = g.rng.state.toString() + g.entities.length; if (then) off.push(then.distanceTo(e.pos)); A.follow(used); const s = A.steps.at(-1); if (s?.there) { const w = s.there.pos.clone(); if (s.there.on) w.add(s.there.on.pos); tips.set(s.seq, w) } if (before !== g.rng.state.toString() + g.entities.length) g.state.traces = true })
  },
})`
test('where a hero is going to be is known half a second before the world gets there', async () => {
  const { openGame } = await import('../tools/browser.mjs'), s = await openGame(await made('foreseen', FORESEEN), { sees: false, tool: { quality: 'low', scene: 'title' } }); try {
    for (const [kind, half, most] of [['character', 0.001, 0.02], ['hook' /* flights, swings and what follows them */, 0.001, 0.05], ['gun', 0.001, 0.02], ['creature', 0.001, 0.02], ['kart', 0.01, 0.4], ['actor', 0.005, 3 /* a craft at full speed against the corner of a box */], ['moved', 0.001, 0.02], ['ball', 0.01, 0.2], ['cake' /* the floor falls away under it, which it knows beforehand */, 0.01, 0.4], ['charge', 0.04, 0.4], ['loose', 0.02, 0.6]]) {
      await s.page.evaluate((kind) => { __geco.g.go('play', { kind }, 0) }, kind); await s.page.evaluate(() => __geco.run(9)); const { off, traces, caught = 9 } = await s.page.evaluate(() => __geco.g.state), l = off.slice(-420).sort((a, b) => a - b), at = (k) => l[Math.floor(l.length * k)]
      assert.equal(l.length, 420, kind); assert.ok(caught > 5, `it caught ${caught} times`); assert.ok(at(0.5) < half && at(0.97) < most, `${kind}: ${at(0.5).toFixed(3)} m off in the middle, ${at(0.97).toFixed(3)} m at most`); assert.ok(!traces, `${kind} leaves traces in the world`)
    }
  } finally { await s.close() }
})
test('what a hero was asked for is answered when he has done it in the world, and not as soon as that is foreseen', async () => {
  const { openGame } = await import('../tools/browser.mjs'), s = await openGame(await made('asked', FORESEEN), { sees: false, tool: { quality: 'low', scene: 'title' } }); try {
    await s.page.evaluate(() => { __geco.g.go('play', { kind: 'asked character' }, 0) }); await s.page.evaluate(() => __geco.run(1)); await s.page.evaluate(() => { const { g } = __geco, e = g.player.entity, from = g.clock.tick; void e.do('roll').then((ok) => { g.state.answer = [ok, e.motion.name, g.clock.tick - from] }) })
    await s.page.evaluate(() => __geco.run(0.3)); assert.equal(await s.page.evaluate(() => __geco.g.player.entity.motion.name), 'roll'); await s.page.evaluate(() => __geco.run(2)); const [ok, name, n] = await s.page.evaluate(() => __geco.g.state.answer); assert.equal(ok, true); assert.notEqual(name, 'roll', `after ${n} steps he is told that it is done, and is still at it`)
  } finally { await s.close() }
})
/** A module of the engine that needs no page. */
const module = async (code) => import('data:text/javascript;base64,' + Buffer.from((await esbuild({ stdin: { contents: code, resolveDir: path.join(ROOT, 'engine/net/hub'), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'silent' })).outputFiles[0].contents).toString('base64'))
test('a loose body worked out by hand stays with the physics library', async () => {
  const { carry, Slab, Vector3, Quaternion } = await module("export { carry } from './loose'; export { Slab } from '../../kit/floor/plan'; export { Vector3, Quaternion } from 'three'"), { default: R } = await import('@dimforge/rapier3d-compat'), C = R.ColliderDesc; await R.init()
  for (const [name, shape, locked, rubs, bounce, holes] of [['a ball that stands', C.ball(0.5), true, 0, 0.55], ['a ball over holes in a floor', C.ball(0.7), true, 0, 0.1, true], ['a marble', C.ball(0.5), false, 0.7, 0.1], ['a capsule', C.capsule(0.4, 0.4), true, 0.7, 0.1], ['a box', C.cuboid(0.4, 0.5, 0.4), true, 0.3, 0.1], ['a box with round edges', C.roundCuboid(0.3, 0.4, 0.5, 0.1), true, 0, 0.1]]) {
    const world = new R.World({ x: 0, y: -25, z: 0 }), add = (d, p, tip = 0, turn = 0) => world.createCollider(d.setTranslation(...p).setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tip))).setFriction(0.7).setRestitution(0.1))
    if (holes) { const tile = 1.3, floor = new Slab(Array.from({ length: 1600 }, (_, k) => { const x = (k % 40 - 20) * tile, z = (Math.floor(k / 40) - 20) * tile; return { poly: [[x, z], [x, z + tile], [x + tile, z + tile], [x + tile, z]] } }), 0.7); world.createCollider(C.trimesh(floor.points, floor.faces((k) => (k % 40 * 7 + Math.floor(k / 40) * 3) % 5 > 0), R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.7).setRestitution(0.1)) }
    add(C.cuboid(60, 0.1, 60), [0, holes ? -1.2 : -0.1, 0]); if (!holes) for (let i = 0; i < 24; i++) add(C.cuboid(1.5, 0.6, 0.5), [Math.sin(i * 0.9) * (4 + i % 4 * 3), 0.6, Math.cos(i * 0.9) * (4 + i % 4 * 3)], i % 3 ? 0 : 0.35, i)
    const d = R.RigidBodyDesc.dynamic().setTranslation(0, 2, 0); if (locked) d.lockRotations(); const rb = world.createRigidBody(d), c = world.createCollider(shape.setFriction(rubs).setRestitution(bounce), rb), way = [], off = [], v = new Vector3(); c.setMass(60); world.step()
    const dice = (n) => { const x = Math.sin(n * 127.1 + 3) * 43758.5453; return x - Math.floor(x) }, legs = (v, n) => { const a = dice(Math.floor(n / 24)) * 6.28; v.x += (Math.sin(a) * 6 - v.x) * 0.15; v.z += (Math.cos(a) * 6 - v.z) * 0.15; if (n % 72 === 5) v.y = 7 }
    for (let n = 0; n < 900; n++) {
      if (n % 13 === 0) { const e = { pos: new Vector3().copy(rb.translation()), vel: new Vector3().copy(rb.linvel()), quat: new Quaternion().copy(rb.rotation()) }, spin = new Vector3().copy(rb.angvel()); for (let i = 0; i < 26; i++) { legs(e.vel, n + i); carry({ R, world, gravity: 25, owners: new Map() }, e, rb, [c], spin) } way.push([n + 26, e.pos]) }
      legs(v.copy(rb.linvel()), n); rb.setLinvel(v, true); world.step(); for (const [m, p] of way) if (m === n + 1) off.push(p.distanceTo(rb.translation()))
    }
    off.sort((a, b) => a - b); assert.ok(off[off.length >> 1] < 0.03 && off[Math.floor(off.length * 0.9)] < 0.12, `${name}: ${off[off.length >> 1].toFixed(3)} m off in the middle, ${off[Math.floor(off.length * 0.9)].toFixed(3)} m for one in ten`); world.free()
  }
})
test('how somebody answers to the stick is found out by watching', async () => {
  const { Habit, Vector3 } = await module("export { Habit } from './habit'; export { Vector3 } from 'three'")
  for (const [name, rule] of Object.entries({ 'a speed that is set': (v, d) => d * 6, 'one that is led there': (v, d) => v + (d * 7 - v) * 0.15, 'a push against a drag': (v, d) => (v + d * 0.5) * 0.96 })) {
    const h = new Habit(), e = { pos: new Vector3(), vel: new Vector3() }, v = { x: 0, z: 0 }, dir = new Vector3(), step = (o, v) => { v.x = rule(v.x, dir.x); v.z = rule(v.z, dir.z); o.x += v.x / 60; o.z += v.z / 60 }
    for (let i = 0; i < 240; i++) { const a = Math.floor(i / 25) * 1.9; dir.set(i % 50 < 40 ? Math.sin(a) : 0, 0, i % 50 < 40 ? Math.cos(a) : 0); step(e.pos, v); h.see(e, dir) }
    assert.ok(h.sure > 0.8, `${name}: ${h.sure}`); const ahead = { pos: e.pos.clone(), vel: e.vel }, w = { ...v }; h.begin(); for (let i = 0; i < 30; i++) { dir.set(Math.sin(i / 9), 0, Math.cos(i / 9)); step(e.pos, w); h.go(ahead, dir) } assert.ok(ahead.pos.distanceTo(e.pos) < 0.05, `${name}: ${ahead.pos.distanceTo(e.pos).toFixed(3)} m off after half a second`)
  }
})
