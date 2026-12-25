// The body: poses on flat arrays, ways of going by footfall, joins over leaps, poses by hand, and the order in which the poser puts them
// together. Everything runs in this process, without a browser (tools/bare.mjs). To see it: node tools/strip.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film } from '../tools/strip.mjs'

const CLIPS = ['idle_calm', 'walk_cautious', 'walk_relaxed', 'walk', 'walk_happy', 'rifle_run', 'run_woman', 'run', 'sprint', 'crouch', 'crouch_walk', 'jump', 'jump_ninja', 'fall', 'freefall', 'land', 'roll', 'attack', 'wave', 'throw', 'climb', 'backflip', 'die', 'sit_idle']
/** A woman whom keys steer, a goblin and a knight on a lawn, drawn by the new look, and the parts of it by name. */
const lawn = async (tool) => {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); g.state.all = ['adventurer_f', 'goblin', 'knight_dark'].map((n: string, i: number) => g.character(n, { pos: [i * 4, 0], ...(i ? {} : { control: true, camera: { mode: 'third', yaw: 0 } }) })); g.state.hero = g.state.all[0]`, {
    config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { motion: 'look', quality: 'high', ...tool },
    before: `import * as body from 'geco/char/motion/pose'\nimport * as gaits from 'geco/char/motion/gaits'\nimport * as stances from 'geco/char/motion/stances'\nimport { stepsAt } from 'geco/char/motion/drive'\nimport { Note, show } from 'geco/char/motion/cue'\nimport { careFor } from 'geco/char/motion/poser'\n;(globalThis as any).__body = { ...body, ...gaits, ...stances, stepsAt, Note, show, careFor }`,
  }), h = s.g.state.hero; h.wear('cape', false); return Object.assign(s, { h, all: s.g.state.all, L: h._look })
}
const most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), share = (l, k) => [...l].sort((a, b) => a - b)[Math.floor(l.length * k)], span = (l) => most(l) + most(l.map((x) => -x)), place = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

test('a pose of 22 bones is the pose that today\'s animator makes of the same clip, on every body, and comes back from the bones as it was written', async () => {
  const s = await lawn(); let turn = 0, off = 0
  for (const h of s.all) {
    const L = h._look, A = h.anim, { body, pose } = L, V = h.pos.constructor, root = h.pivot, at = (b) => root.worldToLocal(b.getWorldPosition(new V())); h._ob.position.set(0, 0, 0); h._ob.quaternion.identity()
    for (const clip of ['walk', 'roll', 'attack', 'climb', 'throw']) for (const k of [0, 0.31, 0.77]) {
      // At the pictures of the recording: between them the pose goes along a curve, today's along straight lines.
      const b = h._clip(clip), t = L.clips.get(clip), x = Math.round(k * (t.frames - 1)) / (t.frames - 1); A.actions.length = 0; A.base = [{ clip: { ...b, speed: 0, loop: false, phase: -1, name: '' }, w: 1 }]; A.idleT = x * b.dur; A.pose(); h._ob.updateMatrixWorld(true); const was = body.bones.map((o) => ({ p: at(o), q: o.getWorldQuaternion(o.quaternion.clone()) }))
      L.record(t, x); body.write(pose); h._ob.updateMatrixWorld(true); body.bones.forEach((o, i) => { turn = Math.max(turn, o.getWorldQuaternion(o.quaternion.clone()).angleTo(was[i].q) * 57.3); off = Math.max(off, at(o).distanceTo(was[i].p), at(o).distanceTo(new V(...place(pose.P, i)))) })
    }
  }
  assert.ok(turn < 0.6, `a bone is turned by ${turn.toFixed(2)} degrees`); assert.ok(off < 0.008, `a joint is ${(off * 1000).toFixed(1)} mm off`); assert.deepEqual(s.errors(), []); await s.close()
})

test('ways of going: at every speed, for every size and in every direction a foot that is down stands still by the pose alone, hips bob little, no knee locks, and nothing leaps', async () => {
  const s = await lawn(), K = globalThis.__body, { B } = K, worst = { drift: [0], bob: [0], knee: [0], under: [0], jump: [0], next: [0] }
  const angle = (P, a) => { const u = [0, 1, 2].map((j) => P[a * 3 + j] - P[a * 3 + 3 + j]), v = [0, 1, 2].map((j) => P[a * 3 + 6 + j] - P[a * 3 + 3 + j]); return Math.acos(Math.max(-1, u.reduce((n, x, j) => n + x * v[j], 0) / Math.hypot(...u) / Math.hypot(...v))) * 57.3 }, note = (k, v, what) => { if (v > worst[k][0]) worst[k] = [v, what] }
  for (const h of s.all) {
    const L = h._look, { body, pose: p } = L, k = Math.sqrt(body.size.hip / 0.932), size = body.size.hip / 0.932
    for (const way of [0, 45, 90, 135, 180, -90]) for (let v = 0.3; v <= 8.4; v += way ? 1.35 : 0.27) {
      const legs = new K.Legs(body, (n) => L.clips.get(n)), V = v * k, pace = K.stepsAt(V, h.height), long = V * 2 / pace, a = way / 57.3, F = 120, X = [[], []], Z = [[], []], hips = [], poses = [], tag = `${h.modelName} at ${V.toFixed(2)} m/s, ${way} degrees`; legs.lay(p, V, V, pace, 0, a)
      for (let f = 0; f < F; f++) { legs.lay(p, V, V, pace, f / F, a); p.stand(); const { P } = p; hips.push(P[1]); for (const q of [B.thighL, B.thighR]) note('knee', angle(P, q), tag); [B.toeL, B.toeR].forEach((t, q) => { const r = (f / F + q / 2) % 1; if (r < legs.go.stand) { X[q].push(P[t * 3] + Math.sin(a) * long * r); Z[q].push(P[t * 3 + 2] + Math.cos(a) * long * r) } note('under', body.toe - P[t * 3 + 1], tag) }); poses.push(Float32Array.from(P)) }
      for (const q of [0, 1]) note('drift', Math.hypot(span(X[q]), span(Z[q])) / size, tag); note('bob', span(hips) / size, tag)
      // From one picture to the next no joint goes faster than a sprinter's foot does, and the round closes.
      for (let f = 0; f < F; f++) for (let i = 0; i < 22; i++) note('jump', far(place(poses[f], i), place(poses[(f + 1) % F], i)) * F * pace / 2 / k, `${tag}, joint ${i}`)
      // A little faster is a little different, unless he changes from walking to running.
      if (!way) { const like = legs.lay(p, V + 0.02, V + 0.02, K.stepsAt(V + 0.02, h.height), 0.3, a); p.stand(); if (!like) for (let i = 0; i < 22; i++) note('next', far(place(p.P, i), place(poses[Math.round(0.3 * F)], i)) / size, `${tag}, joint ${i}`) }
    }
  }
  const say = Object.entries(worst).map(([k, [v, what]]) => `${k} ${v.toFixed(3)} (${what})`).join('; '); console.log(say)
  assert.ok(worst.drift[0] < 0.06, `a foot that is down drifts: ${say}`); assert.ok(worst.bob[0] < 0.14, `hips: ${say}`); assert.ok(worst.knee[0] < 178, `knees: ${say}`); assert.ok(worst.under[0] < 0.004, `soles: ${say}`); assert.ok(worst.jump[0] < 24, `a leap in the round: ${say}`); assert.ok(worst.next[0] < 0.03, `a leap between speeds: ${say}`)
  assert.deepEqual(s.errors(), []); await s.close()
})

/** Shows him whatever a record says, without any rules: each call is a step and a picture. */
function stage(h, dt = 1 / 60) {
  const K = globalThis.__body, L = h._look, notes = [new K.Note([]), new K.Note([])]; let tick = 1000, z = 0
  return (o, frames = 1) => { for (let i = 0; i < frames; i++) {
    const [was, q] = notes; notes.reverse(); tick++; const v = o.v ?? 0, first = was.body.move !== o.move, t = first ? o.t ?? 0 : was.body.t + 1 / 60; q.follow(was); q.tick = tick; q.still = false; q.on = o.on ?? 'ground'; q.going = v > 0; q.phase = first ? o.phase ?? 0 : (was.phase + K.stepsAt(v, h.height) / 120) % 1; q.vel.z = v; q.asked = v; q.vel.y = o.on === 'air' ? 8 - t * 23 : 0; z += v / 60; q.pos.z = z; q.landing = o.on === 'air' && t < 0.7 ? { t: 0.7 - t, y: 0, speed: 8 } : null
    K.show(q.body, o.name, o.move, t, o.seconds ?? Infinity, o.side ?? 0); L.frame(was, q, 1, dt, 1) } }
}
const move = (look, more = {}) => ({ of: 'go', say: '', like: 'stand', look, ...more })
/** All kinds of things that he can do. */
const DOES = {
  still: { name: 'go', move: move({}) }, tiptoe: { name: 'go', move: move({}), v: 0.5 }, walk: { name: 'go', move: move({}), v: 1.6 }, jog: { name: 'go', move: move({}), v: 3 }, run: { name: 'go', move: move({}), v: 5.5 }, sprint: { name: 'go', move: move({}), v: 8.25 }, crouch: { name: 'crouch', move: move({ clip: 'crouch' }) }, sneak: { name: 'crouch', move: move({ clip: 'crouch' }), v: 0.9 },
  roll: { name: 'roll', move: move({ clip: 'roll', cut: [0.4, 1], feet: 'free' }), seconds: 0.45, v: 6 }, jump: { name: 'jump', move: move({ clip: 'jump', by: 'rise', side: 'foot', hips: 'level' }), on: 'air', v: 5 }, double: { name: 'double', move: move({ clip: 'jump_ninja', by: 'rise', hips: 'level' }), on: 'air', v: 5, side: 1 }, fall: { name: 'fall', move: move({ clip: 'freefall' }), on: 'air', v: 3 }, somersault: { name: 'triple', move: move({ stance: 'tuck', turn: { axis: 'x', rounds: 1 } }), on: 'air', v: 6 },
  skid: { name: 'skid', move: move({ stance: 'skid', side: 'turn' }), v: 4 }, belly: { name: 'belly', move: move({ stance: 'belly', feet: 'free' }), on: 'down', v: 7 }, wall: { name: 'wall_slide', move: move({ stance: 'wall_slide' }), on: 'hold' }, climb: { name: 'ladder', move: move({ clip: 'climb' }), on: 'hold' }, blow: { name: 'cut', move: move({ clip: 'attack' }), seconds: 0.8 }, sits: { name: 'sit', move: move({ clip: 'sit_idle' }) },
}

test('joins: from everything he does into everything else, at four moments of it, hands and feet stay swift and never snap, and after a quarter of a second only the new move is left', async () => {
  const s = await lawn(), { h, L } = s, { B } = globalThis.__body, ENDS = [B.handL, B.handR, B.footL, B.footR]; L.limbs.solve = L.springs.apply = () => {}
  const peaks = [], frames = [], sharp = [], left = [], names = Object.keys(DOES), seen = (P) => ENDS.map((i) => [0, 1, 2].map((j) => P[i * 3 + j] - P[j])), way = (a, b) => a.map((p, k) => far(p, b[k])); let n = 0, worst = [0], most_ = [0]
  for (const a of names) for (const b of names) if (a !== b) for (const at of [0, 0.25, 0.5, 0.75]) {
    const go = stage(h), from = DOES[a], to = { ...DOES[b], phase: (at + 0.3) % 1 }, tag = `${a} at ${at} into ${b}`; L.snap(); go({ ...from, phase: at, t: at * Math.min(from.seconds ?? 0.6, 0.6) }, 4); n++
    // Hands and feet as seen from the hips, picture by picture: what is shown, and how fast the new move by itself takes them.
    const own = (ago) => { L.lay(L.was, L.at, ago); L.was.stand(); return seen(L.was.P) }, X = [seen(L.pose.P)]; let peak = 0, snap = 0
    for (let f = 0; f < 15; f++) { go(to); X.push(seen(L.pose.P)); const now = own(0), was = own(1 / 60), v = way(X.at(-1), X.at(-2)).map((d, k) => (d - far(now[k], was[k])) * 60); frames.push(...v); peak = Math.max(peak, ...v); if (f) snap = Math.max(snap, ...X.at(-1).map((p, k) => Math.hypot(...p.map((x, j) => x - 2 * X.at(-2)[k][j] + X.at(-3)[k][j])) * 3600)); if (f === 14) left.push(...way(X.at(-1), now)) }
    peaks.push(peak); sharp.push(snap); if (peak > worst[0]) worst = [peak, tag]; if (snap > most_[0]) most_ = [snap, tag]
  }
  const say = `${n} joins: hands and feet at most ${share(frames, 0.95).toFixed(1)} m/s faster than the new move in 95 of 100 pictures, at the peak of 95 of 100 joins ${share(peaks, 0.95).toFixed(1)}, at worst ${worst[0].toFixed(1)} (${worst[1]}); ${share(sharp, 0.95).toFixed(0)} m/s2 in 95 of 100, at worst ${most_[0].toFixed(0)} (${most_[1]}); after .25 s ${(share(left, 0.95) * 100).toFixed(1)} cm are left`; console.log(say)
  assert.ok(share(frames, 0.95) < 12 && share(peaks, 0.95) < 24 && worst[0] < 50, say); assert.ok(share(sharp, 0.95) < 2500 && most_[0] < 3000, say); assert.ok(share(left, 0.95) < 0.03, say); assert.deepEqual(s.errors(), []); await s.close()
})

test('at any number of pictures a second, and in slow motion, he is in the same pose at the same moment, and goes evenly', async () => {
  const KEYS = 'wait 0.2, run 0.9, jump 0.3, until land, run 0.4, left+run 0.5, stop 0.5', off = {}, uneven = {}, films = {}
  for (const [name, o] of Object.entries({ 60: { fps: 60 }, 30: { fps: 30 }, 144: { fps: 144 }, slow: { fps: 60, slow: 0.25 } })) {
    // Where a foot takes hold depends a little on when it is drawn; the pose under that must not.
    const s = await lawn(); s.L.limbs.solve = () => {}; films[name] = (await film(s, KEYS, o)).frames; assert.deepEqual(s.errors(), []); await s.close(); const e = await lawn(), all = (await film(e, 'wait 0.2, run 0.9', o)).frames; await e.close()
    // At an even run each picture is as far from the last one as those around it: hips in the world, and joints against them. Whoever shows steps instead of moments stands still on every second picture.
    const l = all.filter((x) => x.t > 0.7 && x.t < 1.08), way = (a, b, at) => at.reduce((n, i) => n + (i ? far(a.joints[i].map((v, k) => v - a.joints[0][k]), b.joints[i].map((v, k) => v - b.joints[0][k])) : far([a.at[0], 0, a.at[2]], [b.at[0], 0, b.at[2]])), 0)
    uneven[name] = [[0], [1, 2, 3, 4, 7, 8, 9, 10, 11, 12]].map((at) => { const d = l.slice(1).map((x, i) => way(x, l[i], at)); return most(d.slice(1, -1).map((v, i) => Math.abs(1 - 2 * v / (d[i] + d[i + 2])))) })
  }
  for (const name of ['30', '144', 'slow']) { const d = []; for (const x of films[name]) { const y = films[60].find((y) => Math.abs(y.t - x.t) < 1e-4); if (y) x.joints.forEach((p, i) => d.push(far(p, y.joints[i]))) } assert.ok(d.length > 300, `${name}: ${d.length} joints compared`); off[name] = [share(d, 0.95), most(d)] }
  const cm = (x) => (x * 100).toFixed(1), say = `off from 60 pictures a second, 95 of 100 joints and the worst, cm: ${Object.entries(off).map(([k, v]) => `${k} ${v.map(cm)}`).join('; ')}. Unevenness of hips and joints, in 100: ${Object.entries(uneven).map(([k, v]) => `${k} ${v.map(cm)}`).join('; ')}`; console.log(say)
  for (const k in off) assert.ok(off[k][0] < (k === '30' ? 0.1 : 0.06) && off[k][1] < 0.3, say); for (const k in uneven) assert.ok(uneven[k][0] < 0.01 && uneven[k][1] < (k === '144' || k === 'slow' ? 0.45 : 0.75), say)
})
