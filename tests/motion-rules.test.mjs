// The rules of the motion system (engine/char/motion/runner.ts and what it stands on): what the thumb feels, in numbers. A press rules on the
// next step, one curve leads from tiptoe to a sprint, speed is lost only where a move says so, help comes unasked, nobody is ever stuck,
// and all of it is the same on every machine. Whoever goes by the numbers of before (handling: 'crisp') is held by motion-face.test.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildSync } from 'esbuild'
import { ROOT } from '../tools/build.mjs'
import { play } from './harness.mjs'

/** The part that needs no page. */
const pure = async () => { const out = path.join(ROOT, '.cache', 'tests', `motion-rules-${process.pid}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true }); buildSync({ stdin: { contents: `export * from './move'; export * from './law'; export * from './drive'; import './sets'`, resolveDir: path.join(ROOT, 'engine/char/motion'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' }); return import(out) }
const near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a}, not ${b} ± ${d}`)
/** A wide floor, a hero whom a player steers by the new rules, and things. In the page KIT gives short names for what a test does with them. */
const lawn = (code = '', hero = 'skills: true', { who = 'ranger_f', tool, make = 'character' } = {}) => play(`g.box({ size: [600, 1, 600], pos: [0, -0.5, 0], body: 'static' }); const h: any = g.state.h = g.${make}(${who.startsWith('{') ? who : `'${who}', {`} control: true, camera: { mode: 'third', yaw: 0 }, ${hero} }); const box = (x: number, y: number, z: number, w: number, k: number, d: number, more: any = {}) => g.box({ pos: [x, y + k / 2, z], size: [w, k, d], body: 'static', ...more }); void h; void box\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact']`, tool })
const KIT = `const h = g.state.h, b = (h._rules ?? h.runner).b, T = (n) => window.__geco.tick(n), set = (x, z, hold = [], press = []) => g.player.input.set({ dir: { x, z }, hold, press }), speed = () => Math.hypot(h.vel.x, h.vel.z), name = () => b.body.name
  const put = async (x, y, z, yaw = 0) => { set(0, 0); h.vel.set(0, 0, 0); h.pos.set(x, y, z); h.yaw = yaw; h._snap(); await T(40) }, until = async (f, most = 300) => { let n = 0; while (!f() && n < most) { await T(1); n++ } return n }`
const ask = (s, code, arg) => s.eval(`async (g, arg) => { ${KIT}\n${code} }`, arg)
const clean = async (s) => { assert.deepEqual(await s.errors(), []); await s.close() }

test('answer: a press rules on the next step, also in the middle of another move, and it counts once', async () => {
  const s = await lawn('', 'skills: true, jumps: 2')
  const r = await ask(s, `const out = {}; for (const [act, want] of [['jump', 'jump'], ['roll', 'roll'], ['dash', 'dash'], ['crouch', 'crouch']]) { await put(0, 0, 0); set(0, 0, [act]); await T(1); out[act] = [name() === want, h.grounded, h.pos.y] }
    await put(0, 0, 0); set(0, 1); await T(1); out.stick = speed(); await T(30); set(0, 1, [], ['jump']); await T(1); out.moving = [name(), speed()]
    // Pressed while he rolls, and in a dash: it waits for the moment that lets it in. Pressed before he lands: he goes up again on the step after.
    await put(0, 0, 0); set(0, 1); await T(30); set(0, 1, [], ['roll']); await T(3); set(0, 1, ['jump']); out.rolled = await until(() => name() === 'jump'); await put(0, 0, 0); set(0, 1, ['jump'], ['dash', 'jump']); out.cut = await until(() => name() === 'jump'); out.dashed = speed()
    await put(0, 0, 0); h.jumps = 1; set(0, 0, ['jump']); await T(20); set(0, 0); await until(() => h.vel.y < 0 && h.pos.y < 0.7); set(0, 0, ['jump']); await until(() => h.grounded); await T(2); out.early = [name(), h.pos.y > 0]; await until(() => h.grounded); await T(12); out.once = name()
    return out`)
  for (const act of ['jump', 'roll', 'dash', 'crouch']) assert.ok(r[act][0], `${act} did not begin on the next step`)
  assert.ok(!r.jump[1] && r.jump[2] > 0.1, 'he has left the ground on that step'); near(r.stick, 0.3 * 5.5, 0.4, 'the first step of the stick'); assert.deepEqual([r.moving[0], r.moving[1] > 5.4], ['jump', true], 'a jump costs no speed')
  assert.ok(r.rolled <= 13, `out of a roll after ${r.rolled} steps`); assert.ok(r.cut <= 8, `out of a dash after ${r.cut} steps`); near(r.dashed, 5.5 * 1.35, 0.3, 'what is left of a dash'); assert.deepEqual(r.early, ['double', true]); assert.equal(r.once, 'go', 'one press, one jump'); await clean(s)
})

test('stick: one curve without a step from tiptoe to a run, and on into a sprint; half a push is his walk', async () => {
  const M = await pure(), v = Array.from({ length: 101 }, (_, i) => M.speedOf(i / 100, 5.5, 2)), slow = v.slice(1, 9); assert.ok(v.every((x, i) => !i || x > v[i - 1] || slow.includes(x)), 'more push, more speed')
  assert.ok(v.every((x, i) => i < 2 || x - v[i - 1] <= 0.12), 'a step in the curve'); near(v[15], 0.44, 0.01, 'tiptoe'); near(v[50], 2, 1e-9, 'half'); assert.equal(v[100], 5.5); for (const x of [0.5, 1.3, 2, 3.7, 5.5]) near(M.speedOf(M.pushFor(x, 5.5, 2), 5.5, 2), x, 1e-9, 'the push for a speed')
  const s = await lawn(), r = await ask(s, `const out = []; for (const k of arg) { await put(0, 0, 0); set(0, k); await T(60); out.push(speed()) } const fast = []; for (const k of [0.3, 0.6, 0.8, 1]) { await put(0, 0, 0); set(0, k, ['sprint']); await T(70); fast.push(speed()) }
    // By keys, straight and aslant, and by code: numbers to the letter.
    await put(0, 0, 0); set(Math.SQRT1_2, Math.SQRT1_2); await T(60); const keys = speed(); h.steers = false; const code = []; for (const [k, run] of [[1, true], [0.6, true], [1, false], [0.5, false]]) { for (let i = 0; i < 80; i++) { h.move({ x: 0, z: k }, run); await T(1) } code.push(speed()) } return { out, fast, keys, code }`, [0.15, 0.35, 0.5, 0.65, 0.8, 1])
  r.out.forEach((x, i) => near(x, [0.44, 1.2, 2, 2.95, 4, 5.5][i], 0.08, `pushed ${[0.15, 0.35, 0.5, 0.65, 0.8, 1][i]}`)); assert.ok(r.fast[0] < 1.1 && r.fast[1] > 3.5 && r.fast[1] < 6.5 && r.fast[2] > 7.9, `sprint blends in: ${r.fast}`); near(r.fast[3], 8.25, 1e-6, 'sprint'); near(r.keys, 5.5, 1e-6, 'two keys')
  r.code.forEach((x, i) => near(x, [5.5, 3.3, 2, 1][i], 0.01, 'move() keeps its meaning')); await clean(s)
})

test('flow: he gathers speed, turns in arcs, skids when the stick is thrown back, and keeps his speed in the air', async () => {
  const s = await lawn(), r = await ask(s, `const out = {}, when = async (f, most = 90) => (await until(f, most)) / 60
    await put(0, 0, 0); set(0, 1); out.run = await when(() => speed() > 5.49); await T(20); let z = h.pos.z; set(0, 0); out.stop = await when(() => speed() === 0); out.stopped = h.pos.z - z
    set(0, 1, ['sprint']); out.sprint = await when(() => speed() > 8.24); await T(20); z = h.pos.z; set(0, 0); out.halt = await when(() => speed() === 0); out.halted = h.pos.z - z
    set(0, 1); await T(40); set(0, -1); await T(1); out.skid = name(); out.about = (await when(() => h.vel.z < -5.49)) + 1 / 60; out.names = []; await T(20); set(1, 0); await T(1); out.arc = name(); let slow = 9; out.quarter = (await when(() => { slow = Math.min(slow, speed()); return Math.abs(h.vel.z) < 0.01 && h.vel.x > 0 })) + 1 / 60; out.slow = slow
    await put(0, 0, 0); set(0, 1, ['sprint']); await T(50); set(0, -1, ['sprint']); await T(1); out.fast = name(); out.round = (await when(() => h.vel.z < -8.24)) + 1 / 60
    // In the air: with the stick, across, against it, and let go.
    for (const [k, x, y] of [['on', 0, 1], ['aside', 1, 0], ['back', 0, -1], ['none', 0, 0]]) { await put(0, 0, 0); set(0, 1, ['sprint']); await T(50); set(0, 1, ['sprint', 'jump']); await T(1); set(x, y, ['jump']); await T(30); out[k] = [speed(), h.vel.z, h.vel.x] } await until(() => h.grounded)
    // Turned on the spot he stands there already.
    await put(0, 0, 0); set(0, -0.3); await T(1); out.spot = Math.abs(h.yaw); return out`)
  const most = { run: 0.3, stop: 0.25, sprint: 0.5, halt: 0.37, about: 0.5, quarter: 0.2, round: 0.8 }; for (const k in most) assert.ok(r[k] <= most[k] && r[k] > most[k] * 0.6, `${k} takes ${r[k].toFixed(3)} s, about ${most[k]} would be right`)
  assert.ok(r.stopped < 0.62 && r.halted < 1.45, `he stops within ${r.stopped.toFixed(2)} and ${r.halted.toFixed(2)} m`); assert.deepEqual([r.skid, r.fast, r.arc], ['skid', 'skid', 'go']); assert.ok(r.slow > 5.5 * 0.65, `a quarter turn at a run leaves him ${r.slow.toFixed(1)} m/s`)
  near(r.on[0], 8.25, 1e-6, 'speed kept in a jump'); assert.ok(r.aside[0] > 7 && r.aside[2] > 5, `bent, not lost: ${r.aside}`); assert.ok(r.back[1] < 1 && r.back[1] > -5, `against it he brakes: ${r.back[1]}`); assert.ok(r.none[0] > 5.5 && r.none[0] < 7, `let go he loses little: ${r.none[0]}`); near(r.spot, Math.PI, 0.01, 'turned on the spot'); await clean(s)
})

test('bank: speed after a move is what the move says of it, own × keep + gain, at least so much, and never more than 1.15 sprints', async () => {
  const s = await lawn('', 'skills: true'), M = await pure()
  const r = await ask(s, `const out = []; for (const [move, push, sprint, act] of arg) { await put(0, 0, 0); set(0, push, sprint ? ['sprint'] : []); await T(60); if (act === 'air') { set(0, push, ['jump', ...sprint ? ['sprint'] : []]); await T(6) } if (act === 'slide') { set(0, push, ['crouch', ...sprint ? ['sprint'] : []]); await T(1) } if (act === 'high') { h.pos.y = 5; h.vel.y = 0; h.mover.grounded = false; h.mover.free = 0.1; await until(() => h.grounded); if (h.pos.y > 0.1) return 'never lands' }
      const own = speed(); set(0, push, [...sprint ? ['sprint'] : [], ...act === 'slide' ? ['crouch'] : []], act === 'high' ? [] : [act === 'slide' ? 'jump' : 'roll']); await T(1); out.push([move, name(), own, b.body.name === move ? speed() : -1, h.vel.y]) } return out`,
  [['roll', 1, 0, 'ground'], ['roll', 0.5, 0, 'ground'], ['dive', 1, 1, 'ground'], ['dive', 1, 0, 'air'], ['dive', 1, 1, 'air'], ['land_roll', 1, 0, 'high'], ['land_roll', 1, 1, 'high'], ['land_roll', 0.5, 0, 'high'], ['long', 1, 0, 'slide'], ['long', 1, 1, 'slide']])
  for (const [move, is, own, v] of r) { assert.equal(is, move, `at ${own.toFixed(2)} m/s`); const m = M.moveNamed(move), want = Math.min(Math.max(own * (m.keep ?? 1) + (m.gain ?? 0) * 5.5, (m.least ?? 0) * 5.5), Math.max(own, M.DRIVE.cap[0] * 8.25)); near(v, want, want * 0.03, `${move} at ${own.toFixed(2)}`) } await clean(s)
})

/** Whoever plays at random: when he pushes the stick where, and presses what. Runs in the page as well. */
const RANDOM = `const rnd = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const player = (seed, acts, half = 0.2) => { const r = rnd(seed * 7919 + 13), hold = new Set(); let dir = { x: 0, z: 0 }, at = 12; return { hold, get dir() { return dir }, next(i) { if (i < at) return; if (r() < 0.55) { const a = Math.round(r() * 8) * Math.PI / 4, k = r() < half ? 0.5 : 1; dir = r() < 0.15 ? { x: 0, z: 0 } : { x: Math.sin(a) * k, z: Math.cos(a) * k } } const press = []; for (const a of acts) { const k = r(); if (hold.has(a)) { if (k < 0.45) hold.delete(a) } else if (k < (a === 'jump' ? 0.4 : a === 'sprint' ? 0.15 : 0.12)) { if (r() < 0.75) hold.add(a); else press.push(a) } } at = i + 2 + Math.floor(r() * r() * 54); return { dir, hold: [...hold], press } } } }`
/** Blocks, a shaft, a beam to duck under, a tunnel, stairs, a ramp, a ladder, a rope, a rail, a line and loose crates, all near the middle. */
const YARD = `box(0, 0, 6, 4, 0.5, 4); box(5, 0, 6, 3, 1.1, 3); box(9, 0, 6, 3, 2.2, 4); box(14, 0, 6, 4, 5, 1); box(14, 0, 9.5, 4, 5, 1); box(-6, 0, 6, 5, 3.4, 5); box(-13, 1.35, 6, 4, 0.4, 3); box(-13, 0.85, -14, 4, 0.4, 3); box(-13, 0, -6, 0.6, 3, 8); for (let i = 0; i < 8; i++) box(5 + i * 0.5, 0, -6, 0.5, 0.25 * (i + 1), 3); box(12, 0, -6, 6, 2, 3)
  g.ramp({ pos: [0, 1.5, -10], size: [4, 3, 8] }); g.ladder({ at: [-6, 0, 3.4], h: 3.4 }); g.rope({ at: [20, 6, 0], h: 5 }); g.rail([[-20, 1, -4], [-20, 1.4, 6], [-14, 1.2, 14]]); g.rail([[24, 5, -8], [24, 3, 12]], { hang: true }); for (let i = 0; i < 4; i++) g.box({ pos: [-2 + i, 0.4, 14], size: 0.7, body: 'dynamic', mass: 12 })`

test('presses: ten random players for five minutes, wherever a jump is possible a press gives one, else it is told why; nobody gets stuck or lost', async () => {
  const all = { can: 0, did: 0, asked: 0, vain: [], bad: [], moves: {} }
  for (let seed = 1; seed <= 10; seed++) {
    const s = await lawn(YARD, 'skills: true, jumps: 2', { tool: { seed } }), r = await ask(s, `${RANDOM}
      const P = player(arg, ['jump', 'crouch', 'roll', 'dash', 'sprint']), out = { can: 0, did: 0, asked: 0, vain: [], bad: [], moves: {} }, open = [], eat = b.pad.eat.bind(b.pad); let eaten = false, low = 0, held = false; b.pad.eat = (a) => { if (a === 'jump' && b.pad.waits('jump')) eaten = true; eat(a) }
      for (let i = 0; i < 1800; i++) {
        const k = P.next(i); if (k) { const now = k.hold.includes('jump'); g.player.input.set(k); if (k.press.includes('jump') || now && !held) open.push({ t: g.time, at: name(), can: b.on === 'ground' || b.on === 'hold' || b.jumps > 0 && b.on === 'air', why: null }); held = now } eaten = false; await T(1); out.moves[name()] = (out.moves[name()] ?? 0) + 1
        for (const o of open) o.why ??= h.why('jump'); if (eaten) for (const o of open.splice(0)) { out.asked++; if (o.can) { out.can++; out.did++ } } while (open.length && g.time - open[0].t > 0.35) { const o = open.shift(); out.asked++; if (o.can) { out.can++; out.vain.push(o.at + ' at ' + o.t.toFixed(2) + ': ' + o.why) } if (!o.why) out.bad.push('no why at ' + o.t.toFixed(2)) }
        if (!Number.isFinite(h.pos.x + h.pos.y + h.pos.z + h.vel.x + h.vel.y + h.vel.z) || h.pos.y < -2) { out.bad.push('lost at ' + g.time.toFixed(2) + ' in ' + name()); break } const free = h.grounded && Math.hypot(P.dir.x, P.dir.z) > 0.9 && !b.m.wall && !h.crouching && !(h.rooted > 0) && !h.skills.state; low = free && speed() < 1 ? low + 1 : 0; if (low === 16) out.bad.push('stands with the stick held at ' + g.time.toFixed(2) + ' in ' + name()); if (Math.hypot(h.pos.x, h.pos.z) > 40) { h.pos.set(0, 0.1, 0); h.vel.set(0, 0, 0); h._snap() }
      } return out`, seed); for (const k of ['can', 'did', 'asked']) all[k] += r[k]; all.vain.push(...r.vain.map((x) => `player ${seed}, ${x}`)); all.bad.push(...r.bad.map((x) => `player ${seed}: ${x}`)); for (const k in r.moves) all.moves[k] = (all.moves[k] ?? 0) + r.moves[k]; await clean(s)
  }
  assert.deepEqual(all.bad, []); assert.ok(all.asked > 200 && all.did >= 0.99 * all.can, `${all.did} of ${all.can} presses gave a jump: ${all.vain.join('; ')}`); assert.ok(Object.keys(all.moves).length > 16, `they came to ${Object.keys(all.moves)}`)
})

test('ways out: every move has two besides its time, and the stick alone brings him on from each', async () => {
  const M = await pure(), RESTS = ['go', 'crouch', 'fall', 'swim'], own = { toes: 'it is over in the step in which it begins', pound: 'a jump that is left cuts its turn, the ground ends it', swim: 'the water itself asks for the jump, the shore ends it', hook: 'the hook hears jump, crouch and its own button, and lets go by itself: hook.test.mjs', hook_swing: 'the same' }, few = []
  for (const [name, m] of M.allMoves()) {
    if ('legs' in m || own[name]) continue; const on = M.stanceOf(m), ways = new Set(Object.keys(m.then ?? {}).filter((k) => k !== 'time'))
    for (const act of ['dash', 'jump', 'roll', 'crouch', 'use', 'attack', 'world']) { const from = m.cut?.[act]; if (from !== undefined ? from === false : m.open === undefined && !RESTS.includes(name) && on !== 'air') continue; for (const s of on === 'ground' ? ['ground', 'air'] : [on]) if ((M.LAW[act][s] ?? []).some((n) => n !== name && !RESTS.includes(n) && [M.moveNamed(n)?.starts?.[act]].flat().includes(s))) ways.add(act) }
    if (on === 'ground' && (m.open !== undefined || m.cut?.stick !== undefined)) ways.add('stick'); if (ways.size < 2) few.push(`${name}: ${[...ways]}`)
  } assert.deepEqual(few, [])
  // Begun by name, then the stick is held: how long he is slower than 1 m/s on free ground.
  const s = await lawn('', 'skills: true, jumps: 2'), r = await ask(s, `const out = {}; for (const move of arg) { await put(0, 0, 0); set(0, 1); await T(30); h.do(move); let low = 0, most = 0; for (let i = 0; i < 150; i++) { await T(1); const free = h.grounded && h.motion.name !== 'crouch'; low = free && speed() < 1 ? low + 1 : 0; most = Math.max(most, low) } out[move] = [most / 60, h.motion.name] } return out`, [...M.allMoves()].filter(([, m]) => m.starts && !('legs' in m) && !m.of.match(/^climb$/)).map(([n]) => n))
  for (const [move, [low, end]] of Object.entries(r)) { assert.ok(low <= 0.25, `after ${move} he is slow for ${low.toFixed(2)} s`); assert.equal(end, 'go', `${move} ends in ${end}`) } await clean(s)
})

test('help that nobody notices: after an edge, under a beam, round the corner of a ceiling, over a gap that is a little too wide, at a wall that is near', async () => {
  const s = await lawn(`box(0, 0, 0, 6, 2, 4); const H = h.height; box(20, H * 0.8, 6, 4, 1, 0.4); box(20, H * 0.66, 12, 4, 1, 3); box(20, H * 0.5, 20, 4, 1, 2); box(20, H * 0.3, 26, 4, 1, 2); box(40, H + 0.7, 2, 4, 0.4, 4); box(60, 0, 0, 4, 4, 4); box(60, 0, 8, 4, 4, 4); box(80, 0, 6, 4, 12, 1); box(100, 0, 0, 4, 12, 4)`, 'skills: true, jumps: 1')
  const r = await ask(s, `const out = { low: [], pace: [] }; await put(0, 2, 0); set(0, 1); await until(() => !h.grounded); await T(4); set(0, 1, ['jump']); await T(1); out.late = name()
    // Beams: he ducks at full pace; lower he goes only with crouch held, and stays down as long as it is low.
    await put(20, 0, 0); set(0, 1); let slow = 9; for (let i = 0; i < 170; i++) { await T(1); if (i > 25 && h.pos.z < 17) { slow = Math.min(slow, speed()); out.low.push(b.m.s.height / b.full) } } out.slow = slow; out.low = Math.min(...out.low); out.shut = h.pos.z; set(0, 1, ['crouch']); await until(() => h.pos.z > 19); set(0, 1); await T(5); out.knees = [b.m.s.height / b.full, speed(), h.crouching]; await until(() => h.pos.z > 22, 400); out.up = b.m.s.height / b.full
    await put(20, 0, 23); set(0, 1, ['crouch']); await until(() => h.pos.z > 26, 500); out.belly = [b.m.s.height / b.full, speed(), h.grounded]; await until(() => h.pos.z > 28, 500)
    const jump = async () => { let top = 0; set(0, 0, ['jump']); for (let i = 0; i < 40; i++) { await T(1); top = Math.max(top, h.pos.y) } return top }; await put(40, 0, 0.12); out.corner = await jump(); await put(40, 0, 0.6); out.ceiling = await jump()
    out.gap = []; for (const off of [0.62, 1.6]) { await put(60, 4, -1.5); set(0, 1); await until(() => h.pos.z >= 2 - off); set(0, 1, ['jump']); let fast = 0; await until(() => { fast = Math.max(fast, speed()); return b.off === 0 && h.pos.z > 3 || h.pos.y < 3.6 }); out.gap.push([h.pos.y >= 3.99, fast]); set(0, 0); await T(1) }
    // Just before a wall a press waits for it, although a jump is left; held all along a long fall it opens the cloth, on a short one it does not.
    h.jumps = 2; await put(80, 0, 2.6); set(0, 1, ['jump']); await until(() => h.pos.z > 4.6); set(0, 1); await T(1); set(0, 1, ['jump']); await T(8); out.wall = [name(), h.vel.z < 0]; h.jumps = 1; await put(100, 12, 1); set(0, 1, ['jump']); await until(() => name() === 'glide' || h.grounded && h.pos.y < 1); out.sail = [name(), h.pos.y]; await put(0, 0, 10); set(0, 1, ['jump']); const seen = []; await until(() => { seen.push(name()); return h.grounded && seen.length > 5 }); out.hop = seen.includes('glide')
    // Whoever falls deep and is put back stands there: he does not land from that depth.
    await put(0, 40, -20); await until(() => h.pos.y < 8); g.checkpoint([0, 0, -30], 0); out.deep = h.vel.y; g.respawn(h); out.back = []; for (let i = 0; i < 40; i++) { await T(1); if (name() !== out.back.at(-1)) out.back.push(name()) } return out`)
  assert.equal(r.late, 'jump'); assert.ok(r.slow > 5.49, `ducking costs speed: ${r.slow}`); near(r.low, 0.64, 0.03, 'how low he ducks'); assert.ok(r.shut < 19.1, `without crouch he stands before the low one: ${r.shut}`); near(r.knees[0], 0.45, 0.01, 'on hands and knees'); near(r.knees[1], 1.1, 0.02, 'their pace'); assert.ok(r.knees[2]); assert.equal(r.up, 1); near(r.belly[0], 0.25, 0.01, 'on his belly'); near(r.belly[1], 0.9, 0.02, 'its pace'); assert.ok(r.belly[2])
  assert.ok(r.corner > 1.1 && r.ceiling < 0.8, `round the corner ${r.corner.toFixed(2)}, against the ceiling ${r.ceiling.toFixed(2)}`); assert.ok(r.gap[0][0] && r.gap[0][1] <= 5.5 * 1.121, `over the gap at ${r.gap[0][1]}`); assert.ok(!r.gap[1][0] && r.gap[1][1] === 5.5, 'one that is far too wide gets no help')
  assert.deepEqual(r.wall, ['wall_kick', true]); assert.ok(r.sail[0] === 'glide' && r.sail[1] < 12, `sails from ${r.sail}`); assert.equal(r.hop, false); assert.ok(r.deep < -15 && !r.back.some((x) => x.startsWith('land')), `put back from ${r.deep} m/s: ${r.back}`); await clean(s)
})

test('the cue tells the truth: what he does, where a flight ends, what his hands are on, how steep and how low it is', async () => {
  const s = await lawn(`box(0, 0, 12, 6, 3, 4); g.ramp({ pos: [40, 1.5, 6], size: [4, 3, 8] }); box(60, h.height * 0.8, 6, 4, 1, 3)`, `skills: { all: true, glide: false }, jumps: 2, hp: 100`)
  const r = await ask(s, `const out = {}, V = h.pos.constructor, q = () => h.cues.now, log = [], shown = []; let guesses = [], vy = 0, was = ''; const T1 = async (n) => { for (let i = 0; i < n; i++) { await T(1); const c = q(); if (c.tick !== g.clock.tick || c.pos.x !== h.pos.x || c.vel.y !== h.vel.y || c.yaw !== h.yaw) return out.wrong = 'at ' + g.time
      // A guess holds until something changes his flight: another move, or a button that is let go.
      const m = c.body.name; if (m !== was || h.vel.y < vy - 1) { if (h.grounded && guesses.length) shown.push([was, guesses.length, Math.max(...guesses.map((x) => Math.abs(x - g.clock.tick)))]); guesses = []; if (m !== was) log.push(was = m) } vy = h.vel.y; if (c.landing) guesses.push(c.tick + c.landing.t * 60) } }
    await put(0, 0, -20); set(0, 1); await T1(120); const feet = q().steps; await T1(120); out.steps = q().steps - feet; out.asked = q().asked; set(0, 1, ['jump']); await T1(70); set(0, 0); await T1(30); set(0, 0, ['jump']); await T1(20); set(0, 0); await T1(2); set(0, 0, ['jump']); await T1(80); set(0, 0); await T1(20); set(0, 0, ['crouch']); await T1(20); out.small = q().tall; set(0, 0); await T1(20); out.tall = q().tall
    await put(0, 0, 8.4); set(0, 1, ['jump']); for (let i = 0; i < 60 && h.doing !== 'hang'; i++) await T1(1); set(0, 0); await T1(20); const L = q().holds.handL?.grip, R = q().holds.handR?.grip; out.hang = [q().on, L === R, L && new V(L.at.x, L.at.y, L.at.z).applyQuaternion(L.host.quat).add(L.host.pos).toArray(), h.holds('left') === L?.host, q().landing]; const from = q().holds.handL.from; set(0, 0, ['jump']); await T1(3); out.goes = [q().body.name, q().holds.handL?.from === from]; set(0, 0); await T1(60)
    await put(40, 0, 0); set(0, 1); await T1(90); out.up = [q().floor.grade, q().going, h.pos.y]; await put(60, 0, 0); set(0, 1); let low = 1; for (let i = 0; i < 80; i++) { await T1(1); low = Math.min(low, q().tall) } out.low = low; set(0, 0); await T1(30); const n = q().jolts.reduce((a, j) => Math.max(a, j.n), 0); h.hurt(30, { from: [h.pos.x + 1, h.pos.z], push: 6 }); const hit = q().jolts.find((j) => j.n > n); out.hit = [hit?.kind, hit?.power]; h.die(); await T1(3); out.dead = [q().body.name, q().on]; out.log = log; out.shown = shown; return out`)
  assert.equal(r.wrong, undefined); assert.ok(Math.abs(r.steps - 5.8) < 1.1, `${r.steps} feet in two seconds of running`); near(r.asked, 5.5, 1e-9, 'asked'); assert.ok(r.small < 0.53 && r.tall === 1, `${r.small} ${r.tall}`); assert.deepEqual(r.shown.map((x) => x[0]).slice(0, 2), ['jump', 'air_jump'], `${r.log}`); for (const [move, n, off] of r.shown) assert.ok(n > 3 && off <= 2, `${move}: ${n} guesses, up to ${off.toFixed(1)} steps off`)
  assert.deepEqual([r.hang[0], r.hang[1], r.hang[3], r.hang[4]], ['hold', true, true, null]); near(r.hang[2][1], 3, 0.03, 'the edge'); near(r.hang[2][2], 10, 0.03, 'its wall'); assert.deepEqual(r.goes, ['pull_up', true], 'the hands stay where they are'); near(r.up[0], 0.375, 0.03, 'uphill'); assert.ok(r.up[1] && r.up[2] > 1); near(r.low, 0.78, 0.02, 'ducks')
  assert.equal(r.hit[0], 'hit'); near(r.hit[1], 0.3, 1e-9, 'a blow'); assert.deepEqual(r.dead, ['dead', 'down']); for (const move of ['jump', 'air_jump', 'crouch', 'hang', 'pull_up']) assert.ok(r.log.includes(move), `${move} is not in ${r.log}`); await clean(s)
})
test('by name: hero.do, why, did, motion, on(\'move\'), a move of one\'s own, and footprints', async () => {
  const s = await lawn(`h.skills.learn('cartwheel', { say: '[interact] while you run.', like: 'run', starts: { use: 'ground' }, when: (x: any) => x.speed < 2 ? 'too slow' : undefined, beats: { over: 0.3, up: 0.2 }, open: 'up', step: (x: any) => x.go(1), look: { clip: 'roll' } }); h.on('move', (now: string, before: string) => g.state.log.push(now + ' after ' + before)); h.on('step', (on: string, who: any, p: any) => g.state.prints.push({ on, own: who === h, ...p })); g.state.log = []; g.state.prints = []`, `skills: ['wall'], jumps: 1`)
  const r = await ask(s, `const out = {}, L = g.state.log; await T(20); out.why = ['jump', 'roll', 'wall_slide', 'air_jump', 'dive', 'wall_run', 'go', 'cartwheel', 'jmp'].map((m) => h.why(m)); set(0, 1); await T(40); out.prints = g.state.prints.slice(-4); L.length = 0
    let ok = null; h.do('cartwheel').then((x) => ok = x); await T(2); out.motion = [h.motion.name, h.motion.beat, h.why('cartwheel')]; await T(25); await new Promise((f) => setTimeout(f)); out.done = [ok, h.did('cartwheel', 0.5), h.did('cartwheel', 0.05), h.did('jump', 99)]; out.log = [...L]
    let cut = null; h.do('roll').then((x) => cut = x); await T(3); set(0, 1, ['jump']); await T(20); await new Promise((f) => setTimeout(f)); out.cut = [cut, h.did('roll', 0.5)]; await until(() => h.grounded); set(0, 0); await T(30); set(0, 0, [], ['interact']); await T(2); out.press = [h.motion.name, h.why('cartwheel')]; set(0, 1); await T(40); set(0, 1, [], ['interact']); await T(1); out.pressed = h.motion.name; await T(60)
    let no = null; h.do('wall_kick').then((x) => no = x); await T(2); await new Promise((f) => setTimeout(f)); out.no = no; try { h.do('jmp') } catch (e) { out.wrong = e.message } return out`)
  assert.equal(r.why[0], ''); assert.equal(r.why[1], ''); assert.match(r.why[2], /in the air.*on the ground/); assert.match(r.why[3], /in the air.*on the ground/); assert.match(r.why[4], /switched off: skills: \['dive'\]/); assert.match(r.why[5], /planned/); assert.equal(r.why[6], 'he is doing it'); assert.equal(r.why[7], 'too slow'); assert.match(r.why[8], /no such move.*jump/)
  assert.deepEqual(r.motion, ['cartwheel', 'over', 'he is doing it']); assert.deepEqual(r.done, [true, true, false, false]); assert.deepEqual(r.log, ['cartwheel after go', 'go after cartwheel']); assert.deepEqual(r.cut, [false, true]); assert.deepEqual(r.press, ['go', 'too slow']); assert.equal(r.pressed, 'cartwheel'); assert.equal(r.no, false); assert.match(r.wrong, /no such move.*jump/)
  assert.ok(r.prints.every((p, i) => p.on === 'stone' && p.own && Math.abs(p.yaw) < 0.01 && (!i || p.foot === 1 - r.prints[i - 1].foot && p.z - r.prints[i - 1].z > 1.2 && p.z - r.prints[i - 1].z < 2.4) && Math.sign(p.x) === (p.foot ? -1 : 1)), `footprints: ${JSON.stringify(r.prints)}`); await clean(s)
})

test('crisp: random players go step for step as by the rules of before, while those are still there', async () => {
  const run = async (motion, seed) => { const s = await lawn(YARD, `handling: 'crisp', jumps: 2`, { tool: { motion } }), r = await s.eval(`async (g, arg) => { ${RANDOM}
    const h = g.state.h, P = player(arg, ['jump', 'crouch', 'roll', 'dash', 'sprint'], 0 /* the curve between is new for everybody */), rows = [], T = (n) => window.__geco.tick(n); g._emit = ((say) => function (event, e, a) { if (e === h && event !== 'step') rows.push(event + ' ' + (a?.id ?? a)); return say.call(this, event, e, a) })(g._emit)
    for (let i = 0; i < 1200; i++) { const k = P.next(i); if (k) g.player.input.set(k); await T(1); rows.push([...h.pos.toArray(), ...h.vel.toArray(), h.yaw, h.mover.lift, h.doing, h.crouching, h.sprinting].join()) } return rows }`, seed); await clean(s); return r }
  for (const seed of [11, 12, 13]) { const [was, is] = [await run('', seed), await run('rules', seed)], at = is.findIndex((x, i) => x !== was[i]); assert.equal(at, -1, `player ${seed} parts at ${at}: ${was[at]} was, ${is[at]} is`) }
})
test('same bits: a random player for a minute, at no picture, 30, 60 and 144 a second, coarse and fine, is at the same place on every step', async () => {
  const run = async (fps, quality) => { const s = await lawn(YARD, 'skills: true, jumps: 2', { tool: { quality } }), r = await ask(s, `${RANDOM}
    const P = player(5, ['jump', 'crouch', 'roll', 'dash', 'sprint']), F = new Float64Array(1), U = new Uint32Array(F.buffer), rows = []; let a = 0x51f15e, acc = 0; const add = (x) => { F[0] = x; a = Math.imul(a ^ U[0], 0x9E3779B1); a = Math.imul((a ^ a >>> 15) ^ U[1], 0x85EBCA6B) }
    for (let i = 0; i < 3600; i++) { const k = P.next(i); if (k) g.player.input.set(k); await T(1); for (const v of [h.pos, h.vel]) { add(v.x); add(v.y); add(v.z) } add(h.yaw); add(b.phase); add(g.rng.a); for (const c of name()) add(c.charCodeAt(0)); if (i % 60 === 59) rows.push(a >>> 0); if (arg) { acc += arg / 60; while (acc >= 1) { acc--; g._frame(1 / arg, acc * 60 / arg) } } if (Math.hypot(h.pos.x, h.pos.z) > 40) { h.pos.set(0, 0.1, 0); h.vel.set(0, 0, 0); h._snap() } } return rows`, fps); await clean(s); return r }
  const want = await run(0, 'low'); assert.equal(new Set(want).size, 60); for (const [fps, quality] of [[30, 'low'], [60, 'high'], [144, 'low']]) { const r = await run(fps, quality), at = r.findIndex((x, i) => x !== want[i]); assert.equal(at, -1, `at ${fps} pictures, ${quality}, he goes another way from second ${at}`) }
})
