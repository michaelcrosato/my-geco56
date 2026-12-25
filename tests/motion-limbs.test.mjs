// Limbs that hold, and springs: feet on every ground, hands on places that stand still, move, turn and go round a corner, hand over hand,
// and the weight of a body. People are recorded clips, the walker obeys the numbers of drive.ts, and no page is needed (limbs-kit.mjs).
import test from './part.mjs'
import assert from 'node:assert/strict'
import { body, film, hand, I, judge, level, motion, on, slope, stairs, thing } from './limbs-kit.mjs'

const cm = (x) => `${(x * 100).toFixed(1)} cm`, V = (x, y, z) => ({ x, y, z }), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), most = (l) => l.reduce((a, b) => Math.max(a, b), 0)
/** How big somebody is against the flagship, by the height of his shoulders. */
const size = (who) => { const b = body(who); return b.rest.P[I.upperarm_l * 3 + 1] * b.fit / 1.418 }
const PEOPLE = ['adventurer_f', 'adventurer_m', 'goblin', 'knight_dark', 'ranger_f', 'toy_knight']
const ALL = 'stop 0.3, run 1.2, stop 0.8, stroll 1.5, walk 1.5, jog 1.2, run 1.2, sprint 1.5, stop 1', TURNS = 'stop 0.3, run 0.8, left+run 0.6, back+run 0.8, right+walk 1, stop 0.5, ahead+creep 0.15, stop 0.6, back+creep 0.05, stop 0.7, turn 100, creep 0.05, stop 0.6'

/** Feet: 2 cm in 95 of 100 footfalls, 4 at worst, half a centimetre while they are held, no sole under the ground, and on its place it is soon after it came down. runs: how often a leg may run out before its turn is over. */
async function feet(name, text, o, { slip = 0.02, worst = 0.04, off = 0.005, under = 0.015, rays, soon = 0.09, runs = Infinity } = {}) {
  let late = 0, gone = 0, round = 0; const on = [null, null], was = [false, false], spots = new Set(), f = await film(text, { ...o, each: (x, { limbs }) => limbs.feet.forEach((g, i) => { if (!o.world?.host && Math.cos(g.head - x.yaw) < 0.3) round++; if (g.gone && !was[i]) gone++; was[i] = g.gone; if (g.held && g.mode === 1) spots.add(g.at.z); if (!g.on || g.held) on[i] = null; else late = Math.max(late, x.t - (on[i] ??= x.t)) }) }), j = judge(f), what = `${name}: ${j.slips.length} footfalls`
  assert.equal(round, 0, `${what}, a foot counts as turned round`); assert.ok(late <= soon, `${what}, one is not on its place for ${late.toFixed(2)} s`); assert.ok(gone <= runs, `${what}, ${gone} times the leg runs out`)
  assert.ok(j.slips.length > 1, `${what}, nobody stands`); assert.ok(j.slip <= slip && j.worst <= worst, `${what} slide ${cm(j.slip)}, at worst ${cm(j.worst)}`); assert.ok(j.off <= off, `${what}, one that is held goes ${cm(j.off)}`)
  assert.ok(j.under <= under, `${what}, a sole is ${cm(j.under)} in the ground`); assert.ok(j.knee <= 178, `${what}, a knee is bent to ${j.knee.toFixed(0)} degrees`); if (rays) assert.ok(f.rays <= rays * j.slips.length, `${what} for ${f.rays} rays`); assert.ok(f.frames.every((x) => x.P.flat().every(isFinite)), `${what}, a joint is nowhere`); return { ...f, spots }
}

test('feet on level ground stay where they came down, at every speed, through starts, stops and turns, at any rate of pictures, for every body', async () => {
  for (const fps of [30, 60, 144]) await feet(`${fps} pictures`, ALL, { fps }, { rays: 4 }); for (const fps of [60, 144]) await feet(`turns, ${fps} pictures`, TURNS, { fps }, { rays: 7 })
  for (const who of PEOPLE.slice(1)) await feet(who, ALL, { who }, { rays: 4 }); await feet('with springs', ALL, { springs: true }); await feet('jumps', 'stop 0.3, jump, stop 1, run 0.6, jump, run 1.2, stop 0.6', { springs: true })
})

