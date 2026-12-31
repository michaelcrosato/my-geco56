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
  // A fence is still one, and so is a wall that stands on a foot, or behind a kerb.
  const s = await lawn([[0], [0.25, 0.15], [0.25, 0.25], [0.35, 0.3], [0.15, 0.2, 0.6]].map(([h, d = 0, gap = 0], i) => `g.box({ pos: [${i * 10}, 0.4, 8.15], size: [6, 0.8, 0.3], body: 'static' });${h ? `g.box({ pos: [${i * 10}, ${h / 2}, ${8 - gap - d / 2}], size: [6, ${h}, ${d}], body: 'static' });` : ''}`).join('\n'))
  for (const x of [0, 10, 20, 30, 40]) for (const keys of ['sprint 1.6', 'run 1.24, jump 0.1, run 0.6']) { await put(s, x); assert.deepEqual(moves(await run(s, keys)), ['vault'], `${keys} at wall ${x / 10}`) } await clean(s)
})

test('stairs at a sprint: he leaps up three at a time; whoever has the legs for it does not whir, no foot jumps, and one hears the steps that one sees. A slide ends on his feet where they begin, though the button is held', async () => {
  for (const who of ['adventurer_f', 'knight_dark', 'goblin', 'toy_knight']) {
    const s = await lawn(STAIRS, { who }), { h } = s; let heard = 0, on = false; h.on('step', () => { if (on) heard++ })
    for (const [keys, most] of [['sprint 1.6', 8.6], ['run 2.1', 9]]) {
      let seen = 0, time = 0, fast = 0, hips = []; heard = 0; for (let k = 0; k < 4; k++) {
        await put(s, 0, 0, -0.5 + k * 0.17); let side = 0, was, y = []; const { frames } = await film(s, keys, { take: (f) => { on = f.at[2] > 6.4 && f.at[2] < 9.6; return false } })
        for (const f of frames) { if (f.at[2] > 6.4 && f.at[2] < 9.6 && was) { time += 1 / 60; y.push(f.joints[0][1]); const d = f.joints[11][2] - f.joints[12][2], now = Math.abs(d) > 0.056 * h.height ? Math.sign(d) : side; if (side && now !== side) seen++; side = now; for (const j of [11, 12]) fast = Math.max(fast, 60 * Math.hypot(...[0, 1, 2].map((x) => f.joints[j][x] - f.joints[0][x] - was.joints[j][x] + was.joints[0][x]))) } was = f }
        for (let i = 2; i < y.length; i++) hips.push(Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]) * 3600) }
      const say = `${who}, ${keys}: ${(seen / time).toFixed(1)} steps a second seen, ${(heard / time).toFixed(1)} heard, a foot at ${fast.toFixed(0)} m/s, hips at ${hips.sort((a, b) => a - b)[Math.floor(hips.length * 0.95)].toFixed(0)} m/s²`, short = who === 'toy_knight' /* two of them are higher than his legs are long: he scurries up one by one, and one hears every second or third */; assert.ok((short || seen / time < most && Math.abs(seen - heard) <= 5) && heard / time < most && fast < 25 && hips[Math.floor(hips.length * 0.95)] < (short ? 230 : 200), say)
    }
    for (const back of [0.3, 1, 2]) { await put(s); await run(s, 'sprint 0.4'); const up = (await run(s, `sprint ${((6 - back - h.pos.z) / 8.25).toFixed(3)}, hold crouch, sprint 0.75, drop crouch, sprint 0.1`)).filter((r) => r.z > 6.5 && r.z < 9.4); assert.ok(up.length > 10 && up.every((r) => r.move === 'go') && least(up.map((r) => r.v)) > 5.5, `${who}, ${back} m before them: ${[...new Set(up.map((r) => r.move))]}, ${least(up.map((r) => r.v)).toFixed(1)} m/s`) }
    await clean(s)
  }
})

