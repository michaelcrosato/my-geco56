// Geometry as plain arrays, and what the model pipeline does with it.
// A geo has one material: { mat, part, pos (3 per vertex), nor (3), uv (2), col (3, optional), sway (1, optional), idx }.
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

await MeshoptEncoder.ready; await MeshoptSimplifier.ready
const F = Float32Array, len = (x, y, z) => Math.hypot(x, y, z) || 1
export const count = (g) => g.pos.length / 3
export const tris = (gs) => gs.reduce((n, g) => n + g.idx.length / 3, 0)

// ---- matrices (column-major, like glTF) ----
export const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
export function multiply(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s } return o }
export const scaling = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]
export const translation = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
/** Turns by degrees about an axis: 'x', 'y' or 'z'. Yaw 90 turns +Z to +X. */
export function rotation(axis, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
  return axis === 'x' ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : axis === 'y' ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}
export const point = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
const det = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5])

/** Moves geometry by a matrix, in place. Mirrored matrices keep the faces the right way out. */
export function transform(g, m) {
  const n = count(g), d = det(m)
  // cofactors turn normals correctly under uneven scale
  const c = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]], s = Math.sign(d) || 1
  for (let i = 0; i < n; i++) {
    const p = point(m, [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]]); g.pos.set(p, i * 3)
    const x = g.nor[i * 3], y = g.nor[i * 3 + 1], z = g.nor[i * 3 + 2], a = (c[0] * x + c[1] * y + c[2] * z) * s, b = (c[3] * x + c[4] * y + c[5] * z) * s, e = (c[6] * x + c[7] * y + c[8] * z) * s, l = len(a, b, e)
    g.nor[i * 3] = a / l; g.nor[i * 3 + 1] = b / l; g.nor[i * 3 + 2] = e / l
  }
  if (d < 0) flip(g)
  return g
}
export function flip(g) { for (let i = 0; i < g.idx.length; i += 3) { const t = g.idx[i]; g.idx[i] = g.idx[i + 1]; g.idx[i + 1] = t } return g }
export const clone = (g) => ({ ...g, pos: g.pos.slice(), nor: g.nor.slice(), uv: g.uv?.slice(), col: g.col?.slice(), sway: g.sway?.slice(), idx: g.idx.slice() })
export function bounds(gs) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const g of gs) for (let i = 0; i < g.idx.length; i++) { const v = g.idx[i] * 3; for (let k = 0; k < 3; k++) { const x = g.pos[v + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x } }
  return { lo, hi, size: hi.map((h, k) => h - lo[k]), mid: hi.map((h, k) => (h + lo[k]) / 2) }
}
/** Joins geometry of one material into one. */
export function merge(gs) {
  if (gs.length === 1) return gs[0]
  const nv = gs.reduce((n, g) => n + count(g), 0), out = { ...gs[0], pos: new F(nv * 3), nor: new F(nv * 3), uv: new F(nv * 2), col: gs.some((g) => g.col) ? new F(nv * 3).fill(1) : null, sway: gs.some((g) => g.sway) ? new F(nv) : null, idx: new Uint32Array(gs.reduce((n, g) => n + g.idx.length, 0)) }
  let v = 0, i = 0
  for (const g of gs) { out.pos.set(g.pos, v * 3); out.nor.set(g.nor, v * 3); if (g.uv) out.uv.set(g.uv, v * 2); if (g.col) out.col.set(g.col, v * 3); if (g.sway) out.sway.set(g.sway, v); for (const x of g.idx) out.idx[i++] = x + v; v += count(g) }
  return out
}
/** Keeps only the vertices that the triangles use, in the order they are used. */
export function compact(g) {
  const map = new Int32Array(count(g)).fill(-1), order = []; const idx = new Uint32Array(g.idx.length)
  for (let i = 0; i < idx.length; i++) { const v = g.idx[i]; if (map[v] < 0) { map[v] = order.length; order.push(v) } idx[i] = map[v] }
  return pick(g, order, idx)
}
function pick(g, order, idx) {
  const take = (a, k) => { if (!a) return null; const o = new F(order.length * k); order.forEach((v, i) => { for (let j = 0; j < k; j++) o[i * k + j] = a[v * k + j] }); return o }
  return { ...g, pos: take(g.pos, 3), nor: take(g.nor, 3), uv: take(g.uv, 2), col: take(g.col, 3), sway: take(g.sway, 1), idx }
}
/** Joins vertices that are the same after rounding, and drops triangles with no area. */
export function weld(g, step = 1e-5) {
  const n = count(g), seen = new Map(), to = new Uint32Array(n), order = [], r = (x, s) => Math.round(x / s)
  for (let i = 0; i < n; i++) {
    let k = `${r(g.pos[i * 3], step)},${r(g.pos[i * 3 + 1], step)},${r(g.pos[i * 3 + 2], step)}|${r(g.nor[i * 3], 0.016)},${r(g.nor[i * 3 + 1], 0.016)},${r(g.nor[i * 3 + 2], 0.016)}`
    if (g.uv) k += `|${r(g.uv[i * 2], 2e-4)},${r(g.uv[i * 2 + 1], 2e-4)}`
    if (g.col) k += `|${r(g.col[i * 3], 0.004)},${r(g.col[i * 3 + 1], 0.004)},${r(g.col[i * 3 + 2], 0.004)}`
    if (g.sway) k += `|${r(g.sway[i], 0.004)}`
    let j = seen.get(k); if (j === undefined) { j = order.length; seen.set(k, j); order.push(i) } to[i] = j
  }
  const idx = [], w = pick(g, order, null), done = new Set()
  for (let i = 0; i < g.idx.length; i += 3) {
    const a = to[g.idx[i]], b = to[g.idx[i + 1]], c = to[g.idx[i + 2]]; if (a === b || b === c || a === c) continue
    const s = a < b ? (a < c ? [a, b, c] : [c, a, b]) : (b < c ? [b, c, a] : [c, a, b]), k = s.join(); if (done.has(k)) continue
    if (area(w.pos, a, b, c) < 1e-12) continue
    done.add(k); idx.push(a, b, c)
  }
  w.idx = Uint32Array.from(idx); return compact(w)
}
export function area(p, a, b, c) { const n = faceNormal(p, a, b, c); return Math.hypot(...n) / 2 }
export function faceNormal(p, a, b, c) {
  a *= 3; b *= 3; c *= 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
}
/** Groups triangles into pieces that hang together. Returns a piece number per triangle and the number of pieces. */
export function pieces(g, step = 1e-4) {
  const key = new Map(), ids = new Uint32Array(count(g)); for (let i = 0; i < ids.length; i++) { const k = `${Math.round(g.pos[i * 3] / step)},${Math.round(g.pos[i * 3 + 1] / step)},${Math.round(g.pos[i * 3 + 2] / step)}`; let j = key.get(k); if (j === undefined) key.set(k, j = key.size); ids[i] = j }
  const up = Uint32Array.from({ length: key.size }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x }
  for (let i = 0; i < g.idx.length; i += 3) { const a = find(ids[g.idx[i]]); up[find(ids[g.idx[i + 1]])] = a; up[find(ids[g.idx[i + 2]])] = a }
  const num = new Map(), of = new Uint32Array(g.idx.length / 3); for (let t = 0; t < of.length; t++) { const r = find(ids[g.idx[t * 3]]); let n = num.get(r); if (n === undefined) num.set(r, n = num.size); of[t] = n }
  return { of, n: num.size }
}
/** The triangles for which keep(t) is true, as their own geometry. */
export function subset(g, keep) { const idx = []; for (let t = 0; t < g.idx.length / 3; t++) if (keep(t)) idx.push(g.idx[t * 3], g.idx[t * 3 + 1], g.idx[t * 3 + 2]); return compact({ ...g, idx: Uint32Array.from(idx) }) }
/** New smooth normals; edges sharper than the angle (degrees) stay hard. */
export function smoothNormals(g, angle = 40) {
  const f = g.idx.length / 3, faces = [], at = new Map(), cos = Math.cos(angle * Math.PI / 180), key = (v) => `${Math.round(g.pos[v * 3] * 1e4)},${Math.round(g.pos[v * 3 + 1] * 1e4)},${Math.round(g.pos[v * 3 + 2] * 1e4)}`
  for (let t = 0; t < f; t++) { const n = faceNormal(g.pos, g.idx[t * 3], g.idx[t * 3 + 1], g.idx[t * 3 + 2]); faces.push(n); for (let k = 0; k < 3; k++) { const q = key(g.idx[t * 3 + k]); (at.get(q) ?? at.set(q, []).get(q)).push(t) } }
  const order = Array.from(g.idx), out = pick(g, order, Uint32Array.from({ length: g.idx.length }, (_, i) => i)), unit = faces.map((n) => { const l = len(...n); return [n[0] / l, n[1] / l, n[2] / l] })
  for (let i = 0; i < order.length; i++) { const t = Math.floor(i / 3), u = unit[t], s = [0, 0, 0]; for (const o of at.get(key(order[i]))) { const w = unit[o]; if (w[0] * u[0] + w[1] * u[1] + w[2] * u[2] >= cos) for (let k = 0; k < 3; k++) s[k] += faces[o][k] } const l = len(...s); out.nor.set([s[0] / l, s[1] / l, s[2] / l], i * 3) }
  return weld(out)
}