test('feet lie on slopes and on steps: up, down and across, walking and running, with room for the whole foot', async () => {
  for (const [name, text, world, limits] of [['uphill', ALL, slope(0.5)], ['downhill', ALL, slope(-0.5), { runs: 2 /* the kit has the recording as it is; with the poser's own steps no leg runs out */ }], ['40 degrees up', 'stop 0.4, walk 2, run 2, stop 0.7', slope(0.84)], ['across a slope', 'stop 0.3, walk 1.5, run 1.5, stop 0.8', slope(0, 0.5)]]) await feet(name, text, { world }, limits)
  // Wherever he stops on stairs, he stands with both feet a second later, and with whole feet on the steps.
  for (const who of ['adventurer_f', 'goblin', 'knight_dark']) for (const up of [1, -1]) for (const pace of ['walk 3', 'run 1.8', 'walk 1.5', 'walk 1.76', 'run 1.63', 'stroll 1.89', 'stroll 1.5']) {
    const world = stairs(up * 0.17, 0.3), f = await feet(`${who}, stairs ${up > 0 ? 'up' : 'down'}, ${pace}`, `stop 0.3, ${pace}, stop 1.4`, { who, world }, { slip: 0.04, off: 0.01, under: who === 'goblin' ? 0.03 : 0.015, soon: 0.2 }); assert.ok(f.frames.at(-1).held.footL && f.frames.at(-1).held.footR, `${who}, ${pace}: he still steps about`)
    for (const z of [...f.spots, f.stage.limbs.feet[0].at.z, f.stage.limbs.feet[1].at.z]) assert.ok([-0.01, 0.01].every((d) => world.at(0, z + d)[0] > world.at(0, z)[0] - 0.03), `${who}, ${pace}: a ball stands on the very edge of a step`)
  }
})

test('a knee that a join has bent the wrong way is drawn straight', async () => {
  let back = 0; await film('stop 0.3, run 1, stop 0.5', { habit: ({ figure: { pose }, M }) => { const q = new M.THREE.Quaternion(), a = new M.THREE.Quaternion(); for (const n of ['l', 'r']) { const t = I['thigh_' + n] * 4, x = new M.THREE.Vector3(1, 0, 0).applyQuaternion(q.fromArray(pose.G, t)); a.setFromAxisAngle(x, -0.3).multiply(q).toArray(pose.G, t + 4) } }, each: (f) => { for (const n of ['l', 'r']) { const [h, k, a] = ['thigh_', 'calf_', 'foot_'].map((b) => f.P[I[b + n]]), l = a.map((v, i) => v - h[i]), t = l.reduce((s, v, i) => s + v * (k[i] - h[i]), 0) / l.reduce((s, v) => s + v * v, 0), o = k.map((v, i) => v - h[i] - l[i] * t); back = Math.max(back, -(o[0] * Math.sin(f.yaw) + o[2] * Math.cos(f.yaw))) } } })
  assert.ok(back < 0.005, `a knee is ${cm(back)} behind its leg`)
})

test('feet go with what they stand on: a raft in waves, a floor that turns, a belt; and who only stands steps after when it has turned him', async () => {
  const raft = await thing((t) => ({ x: Math.sin(t) * 2, y: Math.sin(t * 2) * 0.2, z: 3 * t })), table = await thing((t) => ({ yaw: t * 1.2 })), quick = await thing((t) => ({ yaw: t * 2.5 })), belt = await thing(() => ({}), { data: { belt: { x: 0, z: 1.5 } } })
  for (const fps of [60, 144]) await feet('raft', ALL, { world: on(raft), fps }); const still = await feet('a floor that turns', 'stop 2', { world: on(table), start: { x: 1.5 }, fps: 144 }); assert.ok(judge(still).slips.length === 2 && judge(still).off < 0.001, 'who stands on it steps about')
  await feet('going on it', 'stop 0.5, walk 2, stop 0.5, run 1, stop 1', { world: on(table), start: { x: 1.5 } }); await feet('a quick one', 'stop 1, walk 1, stop 1', { world: on(quick), start: { x: 1 }, fps: 144 }); await feet('belt', 'stop 1, walk 1.5, stop 1', { world: on(belt) })
  // Turned on the spot, his feet come after within a second, one at a time.
  const { frames } = await film('stop 0.3, turn 120, creep 0.05, stop 1.2', { springs: true }), last = frames.at(-1); assert.ok(frames.every((f) => f.held.footL || f.held.footR || f.going), 'both feet are in the air at once'); for (const n of ['ball_l', 'ball_r']) assert.ok(far(last.P[I[n]], last.src[I[n]]) < 0.12, `${n} is ${cm(far(last.P[I[n]], last.src[I[n]]))} from where he stands`)
})

