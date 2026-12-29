// What a flight is to whoever plays: does it do what the stick means, does one see the place where it ends, is he heard, and does he
// make something else of what he does again and again (engine/char/motion/aloft.ts, airs.ts, sets/air.ts, dive.ts, wall.ts)? Everything
// runs in this process, without a browser (tools/bare.mjs).
import test from './part.mjs'
import assert from 'node:assert/strict'
import { bare } from '../tools/bare.mjs'
import { film, parse } from '../tools/strip.mjs'

const J = Object.fromEntries(['pelvis', 'spine_03', 'head', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'].map((n, i) => [n, i])), most = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity), least = (l) => -most(l.map((x) => -x)), deg = 180 / Math.PI
const lawn = async (code = '', { who = 'adventurer_f', hero = '' } = {}) => { const s = await bare(`g.plane({ size: [2000, 0, 2000], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: [0, 0], control: true, skills: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ['jump', 'crouch', 'roll', 'dash', 'sprint', 'interact', 'attack', 'block']`, tool: { quality: 'high' } }); s.h = s.g.player.entity; await s.api.tick(20); return s }
const clean = async (s) => { assert.deepEqual(s.errors(true), []); await s.close() }, tower = (h) => `g.box({ pos: [0, ${h / 2}, 0], size: [6, ${h}, 6] }); hero.pos.y = ${h}`
const put = async (s, x = 0, y = 0, z = 0, yaw = 0) => { const h = s.h; s.g.player.input.set({ dir: { x: 0, z: 0 }, hold: [], press: [] }); h.vel.set(0, 0, 0); h.pos.set(x, y, z); h.yaw = yaw; h._snap(); await s.api.tick(40) }
/** Plays keys, with a picture for every step if asked for, and writes down every step. until: ends a part a number of steps after he is down, or before: 'land-2'. */
async function run(s, text, { draws = false, each } = {}) {
  const { g, api, h } = s, i = g.player.input, out = [], held = new Set(); let push = 0, way = 0, sprint = false
  for (const p of parse(text)) {
    if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = p.way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
    let left = Math.round(p.seconds * 60), first = true; const done = () => p.until && (p.until === 'land' ? h.grounded : h.motion.name === p.until)
    while (left > 0 && !(p.until && !first && done())) { i.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: first ? p.press : [] }); first = false; left--; await api.tick(1); if (draws) g._frame(1 / 60, 1); const r = { t: g.time, x: h.pos.x, y: h.pos.y, z: h.pos.z, vx: h.vel.x, vz: h.vel.z, v: Math.hypot(h.vel.x, h.vel.z), move: h.motion.name, on: h.grounded, yaw: h.yaw }; out.push(r); each?.(r) }
  } return out
}
const moves = (rows) => rows.map((r) => r.move).filter((m, i, l) => m !== 'go' && m !== l[i - 1]).join(' ')
/** Everything he has played of it: [name, options, seconds]. */
const listens = (s) => { const heard = [], sfx = s.g.sfx, t0 = s.g.time; s.g.sfx = function (n, o) { heard.push([typeof n === 'string' ? n : 'note', o ?? {}, s.g.time - t0]); return sfx.apply(this, arguments) }; return { heard, of: (re) => heard.filter(([n]) => re.test(n)) } }
/** A joint against the hips in his own turn: to his left, up, ahead. */
const rel = (f, n) => { const c = Math.cos(f.yaw), i = Math.sin(f.yaw), p = f.joints[J[n]], h = f.joints[0], x = p[0] - h[0], z = p[2] - h[2]; return [x * c - z * i, p[1] - h[1], x * i + z * c] }

