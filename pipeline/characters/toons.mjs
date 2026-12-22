// Cartoon characters from VRM avatars, put on the 'universal' skeleton so that they can do every human move.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { OUT, SRC, UNI } from './src.mjs'
import { Rig, forgetDocs, readRig } from './rig.mjs'
import { Geo, readParts, setWeights, writeCharacter } from './geo.mjs'
import { UNI_HIPS } from './cast.mjs'
import { atlas } from './creatures.mjs'
import { sockets, socketMeta } from './sockets.mjs'
import { TOONS } from './cast-toons.mjs'
const V = (...a) => new Vector3(...a), lerp = (a, b, k) => a + (b - a) * k, S = [['l', 'left'], ['r', 'right']]
/** VRM's names for bones → ours. */
export const VRM = { hips: 'pelvis', spine: 'spine_01', chest: 'spine_02', upperChest: 'spine_03', neck: 'neck_01', head: 'head', ...Object.fromEntries(S.flatMap(([s, S2]) => [[S2 + 'Shoulder', 'clavicle_' + s], [S2 + 'UpperArm', 'upperarm_' + s], [S2 + 'LowerArm', 'lowerarm_' + s], [S2 + 'Hand', 'hand_' + s], [S2 + 'UpperLeg', 'thigh_' + s], [S2 + 'LowerLeg', 'calf_' + s], [S2 + 'Foot', 'foot_' + s], [S2 + 'Toes', 'ball_' + s], ...[['Thumb', 'thumb'], ['Index', 'index'], ['Middle', 'middle'], ['Ring', 'ring'], ['Little', 'pinky']].flatMap(([f, g]) => ['Proximal', 'Intermediate', 'Distal'].map((p, i) => [S2 + f + p, `${g}_0${i + 1}_${s}`]))])) }
const TORSO = /pelvis|spine|neck|head|thigh/
/**
 * Puts a body in T-pose on the universal skeleton.
 * bones: { our bone name: the body's own bone name }. Returns the skeleton, its scale, and geometry in the shared rest pose.
 */
