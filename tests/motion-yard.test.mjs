// The Playground (examples/playground): the yard as a whole, its signs, what every station shows, the heights of sizes.ts with the real body, the
// lap both ways and on every body, the ways that no sign tells of, the tools, the double, the title, the town, and what it all costs. Everything by
// presses, nothing by looking.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { play } from './harness.mjs'
import { parse } from './motion-kit.mjs'

const dir = new URL('../examples/playground/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, dir), 'utf8'), files = Object.fromEntries(fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts') && f !== 'main.ts').map((f) => [f, read(f)]))
const main = `import { SIZE } from './sizes'; import { STATIONS as ALL } from './stations'; import { PLACES, placeOf } from './yard'; import { onPier } from './garden'; import { HALF } from './land'; import { groupOf, linesOf, post } from './signs'; import { along } from './garden'; import { drive, keys, parse } from './keys'; import { BODIES } from './bodies'; import { DRIVE } from 'geco/char/motion/drive'; import { NAMES } from 'geco/char/motion/law'; import { HABITS } from 'geco/char/motion/habits'
${read('main.ts').replace('tools(g, place)', 'tools(g, place); g.state.T = { SIZE, ALL, PLACES, placeOf, onPier, HALF, groupOf, linesOf, post, along, drive, keys, parse, BODIES, DRIVE, NAMES, HABITS }')}`
/** The playground as it is, with its tables in g.state.T. watch() lets a script run and writes down what came of it, hud() is what stands on the screen. */
const open = async (o = {}) => {
  const s = await play(main, { files, ...o }); await s.eval(() => {
    window.hud = () => [...window.__geco.g.root.querySelectorAll('.ui-it')].map((e) => e.textContent).join(' | ')
    window.watch = async (script, limit = 40) => {
      const { g } = window.__geco, out = { moves: [], hands: [], on: [], path: [], top: -9, fast: 0, still: 0, way: 0, bells: 0 }, off = g.on('bell', () => { out.bells++ }), t0 = g.clock.tick; let over = false, rest = 0, was; script.then(() => { over = true })
      while (!over && g.clock.tick - t0 < limit * 60) {
        await window.__geco.tick(1); const h = g.player.entity, v = Math.hypot(h.vel.x, h.vel.z), name = h.motion?.name ?? h.doing, on = h.mover?.ground?.name; job = h.skills?.by?.b?.job.name; if (out.moves.at(-1) !== name) out.moves.push(name); if (job && out.hands.at(-1) !== job) out.hands.push(job); if (on && !out.on.includes(on)) out.on.push(on)
        out.top = Math.max(out.top, h.pos.y); out.fast = Math.max(out.fast, v); rest = (was ? was.distanceTo(h.pos) * 60 : 9) < 1 && g.clock.tick - t0 > 20 ? rest + 1 / 60 : 0 /* who climbs is not still */; out.still = Math.max(out.still, rest); if (was) out.way += Math.hypot(h.pos.x - was.x, h.pos.z - was.z); was = h.pos.clone(); out.end = h.pos.toArray(); out.path.push(out.end)
      }
      off(); return { ...out, over, seconds: (g.clock.tick - t0) / 60 }
    }
  }); return s
}
const told = ({ path: _, ...r }) => JSON.stringify(r)
const fine = async (s) => { assert.deepEqual(await s.errors(true), []); await s.close() }

test('nothing overlaps, every station stands in its place, its address leads to it, and says what to do in ten words', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const { ALL, PLACES, placeOf, HALF, NAMES, HABITS } = g.state.T, bad = [], all = Object.entries(PLACES), near = (h, p) => Math.hypot(h.pos.x - p[0], h.pos.z - p[2])
    all.forEach(([a, [x, z, w, d]], i) => { if (Math.abs(x) + w / 2 > HALF[0] || Math.abs(z) + d / 2 > HALF[1]) bad.push(`${a} stands outside`); for (const [b, [X, Z, W, D]] of all.slice(i + 1)) if ((w + W) / 2 - Math.abs(x - X) > 0.01 && (d + D) / 2 - Math.abs(z - Z) > 0.01) bad.push(`${a} and ${b} overlap`) })
    if (new Set(ALL.map((s) => s.id)).size !== ALL.length) bad.push('an address stands twice')
    for (const s of ALL) {
      if (!placeOf(s)) bad.push(`${s.id} stands in no place`); for (const m of s.moves) if (!NAMES.includes(m) && !(m in HABITS)) bad.push(`${s.id}: nobody knows "${m}"`)
      // One sign speaks for several.
      if (s.with && !ALL.find((x) => x.id === s.with)?.sign) bad.push(`${s.id} goes with ${s.with}, which has no sign`); if (s.sign?.split(' ').length > 3) bad.push(`"${s.sign}" is too long for a sign`)
      for (const l of [s.say ?? []].flat()) if (l.split(/\s+/).length > 10) bad.push(`${s.id} takes more than ten words: "${l}"`)
      const heard = new Promise((r) => addEventListener('hashchange', r, { once: true })); location.hash = s.id; await heard; await window.__geco.run(0.6); const h = g.player.entity, at = g.state.yard.start(s.id)
      if (near(h, at.pos) > 0.05 || !h.grounded || Math.abs(h.pos.y - at.pos[1]) > 0.1 || h.motion.name !== 'go') bad.push(`#${s.id}: she stands at ${h.pos.toArray().map((x) => x.toFixed(1))} and does "${h.motion.name}"`)
    } location.hash = 'nowhere'; await new Promise((r) => setTimeout(r, 50)); const [x, z] = g.state.T.onPier(-2.5); if (near(g.player.entity, [x, 0, z]) > 0.05) bad.push('an address that is not there leads to the pier'); return bad
  }); assert.deepEqual(r, []); await fine(s)
})