/** The part of a surface where a value that is given per vertex lies between lo and hi. */
export function between(g, value, lo, hi) {
  const out = { ...g, pos: [], nor: [], uv: [], col: null, sway: null, idx: [] }, n = count(g), v = Array.from({ length: n }, (_, i) => value(i)), at = (i) => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], g.uv[i * 2], g.uv[i * 2 + 1], v[i]]
  const cut = (poly, side, limit) => { const r = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], x = side * (a[8] - limit), y = side * (b[8] - limit); if (x >= 0) r.push(a); if ((x >= 0) !== (y >= 0)) { const t = x / (x - y); r.push(a.map((p, k) => p + (b[k] - p) * t)) } } return r }
  for (let t = 0; t < g.idx.length; t += 3) { let p = [at(g.idx[t]), at(g.idx[t + 1]), at(g.idx[t + 2])]; p = cut(p, 1, lo); if (p.length > 2) p = cut(p, -1, hi); if (p.length < 3) continue; const o = out.pos.length / 3; for (const q of p) { out.pos.push(q[0], q[1], q[2]); out.nor.push(q[3], q[4], q[5]); out.uv.push(q[6], q[7]) } for (let k = 2; k < p.length; k++) out.idx.push(o, o + k - 1, o + k) }
  return weld({ ...out, pos: F.from(out.pos), nor: F.from(out.nor), uv: F.from(out.uv), idx: Uint32Array.from(out.idx) })
}

