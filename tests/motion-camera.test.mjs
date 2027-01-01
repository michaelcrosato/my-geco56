// The view from behind somebody on foot (engine/render/behind.ts) and his buttons (controls: ['hero']): how far and how fast the camera moves,
// what it lets pass and what it foresees, how it gets along in narrow places, and that a controller, two thumbs and keys reach every move.
// Everything runs in this process, without a browser (tools/bare.mjs). To see what the camera sees: ./geco play, or any picture of ./geco check.
import test from './part.mjs'
import assert from './assert.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { buildSync } from 'esbuild'
import { ROOT } from '../tools/build.mjs'
import { bare } from '../tools/bare.mjs'
import { parse, yard } from '../tools/strip.mjs'
import { thumbs } from '../tools/thumbs.mjs'

const STEP = 1 / 60, turned = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), most = (l) => l.reduce((a, b) => Math.max(a, b), 0), share = (l, k = 0.95) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * k)] ?? 0
const wall = (x, z, w, d, h = 3, y = 0) => `g.box({ pos: [${x}, ${y + h / 2}, ${z}], size: [${w}, ${h}, ${d}], mat: 'stone_wall' });`
/** A lawn with a hero on it, and what else stands there. */
const lawn = async (code = '', { who = 'adventurer_f', hero = 'skills: true', controls = ['hero'], at = [0, 0, 0] } = {}) => {
  const s = await bare(`g.plane({ size: [400, 0, 400], mat: 'olive' }); const hero: any = g.state.hero = g.character('${who}', { pos: ${JSON.stringify(at)}, control: true, camera: { mode: 'third', yaw: 0 }, ${hero} })\n${code}`, { config: `controls: ${JSON.stringify(controls)}` }); await s.tick(20); s.frame(); s.g.camera.cut(); s.frame(); return s
}
/** Plays keys (tools/strip.mjs) and writes down every picture: where the eye is and looks, where he is and what he does. */
async function watch(s, text, { by, ahead = 0 } = {}) {
  const { g } = s, h = g.state.hero ?? g.player.entity, i = g.player.input, rig = g.player.camera, cam = rig.three, P = g.physics, V = h.pos.constructor, hand = by ? await thumbs(s, by) : null, held = new Set(), out = [], past = () => [h, ...[...g.entities].filter((e) => e._soft)] /* a roof or a wall that has thinned out before him hides nobody, for as long as it does */; let push = 0, way = 0, sprint = false
  const shoot = () => {
    s.frame(); cam.updateMatrixWorld(); const at = h.drawnAt, q = h.cues.now, F = cam.getWorldDirection(new V()), tall = h.height * q.tall, eye = cam.position, sees = (y) => { const d = new V(at.x, at.y + y, at.z).sub(eye), l = d.length(), hit = P.ray(eye, d, { max: l, ignore: past() }); return !hit }
    const spot = new V(at.x, at.y + tall * 0.6, at.z).project(cam); out.push({ t: g.time, p: eye.toArray(), at: at.toArray(), aim: rig.aim.toArray(), yaw: Math.atan2(F.x, F.z), way: rig.yaw, pitch: -Math.asin(F.y), fov: cam.fov, far: eye.distanceTo(new V(at.x, at.y + tall * 0.55, at.z)), on: q.on, move: h.motion.name, v: h.vel.toArray(), shown: h.model.visible, seen: sees(tall * 0.9) || sees(tall * 0.5), inside: P.tight(eye, 0.06, h) /* what is small it looks past, and may brush */, framed: Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 })
  }; shoot()
  for (const p of parse(text)) {
    if (p.push !== undefined) { push = p.push; sprint = p.sprint } if (p.way !== undefined) way = p.way; for (const k of p.hold) held.add(k); for (const k of p.drop) held.delete(k)
    const done = () => p.until && (p.until === 'land' ? h.grounded : h.doing === p.until || h.motion.name === p.until)
    for (let n = Math.round(p.seconds * 60), first = true; n > 0 && !(!first && done()); n--, first = false) { const o = { dir: { x: Math.sin(ahead + way) * push, z: Math.cos(ahead + way) * push }, hold: [...held, ...p.press, ...(sprint ? ['sprint'] : [])], press: first ? p.press : [] }; hand ? hand.press(o) : i.set(o); await s.tick(1); shoot() }
  } hand?.press(null); return out
}
/** What one would ask an operator about: how fast he turns, moves against whom he films, and jerks; how much of the time that one is hidden, off the picture, or so near that he is left out. */
function operator(F) {
  const turn = [], own = [], jerk = [], rel = (f, k) => f.p[k] - f.at[k], n = F.length, part = (f) => F.filter(f).length / n
  for (let i = 1; i < n; i++) { turn.push(Math.abs(turned(F[i - 1].yaw, F[i].yaw)) / STEP); own.push(Math.hypot(...[0, 1, 2].map((k) => rel(F[i], k) - rel(F[i - 1], k))) / STEP); if (i > 1) jerk.push(Math.hypot(...[0, 1, 2].map((k) => F[i].p[k] - 2 * F[i - 1].p[k] + F[i - 2].p[k])) / STEP / STEP) }
  return { turn: share(turn), turnMost: most(turn), own: share(own), ownMost: most(own), jerk: share(jerk), gone: part((f) => !f.shown), hidden: part((f) => f.shown && !f.seen), off: part((f) => f.shown && !f.framed), inside: F.filter((f) => f.inside).length, near: Math.min(...F.map((f) => f.far)), far: most(F.map((f) => f.far)) }
}
const told = (r) => JSON.stringify(r, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v)
const fine = async (s) => { assert.deepEqual(s.errors(true).filter((t) => !/fonts that are not in this build/.test(t)), []); await s.close() }

test('small hops stay in the picture and the picture stays where it is; a landing further up is met before he is there', async () => {
  const s = await lawn(wall(0, 40, 6, 3, 1.4)), start = s.g.camera.aim.y, F = await watch(s, 'run 0.8, jump 0.35, until land, run 0.3, jump 0.35, until land, run 0.3, jump 0.35, until land, run 0.5, stop 0.6'), rise = most(F.map((f) => f.aim[1])) - start, sink = start - Math.min(...F.map((f) => f.aim[1])), high = most(F.map((f) => f.at[1]))
  assert.ok(high > 1.3 && rise < 0.6 && sink < 0.25, `he jumps ${high.toFixed(2)} m, it goes ${rise.toFixed(2)} m up and ${sink.toFixed(2)} m down`); assert.ok(F.every((f) => f.framed && f.shown)); const r = operator(F); assert.ok(r.own < 7.5 && r.jerk < 60, told(r)); await fine(s)
  // Onto a wall: when he touches down it has made more than half of the way, and there is nothing left half a second later.
  const up = await lawn(wall(0, 6, 6, 4, 1.4)), G = await watch(up, 'run 0.5, jump 0.4, until land, stop 1'), k = G.findIndex((f, i) => i > 40 && f.on === 'ground' && f.at[1] > 1.3), low = G[0].aim[1], share = (G[k].aim[1] - low) / 1.4; assert.ok(k > 0 && share > 0.5 && share < 1.25, `${share} of the way`); assert.ok(Math.abs(G[k + 30].aim[1] - low - 1.4) < 0.05); await fine(up)
})

