// For tests of limbs and springs: people of the library and their recorded moves as plain arrays, a walker who obeys the numbers of
// drive.ts on whatever ground a test makes up, and what an animator would see of him, in numbers. No page and no browser: seconds.
//   const f = await film('stop 0.3, run 1, left+walk 0.5, stop 0.6', { who: 'goblin', world: stairs(0.17, 0.3), fps: 144 }), { slip, under } = judge(f)
import fs from 'node:fs'
import path from 'node:path'
import { buildSync } from 'esbuild'
import { ROOT } from '../tools/build.mjs'
import { ASSETS, loadCatalog } from '../tools/catalog.mjs'

/** The 22 bones of a body in the order of the tables, and what each hangs on. */
export const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'], N = BONES.length
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20], I = Object.fromEntries(BONES.map((b, i) => [b, i]))
/** What toys call them. They have no second spine bone, no neck and no collarbones. */
const TOY = { pelvis: 'hips', spine_01: 'spine', spine_02: '', spine_03: 'chest', neck_01: '', clavicle_l: '', clavicle_r: '', hand_l: 'wrist_l', hand_r: 'wrist_r', thigh_l: 'upperleg_l', thigh_r: 'upperleg_r', calf_l: 'lowerleg_l', calf_r: 'lowerleg_r', ball_l: 'toes_l', ball_r: 'toes_r' }

// ---- turns on plain arrays ----
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const back = (q) => [-q[0], -q[1], -q[2], q[3]], unit = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l) }
const turned = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx] }