export function adopt(own, parts, bones, { turn = 0, tall, arms } = {}) {
  const R = new Matrix4().makeRotationY(turn), at = new Map(), B = Geo.merge(parts.map((p) => p.geo)).bounds(), k = tall ? tall / (B.hi[1] - B.lo[1]) : 1, move = (v) => { v.y -= B.lo[1]; return v.multiplyScalar(k).applyMatrix4(R) }
  for (const [ours, theirs] of Object.entries(bones)) if (own.has(theirs)) at.set(ours, move(own.bone(theirs).wp.clone()))
  const mid = (a, b, t) => at.get(a).clone().lerp(at.get(b), t), need = (n, fn) => { if (!at.has(n)) at.set(n, fn()) }
  if (at.has('spine_02') && !at.has('spine_03')) { at.set('spine_03', at.get('spine_02')); at.set('spine_02', mid('spine_01', 'spine_03', 0.5)); bones.spine_03 = bones.spine_02; delete bones.spine_02 }
  need('neck_01', () => at.get('head').clone().add(V(0, -0.06 * k, 0))); need('spine_01', () => mid('pelvis', 'neck_01', 0.15)); need('spine_03', () => mid('spine_01', 'neck_01', 0.66)); need('spine_02', () => mid('spine_01', 'spine_03', 0.5))
  for (const [s] of S) { const o = s === 'l' ? 1 : -1; need('clavicle_' + s, () => mid('spine_03', 'upperarm_' + s, 0.35).setY(at.get('upperarm_' + s).y)); need('ball_' + s, () => at.get('foot_' + s).clone().add(V(0, -at.get('foot_' + s).y * 0.7, 0.12 * k))); const hand = at.get('hand_' + s), len = at.get('lowerarm_' + s).distanceTo(hand); for (const [i, f] of ['index', 'middle', 'ring', 'pinky', 'thumb'].entries()) for (let j = 1; j < 4; j++) need(`${f}_0${j}_${s}`, () => { const u = UNI.bone(`${f}_0${j}_${s}`).wp.clone().sub(UNI.bone('hand_' + s).wp).multiplyScalar(len / 0.27); void i; void o; return hand.clone().add(u) }) }
  // the pelvis sits above the hip joints as in the shared skeleton, so that crouching and stepping fit the legs
  const U = (n) => UNI.bone(n).wp, leg = (at.get('thigh_l').y + at.get('thigh_r').y - at.get('foot_l').y - at.get('foot_r').y) / (2 * (U('thigh_l').y - U('foot_l').y)), hipY = (at.get('thigh_l').y + at.get('thigh_r').y) / 2, scale = Math.max(0.08, (hipY + (U('pelvis').y - U('thigh_l').y) * leg) / UNI_HIPS); at.get('pelvis').set(0, scale * UNI_HIPS, at.get('pelvis').z)
  // arms: along the shared rest direction, and lifted away from wide bodies
  const geo = parts.map((p) => ({ ...p, geo: p.geo.clone() })), toUni = own.bones.map((b, i) => { for (let j = i; j >= 0; j = own.bones[j].pi) { const n = Object.keys(bones).find((x) => bones[x] === own.bones[j].name); if (n) return n } return 'pelvis' }), v = V()
  for (const { geo: g } of geo) { for (let i = 0; i < g.n; i++) { move(v.fromArray(g.pos, i * 3)).toArray(g.pos, i * 3); v.fromArray(g.nrm, i * 3).transformDirection(R).toArray(g.nrm, i * 3); const sum = new Map(); for (let c = 0; c < 4; c++) { const w = g.wgt[i * 4 + c]; if (w) { const u = UNI.index.get(toUni[g.jnt[i * 4 + c]]); sum.set(u, (sum.get(u) ?? 0) + w) } } setWeights(g, i, sum) } }
  const old = new Map([...at].map(([n, p]) => [n, p.clone()])), turnOf = new Map(), all = geo.map((p) => p.geo); let lift = arms
  if (lift === undefined) { // how far the arms must stand off
    const ua = at.get('upperarm_l'), la = at.get('lowerarm_l'), ha = at.get('hand_l'), L1 = ua.distanceTo(la), L2 = la.distanceTo(ha), t0 = 0.2, yE = ua.y - L1 * 0.98, yH = yE - L2 * 0.98 - 0.07 * k, torso = new Set(UNI.bones.map((b, i) => TORSO.test(b.name) ? i : -1)); let wE = 0, wH = 0, thick = 0, tn = 0; const arm = UNI.index.get('lowerarm_l')
    for (const g of all) for (let i = 0; i < g.n; i++) { const j = g.jnt[i * 4], y = g.pos[i * 3 + 1], x = Math.abs(g.pos[i * 3]), z = g.pos[i * 3 + 2]; if (torso.has(j) && Math.abs(z - ua.z) < 0.16 * k + 0.05) { if (y > yE - 0.06 && y < ua.y - 0.3 * L1) wE = Math.max(wE, x); if (y > yH - 0.03 && y < yE + 0.02) wH = Math.max(wH, x) } if (j === arm) { thick += Math.hypot(y - la.y, z - la.z); tn++ } }
    const r = tn ? thick / tn * 1.1 : 0.04, want = Math.max(wE + r, wH + r - L2 * 0.12) - ua.x; lift = Math.max(0, Math.min(1.25, Math.asin(Math.max(-1, Math.min(1, want / L1))) - t0))
  }
  for (const [s] of S) { const o = s === 'l' ? 1 : -1, dir = (a, b, P) => P(b).clone().sub(P(a)).normalize(), P = (n) => old.get(n), q1 = new Quaternion().setFromUnitVectors(dir('upperarm_' + s, 'lowerarm_' + s, P), dir('upperarm_' + s, 'lowerarm_' + s, U).applyAxisAngle(V(0, 0, 1), o * lift)), q2 = new Quaternion().setFromUnitVectors(dir('lowerarm_' + s, 'hand_' + s, P), dir('lowerarm_' + s, 'hand_' + s, U)), put = (n, from, q) => at.set(n, old.get(n).clone().sub(old.get(from)).applyQuaternion(q).add(at.get(from))); put('lowerarm_' + s, 'upperarm_' + s, q1); put('hand_' + s, 'lowerarm_' + s, q2); turnOf.set('upperarm_' + s, q1); for (const n of ['lowerarm_' + s, 'hand_' + s]) turnOf.set(n, q2); for (const b of UNI.bones) if (new RegExp(`^(index|middle|ring|pinky|thumb)_.*_${s}$`).test(b.name)) { put(b.name, 'hand_' + s, q2); turnOf.set(b.name, q2) } }
  const T = UNI.bones.map((b) => { const q = turnOf.get(b.name), n = b.name; if (!q) return null; return new Matrix4().makeTranslation(...at.get(n).toArray()).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(...old.get(n).clone().negate().toArray())) }), a = V(), b = V(), nrm = V()
  for (const g of all) for (let i = 0; i < g.n; i++) { let any = false; for (let c = 0; c < 4; c++) if (g.wgt[i * 4 + c] && T[g.jnt[i * 4 + c]]) any = true; if (!any) continue; a.fromArray(g.pos, i * 3); b.set(0, 0, 0); nrm.set(0, 0, 0); for (let c = 0; c < 4; c++) { const w = g.wgt[i * 4 + c], m = T[g.jnt[i * 4 + c]]; if (!w) continue; v.copy(a); if (m) v.applyMatrix4(m); b.addScaledVector(v, w); v.fromArray(g.nrm, i * 3); if (m) v.transformDirection(m); nrm.addScaledVector(v, w) } b.toArray(g.pos, i * 3); nrm.normalize().toArray(g.nrm, i * 3) }
  const wp = UNI.bones.map((x) => x.name === 'root' ? V() : at.get(x.name) ?? (() => { throw new Error(`no place for ${x.name}`) })()), rig = new Rig('universal', UNI.bones.map((x, i) => { const p = wp[i].clone(); if (x.pi >= 0) p.sub(wp[x.pi]).applyQuaternion(UNI.bones[x.pi].wq.clone().invert()); return { name: x.name, parent: x.parent, p, q: x.q.clone() } }))
  return { rig, scale, parts: geo, lift }
}
/** Fewer triangles; bodies made of many hard-edged pieces need a second, freer pass. */
function fewer(g, want, i) { const a = g.simplify(want, [0.004, 0.03, 0.12][i], { nrm: 0.25, uv: 0.4, flags: i ? ['Prune', 'Permissive'] : [] }); return i || a.tris <= want * 1.2 ? a : a.simplify(want, 0.014, { nrm: 0.15, uv: 0.25, flags: ['Prune', 'Permissive'] }) }
/** Is a picture detailed enough to need 1024 pixels? */
async function detail(img) { const a = await sharp(img).resize(1024, 1024, { fit: 'fill' }).removeAlpha().raw().toBuffer(), b = await sharp(await sharp(img).resize(512, 512, { fit: 'fill' }).removeAlpha().png().toBuffer()).resize(1024, 1024).raw().toBuffer(); let s = 0; for (let i = 0; i < a.length; i += 7) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / (a.length / 7)) }
export function bodyFacts(rig, geos) { // sizes that hats, packs and collisions need
  const of = (re) => new Set(UNI.bones.map((b, i) => re.test(b.name) ? i : -1)), head = of(/^head$/), torso = of(/spine|pelvis/), y3 = rig.bone('spine_03').wp.y, py = rig.bone('pelvis').wp.y; let top = 0, back = 0, chest = 0, hip = 0, wide = 0, deep = 0, hi = 0; for (const g of geos) for (let i = 0; i < g.n; i++) { const j = g.jnt[i * 4], x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2]; hi = Math.max(hi, y); if (head.has(j) && Math.abs(x) < 0.08) top = Math.max(top, y); if (torso.has(j)) { wide = Math.max(wide, Math.abs(x)); deep = Math.max(deep, Math.abs(z)); if (Math.abs(x) < 0.12 && Math.abs(y - y3 - 0.05) < 0.08) { back = Math.min(back, z); chest = Math.max(chest, z) } if (Math.abs(y - py - 0.05) < 0.07) hip = Math.max(hip, Math.abs(x)) } } return { headTop: top || hi, back, chest, hip, wide, deep }
}
export async function build({ only, log = console.log } = {}) {
  const { aimPoses } = await import('./universal.mjs'), poses = await aimPoses()
  const assets = {}, facts = JSON.parse(fs.readFileSync(SRC + '/misc/_meta/avatars-100-facts.json')); let sum = 0
  for (const [num, [short, tags]] of Object.entries(TOONS)) {
    const name = 'toon_' + short; if (only && !only.includes(name)) continue
    try {
      const f = facts[num - 1], file = `${SRC}/misc/${f.file}`; if (+path.basename(file).slice(0, 3) !== +num) throw new Error(`wrong number ${file}`)
      const own = await readRig(file, 'v'), raw = await readParts(file, own), hash = new Map(), pic = (m) => { const t = m?.getBaseColorTexture(); if (!t) return 'plain' + (m?.getBaseColorFactor() ?? '').toString(); let h = hash.get(t); if (!h) hash.set(t, h = createHash('md5').update(t.getImage()).digest('hex').slice(0, 8)); return h }
      for (const p of raw) p.mat = pic(p.material) + (p.material?.getAlphaMode() === 'OPAQUE' ? '' : '+'); const bones = {}; for (const [vrm, theirs] of Object.entries(f.bones)) if (VRM[vrm]) bones[VRM[vrm]] = theirs
      const toes = f.bones.leftToes ? own.bone(f.bones.leftToes).wp.z - own.bone(f.bones.leftFoot).wp.z : -1, a = adopt(own, raw, bones, { turn: toes < 0 ? Math.PI : 0 }), shot = [...new Map(raw.map((p) => [p.mat, p.material])).values()].filter((m) => m?.getBaseColorTexture()), det = Math.max(0, ...await Promise.all(shot.map((m) => detail(Buffer.from(m.getBaseColorTexture().getImage())))))
      const size = det > 5.5 || shot.length > 1 ? 1024 : 512, at = await atlas(name, a.parts, { size, normal: false, quality: 72, src: '100avatars', tags: 'character toon', rough: 0.8, double: raw.some((p) => p.material?.getDoubleSided()) }), geos = Object.values(at.geos), tris = geos.reduce((s, g) => s + g.tris, 0), B = Geo.merge(geos).bounds(), tall = B.hi[1], F = bodyFacts(a.rig, geos)
      const lv = [Math.min(tris, 5000), Math.round(Math.min(tris, 5000) * 0.36), Math.round(Math.min(tris, 5000) * 0.13)].map((w, i) => ({ name: name + (i ? `_lod${i}` : ''), prims: Object.entries(at.geos).map(([m, g]) => ({ mat: m, geo: fewer(g, Math.max(16, Math.round(w * g.tris / tris)), i) })) })), f2 = `models/characters/${name}.glb`
      const w = await writeCharacter(path.join(OUT, f2), { rig: a.rig, scale: a.scale, levels: lv, mats: at.mat, name, joints: UNI.bones.filter((b) => b.pi >= 0).map((b) => b.name) }), eye = f.bones.leftEye && own.has(f.bones.leftEye) ? own.bone(f.bones.leftEye).wp.y - f.minY : a.rig.bone('head').wp.y + (F.headTop - a.rig.bone('head').wp.y) * 0.5
      Object.assign(assets, at.tex); sum += w.bytes + Object.values(at.tex).reduce((s, t) => s + t.b, 0)
      assets[`model:${name}`] = { f: f2, t: 'glb', b: w.bytes, type: 'character', style: 'toon', rig: 'universal', stride: +a.scale.toFixed(3), size: [Math.max(0.4, 2 * F.wide), tall, 2 * F.deep].map((v) => +v.toFixed(2)), tris: w.tris[0], lods: w.tris, col: 'capsule', radius: +Math.min(0.6, Math.max(0.18, F.wide * 0.85)).toFixed(2), tall: +tall.toFixed(2), eye: +eye.toFixed(2), sockets: socketMeta(sockets(a.rig, poses, F), a.scale), needs: Object.keys(at.tex), tags: 'cartoon mascot ' + tags, src: '100avatars' }
      log(`${name.padEnd(24)} ${(w.bytes / 1024).toFixed(0).padStart(4)}K + ${Object.values(at.tex).map((t) => `${(t.b / 1024).toFixed(0)}K@${t.w}`).join('+')} ${w.tris.join('/')} tall ${tall.toFixed(2)} arms ${a.lift.toFixed(2)} detail ${det.toFixed(1)}`)
    } catch (e) { console.log(`FAIL ${name}: ${e.stack.split('\n').slice(0, 3).join(' ')}`) } forgetDocs()
  }
  log(`toons ${(sum / 1048576).toFixed(1)} MB`); return { assets, sources: { '100avatars': { name: '100Avatars R1, R2 and R3', author: 'Polygonal Mind', licence: 'CC0-1.0', url: 'https://github.com/ToxSam/open-source-avatars' } } }
}
