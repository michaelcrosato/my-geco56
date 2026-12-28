// Two bones in each pigtail, so that hair can swing (engine/char/motion/hair.ts): tail_01_l and tail_02_l on the left, _r on the right, turned
// like the head they hang on. The pigtails of 'hair_tail' are islands of the mesh, so what belongs to them is found in the finished model;
// people() does it for whoever wears them, and on a machine without the sources finished models can be given theirs:
//   node pipeline/characters/tails.mjs adventurer_f amazon …     (without names: everybody who wears them)
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { CAST } from './cast-universal.mjs'
import { EXTMeshoptCompression, io, Matrix4, Vector3 } from './rig.mjs'

/** In the space of the head, metres of a person: where the left pigtail begins to hang, its middle, its tip, and the box in which its islands lie. */
const TIE = new Vector3(0.066, 0.172, -0.057), MIDDLE = new Vector3(0.09, 0.098, -0.076), TIP = new Vector3(0.064, 0, -0.1), LO = [0.036, -0.02, -0.12], HI = [0.165, 0.225, -0.025], HAIR = 2
const OUT = path.resolve(import.meta.dirname, '../../assets') // not from src.mjs, which reads the sources at once
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

/** Metres along the way from the tie to the tip that is nearest to a place. */
function along(v) {
  const a = MIDDLE.clone().sub(TIE), b = TIP.clone().sub(MIDDLE), A = a.length(), B = b.length(), s = v.clone().sub(TIE).dot(a) / A, t = v.clone().sub(MIDDLE).dot(b) / B, S = Math.min(A, s), T = Math.max(0, Math.min(B * 1.2, t))
  return v.distanceTo(TIE.clone().addScaledVector(a, S / A)) < v.distanceTo(MIDDLE.clone().addScaledVector(b, T / B)) ? S : A + T
}
/** Vertices of each island of hair. */
function islands(P, idx, reg) {
  const key = new Map(), of = P.map((v) => { const k = v.toArray().map((x) => Math.round(x * 2000)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k) }), up = Array.from({ length: key.size }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let t = 0; t < idx.length; t += 3) { up[find(of[idx[t]])] = find(of[idx[t + 1]]); up[find(of[idx[t + 1]])] = find(of[idx[t + 2]]) }
  const parts = new Map(); P.forEach((_, i) => { if (reg[i] !== HAIR) return; const r = find(of[i]); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i) }); return [...parts.values()]
}
/** Gives a finished model the bones, unless it has them already. Its size in bytes. */
export async function addTails(file) {
  const doc = await io.read(file), root = doc.getRoot(), skin = root.listSkins()[0], joints = skin.listJoints(), h = joints.findIndex((j) => j.getName() === 'head'); if (joints.some((j) => j.getName() === 'tail_01_l')) return fs.statSync(file).size
  const acc = skin.getInverseBindMatrices(), ibm = [...acc.getArray()], head = new Matrix4().fromArray(ibm, h * 16), first = joints.length, near = (v, s) => v.x * s > LO[0] && v.x * s < HI[0] && v.y > LO[1] && v.y < HI[1] && v.z > LO[2] && v.z < HI[2]; let found = 0
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const reg = p.getAttribute('_REGION')?.getArray(), pos = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'); if (!reg || !J) continue; const P = Array.from({ length: pos.getCount() }, (_, i) => new Vector3(...pos.getElement(i, [])).applyMatrix4(head)), jnt = J.getArray(), wgt = W.getArray()
    for (const part of islands(P, p.getIndices().getArray(), reg)) for (const [i, s] of [[0, 1], [1, -1]]) {
      if (part.length < 12 || !part.every((k) => near(P[k], s))) continue; found++
      for (const k of part) {
        const v = P[k].clone(); v.x *= s; const d = along(v), A = MIDDLE.distanceTo(TIE), hangs = smooth(-0.01, 0.055, d), low = smooth(A - 0.035, A + 0.045, d), w = [Math.round(255 * hangs * (1 - low)), Math.round(255 * hangs * low)]
        jnt.set([h, first + i * 2, first + i * 2 + 1, 0], k * 4); wgt.set([255 - w[0] - w[1], w[0], w[1], 0], k * 4)
      }
    }
  }
  if (!found) throw new Error(`${path.basename(file)}: no pigtails to be found`)
  for (const [n, s] of [['l', 1], ['r', -1]]) { let up = joints[h], from = new Vector3(); for (const [i, at] of [[1, TIE], [2, MIDDLE]]) { const a = at.clone(); a.x *= s; const node = doc.createNode(`tail_0${i}_${n}`).setTranslation(a.clone().sub(from).toArray().map((x) => Math.round(x * 1e5) / 1e5)); up.addChild(node); skin.addJoint(node); ibm.push(...new Matrix4().makeTranslation(-a.x, -a.y, -a.z).multiply(head).toArray()); up = node; from = a } }
  acc.setArray(Float32Array.from(ibm)); root.listExtensionsUsed().find((e) => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)?.setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); root.getAsset().generator = 'geco'; await io.write(file, doc); return fs.statSync(file).size
}
/** Who wears them. */
export const TAILED = CAST.filter(([, , parts]) => /\bhair_tail\b/.test(parts)).map(([name]) => name)

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const list = path.join(OUT, 'catalog/characters.json'); let all = fs.readFileSync(list, 'utf8'); for (const name of process.argv.length > 2 ? process.argv.slice(2) : TAILED) {
    const bytes = await addTails(path.join(OUT, `models/characters/${name}.glb`)); all = all.replace(new RegExp(`("model:${name}":\\s*\\{"f":"[^"]*","t":"glb","b":)(\\d+)`), (_, a, was) => { console.log(name, was, '->', bytes); return a + bytes })
  } fs.writeFileSync(list, all)
}