// ---- files ----
/** What is written in a .glb, and its numbers: enough for skeletons and clips, which are not packed. */
function glb(file) {
  const f = fs.readFileSync(path.join(ASSETS, file)), n = f.readUInt32LE(12), j = JSON.parse(f.subarray(20, 20 + n)), bin = f.subarray(28 + n)
  return { nodes: j.nodes, clips: j.animations ?? [], read(i) { const a = j.accessors[i], v = j.bufferViews[a.bufferView], size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), short = a.componentType === 5122, step = v.byteStride ?? size * (short ? 2 : 4); return Array.from({ length: a.count }, (_, k) => Array.from({ length: size }, (_, c) => short ? Math.max(-1, bin.readInt16LE(at + k * step + c * 2) / 32767) : bin.readFloatLE(at + k * step + c * 4))) } }
}
const bodies = new Map(), moves = new Map()
/** Somebody at rest: places of his 22 joints in the space of his model, how each joint lies off the one it hangs on, and where the palm is. */
export function body(name) {
  let b = bodies.get(name); if (b) return b; const cat = loadCatalog(), meta = cat.get('model:' + name), { nodes } = glb(meta.f), up = new Map(), toy = meta.rig !== 'universal'; nodes.forEach((x, i) => x.children?.forEach((c) => up.set(c, i)))
  const world = (i) => { const x = nodes[i], p = up.has(i) ? world(up.get(i)) : { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, t = turned(p.q, (x.translation ?? [0, 0, 0]).map((v) => v * p.s)); return { p: t.map((v, k) => v + p.p[k]), q: unit(mul(p.q, x.rotation ?? [0, 0, 0, 1])), s: p.s * (x.scale?.[1] ?? 1) } }
  const at = BONES.map((n) => toy ? TOY[n] ?? n : n).map((n) => n && nodes.findIndex((x) => x.name === n)), rest = []; BONES.forEach((_, i) => { rest[i] = at[i] === '' ? { ...rest[PARENT[i]] } : world(at[i]) })
  const off = new Float32Array(N * 3), P = new Float32Array(N * 3), G = new Float32Array(N * 4), fit = toy ? cat.rigs[meta.rig].fit : 1; rest.forEach((r, i) => { P.set(r.p, i * 3); G[i * 4 + 3] = 1; if (i) off.set(r.p.map((v, k) => v - rest[PARENT[i]].p[k]), i * 3) })
  const palm = ['left', 'right'].map((s) => { const so = meta.sockets[s], n = world(nodes.findIndex((x) => x.name === so.bone)), hand = rest[I[s === 'left' ? 'hand_l' : 'hand_r']]; return turned(n.q, so.pos.map((v) => v * n.s)).map((v, k) => v + n.p[k] - hand.p[k]) })
  const far = (i) => Math.hypot(...off.subarray(i * 3, i * 3 + 3)), arm = far(I.lowerarm_l) + far(I.hand_l), leg = far(I.calf_l) + far(I.foot_l), size = { handL: arm, handR: arm, footL: leg, footR: leg, hip: P[1], shoulder: P[I.upperarm_l * 3 + 1], wide: P[I.upperarm_l * 3] }
  bodies.set(name, b = { name, size, rig: meta.rig, fit, tall: meta.tall * fit, off, rest: { P, G }, palm, turns: rest.map((r) => r.q) }); return b
}
/** A recorded move at 60 pictures a second: how each bone is turned against its rest, seen from what it hangs on, and where the hips are. */
export function clip(rig, name) {
  const key = `${rig}/${name}`; let c = moves.get(key); if (c) return c; const meta = loadCatalog().get('clip:' + key), f = glb(meta.f), own = body(rig === 'toy' ? 'toy_knight' : 'ranger_f'), src = glb(loadCatalog().get(`model:${rig === 'toy' ? 'toy_knight' : 'ranger_f'}`).f).nodes, up = new Map(); src.forEach((x, i) => x.children?.forEach((k) => up.set(k, i)))
  const tracks = new Map(); let dur = 0; for (const ch of f.clips[0].channels) { const s = f.clips[0].samplers[ch.sampler], T = f.read(s.input).map((x) => x[0]), n = f.nodes[ch.target.node].name; dur = Math.max(dur, T.at(-1)); tracks.set(n + '.' + ch.target.path, { T, V: f.read(s.output) }) }
  const at = (n, kind, t, or) => { const k = tracks.get(n + '.' + kind); if (!k) return or; let i = 0; while (i < k.T.length - 2 && k.T[i + 1] <= t) i++; const b = Math.min(i + 1, k.T.length - 1), u = b === i ? 0 : Math.min(1, Math.max(0, (t - k.T[i]) / (k.T[b] - k.T[i]))), A = k.V[i], B = k.V[b], g = kind === 'rotation' && A.reduce((s, x, j) => s + x * B[j], 0) < 0 ? -1 : 1, v = A.map((x, j) => x + (B[j] * g - x) * u); return kind === 'rotation' ? unit(v) : v }
  const frames = Math.max(2, Math.round(dur * 60) + 1), q = new Float32Array(frames * N * 4), hip = new Float32Array(frames * 3), ids = BONES.map((n) => rig === 'toy' ? TOY[n] ?? n : n).map((n) => n && src.findIndex((x) => x.name === n))
  for (let k = 0; k < frames; k++) {
    const t = Math.min(dur, k / 60), seen = new Map(), pose = (i) => { if (seen.has(i)) return seen.get(i); const x = src[i], p = up.has(i) ? pose(up.get(i)) : { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, r = { p: turned(p.q, at(x.name, 'translation', t, x.translation ?? [0, 0, 0]).map((v) => v * p.s)).map((v, j) => v + p.p[j]), q: unit(mul(p.q, at(x.name, 'rotation', t, x.rotation ?? [0, 0, 0, 1]))), s: p.s * (x.scale?.[1] ?? 1) }; seen.set(i, r); return r }, D = []
    ids.forEach((id, i) => { D[i] = id === '' ? D[PARENT[i]] : mul(pose(id).q, back(own.turns[i])); let d = i ? mul(back(D[PARENT[i]]), D[i]) : D[i]; const o = (k * N + i) * 4; if (k && d.reduce((s, x, j) => s + x * q[o - N * 4 + j], 0) < 0) d = d.map((x) => -x); q.set(d, o); if (!i) hip.set(pose(id).p.map((v) => v / own.rest.P[1]), k * 3) })
  }
  moves.set(key, c = { name, dur, frames, loop: !!meta.loop, q, hip }); return c
}
/** Mixes a share of a clip into a pose { q hip }. The first one replaces what was there. */
export function mix(c, t, share, pose, first, size) {
  const x = (c.loop ? ((t / c.dur) % 1 + 1) % 1 : Math.min(1, Math.max(0, t / c.dur))) * (c.frames - 1), a = Math.min(c.frames - 1, x | 0), b = Math.min(c.frames - 1, a + 1), u = x - a, q = pose.q
  for (let i = 0; i < N; i++) { const o = i * 4, A = (a * N + i) * 4, B = (b * N + i) * 4; let s = 0; const v = [0, 1, 2, 3].map((j) => { const w = c.q[A + j] + (c.q[B + j] - c.q[A + j]) * u; s += w * q[o + j]; return w }), g = !first && s < 0 ? -1 : 1; let l = 0; for (let j = 0; j < 4; j++) { q[o + j] = first ? v[j] : q[o + j] + (v[j] * g - q[o + j]) * share; l += q[o + j] ** 2 } l = Math.sqrt(l); for (let j = 0; j < 4; j++) q[o + j] /= l }
  for (let j = 0; j < 3; j++) { const v = (c.hip[a * 3 + j] + (c.hip[b * 3 + j] - c.hip[a * 3 + j]) * u) * size; pose.hip[j] = first ? v : pose.hip[j] + (v - pose.hip[j]) * share }
}
/** Turns and places of all joints in the space of the model. */
export function stand(b, pose, G, P) {
  for (let i = 0; i < N; i++) { const o = i * 4, k = PARENT[i], q = pose.q.subarray(o, o + 4); if (k < 0) { G.set(q); P.set(pose.hip); continue } const g = G.subarray(k * 4, k * 4 + 4); G.set(mul(g, q), o); const v = turned(g, b.off.subarray(i * 3, i * 3 + 3)); for (let j = 0; j < 3; j++) P[i * 3 + j] = P[k * 3 + j] + v[j] }
}
export { mul, back, turned, unit }

// ---- the engine's own files, without a page ----
let engine
/** limbs.ts and springs.ts as they are, and what they need, for Node. */
export async function motion() {
  if (engine) return engine; const file = path.join(ROOT, '.cache', 'tests', `limbs-${process.pid}.mjs`); fs.mkdirSync(path.dirname(file), { recursive: true })
  buildSync({ stdin: { contents: `export * as THREE from 'three'; export { Limbs, B, gripDrawn, wayDrawn, palmsOf } from './limbs'; export { Springs } from './springs'; export { Cues, copy, show } from './cue'; export { stepsAt, DRIVE } from './drive'; export { GAITS } from './gaits'`, resolveDir: path.join(ROOT, 'engine/char/motion'), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'error' })
  try { return engine = await import(file) } finally { fs.rmSync(file) }
}

// ---- ground ----
/** Something that holds a foot and may move: what limbs know of an entity. go(t) gives its place and heading. */
export async function thing(go = () => ({}), { data = {} } = {}) {
  const { THREE } = await motion(), h = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3(1, 1, 1), yaw: 0, data, _ob: new THREE.Object3D(), was: { pos: new THREE.Vector3(), yaw: 0 }, moves: go }, UP = new THREE.Vector3(0, 1, 0)
  h.step = (t) => { h.was.pos.copy(h.pos); h.was.yaw = h.yaw; const { x = 0, y = 0, z = 0, yaw = 0 } = go(t); h.pos.set(x, y, z); h.yaw = yaw; h.quat.setFromAxisAngle(UP, yaw) }
  h.draw = (alpha) => { h._ob.position.lerpVectors(h.was.pos, h.pos, alpha); h._ob.quaternion.setFromAxisAngle(UP, h.was.yaw + (h.yaw - h.was.yaw) * alpha) }
  h.step(0); h.step(0); h.draw(1); return h
}
const FLAT = [0, 1, 0]
/** Ground as heights and normals: at(x, z) in the space of its host. */
export const level = () => ({ at: () => [0, FLAT] })
/** Up and down hill along z, as steep as that: 1 goes up as far as it goes on. */
export const slope = (grade, aside = 0) => { const l = Math.hypot(1, grade, aside); return { at: (x, z) => [grade * z + aside * x, [-aside / l, 1 / l, -grade / l]] } }
/** Stairs along z from z = 1 on, so many of them, down if the rise is below 0. */
export const stairs = (rise, deep, n = 20) => ({ at: (_x, z) => [rise * Math.max(0, Math.min(n, Math.floor((z - 1) / deep) + 1)), FLAT] })
export const on = (host, ground = level()) => ({ ...ground, host })

// ---- somebody who walks ----
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (k) => k * k * (3 - 2 * k), dt = 1 / 60
const PUSH = { stop: 0, creep: 0.15, stroll: 0.35, walk: 0.5, jog: 0.7, run: 1, sprint: 1 }, WAY = { ahead: 0, left: Math.PI / 2, right: -Math.PI / 2, back: Math.PI }
/** 'stop 0.3, run 1, left+walk 0.5, jump': what to do for so many seconds. turn 45 sets the way in degrees. */
const parse = (text) => text.split(',').map((part) => { const o = {}, [, words, n] = /^\s*(.*?)(?:\s+(-?[\d.]+))?\s*$/.exec(part); o.seconds = n === undefined ? 1 / 60 : +n; for (const w of words.split('+').map((x) => x.trim())) if (w in PUSH) { o.push = PUSH[w]; o.sprint = w === 'sprint' } else if (w in WAY) o.way = WAY[w]; else if (w === 'turn') { o.way = n * Math.PI / 180; o.seconds = 0 } else if (w === 'jump') o.jump = true; else throw new Error(`limbs-kit: "${part}"`); return o })
/** Rules in small: the numbers of drive.ts, a jump, a round for the feet, riding along. Writes a cue on every step. */
class Walker {
  constructor(M, b, world, start = {}, path) {
    this.path = path;
    const V = M.THREE.Vector3; this.M = M; this.b = b; this.world = world; this.ob = new M.THREE.Object3D(); this.g = { clock: { tick: 0 } }; this.height = b.tall; this.alive = true; this._put = 0; this.anim = { actions: [] }; this.pos = new V(start.x ?? 0, 0, start.z ?? 0); this.vel = new V(); this.yaw = start.yaw ?? 0; this.was = { pos: new V(), yaw: 0, lift: 0 }
    this.v = 0; this.vy = 0; this.air = false; this.lift = 0; this.phase = 0.38; this.steps = 0; this.cues = new M.Cues(); this.push = 0; this.way = 0; this.leg = 1.78 * (this.legs = Math.hypot(...b.off.subarray(45, 48)) + Math.hypot(...b.off.subarray(48, 51))) * b.fit / 0.876; this.going = false; this.holds = {}; this.ground(); this.was.pos.copy(this.pos); this.was.yaw = this.yaw; this.tell(); this.tell()
  }
  /** The ground at a place of the world as the rules have it: height, normal, and what it belongs to. */
  under(x, z) { const h = this.world.host; if (!h) { const [y, n] = this.world.at(x, z); return { y, n } } const dx = x - h.pos.x, dz = z - h.pos.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw), [y, n] = this.world.at(dx * c - dz * s, dx * s + dz * c); return { y: y + h.pos.y, n: [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c], host: h } }
  ground() { const g = this.under(this.pos.x, this.pos.z); this.floor = g; if (!this.air) { const dy = g.y - this.pos.y; if (Math.abs(dy) > 0.06 && this.g.clock.tick) this.lift -= dy; this.pos.y = g.y } this.lift *= Math.exp(-14 * dt) }
  step(o) {
    if (this.path) { const { x = 0, y = 0, z = 0, yaw = 0 } = this.path.go((this.g.clock.tick + 1) * dt); this.g.clock.tick++; this.was.pos.copy(this.pos); this.was.yaw = this.yaw; this.vel.set(x, y, z).sub(this.pos).divideScalar(dt); this.pos.set(x, y, z); this.yaw = yaw; this.tell(); return }
    const { DRIVE, stepsAt } = this.M, RUN = 5.5, SPRINT = 8.25, h = this.world.host; this.g.clock.tick++; this.was.pos.copy(this.pos); this.was.yaw = this.yaw; this.was.lift = this.lift; if (o.push !== undefined) { this.push = o.push; this.sprint = o.sprint } if (o.way !== undefined) this.way = o.way
    if (h) { h.step(this.g.clock.tick * dt); const x = this.pos.x - h.was.pos.x, z = this.pos.z - h.was.pos.z, a = h.yaw - h.was.yaw, c = Math.cos(a), s = Math.sin(a), belt = h.data.belt; if (!this.air) { this.pos.set(h.pos.x + x * c + z * s + (belt?.x ?? 0) * dt, this.pos.y + h.pos.y - h.was.pos.y, h.pos.z - x * s + z * c + (belt?.z ?? 0) * dt); this.yaw += a; this.way += a } }
    const want = this.push ? Math.max(0.08, this.push ** (Math.log(RUN / 2) / Math.log(2))) * (this.sprint ? SPRINT : RUN) : 0, was = this.going; let left = this.push ? wrap(this.way - this.yaw) : 0; const first = left
    if (this.skid) { this.v -= 26 * dt; if (this.v <= 0) { this.v = 0; this.skid = false; this.yaw = this.way } } else if (!this.air) {
      if (this.push && Math.abs(left) > 2.09 && this.v > 0.55 * RUN) this.skid = true
      const rate = (this.v < RUN ? lerp(22, 8, smooth(clamp(this.v / RUN))) : lerp(8, 5.5, clamp((this.v - RUN) / (SPRINT - RUN)))) * dt, d = clamp(left, -rate, rate); this.yaw += d; left -= d
      if (want) { const goal = want * (1 - 0.3 * clamp(Math.abs(left) / 1.2)) * (this.v < 1 ? Math.max(0, Math.cos(left)) : 1); if (this.v < Math.min(goal, 0.3 * RUN)) this.v = Math.min(goal, 0.3 * RUN); this.v = this.v < goal ? Math.min(goal, this.v + DRIVE.gather * (1.15 - 0.75 * Math.min(1, this.v / goal)) * dt) : Math.max(goal, this.v - 16 * dt) } else this.v = Math.max(0, this.v - DRIVE.stop * dt)
    }
    this.vel.set(Math.sin(this.yaw) * this.v, 0, Math.cos(this.yaw) * this.v); if (o.jump && !this.air) { this.air = true; this.vy = Math.sqrt(2 * 23 * 1.5); this.cues.jolt('jump', 0.3, 0, this.vy) }
    if (this.air) { this.vy -= (this.vy < 0 ? 29 : 23) * dt; this.pos.y += this.vy * dt; this.vel.y = this.vy } this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt
    if (this.air && this.vy < 0 && this.pos.y <= this.under(this.pos.x, this.pos.z).y) { this.air = false; const met = -this.vy; this.cues.jolt('land', Math.max(0, (met * met / 58 - 0.17) / 3.4), this.vel.x, met, this.vel.z); this.vy = this.vel.y = 0; this.pos.y = this.under(this.pos.x, this.pos.z).y; if (this.going) this.phase = this.phase < 0.5 ? 0.5 : 0 } this.ground()
    // The first foot is the one on the side he turns to, else the one behind.
    this.going = !this.air && (this.v > 0.12 || want > 0); if (this.going && !was) this.phase = (Math.abs(first) > 0.52 ? first > 0 : this.phase > 0.5) ? 0.88 : 0.38
    if (this.going) { const half = this.phase * 2 | 0; this.phase += stepsAt(this.v, this.leg) / 2 * dt; if ((this.phase * 2 | 0) !== half) this.steps++; this.phase %= 1 } this.asked = want; this.tell()
  }
  tell() {
    const q = this.cues.next(this, false), f = this.floor, move = { of: 'go', say: '', like: this.air ? 'jump' : 'walk', look: this.look ?? {} }
    q.on = this.path ? 'hold' : this.air ? 'air' : 'ground'; q.going = this.going; q.phase = this.phase; q.steps = this.steps; q.asked = this.asked ?? 0; this.M.copy(q.floor.out, { x: f.n[0], y: f.n[1], z: f.n[2] }); q.floor.host = f.host; this.M.show(q.body, this.air ? 'jump' : 'go', move, 0, Infinity, 0); for (const k in q.holds) q.holds[k] = this.holds[k] ?? null
  }
}
/** The share of the round at which each foot comes down in a clip, and what speed keeps it still: the ball within 3.5 cm of its lowest and going back. */
const steps = new Map()
function marks(c, b) {
  const key = `${b.name}/${c.name}`; if (steps.has(key)) return steps.get(key); const G = new Float32Array(N * 4), P = new Float32Array(N * 3), pose = { q: new Float32Array(N * 4), hip: [0, 0, 0] }, F = c.frames - 1, r = []
  for (const s of 'lr') { const y = [], z = []; for (let f = 0; f < F; f++) { mix(c, f / 60, 1, pose, true, b.rest.P[1]); stand(b, pose, G, P); y.push(P[I['ball_' + s] * 3 + 1]); z.push(P[I['ball_' + s] * 3 + 2]) } const lo = Math.min(...y), up = lo + 0.04 * b.rest.P[1], is = y.map((h, i) => h < up && z[(i + 1) % F] < z[(i + F - 1) % F]); let best = [0, 0]; for (let a = 0; a < F; a++) if (is[a] && !is[(a + F - 1) % F]) { let k = 0; while (k < F && is[(a + k) % F]) k++; if (k > best[1]) best = [a, k] } const [a, k] = best; r.push([a / F, (z[a] - z[(a + k - 1) % F]) / Math.max(1, k - 1) * 60]) }
  if (c.name === 'sprint') { r[0] = [0.115, 8.7]; r[1] = [0.615, 8.7] } const m = { on: r[0][0], half: ((r[1][0] - r[0][0]) % 1 + 1) % 1, round: (r[0][1] + r[1][1]) / 2 * c.dur }; steps.set(key, m); return m
}
/** Rows of a toy's gaits: speed, clip, share of the round that a foot is down. */
const TOYS = [{ at: 0.9, legs: 'walk' }, { at: 4.5, legs: 'run' }]
const log = (q) => { let [x, y, z, w] = q; if (w < 0) { x = -x; y = -y; z = -z; w = -w } const s = Math.hypot(x, y, z), k = s < 1e-6 ? 2 : 2 * Math.atan2(s, w) / s; return [x * k, y * k, z * k] }, exp = (v) => { const l = Math.hypot(...v), k = l < 1e-6 ? 0.5 : Math.sin(l / 2) / l; return [v[0] * k, v[1] * k, v[2] * k, Math.cos(l / 2)] }
const make = () => ({ q: new Float32Array(N * 4), hip: [0, 0, 0] })
/** Poses in small: gaits by footfall, somebody who stands, a jump, and one join over every leap of the source. What limbs and springs are laid over. */
class Figure {
  constructor(M, b, { idle = 'idle_calm' } = {}) {
    this.M = M; this.b = b; this.toy = b.rig === 'toy'; this.rows = this.toy ? TOYS : M.GAITS; this.idle = this.toy ? 'idle' : idle; this.pose = { ...make(), n: N, G: new Float32Array(N * 4), P: new Float32Array(N * 3), at: new Float32Array(16), size: b.size }; this.spare = make(); this.x = Array.from({ length: N + 1 }, () => [0, 0, 0]); this.u = Array.from({ length: N + 1 }, () => [0, 0, 0]); this.shown = null; this.before = null; this.kind = ''; this.size = b.rest.P[1]
  }
  clip(n) { return clip(this.b.rig, n) }
  gait(o, v, phase, leg) {
    const s = v / Math.sqrt(leg), R = this.rows; let i = 1; while (i < R.length - 1 && s > R[i].at) i++; let a = R[i - 1], b = R[i], k = clamp((s - a.at) / (b.at - a.at)); if (b.change) { k = s > b.change[this.runs ? 1 : 0] ? 1 : 0; this.runs = k === 1; if (k === 1) a = b } else this.runs = s > 2.5; let sum = 0, own = 0, first = true
    const add = (names, share, part) => { for (const n of [names].flat()) { const w = share / [names].flat().length; if (w < 0.004) continue; const c = this.clip(n), m = marks(c, this.b), u = phase < 0.5 ? phase * 2 * m.half : m.half + (phase - 0.5) * 2 * (1 - m.half); if (part) mix(c, (u + m.on) % 1 * c.dur, 1, this.spare, true, this.size); else { sum += w; mix(c, (u + m.on) % 1 * c.dur, first ? 1 : w / sum, o, first, this.size); first = false; own += w * m.round } if (part) for (let j = I.clavicle_l; j < I.thigh_l; j++) for (let e = 0; e < 4; e++) o.q[j * 4 + e] = this.spare.q[j * 4 + e] } }
    add(a.legs, 1 - k); add(b.legs, k); const arms = (k > 0.5 ? b : a).arms; if (arms) add(arms, 1, true); return own / sum
  }
  source(o, kind, w, alpha, phase) { if (w.path) { const c = this.clip(w.path.clip); mix(c, (w.path.at ?? ((t) => t))((w.g.clock.tick - 1 + alpha) * dt), 1, o, true, this.size); return 0 } const c = w.cues.now, b = w.cues.before, v = lerp(Math.hypot(b.vel.x, b.vel.z), Math.hypot(c.vel.x, c.vel.z), alpha), t = (w.g.clock.tick - 1 + alpha) * dt; if (kind === 'go') return this.gait(o, Math.max(v, 0.3), phase, w.leg / 1.78); if (kind === 'air') { const u = clamp((8.3 - lerp(b.vel.y, c.vel.y, alpha)) / 8.3); mix(this.clip('jump'), u * 0.6, 1, o, true, this.size); o.hip[1] = this.size } else mix(this.clip(this.idle), t, 1, o, true, this.size); return 0 }
  /** The pose at a moment between two steps: what a frame gives to springs and limbs. */
  frame(w, alpha, sec) {
    const { pose, b } = this, c = w.cues.now, rate = this.M.stepsAt(w.v, w.leg) / 2, phase = (c.phase - (1 - alpha) * rate * dt + 1) % 1, kind = w.path ? 'hold' : c.on === 'air' ? 'air' : c.going ? 'go' : 'idle', own = this.source(pose, kind, w, alpha, phase), what = kind === 'go' && !this.toy ? 'go' + (w.v / Math.sqrt(w.leg / 1.78) > 2.05) : kind, leap = this.kind && what !== this.kind
    if (leap && this.before) { const o = this.spare2 ??= make(), A = this.shown, Z = this.before; this.source(o, kind, w, alpha - sec / dt, (phase - rate * sec + 1) % 1); for (let i = 0; i < N; i++) { const g = (q) => [...q.subarray(i * 4, i * 4 + 4)], x = log(mul(g(A.q), back(g(o.q)))), va = log(mul(g(A.q), back(g(Z.q)))), vb = log(mul(g(pose.q), back(g(o.q)))); this.x[i] = x; this.u[i] = va.map((e, j) => clamp((e - vb[j]) / sec, -14, 14)) } this.x[N] = A.hip.map((e, j) => e - o.hip[j]); this.u[N] = A.hip.map((e, j) => clamp((e - Z.hip[j] - pose.hip[j] + o.hip[j]) / sec, -4, 4)) } this.kind = what
    const y = 1.678 / 0.05, e = Math.exp(-y * sec); for (let i = 0; i <= N; i++) for (let j = 0; j < 3; j++) { const k = this.u[i][j] + this.x[i][j] * y; this.x[i][j] = e * (this.x[i][j] + k * sec); this.u[i][j] = e * (this.u[i][j] - k * y * sec) } for (let i = 0; i < N; i++) pose.q.set(mul(exp(this.x[i]), [...pose.q.subarray(i * 4, i * 4 + 4)]), i * 4); for (let j = 0; j < 3; j++) pose.hip[j] += this.x[N][j]
    this.before = this.shown; this.shown = { q: Float32Array.from(pose.q), hip: [...pose.hip] }; stand(b, pose, pose.G, pose.P)
    // Steps as long as he is fast: only the feet are moved, along the way he goes.
    if (own) { const to = clamp(w.v / rate / (own * b.fit), 0.1, 1.4), x = this.long = this.long === undefined ? to : this.long + (to - this.long) * (1 - Math.exp(-20 * sec)); for (const s of 'lr') { const f = I['foot_' + s] * 3 + 2, d = pose.P[f + 3] * (x - 1); pose.P[f] += d; pose.P[f + 3] += d } } else this.long = undefined
    const yaw = w.was.yaw + (w.yaw - w.was.yaw) * alpha, at = w.ob; at.position.lerpVectors(w.was.pos, w.pos, alpha); at.position.y += lerp(w.was.lift, w.lift, alpha); at.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, yaw); at.scale.setScalar(b.fit); at.updateMatrix(); pose.at.set(at.matrix.elements); return pose
  }
}
/** How deep a place is in the ground: the shortest way out, up or along. */
const within = (world, x, y, z) => { const up = world.at(x, z)[0] - y; if (up <= 0) return 0; for (const d of [0.005, 0.01, 0.015, 0.02, 0.03, 0.05, 0.08]) if (d < up && (world.at(x, z + d)[0] <= y || world.at(x, z - d)[0] <= y)) return d; return up }
/**
 * Plays a script and gives back every picture: { t, v, at, yaw, on, held, P (joints in the world), src (as the pose had them), feet: [place on the
 * ground's own space x z, height over it] }. hands(t, walker) may set holds; each(frame, stage) looks at whatever else a test wants. path: { clip, go(t), at(t) }
 * takes him along a way with nothing under his feet, in the pose of a clip at some second of it.
 */
