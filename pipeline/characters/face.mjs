// A small face: eyes that look, lids that close, a jaw, brows and mouth corners. Eight bones that only ever turn.
import { Quaternion, Vector3 } from 'three'
import { Rig, Take, smoothSigns } from './rig.mjs'
import { Geo, setWeights } from './geo.mjs'
export const FACE = ['eye_l', 'eye_r', 'lids', 'jaw', 'brow_l', 'brow_r', 'mouth_l', 'mouth_r']
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Centre and radius of the ball a set of points lies on. */
function ball(pts) { // least squares: |p|² = 2 p·c + (r² - |c|²)
  const A = Array.from({ length: 4 }, () => new Float64Array(5)); for (const p of pts) { const v = [2 * p.x, 2 * p.y, 2 * p.z, 1], b = p.lengthSq(); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += v[i] * v[j]; A[i][4] += v[i] * b } }
  for (let i = 0; i < 4; i++) { let m = i; for (let k = i + 1; k < 4; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k; [A[i], A[m]] = [A[m], A[i]]; for (let k = 0; k < 4; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 5; j++) A[k][j] -= f * A[i][j] } } const c = new Vector3(A[0][4] / A[0][0], A[1][4] / A[1][1], A[2][4] / A[2][2]); return { c, r: Math.sqrt(A[3][4] / A[3][3] + c.lengthSq()) }
}
/** Finds eyes and mouth. eyes: the eyeball piece. mouth: its middle and half width, known per head. */
export function landmarks(eyes, mouth) { const l = [], r = [], v = new Vector3(); for (let i = 0; i < eyes.n; i++) { v.fromArray(eyes.pos, i * 3); (v.x > 0 ? l : r).push(v.clone()) } return { l: ball(l), r: ball(r), mouth } }
export const MOUTH = { m: { y: 1.623, z: 0.088, w: 0.027, chin: 1.577 }, f: { y: 1.5845, z: 0.086, w: 0.0245, chin: 1.54 } }