test('signs are few and low: none near the track or near another, each with a card, thinner before the eye, and one that is run into swings back', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const { ALL, along, post, linesOf } = g.state.T, bad = [], track = along(), signs = ALL.filter((s) => s.sign).map((s) => ({ s, ...post(s) })), h = g.player.entity, home = g.state.yard.start('').pos
    if (signs.length > 11) bad.push(`${signs.length} signs are a forest`)
    const all = g.scene.children.find((o) => o.userData.looks?.length === signs.length), leans = (i) => { const m = h.object.matrix.clone(); all.getMatrixAt(i, m); return Math.acos(Math.min(1, m.elements[5])) }
    for (const [i, { s, x, z, a }] of signs.entries()) {
      const way = Math.min(...track.map((p) => Math.hypot(p.x - x, p.z - z))), next = Math.min(...signs.filter((q) => q.s !== s).map((q) => Math.hypot(q.x - x, q.z - z))); if (way < 2) bad.push(`${s.sign} stands ${way.toFixed(1)} m from the middle of the track`); if (next < 3) bad.push(`${s.sign} stands ${next.toFixed(1)} m from another sign`); if (Math.hypot(home[0] - x, home[2] - z) < 5) bad.push(`${s.sign} talks to whoever has just begun`)
      const y = g.groundAt(x, z); if (g.physics.overlap([x, y + 0.7, z], 0.3).some((e) => e !== h)) bad.push(`${s.sign} stands in something`)
      // Whoever comes to it reads it, and is asked whether he wants to be shown.
      g.state.yard.begin({ id: '', pos: [x - Math.sin(a) * 1.3, y, z - Math.cos(a) * 1.3], yaw: a }); await window.__geco.run(0.5); const card = window.hud(), lines = linesOf(g, ALL, s); if (!lines.length || lines.length > 2) bad.push(`${s.sign} has ${lines.length} lines`); if (!card.includes(s.sign) || /\[\w+\]/.test(card) || !card.includes('Show me')) bad.push(`${s.sign}: the screen says "${card}"`)
      if (i % 6) continue; g.player.input.set({ move: [0, 1], hold: ['sprint'] }); let most = 0; for (let k = 0; k < 24; k++) { await window.__geco.tick(1); window.__geco.draw(); most = Math.max(most, leans(i)) } g.player.input.free(); await window.__geco.run(2); window.__geco.draw(); const left = leans(i); if (most < 0.3 || left > 0.03) bad.push(`${s.sign} leans ${most.toFixed(2)} as she runs into it, and ${left.toFixed(2)} later`)
    }
    // Between the eye and her it is hardly there.
    const { x, z, a } = signs[0], thin = async (d) => { g.state.yard.begin({ id: '', pos: [x + Math.sin(a) * d, g.groundAt(x, z), z + Math.cos(a) * d], yaw: a }); for (let i = 0; i < 90 /* what has made way stays away a moment longer */; i++) { await window.__geco.tick(1); window.__geco.draw() } return all.userData.looks[0].paint.there }; const before = await thin(2.4), beside = await thin(-1.5); if (!(before < 0.2 && beside > 0.95)) bad.push(`a sign before her is there by ${before}, one behind her by ${beside}`)
    return bad
  }); assert.deepEqual(r, []); await fine(s)
})

test('presses in words mean the same here as in the tests of the engine', async () => {
  const s = await open(), more = ['sprint 1, jump 0.2, until land, left+run 0.5, stop 0.4', 'turn 45, creep 0.3, hold crouch, wait 0.3, drop crouch, use', 'back+walk 1, jump+roll, until hang'], r = await s.eval((g, more) => [...g.state.T.ALL.map((s) => s.show), ...more].map((t) => [t, g.state.T.parse(t)]), more)
  for (const [text, parts] of r) assert.deepEqual(parts, JSON.parse(JSON.stringify(parse(text))), text)
  assert.match(await s.eval((g) => { try { g.state.T.parse('run 1, until'); return '' } catch (e) { return e.message } }), /"until" is no part of a script/); await fine(s)
})

