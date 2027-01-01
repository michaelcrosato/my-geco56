// Arenas: floors of pieces that warn, fall and come back, dangers that announce themselves and that computer players understand, grip from ice to glue, and rounds that end for good reasons.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { play } from './harness.mjs'

const BALL = `physics: 'ball', mass: 60, scale: 1.7, camera: false`, CONFIG = `controls: ['dash', 'jump'], players: { max: 4, bots: true }`

test('a floor that moves, turns or runs carries creatures with physics ball as it carries all others', async () => {
  const s = await play(`g.state.on = {}; ['ball', 'walk'].forEach((physics, i) => { const x = i * 40
    g.platform({ at: [x, 0, 0], size: [5, 5], move: [[x, 0, 8]], seconds: 8, wait: 0 }); g.platform({ at: [x, 0, 30], size: [12, 5], belt: 1.5 }); g.platform({ at: [x, 0, 60], size: [9, 9], spin: 0.5 })
    const put = (z, dx = 0) => g.creature('pig', { pos: [x + dx, 0.05, z], physics, mass: 60, scale: 1.4 }); g.state.on[physics] = { move: put(0), belt: put(30, -4), spin: put(60, 3) } })`)
  const r = await s.eval(async (g) => { const G = window.__geco, all = Object.values(g.state.on).flatMap((o) => Object.values(o)); await G.tick(40); const from = all.map((e) => e.pos.clone()), yaw = all.map((e) => e.yaw); await G.tick(120); return all.map((e, i) => ({ x: e.pos.x - from[i].x, z: e.pos.z - from[i].z, r: Math.hypot(e.pos.x - (i > 2 ? 40 : 0), e.pos.z - 60), yaw: e.yaw - yaw[i], up: e.grounded })) })
  const [bm, bb, bs, wm, wb, ws] = r, say = JSON.stringify(r.map((q) => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v])))); assert.ok(r.every((q) => q.up), say)
  assert.ok(wm.z > 1.8 && Math.abs(bm.z - wm.z) < 0.15, say); assert.ok(wb.x > 2.8 && Math.abs(bb.x - wb.x) < 0.2, say); assert.ok(Math.abs(bs.r - 3) < 0.4 && Math.abs(Math.abs(bs.yaw) - 1) < 0.15 && Math.abs(bs.yaw - ws.yaw) < 0.1, say); assert.deepEqual(await s.errors(), [])
})