test('while he swings what he hangs from stands still in the picture, and as he lets go the view comes over to him', async () => {
  for (const [code, move, at] of [['g.rope({ at: [0, 6.2, 3.4], h: 4.6 })', 'rope', [0, 6.2, 3.4]], ['g.bar({ at: [0, 2.7, 3.6] })', 'high_bar', [0, 2.7, 3.6]]]) {
    const s = await lawn(code, { hero: 'skills: true' }), F = await watch(s, `run 0.4, jump 0.3, until ${move}, run 8, jump 0.2, until land, stop 0.8`), on = F.findIndex((f) => f.move === move), l = F.slice(on + 150, on + 450), y = l.map((f) => f.p[1]), him = l.map((f) => f.at[1]), wide = (a) => Math.max(...a) - Math.min(...a); assert.ok(on > 0 && l.every((f) => f.move === move), `${move}: ${l.map((f) => f.move)}`)
    // How high the place is in the picture, in shares of its height.
    const seen = l.map((f) => { const d = [0, 1, 2].map((k) => at[k] - f.p[k]), flat = Math.hypot(d[0], d[2]); return Math.tan(Math.atan2(d[1], flat) + f.pitch) / 2 / Math.tan(f.fov * Math.PI / 360) })
    assert.ok(wide(him) > 0.8 && wide(y) < 0.6 && wide(seen) < 0.2, `${move}: he goes up and down by ${wide(him).toFixed(1)} m, the eye by ${wide(y).toFixed(2)}, the place by ${(100 * wide(seen)).toFixed(0)} of 100`); const r = operator(F); assert.ok(r.off < 0.02 && !r.inside && !r.gone, told(r)); await fine(s)
  }
})

test('it never turns by itself in the air, on a hold or in a skid, nor just after; on foot it comes round, for thumbs faster, for a mouse not at all', async () => {
  // Radians it has turned while he was not on his feet, but for what is left of a turn in the first moment.
  const still = (F) => { let sum = 0, off = 1e9, since = 0; F.forEach((f, i) => { const feet = f.on === 'ground' && f.move !== 'skid'; since = feet ? since + STEP : 0; off = feet && since > 0.48 ? 0 : off + STEP; if (i && off > 0.15) sum += Math.abs(turned(F[i - 1].way, f.way)) }); return sum }
  const s = await lawn(wall(12, 0, 4, 60, 3.4)), F = await watch(s, 'left+run 0.5, jump 0.35, until land, left+run 0.3, jump 0.4, until hang, stop 0.8, right+run 0.2, jump 0.2, until land, right+sprint 1.2, left+sprint 1, stop 0.3', { by: 'pad' })
  for (const what of ['air', 'hold', 'skid']) assert.ok(F.some((f) => f.on === what || f.move === what), `there is no ${what} in it: ${[...new Set(F.map((f) => f.move))]}`); assert.ok(still(F) < 5e-3, `turned by ${still(F)}`); await fine(s)
  const rate = async (by) => { const s = await lawn(), F = await watch(s, 'left+run 3.5', { by }), r = most(F.map((f, i) => i ? Math.abs(turned(F[i - 1].way, f.way)) / STEP : 0)); await fine(s); return r }
  const [pad, glass] = [await rate('pad'), await rate('touch')]; assert.ok(pad > 0.6 && pad < 1.1 && glass > pad * 1.3 && glass < 1.7, `${pad}, ${glass}`)
  // Whoever has a mouse in the hand turns the view alone.
  const m = await lawn(); m.g.inputs.devices.keys.movedAt = performance.now(); const M = await watch(m, 'left+run 1.8', { by: 'keys' }); assert.equal(turned(M[0].way, M.at(-1).way), 0); assert.ok(M.at(-1).at[0] > 6 || M.at(-1).at[0] < -6); await fine(m)
})

test('a sprint has more to see and more before it, a crouch and a slope are followed, and nothing of it leaps', async () => {
  const s = await lawn(), F = await watch(s, 'run 1.5, sprint 2.5, stop 1.5'), [run, sprint, rest] = [F[88], F[235], F.at(-1)], ahead = (f) => f.aim[2] - f.at[2]
  assert.ok(sprint.fov - run.fov > 4 && sprint.fov - run.fov < 5.5 && Math.abs(rest.fov - run.fov) < 1.5, `${run.fov}, ${sprint.fov}, ${rest.fov}`); assert.ok(ahead(sprint) > ahead(run) + 0.1, `${ahead(run)}, ${ahead(sprint)}`); assert.ok(sprint.far > run.far + 0.15, `${run.far}, ${sprint.far}`)
  const C = await watch(s, 'hold crouch, wait 1.2, drop crouch, wait 1'), y = (f) => f.aim[1] - f.at[1]; assert.ok(y(C[70]) < y(C[0]) - 0.35 && Math.abs(y(C.at(-1)) - y(C[0])) < 0.03, `${y(C[0])}, ${y(C[70])}, ${y(C.at(-1))}`); const r = operator([...F, ...C]); assert.ok(r.jerk < 60, told(r)); await fine(s)
  // Down a slope of 27 degrees it looks half as steeply down as that, and up it a little up.
  const hill = await lawn(`g.box({ pos: [0, 2.2, 10], size: [6, 0.4, 12], rot: [-0.46, 0, 0], mat: 'stone_wall' });` + wall(0, 18.2, 6, 6, 4.86)), U = await watch(hill, 'run 3, stop 0.6'), top = U.find((f) => f.at[1] > 2.4), { pitch } = U[0]
  assert.ok(U.at(-1).at[1] > 4.7, `he is at ${U.at(-1).at[1]}`); hill.g.state.hero.yaw = Math.PI; hill.g.camera.yaw = Math.PI; hill.g.camera.cut(); hill.frame(); const D = await watch(hill, 'back+run 2.4, stop 0.5'), down = most(D.map((f) => f.pitch)); assert.ok(top.pitch < pitch - 0.05 && down > pitch + 0.15 && down < pitch + 0.35, `level ${pitch}, up ${top.pitch}, down ${down}`); await fine(hill)
})

/** A signboard on its post, a barrel, a fence: what hides somebody only while he runs past it. */
const SMALL = `for (const [x, z] of [[2, -1], [4.5, -0.8], [7, -2]]) { g.box({ pos: [x, 1.36, z], size: [1.46, 0.67, 0.06] }); g.box({ pos: [x, 0.62, z], size: [0.11, 1.24, 0.11] }) } g.box({ pos: [3.2, 0.7, -2.8], size: [0.9, 1.4, 0.9] }); for (const y of [0.4, 0.95, 1.5]) g.box({ pos: [6, y, -1.4], size: [9, 0.1, 0.16] });`
test('small things that come between never move it; a wall made of the same crates does', async () => {
  const keys = 'left+run 1.3, stop 0.7', s = await lawn(SMALL), F = await watch(s, keys); await fine(s); const open = await lawn(), G = await watch(open, keys); await fine(open); const n = Math.min(F.length, G.length)
  const off = most(Array.from({ length: n }, (_, i) => Math.abs(F[i].pitch - G[i].pitch))), near = most(Array.from({ length: n }, (_, i) => G[i].far - F[i].far)); assert.ok(off < 0.02 && near < 0.1, `it looks ${(off * 57.3).toFixed(1)} degrees elsewhere and comes ${near.toFixed(2)} m nearer than on an empty lawn`)
  const crates = await lawn(`for (let x = -3; x <= 3; x++) for (let y = 0; y < 3; y++) g.box({ pos: [x, y + 0.5, -2.6], size: [1, 1, 1] });`), W = await watch(crates, 'stop 0.5, back+run 0.2, stop 0.6'); assert.ok(W.every((f) => !f.inside && f.p[2] > -3.2 || f.p[1] > 3), 'nobody looks through a wall of crates'); await fine(crates)
})

