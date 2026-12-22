// Puts people together from pieces: proportions, colours, levels of detail.
import path from 'node:path'
import { Quaternion, Vector3 } from 'three'
import { UNI, OUT } from './src.mjs'
import { Rig } from './rig.mjs'
import { Geo, writeCharacter } from './geo.mjs'
import { BODY, MID, R, REGIONS, EYES } from './people.mjs'
import { hex, toHex } from './paint.mjs'
import { MOUTH, faceRig, faceWeights, landmarks, lashes, teeth } from './face.mjs'

/** A body's own joint places with the shared joint directions, so that shared moves can be played as they are. */
export function fitRig(body, move) {
  const wp = UNI.bones.map((b) => { const p = body.bone(b.name).wp.clone(); if (move) move(b.name, p); return p })
  return new Rig('universal', UNI.bones.map((b, i) => { const par = b.pi, q = b.q.clone(), p = wp[i].clone(); if (par >= 0) p.sub(wp[par]).applyQuaternion(UNI.bones[par].wq.clone().invert()); return { name: b.name, parent: b.parent, p, q } }))
}
export const UNI_HIPS = UNI.bone('pelvis').wp.y
export function paintRegions(g, colors) { for (let i = 0; i < g.n; i++) { const c = colors[REGIONS[g.reg[i]]]; if (g.reg[i] && c) for (let k = 0; k < 3; k++) g.col[i * 3 + k] *= c[k] / MID } return g }

/** Joins the pieces of a recipe. Returns levels, skeleton and facts for the catalogue. */
export function assemble(lib, means, r) {
  const { P } = lib, sex = r.sex, L = landmarks(P[`${sex}.eyes`].geo, MOUTH[sex]), rig = faceRig(fitRig(BODY[r.body ?? sex]), L), byMat = new Map(), order = Object.keys(EYES)
  for (const part of r.parts) {
    const piece = P[part.includes('.') ? part : `${sex}.${part}`]; if (!piece) throw new Error(`${r.name}: no piece ${sex}.${part}`)
    const g = piece.geo.clone()
    if (piece.pic === 'eye') { const k = Math.max(0, order.indexOf(r.eyes ?? 'brown')), done = new Uint8Array(g.n); for (let t = 0; t < g.idx.length; t++) { const v = g.idx[t]; if (done[v]) continue; done[v] = 1; const d = piece.eyeShift[k][piece.gr.of[(t / 3) | 0]]; g.uv[v * 2] += d[0]; g.uv[v * 2 + 1] += d[1] } }
    const kind = /eyes$/.test(piece.key) ? 'eyes' : /brows$/.test(piece.key) ? 'brows' : /beard/.test(piece.key) ? 'beard' : /\.(head|body)$/.test(piece.key) ? 'skin' : 'stay'; faceWeights(g, rig, L, kind)
    if (kind === 'brows') { const lash = lashes(g, L); for (let i = 0; i < g.n; i++) if (lash[i]) { g.reg[i] = 0; g.col.set([0.045, 0.03, 0.026], i * 3) } }
    paintRegions(g, r.rgb(piece.set)); if (kind === 'eyes') g.idx.length && (byMat.get(piece.set) ?? byMat.set(piece.set, []).get(piece.set)).push(teeth(rig, L, P.flat, [0.62, 0.58, 0.5])); const l = byMat.get(piece.set) ?? byMat.set(piece.set, []).get(piece.set); l.push(g)
  }
  return { rig, byMat, scale: rig.bone('pelvis').wp.y / UNI_HIPS }
}
export const matOf = (set) => ({ name: `hero_${set}`, rough: 1, metal: 1, extras: { map: `hero_${set}/color`, normalMap: `hero_${set}/normal`, ormMap: `hero_${set}/orm` } })
/** Writes one person with three levels of detail. */
export async function writePerson(lib, means, r, { lods = [11000, 3600, 1100] } = {}) {
  const { rig, byMat, scale } = assemble(lib, means, r), sets = [...byMat].map(([set, l]) => [set, Geo.merge(l)]), total = sets.reduce((s, [, g]) => s + g.tris, 0)
  const levels = lods.map((want, i) => ({ name: r.name + (i ? `_lod${i}` : ''), prims: sets.map(([set, g]) => ({ mat: set, geo: g.simplify(Math.round(want * g.tris / total), [0.006, 0.03, 0.09][i], i ? { nrm: 0.4, uv: 0.2 } : {}) })) }))
  return writeCharacter(path.join(OUT, `models/characters/${r.name}.glb`), { rig, scale, levels, name: r.name, mats: Object.fromEntries(sets.map(([s]) => [s, matOf(s)])), regions: REGIONS })
}
void Quaternion; void Vector3; void hex; void toHex; void R
