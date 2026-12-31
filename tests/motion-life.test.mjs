// Her own life, and what places do to it (engine/char/motion/habits.ts, bearing.ts, sets/go.ts): a wall that she runs into, an edge under her
// toes, a beam, a wind, a mood. Everything runs in this process, without a browser. To see one:
// node tools/strip.mjs adventurer_f "sprint 1.5, stop 0.6" --hero "skills: true" --code "g.box({ pos: [0, 2, 6.5], size: [30, 4, 1] })" --view side
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film } from '../tools/strip.mjs'
import { thumbs } from '../tools/thumbs.mjs'

/** A lawn with somebody on it whom keys steer, and what stands there. */
const lawn = (code = '', { who = 'adventurer_f', hero = '' } = {}) => bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { ${/\bpos:/.test(hero) ? '' : 'pos: [0, 0], '}skills: true, control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact']`, tool: { quality: 'high' } })
const done = async (s) => { assert.deepEqual(s.errors(), []); await s.close() }
/** How far ahead, along +Z, any part of the head is drawn: hair, hat and helmet as well. */
const face = (h) => {
  const L = h._look, o = L.body.outline(5), p = h.pos.clone(), j = h.pos.clone().fromArray(L.pose.P, 15), q = h.quat.clone().fromArray(L.pose.G, 20); let z = -Infinity; h._ob.updateWorldMatrix(true, true)
  for (let k = 0; k < o.length; k += 3) z = Math.max(z, p.fromArray(o, k).applyQuaternion(q).add(j).applyMatrix4(h.pivot.matrixWorld).z); return z
}

test('a wall: hands first, and no face in it, walking, running and sprinting, straight and at a slant, for every body; at a sprint it pushes him half a step back', async () => {
  const found = [], say = []
  for (const [who, most] of [['adventurer_f', 0], ['knight_m', 0], ['goblin', 0], ['toy_knight', 0.08 /* his helmet is wider than he is, and he comes at 8 m/s */]]) for (const [keys, way] of [['walk 4', 0], ['run 1.9', 0], ['run 1.9', 20], ['sprint 1.6', 0]]) {
    const s = await lawn(`g.box({ pos: [0, 2, 6.5], size: [30, 4, 1] })`, { who }), h = s.g.state.hero; let deep = -Infinity, near = Infinity, back = 0, lies = 0
    const { frames } = await film(s, `turn ${way}, ${keys}, stop 0.4`, { take: () => { deep = Math.max(deep, face(h) - 6); const gap = 6 - h.pos.z; near = Math.min(near, gap); if (h.motion.name === 'rebuff') back = Math.max(back, gap - near); if (h._look.limbs.all.handL.held && h._look.limbs.all.handR.held) lies++; return false } })
    say.push(`${who} ${keys} ${way}: face ${(deep * 100).toFixed(0)} cm in it, back ${back.toFixed(2)} m, hands on it in ${lies} pictures`); const moves = new Set(frames.map((f) => f.move)), sprints = keys.startsWith('sprint'); if (deep > most || lies < (way ? 3 /* aslant he slides along it, held off by his arms: those of a toy are short */ : 10) || moves.has('rebuff') !== sprints || sprints && !(back > 0.12 && back < 0.4)) found.push(say.at(-1)); await done(s)
  }
  console.log(say.join('\n')); assert.deepEqual(found, [])
})

test('walls and corners: whoever runs into one leans there and is still, however sharp the corner and a little off the straight too; he does not turn from the one wall to the other on every step, and gets out along either', async () => {
  const D = Math.PI / 180, bad = []; for (const open of [60, 90, 120, 150, 180]) {
    const wall = (s) => { const x = Math.sin(s * open / 2 * D), z = -Math.cos(open / 2 * D); return `g.box({ pos: [${4 * x - 0.2 * s * z * -1}, 1.5, ${6 + 4 * z + 0.2 * s * x}], size: [0.4, 3, 8.2], rot: ${Math.atan2(x, z)} })` }, s = await lawn(`${wall(1)}; ${wall(-1)}`), h = s.g.state.hero, bone = h.model.getObjectByName('head'), at = h.pos.clone()
    for (const keys of ['run', 'walk', 'sprint']) for (const aside of [0, 4, 12]) {
      h.vel.set(0, 0, 0); h.pos.set(0, 0, 0); h.yaw = 0; h._snap(); await film(s, `${keys} ${keys === 'walk' ? 2.6 : 1.2}, turn ${aside}, ${keys} 0.8`, { take: () => false }); let turns = 0, jump = 0, yaw = h.yaw, was; await film(s, `turn ${aside}, ${keys} 1`, { take: () => { if (Math.abs(h.yaw - yaw) > 0.3) turns++; yaw = h.yaw; const p = bone.getWorldPosition(at).clone(); if (was) jump = Math.max(jump, p.distanceTo(was)); was = p; return false } })
      if (turns > 1 || jump > 0.05) bad.push(`${open} degrees, ${keys}, ${aside} aside: turns ${turns} times, his head goes ${(100 * jump).toFixed(0)} cm in a picture`)
    }
    h.pos.set(0, 0, 0); h._snap(); await film(s, `run 1.6, turn ${open / 2 + 150}, run 0.8`, { take: () => false }); if (Math.hypot(h.pos.x, h.pos.z - 6) < 2.5) bad.push(`${open} degrees: does not get out, ${h.pos.x.toFixed(1)}, ${h.pos.z.toFixed(1)}`); await done(s)
  } assert.deepEqual(bad, [])
})

test('an edge: whoever stops with his toes over it fights for his balance, wherever they are, at every rate of pictures; and nobody does on a lawn', async () => {
  for (const fps of [30, 60, 144]) {
    const s = await lawn(`g.box({ pos: [0, 0.5, 0], size: [6, 1, 6] })`, { hero: 'pos: [0, 1, 0]' }), h = s.g.state.hero, T = () => h._look.habits.all.find((x) => x.name === 'teeter'), stops = []; let lawnish = 0
    await film(s, 'stop 2.5', { fps, take: () => { if (T()?.on) lawnish++; return false } }); assert.equal(lawnish, 0, 'in the middle of the block, as the game begins')
    for (const off of [0.17, 0.11, 0.06, 0.01]) { h.vel.set(0, 0, 0); h.pos.set(0.4, 1, 1.4); h.yaw = 0; h._snap(); let on = false; await film(s, `creep ${((1.6 - off) / 0.62).toFixed(2)}`, { fps, take: () => false }); h.pos.z = 3 - off; h._snap(); await film(s, 'creep 0.05, stop 0.9', { fps, take: () => { on ||= !!T().on; return false } }); stops.push(on) }
    assert.deepEqual(stops, [true, true, true, true], `at ${fps} pictures a second`); await done(s)
  }
})

test('a beam: his way is bent back onto it while the stick points roughly along it, still or rolling, at a walk and at a sprint; further aside he wavers first, and then he is off it', async () => {
  const run = async (keys, roll) => { const s = await lawn(`const e = g.box({ pos: [0, 1.1, 10], size: [0.3, 0.2, 20.6], body: 'kinematic' }); e.update = () => { e.pos.x = ${roll} * Math.sin(g.time * 1.9) }`, { hero: 'pos: [0, 1.22, 0.4]' }), h = s.g.state.hero; let fell, waved = false; await film(s, keys, { take: (x) => { if (h.pos.y < 1) fell ??= x.t; waved ||= !!h._look.habits.all.find((q) => q.name === 'teeter')?.on; return false } }); const z = h.pos.z; await done(s); return { fell, waved, z } }
  for (const [keys, far] of [['turn 8, walk 7', 12], ['turn -20, walk 7', 12], ['turn 15, run 3', 14], ['turn -20, sprint 2', 13]]) for (const roll of [0, 0.13]) { const r = await run(keys, roll); assert.ok(r.fell === undefined && r.z > far, `${keys}, rolls ${roll}: ${JSON.stringify(r)}`) }
  const walks = await run('turn 45, walk 2', 0), runs = await run('turn 45, run 2', 0); assert.ok(walks.waved && walks.fell > 0.5 && walks.fell < 1.2, `at a walk: ${JSON.stringify(walks)}`); assert.ok(runs.fell < 0.5, `at a run he is over it: ${JSON.stringify(runs)}`)
})

test('small things do not shake him: past a post that he grazes, over a slit in a beam, off the end of a wall that his hand ran along and round the bend of a rail he goes on as he was', async () => {
  // How far something is off for one picture, in metres: from the middle between the one before and the one after.
  const off = (l) => l.reduce((most, p, i) => i > 1 && i < l.length - 1 ? Math.max(most, Math.hypot(...p.map((v, k) => v - (l[i - 1][k] + l[i + 1][k]) / 2))) : most, 0), bad = []
  for (const keys of ['run 1.4', 'sprint 1.1']) for (const x of [0.38, 0.3, 0.2]) { const s = await lawn(`g.box({ pos: [${x}, 1, 5], size: [0.12, 2, 0.12] })`), h = s.g.state.hero; let yaw = 0; const { frames } = await film(s, keys, { take: () => { yaw = Math.max(yaw, Math.abs(h.yaw)); return false } }), head = off(frames.map((f) => [f.joints[2][0]])); if (h.pos.z < 6 || yaw > 0.35 || head > 0.055 /* he has to get round it */) bad.push(`${keys}, a post ${x} beside his middle: at ${h.pos.z.toFixed(1)}, turns ${(yaw * 57.3).toFixed(0)} degrees, his head jumps ${(head * 100).toFixed(1)} cm aside`); await done(s) }
  for (const keys of ['walk 5', 'run 2.2']) { const s = await lawn(`for (const z of [3.7, 9.75]) g.box({ pos: [0, 1.1, z], size: [0.45, 0.2, 6] })`, { hero: 'pos: [0, 1.22, 1]' }), h = s.g.state.hero; let yaw = 0; await film(s, keys, { take: () => { yaw = Math.max(yaw, Math.abs(h.yaw)); return false } }); if (h.pos.y < 1 || h.pos.z < 8 || yaw > 0.01) bad.push(`${keys}, a slit in a beam: at ${h.pos.z.toFixed(1)}, turns ${(yaw * 57.3).toFixed(0)} degrees`); await done(s) }
  for (const keys of ['run 2.6', 'sprint 2']) { const s = await lawn(`g.box({ pos: [0.9, 1.2, 5.5], size: [1, 2.4, 9] })`), back = []; await film(s, keys, { take: (f) => { if (f.at[2] > 9.7 && f.at[2] < 13) back.push(f.joints[3][2] - f.at[2]); return false } }); const turns = back.filter((z, i) => i > 1 && (z - back[i - 1]) * (back[i - 1] - back[i - 2]) < 0 && Math.abs(z - back[i - 1]) > 0.03).length; if (turns > 2) bad.push(`${keys}, off the end of a wall: his hand goes to and fro ${turns} times`); await done(s) }
  { const s = await lawn(`g.rail([[0, 1.2, 2], [0, 1.2, 8], [3, 1.2, 12], [9, 1.2, 13], [12, 1.2, 9], [12, 1.2, 0]])`, { hero: 'pos: [0, 2.6, 3]' }), { frames } = await film(s, 'run 0.05, until rail, run 1.9', { take: () => false }), on = frames.filter((f) => f.move === 'rail').slice(20), head = off(on.map((f) => f.joints[2])); if (on.length < 80 || head > 0.025) bad.push(`round the bend of a rail for ${on.length} pictures: his head jumps ${(head * 100).toFixed(1)} cm`); await done(s) }
  assert.deepEqual(bad, [])
})

test('a wind that is as strong as he is: he treads on the spot, leans into it, and has an arm before his eyes', async () => {
  const lean = async (wind) => { const s = await lawn(`g.update(() => { hero.mover.blown.z -= ${wind} })`), h = s.g.state.hero, { frames } = await film(s, 'walk 2.5', { take: () => false }), f = frames.at(-1), [hips, chest, head] = f.joints, steps = h._rules.b.steps, hand = f.joints[4], z = h.pos.z; await done(s); return { z, steps, bend: Math.atan2(chest[2] - hips[2], chest[1] - hips[1]), arm: Math.hypot(hand[0] - head[0], hand[1] - head[1], hand[2] - head[2]) } }
  const calm = await lean(0), gale = await lean(2.05); assert.ok(gale.z < 1.2 && gale.steps >= 3, `goes ${gale.z} m, ${gale.steps} steps`); assert.ok(gale.bend > calm.bend + 0.15, `leans ${gale.bend} against ${calm.bend}`); assert.ok(gale.arm < 0.35 && calm.arm > 0.5, `hand ${gale.arm} m from his face, else ${calm.arm}`)
})

test('moods are carried: head, chest and arms tell a sad one, a merry one and a stern one from a calm one, within half a second; one word turns that off, and no rule knows of it', async () => {
  const R = {}; for (const mood of ['calm', 'sad', 'joy', 'stern', 'off']) {
    const s = await lawn(mood === 'off' ? 'hero.habits.mood = false' : ''), h = s.g.state.hero, S = { nod: 0, swing: [9, -9], out: 0 }; await film(s, 'walk 1', { take: () => false }); h.feel(mood === 'off' ? 'sad' : mood, 0); await film(s, 'walk 0.4', { take: () => false })
    const { frames } = await film(s, 'walk 1.2', { take: () => false }); for (const f of frames) { const [hips, chest, head, hand] = f.joints; S.nod += Math.atan2(head[2] - chest[2], head[1] - chest[1]) / frames.length; S.out += Math.abs(hand[0] - hips[0]) / frames.length; const z = Math.atan2(hand[2] - chest[2], chest[1] - hand[1]) /* radians round his shoulders */; S.swing = [Math.min(S.swing[0], z), Math.max(S.swing[1], z)] }
    R[mood] = { nod: S.nod, swing: S.swing[1] - S.swing[0], out: S.out, z: h.pos.z }; await done(s)
  }
  console.log(JSON.stringify(R, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v)); const { calm, sad, joy, stern, off } = R
  assert.ok(sad.nod > calm.nod + 0.2 && sad.swing < 0.7 * calm.swing, 'sad'); assert.ok(joy.nod < calm.nod - 0.04 && joy.swing > 1.2 * calm.swing, 'joy'); assert.ok(stern.out > calm.out + 0.05 && stern.swing < 0.9 * calm.swing, 'stern')
  assert.ok(Math.abs(off.nod - calm.nod) < 0.01 && Math.abs(off.swing - calm.swing) < 0.02, 'turned off'); for (const m in R) assert.equal(R[m].z, calm.z, `${m} goes as far as calm`)
})

test('a noise near him has his eyes, and nothing that he makes himself; behind him he turns as far as his neck goes', async () => {
  const s = await lawn(`g.after(1, () => g.sfx('bell', { at: [4, 1, 1] })); g.after(3.4, () => g.sfx('bell', { at: [-1, 1, -4] })); g.after(5.6, () => g.sfx('bell', { at: hero }))`), h = s.g.state.hero, turned = [0, 0]
  let minds = false; await film(s, 'stop 6.6', { take: (x) => { const i = x.t > 1 && x.t < 1.8 ? 0 : x.t > 3.4 && x.t < 4.2 ? 1 : -1, a = h._look.springs.look; if (i >= 0 && Math.abs(a) > Math.abs(turned[i])) turned[i] = a; if (x.t > 5.6) minds ||= h._look.habits.all.find((q) => q.name === 'look').mind.hark > 0; return false } })
  assert.ok(turned[0] > 0.5, `to his left: ${turned[0]}`); assert.ok(turned[1] < -0.5, `over his right shoulder: ${turned[1]}`); assert.ok(!minds, 'his own'); await done(s)
})

test('traces: out of the water he is wet to where it was, drips and dries; mud stays on his boots until water takes it, and both leave prints behind him; nobody else has any, and one word turns them off', async () => {
  const run = async (hero = '', more = '') => {
    const s = await lawn(`g.puddle('mud', { at: [0, 6], size: [6, 4] }); ${more}`, { hero }), h = s.g.state.hero, prints = [], drops = [], decal = s.g.decal, fx = s.g.fx; s.g.decal = (...a) => { prints.push(a); return decal(...a) }; s.g.fx = Object.assign((n, ...a) => { drops.push(n); return fx(n, ...a) }, fx)
    await film(s, 'run 3.2, stop 0.3', { take: () => false }); const T = h._look.traces, soil = T && [...T.soil.value.toArray()], n = prints.length; if (T) { T.wet = 1; T.line = 1.3; T.out = 0.1; T.put('wet', 1) } await film(s, 'walk 2, stop 1', { take: () => false }); const wet = T?.wet, dripped = drops.filter((x) => x === 'trickle').length
    if (T) await film(s, 'stop 14, run 14', { take: () => false }); const out = { soil, n, prints: prints.length - n, wet, dripped, dry: T?.wet, mud: T?.mud }; await done(s); return out
  }
  const r = await run(), off = await run('habits: { traces: false }'); console.log(JSON.stringify(r)); assert.ok(r.soil[3] > 0.3 && r.soil[2] > 0.2 && r.soil[2] < 0.6, `mud to his calves: ${r.soil}`); assert.ok(r.n >= 4 && r.prints >= 3, `${r.n} prints of mud, ${r.prints} of water`); assert.ok(r.wet > 0.7 && r.dripped > 8 && r.dry === 0 && r.mud < r.soil[3], JSON.stringify(r)); assert.equal(off.n + off.dripped, 0)
})

test('where one can swim one can dive: under in water that only reaches his shoulders, along the bed without touching it, and up again', async () => {
  const s = await lawn(`for (const [x, z, w, d] of [[0, -6, 24, 12], [0, 30, 24, 12], [-9, 12, 6, 24], [9, 12, 6, 24]]) g.box({ pos: [x, 1, z], size: [w, 2, d] }); g.water({ level: 1.55, kind: 'lake', area: { at: [0, 12], size: [12, 24] }, dig: false, plants: false })`, { hero: 'pos: [0, 2, -2]' }), h = s.g.state.hero, low = []
  await film(s, 'run 1.4, hold crouch, walk 1.6', { take: (x) => { if (x.t > 2.2) low.push([h.motion.name, h.pos.y]); return false } }); assert.ok(low.length > 20 && low.every(([m, y]) => m === 'sink' && y < 1 && y > 0.3), low.slice(0, 4).join(' | '))
  const { frames } = await film(s, 'drop crouch, walk 1.6', { take: () => false }); assert.equal(frames.at(-1).move, 'swim'); await done(s)
})

test('thrown or diving into water that he could stand in: he is not left lying on the bed, comes up at once by himself, and nothing of him leaps on the way', async () => {
  const POOLS = [[-20, 0.7], [0, 1.05], [20, 1.2]], s = await lawn(`for (const [x, level] of ${JSON.stringify(POOLS)}) { g.water({ level, kind: 'lake', area: { at: [x, 0], size: [16, 24] }, dig: false, plants: false }); g.box({ pos: [x, (level + 0.2) / 2, -8.5], size: [6, level + 0.2, 7] }) }`), h = s.g.state.hero, bone = h.model.getObjectByName('head'), at = h.pos.clone()
  for (const [x, level] of POOLS) for (const what of ['from behind', 'from the front', 'dive']) {
    const dives = what === 'dive', back = what === 'from behind' ? -1 : 1; h.vel.set(0, 0, 0); h.pos.set(x, dives ? level + 0.2 : 0, dives ? -11.6 : -2); h.yaw = 0; h._snap(); await film(s, dives ? 'stop 0.3, sprint 0.8' : 'stop 0.4', { take: () => false }); if (!dives) h.hurt(0, { weight: 1, push: 6, lift: 4, from: [x, 0, -2 + back], kind: 'fist' })
    let under = 0, leap = 0, was; const moves = []; await film(s, dives ? 'sprint+roll 0.1, stop 2.6' : 'stop 2.4', { take: () => { const m = h.motion.name; if (moves.at(-1) !== m) moves.push(m); const { y } = bone.getWorldPosition(at); if (y + 0.1 /* his mouth: where he treads water the joint of his head is just under it */ < s.g.water.height(at.x, at.z) /* what falls into it makes real waves, and a trough first */) under++; if (was !== undefined) leap = Math.max(leap, Math.abs(y - was)); was = y; return false } })
    const say = `${what}, ${level} m deep: ${(under / 60).toFixed(2)} s under, ${(100 * leap).toFixed(0)} cm in one picture, ${moves}`; if (process.env.SAY) console.log(say); assert.ok(under / 60 < (level < 1 ? 0.6 : 1.2 /* as long as in deep water: a header that he asked for, or his face in it until the smart is over */), say); assert.ok(leap < 0.27 /* a dive goes in at 8 m/s, turning, and a blow whips his head round; where he was put elsewhere it were 34 and more */, say); assert.match(moves.at(-1), /^(go|swim)$/, say); if (dives) assert.ok(moves.includes('dive'), say)
  } await done(s)
})

test('from his feet onto his chest and back: wading in, wading out and landing on a bank his hips never hop, on any body', async () => {
  const bad = []; for (const who of ['adventurer_f', 'goblin', 'toy_knight']) {
    const s = await lawn(`g.ramp({ pos: [0, 0.5, 13], size: [24, 5, 20], rot: Math.PI }); g.box({ pos: [0, 2.8, 0], size: [24, 0.4, 6.2] }); g.water({ level: 2.4, kind: 'lake', area: { at: [0, 16], size: [24, 26] }, dig: false, plants: false })`, { who, hero: 'pos: [0, 3, 0]' }), h = s.g.state.hero, hips = h.model.getObjectByName('pelvis') ?? h.model.getObjectByName('hips'), at = h.pos.clone()
    for (const [name, z, yaw, keys] of [['in', 0, 0, 'walk 12'], ['in', 0, 0, 'run 6'], ['in', 0, 0, 'sprint 4'], ['out', 22, Math.PI, 'back+run 12'], ['out', 22, Math.PI, 'back+walk 20'], ['a leap onto the bank', 0, 0, 'run 0.5, jump 0.3, until swim, stop 1.5']]) {
      h.vel.set(0, 0, 0); h.pos.set(0, z ? 2.3 : 3, z); h.yaw = yaw; h._snap(); await film(s, 'stop 0.5', { take: () => false }); let was, fast, worst = [0, ''], from = '', left = 40; const moves = new Set()
      await film(s, keys, { take: () => { const { y } = hips.getWorldPosition(at), m = h.motion.name, v = was === undefined ? undefined : y - was; if (fast !== undefined && /swim|plunge/.test(from + m) && Math.abs(v - fast) > worst[0]) worst = [Math.abs(v - fast), `${from}>${m}`]; was = y; fast = v; from = m; moves.add(m); return moves.has('swim') && moves.has('go') && !--left } })
      if (worst[0] > 0.075 || !moves.has('swim') || !moves.has('go')) bad.push(`${who} ${name}, ${keys}: ${(100 * worst[0]).toFixed(0)} cm at ${worst[1]}, ${[...moves]}`); if (process.env.SAY) console.log(who, name, keys, (100 * worst[0]).toFixed(1), worst[1], [...moves].join())
    } await done(s)
  } assert.deepEqual(bad, [])
})

test('animals and models of a game that fall into the water from a jetty go in to their eyes and no deeper, and soon lie as high as ever', async () => {
  const s = await lawn(`g.water({ level: 4, kind: 'lake', area: { at: [0, 20], size: [40, 30] }, dig: false, plants: false }); g.state.all = [g.creature('fox', { pos: [0, 4.7, 20], tall: 1.3 }), g.model((m) => { m.ball(0.5).at(0, 0.5, 0); m.ball(0.3).at(0, 1.3, 0); m.part('leg_l', [0.2, 0.4, 0], () => m.capsule(0.1, 0.4).at(0.2, 0.2, 0)); m.part('leg_r', [-0.2, 0.4, 0], () => m.capsule(0.1, 0.4).at(-0.2, 0.2, 0)) }).put({ pos: [6, 4.7, 20], control: false, walk: 2 })]`)
  for (const e of s.g.state.all) { let low = 9; for (let i = 0; i < 90; i++) { await s.tick(1); low = Math.min(low, e.pos.y + e.height - 4) } const now = e.pos.y + e.height - 4; assert.ok(low > -0.12 && low < 0.35 * e.height && now > 0.25 * e.height, `${e.label}: the top of it came to ${low.toFixed(2)} m over the water, and is at ${now.toFixed(2)}`) } await done(s)
})

test('a roll is a header where the water reaches his chest, and a roll where it reaches his knees', async () => {
  const s = await lawn(`for (const [x, level] of [[0, 1.05], [20, 0.5]]) g.water({ level, kind: 'lake', area: { at: [x, 6], size: [16, 30] }, dig: false, plants: false })`), h = s.g.state.hero, out = []
  for (const x of [0, 20]) { h.vel.set(0, 0, 0); h.pos.set(x, 0, 0); h.yaw = 0; h._snap(); await film(s, 'stop 0.5', { take: () => false }); const moves = []; await film(s, 'run 0.6, roll 0.1, run 1.4', { take: () => { const m = h.motion.name; if (moves.at(-1) !== m) moves.push(m); return false } }); out.push(moves.join()) }
  assert.match(out[0], /^go,dive,(swim,)?dive_in/); assert.match(out[1], /^go,roll,go$/); await done(s)
})

test('one hears what the world does to him: a blow knocks the breath out of him, coals have him cry out again and again, and after a long dive he gasps for air', async () => {
  const hears = async (code, start, keys, at = [0, 0, 0]) => {
    const s = await lawn(code), h = s.g.state.hero, heard = [], { sfx } = s.g; h.pos.set(...at); h._snap(); await film(s, 'stop 0.3', { take: () => false }); s.g.sfx = function (n, o) { if (o?.bus === 'voice') heard.push(n); return sfx.apply(this, arguments) }; start?.(h); await film(s, keys, { take: () => false }); await done(s); return heard.join(' ')
  }, sea = `for (const [x, z, w, d] of [[0, -21, 44, 2], [0, 21, 44, 2], [-21, 0, 2, 40], [21, 0, 2, 40]]) g.box({ pos: [x, 2, z], size: [w, 4.2, d] }); g.water({ level: 4, kind: 'lake', area: { at: [0, 0], size: [40, 40] }, dig: false, plants: false })`
  for (const weight of [0.65, 1]) assert.equal(await hears('', (h) => h.hurt(0, { weight, push: 6, lift: 4, from: [0, 0, 1] }), 'stop 1.4'), 'female_uff'); assert.equal(await hears(`g.box({ pos: [0, 0.01, 2], size: [6, 0.04, 5], tag: 'hot' })`, undefined, 'run 0.3, stop 1.5'), 'female_hah female_hah female_hah')
  assert.equal(await hears(sea, undefined, 'hold crouch, stop 2.4, drop crouch, stop 2.4', [0, 4, 0]), 'gasp'); assert.equal(await hears(sea, undefined, 'hold crouch, stop 0.4, drop crouch, stop 2', [0, 4, 0]), '')
})

test('whoever swims draws waves behind him, more the faster he is, and lies calmly on them himself', async () => {
  const s = await lawn(`for (const [x, z, w, d] of [[0, -41, 44, 2], [0, 41, 44, 2], [-21, 0, 2, 80], [21, 0, 2, 80]]) g.box({ pos: [x, 1, z], size: [w, 2.4, d] }); g.water({ level: 2, kind: 'lake', area: { at: [0, 0], size: [40, 80] }, dig: false, plants: false })`), h = s.g.state.hero, W = s.g._wakes ?? undefined
  h.pos.set(0, 2, -34); h._snap(); await film(s, 'stop 2', { take: () => false }); const made = (z) => s.g._wakes?.height(h.pos.x, z) ?? 0, out = {}
  for (const k of ['walk', 'sprint']) { let rough = 0, low = 9, high = -9; await film(s, `${k} 1.5`, { take: () => false }); await film(s, `${k} 2`, { take: () => { rough = Math.max(rough, Math.abs(made(h.pos.z - 1.6)), Math.abs(made(h.pos.z - 2.4))); const y = h.pos.y - 2; low = Math.min(low, y); high = Math.max(high, y); return false } }); out[k] = [rough, low, high] }
  assert.ok(out.walk[0] > 0.003 && out.sprint[0] > out.walk[0], `waves behind him: ${JSON.stringify(out)}`); for (const [, low, high] of Object.values(out)) assert.ok(low > -0.2 && high < 0.03 && high - low < 0.08, `he goes up and down: ${JSON.stringify(out)}`); assert.equal(W, s.g._wakes); await done(s)
})

test('somebody lets the water out while he swims in it: he drops from where one sees him, and is not lifted onto his feet first', async () => {
  for (const level of [1.4, 4]) {
    const s = await lawn(`g.state.sea = g.water({ level: ${level}, kind: 'lake', area: { at: [0, 0], size: [40, 40] }, dig: false, plants: false })`), h = s.g.state.hero, bone = h.model.getObjectByName('pelvis'), at = h.pos.clone(); h.pos.set(0, level, 0); h._snap(); await film(s, 'walk 2', { take: () => false }); assert.equal(h.motion.name, 'swim')
    const from = bone.getWorldPosition(at).y; s.g.state.sea.remove(); let high = 0; await film(s, 'walk 0.5', { take: () => { high = Math.max(high, bone.getWorldPosition(at).y - from); return false } }); assert.ok(high < 0.06, `${level} m deep: his hips go up by ${(100 * high).toFixed(0)} cm`); await film(s, 'walk 1', { take: () => false }); assert.ok(h.motion.name === 'go' && h.pos.y < 0.05, `${h.motion.name} at ${h.pos.y}`); await done(s)
  }
})

test('crouched under a low deck beside a drop he goes on, and no number breaks', async () => {
  const s = await lawn(`g.box({ pos: [0, 0.5, 0], size: [14, 1, 4] }); g.box({ pos: [0, 1.93, 1.2], size: [6, 0.2, 2.4] })`), h = s.g.state.hero; h.pos.set(-5, 1, 1.7); h.yaw = Math.PI / 2; h._snap(); const moves = new Set()
  await film(s, 'hold crouch, left+run 9', { take: () => { moves.add(h.motion.name); assert.ok(Number.isFinite(h.pos.x + h.vel.x + h.yaw), `${[...moves]}`); return h.pos.x > 5 } }); assert.ok(h.pos.x > 2 && !moves.has('sidle'), `${[...moves]} at ${h.pos.x.toFixed(1)}`); await done(s)
})

test('planks: he gets out onto a raft wherever it meets him, also where a slit between two planks lies under his hands', async () => {
  const s = await lawn(`for (let i = 0; i < 12; i++) g.box({ pos: [i * 0.5, 2.3, 0], size: [0.47, 0.12, 4] }); g.box({ pos: [2.75, 2.15, 0], size: [5.6, 0.14, 0.2] }); g.water({ level: 2, kind: 'lake', area: { at: [0, 0], size: [40, 40] }, dig: false, plants: false })`), h = s.g.state.hero
  for (const off of [0, 0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42]) { h.vel.set(0, 0, 0); h.pos.set(-3 - off, 2, 0.7); h.yaw = Math.PI / 2; h._snap(); await film(s, 'left+walk 5', { take: () => h.grounded && !h.swimming && h.pos.y > 2.2 }); assert.ok(h.pos.y > 2.2, `from ${-3 - off}: ${h.motion.name} at ${h.pos.toArray().map((v) => v.toFixed(2))}`) } await done(s)
})

test('a hint may lie askew: it holds in its own box and not beside it', async () => {
  const s = await lawn(`g.camera.hint({ at: [0, 1, 0], size: [2, 4, 20], rot: Math.PI / 4, pitch: 0.9 })`), { g } = s, h = g.state.hero, rig = g.player.camera, at = async (x, z) => { h.pos.set(x, 0, z); h._snap(); rig.cut(); await film(s, 'stop 0.5', { take: () => false }); return Math.asin((rig.three.position.y - h.pos.y - 1.5) / rig.three.position.distanceTo(h.pos)) }
  const within = await at(5, 5), beside = await at(5, -5); assert.ok(within > beside + 0.3, `${within} in it, ${beside} beside it`); await done(s)
})
test('a place that turns the view turns the way the stick goes with it, unless a hand has just turned that', async () => {
  const s = await lawn(`g.camera.hint({ at: [0, 1, 0], r: 6, yaw: 1.4 })`), rig = s.g.player.camera; await film(s, 'stop 3', { take: () => false }); assert.ok(Math.abs(rig.yaw - 1.4) < 0.1, `${rig.yaw}`); rig.yaw = 0; rig.idle = 0; await film(s, 'stop 0.6', { take: () => false }); assert.ok(rig.yaw < 0.05, `at once: ${rig.yaw}`); await done(s)
})

test('whoever holds the stick runs straight through a place that turns the view, and that turns back behind him; with another push he goes by the new view, and it stays', async () => {
  for (const yaw of [Math.PI / 2, Math.PI, [Math.PI * 0.9, 0.2]]) {
    const s = await lawn(`g.camera.hint({ at: [0, 1, 9], r: 4, yaw: ${JSON.stringify(yaw)} })`), h = s.g.state.hero, rig = s.g.player.camera, pad = await thumbs(s, 'pad'), go = async (y, n) => { for (let i = 0; i < n; i++) { pad.press({ move: [0, y] }); await s.tick(1); s.frame(1 / 60, 1) } }, to = Array.isArray(yaw) ? 0.2 : yaw
    await go(0, 60); await go(1, 60); while (h.pos.z < 12.5) await go(1, 1); const there = Math.abs(rig.yaw); assert.ok(there > 0.6 * to, `it hardly turned: ${there}`); await go(1, 90); assert.ok(Math.abs(h.pos.x) < 0.05 && Math.abs(rig.yaw) < 0.05, `at ${h.pos.x}, the view at ${rig.yaw}`)
    h.pos.set(0, 0, 6); h.vel.set(0, 0, 0); h.yaw = 0; h._snap(); await go(1, 30); await go(0, 90); const x = h.pos.x, z = h.pos.z; await go(1, 60); const way = Math.abs(Math.atan2(h.pos.x - x, h.pos.z - z)); assert.ok(Math.abs(way - to) < 0.25, `by the new view: ${way} and not ${to}`); await go(1, 60); assert.ok(Math.abs(Math.abs(rig.yaw) - to) < 0.3, `it stays: ${rig.yaw}`)
    // Whoever is put elsewhere with the stick held goes by what he sees there.
    h.pos.set(0, 0, 6); h._snap(); rig.yaw = 0; rig.cut(); await go(1, 30); h.pos.set(40, 0, 0); h.vel.set(0, 0, 0); h.yaw = 1; h._snap(); rig.yaw = 1; rig.cut(); await go(1, 60); const off = Math.atan2(h.pos.x - 40, h.pos.z) - 1; assert.ok(Math.abs(off) < 0.1, `after a cut: ${off}`); await done(s)
  }
})

test('whoever looks up sees the sky for as long as he likes; out of the water he looks from below, and the eye goes under with a diver at once, but not for a header', async () => {
  const look = async (s) => { const pad = await thumbs(s, 'pad'); for (let i = 0; i < 150; i++) { pad.press({ look: [0, i < 60 ? -0.7 : 0] }); await s.tick(1); s.frame(1 / 60, 1) } }
  const s = await lawn(), { three: cam } = s.g.player.camera; await look(s); const up = Math.asin(cam.getWorldDirection(cam.position.clone()).y); assert.ok(up > 0.17, `he sees ${up.toFixed(2)} rad over the horizon`); await done(s)
  const w = await lawn(`g.water({ level: 5, kind: 'lake', area: { at: [0, 20], size: [40, 60] }, dig: false, plants: false }); g.box({ pos: [0, 5, -14], size: [10, 3, 20] })`, { hero: 'pos: [0, 6.5, -14]' }), h = w.g.state.hero, rig = w.g.player.camera, eye = () => { const p = rig.three.position; return p.y - w.g.water.height(p.x, p.z) }
  const dive = async (then) => { h.pos.set(0, 6.5, -11.5); h.vel.set(0, 0, 0); h.yaw = 0; h._snap(); rig.yaw = 0; rig.cut(); let i = 0, sank = 0, went = 0, times = 0, was = 1; await film(w, `sprint 0.83, roll 0.1, ${then}`, { take: () => { i++; const e = Math.sign(eye()); if (!sank && h.motion.name === 'sink') sank = i; if (e !== was) { times++; was = e; went ||= i } return false } }); return { late: went - sank, times } }
  const header = await dive('stop 3'), deep = await dive('stop 0.66, hold crouch, stop 1.3, drop crouch, stop 3'); assert.equal(header.times, 0, JSON.stringify(header)); assert.ok(deep.times === 2 && deep.late < 24, JSON.stringify(deep)); await look(w); assert.ok(h.swimming && eye() < -0.25, `${h.motion.name}, the eye at ${eye()}`); await done(w)
})

test('a low jetty: whoever wades or swims in under it never comes up through it, but climbs onto it with his hands or is out again on the other side', async () => {
  const s = await lawn(`g.ramp({ pos: [0, 1.9, 6.9], size: [24, 3, 10], rot: Math.PI }); g.box({ pos: [0, -0.1, 22], size: [24, 1, 20.2] }); g.box({ pos: [0, 2.9, -8], size: [24, 1, 20] }); g.water({ level: 3.1, kind: 'lake', area: { at: [0, 16], size: [24, 32] }, dig: false, plants: false }); g.box({ pos: [2, 3.62, 11], size: [14, 0.16, 1.9] }); g.box({ pos: [-8, 3.62, 9.7], size: [5, 0.16, 5] })`, { hero: 'pos: [2, 3.4, 0]' }), h = s.g.state.hero
  for (const x of [2, -8, -5.6 /* along its side, half under it */, -10.4]) {
    h.vel.set(0, 0, 0); h.pos.set(x, 3.4, 0); h.yaw = 0; h._snap(); let on = '', climbs = false; const moves = []; await film(s, 'run 7', { take: () => { const m = h.motion.name; if (moves.at(-1) !== m) moves.push(m); climbs = m === 'climb_out' || climbs && m !== 'swim'; if (h.pos.z > 5 && h.pos.y > 3.5 && !climbs) on ||= m; return false } })
    assert.ok(!on && h.pos.z > 13.5, `at x ${x}: ${on && `up through it, ${on}, `}as far as ${h.pos.z.toFixed(1)}; ${moves}`)
  } await done(s)
})
