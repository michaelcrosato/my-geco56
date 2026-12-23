// What the machines in ./bodies are made with: panels cut out of smooth shells, lathes, sweeps, pads and boxes.
// Metres, +Z is ahead, +Y up, +X the left side. Every piece knows its place in the shared picture (region), its part and its lamp.
import * as M from '../lib/mesh.mjs'
import { REGIONS, SIZE } from './atlas.mjs'

export const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: (a) => Math.hypot(...a), unit: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** A line through points [x, y], rounded where it bends (monotone, so it never swings over). */
export function curve(pts) {
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]))
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]))
  return (x) => { if (x <= pts[0][0]) return pts[0][1] + m[0] * (x - pts[0][0]); if (x >= pts[n - 1][0]) return pts[n - 1][1] + m[n - 1] * (x - pts[n - 1][0]); let i = 0; while (x > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1] }
}
/** What lies inside all of these distances, its edges rounded by r. */
export const both = (r, ...d) => { let m = -Infinity, s = 0; for (const x of d) { m = Math.max(m, x + r); if (x + r > 0) s += (x + r) ** 2 } return Math.min(m, 0) + Math.sqrt(s) - r }
/** What lies inside any of them, the inner corner filled by k. */
export const either = (k, a, b) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h) }

/** A closed smooth surface, given as a distance: below 0 is inside. */
export class Shell {
  constructor(f) { this.f = f }
  /** Where a line from outside meets it. */
  cast(o, d, far = 14) {
    const at = (t) => this.f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); let t = 0, v = at(0), best = [v, 0]
    for (let i = 0; i < 240 && t < far; i++) { if (v < best[0]) best = [v, t]; const s = Math.max(0.004, Math.min(0.25, v * 0.6)), n = at(t + s); if (n <= 0) { let a = t, b = t + s; for (let k = 0; k < 26; k++) { const c = (a + b) / 2; if (at(c) > 0) a = c; else b = c } return V.add(o, d, b) } t += s; v = n }
    return V.add(o, d, best[1]) // it passes by: the nearest place
  }
  normal(p, h = 0.003) { const f = this.f, [x, y, z] = p; return V.unit([f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)]) }
}
/** Ways to look at a shell: each turns flat (u, v) into a ray. roll: past b0 it bends round a corner of radius r whose middle lies at a. */
const roll = (t, b0, r, a) => { const q = r * Math.PI / 2; if (t <= b0) return [t, 9, 0, -1]; if (t < b0 + q) { const w = (t - b0) / r; return [b0 + 3 * Math.sin(w), a + 3 * Math.cos(w), -Math.sin(w), -Math.cos(w)] } return [9, a - (t - b0 - q), -1, 0] }
export const VIEW = {
  /** From the left. u is z, v climbs; above b0 it bends over the shoulder: past the bend, x = a - (v - b0 - r pi / 2). */
  side: (b0 = 99, r = 0.1, a = 0.7) => (u, v) => { const [y, x, dy, dx] = roll(v, b0, r, a); return [[x, y, u], [dx, dy, 0]] },
  top: (u, v) => [[u, 4, v], [0, -1, 0]], below: (u, v) => [[u, -1, v], [0, 1, 0]],
  /** From the front (way 1) or behind (-1). u is x, v is y; beyond b0 it bends round the corner to the side. lean: how much it looks down. */
  end: (way = 1, b0 = 99, r = 0.1, a = 2, lean = 0) => (u, v) => { const s = Math.sign(u) || 1, [x, z, dx, dz] = roll(Math.abs(u), b0, r, typeof a === 'function' ? a(v) : a); return [[x * s, v + lean * 9 * Math.abs(dz), z * way], V.unit([dx * s, -lean * Math.abs(dz), dz * way])] },
}

