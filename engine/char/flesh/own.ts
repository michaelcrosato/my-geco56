// What a game puts on a body with the words of g.model, and the flesh it adds: each place of a body has a zero of its own, as he stands with his
// arms down, x to his left, y up, z ahead.
import { Vector3 } from 'three'
import type { Blob, V3 } from '../creature-mesh'
import { add, ARM, HEAD, LEG, light, sign, SIDES, sub, TRUNK, type Figure } from './figure'
import type { Head } from './head'
import type { Ink } from './knit'
import { STUFF } from './look'
import type { FleshPlace, Lump, Recipe } from './maker'
import { groundOf } from './shoes'

/** A place: where its zero is while the body is modelled, how its axes lie there, which bone and which limb it belongs to, and how large 1 is. */
interface Spot0 { p: V3; axes: (v: V3) => V3; bone: string; chain: number; k: number }
const PAIRS = /^(shoulder|arm|forearm|hand|thigh|shin|foot)(L|R)?$/
/** The places a word means: one, or both sides. */
export const sidesOf = (place: FleshPlace): { word: string; sides: (0 | 1)[] } => { const m = PAIRS.exec(place); return m ? { word: m[1], sides: m[2] === 'L' ? [0] : m[2] === 'R' ? [1] : [0, 1] } : { word: place, sides: [0] } }
export function spotOf(f: Figure, h: Head, word: string, i: 0 | 1): Spot0 {
  const s = SIDES[i], x = sign(i), { k, K } = f, straight = (v: V3): V3 => v, hangs = (bone: string) => (v: V3) => f.frame.way(bone, [-x * v[1], x * v[0], v[2]]), leg = (bone: string) => (v: V3) => f.frame.way(bone, v), skin = (y: number, dir: 1 | -1): V3 => { const q = f.meet(f.limbs0, [0, y, -dir * f.n.tall], [0, 0, dir]); return q ?? [0, y, f.at('spine_02')[2] - dir * 0.1 * k] }
  switch (word) {
    case 'head': return { p: f.at('head'), axes: straight, bone: 'head', chain: HEAD, k: K }
    case 'top': { const q = f.meet(h.blobs, h.at(0, 0.8, -0.01), [0, -1, 0]) ?? h.at(0, 0.235, -0.01); return { p: q, axes: straight, bone: 'head', chain: HEAD, k: K } }
    case 'face': return { p: h.front(0, 0.075), axes: straight, bone: 'head', chain: HEAD, k: K }
    case 'neck': return { p: add(f.at('neck_01'), [0, 0.02 * k, 0]), axes: straight, bone: 'neck_01', chain: TRUNK, k }
    case 'chest': return { p: skin(f.at('spine_03')[1] + 0.03 * k, -1), axes: straight, bone: 'spine_03', chain: TRUNK, k }
    case 'back': return { p: skin(f.at('spine_03')[1] + 0.03 * k, 1), axes: straight, bone: 'spine_03', chain: TRUNK, k }
    case 'belly': return { p: skin(f.at('spine_01')[1] + 0.03 * k, -1), axes: straight, bone: 'spine_01', chain: TRUNK, k }
    case 'hips': return { p: f.at('pelvis'), axes: straight, bone: 'pelvis', chain: TRUNK, k }
    case 'seat': return { p: skin(f.at('pelvis')[1], 1), axes: straight, bone: 'pelvis', chain: TRUNK, k }
    case 'shoulder': return { p: add(f.at(`upperarm_${s}`), [0, 0.052 * f.t, 0]), axes: straight, bone: `upperarm_${s}_half`, chain: ARM[i], k }
    case 'arm': return { p: f.at(`upperarm_${s}`), axes: hangs(`upperarm_${s}`), bone: `upperarm_${s}`, chain: ARM[i], k }
    case 'forearm': return { p: f.at(`lowerarm_${s}`), axes: hangs(`lowerarm_${s}`), bone: `lowerarm_${s}`, chain: ARM[i], k }
    case 'hand': return { p: f.at(`hand_${s}`), axes: hangs(`hand_${s}`), bone: `hand_${s}`, chain: ARM[i], k: k * f.n.hands }
    case 'thigh': return { p: f.at(`thigh_${s}`), axes: leg(`thigh_${s}`), bone: `thigh_${s}`, chain: LEG[i], k }
    case 'shin': return { p: f.at(`calf_${s}`), axes: leg(`calf_${s}`), bone: `calf_${s}`, chain: LEG[i], k }
    default: { const A = f.at(`foot_${s}`); return { p: [A[0], groundOf(f, i), A[2]], axes: straight, bone: `foot_${s}`, chain: LEG[i], k: k * f.n.feet } }
  }
}
/** Which stuff of ours a surface of g.model is. */ const LIKE: Record<number, string> = { 2: 'metal', 3: 'wood', 4: 'cloth' }
/** Enters what was made with the words of g.model. */
export function put(f: Figure, h: Head, r: Recipe) {
  for (const { place, soft, solids } of r.own) { const { word, sides } = sidesOf(place); for (const i of sides) {
    const q = spotOf(f, h, word, i), m = i && sides.length > 1 ? -1 : 1; for (const s of solids) {
      const n = s.pos.length, pos = new Float32Array(n), nor = new Float32Array(n); for (let v = 0; v < n; v += 3) { pos.set(add(q.p, q.axes([s.pos[v] * m, s.pos[v + 1], s.pos[v + 2]]), q.k), v); nor.set(q.axes([s.nor[v] * m, s.nor[v + 1], s.nor[v + 2]]), v) } const idx = s.idx.slice(); if (m < 0) for (let v = 0; v < idx.length; v += 3) { const t = idx[v]; idx[v] = idx[v + 1]; idx[v + 1] = t }
      let far = 0; for (let v = 0; v < n; v++) far = Math.max(far, Math.abs(pos[v] - pos[v % 3])); f.patch({ region: f.region('own', [1, 1, 1]), c: [1, 1, 1], col: s.col, rough: s.rough, metal: s.metal, glow: s.glow * 2.2, stuff: s.glow ? 0 : STUFF[LIKE[s.skin] ?? 'plain'].id, pos, nor, idx, ...(soft ? {} : { bone: f.bone(q.bone) }), last: far < 0.03 * f.n.tall ? 0 : far < 0.07 * f.n.tall ? 1 : 2 })
    }
  } }
}
/** The flesh that was added, as fields of the body; and its colours. from: how many there are already. */
export function lumps(f: Figure, h: Head, list: Lump[], from: number): { blobs: Blob[]; inks: Ink[] } {
  const blobs: Blob[] = [], inks: Ink[] = []; for (const l of list) { const { word, sides } = sidesOf(l.place); for (const i of sides) {
    const q = spotOf(f, h, word, i), m = i && sides.length > 1 ? -1 : 1, at = (v: V3) => add(q.p, q.axes([v[0] * m, v[1], v[2]]), q.k), r = l.r.map((x) => x * q.k), b: Blob = { form: l.form, at: at(l.at), r, k: l.soft * q.k, bone: q.chain, ...(l.to ? { to: at(add(l.at, [l.to[0], l.to[1], l.to[2]])) } : {}), ...(l.rot ? { rot: [l.rot[0], l.rot[1] * m, l.rot[2] * m] as V3 } : {}), ...(l.form === 'box' ? { round: Math.min(...r) * 0.35 } : {}), ...(l.carve ? { carve: true } : {}) }
    blobs.push(b); if (l.color !== undefined) inks.push({ from: from + blobs.length - 1, to: from + blobs.length, c: light(l.color), much: 1, reach: 0.006 * q.k })
  } } return { blobs, inks }
}
type Socket = { bone: string; pos: V3; rot: [number, number, number, number] }
/** How a thing lies in a hand of the family, in the axes of its bone. */ export const GRIP: Socket['rot'] = [0, 0.7742, 0.633, 0]
/** Where he holds and wears things, as the library's people say it of themselves: in the axes of a bone, for one whose bones are s times as large. The turns of hands, back and hips are those of the family. */
export function socketsOf(f: Figure, h: Head, all: Blob[], s: number): Record<string, Socket> {
  const { k, n } = f, F = f.frame, S = k * n.hands / s / 1.02, out: Record<string, Socket> = {}, R: Record<string, Socket['rot']> = { right: GRIP, left: GRIP, gun: [0.0066, -0.7695, -0.6381, -0.0249], long: [0.0743, -0.5557, -0.8281, 0], bow: [0, -0.7071, -0.7071, 0] }
  for (const [name, rot] of Object.entries(R)) { const l = name === 'left' || name === 'bow'; out[name] = { bone: l ? 'hand_l' : 'hand_r', pos: [(l ? 0.0334 : -0.0334) * S, 0.0818 * S, 0], rot } } out.shield = { bone: 'lowerarm_l', pos: [-0.0541 * k * (0.5 + 0.5 * n.thick) / s, 0.2011 * k * n.arms / s, 0.0023], rot: [-0.4957, 0.5043, 0.4957, -0.5043] }
  // The rest stands upright on his body, on whatever he wears there.
  const put = (name: string, bone: string, p: V3, rot?: Socket['rot']) => { const j = F.list[F.no(bone)], q = j.way.clone().invert(); out[name] = { bone, pos: new Vector3(...sub(p, j.at.toArray() as V3)).applyQuaternion(q).divideScalar(s).toArray() as V3, rot: rot ?? j.lies.clone().invert().toArray() as Socket['rot'] } }, on = (from: V3, dir: V3): V3 | null => f.meet(all, from, dir), T = f.at('spine_03'), P = f.at('pelvis'), far = n.tall
  put('head', 'head', spotOf(f, h, 'top', 0).p); put('face', 'head', h.front(0, 0.078)); put('chest', 'spine_03', on([0, T[1] + 0.03 * k, far], [0, 0, -1]) ?? T); put('back', 'spine_03', on([0, T[1] + 0.03 * k, -far], [0, 0, 1]) ?? T, [0.2487, 0.9684, 0.0157, -0.004]); put('hips', 'pelvis', on([0, P[1] + 0.02 * k, -far], [0, 0, 1]) ?? P, [0, 0.9921, -0.1258, 0])
  /** Half as wide as his head is: beside a frog's cheeks a bird sits further out on the shoulder. */ const cheek = h.blobs.length ? Math.max(...[0.02, 0.08, 0.14].map((y) => f.meet(h.blobs, [far, h.at(0, y, 0)[1], h.at(0, y, 0)[2]], [-1, 0, 0])?.[0] ?? 0)) : 0
  for (const i of [0, 1] as const) { const l = SIDES[i], x = sign(i), U = f.at(`upperarm_${l}`), aside = Math.abs(U[0]), A = f.at(`foot_${l}`), H: V3 = [far * x, P[1] + 0.045 * k, P[2] + 0.02 * k]; put(`hip_${l}`, 'pelvis', on(H, [-x, 0, 0]) ?? P, [0, -0.0421, 0.9991, 0]); put(i ? 'shoulderR' : 'shoulderL', `clavicle_${l}`, on([x * Math.max(aside - 0.02 * k, Math.min(aside + 0.045 * k, cheek + 0.085 * k)), far * 1.2, U[2]], [0, -1, 0]) ?? U); put(i ? 'footR' : 'footL', `foot_${l}`, [A[0], A[1] + 0.03 * k, A[2] + 0.045 * k]) } return out
}
