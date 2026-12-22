// Clothes and gear nobody drew: turned, bent and lifted off the body surface, painted with patches of the outfits' own pictures.
import { Quaternion, Vector3 } from 'three'
import { Geo, setWeights } from './geo.mjs'
import { BODY, R, REGIONS } from './people.mjs'
import { UNI } from './src.mjs'
import { WEAR } from './wear.mjs'
const V = (...a) => new Vector3(...a), TAU = Math.PI * 2, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, bi = (n) => UNI.index.get(n)
/** Plain areas inside the pictures: [set, u0, v0, u1, v1]. */
export const PATCH = { linen: ['peasant', 0.165, 0.475, 0.43, 0.645], folds: ['peasant', 0.47, 0.665, 0.583, 0.955], white: ['peasant', 0.765, 0.13, 0.885, 0.275], leather: ['peasant', 0.575, 0.375, 0.685, 0.69], cloth: ['ranger', 0.305, 0.735, 0.505, 0.965], hide: ['ranger', 0.12, 0.53, 0.28, 0.66], quilt: ['ranger', 0.3, 0.035, 0.45, 0.08], steel: ['ranger', 0.685, 0.125, 0.742, 0.205] }

for (const [n, [x, y, z]] of Object.entries(WEAR)) PATCH[n] = ['wear', (x + 4) / 1024, (y + 4) / 1024, (x + z - 4) / 1024, (y + z - 4) / 1024]