// ---- flat outlines
const turnOf = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1] } return a / 2 }
/** An outline from corners [u, v, radius]; long sides are cut into steps. */
export function outline(corners, step = 0.12, arc = 3) {
  const out = [], n = corners.length
  for (let i = 0; i < n; i++) {
    const b = corners[i], a = corners[(i + n - 1) % n], c = corners[(i + 1) % n], r = b[2] ?? 0; if (!r) { out.push([b[0], b[1]]); continue }
    const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), cos = clamp((u[0] * v[0] + u[1] * v[1]) / lu / lv, -1, 1), half = Math.acos(cos) / 2, t = Math.min(r / Math.tan(half), lu * 0.49, lv * 0.49), R = t * Math.tan(half)
    if (Math.PI - 2 * half < 0.06) { out.push([b[0], b[1]]); continue }
    const p = [b[0] + u[0] / lu * t, b[1] + u[1] / lu * t], q = [b[0] + v[0] / lv * t, b[1] + v[1] / lv * t], m = R / Math.sin(half), w = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv], lw = Math.hypot(...w), o = [b[0] + w[0] / lw * m, b[1] + w[1] / lw * m], k = Math.max(1, Math.round(arc * (Math.PI - 2 * half) / 1.57))
    let a0 = Math.atan2(p[1] - o[1], p[0] - o[0]), a1 = Math.atan2(q[1] - o[1], q[0] - o[0]); while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI
    for (let j = 0; j <= k; j++) { const x = a0 + (a1 - a0) * j / k; out.push([o[0] + Math.cos(x) * R, o[1] + Math.sin(x) * R]) }
  }
  const all = []; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-5) continue; const k = Math.max(1, Math.ceil(l / step - 0.3)); for (let j = 0; j < k; j++) all.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]) }
  return all
}
export const circle = (u, v, r, n, from = 0, to = 2 * Math.PI) => { const whole = Math.abs(to - from) > 6.28; return Array.from({ length: whole ? n : n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [u + Math.cos(a) * r, v + Math.sin(a) * r] }) }
/** The same outline, d further in (its own inside). */
export function inset(p, d) {
  const s = Math.sign(turnOf(p)), n = p.length; return p.map((b, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], e = [b[0] - a[0], b[1] - a[1]], f = [c[0] - b[0], c[1] - b[1]], le = Math.hypot(...e) || 1, lf = Math.hypot(...f) || 1, n1 = [-e[1] / le * s, e[0] / le * s], n2 = [-f[1] / lf * s, f[0] / lf * s], w = [n1[0] + n2[0], n1[1] + n2[1]], k = Math.max(0.5, (w[0] * n1[0] + w[1] * n1[1])); return [b[0] + w[0] / k * d, b[1] + w[1] / k * d] })
}
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const away = (p, x, y) => { let m = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)) } return m }