test('grip: ice carries on, glue holds, for creatures and people alike, on shapes, floors, platforms and puddles', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [40, 1, 60] }); g.box({ pos: [60, -0.5, 0], size: [40, 1, 60], grip: 0.15 }); g.box({ pos: [120, -0.5, 0], size: [40, 1, 60], grip: 2 }); g.puddle('ice', { at: [10, 0], size: [8, 50] }); g.platform({ at: [180, 0, 0], size: [20, 60], grip: 0.15 }); g.floor({ at: [220, 0, 0], size: [16, 60], shape: 'squares', pieces: 4, grip: 0.15 })
    g.state.who = [0, 60, 120, 10, 180, 220].flatMap((x) => [g.creature('pig', { pos: [x - 3, 0.05, -20], ${BALL} }), g.creature('pig', { pos: [x, 0.05, -20], scale: 1.7 }), g.character('toy_knight', { pos: [x + 3, 0.05, -20] })])`)
  const r = await s.eval(async (g) => { const G = window.__geco, l = g.state.who; await G.tick(20); for (let i = 0; i < 90; i++) { for (const e of l) e.move({ x: 0, y: 0, z: 1 }); await G.tick(1) } const z = l.map((e) => e.pos.z), run = z.map((v) => v + 20); for (const e of l) e.move({ x: 0, y: 0, z: 0 }); await G.tick(150); return { run, slid: l.map((e, i) => e.pos.z - z[i]) } })
  const of = (l, i) => l.slice(i * 3, i * 3 + 3), say = JSON.stringify({ run: r.run.map((v) => +v.toFixed(1)), slid: r.slid.map((v) => +v.toFixed(2)) })
  for (const k of [0, 1, 2]) { const firm = of(r.slid, 0)[k]; assert.ok(firm < 1.3, say); for (const i of [1, 3, 4, 5]) assert.ok(of(r.slid, i)[k] > Math.max(1.2, firm * 3), `${i} ${k} ${say}`); assert.ok(of(r.slid, 2)[k] < 0.3 && of(r.run, 2)[k] < of(r.run, 0)[k] * 0.6, say) } assert.deepEqual(await s.errors(), [])
})

test('pieces warn, fall and come back; the floor knows what will hold, and one flat surface lies under all of them', async () => {
  const s = await play(`const f = g.state.f = g.floor({ r: 7, crumble: { after: 0.5, back: 2 } }); g.state.a = g.creature('pig', { pos: [0, 0.05, 0], ${BALL} }); g.state.log = []; for (const n of ['crumble', 'fall', 'back']) f.on(n, (p) => g.state.log.push([n, p.i, +g.time.toFixed(2)]))
    g.state.b = g.floor({ at: [40, 0, 0], r: 9, pieces: 1.3 }); g.state.ball = g.ball({ pos: [32.5, 0.5, 0.2], r: 0.5, body: 'dynamic', friction: 0.6 })`)
  const r = await s.eval(async (g) => {
    const G = window.__geco, { f, a, log, ball } = g.state; for (let i = 0; i < 120 && !log.length; i++) await G.tick(1); const p = f.pieces[log[0][1]], at = p.pos; const warned = { state: p.state, now: f.holds(at), soon: f.holds(at, 1), away: f.refuge(at, 1).distanceTo(at), n: f.count }; await G.tick(40); const gone = { state: p.state, holds: f.holds(at), n: f.count, y: a.pos.y }; await G.tick(150); const back = { state: p.state, n: f.count }
    ball.vel.set(5, 0, 0); let side = 0, high = 0; for (let i = 0; i < 90; i++) { await G.tick(1); side = Math.max(side, Math.abs(ball.pos.z - 0.2)); high = Math.max(high, Math.abs(ball.pos.y - 0.5)) } return { warned, gone, back, log: log.slice(0, 3), side, high, went: ball.pos.x - 32.5 }
  })
  const say = JSON.stringify(r); assert.deepEqual([r.warned.state, r.warned.now, r.warned.soon], ['shaking', true, false], say); assert.ok(r.warned.away > 0.8, say); assert.equal(r.gone.state, 'gone', say); assert.equal(r.gone.holds, false); assert.ok(r.gone.n < r.warned.n && r.gone.y < -0.05, say); assert.deepEqual([r.back.state, r.back.n], ['firm', r.warned.n], say); assert.deepEqual(r.log.map((l) => l[0]), ['crumble', 'fall', 'back'].slice(0, r.log.length), say); assert.ok(r.log[1][2] - r.log[0][2] > 0.45, say)
  assert.ok(r.went > 4 && r.side < 0.02 && r.high < 0.02, say); assert.deepEqual(await s.errors(), [])
})

test('a floor may begin to lean in play, and to stand level again: people slide while it does', async () => {
  const s = await play(`g.state.f = g.floor({ r: 8 }); g.state.a = g.creature('pig', { pos: [4, 0.05, 0], ${BALL} })`); await s.run(0.5)
  const r = await s.eval(async (g) => { const T = (n) => window.__geco.tick(n), { f, a } = g.state, x = a.pos.x, tilt = () => 2 * Math.acos(Math.min(1, f.quat.w)); f.lean = 0.25; await T(70); const out = { slid: a.pos.x - x, tilt: tilt() }; f.lean = 0; await T(360); return { ...out, flat: tilt() } })
  assert.ok(r.slid > 0.3 && r.tilt > 0.05 && r.flat < 1e-3, JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

test('a storey that everybody has left clears away, and is there again in the next round', async () => {
  const s = await play(`const f = g.state.f = g.floor({ at: [0, 9, 0], r: 6, layers: 2, crumble: false }); g.state.a = g.creature('pig', { pos: [0, 9.05, 0], ${BALL}, tag: 'player' }); g.state.b = g.creature('pig', { pos: [2, 9.05, 0], ${BALL}, tag: 'player' })`)
  const r = await s.eval(async (g) => { const G = window.__geco, { f, a, b } = g.state, n = () => [0, 1].map((l) => f.pieces.filter((p) => p.layer === l && p.solid).length); await G.tick(60); const both = n(); a.pos.y = 5; await G.tick(90); const one = n(); b.pos.y = 5; await G.tick(90); const none = n(); f.mend(); return { both, one, none, again: n(), y: [a.pos.y, b.pos.y] } })
  const say = JSON.stringify(r); assert.deepEqual(r.one, r.both, say); assert.deepEqual(r.none, [0, r.both[1]], say); assert.deepEqual(r.again, r.both, say); assert.ok(r.y.every((y) => Math.abs(y - 4) < 0.1), say); assert.deepEqual(await s.errors(), [])
})
test('whoever is too big for a gap can jump out of it, and nobody stays hanging on the rim of a hole', async () => {
  const s = await play(`for (const x of [-3, 3]) g.box({ pos: [x, -0.5, 0], size: [5.2, 1, 8] }); g.state.a = g.creature('pig', { pos: [0, 0.4, 0], ${BALL} })
    const f = g.floor({ at: [60, 0, 0], size: [40, 40], pieces: 1.7 }), holes = f.pieces.filter((p) => p.i % 9 === 0 && Math.hypot(p.x, p.z) < 16); f.drop(holes, { warn: 0 }); g.state.F = footingOf(g); g.state.l = []
    g.after(0.2, () => holes.forEach((p, i) => { const a = i * 2.4, d = 0.45 + i % 5 * 0.09, e = g.creature('panda', { pos: [60 + p.x + Math.sin(a) * d, 0.25, p.z + Math.cos(a) * d], ${BALL} }); e.move({ x: Math.sin(a), z: Math.cos(a) }); g.state.l.push(e) }))`, { imports: 'footingOf' })
  const r = await s.eval(async (g) => {
    const G = window.__geco, { a, l, F } = g.state; await G.tick(90); const low = a.pos.y, on = a.grounded; a.jump(); let top = 0; for (let i = 0; i < 40; i++) { await G.tick(1); top = Math.max(top, a.pos.y) }
    const still = l.map(() => 0); let most = 0; for (let i = 0; i < 180; i++) { await G.tick(1); l.forEach((e, k) => { still[k] = e.pos.y > -1 && !F.firm(e.pos.x, e.pos.y, e.pos.z) && Math.hypot(e.vel.x, e.vel.z) < 0.3 ? still[k] + 1 : 0; most = Math.max(most, still[k]) }) } return { low, on, top, n: l.length, most }
  }); assert.ok(r.low > -1 && r.on && r.top > r.low + 0.8, JSON.stringify(r)); assert.ok(r.n > 10 && r.most < 60, JSON.stringify(r)); assert.deepEqual(await s.errors(), [])
})

test('every danger strikes who stands still, says so before, and leaves alone who jumps or is not in its way', async () => {
  const s = await play(`const K = g.state.K = ['sweeper', 'laser', 'hammer', 'spinner', 'cannon', 'fan']; g.state.who = K.map((k, i) => { const x = i * 60; g.floor({ at: [x, 0, 0], r: 8 }); g.hazard(k, { starts: 1, breaks: false }); return g.creature('pig', { pos: [x + 1, 0.05, 3], ${BALL}, tag: 'player', name: k }) }); g.state.hit = {}; g.on('struck', (e, by) => { (g.state.hit[e.name] ??= []).push([by, g.time]) })
    g.creature('pig', { pos: [400, 0.05, 6], ${BALL}, tag: 'player', name: 'low' }); g.creature('pig', { pos: [400, 0.05, -6], ${BALL}, tag: 'player', name: 'high' }); g.box({ pos: [400, -0.5, 0], size: [40, 1, 40] }); g.state.F = footingOf(g)`, { imports: 'footingOf' })
  const r = await s.eval(async (g) => {
    const G = window.__geco, { K, who, hit } = g.state, F = g.state.F, seen = K.map(() => []), marked = K.map(() => []), out = {}; for (let i = 0; i < 60 * 24; i++) { who.forEach((e, k) => { const p = e.pos, w = { x: 0, z: 0 }; const f = e._fan ??= { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z } }; F.wind(p.x, p.y, p.z, f); seen[k].push(F.hot(p.x, p.y, p.z, e.radius, 0.5) || F.sweep(p.x, p.y, p.z, e.radius) < 0.8 || Math.hypot(f.x, f.z) > 0); marked[k].push(g.ai.dangers.some((t) => t.has(p, 0.2))) }); await G.tick(1); who.forEach((e, k) => { if (!out[K[k]] && (hit[K[k]] || K[k] === 'fan' && Math.hypot(e.pos.x - k * 60 - 1, e.pos.z - 3) > 1)) out[K[k]] = { told: seen[k].slice(-28, -12).some(Boolean), marked: marked[k].slice(-60).some(Boolean), by: hit[K[k]]?.map((h) => h[0]) } }) }
    const high = g.entities.find((e) => e.name === 'high'); g.shockwave([400, 0, 0], { r: 9, power: 0.6 }); let y = 0; for (let i = 0; i < 90; i++) { if (i === 27) high.jump(); await G.tick(1); y = Math.max(y, high.pos.y) } return { out, low: !!hit.low, high: !!hit.high, y }
  }); const say = JSON.stringify(r); for (const k of ['sweeper', 'laser', 'hammer', 'spinner', 'cannon', 'fan']) { assert.ok(r.out[k]?.told, `${k}: ${say}`); if (!/sweeper|laser/.test(k)) assert.ok(r.out[k].marked, `${k} is not marked on the ground: ${say}`) } assert.ok(r.low && !r.high && r.y > 0.5, say); assert.deepEqual(await s.errors(), [])
})

test('whoever drives is struck where they drive, not in the middle of the world', async () => {
  const s = await play(`g.plane({ size: 300 }); const S = g.state, driver: any = S.driver = g.creature('pig', { pos: [62, 60], control: true, camera: false, hp: 100 }), S0 = S.car = g.vehicle('car', { pos: [60, 60], hp: 1000 }); S.log = []; for (const n of ['struck', 'blow']) g.on(n, (e: any) => { if (e === driver) S.log.push(n) }); driver.on('hurt', () => S.log.push('hurt')); S0.enter(driver); g.hazard('spikes', { at: [0, 0] })
    S.near = g.creature('cat', { pos: [2, 0.05, 0], tag: 'player', ${BALL} }); g.on('struck', (e: any) => { if (e === S.near) S.met = true }); const bully = g.creature('fox', { pos: [0, 0.05, -1.3], camera: false }); g.after(0.3, () => { g.shockwave([0, 0], { r: 6, power: 0.5 }); g.shockwave([0, 0.05], { r: 6, power: 0.5, jump: false }); S.shoved = g.shove(bully, { power: 0.5 }).includes(driver) })
    g.floor({ at: [0, 0, 0], r: 8 }); g.hazard('sweeper', { starts: 0.5, breaks: false })`)
  await s.run(5); assert.deepEqual(await s.eval((g) => [g.state.log, g.state.shoved, g.state.met, g.state.driver.dist([60, 60]) < 2]), [[], false, true, true]); assert.deepEqual(await s.errors(), [])
  // Nor does whoever got in go on standing on the floor where they did, or in the middle of the world.
  const f = await play(`g.plane({ size: 200, pos: [0, -6, 0] }); const S = g.state, f = S.f = g.floor({ r: 6, crumble: { after: 0.5, back: 60 } }); g.box({ pos: [30, 0, 0], size: [30, 1, 12], body: 'static' }); S.hero = g.character('ranger_f', { pos: [5, 0.2, 0], control: true }); S.car = g.vehicle('kart', { pos: [20, 0.6, 0] })`); await f.run(0.3); await f.eval((g) => { g.state.car.enter(g.state.hero) }); await f.run(2); assert.equal(await f.eval((g) => g.state.f.pieces.filter((p) => !p.none && p.state !== 'firm').length), 1); await f.close()
})
test('a floor in one piece knows a way out of its middle, where an arm turns', async () => {
  const s = await play(`const f = g.state.f = g.floor({ r: 8, shape: 'disc' }); g.state.h = g.hazard('sweeper', { starts: 0 }); g.creature('pig', { pos: [0.4, 1.2], control: true, physics: 'ball' }); g.bot(g.player, 'brawler', { skill: 0.9 }); void f`)
  await s.run(2); const r = await s.eval((g) => { const F = g.state.f, hot = (x, z) => Math.hypot(x, z) < 2.5, at = [[0, 0], [1, 0.5], [6, 0], [-1, -2]].map((p) => F.refuge(p, 1, 1, hot)); return { free: at.map((p) => !hot(p.x, p.z) && F.holds(p, 1)), near: at[1].distanceTo({ x: 1, y: 0, z: 0.5 }), plain: F.refuge([5, 0]).length() } }); assert.deepEqual(r.free, [true, true, true, true]); assert.ok(r.near < 3.2, `${r.near} m to run`); assert.ok(r.plain < 0.1, 'without a danger the middle is the best place')
  await s.run(4); assert.ok(await s.eval((g) => g.player.entity.dist([0, 0]) > 1.5), 'and nobody stays at the post'); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('traps of courses are known to computer players too, and so is where the ground ends', async () => {
  const s = await play(`g.box({ pos: [0, -0.5, 0], size: [40, 1, 40] }); g.hazard('spikes', { at: [0, 0], on: 1, off: 1 }); g.hazard('saw', { at: [10, 0], move: [[10, 8]], seconds: 4 }); g.state.F = footingOf(g)`, { imports: 'footingOf' })
  const r = await s.eval(async (g) => { const F = g.state.F, G = window.__geco, on = [], saw = []; for (let i = 0; i < 240; i++) { await G.tick(1); on.push(F.hot(0, 0, 0, 0.4, 0.4)); saw.push(F.hot(10, 0, 4, 0.4, 0.4)) } return { spikes: on.filter(Boolean).length / 240, saw: saw.filter(Boolean).length / 240, beside: F.hot(4, 0, 0, 0.4, 1), firm: F.firm(0, 0, 0), pit: F.firm(30, 0, 0) } })
  assert.ok(r.spikes > 0.4 && r.spikes < 0.95, JSON.stringify(r)); assert.ok(r.saw > 0.05 && r.saw < 0.7, JSON.stringify(r)); assert.deepEqual([r.beside, r.firm, r.pit], [false, true, false])
})

const ROUNDS = (rounds, drawn = '') => `let old = []; const KINDS = ['panda', 'pig', 'penguin', 'frog'], SKILL = [0.3, 0.5, 0.7, 0.9], rec = g.state.rec = []; let cur
  const A = [() => { g.floor({ r: 7.5, layers: 2, crumble: { after: 0.9 } }) }, () => { g.floor({ shape: 'slices', r: 8.5, spin: 0.25, crumble: { every: 4 } }); g.hazard('sweeper', { arms: 2 }); g.hazard('spinner', { starts: 14 }) }, () => { g.floor({ r: 9, style: 'ice', lean: 0.1, crumble: { wear: 7 } }); g.hazard('cannon'); g.hazard('laser', { starts: 10 }) }, () => { g.floor({ r: 8, shape: 'squares', crumble: { every: 3, from: 'anywhere' } }); g.hazard('hammer'); g.hazard('fan', { starts: 10 }) }]
  const m = g.state.m = g.match({ rounds: ${rounds}, seconds: 45, countdown: 0, replay: false, round(n, m) { for (const e of old) if (e.alive) e.remove(); const k = g.entities.length; A[(n - 1) % A.length](); old = g.entities.slice(k); cur = { n, out: [], still: 0 }; rec.push(cur)
    m.place([[-4, -4], [4, 4], [4, -4], [-4, 4]], (p, at) => { p.data.idle = 0; g.bot(p, 'brawler', { skill: SKILL[(p.index + n) % 4] }); return g.creature(KINDS[p.index], { pos: [at[0], 0.05, at[1]], ${BALL.replace(', camera: false', '')}, control: p, camera: false }) }) }, done() { g.state.done = true } })
  for (const p of g.players) p.bot = true
  g.on('struck', (e, by) => { if (e.player) e.player.data.hit = [g.time, by] }); g.on('out', (p, by) => { const h = p.data.hit, l = p.data.last, f = g.find('floor'), q = l && f?.at([l.x, l.y + 0.1, l.z]); cur.out.push(h && g.time - h[0] < 3 ? h[1] : by ? 'pushed' : q && !q.solid ? 'fell through' : 'no reason') }); g.on('roundover', () => { cur.t = m.time })
  g.update((dt) => { if (m.running) for (const p of g.players) { const e = p.entity; if (!e?.alive) continue; if (e.grounded) p.data.last = e.pos.clone(); const c = e.mover.carry; if (Math.hypot(e.vel.x - c.x, e.vel.z - c.z) < 0.35 && !(e.rooted > 0)) { p.data.idle += dt; cur.still = Math.max(cur.still, p.data.idle) } else p.data.idle = 0 } })`
test('twelve rounds of computer players: long enough, never endless, nobody stands about, nobody leaves without a reason', async () => {
  const s = await play(ROUNDS(12), { config: CONFIG, tool: { seed: 7 } }); const rec = await s.eval(async (g) => { for (let i = 0; i < 1500 && !g.state.done; i++) await window.__geco.tick(60); return g.state.rec })
  const say = rec.map((r) => `${r.t?.toFixed(0)} s: ${r.out.join(', ')}`).join(' | '), t = rec.map((r) => r.t).sort((a, b) => a - b), why = rec.flatMap((r) => r.out); assert.ok(rec.length >= 12, say); assert.ok(t[0] > 2.5 && t[t.length >> 1] > 9 && t.at(-1) < 75, say); assert.ok(Math.max(...rec.map((r) => r.still)) < 2.5, JSON.stringify(rec.map((r) => +r.still.toFixed(1)))); assert.ok(why.filter((w) => w === 'no reason').length <= why.length * 0.08, say); assert.ok(new Set(why).size >= 3, say); assert.deepEqual(await s.errors(), [])
})
test('before "Go!" nothing falls and nobody jumps, afterwards nobody vanishes, and a new round begins whole', async () => {
  const s = await play(`const f = g.state.f = g.floor({ r: 7, crumble: { after: 0.3 } }); g.hazard('hammer', { starts: 0.2, every: 1 }); g.state.m = g.match({ to: 3, countdown: 2, replay: false, marks: false, round(n, m) { m.place([[-3, -3], [3, 3], [3, -3], [-3, 3]], (p, at) => { p.think = () => {}; return g.creature('pig', { pos: at, ${BALL.replace(', camera: false', '')}, control: p, camera: false }) }) } }); g.state.top = 0; g.update(() => { if (!g.state.m.running) for (const p of g.players) g.state.top = Math.max(g.state.top, p.entity?.pos.y ?? 0) })`, { config: CONFIG })
  const r = await s.eval(async (g) => {
    const G = window.__geco, { f, m } = g.state, all = f.count, press = () => g.players[0].input.set({ press: ['jump'] }); for (let i = 0; i < 900 && !m.running; i++) { if (i % 20 === 0) press(); await G.tick(1) } const before = { n: f.count, top: g.state.top }
    await G.tick(60); const after = f.count; for (let i = 0; i < 900 && m.running; i++) await G.tick(1); const end = f.count, by = m.last?.entity; await G.tick(40); const later = { n: f.count, y: by?.pos.y }; for (let i = 0; i < 1500 && !(m.n === 2 && m.running); i++) await G.tick(1); return { all, before, after, end, later, second: f.count }
  }), say = JSON.stringify(r); assert.equal(r.before.n, r.all, say); assert.ok(r.before.top < 0.2, say); assert.ok(r.after < r.all, say); assert.equal(r.later.n, r.end, say); assert.ok(r.second >= r.all - 4, say); assert.deepEqual(await s.errors(), [])
})
test('an arena is the same whether it is drawn or not', async () => {
  const end = async (drawn) => { const s = await play(ROUNDS(3), { config: CONFIG, tool: { seed: 11 } }); if (drawn) await s.run(24); else await s.eval(async () => { await window.__geco.tick(24 * 60) }); const r = await s.eval((g) => [g.players.map((p) => p.entity && [p.entity.pos.x, p.entity.pos.y, p.entity.pos.z]), g.state.rec, g.rng.next()]); assert.deepEqual(await s.errors(), []); await s.close(); return r }
  assert.deepEqual(await end(true), await end(false))
})
test('a floor that moves and has just been made larger is as wide and lies where the rules have it, whatever was drawn of it', async () => {
  const end = async (often) => {
    const s = await bare(`const raft = g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()), { pos: [0, 2, 0], body: 'kinematic' }); g.update(() => { raft.vel.x = Math.sin(g.time * 9) * 6 }); g.state.$r = raft; g.state.seen = []; g.state.$m = g.match({ to: 9, countdown: 0, replay: false, arena: raft, round: (n: number, m: any) => { raft.scale.set(12 + n, 1, 10); m.place([[raft.pos.x - 3, 2.6, 0], [raft.pos.x + 3, 2.6, 0]], (p: any, at: any) => g.creature('pig', { pos: at, physics: 'ball', control: p, camera: false })); g.after(0.5, () => g.players[n % 2].entity!.pos.set(0, -30, 0)) } } as any)`, { config: `players: { min: 2, max: 2, bots: true }` })
    const { $m: m, $r: raft } = s.g.state, seen = []; let n = 0; for (let i = 1; i <= 1500 && n < 3; i++) { await s.tick(1); if (m.n > n && m.arena.known) { n = m.n; seen.push([m.arena.r, m.arena.at.x - raft.pos.x]) } if (often && i % often === 0) s.g._frame(often / 60, 0.3) } assert.deepEqual(s.errors(), []); await s.close(); return seen
  }
  const none = await end(0); assert.deepEqual(none.map((x) => Math.round(x[0] * 100) / 100), [6.5, 7, 7.5], JSON.stringify(none)); assert.deepEqual(await end(1), none); assert.deepEqual(await end(3), none)
})
test('a raft in the water: [x, z] rests on it, whoever swims beside it is out, and rings float', async () => {
  const s = await play(`g.water({ level: 0, dig: false }); g.box({ pos: [0, -7, 0], size: [80, 1, 80] }); g.floor({ r: 6, at: [0, 1.4, 0] }); g.state.m = g.match({ to: 3, countdown: 0, replay: false, gentle: false, out: false, round(n, m) { m.place([[-3, -3], [3, 3], [3, -3]], (p, at) => g.creature('pig', { pos: at, physics: 'ball', control: p, camera: false })); g.state.y = g.players.map((p) => p.entity!.pos.y) } })
    g.state.log = []; g.on('out', (p) => g.state.log.push([p.index, +g.state.m.time.toFixed(1)]))`, { config: `controls: ['jump'], players: { max: 3, bots: true }` })
  await s.run(1); assert.ok((await s.eval((g) => g.state.y)).every((y) => Math.abs(y - 1.4) < 0.05)); await s.eval((g) => { g.players[1].entity.teleport ? g.players[1].entity.teleport([9, 1.5, 0]) : g.players[1].entity.pos.set(9, 1.5, 0); g.state.t = g.state.m.time }); await s.run(3)
  const r = await s.eval((g) => ({ log: g.state.log, t: g.state.t })); assert.equal(r.log.length, 1, JSON.stringify(r)); assert.equal(r.log[0][0], 1); assert.ok(r.log[0][1] - r.t < 2.4, JSON.stringify(r)); assert.deepEqual(await s.errors(), []); await s.close()
})
test('mistakes say how to mend them', async () => {
  const s = await play(`g.state.said = [() => g.floor({ r: 0.2 }), () => g.floor({ shape: 'hexagon' }), () => g.floor({ r: 5, hole: 6 }), () => g.floor({ map: ['#x#'] }), () => g.floor({ crumble: { afer: 1 } }), () => g.hazard('sweper', {}), () => g.hazard('cannon', { evry: 3 }), () => g.puddle('ise', { at: [0, 0] }), () => g.floor({ layers: 9 }), () => g.floor({ crumble: { wear: 0 } })].map((f) => { try { f(); return 'nothing' } catch (e) { return e.message } })`)
  const said = await s.eval((g) => g.state.said), want = [/r is 0\.2[\s\S]*Fix:.*metres/, /hexagons/, /hole[\s\S]*Fix/, /"x"[\s\S]*cells/, /afer[\s\S]*after/, /sweeper/, /evry[\s\S]*every/, /ice/, /1 to 6/, /wear is 0[\s\S]*after: 0/]; want.forEach((re, i) => assert.match(said[i], re, `${i}: ${said[i]}`))
})
