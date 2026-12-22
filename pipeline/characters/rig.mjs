// Skeletons and moves as plain numbers: reading, sampling, measuring, retargeting and writing them.
import { Document, Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { Matrix4, Quaternion, Vector3 } from 'three'
import fs from 'node:fs'
import path from 'node:path'

await MeshoptDecoder.ready; await MeshoptEncoder.ready
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }).setLogger(new Logger(Logger.Verbosity.ERROR))
/** Some exporters forget that the parts of a GLB start at multiples of four. */
function align(b) { const jl = b.readUInt32LE(12); if (jl % 4 === 0) return new Uint8Array(b); const json = Buffer.concat([b.subarray(20, 20 + jl), Buffer.alloc(4 - jl % 4, 0x20)]), at = 20 + jl, bl = b.readUInt32LE(at), bin = Buffer.concat([b.subarray(at + 8, at + 8 + bl), Buffer.alloc((4 - bl % 4) % 4)]), h = Buffer.alloc(20), h2 = Buffer.alloc(8); b.copy(h, 0, 0, 8); h.writeUInt32LE(28 + json.length + bin.length, 8); h.writeUInt32LE(json.length, 12); h.writeUInt32LE(0x4e4f534a, 16); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4); return new Uint8Array(Buffer.concat([h, json, h2, bin])) }
const docs = new Map()
export const readDoc = async (f) => { if (!docs.has(f)) docs.set(f, /\.vrm$/.test(f) ? io.readBinary(align(fs.readFileSync(f))) : io.read(f)); return docs.get(f) }
export const forgetDocs = () => docs.clear()

/** A skeleton at rest: bones in parent-first order with local and world rest transforms. */
export class Rig {
  constructor(name, bones) { // bones: [{ name, parent, p: Vector3, q: Quaternion }] local
    this.name = name; this.bones = bones; this.index = new Map(bones.map((b, i) => [b.name, i]))
    for (const b of bones) { b.pi = b.parent ? this.index.get(b.parent) : -1; const par = bones[b.pi]; b.wq = par ? par.wq.clone().multiply(b.q) : b.q.clone(); b.wp = par ? b.p.clone().applyQuaternion(par.wq).add(par.wp) : b.p.clone() }
  }
  has(n) { return this.index.has(n) }
  bone(n) { const i = this.index.get(n); if (i === undefined) throw new Error(`${this.name} has no bone "${n}"`); return this.bones[i] }
  /** World rotations and positions for one frame of a take. */
  pose(take, f, out = {}) {
    const n = this.bones.length, wq = out.wq ??= Array.from({ length: n }, () => new Quaternion()), wp = out.wp ??= Array.from({ length: n }, () => new Vector3()), q = new Quaternion(), p = new Vector3()
    for (let i = 0; i < n; i++) {
      const b = this.bones[i], j = take?.col.get(b.name), t = take?.tcol.get(b.name)
      j === undefined ? q.copy(b.q) : q.fromArray(take.rot[j], f * 4); t === undefined ? p.copy(b.p) : p.fromArray(take.pos[t], f * 3)
      if (b.pi < 0) { wq[i].copy(q); wp[i].copy(p) } else { wq[i].multiplyQuaternions(wq[b.pi], q); wp[i].copy(p).applyQuaternion(wq[b.pi]).add(wp[b.pi]) }
    }
    return out
  }
}
/** Reads the skeleton of a file. drop removes bones by pattern; rename changes names. Scale on armature nodes is folded into positions. */
export async function readRig(file, name, { drop, rename = (n) => n, root, all = false } = {}) {
  const doc = await readDoc(file), joints = new Set(all ? doc.getRoot().listNodes() : doc.getRoot().listSkins().flatMap((s) => s.listJoints())), bones = [], m = new Matrix4()
  const walk = (node, parent, pw) => {
    const w = new Matrix4().fromArray(node.getWorldMatrix()), nm = rename(node.getName())
    let next = parent, npw = pw
    if ((joints.has(node) || root === node.getName()) && !(drop && drop.test(nm))) {
      const s = new Vector3(), q = new Quaternion(), p = new Vector3(); w.decompose(p, q, s)
      const rw = new Matrix4().compose(p, q, new Vector3(1, 1, 1)), local = m.copy(pw).invert().multiply(rw).clone(), lp = new Vector3(), lq = new Quaternion(); local.decompose(lp, lq, s)
      bones.push({ name: nm, parent, p: lp, q: lq, node }); next = nm; npw = rw
    }
    for (const c of node.listChildren()) walk(c, next, npw)
  }
  for (const s of doc.getRoot().listScenes()) for (const n of s.listChildren()) walk(n, null, new Matrix4())
  return new Rig(name, bones)
}

