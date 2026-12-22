// Small modelling kit for things made from numbers: turned shapes, blocks, and soft shapes from a distance function.
import * as M from './mesh.mjs'
const geo = (pos, idx, nor) => ({ path: ['made'], mat: 'flat', pos: Float32Array.from(pos), nor: nor ? Float32Array.from(nor) : new Float32Array(pos.length), uv: new Float32Array(pos.length / 3 * 2), col: null, idx: Uint32Array.from(idx) })
/** Turns a line of [radius, height] points around the Y axis, from the bottom up. */
export function lathe(line, sides = 28, crease = 38) {
  const pos = [], idx = [], n = line.length; for (let s = 0; s <= sides; s++) { const a = s / sides * Math.PI * 2; for (const [r, y] of line) pos.push(Math.sin(a) * r, y, Math.cos(a) * r) }
  for (let s = 0; s < sides; s++) for (let k = 0; k < n - 1; k++) { const a = s * n + k, b = a + n; if (line[k][0] > 1e-6) idx.push(a, b, a + 1); if (line[k + 1][0] > 1e-6) idx.push(b, b + 1, a + 1) }
  return M.smoothNormals(geo(pos, idx), crease)
}
/** A closed solid between an outer and an inner ring, from angle a to b (degrees). */
export function arc(r0, r1, y0, y1, a, b, steps = 4) {
  const pos = [], idx = [], quad = (p, q, r, s) => { const o = pos.length / 3; for (const v of [p, q, r, s]) pos.push(...v); idx.push(o, o + 1, o + 2, o, o + 2, o + 3) }, at = (r, y, t) => [Math.sin(t) * r, y, Math.cos(t) * r], A = a * Math.PI / 180, B = b * Math.PI / 180
  for (let k = 0; k < steps; k++) { const t = A + (B - A) * k / steps, u = A + (B - A) * (k + 1) / steps; quad(at(r1, y0, t), at(r1, y0, u), at(r1, y1, u), at(r1, y1, t)); quad(at(r0, y0, u), at(r0, y0, t), at(r0, y1, t), at(r0, y1, u)); quad(at(r1, y1, t), at(r1, y1, u), at(r0, y1, u), at(r0, y1, t)); quad(at(r0, y0, t), at(r0, y0, u), at(r1, y0, u), at(r1, y0, t)) }
  quad(at(r0, y0, A), at(r1, y0, A), at(r1, y1, A), at(r0, y1, A)); quad(at(r1, y0, B), at(r0, y0, B), at(r0, y1, B), at(r1, y1, B)); return M.smoothNormals(geo(pos, idx), 38)
}
/** A box from corner to corner with chamfered edges. */
export function box([x0, y0, z0], [x1, y1, z1], c = 0) {
  const p = [], idx = [], mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], face = (q) => { const o = p.length / 3, n = M.faceNormal(Float32Array.from(q.flat()), 0, 1, 2), out = q[0][0] * n[0] + q[0][1] * n[1] + q[0][2] * n[2]; for (const v of out < 0 ? [...q].reverse() : q) p.push(...v.map((x, k) => x + mid[k])); for (let k = 2; k < q.length; k++) idx.push(o, o + k - 1, o + k) }, s = [-1, 1]
  for (const a of [0, 1, 2]) { const b = (a + 1) % 3, d = (a + 2) % 3, at = (i, j, k, i0, j0, k0) => { const v = [0, 0, 0]; v[a] = i * (h[a] - i0 * c); v[b] = j * (h[b] - j0 * c); v[d] = k * (h[d] - k0 * c); return v }
    for (const i of s) face([at(i, -1, -1, 0, 1, 1), at(i, 1, -1, 0, 1, 1), at(i, 1, 1, 0, 1, 1), at(i, -1, 1, 0, 1, 1)])
    if (c) for (const j of s) for (const k of s) face([at(-1, j, k, 1, 0, 1), at(1, j, k, 1, 0, 1), at(1, j, k, 1, 1, 0), at(-1, j, k, 1, 1, 0)]) }
  if (c) for (const i of s) for (const j of s) for (const k of s) face([[i * h[0], j * (h[1] - c), k * (h[2] - c)], [i * (h[0] - c), j * h[1], k * (h[2] - c)], [i * (h[0] - c), j * (h[1] - c), k * h[2]]])
  return M.smoothNormals(geo(p, idx), 20)
}
/** The surface where a distance function is zero (surface nets), cut down to about some triangles. */
export function solid(f, lo, hi, step, target) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / step) + 1), at = (i, j, k) => (k * n[1] + j) * n[0] + i, v = new Float32Array(n[0] * n[1] * n[2]), cell = new Int32Array(v.length).fill(-1), pos = [], nor = [], idx = [], P = (i, j, k) => [lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = f(...P(i, j, k))
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let s = [0, 0, 0], c = 0; const e = (a, b) => { const x = v[at(i + a[0], j + a[1], k + a[2])], y = v[at(i + b[0], j + b[1], k + b[2])]; if ((x < 0) !== (y < 0)) { const t = x / (x - y); for (let q = 0; q < 3; q++) s[q] += a[q] + (b[q] - a[q]) * t; c++ } }
    for (const a of [0, 1]) for (const b of [0, 1]) { e([0, a, b], [1, a, b]); e([a, 0, b], [a, 1, b]); e([a, b, 0], [a, b, 1]) }
    if (c) { const p = P(i + s[0] / c, j + s[1] / c, k + s[2] / c), h = step * 0.6, g = [f(p[0] + h, p[1], p[2]) - f(p[0] - h, p[1], p[2]), f(p[0], p[1] + h, p[2]) - f(p[0], p[1] - h, p[2]), f(p[0], p[1], p[2] + h) - f(p[0], p[1], p[2] - h)], l = Math.hypot(...g) || 1; cell[at(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...g.map((x) => x / l)) }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const x = v[at(i, j, k)] < 0, q = (a, b, c, d, flip) => { const w = [a, b, c, d].map((t) => cell[t]); if (w.some((t) => t < 0)) return; flip ? idx.push(w[0], w[2], w[1], w[0], w[3], w[2]) : idx.push(w[0], w[1], w[2], w[0], w[2], w[3]) }
    if (x !== v[at(i + 1, j, k)] < 0) q(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), !x); if (x !== v[at(i, j + 1, k)] < 0) q(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), !x); if (x !== v[at(i, j, k + 1)] < 0) q(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), !x)
  }
  const g = geo(pos, idx, nor); return target && idx.length / 3 > target ? M.compact({ ...g, idx: M.simplify(g, target, 0.004, { size: Math.max(...hi.map((h, k) => h - lo[k])), border: false }) }) : g
}
/** Distance to a closed outline [[x, y], …]: negative inside. */
export function outline(points, x, y) {
  let d = Infinity, s = 1; for (let i = 0, j = points.length - 1; i < points.length; j = i++) { const [ax, ay] = points[i], [bx, by] = points[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy); const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s } return s * Math.sqrt(d)
}
/** A smooth line through points, for outlines and turned shapes. */
export function curve(points, steps = 4, closed = false) {
  const n = points.length, out = [], P = (i) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < steps; k++) { const t = k / steps, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))) }
  if (!closed) out.push(points[n - 1]); return out
}