test('he goes where the stick points: a dive out of a run, a stand and a crash, its body along its way; and a crouch just before the ground is meant for the ground', async () => {
  const s = await lawn(), way = async (keys, k = 12) => { await put(s); const r = await run(s, keys), i = r.findIndex((x) => x.move === 'dive'); assert.ok(i > 0, moves(r)); const a = r[i], b = r[i + k]; return [Math.atan2(b.x - a.x, b.z - a.z) * deg, b.yaw * deg, b.v] }
  for (const [keys, to, low] of [['run 0.7, jump 0.2, ahead+run 0.1, roll 0.1, wait 0.4', 0, 7.8], ['run 0.7, jump 0.2, left+run 0.1, roll 0.1, wait 0.4', 90, 7.5], ['run 0.7, jump 0.2, back+run 0.1, roll 0.1, wait 0.4', 180, 7.5], ['jump 0.2, left+run+roll 0.1, wait 0.4', 90, 7.5], ['jump 0.3, crouch 0.1, right+run+roll 0.1, wait 0.4', -90, 7.5]]) { const [flies, looks, v] = await way(keys), off = (a) => Math.abs(((a - to) % 360 + 540) % 360 - 180); assert.ok(off(flies) < 9 && off(looks) < 9 && v > low, `${keys}: flies ${flies.toFixed(0)}, looks ${looks.toFixed(0)} instead of ${to}, ${v.toFixed(1)} m/s`) }
  // From a long leap and from a jump at a run: crouch so many steps before he is down. Without the stick, or higher up, it is a crash.
  for (const first of ['sprint 0.8, crouch 0.05, jump 0.3', 'sprint 0.8, jump 0.3']) { await put(s); const down = (await run(s, `${first}, until land`)).length, pressed = first.includes('crouch') ? 69 : 66; for (const k of [1, 2, 4, 6]) { await put(s); const r = (await run(s, `${first}, wait ${((down - k - pressed) / 60).toFixed(4)}, crouch 0.05, wait 0.3`)).slice(down - k); assert.ok(/slide/.test(moves(r)) && !/pound/.test(moves(r)) && most(r.map((x) => x.v)) > 8, `${first}, ${k} steps before: ${moves(r)}`) } }
  await put(s); assert.match(moves(await run(s, 'sprint 0.8, jump 0.3, wait 0.05, crouch 0.1, until land')), /pound/); await put(s); assert.match(moves(await run(s, 'jump 0.3, wait 0.22, crouch 0.05, wait 0.5')), /pound/, 'on the spot it is meant'); await clean(s)
})

test('along a wall from any angle: whoever comes more along it than at it runs on it, and keeps his speed; the straighter ones do not', async () => {
  const s = await lawn(`g.box({ pos: [0, 5, 40], size: [80, 10, 1], body: 'static' })`), at = async (deg, first) => { const a = deg / 57.3, x = Math.sin(a), z = Math.cos(a); await put(s, -x * 6.4, 0, 39.5 - z * 6.4, a); return run(s, `turn ${deg}, ${first}, sprint 1.4`) }
  for (const deg of [45, 55, 65, 75]) { const r = await at(deg, 'sprint 0.3, jump 0.3'), on = r.filter((x) => x.move === 'wall_run'); assert.ok(on.length > 35 && least(on.slice(3).map((x) => x.v)) > 6, `${deg} degrees: ${moves(r)}, ${on.length} steps`) } assert.ok(!/wall_run/.test(moves(await at(15, 'sprint 0.3, jump 0.3')))); await clean(s)
})

test('soles reach the ground between two jumps, however quickly the second one comes, on four bodies', async () => {
  for (const who of ['adventurer_f', 'knight_m', 'goblin', 'toon_teddy']) for (const late of ['', 'wait 0.05, ']) {
    const s = await lawn('', { who }), { frames } = await film(s, `run 0.6, jump 0.3, until land, ${late}jump 0.3, until land, ${late}jump 0.3, until land, run 0.2`), low = (f) => Math.min(f.joints[J.ball_l][1], f.joints[J.ball_r][1]), stand = low(frames[0]), size = frames[0].joints[J.head][1]; let n = 0
    for (let k = 1; k < frames.length; k++) if (/^(double|triple)$/.test(frames[k].move) && frames[k - 1].move !== frames[k].move) { n++; const l = least(frames.slice(Math.max(0, k - 8), k + 6).map(low)) - stand; assert.ok(l < 0.02 * size, `${who}, before the ${frames[k].move}: ${(l * 100).toFixed(1)} cm over it`) } assert.equal(n, 2, who); await clean(s)
  }
})

