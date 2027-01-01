// Up, along, down and over: walls, edges, ladders, poles, ropes, bars, rails and lines (engine/char/motion/sets/wall.ts, ledge.ts, climb.ts).
// Hands and feet are on what they hold, on every body and also when it moves; nothing is ever grabbed that the stick did not ask for; every
// hold has a way out; and what he had of speed he keeps. The shaft and the roof of the lap are in motion-yard.test.mjs.
import test from './part.mjs'
import assert from 'node:assert/strict'
import { keys, lawn, seen, share } from './motion-kit.mjs'
import { bare } from '../tools/bare.mjs'
import { yard } from '../tools/strip.mjs'
import { thumbs } from '../tools/thumbs.mjs'

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), over = (l, from = 0.2) => { const t0 = l[0]?.t ?? 0; return l.filter((x) => x.t > t0 + from) }
/** Plays a script and gives back what came of it: the moves in their order, the steps and the pictures of one of them, and where he ended. */
async function film(code, text, { hero = 'skills: true', ...o } = {}) {
  const s = await lawn(code, { hero, ...o }), f = await keys(s, text); assert.deepEqual(await s.errors(true), [], text); await s.close(); const { steps, frames } = f, moves = steps.map((x) => x.move).filter((m, i, l) => m !== l[i - 1])
  // A picture shows the step before it, or a moment between two.
  const during = (move) => frames.filter((p) => steps.some((x) => x.move === move && x.t <= p.t + 1e-6 && x.t > p.t - 1 / 60 + 1e-6)), joint = (p, n) => p.joints[f.names.indexOf(n)]
  return { ...f, moves, during, joint, end: steps.at(-1), at: (move) => steps.filter((x) => x.move === move), first: (move) => steps.find((x) => x.move === move) }
}
const said = (f) => f.moves.join(' > '), did = (f, ...names) => { let i = -1; for (const n of names) { i = f.moves.indexOf(n, i + 1); assert.ok(i >= 0, `no ${n} in ${said(f)}`) } }
/** Share of the pictures of a move in which a hand is on its place to 1.5 cm. */
const held = (f, move, limb, from) => { const l = over(f.during(move), from).filter((p) => p.seen); return l.length ? l.filter((p) => p.seen.held[limb]).length / l.length : 0 }
const wall = (tall, more = "body: 'static'", z = 5, w = 6) => `g.box({ pos: [0, ${tall / 2}, ${z}], size: [${w}, ${tall}, 2], ${more} })`, ROCK = "body: 'static', climb: true"

