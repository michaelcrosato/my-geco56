// The body: poses on flat arrays, ways of going by footfall, joins over leaps, poses by hand, and the order in which the poser puts them
// together. Everything runs in this process, without a browser (tools/bare.mjs). To see it: node tools/strip.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { film, yard } from '../tools/strip.mjs'

const CLIPS = ['idle_calm', 'walk_cautious', 'walk_relaxed', 'walk', 'walk_happy', 'rifle_run', 'run_woman', 'run', 'sprint', 'crouch', 'crouch_walk', 'jump', 'jump_ninja', 'fall', 'freefall', 'land', 'roll', 'attack', 'wave', 'throw', 'climb', 'backflip', 'die', 'sit_idle']
/** A woman whom keys steer, a goblin and a knight on a lawn, drawn by the new look, and the parts of it by name. */
const lawn = async (tool) => {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); g.state.all = ['adventurer_f', 'goblin', 'knight_dark'].map((n: string, i: number) => g.character(n, { pos: [i * 4, 0], ...(i ? {} : { control: true, camera: { mode: 'third', yaw: 0 } }) })); g.state.hero = g.state.all[0]`, {
    config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { quality: 'high', ...tool },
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
  const s = await lawn(), K = globalThis.__body, { B } = K, worst = { drift: [0], bob: [0], knee: [0], under: [0], jump: [0], next: [0], kink: [0] }
  const angle = (P, a) => { const u = [0, 1, 2].map((j) => P[a * 3 + j] - P[a * 3 + 3 + j]), v = [0, 1, 2].map((j) => P[a * 3 + 6 + j] - P[a * 3 + 3 + j]); return Math.acos(Math.max(-1, u.reduce((n, x, j) => n + x * v[j], 0) / Math.hypot(...u) / Math.hypot(...v))) * 57.3 }, note = (k, v, what) => { if (v > worst[k][0]) worst[k] = [v, what] }
  for (const h of s.all) {
    const L = h._look, { body, pose: p } = L, k = Math.sqrt(body.size.hip / 0.932), size = body.size.hip / 0.932
    for (const way of [0, 45, 90, 135, 180, -90]) for (let v = 0.3; v <= 8.4; v += way ? 1.35 : 0.27) {
      const legs = new K.Legs(body, (n) => L.clips.get(n)), V = v * k, pace = K.stepsAt(V, h.height), long = V * 2 / pace, a = way / 57.3, F = 120, X = [[], []], Z = [[], []], hips = [], poses = [], tag = `${h.modelName} at ${V.toFixed(2)} m/s, ${way} degrees`; legs.lay(p, V, V, pace, 0, a)
      for (let f = 0; f < F; f++) { legs.lay(p, V, V, pace, f / F, a); p.stand(); const { P } = p; hips.push(P[1]); for (const q of [B.thighL, B.thighR]) note('knee', angle(P, q), tag); [B.toeL, B.toeR].forEach((t, q) => { const r = (f / F + q / 2) % 1; if (r < legs.go.stand) { X[q].push(P[t * 3] + Math.sin(a) * long * r); Z[q].push(P[t * 3 + 2] + Math.cos(a) * long * r) } note('under', body.toe - P[t * 3 + 1], tag) }); poses.push(Float32Array.from(P)) }
      for (const q of [0, 1]) note('drift', Math.hypot(span(X[q]), span(Z[q])) / size, tag); note('bob', span(hips) / size, tag)
      // What the speed of his hips changes by from one sixtieth of a second to the next: a foot that comes down does not stop them short.
      const n = Math.max(1, Math.round(pace)), sixtieths = n / pace; for (let f = 0; f < F; f++) note('kink', Math.abs(hips[(f + n) % F] - 2 * hips[f] + hips[(f + F - n) % F]) / sixtieths ** 2 / size, tag)
      // From one picture to the next no joint goes faster than a sprinter's foot does, and the round closes.
      for (let f = 0; f < F; f++) for (let i = 0; i < 22; i++) note('jump', far(place(poses[f], i), place(poses[(f + 1) % F], i)) * F * pace / 2 / k, `${tag}, joint ${i}`)
      // A little faster is a little different, unless he changes from walking to running.
      if (!way) { const like = legs.lay(p, V + 0.02, V + 0.02, K.stepsAt(V + 0.02, h.height), 0.3, a); p.stand(); if (!like) for (let i = 0; i < 22; i++) note('next', far(place(p.P, i), place(poses[Math.round(0.3 * F)], i)) / size, `${tag}, joint ${i}`) }
    }
  }
  const say = Object.entries(worst).map(([k, [v, what]]) => `${k} ${v.toFixed(3)} (${what})`).join('; '); console.log(say)
  assert.ok(worst.drift[0] < 0.06, `a foot that is down drifts: ${say}`); assert.ok(worst.bob[0] < 0.14, `hips: ${say}`); assert.ok(worst.knee[0] < 178, `knees: ${say}`); assert.ok(worst.under[0] < 0.004, `soles: ${say}`); assert.ok(worst.jump[0] < 24, `a leap in the round: ${say}`); assert.ok(worst.next[0] < 0.03, `a leap between speeds: ${say}`); assert.ok(worst.kink[0] < 0.035, `hips stop short: ${say}`)
  assert.deepEqual(s.errors(), []); await s.close()
})

/** Shows him whatever a record says, without any rules: each call is a step and a picture. */
function stage(h, dt = 1 / 60) {
  const K = globalThis.__body, L = h._look, notes = [new K.Note([]), new K.Note([])]; let tick = 1000, z = 0
  return (o, frames = 1) => { for (let i = 0; i < frames; i++) {
    const [was, q] = notes; notes.reverse(); tick++; const v = o.v ?? 0, first = was.body.move !== o.move, t = first ? o.t ?? 0 : was.body.t + 1 / 60; q.follow(was); q.tick = tick; q.still = false; q.on = o.on ?? 'ground'; q.going = v > 0; q.phase = first ? o.phase ?? 0 : (was.phase + K.stepsAt(v, h.height) / 120) % 1; q.vel.z = v; q.asked = v; q.vel.y = o.on === 'air' ? 8 - t * 23 : 0; z += v / 60; q.pos.z = z; q.landing = o.on === 'air' && t < 0.7 ? { t: 0.7 - t, y: 0, speed: 8 } : null
    K.show(q.body, o.name, o.move, t, o.seconds ?? Infinity, o.side ?? 0); L.flown = Math.min(1, Math.max(0, t - 1 / 60) / 0.7) /* else counted in the steps of the rules */; L.frame(was, q, 1, dt, 1) } }
}
const move = (look, more = {}) => ({ of: 'go', say: '', like: 'stand', look, ...more })
/** All kinds of things that he can do. */
const DOES = {
  still: { name: 'go', move: move({}) }, tiptoe: { name: 'go', move: move({}), v: 0.5 }, walk: { name: 'go', move: move({}), v: 1.6 }, jog: { name: 'go', move: move({}), v: 3 }, run: { name: 'go', move: move({}), v: 5.5 }, sprint: { name: 'go', move: move({}), v: 8.25 }, crouch: { name: 'crouch', move: move({ clip: 'crouch' }) }, sneak: { name: 'crouch', move: move({ clip: 'crouch' }), v: 0.9 },
  roll: { name: 'roll', move: move({ clip: 'roll', cut: [0.4, 1], feet: 'free' }), seconds: 0.45, v: 6 }, jump: { name: 'jump', move: move({ clip: 'jump', by: 'rise', side: 'foot', hips: 'level' }), on: 'air', v: 5 }, double: { name: 'double', move: move({ stance: 'bound', side: 'foot' }), on: 'air', v: 5, side: 1 }, long: { name: 'long', move: move({ stance: 'stride', side: 'foot' }), on: 'air', v: 9 }, whirl: { name: 'whirl', move: move({ stance: 'whirl', side: 'turn', turn: { axis: 'y', rounds: -2, by: 1, even: true }, feet: 'free' }), seconds: 0.45, v: 5 }, fall: { name: 'fall', move: move({ clip: 'freefall' }), on: 'air', v: 3 }, somersault: { name: 'triple', move: move({ stance: 'flip', turn: { axis: 'x', rounds: 1, from: 0.1, by: 0.9 } }), on: 'air', v: 6 },
  skid: { name: 'skid', move: move({ stance: 'skid', side: 'turn' }), v: 4 }, belly: { name: 'belly', move: move({ stance: 'belly', feet: 'free' }), on: 'down', v: 7 }, wall: { name: 'wall_slide', move: move({ stance: 'wall_slide' }), on: 'hold' }, climb: { name: 'ladder', move: move({ clip: 'climb' }), on: 'hold' }, blow: { name: 'cut', move: move({ clip: 'attack' }), seconds: 0.8 }, sits: { name: 'sit', move: move({ clip: 'sit_idle' }) },
}

test('joins: from everything he does into everything else, at four moments of it, hands and feet stay swift and never snap, and after a quarter of a second only the new move is left; nothing hurries whoever stands, strolls or crouches: there it takes four tenths', async () => {
  const s = await lawn(), { h, L } = s, { B } = globalThis.__body, ENDS = [B.handL, B.handR, B.footL, B.footR]; L.limbs.solve = L.springs.apply = () => {}
  const peaks = [], frames = [], sharp = [], left = [], names = Object.keys(DOES), seen = (P) => ENDS.map((i) => [0, 1, 2].map((j) => P[i * 3 + j] - P[j])), way = (a, b) => a.map((p, k) => far(p, b[k])); let n = 0, worst = [0], most_ = [0]
  for (const a of names) for (const b of names) if (a !== b) for (const at of [0, 0.25, 0.5, 0.75]) {
    const go = stage(h), from = DOES[a], to = { ...DOES[b], phase: (at + 0.3) % 1 }, tag = `${a} at ${at} into ${b}`; L.snap(); go({ ...from, phase: at, t: at * Math.min(from.seconds ?? 0.6, 0.6) }, 4); n++
    // Hands and feet as seen from the hips, picture by picture: what is shown, and how fast the new move by itself takes them.
    const own = (ago) => { L.lay(L.was, L.at, ago); L.was.stand(); return seen(L.was.P) }, X = [seen(L.pose.P)], last = /^(still|tiptoe|walk|crouch)$/.test(b) || a === 'crouch' ? 24 : 15; let peak = 0, snap = 0
    for (let f = 0; f < last; f++) { go(to); X.push(seen(L.pose.P)); const now = own(0), was = own(1 / 60), v = way(X.at(-1), X.at(-2)).map((d, k) => (d - far(now[k], was[k])) * 60); frames.push(...v); peak = Math.max(peak, ...v); if (f) snap = Math.max(snap, ...X.at(-1).map((p, k) => Math.hypot(...p.map((x, j) => x - 2 * X.at(-2)[k][j] + X.at(-3)[k][j])) * 3600)); if (f === last - 1) left.push(...way(X.at(-1), now)) }
    peaks.push(peak); sharp.push(snap); if (peak > worst[0]) worst = [peak, tag]; if (snap > most_[0]) most_ = [snap, tag]
  }
  const say = `${n} joins: hands and feet at most ${share(frames, 0.95).toFixed(1)} m/s faster than the new move in 95 of 100 pictures, at the peak of 95 of 100 joins ${share(peaks, 0.95).toFixed(1)}, at worst ${worst[0].toFixed(1)} (${worst[1]}); ${share(sharp, 0.95).toFixed(0)} m/s2 in 95 of 100, at worst ${most_[0].toFixed(0)} (${most_[1]}); after that ${(share(left, 0.95) * 100).toFixed(1)} cm are left`; console.log(say)
  assert.ok(share(frames, 0.95) < 12 && share(peaks, 0.95) < 24 && worst[0] < 50, say); assert.ok(share(sharp, 0.95) < 2500 && most_[0] < 3000, say); assert.ok(share(left, 0.95) < 0.05, say); assert.deepEqual(s.errors(), []); await s.close()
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
  // A join begins with the first picture after a leap, which one rate shows a sixtieth of a second before the other: for that long a foot may be a step of its own apart.
  for (const k in off) assert.ok(off[k][0] < (k === '30' ? 0.1 : 0.065) && off[k][1] < 0.4, say); for (const k in uneven) assert.ok(uneven[k][0] < 0.01 && uneven[k][1] < (k === '144' || k === 'slow' ? 0.45 : 0.75), say)
})

test('where a hand is by the rules alone is the same whoever draws him and how often: drawn, not drawn, at 144 pictures a second', async () => {
  const KEYS = 'wait 0.1, walk 0.5, run 0.4, use 0.2, jump 0.3, until land, crouch+stroll 0.4, attack 0.3, stop 0.2', runs = {}
  for (const [name, o] of Object.entries({ 60: { fps: 60 }, none: { fps: 60, none: true }, 144: { fps: 144 } })) {
    const s = await lawn(), list = []; s.g.update(() => { for (const n of ['right', 'left', 'head', 'foot_l']) list.push(s.h.part(n).toArray().join()) }); if (o.none) for (const c of s.all) c._look.frame = () => {}; await film(s, KEYS, o); runs[name] = list; assert.deepEqual(s.errors(), []); await s.close()
  }
  assert.ok(runs.none.length > 500 && new Set(runs.none).size > 400); for (const k of ['60', '144']) { const i = runs[k].findIndex((x, i) => x !== runs.none[i]); assert.equal(i, -1, `${k}: step ${i >> 2} has ${runs[k][i]} for ${runs.none[i]}`) }
})

test('the head comes round with the shoulders through a blow, a narrow passage, a change of climbing direction and a half-turn', async () => {
  const { s } = await yard('squeeze'), { g } = s, h = g.player.entity, Y = g.state.yard
  const head = h._look.body.bones[5], a = h.quat.clone(), b = a.clone()
  for (const [id, move] of [['squeeze', 'squeeze'], ['cliff', 'climb'], ['drill', 'stagger'], ['lower', 'let_go']]) {
    Y.begin(Y.start(id)); await s.run(0.4)
    let done = false, met = false, most = 0
    Y.show(id).then(() => { done = true })
    for (let i = 0; !done && i < 600; i++) {
      await s.tick(1); s.frame(1 / 60, 0)
      if (h.motion.name === move) met = true
      head.getWorldQuaternion(b)
      if (i > 1) most = Math.max(most, a.angleTo(b))
      a.copy(b)
    }
    assert.ok(done && met && most < 0.8, `${id}, head turned ${(most * 180 / Math.PI).toFixed(1)} degrees in one picture`)
  }
  assert.deepEqual(s.errors(true), []); await s.close()
})

test('hands and knees stay continuous approaching a crate or latch, even on a redraw during a turn', async () => {
  const { s } = await yard('carry'), { g } = s, h = g.player.entity, Y = g.state.yard
  const bones = h._look.body.bones, at = h.pos.clone(), hip = at.clone()
  for (const id of ['carry', 'locked', 'lower']) {
    Y.begin(Y.start(id)); await s.run(0.4)
    const joints = id === 'lower' ? [] : [8, 9, 12, 13, 15, 19], last = joints.map(() => at.clone())
    let done = false, turned = 0, carried = 0, t = 0
    Y.show(id).then(() => { done = true })
    for (let i = 0; !done && i < 1440; i++) {
      t += 60 / 144
      if (t >= 1 - 1e-6) { await s.tick(1); t = Math.max(0, t - 1) }
      s.frame(1 / 144, t)
      bones[0].getWorldPosition(hip)
      for (const [j, bone] of joints.entries()) {
        bones[bone].getWorldPosition(at).sub(hip)
        if (i) assert.ok(at.distanceTo(last[j]) < 0.16, `${id} joint ${bone} jumped ${Math.round(at.distanceTo(last[j]) * 100)} cm at frame ${i}`)
        last[j].copy(at)
      }
      const e = h.cues.now.load?.e._ob, pose = h.pivot.quaternion.clone()
      if (Math.abs(pose.y) > 0.3) turned++
      if (!e && Math.abs(pose.y) <= 0.3) continue
      const from = e?.position.clone(), turn = e?.quaternion.clone()
      s.frame(0.001, t)
      assert.ok(pose.equals(h.pivot.quaternion), `${id} changed heading on redraw of frame ${i}`)
      if (e) {
        carried++
        assert.ok(e.position.equals(from) && e.quaternion.equals(turn), `${id} moved the load on redraw of frame ${i}`)
      }
    }
    assert.ok(done && (id === 'carry' ? carried > 200 : id === 'locked' || turned > 0))
  }
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('the same roll clears the floor by the same amount whichever member of a skeleton family was made first', async () => {
  const measure = async (names) => {
    const s = await bare(`g.plane({ size: 200 }); g.state.all = ${JSON.stringify(names)}.map((name, i) => g.character(name, { pos: [5 * i, 0], skills: true }))`, { config: "assets: ['roll']", tool: { quality: 'high' } })
    await s.run(0.2)
    const heights = {}
    for (const h of s.g.state.all) {
      const L = h._look, T = L.clips.get('roll'), p = L.pose
      heights[h.modelName] = [0.28, 0.32, 0.35, 0.37, 0.4, 0.46, 0.52].map((t) => {
        L.record(T, t); const y = p.P[1]; L.clear(p, L.at)
        return Math.round(1e4 * (p.P[1] - y))
      })
    }
    assert.deepEqual(s.errors(), []); await s.close()
    return heights
  }
  const models = ['adventurer_f', 'toy_knight', 'goblin', 'knight_m', 'toon_teddy_hiphop'], first = await measure(models)
  assert.deepEqual(await measure(models.reverse()), first)
  assert.ok(Math.max(...first.toy_knight) > 8000 && Math.max(...first.adventurer_f) < 1500)
})

test('poses by hand fit a woman, a goblin and a knight: hands and feet are where they say, soles over the ground, elbows and knees bent their own way, and the mirror turns left into right', async () => {
  const s = await lawn(), { B, STANCES, Posture, strike, Note } = globalThis.__body, other = (i) => i < 6 ? i : i < 10 ? i + 4 : i < 14 ? i - 4 : i < 18 ? i + 4 : i - 4
  for (const h of s.all) for (const name in STANCES) for (const beat of name === 'pound' ? ['turn', 'drop'] : ['']) for (const u of [0, 0.4, 1]) {
    const { pose: p, body } = h._look, { size } = body, q = new Note([]), what = `${h.modelName}, ${name}${beat && ':' + beat} at ${u}`; q.body.beat = beat; q.body.t = u; q.vel.y = 6 - 12 * u; q.landing = { t: 0.02, y: 0, speed: 6 }
    const lay = (mirrored) => { const o = new Posture().begin(mirrored); STANCES[name](o, size, q, u); strike(p, o, true); p.stand(); return [o, Float32Array.from(p.P), Float32Array.from(p.G)] }, [twin, M] = lay(true), [o, P, G] = lay(false)
    for (let i = 0; i < 22; i++) { assert.ok([0, 1, 2].every((j) => Number.isFinite(P[i * 3 + j])) && Math.abs(Math.hypot(...G.subarray(i * 4, i * 4 + 4)) - 1) < 1e-3, what); const m = place(M, other(i)); assert.ok(far([-m[0], m[1], m[2]], place(P, i)) < 2e-3, `${what}: joint ${i} in the mirror is ${(far([-m[0], m[1], m[2]], place(P, i)) * 100).toFixed(1)} cm off`) } assert.equal(twin.part, o.part)
    // Hands are fields 4 and 5 of a posture, feet 8 and 9: a limb is there, or stretched towards it, before all of him is turned over (18).
    if (o.set[18]) { o.set[18] = 0; strike(p, o, true); p.stand(); P.set(p.P) }
    for (const [k, a, up] of [[4, B.armL, 0], [5, B.armR, 0], [8, B.thighL, body.ankle], [9, B.thighR, body.ankle]]) if (o.set[k]) { const to = [o.v[k * 3], o.v[k * 3 + 1] + up, o.v[k * 3 + 2]], A = place(P, a), E = place(P, a + 2), long = far(A, place(P, a + 1)) + far(place(P, a + 1), E), off = far(E, to); assert.ok(off < 0.012 || far(A, to) > long * 0.99 && off < 0.35 * size.hip, `${what}: limb ${k} is ${(off * 100).toFixed(1)} cm from its place`) }
    if (/skid|rail|push/.test(name)) for (const i of [B.toeL, B.toeR]) assert.ok(P[i * 3 + 1] > body.toe - 0.035 * size.hip, `${what}: a foot is ${((body.toe - P[i * 3 + 1]) * 100).toFixed(1)} cm under the ground`)
  }
  assert.deepEqual(s.errors(), []); await s.close()
})

test('where the rules put him somewhere at once, or turn him about in one step, he is drawn on his way there', async () => {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); g.box({ pos: [0, 1.45, 6.6], size: [6, 2.9, 3] }); g.state.hero = g.character('adventurer_f', { pos: [0, 0], skills: true, control: true, camera: { mode: 'third', yaw: 0 } })`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { quality: 'high' } }), h = s.g.state.hero
  const leaps = (l, of) => most(l.slice(1).map((x, i) => far(of(x), of(l[i])))), hips = (x) => x.joints[0], root = (x) => x.at
  const edge = (await film(s, 'wait 0.1, run 0.5, jump 0.3, until hang, stop 0.3')).frames.filter((x) => x.t > 0.7); assert.equal(h.doing, 'hang'); assert.ok(leaps(edge, root) > 0.35, 'the rules put him under an edge at once'); assert.ok(leaps(edge, hips) < 0.2 && leaps(edge, hips) < 0.5 * leaps(edge, root), `his hips go ${leaps(edge, hips).toFixed(2)} m from one picture to the next`)
  h.skills.stop(); h.pos.set(20, 0, 0); h.vel.set(0, 0, 0); h._snap(); h.steers = false; await film(s, 'wait 0.6'); h.yaw = Math.PI; const ahead = (x) => { const [a, b] = [x.joints[7], x.joints[8]]; return Math.atan2(b[2] - a[2], a[0] - b[0]) }, about = (await film(s, 'wait 0.6')).frames, way = about.map(ahead), turned = way.map((a, i) => i ? Math.abs(Math.atan2(Math.sin(a - way[i - 1]), Math.cos(a - way[i - 1]))) : 0)
  assert.ok(most(turned) < 0.75, `his hips turn ${most(turned).toFixed(2)} radians from one picture to the next`); assert.ok(Math.abs(Math.abs(way.at(-1)) - Math.PI) < 0.35, `he looks the other way in the end: ${way.at(-1)}`); assert.deepEqual(s.errors(), []); await s.close()
  // Over the edge: whoever has no recording of his own for it, a toy, stands on the top in the end as well, and not in it.
  for (const who of ['goblin', 'toy_knight']) {
    const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); g.box({ pos: [0, 1.35, 6], size: [6, 2.7, 3] }); g.state.hero = g.character('${who}', { pos: [0, 0], skills: true, control: true, camera: { mode: 'third', yaw: 0 } })`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { quality: 'high' } }), hip = s.g.state.hero._look.body.size.hip * s.g.state.hero._look.pose.at[5]
    const { frames } = await film(s, 'run 0.55, jump 0.3, run 1'), pulls = frames.findLastIndex((f) => f.move === 'pull_up'), after = frames.slice(pulls - 6); assert.ok(pulls > 0 && after.length > 20, `${who} does not pull himself up`); for (const f of after) assert.ok(f.at[1] < 2.6 || f.joints[0][1] - 2.7 > 0.25 * hip, `${who}, ${f.t.toFixed(2)} s, ${f.move}: his hips are ${((f.joints[0][1] - 2.7) * 100).toFixed(0)} cm over the top`); assert.deepEqual(s.errors(), []); await s.close()
  }
})

test('over stairs and up a ramp hips go evenly at any number of pictures a second, and feet come down on the treads', async () => {
  const s = await bare(`void ['adventurer_f', 'goblin', 'knight_dark']; g.plane({ size: [40, 0, 80], mat: 'olive' }); for (let i = 0; i < 16; i++) for (const z of [1.15 + i * 0.3, 12.45 - i * 0.3]) g.box({ pos: [0, 0.085 * (i + 1), z], size: [4, 0.17 * (i + 1), 0.3] }); g.box({ pos: [0, 1.36, 6.8], size: [4, 2.72, 2] }); g.ramp({ pos: [10, 2.5, 8], size: [6, 5, 10] }); g.box({ pos: [10, 2.5, 23], size: [6, 5, 20] })`, { config: `controls: ['jump', 'sprint'], assets: ${JSON.stringify([...CLIPS, 'adventurer_f', 'goblin', 'knight_dark'])}`, tool: { quality: 'high' } })
  const tread = (z) => 0.17 * Math.max(0, Math.min(16, Math.floor((z - 1) / 0.3) + 1, Math.floor((12.6 - z) / 0.3) + 1)); let jolt = 0, deep = 0, high = 0, bend = 0, grazes = 0, all = 0
  const jolts = (y, n) => { let most = 0; for (let i = n; i + n < y.length; i++) most = Math.max(most, Math.abs(y[i + n] - 2 * y[i] + y[i - n])); return most }
  for (const who of ['adventurer_f', 'goblin', 'knight_dark']) for (const [keys, fps] of [['run 2.4, stop 0.4', 60], ['run 1.9, stop 0.5', 144], ['walk 4.5, stop 0.5', 60]]) {
    const h = s.g.state.hero = s.g.character(who, { pos: [0, 0.01, 0], control: true, camera: { mode: 'third', yaw: 0 } }), L = h._look, sole = L.body.toe * Math.hypot(...L.pose.at.slice(4, 7)); await s.run(0.2); const { frames } = await film(s, keys, { fps }), y = frames.map((x) => x.joints[0][1]), n = Math.round(fps / 60)
    // What the speed of his hips changes by within a sixtieth of a second, in metres of the picture after.
    jolt = Math.max(jolt, jolts(y, n))
    for (const x of frames) for (const [ball, held] of [[13, x.held.footL], [14, x.held.footR]]) { const [, at, z] = x.joints[ball], over = at - sole, under = Math.min(tread(z - 0.02), tread(z + 0.02)) - over; all++; if (under > 0.02) grazes++; if (held) { deep = Math.max(deep, under); high = Math.max(high, over - tread(z)) } }
    s.g._remove(h, true)
  }
  s.g.state.hero = s.g.character('adventurer_f', { pos: [10, 0.01, -8], control: true, camera: { mode: 'third', yaw: 0 } }); await s.run(0.2); /* The view has to find him first. */ bend = jolts((await film(s, 'wait 0.3, sprint 3')).frames.slice(12).map((x) => x.joints[0][1]), 1)
  console.log(`stairs: hips change their way by ${(jolt * 100).toFixed(1)} cm a picture at most, balls that are held ${(deep * 100).toFixed(1)} cm in a tread, or ${(high * 100).toFixed(1)} cm over it as they come down; ${grazes} of ${all} graze an edge on their way; at a sprint up a ramp ${(bend * 100).toFixed(1)}`); assert.ok(jolt < 0.055 && bend < 0.055 && deep < 0.01 && high < 0.1 && grazes < 0.005 * all, 'stairs'); assert.deepEqual(s.errors(), []); await s.close()
})

test('each part of the body shows one thing: his legs go on under the work of a hand, a clip of play() lies over both, and a walk of a game\'s own stands for all walking', async () => {
  const s = await lawn(), { h, L } = s, { B } = globalThis.__body, go = stage(h), turns = (from, to) => Float32Array.from(L.pose.q.subarray(from * 4, to * 4 + 4)), off = (a, b) => most([...a].map((x, i) => Math.abs(x - b[i]))); L.limbs.solve = L.springs.apply = () => {}
  const after = (job, plays = []) => { L.snap(); const { frame } = L; L.frame = (b, n, ...r) => { n.job = job; n.plays = plays; return frame.call(L, b, n, ...r) }; go({ ...DOES.run, move: { ...DOES.run.move }, phase: 0.2 }, 30); L.frame = frame; return [turns(B.thighL, 21), turns(B.armR, B.handR), turns(B.armL, B.handL), turns(1, 3)] }
  const alone = after(), hand = { move: move({ clip: 'throw', part: 'arm' }), name: 'throw', t: 0.3, seconds: 1, beat: '', u: 0.3, side: 1, loop: false }, busy = after(hand), T = L.clips.get('throw'); assert.ok(off(alone[0], busy[0]) < 1e-3, 'legs go on'); assert.ok(off(alone[2], busy[2]) < 1e-3, 'the other arm swings on'); assert.ok(off(alone[1], busy[1]) > 0.2, 'the hand works')
  const waves = { clip: { name: 'universal/wave' }, t: 0.5, speed: 1, upper: 1, loop: false, ending: false, fadeIn: 0.1, fadeOut: 0.18 }, over = after(hand, [waves]); assert.ok(off(alone[0], over[0]) < 1e-3, 'legs go on under both'); assert.ok(off(busy[1], over[1]) > 0.1 && off(alone[2], over[2]) > 0.02, 'both arms belong to play()'); assert.ok(T)
  const legs = (v) => { L.snap(); go({ name: 'go', move: move({}), v }, 2); return L.all[0].legs.rows.map((r) => r.legs.map((l) => l.T.name.split('/').pop()).join('+')) }; assert.equal(legs(1).length, 7); h.opts.moves = { walk: 'walk_happy' }; assert.deepEqual(legs(1), ['walk_happy', 'rifle_run', 'run+run_woman', 'sprint']); h.opts.moves = { walk: 'walk_happy', run: 'sprint' }; assert.deepEqual(legs(4), ['walk_happy', 'sprint', 'sprint']); h.opts.moves = undefined; assert.equal(legs(1).length, 7)
  assert.deepEqual(s.errors(), []); await s.close()
})

test('what is over him and how he fares is seen: he ducks, crawls and lies as low as it takes, limps when he is hurt, holds his knees when he is out of breath, and dives along his path', async () => {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); [1.45, 1.2, 0.86, 0.6].forEach((y, i) => g.box({ pos: [i * 10, y + 0.25, 5], size: [6, 0.5, 2.4] })); g.state.hero = g.character('adventurer_f', { pos: [0, 0], skills: true, control: true, hp: 100, camera: { mode: 'third', yaw: 0 } })`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { quality: 'high' } }), h = s.g.state.hero
  const at = async (x) => { h.skills.stop(); h.pos.set(x, 0, 0); h.vel.set(0, 0, 0); h.yaw = 0; h._snap(); s.g.player.camera.yaw = 0; await film(s, 'stop 0.3') }, shown = {}
  for (const [i, roof, keys] of [[0, 1.45, 'run 1.6'], [1, 1.2, 'walk 4'], [2, 0.86, 'crouch+walk 9'], [3, 0.6, 'crouch+walk 14']]) {
    await at(i * 10); const { frames } = await film(s, keys, { fps: 30, take: (f) => f.at[2] > 3.4 && f.at[2] < 6.6 }); let deep = 0
    for (const f of frames) if (f.body) for (const { P } of f.body) for (let k = 0; k < P.length; k += 3) { const z = P[k + 2] + f.at[2], y = P[k + 1] + f.at[1]; if (z > 3.8 && z < 6.2) { deep = Math.max(deep, y - roof) } } shown[roof] = [deep, frames.at(-1).at[2]]
  }
  const mean = (l, of) => l.reduce((n, f) => n + of(f.joints), 0) / l.length, walks = (l) => ({ head: mean(l, (j) => j[2][1]), ahead: mean(l, (j) => j[2][2] - j[0][2]), steps: [11, 12].map((i) => most(l.map((f) => f.joints[i][2] - f.joints[0][2]))) }), knees = (f) => [[3, 9], [4, 10]].map(([a, b]) => far(f.joints[a], f.joints[b]))
  await at(40); const well = walks((await film(s, 'walk 3')).frames.slice(60)); h.hp = 15; await at(40); const ill = walks((await film(s, 'walk 3')).frames.slice(60)); h.hp = 100
  await at(50); const fresh = knees((await film(s, 'run 1, stop 1.2')).frames.at(-1)); await at(50); const worn = knees((await film(s, 'sprint 16, stop 1.4')).frames.at(-1)), rested = knees((await film(s, 'stop 9')).frames.at(-1))
  await at(60); const flight = (await film(s, 'sprint 0.8, jump 0.2, roll 0.1, until land')).frames.filter((f) => f.move === 'dive').slice(14, -4).map(({ joints: j }) => [j[2][2] - j[0][2], j[2][1] - j[0][1], Math.min(j[3][2], j[4][2]) - j[2][2], j[0][2] - Math.max(j[11][2], j[12][2])])
  for (const [roof, [deep, z]] of Object.entries(shown)) assert.ok(deep < 0.04 && z > 7, `under ${roof} m: his head is ${(deep * 100).toFixed(1)} cm in it, and he gets ${z.toFixed(1)} m far`)
  const uneven = (w) => Math.abs(w.steps[0] - w.steps[1]), say = JSON.stringify({ well, ill, fresh, worn, rested }); assert.ok(well.head - ill.head > 0.03 && ill.ahead > well.ahead + 0.1 && uneven(well) < 0.01 && uneven(ill) > 0.04, `hurt he is bent and limps, and who walks after a run walks: ${say}`)
  assert.ok(most(worn) < 0.3 && Math.min(...fresh, ...rested) > 0.38, `hands on his knees, and only while he is out of breath: ${say}`)
  assert.ok(flight.length > 8); for (const [head, up, hands, feet] of flight) assert.ok(head > 0.5 && Math.abs(up) < 0.25 && hands > 0.2 && feet > 0.7, `he lies in the air, hands first: ${flight.join(' | ')}`)
  assert.deepEqual(s.errors(), []); await s.close()
})

