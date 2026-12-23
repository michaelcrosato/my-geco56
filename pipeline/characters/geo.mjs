// Skinned meshes as plain arrays: cutting, joining, reshaping, simplifying and writing them.
import { Document } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { Matrix4, Quaternion, Vector3 } from 'three'
import fs from 'node:fs'
import path from 'node:path'
import { io, readDoc } from './rig.mjs'
await MeshoptSimplifier.ready

/** Vertices with four bone weights, a colour, a region number, and triangles. */
export class Geo {
  constructor(n = 0, t = 0) { this.n = n; this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.uv = new Float32Array(n * 2); this.jnt = new Uint16Array(n * 4); this.wgt = new Float32Array(n * 4); this.reg = new Uint8Array(n); this.col = new Float32Array(n * 3).fill(1); this.idx = new Uint32Array(t * 3) }
  get tris() { return this.idx.length / 3 }
  clone() { const g = new Geo(); g.n = this.n; for (const k of KEYS) g[k] = this[k].slice(); g.idx = this.idx.slice(); return g }
  /** Keeps the triangles for which keep(t, a, b, c) is true and drops unused vertices. */
  filter(keep) { const out = []; for (let t = 0; t < this.idx.length; t += 3) if (keep(t / 3, this.idx[t], this.idx[t + 1], this.idx[t + 2])) out.push(this.idx[t], this.idx[t + 1], this.idx[t + 2]); return this.pick(Uint32Array.from(out)) }
  pick(idx) {
    const map = new Int32Array(this.n).fill(-1); let n = 0; const order = []
    const ni = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (map[v] < 0) { map[v] = n++; order.push(v) } ni[i] = map[v] }
    const g = new Geo(); g.n = n; for (const k of KEYS) { const s = SIZE[k], a = new this[k].constructor(n * s); order.forEach((v, i) => { for (let c = 0; c < s; c++) a[i * s + c] = this[k][v * s + c] }); g[k] = a } g.idx = ni; return g
  }
  static merge(list) {
    const g = new Geo(), n = list.reduce((s, x) => s + x.n, 0), t = list.reduce((s, x) => s + x.idx.length, 0); g.n = n; g.idx = new Uint32Array(t)
    for (const k of KEYS) { const s = SIZE[k], a = new (list[0]?.[k] ?? new Geo()[k]).constructor(n * s); let o = 0; for (const x of list) { a.set(x[k], o * s); o += x.n } g[k] = a }
    let o = 0, v = 0; for (const x of list) { for (let i = 0; i < x.idx.length; i++) g.idx[o++] = x.idx[i] + v; v += x.n } return g
  }
  /** First vertex at the same place, for every vertex. */
  weld(eps = 1e-5) { const m = new Map(), w = new Uint32Array(this.n), p = this.pos; for (let i = 0; i < this.n; i++) { const k = `${Math.round(p[i * 3] / eps)},${Math.round(p[i * 3 + 1] / eps)},${Math.round(p[i * 3 + 2] / eps)}`; let j = m.get(k); if (j === undefined) m.set(k, j = i); w[i] = j } return w }
  /** Group number of every triangle: connected through shared vertices (texture islands), or through places when welded. */
  groups(welded = false) {
    const par = Uint32Array.from({ length: this.n }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i }
    if (welded) { const w = this.weld(); for (let i = 0; i < this.n; i++) par[find(i)] = find(w[i]) }
    for (let t = 0; t < this.idx.length; t += 3) { par[find(this.idx[t])] = find(this.idx[t + 1]); par[find(this.idx[t + 1])] = find(this.idx[t + 2]) }
    const id = new Map(), out = new Uint32Array(this.tris); for (let t = 0; t < this.tris; t++) { const r = find(this.idx[t * 3]); if (!id.has(r)) id.set(r, id.size); out[t] = id.get(r) } return { of: out, count: id.size }
  }
  bounds() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < this.n; i++) for (let c = 0; c < 3; c++) { const v = this.pos[i * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v } return { lo, hi } }
  /** Smooth normals from the triangles, shared across texture seams; edges sharper than the angle stay sharp only where vertices are already split and keep says so. */
  normals() {
    const w = this.weld(), acc = new Float32Array(this.n * 3), p = this.pos, a = new Vector3(), b = new Vector3(), c = new Vector3(), e = new Vector3(), f = new Vector3()
    for (let t = 0; t < this.idx.length; t += 3) { const [i, j, k] = [this.idx[t], this.idx[t + 1], this.idx[t + 2]]; a.fromArray(p, i * 3); b.fromArray(p, j * 3); c.fromArray(p, k * 3); e.copy(b).sub(a); f.copy(c).sub(a); e.cross(f); for (const v of [i, j, k]) { const o = w[v] * 3; acc[o] += e.x; acc[o + 1] += e.y; acc[o + 2] += e.z } }
    for (let i = 0; i < this.n; i++) { const o = w[i] * 3; a.set(acc[o], acc[o + 1], acc[o + 2]).normalize(); a.toArray(this.nrm, i * 3) } return this
  }
  /** Moves every vertex by fn(position, index) → changes position in place. Normals follow the change of the surface. */
  warp(fn, renormal = true) {
    const before = renormal ? this.clone().normals().nrm : null, v = new Vector3(); for (let i = 0; i < this.n; i++) { v.fromArray(this.pos, i * 3); fn(v, i); v.toArray(this.pos, i * 3) }
    if (renormal) { const old = this.nrm.slice(); this.normals(); const q = new Quaternion(), a = new Vector3(), b = new Vector3(), n = new Vector3(); for (let i = 0; i < this.n; i++) { a.fromArray(before, i * 3); b.fromArray(this.nrm, i * 3); n.fromArray(old, i * 3); if (a.lengthSq() > 0.5 && b.lengthSq() > 0.5) n.applyQuaternion(q.setFromUnitVectors(a, b)); n.normalize().toArray(this.nrm, i * 3) } }
    return this
  }
  /** Sum of the weights of some bones at a vertex. */
  weight(i, set) { let s = 0; for (let c = 0; c < 4; c++) if (set.has(this.jnt[i * 4 + c])) s += this.wgt[i * 4 + c]; return s }
  paint(rgb) { for (let i = 0; i < this.n; i++) { this.col[i * 3] = rgb[0]; this.col[i * 3 + 1] = rgb[1]; this.col[i * 3 + 2] = rgb[2] } return this }
  region(r) { this.reg.fill(r); return this }
  /** Fewer triangles, keeping shape, seams, shading, colours and bone borders. */
  simplify(target, error = 0.02, { nrm = 0.6, uv = 0.4, col = 0.6, lock = null, flags = [] } = {}) {
    if (this.tris <= target) return this.clone()
    const s = 3 + 2 + 3 + 1, at = new Float32Array(this.n * s); for (let i = 0; i < this.n; i++) { at.set(this.nrm.subarray(i * 3, i * 3 + 3), i * s); at[i * s + 3] = this.uv[i * 2]; at[i * s + 4] = this.uv[i * 2 + 1]; at.set(this.col.subarray(i * 3, i * 3 + 3), i * s + 5); at[i * s + 8] = this.reg[i] }
    const [idx] = MeshoptSimplifier.simplifyWithAttributes(this.idx, this.pos, 3, at, s, [nrm, nrm, nrm, uv, uv, col, col, col, 0.5], lock, target * 3, error, flags); return this.pick(idx)
  }
}
const SIZE = { pos: 3, nrm: 3, uv: 2, jnt: 4, wgt: 4, reg: 1, col: 3 }, KEYS = Object.keys(SIZE)