/** Which of these places in space are needed so that the line through them is off by less than tol, and no step longer than far. */
function needed(P, tol, far, closed) {
  const n = P.length, keep = new Uint8Array(n + 1), at = (i) => P[i % n], go = (a, b) => { const p = at(a), q = at(b), d = V.sub(q, p), l = V.len(d); let m = 0, w = -1; for (let i = a + 1; i < b; i++) { const e = V.sub(at(i), p), t = l > 1e-9 ? clamp(V.dot(e, d) / l / l) : 0, x = V.len(V.sub(e, V.mul(d, t))); if (x > m) { m = x; w = i } } if (m > tol || l > far && b - a > 1) { const c = m > tol ? w : (a + b) >> 1; keep[c % n] = 1; go(a, c); go(c, b) } }
  keep[0] = 1; if (!closed) { keep[n - 1] = 1; go(0, n - 1); return keep } let f = 0, m = 0; for (let i = 1; i < n; i++) { const x = V.len(V.sub(P[i], P[0])); if (x > m) { m = x; f = i } } keep[f] = 1; go(0, f); go(f, n); return keep
}
/** Triangles for an outline with holes and points inside: Delaunay, with every edge of the outlines kept. */
export function triangulate(loops, extra = []) {
  const P = loops.flat().concat(extra).map(([x, y], i) => [x + Math.sin(i * 12.9) * 8e-6, y + Math.sin(i * 78.2) * 8e-6]), n = P.length, big = 1e3
  P.push([-big, -big], [big, -big], [0, big]); let T = [[n, n + 1, n + 2]]
  const o = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
  const round = (t, p) => { const [a, b, c] = t.map((i) => [P[i][0] - p[0], P[i][1] - p[1]]), q = (v) => v[0] * v[0] + v[1] * v[1]; return q(a) * (b[0] * c[1] - c[0] * b[1]) - q(b) * (a[0] * c[1] - c[0] * a[1]) + q(c) * (a[0] * b[1] - b[0] * a[1]) > 0 }
  for (let i = 0; i < n; i++) {
    const keep = [], edge = new Map(); for (const t of T) if (round(t, P[i])) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (edge.has(b * 1e5 + a)) edge.delete(b * 1e5 + a); else edge.set(a * 1e5 + b, [a, b]) } else keep.push(t)
    for (const [a, b] of edge.values()) keep.push([a, b, i]); T = keep
  }
  const fill = (chain, a, b, out) => { if (!chain.length) return; let c = 0; for (let i = 1; i < chain.length; i++) if (round(o(a, b, chain[c]) > 0 ? [a, b, chain[c]] : [b, a, chain[c]], P[chain[i]])) c = i; out.push(o(a, b, chain[c]) > 0 ? [a, b, chain[c]] : [b, a, chain[c]]); fill(chain.slice(0, c), a, chain[c], out); fill(chain.slice(c + 1), chain[c], b, out) }
  let at = 0; for (const l of loops) { for (let i = 0; i < l.length; i++) {
    const a = at + i, b = at + (i + 1) % l.length; if (T.some((t) => t.includes(a) && t.includes(b))) continue
    const cross = (p, q) => p !== a && p !== b && q !== a && q !== b && o(a, b, p) * o(a, b, q) < 0 && o(p, q, a) * o(p, q, b) < 0, hit = T.filter((t) => cross(t[0], t[1]) || cross(t[1], t[2]) || cross(t[2], t[0])); if (!hit.length) continue
    const sides = [[], []], ids = new Set(hit.flat()); ids.delete(a); ids.delete(b); const rim = new Map(); for (const t of hit) for (let k = 0; k < 3; k++) { const p = t[k], q = t[(k + 1) % 3]; if (!hit.some((s) => s !== t && s.includes(p) && s.includes(q))) rim.set(p, q) }
    const walk = (from, to) => { const c = []; for (let p = rim.get(from), g = 0; p !== undefined && p !== to && g++ < 999; p = rim.get(p)) c.push(p); return c }; sides[0] = walk(b, a).reverse(); sides[1] = walk(a, b)
    const add = []; fill(sides[0], a, b, add); fill(sides[1], a, b, add); T = T.filter((t) => !hit.includes(t)).concat(add)
  } at += l.length }
  return T.filter((t) => { if (t.some((i) => i >= n) || Math.abs(o(...t)) < 1e-9) return false; const x = (P[t[0]][0] + P[t[1]][0] + P[t[2]][0]) / 3, y = (P[t[0]][1] + P[t[1]][1] + P[t[2]][1]) / 3; return inside(loops[0], x, y) && !loops.slice(1).some((h) => inside(h, x, y)) })
}

