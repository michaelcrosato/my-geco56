// The moves of the air (engine/char/motion/sets/tricks.ts, dive.ts, air.ts) and their stations in the Playground: speed that a good chain
// keeps and nobody can pump up, turns that end on his feet wherever the ground is, no trick that nobody asked for, and pictures without a
// leap on four bodies. Everything runs in this process, without a browser (tools/bare.mjs). To see a move: node tools/strip.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film, parse, yard } from '../tools/strip.mjs'

const RUN = 5.5, SPRINT = 8.25, STEP = 1 / 60, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), share = (l, k) => [...l].sort((a, b) => a - b)[Math.floor(l.length * k)]
/** A wide floor and somebody on it who knows everything, with a camera behind him. */
const lawn = async (code = '', { who = 'adventurer_f', hero = 'skills: true' } = {}) => { const s = await bare(`g.plane({ size: [2000, 0, 2000], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block']`, tool: { quality: 'high' } }); return Object.assign(s, { h: s.g.state.hero }) }
const clean = async (s) => { assert.deepEqual(s.errors(true), []); await s.close() }
const put = async (s, x = 0, y = 0, z = 0, yaw = 0) => { const h = s.g.player.entity; s.g.player.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [] }); h.vel.set(0, 0, 0); h.pos.set(x, y, z); h.yaw = yaw; h._snap(); await s.api.tick(40) }
/** Plays keys without a picture and writes down every step. */
async function run(s, text, each) {
  const { g, api } = s, h = g.player.entity, i = g.player.input, out = [], held = new Set(); let push = 0, way = 0, sprint = false
  for (const p of parse(text)) {
    if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = p.way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
    let left = Math.round(p.seconds * 60), first = true; const done = () => p.until && (p.until === 'land' ? h.grounded : h.motion.name === p.until)
    while (left > 0 && !(p.until && !first && done())) { i.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: first ? p.press : [] }); first = false; left--; await api.tick(1); const r = { t: g.time, x: h.pos.x, y: h.pos.y, z: h.pos.z, v: Math.hypot(h.vel.x, h.vel.z), move: h.motion.name, beat: h.motion.beat, on: h.grounded }; out.push(r); each?.(r); if (p.until && done()) left = 0 }
  } return out
}
/** The moves one after the other, without the steps between them on which he only stands or runs. */
const moves = (rows) => rows.map((r) => r.move).filter((m, i, l) => m !== 'go' && m !== l[i - 1])
const mean = (rows) => Math.hypot(rows.at(-1).x - rows[0].x, rows.at(-1).z - rows[0].z) / (rows.at(-1).t - rows[0].t), times = (t, n) => Array(n).fill(t).join(', ')

test('bank: a good chain is no slower than a sprint and none is faster than 1.15 of it, whatever one presses', async () => {
  const s = await lawn(), say = []; const go = async (what, keys, low, high = 1.15) => { await put(s); await run(s, 'sprint 1.2'); const r = await run(s, `sprint 0.02, ${keys}`), k = mean(r) / SPRINT, top = most(r.map((x) => x.v)) / SPRINT; say.push(`${what} ${k.toFixed(3)}`); assert.ok(k >= low && k <= high + 0.005 && top <= 1.151, `${what}: ${k.toFixed(3)} sprints, at most ${top.toFixed(3)}: ${moves(r).join(' ')}`); return r }
  // The chain of the plan, with nothing but the stick after the dive, three times over.
  const r = await go('jump, dive, belly, roll', times('jump 0.3, roll 0.1, until land, sprint 0.62', 3), 1); assert.deepEqual(moves(r).slice(0, 4), ['jump', 'dive', 'belly', 'roll_on'])
  // Come to rest on his belly he gets up by himself; a jump or a push of the stick is quicker.
  const lies = 'sprint 0.8, jump 0.3, roll 0.1, until land, '; await put(s); assert.deepEqual(moves(await run(s, `${lies}stop 1.6`)), ['jump', 'dive', 'belly', 'belly_up']); await put(s); assert.deepEqual(moves(await run(s, `${lies}stop 0.3, jump 0.1, until land`)), ['jump', 'dive', 'belly', 'roll_out']); await put(s); assert.deepEqual(moves(await run(s, `${lies}stop 0.65, run 0.5`)), ['jump', 'dive', 'belly', 'belly_up', 'roll_on'])
  await go('and out of it with a jump', times('jump 0.3, roll 0.1, until land, sprint 0.05, jump 0.1, until land, sprint 0.1', 3), 1); await go('dives from the ground', times('roll 0.1, until land, sprint 0.62', 4), 1); await go('three jumps', times('jump 0.3, until land', 6), 0.99); await go('long jumps', times('crouch 0.05, jump 0.3, until land, sprint 0.08', 5), 1.05); await go('long jumps and dives', times('crouch 0.05, jump 0.3, wait 0.05, roll 0.1, until land, sprint 0.05, jump 0.1, until land, sprint 0.05', 3), 1)
  await go('slides, as fast as one can press', times('crouch 0.05, sprint 0.2', 10), 0.9); await go('a slide and a leap at once', times('crouch 0.03, jump 0.3, until land', 6), 1.05); await go('rolls', times('roll 0.1, sprint 0.2', 8), 0.95); await go('hops', times('jump 0.05, until land', 8), 0.99); console.log(say.join(' · ')); await clean(s)
})

