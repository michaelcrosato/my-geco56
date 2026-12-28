// The clips of people. What comes out of the packed files is what was recorded; a table says what the bones do, and its twin the same in the
// mirror; a foot stands still while its marks say that it stands; every person has the whole set without a game naming a clip, and still gets
// the others that a game names; and a name finds what a game or a model has in its place, or what comes closest.
import test from './part.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { buildSync } from 'esbuild'
import { chooseAssets, packClips, ROOT } from '../tools/build.mjs'
import { loadCatalog } from '../tools/catalog.mjs'
import { along, back, mul, readBones, readClip } from '../pipeline/characters/pack.mjs'
import { play } from './harness.mjs'

const cat = loadCatalog(), FILES = path.join(ROOT, 'assets'), BODY = { universal: 'adventurer_f', toy: 'toy_knight', toy_large: 'toy_golem' }, KB = 1024
const turned = (q, v) => mul(mul(q, [...v, 0]), back(q)).slice(0, 3), plus = (a, b) => a.map((x, i) => x + b[i]), away = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
/** Degrees between two turns. */
const apart = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)) / Math.hypot(...a) / Math.hypot(...b))) * 180 / Math.PI
const base = (rig) => cat.rigs[rig].base, clipsOf = (rig) => cat.names('clip').filter((n) => n.startsWith(rig + '/')), about = (name) => cat.get('clip:' + name)
/** Clips as the build packs them for a game. */
const packed = (names) => { let all; packClips(new Map(names.map((n) => ['clip:' + n, about(n)])), (_, b) => { all = b }); return all }
const skeletons = Object.fromEntries(Object.entries(BODY).map(([id, m]) => [id, readBones(path.join(FILES, cat.get('model:' + m).f))]))
/** A clip as it was recorded, with what root turns given to the hips: most models have no root. Two idles look aside only by their root, and are packed looking ahead. */
function wanted(name) {
  const [id] = name.split('/'), { frames, curves } = readClip(path.join(FILES, about(name).f)), hips = cat.rigs[id].bones.hips, root = /\/idle_(calm|look)$/.test(name) ? undefined : curves.find((c) => c.bone === 'root' && c.path === 'rotation'), rest = skeletons[id].bones.find(([n]) => n === 'root')?.slice(2), way = (f) => mul(back(rest), along(root, f))
  return { frames, curves: curves.filter((c) => c.bone !== 'root'), at: (c, f) => { const x = along(c, f); return !root || c.bone !== hips ? x : c.path === 'rotation' ? mul(way(f), x) : turned(way(f), x) } }
}