/** Plays somebody whose hands are sent to places, and looks at them from the beat on. at: heights and distances of the flagship, made to his size. */
async function hold(who, grips, { fps = 144, way = 0.15, text = 'stop 1.4', until = 72, things = [], path } = {}) {
  const M = await motion(), k = size(who), at = new M.THREE.Vector3(), holds = {}, r = { off: 0, wrist: 0, twist: 0, n: 0, held: 0, fast: 0, jolt: 0 }; let a, b
  for (const [n, g] of Object.entries(grips)) holds[n] = { grip: { kind: 'point', palm: 'flat', ...g, at: V(g.at.x * k, g.at.y * k, g.at.z * k) }, from: 18, way }
  r.film = await film(text, { who, fps, things, path, hands: (_t, w) => { if (w.g.clock.tick === 17) Object.assign(w.holds, holds); if (w.g.clock.tick === until) for (const n in w.holds) w.holds[n] = null }, each: (f, st) => {
    for (const n in holds) { const l = st.limbs.all[n]; if (!l.grip || l.t < way + 1 / fps) continue; const h = hand(st, n === 'handR'); r.n++; r.off = Math.max(r.off, far(h.at, M.gripDrawn(l.grip, at).toArray())); r.wrist = Math.max(r.wrist, h.wrist); r.twist = Math.max(r.twist, h.twist); if (l.held) r.held++ }
    const c = ['lowerarm_l', 'hand_l', 'lowerarm_r', 'hand_r'].map((n) => f.P[I[n]].map((x, j) => x - f.at[j])); if (a) c.forEach((p, i) => { r.fast = Math.max(r.fast, far(p, b[i]) * fps); r.jolt = Math.max(r.jolt, Math.hypot(...p.map((x, j) => x - 2 * b[i][j] + a[i][j])) * fps * fps) }); a = b; b = c
  } }); return r
}
test('a hand is on its place from the beat on, to a millimetre, wherever that is and wherever it goes, on a wrist that is at ease, and comes and goes without a leap', async () => {
  const move = await thing((t) => ({ x: 0.15 * Math.sin(3 * t), y: 0.15 * Math.sin(2 * t), z: 0.1 * Math.cos(4 * t), yaw: 0.4 * Math.sin(2.5 * t) })), door = (k) => thing((t) => ({ x: 0.45 * k, z: 0.55 * k, yaw: -Math.min(0.9, Math.max(0, t - 0.45) * 1.6) })), S = {
    'both palms on a wall ahead': { handL: { at: V(0.2, 1.3, 0.42), out: V(0, 0, -1) }, handR: { at: V(-0.2, 1.3, 0.42), out: V(0, 0, -1) } }, 'a far button': { handL: { at: V(0.1, 1.25, 0.68), out: V(0, 0, -1) } }, 'a button for which his hips go along': { handL: { at: V(0.1, 1.25, 0.78), out: V(0, 0, -1) }, way: 0.25 }, 'something over his palm': { handL: { at: V(0.2, 1.1, 0.4), out: V(0, -1, 0) } }, 'a low lever': { handR: { at: V(-0.15, 0.6, 0.42), out: V(0, 0, -1), palm: 'bar' }, way: 0.3 }, 'a lid a hand over the floor': { handL: { at: V(0.12, 0.18, 0.4), out: V(0, 1, 0) }, way: 0.45 },
    'a table': { handL: { at: V(0.25, 0.9, 0.35), out: V(0, 1, 0) }, handR: { at: V(-0.25, 0.9, 0.35), out: V(0, 1, 0) } }, 'something behind him': { handL: { at: V(0.35, 1.1, -0.3), out: V(0, 0, 1) } },
    'a thing that moves and turns': { host: move, handL: { at: V(0.15, 1.25, 0.4), out: V(0, 0, -1), palm: 'bar' }, handR: { at: V(-0.2, 1.1, 0.36), out: V(0, 0, -1) } }, 'the handle of a door that swings': { host: door, handR: { at: V(-0.6, 1.05, -0.05), out: V(0, 0, -1), palm: 'bar' } },
  }
  for (const [what, { host: by, way = 0.15, ...grips }] of Object.entries(S)) for (const who of PEOPLE) {
    const host = typeof by === 'function' ? await by(size(who)) : by; if (host) for (const n in grips) grips[n].host = host
    const r = await hold(who, grips, { things: host ? [host] : [], way }), say = `${who}, ${what}`; assert.ok(r.off <= 0.015, `${say}: ${cm(r.off)} off its place`); assert.ok(r.wrist <= (who === 'toy_knight' ? 100 : 82), `${say}: the wrist is bent by ${r.wrist.toFixed(0)} degrees`); assert.ok(r.twist <= 60, `${say}: the hand is twisted by ${r.twist.toFixed(0)} degrees against its forearm`); assert.ok(r.fast < 20 && r.jolt < 2600, `${say}: an arm leaps, ${r.fast.toFixed(1)} m/s, ${r.jolt.toFixed(0)} m/s2`)
  }
  // Out of reach the arm points at it for a moment and lets go; a foot stays below a hand that pulls.
  const r = await hold('adventurer_f', { handL: { at: V(0.2, 1.3, 1.6), out: V(0, 0, -1) } }); assert.ok(r.off > 0.5 && !r.held); assert.ok(judge(r.film).off < 0.005); const e = r.film.frames.findLast((f) => f.t < 1.15); assert.ok(far(e.P[I.hand_l], e.src[I.hand_l]) < 0.05, 'and it does not let go')
})