test('small things may pass before the lens, but not stay: what has hidden him for a third of a second is stepped past or looked over, until he has gone on', async () => {
  // He walks off and stands still where a narrow wall is right between the two, near the eye.
  const s = await lawn(`g.box({ pos: [0, 1.45, -0.1], size: [0.5, 2.9, 0.08] })`), F = await watch(s, 'run 0.62, stop 1.6'), hides = F.map((f) => f.shown && !f.seen), last = F.at(-1); let long = 0, run = 0; for (const x of hides) { run = x ? run + STEP : 0; long = Math.max(long, run) }
  assert.ok(long > 0.1, 'the board is between them'); assert.ok(long < 0.6, `hidden for ${long.toFixed(2)} s`); assert.ok(last.seen && (last.p[2] > -0.1 || last.p[1] > 2.9), `the eye is at ${last.p.map((v) => v.toFixed(1))}`); const own = operator(F).ownMost; assert.ok(own < 26 /* 24 closing up, and it rises meanwhile */, `it steps past at ${own.toFixed(0)} m/s`)
  const G = await watch(s, 'run 1.2, stop 0.8'); assert.ok(G.at(-1).far > 4.3 && G.at(-1).seen, `then it is as far as ever: ${G.at(-1).far.toFixed(1)} m`); assert.equal(s.g.physics.stays.size, 0); await fine(s)
  // One that hangs over the way it looks at him under, and stays where it is.
  const u = await lawn(`g.box({ pos: [0, 2.32, -0.1], size: [1.5, 0.9, 0.08] })`), U = await watch(u, 'run 0.62, stop 1.6'), gone = U.filter((f) => f.shown && !f.seen).length * STEP; assert.ok(U.at(-1).seen && gone < 0.7 /* it goes there gently, and only when he has stopped */ && Math.min(...U.map((f) => f.far)) > 4.4, `hidden for ${gone.toFixed(2)} s, ${Math.min(...U.map((f) => f.far)).toFixed(1)} m`); await fine(u)
})

/** How much of him shows, 0 to 1: lines from the eye to places all over him, past nothing that is solid, however slim. */
const shows = ({ g }, h) => { const e = g.player.camera.three.position, V = e.constructor, at = h.drawnAt, x = at.x - e.x, z = at.z - e.z, l = Math.hypot(x, z) || 1, wet = h.swimming, past = [h, ...[...g.entities].filter((q) => q._soft)]; let n = 0, all = 0; for (const up of [0.1, 0.3, 0.45, 0.6, 0.75, 0.92]) for (const side of up > 0.9 ? [0] : [-1, 0, 1]) { const d = new V(at.x - z / l * side * 0.2, at.y + (wet ? up - 0.8 : up) * h.height, at.z + x / l * side * 0.2).sub(e); all++; if (!g.physics.ray(e, d, { max: d.length() - 0.02, ignore: past })) n++ } return n / all }
/** Stands still for so many seconds: how much of him shows on each picture, how fast the eye goes and how fast it turns round him. */
const stands = async (s, h, seconds, over = () => 0) => { const cam = s.g.player.camera, out = []; let was; for (let i = 0; i < seconds * 60; i++) { s.g.player.input.set({ dir: { x: 0, z: 0 } }); await s.tick(1); s.frame(); const e = cam.three.position.clone().sub(h.drawnAt); out.push({ shows: shows(s, h), fast: was ? e.distanceTo(was.e) * 60 : 0, turn: was ? turned(was.yaw, cam.yaw) * 60 : 0, over: over(cam.three.position) }); was = { e, yaw: cam.yaw } } return out }
/** Seconds until he shows, for good; whether the picture is still at the end, and how often the view has turned the other way about. */
const found = (F) => { const last = F.findLastIndex((f) => f.shows < 0.4), way = F.filter((f) => Math.abs(f.turn) > 0.2).map((f) => Math.sign(f.turn)); return { after: (last + 1) / 60, still: Math.max(...F.slice(-45).map((f) => f.fast)), turns: way.filter((w, i) => i && w !== way[i - 1]).length, fast: most(F.map((f) => f.fast)) } }

test('whoever stops where he is hidden is seen again after about a second, whatever stands between, and then the picture is still', async () => {
  const bad = [], BEHIND = { 'a post': 'g.box({ pos: [0, 1.5, -0.9], size: [0.3, 3, 0.3] })', 'a wall as high as he is': wall(0, -0.75, 12, 0.4, 1.85), 'a bar before his chest': 'g.box({ pos: [0, 1.35, -1.2], size: [5, 0.5, 0.3] })', 'a beam before the lens': 'g.box({ pos: [0, 2.6, -3.9], size: [6, 0.5, 0.3] })', 'two posts and a rail': 'for (const x of [-0.5, 0.5]) g.box({ pos: [x, 1.2, -0.8], size: [0.3, 2.4, 0.3] }); g.box({ pos: [0, 1.5, -0.8], size: [1.3, 0.9, 0.12] })' }
  for (const [name, code] of Object.entries(BEHIND)) for (const mouse of [false, true]) {
    const s = await lawn(code), h = s.g.state.hero; s.g.inputs.devices.keys.movedAt = mouse ? performance.now() : -1e9; h.pos.set(0, 0, 1.6); h._snap(); await watch(s, 'back+run 0.3'); const r = found(await stands(s, h, 3.4)); if (r.after > 1.4 || r.still > 0.05 || r.turns || r.fast > 26) bad.push(`${name}${mouse ? ', with a mouse' : ''}: ${told(r)}`); await fine(s)
  }
  // Something comes between the two while the view stands there, as a door does. It is let pass; what stays is looked past. Never does the eye dart into his face for it.
  { const s = await lawn(`${wall(0, -0.75, 12, 0.4, 1.85)}; g.state.panel = g.box({ pos: [0, -9, 0], size: [2.4, 3.4, 0.15], body: 'kinematic' })`), { g } = s, h = g.state.hero, { panel } = g.state, eye = g.player.camera.three.position, near = (e) => e.distanceTo(h.drawnAt), put = () => { panel.pos.set((h.pos.x + eye.x) / 2, 1.7, (h.pos.z + eye.z) / 2); panel.yaw = Math.atan2(eye.x - h.pos.x, eye.z - h.pos.z) }
    g.inputs.devices.keys.movedAt = -1e9; h.pos.set(0, 0, 1.6); h._snap(); await watch(s, 'back+run 0.3'); await stands(s, h, 3); const far = near(eye); put(); const passes = await stands(s, h, 0.25, near); panel.pos.y = -9; passes.push(...await stands(s, h, 0.6, near)); put(); const stays = await stands(s, h, 3.4, near), r = { hides: passes[8].shows, passes: Math.min(...passes.map((f) => f.over)) / far, stays: Math.min(...stays.map((f) => f.over)), ...found(stays) }
    if (r.hides > 0.3 || r.passes < 0.97 || r.stays < 1.5 || r.after > 2 || r.still > 0.05 || r.turns) bad.push(`a panel: ${told(r)}`); await fine(s) }
  // On a ladder, with boards behind him: later, for there he is often hidden on his way, and only from nearer or from above, never round him.
  { const s = await lawn(`g.ladder({ at: [0, 0, 3], h: 6, rot: Math.PI }); for (const y of [2, 2.6, 3.2, 3.8]) g.box({ pos: [0, y, 0.7], size: [3, 0.45, 0.12] })`), h = s.g.state.hero; s.g.inputs.devices.keys.movedAt = -1e9; await watch(s, 'run 0.95'); const from = s.g.player.camera.yaw, on = h.skills.state, r = { on, before: shows(s, h), ...found(await stands(s, h, 3.4)), round: turned(from, s.g.player.camera.yaw) }
    if (r.on !== 'climb' || r.before > 0.4 || r.after > 2 || r.still > 0.05 || Math.abs(r.round) > 0.05) bad.push(`on a ladder: ${told(r)}`); await fine(s) }
  // Places in the Playground at which nobody saw her any more: how she comes there, in the world.
  const { s } = await yard('ring'), { g } = s, h = g.player.entity, WAYS = [[30, 0, -13, 0, Math.PI, 1.6], [10.07, 0, 36.83, Math.PI, 0, 1.22], [35.8, 0, -19.6, Math.PI, 0, 1.25], [10.98, 0, 23.27, 2.752, 5.1, 0.7], [42.83, 0, 26.26, -1.007, 3.6, 0.7], [-19.54, -0.6, -21.98, 1.47, 4.0, 1.2], [15.81, 0, -17.04, -3.115, 0.9, 0.35]]; g.inputs.devices.keys.movedAt = -1e9
  for (const [x, y, z, look, way, sec] of WAYS) { g.state.yard.begin({ id: '', pos: [x, y, z], yaw: look }); await stands(s, h, 0.4); for (let i = 0; i < sec * 60; i++) { g.player.input.set({ dir: { x: Math.sin(way), z: Math.cos(way) } }); await s.tick(1); s.frame() } const r = found(await stands(s, h, 3.4)); if (r.after > 1.5 || !h.swimming && r.still > 0.12 || r.turns > 1) bad.push(`from ${[x, z]}: ${told(r)}`) }
  await fine(s); assert.deepEqual(bad, [])
})