test('one leads to the other: a chain of three from every leap, only at once and only at a run; and each with its height and reach', async () => {
  const s = await lawn(), does = async (keys) => { await put(s); return run(s, keys) }, list = async (keys) => moves(await does(keys)).join(' ')
  assert.equal(await list('run 0.4, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land'), 'jump double triple jump'); assert.equal(await list('run 0.4, jump 0.3, until land, run 0.25, jump 0.3, until land'), 'jump jump', 'too late'); assert.equal(await list(times('jump 0.3, until land', 4)), 'jump double jump double', 'on the spot he turns no somersault')
  assert.equal(await list('run 0.4, jump 0.3, wait 0.2, jump 0.3, until land'), 'jump double', 'pressed .15 s before he lands'); assert.equal(await list('run 0.4, jump 0.05, until land, jump 0.05, until land, jump 0.05, until land'), 'jump double triple', 'short presses')
  assert.equal(await list('sprint 0.6, crouch 0.05, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land'), 'slide long double triple'); assert.equal(await list('crouch 0.3, crouch+jump 0.3, until land, run 0.05, jump 0.3, until land'), 'crouch backflip double'); assert.equal(await list('run 0.6, back+run 0.1, jump 0.3, until land, jump 0.3, until land'), 'skid sideflip double'); assert.equal(await list('jump 0.3, crouch 0.1, until land, jump 0.3, until land, jump 0.3, until land'), 'jump pound land_hard pound_jump double')
  // Metres up, seconds, metres along at a run; a sprint for those that begin with one.
  const want = { jump: [1.44, 0.63, 3.4, 'run 0.6, jump 0.3, until land'], double: [1.96, 0.75, 4, 'run 0.6, jump 0.3, until land, jump 0.3, until land'], triple: [2.8, 1, 5.4, 'run 0.6, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land'], long: [1.26, 0.7, 6.5, 'sprint 0.6, crouch 0.05, jump 0.3, until land'], backflip: [2.57, 0.97, 1, 'crouch 0.3, crouch+jump 0.3, until land'], sideflip: [2.42, 0.93, 5, 'run 0.6, back+run 0.1, jump 0.3, until land'], pound_jump: [2.03, 0.75, 0, 'jump 0.3, crouch 0.1, until land, jump 0.3, until land'], roll_out: [0.6, 0.48, 4.4, 'sprint 0.6, jump 0.3, roll 0.1, until land, jump 0.1, until land'], dive: [0.47, 0.45, 4.1, 'sprint 0.6, roll 0.1, until land'], spin_jump: [1.85, 0.95, 5.1, 'run 0.3, left+run 0.12, back+run 0.12, right+run 0.12, ahead+run 0.25, jump 0.3, until land'] }
  for (const [name, [up, sec, far, keys]] of Object.entries(want)) { const r = (await does(keys)).filter((x) => x.move === name), a = r[0], b = r.at(-1), is = [most(r.map((x) => x.y)), r.length / 60, Math.hypot(b.x - a.x, b.z - a.z)]; assert.ok(Math.abs(is[0] - up) < 0.06 && Math.abs(is[1] - sec) < 0.05 && Math.abs(is[2] - far) < 0.25, `${name}: ${is.map((x) => x.toFixed(2))} instead of ${up}, ${sec}, ${far}`) }
  await clean(s)
})

