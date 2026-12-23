// Reads glTF models into plain geometry and writes the library's small GLB files.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { bounds, count, identity, multiply, transform } from './mesh.mjs'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
await MeshoptDecoder.ready
const floats = (a, k) => { const n = a.getCount(), size = a.getElementSize(), out = new Float32Array(n * k), e = []; for (let i = 0; i < n; i++) { a.getElement(i, e); for (let j = 0; j < k; j++) out[i * k + j] = j < size ? e[j] : 1 } return out }

/**
 * Every mesh of a file as geometry in model space, with the names of the nodes above it.
 * Skinned meshes are cut into one stiff piece per joint; the joint's name is added to the path.
 */
export async function read(file) {
  const doc = await io.read(file), root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0], out = [], nodes = {}
  const visit = (node, up, trail) => {
    const m = multiply(up, node.getMatrix()), here = [...trail, node.getName()]; nodes[node.getName()] ??= m
    const mesh = node.getMesh(), skin = node.getSkin()
    if (mesh) for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue
      const pos = p.getAttribute('POSITION'), n = pos.getCount(), ix = p.getIndices(), nor = p.getAttribute('NORMAL'), mat = p.getMaterial(), set = mat?.getBaseColorTextureInfo()?.getTexCoord() ?? 0
      const g = { src: mat, uvSet: set, path: here, pos: floats(pos, 3), nor: nor ? floats(nor, 3) : new Float32Array(n * 3), uv: p.getAttribute(`TEXCOORD_${set}`) ? floats(p.getAttribute(`TEXCOORD_${set}`), 2) : new Float32Array(n * 2), uvs: [0, 1].map((k) => p.getAttribute(`TEXCOORD_${k}`) && floats(p.getAttribute(`TEXCOORD_${k}`), 2)), col: p.getAttribute('COLOR_0') ? floats(p.getAttribute('COLOR_0'), 3) : null, sway: null, idx: ix ? Uint32Array.from(ix.getArray()) : Uint32Array.from({ length: n }, (_, i) => i), bare: !nor }
      const tt = mat?.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform'); if (tt) { const [sx, sy] = tt.getScale(), [ox, oy] = tt.getOffset(), r = tt.getRotation(), c = Math.cos(r), s = Math.sin(r); for (let i = 0; i < g.uv.length; i += 2) { const u = g.uv[i] * sx, v = g.uv[i + 1] * sy; g.uv[i] = u * c + v * s + ox; g.uv[i + 1] = -u * s + v * c + oy } }
      if (skin) {
        const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), joints = skin.listJoints(), ibm = skin.getInverseBindMatrices(), best = new Uint16Array(n), e = [], w = []
        for (let i = 0; i < n; i++) { J.getElement(i, e); W.getElement(i, w); let k = 0; for (let j = 1; j < 4; j++) if (w[j] > w[k]) k = j; best[i] = e[k] }
        joints.forEach((j, q) => {
          const idx = []; for (let i = 0; i < g.idx.length; i += 3) { const v = [best[g.idx[i]], best[g.idx[i + 1]], best[g.idx[i + 2]]]; if ((v[1] === v[2] ? v[1] : v[0]) === q) idx.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]) }
          if (idx.length) out.push(transform({ ...g, pos: g.pos.slice(), nor: g.nor.slice(), idx: Uint32Array.from(idx), path: [...here, j.getName()] }, multiply(j.getWorldMatrix(), ibm.getElement(q, []))))
        })
      } else out.push(transform(g, m))
    }
    for (const c of node.listChildren()) visit(c, m, here)
  }
  for (const n of scene.listChildren()) visit(n, identity(), [])
  return { geos: out, nodes, doc }
}

const FLOAT = 5126, SHORT = 5122, BYTE = 5120, UBYTE = 5121, USHORT = 5123, UINT = 5125
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), snorm8 = (x) => Math.round(clamp(x, -1, 1) * 127), unorm8 = (x) => Math.round(clamp(x, 0, 1) * 255)

/** Texture coordinates may repeat; whole numbers are taken off per connected piece so that they fit a small format where possible. */
function shiftUv(g, lods = []) {
  const uv = g.uv.slice(), n = count(g), up = Uint32Array.from({ length: n }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x }
  for (const idx of [g.idx, ...lods]) for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); up[find(idx[i + 1])] = a; up[find(idx[i + 2])] = a }
  const lo = new Map(); for (let i = 0; i < n; i++) { const r = find(i), l = lo.get(r) ?? lo.set(r, [Infinity, Infinity, -Infinity, -Infinity]).get(r); l[0] = Math.min(l[0], uv[i * 2]); l[1] = Math.min(l[1], uv[i * 2 + 1]); l[2] = Math.max(l[2], uv[i * 2]); l[3] = Math.max(l[3], uv[i * 2 + 1]) }
  const off = (a, b) => { const e = 1e-4; if (Math.floor(a + e) === Math.ceil(b - e) - 1 || b - a < e) return Math.floor(a + e); return Math.round((a + b) / 2) }
  for (let i = 0; i < n; i++) { const l = lo.get(find(i)); uv[i * 2] -= off(l[0], l[2]); uv[i * 2 + 1] -= off(l[1], l[3]) }
  return uv
}

/**
 * Writes a GLB. meshes: [{ name, geo, material, lods: [index lists], parent, pivot }], groups: [{ name, at }], materials: glTF material objects by name.
 * Every mesh is one drawable piece; its simpler versions share its vertices and are named name_lod1, name_lod2. off: how far each is
 * from the original, in metres; it goes into the node's extras.
 */