test('the middle of a palm is where the model holds things, however its bones are turned and sized', async () => {
  const { THREE, palmsOf } = await motion(), root = new THREE.Object3D(), d = [new THREE.Vector3(0.1, -0.03, 0.01), new THREE.Vector3(-0.1, -0.03, 0.01)], sockets = {}; root.position.set(3, 1, 0); root.rotation.y = 1; root.scale.setScalar(2)
  const [L, R] = d.map((v, i) => { const b = new THREE.Object3D(); b.position.set(i ? -0.6 : 0.6, 1.4, 0); b.rotation.set(0.3, 0.5 + i, 0.2); b.scale.setScalar(0.01); root.add(b); sockets[i ? 'right' : 'left'] = { bone: 'LR'[i], pos: v.clone().applyQuaternion(b.quaternion.clone().invert()).multiplyScalar(100).toArray() }; return b }), find = (n) => ({ L, R })[n]
  palmsOf(root, sockets, [L, R], find).forEach((p, i) => assert.ok(d[i].distanceTo(p) < 1e-6, `${p.x}, ${p.y}, ${p.z}`)); assert.equal(palmsOf(root, {}, [L, R], find), undefined)
})

test('a hand trails along a wall for thirty metres at every speed, and round the corner of a house without going into it', async () => {
  for (const [who, pace, rough] of [['adventurer_f', 'jog 9.4'], ['adventurer_f', 'run 5.6'], ['adventurer_f', 'sprint 3.8'], ['adventurer_f', 'run 3', 0.02], ['goblin', 'run 3'], ['knight_dark', 'run 3'], ['toy_knight', 'run 3']]) {
    const b = body(who), k = size(who), gap = b.rest.P[I.upperarm_l * 3] * b.fit + 0.36 * k, face = (z) => gap + (rough ?? 0) * Math.sin(z * 9), g = { kind: 'plane', palm: 'flat', at: V(gap, 1.17 * k, 0), out: V(-1, 0, 0) }; let n = 0, good = 0, wrist = 0
    const f = await film(pace, { who, fps: 60, springs: true, habit: (st) => { if (st.walker.v > 1.2) { g.at.x = face(st.figure.pose.at[14]); st.limbs.all.handL.hold(g, 0.16) } }, each: (x, st) => { const l = st.limbs.all.handL; if (!l.grip || l.t < l.way + 0.02) return; const h = hand(st); n++; wrist = Math.max(wrist, h.wrist); if (Math.abs(h.at[0] - face(x.at[2])) < 0.015) good++ } })
    assert.ok(good >= 0.95 * n && n > 60, `${who}, ${pace}: on the wall in ${good} of ${n} pictures`); assert.ok(wrist <= 90, `${who}, ${pace}: the wrist is bent by ${wrist.toFixed(0)} degrees`); if (who === 'adventurer_f' && !rough) assert.ok(f.frames.at(-1).at[2] > 27)
  }
  // The house stands on his left up to z = 5; there he turns left, and its nearest place is its corner for a while.
  const X = 0.56, near = (x, z) => { const cx = Math.max(X, x), cz = Math.min(5, z), d = Math.hypot(x - cx, z - cz) || 1; return { d, out: [(x - cx) / d, (z - cz) / d] } }, g = { kind: 'plane', palm: 'flat', at: V(X, 1.17, 0), out: V(-1, 0, 0) }; let n = 0, good = 0, inside = 0
  await film('run 1.02, left+run 1.2', { fps: 144, habit: (st) => { const e = st.figure.pose.at, p = near(e[12], e[14]); if (st.walker.v < 1.2 || p.d > 0.85) return st.limbs.all.handL.grip && st.limbs.all.handL.drop(); g.at.x = p.d; g.out.x = p.out[0]; g.out.z = p.out[1]; st.limbs.all.handL.hold(g, 0.16) }, each: (x, st) => {
    const l = st.limbs.all.handL, h = hand(st).at, over = near(h[0], h[2]), P = x.P[I.hand_l]; inside = Math.max(inside, Math.min(h[0] - X, 5 - h[2]), Math.min(P[0] - X, 5 - P[2])); if (!l.grip || l.t < l.way + 0.02) return; n++; if (Math.min(h[0] - X, 5 - h[2]) > -0.05 || over.d < 0.05) good++ } })
  assert.ok(inside < 0.015, `the hand goes ${cm(inside)} into the house`); assert.ok(good > 0.8 * n && n > 80, `at the corner the hand is on the house in ${good} of ${n} pictures`)
})