/** Every mesh of a file as Geo, with bones numbered as in the given rig. Bones the rig lacks pass their weight to their parent. */
export async function readParts(file, rig, { rename = (n) => n } = {}) {
  const doc = await readDoc(file), out = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue
    const skin = node.getSkin(), joints = skin?.listJoints() ?? [], map = joints.map((j) => { let x = j; while (x && !rig.has(rename(x.getName()))) x = x.getParentNode(); return x ? rig.index.get(rename(x.getName())) : 0 }), ibm = skin?.getInverseBindMatrices(), nodeM = new Matrix4().fromArray(node.getWorldMatrix()), nm = new Matrix4()
    let bindM = null
    if (skin) { const j = joints[0], w = new Matrix4().fromArray(j.getWorldMatrix()); bindM = ibm ? w.multiply(new Matrix4().fromArray(ibm.getElement(0, []))) : new Matrix4() } // mesh space → world at rest
    const M = skin ? bindM : nodeM; nm.copy(M).invert().transpose()
    let prim = 0
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), J1 = p.getAttribute('JOINTS_1'), W1 = p.getAttribute('WEIGHTS_1'), C = p.getAttribute('COLOR_0'), I = p.getIndices(), n = P.getCount(), g = new Geo(n, 0), v = new Vector3(), e = []
      g.idx = I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: n }, (_, i) => i)
      for (let i = 0; i < n; i++) {
        v.fromArray(P.getElement(i, e)).applyMatrix4(M).toArray(g.pos, i * 3); if (N) v.fromArray(N.getElement(i, e)).transformDirection(nm).toArray(g.nrm, i * 3)
        if (U) { U.getElement(i, e); g.uv[i * 2] = e[0]; g.uv[i * 2 + 1] = e[1] }
        if (J) { const sum = new Map(); for (const [jj, ww] of J1 ? [[J, W], [J1, W1]] : [[J, W]]) { const js = jj.getElement(i, []), ws = ww.getElement(i, []); for (let c = 0; c < 4; c++) if (ws[c] > 0) { const b = map[js[c]]; sum.set(b, (sum.get(b) ?? 0) + ws[c]) } } setWeights(g, i, sum) } else { let x = node; while (x && !rig.has(rename(x.getName()))) x = x.getParentNode(); g.jnt[i * 4] = x ? rig.index.get(rename(x.getName())) : 0; g.wgt[i * 4] = 1 }
        if (C) { C.getElement(i, e); g.col[i * 3] = e[0]; g.col[i * 3 + 1] = e[1]; g.col[i * 3 + 2] = e[2] }
      }
      if (M.determinant() < 0) for (let t = 0; t < g.idx.length; t += 3) { const x = g.idx[t]; g.idx[t] = g.idx[t + 1]; g.idx[t + 1] = x }
      if (!N) g.normals()
      const mat = p.getMaterial(); out.push({ name: node.getName(), prim: prim++, mat: mat?.getName() ?? '', material: mat, geo: g, hasColor: !!C })
    }
  }
  return out
}
/** Stores the four strongest weights of a vertex, adding up to one. */
export function setWeights(g, i, sum) { const l = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0) || 1; for (let c = 0; c < 4; c++) { g.jnt[i * 4 + c] = l[c]?.[0] ?? 0; g.wgt[i * 4 + c] = (l[c]?.[1] ?? 0) / s } }