/** A grid of points. fn(u, v) gives a position; u runs around, v along. */
export function grid(nu, nv, fn, { closed = false, flip = false } = {}) {
  const g = new Geo((nu + 1) * (nv + 1), nu * nv * 2); let t = 0
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * (nu + 1) + i, p = fn(closed && i === nu ? 0 : i / nu, j / nv); g.pos.set([p.x, p.y, p.z], k * 3); g.uv.set([i / nu, j / nv], k * 2) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; g.idx.set(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c], t); t += 6 } g.normals(); return g
}
/** Turned on a lathe: profile [[radius, y], …] from the outside top going down or the other way round. squash makes it an ellipse; lift(angle, k) bends it. */
export function lathe(profile, seg = 28, { squash = [1, 1], at = V(0, 0, 0), lift, sharp = false, flip = false } = {}) {
  const pts = []; for (let i = 0; i < profile.length; i++) { pts.push(profile[i]); if (sharp && i && i < profile.length - 1) pts.push(profile[i]) } const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = len[len.length - 1] || 1
  const g = grid(seg, pts.length - 1, (u, v) => { const j = Math.round(v * (pts.length - 1)), [r, y] = pts[j], a = u * TAU, p = V(Math.sin(a) * r * squash[0], y, Math.cos(a) * r * squash[1]); if (lift) lift(p, a, r); return p.add(at) }, { closed: true, flip }); for (let j = 0; j < pts.length; j++) for (let i = 0; i <= seg; i++) g.uv[(j * (seg + 1) + i) * 2 + 1] = len[j] / L; let out = 0; for (let i = 0; i < g.n; i++) out += g.nrm[i * 3] * (g.pos[i * 3] - at.x) + g.nrm[i * 3 + 2] * (g.pos[i * 3 + 2] - at.z); if (out < 0) { for (let t = 0; t < g.idx.length; t += 3) { const x = g.idx[t]; g.idx[t] = g.idx[t + 1]; g.idx[t + 1] = x } g.normals() } return g // the outside faces out
}
/** Joins several into one without sharing normals. */
export const join = (...l) => Geo.merge(l.flat())
/** Hangs a thing on bones: a name, or fn(position) → { bone: weight }. */
export function bind(g, to) { const v = V(); for (let i = 0; i < g.n; i++) { const w = typeof to === 'string' ? { [to]: 1 } : to(v.fromArray(g.pos, i * 3)); setWeights(g, i, new Map(Object.entries(w).filter(([, x]) => x > 0.003).map(([n, x]) => [bi(n), x]))) } return g }
/** Paints with a patch of an outfit picture. Coordinates 0..1 of the piece are spread over it. */
export function patch(g, name, region, { turn = false, area = [0, 0, 1, 1], shade, scale } = {}) {
  const [set, a, b, c, d] = PATCH[name], [x0, y0, x1, y1] = area; let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < g.n; i++) for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], g.uv[i * 2 + k]); hi[k] = Math.max(hi[k], g.uv[i * 2 + k]) }
  for (let i = 0; i < g.n; i++) { let u = (g.uv[i * 2] - lo[0]) / (hi[0] - lo[0] || 1), v = (g.uv[i * 2 + 1] - lo[1]) / (hi[1] - lo[1] || 1); if (scale) { u = g.uv[i * 2] / scale[0]; v = g.uv[i * 2 + 1] / scale[1]; const m = (x) => { const t = x - 2 * Math.floor(x / 2); return t > 1 ? 2 - t : t }; u = m(u); v = m(v) } if (turn) [u, v] = [v, 1 - u]; g.uv[i * 2] = a + (c - a) * (x0 + (x1 - x0) * u); g.uv[i * 2 + 1] = b + (d - b) * (y0 + (y1 - y0) * v); if (shade) { const s = shade(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], i); for (let k = 0; k < 3; k++) g.col[i * 3 + k] *= s } } g.reg.fill(R[region]); g.set = set; return g
}
/** Laplacian smoothing across texture seams; keep(i) holds vertices still. */
export function relax(g, times, k = 0.5, keep, w = g.weld()) { const nb = new Map(); for (let t = 0; t < g.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = w[g.idx[t + e]], b = w[g.idx[t + (e + 1) % 3]]; (nb.get(a) ?? nb.set(a, new Set()).get(a)).add(b); (nb.get(b) ?? nb.set(b, new Set()).get(b)).add(a) } for (let n = 0; n < times; n++) { const p = g.pos.slice(); for (const [v, l] of nb) { if (keep?.(v)) continue; const m = [0, 0, 0]; for (const u of l) for (let c = 0; c < 3; c++) m[c] += p[u * 3 + c] / l.size; for (let c = 0; c < 3; c++) g.pos[v * 3 + c] = p[v * 3 + c] + (m[c] - p[v * 3 + c]) * k } for (let i = 0; i < g.n; i++) if (w[i] !== i) for (let c = 0; c < 3; c++) g.pos[i * 3 + c] = g.pos[w[i] * 3 + c] } return g }
/** Vertices on an open edge (after welding). */
export function rim(g) { const w = g.weld(), e = new Map(); for (let t = 0; t < g.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = w[g.idx[t + k]], b = w[g.idx[t + (k + 1) % 3]], key = a < b ? a * 1e6 + b : b * 1e6 + a; e.set(key, (e.get(key) ?? 0) + 1) } const s = new Set(); for (const [k, n] of e) if (n === 1) { s.add(Math.floor(k / 1e6)); s.add(k % 1e6) } return { set: s, weld: w } }
const boneIx = (re) => new Set(UNI.bones.map((b, i) => re.test(b.name) ? i : -1).filter((i) => i >= 0))
const LIMBS = [/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_l$/, /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_r$/, /^(thigh|calf|foot|ball)_l$/, /^(thigh|calf|foot|ball)_r$/].map(boneIx)
/** Copies vertices so that triangles of different charts share none, and unwraps every chart around its own limb. */
export function unwrap(g, body) {
  const ch = new Uint8Array(g.tris); for (let t = 0; t < g.tris; t++) { const n = [0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { const v = g.idx[t * 3 + k], w = LIMBS.map((s) => g.weight(v, s)), m = Math.max(...w); n[m > 0.55 ? w.indexOf(m) + 1 : 0]++ } ch[t] = n.indexOf(Math.max(...n)) }
  const map = new Map(), ord = [], idx = new Uint32Array(g.idx.length); for (let i = 0; i < idx.length; i++) { const v = g.idx[i], c = ch[(i / 3) | 0], k = v * 8 + c; let n = map.get(k); if (n === undefined) { map.set(k, n = ord.length); ord.push([v, c]) } idx[i] = n } const o = pickCopies(g, ord.map((x) => x[0]), idx)
  const at = (n) => body.bone(n).wp, span = [[1.55, 0.95], [0, 0], [0, 0], [0, 0], [0, 0]]; void span
  for (let i = 0; i < o.n; i++) { const c = ord[i][1], x = o.pos[i * 3], y = o.pos[i * 3 + 1], z = o.pos[i * 3 + 2]; let u, v; if (c === 0) { u = Math.atan2(x, z + 0.02) / TAU + 0.5; v = 1.56 - y } else if (c < 3) { const a = at(c === 1 ? 'upperarm_l' : 'upperarm_r'); u = Math.atan2(z - a.z, y - a.y) / TAU + 0.5; v = Math.abs(x) - Math.abs(a.x) + 0.06 } else { const s = c === 3 ? 'l' : 'r', a = at('thigh_' + s), k = at('calf_' + s), f = at('foot_' + s), lerp = y > k.y ? (a.y - y) / (a.y - k.y) : 1 + (k.y - y) / (k.y - f.y), p = lerp < 1 ? a.clone().lerp(k, Math.max(0, lerp)) : k.clone().lerp(f, Math.min(1, lerp - 1)); u = Math.atan2((x - p.x) * (s === 'l' ? 1 : -1), z - p.z) / TAU + 0.5; v = 1.02 - y } o.uv[i * 2] = u; o.uv[i * 2 + 1] = v } o.chart = Uint8Array.from(ord, (x) => x[1]); return unseam(o)
}
function pickCopies(g, order, idx) { const o = new Geo(); o.n = order.length; for (const key of ['pos', 'nrm', 'uv', 'jnt', 'wgt', 'col', 'reg']) { const s = g[key].length / g.n, a = new g[key].constructor(o.n * s); order.forEach((v, i) => { for (let c = 0; c < s; c++) a[i * s + c] = g[key][v * s + c] }); o[key] = a } o.idx = idx; return o }
/** Splits triangles that would stretch right across an unwrapped seam. */
function unseam(g) { const idx = g.idx.slice(), map = new Map(), order = Array.from({ length: g.n }, (_, i) => i), up = []; for (let t = 0; t < idx.length; t += 3) { const u = [0, 1, 2].map((k) => g.uv[idx[t + k] * 2]); if (Math.max(...u) - Math.min(...u) < 0.5) continue; for (let k = 0; k < 3; k++) if (u[k] < 0.5) { const v = idx[t + k]; if (!map.has(v)) { map.set(v, order.length); up.push(order.length); order.push(v) } idx[t + k] = map.get(v) } } const o = pickCopies(g, order, idx); for (const i of up) o.uv[i * 2] += 1; o.chart = Uint8Array.from(order, (v) => g.chart?.[v] ?? 0); return o }
/** Gives open edges a hem that turns inward, so that cloth and plate look thick. */
export function hemmed(g, d) {
  if (!d) return g; const r = rim(g), e = [], count = new Map(), key = (a, b) => { const x = r.weld[a], y = r.weld[b]; return x < y ? x * 1e6 + y : y * 1e6 + x }; for (let t = 0; t < g.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = g.idx[t + k], b = g.idx[t + (k + 1) % 3], q = key(a, b); count.set(q, (count.get(q) ?? 0) + 1); e.push([a, b, q]) }
  const edges = e.filter((x) => count.get(x[2]) === 1), order = [], idx = new Uint32Array(edges.length * 6); edges.forEach(([a, b], j) => { order.push(a, b, a, b); idx.set([j * 4, j * 4 + 2, j * 4 + 1, j * 4 + 1, j * 4 + 2, j * 4 + 3], j * 6) }); if (!edges.length) return g; const h = pickCopies(g, order, idx); for (let i = 0; i < h.n; i++) if (i % 4 > 1) for (let c = 0; c < 3; c++) h.pos[i * 3 + c] -= g.nrm[order[i] * 3 + c] * d; h.normals(); const out = Geo.merge([g, h]); out.set = g.set; return out
}
/** Both sides and the edge of a sheet. */
export function thick(g, d) { const b = g.clone(); for (let i = 0; i < b.n; i++) for (let c = 0; c < 3; c++) { b.pos[i * 3 + c] -= g.nrm[i * 3 + c] * d; b.nrm[i * 3 + c] *= -1 } for (let t = 0; t < b.idx.length; t += 3) { const x = b.idx[t]; b.idx[t] = b.idx[t + 1]; b.idx[t + 1] = x } return Geo.merge([hemmed(g, d), b]) }
/** Cuts a mesh cleanly where fn(position) falls below zero. */
export function clip(g, fn) {
  const v = V(), f = new Float32Array(g.n); for (let i = 0; i < g.n; i++) f[i] = fn(v.fromArray(g.pos, i * 3)); const order = [], mix = [], map = new Map(), own = (a) => { let n = map.get(a); if (n === undefined) { map.set(a, n = order.length); order.push(a); mix.push(null) } return n }, cut = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let n = map.get(k); if (n === undefined) { const [x, y] = a < b ? [a, b] : [b, a]; map.set(k, n = order.length); order.push(x); mix.push([y, f[x] / (f[x] - f[y])]) } return n }, idx = []
  for (let t = 0; t < g.idx.length; t += 3) { const T = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], In = T.map((i) => f[i] >= 0), n = In.filter(Boolean).length; if (!n) continue; if (n === 3) { idx.push(...T.map(own)); continue } let k = In.indexOf(n === 1); const [a, b, c] = [T[k], T[(k + 1) % 3], T[(k + 2) % 3]]; if (n === 1) idx.push(own(a), cut(a, b), cut(a, c)); else { const p = cut(a, b), q = cut(a, c); idx.push(p, own(b), own(c), p, own(c), q) } }
  const o = pickCopies(g, order, Uint32Array.from(idx)); mix.forEach((m, i) => { if (!m) return; const [y, k] = m, x = order[i]; for (const [key, s] of [['pos', 3], ['nrm', 3], ['uv', 2], ['col', 3]]) for (let c = 0; c < s; c++) o[key][i * s + c] = g[key][x * s + c] * (1 - k) + g[key][y * s + c] * k; const w = new Map(); for (let c = 0; c < 4; c++) { w.set(g.jnt[x * 4 + c], (w.get(g.jnt[x * 4 + c]) ?? 0) + g.wgt[x * 4 + c] * (1 - k)); w.set(g.jnt[y * 4 + c], (w.get(g.jnt[y * 4 + c]) ?? 0) + g.wgt[y * 4 + c] * k) } setWeights(o, i, w) }); return o
}
/**
 * Cloth or plate lifted off the body: keep(p, i) chooses the skin it covers, off(p) how far it stands away. soft: how much muscle is smoothed out.
 */