test('hand over hand: ladders, edges, poles, bars and walls are one function; never two hands or two feet go at once, and they keep their hold', async () => {
  const run = (t, from, v, to = 9) => Math.max(0, Math.min(t, to) - from) * v, rungs = (k) => ({ at: V(0, 0, 0.34 * k), out: V(0, 0, -1), along: V(0, 1, 0), every: 0.3, aside: 0.17 * k, palm: 'bar' }), S = {
    'up a ladder': (k) => [rungs(k), { clip: 'climb', go: (t) => ({ y: run(t, 0.3, 1.8 * k) }) }, 4], 'down a ladder': (k) => [rungs(k), { clip: 'climb', go: (t) => ({ y: 9 - run(t, 0.3, 3 * k) }) }, 4],
    'along an edge': (k) => [{ at: V(0, 1.86 * k, 0.3 * k), out: V(0, 0, -1), along: V(1, 0, 0), palm: 'hook' }, { clip: 'ledge_hang', go: (t) => ({ x: run(t, 0.4, 1.5 * k) }) }, 2], 'under bars': (k) => [{ at: V(0, 1.84 * k, 0), out: V(0, -1, 0), along: V(0, 0, 1), every: 0.4, aside: 0.17 * k, palm: 'bar' }, { clip: 'rope_hang', go: (t) => ({ z: run(t, 0.4, 1.4 * k) }) }, 2],
    'up a pole': (k) => [{ at: V(0, 0, 0.3 * k), out: V(0, 0, -1), along: V(0, 1, 0), aside: 0.02, palm: 'bar' }, { clip: 'climb_pipe', go: (t) => ({ y: run(t, 0.3, 1.4 * k) }) }, 4], 'up and along a wall': (k) => [{ kind: 'plane', at: V(0.36 * k, 0, 0), out: V(0, 0, -1), every: 0.15, palm: 'bar' }, { clip: 'climb_wall', go: (t) => ({ y: run(t, 0.3, 0.9 * k, 1.5), x: run(t, 1.1, 0.8 * k) }) }, 4],
  }
  for (const [what, make] of Object.entries(S)) for (const who of ['adventurer_f', 'goblin', 'knight_dark', 'toy_knight']) {
    const k = size(who), [g, path, limbs] = make(k), names = ['handL', 'handR', 'footL', 'footR'].slice(0, limbs), h = { grip: { kind: 'line', ...g }, from: 6, way: 0.12 }, was = [1, 1, 1, 1], order = [[], []]; let two = 0, n = 0, bad = 0, wrist = 0, same = 0
    await film('stop 2.2', { who, path: who === 'toy_knight' ? { ...path, clip: 'climb' } : path, hands: (_t, w) => { if (w.g.clock.tick === 5) for (const l of names) w.holds[l] = h }, each: (f, st) => {
      if (f.t < 0.35) return; const T = names.map((l) => st.limbs.all[l]), goes = T.map((l) => l.track.done < 1); if (goes[0] && goes[1] || goes[2] && goes[3]) two++; if (g.every && !goes[0] && !goes[1] && Math.abs(T[0].track.to.x - T[1].track.to.x) < 0.01) same++; goes.forEach((x, i) => { if (x && was[i] >= 1) order[i >> 1].push(i & 1); was[i] = T[i].track.done })
      for (const r of [0, 1]) if (!goes[r]) { n++; if (st.limbs.hands[r].lack > 0.015) bad++; wrist = Math.max(wrist, hand(st, r).wrist) }
    } }); const say = `${who}, ${what}`
    assert.equal(two, 0, `${say}: two at once in ${two} pictures`); if (k > 0.9 && /ladder/.test(what)) assert.equal(same, 0, `${say}: both hands on one rung in ${same} pictures`); assert.ok(order[0].length > 2 && order[0].slice(2).filter((x, i) => x === order[0][i + 1]).length < 2, `${say}: hands go in the order ${order[0].join('')}`); assert.ok(bad <= 0.06 * n, `${say}: ${bad} of ${n} times a hand does not reach what it holds`); assert.ok(wrist <= (who === 'toy_knight' ? 100 : 92), `${say}: the wrist is bent by ${wrist.toFixed(0)} degrees`)
  }
})