/** How far his trunk is off upright, in degrees, in every picture: 0 on his feet, 180 on his head. */
const lean = (f) => { const [a, b] = [f.joints[0], f.joints[2]], u = b.map((x, i) => x - a[i]); return Math.acos(Math.max(-1, Math.min(1, u[1] / Math.hypot(...u)))) * 57.3 }
test('turns end on his feet: level, on something higher, far below and on a slope; on the way he was upside down', async () => {
  // A roof with a slope at each end, 4 m high, steps of 1.2 m, and one of .34 m for a roll that goes no higher than .6.
  const s = await lawn(`g.box({ pos: [100, 2, 0], size: [16, 4, 40], body: 'static' }); g.ramp({ pos: [100, 2, 28], size: [16, 4, 16], rot: Math.PI }); g.ramp({ pos: [100, 2, -28], size: [16, 4, 16] }); g.box({ pos: [200, 0.6, 20], size: [16, 1.2, 40], body: 'static' }); g.box({ pos: [300, 2, 0], size: [16, 4, 10], body: 'static' }); g.box({ pos: [400, 0.6, -10], size: [8, 1.2, 16], body: 'static' }); g.box({ pos: [500, 0.17, 20], size: [16, 0.34, 40], body: 'static' })`), bad = [], say = []
  const three = 'run 0.3, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.2', back = 'crouch 0.3, crouch+jump 0.3, until land, stop 0.2', side = 'run 0.5, back+run 0.1, jump 0.3, until land, run 0.2', out = 'sprint 0.6, jump 0.3, roll 0.1, until land, sprint 0.05, jump 0.1, until land, sprint 0.2'
  for (const [name, keys, ...at] of [['triple', three, [0, 0, 0], [100, 4, 9.6], [100, 0, -44], [200, 0, -11.6]], ['backflip', back, [0, 0, 0], [92.6, 4, 0, Math.PI / 2], [100, 2, 28, Math.PI], [100, 2, 28]], ['sideflip', side, [0, 0, 0], [300, 4, -4.6], [100, 3.5, 22], [400, 0, -1.2]], ['roll_out', out, [0, 0, 0], [100, 4, 5.4], [100, 0, -46], [500, 0, -14.6]]]) for (const [n, [x, y, z, yaw = 0]] of at.entries()) {
    const where = ['level', 'off a roof', 'on a slope', 'onto a block'][n]; await put(s, x, y, z, yaw); const { frames } = await film(s, `turn ${(yaw * 57.29578).toFixed(1)}, ${keys}`), own = frames.filter((f) => f.move === name); if (own.length < 12) { bad.push(`${name}, ${where}: he did ${[...new Set(frames.map((f) => f.move))]}`); continue }
    // Whoever comes down hard goes on into a roll or down on one hand.
    const k = frames.lastIndexOf(own.at(-1)), air = own.filter((f) => f.on === 'air'), high = most(air.map(lean)), end = lean(air.at(-1)), next = frames[k + 3]?.move, after = next === 'go' ? most(frames.slice(k + 1, k + 7).map(lean)) : 0; say.push(`${name} ${where} ${end.toFixed(0)}, then ${next}`)
    if (!(high > 150) || !(end < 15) || !(after < 45)) bad.push(`${name}, ${where}: at most ${high.toFixed(0)} degrees off upright, ${end.toFixed(0)} as he lands, ${after.toFixed(0)} after that`)
  } console.log(say.join(' · ')); assert.deepEqual(bad, []); await clean(s)
})