test('on somebody\'s head: both feet are on it before it throws him up, and each time he makes something else of it', async () => {
  const heads = `for (let k = 0; k < 4; k++) Object.assign(g.box({ pos: [0, 0.5, 5.12 + k * 4.12], size: [0.8, 1, 0.8], hp: 1000 }), { height: 0.5 /* over its middle */, radius: 0.4 })`, s = await lawn(heads), trod = []; s.h.on('stomp', (o) => trod.push(o)); const looks = new Set(), { frames } = await film(s, 'run 0.4, jump 3.3, until land', { take: () => { const { stance, turn } = s.h.cues.now.body.move.look; if (s.h.motion.name === 'stomp') looks.add(`${stance} ${turn?.axis}`); return false } }); assert.equal(trod.length, 4); assert.deepEqual([...looks], ['leap undefined', 'star undefined', 'soar y', 'flip x'])
  const low = (f) => Math.min(f.joints[J.ball_l][1], f.joints[J.ball_r][1]), stand = low(frames[0]); let k = 0, n = 0; while (k < frames.length) { if (frames[k].move !== 'tread') { k++; continue } const own = []; while (frames[k]?.move === 'tread') own.push(frames[k++]); own.push(frames[k]); n++; const on = own.map((f) => [low(f), Math.max(f.joints[J.ball_l][1], f.joints[J.ball_r][1])]); assert.ok(least(on.map(([a]) => a)) - stand - 1 < 0.03 && least(on.map(([, b]) => b)) - stand - 1 < 0.06 && least(on.map(([a]) => a)) - stand - 1 > -0.06, `head ${n}: ${on.map(([a, b]) => `${(a - 1 - stand).toFixed(2)} ${(b - 1 - stand).toFixed(2)}`)}`) } assert.equal(n, 4); await clean(s)
  // A crisp hero leaps off it at once, as before.
  const c = await lawn(heads, { hero: `handling: 'crisp',` }), r = await run(c, 'run 0.4, jump 2.9, until land'); assert.ok(/stomp/.test(moves(r)) && !/tread/.test(moves(r)), moves(r)); await clean(c)
})

test('nobody comes down like a cross: one arm is up, the other lower, and at the ground both are; and turns go on the way they go', async () => {
  const cross = (f) => { if (f.on !== 'air') return false; const l = rel(f, 'hand_l'), r = rel(f, 'hand_r'); return l[0] > 0.45 && r[0] < -0.45 && l[1] > 0.25 && r[1] > 0.25 && Math.abs(l[1] - r[1]) < 0.12 }
  for (const [what, keys] of [['three', 'run 0.5, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.2'], ['on the spot', 'wait 0.2, jump 0.4, until land, stop 0.2'], ['over backwards, twice', 'crouch 0.3, crouch+jump 0.1, until land, stop 0.8, crouch 0.3, crouch+jump 0.1, until land'], ['over the side', 'run 0.8, back+run 0.1, jump 0.3, until land']]) {
    const s = await lawn(), { frames, fps } = await film(s, keys), n = frames.filter(cross).length / fps, down = frames.filter((f, k) => f.on === 'air' && frames[k + 1]?.on === 'ground'); assert.ok(n < 0.15, `${what}: ${n.toFixed(2)} s like a cross`); for (const f of down) assert.ok(rel(f, 'hand_l')[1] < 0.35 && rel(f, 'hand_r')[1] < 0.35, `${what}: his hands are ${rel(f, 'hand_l')[1].toFixed(2)} and ${rel(f, 'hand_r')[1].toFixed(2)} over his hips as he lands`); await clean(s)
  }
  // A crash out of a somersault finishes the round it is in, forwards or back: nothing goes quicker than in one out of a jump.
  let usual = 0; for (const from of ['jump 0.3', ...[0.1, 0.2, 0.3, 0.4].map((t) => `crouch 0.3, crouch+jump 0.1, wait ${t}`)]) { const s = await lawn(), { frames, fps } = await film(s, `${from}, crouch 0.1, until land, stop 0.2`); let v = 0; for (let k = 1; k < frames.length; k++) if (frames[k].move === 'pound') v = Math.max(v, ...['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'].map((n) => { const a = rel(frames[k - 1], n), b = rel(frames[k], n); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * fps })); usual ||= v; assert.ok(v > 1 && v < 1.15 * usual, `${from}: ${v.toFixed(0)} m/s, usually ${usual.toFixed(0)}`); await clean(s) }
})