test('weight: hips go on down when he lands, the chest goes on when he stops, he leans into what pushes him, and turns head first; alike at every rate of pictures', async () => {
  const at = (f, t) => f.frames.reduce((a, x) => Math.abs(x.t - t) < Math.abs(a.t - t) ? x : a), high = (x) => x.P[0][1] - x.at[1], bow = (x) => { const v = x.P[I.neck_01].map((p, j) => p - x.P[0][j]), s = Math.sin(x.yaw), c = Math.cos(x.yaw); return Math.atan2(v[0] * s + v[2] * c, v[1]) }, round = (x, b) => { const q = x.G.subarray(I[b] * 4, I[b] * 4 + 4); return Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])) }
  const [land, bare] = [await film('stop 0.3, jump, stop 1.4', { springs: true }), await film('stop 0.3, jump, stop 1.4', {})], down = land.frames.find((f) => f.t > 0.5 && f.on).t, dip = Math.min(...land.frames.filter((f) => f.t >= down && f.t < down + 0.3).map(high)), flat = high(at(bare, down + 0.8))
  assert.ok(flat - dip > 0.15 && flat - dip < 0.4, `he sinks by ${cm(flat - dip)} when he lands`); assert.ok(Math.abs(high(at(land, down + 0.7)) - flat) < 0.02, 'and stands again')
  const stop = await film('stop 0.3, sprint 1.4, stop 1', { springs: true }), plain = await film('stop 0.3, sprint 1.4, stop 1', {}), more = (t) => bow(at(stop, t)) - bow(at(plain, t)); assert.ok(more(0.55) > 0.05, 'he does not lean into a start'); assert.ok(more(1.85) < -0.05, 'he does not lean back to stop'); assert.ok(most(stop.frames.filter((f) => f.t > 2 && f.t < 2.4).map((f) => more(f.t))) > 0.08, 'and his chest does not go on')
  assert.ok(stop.frames.every((f) => Math.abs(more(f.t)) < 0.6), 'he leans over'); const turn = await film('stop 0.3, turn 120, creep 0.05, stop 1', { springs: true }), quiet = await film('stop 0.3, turn 120, creep 0.05, stop 1', {}), behind = (t, b) => round(at(turn, t), b) - round(at(quiet, t), b)
  assert.ok(Math.abs(more(2.65)) < 0.04, 'he does not come upright again')
  // A pose that runs ten centimetres lower than it stands does not shoot up when he stops.
  const low = await film('stop 0.3, run 1, stop 0.8', { springs: true, habit: ({ walker, figure: { pose } }) => { if (walker.going) for (let i = 0; i < 22; i++) if (i <= I.thigh_l || i === I.thigh_r) pose.P[i * 3 + 1] -= 0.1 } }), up = most(low.frames.map((f, i, l) => f.t > 1.4 ? (high(f) - high(l[i - 1])) * low.fps : 0)); assert.ok(up < 2, `his hips shoot up at ${up.toFixed(1)} m/s when he stops`)
   assert.ok(behind(0.4, 'pelvis') < -0.3 && behind(0.4, 'head') > behind(0.4, 'spine_03') + 0.05 && behind(0.4, 'spine_03') > behind(0.4, 'pelvis') + 0.05, 'the head does not go first'); assert.ok(Math.abs(behind(1.1, 'pelvis')) < 0.02); assert.ok(turn.frames.every((f) => round(f, 'pelvis') > -1.2))
  // The same half second at 30, 60 and 120 pictures: springs are worked out, not added up.
  const hit = async (fps) => { const out = {}; await film('stop 0.6', { fps, springs: true, habit: (st, s, t) => { if (t - s > 0.0999 && !st.hurt) { st.hurt = true; st.springs.push('hit', 0.3, V(2, 0, 3)); st.springs.push('land', 0.4, V(0, 6, 0)) } }, each: (f, st) => { const n = Math.round(f.t * 30); if (Math.abs(f.t * 30 - n) < 1e-3) out[n] = { ...st.springs.six } } }); return out }
  const [a, ...rest] = [await hit(30), await hit(60), await hit(120)]; for (const k of ['bend', 'aside', 'twist', 'down', 'arms']) { assert.ok(Math.abs(a[5][k]) > 0.005, `${k} stays at rest`); for (const b of rest) for (const n of [4, 6, 9, 14]) assert.ok(Math.abs(a[n][k] - b[n][k]) < 1e-3, `${k} is at ${a[n][k].toFixed(4)} and ${b[n][k].toFixed(4)} after ${n} / 30 s`) }
  // All knocks together stay within what a body can do, and all of it is over soon.
  const wild = await film('stop 2', { springs: true, habit: (st, _s, t) => { if (t < 1) st.springs.push(['hit', 'land', 'pound', 'jump'][Math.floor(t * 97) % 4], 1, V(Math.sin(t * 70) * 9, 14, Math.cos(t * 50) * 9)) } }); assert.ok(wild.frames.every((f) => high(f) > 0.35 && Math.abs(bow(f)) < 1.4 && f.P.flat().every(isFinite))); const end = wild.frames.at(-1); assert.ok(far(end.P[0], end.src[0]) < 0.005, 'he does not come to rest')
})