/** One move sampled at a steady rate: rot[j] holds quaternions of bone j, pos[k] positions of the few bones that travel. */
export class Take {
  constructor(name, fps, n, o = {}) { this.name = name; this.fps = fps; this.n = n; this.rot = []; this.pos = []; this.col = new Map(); this.tcol = new Map(); Object.assign(this, o) }
  get dur() { return (this.n - 1) / this.fps }
  addRot(bone, data) { this.col.set(bone, this.rot.length); this.rot.push(data) }
  addPos(bone, data) { this.tcol.set(bone, this.pos.length); this.pos.push(data) }
  clone(name = this.name) { const t = new Take(name, this.fps, this.n, { loop: this.loop }); for (const [b, i] of this.col) t.addRot(b, this.rot[i].slice()); for (const [b, i] of this.tcol) t.addPos(b, this.pos[i].slice()); return t }
  /** Frames a..b (whole or fractional), resampled. */
  cut(a, b, name = this.name) {
    const n = Math.max(2, Math.round(b - a) + 1), t = new Take(name, this.fps, n, { loop: this.loop }), q = new Quaternion(), r = new Quaternion()
    for (const [bone, i] of this.col) { const d = new Float32Array(n * 4); for (let f = 0; f < n; f++) { const x = Math.min(this.n - 1, a + (b - a) * f / (n - 1)), j = Math.min(this.n - 2, Math.floor(x)); q.fromArray(this.rot[i], j * 4).slerp(r.fromArray(this.rot[i], j * 4 + 4), x - j).toArray(d, f * 4) } t.addRot(bone, d) }
    for (const [bone, i] of this.tcol) { const d = new Float32Array(n * 3); for (let f = 0; f < n; f++) { const x = Math.min(this.n - 1, a + (b - a) * f / (n - 1)), j = Math.min(this.n - 2, Math.floor(x)), k = x - j; for (let c = 0; c < 3; c++) d[f * 3 + c] = this.pos[i][j * 3 + c] * (1 - k) + this.pos[i][j * 3 + 3 + c] * k } t.addPos(bone, d) }
    return t
  }
  /** Plays faster (k > 1) or slower, at the same frame rate. */
  speed(k) { const n = Math.max(2, Math.round((this.n - 1) / k) + 1), t = this.cut(0, this.n - 1); return resample(this, n) }
}
export function resample(take, n) {
  const t = new Take(take.name, take.fps, n, { loop: take.loop }), q = new Quaternion(), r = new Quaternion(), m = take.n
  const at = (f) => { const x = f / (n - 1) * (m - 1), j = Math.min(m - 2, Math.floor(x)); return [j, x - j] }
  for (const [b, i] of take.col) { const d = new Float32Array(n * 4); for (let f = 0; f < n; f++) { const [j, k] = at(f); q.fromArray(take.rot[i], j * 4).slerp(r.fromArray(take.rot[i], j * 4 + 4), k).toArray(d, f * 4) } t.addRot(b, d) }
  for (const [b, i] of take.tcol) { const d = new Float32Array(n * 3); for (let f = 0; f < n; f++) { const [j, k] = at(f); for (let c = 0; c < 3; c++) d[f * 3 + c] = take.pos[i][j * 3 + c] * (1 - k) + take.pos[i][j * 3 + 3 + c] * k } t.addPos(b, d) }
  return t
}
/** Plays b after a. The first frame of b replaces the last of a. */
export function join(a, b, name = a.name) {
  const t = new Take(name, a.fps, a.n + b.n - 1, { loop: false })
  for (const [bone, i] of a.col) { const j = b.col.get(bone), d = new Float32Array(t.n * 4); d.set(a.rot[i]); d.set(b.rot[j], (a.n - 1) * 4); t.addRot(bone, d) }
  for (const [bone, i] of a.tcol) { const j = b.tcol.get(bone), d = new Float32Array(t.n * 3); d.set(a.pos[i]); d.set(b.pos[j], (a.n - 1) * 3); t.addPos(bone, d) }
  return t
}