export async function film(text, { who = 'adventurer_f', world = level(), fps = 60, springs = false, limbs = true, start, look, hands, things = [], habit, each, idle, care = 0, path } = {}) {
  const M = await motion(), b = body(who), w = new Walker(M, b, world, start, path), F = new Figure(M, b, { idle }), out = [], measures = { off: b.off, hip: { x: b.rest.P[0], y: b.rest.P[1], z: b.rest.P[2] } }; let rays = 0; w.look = look
  const below = (at, up, down, g) => { rays++; const h = world.host, r = h ? (() => { const v = new M.THREE.Vector3(at.x, at.y, at.z).sub(h._ob.position).applyQuaternion(h._ob.quaternion.clone().invert()), [y, n] = world.at(v.x, v.z); return { x: v.x, y, z: v.z, n, over: y + h._ob.position.y } })() : (() => { const [y, n] = world.at(at.x, at.z); return { x: at.x, y, z: at.z, n, over: y } })(); if (r.over < at.y - down) return false; /* Like a ray that begins inside a box. */ if (r.over > at.y + up) r.y -= r.over - at.y - up; g.host = h; g.at.x = r.x; g.at.y = r.y; g.at.z = r.z; g.out.x = r.n[0]; g.out.y = r.n[1]; g.out.z = r.n[2]; return true }
  const L = new M.Limbs(measures, below, b.palm.map(([x, y, z]) => ({ x, y, z }))), S = springs ? Object.assign(new M.Springs(), { lives: false /* he stands still: what a test compares must not depend on which leg he rests on */ }) : null, stage = { M, body: b, walker: w, limbs: L, springs: S, figure: F, world }
  const shoot = (alpha, sec, t) => {
    world.host?.draw(alpha); for (const h of things) h.draw(alpha); const p = F.frame(w, alpha, sec), e = p.at, place = (i) => { const [x, y, z] = p.P.subarray(i * 3, i * 3 + 3); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] }, src = BONES.map((_, i) => place(i)), now = w.cues.now
    habit?.(stage, sec, t); S?.apply(p, now, sec, care); if (limbs) L.solve(p, now, sec, care, alpha); const P = BONES.map((_, i) => place(i)), h = world.host
    const belt = h?.data.belt, over = (v, sole = 0) => { const q = h ? new M.THREE.Vector3(...v).sub(h._ob.position).applyQuaternion(h._ob.quaternion.clone().invert()) : { x: v[0], y: v[1], z: v[2] }; return [q.x - (belt?.x ?? 0) * t, q.z - (belt?.z ?? 0) * t, q.y - world.at(q.x, q.z)[0], within(world, q.x, q.y - sole, q.z)] }, heels = [I.foot_l, I.foot_r].map((i) => { const g = turned([...p.G.subarray(i * 4, i * 4 + 4)], [0, -b.rest.P[i * 3 + 1], -0.36 * Math.hypot(b.off[i * 3 + 3], b.off[i * 3 + 5])]).map((v, j) => v + p.P[i * 3 + j]); return over([e[0] * g[0] + e[4] * g[1] + e[8] * g[2] + e[12], e[1] * g[0] + e[5] * g[1] + e[9] * g[2] + e[13], e[2] * g[0] + e[6] * g[1] + e[10] * g[2] + e[14]]) })
    const tip = (i, v) => { const [x, y, z] = turned([...p.G.subarray(i * 4, i * 4 + 4)], v).map((q, j) => q + p.P[i * 3 + j]); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] }, long = b.rest.P[1] * 0.18
    const f = { fingers: [[I.hand_l, 1], [I.hand_r, -1]].map(([i, q]) => [tip(i, [q * long, 0, 0]), tip(i, [q * long * 0.5, -long * 0.3, 0])]), t, v: w.v, phase: now.phase, on: now.on === 'ground', going: now.going, at: [e[12], e[13], e[14]], yaw: w.yaw, held: { ...Object.fromEntries(Object.entries(L.all).map(([k, l]) => [k, l.held])) }, P, src, feet: [I.ball_l, I.ball_r].map((i) => over(P[i], b.rest.P[I.ball_l * 3 + 1] * b.fit)), heels, seen: { ...L.seen }, G: Float32Array.from(p.G) }; each?.(f, stage); out.push(f)
  }
  let acc = 0, t = 0; shoot(1, 1 / fps, 0); for (const part of parse(text)) { let left = Math.round(part.seconds * 60), first = true; if (!left) { w.way = part.way ?? w.way; continue } while (left > 0) { acc += 1 / fps; while (acc >= dt - 1e-9 && left > 0) { hands?.(t, w, stage); for (const h of things) h.step(t + dt); w.step(first ? part : { ...part, jump: false }); first = false; acc -= dt; t += dt; left-- } acc = Math.max(0, acc); shoot(acc / dt, 1 / fps, t + acc) } }
  return { frames: out, fps, body: b, rays, stage }
}
/** A hand as it is drawn, inside each(): the place of the world that lies in its palm, and in degrees how far its wrist is bent, how far it is twisted against its forearm, and how far its elbow is stretched. */
export function hand({ figure, limbs }, right) {
  const { G, P, at: e } = figure.pose, i = right ? I.hand_r : I.hand_l, h = limbs.hands[+!!right], turn = [...G.subarray(i * 4, i * 4 + 4)], p = turned(turn, h.felt.toArray()).map((v, j) => v + P[i * 3 + j]), way = (a, b) => { const v = [0, 1, 2].map((j) => P[b * 3 + j] - P[a * 3 + j]), l = Math.hypot(...v); return v.map((x) => x / l) }, angle = (a, b) => Math.acos(clamp(a.reduce((s, x, j) => s + x * b[j], 0), -1, 1)) * 57.3, l = way(i - 1, i), r = mul(turn, back([...G.subarray(i * 4 - 4, i * 4)])), twist = Math.abs(wrap(2 * Math.atan2(r[0] * l[0] + r[1] * l[1] + r[2] * l[2], r[3]))) * 57.3
  return { at: [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]], wrist: angle(turned(turn, [right ? -1 : 1, 0, 0]), l), twist, elbow: angle(way(i - 1, i - 2), way(i - 1, i)) }
}
/** What an animator would see, in metres, seconds, radians: see seen() in motion-kit.mjs. A foot is down while its ball is within 1.5 cm of how it stands. off: how far its ball goes from its place while the limbs say that they hold it and it is on the ground, not in the air over a heel that is down. */
export function judge({ frames, fps, body: b }) {
  const k = b.fit, sole = b.rest.P[I.ball_l * 3 + 1] * k, slips = [], jumps = [], knees = [], accel = []; let under = 0, off = 0
  for (const s of [0, 1]) { let from = null, slid = 0, when = 0, held = null; for (const f of [...frames, null]) { const p = f?.feet[s], is = f?.on && p[2] < sole + 0.015 * k; if (f?.on) under = Math.max(under, p[3], f.heels[s][3]); if (is) { from ??= p; when ||= f.t; const d = Math.hypot(p[0] - from[0], p[1] - from[1]); if (d > slid) { slid = d } } else if (from) { slips.push({ slid, at: when, foot: 'LR'[s] }); from = null; slid = 0; when = 0 } if (f?.held[s ? 'footR' : 'footL'] && p[2] < sole + 0.005 * k) { held ??= p; off = Math.max(off, Math.hypot(p[0] - held[0], p[1] - held[1])) } else held = null } }
  for (let i = 2; i < frames.length; i++) { const A = frames[i].P, B0 = frames[i - 1].P, C = frames[i - 2].P; for (let j = 0; j < N; j++) { accel.push([Math.hypot(...[0, 1, 2].map((q) => A[j][q] - 2 * B0[j][q] + C[j][q])) * fps * fps, j, frames[i].t]); } for (const j of [I.foot_l, I.foot_r, I.hand_l, I.hand_r]) jumps.push(Math.hypot(...[0, 1, 2].map((q) => (A[j][q] - A[0][q]) - (B0[j][q] - B0[0][q]))) * fps) }
  for (const f of frames) for (const h of [I.thigh_l, I.thigh_r]) { const v = (a, c) => f.P[a].map((x, q) => x - f.P[c][q]), a = v(h, h + 1), c = v(h + 2, h + 1); knees.push(Math.acos(clamp(a.reduce((s, x, q) => s + x * c[q], 0) / Math.hypot(...a) / Math.hypot(...c), -1, 1)) * 57.3) }
  const share = (l, x) => { const s = [...l].sort((a, c) => a - c); return s[Math.min(s.length - 1, Math.floor(s.length * x))] ?? 0 }, hips = frames.filter((f) => f.on).map((f) => f.P[0][1] - f.at[1]); accel.sort((a, c) => c[0] - a[0])
  return { slips, off, slip: share(slips.map((x) => x.slid), 0.95), worst: Math.max(0, ...slips.map((x) => x.slid)), under, leap: share(jumps, 0.95), fastest: Math.max(...jumps), knee: Math.max(...knees), bob: Math.max(...hips) - Math.min(...hips), jolt: accel.slice(0, 5).map(([a, j, t]) => `${a | 0} ${BONES[j]} ${t.toFixed(2)}`), p99: accel[Math.floor(accel.length * 0.01)][0] | 0 }
}