test('springs keep to what a body can do: half as far with a hand on something, less at a run, no further than a back bends; a floor that starts takes the feet first, one that turns takes all of him; knees come up in a tuck', async () => {
  const push = (kind, power, from, when = 0.8) => (st, s, t) => { if (t - s > when - 1e-3 && !st.hurt) { st.hurt = true; st.springs.push(kind, power, from) } }, P = (f, n) => f.P[I[n]], chest = (f) => Math.atan2(P(f, 'neck_01')[2] - P(f, 'pelvis')[2], P(f, 'neck_01')[1] - P(f, 'pelvis')[1]), high = (f) => P(f, 'pelvis')[1] - f.at[1]
  const differ = async (text, habit, by, o = {}) => { const a = await film(text, { ...o, springs: true, habit }), b = await film(text, { ...o, springs: true }); return most(a.frames.map((f, i) => Math.abs(by(f) - by(b.frames[i])))) }, free = await differ('stop 1.4', push('hit', 0.3, V(0, 0, 5)), chest)
  const held = await differ('stop 1.4', push('hit', 0.3, V(0, 0, 5)), chest, { hands: (_t, w) => { if (w.g.clock.tick === 5) w.holds.handL = { grip: { kind: 'point', palm: 'flat', at: V(0.2, 1.2, 0.42), out: V(0, 0, -1) }, from: 6, way: 0.15 } } }); assert.ok(held > 0.3 * free && held < 0.7 * free, `with a hand on a wall his chest goes ${held.toFixed(2)}, else ${free.toFixed(2)}`)
  const stands = await differ('stop 1.4', push('land', 0.2, V(0, 5, 0)), high), goes = await differ('run 1.4', push('land', 0.2, V(0, 5, 0)), high); assert.ok(goes > 0.4 * stands && goes < 0.8 * stands, `his hips go down by ${cm(goes)} at a run, by ${cm(stands)} when he stands`)
  assert.ok(await differ('stop 0.5', (st) => { st.springs.laid.down = -1 }, high) < 0.07, 'he grows'); assert.ok(await differ('stop 0.5', (st) => { st.springs.laid.bend = -3 }, chest) < 0.6, 'his back breaks')
  let back = 0; await film('stop 1.4', { springs: true, habit: (st, _s, t) => { st.walker.cues.now.floor.push.z = t > 0.5 ? 8 : 0; back = Math.min(back, st.springs.six.bend) } }); assert.ok(back < -0.05, 'a floor that starts leaves his chest where it is')
  const table = await thing((t) => ({ yaw: t * 1.5 })), [turns, rests] = [await film('stop 1.5', { springs: true, world: on(table) }), await film('stop 1.5', { springs: true })].map((f) => f.frames.at(-1).G); assert.ok(Math.abs(2 * Math.atan2(turns[1], turns[3]) - 2 * Math.atan2(rests[1], rests[3])) < 0.02, 'his hips stay behind a floor that turns')
  const tuck = async (x) => { const f = await film('stop 0.3, jump, stop 0.5', { springs: true, habit: (st) => { if (!st.walker.cues.now.going && st.walker.air) st.springs.laid.tuck = x } }); return Math.min(...f.frames.filter((e) => !e.on).map((e) => P(e, 'pelvis')[1] - P(e, 'foot_l')[1])) }; assert.ok(await tuck(0) - await tuck(1) > 0.05, 'knees stay down in a tuck')
})