/** Adds the face bones to a skeleton. */
export function faceRig(rig, L) {
  const head = rig.bone('head'), inv = head.wq.clone().invert(), at = (n, p) => ({ name: n, parent: 'head', p: p.clone().sub(head.wp).applyQuaternion(inv), q: inv.clone() }), mid = L.l.c.clone().add(L.r.c).multiplyScalar(0.5), m = L.mouth
  return new Rig(rig.name, [...rig.bones.map((b) => ({ name: b.name, parent: b.parent, p: b.p, q: b.q })), at('eye_l', L.l.c), at('eye_r', L.r.c), at('lids', mid), at('jaw', new Vector3(0, m.y - 0.004, -0.012)), at('brow_l', new Vector3(L.l.c.x, L.l.c.y + 0.02, 0)), at('brow_r', new Vector3(L.r.c.x, L.r.c.y + 0.02, 0)), at('mouth_l', new Vector3(m.w, m.y, 0)), at('mouth_r', new Vector3(-m.w, m.y, 0))])
}
/** Gives a head piece to the face bones. kind: 'skin', 'eyes', 'brows', 'beard', or 'stay'. */
export function faceWeights(g, rig, L, kind) {
  const ix = Object.fromEntries([...FACE, 'head'].map((n) => [n, rig.index.get(n)])), v = new Vector3(), m = L.mouth, up = rig.bone('head').wp.y - 0.02
  if (kind === 'stay') return g
  // lashes are pieces of their own that go with the lid; the rest of the brow piece goes with the brow
  const lash = kind === 'brows' ? lashes(g, L) : null
  for (let i = 0; i < g.n; i++) {
    v.fromArray(g.pos, i * 3); if (v.y < up - 0.06) continue; const side = v.x > 0 ? 'l' : 'r', E = L[side], w = {}
    if (kind === 'eyes') { setWeights(g, i, new Map([[ix['eye_' + side], 1]])); continue }
    const d = v.distanceTo(E.c), dy = v.y - E.c.y, dz = v.z - E.c.z, el = Math.atan2(dy, dz) * 57.3, r = E.r, ny = g.nrm[i * 3 + 1]
    // upper lid: skin close to the eyeball above its middle, fading towards the brow
    if (dz > -r * 0.6 && Math.abs(v.x - E.c.x) < r * 1.75) { const near = 1 - smooth(r * 1.22, r * 1.7, d); w.lids = near * smooth(3, 9, el) * (1 - smooth(58, 88, el)) }
    if (kind === 'brows') { w.lids = lash[i] ? 1 : 0; w['brow_' + side] = lash[i] ? 0 : 1 }
    else if (kind === 'skin') { const bx = (v.x - E.c.x) / 0.03, by = (v.y - (E.c.y + 0.021)) / 0.013; if (v.z > 0.02) w['brow_' + side] = 0.75 * Math.exp(-(bx * bx * 0.6 + by * by)) * (1 - (w.lids ?? 0)) }
    // jaw: everything below the line of the mouth; at the lips the side a face looks to decides
    const front = smooth(-0.045, 0.045, v.z), ax = Math.abs(v.x), lip = ax < m.w * 1.05 && v.z > m.z - 0.035; let below = lip ? 1 - smooth(m.y - 0.0012, m.y + 0.0012, v.y) : 1 - smooth(m.y - 0.022, m.y + 0.012, v.y)
    if (lip && Math.abs(v.y - m.y) < 0.0065 && kind === 'skin') below = ny > 0.05 ? 1 : ny < -0.05 ? 0 : below
    if (lip) { const t = smooth(m.y - 0.024, m.y - 0.005, v.y); below *= 1 - t + t * (0.32 + 0.68 * Math.sqrt(Math.max(0, 1 - (ax / (m.w * 1.03)) ** 2))) }
    const neck = smooth(m.chin - 0.035, m.chin - 0.006, v.y + Math.max(0, v.z - 0.02) * 0.5); w.jaw = below * front * neck
    { const cx = (ax - m.w) / 0.0135, cy = (v.y - m.y) / 0.012; if (v.z > 0.03) w['mouth_' + side] = 0.85 * Math.exp(-(cx * cx + cy * cy)) }
    const s = Object.values(w).reduce((a, b) => a + (b || 0), 0); if (s < 0.004) continue
    const k = s > 1 ? 1 / s : 1, sum = new Map(); for (let c = 0; c < 4; c++) if (g.wgt[i * 4 + c] > 0) sum.set(g.jnt[i * 4 + c], (sum.get(g.jnt[i * 4 + c]) ?? 0) + g.wgt[i * 4 + c] * (1 - s * k)); for (const [n, x] of Object.entries(w)) if (x > 0.004) sum.set(ix[n], (sum.get(ix[n]) ?? 0) + x * k); setWeights(g, i, sum)
  }
  return g
}

/** Marks the vertices of lashes and eye lines. */
export function lashes(g, L) { const gr = g.groups(true), top = new Float64Array(gr.count).fill(-9), out = new Uint8Array(g.n), each = (fn) => { for (let t = 0; t < g.idx.length; t++) fn(gr.of[(t / 3) | 0], g.idx[t]) }; each((c, v) => { top[c] = Math.max(top[c], g.pos[v * 3 + 1]) }); each((c, v) => { if (top[c] < L.l.c.y + L.l.r * 1.15) out[v] = 1 }); return out }
/** Two small rows of teeth inside the mouth. uv: a plain spot in the picture. */
export function teeth(rig, L, uv, color) {
  const m = L.mouth, seg = 8, rows = []; for (const [bone, y0, y1, w, back] of [['head', 0.0036, -0.0034, 0.0215, 0.0085], ['jaw', -0.001, -0.0044, 0.0185, 0.0105]]) { const g = new Geo((seg + 1) * 2, seg * 2); for (let i = 0; i <= seg; i++) { const x = (i / seg * 2 - 1) * w, z = m.z - back - (x / w) ** 2 * 0.009; [y0, y1].forEach((y, k) => { const v = i * 2 + k; g.pos.set([x, m.y + y, z], v * 3); g.nrm.set(new Vector3(x / w * 0.7, 0, 1).normalize().toArray(), v * 3); g.uv.set(uv, v * 2); g.col.set(color, v * 3); g.jnt[v * 4] = rig.index.get(bone); g.wgt[v * 4] = 1 }); if (i < seg) g.idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6) } rows.push(g) }
  return Geo.merge(rows)
}