test('what is done again and again differs: three triples, two backflips; and out of a sprint he goes round twice', async () => {
  const s = await lawn(), seen = [], step = () => { const { move, name, t } = s.h.cues.now.body; if (/triple|backflip/.test(name) && t < 0.02) seen.push(`${name} ${move.look.stance} ${move.look.turn.rounds}`) }, three = 'jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.5'
  for (let n = 0; n < 2; n++) { await put(s); await run(s, `run 0.5, ${three}`, { each: step }) } await put(s); await run(s, `sprint 0.9, ${three}`, { each: step }); for (let n = 0; n < 2; n++) { await put(s); await run(s, 'crouch 0.3, crouch+jump 0.1, until land, stop 0.2', { each: step }) }
  assert.deepEqual(seen.filter((x, i) => x !== seen[i - 1]), ['triple flip 1', 'triple arrow 1', 'triple flip 2', 'backflip flip -1', 'backflip arrow -1']); await clean(s)
})

test('his voice: a little for a jump, more for the second, all for the third, each higher; by who he is and how tall; and it can be silent', async () => {
  const three = 'run 0.5, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.2', says = async (o, keys = three) => { const s = await lawn('', o), { of } = listens(s); await run(s, keys); await clean(s); return of(/^(fe)?male_|^gasp/).map(([n, p]) => [n, p.pitch, p.bus]) }
  const her = await says({}); assert.deepEqual(her.map(([n]) => n), ['female_hup', 'female_hah', 'female_yah']); assert.ok(her[0][1] < her[1][1] && her[1][1] < her[2][1] && her.every(([, , bus]) => bus === 'voice'), `${her}`)
  const him = await says({ who: 'knight_m' }), small = await says({ who: 'goblin' }); assert.equal(him[2][0], 'male_yah'); assert.ok(small[0][1] > 1.15 && him[0][1] < 1.05, `${small[0]} ${him[0]}`); assert.ok((await says({ hero: `voice: 'man',` }))[0][1] < 0.8 * her[0][1])
  for (const hero of [`voice: false,`, `voice: { efforts: false },`, `handling: 'crisp',`]) assert.deepEqual(await says({ hero }), [], hero); assert.deepEqual((await says({}, 'sprint 0.8, jump 0.3, roll 0.1, until land, stop 0.3')).map(([n]) => n), ['female_hup', 'female_yah'])
})

test('a leap on the very moment of a landing is told and rings, higher each time in a row; one that waits is not', async () => {
  const s = await lawn(), told = []; s.h.on('perfect', (n) => told.push(n)); const { heard } = listens(s), notes = () => heard.filter(([n]) => n === 'note').map(([, o]) => o.pitch)
  await run(s, 'run 0.5, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, run 0.5'); assert.deepEqual(told, [1, 2]); const n = notes(); assert.ok(n.length === 2 && n[1] > n[0], `${n}`)
  told.length = 0; await put(s); await run(s, 'run 0.5, jump 0.3, until land, wait 0.1, jump 0.3, until land, run 0.3'); assert.deepEqual(told, []); await put(s); await run(s, 'run 0.5, jump 0.3, wait 0.2, jump 0.3, until land, run 0.3'); assert.deepEqual(told, [], 'far too early'); await clean(s)
})

test('a landing is one sound: louder and deeper from higher up, and only from far up the view shakes; the wind rises in a deep fall and under the cloth and is gone on the ground', async () => {
  const lands = async (h) => { const s = await lawn(h ? tower(h) : ''), { of } = listens(s), cam = s.g.player.camera, shake = cam.shake; let shaken = 0; cam.shake = function (x) { shaken = Math.max(shaken, x); return shake.apply(this, arguments) }; const r = await run(s, h ? 'run 0.8, until land, stop 0.4' : 'jump 0.3, until land, stop 0.4', { draws: true }); assert.ok(r.at(-1).on); const l = of(/^land$/); assert.equal(l.length, 1, `${h} m: ${l.length} times`); const w = of(/^wind$/); await clean(s); return [l[0][1].volume, l[0][1].pitch, shaken, w.length] }
  const a = await lands(0), b = await lands(4), c = await lands(9); assert.ok(a[0] < b[0] && b[0] <= c[0] && a[1] === 1 && b[1] < 1 && c[1] < b[1] && !a[2] && c[2] > b[2] && c[2] > 0.15, JSON.stringify([a, b, c])); assert.deepEqual([a[3], c[3]], [0, 1])
  const s = await lawn(tower(12)), { of } = listens(s); await run(s, 'run 0.75, jump 0.2, wait 0.2, jump 1.5', { draws: true }); assert.equal(s.h.motion.name, 'glide'); assert.equal(of(/^wind$/).length, 1); await clean(s)
})