test('round the Playground and back, over grass, hill, chute and lip and under the beams: nobody bumps into anything, no hand or foot leaps, and no sole is in the ground', async () => {
  const { s } = await yard('ring'), { g } = s, I = g.player.input, real = I.set; g.state.hero = g.player.entity; I.set = function (o) { if (!o.dir || o.dir.x || o.dir.z || o.hold?.length) return real.call(this, o) /* film() lets go of the stick, the lap holds it */ }
  for (const back of [false, true]) {
    let over = false; void g.state.yard.lap(back).then(() => { over = true }); const { frames } = await film(s, 'wait 21.4'), found = []; assert.ok(!over && far(frames[0].at, frames.at(-1).at) < 40)
    for (let k = 12 /* he has just been put there */; k < frames.length; k++) {
      const [A, B, C] = [frames[k - 2], frames[k - 1], frames[k]].map((f) => f.joints), limbs = [3, 4, 11, 12], fast = most(limbs.map((j) => far(C[j].map((x, i) => x - C[0][i]), B[j].map((x, i) => x - B[0][i])) * 60)), jerk = most(C.map((c, j) => Math.hypot(...[0, 1, 2].map((i) => A[j][i] - 2 * B[j][i] + c[i])) * 3600)), f = frames[k], lost = frames[k - 1].v - f.v
      if (fast > 24 || jerk > (f.move === 'go' ? 1500 : 2000 /* a leap out of a landing turns twenty metres a second about */) || f.under > 0.01 || f.slip > 0.02 || lost > 1.2 && f.move === 'go') found.push(`${back ? 'back' : 'there'}, ${(f.t - frames[0].t).toFixed(2)} s, ${f.move}: ${fast.toFixed(0)} m/s, ${jerk.toFixed(0)} m/s2, ${(f.under * 100).toFixed(1)} cm under, slips ${(f.slip * 100).toFixed(1)} cm, loses ${lost.toFixed(1)} m/s`)
    } assert.deepEqual(found, []); while (!over) await s.run(0.2)
  } assert.deepEqual(s.errors(), []); await s.close()
})