// ---- simpler versions ----
/** Vertices that must not move: where pieces of a kit meet, on the sides of its box. */
function locks(g, planes) {
  const lock = new Uint8Array(count(g)); if (planes) for (let i = 0; i < lock.length; i++) for (const [axis, at] of planes) if (Math.abs(g.pos[i * 3 + axis] - at) < 2e-3) lock[i] = 1
  return lock
}
/** A new index list with about target triangles over the same vertices, or as close as the error allows. error is a share of the model's size. */
export function simplify(g, target, error, { planes, size, border = true, hard = false, prune = true } = {}) {
  const n = count(g), at = new F(n * 9), w = g.uv ? 0.6 : 0
  for (let i = 0; i < n; i++) { at.set([g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], (g.uv?.[i * 2] ?? 0), (g.uv?.[i * 2 + 1] ?? 0), g.col?.[i * 3] ?? 1, g.col?.[i * 3 + 1] ?? 1, g.col?.[i * 3 + 2] ?? 1, g.sway?.[i] ?? 0], i * 9) }
  // a texture shift of 0.08 counts as much as the largest allowed error: trim sheets and palettes must not smear
  const lock = locks(g, planes), abs = error * size, u = w && Math.max(w, abs / 0.08), weights = [0.25, 0.25, 0.25, u, u, 0.5, 0.5, 0.5, 0.2]
  const flags = ['ErrorAbsolute', ...(prune ? ['Prune'] : []), ...(border ? ['LockBorder'] : [])], run = (k, f) => MeshoptSimplifier.simplifyWithAttributes(g.idx.slice(), g.pos, 3, at, 9, weights.map((v, i) => i === 3 || i === 4 ? v : v * k), lock, Math.max(3, Math.round(target) * 3), abs, f)
  let [best] = run(1, flags)
  if (hard && best.length / 3 > target * 1.25) { const [x] = run(0.5, ['ErrorAbsolute', ...(prune ? ['Prune'] : []), 'Permissive']); if (x.length < best.length) best = x }
  return best
}
/** How far a simpler version is from the original, in metres: 98 of 100 points of the original are closer than this. */
export function gap(g, idx, samples = 500) {
  const used = [...new Set(g.idx)], step = Math.max(1, used.length / samples), T = g.pos, off = []
  for (let s = 0; s < used.length; s += step) {
    const v = used[Math.floor(s)] * 3, px = T[v], py = T[v + 1], pz = T[v + 2]; let best = Infinity
    for (let i = 0; i < idx.length && best > 0; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; if (a === v || b === v || c === v) { best = 0; break }
      const ax = T[a], ay = T[a + 1], az = T[a + 2], ex = T[b] - ax, ey = T[b + 1] - ay, ez = T[b + 2] - az, fx = T[c] - ax, fy = T[c + 1] - ay, fz = T[c + 2] - az, dx = px - ax, dy = py - ay, dz = pz - az
      const e2 = ex * ex + ey * ey + ez * ez, f2 = fx * fx + fy * fy + fz * fz, ef = ex * fx + ey * fy + ez * fz, de = dx * ex + dy * ey + dz * ez, df = dx * fx + dy * fy + dz * fz, det = e2 * f2 - ef * ef; let u = det > 1e-16 ? (f2 * de - ef * df) / det : 0, w = det > 1e-16 ? (e2 * df - ef * de) / det : 0
      if (u < 0 || w < 0 || u + w > 1) { // the nearest point is on an edge
        const t1 = Math.max(0, Math.min(1, de / (e2 || 1))), t2 = Math.max(0, Math.min(1, df / (f2 || 1))), gx = fx - ex, gy = fy - ey, gz = fz - ez, g2 = gx * gx + gy * gy + gz * gz || 1, t3 = Math.max(0, Math.min(1, ((dx - ex) * gx + (dy - ey) * gy + (dz - ez) * gz) / g2))
        for (const [p, q] of [[t1, 0], [0, t2], [1 - t3, t3]]) { const x = dx - ex * p - fx * q, y = dy - ey * p - fy * q, z = dz - ez * p - fz * q, d = x * x + y * y + z * z; if (d < best) best = d }
        continue
      }
      const x = dx - ex * u - fx * w, y = dy - ey * u - fy * w, z = dz - ez * u - fz * w, d = x * x + y * y + z * z; if (d < best) best = d
    }
    off.push(Math.sqrt(best))
  }
  off.sort((x, y) => x - y); return off[Math.floor(off.length * 0.98)] ?? 0
}
/** Orders triangles for the vertex cache without renaming vertices. */
export function cacheOrder(idx) {
  const work = idx.slice(), [map] = MeshoptEncoder.reorderMesh(work, true, true), back = new Uint32Array(map.length); map.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from })
  return work.map((v) => back[v])
}
/** Orders vertices and triangles for size and speed. extra index lists over the same vertices are renamed too; vertices that only they use come last. */
export function reorder(g, extra = []) {
  const idx = g.idx.slice(), [map, unique] = MeshoptEncoder.reorderMesh(idx, true, true), to = new Uint32Array(count(g)).fill(0xffffffff), order = new Array(unique); map.forEach((t, from) => { to[from] = t; if (t !== 0xffffffff) order[t] = from })
  for (const x of extra) for (const v of x) if (to[v] === 0xffffffff) { to[v] = order.length; order.push(v) }
  return { geo: pick(g, order, idx), extra: extra.map((x) => x.map((v) => to[v])) }
}