test('where a long flight ends lies a ring, and nowhere else: off a tower and under a cloth, not for a jump', async () => {
  const marks = async (code, keys) => { const s = await lawn(code), all = [], decal = s.g.decal; s.g.decal = function (n) { const d = decal.apply(this, arguments); if (n === 'halo') all.push(d); return d }; let last; const r = await run(s, keys, { draws: true, each: () => { const d = all.at(-1); if (d?.alive && !s.h.grounded && d.opacity > 0.2) last = d.pos.clone() } }); const end = r.find((x, i) => x.on && i > 30 && !r[i - 1].on); await s.api.tick(40); for (let i = 0; i < 40; i++) s.g._frame(1 / 60, 1); assert.ok(all.every((d) => !d.alive), 'it is gone when he is down'); await clean(s); return [all.length, last && end && Math.hypot(last.x - end.x, last.z - end.z)] }
  const off = await marks(tower(6), 'run 0.8, until land, stop 0.6'); assert.ok(off[0] === 1 && off[1] < 0.4, `${off}`); assert.equal((await marks('', 'run 0.5, jump 0.3, until land, jump 0.3, until land, jump 0.3, until land, stop 0.3'))[0], 0); const sails = await marks(tower(5), 'run 0.75, jump 0.2, wait 0.2, jump 6, until land'); assert.ok(sails[0] >= 1 && sails[1] < 0.8, `${sails}`)
})

test('under the cloth: his legs swing, a hand takes the bar anew, and the roll dives out of it, though the button that held it is still down; a crisp hero goes on', async () => {
  const keys = 'run 0.75, jump 0.2, wait 0.2, hold jump, wait 1.8', s = await lawn(tower(12)), { frames, fps } = await film(s, keys), own = frames.filter((f) => f.move === 'glide').slice(20); let still = 0, long = 0; for (let k = 1; k < own.length; k++) { const v = Math.max(...['foot_l', 'foot_r', 'hand_l', 'hand_r'].map((n) => { const a = rel(own[k - 1], n), b = rel(own[k], n); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * fps })); still = v < 0.6 ? still + 1 / fps : 0; long = Math.max(long, still) } assert.ok(own.length > 60 && long < 0.35, `${own.length} pictures, still for ${long.toFixed(2)} s`); await clean(s)
  const d = await lawn(tower(12)), r = await run(d, `${keys}, roll 0.1, until land`); assert.match(moves(r), /glide dive roll_on$/); await clean(d); const c = await lawn(tower(12), { hero: `handling: 'crisp',` }), q = await run(c, `${keys}, roll 0.1, wait 0.3`); assert.ok(/glide$/.test(moves(q)), moves(q)); await clean(c)
})

test('nobody hangs in the air on something thin: he slips off the edge of a board, out of a crash as well; and out of the middle of a roll he leaps without a kick', async () => {
  const s = await lawn(`g.box({ pos: [0.2, 0.6, 0], size: [0.05, 1.2, 1.4], body: 'static' })`); for (const x of [0, 0.05, -0.05]) for (const keys of ['wait 1.2', 'wait 0.1, crouch 0.1, wait 1.4']) { await put(s, 10); s.h.vel.set(0, 0, 0); s.h.pos.set(x, 3, 0); s.h._snap(); const r = await run(s, keys); assert.ok(r.at(-1).on, `${x}, ${keys}: ${moves(r)} ends at ${r.at(-1).y.toFixed(2)} m, without a ground`) } await clean(s)
  for (const wait of [0.2, 0.24, 0.28]) { const f = await lawn(tower(4)), { frames, fps } = await film(f, `run 0.75, until land, run ${wait}, jump 0.3, until land`), k = frames.findIndex((x, i) => i && x.move === 'jump' && /roll/.test(frames[i - 1].move)); assert.ok(k > 0); const v = most(frames.slice(k, k + 14).flatMap((b, i) => ['foot_l', 'foot_r'].map((n) => { const a = frames[k + i - 1], p = rel(a, n), q = rel(b, n); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * fps }))); assert.ok(v < 25, `${wait} s into the roll: a foot at ${v.toFixed(0)} m/s`); await clean(f) }
})