test('every station does what it shows', async () => {
  const s = await open(), see = (id) => s.eval((g, id) => window.watch(g.state.yard.show(id)), id), did = (r, ...names) => { for (const n of names) assert.ok(r.moves.includes(n), `no ${n} in ${r.moves}`); assert.ok(r.over) }
  const all = await s.eval((g) => g.state.T.ALL.map((x) => x.id)), r = {}; for (const id of all) { r[id] = await see(id); assert.ok(r[id].over && r[id].way > 5, `${id}: ${told(r[id])}`) }
  did(r.ring, 'jump', 'roll'); assert.ok(r.ring.fast > 8.1); assert.ok(r.trail.way > 14 && r.trail.moves.join() === 'go' && r.trail.still < 0.6 && r.trail.end[2] < -14.4, told(r.trail))
  assert.ok(r.drops.top > 3.8 && r.drops.top < 4.4); did(r.drops, 'land_roll', 'land_hard') /* with the stick and without */; did(r.beams, 'slide'); assert.ok(r.beams.end[2] > -6 && r.beams.end[2] < -4.4, 'under all three beams, the last at -6.7, and not into the fence'); assert.ok(r.stairs.top > 1.3 && r.stairs.moves.join() === 'go' && r.slopes.top > 1.3 && r.slopes.moves.join() === 'go')
  did(r.hill, 'hill_slide'); did(r.lip, 'hill_slide')
  assert.ok(r.hill.top > 4 && r.hill.end[1] < 0.3 && r.hill.end[2] < 8, told(r.hill)); assert.equal(r.lip.bells, 1, 'the bell'); assert.ok(r.raft.on.includes('raft') && r.raft.end[2] < -31.2, told(r.raft))
  // Up, along and over with hands and feet: each ends where it is meant to end.
  const high = { shaft: 5, twosteps: 3.9, pole: 5, ivy: 5, rope: 3, rail: 3.9, zip: 4 }; for (const [id, y] of Object.entries(high)) assert.ok(Math.abs(r[id].end[1] - y) < 0.1, `${id}: ${told(r[id])}`); for (const id of ['ledges', 'terrace', 'lower', 'ladders', 'bars', 'highbar', 'glide', 'vault', 'wallrun']) assert.ok(r[id].end[1] < 3.45, `${id}: ${told(r[id])}`)
  did(r.shaft, 'wall_kick'); did(r.ledges, 'hang', 'pull_up'); did(r.terrace, 'scramble', 'hop_down'); did(r.twosteps, 'two_steps', 'scramble'); did(r.lower, 'lower', 'hang', 'let_go'); did(r.ladders, 'ladder', 'pull_up', 'lower'); did(r.pole, 'pole', 'pole_top', 'leap_off'); did(r.ivy, 'climb', 'climb_leap', 'pull_up')
  // The wedges under the ramps are stone, not only their tops.
  const beside = await s.eval(async (g) => { const out = []; for (const [x, z, way] of [[17.75, -14, 1], [16.4, -3, -1]]) { g.state.yard.begin({ id: '', pos: [x, 0, z], yaw: way > 0 ? 0 : Math.PI }); await window.watch(g.state.T.drive(g, g.state.T.keys('ahead+run 1.5', way > 0 ? 0 : Math.PI))); out.push(g.player.entity.pos.toArray()) } return out }); assert.ok(beside[0][2] < -12.1 && beside[1][2] > -4.9, `${beside}`)
  did(r.rope, 'rope', 'leap_off'); did(r.bars, 'bars', 'let_go'); did(r.highbar, 'high_bar', 'leap_off'); assert.equal(r.highbar.bells, 1, 'the bell behind the high bar'); did(r.rail, 'rail', 'leap_off'); did(r.zip, 'zip'); assert.ok(r.zip.end[0] < -26, told(r.zip)); did(r.glide, 'glide'); assert.ok(r.glide.way > 14, told(r.glide)); did(r.vault, 'vault'); did(r.wallrun, 'wall_run')
  assert.ok(r.friend.hands.includes('high_five') && r.friend.hands.includes('hug'), told(r.friend)); did(r.legup, 'climbs', 'boosted'); assert.ok(r.legup.top > 3.1, `nobody gets up there alone: ${told(r.legup)}`); did(r.toys, 'rides'); did(r.lift, 'jump', 'plunge_in'); assert.ok(r.lift.top > 4, `the lift throws nobody up: ${told(r.lift)}`)
  did(r.deep, 'ladder', 'dive_in', 'sink', 'kick_up', 'breach', 'leap_out')
  assert.equal(r.deep.bells, 1, 'the underwater ring')
  assert.equal(r.deep.moves.at(-1), 'swim')
  // Whatever a station of the house is for, his hands or his body do it; through four doors nobody slows down, and at the end of the run lies the last one behind him.
  for (const [id, names] of Object.entries({ door: 'door', pull: 'door', locked: 'door key', burst: 'burst', chair: 'sit seated', bed: 'lie lying', drawers: 'drawer', counter: 'lean leaning', talk: 'talk', handles: 'pump crank lever button valve cord', chest: 'chest', carry: 'lift toss', crates: 'push pull', gate: 'gate', work: 'chop hammer mine', proof: 'jump lever' })) for (const n of names.split(' ')) assert.ok(r[id].hands.includes(n) || r[id].moves.includes(n), `${id}: no ${n} in ${r[id].hands} and ${r[id].moves}`)
  assert.ok(r.door.fast > 8.1 && r.door.end[2] < -34, told(r.door)); assert.ok(r.burst.end[2] < -23 && r.proof.end[0] > -0.9, told(r.proof))
  // The bell is for those who jump off the lip: walking past it is not enough. And there is a second one for those who come fast.
  const past = await s.eval(async (g) => { const { drive, keys } = g.state.T, h = g.player.entity; h.pos.set(-29, 0, 2); h._snap(); return window.watch(drive(g, keys('back+run 1, jump 0.3, until land, stop 0.2'))) }); assert.equal(past.bells, 0)
  const fast = await s.eval(async (g) => { const { drive, keys } = g.state.T; let far = 0; const off = g.on('leap', (m) => { far = m }); g.state.yard.begin({ id: '', pos: [-29, 4.15, 20.4], yaw: Math.PI }); const r = await window.watch(drive(g, keys('sprint 1.36, sprint+dash 0.1, sprint 0.06, sprint+jump 0.3, until land, stop 0.4', Math.PI))); off(); return { ...r, far } }); assert.ok(fast.bells === 2 && fast.far > 6.4 && fast.far < 9, told(fast))
  // While he looks at the target he keeps his face to it, and the camera does so too; a second press ends it.
  const t = await s.eval(async (g) => { const y = g.state.yard, h = g.player.entity, cam = g.player.camera, seen = []; let over = false; y.show('target').then(() => { over = true }); while (!over) { await window.__geco.tick(10); const e = [...g.entities].find((x) => x.name === 'target'), to = Math.atan2(e.pos.x - h.pos.x, e.pos.z - h.pos.z), off = Math.abs(Math.atan2(Math.sin(h.yaw - to), Math.cos(h.yaw - to))); seen.push([h.strafe, !!cam.locked, off]) } await window.__geco.tick(5); return { seen, after: [h.strafe, !!cam.locked] } })
  assert.ok(t.seen.slice(1, -2).every(([a, b, off]) => a && b && off < 1.5), JSON.stringify(t.seen)); assert.deepEqual(t.after, [false, false]); await fine(s)
})