test('a whirl is a turn of the thumb: quickly round, either way, also in the air; not a slow circle, not a stick thrown to and fro, not a camera that swings', async () => {
  const s = await lawn(), { g, h, api } = s, i = g.player.input, seen = async (steps, f) => { const out = new Set(); for (let k = 0; k < steps; k++) { f(k); await api.tick(1); out.add(h.motion.name) } i.set({ move: [0, 0] }); return out }, circle = (seconds, way = 1, push = 1) => (k) => { const a = way * k / 60 / seconds * Math.PI * 2; i.set({ move: [Math.sin(a) * push, Math.cos(a) * push] }) }
  await put(s); assert.ok((await seen(40, circle(0.5))).has('whirl'), 'to the right'); const right = h.cues.now.body.side; await put(s); assert.ok((await seen(40, circle(0.5, -1))).has('whirl'), 'to the left'); assert.notEqual(h.cues.now.body.side, right, 'he turns as the thumb does')
  await put(s); assert.ok(!(await seen(150, circle(1.1))).has('whirl'), 'who runs in a circle'); await put(s); assert.ok(!(await seen(60, circle(0.5, 1, 0.5))).has('whirl'), 'who only leans the stick'); await put(s); assert.ok(!(await seen(90, (k) => i.set({ move: [0, k % 16 < 8 ? 1 : -1] }))).has('whirl'), 'to and fro')
  await put(s); const cam = g.player.camera; assert.ok(!(await seen(90, () => { cam.yaw += Math.PI * 2 / 24; i.set({ move: [0, 1] }) })).has('whirl'), 'the camera swings, the thumb rests'); cam.yaw = 0
  // In the air it holds him up once.
  await put(s); let n = 0, was = ''; i.set({ move: [0, 1], hold: ['jump'], press: ['jump'] }); await api.tick(6); for (let k = 0; k < 90 && !h.grounded; k++) { circle(0.4)(k); await api.tick(1); if (h.motion.name === 'whirl' && was !== 'whirl') n++; was = h.motion.name } assert.equal(n, 1); await clean(s)
})

test('nothing starts unasked: ten minutes of random presses, and before each trick stands the press that means it', async () => {
  const s = await lawn(`for (let k = 0; k < 40; k++) g.box({ pos: [(k % 8 - 4) * 9 + 4, 0.7 + (k % 3) * 0.6, Math.floor(k / 8) * 9 - 16], size: [3, 1.4 + (k % 3) * 1.2, 3], body: 'static' })`), { g, h, api } = s, i = g.player.input, wants = { double: 'jump', triple: 'jump', backflip: 'jump', sideflip: 'jump', spin_jump: 'jump', long: 'jump', roll_out: 'jump', pound_jump: 'jump', dive: 'roll', pound: 'crouch' }, count = {}, bad = []
  for (const seed of [1, 2, 3, 4]) {
    let a = seed * 7919 + 13, stick = { x: 0, z: 0 }, turned = 0, before = 0; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, hold = new Set(), last = {}; let next = 0; await put(s, 0, 0, -26); let was = 'go'
    for (let k = 0; k < 9000; k++) {
      const press = []; if (k >= next) { if (rnd() < 0.6) { const w = Math.round(rnd() * 8) * Math.PI / 4, p = rnd() < 0.2 ? 0.5 : 1; stick = rnd() < 0.12 ? { x: 0, z: 0 } : { x: Math.sin(w) * p, z: Math.cos(w) * p } } for (const b of ['jump', 'roll', 'crouch', 'sprint']) if (hold.has(b)) { if (rnd() < 0.5) hold.delete(b) } else if (rnd() < (b === 'jump' ? 0.4 : 0.15)) { hold.add(b); press.push(b); last[b] = k } next = k + 2 + Math.floor(rnd() * rnd() * 50) }
      const now = Math.atan2(stick.x, stick.z), far = Math.hypot(stick.x, stick.z); if (far > 0.7) { if (Math.abs(wrap(now - before)) > 0.01) turned = k; before = now }
      i.set({ dir: stick, hold: [...hold], press }); await api.tick(1); const m = h.motion.name; if (m !== was) { count[m] = (count[m] ?? 0) + 1; const need = wants[m]; if (need && !(k - (last[need] ?? -999) < 24)) bad.push(`${m} ${k - (last[need] ?? -999)} steps after ${need}`); if (m === 'whirl' && was !== 'whirl' && k - turned > 33) bad.push('a whirl without a turn') } was = m
      if (Math.hypot(h.pos.x, h.pos.z) > 60) { await put(s, 0, 0, -26); for (const b of hold) last[b] = k + 1 /* held on afterwards it is pressed anew */ }
    }
  } console.log(Object.entries(count).filter(([m]) => m in wants).map(([m, n]) => `${m} ${n}`).join(', ')); assert.deepEqual(bad, []); for (const m of ['double', 'dive', 'pound', 'roll_out']) assert.ok(count[m] > 2, `${m} was never tried`); await clean(s)
})