// ---- expressions ----
const D = Math.PI / 180
/** Turns of every face bone for a set of named amounts, in degrees where it matters. */
export function pose(e) {
  const { lids = 0, jaw = 0, brow = 0, tilt = 0, smile = 0, wide = 0, lookX = 0, lookY = 0 } = e
  return { lids: [lids * 38, 0, 0], jaw: [jaw * 17, 0, 0], eye_l: [-lookY * 18, lookX * 24, 0], eye_r: [-lookY * 18, lookX * 24, 0], brow_l: [-brow * 4.6, 0, -tilt * 13], brow_r: [-brow * 4.6, 0, tilt * 13], mouth_l: [-smile * 6.5, wide * 6 + Math.max(0, smile) * 3, 0], mouth_r: [-smile * 6.5, -wide * 6 - Math.max(0, smile) * 3, 0] }
}
const N = (t, s) => { const f = (i) => { const x = Math.sin((i + s * 17.3) * 127.1) * 43758.5453; return x - Math.floor(x) }, i = Math.floor(t), k = t - i; return f(i) + (f(i + 1) - f(i)) * k * k * (3 - 2 * k) }
const blink = (t, ...at) => at.reduce((s, a) => { const x = t - a; return Math.max(s, x < 0 || x > 0.26 ? 0 : x < 0.08 ? x / 0.08 : x < 0.13 ? 1 : 1 - (x - 0.13) / 0.13) }, 0)
const jump = (t, list) => { let v = list[list.length - 1][1]; for (const [a, x] of list) if (t >= a) v = x; return v }
/** Every face the moves ask for: seconds, loop, and amounts over time. */
export const FACES = {
  calm: [6, true, (t) => ({ lids: blink(t, 0.7, 3.1, 3.42, 5.2), lookX: jump(t, [[0, 0], [1.6, 0.5], [2.5, 0], [4.1, -0.45], [4.9, 0]]), lookY: jump(t, [[0, 0], [4.1, -0.15], [4.9, 0]]), brow: 0.08 * N(t, 3) })],
  talk: [3.2, true, (t) => { const s = t * 6.2, a = Math.max(0, N(s, 1) * 1.25 - 0.3), f = Math.min(1, t / 0.15, (3.2 - t) / 0.15); return { jaw: a * 0.75 * f, wide: (N(s, 2) - 0.5) * 0.9 * f, smile: 0.15, lids: blink(t, 1.1, 2.6), brow: (0.5 * N(t * 1.5, 5) - 0.1) * f, lookX: jump(t, [[0, 0], [1.9, 0.25], [2.5, 0]]) } }],
  smile: [4, true, (t) => ({ smile: 1, wide: 0.7, lids: 0.12 + 0.88 * blink(t, 1.2, 3.1), brow: 0.35 })], joy: [2.4, true, (t) => ({ smile: 1.05, wide: 1, jaw: 0.5 + 0.12 * Math.sin(t * Math.PI * 2 / 0.8), lids: 0.18 + 0.82 * blink(t, 1.3), brow: 0.8 })],
  stern: [5, true, (t) => ({ brow: -0.75, tilt: -0.8, lids: 0.14 + 0.86 * blink(t, 2.3), smile: -0.3 })], rage: [1.6, true, (t) => ({ brow: -1, tilt: -1.3, jaw: 0.62 + 0.12 * Math.sin(t * Math.PI * 5), wide: 0.9, smile: -0.4, lids: 0.05 })],
  effort: [0.9, false, (t) => ({ brow: -0.8, tilt: -0.7, lids: 0.35, jaw: 0.14 * smooth(0, 0.2, t), wide: 0.9, smile: -0.2 })], shout: [1, false, (t) => { const k = smooth(0, 0.14, t) * (1 - smooth(0.55, 0.95, t)); return { brow: -0.9, tilt: -1 * k - 0.3, jaw: 0.95 * k, wide: 0.35 * k, lids: 0.1 } }],
  pain: [1.1, false, (t) => { const k = smooth(0, 0.07, t) * (1 - smooth(0.6, 1.05, t)); return { lids: 0.95 * k, brow: -0.7 * k, tilt: 0.7 * k, jaw: 0.4 * k, wide: k, smile: -0.7 * k } }], shock: [2, true, (t) => ({ lids: -0.22 + 1.1 * blink(t, 1.4), brow: 1.3, tilt: 0.45, jaw: 0.42 + 0.06 * Math.sin(t * Math.PI * 4), smile: -0.2 })],
  sad: [4, true, (t) => ({ tilt: 1.7, brow: 0.6, lids: 0.32 + 0.68 * blink(t, 1.5), smile: -1, lookY: -0.4 })], cry: [1.2, true, (t) => ({ tilt: 1.8, brow: 0.4, lids: 0.86 + 0.14 * Math.sin(t * Math.PI * 2 / 0.6), smile: -1.1, wide: 0.7, jaw: 0.28 + 0.16 * Math.sin(t * Math.PI * 2 / 0.4) })],
  laugh: [1, true, (t) => ({ smile: 1.1, wide: 1, jaw: 0.6 + 0.22 * Math.sin(t * Math.PI * 8), lids: 0.75, brow: 0.6 })], asleep: [2, true, () => ({ lids: 1 })], dazed: [2.4, true, (t) => ({ lids: 0.42 + 0.16 * Math.sin(t * Math.PI * 2 / 1.2), tilt: 0.8, brow: 0.6, jaw: 0.22, lookX: 0.6 * Math.sin(t * Math.PI * 2 / 1.2), lookY: 0.4 * Math.cos(t * Math.PI * 2 / 1.2) })],
  slack: [5, true, (t) => ({ jaw: 0.55 + 0.35 * N(t * 0.8, 7) * Math.min(1, t, 5 - t) + 0.5 * Math.max(0, N(t * 9, 2) - 0.8), lids: -0.1, brow: -0.5, tilt: 0.5, lookX: jump(t, [[0, 0], [1.3, 0.5], [1.5, 0], [3.4, -0.6], [3.6, 0]]) })], scream: [2.4, false, (t) => { const k = smooth(0, 0.18, t) * (1 - smooth(1.7, 2.3, t)); return { jaw: 0.4 + 1.75 * k + 0.12 * k * Math.sin(t * 60), brow: -1.2 * k, tilt: -1 * k, wide: 0.9 * k, lids: -0.3 * k } }], bite: [1, false, (t) => ({ jaw: 0.4 + 1.3 * smooth(0, 0.25, t) * (1 - smooth(0.38, 0.46, t)), brow: -1, tilt: -1, wide: 0.6 })],
  dead: [3, true, (t) => ({ jaw: 0.3 + 0.1 * Math.sin(t * Math.PI * 2 / 1.5), lids: 0.3, tilt: 0.3, lookY: 0.25 })], die: [1.4, false, (t) => { const k = smooth(0, 0.1, t); return { lids: 0.7 * k * (1 - smooth(0.25, 0.5, t)) + smooth(0.6, 1.2, t), brow: -0.5 * k * (1 - smooth(0.5, 1, t)), tilt: 0.8 * k * (1 - smooth(0.6, 1.2, t)), jaw: 0.5 * k * (1 - smooth(0.7, 1.3, t)) + 0.12 * smooth(0.7, 1.3, t) } }],
}
/** One expression as a take on the face bones. rest: a rig that has them. */
export function faceTake(name, rest) {
  const [dur, loop, fn] = FACES[name], fps = 30, n = Math.round(dur * fps) + 1, t = new Take('face_' + name, fps, n, { loop }), out = Object.fromEntries(FACE.map((b) => [b, new Float32Array(n * 4)])), q = new Quaternion(), e = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
  for (let f = 0; f < n; f++) { const p = pose(fn(loop && f === n - 1 ? 0 : f / fps)); for (const b of FACE) { const [x, y, z] = p[b]; q.setFromAxisAngle(Y, y * D).multiply(e.setFromAxisAngle(X, x * D)).multiply(e.setFromAxisAngle(Z, z * D)); rest.bone(b).q.clone().multiply(q).toArray(out[b], f * 4) } }
  for (const b of FACE) t.addRot(b, smoothSigns(out[b])); return t
}