// ---- the bench
export class Bench {
  /** k: how fine, 1 near, 0.45 and 0.2 afar. */
  constructor(k = 1) { this.k = k; this.geos = []; this.now = { part: undefined, region: 'paint', lamp: 0, mat: 'motors/solid' }; this.m = M.identity(); this.flip = false; this.pivots = {} }
  /** Runs fn with other settings: { part, region, lamp, mat }. */
  with(o, fn) { const was = this.now; this.now = { ...was, ...o }; const r = fn(); this.now = was; return r }
  /** Runs fn in a place of its own; turns are degrees about x, y, z. */
  at(p, t, fn) { if (typeof t === 'function') { fn = t; t = [0, 0, 0] } const was = this.m; let m = M.translation(...p); for (const [i, a] of ['y', 'x', 'z'].map((a) => [{ x: 0, y: 1, z: 2 }[a], a])) if (t[i]) m = M.multiply(m, M.rotation(a, t[i])); this.m = M.multiply(was, m); const r = fn(); this.m = was; return r }
  /** Runs fn for the left side (1), then mirrored for the right one (-1). */
  pair(fn) { fn(1, 'l'); this.flip = !this.flip; fn(-1, 'r'); this.flip = !this.flip }
  part(name, at, parent) { this.pivots[name] = { at: this.flip ? [-at[0], at[1], at[2]] : at, parent }; return name }
  n(count, least = 3) { return Math.max(least, Math.round(count * (this.k >= 1 ? 1 : this.k > 0.3 ? 0.5 : 0.3))) }
  get fine() { return this.k >= 1 } get mid() { return this.k > 0.3 }
  add(pos, nor, uv, idx, o = {}) {
    if (!idx.length) return; const now = { ...this.now, ...o }, R = REGIONS[now.region]; if (!R) throw new Error(`there is no region ${now.region}`)
    let g = { pos: Float32Array.from(pos.flat()), nor: nor ? Float32Array.from(nor.flat()) : null, uv: new Float32Array(pos.length * 2), idx: Uint32Array.from(idx) }
    if (!g.nor) { g.nor = new Float32Array(g.pos.length); const s = M.smoothNormals({ ...g }, now.crease ?? 40); if (s?.pos) g = { ...g, ...s } }
    const n = g.pos.length / 3, e = 1.5 / SIZE, ux = R[0] / SIZE + e, uy = R[1] / SIZE + e, uw = R[2] / SIZE - 2 * e, uh = R[3] / SIZE - 2 * e
    for (let i = 0; i < n; i++) { const t = uv?.[i] ?? [0.5, 0.5]; g.uv[i * 2] = ux + clamp(t[0]) * uw; g.uv[i * 2 + 1] = uy + clamp(1 - t[1]) * uh }
    M.transform(g, this.m); if (this.flip) { for (let i = 0; i < n; i++) { g.pos[i * 3] *= -1; g.nor[i * 3] *= -1 } for (let i = 0; i < g.idx.length; i += 3) { const t = g.idx[i]; g.idx[i] = g.idx[i + 1]; g.idx[i + 1] = t } }
    g.edge = Float32Array.from({ length: n }, (_, i) => n === pos.length ? o.edge?.[i] ?? 0 : 0); g.lamp = now.lamp; g.part = now.part; g.mat = now.mat; g.r = now.region; g.dark = now.dark ?? 1; this.geos.push(g); return g
  }
  /** Rows of points as a skin. wrap: the rows close. */
  skin(rows, o = {}) {
    const n = rows[0].length, pos = [], uv = [], idx = [], L = rows.length; for (let i = 0; i < L; i++) for (let j = 0; j < n + (o.wrap ? 1 : 0); j++) { pos.push(rows[i][j % n]); uv.push(o.uv ? o.uv(j / (o.wrap ? n : n - 1), i / (L - 1), rows[i][j % n]) : [j / (o.wrap ? n : n - 1), i / (L - 1)]) }
    const w = n + (o.wrap ? 1 : 0); for (let i = 0; i < L - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; for (const t of [[a, b, d], [a, d, c]]) { const [p, q, r] = t.map((x) => pos[x]); if (V.len(V.cross(V.sub(q, p), V.sub(r, p))) > 1e-9) idx.push(...(o.back ? [t[0], t[2], t[1]] : t)) } }
    if (o.from) { let k = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]; k += V.dot(V.cross(V.sub(b, a), V.sub(c, a)), V.sub(a, o.from)) } if (k < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t } }
    // even normals across the seams: worked out on shared places
    const key = (p) => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`; if (o.crease) return this.add(pos, null, uv, idx, o)
    const sum = new Map(); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]], f = V.cross(V.sub(b, a), V.sub(c, a)); for (const p of [a, b, c]) { const k = key(p); sum.set(k, V.add(sum.get(k) ?? [0, 0, 0], f)) } }
    return this.add(pos, pos.map((p) => V.unit(sum.get(key(p)) ?? [0, 1, 0])), uv, idx, o)
  }
  /** Turned on the lathe about the y axis: profile [radius, height] from the bottom up, outside to the right. A third value 1 makes an edge there. flat: its picture lies flat on it. */
  lathe(profile, sides, o = {}) {
    const n = this.n(sides, 6), from = o.from ?? 0, to = o.to ?? 2 * Math.PI, runs = [[]]; for (const p of profile) { runs.at(-1).push(p); if (p[2]) runs.push([p]) } let R = 0; for (const p of profile) R = Math.max(R, p[0]); let H = 0; const all = []; for (let i = 0; i < profile.length; i++) { if (i) H += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]); all.push(H) }
    let k0 = 0; for (const r of runs) { if (r.length < 2) continue
      const pos = [], nor = [], uv = [], idx = [], w = n + 1, base = k0; k0 += r.length - 1
      r.forEach((p, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], t = (x, y) => { const d = [y[0] - x[0], y[1] - x[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l] }, u = t(a, p), v = t(p, b), q = i === 0 ? v : i === r.length - 1 ? u : [u[0] + v[0], u[1] + v[1]], l = Math.hypot(...q) || 1
        for (let j = 0; j <= n; j++) { const g = from + (to - from) * j / n, c = Math.cos(g), s = Math.sin(g); pos.push([p[0] * c, p[1], p[0] * s]); nor.push([q[0] / l * c, q[1] / l, q[0] / l * s]); uv.push(o.flat ? [0.5 + p[0] * c / R / 2 * (o.flat === true ? 1 : o.flat), 0.5 + p[0] * s / R / 2 * (o.flat === true ? 1 : o.flat)] : [((j / n) * (o.repeat ?? 1)) % 1.0001, all[base + i] / H]) } })
      if (o.each) { // the same piece of the picture on every step
        const P = [], N = [], U = [], I = []; for (let i = 0; i < r.length - 1; i++) for (let j = 0; j < n; j++) { const q = P.length, a = i * w + j; for (const [k, x, y] of [[a, 0, 0], [a + 1, 1, 0], [a + w, 0, 1], [a + w + 1, 1, 1]]) { P.push(pos[k]); N.push(nor[k]); const v = (i + y) / (r.length - 1); U.push([v, (x + j % (o.each === true ? 1 : o.each)) / (o.each === true ? 1 : o.each)]) } I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) }
        this.add(P, N, U, I, o); continue
      }
      for (let i = 0; i < r.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; if (r[i][0] > 1e-6) idx.push(a, c, b); if (r[i + 1][0] > 1e-6) idx.push(b, c, d) }
      this.add(pos, nor, uv, idx, o)
    }
  }
  /** A box with rounded edges, its middle at the origin. */
  box(w, h, d, r = 0.008, o = {}) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H.map((x) => x * 0.98)); if (!this.mid) r = 0; const pos = [], nor = [], uv = [], idx = [], id = new Map()
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const b = (ax + 1) % 3, c = (ax + 2) % 3, base = pos.length; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = H[ax] * s; p[b] = (H[b] - r) * i * s; p[c] = (H[c] - r) * j; n[ax] = s; id.set(`${ax}|${Math.sign(p[0])},${Math.sign(p[1])},${Math.sign(p[2])}`, pos.length); pos.push(p); nor.push(n); const q = [p[0] / w + 0.5, p[1] / h + 0.5, p[2] / d + 0.5]; uv.push(ax === 0 ? [q[2], q[1]] : ax === 1 ? [q[0], q[2]] : [q[0], q[1]]) } idx.push(base, base + 1, base + 2, base, base + 2, base + 3) }
    if (r > 0) { const S = [1, -1], g = (ax, s) => id.get(`${ax}|${s.join(',')}`), tri = (a, b, c) => { const f = V.cross(V.sub(pos[b], pos[a]), V.sub(pos[c], pos[a])), m = V.add(V.add(pos[a], pos[b]), pos[c]); idx.push(...(V.dot(f, m) > 0 ? [a, b, c] : [a, c, b])) }
      for (let ax = 0; ax < 3; ax++) { const b = (ax + 1) % 3, c = (ax + 2) % 3; for (const i of S) for (const j of S) { const s = (k) => { const v = [0, 0, 0]; v[ax] = k; v[b] = i; v[c] = j; return v }; const p = g(b, s(1)), q = g(b, s(-1)), u = g(c, s(1)), v = g(c, s(-1)); tri(p, q, u); tri(q, v, u) } }
      for (const i of S) for (const j of S) for (const k of S) tri(g(0, [i, j, k]), g(1, [i, j, k]), g(2, [i, j, k])) }
    return this.add(pos, nor, uv, idx, { ...o, edge: pos.map(() => 0.9) })
  }
  /** A stuffed pad: a box whose faces swell. seams: [across, along] stitched lines of the picture follow by themselves. */
  pad(w, h, d, o = {}) {
    const p = o.p ?? 5, seg = this.mid ? (this.fine ? Math.max(2, (o.seg ?? 5) - 2) : 2) : 1, H = [w / 2, h / 2, d / 2]
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) { const b = (ax + 1) % 3, c = (ax + 2) % 3, rows = []; for (let j = 0; j <= seg; j++) { const row = []; for (let i = 0; i <= seg; i++) { const q = [0, 0, 0], e = (t) => Math.sin((t / seg - 0.5) * Math.PI) ; q[ax] = s; q[b] = e(i) * s; q[c] = e(j); const l = (Math.abs(q[0]) ** p + Math.abs(q[1]) ** p + Math.abs(q[2]) ** p) ** (1 / p); const v = [q[0] / l * H[0], q[1] / l * H[1], q[2] / l * H[2]]; row.push(o.bend ? o.bend(v) : v) } rows.push(row) }
      this.skin(rows, { ...o, uv: (_u, _v, q) => { const t = [q[0] / w + 0.5, q[1] / h + 0.5, q[2] / d + 0.5]; return ax === 0 ? [t[2], t[1]] : ax === 1 ? [t[0], t[2]] : [t[0], t[1]] } }) }
  }
  /** A profile [across, out] carried along a path. normals: what is "out" at each point; without them it keeps upright. */
  sweep(path, profile, o = {}) {
    if (!this.fine && path.length > 6 && !o.keep) { const n = this.mid ? 2 : 4, p = path, q = o.normals; const take = (l) => l.filter((_, i) => i % n === 0 || (!o.closed && i === l.length - 1)); path = take(p); if (q) o = { ...o, normals: take(q) } }
    const n = path.length, rows = path.map((p, i) => { const a = path[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = V.unit(V.sub(b, a)); let up = o.normals?.[i] ?? o.up ?? (Math.abs(t[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]); const side = V.unit(V.cross(t, up)); up = V.unit(V.cross(side, t)); const k = 1; return profile.map(([x, y]) => V.add(V.add(p, side, x * k), up, y * k)) })
    if (o.closed) rows.push(rows[0]); const g = this.skin(rows.map((r) => r.slice().reverse()), { ...o, wrap: o.open !== true })
    if (!o.closed && o.caps !== false && profile.length > 2) for (const [r, s] of [[rows[0], 1], [rows.at(-1), 0]]) { const c = V.mul(r.reduce((x, y) => V.add(x, y), [0, 0, 0]), 1 / r.length), idx = []; for (let i = 0; i < r.length; i++) idx.push(...(s ? [i, (i + 1) % r.length, r.length] : [(i + 1) % r.length, i, r.length])); this.add([...r, c], null, null, idx, o) }
    return g
  }
  tube(path, r, sides = 8, o = {}) { const n = this.n(sides, 3), pts = o.round ? rounded(path, o.round, this.fine ? 4 : 2) : path; return this.sweep(pts, circle(0, 0, r, n), { keep: true, ...o }) }
  /** A flat piece cut from sheet or plank: outline in x and y, thick along z, edges broken by r. */
  plate(shape, thick, r = 0.003, o = {}) {
    if (turnOf(shape) < 0) shape = shape.slice().reverse(); const lo = [Math.min(...shape.map((p) => p[0])), Math.min(...shape.map((p) => p[1]))], hi = [Math.max(...shape.map((p) => p[0])), Math.max(...shape.map((p) => p[1]))], uv = (p) => [(p[0] - lo[0]) / (hi[0] - lo[0]), (p[1] - lo[1]) / (hi[1] - lo[1])], hs = o.holes ?? []
    const loops = [inset(shape, r), ...hs.map((h) => inset(turnOf(h) > 0 ? h : h.slice().reverse(), -r))], T = triangulate(loops), all = loops.flat()
    for (const s of [1, -1]) this.add(all.map((p) => [p[0], p[1], s * thick / 2]), all.map(() => [0, 0, s]), all.map(uv), T.flatMap((t) => s > 0 ? t : [t[0], t[2], t[1]]), o)
    ;[shape, ...hs.map((h) => turnOf(h) > 0 ? h.slice().reverse() : h)].forEach((l) => { const inn = inset(l, turnOf(l) > 0 ? r : -r), rows = [[inn, thick / 2], [l, thick / 2 - r], [l, r - thick / 2], [inn, -thick / 2]].map(([q, z]) => q.map((p) => [p[0], p[1], z])); this.skin(rows.reverse(), { ...o, wrap: true, crease: 30, uv: (_a, _b, p) => uv(p), edge: undefined }) })
  }

  /**
   * A panel of a shell: outline in the (u, v) of a view, with holes, its edges rolled in as sheet metal is.
   * gap: half the joint to its neighbours. hem: how deep the edge goes in. deep: lies this far under the shell. inner: a second skin that far inside, in another region.
   */
  panel(shell, view, shape, o = {}) {
    const holes = (o.holes ?? []).map((h) => turnOf(h) > 0 ? h.slice().reverse() : h); if (turnOf(shape) < 0) shape = shape.slice().reverse()
    const slim = (l) => { const k = needed(l.map((p) => { const [q, w] = view(p[0], p[1]); return shell.cast(q, w) }), o.tol ?? (this.fine ? 0.0018 : this.mid ? 0.008 : 0.03), this.fine ? 0.4 : 0.9, true), r = l.filter((_, i) => k[i]); return r.length < 3 ? l : r }; shape = slim(shape); for (let i = 0; i < holes.length; i++) holes[i] = slim(holes[i])
    const gap = o.gap ?? 0.003, bev = o.bevel ?? 0.0035, hem = o.hem ?? 0.018, deep = o.deep ?? 0, put = (p, d) => { const [q, w] = view(p[0], p[1]), a = shell.cast(q, w), n = shell.normal(a); return [V.add(a, n, -d - deep), n] }
    const g0 = this.fine ? 1.4 : this.mid ? 3 : 6, [gu, gv] = (typeof o.grid === 'number' ? [o.grid, o.grid] : o.grid ?? [0.2, 0.13]).map((x) => x * g0), thin = this.fine ? 1 : 0, L0 = [inset(shape, gap), ...holes.map((h) => o.holeGap === undefined ? h : inset(h, -o.holeGap))], L1 = thin ? L0.map((l, i) => inset(l, i ? -bev : bev)) : L0
    const box = [Math.min(...shape.map((p) => p[0])), Math.min(...shape.map((p) => p[1])), Math.max(...shape.map((p) => p[0])), Math.max(...shape.map((p) => p[1]))], pts = [], ax = (a, b, s, more = []) => { const n = Math.max(1, Math.round((b - a) / s)); return [...Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), ...(this.mid ? more : [])] }
    for (const u of ax(box[0], box[2], gu, o.us)) for (const v of ax(box[1], box[3], gv, o.vs)) { const m = Math.min(gu, gv) * (o.vs?.includes(v) || o.us?.includes(u) ? 0.12 : 0.42); if (inside(L1[0], u, v) && !L1.slice(1).some((h) => inside(h, u, v)) && L1.every((l) => away(l, u, v) > m) && !pts.some((p) => Math.hypot(p[0] - u, p[1] - v) < Math.min(gu, gv) * 0.2)) pts.push([u, v]) }
    const all = [...L1.flat(), ...pts], T = triangulate(L1, pts), at = all.map((p) => put(p, 0)), uv = o.uv ?? ((p) => [(p[0] - box[0]) / (box[2] - box[0]), (p[1] - box[1]) / (box[3] - box[1])]), nl = L1.flat().length
    if (T.length < 1 || T.reduce((s, t) => { const [p, q, r] = t.map((i) => all[i]); return s + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2 }, 0) < 0.9 * (Math.abs(turnOf(L1[0])) - L1.slice(1).reduce((s, h) => s + Math.abs(turnOf(h)), 0))) throw new Error(`a ${this.now.region} panel near ${shape[0]} came out with a hole: do its cut-outs touch?`)
    // which way round it is seen
    const [t0] = T; let sg = 1; if (t0) { let s = 0; for (const t of T) { const [a, b, c] = t.map((i) => at[i][0]), f = V.cross(V.sub(b, a), V.sub(c, a)); s += V.dot(f, V.add(V.add(at[t[0]][1], at[t[1]][1]), at[t[2]][1])) } sg = s < 0 ? -1 : 1 } const back = o.back ? -1 : 1
    this.add(at.map((a) => a[0]), at.map((a) => V.mul(a[1], back)), all.map(uv), T.flatMap((t) => sg * back > 0 ? t : [t[0], t[2], t[1]]), { ...o, edge: all.map((_, i) => i < nl ? 1 : 0) })
    if (thin && hem && !o.back) L0.forEach((l, i) => { const l1 = L1[i], n = l.length, pos = [], nor = [], uvs = [], idx = [], edge = []
      for (let j = 0; j <= n; j++) { const p = l[j % n], q = l1[j % n], [a, na] = put(q, 0), [b, nb] = put(p, bev * 0.8), c = V.add(b, nb, -hem), out = V.unit(V.sub(b, V.add(a, na, -bev * 0.8))); pos.push(a, b, b, c); nor.push(na, V.unit(V.add(out, nb)), V.unit(V.add(V.mul(out, 2), nb)), out); uvs.push(uv(q), uv(p), uv(p), uv(p)); edge.push(1, 1, 0.6, 0) }
      for (let j = 0; j < n; j++) { const a = j * 4, b = a + 4; for (const r of [0, 2]) { if (r && !this.now.part && !o.thick) continue; idx.push(...(sg > 0 ? [a + r, a + r + 1, b + r, a + r + 1, b + r + 1, b + r] : [a + r, b + r, a + r + 1, a + r + 1, b + r, b + r + 1])) } }
      this.add(pos, nor, uvs, idx, { ...o, edge, dark: r0(o.dark) }) })
    if (o.inner && this.fine) this.panel(shell, view, inset(shape, 0.012), { ...o, holes: o.innerHoles ?? o.holes, region: o.innerRegion ?? 'trim', deep: deep + o.inner, back: true, inner: 0, tol: o.innerTol ?? 0.006, gap: 0, us: undefined, vs: undefined, grid: 0.3, uv: undefined })
  }
  /** A strip laid along an outline on a shell: seals, chrome lines, rails. wide and high in metres; round makes it half a tube. */
  strip(shell, view, line, wide, high, o = {}) {
    const p = line.map(([u, v]) => { const [q, w] = view(u, v), a = shell.cast(q, w), n = shell.normal(a); return [V.add(a, n, -(o.deep ?? 0)), n] }), h = wide / 2, prof = o.round ? circle(0, 0, 1, this.fine ? 3 : 2, 0, Math.PI).map(([x, y]) => [x * h, y * high]) : [[h, -0.004], [h * 0.8, high], [-h * 0.8, high], [-h, -0.004]]
    const kp = needed(p.map((x) => x[0]), this.fine ? 0.0022 : 0.012, this.fine ? 0.4 : 1, false); for (let i = p.length - 1; i >= 0; i--) if (!kp[i]) p.splice(i, 1)
    this.sweep(p.map((x) => x[0]), prof, { open: true, keep: true, caps: false, crease: o.round ? 0 : 35, ...o, normals: p.map((x) => x[1]) })
  }
  /** Places on a shell, for what is fixed to it: [point, normal]. */
  on(shell, view, u, v) { const [q, w] = view(u, v), a = shell.cast(q, w); return [a, shell.normal(a)] }
}
const r0 = (d) => d ?? 1
/** Corners of a path rounded by r. */
export function rounded(path, r, k = 4) { const out = [path[0]]; for (let i = 1; i < path.length - 1; i++) { const a = path[i - 1], b = path[i], c = path[i + 1], u = V.sub(a, b), v = V.sub(c, b), t = Math.min(r, V.len(u) * 0.49, V.len(v) * 0.49), p = V.add(b, V.unit(u), t), q = V.add(b, V.unit(v), t); for (let j = 0; j <= k; j++) { const s = j / k; out.push(V.mix(V.mix(p, b, s), V.mix(b, q, s), s)) } } out.push(path.at(-1)); return out }

/** How much of the sky each corner sees, from its own surroundings; geos of one machine together. */
export function shade(geos, rays = 40) {
  const solid = geos.filter((g) => g.mat !== 'motors/glass'), R = new M.Rays(solid), dirs = M.sphere(rays * 2), memo = new Map()
  for (const g of geos) { const n = g.pos.length / 3; g.col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { const p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], q = [g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]]; let v = 1
      if (g.mat !== 'motors/glass') { const key = p.map((x) => Math.round(x * 200)).join() + q.map((x) => Math.round(x * 4)).join(); v = memo.get(key); if (v === undefined) { let s = 0, w = 0; for (const d of dirs) { const c = V.dot(d, q); if (c < 0.08) continue; w += c; const o = V.add(p, q, 0.006), t0 = d[1] < -0.02 ? (o[1]) / -d[1] : 9, h = R.cast(o[0], o[1], o[2], d[0], d[1], d[2]), t = h ? h.t : 9; if (t < Math.min(1.6, t0)) s += c * smooth(0.02, 1.6, t) * 0.55; else s += c * (d[1] < -0.02 && t0 < 0.9 ? 0.55 : 1) } v = w ? s / w : 1; memo.set(key, v) } v = clamp(0.06 + 0.94 * v) * g.dark }
      g.col[i * 3] = v; g.col[i * 3 + 1] = (g.lamp * 16 + 8) / 255; g.col[i * 3 + 2] = g.edge[i] } }
}