test('walls, corners, low roofs and a raft: whatever he does there at three speeds, he comes to his feet, never in a wall, and is not left behind', async () => {
  const s = await lawn(`g.box({ pos: [0, 3, 8], size: [30, 6, 1], body: 'static' }); g.box({ pos: [2, 3, 4], size: [1, 6, 8], body: 'static' }); g.box({ pos: [60, 2.2, 0], size: [8, 0.4, 60], body: 'static' })
    const raft = g.box({ pos: [-60, 0.5, 0], size: [9, 1, 9], body: 'kinematic' }); raft.update = () => { raft.pos.x = -60 + 6 * Math.sin(g.time * 0.7); raft.pos.z = 4 * Math.sin(g.time * 0.45) }; g.state.raft = raft`), { g, h } = s, bad = []
  const tries = { triple: 'jump 0.3, until land, jump 0.3, until land, jump 0.3, until land', dive: 'jump 0.2, roll 0.1, until land', 'dive from the ground': 'roll 0.1, until land', long: 'crouch 0.05, jump 0.3, until land', sideflip: 'back+run 0.1, jump 0.3, until land', backflip: 'stop 0.4, crouch 0.2, crouch+jump 0.3, until land', pound: 'jump 0.3, crouch 0.1, until land, jump 0.3, until land', whirl: 'left+run 0.1, back+run 0.1, right+run 0.1, ahead+run 0.2, jump 0.3, until land' }
  for (const speed of ['walk', 'run', 'sprint']) for (const [what, keys] of Object.entries(tries)) for (const [where, x, y, z, aim] of [['at a wall', -6, 0, 4, 0], ['into a corner', 0, 0, 5, 20], ['along a wall', -6, 0, 6, 70], ['under a roof', 60, 0, -10, 0], ['on a raft', 0, 1, 0, 0]]) {
    const raft = where === 'on a raft', at = g.state.raft.pos; await put(s, raft ? at.x : x, y, raft ? at.z - 2 : z); const r = await run(s, `turn ${aim}, ${speed} 0.35, ${keys}, stop 2.4`, (q) => { if (!(q.y > -0.05) || !Number.isFinite(q.x + q.z)) bad.push(`${what}, ${speed} ${where}: he is at ${q.y}`); if (!raft && where !== 'under a roof' && (q.z > 7.5 - 0.2 && q.x > -15 && q.x < 15 || q.x > 1.3 && q.x < 2.7 && q.z > 0.2 && q.y < 6)) bad.push(`${what}, ${speed} ${where}: in the wall`) })
    if (!h.grounded || h.motion.name !== 'go' || r.at(-1).v > 0.1) bad.push(`${what}, ${speed} ${where}: he ends with ${h.motion.name}, ${r.at(-1).v.toFixed(1)} m/s`)
    // On the raft he leaps as on land: the way he makes on it is the same, wherever it goes meanwhile.
    if (raft && speed === 'walk' && /pound|backflip/.test(what) && h.mover.ground !== g.state.raft) bad.push(`${what}, ${speed} ${where}: it went off without him`)
  } assert.deepEqual([...new Set(bad)], []); await clean(s)
})