test('he looks at what he looks at, chest, neck and head together, and not at what is behind him; and whatever habits lay over him is gone a frame later', async () => {
  const head = async (at, laid) => { let six; const f = await film('stop 1.2', { springs: true, habit: (st) => { st.walker.cues.now.look = at; if (laid) Object.assign(st.springs.laid, laid); six = st.springs.laid } }), x = f.frames.at(-1), q = x.G.subarray(I.head * 4, I.head * 4 + 4); assert.ok(Object.values(six).every((v) => v === 0)); return [Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])), x.P[0][1], x] }
  const [none, hip] = await head(undefined), [left] = await head(V(3, 1.6, 3)), [far] = await head(V(9, 1.6, 0.5)), [back] = await head(V(0.1, 1.6, -5)), [, low] = await head(undefined, { down: 0.2 })
  assert.ok(Math.abs(left - none - Math.PI / 4) < 0.12, `${left - none} for 45 degrees`); assert.ok(far - none > 1 && far - none < 1.4); assert.ok(Math.abs(back - none) < 0.05); assert.ok(Math.abs(hip - low - 0.2) < 0.03)
})

test('care: from further away feet only lie along the slope, still further away nothing is done, and whoever is put somewhere drags no foot along', async () => {
  const same = (f) => Math.max(...f.frames.map((x) => most(x.P.map((p, i) => far(p, x.src[i]))))); assert.ok(same(await film('stop 0.3, run 1', { care: 2, springs: true })) < 1e-6); assert.ok(same(await film('stop 0.3, run 1', { care: 3, springs: true, world: slope(0.4) })) < 1e-6)
  const hill = await film('stop 0.3, run 1', { care: 2, world: slope(0.4), springs: true }); assert.ok(judge(hill).under < 0.02 && same(hill) > 0.05); assert.equal(hill.rays, 0)
  const f = await film('stop 0.4, walk 1, stop 1', { springs: true, hands: (t, walker) => { if (Math.abs(t - 0.9) < 0.005) walker.pos.x += 7 }, each: (x, st) => { const p = st.figure.pose; for (const n of ['ball_l', 'ball_r']) assert.ok(far(x.P[I[n]], x.at) < 1.2 * p.size.hip + 0.4, `${n} is left behind at ${x.t.toFixed(2)}`) } }); assert.ok(f.frames.at(-1).at[0] > 6)
})