test('whoever stops in plain sight is not turned round for a better place: that is for whoever is hidden, and where one looks straight down on his hair', async () => {
  const bad = [], quiet = (F, k = 0) => F.slice(k).reduce((a, f) => a + Math.abs(f.turn) / 60, 0)
  // Places in the Playground at which the view has gone over a wall behind her, and sees her from above: there it stays, and at most the height and the distance settle.
  const { s } = await yard('ring'), { g } = s, h = g.player.entity, SEEN = [[20.01, -10.98, 0.104, [[4.03, 1.17]]], [16.76, -30.58, -2.023, [[1.12, 1.07], [2.69, 0.32, 0.4]]], [-0.01, 23.01, 2.404, [[-2.31, 0.37], [0.05, 0.68], [-0.74, 0.82]]]]; g.inputs.devices.keys.movedAt = -1e9
  for (const [x, z, look, ways] of SEEN) { g.state.yard.begin({ id: '', pos: [x, g.groundAt(x, z) + 0.05, z], yaw: look }); await stands(s, h, 0.4); for (const [way, sec, push = 1] of ways) for (let i = 0; i < sec * 60; i++) { g.player.input.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push } }); await s.tick(1); s.frame() } const F = await stands(s, h, 4), r = { at: F[8].shows, turned: quiet(F, 30), end: F.at(-1).shows, still: Math.max(...F.slice(-45).map((f) => f.fast)) }; if (r.at < 0.6 || r.turned > 0.44 || r.end < 0.6 || r.still > 0.05) bad.push(`from ${[x, z]}: ${told(r)}`) }
  // Somebody who is not drawn for a moment, as one flickers who has been hit, is still at his place, and so is the view.
  { const s = await lawn(wall(0, -0.75, 12, 0.4, 1.85)), h = s.g.state.hero; s.g.inputs.devices.keys.movedAt = -1e9; h.pos.set(0, 0, 1.6); h._snap(); await watch(s, 'back+run 0.3'); await stands(s, h, 3); const F = []; for (let i = 0; i < 20; i++) { h.visible = false; F.push(...await stands(s, h, 2 / 60)); h.visible = true; F.push(...await stands(s, h, 4 / 60)) } const r = { turned: quiet(F), fast: most(F.map((f) => f.fast)) }; if (r.turned > 0.02 || r.fast > 0.1) bad.push(`flickers: ${told(r)}`); await fine(s) }
  await fine(s); assert.deepEqual(bad, [])
})

test('in a meadow the eye keeps above grass and flowers, on a slope as well', async () => {
  const { s } = await yard('ring'), { g } = s, h = g.player.entity, low = [], high = (e) => e.y - g.groundAt(e.x, e.z); g.inputs.devices.keys.movedAt = -1e9
  for (const [x, z, look, way, sec] of [[-2.4, 67.49, 4.71, 2.62, 1.56], [-16.27, 57.73, 2.36, 4.35, 1.3]]) { g.state.yard.begin({ id: '', pos: [x, g.groundAt(x, z) + 0.1, z], yaw: look }); await stands(s, h, 0.4); for (let i = 0; i < sec * 60; i++) { g.player.input.set({ dir: { x: Math.sin(way), z: Math.cos(way) } }); await s.tick(1); s.frame() } low.push(+(await stands(s, h, 3, high)).at(-1).over.toFixed(2)) }
  assert.ok(low.every((y) => y > 0.8), `it stands ${low} m over the ground`); await fine(s)
})

test('a house is solid for the view of whoever is outside; it opens in the doorway, once, and shuts once behind whoever has gone', async () => {
  const { s } = await yard('pull'), { g } = s, h = g.player.entity, door = g.state.yard.stations.find((x) => x.id === 'pull').at, open = () => [...g.entities].some((e) => e._soft && /^(stone|wood)$/.test(e.name)); let was = false, flips = 0, outside = 0
  const go = async (sec, way, push = 1, press = []) => { for (let i = 0; i < sec * 60; i++) { g.player.input.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, press: i ? [] : press }); await s.tick(1); s.frame(); const o = open(); flips += +(o !== was); was = o; if (o && h.pos.z > door[1] + 2.6) outside++ } }
  // Along the front, her back to the house, and to and fro before it: the view would have to stand in there.
  g.state.yard.begin({ id: '', pos: [30.5, 0.05, -18.9], yaw: 0 }); await go(0.4, 0, 0); await go(0.7, Math.PI); await go(1, Math.PI / 2); await go(1, -Math.PI / 2); await go(1.5, 0, 0); assert.equal(flips, 0, 'it opens for nobody who is outside')
  // In by the door, and out again.
  g.state.yard.begin({ id: '', pos: [door[0], 0.05, door[1] + 1.2], yaw: Math.PI }); await go(0.3, Math.PI, 0); await go(0.1, Math.PI, 0, ['interact']); await go(1, 0, 0); await go(0.9, Math.PI); assert.ok(open() && flips === 1, `she is in there, and it has opened ${flips} times`)
  await go(1.4, 0); await go(1.6, 0, 0); assert.ok(h.pos.z > door[1] + 3, `she is out: ${h.pos.z}`); assert.equal(flips, 2, 'it shuts once'); assert.ok(outside < 130, `and soon: ${outside} pictures`); await fine(s)
})

test('out in the open a wall that comes between never throws it up to look straight down, and it rises no faster than one can follow', async () => {
  const s = await lawn(wall(0, 3, 5, 0.4) + wall(-7, -4, 4, 4, 2.4) + wall(5, -6, 0.4, 7, 2.5)), F = await watch(s, 'left+run 0.9, ahead+sprint 1.1, right+sprint 1, back+sprint 1.8, right+run 0.7, back+sprint 0.8, left+sprint 1.6, stop 0.5'), rate = share(F.map((f, i) => i ? Math.abs(f.pitch - F[i - 1].pitch) / STEP : 0), 0.98), steep = F.filter((f) => f.pitch > 1).length / F.length
  assert.ok(most(F.map((f) => f.pitch)) < 1.25 && steep < 0.06 && rate < 3, `${told({ most: most(F.map((f) => f.pitch)), steep, rate })}`); assert.ok(F.every((f) => f.shown && !f.inside)); await fine(s)
})

test('whoever runs towards it sees what comes: it stands back, and after a while comes round to the side with more room, but not for a mouse', async () => {
  // Metres of ground to be seen before him, the way he goes.
  const ahead = (s) => { const cam = s.g.player.camera.three, h = s.g.state.hero, at = h.drawnAt, V = at.constructor, l = Math.hypot(h.vel.x, h.vel.z); let d = 0; for (; d < 30; d += 0.05) { const q = new V(at.x + h.vel.x / l * d, 0, at.z + h.vel.z / l * d).project(cam); if (q.z > 1 || Math.abs(q.y) > 1 || Math.abs(q.x) > 1) break } return d }
  for (const [side, x] of [[-1, -4], [1, 4]]) { const s = await lawn(wall(x, -10, 0.4, 40)), h = s.g.state.hero, F = await watch(s, 'back+run 1.4'), sees = ahead(s); assert.ok(sees > 3.4, `after a second and a half he sees ${sees.toFixed(1)} m of his way`); assert.ok(Math.abs(turned(F[0].way, F.at(-1).way)) < 0.1, 'it does not set out at once')
    const G = await watch(s, 'back+run 1.9'), by = turned(F[0].way, G.at(-1).way); assert.ok(by * side > 0.5, `it comes round by ${by}, away from the wall`); assert.ok(most(G.map((f, i) => i ? Math.abs(turned(G[i - 1].way, f.way)) / STEP : 0)) < 1.4); assert.ok(h.alive); await fine(s) }
  const m = await lawn(); m.g.inputs.devices.keys.movedAt = performance.now(); const M = await watch(m, 'back+run 3', { by: 'keys' }); assert.equal(turned(M[0].way, M.at(-1).way), 0); await fine(m)
})