test('the heights of sizes.ts are true for the body the yard is built for', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const { SIZE, drive, keys } = g.state.T, h = g.player.entity, out = {}
    /** Runs at a block of this height and tells how high he ends, and what he did. */
    const at = async (tall, text) => { const b = g.box({ pos: [-5, tall / 2, 4], size: [7, tall, 4], mat: 'stone_wall' }); h.pos.set(-5, 0, -2); h.vel.set(0, 0, 0); h.yaw = 0; h._snap(); await window.__geco.tick(2); const r = await window.watch(drive(g, keys(text)), 20); b.remove(); return [r.end[1], r.moves] }
    const jump = 'run 0.35, jump 0.35, until land, run 0.2, stop 0.4', hang = 'run 0.45, jump 0.4, until hang, stop 0.2, jump, wait 1.2, stop 0.4'
    out.stair = await at(SIZE.stair, 'run 1, stop 0.4'); out.step = await at(SIZE.step, 'run 1, stop 0.4'); out.vault = await at(SIZE.vault[0], 'run 1, stop 0.4'); out.onto = await at(SIZE.onto, jump); out.scramble = await at(SIZE.scramble, jump); out.hang = await at(SIZE.hang, hang); out.two = await at(SIZE.two, 'run 0.35, jump 0.4, until scramble, until go, run 0.2, stop 0.4')
    out.never = []; for (const t of [hang, 'sprint 0.35, jump 0.4, until fall, jump 0.4, ahead+run 1, jump 0.3, run 1, stop 0.4', 'run 0.5, jump 0.3, wait 0.15, jump 0.3, run 0.3, jump 0.3, run 0.3, jump 0.3, run 1']) out.never.push(await at(SIZE.never, t + ', stop 1')); return { SIZE, out }
  }); const { SIZE, out } = r, up = (what, h, ...no) => { assert.ok(Math.abs(out[what][0] - h) < 0.05, `${what}: he ends at ${out[what][0]} instead of ${h}: ${out[what][1]}`); for (const n of no) assert.ok(!out[what][1].includes(n), `${what}: ${out[what][1]}`) }
  up('stair', SIZE.stair, 'jump', 'fall'); up('step', SIZE.step, 'jump'); up('vault', 0); up('onto', SIZE.onto, 'hang', 'pull_up')
  up('scramble', SIZE.scramble, 'hang'); up('hang', SIZE.hang, 'two_steps'); up('two', SIZE.two); for (const [w, m] of [['scramble', 'scramble'], ['hang', 'hang'], ['two', 'two_steps']]) assert.ok(out[w][1].includes(m), `${w}: ${out[w]}`); for (const [y, moves] of out.never) assert.ok(y < 0.1 && !moves.includes('hang'), `${SIZE.never} m is not to be climbed: ${y}, ${moves}`); await fine(s)
})

test('the lap: once round without a stop, and back, and every body can run it', async () => {
  const s = await open(), lap = (back) => s.eval((g, back) => window.watch(g.state.yard.lap(back), 45), back), there = await lap(false), back = await lap(true)
  for (const [r, how] of [[there, 'there'], [back, 'back']]) { assert.ok(r.over && r.seconds <= 30, `${how}: ${r.seconds} s`); assert.ok(r.still <= 0.25, `${how}: still for ${r.still} s`); assert.ok(r.way > 160 && r.top > 4 && r.moves.includes('slide') && r.moves.includes('vault'), told(r)) } assert.equal(there.bells, 1, 'the bell over the lip')
  // Out he goes up the shaft and over the roof, back round the house.
  for (const m of ['wall_kick', 'wall_run', 'zip']) assert.ok(there.moves.includes(m) && !back.moves.includes(m), `${m}: ${told(there)}`); assert.ok(there.top > 5)
  // Near enough for a hand on the fence with which the lap begins, and on the long wall after it; on the way home only on the wall.
  const beside = (r, x0, x1, gap) => { const l = r.path.filter(([x, , z]) => x > x0 && x < x1 && z < -11).map(([, , z]) => gap(z)); return l.filter((d) => d > 0.34 && d < 0.62).length / l.length }; const fence = beside(there, -9.5, 1, (z) => -12.28 - z); assert.ok(fence > 0.9, `a hand reaches the fence for ${fence} of the way`); for (const r of [there, back]) { const wall = beside(r, 15, 26, (z) => z + 15.64); assert.ok(wall > 0.8, `a hand reaches the wall for ${wall} of the way`) }
  for (const [i, name] of (await s.eval((g) => g.state.T.BODIES.map(([n]) => n))).entries()) { if (!i) continue; await s.eval(async (g) => { g.player.input.set({ press: ['body'] }); await window.__geco.tick(5) }); assert.equal(await s.eval((g) => g.state.body), i); const r = await lap(false); assert.ok(r.over && r.still < 0.4, `${name}: ${told(r)}`) }
  await fine(s)
})

