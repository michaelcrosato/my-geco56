import test, { after } from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { esbuild as build } from '../tools/bundle.mjs'
import { buildGame, ROOT } from '../tools/build.mjs'
import { browser, closeBrowser, newWindow, patience, unseen } from '../tools/browser.mjs'
import { net } from '../tools/net.mjs'
import { play } from './harness.mjs'
import { startRelay } from '../tools/relay.mjs'

const dirs = []; after(async () => { await closeBrowser(); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })
/** Engine code that needs no browser. */
const load = async (code) => import('data:text/javascript;base64,' + Buffer.from((await build({ stdin: { contents: code, resolveDir: path.join(ROOT, 'engine/net'), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'chrome87' })).outputFiles[0].text).toString('base64'))
/** Two or more tabs of one browser playing the same game, with a slow and lossy line between them. No internet. */
async function room(n, body, { config = '', sim = { ping: 40, jitter: 10, loss: 3 }, tool = {}, start = true } = {}) {
  const dir = path.join(ROOT, '.cache', 'tests', `net-${process.pid}-${dirs.length}`); fs.mkdirSync(dir, { recursive: true }); dirs.push(dir)
  fs.writeFileSync(path.join(dir, 'main.ts'), /\bgame\s*\(/.test(body) ? body : `import { game } from 'geco'\ngame({ title: 'Net test ${dirs.length}', controls: ['jump'], players: { max: 4, online: true, ${config} }, play(g, params) {\n${body}\n} })\n`)
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }), ctx = await (await browser()).newContext({ viewport: { width: 320, height: 180 } }), pages = []
  const add = async (name, hash = '') => {
    const p = await newWindow(ctx), x = { p, name, eval: (fn, arg) => p.evaluate(`(${String(fn)})(window.__geco.g, ${JSON.stringify(arg) ?? 'undefined'})`) }; p.on('pageerror', (e) => { x.crash = e.message }); await unseen(p, true)
    await p.addInitScript((t) => { window.__GECO_TOOL = t }, { quality: 'low', mute: true, net: { where: ['tabs'], sim, ...tool } }); await p.goto(pathToFileURL(built.file).href + hash, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready || window.__geco?.failed, null, { timeout: await patience(30000) })
    await x.eval((g, n) => { if (g?.net) g.net.name = n }, name); pages.push(x); return x
  }
  const s = {
    pages, add, code: '', all: (fn, arg) => Promise.all(pages.map((x) => x.eval(fn, arg))),
    async until(fn, arg, ms = 25000) { const t = Date.now(); ms = await patience(ms); for (;;) { const r = await s.all(fn, arg); if (r.every(Boolean)) return r; if (Date.now() - t > ms) throw new Error(`waited ${ms} ms for ${fn}\n  got ${JSON.stringify(r)}\n  ${JSON.stringify(await s.all((g) => [g.net.status, g.net.why, g.net.session?.step, g.net.session?.log.last, g.players.map((p) => p.name + (p.bot ? ' bot' : '') + (p.local ? '*' : ''))]))}`); await new Promise((k) => setTimeout(k, 40)) } },
    /** Lets everybody play on for so many steps (60 are a second), without a word about how fast. */ async play(steps) { const to = Math.max(...await s.all((g) => g.net.session.step)) + steps; await s.until((g, to) => g.net.session.step >= to, to, 8000 + steps * 50) },
    /** Nobody drifted, and the same step gave the same fingerprint everywhere. */
    async same() {
      assert.ok((await s.all((g) => !(g.camera.target?.tags && g.player.entity) || g.camera.target === g.player.entity)).every(Boolean), 'a camera looks at somebody else')
      const got = await s.all((g) => ({ differed: g.net.session.differed, at: g.net.session.differ?.step, prints: [...g.net.session.prints] })), first = new Map(got[0].prints); let n = 0
      for (const x of got) { assert.equal(x.differed, 0, `out of step ${x.differed} times, first found on step ${x.at}`); for (const [k, v] of x.prints) if (first.has(k)) { n++; assert.equal(v, first.get(k), `step ${k}`) } } assert.ok(n > 1, 'nothing was compared')
    },
    /** Everybody is in the same round again, under this host, and nobody still waits to be told of it. */
    async together(host) { const t = Date.now(), ms = await patience(25000); for (let n = 0; n < 4; await new Promise((k) => setTimeout(k, 60))) { const l = await s.all((g) => { const s = g.net.session, r = s?.h.room; return s?.on && !s.stale && !s.starting && !s.catching && g.net.status === 'playing' && s.log.last - s.step < 20 && [`${g.net.people.find((p) => p.host)?.name} ${r.term} ${s.scene.at}`, s.step] }), far = l.map((x) => x[1]); n = l.every((x) => x && x[0] === l[0][0]) && l[0][0].startsWith(host + ' ') && Math.max(...far) - Math.min(...far) < 40 ? n + 1 : 0; if (Date.now() - t > ms) throw new Error(`not together under ${host} after ${ms} ms: ${JSON.stringify(l)}`) } },
    /** Problems reported in the pages. */ problems: () => s.all(() => window.__geco.reports.map((r) => r.text)), close: () => ctx.close(),
  }
  const host = await add('Ann'); s.code = await host.eval((g) => g.net.create())
  for (const name of ['Bob', 'Cy', 'Dee'].slice(0, n - 1)) { const x = await add(name); assert.equal(await x.eval((g, c) => g.net.join(c), s.code), true) }
  if (start) { await host.eval((g) => g.net.start()); await s.until((g) => g.net.status === 'playing' && g.net.session.step > 30) }
  return s
}
const ARENA = `
  g.plane({ size: 40, mat: 'olive' }); for (let i = 0; i < 10; i++) g.box({ pos: [g.range(-4, 4), 1 + i, g.range(-4, 4)], size: 0.8, body: 'dynamic', tag: 'crate' })
  for (const p of g.players) { const e = p.entity = g.ball({ pos: [p.index * 3 - 4, 1, -5], r: 0.6, body: 'dynamic', tag: 'hero' }); e.update = () => { e.vel.x += p.input.dir.x * 0.5; e.vel.z += p.input.dir.z * 0.5; if (p.input.pressed('jump')) { e.vel.y = 6; p.score++ } }; p.think = () => p.input.set({ dir: { x: Math.sin(g.time + p.index), z: Math.cos(g.time) } }) }
  for (const p of g.players) p.camera.follow(p.entity)
  g.every(0.5, () => { g.pick(g.all('crate')).vel.y += g.range(2, 5) })`
/** Takes away its network, or gives it back: it hears nothing, and nobody hears it. */
const cut = (x, on) => x.eval((g, on) => {
  const { room } = g.net, line = Object.getPrototypeOf([...room.lines.values()][0]), whole = window.whole ??= { take: line.take, go: line.go }, no = () => {}
  Object.assign(line, on ? { take: no, go: no } : whole); if (on) room.note = room.shout = no; else { delete room.note; delete room.shout }
}, on)
/** From its next picture on it stands still for so long, like a phone that sleeps: nothing runs, and what comes in waits. */
const sleep = (x, ms) => x.eval((g, ms) => { const s = g.net.session, flush = s.flush.bind(s); s.flush = (t) => { s.flush = flush; const from = performance.now(); while (performance.now() - from < ms); flush(t) } }, ms)
const nap = (ms) => new Promise((k) => setTimeout(k, ms)), leads = async (x) => { for (let t = Date.now(); !(await x.eval((g) => g.net.host)); await nap(50)) if (Date.now() - t > 30000) throw new Error(`${x.name} never leads`) }
const move = (g) => { let t = 0; setInterval(() => { t++; g.player.input.set({ move: [Math.sin(t * 1.3), Math.cos(t)], press: t % 3 ? [] : ['jump'] }) }, 200) }