function sampler(channel) {
  const s = channel.getSampler(), ti = s.getInput(), to = s.getOutput(), mode = s.getInterpolation(), n = ti.getCount(), size = to.getElementSize(), T = Float32Array.from({ length: n }, (_, i) => ti.getElement(i, [])[0]), cubic = mode === 'CUBICSPLINE', V = Array.from({ length: n }, (_, i) => to.getElement(cubic ? i * 3 + 1 : i, []))
  const a = new Quaternion(), b = new Quaternion()
  return { end: T[n - 1], start: T[0], at(t, out, o) {
    let i = 0; while (i < n - 2 && t > T[i + 1]) i++
    const k = n < 2 ? 0 : Math.min(1, Math.max(0, (t - T[i]) / Math.max(1e-9, T[i + 1] - T[i]))), u = V[i], v = V[Math.min(n - 1, i + 1)], kk = mode === 'STEP' ? (k >= 1 ? 1 : 0) : k
    if (size === 4) a.fromArray(u).slerp(b.fromArray(v), kk).normalize().toArray(out, o); else for (let c = 0; c < size; c++) out[o + c] = u[c] + (v[c] - u[c]) * kk
  } }
}
/** Reads a move as WORLD rotations of every bone turned back into locals of the given rig (which may lack some of the file's bones). */
export async function readTake(file, clip, rig, { fps = 30, rename = (n) => n, loop, name = clip, travel = null, stretch = 1 } = {}) {
  const doc = await readDoc(file), anims = doc.getRoot().listAnimations(), an = clip === undefined ? anims[0] : anims.find((a) => a.getName() === clip); if (!an) throw new Error(`${path.basename(file)} has no clip ${clip}: ${anims.map((a) => a.getName())}`)
  const tr = new Map(); let end = 0
  for (const c of an.listChannels()) { const node = c.getTargetNode(), kind = c.getTargetPath(); if (!node || kind === 'weights') continue; const s = sampler(c); end = Math.max(end, s.end); if (!tr.has(node)) tr.set(node, {}); tr.get(node)[kind] = s }
  const n = Math.max(2, Math.round(end * fps * stretch) + 1), t = new Take(name, fps, n, { loop })
  const list = []; const visit = (nd, pi) => { const i = list.length; list.push({ nd, pi, s: tr.get(nd), T: nd.getTranslation(), R: nd.getRotation(), S: nd.getScale() }); for (const c of nd.listChildren()) visit(c, i) }
  for (const s of doc.getRoot().listScenes()) for (const nd of s.listChildren()) visit(nd, -1)
  const world = list.map(() => new Matrix4()), P = new Vector3(), Q = new Quaternion(), S = new Vector3(), buf = [0, 0, 0, 0]
  const joints = new Set(doc.getRoot().listSkins().flatMap((k) => k.listJoints())), by = new Map(list.map((l, i) => [l, i]).sort(([a], [b]) => joints.has(a.nd) - joints.has(b.nd)).map(([l, i]) => [rename(l.nd.getName()), i])), rots = rig.bones.map(() => new Float32Array(n * 4)), poss = rig.bones.map(() => new Float32Array(n * 3))
  const wq = rig.bones.map(() => new Quaternion()), wp = rig.bones.map(() => new Vector3()), inv = new Quaternion()
  for (let f = 0; f < n; f++) {
    const time = Math.min(end, f / (n - 1) * end)
    list.forEach((l, i) => {
      if (l.s?.translation) { l.s.translation.at(time, buf, 0); P.fromArray(buf) } else P.fromArray(l.T)
      if (l.s?.rotation) { l.s.rotation.at(time, buf, 0); Q.fromArray(buf) } else Q.fromArray(l.R)
      if (l.s?.scale) { l.s.scale.at(time, buf, 0); S.fromArray(buf) } else S.fromArray(l.S)
      world[i].compose(P, Q, S); if (l.pi >= 0) world[i].premultiply(world[l.pi])
    })
    rig.bones.forEach((b, i) => {
      const j = by.get(b.name); if (j === undefined) throw new Error(`${path.basename(file)} has no node for bone ${b.name}`)
      world[j].decompose(wp[i], wq[i], S)
      if (b.pi < 0) { wq[i].toArray(rots[i], f * 4); wp[i].toArray(poss[i], f * 3) }
      else { inv.copy(wq[b.pi]).invert(); Q.multiplyQuaternions(inv, wq[i]).normalize().toArray(rots[i], f * 4); P.copy(wp[i]).sub(wp[b.pi]).applyQuaternion(inv).toArray(poss[i], f * 3) }
    })
  }
  rig.bones.forEach((b, i) => { smoothSigns(rots[i]); t.addRot(b.name, rots[i]); let far = 0; for (let f = 0; f < n; f++) far = Math.max(far, Math.hypot(poss[i][f * 3] - b.p.x, poss[i][f * 3 + 1] - b.p.y, poss[i][f * 3 + 2] - b.p.z)); if (travel ? travel.includes(b.name) : far > 0.002) t.addPos(b.name, poss[i]) })
  return t
}
/** Softens single-frame flips of a bone, which come from recordings that lost count of a turn. */
export function despike(t, limit = 115, span = 2) { const a = new Quaternion(), b = new Quaternion(), q = new Quaternion(); for (const d of t.rot) for (let f = 0; f < t.n - 1; f++) { a.fromArray(d, f * 4); b.fromArray(d, f * 4 + 4); if (2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 57.3 < limit) continue; const x = Math.max(0, f - span), y = Math.min(t.n - 1, f + 1 + span); a.fromArray(d, x * 4); b.fromArray(d, y * 4); for (let i = x + 1; i < y; i++) { const k = (i - x) / (y - x); q.copy(a).slerp(b, k * k * (3 - 2 * k)).toArray(d, i * 4) } smoothSigns(d); f = y } return t }
/** Neighbouring quaternions on the same side, so blending never takes the long way round. */
export function smoothSigns(d) { for (let i = 4; i < d.length; i += 4) if (d[i] * d[i - 4] + d[i + 1] * d[i - 3] + d[i + 2] * d[i - 2] + d[i + 3] * d[i - 1] < 0) for (let c = 0; c < 4; c++) d[i + c] = -d[i + c]; return d }