test('flights end on the ground: after a hop, a fall from four and from ten metres and a crash, feet come down where the floor is, no knee goes into it, and nothing leaps', async () => {
  for (const [name, keys, high, fps = 60] of [['a hop', 'wait 0.2, jump 0.03, until land, stop 0.5', 0], ['a jump at a run', 'run 0.6, jump 0.3, until land, run 0.5', 0], ['four metres', 'run 0.62, stop 1.6', 4], ['four metres, rolling', 'run 1.6', 4], ['ten metres', 'run 0.6, stop 2', 10], ['a crash', 'run 0.4, jump 0.3, wait 0.1, crouch 0.2, until land, stop 0.8', 0], ['four metres on a quick screen', 'run 0.62, stop 1.6', 4, 144], ['a dash on a quick screen', 'run 0.5, jump 0.2, dash 0.1, until land, run 0.4, dash 0.2, stop 0.6', 0, 144]]) {
    const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); ${high ? `g.box({ pos: [0, ${high / 2}, 0], size: [6, ${high}, 6] });` : ''} g.state.hero = g.character('adventurer_f', { pos: [0, ${high}, 0], skills: true, control: true, camera: { mode: 'third', yaw: 0 } })`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block'], assets: ${JSON.stringify(CLIPS)}`, tool: { quality: 'high' } }), { frames } = await film(s, keys, { fps }); let flew = false
    for (let k = Math.round(fps / 5); k < frames.length; k++) {
      const [A, B, C] = [frames[k - 2], frames[k - 1], frames[k]].map((f) => f.joints), f = frames[k], fast = most([3, 4, 11, 12].map((j) => far(C[j].map((x, i) => x - C[0][i]), B[j].map((x, i) => x - B[0][i])) * fps)), jerk = most(C.map((c, j) => Math.hypot(...[0, 1, 2].map((i) => A[j][i] - 2 * B[j][i] + c[i])) * 60 * fps /* what the speed changes by, against a sixtieth of a second */)), low = most([9, 10].map((j) => f.at[1] - C[j][1])), say = `${name}, ${f.t.toFixed(2)} s, ${f.move}: ${fast.toFixed(0)} m/s, ${jerk.toFixed(0)} m/s2, a sole ${(f.under * 100).toFixed(1)} cm and a knee ${(low * 100).toFixed(1)} cm under the ground`
      flew ||= f.on === 'air'; assert.ok(fast < (name === 'a crash' ? 30 : 24) && jerk < (name === 'a crash' ? 3000 /* thirty metres a second, there and gone at once */ : 2200) && f.under < 0.01 && (f.on !== 'ground' || low < 0.02), say)
    } assert.ok(flew && frames.at(-1).on === 'ground', name); assert.deepEqual(s.errors(), []); await s.close()
  }
})