test('sin, pow and the others give the exact bits they gave when this was written', async () => {
  const { exact } = await load(`export { exact } from './dmath'`), f = new Float64Array(1), u = new Uint32Array(f.buffer); let h = 0
  for (let i = 1; i < 40000; i++) { const x = i * 0.7321 - 12000, y = i * 0.01 + 0.003; for (const v of [exact.sin(x), exact.cos(x * 40), exact.tan(x), exact.atan2(x, y), exact.exp(x / 100), exact.log(y), exact.pow(y, 1.7), exact.pow(y, -0.3), exact.asin(i % 1000 / 1000), exact.acos(i % 1000 / 1000), exact.cbrt(x), exact.hypot(x, y), exact.tanh(x / 900), exact.log2(y), exact.expm1(y / 50)]) { f[0] = v; h = Math.imul(h ^ u[0], 0x9e3779b1) ^ u[1] } }
  assert.equal(h >>> 0, 124139751)
  for (const [k, x] of [['sin', 1.1], ['cos', 2.2], ['atan', 0.7], ['exp', 3.3], ['log', 5.5], ['cbrt', 10]]) assert.ok(Math.abs(exact[k](x) - Math[k](x)) < 1e-15 * Math.abs(Math[k](x)) * 4, k)
  assert.equal(exact.pow(2, 10), 1024); assert.equal(exact.log10(1000), 3); assert.equal(exact.log2(8), 3); assert.equal(exact.hypot(3, 4), 5); assert.ok(Number.isNaN(exact.pow(-8, 1 / 3))); assert.equal(exact.sin(-0), -0); assert.equal(exact.atan2(0, -1), Math.PI)
})
test('only what changed travels, and the log gives back every step', async () => {
  const { Log, Writer, Reader, putChange, getChange, FRAME_BYTES } = await load(`export * from './codec'; export { FRAME_BYTES } from '../input/input'`)
  const w = new Writer(), log = new Log(100), frames = []; let was = new Uint8Array(FRAME_BYTES)
  for (let i = 0; i < 300; i++) { const f = was.slice(); if (i % 3) f[i % FRAME_BYTES] = i; const c = new Writer(); putChange(c, was, f); log.add(c.done()); frames.push(f); was = f; if (i % 3 === 0) assert.equal(c.n, 1) }
  assert.equal(log.last, 399); const to = log.write(w, 150, 200), head = new Reader(w.done()); assert.equal(head.num(), 150); assert.equal(head.num(), to - 149); assert.ok(w.n < 210)
  const copy = new Log(100); for (let from = 100; copy.last < 399;) { const p = new Writer(); from = log.write(p, copy.last + 1, 300) + 1; copy.read(new Reader(p.done())); copy.read(new Reader(p.done())) }
  let now = new Uint8Array(FRAME_BYTES); for (let i = 0; i < 300; i++) { getChange(new Reader(copy.get(100 + i)), now); assert.deepEqual([...now], [...frames[i]]) }
  copy.drop(250); assert.equal(copy.first, 250); assert.deepEqual([...copy.get(399)], [...log.get(399)]); copy.cut(300); assert.equal(copy.last, 299); assert.deepEqual([...copy.get(299)], [...log.get(299)]); const gap = new Writer(); log.write(gap, 310, 1e6); copy.read(new Reader(gap.done())); assert.equal(copy.last, 299)
})
test('cutting a log never makes it longer, and two logs are the same up to the last step that the same host has put in order', async () => {
  const { Log } = await load(`export { Log } from './codec'`), log = (n, ...reigns) => { const l = new Log(100); for (let i = 0; i < n; i++) l.add(new Uint8Array([i])); for (const r of reigns) l.mark(...r); return l }, same = (a, b) => [a.same(b.reigns, b.last), b.same(a.reigns, a.last)]
  const fresh = log(0); fresh.cut(103); assert.equal(fresh.last, 99, 'nobody has told it steps 100 to 102'); fresh.add(new Uint8Array([7])); assert.deepEqual([fresh.last, ...fresh.get(100)], [100, 7])
  // Ann (1) has put steps in order up to 159, Bob (2) has gone on after her 129, Cy (3) after her 119, and Dee (4) after Bob's 149.
  const ann = log(60, [100, 1]), bob = log(50, [100, 1], [130, 2]), cy = log(70, [100, 1], [120, 3]), dee = log(90, [100, 1], [130, 2], [150, 4]); assert.deepEqual([same(ann, bob), same(bob, cy), same(ann, dee), same(bob, dee), same(dee, cy)], [[129, 129], [119, 119], [129, 129], [149, 149], [119, 119]])
  assert.equal(ann.same([[100, 9]], 160), -1, 'the same numbers, and nothing else in common'); const late = log(10, [100, 1], [130, 2], [150, 4]); assert.deepEqual(same(late, dee), [109, 109], 'who is still being told knows whose steps will come'); late.mark(110, 5); assert.deepEqual([late.reigns, same(late, dee)], [[[100, 1], [110, 5]], [109, 109]])
  dee.drop(140); assert.deepEqual([dee.reigns, same(dee, bob)], [[[130, 2], [150, 4]], [149, 149]])
})
test('a line whose other end begins anew under the same name goes on with what was promised, and takes nothing twice; who stands still for seconds does not make it slow', async () => {
  const { Line } = await load(`export { Line } from './link'`), key = new Uint8Array(32).fill(3), board = { name: 'this computer', ready: true, carries: true, shared: true, gap: 0 }, ends = {}, got = { ann: [], bob: [] }; let hold
  const begin = (me, other, was) => { const l = new Line(other, key, 'pub', { ice: [], post: (_, box) => { const go = () => { const f = ends[other].unseal(box); if (f) ends[other].take(f) }; if (hold) hold.push(go); else go() } }, 77); if (was) l.follows(was); l.onData = (d) => got[me].push(d.length > 100 ? d.length : d[0]); ends[me] = l; l.via(board); return l }
  const a = begin('ann', 'bob'), b = begin('bob', 'ann'); for (const i of [1, 2, 3]) a.sure(new Uint8Array([i])); b.sure(new Uint8Array([9])); assert.deepEqual(got, { ann: [9], bob: [1, 2, 3] })
  begin('bob', 'ann', b); a.sure(new Uint8Array([4])); begin('bob', 'ann'); a.sure(new Uint8Array([5])); a.sure(new Uint8Array(30000)); assert.deepEqual(got.bob, [1, 2, 3, 4, 5, 30000], 'Bob has begun anew twice, once without knowing what he had')
  hold = []; a.sure(new Uint8Array([6])); const late = hold; hold = undefined; const a2 = begin('ann', 'bob', a); a2.sure(new Uint8Array([7])); for (const go of late) go(); a2.sure(new Uint8Array([8])); ends.bob.sure(new Uint8Array([10])); assert.deepEqual([got.bob.slice(6), got.ann], [[7, 8], [9, 10]], 'what comes late from her old line is no longer heard')
  const { now } = performance; let t = 1e6; performance.now = () => t; try { const l = begin('ann', 'bob', a2); for (const ms of [80, 90, 85, 9000, 80]) { hold = []; t += 1000; l.tick(t); const pings = hold; hold = undefined; t += ms; for (const go of pings) go() } assert.ok(l.rtt < 250, `${l.rtt} ms there and back`) } finally { performance.now = now }
})
test('a screen that stutters swallows no press of a phone or a guest, but forgets old ones', async () => {
  const { Feed, blank } = await load(`export * from './pace'`), feed = new Feed(1), taps = [50, 130, 133, 400, 590]; let presses = 0, was = 0
  const use = () => { const on = feed.next()[0]; if (on && !was) presses++; was = on }, send = (i, on) => { const f = blank(); f[0] = on ? 1 : 0; feed.add(i, f) }
  for (let i = 1; i <= 600; i++) { send(i, taps.includes(i)); if (i % 6 === 0) use() } // 60 steps a second arrive, 10 are played
  for (let i = 0; i < 120; i++) use(); assert.equal(presses, taps.length)
  for (let i = 601; i <= 2400; i++) send(i, i % 20 === 0); presses = 0; for (let i = 0; i < 400; i++) use(); assert.ok(presses >= 4 && presses <= 16, `${presses} of 90 presses after half a minute away`)
})
test('drawing never moves the physics on; what stands in a zone from the start touches it, what was only made there does not', async () => {
  const s = await play(`const log: string[] = (g.state.log = []); const zone = g.box({ pos: [0, 1, 0], size: 2, body: 'sensor' }); zone.on('touch', (o) => log.push('in ' + o.name)); zone.on('untouch', (o) => log.push('out ' + o.name))
    g.box({ pos: [0, 0, 0], size: [30, 0.2, 30] }); g.box({ pos: [0, 0.6, 0], size: 0.5, body: 'dynamic', name: 'stands' }); const m = g.box({ pos: [0.5, 1, 0], size: 0.4, body: 'kinematic', name: 'made here' }); g.ray([0, 9, 0], { x: 0, y: -1, z: 0 }); m.pos.set(9, 1, 0)
    g.frame(() => { if (!g.state.wall && g.time > 0.5) { g.state.wall = 1; const w = g.box({ pos: [0, 5, 0], body: 'static' }); g.state.seen = [g.ray([0, 9, 0], { x: 0, y: -1, z: 0 })!.entity!.name || 'box', g.time]; w.remove() } })`)
  await s.run(1); assert.deepEqual(await s.eval((g) => g.state.log), ['in stands']); assert.deepEqual(await s.errors(), []); await s.close()
})
test('three machines play the same game, with physics, dice, timers and computer players', async () => {
  const s = await room(3, ARENA, { config: 'bots: true' }); await s.all(move); await s.play(210); await s.same()
  const who = await s.all((g) => g.players.map((p) => [p.name, p.bot, p.local])); assert.deepEqual(who[0].map((p) => p.slice(0, 2)), [['Ann', false], ['Bob', false], ['Cy', false], ['CPU 1', true]]); assert.deepEqual(who.map((w) => w.findIndex((p) => p[2])), [0, 1, 2])
  await s.until((g) => g.players.slice(0, 3).every((p) => p.score > 0)) // everyone's buttons reach every machine
  assert.deepEqual(await s.problems(), [[], [], []]); await s.close()
})
test('someone comes late, someone leaves, the host goes: the game goes on, the same for all', async () => {
  const s = await room(2, ARENA, { config: 'bots: true' }); await s.all(move); await s.play(90)
  const cy = await s.add('Cy'); assert.equal(await cy.eval((g, c) => g.net.join(c), s.code), true); await s.until((g) => g.net.status === 'playing' && g.players[2]?.name === 'Cy' && !g.players[2].bot); assert.equal(await cy.eval((g) => g.player.input.isForced), false, 'the computer still holds the stick of the place'); await cy.eval(move); assert.equal(await cy.eval((g) => g.player.index), 2)
  await s.play(72); await s.same(); const [ann] = s.pages.splice(0, 1); await ann.eval((g) => g.net.leave())
  await s.until((g) => g.players[0].bot && g.players[0].name === 'Ann'); assert.deepEqual(await s.all((g) => g.net.people.map((p) => [p.name, p.host])), Array(2).fill([['Bob', true], ['Cy', false]]))
  await s.play(90); await s.same()
  assert.equal(await ann.eval((g) => g.net.status), 'off'); await ann.p.waitForFunction((t) => window.__geco.g.time > t, await ann.eval((g) => g.time)) // whoever leaves can play on alone
  assert.deepEqual(await ann.eval((g) => g.players.map((p) => p.name + (p.bot ? ' bot' : ''))), ['Ann', 'Bob bot', 'Cy bot', 'CPU 2 bot']); await s.close()
})
test('someone who comes late builds the scene for their own character; without a free place they get a new one, or wait for the next scene', async () => {
  const body = (join) => `for (const p of g.players) p.entity = g.ball({ pos: [p.index * 2, 1, 0], name: p.name }); ${join}; g.state.mine = g.player.index; g.camera.follow(g.player.entity as any, 'top')`
  const s = await room(2, body(''), { config: 'bots: true' }), cy = await s.add('Cy'); await cy.eval((g, c) => g.net.join(c), s.code); await s.until((g) => g.players[2]?.name === 'Cy' && !g.players[2].bot)
  assert.deepEqual(await cy.eval((g) => [g.state.mine, g.player.name, g.camera.target === g.players[2].entity]), [2, 'Cy', true]); assert.deepEqual(await s.pages[0].eval((g) => [g.state.mine, g.camera.target === g.players[0].entity]), [0, true]); await s.close()
  const t = await room(2, body(`g.on('join', (p) => { p.entity = g.ball({ pos: [p.index * 2, 1, 0], name: p.name }) })`)), dee = await t.add('Dee'); await dee.eval((g, c) => g.net.join(c), t.code); await t.until((g) => g.players.length === 3 && g.players[2].entity?.name === 'Dee')
  await dee.p.waitForFunction(() => window.__geco.g.player.name === 'Dee'); await dee.eval(() => new Promise((r) => setTimeout(r, 200))); assert.deepEqual(await dee.eval((g) => [g.player.name, g.camera.target === g.players[2].entity]), ['Dee', true]); await t.close()
  // A part of the engine that waits for newcomers does not make characters for them.
  const u = await room(2, body(''), { start: false }); await u.all((g) => { g.plugins.push({ name: 'some part', sceneStart(g) { g.on('join', () => {}) } }); g.byOrder = undefined }); await u.pages[0].eval((g) => g.net.start()); await u.until((g) => g.net.status === 'playing' && g.net.session.step > 30)
  const eve = await u.add('Eve'); await eve.eval((g, c) => g.net.join(c), u.code); await u.until((g) => g.net.status === 'playing' && g.net.session.waiting.length === 1); assert.deepEqual(await eve.eval((g) => [g.players.length, g.players.some((p) => p.local)]), [2, false])
  await u.pages[1].eval((g) => g.restart(0)); await u.until((g) => g.players.length === 3 && g.players[2].name === 'Eve' && g.time < 9); assert.equal(await eve.eval((g) => g.state.mine), 2); await u.close()
})
test('g.bot() for everyone leaves people their characters, and the computer plays on for those who leave', async () => {
  for (const who of ['for (const p of g.players)', 'for (const p of g.players) if (p.bot)']) {
    const s = await room(2, `for (const p of g.players) p.entity = g.ball({ pos: [p.index * 3, 1, 0], body: 'dynamic' })\n${who} (g as any).bot?.(p, 'runner', { skill: 1 })`, { config: 'bots: true', start: false }), [ann, bob] = s.pages
    await s.all((g) => { g.bot = (p, how, o) => { p.bot = true; p.device = 'bot'; p.think = () => p.input.set({ dir: { x: o.skill, z: 0 } }); p.how = how } }); await ann.eval((g) => g.net.start()); await s.until((g) => g.net.status === 'playing' && g.net.session.step > 30)
    assert.deepEqual(await bob.eval((g) => g.players.map((p) => [p.bot, p.device === 'bot'])), [[false, false], [false, false], [true, true], [true, true]]);
    if (who.endsWith('players)')) { await s.all((g) => { for (const p of g.players) g.bot(p, 'runner', { skill: 1 }) }); assert.deepEqual(await bob.eval((g) => g.players.map((p) => p.bot)), [false, false, true, true], 'also when a later round makes them anew') }
    await bob.eval((g) => g.net.leave()); s.pages.splice(1, 1)
    await s.until((g) => g.players[1].bot && g.players[1].how === 'runner' && g.players[1].input.dir.x > 0.9); assert.deepEqual(await s.problems(), [[]]); await s.close()
  }
})
test('a new host that had received less than others gets the rest from them', async () => {
  const s = await room(3, ARENA, { config: 'bots: true' }); await s.all(move); const [ann, bob, cy] = s.pages
  await bob.eval((g) => { const s = g.net.session, read = s.steps.bind(s); s.steps = (r) => { if (g.net.host) read(r) }; s.wasDeaf = true }); const ahead = async () => { const [b, c] = await Promise.all([bob, cy].map((x) => x.eval((g) => g.net.session.step))); return c - b }
  for (let i = 0; i < 100 && await ahead() < 40; i++) await new Promise((r) => setTimeout(r, 40)); assert.ok(await ahead() >= 40, 'Bob hears nothing any more')
  s.pages.shift(); await ann.p.close(); await s.until((g) => g.net.people.find((p) => p.host)?.name === 'Bob' && g.net.status === 'playing' && g.net.session.log.last - g.net.session.step < 20, null, 12000)
  await s.play(120); await s.same(); assert.deepEqual(await s.all((g) => g.net.session.mended), [0, 0]); await s.close()
})
test('whoever still has steps of the old host that the new one never had gives them up, and nobody counts as out of step', async () => {
  const s = await room(3, ARENA, { config: 'bots: true', tool: { keep: true } }); await s.all(move); const [ann, bob, cy] = s.pages, last = (x) => x.eval((g) => g.net.session.log.last)
  await bob.eval((g) => { const s = g.net.session, read = s.steps.bind(s); s.steps = (r) => { if (g.net.host) read(r) } }); for (let i = 0; i < 200 && await last(cy) - await last(bob) < 60; i++) await nap(40); assert.ok(await last(cy) - await last(bob) >= 60, 'Bob hears nothing any more')
  // Cy takes in the next steps, but gets round to none of them; he agrees that Bob leads, and stands still until Bob has gone on without having heard from him.
  await cy.eval((g) => { const s = g.net.session, go = s.followSteps, { led } = s; s.followSteps = () => s.sendInput(false); s.led = (old) => { led.call(s, old); s.followSteps = go; s.led = led; const from = performance.now(); while (performance.now() - from < 4500); } }); await nap(1500)
  s.pages.shift(); await ann.p.close(); await leads(bob); await s.together('Bob'); await s.play(132); await s.same(); await s.close()
})
test('a host whose machine works for seconds on a new round stays the host, and the others wait; one that stands still in the middle of it, with steps nobody has heard of, is replaced and comes back', async () => {
  const s = await room(3, ARENA, { config: 'bots: true' }), [ann, bob] = s.pages; await s.all(move); const at = await ann.eval((g) => g.net.session.scene.at)
  await ann.eval((g, at) => { const s = g.net.session, flush = s.flush.bind(s); s.flush = (t) => { if (s.scene.at > at && s.step >= s.scene.at) { s.flush = flush; const from = performance.now(); while (performance.now() - from < 6000); } flush(t) }; g.restart(0) }, at)
  await s.until((g, at) => g.net.session.scene.at > at && g.net.session.step > g.net.session.scene.at + 60, at); await s.together('Ann'); assert.deepEqual(await s.all((g) => g.net.session.h.room.term), [0, 0, 0], 'nobody else has led')
  await s.play(150); await sleep(ann, 4500); await leads(bob); await s.together('Bob'); await s.play(132); await s.same(); assert.deepEqual(await s.all((g) => g.net.session.mended), [0, 0, 0]); await s.close()
})
test('a host that slept until the others had given up its line, and heard nothing of it, finds them and plays on with them', async () => {
  const s = await room(3, ARENA, { config: 'bots: true', sim: { ping: 40, jitter: 10, loss: 3, forget: 1500 } }), [ann, bob] = s.pages; await s.all(move); await s.play(150)
  await cut(ann, true); await sleep(ann, 8000); await leads(bob); const at = await bob.eval((g) => g.net.session.step); await cut(ann, false) // it only hears this when it is awake again
  await s.together('Bob'); await s.play(132); await s.same(); assert.ok(await ann.eval((g) => g.net.session.step) > at + 200); assert.equal(await ann.eval((g) => g.player.name + g.player.bot), 'Annfalse'); await s.close()
})
test('whoever was cut off for so long that they led on alone comes back into the round of the others, and throws nobody back; also where nobody new is let in', async () => {
  await Promise.all([3, 2].map(async (n) => {
    const s = await room(n, ARENA, { config: 'bots: true, late: false' }), ann = s.pages[0], last = s.pages[n - 1]; await s.all(move); await s.play(150)
    await cut(last, true); await leads(last); await nap(1500); const at = await ann.eval((g) => g.net.session.step), alone = await last.eval((g) => g.net.session.step); assert.ok(at > alone + 60, `${at}, ${alone}`); await cut(last, false)
    await s.together('Ann'); { const l = await s.all((g) => g.net.session.step); assert.ok(l.every((x) => x >= at), `the round of the others went on: ${l}, before that ${at}, alone ${alone}`) } await s.play(132); await s.same(); assert.equal(await last.eval((g) => g.player.name + g.player.bot), `${last.name}false`); await s.close()
  }))
})
test('who sleeps through the end of the round is in the lobby with the others and plays the next one; and through the leaving of the one who led meanwhile', async () => {
  await Promise.all([async () => {
    const s = await room(3, `g.on('fin', () => g.go('title'))\n${ARENA}`, { config: 'bots: true' }), [ann, bob] = s.pages; await s.play(150); await sleep(ann, 5500); await leads(bob); await bob.eval((g) => g.net.send('fin'))
    await s.until((g) => g.net.status === 'lobby' && g.sceneName === 'title' && g.net.people.find((p) => p.host).name === 'Bob' && g.net.people.every((p) => !p.away)); await bob.eval((g) => g.net.start()); await s.together('Bob'); await s.play(132); await s.same(); await s.close()
  }, async () => {
    const s = await room(3, ARENA, { config: 'bots: true' }), [ann, bob] = s.pages; await s.all(move); await s.play(150); await sleep(ann, 5500); await leads(bob); await bob.eval((g) => g.net.leave()); s.pages.splice(1, 1)
    await s.until((g) => g.players[1].bot && g.net.people.length === 2); const host = await s.pages[1].eval((g) => g.net.host) ? 'Cy' : 'Ann'; await s.together(host).catch(() => s.together(host === 'Cy' ? 'Ann' : 'Cy')); await s.play(132); await s.same(); await s.close()
  }].map((f) => f()))
})
test('what the old host could not finish is not lost: a newcomer gets a place, an answer arrives', async () => {
  const s = await room(3, `for (const p of g.players) p.entity = g.ball({ pos: [p.index * 2, 1, 0] }); g.on('ask', async () => { g.state.asked = true; g.state.answer = await g.net.choose(g.players[1], (done) => { g.state.done = done }) })`, { config: 'bots: true', sim: { ping: 30 } }), [ann, bob] = s.pages
  await ann.eval((g) => g.net.send('ask')); await s.until((g) => g.state.asked); await ann.eval((g) => { const s = g.net.session; s.order = () => {}; s.seatOrders = () => [3] }) // from now on this host forgets everything it is told
  await bob.eval((g) => g.state.done('blue')); const dee = await s.add('Dee'); await dee.eval((g, c) => g.net.join(c), s.code); await dee.eval((g) => new Promise((r) => { const t = setInterval(() => { if (g.net.session?.step > 60) { clearInterval(t); r() } }, 30) }))
  assert.deepEqual(await bob.eval((g) => [g.state.answer, g.players[3].bot]), [undefined, true]); s.pages.shift(); await ann.eval((g) => g.net.leave())
  await s.until((g) => g.state.answer === 'blue' && g.players[3].name === 'Dee' && !g.players[3].bot && g.players[0].bot); await s.play(78); await s.same(); await s.close()
})
test('a challenge in a room: the host picks it, the world stands for all alike, one score, the same end; again for everybody, and whoever comes late is in it', async () => {
  const s = await room(2, `import { game } from 'geco'
    game({ title: 'Net dare', controls: ['jump'], players: { max: 4, bots: true, online: true }, save: { coins: 1 }, challenges: [{ id: 'both', verb: 'jump', seconds: 600 /* also where joining takes long */, goal: 'Eight jumps together', players: 3, bots: 1, score: (g) => g.state.n, target: 8, label: 'jumps' }, { id: 'alone', verb: 'jump', goal: 'Jump' }],
      play(g) { g.state.n = 0; (window as any).dice = g.int(0, 1e9); g.save.coins++; g.plane({ size: 40 }); for (const p of g.players) p.entity = g.ball({ pos: [p.index * 3 - 4, 1, 0], body: 'dynamic' }); g.update(() => { for (const p of g.players) if (!p.bot && p.input.pressed('jump')) { p.entity!.vel.y = 4; g.state.n++ } }); g.on('challenge', (r) => { ((window as any).ends ??= []).push(r) }) } })`, { start: false }), [ann, bob] = s.pages; await s.all((g) => g.net.lobby.open()); await s.until(() => document.querySelector('.ui-net-in'))
  await ann.eval((g) => { g.save.coins = 40; const row = [...document.querySelectorAll('.ui-net-in [data-f]')].find((e) => /^Challenge/.test(e.textContent)); row._adjust(1, 0) }); await s.until((g) => g.net.host || /Challenge\s*Eight jumps together/.test(document.querySelector('.ui-net-said')?.textContent ?? '')); assert.deepEqual(await ann.eval((g) => [g.net.params, [...document.querySelectorAll('.ui-net-in')].some((e) => /alone|Jump$/.test(e.textContent))]), [{ challenge: 'both' }, false], 'only what several may play')
  await ann.eval((g) => { g.net.start() }); await s.until((g) => g.challenge?.state === 'run' && g.time > 0.3); const begun = () => s.all((g) => Math.round((g.net.session.step / 60 - g.time) * 60)), [x, y] = await begun(); assert.equal(x, y, 'the clock of both runs from the same step'); assert.deepEqual(await s.all((g) => [g.players.map((p) => p.bot), g.save.coins]), [[[false, false, true], 2], [[false, false, true], 2]], 'what the host has collected does not count, and one computer player belongs to it')
  const dice = await s.all(() => window.dice); assert.equal(dice[0], dice[1]); const cy = await s.add('Cy'); assert.equal(await cy.eval((g, c) => g.net.join(c), s.code), true); await s.until((g) => g.net.status === 'playing' && g.challenge?.state === 'run'); { const l = await begun(); assert.ok(l.every((v) => v === l[0]), `late, and on the same clock: ${l}`) }
  await s.all(move); await s.until((g) => g.challenge?.state === 'over' && document.querySelector('.ui-end')); const ends = await s.all(() => window.ends.at(-1)); assert.deepEqual(ends[0], ends[1]); assert.deepEqual(ends[0], ends[2]); assert.deepEqual([ends[0].won, ends[0].score, ends[0].how], [true, 8, 'target']); await s.same()
  await bob.eval((g) => { g.challenges.start('both') }); await s.until((g) => g.challenge?.state !== 'over' && g.time < 3); await s.until((g) => g.challenge?.state === 'run'); { const l = await begun(); assert.ok(l.every((v) => v === l[0])) } await s.same(); assert.deepEqual(await s.all((g) => [g.save.$challenges.both.cleared, g.players.length]), [[true, 4], [true, 4], [true, 4]]); assert.deepEqual((await s.problems()).flat(), []); await s.close()
})
test('where somebody looks is the same for a rule on every machine, also for the first rule that asks', async () => {
  const s = await room(2, `g.plane({ size: 200, mat: 'olive' }); for (let i = 0; i < 40; i++) g.box({ pos: [g.range(-30, 30), 1, g.range(-30, 30)], size: 2 })
  for (const p of g.players) { p.entity = g.character('knight_m', { pos: [p.index * 3, 0], control: p }); p.camera.follow(p.entity, { mode: 'third' }) }
  g.after(1.5, () => { for (const p of g.players) p.score = Math.round(p.input.pointer.ground.x * 1000) + Math.round(p.input.pointer.ground.z * 1000) / 1e5 })`)
  await s.all((g) => { setInterval(() => g.camera.turn(0.05 + g.player.index * 0.03, 0.002), 30) }); await s.until((g) => g.players.every((p) => p.score)); await s.play(130)
  const [a, b] = await s.all((g) => g.players.map((p) => p.score)); assert.deepEqual(a, b); await s.same(); await s.close()
})
test('a machine that drifts is noticed and gets back in step', async () => {
  const s = await room(2, ARENA); await s.all(move); await s.pages[1].eval((g) => { g.all('crate')[0].pos.y += 0.001 }); await s.until((g) => g.net.session.differed > 0)
  await s.until((g) => g.net.host || g.net.session.mended === 1 && g.net.status === 'playing' && g.net.session.log.last - g.net.session.step < 20); const n = await s.pages[1].eval((g) => g.net.session.differed)
  await s.play(132); const [a, b] = await s.all((g) => [...g.net.session.prints].slice(-6)); const m = new Map(a), both = b.filter(([k]) => m.has(k)); assert.ok(both.length > 0); assert.ok(both.slice(-1).every(([k, v]) => m.get(k) === v)); assert.equal(await s.pages[1].eval((g) => g.net.session.differed), n); await s.close()
})
test('events, answers and scene changes arrive on the same step', async () => {
  const s = await room(2, `
    g.state.log = []; g.state.n = params.n ?? 0; g.on('buy', (p, what) => g.state.log.push([g.clock.tick, p.name, what])); g.on('ask', async () => { g.state.answer = [await g.net.choose(g.players[1], (done) => { g.state.shown = true; setTimeout(() => done({ gold: 7 }), 100) }), g.clock.tick] })
    g.session.rounds = (g.session.rounds ?? 0) + 1; g.players[0].data.wins = (g.players[0].data.wins ?? 0) + 1; g.state.dice = g.int(0, 1e6)`)
  await s.pages[1].eval((g) => g.net.send('buy', 'sword')); await s.until((g) => g.state.log.length === 1); const [a, b] = await s.all((g) => g.state.log); assert.deepEqual(a, b); assert.deepEqual(a[0].slice(1), ['Bob', 'sword'])
  await s.pages[0].eval((g) => g.net.send('ask')); await s.until((g) => g.state.answer); const r = await s.all((g) => g.state.answer); assert.deepEqual(r[0], r[1]); assert.deepEqual(r[0][0], { gold: 7 }); assert.deepEqual(await s.all((g) => !!g.state.shown), [false, true])
  const dice = await s.pages[0].eval((g) => g.state.dice); await s.pages[1].eval((g) => g.go('play', { n: 5 }, 0)); await s.until((g) => g.state.n === 5); const x = await s.all((g) => [g.state.dice, g.session.rounds, g.players[0].data.wins, g.seed]); assert.deepEqual(x[0], x[1]); assert.notEqual(x[0][0], dice); assert.deepEqual(x[0].slice(1, 3), [3, 2], 'g.session of the host goes along, and player.data is kept from scene to scene'); await s.close()
})
test('numbers of tune(): those of the host count for all, also one turned while they play, and afterwards everybody has their own again', async () => {
  const s = await room(2, `import { game, tune } from 'geco'
const T = tune({ push: [5, 1, 20], wide: 3 }); Object.assign(window, { T, told: [] })
game({ title: 'Net numbers', controls: ['jump'], players: { max: 4, online: true }, play(g) {
  g.plane({ size: 60, mat: 'olive' }); for (const p of g.players) { const e = p.entity = g.box({ pos: [0, 1, p.index * 3] }); e.update = () => { e.pos.x += T.push / 600 } } g.on('tune', (name, v) => { (window as any).told.push([name, v, g.clock.tick]) }) } })`, { start: false }), [ann, bob] = s.pages
  await ann.eval((g) => { g.dev.set('push', 8) }); await bob.eval((g) => { g.dev.set('wide', 9) }); await ann.eval((g) => g.net.start()); await s.until((g) => g.net.status === 'playing' && g.net.session.step > 30)
  assert.deepEqual(await s.all(() => [window.T.push, window.T.wide]), [[8, 3], [8, 3]]); await ann.eval((g) => { g.dev.set('push', 12) }); await s.until(() => window.T.push === 12); await s.play(60)
  const told = await s.all(() => window.told.at(-1)); assert.deepEqual(told[0], told[1], 'on the same step'); assert.deepEqual(told[0].slice(0, 2), ['push', 12]); await assert.rejects(bob.eval((g) => g.dev.set('push', 1)), /somebody else is the host/)
  assert.deepEqual(await bob.eval((g) => { g.dev.god = g.dev.auto = true; g.dev.speed = 4; g.dev.open(); const rows = [...document.querySelectorAll('.ui-dev .ui-row')].map((r) => r.textContent); return [g.dev.god, g.dev.auto, g.dev.speed, g.haste, g.paused, rows.some((t) => /The host turns it/.test(t))] }), [false, false, 1, 1, false, true], 'no tool reaches into a world of several')
  await s.play(60); await s.same(); await bob.eval((g) => g.net.leave()); assert.deepEqual(await bob.eval((g) => [window.T.push, window.T.wide, g.dev.god, g.dev.speed]), [5, 9, false, 1]); await s.close()
})
test('lessons, banners, results and the shop go on for everybody on the same step, and all have what the host bought', async () => {
  const s = await room(2, `
    g.save.gems ??= 60; g.state.log = []; const say = (x: string) => g.state.log.push([x, g.clock.tick, g.int(0, 1e6)]); for (const p of g.players) p.entity = g.box({ pos: [p.index * 2, 1, 0], body: 'none' })
    g.on('go', async () => { await g.hud.hint('Listen', { seconds: 1 }); say('hint'); await g.hud.banner('Day 1', '', { hold: true, seconds: 1 }); say('banner'); await g.report({ title: 'Day 1', rows: [{ label: 'Sold', value: 12 }] }); say('report')
      say(await g.shop({ keep: 'coat', money: 'gems', items: [{ id: 'red', icon: 'heart' }, { id: 'gold', icon: 'star', cost: 20 }], change: (id) => say('change ' + id) })); g.state.end = [g.save.coat, g.save.gems, g.save.$own] })`)
  const [host, guest] = s.pages, seen = (x, q) => x.p.waitForSelector(q, { state: 'attached', timeout: 15000 }), click = (x, q) => x.eval((_g, q) => document.querySelector(q).click(), q)
  await guest.eval((g) => g.net.send('go')); await Promise.all([seen(host, '.ui-report'), seen(guest, '.ui-report')]); await click(guest, '.ui-reportscreen .ui-btn'); await click(guest, '.ui-reportscreen .ui-btn'); await seen(host, '.ui-pickscreen'); assert.equal(await host.eval(() => !!document.querySelector('.ui-reportscreen:not(.ui-out)')), false, 'gone everywhere')
  assert.equal(await guest.eval(() => !!document.querySelector('.ui-pickscreen')), false, 'the host shops'); await click(host, '[data-id=gold]'); await s.play(20); await click(host, '.ui-pickscreen .ui-backbtn'); await s.until((g) => g.state.end)
  const [a, b] = await s.all((g) => [g.state.log, g.state.end]); assert.deepEqual(a, b); assert.deepEqual(a[0].map((x) => x[0]), ['hint', 'banner', 'report', 'change gold', 'gold']); assert.deepEqual(a[1], ['gold', 40, { coat: ['gold'] }]); await s.play(90); await s.same(); assert.deepEqual((await s.problems()).flat(), []); await s.close()
})
test('a lost connection comes back where it was', async () => {
  const s = await room(2, ARENA, { config: 'bots: true' }), bob = s.pages[1]; await s.all(move); await s.play(150) // whoever has only just built the scene is given more time
  await cut(bob, true); await bob.p.waitForFunction(() => window.__geco.g.net.status === 'lost', null, { timeout: await patience(20000) }); const at = await bob.eval((g) => g.net.session.step); await cut(bob, false)
  await s.until((g, at) => g.net.status === 'playing' && g.net.session.step > at + 100 && g.net.session.log.last - g.net.session.step < 20, at); await s.play(78); await s.same(); assert.equal(await s.pages[1].eval((g) => g.net.session.mended), 0); await s.close()
})
test('while the computer holds the place of somebody, all machines do the same: what they had just pressed, and how they look from the side, only their own machine knows; and they have it again when they are back, however soon', async () => {
  const s = await room(2, `g.plane({ size: 60 }); g.on('join', () => { g.state.back = true }); for (const p of g.players) { const e = p.entity = g.ball({ pos: [p.index * 3 - 4, 1, 0], r: 0.6, body: 'dynamic' }); if (p.index < 2) p.camera.follow(e, 'side')
    e.update = () => { e.vel.x += p.input.move.x * 0.5; if (p.input.pressed('jump')) { e.vel.y = 6; p.score++ } }; p.think = () => p.input.set({ dir: { x: Math.sin(g.time * 2 + p.index), z: 0 } }) } g.camera.follow(g.player.entity!, 'side')`, { config: 'bots: true' }), [ann, bob] = s.pages
  // The room does this with somebody it has not heard for six seconds. quick: their hello is here before the next step.
  const lose = (g, quick) => { const { room, session: s } = g.net, m = room.members[1]; m.away = true; room.on.left(m); if (quick) { m.away = false; room.on.joined(m, { on: true, at: s.scene.at, have: s.log.last, reign: s.reign }) } room.share() }
  // Their own machine runs through the step with which the computer takes over as well, once they are back, and a timer of their page may fire right before it, as between any two: here it does.
  await bob.eval((g) => { const s = g.net.session, step = g._tick.bind(g); g._tick = () => { if (s.step < s.log.last && new TextDecoder().decode(s.log.get(s.step + 1)).includes('"leave"')) g.player.input.set({ press: ['jump'], hold: ['jump'] }); return step() } })
  await s.play(60); await ann.eval(lose); await s.until((g) => g.state.back); await ann.eval(lose, true); const cy = await s.add('Cy'); assert.equal(await cy.eval((g, c) => g.net.join(c), s.code), true); await s.until((g) => g.net.status === 'playing' && g.players[2].name === 'Cy' && !g.players[2].bot)
  await s.play(78); await s.same(); assert.deepEqual(await s.all((g) => g.players.map((p) => p.bot)), Array(3).fill([false, false, false, true])); await s.close()
})
test('through a relay of your own: a direct line forms, and when it dies without a word the relay carries on until there is a new one', async (t) => {
  const relay = await startRelay({ port: 0 }); t.after(() => relay.close()) // also when the test fails: its server would keep the process for ever
  const s = await room(2, ARENA, { config: 'bots: true', sim: undefined, tool: { where: [relay.url], ice: [] } }); await s.all(move)
  await s.until((g) => [...g.net.room.lines.values()][0].kind === 'direct', null, 15000); await s.all((g) => { const d = [...g.net.room.lines.values()][0].direct; window.born = d.since; d.send = () => {}; d.fast.onmessage = d.sure.onmessage = null })
  await s.until((g) => [...g.net.room.lines.values()][0].direct?.since !== window.born, null, 25000); const at = await s.pages[1].eval((g) => g.net.session.step); await s.until((g, at) => g.net.status === 'playing' && g.net.session.step > at + 90, at, 12000); await s.until((g) => [...g.net.room.lines.values()][0].kind === 'direct', null, 15000)
  await s.play(78); await s.same(); assert.deepEqual(await s.pages[0].eval((g) => g.players.map((p) => p.name)), ['Ann', 'Bob', 'CPU 1', 'CPU 2']); await s.close()
})
test('phones are controllers for one shared screen: Play online on a computer offers it, they join, steer the menus and play', async (t) => {
  const dir = path.join(ROOT, '.cache', 'tests', `net-${process.pid}-pads`); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); dirs.push(dir); fs.writeFileSync(path.join(dir, 'assets', 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
  fs.writeFileSync(path.join(dir, 'main.ts'), `import { game } from 'geco'\ngame({ title: 'Pads', controls: ['jump'], players: { max: 2, bots: true, online: location.search === '?online' }, play(g) { g.plane({ size: 40, mat: 'olive' }); g.state.jumps = [0, 0]; for (const p of g.players) p.entity = g.ball({ pos: [p.index * 3, 1, 0] }); g.update(() => { g.players.forEach((p) => { if (p.input.pressed('jump')) g.state.jumps[p.index]++; g.state.moved ||= p.input.move.y > 0.5 }) }) } })\n`)
  const relay = await startRelay({ port: 0, file: (await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' })).file }), url = `http://localhost:${relay.port}/`, br = await browser(), big = await (await br.newContext({ viewport: { width: 640, height: 360 } })).newPage(), until = async (p, fn) => p.waitForFunction(fn, null, { timeout: await patience(20000) }); let other
  try {
    await unseen(big, true); await big.addInitScript(() => { window.__GECO_TOOL = { quality: 'low', mute: true, scene: 'play' } }); await big.goto(url, { waitUntil: 'commit' }); await until(big, () => window.__geco?.ready); if (!await big.evaluate(() => window.__geco.g.net.canPads)) return t.skip('needs the finished input module')
    const code = await big.evaluate(() => window.__geco.g.net.openPads()), phone = await (other = await br.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage(); await unseen(phone, true); await phone.goto(`${url}#pad=${code}`, { waitUntil: 'commit' })
    await until(big, () => window.__geco.g.net.pads.phones.size === 1); await until(phone, () => document.querySelector('.ui-phonepad') && !document.querySelector('.ui-phonepad.ui-menu')) // the game runs, so it shows sticks and buttons
    // Whoever taps a button has seen it: the controls are on the screen and the phone is at work.
    const state = () => phone.evaluate(() => { const g = window.__geco.g, r = document.querySelector('.geco-touch .geco-btn')?.getBoundingClientRect(); return [`the button is at ${r?.x},${r?.y} ${r?.width}`, `window ${innerWidth}x${innerHeight}${document.fullscreenElement ? ' full' : ''} ${document.visibilityState}`, `device ${g.player.device}`, `tick ${g.clock.tick}`, document.querySelector('.geco-touch')?.className, document.querySelector('.ui-phonepad')?.className, document.querySelector('.ui-phonepad header')?.className, g.net.phone?.()].join(' | ') })
    await until(phone, () => { const t = window.__geco.g.clock.tick; return !!document.querySelector('.geco-touch.ui-show .geco-btn') && (window.seen ??= t) < t - 10 }).catch(async () => { throw new Error(`the controls never showed: ${await state()}`) })
    const at = await phone.evaluate(() => { const r = document.querySelector('.geco-touch .geco-btn').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }), cdp = await phone.context().newCDPSession(phone), touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) })
    await phone.touchscreen.tap(...at); await until(big, () => window.__geco.g.state.jumps[0] > 0).catch(async (e) => { throw new Error(`the tap got lost: ${JSON.stringify(await big.evaluate(() => [window.__geco.g.state.jumps, window.__geco.g.clock.tick, window.__geco.g.paused, [...window.__geco.g.net.pads.phones.values()].map((p) => [p.n, p.feed.seq, p.feed.used, p.feed.late])]))} ${await state()}`) }); await touch('touchStart', [90, 300]); for (let y = 290; y >= 240; y -= 10) await touch('touchMove', [90, y]); await until(big, () => window.__geco.g.state.moved); await touch('touchEnd')
    await phone.touchscreen.tap(...await phone.evaluate(() => { const r = document.querySelector('[data-k=start]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })); await until(big, () => window.__geco.g.paused); await until(phone, () => document.querySelector('.ui-phonepad.ui-menu')); await phone.click('[data-k=back]'); await until(big, () => !window.__geco.g.paused)
    // With online play the way there is a button of the lobby: on a computer, not on the phone itself.
    for (const [page, offers] of [[big, true], [phone, false]]) {
      await page.goto('about:blank'); await page.goto(`${url}?online`); await until(page, () => window.__geco?.ready); await page.evaluate(() => { window.__geco.g.net.lobby.open() }); await until(page, () => document.querySelector('.ui-net-home .ui-btn'))
      assert.equal(await page.evaluate(() => { const b = [...document.querySelectorAll('.ui-net-home .ui-btn')].find((b) => /Phones as controllers/.test(b.textContent)); b?.dispatchEvent(new CustomEvent('pick')); return !!b }), offers)
    }
    await until(big, () => /^[A-Z]{4}$/.test(document.querySelector('.ui-net-invite .ui-net-big')?.textContent) && !!document.querySelector('.ui-net-qr svg'))
  } finally { for (const c of [big.context(), other]) await c?.close(); await relay.close() }
})
test('a hidden tab goes on playing, driven by what the others send', async () => {
  const s = await room(3, ARENA, { config: 'bots: true' }); await s.all(move)
  const hide = (x, on) => x.p.evaluate((on) => { window.raf ??= window.requestAnimationFrame; window.due ??= []; Object.defineProperty(document, 'hidden', { get: () => on, configurable: true }); window.requestAnimationFrame = on ? (f) => window.due.push(f) : window.raf; if (!on) for (const f of window.due.splice(0)) window.raf(f) }, on), step = (x) => x.eval((g) => g.net.session.step)
  for (const x of [s.pages[0], s.pages[1]]) { // the host, then a guest
    await hide(x, true); await new Promise((r) => setTimeout(r, 200)); let slow
    for (let k = await patience(1); k > 0; k--) { // where the processor also draws, one slow moment is the machine's own
      const a = await Promise.all(s.pages.map(step)), t = Date.now(); await new Promise((r) => setTimeout(r, 2000)); const b = await Promise.all(s.pages.map(step)), due = (Date.now() - t) * 0.06
      slow = a.map((v, i) => [b[i] - v, `${s.pages[i].name} made ${b[i] - v} of ${Math.round(due)} steps`]).filter(([n]) => n <= due * 0.85).map((q) => q[1]); if (!slow.length) break
    }
    assert.deepEqual(slow, []); await hide(x, false)
  }
  await s.same(); await s.close()
})
test('rooms turn away wrong codes, other versions and guests who do not fit, and say why', async () => {
  const s = await room(2, `void params`, { start: false, config: '' }); const x = await s.add('Eve')
  assert.equal(await x.eval((g) => g.net.join('AB1')), false); assert.match(await x.eval((g) => g.net.why), /four letters/)
  assert.equal(await x.eval(async (g, c) => { g.net.print = 'other'; return g.net.join(c) }, s.code), false); assert.match(await x.eval((g) => g.net.why), /another version/)
  assert.equal(await x.eval(async (g, c) => { g.net.print = undefined; g.net.seats = 3; return g.net.join(c) }, s.code), false); assert.match(await x.eval((g) => g.net.why), /full: 4 can play/)
  assert.equal(await x.eval(async (g, c) => { g.net.seats = 2; return g.net.join(c) }, s.code), true); await s.pages[0].eval((g) => g.net.start()); await s.until((g) => g.net.status === 'playing' && g.players.length === 4); assert.deepEqual(await x.eval((g) => g.players.filter((p) => p.local).map((p) => p.name)), ['Eve', 'Eve 2'])
  assert.deepEqual(await s.pages[1].eval((g) => { try { g.net.start() } catch (e) { return e.message } }), 'Only the host can start the game.\n  Fix: Check g.net.host, and offer g.net.ready() to the others.'); await s.close()
})
test('values that cannot travel are named', async () => {
  const s = await room(2, `g.session.home = g.player; g.session.fine = { a: [1, 2] }; g.after(0.1, () => { if (!params.again) g.go('play', { again: true, where: new Map() }, 0) })`); await s.until((g) => g.sceneParams.again && g.net.session.step > 60)
  const p = (await s.problems())[0]; assert.ok(p.some((t) => /g\.session\.home cannot be sent to the other players: it is a Player/.test(t))); assert.ok(p.some((t) => /params\.where cannot be sent .* it is a Map/.test(t))); await s.close()
})
test('a game without online play says how to add it', async () => {
  const dir = path.join(ROOT, '.cache', 'tests', `net-${process.pid}-off`); fs.mkdirSync(dir, { recursive: true }); dirs.push(dir); fs.writeFileSync(path.join(dir, 'main.ts'), `import { game } from 'geco'\ngame({ title: 'Alone', play(g) { const two = g.players.length + 1; g.state.roots = [Math.pow(two, 0.5), two ** 0.5, Math.sin(two)]; g.on('hello', (p, x) => { g.state.got = [p.name, x] }) } })\n`)
  const built = await buildGame({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }), p = await (await browser()).newPage(); await unseen(p, true); await p.goto(pathToFileURL(built.file).href, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__geco?.ready, null, { timeout: await patience(30000) })
  assert.equal(await p.evaluate(() => window.__geco.g.net.create().catch((e) => e.message)), 'This game is not set up for online play.\n  Fix: Add it: game({ players: { max: 4, online: true } }).')
  await p.evaluate(() => window.__geco.g.net.send('hello', [1])); await p.waitForFunction(() => window.__geco.g.state.got); assert.deepEqual(await p.evaluate(() => window.__geco.g.state.got), ['Player 1', [1]]); assert.equal(await p.evaluate(() => String(Math.sin).includes('native')), true)
  assert.deepEqual(await p.evaluate(async () => { const { g } = window.__geco; await g._enter('play', {}); return [...g.state.roots, window.__geco.reports.length] }), [Math.SQRT2, Math.SQRT2, Math.sin(2), 0]); await p.close() // with the browser's own functions
})
const netTool = async (code, flags) => {
  const dir = path.join(ROOT, '.cache', 'tests', `net-${process.pid}-${dirs.length}`), out = [], log = console.log; fs.mkdirSync(dir, { recursive: true }); dirs.push(dir); fs.writeFileSync(path.join(dir, 'main.ts'), code)
  console.log = (...a) => out.push(a.join(' ')); try { return [await net({ dir, entry: path.join(dir, 'main.ts'), name: 'test' }, { seconds: 7, players: 3, ...flags }), out.join('\n')] } finally { console.log = log }
}
test('./geco net passes a sound game, and names the variable that outlived a round in one that is not', async () => {
  const run = netTool
  const make = (before, body) => `import { game } from 'geco'\n${before}\ngame({ title: 'Tool test', controls: ['jump'], players: { max: 4, online: true, bots: true }, play(g) {\n${body}\n} })\n`
  const [good, text] = await run(make('', ARENA)); assert.equal(good, true, text); assert.match(text, /restart +everyone.*\n +leaver +the computer took over.*\n +late joiner +ran through.*\n +host left +someone else led on/); assert.match(text, /no difference\n[^]*OK: test plays the same/)
  const [bad, why] = await run(make('let wave = 0, best = 0', ARENA + `\n  g.every(1, () => { wave++; g.box({ pos: [wave, 8, 0], body: 'dynamic' }) }); void best`)); assert.equal(bad, false); assert.match(why, /let wave, at .*main\.ts:2\n    Fix: set it at the top of play/); assert.doesNotMatch(why, /let best/)
})
test('./geco net waits for a host that stood still and was replaced, and says that it was', async () => {
  const [good, text] = await netTool(`import { game } from 'geco'\nlet stood = 0\ngame({ title: 'Tool stands', controls: ['jump'], players: { max: 4, online: true, bots: true }, play(g) {\n${ARENA}\n  g.frame(() => { if (g.net.name === 'Ann' && g.net.host && g.net.status === 'playing' && g.time > 0.3 /* as long as all three are there, in whichever round */ && !stood++) { const t = performance.now(); while (performance.now() - t < 12500); /* longer than anybody is waited for whose scene stands */ } })\n} })\n`, { seconds: 16 })
  assert.equal(good, true, text); assert.match(text, /new host +Ann's machine stood still for seconds, so (Bob|Cy)'s led on/) /* whoever of the two came in first */; assert.doesNotMatch(text, /new host +(Bob|Cy)'s/, 'one who left did not stand still'); assert.match(text, /no difference\n[^]*OK: test plays the same/)
})
test('./geco net gives each machine a view, a device and answers of its own, and horror comes out the same: first person, still figures, papers, a question, bottles', async () => {
  const [good, text] = await netTool(`import { game } from 'geco'
game({ title: 'Down there', look: 'horror', controls: ['interact', 'attack', 'block', 'lock'], players: { max: 3, bots: true, online: true }, play(g) {
  const s = g.state, l = { at: (c: number, r: number): [number, number] => [18 - c * 4, r * 4] }; g.box({ pos: [0, -0.5, 10], size: [44, 1, 28], body: 'static' })
  for (const p of g.players) { const e = g.character('soldier_m', { pos: l.at(2 + p.index * 2, 2), control: p, hp: 400, fight: true }); p.think = () => p.input.set({ dir: e.dirTo(l.at(1 + Math.floor(g.time + p.index * 3) % 8, 1 + Math.floor(g.time * 0.6) % 4)), press: Math.floor(g.time * 60) % 40 === p.index ? ['interact', 'lock'] : [] }) }
  g.camera.follow(g.player.entity!, { mode: 'first' })
  for (let i = 0; i < 3; i++) g.character('real_mannequin', { pos: l.at(3 + i * 2, 4), hp: 50, tag: 'enemy' })
  for (let i = 0; i < 4; i++) g.paper({ at: l.at(2 + i * 2, 1 + i % 3), text: 'Page ' + i })
  const it = g.character('real_gaunt', { pos: l.at(8, 1), hp: 300, tag: 'enemy', team: 'foe', brain: { kind: 'melee', relentless: true } }); void it
  g.on('paper', () => { s.read = (s.read ?? 0) + 1 }); g.every(0.5, () => { for (const p of g.players) p.entity!.hurt(1) })
  g.after(0.7, () => { g.toss(g.players[0].entity as any, { look: 'bottle' }); void g.ask('Go on?', ['Yes', 'No']).then((i) => { s.answer = i; g.checkpoint('Down'); g.after(0.5, () => g.respawn(g.players[1].entity!)) }) })
} })`, { seconds: 5 })
  assert.equal(good, true, text)
})
test('the room has the seats of the lobby at home; who loads the page again comes back, and a room that is gone is said to be gone', async () => {
  const picks = ['panda', 'pig', 'penguin', 'frog', 'fox'].map((id, i) => `{ id: '${id}', label: '${['Bao', 'Truffle', 'Pip', 'Moss', 'Ember'][i]}', model: '${id}' }`).join(', '), s = await room(2, `import { game } from 'geco'
    game({ title: 'Seats', controls: ['jump'], players: { max: 4, bots: true, online: true }, menu: { options: { rounds: ['3', '5'] }, picks: { animal: { label: 'Animal', items: [${picks}] } } }, play(g) { g.plane({ size: 20, mat: 'olive' }) } })`, { start: false, tool: { scene: 'title' } })
  await s.all((g) => g.net.lobby.open()); const seats = () => [...document.querySelectorAll('.ui-net-room .ui-seat')].map((e) => `${e.querySelector('b').textContent}: ${e.querySelector('.geco-pick>span')?.textContent ?? ''}`)
  // One look at both screens at a time: whoever has just come back has no animal for a moment, and only one of the two may know it yet.
  const settled = async () => { const until = Date.now() + await patience(30000); for (;;) { const [a, b] = await s.all(seats); if (a.join() === b.join() && new Set(a.map((x) => /: (Bao|Truffle|Pip|Moss|Ember)$/.exec(x)?.[1])).size === 4 && !a.some((x) => /: –?$/.test(x))) return a; assert.ok(Date.now() < until, `${a} | ${b}`); await new Promise((r) => setTimeout(r, 60)) } }
  const a = await settled(); assert.match(a[0], /^Ann/); assert.match(a[1], /^Bob/); assert.match(a[2], /^Computer/); assert.equal(new Set(a.map((x) => x.split(': ')[1])).size, 4); assert.match(await s.pages[1].eval(() => document.querySelector('.ui-net-said').textContent), /Rounds3/)
  const bob = s.pages[1]; await bob.p.reload(); await bob.p.waitForFunction(() => window.__geco?.ready); await s.until((g) => g.net.status === 'lobby' && g.net.people.length === 2 && g.net.lobby.view === 'room'); assert.deepEqual(await s.pages[0].eval((g) => g.net.people.map((x) => x.away)), [false, false])
  const c = await settled() // Bob's animal may have gone to a computer player while they were away
  await s.pages[0].eval((g) => g.net.start()); await s.until((g) => g.net.status === 'playing' && g.net.session.step > 5); const names = await s.all((g) => g.players.map((p) => p.name)); assert.deepEqual(names[0], names[1]); assert.deepEqual(names[0].slice(2).sort(), c.slice(2).map((x) => x.split(': ')[1]).sort())
  const zed = await s.add('Zed', '#room=ZZZZ'); assert.equal(await zed.eval((g) => g.net.lobby.view), 'wait'); await zed.p.waitForFunction(() => window.__geco.g.net.lobby.view === 'gone', null, { timeout: await patience(30000) }); assert.match(await zed.eval(() => document.querySelector('.ui-net-gone').textContent), /ZZZZ is not open/); await s.close()
})
test('missions and lessons are the same for everybody online: failing, trying again, giving up from the pause menu', async () => {
  const s = await room(2, `g.plane({ size: 80, mat: 'olive' }); const S = g.state; S.log = []; for (const p of g.players) g.character('ranger_f', { pos: [p.index * 3, 0], control: p, hp: 50 })
    void g.lessons([{ say: 'Press [jump]' }]).then((x) => S.log.push('taught ' + x)); void g.mission('Both', async (m) => { S.log.push('try ' + m.tries); m.own(g.box({ pos: [2, 0.5, 9], size: 1, tag: 'crate' })); m.goal('There', { at: [0, 30] }); m.limit(m.tries > 1 ? 60 : 4); await m.near([0, 30], 3) }).then((won) => S.log.push('over ' + won))`)
  await s.until((g) => g.missions.now?.asking && g.net.session.step > 300); await s.same(); await s.pages[1].eval((g) => { g.net.send('$skiplessons') }); await s.until((g) => g.state.log.includes('taught true'))
  await s.until(() => !!document.querySelector('[data-id="again"]') || true); const asked = await s.all(() => !!document.querySelector('[data-id="again"]')), who = s.pages[asked.indexOf(true)]; assert.ok(who, 'somebody is asked'); await who.eval(() => { document.querySelector('[data-id="again"]').click() }); await s.until((g) => g.state.log.includes('try 2') && g.count('crate') === 1)
  await s.pages[1].eval((g) => { g.net.send('$giveup', g.missions.now.id) }); await s.until((g) => g.state.log.at(-1) === 'over false' && !g.missions.now && g.count('crate') === 0); await s.play(60); await s.same(); const logs = await s.all((g) => g.state.log); assert.deepEqual(logs[0], logs[1]); assert.deepEqual((await s.problems()).flat(), []); await s.close()
})
test('abilities are the same for everybody online: aimed, wound up, taken back, by people and by the computer, and time goes slower for nobody', async () => {
  const s = await room(2, `import { game } from 'geco'
game({ title: 'Net abilities', controls: { slam: true, dash: true, attack: true }, players: { min: 1, max: 3, online: true, bots: true }, play(g) {
  g.plane({ size: 60, mat: 'olive' }); const log: any[] = g.state.log = []; g.state.slow = 1; g.update(() => { g.state.slow = Math.min(g.state.slow, g.speed) }); for (const p of g.players) {
    const h: any = g.character('knight_m', { pos: [p.index * 4 - 4, 0], control: p, hp: 1e4, team: 't' + p.index }); if (p.bot) g.bot(p, 'fighter', { skill: 0.8 })
    g.abilities(h, { slam: { every: 0.5, aim: { size: 2, reach: 8 }, run: (at) => { log.push(['slam', p.index, at.x, at.z, g.time]); g.explode(at, { r: 2, damage: 12, from: h }) } }, dash: { every: 0.5, charge: 0.5, run: (_at, k) => { log.push(['dash', p.index, k, g.time]); h.power('Haste', { seconds: 1, speed: 1.5 }) } } }) }
} })`)
  await s.pages[0].eval((g) => { let t = 0; g.state.beat = setInterval(() => { t++; g.player.input.set({ hold: t % 3 ? ['slam'] : [], point: [Math.sin(t) * 5, Math.cos(t) * 5] }) }, 250) }); await s.pages[1].eval((g) => { let t = 0; g.state.beat = setInterval(() => { t++; g.player.input.set({ hold: t % 3 ? ['dash'] : [], dir: { x: Math.sin(t), z: 0.3 } }) }, 200) })
  await s.play(360); await s.same(); const logs = await s.all((g) => g.state.log.map((x) => x.join())), n = Math.min(logs[0].length, logs[1].length), of = (what, who) => logs[0].filter((x) => x.startsWith(`${what},${who}`)).length
  assert.deepEqual(logs[0].slice(0, n), logs[1].slice(0, n)); assert.ok(of('slam', 0) > 2 && of('dash', 1) > 2, `${of('slam', 0)} slams, ${of('dash', 1)} dashes`); assert.deepEqual(await s.all((g) => g.state.slow), [1, 1]); assert.deepEqual((await s.problems()).flat(), []); await s.close()
})