export function shell(body, rig, keep, { off = () => 0.008, soft = 4, hem = 0.012, wrap, cuts = [], late = [] } = {}) {
  const v = V(), ok = new Uint8Array(body.n); for (let i = 0; i < body.n; i++) ok[i] = keep(v.fromArray(body.pos, i * 3), i) ? 1 : 0; let g = body.filter((t, a, b, c) => ok[a] && ok[b] && ok[c]); for (const c of cuts) g = clip(g, (p) => c(p) + 0.022); late = [...cuts, ...late]; g.col.fill(1); g.normals()
  const w = g.weld(), p0 = g.pos.slice(), n0 = g.nrm.slice(), sync = () => { for (let i = 0; i < g.n; i++) if (w[i] !== i) for (let c = 0; c < 3; c++) g.pos[i * 3 + c] = g.pos[w[i] * 3 + c] }, r0 = rim(g).set, held = (i) => r0.has(i)
  relax(g, soft, 0.5, held, w); g.normals(); const outside = (k) => { for (let i = 0; i < g.n; i++) { const o = i * 3, d = (g.pos[o] - p0[o]) * n0[o] + (g.pos[o + 1] - p0[o + 1]) * n0[o + 1] + (g.pos[o + 2] - p0[o + 2]) * n0[o + 2], want = off(v.fromArray(p0, o).clone(), i, g) * k; if (d < want) for (let c = 0; c < 3; c++) g.pos[o + c] += n0[o + c] * (want - d) } sync() } // never inside the body
  for (let i = 0; i < g.n; i++) { const d = off(v.fromArray(p0, i * 3).clone(), i, g); for (let c = 0; c < 3; c++) g.pos[i * 3 + c] += g.nrm[i * 3 + c] * d } sync(); if (wrap) { for (let i = 0; i < g.n; i++) { v.fromArray(g.pos, i * 3); wrap(v, i, g); v.toArray(g.pos, i * 3) } sync() } outside(0.85); relax(g, 3, 0.4, held, w); outside(0.75); for (const c of late) g = clip(g, c); g.normals(); return hemmed(unwrap(g, rig), hem)
}

