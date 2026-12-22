// Makes one body into many: other proportions, girth, bellies and faces, applied to every layer of clothing alike.
import { Vector3 } from 'three'
import { Rig } from './rig.mjs'
import { UNI } from './src.mjs'
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, V = (...a) => new Vector3(...a)
const PART = (n) => /^(head|eye|lids|jaw|brow|mouth)/.test(n) ? 'head' : /^neck/.test(n) ? 'neck' : /^(hand|index|middle|ring|pinky|thumb)/.test(n) ? 'hands' : /^(upperarm|lowerarm)/.test(n) ? 'arms' : /^(thigh|calf)/.test(n) ? 'legs' : /^(foot|ball)/.test(n) ? 'feet' : /^clavicle/.test(n) ? 'shoulders' : 'torso'
/**
 * long: how much longer each part gets (1 = as it is). size: how much bigger head, hands and feet get. wide: girth of torso, arms, legs, neck. belly 0..1. tall: everything.
 * Returns the new skeleton; geos change in place.
 */
export function reshape(rig, geos, { long = {}, size = {}, wide = {}, belly = 0, hunch = 0, tall = 1 } = {}) {
  const old = rig.bones.map((b) => b.wp.clone()), now = [], N = rig.bones.length
  rig.bones.forEach((b, i) => { if (b.pi < 0) { now.push(old[i].clone()); return } const par = PART(rig.bones[b.pi].name), d = old[i].clone().sub(old[b.pi]), l = (long[par] ?? 1) * (size[par] ?? 1); if (par === 'shoulders' || (par === 'torso' && PART(b.name) === 'shoulders')) d.x *= wide.shoulders ?? 1; now.push(now[b.pi].clone().add(d.multiplyScalar(l))) })
  // stand on the ground again
  const drop = now[rig.index.get('foot_l')].y - old[rig.index.get('foot_l')].y * (size.feet ?? 1); now.forEach((p, i) => { if (i) p.y -= drop })
  const child = rig.bones.map((b, i) => { const c = rig.bones.findIndex((x) => x.pi === i && !/twist|eye|lids|jaw|brow|mouth/.test(x.name) && PART(x.name) !== 'shoulders'); return c < 0 ? -1 : c }), parts = rig.bones.map((b) => PART(b.name)), v = V(), w = V(), a = V(), q = V()
  for (const g of geos) g.warp((p, i) => {
    v.set(0, 0, 0); for (let c = 0; c < 4; c++) { const k = g.wgt[i * 4 + c]; if (!k) continue; const b = g.jnt[i * 4 + c], pt = parts[b], s = size[pt] ?? 1, len = long[pt] ?? 1, wd = pt === 'shoulders' ? wide.torso ?? 1 : wide[pt] ?? 1
      w.copy(p).sub(old[b]); if (child[b] >= 0) { a.copy(old[child[b]]).sub(old[b]); const L2 = a.lengthSq() || 1, t = w.dot(a) / L2; q.copy(a).multiplyScalar(t); w.sub(q).multiplyScalar(wd * s).add(q.multiplyScalar(len * s)) } else w.multiplyScalar(s * (wd === 1 ? 1 : 1)); v.addScaledVector(w.add(now[b]), k) } p.copy(v)
    if (belly) { const y = (p.y - now[rig.index.get('spine_01')].y - 0.02) / 0.13, k = Math.exp(-y * y) * belly, tor = g.weight(i, TORSO(rig)); p.z += k * tor * 0.075 * smooth(-0.06, 0.1, p.z); p.x += k * tor * 0.028 * Math.sign(p.x) * smooth(0.02, 0.12, Math.abs(p.x)) }
    p.multiplyScalar(tall)
  })
  void hunch; void N; return refit(rig, now.map((p) => p.multiplyScalar(tall)))
}
const cacheT = new WeakMap(), TORSO = (rig) => { let s = cacheT.get(rig); if (!s) cacheT.set(rig, s = new Set(rig.bones.map((b, i) => /^(pelvis|spine)/.test(b.name) ? i : -1).filter((i) => i >= 0))); return s }
/** The same skeleton with joints in new places. */
export function refit(rig, wp) { return new Rig(rig.name, rig.bones.map((b, i) => { const p = wp[i].clone(); if (b.pi >= 0) p.sub(wp[b.pi]).applyQuaternion(rig.bones[b.pi].wq.clone().invert()); return { name: b.name, parent: b.parent, p, q: b.q.clone() } })) }