test('stairs: up or down them, at a run or at a sprint, no boot is in the stone, however large it is and however short the leg', async () => {
  const top = (z) => z < 6 ? 0 : 0.17 * Math.min(12, Math.floor((z - 6) / 0.3) + 1), line = (z, y, a, b, c, d) => Math.hypot(z - Math.min(c, Math.max(a, z)), y - Math.min(d, Math.max(b, y)))
  // How deep a place is in there: how far from the nearest side of a step.
  const deep = (z, y) => { if (y >= top(z)) return 0; let d = Math.max(z < 6 ? -y : z > 9.6 ? 2.04 - y : 9, 0); for (let k = 0; k < 12; k++) d = Math.min(d, line(z, y, 6 + k * 0.3, 0.17 * k, 6 + k * 0.3, 0.17 * (k + 1)), line(z, y, 6 + k * 0.3, 0.17 * (k + 1), 6.3 + k * 0.3, 0.17 * (k + 1))); return d }
  for (const [who, most] of [['adventurer_f', 0.03], ['adventurer_m', 0.03], ['goblin', 0.045], ['toy_knight', 0.07 /* on the way down his large boots brush an edge for a picture */]]) {
    const s = await lawn(STAIRS, { who }), { h } = s, at = h.pos.clone(), soles = []; h.levels[0].traverse((m) => { if (!m.isSkinnedMesh) return; const { skinIndex: I, skinWeight: W } = m.geometry.attributes, l = []; for (let i = 0; i < I.count; i++) { let j = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, j)) j = k; if (/^(toes|foot|ball|lowerleg|calf)_/.test(m.skeleton.bones[I.getComponent(i, j)].name)) l.push(i) } if (l.length) soles.push([m, l]) }); assert.ok(soles.length, who)
    for (const [pace, back] of [['run', 0], ['sprint', 0], ['run', 1], ['sprint', 1]]) {
      await put(s, 0, back * 2.04, back ? 14 : 1.5, back * Math.PI); let worst = 0, where = ''
      for (let i = 0; i < 110; i++) { s.g.player.input.set({ dir: { x: 0, z: back ? -1 : 1 }, hold: pace === 'sprint' ? ['sprint'] : [], press: [] }); await s.tick(1); s.frame(); const { z } = h.drawnAt; if (z < 5.5 || z > 9.9) continue; h._ob.updateWorldMatrix(true, true); for (const [m, l] of soles) { m.updateMatrixWorld(true); const step = Math.ceil(l.length / 500); for (let k = 0; k < l.length; k += step) { m.getVertexPosition(l[k], at).applyMatrix4(m.matrixWorld); const d = deep(at.z, at.y); if (d > worst) { worst = d; where = `${at.z.toFixed(2)}, ${at.y.toFixed(2)}` } } } }
      assert.ok(worst < most, `${who}, ${pace} ${back ? 'down' : 'up'}: ${(100 * worst).toFixed(1)} cm at ${where}`)
    } await clean(s)
  }
})

test('rolls: one after the other at a run stays a roll, however fast the last one has left him; a dive is for whoever sprints', async () => {
  const s = await lawn(), list = async (keys) => { await put(s); return moves(await run(s, keys)).join(' ') }
  for (const gap of [0.26, 0.3, 0.35, 0.4, 0.5]) assert.equal(await list(`run 0.8, roll 0.1, run ${gap}, roll 0.1, run ${gap}, roll 0.1, run 0.6`), 'roll roll roll', `${gap} s apart`)
  assert.equal(await list('run 0.8, dash 0.1, run 0.12, roll 0.1, run 0.5'), 'dash roll', 'out of a dash at a run'); assert.match(await list('sprint 0.8, roll 0.1, until land, sprint 0.5'), /^dive belly/); await clean(s)
})