// What each needs before him, how he gets on to it, the move that is meant, and the line that both his wrists have to stay close to: a point and a way.
const THINGS = {
  edge: [wall(3.2), 'run 0.45, jump 0.35, until hang, stop 1', 'hang', () => [[0, 3.2, 4], [1, 0, 0]]],
  ladder: ['g.ladder({ at: [0, 0, 2.5], h: 6, rot: Math.PI })', 'run 1.2, stop 0.5', 'ladder'],
  pole: ['g.pole({ at: [0, 0, 3.6], h: 6 })', 'run 0.35, jump 0.3, until pole, run 0.8, stop 0.5', 'pole', () => [[0, 0, 3.6], [0, 1, 0]]],
  bars: ['g.bars([0, 2.4, 3], [0, 2.4, 9])', 'run 0.4, jump 0.3, until bars, run 1.4, stop 0.5', 'bars'],
  bar: ['g.bar({ at: [0, 2.5, 4.2] })', 'run 0.45, jump 0.3, until high_bar, run 1.6', 'high_bar', () => [[0, 2.5, 4.2], [1, 0, 0]]],
  rock: [wall(6, ROCK), 'run 0.5, jump 0.3, until climb, run 0.8, left+run 0.6, stop 0.4', 'climb'],
}
test('hands are on what they hold to the centimetre, on tall and small, on people and on toys', async () => {
  for (const who of ['adventurer_f', 'knight_dark', 'goblin', 'toy_knight']) for (const [what, [code, text, move, line]] of Object.entries(THINGS)) {
    // A small one runs and jumps the same way at things that hang lower.
    const toy = who === 'toy_knight', k = toy ? { edge: 0.86, bar: 0.9 }[what] ?? 0.68 : who === 'goblin' ? { edge: 0.8, bar: 0.85 }[what] ?? 0.62 : who === 'knight_dark' && what === 'edge' ? 1.05 /* he goes over 3.2 m in one go */ : 1, low = k !== 1 ? code.replace(/size: \[6, 3.2/, `size: [6, ${3.2 * k}`).replace(/pos: \[0, 1.6/, `pos: [0, ${1.6 * k}`).replaceAll('2.4,', `${2.4 * k},`).replaceAll('2.5, 4.2', `${2.5 * k}, 4.2`) : code
    const f = await film(low, text, { who }), l = over(f.during(move), 0.3); assert.ok(l.length > 20, `${who}, ${what}: ${said(f)}`)
    for (const limb of ['handL', 'handR']) assert.ok(held(f, move, limb, 0.3) > (what === 'rock' ? 0.85 /* up and at once aside: the one waits for the other */ : 0.9), `${who}, ${what}: ${limb} is on it for ${held(f, move, limb, 0.3)} of the time`)
    // Seen from outside: the wrists stay as far from the thing as a hand is long, and no knee, foot or chest is in a wall.
    if (line && !toy) {
      let [[x, y, z], d] = line(); if (what !== 'pole') y *= k; const off = l.flatMap((p) => ['handL', 'handR'].map((h) => { const q = f.joint(p, h), v = [q[0] - x, q[1] - y, q[2] - z], a = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return far(v, d.map((c) => c * a)) }))
      assert.ok(share(off) < 0.2 && Math.max(...off) < 0.26 /* on its way to the next hold it goes round the thing */, `${who}, ${what}: wrists are ${share(off).toFixed(3)} m off, at most ${Math.max(...off).toFixed(3)}`)
    }
    if (what === 'edge' || what === 'rock') for (const p of l) for (const n of ['hips', 'chest', 'calfL', 'calfR', 'footL', 'footR']) { const q = f.joint(p, n); assert.ok(q[2] < 4.02, `${who}, ${what}: ${n} is ${(q[2] - 4).toFixed(2)} m in the wall`) }
  }
})

test('on a block that sails and turns he hangs, goes along and climbs as if it stood still', async () => {
  const sails = (more = '') => `const b = g.box({ pos: [0, 1.6, 5], size: [6, 3.2, 2], body: 'kinematic' ${more} }); b.update = () => { b.pos.x = Math.sin(g.time * 1.3) * 1.2; b.pos.y = 1.6 + Math.sin(g.time * 0.9) * 0.25; b.yaw = Math.sin(g.time * 0.8) * 0.45 }; g.state.block = b`
  for (const [more, move, text] of [['', 'hang', 'run 0.45, jump 0.35, until hang, stop 1, left+run 1, stop 0.5'], [', climb: true', 'climb', 'run 0.45, jump 0.2, until climb, stop 1, left+run 0.6, stop 0.5']]) {
    const f = await film(sails(more), text); did(f, move); assert.equal(f.moves.at(-1), move, said(f)); for (const limb of ['handL', 'handR']) assert.ok(held(f, move, limb) > 0.95, `${move}: ${limb} ${held(f, move, limb)}`)
    // He turns with it.
    const a = f.at(move), turned = a.at(-1).yaw - a[0].yaw; assert.ok(Math.abs(turned) > 0.1, `${move}: turned by ${turned}`)
  }
  const up = await film(`const l = g.ladder({ at: [0, 0, 2.5], h: 6, rot: Math.PI }); g.update(() => { l.pos.x = Math.sin(g.time * 1.4) * 0.7 })`, 'run 1.4, stop 0.5'); did(up, 'ladder'); for (const limb of ['handL', 'handR']) assert.ok(held(up, 'ladder', limb) > 0.9, `a ladder that goes from side to side: ${held(up, 'ladder', limb)}`)
})

test('the hands take separate places around both corners, press palms down, and leave both feet on the ledge', async () => {
  const { s } = await yard('ledges'), { g } = s, h = g.player.entity, { pose, limbs } = h._look
  let done = false, pressing = 0, holding = 0
  g.state.yard.show('ledges').then(() => { done = true })
  for (let i = 0; !done && i < 480; i++) {
    await s.tick(1); s.frame(1 / 60, 0)
    if (h.motion.name === 'pull_up') {
      const [l, r] = limbs.feet.map((f) => pose.P[(f.first + 1) * 3 + 1])
      assert.ok(Math.min(l, r) < pose.P[1] + 0.08, `both knees above the hips at frame ${i}`)
    }
    const [left, right] = limbs.hands
    if (!left.held || !right.held || left.grip?.palm !== 'hook' || right.grip?.palm !== 'hook') continue
    holding++
    assert.ok(left.wrist.distanceTo(right.wrist) > 0.09, `wrists on top of one another at frame ${i}`)
    for (const hand of [left, right]) {
      const j = hand.first + 2, turn = h.quat.clone().fromArray(pose.G, 4 * j)
      const fingers = h.pos.clone().set(hand.side, 0, 0).applyQuaternion(turn)
      const forearm = h.pos.clone().fromArray(pose.P, 3 * j).sub(h.pos.clone().fromArray(pose.P, 3 * j - 3))
      assert.ok(fingers.angleTo(forearm) < 1.66, `${hand.name} folds back at frame ${i}`)
      const palm = h.pos.clone().set(0, -1, 0).applyQuaternion(turn)
      assert.ok(palm.y < 0.1, `${hand.name} turned palm up at frame ${i}`)
      if (h.motion.name === 'pull_up' && palm.y < -0.85) pressing++
    }
  }
  for (const f of limbs.feet) {
    const { x, y, z } = f.ball, hit = g.physics.ground(x, z, y + 0.1, h)
    assert.ok(hit && Math.abs(hit.y - y) < 0.04, f.name + ' is over the drop')
  }
  assert.ok(done && holding > 170 && pressing >= 8, `${holding} frames holding on, ${pressing} hands pressing down`)
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('one boot comes over the lip at a time on a running step up and on the short-legged knight', async () => {
  for (const [who, tall, text, move] of [
    ['adventurer_f', 2.3, 'run 0.45, jump 0.3, run 0.58, stop 0.55', 'scramble'],
    ['toy_knight', 3.2 * 0.86, 'run 0.45, jump 0.35, until hang, right+run 1.5, stop 0.32, jump 0.07, stop 0.82', 'pull_up'],
  ]) {
    const low = move === 'scramble', z = low ? 6.5 : 5.3, wide = low ? 6 : 2.6, deep = low ? 5 : 2.6
    const s = await lawn(`g.box({ pos: [0, ${tall / 2}, ${z}], size: [${wide}, ${tall}, ${deep}], body: 'static' })`, { who, hero: 'skills: true' })
    await s.run(0.45)
    const f = await keys(s, text, { fps: 144 })
    const times = f.steps.filter((x) => x.move === move).map((x) => x.t)
    assert.ok(times.length >= 10, who + ' takes the edge')
    const frames = f.frames.filter((x) => x.t >= times[0] && x.t < times.at(-1) + 1 / 60)
    const fast = Math.max(...seen({ ...f, frames }).leaps)
    assert.ok(fast < 25, `${who} at the lip, ${fast.toFixed(2)} m/s`)
    // The first part of the step up is airborne. Measure the transfer from
    // when both hands have caught until a foot takes the weight.
    const hands = frames.findIndex((x) => x.seen?.held.handL && x.seen.held.handR)
    const boot = frames.findIndex((x, i) => i > hands && (x.seen?.held.footL || x.seen?.held.footR))
    assert.ok(hands >= 0 && hands < 0.45 * frames.length && boot > hands && boot < 0.85 * frames.length, `${who} catches at ${hands} and steps up at ${boot} of ${frames.length}`)
    const free = frames.slice(hands, boot).filter((x) => !x.seen?.held.handL && !x.seen?.held.handR)
    assert.ok(free.length <= 2, `${who} lost contact for ${free.length} pictures`)
    assert.deepEqual(await s.errors(true), []); await s.close()
  }
})

test('a small climber can press on the lip without folding a wrist or kicking the trailing boot', async () => {
  for (const [who, fps, height, text] of [
    ['goblin', 30, 1.84, 'run 0.45, jump 0.3, run 0.58, stop 0.55'],
    ['goblin', 144, 2.56, 'run 0.45, jump 0.35, until hang, left+run 1.5, stop 0.32, jump 0.07, stop 0.82'],
    ['toy_knight', 60, 1.978, 'run 0.45, jump 0.3, run 0.58, stop 0.55'],
    ['toy_knight', 240, 2.752, 'run 0.45, jump 0.35, until hang, right+run 1.5, stop 0.32, jump 0.07, stop 0.82'],
  ]) {
    const step = height < 2
    const s = await lawn(`g.box({ pos: [0, ${height / 2}, ${step ? 5 : 5.3}], size: [${step ? 6 : 2.6}, ${height}, ${step ? 2 : 2.6}], body: 'static' })`, { who, hero: 'skills: true' })
    await s.run(0.45)
    await s.eval((g) => {
      const h = g.state.hero, L = h._look, V = h.pos.constructor, Q = h.quat.constructor
      const checks = g.state.lip = { both: false, planted: false, lost: 0, angle: 0 }
      g.on('view', () => {
        if (!['pull_up', 'scramble'].includes(h.motion.name)) return
        const { held } = L.seen, { G, P } = L.pose
        if (held.handL && held.handR) checks.both = true
        if (!checks.both) return
        if (held.footL || held.footR) checks.planted = true
        if (!checks.planted && !held.handL && !held.handR) checks.lost++
        for (const i of [9, 13]) {
          const forearm = new V().fromArray(P, i * 3).sub(new V().fromArray(P, i * 3 - 3))
          const fingers = new V(i === 9 ? 1 : -1, 0, 0).applyQuaternion(new Q().fromArray(G, 4 * i))
          checks.angle = Math.max(checks.angle, fingers.angleTo(forearm))
        }
      })
    })
    const f = await keys(s, text, { fps })
    const marks = f.steps.filter((x) => x.move === (step ? 'scramble' : 'pull_up')).map((x) => x.t)
    assert.ok(marks.length > 5, who)
    const held = await s.eval((g) => g.state.lip)
    assert.ok(held.both && held.planted && !held.lost && held.angle < 1.68, who + ' at ' + fps + ' fps ' + JSON.stringify(held))
    const frames = f.frames.filter((x) => x.t >= marks[0] && x.t <= marks.at(-1) + 0.14)
    const speed = Math.max(...seen({ ...f, frames }).leaps)
    assert.ok(speed < 25, `${who} climbed at ${speed.toFixed(2)} m/s`)
    assert.deepEqual(await s.errors(true), [])
    await s.close()
  }
})

test('along an edge and along a wall he goes round every corner, and the stick goes on to mean the same', async () => {
  // A tower: once round it, and back to where he began.
  const f = await film(wall(3.2, "body: 'static'", 5, 2), 'run 0.45, jump 0.35, until hang, left+run 6.6, stop 0.2'), l = f.at('hang'), round = l.slice(1).reduce((n, x, i) => { const d = x.yaw - l[i].yaw; return n + Math.atan2(Math.sin(d), Math.cos(d)) }, 0); assert.equal(f.moves.at(-1), 'hang', said(f)); assert.ok(Math.abs(round) > 5.5, `he has gone ${round} round`)
  for (const limb of ['handL', 'handR']) assert.ok(held(f, 'hang', limb) > 0.8, `${limb}: ${held(f, 'hang', limb)}`)
  // Into a corner that runs towards him, and on along that wall. On an edge that ends, or goes on at another height, he stops.
  const inner = `${wall(3.2, "body: 'static'", 5, 6)}; g.box({ pos: [2.6, 1.6, 2.5], size: [0.8, 3.2, 3], body: 'static' })`, g = await film(inner, 'run 0.45, jump 0.35, until hang, left+run 2.6, stop 0.2'); assert.equal(g.moves.at(-1), 'hang', said(g)); assert.ok(g.end.pos[2] < 3 && Math.abs(Math.sin(g.end.yaw)) > 0.95, `he ends at ${g.end.pos}, turned ${g.end.yaw}`)
  const step = `${wall(3.2, "body: 'static'", 5, 6)}; g.box({ pos: [2.5, 2, 5], size: [2, 4, 2.4], body: 'static' })`, h = await film(step, 'run 0.45, jump 0.35, until hang, left+run 2.6, stop 0.2'); assert.equal(h.moves.at(-1), 'hang', said(h)); assert.ok(h.end.pos[0] < 1.5)
  const rock = await film(wall(6, ROCK, 5, 2), 'run 0.5, jump 0.3, until climb, left+run 3.4, stop 0.3'); assert.equal(rock.moves.at(-1), 'climb', said(rock)); assert.ok(rock.end.pos[2] > 5, `${rock.end.pos}`)
})

test('up and over: each edge as its height asks for it, quickly, and with the stick held at a run', async () => {
  for (const [tall, ...names] of [[1.9, 'scramble'], [2.3, 'scramble'], [3.2, 'hang', 'pull_up'], [4.1, 'two_steps', 'hang', 'pull_up']]) {
    const f = await film(wall(tall, "body: 'static'", 6, 6), 'run 0.62, jump 0.35, run 1.4'); did(f, 'jump', ...names, 'go'); if (tall === 1.9) assert.ok(!f.moves.includes('hang'), said(f)); const i = f.steps.findIndex((x) => x.move === 'go' && x.pos[1] > tall - 0.05), up = f.steps[i]
    assert.ok(up, `${tall} m: ${said(f)}`); assert.ok(Math.hypot(up.vel[0], up.vel[2]) > 3, `${tall} m: he comes over it at ${up.vel}`); const first = f.first(names.at(-1)); assert.ok(up.t - first.t < 0.45, `${tall} m: ${(up.t - first.t).toFixed(2)} s`)
  }
  const high = await film(wall(5, "body: 'static'", 6, 6), 'run 0.62, jump 0.35, run 1.4, stop 0.4'); assert.ok(high.end.pos[1] < 0.1 && !high.moves.includes('hang'), `5 m: ${said(high)}`)
  // Up the shaft of a chimney three metres wide, by kicks alone.
  const shaft = await film(`for (const s of [-1, 1]) g.box({ pos: [s * 2, 4, 3], size: [1, 8, 6], body: 'static' })`, 'run 0.3, left+run 0.1, jump 0.25, wait 0.12, jump 0.2, wait 0.15, jump 0.2, wait 0.15, jump 0.2, wait 0.15'); assert.ok(shaft.steps.filter((x, i, l) => x.move === 'wall_kick' && l[i - 1].vel[1] < x.vel[1] - 3).length >= 3, said(shaft)); assert.ok(Math.max(...shaft.steps.map((x) => x.pos[1])) > 4, 'over four metres up')
})

test('over low things with a hand on them, along walls, and nothing of his speed is lost', async () => {
  const v = (x) => Math.hypot(x.vel[0], x.vel[2]), fence = `g.box({ pos: [0, 0.45, 5], size: [5, 0.9, 0.3], body: 'static' })`
  for (const [text, how] of [['run 0.7, jump 0.15, run 0.8', 'jump'], ['sprint 1.4', 'by himself']]) { const f = await film(fence, text); did(f, 'vault', 'go'); const a = f.steps[f.steps.findIndex((x) => x.move === 'vault') - 1], b = f.steps.filter((x) => x.move === 'vault').at(-1); assert.ok(v(b) > 0.93 * v(a), `${how}: from ${v(a)} to ${v(b)}`); assert.ok(Math.max(...f.at('vault').map((x) => x.pos[1])) < 0.95, 'as low as he can'); assert.ok(f.during('vault').some((p) => p.seen.held.handL || p.seen.held.handR), 'a hand on it') }
  const run = await film(`g.box({ pos: [1.05, 2, 11], size: [0.6, 4, 14], body: 'static' })`, 'sprint 0.7, turn 14, sprint+jump 0.3, sprint 1.2'), w = run.at('wall_run'), long = w.at(-1).pos[2] - w[0].pos[2]; assert.ok(long > 5.4, `along the wall for ${long} m: ${said(run)}`); assert.ok(v(w.at(-1)) > 0.97 * v(w[0]) && Math.min(...w.map((x) => x.pos[1])) > 0.5)
  // The same wall counts once in a flight: he does not run on for ever.
  assert.equal(run.steps.filter((x, i, l) => x.move === 'wall_run' && l[i - 1].move !== 'wall_run').length, 1)
  const kick = await film(`g.box({ pos: [1.05, 2, 11], size: [0.6, 4, 14], body: 'static' })`, 'sprint 0.7, turn 14, sprint+jump 0.3, sprint 0.25, jump 0.3, until land'); did(kick, 'wall_run', 'wall_kick'); const k = kick.at('wall_kick')[3]; assert.ok(k.vel[0] < -4 && k.vel[2] > 4, `out and on: ${k.vel}`)
})

test('bars are caught on the way up, from a stand, at a run and at a sprint, before his head is anywhere near them; and off them he goes on, not up through them', async () => {
  for (const who of ['adventurer_f', 'knight_m', 'goblin']) { const k = who === 'goblin' ? 0.72 : 1, y = 2.6 * k
    for (const text of ['run 0.4, jump 0.3, until bars, run 1, jump 0.3, until land', 'sprint 0.35, jump 0.3, until bars, run 1, jump 0.3, until land', 'run 0.55, stop 0.5, jump 0.3, until bars, stop 0.6, jump 0.1, until land'].slice(0, who === 'adventurer_f' ? 3 : 1)) {
      const f = await film(`g.bars([0, ${y}, 2.4], [0, ${y}, 10], { w: 1 })`, text, { who }); did(f, 'bars', 'leap_off'); const from = f.steps.find((x) => x.move === 'jump').t, on = f.first('bars').t
      assert.ok(on - from < 0.2, `${who}, ${text}: he has them after ${(on - from).toFixed(2)} s`)
      for (const p of f.frames) if (p.t > from) { const h = f.joint(p, 'head'); if (h[2] > 2.6 && h[2] < 9.8) assert.ok(h[1] < y - 0.02, `${who}, ${text}: his head is ${(h[1] - y).toFixed(2)} m over them at ${p.t.toFixed(2)}`) }
      for (const limb of ['handL', 'handR']) assert.ok(held(f, 'bars', limb, 0.3) > 0.4, `${who}: ${limb} ${held(f, 'bars', limb, 0.3)}`)
    }
  }
})

test('two steps up a wall bring his hands to the edge however late he has jumped', async () => {
  const s = await lawn(wall(3.9, undefined, 11), { hero: 'skills: true' }), r = await s.eval(async (g) => {
    const h = g.state.hero, out = []; for (const fast of [false, true]) for (const before of [0.1, 0.4, 0.8, 1.3, 1.8]) {
      h.pos.set(0, 0, 0); h.vel.set(0, 0, 0); h.yaw = 0; h._snap(); let t = -1, top = 0; const did = []; for (let i = 0; i < 260 && t < 75; i++) {
        const press = t < 0 && 10 - h.radius - h.pos.z < before; if (press) t = 0; else if (t >= 0) t++; g.player.input.set({ dir: { x: 0, z: 1 }, hold: [...fast ? ['sprint'] : [], ...t >= 0 && t < 16 ? ['jump'] : []], press: press ? ['jump'] : [] }); await window.__geco.tick(1); if (t >= 0 && did.at(-1) !== h.motion.name) did.push(h.motion.name); if (h.grounded) top = Math.max(top, h.pos.y)
      } out.push([`${fast ? 'sprint' : 'run'}, ${before} m before it: ${did.join(' ')}`, top])
    } return out
  }); for (const [say, top] of r) { assert.ok(top > 3.8, say); assert.match(say, /two_steps (hang pull_up|scramble)/ /* over it in one go, if he comes up high enough */) } await s.close()
})

test('whoever sneaks over a deep edge, or has pressed it a step too early, lets himself down; and leaps from edge to edge over a gap', async () => {
  const roof = "g.box({ pos: [0, 1.95, 5], size: [6, 3.9, 6], body: 'static' })", start = { hero: 'pos: [0, 3.9, 5], skills: true' }
  for (const text of ['hold crouch, run 2.6', 'hold crouch, walk 4', 'walk 1.15, walk+crouch 0.1, walk 1.4']) { const f = await film(roof, text, start); did(f, 'lower', 'hang'); assert.ok(f.end.pos[1] > 1.5 && f.end.move === 'hang', `${text}: ${said(f)}, at ${f.end.pos[1].toFixed(1)} m`) }
  const f = await film(roof, 'run 1.6', start); assert.ok(!f.moves.includes('lower'), said(f))
  const TWO = `${wall(3.2, undefined, 5, 3)}; g.box({ pos: [3.3, 1.5, 5], size: [1.2, 3, 2], body: 'static' })`, l = await film(TWO, 'run 0.45, jump 0.35, until hang, left+run 0.5, left+jump 0.1, left+run 0.5, stop 0.5, right+run+jump 0.1, right+run 0.4, stop 0.4'); did(l, 'hang', 'edge_leap', 'hang', 'edge_leap', 'hang')
  const [there, back] = [l.steps.filter((x, i, a) => x.move === 'hang' && a[i - 1]?.move === 'edge_leap')].flat(); assert.ok(there.pos[0] > 2.5 && Math.abs(back.pos[0]) < 1.6, `${there.pos[0]}, ${back.pos[0]}`); for (const limb of ['handL', 'handR']) assert.ok(held(l, 'hang', limb, 0.1) > 0.85, `${limb}: ${held(l, 'hang', limb, 0.1)}`)
  // With nothing there a jump pulls him up as ever.
  did(await film(wall(3.2, undefined, 5, 3), 'run 0.45, jump 0.35, until hang, left+run 0.9, left+jump 0.1, until go'), 'hang', 'pull_up')
})

test('an edge ends, and both his hands stay on it: caught at its very corner, let down beside it, or leapt along to its end', async () => {
  for (const [who, top] of [['adventurer_f', 3.2], ['goblin', 2.56], ['toy_knight', 2.75]]) {
    const s = await bare(`g.plane({ size: [200, 0, 200], mat: 'olive' }); g.box({ pos: [0, ${top / 2}, 5], size: [3, ${top}, 2], body: 'static' }); g.state.hero = g.character('${who}', { pos: [0, 0], control: true, skills: true, camera: { mode: 'third', yaw: 0 } })`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact']`, tool: { quality: 'high' } }), { g } = s, h = g.state.hero, i = g.player.input
    const go = async (n, dir = [0, 0], press = [], until) => { for (let k = 0; k < n && !until?.(); k++) { i.set({ dir: { x: dir[0], z: dir[1] }, press: k ? [] : press, hold: press }); await s.tick(1); s.frame(1 / 60, 1) } }, put = async (x, y, z, yaw) => { i.set({ dir: { x: 0, z: 0 }, press: [], hold: [] }); h.skills.stop(); h.pos.set(x, y, z); h.vel.set(0, 0, 0); h.yaw = yaw; h._snap(); await go(12) }
    const hangs = () => h.motion.name === 'hang', held = (what) => { assert.ok(hangs(), `${who}, ${what}: he does ${h.motion.name}`); for (const q of h._look.limbs.hands) { const p = q.at.clone().applyMatrix4(h.pivot.matrixWorld), by = Math.abs(p.x) - 1.5; assert.ok(q.held && by < 0.01, `${who}, ${what}: ${q.name} is ${(by * 100).toFixed(0)} cm beside the edge, held: ${q.held}`) } assert.ok(Math.abs(h.pos.x) < 1.5 - 0.2, `${who}, ${what}: he hangs at ${h.pos.x.toFixed(2)}`) }
    for (const x of [-1.4, -1.25, 1.35]) { await put(x, 0, 2.6, 0); await go(10, [0, 1]); await go(80, [0, 1], ['jump'], hangs); await go(35); held(`caught at ${x}`) }
    for (const x of [-1.4, 1.4]) { await put(x, top + 0.02, 5, Math.PI); await go(120, [0, -0.6], ['crouch'], hangs); await go(35); held(`let down at ${x}`) }
    for (const [x, way] of [[0.4, -1], [-0.3, 1], [0.1, -1]]) { await put(x, 0, 2.6, 0); await go(10, [0, 1]); await go(80, [0, 1], ['jump'], hangs); await go(14); await go(3, [way, 0], ['jump']); const leapt = h.motion.name === 'edge_leap'; await go(70, [0, 0], [], () => leapt && hangs()); await go(35); assert.ok(leapt, `${who}: no leap from ${x}`); held(`leapt from ${x}`) }
    assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
test('a wall that names its knobs has his hands and feet on them', async () => {
  const s = await lawn(`const holds: [number, number, number][] = []; for (let r = 0; r < 12; r++) for (let c = 0; c < 11; c++) holds.push([-2.7 + c * 0.54 + (r % 2) * 0.2, -2.7 + r * 0.48, -1.05]); g.state.rock = g.box({ pos: [0, 3, 5], size: [6, 6, 2], body: 'static', climb: { holds } })`, { hero: 'skills: true' })
  await keys(s, 'run 0.5, jump 0.3, until climb, run 0.9, stop 0.6, right+run 0.7, stop 0.6')
  const r = await s.eval((g) => { const h = g.state.hero, { holds } = g.state.rock.data.climb; return { move: h.motion.name, off: Object.values(h._look.limbs.all).filter((l) => l.track.toOut > 0.01).map(({ track: { to } }) => Math.min(...holds.map((q) => Math.hypot(q[1] - to.x, Math.abs(q[0]) - Math.abs(to.y))))) } })
  assert.equal(r.move, 'climb'); assert.ok(r.off.length >= 3 && r.off.every((d) => d < 0.1), `on knobs, metres beside their middle: ${r.off}`); await s.close()
})

test('every tree is something to climb: at once from a leap, with hands on its bark however it leans, up through its leaves until his shoulders are over them, and down again', async () => {
  for (const [tree, tall, more = ''] of [['oak', 8.2], ['apple', 5], ['poplar', 12], ['pine', 10], ['palm', 9, ', tag: "palm"']]) {
    const f = await film(`g.scatter('${tree}', { count: 1, from: [0, 3.8], r: 0.01, scale: [1, 1]${more} })`, 'run 0.35, jump 0.3, until pole, run 0.8, left+run 0.4, ahead+run 6, stop 0.4, back+run+jump 0.3, until land, stop 0.3'), l = f.during('pole'); did(f, 'jump', 'pole', 'pole_top', 'leap_off')
    for (const m of ['hang', 'pull_up', 'two_steps', 'wall_slide']) assert.ok(!f.moves.includes(m), `${tree}: nobody hangs from the end of what stops people: ${said(f)}`)
    const top = f.at('pole_top').at(-1).pos[1]; assert.ok(Math.abs(top - (tall - 1)) < 0.05, `${tree}: he stands at ${top.toFixed(2)} m`); for (const limb of ['handL', 'handR']) assert.ok(held(f, 'pole', limb, 0.3) > 0.8, `${tree}: ${limb} is on it for ${held(f, 'pole', limb, 0.3)} of the time`); assert.ok(l.length > 20 && f.end.pos[1] < 0.1, `${tree}: ${l.length} pictures of ${said(f)}, at ${f.end.pos}`)
  }
  // From its trunk over to a wall behind him that is made for climbing.
  did(await film("g.scatter('oak', { count: 1, from: [0, 3.8], r: 0.01, scale: [1, 1] }); g.box({ pos: [0, 3, -1.6], size: [6, 6, 2], body: 'static', climb: true })", 'run 0.35, jump 0.3, until pole, run 0.8, back+run+jump 0.3, until climb, stop 0.3'), 'pole', 'leap_off', 'climb')
  // The same holds for a wood of kilometres, which nobody has planted: there a trunk is only solid while somebody is near.
  const s = await bare(`g.state.w = g.world({ biome: 'pinewood', size: 4000, seed: 'far', sky: false, ambience: false }); g.state.h = g.character('adventurer_f', { pos: [0, 0], control: true, skills: true })`, { config: "controls: ['jump', 'crouch', 'interact']" }), r = await (async ({ g }) => {
    const { w, h } = g.state, trees = []; w.soil.trunks(-150, -150, 150, 150, (x, y, z, r, tall) => { if (tall > 5 && r < 0.5 && Math.hypot(x, z) > 15) trees.push([x, y, z]) }); const [x, , z] = trees.sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]))[0]
    h.pos.set(x, w.height(x, z - 2.6), z - 2.6); h.yaw = 0; h.vel.set(0, 0, 0); h._snap(); await s.run(0.4); const from = h.pos.y, i = g.player.input; i.set({ dir: { x: 0, z: 1 } }); await s.run(0.3); i.set({ dir: { x: 0, z: 1 }, hold: ['jump'], press: ['jump'] }); await s.run(0.3); i.set({ dir: { x: 0, z: 1 }, hold: [] }); await s.run(3); return { up: h.pos.y - from, move: h.motion.name }
  })(s); assert.ok(r.up > 3, `in a wood of kilometres: ${JSON.stringify(r)}`); await s.close()
})
test('ivy grows on flat walls and round towers, is climbed there, and is gone when it is taken away', async () => {
  const f = await film(wall(5) + "; g.ivy({ at: [0, 0, 4], size: [3, 5], rot: Math.PI, bloom: true })", 'run 0.5, jump 0.3, until climb, run 1, left+run 0.5, ahead+run 0.1, until pull_up, until go, stop 0.3'); did(f, 'climb', 'pull_up'); assert.ok(Math.abs(f.end.pos[1] - 5) < 0.05, `on the wall it grows on: ${f.end.pos}, ${said(f)}`)
  const code = 'g.cylinder({ pos: [0, 5, 7.6], r: 3.6, h: 10 }); const ivy = g.ivy({ at: [0, 0, 4], size: [7, 6], rot: Math.PI, round: 3.6 })', r = await film(code, 'run 0.5, jump 0.3, until climb, run 1, left+run 2.2, stop 0.3'), [x, , z] = r.end.pos; assert.equal(r.end.move, 'climb'); assert.ok(x > 2 && Math.abs(Math.hypot(x, z - 7.6) - 3.6) < 0.6, `round the tower with it: ${r.end.pos}`)
  assert.ok(!(await film(code + '; ivy.remove()', 'run 0.5, jump 0.3, run 1')).moves.includes('climb'))
})
test('a swing tells the moment to let go, and whoever meets it flies further', async () => {
  for (const [code, move, late] of [['g.rope({ at: [0, 6.2, 3.4], h: 4.6 })', 'rope', 40], ['g.bar({ at: [0, 2.7, 3.6] })', 'high_bar', 14]]) {
    const fly = async (wait) => {
      const s = await lawn(code, { hero: 'skills: true' }), r = await s.eval(async (g, { move, wait }) => {
        const h = g.state.hero, b = h.skills.by.b; let perfect = 0; h.on('perfect', () => perfect++); const go = async (n, o, until) => { for (let i = 0; i < n && !until?.(); i++) { g.player.input.set({ dir: { x: 0, z: 1 }, hold: o?.press ?? [], press: i ? [] : o?.press ?? [] }); await window.__geco.tick(1) } }
        await go(24); await go(60, { press: ['jump'] }, () => h.motion.name === move); const on = h.motion.name; await go(110); await go(600, {}, () => b.ripe === g.clock.tick && h.vel.z > 0); await go(wait); const z = h.pos.z; await go(12, { press: ['jump'] }); await go(200, {}, () => h.grounded); return { on, out: h.pos.z - z, perfect }
      }, { move, wait }); await s.close(); return r
    }
    const good = await fly(0), bad = await fly(late); assert.equal(good.on, move); assert.equal(good.perfect, 1, move); assert.equal(bad.perfect, 0, move); assert.ok(good.out > bad.out + 1.5, `${move}: ${good.out.toFixed(1)} m, and ${bad.out.toFixed(1)} too late`)
  }
})

test('nothing is ever grabbed that the stick did not ask for', async () => {
  const holds = /^(hang|pull_up|scramble|climb|ladder|pole|bars|high_bar|rope|wall_run|wall_slide|two_steps|vault|lower|zip)$/, none = async (code, text, why, o) => { const f = await film(code, text, o); assert.ok(!f.moves.some((m) => holds.test(m)), `${why}: ${said(f)}`) }, up = (x, y, z) => `; hero.pos.set(${x}, ${y}, ${z})`
  // Falling past it without the stick, or with the stick the other way.
  for (const [what, code, x, z] of [['an edge', wall(3), 0, 3.62], ['rock', wall(6, ROCK), 0, 3.62], ['a ladder', 'g.ladder({ at: [0, 0, 2.5], h: 6, rot: Math.PI })', 0, 2.1], ['a pole', 'g.pole({ at: [0, 0, 2.5], h: 6 })', 0, 2.05], ['bars', 'g.bars([0, 2.5, 0], [0, 2.5, 5])', 0, 2], ['a bar', 'g.bar({ at: [0, 2.6, 2.4] })', 0, 2]]) { await none(code + up(x, 5, z), 'wait 1.2', `${what}, without the stick`); await none(code + up(x, 5, z), `${what === 'bars' ? 'left' : 'back'}+run 0.6`, `${what}, away from it`) }
  // Walking up to things, or along them.
  await none(wall(3), 'walk 2.4, stop 0.2', 'an edge, on foot'); await none(wall(6, ROCK), 'run 0.5, turn 80, run 1, stop 0.2', 'rock, along it'); await none('g.ladder({ at: [1, 0, 2.5], h: 6, rot: Math.PI })', 'run 1.2', 'past a ladder')
  await none(`g.box({ pos: [0, 0.45, 5], size: [5, 0.9, 0.3], body: 'static' })`, 'run 1.2, stop 0.2', 'a fence, at a run without a press'); await none(`g.box({ pos: [0, 1.6, 0], size: [4, 3.2, 4], body: 'static' })` + up(0, 3.2, 0), 'walk 0.8, stop 0.4', 'the edge of a roof')
  await none(`g.box({ pos: [1.05, 2, 11], size: [0.6, 4, 14], body: 'static' })`, 'sprint 0.7, jump 0.3, sprint 0.5, until land', 'a wall beside him, straight ahead'); await none('g.pole({ at: [0.55, 0, 6], h: 4 })', 'sprint 0.7, jump 0.3, sprint 0.6', 'past a pole')
  await none(wall(6), 'run 0.55, jump 0.06, back+run 0.6, stop 0.3', 'two steps up, with the stick taken back')
  // A jump on the spot at the edge of a roof stays one, and so does one over a gap, however slow he was. Only over an open drop he hops down.
  const roof = `g.box({ pos: [0, 1.1, 0], size: [6, 2.2, 4], body: 'static' })${up(0, 2.2, 1.7)}`, spot = await film(roof, 'jump 0.3, until land, stop 0.2'); did(spot, 'jump'); assert.ok(!spot.moves.includes('hop_down') && spot.end.pos[1] > 2.1, `${said(spot)}, ${spot.end.pos}`)
  const gap = await film(`${roof}; g.box({ pos: [0, 1.1, 6.6], size: [6, 2.2, 4], body: 'static' })`, 'run+jump 0.35, until land, run 0.2'); assert.ok(!gap.moves.includes('hop_down') && gap.end.pos[1] > 2.1, `${said(gap)}, ${gap.end.pos}`); did(await film(roof, 'walk 0.05, walk+jump 0.1, until land, stop 0.2'), 'hop_down')
})

test('every hold has its ways out, and a press that lets go starts nothing else', async () => {
  for (const [what, [code, text, move]] of Object.entries(THINGS)) {
    const on = text.replace(/, stop [\d.]+$/, '').replace(/run 1.6$/, 'run 0.4').replace(/run 1.2$/, 'run 0.8'), off = await film(code, `${on}, stop 0.2, crouch 0.1, stop 0.15`); did(off, move, 'let_go'); assert.ok(!/pound|crouch|slide/.test(off.moves.slice(off.moves.indexOf('let_go')).join()), `${what}: ${said(off)}`)
    const leap = await film(code, `${on}, back+run 0.08, jump 0.3, until land`), how = leap.moves.find((m) => /^(leap_off|kick_off)$/.test(m)); assert.ok(how, `${what}: ${said(leap)}`); assert.ok(leap.end.pos[2] < leap.at(move).at(-1).pos[2] - 1 || what === 'bar', `${what}: he leaps where the stick points, to ${leap.end.pos}`)
  }
  const rope = await film('g.rope({ at: [0, 5, 4.5], h: 4 })', 'run 0.5, jump 0.3, until rope, run 0.55, jump 0.3, until land'); did(rope, 'rope', 'leap_off', 'go'); assert.ok(rope.end.pos[2] > 8, `the swing carries him on, to ${rope.end.pos}`)
  // Over an edge backwards, and down a ladder that hangs under it.
  const roof = `g.box({ pos: [0, 1.75, 0], size: [6, 3.5, 4], body: 'static' }); hero.pos.set(0, 3.5, 0)`, down = await film(roof, 'walk 0.95, stop 0.1, crouch 0.2, stop 0.8'); did(down, 'lower', 'hang'); assert.equal(down.moves.at(-1), 'hang'); const rungs = await film(`${roof}; g.ladder({ at: [0, 0, 2.1], h: 3.5 })`, 'walk 1.3, until ladder, run 0.9, stop 0.3'); did(rungs, 'lower', 'ladder'); assert.ok(rungs.end.pos[1] < 1.6 && !rungs.moves.includes('pull_up'), `${said(rungs)}, ${rungs.end.pos}`)
  // Who still holds the stick out over the edge does not mean up, or away from it, when he hangs there with his face to the wall: that begins with the next push.
  const still = await film(roof, 'walk 0.95, walk+crouch 0.2, walk 0.8'); assert.equal(still.moves.at(-1), 'hang', said(still)); const again = await film(roof, 'walk 0.95, walk+crouch 0.2, walk 0.6, stop 0.1, run 0.6'); did(again, 'lower', 'hang'); assert.notEqual(again.moves.at(-1), 'hang')
})

test('a blow loosens a hand, a second one or a hard one brings him down', async () => {
  const hit = (...at) => `${wall(3.2)}; ${at.map(([t, n]) => `g.after(${t}, () => hero.hurt(${n}))`).join('; ')}`, on = 'run 0.45, jump 0.35, until hang, stop 2.4', o = { hero: 'skills: true, hp: 100' }
  const one = await film(hit([1.6, 12]), on, o); did(one, 'hang', 'grip_slip', 'hang'); assert.equal(one.moves.at(-1), 'hang', said(one)); const slip = one.during('grip_slip').slice(4, -2); assert.ok(slip.every((p) => p.seen.held.handL !== p.seen.held.handR), 'one hand holds, the other does not')
  const two = await film(hit([1.6, 12], [2.6, 12]), on, o); did(two, 'grip_slip', 'let_go', 'go'); const hard = await film(hit([1.6, 60]), on, o); did(hard, 'hang', 'let_go', 'go'); assert.ok(!hard.moves.includes('grip_slip'))
  const tired = await film(wall(6, ROCK), 'run 0.5, jump 0.2, until climb, stop 3', { hero: 'skills: { climb: 1 }' }); did(tired, 'climb', 'grip_slip', 'climb', 'let_go')
})

test('a toy lowering over the ladder plants both hands without folding its wrists backwards', async () => {
  const { s } = await yard('ladders'), { g } = s
  g.state.body = 1
  g.player.input.set({ press: ['body'] })
  await s.tick(1)
  g.player.input.set({ press: [] })
  await s.tick(3)
  const h = g.player.entity, { pose, limbs } = h._look
  assert.equal(h.modelName, 'toy_knight')
  let done = false, count = 0, both = 0, bend = 0, clearance = Infinity
  const helmet = h._look.body, point = h.pos.clone()
  const ladder = g.state.yard.stations.find((s) => s.id === 'ladders')
  const edge = ladder.at[1] - 0.65
  g.state.yard.show('ladders').then(() => { done = true })
  for (let i = 0; !done && i < 300; i++) {
    await s.tick(1); s.frame(1 / 60, 0)
    if (h.motion.name === 'lower') {
      // Clearance to the wooden deck and the vertical face just below it.
      const head = helmet.bones[5]
      head.updateWorldMatrix(true, false)
      for (let k = 0; k < helmet.head.length; k += 3) {
        point.fromArray(helmet.head, k).applyMatrix4(head.matrixWorld)
        clearance = Math.min(clearance, Math.max(point.y - 3, edge - point.z))
      }
    }
    if (h.motion.name !== 'lower' || !limbs.hands.every((arm) => arm.grip && arm.t >= arm.way)) continue
    count++
    if (limbs.hands.every((arm) => arm.held)) both++
    for (const arm of limbs.hands) {
      const j = arm.first + 2, turn = h.quat.clone().fromArray(pose.G, 4 * j)
      const fingers = h.pos.clone().set(arm.side, 0, 0).applyQuaternion(turn)
      const forearm = h.pos.clone().fromArray(pose.P, 3 * j).sub(h.pos.clone().fromArray(pose.P, 3 * j - 3))
      bend = Math.max(bend, fingers.angleTo(forearm))
    }
  }
  assert.ok(Number.isFinite(clearance) && clearance >= -0.005, `helmet entered the platform by ${-clearance} m`)
  assert.ok(done && count >= 12 && both === count && bend < 1.65, JSON.stringify({ count, both, bend }))
  assert.deepEqual(s.errors(true), [])
  await s.close()
})

test('from the last rungs of a ladder he steps over to what he can reach, though it lies lower than its end: a roof, a floor a little further on or beside him; with a jump he leaps on over it', async () => {
  for (const camera of ['third', 'top']) {
    const s = await bare(`g.plane({ size: 200, mat: 'olive' }); g.state.h = g.character('adventurer_f', { control: true, skills: true, camera: '${camera}' })`, { config: `controls: ['hero']` }), { g } = s, h = g.state.h, i = g.player.input, box = (x, y, z, w, k, d) => g.box({ pos: [x, y + k / 2, z], size: [w, k, d], body: 'static' })
    /** With the stick held at it he climbs, and lets go of everything as soon as he is over or can get no further. */
    const up = async (high, make, keys) => {
      const all = [make(), g.ladder({ at: [0, 0, 0], h: high, rot: Math.PI })].flat(); i.set({ dir: null, hold: [] }); h.vel.set(0, 0, 0); h.pos.set(0, 0, -1.6); h.yaw = 0; h._snap(); await s.tick(20); let n = 0, over = false
      for (; n < 200 && !(over && h.grounded); n++) { i.set({ dir: { x: 0, z: 1 } }); keys?.(n); await s.tick(1); over ||= /pull_up|leap_off/.test(h.motion.name) } i.set({ dir: null }); await s.tick(20); const at = [...h.pos.toArray().map((x) => +x.toFixed(1)), h.motion.name]; for (const e of all) e.remove(); await s.tick(3); return at
    }
    const flat = (from) => () => box(0, 0, from + 2, 6, 3, 4), tiles = () => { const m = box(0, 0, 0, 6, 0.2, 5), a = 0.9; m.data.steep = 1; m.pos.set(0, 3 + Math.sin(a) * 2.5, 0.3 + Math.cos(a) * 2.5); m.quat.setFromAxisAngle(new m.pos.constructor(1, 0, 0), -a); return m }, on = (l, what) => { assert.equal(l[3], 'go', `${camera}, ${what}: ${l}`); return l }
    for (const more of [0, 0.4, 0.8]) for (const [what, make] of [['a flat roof', flat(0.2)], ['one half a metre off', flat(0.7)]]) { const [x, y, z] = on(await up(3 + more, make), `${what}, ${more} m lower than its end`); assert.deepEqual([x, y], [0, 3], `${camera}, ${what}`); assert.ok(z > 0.2) }
    for (const more of [0, 0.4, 1]) assert.ok(on(await up(3 + more, tiles), `tiles, ${more} m lower at the eaves`)[1] > 3.3); assert.deepEqual(on(await up(4, () => box(-1.9, 2.8, 0, 2.4, 0.2, 3)), 'a landing beside him').slice(0, 2), [-1, 3])
    // Nothing is there: he stays, and is not moved through a wall or into the air.
    for (const make of [() => [], () => box(0, 0, 1.2, 6, 9, 1), () => [box(0, 0, 2.2, 6, 3, 4), box(0, 0, 0.4, 6, 9, 0.2)], () => [box(0, 0, 2.2, 6, 3, 4), box(0, 4.2, 2.2, 6, 0.2, 4)]]) assert.equal((await up(3.8, make))[3], 'ladder', camera)
    // Far below the end nobody steps, but a jump takes him there; and half way up he goes faster with it, as ever.
    assert.equal((await up(6, flat(0.2)))[3], 'ladder'); assert.ok(on(await up(6, flat(0.2), (n) => { if (n === 170) i.set({ press: ['jump'] }) }), 'a jump from the last rungs')[2] > 0.2); if (camera === 'top') { await s.close(); continue }
    let hop = ''; await up(6, () => [], (n) => { if (n === 50) i.set({ press: ['jump'] }); if (n > 50 && n < 60) hop += h.motion.name }); assert.equal(hop, 'ladder'.repeat(9))
    // To a landing beside it he steps from the middle of the ladder, where the stick says so.
    { const l = await up(6, () => box(-1.9, 2.8, 0, 2.4, 0.2, 3), () => { if (h.pos.y > 2.7) i.set({ dir: { x: -1, z: 0 } }) }); assert.deepEqual([l[1], l[3]], [3, 'go'], `${l}`) }
    assert.deepEqual(s.errors(true), []); await s.close()
  }
})

test('whoever hangs or climbs goes up with the stick up from wherever one looks at him, and aside to where left and right lie in the picture; with keys, a stick and a thumb', async () => {
  const code = `g.plane({ size: 500, mat: 'olive' }); g.state.h = g.character('adventurer_f', { control: true, skills: true, camera: { mode: 'third' }, pos: [0, -20] }); g.box({ pos: [0, 1.7, 3], size: [14, 3.4, 4], round: 0 }); g.cylinder({ pos: [30, 1.7, 3], r: 2, h: 3.4 }); g.box({ pos: [60, 3, 3], size: [12, 6, 2], climb: true, round: 0 }); g.box({ pos: [90, 2.5, 3], size: [6, 5, 2], round: 0 }); g.ladder({ at: [90, 0, 2], rot: Math.PI, h: 5 }); g.pole({ at: [120, 0, 3], h: 6 }); g.bars([150, 2.6, -3], [150, 2.6, 6]); g.rope({ at: [180, 8, 3], h: 6.6 })`
  const s = await bare(code, { config: `controls: ['hero']` }), { g } = s, h = g.state.h, i = g.player.input, on = () => ['hang', 'climb', 'ladder', 'pole', 'bars'].includes(h.motion.name), AT = { ledge: 0, tower: 30, ivy: 60, ladder: 90, pole: 120, bars: 150 }, bad = []
  /** Brings him to it with the stick at rest, and turns the view so many degrees round him. */
  const takes = async (what, view) => {
    i.set({ yaw: 0, move: [0, 0], hold: [], press: ['crouch'] }); await s.tick(30); h.vel.set(0, 0, 0); h.pos.set(AT[what], 0.05, what === 'bars' ? -1 : what === 'pole' ? 2 : 0.2); h._snap(); h.yaw = 0; i.set({ yaw: 0, move: [0, 0], hold: [] }); await s.tick(45); i.set({ move: [0, 1], hold: ['jump'], press: ['jump'] }); for (let n = 0; n < 60 && !on(); n++) { await s.tick(1); if (n === 24) i.set({ hold: [] }) }
    i.set({ move: [0, 0], hold: [] }); if (/ladder|ivy|pole/.test(what)) { i.set({ move: [0, 1] }); await s.tick(30); i.set({ move: [0, 0] }) } await s.tick(20); assert.ok(on(), `${what}: ${h.motion.name}`); i.set({ yaw: -view * Math.PI / 180, move: [0, 0] }); await s.tick(4)
  }
  for (const what of Object.keys(AT)) for (const view of [0, 50, 90, 130, 180, 230, 270, 310]) for (const [name, x, y] of [['up', 0, 1], ['up and right', 0.6, 0.75], ['up and left', -0.6, 0.75], ['right', 1, 0], ['left', -1, 0]]) {
    await takes(what, view); const p = h.pos.clone(), a = view * Math.PI / 180; i.set({ move: [x, y] }); let up = 0; for (let n = 0; n < 36; n++) { await s.tick(1); up = Math.max(up, h.motion.name === 'pull_up' ? 9 : h.pos.y - p.y) } const right = -Math.cos(a) * (h.pos.x - p.x) - Math.sin(a) * (h.pos.z - p.z)
    if (what === 'bars') { if (y === 1 && Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < 0.3) bad.push(`${what}, view ${view}, ${name}: he stays`); continue }
    // Along what he sees from its end no way leads to the left or right; a ladder has none at all.
    if (y ? up < 0.25 : what !== 'ladder' && view % 180 !== 90 && what !== 'pole' && (up > 0.25 || right * x < 0.15)) bad.push(`${what}, view ${view}, ${name}: ${up > 5 ? 'pulls up' : `${up.toFixed(1)} m up`}, ${right.toFixed(1)} m to the right, ${h.motion.name}`)
  }
  // A rope swings to where the stick points. Looked at from the side that is left and right, and up and down climb.
  for (const view of [70, 90, 110, 250, 270, 290]) for (const [name, x, y] of [['up', 0, 1], ['down', 0, -1], ['right', 1, 0], ['left', -1, 0]]) {
    i.set({ yaw: 0, move: [0, 0], hold: [], press: ['crouch'] }); await s.tick(30); h.vel.set(0, 0, 0); h.pos.set(180, 0.05, 1.9); h._snap(); h.yaw = 0; i.set({ move: [0, 0], hold: [] }); await s.tick(45); i.set({ move: [0, 0.5], hold: ['jump'], press: ['jump'] }); for (let n = 0; n < 60 && h.motion.name !== 'rope'; n++) await s.tick(1); assert.equal(h.motion.name, 'rope')
    i.set({ yaw: -Math.PI / 2, move: [0, 1], hold: ['sprint'] }); await s.tick(60); i.set({ move: [0, 0], hold: [] }); await s.tick(200); i.set({ yaw: -view * Math.PI / 180, move: [0, 0] }); await s.tick(2); const m = h.skills.by.b, held = m.mark, p = h.pos.clone(), a = view * Math.PI / 180; i.set({ move: [x, y] }); await s.tick(30)
    const up = held - m.mark, right = -Math.cos(a) * (h.pos.x - p.x) - Math.sin(a) * (h.pos.z - p.z); if (y ? up * y < 0.5 : Math.abs(up) > 0.05 || right * x < 0.15) bad.push(`rope, view ${view}, ${name}: ${up.toFixed(1)} m up it, ${right.toFixed(1)} m to the right`)
  }
  assert.deepEqual(bad, []); s.close()
  for (const by of ['keys', 'pad', 'touch']) for (const side of [1, -1, 2]) {
    const s = await bare(code, { config: `controls: ['hero']` }), { g } = s, h = g.state.h, cam = g.player.camera, hand = await thumbs(s, by), run = async (o, n, done = () => false) => { for (; n > 0 && !done(); n--) { hand.press(o); await s.tick(1); s.frame() } }
    h.pos.set(0, 0.05, -1.5); h._snap(); h.yaw = cam.yaw = 0; g.camera.cut(); await run(null, 20); await run({ dir: { x: 0, z: 1 } }, 12); await run({ dir: { x: 0, z: 1 }, hold: ['jump'], press: ['jump'] }, 60, () => h.motion.name === 'hang'); await run(null, 30); assert.equal(h.motion.name, 'hang', by)
    cam.yaw = side * Math.PI / 2; g.camera.cut(); await run(null, 20); assert.equal(h.motion.name, 'hang', by); await run({ move: [0, 1] }, 60); assert.ok(h.pos.y > 3.3 && h.grounded, `${by}, seen from ${side === 2 ? 'before' : 'beside'} him: up leaves him at ${h.pos.y.toFixed(1)} m, ${h.motion.name}`); s.close()
  }
})
