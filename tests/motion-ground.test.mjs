// What the ground feels like under somebody who is played: stairs that never stop him, rolls that stay rolls, a place that a game sets
// and that stays, legs that suit their length, sounds of a stop. Everything runs in this process, without a browser (tools/bare.mjs).
// To see a move: node tools/strip.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film, parse, yard } from '../tools/strip.mjs'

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
const moves = (rows) => rows.map((r) => r.move).filter((m, i, l) => m !== 'go' && m !== l[i - 1]), least = (l) => l.reduce((a, b) => Math.min(a, b), Infinity), most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity)
/** n steps of 17 cm on 30, up along +Z from there, and a landing behind them. */
const STAIRS = `const flight = (x: number, z: number, n: number) => { for (let i = 0; i < n; i++) g.box({ pos: [x, (i + 1) * 0.085, z + i * 0.3 + 0.15], size: [4, (i + 1) * 0.17, 0.3], body: 'static' }); g.box({ pos: [x, n * 0.085, z + n * 0.3 + 6], size: [4, n * 0.17, 12], body: 'static' }) }; flight(0, 6, 12); flight(20, 6, 8); flight(40, 6, 3); { const h = 0.22 * hero.height; g.box({ pos: [60, h / 2, 12], size: [4, h, 12], body: 'static' }) }`

test('stairs: up them at a run or a sprint, with a roll, a slide or a dash on the way, nothing stops him and he vaults over none of them', async () => {
  for (const who of ['adventurer_f', 'toy_knight', 'goblin']) {
    const s = await lawn(STAIRS, { who }), n = who === 'adventurer_f' ? 7 : 3
    for (const [x, end] of [[0, 9.6], [20, 8.4], [40, 6.9], [60, 7 /* one step, as high as he can go up */]]) for (const pace of ['run', 'sprint']) for (const key of ['', 'roll', 'crouch', 'dash']) for (let k = 0; k < n; k++) {
      await put(s, x, 0, 1.6 + k * 0.117); let pressed = 0; const rows = [], on = (r) => { if (r.z > 6.25 && r.z < end) rows.push(r) }
      const all = await run(s, `${pace} ${(pace === 'run' ? 0.95 : 0.8) + (k % 3) * 0.08}${key && `, ${key} 0.1`}, ${pace} 0.75`, on), did = moves(all); pressed = did.length
      assert.ok(!did.some((m) => /vault|bonk|dazed|scramble/.test(m)), `${who}, ${pace} and ${key || 'nothing'} up ${end}: ${did}`); assert.equal(pressed > 0, key !== '', `${who}: ${key} gives ${did}`)
      assert.ok(least(rows.map((r) => r.v)) > 3.3, `${who}, ${pace} and ${key || 'nothing'} up ${end}, from ${k}: ${least(rows.map((r) => r.v)).toFixed(1)} m/s`)
      // Never into the stone: no deeper than one step, that he is about to be on.
      if (x < 60) for (const r of rows) assert.ok(r.y > (Math.floor((r.z - 6) / 0.3) + 1) * 0.17 - 0.19 || r.z > end - 0.3, `${who}: ${key} at ${r.z.toFixed(2)} he is ${r.y.toFixed(2)} high`)
    }
    await clean(s)
  }
  // A fence is still one.
  const s = await lawn(`g.box({ pos: [0, 0.4, 8], size: [6, 0.8, 0.3], body: 'static' })`); assert.deepEqual(moves(await run(s, 'sprint 1.6')), ['vault']); await clean(s)
})

test('rolls: one after the other at a run stays a roll, however fast the last one has left him; a dive is for whoever sprints', async () => {
  const s = await lawn(), list = async (keys) => { await put(s); return moves(await run(s, keys)).join(' ') }
  for (const gap of [0.26, 0.3, 0.35, 0.4, 0.5]) assert.equal(await list(`run 0.8, roll 0.1, run ${gap}, roll 0.1, run ${gap}, roll 0.1, run 0.6`), 'roll roll roll', `${gap} s apart`)
  assert.equal(await list('run 0.8, dash 0.1, run 0.12, roll 0.1, run 0.5'), 'dash roll', 'out of a dash at a run'); assert.match(await list('sprint 0.8, roll 0.1, until land, sprint 0.5'), /^dive belly/); await clean(s)
})