// ---- rays: which faces can be seen, how much sky a point sees ----
export class Rays {
  constructor(gs) {
    let n = 0; for (const g of gs) n += g.idx.length / 3
    this.tri = new F(n * 9); this.owner = new Uint16Array(n); let t = 0
    gs.forEach((g, o) => { for (let i = 0; i < g.idx.length; i += 3, t++) { for (let k = 0; k < 3; k++) this.tri.set(g.pos.subarray(g.idx[i + k] * 3, g.idx[i + k] * 3 + 3), t * 9 + k * 3); this.owner[t] = o } })
    this.order = Uint32Array.from({ length: n }, (_, i) => i); this.nodes = []; if (n) this.split(0, n)
  }
  split(from, to) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], T = this.tri, O = this.order
    for (let i = from; i < to; i++) for (let k = 0; k < 9; k++) { const v = T[O[i] * 9 + k], a = k % 3; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v }
    const me = this.nodes.push({ lo, hi, from, to, a: -1, b: -1 }) - 1; if (to - from <= 4) return me
    const s = hi.map((h, k) => h - lo[k]), ax = s[0] > s[1] ? (s[0] > s[2] ? 0 : 2) : s[1] > s[2] ? 1 : 2, mid = (t) => T[t * 9 + ax] + T[t * 9 + 3 + ax] + T[t * 9 + 6 + ax]
    O.subarray(from, to).sort((x, y) => mid(x) - mid(y)); const m = (from + to) >> 1
    this.nodes[me].a = this.split(from, m); this.nodes[me].b = this.split(m, to); return me
  }
  /** The nearest hit: { t, tri, front }, or null. Give any = true to stop at the first one. */
  cast(ox, oy, oz, dx, dy, dz, max = Infinity, any = false) {
    if (!this.nodes.length) return null
    const T = this.tri, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz, stack = [0]; let best = max, hit = null
    while (stack.length) {
      const n = this.nodes[stack.pop()], x1 = (n.lo[0] - ox) * ix, x2 = (n.hi[0] - ox) * ix, y1 = (n.lo[1] - oy) * iy, y2 = (n.hi[1] - oy) * iy, z1 = (n.lo[2] - oz) * iz, z2 = (n.hi[2] - oz) * iz
      const near = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2)), far = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2)); if (far < 0 || near > far || near > best) continue
      if (n.a >= 0) { stack.push(n.a, n.b); continue }
      for (let i = n.from; i < n.to; i++) {
        const t = this.order[i], q = t * 9, ax = T[q], ay = T[q + 1], az = T[q + 2], e1x = T[q + 3] - ax, e1y = T[q + 4] - ay, e1z = T[q + 5] - az, e2x = T[q + 6] - ax, e2y = T[q + 7] - ay, e2z = T[q + 8] - az
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, d = e1x * px + e1y * py + e1z * pz; if (Math.abs(d) < 1e-14) continue
        const inv = 1 / d, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue
        const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, v = (dx * rx + dy * ry + dz * rz) * inv; if (v < 0 || u + v > 1) continue
        const w = (e2x * rx + e2y * ry + e2z * rz) * inv; if (w > 1e-5 && w < best) { best = w; hit = { t: w, tri: t, front: d > 0 }; if (any) return hit }
      }
    }
    return hit
  }
}
/** Evenly spread directions. */
export const sphere = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; return [Math.cos(a) * r, y, Math.sin(a) * r] })
/** For each geo, the share of what can be seen of it from outside that is the back of a face. */
export function backs(gs, below = false) {
  const rays = new Rays(gs), b = bounds(gs), r = Math.hypot(...b.size) / 2, seen = gs.map(() => [0, 0]), dirs = sphere(64).filter((d) => below || d[1] > -0.35)
  for (const d of dirs) {
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], l = len(...u), a = u.map((x) => x / l), v = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]
    for (let i = 0; i < 100; i++) {
      const s = ((i % 10) + 0.5) / 5 - 1, t = (Math.floor(i / 10) + 0.5) / 5 - 1, o = [0, 1, 2].map((k) => b.mid[k] + d[k] * r * 2.2 + a[k] * s * r + v[k] * t * r), h = rays.cast(o[0], o[1], o[2], -d[0], -d[1], -d[2])
      if (h) seen[rays.owner[h.tri]][h.front ? 0 : 1]++
    }
  }
  return seen.map(([f, k]) => f + k ? k / (f + k) : 0)
}