test('two ways without a foot on the ground that no sign tells of, ten moves up the tower, and down from there over the whole garden into the lake', async () => {
  const s = await open(), way = (name) => s.eval((g, name) => window.watch(g.state.yard.way(name), 45), name), chain = await way('chain'), tower = await way('tower')
  assert.ok(chain.over && Math.abs(chain.end[1] - 5) < 0.01 && chain.still < 0.4, told(chain)); for (const m of ['rope', 'bars', 'high_bar', 'rail']) assert.ok(chain.moves.includes(m), `no ${m}: ${told(chain)}`)
  assert.ok(tower.over && tower.end[1] > 24 && tower.bells === 1, told(tower)); const own = new Set(tower.moves.filter((m) => !/^(go|fall|skid)$/.test(m))); assert.ok(own.size >= 10, `${own.size} moves lead up: ${[...own]}`)
  // From the plank, along the notes, and out of the air into the water.
  const down = await s.eval(async (g) => { const { drive, keys } = g.state.T; let notes = 0; const off = g.on('note', () => notes++); g.state.yard.begin({ id: '', pos: [21, 24.3, 37], yaw: 3.805 }); const r = await window.watch(drive(g, keys('run 0.7, jump 0.35, jump 13, until swim, stop 0.3', 3.805))); off(); return { ...r, notes } })
  assert.ok(down.over && down.moves.includes('glide') && down.moves.includes('swim') && Math.hypot(down.end[0] - 21, down.end[2] - 37) > 70, told(down)); await fine(s)
})

test('a roof is a roof until somebody comes in; the town has a door that opens and somebody behind it, and its tower leads home', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const lids = g.scene.children.filter((o) => o.userData.looks && /roof/.test(o.name)).flatMap((o) => o.userData.looks.filter(Boolean)), there = () => lids.map((l) => Math.round(l.paint.there)), at = async (pos, yaw = 0, sec = 2.4) => { g.state.yard.begin({ id: '', pos, yaw }); for (let i = 0; i < sec * 60; i++) { await window.__geco.tick(1); if (i % 4 === 0) window.__geco.draw() } return there() }
    const out = { away: await at([0, 0, 0]), house: await at([33, 0.1, -26]), lane: await at([41, 0.1, -25]), roof: await at([31, 6, -27]) }; out.stands = g.player.entity.pos.y; const { drive, keys } = g.state.T
    // Up the way from the gate, through the town, to the door of the hut.
    g.state.yard.begin({ id: '', pos: [-29.4, 6.5, 74.3], yaw: 4 }); await window.__geco.run(1.5); out.hut = await window.watch(drive(g, keys('run 1.6, stop 0.4, use, wait 1, stop 0.3', 4))); for (let i = 0; i < 100; i++) { await window.__geco.tick(1); if (i % 3 === 0) window.__geco.draw() } out.inside = there(); out.says = g.root.textContent.includes('The king')
    return out
  }); assert.deepEqual(r.away, [1, 1, 1]); assert.equal(r.house.filter((x) => x === 0).length, 1, `in the house: ${r.house}`); assert.equal(r.lane.filter((x) => x === 0).length, 1, `in the lane: ${r.lane}`); assert.deepEqual(r.roof, [1, 1, 1], 'nobody on a roof is under it'); assert.ok(r.stands > 3, `on the roof she stands at ${r.stands}`)
  assert.ok(r.hut.hands.includes('door') && r.hut.hands.includes('talk') && r.says, told(r.hut)); assert.equal(r.inside.filter((x) => x === 0).length, 1, `in the hut: ${r.inside}`); await fine(s)
})