/**
 * Moves a take to another skeleton. Every mapped bone turns through the same world rotation as its source, measured from both rest poses.
 * map: { dstBone: srcBone }. align: dst bones whose rest direction is first turned to match the source ([bone, child, srcBone, srcChild]).
 */
export function retarget(take, src, dst, { map, align = [], hips, scale, name = take.name, keep = {} }) {
  const [dh, sh] = hips, k = scale ?? dst.bone(dh).wp.y / src.bone(sh).wp.y, n = take.n, t = new Take(name, take.fps, n, { loop: take.loop }), pose = {}, nb = dst.bones.length
  const fix = new Map() // dst bone -> constant: srcRest^-1 * align * dstRest
  const al = new Map()
  for (const [b, c, sb, sc] of align) { const d = dst.bone(c).wp.clone().sub(dst.bone(b).wp).normalize(), s = src.bone(sc).wp.clone().sub(src.bone(sb).wp).normalize(); al.set(b, new Quaternion().setFromUnitVectors(d, s)) }
  const pair = (m) => Array.isArray(m) ? m : [m, m, 0], restOf = ([a, b, k]) => src.bone(a).wq.clone().slerp(src.bone(b).wq, k)
  for (const [d, m] of Object.entries(map)) fix.set(d, restOf(pair(m)).invert().multiply(al.get(d) ?? new Quaternion()).multiply(dst.bone(d).wq))
  const wq = dst.bones.map(() => new Quaternion()), rots = dst.bones.map(() => new Float32Array(n * 4)), hp = new Float32Array(n * 3), q = new Quaternion(), v = new Vector3(), srcIndex = Object.fromEntries(Object.entries(map).map(([d, m]) => { const [a, b, k] = pair(m); return [d, [src.index.get(a), src.index.get(b), k]] }))
  for (let f = 0; f < n; f++) {
    src.pose(take, f, pose)
    for (let i = 0; i < nb; i++) {
      const b = dst.bones[i], par = b.pi >= 0 ? wq[b.pi] : null
      if (fix.has(b.name)) { const [x, y, m] = srcIndex[b.name]; wq[i].copy(pose.wq[x]); if (m) wq[i].slerp(pose.wq[y], m); wq[i].multiply(fix.get(b.name)) } else par ? wq[i].multiplyQuaternions(par, b.q) : wq[i].copy(b.q)
      q.copy(wq[i]); if (par) q.premultiply(v2q(par)); q.normalize().toArray(rots[i], f * 4)
      if (b.name === dh) { const s = src.bone(sh); v.copy(pose.wp[src.index.get(sh)]).sub(s.wp).multiplyScalar(k).add(b.wp); if (b.pi >= 0) { const pb = dst.bones[b.pi]; v.sub(pb.wp).applyQuaternion(pb.wq.clone().invert()) } v.toArray(hp, f * 3) }
    }
  }
  dst.bones.forEach((b, i) => { t.addRot(b.name, smoothSigns(rots[i])) }); t.addPos(dh, hp); void keep; return t
}
const _i = new Quaternion(), v2q = (q) => _i.copy(q).invert()

