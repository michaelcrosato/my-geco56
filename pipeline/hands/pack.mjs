// Packs what build.py made into the library: node pipeline/hands/pack.mjs <out folder of build.py>
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { quantize, reorder } from '@gltf-transform/functions'
const IN = process.argv[2], ROOT = path.resolve(import.meta.dirname, '../..'), J = JSON.parse(fs.readFileSync(path.join(IN, 'hands.json'), 'utf8'))
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('hands'), root = doc.createNode('hands'); scene.addChild(root); doc.getRoot().setDefaultScene(scene)
// Column-major matrices of the bones as they rest, and what each is to its parent.
const world = J.bones.map((_, i) => { const f = J.frame[i], h = J.head[i]; return [f[0][0], f[1][0], f[2][0], 0, f[0][1], f[1][1], f[2][1], 0, f[0][2], f[1][2], f[2][2], 0, ...h, 1] })
const rigid = (m) => { const o = new Array(16).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c]; for (let r = 0; r < 3; r++) o[12 + r] = -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]); o[15] = 1; return o }
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => { const r = i % 4, c = i >> 2; let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; return s })
const nodes = J.bones.map((n, i) => { const p = J.parent[i], o = doc.createNode(n); o.setMatrix(p < 0 ? world[i] : mul(rigid(world[p]), world[i])); o.setExtras({ long: +Math.hypot(...J.tail[i].map((x, k) => x - J.head[i][k])).toFixed(5) }); return o })
nodes.forEach((n, i) => (J.parent[i] < 0 ? root : nodes[J.parent[i]]).addChild(n))
const skin = doc.createSkin('hands').setSkeleton(nodes[0]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(new Float32Array(world.flatMap(rigid))).setBuffer(buf)); nodes.forEach((n) => skin.addJoint(n))
const mats = { skin: { map: 'hands/skin', normalMap: 'hands/skin_n' }, sleeve: { map: 'hands/sleeve', normalMap: 'hands/sleeve_n' }, toy: {} }
for (const k of Object.keys(mats)) {
  const m = J[k], n = m.pos.length, acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf), j = new Uint16Array(n * 4), w = new Float32Array(n * 4)
  m.w.forEach((row, i) => row.map((x, b) => [x, b]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 4).forEach(([x, b], q) => { j[i * 4 + q] = b; w[i * 4 + q] = x }))
  const p = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(m.pos.flat()))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.nor.flat()))).setAttribute('JOINTS_0', acc('VEC4', j)).setAttribute('WEIGHTS_0', acc('VEC4', w)).setIndices(acc('SCALAR', new Uint16Array(m.idx))).setMaterial(doc.createMaterial(k).setRoughnessFactor(0.7).setMetallicFactor(0).setExtras(mats[k]))
  if (k !== 'toy') p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(m.uv.flat()))); scene.listChildren()[0].addChild(doc.createNode(k + '_mesh').setMesh(doc.createMesh(k).addPrimitive(p)).setSkin(skin))
}
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
const glb = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).writeBinary(doc)
const put = (f, b) => { const at = path.join(ROOT, 'assets', f); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, b); return b.length }
const src = 'makehuman', assets = {}, tex = { skin: 68, glove: 66, sleeve: 66 }, needs = []
for (const [k, q] of Object.entries(tex)) for (const n of ['', '_n']) { const b = await sharp(path.join(IN, `hand_${k}${n}.png`)).webp({ quality: n ? q + 4 : q, effort: 6, smartSubsample: true }).toBuffer(), key = `texture:hands/${k}${n}`; assets[key] = { f: `textures/hands/${k}${n}.webp`, t: 'webp', b: put(`textures/hands/${k}${n}.webp`, b), ...(n ? { linear: true } : {}), src }; needs.push(key) }
assets['model:first_person_hands'] = { f: 'models/hands/first_person_hands.glb', t: 'glb', b: put('models/hands/first_person_hands.glb', glb), src, type: 'prop', style: 'real', size: [0.12, 0.12, 0.45], tris: ['skin', 'sleeve', 'toy'].reduce((a, k) => a + J[k].idx.length / 3, 0), col: 'none', tags: 'arms gloves sleeves first person', needs }
fs.writeFileSync(path.join(ROOT, 'assets/catalog/hands.json'), JSON.stringify({ sources: { makehuman: { name: 'MakeHuman base mesh', author: 'The MakeHuman team', licence: 'CC0-1.0', url: 'https://github.com/makehumancommunity/makehuman' } }, assets }, null, 1) + '\n')
console.log(Object.entries(assets).map(([k, a]) => `${k} ${(a.b / 1024).toFixed(0)} KB`).join('\n'), '\ntotal', (Object.values(assets).reduce((s, a) => s + a.b, 0) / 1024).toFixed(0), 'KB')