/** Faces: every amount is about -1..1. L: landmarks (eyes l, r and mouth). Returns a function that moves a point. */
export function faceShape(f, L) {
  const ey = L.l.c.y, ez = L.l.c.z, m = L.mouth, chin = m.chin, nose = V(0, (ey + m.y) / 2 - 0.006, m.z + 0.02), hit = (p, x, y, z, r) => Math.exp(-((Math.abs(p.x) - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / (r * r))
  return (p) => {
    const face = smooth(chin - 0.05, chin - 0.01, p.y), dx = Math.sign(p.x), x = p.x, y = p.y, z = p.z
    if (f.jaw) p.x += x * 0.17 * f.jaw * smooth(ey - 0.015, chin + 0.012, y) * face
    if (f.wide) p.x += x * 0.085 * f.wide * face
    if (f.long) p.y -= 0.013 * f.long * smooth(ey - 0.005, chin, y) * smooth(-0.06, 0.03, z)
    if (f.chin) p.z += 0.011 * f.chin * hit(p, 0, chin + 0.012, m.z - 0.005, 0.024)
    if (f.nose) p.z += 0.0095 * f.nose * hit(p, 0, nose.y - 0.004, nose.z, 0.019)
    if (f.bridge) p.z += 0.007 * f.bridge * hit(p, 0, nose.y + 0.018, nose.z - 0.012, 0.016)
    if (f.nostrils) p.x += dx * 0.0055 * f.nostrils * hit(p, 0.014, nose.y - 0.01, nose.z - 0.012, 0.012)
    if (f.cheek) { const k = hit(p, 0.045, m.y + 0.018, m.z - 0.045, 0.03); p.x += dx * 0.0085 * f.cheek * k; p.z += 0.004 * f.cheek * k }
    if (f.brow) { const k = hit(p, 0.03, ey + 0.017, ez + 0.02, 0.026); p.z += 0.0055 * f.brow * k; p.y -= 0.0025 * f.brow * k }
    if (f.lips) { const k = hit(p, 0, m.y, m.z, 0.02); p.z += 0.0045 * f.lips * k; p.y += (y - m.y) * 0.35 * f.lips * k }
    if (f.eyes) for (const E of [L.l, L.r]) { const d = Math.hypot(x - E.c.x, y - E.c.y, z - E.c.z), k = 0.16 * f.eyes * Math.exp(-(d * d) / (E.r * E.r * 3.4)); p.x += (x - E.c.x) * k; p.y += (y - E.c.y) * k; p.z += (z - E.c.z) * k * 0.6 }
    return p
  }
}
/** The landmarks after a face has changed. */
export function moveMarks(L, fn, f) { const at = (x, y, z) => fn(V(x, y, z)), c = at(L.mouth.w, L.mouth.y, L.mouth.z - 0.008), ch = at(0, L.mouth.chin, L.mouth.z - 0.01), k = 1 + 0.16 * (f.eyes ?? 0); return { l: { c: L.l.c.clone().add(at(L.l.c.x, L.l.c.y, L.l.c.z).sub(L.l.c)), r: L.l.r * k }, r: { c: L.r.c.clone().add(at(L.r.c.x, L.r.c.y, L.r.c.z).sub(L.r.c)), r: L.r.r * k }, mouth: { y: at(0, L.mouth.y, L.mouth.z).y, z: at(0, L.mouth.y, L.mouth.z).z, w: c.x, chin: ch.y } } }
void UNI