test('by name: code has every trick at once, from a stand and at a sprint, and a promise that tells whether it came', async () => {
  const s = await lawn(), { g, h, api } = s, bad = []; for (const name of ['double', 'triple', 'backflip', 'sideflip', 'whirl', 'spin_jump', 'long', 'dive', 'roll_out', 'pound_jump', 'pound']) for (const fast of [false, true]) {
    await put(s); if (fast) { g.player.input.set({ dir: { x: 0, z: 1 }, hold: ['sprint'] }); await api.tick(45) } let came, seen = false; void h.do(name).then((x) => { came = x }); for (let k = 0; k < 90; k++) { await api.tick(1); seen ||= h.motion.name === name; if (k === 10) g.player.input.free() }
    if (came !== seen || came !== (name !== 'pound' /* that begins in the air */)) bad.push(`${name}${fast ? ' at a sprint' : ''}: ${came}, seen: ${seen}`)
  } assert.deepEqual(bad, []); await clean(s)
})

test('from head to head: springy, hard or soft ones, four in a row without a step between them, each sound higher than the last; and it hurts them', async () => {
  const s = await lawn(`for (let k = 0; k < 4; k++) { const e: any = g.box({ pos: [0, 0.5, 4.6 + k * 3.62], size: [0.8, 1, 0.8], hp: 1000, body: k % 2 ? 'none' : 'static' }); e.height = 1; e.radius = 0.4 }`), { g } = s, trod = [], tones = [], sfx = g.sfx; g.sfx = (n, o) => { if (n === 'bounce') tones.push(o.pitch); return sfx.call(g, n, o) }; s.h.on('stomp', (o) => trod.push(o))
  await run(s, 'run 0.4, jump 2.9, until land'); assert.equal(trod.length, 4); assert.ok(tones.every((x, i) => !i || x > tones[i - 1]), `${tones}`); assert.ok(trod.every((o) => o.hp === 980)); await put(s); await run(s, 'run 0.4, jump 0.35, until stomp'); assert.ok(tones.at(-1) < tones[1], 'on the ground it starts anew'); g.sfx = sfx; await clean(s)
})

test('what an animator would see, on a woman, a knight, a toy and a goblin: hands and feet do not leap, held feet stay, soles stay over the ground, and nobody has his head in it', async () => {
  const S = { 'three jumps': 'run 0.5, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.4', 'dive and roll': 'sprint 0.6, jump 0.3, roll 0.1, until land, sprint 0.8', 'dive and out': 'sprint 0.6, roll 0.1, until land, sprint 0.05, jump 0.1, until land, sprint 0.4', long: 'sprint 0.6, crouch 0.05, jump 0.3, until land, sprint 0.4', 'side flip': 'run 0.6, back+run 0.1, jump 0.3, until land, run 0.4', 'back flip': 'crouch 0.4, crouch+jump 0.3, until land, stop 1', pound: 'jump 0.3, crouch 0.1, until land, jump 0.3, until land, stop 0.4' }, bad = [], say = {}
  for (const who of ['adventurer_f', 'knight_m', 'toy_knight', 'goblin']) {
    const s = await lawn('', { who }), k = s.h.height / 1.78; if (who === 'adventurer_f') s.h.wear('cape', false)
    for (const [what, keys] of Object.entries(S)) {
      await put(s); const { frames } = await film(s, keys), fast = []; let slip = 0, under = 0, low = 9; for (let i = 12; i < frames.length; i++) { const [B, C] = [frames[i - 1], frames[i]]; for (const j of [3, 4, 11, 12]) fast.push(Math.hypot(...[0, 1, 2].map((q) => C.joints[j][q] - C.joints[0][q] - B.joints[j][q] + B.joints[0][q])) * 60 / Math.max(1, k)); slip = Math.max(slip, C.slip); under = Math.max(under, C.under); low = Math.min(low, C.joints[2][1]) }
      const all = share(fast, 0.95), top = most(fast); (say[who] ??= []).push(`${what} ${all.toFixed(0)}/${top.toFixed(0)}`); if (all > 20 || top > 32 || slip > 0.025 || under > 0.012 || low < 0.02) bad.push(`${who}, ${what}: ${all.toFixed(1)} m/s, at most ${top.toFixed(1)}; a held foot slips ${(slip * 100).toFixed(1)} cm, soles ${(under * 100).toFixed(1)} cm under the ground, the neck ${(low * 100).toFixed(0)} cm over it`)
    } await clean(s)
  } console.log(Object.entries(say).map(([w, l]) => `${w}: ${l.join(', ')}`).join('\n')); assert.deepEqual(bad, [])
})