/** Runs in the page: real devices do what a script asks for, a step later: a controller, or two thumbs on the glass. every: steps between two pictures, on which devices are read. */
const HANDS = async (g, { by, id, every }) => {
  const h = g.player.entity, cam = g.player.camera, I = g.inputs, act = (a) => I.actions.find((x) => x.name === a), held = new Set(), out = { over: false, still: 0, bells: 0, lines: 0, top: 0, moves: [] }, offs = [g.on('bell', () => { out.bells++ }), g.on('line', () => { out.lines++ })]
  const was = g.player.entity.pos.clone(); let o = null, rest = 0, n = 0; const real = g.player.input.set; g.player.input.set = (x) => { o = x }; (id ? g.state.yard.show(id) : g.state.yard.lap()).then(() => { out.over = true })
  const names = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt'], pad = { index: 0, id: 'Test pad (STANDARD GAMEPAD)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [] }, press = () => { const on = [...held].map((a) => names.indexOf(act(a).pads[0])); pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), touched: on.includes(i), value: +on.includes(i) })) }; press(); if (by === 'pad') navigator.getGamepads = () => [pad]
  const point = (type, id, x, y) => (type === 'down' ? document.elementFromPoint(x, y) ?? g.root : window).dispatchEvent(new PointerEvent('pointer' + type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })), mid = (r) => [r.x + r.w / 2, r.y + r.h / 2]
  const thumb = (type, a) => { const i = I.devices.order.filter((x) => x.touch && x.touch !== 'stick').findIndex((x) => x.name === a); point(type, 10 + i, ...mid(I.touchRects()[i + 1])) }
  await window.__geco.run(id ? 0.05 : 0.3); const [x0, y0, R] = by === 'touch' ? [...mid(I.touchRects()[0]), I.touchRects()[0].w / 2] : []; if (R) point('down', 1, x0, y0)
  while (!out.over && n++ < 2700) {
    const dir = o.dir ?? { x: 0, z: 0 }, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), mx = -c * dir.x + s * dir.z, my = s * dir.x + c * dir.z, want = o.hold.filter((a) => by === 'pad' || a !== 'sprint')
    if (by === 'pad') { pad.axes = [mx, -my, 0, 0]; held.clear(); for (const a of want) held.add(a); press() } else {
      // Pushed over its rim the stick is a sprint, and a thumb stays on a button for as long as that is wanted.
      const k = R * (o.hold.includes('sprint') ? 1.5 : 1); point('move', 1, x0 + mx * k, y0 - my * k); for (const a of [...held]) if (!want.includes(a)) { thumb('up', a); held.delete(a) }
      for (const a of want) if (!held.has(a)) { thumb('down', a); held.add(a) }
    }
    await window.__geco.tick(1); if (n % every === 0) window.__geco.draw(); rest = was.distanceTo(h.pos) * 60 < 1 && n > 20 ? rest + 1 / 60 : 0 /* who climbs is not still */; was.copy(h.pos); out.still = Math.max(out.still, rest); out.top = Math.max(out.top, h.pos.y); const m = h.motion.name; if (m !== 'go' && m !== out.moves.at(-1)) out.moves.push(m)
  }
  if (R) { for (const a of held) if (a[0] !== '-') thumb('up', a); point('up', 1, x0, y0) } held.clear(); press(); for (const off of offs) off(); g.player.input.set = real; g.player.input.free(); return { ...out, seconds: n / 60, device: g.player.device, end: h.pos.toArray() }
}
test('the same lap with a controller and with two thumbs', async () => {
  for (const by of ['pad', 'touch']) {
    const s = await open(by === 'touch' ? { device: 'phone' } : {}), r = await s.eval(HANDS, { by, every: 6 })
    assert.ok(r.over && r.seconds < 32 && r.still <= 0.25 && r.top > 4 && r.moves.includes('slide') && r.bells === 1, `${by}: ${told(r)}`); assert.equal(r.device, by === 'pad' ? 'gamepad' : 'touch'); await fine(s)
  }
})

test('every trick by controller and by two thumbs, as its station shows it', async () => {
  const want = { three: 'jump double triple', long: 'slide long', hoop: 'dive belly roll_on', flips: 'crouch backflip fall skid sideflip', spin: 'whirl spin_jump', pound: 'jump pound land_hard pound_jump', heads: 'jump tread stomp tread stomp' }
  for (const by of ['pad', 'touch']) {
    const s = await open(by === 'touch' ? { device: 'phone' } : {}), bad = []; for (const [id, moves] of Object.entries(want)) { const r = await s.eval(HANDS, { by, id, every: 1 }); if (!r.over || !r.moves.join(' ').includes(moves)) bad.push(`${by}, ${id}: ${told(r)}`) } assert.deepEqual(bad, []); await fine(s)
  }
})