test('put elsewhere: whatever he does at any station of the Playground, when a game sets his place he is there and stays there', async () => {
  const { s } = await yard('stairs'), { g } = s, Y = g.state.yard, i = g.player.input, h = g.player.entity, seen = new Set(), rest = { dir: { x: 0, z: 0 }, hold: [], press: [] }
  for (const st of Y.stations.filter((x) => typeof x.show === 'string')) for (let round = 0, put = true; put && round < 14; round++) {
    i.set(rest); Y.begin(Y.start(st.id)); await s.run(0.4); let push = 0, sprint = false, since = 0, name = ''; const held = new Set(), face = st.face ?? 0; let way = face; put = false
    for (const p of parse(st.show)) {
      if (put) break; if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = face + p.way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
      let left = Math.round(p.seconds * 60), first = true; const over = () => p.until && (p.until === 'land' ? h.grounded : h.motion.name === p.until)
      while (!put && left > 0 && !(p.until && !first && over())) {
        i.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: first ? p.press : [] }); first = false; left--; await s.tick(1); const m = h.motion.name; if (m !== name) { name = m; since = 0 } since++
        if (since !== 8 || m === 'go' || seen.has(m)) continue; seen.add(m); put = true
        h.vel.set(0, 0, 0); h.pos.set(-8, 0.01, 0); for (let k = 0; k < 30; k++) { i.set(rest); await s.tick(1) } const far = Math.hypot(h.pos.x + 8, h.pos.z); assert.ok(far < 1.6 && h.pos.y < 0.6, `${st.id}: out of ${m} after ${since} steps he is ${far.toFixed(1)} m from where he was put, ${h.motion.name}`)
      }
    }
  }
  assert.ok(seen.size > 60 && ['vault', 'hang', 'ladder', 'zip', 'seated', 'push', 'climb_out'].every((m) => seen.has(m)), [...seen].join()); await clean(s)
})

test('legs: whoever has short ones takes more and shorter steps instead of gliding, his feet stay where they stand, and her shoulders go against her hips', async () => {
  for (const who of ['adventurer_f', 'goblin', 'toy_knight', 'toy_mage']) {
    const s = await lawn('', { who }), { h } = s, leg = h._look.body.size.footL, turns = []; await s.run(0.3)
    for (const [keys, long, down] of [['walk 2.2', 1.9, 0.7], ['run 2.2', 3.7, 0.33], ['sprint 2.4', 5.4, 0.23]]) {
      await put(s); const steps = []; let on = 0, slip = 0, was; const at = (n) => h.anim.bones[h.rig.index.get(n)]?.matrixWorld.elements
      const { frames } = await film(s, keys, { take: () => { if (who === 'adventurer_f' && keys === 'walk 2.2') { const a = at('upperarm_l'), b = at('upperarm_r'); turns.push(Math.atan2(a[14] - b[14], a[12] - b[12]) * 57.3) } return false } }), last = frames.slice(-90)
      for (const f of last) { if (f.held.footL || f.held.footR) on++; for (const k of ['footL', 'footR']) if (was && f.held[k] && !was[k]) steps.push(f.t); was = f.held } for (const f of frames) slip = Math.max(slip, f.slip)
      const pace = (steps.length - 1) / (steps.at(-1) - steps[0]), each = last.at(-1).v / pace / leg, say = `${who}, ${keys}: ${pace.toFixed(1)} steps a second, each ${each.toFixed(1)} legs long, a foot down ${(100 * on / 90).toFixed(0)} % of the time, slips ${(slip * 100).toFixed(1)} cm`
      assert.ok(each < long && on / 90 > down && pace < 6.6 && slip < 0.02, say)
    }
    if (turns.length) { const l = turns.slice(-90), r = most(l) - least(l); assert.ok(r > 9 && r < 20, `at a walk her shoulders turn ${r.toFixed(1)} degrees`) } await clean(s)
  }
})

test('aside: whoever looks ahead and goes to one side runs with his face in front, also a little backwards; back to back only when he means it, and never to and fro', async () => {
  const s = await lawn('', { hero: 'skills: true, strafe: true' }), J = { hip: [7, 8], knee: [9, 10], foot: [11, 12] }
  for (const [way, ahead] of [[0, true], [60, true], [90, true], [100, true], [108, true], [-90, true], [-104, true], [130, false], [180, false], [-150, false]]) {
    await put(s); const { frames } = await film(s, `turn ${way}, run 1.3`), a = way / 57.3, x = Math.sin(a), z = Math.cos(a); let bend = 0; const l = frames.slice(-60)
    for (const { joints: q } of l) for (const i of [0, 1]) { const h = q[J.hip[i]], k = q[J.knee[i]], f = q[J.foot[i]]; bend += ((k[0] - (h[0] + f[0]) / 2) * x + (k[2] - (h[2] + f[2]) / 2) * z) / l.length / 2 }
    assert.equal(bend > 0.02, ahead, `${way} degrees aside his knees are ${(bend * 100).toFixed(1)} cm ahead`)
  }
  // A thumb is never still: a few degrees to and fro about a quarter turn change nothing.
  await put(s); let flips = 0, was; await film(s, Array.from({ length: 14 }, (_, i) => `turn ${i % 2 ? 101 : 82}, run 0.1`).join(', '), { take: (f) => { const L = s.h._look.all?.[0]?.legs?.gait; if (f.t > 0.4 && was !== undefined && (L & 1) !== (was & 1)) flips++; was = L; return false } }); assert.ok(was !== undefined); assert.equal(flips, 0); await clean(s)
})
