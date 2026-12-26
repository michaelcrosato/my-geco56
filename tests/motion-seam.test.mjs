// The seam of the motion system: moves as records and the law that names them, the cue that rules write, and two halves of which each
// works without the other, also with one of those from before the motion system. The numbers of before are held by motion-face.test.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildSync } from 'esbuild'
import { bare } from '../tools/bare.mjs'
import { ROOT } from '../tools/build.mjs'
import { answer, keys, lawn, parse, seen } from './motion-kit.mjs'
import { run, written } from './motion-runs.mjs'

/** The part of the system that needs no page. */
const pure = async () => { const out = path.join(ROOT, '.cache', 'tests', `motion-pure-${process.pid}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); buildSync({ stdin: { contents: `export * from './move'; export * from './law'; export * from './cue'; export * from './drive'; export { SETS } from './sets'; export { HABITS } from './habits'`, resolveDir: path.join(ROOT, 'engine/char/motion'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' }); try { return await import(out) } finally { fs.rmSync(out) } }

test('every name of the plan is known, whoever starts a move is asked for it by the law, and a record that does not fit says what would', async () => {
  const M = await pure(), sets = Object.entries(M.SETS).flatMap(([set, moves]) => Object.keys(moves).map((name) => [name, set])), named = new Map(sets)
  assert.equal(named.size, sets.length, 'a name stands in two sets'); assert.deepEqual(M.NAMES.filter((n) => !named.has(n)), [], 'names that no set has'); assert.deepEqual([...M.allMoves().keys(), ...M.movesToCome()].sort(), [...named.keys()].sort())
  // A set may bring moves of its own that others lead to, or that g.use and hero.do begin. Only one that says what starts it needs its place in the law.
  assert.deepEqual([...M.movesToCome()].filter((n) => !M.NAMES.includes(n)), [], 'planned, and no list knows of them'); for (const [name, m] of M.allMoves()) assert.ok(!m.starts || M.NAMES.includes(name), `${name}: it says what starts it, and stands in no list of the law`)
  for (const [name, m] of M.allMoves()) { assert.ok(m.of in M.WORDS, `${name}: skills knows no word "${m.of}"`); for (const [act, on] of Object.entries(m.starts ?? {})) for (const s of [on].flat()) assert.ok(M.LAW[act][s]?.includes(name), `the law never asks for ${name} when he is on ${s} and it is ${act}`) }
  const like = { of: 'tricks', like: 'jump', say: '[jump].', look: { clip: 'jump' } }, wrong = (more, what) => assert.throws(() => M.defineMove('mine', { ...like, ...more }), (e) => { assert.match(e.message, what); return true })
  wrong({ raise: 1 }, /no field 'raise'[^]*rise/); wrong({ say: '' }, /does not say how/); wrong({ beats: { up: 0.2, over: 0.3 }, open: 'ovr' }, /no beat 'ovr'[^]*over/); wrong({ beats: { up: 0.2 }, look: { cut: { down: [0, 1] } } }, /no beat 'down'[^]*up/); wrong({ starts: { jmp: 'ground' } }, /no press 'jmp'[^]*jump/); wrong({ then: { land: 'bely' } }, /no move 'bely'[^]*belly/); wrong({ beats: { up: Infinity, over: 1 } }, /'up' lasts Infinity/); wrong({ look: { clipp: 'x' } }, /no field 'clipp'[^]*clip/); wrong({ like: 'hop' }, /cannot be 'hop'/); assert.equal(M.moveNamed('mine'), undefined, 'a wrong one is not kept')
  M.defineMove('mine', { ...like, then: { land: 'mine' } }); assert.equal(M.moveNamed('mine').say, '[jump].')
  // Beats that are stretched, knocks that are counted, feet that come down faster the faster he goes and the shorter he is.
  const s = {}, up = M.moveNamed('pull_up'); M.show(s, 'pull_up', up, 0.4, 0.84, 1); assert.equal(s.beat, 'knee'); assert.ok(Math.abs(s.u - 1 / 3) < 1e-9 && !s.loop && s.side === 1); M.show(s, 'belly', M.moveNamed('belly'), 9, Infinity, 0); assert.ok(s.beat === 'on' && s.u === 0 && s.loop)
  const c = new M.Cues(); for (let i = 1; i < 7; i++) c.jolt('land', i); assert.deepEqual([0, 3, 5, 6].map((n) => M.after(c.now, n)?.power), [3, 4, 6, undefined])
  // A record begins as the one before it was, and neither changes the other.
  const at = (x) => ({ x, y: 0, z: 0 }), who = { g: { clock: { tick: 1 } }, pos: at(0), vel: at(0), yaw: 0, alive: true, height: 1.8, _put: 1, anim: { actions: [] } }, one = c.next(who, false); assert.ok(one.still); M.show(one.job = one.hands, 'guard', like, 0.5, Infinity, 0); one.landing = Object.assign(one.end, { t: 0.4 }); one.holds.handL = { from: 1 }
  who.g.clock.tick = 2; who.pos = at(0.1); who.vel = at(6); const two = c.next(who, false); assert.ok(c.before === one && c.now === two && !two.still && two.push.x === 360 && two.job.t === 0.5 && two.landing.t === 0.4 && two.holds.handL === one.holds.handL); two.job.t = 0.6; two.landing.t = 0.3; two.holds.handL = null; assert.ok(one.job.t === 0.5 && one.landing.t === 0.4 && one.holds.handL); who.pos = at(1.5); assert.ok(!c.next(who, false).still, 'a grasp at an edge'); who.pos = at(9); assert.ok(c.next(who, false).still, 'far away at once: put there by hand'); assert.ok(!c.next(who, false).still); who._put++; assert.ok(c.next(who, false).still, 'put there by the engine, however near')
  const v = Array.from({ length: 40 }, (_, i) => i / 4).map((x) => M.stepsAt(x)); assert.ok(v.every((x, i) => !i || x > v[i - 1])); assert.equal(M.stepsAt(5.5), 2.9); assert.ok(M.stepsAt(3, 1) > M.stepsAt(3)); assert.ok(Object.keys(M.HABITS).length >= 13)
})

test('the cue tells the truth about the rules of before: what he does, where a flight ends, which edge he holds, how steep it is', async () => {
  const s = await lawn(`g.box({ pos: [0, 1.5, 12], size: [6, 3, 4] }); g.box({ pos: [20, 4, 3], size: [6, 8, 1] }); g.ramp({ pos: [40, 1.5, 6], size: [4, 3, 8] }); g.ladder({ at: [60, 0, 9.4], h: 4, rot: Math.PI }); g.box({ pos: [60, 2, 11], size: [4, 4, 3] })`, { hero: 'skills: true, jumps: 2, hp: 100', tool: { motion: 'before' /* motion-rules.test.mjs asks the new ones */ } })
  const r = await s.eval(async (g) => {
    const h = g.state.hero, V = h.pos.constructor, T = (n) => window.__geco.tick(n), log = [], bad = [], must = (ok, what) => { if (!ok) bad.push(what) }, put = async (x, y, z) => { h.skills.stop(); h.pos.set(x, y, z); h.vel.set(0, 0, 0); h._snap(); await T(1); must(h.cues.now.still, 'put there by hand'); await T(1); must(!h.cues.now.still, 'and then on his own') }
    const go = async (steps, x, z, press = [], hold = []) => { for (let i = 0; i < steps; i++) { g.player.input.set({ dir: { x, z }, hold, press: i ? [] : press }); await T(1); const q = h.cues.now; must(q.tick === g.clock.tick && h.cues.before.tick === q.tick - 1, 'one record for each step'); must(q.pos.x === h.pos.x && q.vel.y === h.vel.y && q.yaw === h.yaw, 'where he is'); 
      // A guess holds for as long as nothing changes his flight: another move, or a button that is let go.
      if (log.at(-1) !== q.body.name || h.vel.y < vy - 1) guesses.length = 0; vy = h.vel.y; if (log.at(-1) !== q.body.name) { if (h.grounded && flight.length) shown.push([log.at(-1), flight.length, Math.max(...flight.map(([at]) => Math.abs(at - g.clock.tick))), flight.at(-1)[1], jolt()]); log.push(q.body.name) } if (q.landing) guesses.push([g.clock.tick + q.landing.t * 60, q.landing.speed]); flight = [...guesses] } }
    const guesses = [], shown = []; let vy = 0, flight = []; const jolt = () => { const l = [...h.cues.now.jolts].filter((j) => j.kind === 'land').sort((a, b) => b.n - a.n)[0]; return l?.from.y }
    await go(120, 1, 0); const feet = h.cues.now.steps; await go(120, 1, 0); const steps = h.cues.now.steps - feet, asked = h.cues.now.asked, phase = h.cues.now.phase; await go(60, 1, 0, ['jump'], ['jump']); await go(20, 0, 0); await go(16, 0, 0, ['jump'], ['jump']); await go(4, 0, 0); await go(90, 0, 0, ['jump']); await go(50, 0, 0, ['roll']); await go(20, 0, 0, [], ['crouch']); must(h.cues.now.tall < 0.6, 'small: ' + h.cues.now.tall); await go(20, 0, 0); must(h.cues.now.tall === 1, 'tall again')
    await put(0, 0, 8.4); await go(1, 0, 1, ['jump'], ['jump']); for (let i = 0; i < 60 && h.doing !== 'hang'; i++) await go(1, 0, 1, [], ['jump']); await go(20, 0, 0); const q = h.cues.now, grip = q.holds.handL?.grip, edge = grip && new V(grip.at.x, grip.at.y, grip.at.z).applyQuaternion(grip.host.quat).add(grip.host.pos), out = grip?.out; const hang = [q.on, h.doing, edge?.toArray(), out && [out.x, out.y, out.z], q.holds.handR === q.holds.handL, h.holds('left') === grip?.host, q.landing]; await go(60, 0, 0, ['jump'])
    await put(20, 6, 1.9); await go(30, 0, 1); await go(30, 0, 0, ['jump'], ['jump']); await go(60, 0, 0)
    await put(40, 0, 0); await go(100, 0, 1); const up = [h.cues.now.floor.grade, h.cues.now.floor.out.y, h.pos.y]; await go(40, 0, -1); const down = h.cues.now.floor.grade
    // Over the top of a ladder no hand is on an edge, whatever wall he was at before.
    await put(60, 0, 6); let over = 0; for (let i = 0; i < 300 && !(over && h.grounded); i++) { await go(1, 0, 1); if (h.doing === 'pull') { over++; must(!h.cues.now.holds.handL, 'a hold at the top of a ladder') } } must(over > 5 && h.pos.y > 3.9, 'up the ladder: ' + over + ', ' + h.pos.y)
    // Put somewhere near by the engine while a step runs: counted, however short the way. A shove is none.
    await put(0, 0, -20); const still = async (fn) => { g.after(0.001, fn); await go(1, 0, 0); return h.cues.now.still }; must(await still(() => { h.pos.x += 0.5; h._snap() }), 'put half a metre aside'); must(!await still(() => { h.pos.x -= 0.2 }), 'and shoved'); must(await still(() => { h.pos.x -= 3 }), 'put away by a game that only writes his place'); await go(2, 0, 0)
    h.look([60, 1.6, 0]); await go(2, 0, 0); must(Math.abs(h.cues.now.look?.x - 60) < 1e-9, 'what he looks at'); h.look(); const n = h.cues.now.jolts.reduce((a, j) => Math.max(a, j.n), 0); h.hurt(30, { from: [h.pos.x + 1, h.pos.z], push: 6 }); const hit = h.cues.now.jolts.find((j) => j.n > n); h.die(); await go(3, 0, 0); return { bad: [...new Set(bad)], log, steps, asked, phase, shown, hang, up, down, hit: hit && [hit.kind, hit.power, hit.from.x], names: [h.motion.name, h.did('dead'), h.why('long')] }
  })
  assert.deepEqual(r.bad, []); assert.equal(r.log.join(' '), 'go jump go jump air_jump go roll go crouch go jump hang pull_up go fall wall_slide wall_kick go ladder pull_up go dead')
  assert.ok(Math.abs(r.steps - 5.8) < 1.1, `${r.steps} feet in two seconds of running`); assert.ok(r.asked > 5.4 && r.phase >= 0 && r.phase < 1); assert.deepEqual(r.shown.map((x) => x[0]), ['jump', 'air_jump', 'wall_kick']); for (const [name, n, off, speed, met] of r.shown) assert.ok(n > 3 && off <= 2 && Math.abs(speed - met) < 0.6, `${name}: ${n} times the landing was foretold up to ${off.toFixed(1)} steps off, and ${speed.toFixed(2)} m/s where it was ${met.toFixed(2)}`)
  assert.equal(r.hang[0], 'hold'); assert.equal(r.hang[1], 'hang'); assert.ok(Math.hypot(r.hang[2][1] - 3, r.hang[2][2] - 10) < 0.03, `the edge is at ${r.hang[2]}`); assert.ok(Math.abs(r.hang[3][2] + 1) < 1e-6 && r.hang[4] && r.hang[5] && r.hang[6] === null, JSON.stringify(r.hang))
  assert.ok(Math.abs(r.up[0] - 0.375) < 0.03 && r.up[2] > 1, `uphill ${r.up}`); assert.ok(Math.abs(r.down + 0.375) < 0.03, `downhill ${r.down}`); assert.ok(r.hit[0] === 'hit' && Math.abs(r.hit[1] - 0.3) < 1e-9 && r.hit[2] < -5, `${r.hit}`); assert.deepEqual(r.names, ['dead', true, 'these rules know no moves by name'])
  assert.deepEqual(await s.errors(), []); await s.close()
})

test('nothing leads from the look back into the rules: with the look of before in place of the new one the recorded runs come out the same', async () => {
  for (const name of ['hero', 'skills']) { const now = await run(name, { tool: { motion: 'rules' } }); assert.deepEqual(now.errors, []); const i = now.rules.findIndex((x, i) => x !== written()[name].rules[i]); assert.equal(i, -1, `${name}: another look changes the rules from ${(i / 2).toFixed(1)} s on`) }
})
test('the look of before draws whatever rules move him, and rules that do nothing harm nobody', async () => {
  const s = await lawn(`g.character('orc', { pos: [4, 0], brain: 'melee', team: 'them' }); g.creature('fox', { pos: [-4, 0] })`, { motion: 'rules', hero: "fight: true, skills: true, team: 'us'" })
  const r = await s.eval(async (g) => {
    const h = g.state.hero, T = (n) => window.__geco.tick(n), foot = () => { h._ob.updateWorldMatrix(true, true); return h.model.getObjectByName('foot_l').matrixWorld.elements[14] - h._ob.position.z }; for (const e of g.entities) if (e._rules) Object.assign(e._rules, { step() {}, tell() {}, move() {}, leap: () => false, dash: () => false, thrown() {}, struck() {}, fresh() {} }) // whatever the new rules can do by now
    await T(30); g._frame(1 / 60, 1); h.jumpUp(); h.dash(); h.push(h.pos.clone().set(1, 0, 0)); h.move({ x: 1, z: 0 }); h.hurt(5); await T(30); const still = h.pos.toArray()
    // The least that rules can be: ahead at three metres a second, and jumps now and then.
    const R = h._rules; let n = 0; R.step = (dt) => { const m = h.mover; h.vel.z = 3; h.yaw = 0; if (++n % 60 === 0) { h.vel.y = m.rise(1); m.free = 0.1; m.grounded = false; h.cues.jolt('jump', 0.3) } if (!m.grounded) m.fall(dt); m.move(dt); h.anim.advance(dt, 0) }
    const way = [], show = new Set(), from = h.pos.z; let squash = 0; for (let i = 0; i < 180; i++) { await T(1); g._frame(1 / 60, 1); if (h.grounded) way.push(foot()); for (const b of h.anim.base) if (b.w > 0.6) show.add(b.clip.name.replace(/.*\//, '')); squash = Math.max(squash, h.pivot.scale.y) } return { still, gone: h.pos.z - from, stride: Math.max(...way) - Math.min(...way), show: [...show], squash }
  })
  assert.ok(Math.hypot(r.still[0], r.still[2]) < 1e-6, `rules that do nothing moved him to ${r.still}`); assert.ok(r.gone > 8); assert.ok(r.stride > 0.5, `his feet went ${r.stride} m to and fro`); assert.ok(r.show.some((n) => /walk|run/.test(n)) && r.show.some((n) => /jump|fall/.test(n)), r.show.join()); assert.ok(r.squash > 1.1); assert.deepEqual(await s.errors(), []); await s.close()
})

test('the kit plays keys in words, alike at 30 and at 144 pictures a second, and sees in numbers what an animator would', async () => {
  assert.deepEqual(parse('left+run 0.5, hold crouch, jump, until land').map((p) => [p.push, p.way && +p.way.toFixed(3), p.press.join(), p.hold.join(), p.until, p.seconds]), [[1, 1.571, '', '', undefined, 0.5], [undefined, undefined, '', 'crouch', undefined, 0.1], [undefined, undefined, 'jump', '', undefined, 0.1], [undefined, undefined, '', '', 'land', 3]]); assert.throws(() => parse('run fast'), /run fast/)
  const films = []; for (const fps of [30, 144]) { const s = await lawn(); films.push(await keys(s, 'wait 0.5, jump 0.2, until land, run 1.2, stroll 0.6, stop 0.8', { fps })); assert.deepEqual(await s.errors(), []); await s.close() }
  const [slow, fast] = films; assert.deepEqual(slow.steps, fast.steps, 'the steps hang on the pictures'); assert.deepEqual(slow.events, fast.events); assert.ok(Math.abs(fast.frames.length / slow.frames.length - 4.8) < 0.1, `${fast.frames.length} and ${slow.frames.length} pictures`); assert.ok(fast.events.some((e) => e[1] === 'land') && fast.steps.some((x) => x.move === 'jump') && fast.steps.at(-1).move === 'go')
  const n = seen(fast), wait = answer(fast); console.log(`feet slide ${(n.slip * 100).toFixed(1)} cm (95 in 100), ${(n.worst * 100).toFixed(1)} at worst; soles ${(n.under * 100).toFixed(1)} cm under the ground; hands and feet at most ${n.leap.toFixed(1)} m/s against the hips (95 in 100); hips go ${(n.bob * 100).toFixed(1)} cm up and down; an answer after ${(wait * 1000).toFixed(0)} ms`)
  assert.ok(n.slips.length > 5 && n.slip >= 0 && n.worst < 0.04 && n.under < 0.015 && n.leap > 1 && n.leap < 12 && n.bob > 0.01 && n.bob < 0.4 && wait > 0 && wait < 0.2, JSON.stringify({ ...n, slips: n.slips.length, leaps: n.leaps.length, held: 0, wait }))
  // On a floor that turns and rises he stands still, a step behind it: whatever is drawn between two steps, floor and feet are drawn there together.
  const s = await lawn(`const d = g.box({ pos: [0, 0.25, 0], size: [6, 0.5, 6], body: 'kinematic' }); d.update = () => { d.yaw += 0.03; d.pos.y = 0.25 + Math.min(1, g.time / 2) }`, { hero: 'pos: [1.5, 0.5, 0]' }), ride = (await keys(s, 'wait 1', { fps: 144 })).frames.slice(20), end = ride.at(-1)
  const jerk = Math.max(...ride.slice(1).map((f, i) => Math.hypot(...f.feet[0].map((x, k) => x - ride[i].feet[0][k])))); assert.ok(Math.hypot(end.at[0] - 1.5, end.at[2]) > 0.5 && end.at[1] > 0.9, `the floor carries him: ${end.at}`); assert.ok(jerk < 0.005, `a foot that stands goes ${jerk} m on it from one picture to the next`); assert.deepEqual(await s.errors(), []); await s.close()
})

/** A player whom chance leads through boxes and over an edge. late: steps until the world gets his buttons, as over a line; ahead: his hero runs ahead of it (net/hub/ahead.ts). Where the world has him after each step, and where his joints are in each picture. */
async function online(hero, { late = 0, ahead = false, drawn = true, seconds = 7, jumps = false } = {}) {
  const s = await bare(`g.plane({ size: 200, mat: 'olive' }); for (let i = 0; i < 12; i++) g.box({ pos: [Math.sin(i * 0.9) * (6 + i % 3 * 3), 0.6 + (i % 4) * 0.5, Math.cos(i * 0.9) * (6 + i % 3 * 3)], rot: i % 3, size: [3, 1.2 + (i % 4), 1], mat: 'gray' }); g.box({ pos: [0, 3, 14], size: [12, 6, 1] })
    const p = g.player, e: any = p.entity = g.state.e = g.${hero}, control: p, camera: { mode: 'third', yaw: 0 } }), A: any = ${ahead} ? new Ahead(g) : undefined, way: any[] = [], dice = (k: number) => { const x = Math.sin(k * 127.1 + 3) * 43758.5453; return x - Math.floor(x) }; let seq = 0
    g.inputs.source = () => {
      const n = seq++, k = Math.floor(n / 24), a = dice(k) * 6.28, go = n >= 72 && dice(k + 0.5) > 0.2 ? 1 : 0; p.input.set({ yaw: 0, dir: { x: Math.sin(a) * go, y: 0, z: Math.cos(a) * go }, press: n >= 72 && n % ${jumps ? 11 : 24} === 5 ? [${jumps ? `'jump'` : `['jump', 'dash', 'attack', 'roll', 'jump', 'crouch'][Math.floor(dice(k + 0.7) * 6)]`}] : [], hold: k % 3 ? [] : ['sprint'] } as any)
      const f = g.inputs.sample(p, new Uint8Array(40)); A?.press(seq, f); way.push(f); return [way.length > ${late} ? way.shift() : new Uint8Array(40)]
    }
    g.state.after = () => { A?.follow(Math.max(0, seq - ${late})) }`, { before: `import { Ahead } from ${JSON.stringify(path.join(ROOT, 'engine/net/hub/ahead'))}`, config: `controls: ['jump', 'dash', 'attack', 'roll', 'sprint', 'crouch']`, tool: { quality: 'high' } }), { e, after } = s.g.state, world = [], joints = [], moves = new Set()
  for (let n = 0; n < seconds * 60; n++) { await s.api.tick(1); const move = (e._rules ?? e.runner).motion.name; world.push([...e.pos, ...e.vel, e.yaw, move].join()); moves.add(move); after(); if (!drawn) continue; s.frame(1 / 60, 1); e._ob.updateWorldMatrix(true, true); joints.push(e.anim.bones.map((b) => b.matrixWorld.elements.slice(12, 15))) }
  assert.deepEqual(s.errors(true), []); await s.close(); return { world, joints, moves }
}
test('a hero who runs ahead of a shared world looks like one in a game without delay, joint for joint, and the world goes its way as if there were none', async () => {
  for (const [hero, more] of [[`character('adventurer_f', { pos: [0, 0], skills: true, jumps: 2, habits: { breath: false }`], [`character('knight_m', { pos: [0, 0], fight: true, habits: { breath: false }` /* he is 26 steps older, and so is his breath */], [`creature('panda', { pos: [0, 0], skills: true, jumps: 2`, { drawn: false }], [`creature('pig', { pos: [0, 0], physics: 'ball', mass: 60`, { drawn: false, jumps: true, seconds: 20 }]]) {
    const { drawn = true } = more ?? {}, run = await online(hero, { late: 26, ahead: true, ...more }), line = await online(hero, { late: 26, ...more, drawn: false }); assert.deepEqual(run.world.findIndex((x, i) => x !== line.world[i]), -1, `${hero}: the world has heard of it`); assert.ok(run.moves.size > (drawn ? 4 : 1), [...run.moves].join()); if (!drawn) continue
    const now = await online(hero)
    const off = now.joints.map((A, i) => Math.max(...A.map((a, j) => { const B = run.joints[i]; return Math.hypot(...[0, 1, 2].map((q) => a[q] - A[0][q] - B[j][q] + B[0][q])) }))).slice(90).sort((a, b) => a - b), at = (k) => off[Math.floor(off.length * k)]
    assert.ok(at(0.5) < 0.003 && at(0.98) < 0.01, `${hero}: joints ${(at(0.5) * 100).toFixed(1)} cm apart in the middle, ${(at(0.98) * 100).toFixed(1)} in 98 of 100 pictures`)
  }
})