test('tools: slow motion, one step at a time, the skeleton, start again here, and the numbers of the feel as code', async () => {
  const s = await open(), k = s.page.keyboard, press = async (key, sec = 1 / 30) => { await k.press(key); await s.run(sec) }, tick = () => s.eval((g) => g.clock.tick)
  for (const v of [0.5, 0.25, 0.1, 1]) { await press('KeyT'); assert.equal(await s.eval((g) => g.speed), v) }
  // The world waits. A step is a sixtieth of a second, and what is pressed meanwhile counts for the next one.
  const loop = (n) => s.eval(async (g, n) => { for (let i = 0; i < n; i++) await g.pace(1 / 60) }, n); await press('KeyF'); const t0 = await tick(); await loop(30); assert.equal(await tick(), t0); await k.press('KeyF'); await loop(2); assert.equal(await tick(), t0 + 1)
  await k.press('Space'); await loop(3); assert.equal(await tick(), t0 + 1); await k.press('KeyF'); await loop(2); const up = await s.eval((g) => [g.clock.tick, g.player.entity.motion.name, g.player.entity.vel.y]); assert.equal(up[0], t0 + 2); assert.equal(up[1], 'jump'); assert.ok(up[2] > 7); assert.match(await s.eval(() => { window.__geco.draw(); return window.hud() }), /Step 2\s·\s1\ssince/)
  await k.down('KeyF'); await loop(84); await k.up('KeyF'); const held = await tick() - t0 - 2; assert.ok(held >= 8 && held <= 10, `${held} steps in 1.4 s of holding`); await k.press('KeyT'); await loop(2).catch(() => {}); assert.equal(await s.eval((g) => !!g.pace), false); await s.run(1)
  // The skeleton comes and goes without leaving anything behind, on a body with bones and on one without.
  const things = () => s.eval((g) => { let n = 0; g.scene.traverse(() => n++); return n }), n = await things(); await press('KeyB', 0.1); assert.match(await s.eval(() => { window.__geco.draw(); return window.hud() }), /on ground/); assert.ok(await things() > n); await press('KeyB', 0.1); assert.equal(await things(), n)
  await s.eval((g) => { g.state.body = 3 }); await press('KeyN', 0.1); await press('KeyB', 0.2); assert.match(await s.eval(() => { window.__geco.draw(); return window.hud() }), /m\/s/); await press('KeyB', 0.1); await press('KeyN', 0.1); assert.equal(await s.eval((g) => g.state.body), 0)
  await s.eval((g) => { const y = g.state.yard; y.begin(y.start('hill')) }); await s.run(0.3); await s.eval(async (g) => { g.player.input.set({ move: [0, 1] }); await window.__geco.tick(60); g.player.input.free() }); await press('KeyR', 0.1); const at = await s.eval((g) => g.player.entity.pos.toArray()); assert.ok(Math.hypot(at[0] + 15, at[2] - 24.4) < 0.1, `again at ${at}`)
  // Settings: whoever plays, his speed, his skills; and every number of the feel, which prints itself.
  await s.eval((g) => { g.pause(); g.ui.shell.settings() }); await s.run(0.3); const rows = await s.eval((g) => g.root.querySelector('.ui-settings').textContent); for (const w of ['Body', 'Speed', 'Skeleton', 'Moves: ledge', 'Start again here', 'Feel']) assert.ok(rows.includes(w), `no row "${w}"`)
  await s.eval((g) => { const row = [...g.root.querySelectorAll('.ui-row')].find((x) => x.textContent.startsWith('Feel')); g.ui.nav.focus(row, true) }); await k.press('Enter'); await s.run(0.3); const page = await s.eval((g) => g.root.querySelector('.ui-dev')?.textContent ?? 'no page'); for (const w of ['DRIVE', 'HELP', 'Gather', 'Turn running']) assert.ok(page.includes(w), `no "${w}" in ${page.slice(0, 900)}`)
  // Each works at once, on the very numbers that the rules read, and goes back.
  const turn = (o) => s.eval(async (g, o) => { if (o) g.dev.set(o); else g.dev.reset(); await g.dev.step(1); const { gather, turn } = g.state.T.DRIVE; return [gather, turn[1]] }, o); assert.deepEqual([await turn({ 'DRIVE.gather': 30, 'DRIVE.turnRunning': 11 }), await turn()], [[30, 11], [22, 8]]); await s.eval((g) => g.dev.close()); await fine(s)
})

test('the skeleton follows the current picture across all five bodies, including during a jump', async () => {
  const s = await open(), tap = async (key) => { await s.page.keyboard.press(key); await s.run(0.1) }
  await tap('KeyB')
  for (const [i, name] of (await s.eval((g) => g.state.T.BODIES.map(([n]) => n))).entries()) {
    if (i) await tap('KeyN')
    const r = await s.eval(async (g) => {
      const h = g.player.entity, root = g.scene.getObjectByName('skeleton view')
      const at = root.children[0].geometry.attributes.position, count = at.count - 8
      const bones = h._look?.body?.bones.filter(Boolean) ?? (h._pose
        ? [h.socket('earL'), h.socket('tail2')]
        : ['arm_l', 'leg_r'].map((n) => h.model.getObjectByName(n)))
      let worst = 0
      for (let k = 0; k < 24; k++) {
        g.player.input.set({ dir: { x: 0, z: 1 }, hold: k > 8 ? ['jump'] : [], press: k === 9 ? ['jump'] : [] })
        await window.__geco.tick(1)
        window.__geco.draw()
        for (const b of bones) {
          const p = b.getWorldPosition(h.pos.clone())
          let nearest = Infinity
          for (let j = 0; j < count; j++) nearest = Math.min(nearest, Math.hypot(p.x - at.getX(j), p.y - at.getY(j), p.z - at.getZ(j)))
          worst = Math.max(worst, nearest)
        }
      }
      g.player.input.free()
      return { worst, links: count / 2, hud: window.hud() }
    })
    assert.ok(r.links >= 10 && r.worst < 0.001, `${name}: ${r.links} links, ${(r.worst * 100).toFixed(2)} cm off`)
    assert.doesNotMatch(r.hud, /there is no such move/)
  }
  await tap('KeyB')
  assert.equal(await s.eval((g) => !!g.scene.getObjectByName('skeleton view')), false)
  await fine(s)
})