test('care goes to the played one, the six nearest and twelve more; a device that has to save gives everybody else less', async () => {
  const s = await lawn(), { careFor } = globalThis.__body, crowd = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, player: i === 20 ? {} : undefined })), way = (i) => i === 20 ? 50 : 1 + (i * 7 % 40) * 0.42, frame = (weak) => crowd.map((c, i) => careFor(c, way(i), weak)), count = (l) => [0, 1, 2, 3].map((k) => l.filter((x) => x === k).length)
  frame(false); const l = frame(false); assert.equal(l[20], 0, 'whom somebody plays, however far'); assert.deepEqual(count(l), [7, 12, 21, 0]); for (const [i, a] of l.entries()) for (const [j, b] of l.entries()) if (i !== 20 && j !== 20 && way(i) < way(j)) assert.ok(a <= b, 'nearer is not less')
  assert.deepEqual(count(frame(true)), [1, 6, 12, 21]); const few = crowd.slice(0, 4), out = () => few.map((c, i) => careFor(c, [2, 10, 22, 40][i], false)); out(); assert.deepEqual(out(), [0, 1, 2, 3]); await s.close()
})

test('what a frame costs, against a fixed sum of work: everything for one, less for those further away', async () => {
  const s = await lawn(), { h, L } = s, A = new Float32Array(4096), { mul } = globalThis.__body; const best = [1e9, 1e9, 1e9, 1e9]; let say = '', fine = false, one = 1e9; for (let i = 0; i < A.length; i++) A[i] = Math.sin(i)
  // Where others keep the machine busy just now it is measured again, a moment later, and of each the best counts: what is too dear stays too dear. With all cores at work one try in six is off by twice as much.
  for (let tries = 0; tries < 8 && !fine; tries++) {
    if (tries) await new Promise((r) => setTimeout(r, 200))
    const units = [], costs = {}, unit = () => { const t = performance.now(); for (let r = 0; r < 4; r++) for (let i = 0; i < 1022; i++) mul(A, i, A, i + 1, A, 1023); units.push(performance.now() - t) }, least = (l) => l.sort((a, b) => a - b)[l.length >> 4]
    for (const care of [0, 1, 2, 3]) { const l = costs[care] = []; for (let k = 0; k < 260; k++) { s.g.player.input.set({ dir: { x: Math.sin(k / 40), z: Math.cos(k / 40) }, hold: [], press: [] }); await s.api.tick(1); h._place(1); unit(); const t = performance.now(); for (let f = 1; f <= 16; f++) L.frame(h.cues.before, h.cues.now, f / 16, 1 / 960, care); if (k > 100) l.push((performance.now() - t) / 16) } }
    one = Math.min(one, least(units)); const got = best.map((x, c) => (best[c] = Math.min(x, least(costs[c]))) / one); say = `a frame costs ${got.map((x) => x.toFixed(2)).join(', ')} units of ${(one * 1000).toFixed(0)} us (4088 products of turns)`; console.log(say); fine = got[0] < 4.4 /* he who is played, with habits, holds and all his springs: 2 on a quiet machine */ && got[1] < 2.3 && got[2] < 0.65 && got[3] < 0.65
  }
  assert.ok(fine, say); await s.close()
})

test('a strip shows a move in seconds, without a browser, and says in numbers what an animator would find fault with', () => {
  const at = path.join(os.tmpdir(), `strip-${process.pid}`), run = (...a) => { const p = spawnSync(process.execPath, ['tools/strip.mjs', ...a], { cwd: path.join(import.meta.dirname, '..'), encoding: 'utf8' }); return p.stdout + p.stderr }
  try {
    const out = run('adventurer_f', 'run 0.3, jump 0.2', '--every', '6', '--out', `${at}-a.png`); assert.match(out, /hands and feet against the hips, m\/s: [\d.]+/); assert.match(out, /a foot that is held slips [\d.]+ cm/); assert.ok(fs.statSync(`${at}-a.png`).size > 20000)
    assert.match(run('goblin', '--gaits', '1.4,5.5', '--count', '4', '--out', `${at}-b.png`), /5\.5 m\/s, .* drift [\d.]+ cm, hips \d+ cm/); assert.match(run('goblin', '--stance', 'no_such'), /There is no stance "no_such"\.[^]*skid/); assert.match(run('goblin', 'walk 1, dance 2'), /"dance 2" is no part of a script/)
  } finally { for (const x of 'ab') fs.rmSync(`${at}-${x}.png`, { force: true }) }
})