test('the stations of the air: each does what it shows, its notes ring to the last, and the wrong move brings nothing', async () => {
  const { s } = await yard('three'), { g, api } = s, Y = g.state.yard, h = g.player.entity, heard = { bell: 0, line: 0, paper: 0, stomp: 0, pounded: 0 }, told = []; for (const n of ['bell', 'line', 'paper']) g.on(n, () => { heard[n]++ }); h.on('stomp', () => { heard.stomp++ }); const popup = g.hud.popup; g.hud.popup = function (at, text, o) { told.push(String(text)); return popup.call(this, at, text, o) }
  const show = async (id, then) => { for (const k in heard) heard[k] = 0; told.length = 0; const seen = []; let over = false, top = 0; (then ?? Y.show(id)).then(() => { over = true }); for (let n = 0; n < 900 && !over; n++) { await api.tick(1); const m = h.motion.name; if (m !== 'go' && m !== seen.at(-1)) seen.push(m); top = Math.max(top, h.pos.y) } assert.ok(over, `${id} never ends`); return { ...heard, seen: seen.join(' '), top, end: h.pos.toArray(), told: [...told] } }
  let r = await show('three'); assert.deepEqual([r.seen, r.bell, r.line], ['jump double triple', 1, 1]); r = await show('long'); assert.deepEqual([r.seen, r.line], ['slide long', 1]); assert.match(r.told.join(), /^[67]\.\d m$/); assert.ok(r.end[1] > -0.05 && r.top > 1.1, 'dry')
  r = await show('hoop'); assert.deepEqual([r.seen, r.paper], ['dive belly roll_on', 1]); r = await show('flips'); assert.equal(r.seen, 'crouch backflip fall skid sideflip'); assert.ok(r.bell === 2 && Math.abs(r.end[1] - 2.2) < 0.05, `${JSON.stringify(r)}`); r = await show('spin'); assert.ok(/whirl spin_jump/.test(r.seen) && r.line === 1, `${JSON.stringify(r)}`)
  r = await show('heads'); assert.deepEqual([r.stomp, r.bell], [4, 1]); r = await show('hedges'); assert.equal(r.seen, 'jump double triple')
  // Three blows drive a post in. Then it comes up again, and whoever still stands on it flies.
  r = await show('pound'); const [post, next] = [...g.entities].filter((e) => e.name === 'stake').sort((a, b) => a.pos.x - b.pos.x), deep = [post.pos.y, next.pos.y]; assert.ok(deep[0] < -0.8 && deep[1] < -0.25 && deep[1] > -0.4, `the posts are ${deep} deep`)
  await put(s, post.pos.x, 0.1, post.pos.z); let high = 0; for (let n = 0; n < 240; n++) { await api.tick(1); high = Math.max(high, h.pos.y) } assert.ok(high > 2 && Math.abs(post.pos.y) < 0.02, `he flies ${high} m, the post ends at ${post.pos.y}`)
  // One jump does not reach the bell of the third, a plain jump falls into the ditch, and who only runs through the paper is not counted.
  const at = async (id, text) => { Y.begin(Y.start(id)); const face = Y.stations.find((x) => x.id === id).face ?? 0; for (const k in heard) heard[k] = 0; told.length = 0; let low = 9; await run(s, `turn ${(face * 57.29578).toFixed(1)}, ${text}`, (q) => { low = Math.min(low, q.y) }); return { ...heard, low, told: [...told] } }
  r = await at('three', 'run 1.6, jump 0.3, until land, run 0.3, jump 0.3, until land, stop 0.4'); assert.deepEqual([r.bell, r.line], [0, 0]); r = await at('long', 'run 0.6, jump 0.3, until land, stop 0.3'); assert.ok(r.low < -0.9 && !r.told.length, 'a jump at a run is too short'); r = await at('hoop', 'run 1.8, stop 0.3'); assert.equal(r.paper, 0); await clean(s)
})