test('Show me: a double does what each sign speaks of, the view goes along and comes back, and a push of the stick ends it', async () => {
  const s = await open(), r = await s.eval(async (g) => {
    const y = g.state.yard, { ALL, groupOf, post } = g.state.T, out = [], h = g.player.entity, cam = g.player.camera, step = async (n) => { for (let i = 0; i < n; i++) { await window.__geco.tick(1); if (g.clock.tick % 12 === 0) window.__geco.draw() } }, ask = async () => { g.player.input.set({ press: ['show'] }); await window.__geco.tick(2); g.player.input.free(); await step(3) }
    for (const s of ALL.filter((s) => s.sign)) {
      const { x, z, a } = post(s); y.begin({ id: '', pos: [x - Math.sin(a) * 1.3, g.groundAt(x, z), z - Math.cos(a) * 1.3], yaw: a }); await step(30)
      for (const { id } of groupOf(ALL, s)) {
        const was = h.pos.clone(); await ask(); const d = g.state.double, seen = cam.target === d, doing = []; let far = 0, n = 0; const from = d?.pos.clone(), lit = new Set(); while (g.state.double && n++ < 1100) { await step(1); if (d.alive) { far = Math.max(far, d.pos.distanceTo(from)); const m = d.motion.name; if (doing.at(-1) !== m) doing.push(m) } }
        out.push([id, !!d, seen, far, h.pos.distanceTo(was), g.players.length, cam.target === h && g.player.entity === h, doing.join(' ')]); await step(30)
      }
    }
    // A push of the stick ends it at once, and the view is hers again.
    await ask(); await step(40); const on = !!g.state.double; g.player.input.set({ move: [0, 1] }); await step(6); g.player.input.free(); return { out, on, off: !g.state.double && cam.target === h, players: g.players.length }
  }); for (const [id, came, seen, far, moved, players, back, doing] of r.out) assert.ok(came && seen && (far > 2 || id === 'target') && moved < 0.1 && players === 1 && back, `${id}: ${JSON.stringify([came, seen, far, moved, players, back, doing])}`)
  assert.deepEqual([r.on, r.off, r.players], [true, true, 1])
  // Who shows a thing has to come to it: a pole, a bar and an edge are narrow.
  const KEY = { deep: 'leap_out', shaft: 'wall_kick', twosteps: 'two_steps', lower: 'lower', rope: 'rope', bars: 'bars', highbar: 'high_bar', rail: 'rail', glide: 'glide', wallrun: 'wall_run', long: 'long', hoop: 'dive', flips: 'backflip', spin: 'spin_jump', pound: 'pound' }; for (const [id, ...x] of r.out) if (KEY[id]) assert.ok(x.at(-1).split(' ').includes(KEY[id]), `${id}: she does ${x.at(-1)}`); for (const id in KEY) assert.ok(r.out.some(([x]) => x === id), `nobody can ask for ${id}`)
  await fine(s)
})

test('behind the title she runs the lap by herself before the whole valley; Play flies in to her, and any push of the stick is there at once', async () => {
  const s = await open({ tool: { scene: 'title' } }), way = await s.eval(async (g) => { const h = g.player.entity, out = []; for (let i = 0; i < 112; i++) { await window.__geco.run(0.5); out.push(h.pos.toArray().map((x) => Math.round(x * 10) / 10)) } window.__geco.draw(); return { out, eye: g.camera.three.position.toArray() } })
  const { out, eye } = way, rests = out.filter((p, i) => i && Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2]) < 0.5).length; assert.ok(rests < 5 && out.filter(([x, , z]) => Math.hypot(x - 35, z - 9) < 3).length >= 2 && out.some(([, y]) => y > 4.9) && out.some(([x, , z]) => x < -27 && z > 10), `twice round: ${JSON.stringify(out)}`); assert.ok(eye[0] < -35 && eye[1] > 9 && eye[2] < -30, `seen from over the lake: ${eye}`)
  await s.run(0.5); await s.page.keyboard.press('Enter') /* who plays? */; await s.run(0.6); await s.page.keyboard.press('Enter'); for (let i = 0; i < 4; i++) await s.run(0.3); const look = () => s.eval((g) => { window.__geco.draw(); const e = g.player.entity.pos, c = g.camera.three.position; return { on: [g.sceneName, g.players.length, g.players[0].bot], shot: g.camera.inShot, far: Math.hypot(c.x - e.x, c.z - e.z) } }), first = await look(); assert.deepEqual(first.on, ['play', 1, false]); assert.ok(first.shot && first.far > 12, `it flies: ${JSON.stringify(first)}`)
  await s.page.keyboard.down('KeyW'); for (let i = 0; i < 10; i++) await s.run(0.1); await s.page.keyboard.up('KeyW'); const then = await look(); assert.ok(!then.shot && then.far < 7, `it is there: ${JSON.stringify(then)}`); assert.ok(await s.eval((g) => { const [x, z] = g.state.T.onPier(-2.5), { pos } = g.player.entity; return Math.hypot(pos.x - x, pos.z - z) }) > 2); await fine(s)
})

test('what it costs to draw: under 120 draws on a weak phone and 200 on a good machine from every station', async () => {
  for (const [device, quality, most, tris] of [['phone', 'low', 120, 360_000 /* 300,000 before there were a castle and a town to be seen */], ['desktop', 'high', 200, 1_100_000]]) {
    const s = await open({ device, tool: { quality } }), r = await s.eval(async (g) => { const y = g.state.yard, out = []; for (const id of ['', ...g.state.T.ALL.map((x) => x.id)]) { y.begin(y.start(id)); await window.__geco.tick(20); window.__geco.draw(); window.__geco.draw(); const { calls, triangles } = g.render.info; out.push([id, calls, triangles]) } return [g.render.quality.name, ...out] })
    assert.equal(r.shift(), quality); for (const [id, calls, n] of r) assert.ok(calls < most && n < tris, `${device}, ${id || 'home'}: ${calls} draws, ${n} triangles`); await fine(s)
  }
})