let parts
/** The reader as the engine has it, without a page. */
const pure = () => parts ??= (async () => {
  const out = path.join(ROOT, '.cache', 'tests', `motion-clips-${process.pid}.mjs`); fs.mkdirSync(path.dirname(out), { recursive: true })
  buildSync({ stdin: { contents: `export * from './motion/clips'; export { Rig } from './anim'; export * as THREE from 'three'`, resolveDir: path.join(ROOT, 'engine/char'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  const m = await import(out); fs.rmSync(out); for (const id in BODY) m.library.open(packed(clipsOf(id))); return m
})()
const bodies = {}
/** A body of a family: its bones at rest in the axes of the model, and the rig that the engine makes of them. */
async function body(id) {
  if (bodies[id]) return bodies[id]; const { Rig, THREE } = await pure(), { bones, places } = skeletons[id], R = [], P = []
  const root = new THREE.Object3D(), list = bones.map(([n, up, ...q], i) => { R.push(up < 0 ? q : mul(R[up], q)); P.push(up < 0 ? places[i] : plus(P[up], turned(R[up], places[i]))); const b = new THREE.Bone(); b.name = n; b.position.fromArray(places[i]); b.quaternion.fromArray(q); return b })
  bones.forEach(([, up], i) => (list[up] ?? root).add(list[i])); root.updateMatrixWorld(true); const of = (role) => bones.findIndex(([n]) => n === cat.rigs[id].bones[role])
  const own = ['hips', 'spine', 'middle', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((s) => ['shoulder', 'arm', 'forearm', 'hand'].map((k) => k + s)), ...['L', 'R'].flatMap((s) => ['thigh', 'calf', 'foot', 'toe'].map((k) => k + s))].map(of)
  return bodies[id] = { bones, places, R, P, own, rig: new Rig(id, root, cat.rigs[id]) }
}
/** Where every bone of a body is at a picture of a recording. */
function posed(B, { curves, at }, f) {
  const G = [], P = []; B.bones.forEach(([n, up, ...rest], i) => { const r = curves.find((c) => c.bone === n && c.path === 'rotation'), p = curves.find((c) => c.bone === n && c.path === 'translation'), q = r ? at(r, f) : rest, d = p ? at(p, f) : B.places[i]; G.push(up < 0 ? q : mul(G[up], q)); P.push(up < 0 ? d : plus(P[up], turned(G[up], d))) })
  return { G, P }
}
/** Turns away from rest of the 22 bones in the space of the model, out of a table at a picture. */
const shown = ({ q }, f, ON, TURN) => { const D = []; for (let s = 0; s < 22; s++) { const o = (f * 22 + s) * 4, d = [0, 1, 2, 3].map((j) => q[o + j] * TURN); D.push(ON[s] < 0 ? d : mul(D[ON[s]], d)) } return D }

test('what comes out of the packed files is what was recorded, to a tenth of a degree', async () => {
  const { library } = await pure(); for (const id in BODY) {
    const late = `clips/${id}.pack is older than the catalogue: node pipeline/characters/pack.mjs ${id}`; for (const name of clipsOf(id)) {
      const clip = library.get(name), { frames, curves, at } = wanted(name), go = new Map(clip.tracks.map((t) => [t.name, t.createInterpolant()])); assert.equal(clip.duration, Math.fround((frames - 1) / 30), `${name}: ${late}`)
      for (const c of curves) { const turns = c.path === 'rotation', got = go.get(`${c.bone}.${turns ? 'quaternion' : 'position'}`); assert.ok(got, `${name}: ${c.bone} does not go`); for (const f of c.t) { const x = [...got.evaluate(f / 30)], off = turns ? apart(x, at(c, f)) : away(x, at(c, f)); assert.ok(off < (turns ? 0.1 : 2e-4), `${name}: ${c.bone} is off by ${off.toFixed(4)} at picture ${f}. ${late}`) } }
    }
  }
})

test('a table says how every bone is turned away from its rest, its twin the same in the mirror, and they never jump', async () => {
  const { tablesOf, ON, TURN, PLACE, BONES, FINGERS } = await pure(), twin = (n) => n.replace(/_([lr])$/, (_, s) => (s === 'l' ? '_r' : '_l'))
  for (const [id, names] of [['universal', 'walk run sprint crawl climb backflip roll sit_ground sleep ledge_up wave idle_calm stilt_walk'], ['toy', 'run spin strafe_left sleep'], ['toy_large', 'die']]) for (const name of names.split(' ')) {
    const B = await body(id), T = tablesOf(B.rig), t = T.get(name), m = T.get(name, true), what = `${id}/${name}`, clip = wanted(what), { frames, curves, at } = clip; assert.equal(t.name, what); assert.equal(t.frames, frames, what); assert.equal(T.get(what), t, 'one table for both names of a clip'); assert.equal(T.get(name, true), m, 'made once')
    for (let f = 0; f < frames; f++) {
      const { G, P } = posed(B, clip, f)
      const D = shown(t, f, ON, TURN), M = shown(m, f, ON, TURN); B.own.forEach((i, s) => {
        const w = i < 0 ? undefined : mul(G[i], back(B.R[i])), other = BONES.indexOf(twin(BONES[s])); if (!w) return
        assert.ok(apart(D[s], w) < 0.25, `${what}: ${BONES[s]} is off by ${apart(D[s], w).toFixed(2)}° at picture ${f}`); assert.ok(apart(M[other], [w[0], -w[1], -w[2], w[3]]) < 0.25, `${what} in the mirror: ${BONES[other]} at picture ${f}`)
      })
      const h = [0, 1, 2].map((j) => t.hip[f * 3 + j] * PLACE); assert.ok(away(h, P[B.own[0]]) < 2e-4, `${what}: hips at picture ${f}`); assert.deepEqual([...m.hip.subarray(f * 3, f * 3 + 3)], [-t.hip[f * 3], t.hip[f * 3 + 1], t.hip[f * 3 + 2]].map((x) => x || 0))
      if (f) for (let s = 0; s < 22; s++) { const o = (f * 22 + s) * 4; let dot = 0; for (let j = 0; j < 4; j++) dot += t.q[o + j] * t.q[o + j - 88]; assert.ok(dot > 0, `${what}: ${BONES[s]} jumps to the other sign at picture ${f}`) }
    }
    if (!t.fingers) { assert.equal(id === 'universal', false, 'people have fingers'); continue }
    const K = t.fingers.length / 120, k = K >> 1, f = k * (frames - 1) / (K - 1), bend = (tab, s) => [0, 1, 2, 3].map((j) => tab.fingers[(k * 30 + s) * 4 + j] * TURN)
    FINGERS.forEach((n, s) => { const c = curves.find((x) => x.bone === n && x.path === 'rotation'), i = B.bones.findIndex(([b]) => b === n), up = B.bones[i][1], e = c ? mul(back(B.bones[i].slice(2)), at(c, f)) : [0, 0, 0, 1], w = mul(mul(B.R[i], e), back(B.R[i])); assert.ok(up >= 0 && apart(bend(t, s), w) < 0.25, `${what}: ${n}`); assert.ok(apart(bend(m, FINGERS.indexOf(twin(n))), [w[0], -w[1], -w[2], w[3]]) < 0.25, `${what} in the mirror: ${n}`) })
  }
})

test('while the marks say that a foot stands it stays where it is, if he goes as fast as the clip asks', async () => {
  const { tablesOf } = await pure(), still = {}
  for (const id in BODY) for (const name of clipsOf(id).filter((n) => about(n).feet)) {
    const B = await body(id), t = tablesOf(B.rig).get(name), clip = wanted(name), size = cat.rigs[id].hips / 0.9167, [downL, upL, downR, upR] = t.feet, film = Array.from({ length: t.frames }, (_, f) => { const { P } = posed(B, clip, f); return [P[B.own[17]], P[B.own[21]]] })
    assert.deepEqual([t.feet, t.speed], [about(name).feet, about(name).asks], name); for (const x of t.feet) assert.ok(x >= 0 && x < 1, name); assert.deepEqual(tablesOf(B.rig).get(name, true).feet, [downR, upR, downL, upL], `${name} in the mirror`)
    const at = (u, j) => { const x = u % 1 * (t.frames - 1), f = Math.min(t.frames - 2, Math.floor(x)); return film[f][j].map((a, k) => a + (film[f + 1][j][k] - a) * (x - f)) }
    for (const [j, down, up] of [[0, downL, upL], [1, downR, upR]]) {
      const stands = (up - down + 1) % 1, on = Array.from({ length: 13 }, (_, i) => at(down + stands * i / 12, j)), a = on[0], b = on[12], way = [a[0] - b[0], a[2] - b[2]], l = Math.hypot(...way), low = Math.min(...film.map((p) => p[j][1])), high = Math.max(...film.map((p) => p[j][1]))
      const slid = on.map((p, i) => ((a[0] - p[0]) * way[0] + (a[2] - p[2]) * way[1]) / l - t.speed * stands * t.dur * i / 12), up1 = (Math.max(...on.map((p) => p[1])) - low) / size
      assert.ok(up1 < 0.075, `${name}: a foot that stands is ${(up1 * 100).toFixed(1)} cm up`); assert.ok(high > low + (/push$/.test(name) ? 0.005 : 0.02) * size, `${name}: it never lifts its foot`); still[name] = Math.max(still[name] ?? 0, (Math.max(...slid) - Math.min(...slid)) / size)
    }
  }
  const bad = (max, names) => names.filter((n) => still[n] > max).map((n) => `${n} ${(still[n] * 100).toFixed(1)} cm`), sure = 'walk walk_formal walk_relaxed walk_happy walk_hurt walk_cautious walk_phone walk_balance run sprint strafe_left strafe_right stalk fours_walk carry rifle_walk pistol_walk'; assert.deepEqual(bad(0.06, sure.split(' ').map((n) => 'universal/' + n)), []); assert.deepEqual(bad(0.26, Object.keys(still)), [], 'those that limp or drag a foot')
  const none = base('universal').map((n) => cat.rigs.universal.moves[n] ?? n).filter((n) => { const m = about('universal/' + n); return m.loop && m.speed && !m.feet }); assert.deepEqual(none.sort(), ['climb', 'climb_pipe', 'climb_wall', 'crawl', 'slide_loop', 'swim', 'swim_crawl'], 'clips that go without a foot that stands. New ones: node pipeline/characters/marks.mjs'); for (const n of none) if (/^c/.test(n)) assert.ok(about('universal/' + n).asks > 0.2, `${n} says nothing of its speed`)
})

test('a person brings the whole set though no game names a clip, others when they are named, and the set stays small', async () => {
  const chosen = (...words) => [...chooseAssets(new Set(words), cat).chosen.keys()].filter((k) => k.startsWith('clip:')).map((k) => k.slice(5)), set = chosen('adventurer_f')
  assert.deepEqual(base('universal').filter((n) => !set.includes('universal/' + (cat.rigs.universal.moves[n] ?? n))), []); for (const n of ['dance', 'rush', 'golf']) { assert.ok(!set.includes('universal/' + n), n); assert.ok(chosen('adventurer_f', n).includes('universal/' + n), n) }
  const whole = Math.ceil(zlib.gzipSync(packed(set), { level: 9 }).length / 3) * 4 / KB; assert.ok(whole < 210, `${whole.toFixed(0)} KB in the file of a game`)
  const toys = chosen('toy_knight'); assert.ok(toys.length < 25 && !toys.includes('toy/roll'), 'toys bring what they brought'); assert.ok(chosen('toy_knight', 'roll').includes('toy/roll'))
  const out = path.join(ROOT, '.cache', 'tests', `motion-sets-${process.pid}.mjs`); buildSync({ stdin: { contents: `export { SETS } from './sets'`, resolveDir: path.join(ROOT, 'engine/char/motion'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' }); const { SETS } = await import(out); fs.rmSync(out)
  const made = new Set([...fs.readFileSync(path.join(ROOT, 'engine/char/poses.ts'), 'utf8').matchAll(/^ {2}(\w+): \{ dur/gm)].map((m) => m[1])) // poses by formula weigh nothing
  const missing = Object.values(SETS).flatMap((s) => Object.entries(s)).filter(([n, m]) => typeof m.look?.clip === 'string' && !base('universal').includes(m.look.clip) && !made.has(m.look.clip) && !chosen('adventurer_f', n).includes('universal/' + m.look.clip) /* a game that has work of this name says so, and brings its clip */).map(([n, m]) => `${n}: ${m.look.clip}`); assert.deepEqual(missing, [], 'a move shows a clip that no game brings: add it to BASE in pipeline/characters/moves-universal.mjs')
})

test('a name finds what a game has in its place, then what the model does instead, then what comes closest', async () => {
  const { Repertoire } = await pure(), who = async (id, modelName, moves) => new Repertoire({ rig: (await body(id)).rig, modelName, opts: { moves }, _clip: () => null, g: { assets: { meta: (k, n) => cat.get(k + ':' + n) } } })
  const h = await who('universal', 'adventurer_f', { attack: 'punch', walk: 'run', run: 'walk', wave: 'nothing_like_it' }), name = (r, n, m) => r.get(n, m)?.name
  assert.equal(name(h, 'attack'), 'universal/punch'); assert.equal(name(h, 'walk'), 'universal/run', 'two may change places'); assert.equal(name(h, 'run'), 'universal/walk'); assert.equal(h.get('wave'), null, 'a wrong name of a game shows nothing'); assert.equal(h.get('juggle_knives'), null); assert.equal(h.get('sprint', true).feet[0], h.get('sprint').feet[2])
  h.c.opts.moves = { attack: 'kick' }; assert.equal(name(h, 'attack'), 'universal/kick', 'changed while playing'); assert.equal(name(h, 'walk'), 'universal/walk')
  const gaunt = await who('universal', 'real_gaunt'); assert.equal(name(gaunt, 'walk'), 'universal/stalk'); assert.equal(name(gaunt, 'hit'), 'universal/hit_head'); assert.equal(name(gaunt, 'back'), 'universal/back')
  const toy = await who('toy', 'toy_knight'); assert.equal(name(toy, 'hit_head'), 'toy/hit'); assert.equal(name(toy, 'fours_walk'), 'toy/crawl'); for (const id in BODY) { const r = await who(id, BODY[id]); assert.deepEqual(base('universal').filter((n) => !r.get(n)), [], `${id}: moves of the set that show nothing`) }
})

/** In the page: by how many degrees, and how many metres at the hips, a body with nothing but a clip on its bones, as the animator puts it there, is off what the table of that clip says, which is made for a body of the family's own size. */
const OFF = `import { ON, PLACE, Repertoire, TURN } from 'geco/char/motion/clips'
import { Animator } from 'geco/char/anim'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
const off = (e: any, name: string, seconds: number) => {
  const body = clone(e.model), A: any = new Animator(e.rig, body), info = e.rig.info.bones, t = new Repertoire(e).get(name)!, f = Math.round(seconds * 30), away = new THREE.Quaternion(), own = ['hips', 'spine', 'middle', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((s) => ['shoulder', 'arm', 'forearm', 'hand'].map((k) => k + s)), ...['L', 'R'].flatMap((s) => ['thigh', 'calf', 'foot', 'toe'].map((k) => k + s))].map((k) => A.bones[e.rig.index.get(info[k])])
  const turns = () => { A.extra.clear(); A.hipDrop = 0; A.pose(); body.updateMatrixWorld(true); body.getWorldQuaternion(away).invert(); return own.map((b) => b?.getWorldQuaternion(new THREE.Quaternion()).premultiply(away)) }, at = () => body.worldToLocal(own[0].getWorldPosition(new THREE.Vector3()))
  const rest = turns(), size = at().y / e.rig.info.hips; A.base = [{ clip: { ...e._clip(name), speed: 0, loop: false }, w: 1 }]; A.idleT = f / 30; const now = turns(), D: THREE.Quaternion[] = []; let worst = 0
  for (let s = 0; s < 22; s++) { const o = (f * 22 + s) * 4, d = new THREE.Quaternion(t.q[o] * TURN, t.q[o + 1] * TURN, t.q[o + 2] * TURN, t.q[o + 3] * TURN).normalize(); D.push(ON[s] < 0 ? d : D[ON[s]].clone().multiply(d)); if (now[s]) worst = Math.max(worst, D[s].angleTo(now[s]!.multiply(rest[s]!.invert())) * 180 / Math.PI) }
  const place = at().distanceTo(new THREE.Vector3().fromArray(t.hip, f * 3).multiplyScalar(PLACE * size)); return [worst, place]
}`

test('in a game: who names no clip can show the whole set, who names one gets it too, and animals keep their own', async () => {
  const s = await play(`g.plane({ size: 40 }); g.state.h = g.character('adventurer_f', { pos: [0, 0], control: true }); g.state.t = g.character('toy_knight', { pos: [2, 0] }); g.state.v = g.character('villager_f_1', { pos: [4, 0] }); g.state.a = g.character('low_horse', { pos: [-3, 0] }); g.state.off = off
    g.state.of = (e: any) => { const r = new Repertoire(e); return (n: string, m = false) => { const t = r.get(n, m); return t && { name: t.name, frames: t.frames, speed: t.speed, feet: t.feet, hit: t.hit, q: t.q.length, fingers: t.fingers?.length } } }; g.state.dance = () => g.state.h.play('dance')`, { before: OFF })
  const got = await s.eval((g, set) => {
    const { h, t, v, a, of, off } = g.state, H = of(h), T = of(t), A = of(a), c = g.assets.clip('universal/backflip')
    return { cannot: set.filter((n) => !h.can(n)), none: set.filter((n) => !H(n)), toy: ['walk_hurt', 'fours_walk', 'hit_head', 'ledge_hang', 'roll'].map((n) => T(n)?.name ?? null), run: H('run'), sprint: H('sprint', true), dance: h.can('dance'), clap: h.can('golf'), clip: c && { name: c.name, dur: c.duration, tracks: c.tracks.length }, horse: a.can('walk') && a.can('run'), own: A('walk'), made: H('pound')?.name, wrong: g.assets.clip('universal/no_such') ?? null,
      off: [['run', 0.4], ['crawl', 0.8], ['backflip', 0.4], ['idle_calm', 1], ['sleep', 0.5]].flatMap(([n, at]) => [h, v].map((e) => [n, ...off(e, n, at)])).concat([['run', 0.2], ['strafe_left', 0.3], ['die', 0.5]].map(([n, at]) => ['toy ' + n, ...off(t, n, at)])) }
  }, base('universal'))
  assert.deepEqual([got.cannot, got.none], [[], []]); assert.deepEqual(got.toy, ['toy/walk', 'toy/walk', 'toy/hit', 'made:ledge_hang', null], 'a toy of which nothing is said has the simplest moves, and what comes closest among them'); assert.equal(got.run.name, 'universal/run'); assert.equal(got.run.q, got.run.frames * 88); assert.ok(Math.abs(got.run.speed - 5.95) < 0.1 && got.run.fingers > 0); assert.deepEqual(got.sprint.feet, [0.6, 0.75, 0.05, 0.204]); assert.equal(got.dance, true, 'a clip that the game names'); assert.equal(got.clap, false)
  assert.equal(got.clip.name, 'universal/backflip'); assert.ok(got.clip.dur > 0.5 && got.clip.tracks > 20); assert.equal(got.horse, true); assert.ok(got.own.name === 'walk' && got.own.frames > 10 && got.own.q === got.own.frames * 88, 'a model with clips of its own has tables of them'); assert.match(got.made, /pound/); assert.equal(got.wrong, null)
  for (const [n, turn, place] of got.off) assert.ok(turn < 0.4 && place < 0.15, `${n}: a table is off the drawn body by ${turn.toFixed(2)}° and ${(place * 100).toFixed(1)} cm`); assert.ok(got.off[0][2] < 0.003, `hips are off by ${got.off[0][2]} m`)
  await s.run(0.5); await s.eval((g) => { void g.state.dance() }); await s.run(0.5); assert.deepEqual(await s.errors(true), []); await s.close()
})