// ---- writing ----
/** Largest error in radians if frames between a and b were interpolated. */
const angle = (d, i, q) => { const c = Math.abs(d[i] * q.x + d[i + 1] * q.y + d[i + 2] * q.z + d[i + 3] * q.w); return 2 * Math.acos(Math.min(1, c)) }
/** Keeps only the frames that matter: every other one can be interpolated within tol. */
function thin(n, bad) {
  const keep = [0]; let a = 0
  while (a < n - 1) { let b = Math.min(n - 1, a + 1), step = 1; while (b < n - 1 && !bad(a, Math.min(n - 1, b + step))) { b = Math.min(n - 1, b + step) } keep.push(b); a = b; if (keep.length > n) break }
  return keep
}
export function thinRot(d, n, tol) { const q = new Quaternion(), r = new Quaternion(), s = new Quaternion(); return thin(n, (a, b) => { q.fromArray(d, a * 4); r.fromArray(d, b * 4); for (let i = a + 1; i < b; i++) { s.copy(q).slerp(r, (i - a) / (b - a)); if (angle(d, i * 4, s) > tol) return true } return false }) }
export function thinPos(d, n, tol) { return thin(n, (a, b) => { for (let i = a + 1; i < b; i++) { const k = (i - a) / (b - a); let e = 0; for (let c = 0; c < 3; c++) e += (d[a * 3 + c] * (1 - k) + d[b * 3 + c] * k - d[i * 3 + c]) ** 2; if (e > tol * tol) return true } return false }) }

/** Adds a take to a document as an animation, with only the keys that matter. nodes: bone name → node. scale divides travel (the root bone multiplies it again). */
export function addClip(doc, buffer, take, nodes, { rotTol = 0.0035, posTol = 0.0015, fine = {}, rest } = {}) {
  const an = doc.createAnimation(take.name), times = new Map(); let keys = 0
  const input = (keep) => { const key = keep.join(','); let a = times.get(key); if (!a) times.set(key, a = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(keep, (f) => f / take.fps)).setBuffer(buffer)); return a }
  const put = (node, path, keep, type, arr, norm) => { keys += keep.length; const s = doc.createAnimationSampler().setInput(input(keep)).setOutput(doc.createAccessor().setType(type).setNormalized(norm).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s)) }
  const names = new Set([...take.col.keys(), ...take.tcol.keys()]), clock = [...nodes.keys()].find((b) => take.col.has(b)) // one bone tells how long the move lasts, even if nothing moves
  for (const [name, node] of nodes) {
    if (!names.has(name)) continue
    const ri = take.col.get(name), pi = take.tcol.get(name), last = take.n - 1
    if (ri !== undefined) {
      const d = take.rot[ri], tol = fine[name] ?? rotTol; let keep = thinRot(d, take.n, tol); if (keep.length === 2 && angle(d, last * 4, new Quaternion().fromArray(d)) < tol) keep = [0]
      if (name === clock && keep[keep.length - 1] !== last) keep = [...keep, last]
      else if (rest && keep.length === 1 && angle(d, 0, rest.bone(name).q) < tol) keep = null // it never leaves its place of rest
      if (keep) { const arr = new Int16Array(keep.length * 4); keep.forEach((f, i) => { for (let c = 0; c < 4; c++) arr[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, d[f * 4 + c])) * 32767) }); put(node, 'rotation', keep, 'VEC4', arr, true) }
    }
    if (pi !== undefined) {
      const d = take.pos[pi]; let keep = thinPos(d, take.n, posTol); if (keep.length === 2 && Math.hypot(d[0] - d[last * 3], d[1] - d[last * 3 + 1], d[2] - d[last * 3 + 2]) < posTol) keep = [0]
      const r = rest?.bone(name).p; if (r && keep.length === 1 && Math.hypot(d[0] - r.x, d[1] - r.y, d[2] - r.z) < posTol) continue
      put(node, 'translation', keep, 'VEC3', Float32Array.from({ length: keep.length * 3 }, (_, i) => Math.round(d[keep[(i / 3) | 0] * 3 + i % 3] * 1e4) / 1e4), false)
    }
  }
  return keys
}
/** A small GLB with nothing but bone names and one move. */
export async function writeTake(take, rig, file, o = {}) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), nodes = new Map()
  for (const b of rig.bones) if ((take.col.has(b.name) || take.tcol.has(b.name)) && !(o.only && !o.only(b.name))) { const n = doc.createNode(b.name); scene.addChild(n); nodes.set(b.name, n) }
  const keys = addClip(doc, buffer, take, nodes, o); doc.getRoot().setDefaultScene(scene); doc.getRoot().getAsset().generator = 'geco'
  fs.mkdirSync(path.dirname(file), { recursive: true }); await io.write(file, doc); return { keys, bytes: fs.statSync(file).size }
}
export { EXTMeshoptCompression, Matrix4, Quaternion, Vector3 }