test('a click of the right stick, X or two taps put it behind him at once, and a stick that is held goes on meaning the same way until it is let go', async () => {
  const s = await lawn(), { g } = s, h = g.state.hero, cam = g.player.camera, pad = await thumbs(s, 'pad'), course = () => Math.atan2(h.vel.x, h.vel.z), go = async (move, n, click = false) => { for (let i = 0; i < n; i++) { pad.press({ move }); if (click) navigator.getGamepads()[0].buttons[11] = { pressed: true, touched: true, value: 1 }; await s.tick(1); s.frame() } }
  assert.ok(g.inputs.help().some((r) => r.action === 'ahead') === false, 'a keyboard needs no such line'); await go([0, -1], 40); assert.ok(g.inputs.help().some((r) => r.action === 'ahead')); const was = course(); await go([0, -1], 2, true); await go([0, -1], 24); assert.ok(Math.abs(turned(cam.yaw, was)) < 0.1, `it looks ${turned(cam.yaw, was)} beside his way`); assert.ok(Math.abs(turned(was, course())) < 0.2 && h.vel.length() > 5, 'he runs on as he did, though the stick is still pulled back')
  await go([0, 0], 2); await go([0, 1], 20); assert.ok(Math.abs(turned(was, course())) < 0.2, 'let go and pushed on, it means what one sees'); await go([0, 0], 30); await go([0, -1], 20); assert.ok(Math.abs(turned(was, course())) > 2.8, 'and pulled back it means back'); await fine(s)
  const k = await lawn(), man = k.g.state.hero, d = k.g.inputs.devices; man.yaw = 2; await k.tick(2); assert.equal(d.key('KeyX', true, false, false), true); d.key('KeyX', false, false, false); for (let i = 0; i < 24; i++) { await k.tick(1); k.frame() } assert.ok(Math.abs(turned(k.g.player.camera.yaw, 2)) < 0.05); await fine(k)
  // Two quick taps of the thumb that looks; one alone does nothing.
  const f = await lawn(), T = (await thumbs(f, 'touch')).touch, him = f.g.state.hero, tap = async () => { for (const type of ['down', 'up']) { const e = new Event('pointer' + type, { bubbles: true, cancelable: true }); for (const [n, value] of Object.entries({ pointerId: 7, pointerType: 'touch', clientX: 900, clientY: 200 })) Object.defineProperty(e, n, { value }); (type === 'down' ? f.g.root : globalThis).dispatchEvent(e) } for (let i = 0; i < 9; i++) { await f.tick(1); f.frame() } }; void T
  him.yaw = 2; await tap(); assert.ok(Math.abs(f.g.player.camera.yaw) < 0.01); await tap(); await f.tick(20); for (let i = 0; i < 20; i++) f.frame(); assert.ok(Math.abs(turned(f.g.player.camera.yaw, 2)) < 0.05, `two taps: it looks to ${f.g.player.camera.yaw}`); await fine(f)
  // Where a game has something else for them they keep that.
  const o = await lawn('', { controls: ['hero', 'aim', 'fire'] }); assert.equal(o.g.inputs.devices.view.ahead(o.g.player, 'gamepad'), undefined); assert.equal(o.g.inputs.devices.view.ahead(o.g.player, 'touch'), 'tap'); await fine(o)
})

/** The stick of a controller itself, held so for so many steps; with what is written down after each. */
const stick = async (s) => { const pad = await thumbs(s, 'pad'); return async (move, n, { click, note } = {}) => { const l = []; for (let i = 0; i < n; i++) { pad.press({ move: typeof move === 'function' ? move(i) : move }); if (click && i < 6) navigator.getGamepads()[0].buttons[11] = { pressed: true, touched: true, value: 1 }; await s.tick(1); s.frame(); l.push(note?.()) } return l } }
test('a thumb that keeps still runs straight on while the view comes round by itself, and one that comes forward with it after the click never breaks his run', async () => {
  const s = await lawn(), h = s.g.state.hero, go = await stick(s); await go([0, -1], 240); assert.ok(Math.abs(h.pos.x) < 0.1 && h.pos.z < -19, `he ran to ${h.pos.x.toFixed(1)}, ${h.pos.z.toFixed(1)}`); assert.ok(Math.abs(s.g.player.camera.yaw) > 1.4, `it looks to ${s.g.player.camera.yaw}`)
  // Steered from there it is what one sees that counts: a stick to the right goes to the right of the picture.
  await go([0, 0], 30); await go([1, 0], 25); const right = turned(s.g.player.camera.yaw, Math.atan2(h.vel.x, h.vel.z)); assert.ok(Math.abs(right + Math.PI / 2) < 0.3, `${right}`); await fine(s)
  // Round the rim to the front, quickly and at leisure, to either side.
  for (const n of [8, 12, 18, 60]) for (const side of [-1, 1]) {
    const c = await lawn(), he = c.g.state.hero, to = await stick(c), note = () => ({ v: Math.hypot(he.vel.x, he.vel.z), way: Math.atan2(he.vel.x, he.vel.z), move: he.motion.name }); await to([0, -1], 45); await to([0, -1], 24, { click: true })
    const F = [...await to((i) => { const a = side * Math.PI * (1 - (i + 1) / n); return [Math.sin(a), Math.cos(a)] }, n, { note }), ...await to([0, 1], 30, { note })], slow = Math.min(...F.map((f) => f.v)), off = Math.abs(turned(Math.PI, F.at(-1).way)); assert.ok(F.every((f) => f.move === 'go') && slow > 4.4 && off < 0.3, `round in ${n} steps: ${slow.toFixed(1)} m/s, ${off.toFixed(2)} beside his way, ${[...new Set(F.map((f) => f.move))]}`); await fine(c)
  }
})

test('the click never swings it through a wall at his back: it comes along the wall and stays beside him, and has him in sight all the time', async () => {
  const bad = []; for (const [name, code] of [['a wall', wall(0, -0.65, 30, 0.4, 3.4)], ['a corner', wall(0, -0.65, 30, 0.4, 3.4) + wall(-0.75, 5, 0.4, 12, 3.4)]]) for (const from of [Math.PI, 2.6, -2.6, 1.6, -1.6]) {
    const s = await lawn(code), cam = s.g.player.camera; if (name === 'a corner' && from > 0 && from < 3) { await fine(s); continue /* there it would have to stand in the other wall */ } cam.yaw = from; cam.cut(); await s.tick(2); s.frame(); const go = await stick(s), h = s.g.state.hero, V = h.pos.constructor
    const F = await go([0, 0], 60, { click: true, note: () => { const e = cam.three.position, at = h.drawnAt, sees = [0.9, 1.5].some((y) => { const d = new V(at.x, at.y + y, at.z).sub(e), l = d.length(); return !s.g.physics.ray(e, d, { max: l, ignore: h }) }); return { sees, z: e.z, far: Math.hypot(e.x - at.x, e.z - at.z), way: cam.yaw } } })
    if (F.some((f) => !f.sees || f.z < -0.45) || F.at(-1).far < 1.9 || Math.abs(F.at(-1).way) > 2) bad.push(`${name}, from ${from}: ${told({ blind: F.filter((f) => !f.sees).length, z: Math.min(...F.map((f) => f.z)), end: F.at(-1) })}`); await fine(s)
  } assert.deepEqual(bad, [])
})