/** Moves a body from one skeleton to another by shifting every joint. */
export function transfer(g, from, to, wide = 1) { const d = UNI.bones.map((b) => to.bone(b.name).wp.clone().sub(from.bone(b.name).wp)), v = V(); const out = g.clone(); out.warp((p, i) => { v.set(0, 0, 0); for (let c = 0; c < 4; c++) if (out.wgt[i * 4 + c]) v.addScaledVector(d[out.jnt[i * 4 + c]], out.wgt[i * 4 + c]); p.add(v); if (wide !== 1) { p.x *= 1; void 0 } }); return out }

/** The outline of a head at a height: half width, half depth and middle. */
export function headRing(head, y, band = 0.012) { let x = 0, z0 = 9, z1 = -9; for (let i = 0; i < head.n; i++) if (Math.abs(head.pos[i * 3 + 1] - y) < band) { const zz = head.pos[i * 3 + 2]; if (Math.abs(head.pos[i * 3]) > 0.075 && zz > -0.05 && zz < 0.01) { /* ears */ } x = Math.max(x, Math.abs(head.pos[i * 3])); z0 = Math.min(z0, zz); z1 = Math.max(z1, zz) } return { x, z: (z1 - z0) / 2, mid: (z0 + z1) / 2 } }
/** Presses hair under a hat: nothing above the band may stick out. */
export function tuck(hair, ring, y, room = 0.004, top = 9) { return hair.warp((p) => { const k = smooth(y - 0.025, y + 0.005, p.y); if (!k) return; const dx = p.x / (ring.x + room), dz = (p.z - ring.mid) / (ring.z + room), d = Math.hypot(dx, dz), up = Math.max(0, (p.y - y) / 0.1), lim = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, up * up))); if (d > lim) { p.x *= 1 + (lim / d - 1) * k; p.z = ring.mid + (p.z - ring.mid) * (1 + (lim / d - 1) * k) } if (p.y > top) p.y = top }) }
export { BODY, REGIONS, TAU, V, bi, boneIx, smooth, Quaternion }