export function write({ meshes, groups = [], materials }) {
  const bin = [], views = [], accessors = [], nodes = [], gMeshes = [], mats = [], matIx = new Map(), used = new Set(['EXT_meshopt_compression', 'KHR_mesh_quantization']); let at = 0, plain = 0
  const view = (bytes, n, stride, mode) => {
    const enc = MeshoptEncoder.encodeGltfBuffer(bytes, n, stride, mode), pad = (4 - enc.length % 4) % 4
    views.push({ buffer: 1, byteOffset: plain, byteLength: n * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: enc.length, byteStride: stride, mode, count: n } } })
    bin.push(enc, new Uint8Array(pad)); at += enc.length + pad; plain += Math.ceil(n * stride / 4) * 4; return views.length - 1
  }
  const attribute = (Type, componentType, type, n, stride, fill, extra = {}) => { const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type], buf = new ArrayBuffer(n * stride), a = new Type(buf), step = stride / Type.BYTES_PER_ELEMENT; for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) a[i * step + k] = fill(i, k); accessors.push({ bufferView: view(new Uint8Array(buf), n, stride, 'ATTRIBUTES'), componentType, count: n, type, ...extra }); return accessors.length - 1 }
  const indices = (idx, n) => { const A = n < 65536 ? Uint16Array : Uint32Array, a = A.from(idx); accessors.push({ bufferView: view(new Uint8Array(a.buffer), a.length, A.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: A === Uint16Array ? USHORT : UINT, count: a.length, type: 'SCALAR' }); return accessors.length - 1 }
  const material = (name) => { let i = matIx.get(name); if (i === undefined) { i = mats.push({ name, ...materials[name] }) - 1; matIx.set(name, i); for (const e of Object.keys(materials[name].extensions ?? {})) used.add(e) } return i }
  const scene = [], groupIx = new Map()
  for (const g of groups) { nodes.push({ name: g.name, translation: g.at.map((x) => +x.toFixed(5)) }); groupIx.set(g.name, nodes.length - 1); if (!g.parent) scene.push(nodes.length - 1) }
  for (const g of groups) if (g.parent) { const p = groups.find((x) => x.name === g.parent), me = nodes[groupIx.get(g.name)]; me.translation = g.at.map((x, k) => +(x - p.at[k]).toFixed(5)); (nodes[groupIx.get(g.parent)].children ??= []).push(groupIx.get(g.name)) }
  for (const m of meshes) {
    const g = m.geo, n = count(g), b = bounds([g, ...(m.lods ?? []).map((idx) => ({ ...g, idx }))]), half = Math.max(...b.size) / 2 || 1, s = half * 1.0001, mid = b.mid, q = (i, k) => Math.round((g.pos[i * 3 + k] - mid[k]) / s * 32767)
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = q(i, k); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v }
    const attributes = { POSITION: attribute(Int16Array, SHORT, 'VEC3', n, 8, q, { normalized: true, min: lo, max: hi }), NORMAL: m.fine /* lacquer shows every step of a rough one */ ? attribute(Int16Array, SHORT, 'VEC3', n, 8, (i, k) => Math.round(Math.max(-1, Math.min(1, g.nor[i * 3 + k])) * 32767), { normalized: true }) : attribute(Int8Array, BYTE, 'VEC3', n, 4, (i, k) => snorm8(g.nor[i * 3 + k]), { normalized: true }) }
    if (g.uv && m.uv !== false) {
      const uv = shiftUv(g, m.lods); let a = Infinity, z = -Infinity; for (const x of uv) { if (x < a) a = x; if (x > z) z = x }
      attributes.TEXCOORD_0 = a >= -1e-4 && z <= 1.0001 ? attribute(Uint16Array, USHORT, 'VEC2', n, 4, (i, k) => Math.round(clamp(uv[i * 2 + k], 0, 1) * 65535), { normalized: true })
        : a >= -1.0001 && z <= 1.0001 ? attribute(Int16Array, SHORT, 'VEC2', n, 4, (i, k) => Math.round(clamp(uv[i * 2 + k], -1, 1) * 32767), { normalized: true })
        : attribute(Float32Array, FLOAT, 'VEC2', n, 8, (i, k) => Math.round(uv[i * 2 + k] * 4096) / 4096)
    }
    if (g.col) attributes.COLOR_0 = attribute(Uint8Array, UBYTE, 'VEC3', n, 4, (i, k) => unorm8(g.col[i * 3 + k]), { normalized: true })
    if (g.sway) attributes._GSWAY = attribute(Uint8Array, UBYTE, 'SCALAR', n, 4, (i) => unorm8(g.sway[i]), { normalized: true })
    const mat = material(m.material), place = { translation: mid.map((x, k) => +(x - (m.pivot?.[k] ?? 0)).toFixed(5)), scale: [s, s, s].map((x) => +x.toPrecision(7)) }
    const add = (name, idx, top, off) => { gMeshes.push({ primitives: [{ attributes, indices: indices(idx, n), material: mat }] }); nodes.push({ name, mesh: gMeshes.length - 1, ...place, ...(off ? { extras: { off } } : {}) }); const i = nodes.length - 1; if (m.parent && !top) (nodes[groupIx.get(m.parent)].children ??= []).push(i); else scene.push(i) }
    add(m.name, g.idx, false); (m.lods ?? []).forEach((l, i) => { if (l) add(`${m.name}_lod${i + 1}`, l, true, m.off?.[i]) })
  }
  const json = { asset: { version: '2.0' }, extensionsUsed: [...used], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: scene }], nodes, meshes: gMeshes, materials: mats, accessors, bufferViews: views, buffers: [{ byteLength: at }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }] }
  let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)])
  const body = Buffer.concat(bin), head = Buffer.alloc(20), mid = Buffer.alloc(8)
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + 8 + body.length, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1')
  return Buffer.concat([head, text, mid, body])
}