test('what hides him for a blink passes before the lens though it is larger than a board; what would hide him longer does not', async () => {
  // Towards the view past a target on its stand, close beside his way, and slantwise past a shed.
  for (const [code, view] of [['g.box({ pos: [0.62, 1.05, -5.5], size: [1.24, 2.1, 0.12] })', 0], ['g.box({ pos: [-1.6, 1.1, -5.5], size: [2.2, 2.2, 0.6] })', 0.45]]) for (const keys of ['back+sprint 1.8', 'back+run 1.8']) {
    const s = await lawn(code); s.g.player.camera.yaw = view; s.g.player.camera.cut(); s.frame(); const F = await watch(s, keys), r = operator(F), pitch = most(F.map((f) => f.pitch)); assert.ok(r.near > 3.5 && pitch < 0.8 && r.hidden < 0.12 && !r.inside, `${keys}, from ${view}: ${told({ ...r, pitch })}`); await fine(s)
  }
  // The long side of a house is no such thing: it is on his side of that all the time, but for a moment.
  const w = await lawn(wall(0, -7, 14, 0.4, 3.2)), W = await watch(w, 'left+run 0.5, back+run 0.75, left+run 1.6, stop 0.4'); assert.ok(operator(W).hidden < 0.05, told(operator(W))); await fine(w)
})

test('round the corner of a building it swings after him, wide and quickly; for a mouse, and for whoever has just looked about himself, it does not', async () => {
  // Close along the wall and close round its end, as one does.
  for (const [high, keys] of [[1.9, 'run 1.5, left+run 1.1, stop 0.4'], [3.2, 'run 1.5, left+run 1.1, stop 0.4'], [3.2, 'sprint 1.15, left+sprint 0.8, stop 0.5']]) {
    const block = wall(2.75, 3, 4, 4, high), s = await lawn(block), F = await watch(s, keys, { by: 'pad', ahead: 0.5 }), r = operator(F), pitch = most(F.map((f) => f.pitch)), by = turned(F[0].way, F.at(-1).way); assert.ok(r.near > 4 && pitch < 0.72 && r.hidden < 0.05 && !r.inside && r.ownMost < 24 && by > 0.7, `${keys}, ${high} m high: ${told({ ...r, pitch, by })}`); await fine(s)
  }
  const m = await lawn(wall(2.75, 3, 4, 4)); m.g.inputs.devices.keys.movedAt = performance.now(); const M = await watch(m, 'run 1.5, left+run 0.25', { by: 'keys', ahead: 0.5 }); assert.equal(turned(M[0].way, M.at(-1).way), 0); await fine(m)
})

/** Narrow and uneven places, what he does there, and how much of an operator's care that may cost. */
const roof = (y, w, z = 0, d = w) => `g.box({ pos: [0, ${y + 0.1}, ${z}], size: [${w}, 0.2, ${d}], mat: 'stone_wall' });`
const PLACES = {
  corner: { code: wall(0, 5, 12, 0.4) + wall(-3, 0, 0.4, 10), keys: 'run 0.9, left+run 0.2, back+run 0.25, stop 1.2, back+run 1.4, stop 0.6', turn: 0.3, own: 4, gone: 0 },
  alley: { code: wall(1.4, 0, 0.4, 30, 5) + wall(-1.4, 0, 0.4, 30, 5), keys: 'run 0.6, back+run 1.6, stop 0.6, left+run 0.3, stop 1', turn: 0.5, own: 4.5 /* it stands back from whoever runs towards it */, gone: 0 },
  'a wall behind it': { code: wall(0, -3.2, 14, 0.4), keys: 'stop 0.3, back+run 0.9, stop 1.4, ahead+run 0.6, stop 0.5', turn: 1.9, own: 25, gone: 0.03 },
  'the same under a roof': { code: wall(0, -3.2, 14, 0.4) + roof(2.75, 14), keys: 'stop 0.3, back+run 0.9, stop 1.4, ahead+run 0.6, stop 0.5', turn: 1.9, own: 25, gone: 0.1 },
  room: { code: wall(0, 2.5, 5.4, 0.4, 2.8) + wall(0, -2.5, 5.4, 0.4, 2.8) + wall(2.5, 0, 0.4, 5, 2.8) + wall(-2.5, 0, 0.4, 5, 2.8) + roof(2.8, 5.4), keys: 'stop 0.4, run 0.3, left+run 0.35, back+run 0.7, right+run 0.7, ahead+run 0.7, stop 1, back+run 0.6, stop 1', turn: 3 /* it swings round with him, instead of looking at him from straight above */, own: 25, gone: 0.02 },
  door: { code: wall(3.4, 6, 5.6, 0.3, 2.8) + wall(-3.4, 6, 5.6, 0.3, 2.8) + wall(0, 6, 1.2, 0.3, 0.7, 2.1) + wall(0, 13, 12.4, 0.3, 2.8) + wall(6.2, 9.5, 0.3, 7.3, 2.8) + wall(-6.2, 9.5, 0.3, 7.3, 2.8) + roof(2.8, 12.7, 9.5, 7.3), keys: 'run 1.55, left+run 0.8, stop 0.4, right+run 0.85, back+run 1.4, stop 0.6', turn: 1.5, own: 31, gone: 0.08 },
  tunnel: { code: wall(1, 4.5, 0.6, 5, 1.4) + wall(-1, 4.5, 0.6, 5, 1.4) + roof(1, 2.6, 4.5, 5), keys: 'run 0.3, hold crouch, wait 4, drop crouch, run 0.5, stop 0.5', turn: 0.3, own: 20, gone: 0 },
  tower: { code: wall(0, 0, 4, 8, 7), at: [0, 7, 0], keys: 'run 1.2, until land, run 0.8, stop 0.8', turn: 0.3, own: 25, gone: 0 },
}
test('in narrow places it stays with him: over the top out of a corner, round only where that does not help, never inside a wall and never off with a leap', async () => {
  const bad = []; for (const [name, { code, keys, at, turn, own, gone }] of Object.entries(PLACES)) {
    const s = await lawn(code, { at }), r = operator(await watch(s, keys)); await fine(s)
    if (r.inside || r.turn > turn || r.ownMost > own || r.gone > gone || r.hidden > 0.07 || r.off > 0.06) bad.push(`${name}: ${told(r)}`)
  } assert.deepEqual(bad, [])
})