/**
 * Writes a character: one skeleton, one mesh node per level of detail, one primitive per material, quantised and compressed.
 * levels: [{ name, prims: [{ mat, geo, parts? }] }]   mats: { key: { name, extras, rough, metal, color, emissive, double, alphaTest } }
 * bind: where the bones were in the body as it was modelled, if not at rest: (rig bone) => [place, turn].
 * bones: rig bones at rest (own positions). sockets: extra nodes [{ name, bone, p, q }].
 */
export async function writeCharacter(file, { rig, scale = 1, levels, mats, sockets = [], clips = [], alias = {}, joints = [], name, regions, rootName, bind }) {
  const doc = new Document(), root = doc.getRoot(), buffer = doc.createBuffer(), scene = doc.createScene(name)
  doc.createExtension(KHRMeshQuantization).setRequired(true); const mo = doc.createExtension(EXTMeshoptCompression).setRequired(true); mo.setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  // skeleton: the first bone carries the scale, so shared moves fit every height
  const nodes = rig.bones.map((b) => doc.createNode(b.name))
  rig.bones.forEach((b, i) => { const s = b.pi < 0 ? 1 : 1 / scale; nodes[i].setTranslation(b.p.clone().multiplyScalar(s).toArray().map(r5)).setRotation(b.q.toArray().map(r6)); if (b.pi < 0) { if (scale !== 1) nodes[i].setScale([scale, scale, scale]); scene.addChild(nodes[i]) } else nodes[b.pi].addChild(nodes[i]) })
  for (const s of sockets) { const n = doc.createNode(s.name).setTranslation(new Vector3().fromArray(s.p ?? [0, 0, 0]).multiplyScalar(1 / scale).toArray().map(r5)).setRotation(s.q ?? [0, 0, 0, 1]); nodes[rig.index.get(s.bone)].addChild(n) }
  // one box for all levels, so the shared inverse bind matrices can undo the quantisation
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of levels) for (const p of l.prims) { const b = p.geo.bounds(); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], b.lo[c]); hi[c] = Math.max(hi[c], b.hi[c]) } }
  const mid = lo.map((v, c) => (v + hi[c]) / 2), half = Math.max(...lo.map((v, c) => (hi[c] - v) / 2)) || 1, deq = new Matrix4().makeTranslation(...mid).multiply(new Matrix4().makeScale(half, half, half))
  const used = new Set(); for (const l of levels) for (const p of l.prims) for (let i = 0; i < p.geo.n * 4; i++) if (p.geo.wgt[i] > 0) used.add(p.geo.jnt[i])
  for (const n of joints) used.add(rig.index.get(n)) // bones that must exist in every body of a family
  const skinBones = rig.bones.map((_, i) => i).filter((i) => used.has(i)), slot = new Map(skinBones.map((b, i) => [b, i])), ibm = new Float32Array(skinBones.length * 16), one = new Vector3(1, 1, 1)
  skinBones.forEach((bi, i) => { const b = rig.bones[bi], [wp, wq] = bind?.(b) ?? [b.wp, b.wq]; new Matrix4().compose(wp, wq, one.setScalar(scale)).invert().multiply(deq).toArray(ibm, i * 16) })
  const skin = skinBones.length ? doc.createSkin(name).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer)).setSkeleton(nodes[0]) : null; if (skin) for (const b of skinBones) skin.addJoint(nodes[b])
  const matOf = new Map(), material = (key) => { if (!matOf.has(key)) { const d = mats[key]; if (!d) throw new Error(`no material ${key}`); const m = doc.createMaterial(d.name ?? key).setRoughnessFactor(d.rough ?? 1).setMetallicFactor(d.metal ?? 0).setBaseColorFactor([...(d.color ?? [1, 1, 1]), 1]).setDoubleSided(!!d.double); if (d.emissive) m.setEmissiveFactor(d.emissive); if (d.alphaTest) m.setAlphaMode('MASK').setAlphaCutoff(d.alphaTest); if (d.extras) m.setExtras(d.extras); matOf.set(key, m) } return matOf.get(key) }
  let tris = []
  for (const l of levels) {
    const mesh = doc.createMesh(l.name); let count = 0
    for (const { mat, geo: g0, parts } of l.prims) {
      // vertex order for the cache and for compression, part by part so that parts stay whole
      let order = [], ranges = {}, at = 0
      for (const [pn, geo] of parts ? Object.entries(parts) : [['', g0]]) { const idx = geo.idx.slice(); const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true); const g = new Geo(); g.n = unique; for (const k of KEYS) { const s = SIZE[k], a = new geo[k].constructor(unique * s); for (let v = 0; v < geo.n; v++) if (remap[v] !== 0xffffffff) for (let c = 0; c < s; c++) a[remap[v] * s + c] = geo[k][v * s + c]; g[k] = a } g.idx = idx; order.push(g); if (pn) ranges[pn] = [at, idx.length]; at += idx.length }
      const g = Geo.merge(order), n = g.n, pos = new Int16Array(n * 4), nrm = new Int8Array(n * 4), uv = new Uint16Array(n * 2), jnt = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), col = new Float32Array(n * 3), reg = new Uint8Array(n * 4), v = new Vector3(), white = g.col.every((x) => Math.abs(x - 1) < 1e-3), flatReg = g.reg.every((x) => x === 0)
      let uvOk = true; for (let i = 0; i < n * 2; i++) if (g.uv[i] < -1e-4 || g.uv[i] > 1.0001) uvOk = false
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) pos[i * 4 + c] = Math.round((g.pos[i * 3 + c] - mid[c]) / half * 32767); v.fromArray(g.nrm, i * 3).normalize(); nrm[i * 4] = Math.round(v.x * 127); nrm[i * 4 + 1] = Math.round(v.y * 127); nrm[i * 4 + 2] = Math.round(v.z * 127)
        uv[i * 2] = Math.round(Math.min(1, Math.max(0, g.uv[i * 2])) * 65535); uv[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, g.uv[i * 2 + 1])) * 65535)
        let left = 255; const w = [0, 1, 2, 3].map((c) => Math.round(g.wgt[i * 4 + c] * 255)), sum = w[0] + w[1] + w[2] + w[3]; w[0] += 255 - sum; void left; for (let c = 0; c < 4; c++) { wgt[i * 4 + c] = w[c]; jnt[i * 4 + c] = w[c] ? slot.get(g.jnt[i * 4 + c]) ?? 0 : 0 }
        for (let c = 0; c < 3; c++) col[i * 3 + c] = Math.fround(Math.round(g.col[i * 3 + c] * 1024) / 1024); reg[i * 4] = g.reg[i]
      }
      const acc = (type, arr, norm = false) => doc.createAccessor().setType(type).setArray(arr).setNormalized(norm).setBuffer(buffer)
      const three = (src, C) => { const o = new C(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = src[i * 4 + c]; return o }
      const prim = doc.createPrimitive().setMaterial(material(mat)).setIndices(acc('SCALAR', n < 65535 ? Uint16Array.from(g.idx) : g.idx)).setAttribute('POSITION', acc('VEC3', three(pos, Int16Array), true)).setAttribute('NORMAL', acc('VEC3', three(nrm, Int8Array), true)).setAttribute('TEXCOORD_0', uvOk ? acc('VEC2', uv, true) : acc('VEC2', g.uv))
      if (skin) prim.setAttribute('JOINTS_0', acc('VEC4', jnt)).setAttribute('WEIGHTS_0', acc('VEC4', wgt, true))
      if (!white) prim.setAttribute('COLOR_0', acc('VEC3', col))
      if (!flatReg) { const r = new Uint8Array(n); for (let i = 0; i < n; i++) r[i] = reg[i * 4]; prim.setAttribute('_REGION', acc('SCALAR', r)) }
      const ex = {}; if (Object.keys(ranges).length) ex.parts = ranges; if (regions && !flatReg) ex.regions = regions; if (Object.keys(ex).length) prim.setExtras(ex)
      mesh.addPrimitive(prim); count += g.tris
    }
    const node = doc.createNode(l.name).setMesh(mesh); if (skin) node.setSkin(skin); else node.setTranslation(mid).setScale([half, half, half]); scene.addChild(node); tris.push(count)
  }
  for (const c of clips) addClip(doc, buffer, c.take, new Map(rig.bones.map((b, i) => [b.name, nodes[i]])), c.options)
  // other names for the same move share its data
  for (const [n, of] of Object.entries(alias)) { const a = root.listAnimations().find((x) => x.getName() === of); if (!a) throw new Error(`${name}: no clip ${of} for ${n}`); const an = doc.createAnimation(n); for (const c of a.listChannels()) { const s = c.getSampler(), t = doc.createAnimationSampler().setInput(s.getInput()).setOutput(s.getOutput()).setInterpolation(s.getInterpolation()); an.addSampler(t).addChannel(doc.createAnimationChannel().setTargetNode(c.getTargetNode()).setTargetPath(c.getTargetPath()).setSampler(t)) } }
  root.setDefaultScene(scene); root.getAsset().generator = 'geco'
  fs.mkdirSync(path.dirname(file), { recursive: true }); await io.write(file, doc); return { bytes: fs.statSync(file).size, tris, size: lo.map((v, c) => +(hi[c] - v).toFixed(2)), lo, hi }
}
const r5 = (v) => Math.round(v * 1e5) / 1e5, r6 = (v) => Math.round(v * 1e6) / 1e6
import { addClip } from './rig.mjs'