test('between two slopes too steep to stand on: whoever has slipped down there stands, jumps and walks on; where the cleft itself runs down as steeply he goes on sliding', async () => {
  // Two boards that lean apart at 62 degrees, once level and once with the whole cleft tipped forward.
  const s = await lawn(`const cleft = (x: number, tip: number) => { for (const k of [-1, 1]) g.box({ pos: [x + k * 2, 4, 0], size: [0.6, 9, 24], rot: [tip, 0, -k * 0.49], mat: 'stone_wall', body: 'static' }) }; cleft(0, 0); cleft(30, 0.9)`), h = s.g.player.entity
  await put(s, 0, 6, -6); await s.api.tick(60); const y = h.pos.y; assert.ok(h.grounded && h.motion.name === 'go' && y > 0.5, `she ${h.motion.name}s at ${y}`)
  const go = await run(s, 'run 1.2'); assert.ok(h.pos.z > -3 && h.grounded, `she gets on to ${h.pos.toArray()}`); assert.ok(go.length); const up = await run(s, 'jump 0.3, until land'); assert.ok(most(up.map((r) => r.y)) > h.pos.y + 0.8, 'and jumps')
  await put(s, 30, 12, -4); const from = h.pos.y; await s.api.tick(20); assert.ok(!h.grounded || h.pos.y < from - 1 || h.pos.y < 0.2, `a steep cleft holds nobody: ${from} to ${h.pos.y}`); await clean(s)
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

test('crouching: at rest and sneaking he is as low, and whoever sneaks on short legs does not nod; a stop out of a sprint catches him on one long step, he does not sit down', async () => {
  for (const who of ['adventurer_f', 'orc', 'goblin', 'toy_knight']) {
    const s = await lawn('', { who }), high = (f) => f.joints[2][1] - f.at[1]; await s.run(0.4); const { frames } = await film(s, 'hold crouch, wait 1, run 1.4, stop 0.9, drop crouch, stop 0.4'), t0 = frames[0].t, at = (a, b) => frames.filter((f) => f.t - t0 > a && f.t - t0 < b).map(high)
    const stands = high(frames[0]), rests = [...at(0.7, 0.99), ...at(3, 3.3)], sneaks = at(1.5, 2.3), say = `${who}: stands ${stands.toFixed(2)}, rests ${least(rests).toFixed(2)} to ${most(rests).toFixed(2)}, sneaks ${least(sneaks).toFixed(2)} to ${most(sneaks).toFixed(2)}`
    assert.ok(most([...rests, ...sneaks]) < 0.8 * stands && most([...rests, ...sneaks]) - least([...rests, ...sneaks]) < 0.1 && most(sneaks) - least(sneaks) < 0.05, say)
    for (let i = 1; i < frames.length; i++) if (frames[i].t - t0 > 0.95 && frames[i].t - t0 < 3.3) assert.ok(Math.abs(high(frames[i]) - high(frames[i - 1])) * 60 < 1.7, `${who}: his head goes ${(Math.abs(high(frames[i]) - high(frames[i - 1])) * 60).toFixed(1)} m/s at ${(frames[i].t - t0).toFixed(2)}`)
    await clean(s)
  }
  const s = await lawn(); await s.run(0.3)
  for (const [pace, least1] of [['jog', 0.78], ['run', 0.75], ['sprint', 0.69]]) for (let k = 0; k < 6; k++) { await put(s); const go = 1 + k * 0.053, { frames } = await film(s, `${pace} ${go.toFixed(3)}, stop 1.2`), l = frames.filter((f) => f.t - frames[0].t > go), y = least(l.map((f) => f.joints[0][1])); assert.ok(y > least1, `out of a ${pace} her hips sink to ${y.toFixed(2)} m`); assert.ok(l.slice(-8).some((f) => f.held.footL && f.held.footR), `out of a ${pace} of ${go.toFixed(2)} s she still steps about`) }
  await clean(s)
})

test('small sounds: a sole slides when she stops or skids, of what she stands on, and cloth is heard as she goes down and gets up; nobody hears those of a stranger', async () => {
  const s = await lawn(`g.box({ pos: [30, -0.45, 0], size: [20, 1, 60], body: 'static', data: { surface: 'grass' } }); const far: any = g.state.far = g.character('adventurer_m', { pos: [-60, 0] })`), { g } = s, list = []; const say = g.sfx; g.sfx = function (n, o) { if (typeof n !== 'string') list.push([JSON.stringify(n), o.volume]); return say.call(this, n, o) }
  const hears = async (keys, x = 0) => { await put(s, x, x ? 0.05 : 0, 0); list.length = 0; await run(s, keys); return list.splice(0) }
  const [stone, grass] = [await hears('sprint 0.9, stop 0.6'), await hears('sprint 0.9, stop 0.6', 30)]; assert.equal(stone.length, 1, 'one sole at a stop'); assert.equal(grass.length, 1); assert.notEqual(stone[0][0], grass[0][0], 'stone sounds otherwise than a lawn')
  assert.ok((await hears('run 0.9, stop 0.6'))[0][1] < stone[0][1], 'less out of a run'); assert.equal((await hears('walk 0.9, stop 0.6')).length, 0, 'nothing out of a walk'); assert.equal((await hears('run 0.8, back+run 0.6')).length, 1, 'a skid'); assert.equal((await hears('hold crouch, wait 0.4, drop crouch, wait 0.3')).length, 2, 'down and up again')
  list.length = 0; const { far } = g.state; far.crouching = true; await s.api.tick(20); far.crouching = false; await s.api.tick(20); assert.equal(list.length, 0); await clean(s)
})

test('a beam that she does not fit under: both hands on it, bent, and eyes below it; one that she only has to duck for gets none, nor do stairs', async () => {
  const s = await lawn(`g.box({ pos: [0, 1.11, 8], size: [4, 0.26, 0.26], body: 'static' }); g.box({ pos: [20, 1.55, 8], size: [4, 0.3, 0.26], body: 'static' }); g.box({ pos: [30, 1.32, 8], size: [4, 0.24, 0.26], body: 'static' }); g.box({ pos: [40, 1.42, 8], size: [4, 0.24, 0.26], body: 'static' })\n${STAIRS.replaceAll('flight(', 'flight(100 + ').replace('const flight(100 + ', 'const flight(')}`), { h } = s, hands = (f) => f.held.handL && f.held.handR
  const { frames } = await film(s, 'sprint 2'), end = frames.at(-1); assert.ok(hands(end), 'hands on it'); assert.ok(end.joints[3][1] > 0.9 && end.joints[3][1] < 1.3 && Math.abs(end.joints[3][2] - 7.87) < 0.16, `${end.joints[3]}`); assert.ok(h._look.springs.eyes.y < 0.8 && end.joints[2][1] < 1.45)
  for (const x of [20, 30, 40, 100, 120]) for (const keys of ['run 2', 'sprint 1.5']) { await put(s, x); await s.run(0.4); let up = 0; const palms = () => h._look.habits.all.find((q) => q.name === 'palms').share; const { frames: under } = await film(s, keys, { take: () => { up = Math.max(up, palms()); return false } }); assert.ok(up < 0.3 && !under.some(hands), `${keys} at ${x}: hands up by ${up.toFixed(2)}`); assert.ok(h.pos.z > 9, 'under the others and up the stairs she goes on') } await clean(s)
})

test('one thing leads to another: a slide as a dash ends, a leap out of the slide; in time, and never the same twice, it keeps the speed for a second, rings higher each time, and is never faster than 1.15 of a sprint', async () => {
  const s = await lawn(), { h } = s; let rings = []; h.on('perfect', (n) => rings.push(n)); const SPRINT = 8.25, does = async (keys) => { await put(s); await run(s, 'sprint 1.2'); rings = []; return run(s, `sprint 0.02, ${keys}`) }, still = (rows, v) => rows.filter((r) => r.v > v && r.move !== 'dash').length / 60
  const one = await does('dash 0.1, sprint 0.07, crouch 0.3, sprint 1.6'); assert.deepEqual(rings, [1]); assert.ok(still(one, 1.05 * SPRINT) > 0.6 && Math.abs(one.at(-1).v - SPRINT) < 0.01, `${still(one, 1.05 * SPRINT).toFixed(2)} s above 1.05 sprints`)
  const late = await does('dash 0.1, sprint 0.4, crouch 0.3, sprint 1.2'); assert.deepEqual(rings, [], 'too late'); assert.ok(still(late, 1.05 * SPRINT) < 0.35, `${still(late, 1.05 * SPRINT)}`)
  await does('crouch 0.3, sprint 0.05, crouch 0.3, sprint 0.05, crouch 0.3, sprint 0.05'); assert.deepEqual(rings, [], 'the same again is no chain')
  const long = await does(Array(3).fill('dash 0.1, sprint 0.07, crouch 0.25, jump 0.1, until land, sprint 0.03').join(', ')); assert.deepEqual(rings.slice(0, 5), [1, 2, 3, 4, 5]); assert.ok(least(long.map((r) => r.v)) > 0.99 * SPRINT && most(long.filter((r) => r.move !== 'dash').map((r) => r.v)) < 1.1501 * SPRINT, `${least(long.map((r) => r.v))}`)
  // Without the sprint button nobody asked for speed; whoever is steered by today's numbers has none of it.
  await put(s); await run(s, 'run 1.2'); rings = []; await run(s, 'run 0.02, dash 0.1, run 0.07, crouch 0.3, run 0.3'); assert.deepEqual(rings, [], 'without sprint'); await clean(s)
  const c = await lawn('', { hero: "skills: true, handling: 'crisp'" }), all = []; c.h.on('perfect', (n) => all.push(n)); await run(c, 'sprint 1, dash 0.1, sprint 0.07, crouch 0.3, sprint 0.3'); assert.deepEqual(all, []); await clean(c)
})

test('ground too steep to walk on is a wall: at its foot she stands before it and not in it, and higher up she slides down on her seat; no foot runs on the spot, at no end of the valley and in no corner', async () => {
  const s = await lawn(`;[52, 56, 60, 64, 72].forEach((a, i) => { const d = 8 / Math.tan(a * Math.PI / 180); g.ramp({ pos: [i * 20, 4, d / 2], size: [8, 8, d] }) }); g.box({ pos: [100, 1.5, 1], size: [6, 3, 1], round: 0 }); g.box({ pos: [101.4, 1.5, 0.1], size: [2, 3, 1], rot: 0.98, round: 0 }); g.box({ pos: [100.9, 0.35, -1.2], size: [0.5, 0.7, 0.5], round: 0 })`), h = s.g.player.entity, said = []
  // On the spot: his legs say so many metres a second, and he does not get on by a third of that.
  const spot = async (what, way, seconds = 1) => { const p = h.pos.clone(), l = await run(s, `turn ${way}, run ${seconds}`), v = l.reduce((a, r) => a + r.v, 0) / l.length; if (v > 0.5 && Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < v * seconds * 0.33) said.push(`${what}: at ${v.toFixed(1)} m/s he goes ${Math.hypot(h.pos.x - p.x, h.pos.z - p.z).toFixed(2)} m, ${h.motion.name}`); return v }
  for (const [i, a] of [52, 56, 60, 64, 72].entries()) {
    const d = 8 / Math.tan(a * Math.PI / 180); for (const push of ['run', 'sprint', 'walk']) { await put(s, i * 20, 0.02, -3); await run(s, `turn 0, ${push} 1.5`); const v = await spot(`${push} at ${a} degrees`, 0); assert.ok(v < 0.1 && h.pos.z < -0.15, `${push}, ${a} degrees: he stands at ${h.pos.z.toFixed(2)}, ${v.toFixed(1)} m/s`) }
    await put(s, i * 20, 0, -3); h.pos.set(i * 20, 9, d * 0.65); h.vel.set(0, 0, 0); h._snap(); const l = await run(s, 'stop 2.2'); if (a < 70) assert.ok(l.filter((r) => r.move === 'hill_slide').length > 15, `${a} degrees: ${moves(l)}`); assert.ok(h.pos.y < 0.1 && h.pos.z < 0 && h.grounded, `${a} degrees: he ends at ${h.pos.toArray()}`)
  }
  // In a corner whose walls stand aslant, with something low beside it.
  for (let k = 0; k < 24; k++) for (const [x, z] of [[99.6, -0.6], [100.3, -1.2]]) { await put(s, x, 0.02, z); await run(s, `turn ${k * 15}, run 0.4`); await spot(`corner from ${x}, ${z}, ${k * 15} degrees`, k * 15, 0.6) }
  assert.deepEqual(said, []); await clean(s)
  // All round the valley of the Playground.
  const { s: y } = await yard('stairs'), { g } = y, e = g.player.entity, L = g.physics.land, bad = []; for (let k = 0; k < 20; k++) {
    const a = k / 20 * 6.2832 + 0.03, x = Math.sin(a), z = Math.cos(a); y.g.player.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [] }); e.vel.set(0, 0, 0); e.pos.set(x * 72, Math.max(L.height(x * 72, z * 72), g.water?.height?.(x * 72, z * 72) ?? -99) + 0.1, z * 72); e._snap(); await y.tick(20); g.player.input.set({ dir: { x, z } }); await y.tick(400)
    let v = 0; const p = e.pos.clone(); for (let n = 0; n < 60; n++) { await y.tick(1); v += Math.hypot(e.vel.x, e.vel.z) / 60 } const far = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (v > 0.5 && far < v * 0.33) bad.push(`${(a * 57.3).toFixed()} degrees: ${v.toFixed(1)} m/s, ${far.toFixed(2)} m`)
  }
  assert.deepEqual(bad, []); await clean(y)
})