test('no wall fills the picture while he goes in and out by doors that are capped with stone, and over an edge it goes along in one calm move', async () => {
  const { s } = await yard('door'), { g } = s, h = g.player.entity, rig = g.player.camera, V = h.pos.constructor, UP = new V(0, 1, 0), P = g.physics, past = () => [h, ...[...g.entities].filter((e) => e._soft)] /* roof and walls of the lane have thinned out by the time the eye comes through them */
  /** Share of the picture in which something solid stands before the lens, near enough to touch. */
  const walled = () => { const cam = rig.three; cam.updateMatrixWorld(); let n = 0; for (const x of [-0.8, 0, 0.8]) for (const y of [-0.8, 0, 0.8]) if (P.ray(cam.position, new V(x, y, 0.5).unproject(cam).sub(cam.position), { max: 0.6, ignore: past() })) n++; return n / 9 }
  const go = async (steps, way, push, hold = [], each) => { for (let i = 0; i < steps; i++) { g.player.input.set({ dir: { x: Math.sin(way) * push, z: Math.cos(way) * push }, hold, press: i ? [] : hold.filter((k) => k === 'interact') }); await s.tick(1); s.frame(); if (each?.() === false) return } }, begin = async (pos, yaw) => { g.state.yard.begin({ id: '', pos, yaw }); await go(20, 0, 0) }
  const at = (id) => g.state.yard.stations.find((x) => x.id === id), { pos: [x, , z], yaw } = g.state.yard.start('door'), out = at('burst')
  for (const [what, from, way, push, seconds, use] of [['at a sprint', [x, 0, z], yaw, 1, 1.9, ['sprint']], ['at a run', [x, 0, z], yaw, 1, 2.6, []], ['at a walk', [x, 0, z], yaw, 0.5, 4, []], ['out of the house', [out.at[0], 0, out.at[1] - 4.5], 0, 1, 1.8, []]]) {
    await begin(from, way); let n = 0, longest = 0, row = 0; const each = () => { row = walled() > 0.5 ? row + 1 : 0; n += +!!row; longest = Math.max(longest, row) }; if (what.startsWith('out')) { await go(33, way, push, [], each); await go(6, way, push, ['interact'], each) } await go(seconds * 60, way, push, use, each)
    assert.ok(longest < 3, `${what}: a wall fills ${n} pictures, ${longest} of them in a row`)
  }
  const { pos: edge, yaw: over } = g.state.yard.start('lower'); for (const [what, way] of [['straight', over], ['aslant', over + 0.5]]) {
    await begin(edge, over); await go(240, way, 0.7, ['crouch'], () => h.motion.name !== 'lower'); assert.equal(h.motion.name, 'lower', what); let near = Infinity, fast = 0, hid = 0, was; const each = () => { const { position: p } = rig.three, at = h.drawnAt.clone().addScaledVector(UP, 1), rel = p.clone().sub(at); near = Math.min(near, rel.length()); if (was) fast = Math.max(fast, rel.distanceTo(was) * 60); was = rel; if (P.ray(p, at.clone().addScaledVector(UP, 0.6).sub(p), { max: p.distanceTo(at) - 0.8, ignore: h })) hid++ }
    await go(28, way, 0.7, ['crouch'], each); await go(75, 0, 0, [], each); assert.equal(h.motion.name, 'hang', what); assert.ok(near > 2 && fast < 22 && hid < 30, `over the edge, ${what}: nearest ${near.toFixed(2)} m, at ${fast.toFixed(1)} m/s, hidden for ${hid} pictures`)
  } await fine(s)
})

test('on a quick screen a descending gate, shelf or open lid never throws the eye through the character', async () => {
  for (const id of ['gate', 'shelf', 'chest', 'bank']) {
    const { s } = await yard(id), { g } = s, h = g.player.entity, cam = g.player.camera.three
    let late = 0, done = false, prior, fastest = 0, near = Infinity
    g.state.yard.show(id).then(() => { done = true })
    for (let i = 0; !done && i < 144 * 10; i++) {
      late += 60 / 144
      while (late >= 1 - 1e-8) { await s.tick(1); late = Math.max(0, late - 1) }
      s.frame(1 / 144, late); cam.updateMatrixWorld()
      const at = h.drawnAt.clone(); at.y += 0.55 * h.height * h.cues.now.tall
      if (prior) fastest = Math.max(fastest, prior.distanceTo(cam.position) * 144)
      prior = cam.position.clone(); near = Math.min(near, prior.distanceTo(at)); at.project(cam)
      assert.ok(h.model.visible && Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && at.z < 1, `${id} lost him at frame ${i}`)
    }
    assert.ok(done && near > 1.1 && fastest < 35, `${id}, nearest ${near.toFixed(2)} m, fastest ${fastest.toFixed(1)} m/s`)
    await fine(s)
  }
})

/** The moves one after another, without a hop of less than a quarter of a second over the crest of a hill: whether he leaves the ground there hangs on a hand's breadth of his way, and so does whether he lands on the raft or scrambles over its edge. */
const movesOf = (F) => { const l = []; for (const { move } of F) l.at(-1)?.[0] === move ? l.at(-1)[1]++ : l.push([move, 1]); return l.filter(([m, n]) => m !== 'scramble' && (m !== 'fall' || n >= 15)).map(([m]) => m).filter((m, i, k) => m !== k[i - 1]).join(' ') }
/** The stations that the camera was made with. At all others, between walls and at what he uses, it may come closer and go quicker. */
const FIRST = new Set(['ring', 'trail', 'target', 'drops', 'beams', 'stairs', 'slopes', 'hill', 'lip', 'raft'])
test('an opening flight begins at its first place, looks where it is told, passes into the view behind him without a jump, and gives way to whoever presses anything', async () => {
  const s = await lawn(), { g } = s, cam = g.camera.three, far = (a, b) => a.distanceTo(b), home = cam.position.clone(), way = cam.quaternion.clone(), fly = (o) => { let there = false; g.camera.arrive([[30, 14, -30], [6, 9, -34], [-4, 4, -16]], { look: [0, 10, 60], seconds: 2, ...o }).then(() => { there = true }); return () => there }
  let there = fly(), was, top = 0, n = 0; for (; n < 200 && !there(); n++) { await s.tick(1); s.frame(); if (!n) { assert.ok(far(cam.position, home.clone().set(30, 14, -30)) < 1.5 && g.camera.inShot, `it begins at ${cam.position.toArray()}`); const d = cam.getWorldDirection(home.clone()); assert.ok(d.dot(home.clone().set(-30, -4, 90).normalize()) > 0.99, `and looks along ${d.toArray()}`) } else top = Math.max(top, far(cam.position, was)); was = cam.position.clone() }
  assert.ok(n > 115 && n < 126, `it takes ${n} pictures`); assert.ok(top < 1, `${top} m from one picture to the next`); assert.ok(far(cam.position, home) < 0.05 && cam.quaternion.angleTo(way) < 0.01 && !g.camera.inShot, `it ends ${far(cam.position, home)} m from the view of the game`)
  // Whoever presses something has his view back in no time, and still without a jump.
  there = fly({ seconds: 6 }); for (let i = 0; i < 40; i++) { await s.tick(1); s.frame(); was = cam.position.clone() } assert.ok(!there() && far(was, home) > 15); g.player.input.set({ press: ['crouch'] }); top = 0; for (let i = 0; i < 45; i++) { await s.tick(1); s.frame(); g.player.input.free(); top = Math.max(top, far(cam.position, was)); was = cam.position.clone() } assert.ok(there() && far(cam.position, home) < 0.6 && top < 2.6, `${far(cam.position, home)} m off, ${top} m at most in one picture`); await s.close()
})

test('a controller, two thumbs and keys do on the lawn what it shows, and the camera shows every station of the yard', async () => {
  const seen = {}; for (const by of ['', 'pad', 'touch', 'keys']) {
    const { s } = await yard('ring'), { g } = s, Y = g.state.yard; for (const { id, show, face = 0, ready } of Y.stations) {
      // Eight ways are too few to run round a post by the numbers, to come down a hill just where it is steep, or to go once round and find the same steps again.
      if (by === 'keys' && /^(target|hill|drops)$/.test(id) || by && !FIRST.has(id)) continue; Y.begin(Y.start(id)); await s.tick(24); for (let n = 0; ready && !ready(g) && n < 600; n++) await s.tick(1) /* what moves there has to be on its way, as "Show me" waits for it */; s.frame(); const F = await watch(s, show, { by, ahead: face }), moves = movesOf(F), r = operator(F), end = F.at(-1).at; if (!by) g.player.input.free(); await s.tick(20)
      if (!by) seen[id] = { moves, end }; else { assert.equal(moves, seen[id].moves, `${id} by ${by}`); assert.ok(by === 'keys' || Math.hypot(end[0] - seen[id].end[0], end[2] - seen[id].end[2]) < 0.8 /* alone each station ends at the same place; one after another it matters which foot was ahead at the end of the one before */, `${id} by ${by}: he ends at ${end} instead of ${seen[id].end}`); assert.equal(g.player.device, { pad: 'gamepad', touch: 'touch', keys: 'keyboard' }[by]) }
      assert.ok(FIRST.has(id) && by !== 'keys' ? !r.inside && !r.gone && r.hidden < 0.06 && r.off < 0.02 && r.far < 7.6 && r.near > 1.85 /* whoever leaps up a block goes towards the eye over it */ && (id === 'target' ? r.turn < 3.7 : r.turn < 1.5 && r.own < 11 && r.jerk < 120) : r.inside < 4 && r.gone < 0.035 && r.hidden < 0.11 && r.off < 0.02 && r.far < 7.6 && r.near > 1.1 && r.turn < (id === 'bank' ? 3 /* he swims back to a wall: it swings round to his side */ : 1.5) && r.own < 21 && r.jerk < 380, `${id} by ${by || 'the book'}: ${told(r)}`)
    } await fine(s)
  }
})

// ---- the buttons of a hero ----
/** Which button and key each action has, touch place in brackets where there is one. */
const layout = async (o, uses = { move: true, pointer: false }) => { const out = path.join(ROOT, '.cache', 'tests', `motion-camera-${process.pid}.mjs`); if (!fs.existsSync(out)) { fs.mkdirSync(path.dirname(out), { recursive: true }); buildSync({ entryPoints: [path.join(ROOT, 'engine/input/actions.ts')], bundle: true, format: 'esm', outfile: out, logLevel: 'error' }) } const { resolveActions } = await import(out); return Object.fromEntries(resolveActions(o, uses).map((a) => [a.name, `${a.pads.join('+') || '-'} ${a.keys.join('+')}${a.touch ? ` ${a.touch}` : ''}`])) }
const SET = { jump: 'a Space big', roll: 'b KeyQ+mouse2 big', crouch: 'lt KeyC small', interact: 'x KeyE small', sprint: 'rt ShiftLeft stick', walk: '- KeyZ' }
test("controls: ['hero'] is a whole pad, keys and mouse; aim, fire and attack keep their places, and a game may change or leave out any of it", async () => {
  assert.deepEqual(await layout({ hero: true }), SET); assert.deepEqual(await layout({ hero: false, jump: true }), { jump: 'a Space big' })
  assert.deepEqual(await layout({ hero: true, aim: true, fire: true }), { ...SET, roll: 'b KeyQ big', crouch: 'r3 KeyC small', sprint: 'l3 ShiftLeft stick', aim: 'lt mouse2+KeyK small', fire: 'rt mouse0+KeyJ big' })
  const fight = await layout({ hero: true, attack: true, heavy: true, block: true }); assert.deepEqual([fight.attack, fight.heavy, fight.block, fight.interact, fight.crouch, fight.jump, fight.roll], ['x mouse0+KeyJ big', 'y mouse2+KeyK small', 'lb KeyF+KeyL small', 'rb KeyE small', 'lt KeyC small', 'a Space big', 'b KeyQ big'])
  assert.deepEqual(await layout({ dash: { key: 'KeyV', pad: 'y' }, hero: true, roll: 'rb', crouch: false }), { dash: 'y KeyV small', jump: SET.jump, roll: 'rb KeyQ+mouse2 big', interact: SET.interact, sprint: SET.sprint, walk: SET.walk })
  await assert.rejects(layout({ hero: 'x' }), /controls\.hero is "x"[^]*hero: true, roll: 'rb'/)
  const s = await lawn(); assert.deepEqual(s.g.inputs.help().map((r) => r.label), ['Move', 'Look', 'Jump', 'Roll', 'Crouch', 'Use', 'Sprint', 'Walk', 'Pause']); (await thumbs(s, 'pad')).press({ press: ['jump'] }); await s.tick(3); assert.ok(!s.g.inputs.help().some((r) => r.label === 'Walk'), 'a stick walks as it is pushed'); await fine(s)
})

test('on glass a tap crouches until he does something else, a held thumb as long as it is held; the button for using is there with something to use', async () => {
  const s = await lawn(`g.use(g.box({ name: 'chest', pos: [0, 0.4, 7], size: [0.8, 0.8, 0.8] }), { label: 'Open', run() { g.state.opened = true } })`), { g } = s, h = g.state.hero, hand = await thumbs(s, 'touch'), T = hand.touch, there = (n) => T.there(T.buttons.find((b) => b.a.name === n)), press = async (o, steps) => { hand.press(o); for (let i = 0; i < steps; i++) { await s.tick(1); s.frame() } }, on = { x: 0, z: 1 }
  await press({}, 20); assert.deepEqual(['jump', 'roll', 'crouch', 'interact'].map(there), [true, true, true, false]); assert.equal(T.rects().length, 4)
  await press({ press: ['crouch'] }, 5); await press({}, 40); assert.ok(h.crouching, 'a tap keeps him down'); await press({ press: ['jump'] }, 5); await press({}, 90); assert.ok(h.grounded && !h.crouching, 'a leap ends it')
  await press({ press: ['crouch'] }, 5); await press({}, 30); assert.ok(h.crouching); await press({ press: ['crouch'] }, 5); await press({}, 30); assert.ok(!h.crouching, 'a second tap ends it')
  await press({ press: ['crouch'] }, 40); assert.ok(h.crouching); await press({}, 10); assert.ok(!h.crouching, 'held long, it lets go like any button')
  // Pushed over the rim he sprints; a tap there makes him slide, and after that he is up again.
  h.pos.set(0, 0, -40); h._snap(); await press({ dir: on, hold: ['sprint'] }, 60); assert.ok(h.vel.z > 7.8, `${h.vel.z} m/s`); await press({ dir: on, hold: ['sprint', 'crouch'] }, 6); assert.equal(h.motion.name, 'slide'); await press({ dir: on }, 100); assert.ok(h.motion.name === 'go' && !h.crouching, h.motion.name)
  h.pos.set(0, 0, 5.4); h.yaw = 0; h._snap(); await press({}, 30); assert.ok(there('interact')); await press({ press: ['interact'] }, 4); await press({}, 60); assert.ok(g.state.opened); await fine(s)
})

test('half a pull of the trigger is half a sprint, a stick that crouches lets go in the air; keys walk, and on tiptoe', async () => {
  const speed = async (hold, trigger) => { const s = await lawn(), pad = await thumbs(s, 'pad'), on = { dir: { x: 0, z: 1 }, hold }; for (let i = 0; i < 110; i++) { pad.press(on); if (trigger) navigator.getGamepads()[0].buttons[7] = { pressed: true, touched: true, value: trigger }; await s.tick(1); s.frame() } const v = s.g.state.hero.vel.z; await fine(s); return v }
  const [run, half, sprint] = [await speed([]), await speed([], 0.5), await speed(['sprint'])]; assert.ok(run > 5.3 && run < 5.7 && sprint > 8 && half > run + 0.8 && half < sprint - 0.8, `${run}, ${half}, ${sprint}`)
  const s = await lawn('', { controls: ['hero', 'aim', 'fire'], hero: 'skills: true' }), h = s.g.state.hero, pad = await thumbs(s, 'pad'), press = async (o, n) => { pad.press(o); for (let i = 0; i < n; i++) { await s.tick(1); s.frame() } }
  await press({ press: ['crouch'] }, 5); await press({}, 30); assert.ok(h.crouching, 'a click keeps him down'); await press({ press: ['jump'] }, 5); await press({}, 90); assert.ok(h.grounded && !h.crouching); await press({ press: ['crouch'] }, 40); await press({}, 10); assert.ok(!h.crouching); await fine(s)
  const k = await lawn(), man = k.g.state.hero, keys = await thumbs(k, 'keys'), go = async (push, n) => { const l = []; keys.press({ dir: { x: 0, z: push } }); for (let i = 0; i < n; i++) { await k.tick(1); k.frame(); l.push(man.vel.z) } return l }
  const toes = most(await go(0.5, 12)); await go(0, 20); const walk = (await go(0.5, 120)).at(-1), ran = (await go(1, 60)).at(-1), slows = Math.min(...(await go(0.5, 60))); assert.ok(toes < 0.9 && walk > 1.7 && walk < 2.3 && ran > 5.3 && slows > 1.6, `${toes}, ${walk}, ${ran}, ${slows}`); await fine(k)
})
