// The body shop: smooth panels, tubes and turned parts, welded into one skinned mesh, so a whole vehicle with wheels,
// driver and lamps is a single draw call. Paint colours live in uniforms, so vehicles of one shape share their geometry.
import { Bone, BufferAttribute, BufferGeometry, CanvasTexture, Color, CustomBlending, Euler, ExtrudeGeometry, Material, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, Path, Quaternion, Shape, Skeleton, SkinnedMesh, SRGBColorSpace, Vector3, ZeroFactor } from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Game } from '../../game'
import { hook, type Hook } from '../../gpu/shader'
import { canvas } from '../../core/canvas'
import { TAU, clamp, lerp, toColor, type Tint } from '../../core/math'

/** For materials that only add light. The picture's alpha stays as it is: the engine keeps light data there. */
export const LIGHT = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const

export type P3 = [number, number, number]
type Nums = number[] | Float32Array | Uint32Array
/** Positions, normals, triangles and, where a part shows a picture, texture coordinates. */
export interface Geo { p: Nums; n: Nums; i: Nums; uv?: Nums }
/** Colour, roughness, metal, lacquer, glow. Slot 1 is the vehicle's paint, 2 its second colour, 3 a brake light, 4 a moving belt, 5 the colour of each copy. */
export interface Coat { c: Tint; r: number; m?: number; k?: number; g?: number; slot?: number }
export const COATS: Record<string, Coat> = {
  paint: { c: '#ffffff', r: 0.34, k: 1, slot: 1 }, accent: { c: '#ffffff', r: 0.34, k: 1, slot: 2 }, shade: { c: '#9a9aa2', r: 0.4, k: 0.7, slot: 1 }, cloth: { c: '#ffffff', r: 0.8, slot: 1 }, cloth2: { c: '#ffffff', r: 0.8, slot: 2 },
  white: { c: '#f3f3ee', r: 0.35, k: 0.8 }, black: { c: '#15161a', r: 0.32, k: 0.8 }, dark: { c: '#24262c', r: 0.6 }, plastic: { c: '#3b3e47', r: 0.5 }, rubber: { c: '#1f1f22', r: 0.84 }, hole: { c: '#050506', r: 0.9 },
  chrome: { c: '#e8ecf2', r: 0.09, m: 1 }, steel: { c: '#8f959f', r: 0.32, m: 1 }, iron: { c: '#4b4e56', r: 0.42, m: 0.9 }, gold: { c: '#ffc34d', r: 0.18, m: 1 }, copper: { c: '#d98a5a', r: 0.25, m: 1 },
  seat: { c: '#2b2624', r: 0.55 }, leather: { c: '#8a5230', r: 0.5 }, wood: { c: '#a9713f', r: 0.45, k: 0.5 }, glass: { c: '#0c1720', r: 0.06, k: 1 }, sky: { c: '#6fb7e8', r: 0.08, k: 1 },
  lamp: { c: '#fff3d0', r: 0.2, g: 1.7, k: 1 }, tail: { c: '#ff2418', r: 0.25, g: 0.35, k: 1, slot: 3 }, amber: { c: '#ff9a1f', r: 0.25, g: 0.5, k: 1 }, glow: { c: '#ffffff', r: 0.4, g: 3, slot: 2 }, belt: { c: '#4a4c53', r: 0.6, m: 0.4, slot: 4 }, number: { c: '#ffffff', r: 0.4, k: 0.6 },
  own: { c: '#ffffff', r: 0.7, slot: 5 }, skin: { c: '#f0b48c', r: 0.55 }, eye: { c: '#ffffff', r: 0.15, k: 1 }, pupil: { c: '#121218', r: 0.1, k: 1 },
}

// How finely curves are cut. Lower for copies seen from afar and for weak devices.
let fine = 1
const cut = (n: number, least = 5) => Math.max(least, Math.round(n * fine))
/** Runs fn with curves cut to a fraction of their usual detail. */
export function atDetail<T>(k: number, fn: () => T): T { const old = fine; fine = k; try { return fn() } finally { fine = old } }

function cr(a: number, b: number, c: number, d: number, t: number) { return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t) }
const a_ = new Vector3(), b_ = new Vector3(), c_ = new Vector3()
/** A skin over R rows of C points (x, y, z after each other), with smooth normals. Rows that shrink to a point take their direction from their neighbours. */
function skin(p: Float32Array, R: number, C: number, wrap: boolean, flip = false): Geo {
  const n = new Float32Array(p.length), i = new Uint32Array((R - 1) * (C - 1) * 6)
  for (let r = 0, o = 0; r < R; r++) {
    const up = Math.max(0, r - 1) * C * 3, dn = Math.min(R - 1, r + 1) * C * 3, q = r * C * 3; let mx = 0, my = 0, mz = 0, point = -1
    for (let k = 0; k < C; k++, o += 3) {
      const j = k * 3, l = (k ? k - 1 : wrap ? C - 2 : 0) * 3, m = (k < C - 1 ? k + 1 : wrap ? 1 : C - 1) * 3
      const ax = p[dn + j] - p[up + j], ay = p[dn + j + 1] - p[up + j + 1], az = p[dn + j + 2] - p[up + j + 2], bx = p[q + m] - p[q + l], by = p[q + m + 1] - p[q + l + 1], bz = p[q + m + 2] - p[q + l + 2]; let x: number, y: number, z: number
      if (bx * bx + by * by + bz * bz < 1e-10) {
        if (point < 0) { point = r === 0 ? dn : up; for (let e = 0; e < C; e++) { mx += p[point + e * 3]; my += p[point + e * 3 + 1]; mz += p[point + e * 3 + 2] } mx /= C; my /= C; mz /= C } x = p[q + j] - mx; y = p[q + j + 1] - my; z = p[q + j + 2] - mz
      } else { x = by * az - bz * ay; y = bz * ax - bx * az; z = bx * ay - by * ax; if (flip) { x = -x; y = -y; z = -z } }
      const d = Math.sqrt(x * x + y * y + z * z); if (d < 1e-7) { n[o + 1] = 1 } else { n[o] = x / d; n[o + 1] = y / d; n[o + 2] = z / d }
    }
  }
  for (let r = 0, o = 0; r < R - 1; r++) for (let k = 0; k < C - 1; k++, o += 6) { const x = r * C + k, y = x + C; i[o] = x; i[o + 1] = flip ? y : x + 1; i[o + 2] = flip ? x + 1 : y; i[o + 3] = x + 1; i[o + 4] = flip ? y : y + 1; i[o + 5] = flip ? y + 1 : y }
  return { p, n, i }
}
/** One slice of a body: place along z, middle, half width, height above and below the middle, and how square it is above (n) and below (m): 2 is round, 5 a rounded box. */
export interface Slice { z: number; y?: number; x?: number; w: number; h: number; d?: number; n?: number; m?: number }
export interface LoftSetup {
  /** Corners around, and steps between slices. */ ring?: number; steps?: number
  /** How far the rounded ends stick out: [front (largest z), back]. 0 closes it flat, null leaves it open. */ cap?: [number | null, number | null]
  /** Keep only part of the way round, in turns from the left side over the top: [0, 0.5] is the upper half. */ arc?: [number, number]
  /** Keep only part of the way along, 0 (back) to 1. */ part?: [number, number]
  /** Lifts it off its own surface, for stripes and shells. */ grow?: number
}
/** Slices as rows of eight numbers: z x y w h d n m. */
const F = 8
class Slices {
  readonly d: Float64Array; readonly n: number; readonly c = new Float64Array(F)
  constructor(l: Slice[], private g = 0) { const s = [...l].sort((a, b) => a.z - b.z); this.n = s.length; this.d = new Float64Array(s.length * F); s.forEach((q, i) => { const n = q.n ?? 2.6; this.d.set([q.z, q.x ?? 0, q.y ?? 0, q.w, q.h, q.d ?? q.h, n, q.m ?? n], i * F) }) }
  /** Works out the slice at v (0 is the first, 1 the second …) into c. */
  at(v: number) {
    const { d, c, n, g } = this, k = Math.max(0, Math.min(n - 2, Math.floor(v))), t = v - k, o = k * F; c[0] = lerp(d[o], d[o + F], t)
    for (let f = 1; f < F; f++) { const b = d[o + f], e = d[o + F + f]; c[f] = cr(k ? d[o - F + f] : 2 * b - e, b, e, k < n - 2 ? d[o + 2 * F + f] : 2 * e - b, t) }
    for (let f = 3; f < 6; f++) c[f] = Math.max(0.001, c[f]) + g; c[6] = Math.max(1.2, c[6]); c[7] = Math.max(1.2, c[7]); return this
  }
  /** The slice at a place along z. */
  z(q: number) { const { d, n } = this; let k = 0; while (k < n - 2 && q > d[(k + 1) * F]) k++; return this.at(clamp(k + (q - d[k * F]) / (d[(k + 1) * F] - d[k * F]), 0, n - 1)) }
  /** Writes the point at a turn around the current slice, shrunk by k and moved by dz. */
  put(out: Nums, o: number, turn: number, k = 1, dz = 0) { const c = this.c, a = turn * TAU, x = Math.cos(a), y = Math.sin(a), e = y >= 0 ? c[6] : c[7], f = Math.pow(Math.pow(Math.abs(x), e) + Math.pow(Math.abs(y), e), -1 / e) * k; out[o] = c[1] + c[3] * x * f; out[o + 1] = c[2] + (y >= 0 ? c[4] : c[5]) * y * f; out[o + 2] = c[0] + dz }
}
/** A smooth body through slices along z. */
export function loft(slices: Slice[], o: LoftSetup = {}): Geo {
  const [a0, a1] = o.arc ?? [0, 1], whole = a1 - a0 === 1, ring = Math.max(a1 - a0 < 0.4 ? 3 : 8, cut(o.ring ?? 24)), S = new Slices(slices, o.grow), n = S.n - 1, [v0, v1] = o.part ?? [0, 1], total = Math.max(1, Math.round(n * Math.max(2, cut(o.steps ?? 4, 2)) * (v1 - v0))), C = ring + 1
  const [front, back] = o.cap ?? (o.arc || o.part ? [null, null] : [0, 0]), round = fine < 0.6 ? [0.7, 0] : [0.86, 0.6, 0.3, 0], flat = [0.96, 0], fe = front === null ? [] : front ? round : flat, be = back === null ? [] : back ? round : flat, R = be.length + total + 1 + fe.length, p = new Float32Array(R * C * 3); let r = 0
  const row = (k: number, dz: number) => { for (let j = 0; j < C; j++) S.put(p, (r * C + j) * 3, a0 + (a1 - a0) * (whole ? (j % ring) / ring : j / ring), k, dz); r++ }, shrink = (t: number, by: number) => by ? Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)) : t
  S.at(v0 * n); for (let k = be.length - 1; k >= 0; k--) row(shrink(be[k], back!), -back! * (1 - be[k])); for (let v = 0; v <= total; v++) { S.at(lerp(v0, v1, v / total) * n); row(1, 0) } for (const t of fe) row(shrink(t, front!), front! * (1 - t))
  return skin(p, R, C, whole)
}
/** Lays a flat part (drawn in xy) onto a loft: at metres z along it and turn around it (0.25 is the top). On top its up points backwards; with side 1 (left) or -1 (right) it stands upright on that flank. */
export function onto(g: Geo, slices: Slice[], z: number, turn: number, lift = 0.004, side: 0 | 1 | -1 = 0): Geo {
  const S = new Slices(slices), e = 0.01, q: P3 = [0, 0, 0], w: P3 = [0, 0, 0]; S.z(z).put(q, 0, turn - e); S.put(w, 0, turn + e); const per = 2 * e / Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]), base = (q[1] + w[1]) / 2
  // On a flank, heights are measured straight up, so a circle stays round seen from the side.
  const flank = (out: P3, at: number, y: number) => { S.z(at); let lo = -0.24, hi = 0.24; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; S.put(out, 0, m); if (out[1] < y) lo = m; else hi = m } }
  return drape(g, side === 0 ? (out, x, y) => S.z(z - y).put(out, 0, turn - x * per) : (out, x, y) => { flank(out, z - x * side, base + y); out[0] *= side }, lift)
}
/** Lays a flat part over any surface: f writes the point for its x and y. */
function drape(g: Geo, f: (out: P3, x: number, y: number) => void, lift: number): Geo {
  const p = new Float32Array(g.p.length), n = new Float32Array(g.p.length), e = 0.004, q: P3 = [0, 0, 0], u: P3 = [0, 0, 0], v: P3 = [0, 0, 0]
  for (let k = 0; k < p.length; k += 3) { const x = g.p[k], y = g.p[k + 1]; f(q, x, y); f(u, x + e, y); f(v, x - e, y); a_.set(u[0] - v[0], u[1] - v[1], u[2] - v[2]); f(u, x, y + e); f(v, x, y - e); b_.set(u[0] - v[0], u[1] - v[1], u[2] - v[2]); a_.cross(b_); if (a_.lengthSq() < 1e-14) a_.set(0, 1, 0); a_.normalize(); p[k] = q[0] + a_.x * lift; p[k + 1] = q[1] + a_.y * lift; p[k + 2] = q[2] + a_.z * lift; n[k] = a_.x; n[k + 1] = a_.y; n[k + 2] = a_.z }
  return { ...g, p, n }
}
/** Cuts away the part of a surface where f is below 0, neatly along the line where it is 0. */
export function carve(g: Geo, f: (x: number, y: number, z: number) => number): Geo {
  const P = Array.from(g.p), M = Array.from(g.n), I: number[] = [], N = g.p.length / 3, d = new Float32Array(N), seen = new Map<number, number>(); for (let k = 0; k < N; k++) d[k] = f(P[k * 3], P[k * 3 + 1], P[k * 3 + 2])
  const mid = (a: number, b: number) => { const key = Math.min(a, b) * N + Math.max(a, b); let m = seen.get(key); if (m === undefined) { let lo = 0, hi = 1; for (let q = 0; q < 12; q++) { const t = (lo + hi) / 2, w = f(lerp(P[a * 3], P[b * 3], t), lerp(P[a * 3 + 1], P[b * 3 + 1], t), lerp(P[a * 3 + 2], P[b * 3 + 2], t)); if (w < 0 === d[a] < 0) lo = t; else hi = t } m = P.length / 3; for (let k = 0; k < 3; k++) { P.push(lerp(P[a * 3 + k], P[b * 3 + k], lo)); M.push(lerp(M[a * 3 + k], M[b * 3 + k], lo)) } seen.set(key, m) } return m }
  const poly: number[] = []; for (let k = 0; k < g.i.length; k += 3) { poly.length = 0; for (let j = 0; j < 3; j++) { const a = g.i[k + j], b = g.i[k + (j + 1) % 3]; if (d[a] >= 0) poly.push(a); if (d[a] >= 0 !== d[b] >= 0) poly.push(mid(a, b)) } for (let j = 2; j < poly.length; j++) I.push(poly[0], poly[j - 1], poly[j]) }
  return { p: P, n: M, i: I }
}
/** A tube through points. r is its radius, or one per point; flat squeezes it; ends are rounded unless open. */
export function tube(pts: P3[], r: number | number[], o: { seg?: number; steps?: number; flat?: number; closed?: boolean; open?: boolean; up?: P3 } = {}): Geo {
  const seg = cut(o.seg ?? 10), steps = pts.length < 3 ? 1 : Math.max(2, cut(o.steps ?? 5, 2)), n = pts.length, closed = !!o.closed, count = closed ? n : n - 1, len = count * steps + 1, path = new Float32Array(len * 3), rad = new Float32Array(len), get = (i: number, a: number) => closed ? pts[(i + n) % n][a] : i < 0 ? 2 * pts[0][a] - pts[1][a] : i >= n ? 2 * pts[n - 1][a] - pts[n - 2][a] : pts[i][a], R = (i: number) => typeof r === 'number' ? r : r[i % r.length]
  for (let k = 0, w = 0; k <= count; k++) for (let j = 0; j < (k < count ? steps : 1); j++, w++) { const t = j / steps, b = closed ? k % n : k; if (k === count) { for (let a = 0; a < 3; a++) path[w * 3 + a] = closed ? path[a] : pts[n - 1][a]; rad[w] = R(b) } else { for (let a = 0; a < 3; a++) path[w * 3 + a] = cr(get(k - 1, a), get(k, a), get(k + 1, a), get(k + 2, a), t); rad[w] = lerp(R(k), R(closed ? (k + 1) % n : k + 1), t) } }
  const ends = closed || o.open ? [] : fine < 0.6 ? [0] : [0, 0.6, 0.9], rows = len + ends.length * 2, C = seg + 1, p = new Float32Array(rows * C * 3), T = new Vector3(), N = new Vector3(), B = new Vector3(), dir = (i: number) => { const a = closed && (i === 0 || i === len - 1) ? len - 2 : Math.max(0, i - 1), b = closed && (i === 0 || i === len - 1) ? 1 : Math.min(len - 1, i + 1); T.set(path[b * 3] - path[a * 3], path[b * 3 + 1] - path[a * 3 + 1], path[b * 3 + 2] - path[a * 3 + 2]).normalize() }
  dir(0); if (o.up) N.fromArray(o.up); else if (Math.abs(T.y) > 0.9) N.set(1, 0, 0); else N.set(0, 1, 0); N.addScaledVector(T, -N.dot(T)).normalize(); let w = 0; const f = o.flat ?? 1
  const row = (i: number, k: number, along: number) => { dir(i); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); for (let j = 0; j <= seg; j++, w += 3) { const a = (j % seg) / seg * TAU, s = Math.sin(a) * rad[i] * k * f, c = Math.cos(a) * rad[i] * k; p[w] = path[i * 3] + T.x * along + N.x * s + B.x * c; p[w + 1] = path[i * 3 + 1] + T.y * along + N.y * s + B.y * c; p[w + 2] = path[i * 3 + 2] + T.z * along + N.z * s + B.z * c } }
  for (const t of ends) row(0, t, -rad[0] * Math.sqrt(1 - t * t) * 0.8); for (let i = 0; i < len; i++) row(i, 1, 0); for (let e = ends.length - 1; e >= 0; e--) row(len - 1, ends[e], rad[len - 1] * Math.sqrt(1 - ends[e] ** 2) * 0.8)
  return skin(p, rows, C, true, true)
}
/** A turned part: a profile of [radius, along] spun about the z axis, back to front on the outside. Corners sharper than crease stay sharp. */
export function lathe(profile: [number, number][], seg = 24, crease = 0.7): Geo {
  seg = cut(seg, 6); const runs: [number, number][][] = [[profile[0]]]
  for (let k = 1; k < profile.length; k++) { runs[runs.length - 1].push(profile[k]); if (k < profile.length - 1) { const a = profile[k - 1], b = profile[k], c = profile[k + 1], d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > crease) runs.push([b]) } }
  const rows = runs.reduce((s, r) => s + r.length, 0), C = seg + 1, p = new Float32Array(rows * C * 3), n = new Float32Array(rows * C * 3), i: number[] = []; let base = 0, o = 0
  for (const run of runs) {
    for (let k = 0; k < run.length; k++) { const [r, z] = run[k], a = run[Math.max(0, k - 1)], b = run[Math.min(run.length - 1, k + 1)], tr = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tr, tz) || 1, nr = tz / l, nz = -tr / l; for (let j = 0; j <= seg; j++, o += 3) { const t = (j % seg) / seg * TAU, x = Math.cos(t), y = Math.sin(t); p[o] = x * r; p[o + 1] = y * r; p[o + 2] = z; n[o] = x * nr; n[o + 1] = y * nr; n[o + 2] = nz } }
    for (let k = 0; k < run.length - 1; k++) for (let j = 0; j < seg; j++) { const x = base + k * C + j, y = x + C; if (run[k][0] > 1e-6) i.push(x, x + 1, y); if (run[k + 1][0] > 1e-6) i.push(x + 1, y + 1, y) }
    base += run.length * C
  }
  return { p, n, i }
}
/** A box with rounded edges; a plain one when seen from afar. */
export function rbox(w: number, h: number, d: number, r = 0.03, seg = 1): Geo {
  const H = [w / 2, h / 2, d / 2]; if (fine < 0.4) r = 0; r = Math.min(r, w / 2.02, h / 2.02, d / 2.02); if (fine < 0.75) seg = 1
  const L = r > 0 ? seg * 2 + 2 : 2, p = new Float32Array(6 * L * L * 3), n = new Float32Array(6 * L * L * 3), i = new Uint32Array(6 * (L - 1) * (L - 1) * 6), q = [0, 0, 0], c = [0, 0, 0], at = (e: number, k: number) => { if (!r) return k ? e : -e; const m = k > seg, j = m ? L - 1 - k : k, v = -e + r - r * Math.tan((1 - j / seg) * Math.PI / 4); return m ? -v : v }; let o = 0, x = 0, base = 0
  for (let ax = 0; ax < 3; ax++) for (let s = 1; s > -2; s -= 2) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3
    for (let b = 0; b < L; b++) for (let a = 0; a < L; a++, o += 3) { q[ax] = s * H[ax]; q[u] = at(H[u], a); q[v] = at(H[v], b); if (!r) { p[o] = q[0]; p[o + 1] = q[1]; p[o + 2] = q[2]; n[o + ax] = s; continue } let l = 0; for (let k = 0; k < 3; k++) { c[k] = clamp(q[k], -H[k] + r, H[k] - r); q[k] -= c[k]; l += q[k] * q[k] } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) { n[o + k] = q[k] / l; p[o + k] = c[k] + q[k] / l * r } }
    for (let b = 0; b < L - 1; b++) for (let a = 0; a < L - 1; a++, x += 6) { const e = base + b * L + a, y = e + L; i[x] = e; i[x + 1] = s > 0 ? e + 1 : y; i[x + 2] = s > 0 ? y : e + 1; i[x + 3] = e + 1; i[x + 4] = s > 0 ? y + 1 : y; i[x + 5] = s > 0 ? y : y + 1 } base += L * L
  }
  return { p, n, i }
}
/** A flat rectangle facing +z. */
export const quad = (w: number, h: number): Geo => ({ p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 0, 2, 3] })
/** A flat outline given thickness and rounded edges. Points are [x, y]; it lies in the xy plane, thick along z, centred. round smooths the outline through its corners. */
export function plate(points: [number, number][], thick: number, bevel = 0.012, o: { round?: boolean; hole?: [number, number][] } = {}): Geo {
  const shape = new Shape(), smooth = (s: Path, pts: [number, number][]) => { const n = pts.length; s.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2); for (let i = 0; i < n; i++) { const b = pts[(i + 1) % n]; s.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + b[0]) / 2, (pts[i][1] + b[1]) / 2) } }
  if (o.round) smooth(shape, points); else { shape.moveTo(...points[0]); for (const q of points.slice(1)) shape.lineTo(...q); shape.closePath() }
  if (o.hole) { const h = new Path(); smooth(h, o.hole); shape.holes.push(h) }
  const depth = Math.max(0.001, thick - bevel * 2); let g: BufferGeometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: fine < 0.6 ? 1 : 2, curveSegments: Math.max(2, cut(5, 2)) }); g.translate(0, 0, -depth / 2); g = toCreasedNormals(g, 0.75)
  return { p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array, i: Uint32Array.from({ length: g.attributes.position.count }, (_, k) => k) }
}
/** Part of an egg: longitude 0 is the front (+z), a quarter turn the left side; latitude -0.25 (bottom) to 0.25 (top), in turns. */
export function egg(rx: number, ry: number, rz: number, o: { seg?: number; lon?: [number, number]; lat?: [number, number] } = {}): Geo {
  const [l0, l1] = o.lon ?? [0, 1], [b0, b1] = o.lat ?? [-0.25, 0.25], seg = Math.max(4, cut((o.seg ?? 20) * (l1 - l0))), n = Math.max(3, Math.round(cut((o.seg ?? 20) * 0.6) * (b1 - b0) * 2)), C = seg + 1, whole = l1 - l0 === 1, p = new Float32Array((n + 1) * C * 3), m = new Float32Array((n + 1) * C * 3), i: number[] = []
  for (let r = 0, w = 0; r <= n; r++) { const b = lerp(b0, b1, r / n) * TAU, cb = Math.cos(b), y = Math.sin(b); for (let k = 0; k <= seg; k++, w += 3) { const l = lerp(l0, l1, whole ? (k % seg) / seg : k / seg) * TAU, x = Math.sin(l) * cb, z = Math.cos(l) * cb, q = Math.hypot(x / rx, y / ry, z / rz) || 1; p[w] = x * rx; p[w + 1] = y * ry; p[w + 2] = z * rz; m[w] = x / rx / q; m[w + 1] = y / ry / q; m[w + 2] = z / rz / q } }
  for (let r = 0; r < n; r++) for (let k = 0; k < seg; k++) { const x = r * C + k, y = x + C; if (r > 0 || b0 > -0.249) i.push(x, x + 1, y); if (r < n - 1 || b1 < 0.249) i.push(x + 1, y + 1, y) }
  return { p, n: m, i }
}
export const ball = (r: number, seg = 14) => egg(r, r, r, { seg })
/** A flat grid that shows part of the picture sheet, facing +z. */
export function decal(w: number, h: number, cell: P3 | [number, number, number, number], n = 4): Geo {
  const g = { p: [] as number[], n: [] as number[], i: [] as number[], uv: [] as number[] }, c = cell as number[]
  for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { g.p.push((a / n - 0.5) * w, (b / n - 0.5) * h, 0); g.n.push(0, 0, 1); g.uv.push(lerp(c[0], c[2], a / n), lerp(c[1], c[3], b / n)) }
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const x = b * (n + 1) + a, y = x + n + 1; g.i.push(x, x + 1, y, x + 1, y + 1, y) }
  return g
}
/** A flat disc or rounded patch, facing +z, for laying onto bodywork. */
export function patch(w: number, h: number, square = 2, n = 6): Geo { const g = { p: [0, 0, 0], n: [0, 0, 1], i: [] as number[] }, k = 20; for (let r = 1; r <= n; r++) for (let j = 0; j < k; j++) { const a = j / k * TAU, x = Math.cos(a), y = Math.sin(a), f = (Math.abs(x) ** square + Math.abs(y) ** square) ** (-1 / square) * r / n / 2; g.p.push(x * f * w, y * f * h, 0); g.n.push(0, 0, 1) } for (let j = 0; j < k; j++) g.i.push(0, 1 + j, 1 + (j + 1) % k); for (let r = 0; r < n - 1; r++) for (let j = 0; j < k; j++) { const a = 1 + r * k + j, b = 1 + r * k + (j + 1) % k; g.i.push(a, a + k, b, b, a + k, b + k) } return g }
/** Bends a part: f gives each point its new place. Normals follow. */
export function warp(g: Geo, f: (x: number, y: number, z: number) => P3): Geo {
  const p = new Float32Array(g.p.length), n = new Float32Array(g.p.length), e = 1e-3, a = a_, b = b_, N = c_
  for (let k = 0; k < p.length; k += 3) {
    const x = g.p[k], y = g.p[k + 1], z = g.p[k + 2]; N.set(g.n[k], g.n[k + 1], g.n[k + 2]); a.set(Math.abs(N.x) > 0.7 ? 0 : 1, Math.abs(N.x) > 0.7 ? 1 : 0, 0).cross(N).normalize(); b.crossVectors(N, a); const o = f(x, y, z), ox = o[0], oy = o[1], oz = o[2], u = f(x + a.x * e, y + a.y * e, z + a.z * e), ux = u[0] - ox, uy = u[1] - oy, uz = u[2] - oz, v = f(x + b.x * e, y + b.y * e, z + b.z * e), vx = v[0] - ox, vy = v[1] - oy, vz = v[2] - oz
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-12) { nx = N.x; ny = N.y; nz = N.z; l = 1 } p[k] = ox; p[k + 1] = oy; p[k + 2] = oz; n[k] = nx / l; n[k + 1] = ny / l; n[k + 2] = nz / l
  }
  return { ...g, p, n }
}
/** A plain five-sided block for small lugs and teeth, open at the bottom (-x). */
export function block(h: number, w: number, d: number): Geo {
  const o = { p: [] as number[], n: [] as number[], i: [] as number[] }, a = h / 2, b = w / 2, c = d / 2, k = 0.82, face = (q: P3[], n: P3) => { const j = o.p.length / 3; for (const v of q) { o.p.push(...v); o.n.push(...n) } o.i.push(j, j + 1, j + 2, j, j + 2, j + 3) }
  face([[a, -b * k, -c * k], [a, b * k, -c * k], [a, b * k, c * k], [a, -b * k, c * k]], [1, 0, 0]); face([[-a, b, -c], [-a, b, c], [a, b * k, c * k], [a, b * k, -c * k]], [0.2, 0.98, 0]); face([[-a, -b, c], [-a, -b, -c], [a, -b * k, -c * k], [a, -b * k, c * k]], [0.2, -0.98, 0]); face([[-a, b, c], [-a, -b, c], [a, -b * k, c * k], [a, b * k, c * k]], [0.2, 0, 0.98]); face([[-a, -b, -c], [-a, b, -c], [a, b * k, -c * k], [a, -b * k, -c * k]], [0.2, 0, -0.98]); return o
}
/** The same part seen from inside. */
export const inside = (g: Geo): Geo => ({ ...g, n: Array.from(g.n, (v) => -v), i: Array.from(g.i, (_, k) => g.i[k % 3 === 1 ? k + 1 : k % 3 === 2 ? k - 1 : k]) })
/** A part moved over. */
export const move = (g: Geo, x: number, y: number, z: number): Geo => { const p = Float32Array.from(g.p); for (let k = 0; k < p.length; k += 3) { p[k] += x; p[k + 1] += y; p[k + 2] += z } return { ...g, p } }
/** Several parts as one. */
export function join(...l: Geo[]): Geo { const p: number[] = [], n: number[] = [], i: number[] = []; for (const g of l) { const b = p.length / 3; for (let k = 0; k < g.p.length; k++) { p.push(g.p[k]); n.push(g.n[k]) } for (let k = 0; k < g.i.length; k++) i.push(g.i[k] + b) } return { p, n, i } }
/** A spring between two points. */
export const coil = (from: P3, to: P3, r: number, turns: number, wire: number): Geo => { const a = new Vector3(...from), d = new Vector3(...to).sub(a), l = d.length(), q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()), pts: P3[] = [], n = fine < 0.6 ? 5 : 8; for (let k = 0; k <= turns * n; k++) { const t = k / (turns * n), v = new Vector3(Math.cos(t * turns * TAU) * r, t * l, Math.sin(t * turns * TAU) * r).applyQuaternion(q).add(a); pts.push([v.x, v.y, v.z]) } return tube(pts, wire, { seg: 5, steps: 1 }) }

export interface Put {
  at?: P3; rot?: P3; scale?: number | P3
  /** Adds a second one on the other side. */ mirror?: boolean
  bone?: string
  /** A second bone, and how much of each point follows it (0..1), for arms that reach for a wheel. */ to?: [string, (x: number, y: number, z: number) => number]
}
const _m = new Matrix4(), _n = new Matrix4(), _v = new Vector3(), _q = new Quaternion(), _s = new Vector3(), _e = new Euler(), _c = new Color()

/** Collects painted parts, each on a bone, and welds them into one mesh. */
export class Shop {
  /** Corners so far. */ count = 0; /** Places, three numbers a corner, with room to spare behind them. */ p = new Float64Array(6144); private n = new Float64Array(6144); private uv = new Float32Array(4096); /** Colour with the slot, surface, bones and their weights: four bytes each. */ private bytes = new Uint8Array(32768); private i = new Uint32Array(12288); private corners = 0
  /** Room for so many more corners and numbers of triangles. */
  private room(more: number, faces: number) {
    const n = this.count + more, m = this.corners + faces, wide = <T extends Float64Array | Float32Array | Uint8Array | Uint32Array>(a: T, least: number): T => { if (least <= a.length) return a; const b = new (a.constructor as new (n: number) => T)(Math.max(least, a.length * 2)); b.set(a); return b }
    this.p = wide(this.p, n * 3); this.n = wide(this.n, n * 3); this.uv = wide(this.uv, n * 2); this.bytes = wide(this.bytes, n * 16); this.i = wide(this.i, m)
  }
  bones: { name: string; parent: string | null; at: P3 }[] = []
  /** Parts go to this bone unless they say otherwise. */ on = 'chassis'
  constructor() { this.bone('root', null); this.bone('chassis', 'root') }
  bone(name: string, parent: string | null = 'chassis', at: P3 = [0, 0, 0]) { this.bones.push({ name, parent, at }); return name }
  private index(name: string) { return this.bones.findIndex((x) => x.name === name) }
  put(g: Geo, coat: string | Coat, o: Put = {}) {
    const C = typeof coat === 'string' ? COATS[coat] : coat, col = toColor(C.c, _c), bone = this.index(o.bone ?? this.on), two = o.to ? this.index(o.to[0]) : 0, sc = o.scale ?? 1, count = g.p.length / 3
    _m.compose(o.at ? _v.set(o.at[0], o.at[1], o.at[2]) : _v.set(0, 0, 0), _q.setFromEuler(o.rot ? _e.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ') : _e.set(0, 0, 0, 'YXZ')), typeof sc === 'number' ? _s.setScalar(sc) : _s.set(...sc))
    // From afar, small parts are left out.
    if (fine < 0.45) { let d = 0; const x = g.p[0], y = g.p[1], z = g.p[2]; for (let k = 3; k < g.p.length; k += 3) d = Math.max(d, (g.p[k] - x) ** 2 + (g.p[k + 1] - y) ** 2 + (g.p[k + 2] - z) ** 2); if (Math.sqrt(d) * _m.getMaxScaleOnAxis() < (fine < 0.3 ? 0.17 : 0.1)) return this }
    const e = _m.elements, f = _n.copy(_m).invert().transpose().elements, sides = o.mirror ? 2 : 1; this.room(count * sides, g.i.length * sides); const { p: P, n: N, uv: U, bytes: B, i: I } = this, by = o.to?.[1]
    // All corners of a part look the same.
    const look = [...[col.r, col.g, col.b].map((x) => Math.round(Math.sqrt(clamp(x)) * 255)), (C.slot ?? 0) * 40, ...[C.r, C.m ?? 0, C.k ?? 0].map((x) => Math.round(x * 255)), Math.round(clamp((C.g ?? 0) / 4) * 255), bone, two, 0, 0]; let at = this.count, w = this.corners
    for (let side = 1; side >= (o.mirror ? -1 : 1); side -= 2) {
      const base = at, flip = side * (typeof sc === 'number' ? 1 : Math.sign(sc[0] * sc[1] * sc[2])) < 0
      for (let j = 0, q = 0; j < count; j++, q += 3, at++) {
        const x = g.p[q], y = g.p[q + 1], z = g.p[q + 2], a = g.n[q], b = g.n[q + 1], c = g.n[q + 2], X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]
        const nx = (f[0] * a + f[4] * b + f[8] * c) * side, ny = f[1] * a + f[5] * b + f[9] * c, nz = f[2] * a + f[6] * b + f[10] * c, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
        const h = at * 3, u = at * 2, t = at * 16; P[h] = X * side; P[h + 1] = Y; P[h + 2] = Z; N[h] = nx / l; N[h + 1] = ny / l; N[h + 2] = nz / l; if (g.uv) { U[u] = g.uv[j * 2]; U[u + 1] = g.uv[j * 2 + 1] } else { U[u] = 0.98; U[u + 1] = 0.1 }
        for (let k = 0; k < 12; k++) B[t + k] = look[k]; const part = by ? Math.round(clamp(by(X, Y, Z)) * 255) : 0; B[t + 12] = 255 - part; B[t + 13] = part
      }
      for (let k = 0; k < g.i.length; k += 3, w += 3) { I[w] = base + g.i[k]; I[w + 1] = base + g.i[k + (flip ? 2 : 1)]; I[w + 2] = base + g.i[k + (flip ? 1 : 2)] }
    } this.count = at; this.corners = w
    return this
  }
  /** Turns everything added since a mark (this.count) about the up axis. */
  turn(from: number, angle: number) { const c = Math.cos(angle), n = Math.sin(angle); for (const l of [this.p, this.n]) for (let k = from * 3; k < this.count * 3; k += 3) { const x = l[k], z = l[k + 2]; l[k] = x * c + z * n; l[k + 2] = z * c - x * n } return this }
  /** Where the digits of its number lie: from which corner to which, how large they are, and which digit each is. */ marks: Mark[] = []
  /** Digits of a racing number, h tall. lay puts each flat digit onto the body; without it they stay flat. */
  digits(text: string, h: number, o: Put = {}, lay: (g: Geo) => Geo = (g) => g) {
    const w = h * 0.7, t = text.slice(0, 2); [...t].forEach((ch, k) => { const g = digit(ch, w, h), from = this.count; if (!g) return; this.put(lay(move(g, (k - (t.length - 1) / 2) * w * 0.82, 0, 0)), 'number', o); this.marks.push({ from, to: this.count, w, h, k }) }); return this
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry(), n = this.count, B = new Uint32Array(this.bytes.buffer, 0, n * 4), si = new Uint32Array(n), sw = new Uint32Array(n), c = new Uint32Array(n), s = new Uint32Array(n), nor = new Int8Array(n * 4), bytes = (a: Uint32Array) => new Uint8Array(a.buffer)
    for (let k = 0; k < n; k++) { c[k] = B[k * 4]; s[k] = B[k * 4 + 1]; si[k] = B[k * 4 + 2]; sw[k] = B[k * 4 + 3]; for (let j = 0; j < 3; j++) nor[k * 4 + j] = Math.round(clamp(this.n[k * 3 + j], -1, 1) * 127) }
    const put = (name: string, a: any, size: number, norm = false) => g.setAttribute(name, new BufferAttribute(a, size, norm))
    put('position', new Float32Array(this.p.subarray(0, n * 3)), 3); put('normal', nor, 4, true); put('color', bytes(c), 4, true); put('aSurf', bytes(s), 4, true); put('uv', this.uv.slice(0, n * 2), 2); put('skinIndex', bytes(si), 4); put('skinWeight', bytes(sw), 4, true)
    g.setIndex(new BufferAttribute(n > 65535 ? this.i.slice(0, this.corners) : new Uint16Array(this.i.subarray(0, this.corners)), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g
  }
}

export interface Mark { from: number; to: number; w: number; h: number; k: number }
/** One flat digit, or nothing for any other letter. */
const digit = (ch: string, w: number, h: number) => { const d = ch.charCodeAt(0) - 48; return d < 0 || d > 9 ? undefined : decal(w, h, [d / 10 + 0.004, 0.504, (d + 1) / 10 - 0.004, 0.996]) }
/** The same shape with another number of as many digits: they lie where they lay, and show another part of the picture. */
export function renumber(g: BufferGeometry, marks: Mark[], text: string): BufferGeometry {
  const out = new BufferGeometry(), uv = new Float32Array(g.attributes.uv.array); for (const m of marks) { const u = digit(text[m.k], m.w, m.h)!.uv!; for (let i = m.from * 2; i < m.to * 2; i++) uv[i] = u[(i - m.from * 2) % u.length] }
  for (const k in g.attributes) out.setAttribute(k, k === 'uv' ? new BufferAttribute(uv, 2) : g.attributes[k]); out.setIndex(g.index); out.boundingBox = g.boundingBox!.clone(); out.boundingSphere = g.boundingSphere!.clone(); return out
}

/** The picture sheet: digits along the top half, plain white below. */
let sheet: CanvasTexture | undefined
function pictures() {
  if (sheet) return sheet
  const [c, x] = canvas(1024, 256); x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#101114'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 118px "Arial Black", "Helvetica Neue", Impact, Roboto, sans-serif'
  for (let d = 0; d < 10; d++) { x.save(); x.beginPath(); x.rect(d * 102.4, 0, 102.4, 128); x.clip(); x.translate(d * 102.4 + 49, 69); const w = x.measureText(String(d)).width; x.scale(Math.min(1, 84 / w), 1); x.fillText(String(d), 0, 0); x.restore() }
  sheet = new CanvasTexture(c); sheet.colorSpace = SRGBColorSpace; sheet.anisotropy = 4; return sheet
}
/** What each vehicle may change about its paint: colours, brake lights, belts, and shine (0..1), the rainbow of an unbeatable one. */
export interface PaintUniforms { uPaint: { value: Color }; uPaint2: { value: Color }; uBrake: { value: number }; uBelt: { value: number }; uShine: { value: number } }
/** A hook at lit: what has light of its own (Paint.fill) has an edge as well, however dark it is painted. */
export const EDGE = 'color += vec3f(0.6, 0.7, 0.9) * more.x * pow(1.0 - saturate(dot(spot.view, s.normal)), 3.5);'
/** Reads what each point is made of. surf: roughness, metal, lacquer, glow. */
const BODY: Hook = {
  name: 'vehicle', alike: true, attrs: 'aSurf: vec4f', vary: `surf: vec4f
#if !PLAIN
rest: vec3f, @flat belt: f32
#endif`,
  vertex: /* wgsl */`
    let slot = u32(in.color.a * 6.375 + 0.5); var coat = in.color.rgb * in.color.rgb; v.surf = vec4f(in.aSurf.xyz, in.aSurf.w * 4.0);
    if (slot == 1u) { coat *= m.uPaint; } else if (slot == 2u) { coat *= m.uPaint2; } else if (slot == 3u) { v.surf.w *= 1.0 + m.uBrake * 9.0; }
    if (slot == 5u) { coat *= o.color.rgb; }
    c = vec4f(coat, 1);
#if !PLAIN
    v.rest = p; v.belt = select(0.0, 1.0, slot == 4u);
#endif
    let foot = vec2f(o.a.w, o.c.w);
#if HOP
    { let k = foot.x * 1.7 + foot.y * 2.3; let t = g.time * (5.0 + fract(k) * 3.0) + k * 6.0; p.y += abs(sin(t)) * 0.16 * smoothstep(-0.2, 0.6, sin(g.time * 0.7 + foot.x * 0.05)); p.x += in.position.y * sin(t * 0.5) * 0.06; }
#endif
#if WAVE
    { let f = max(0.0, p.x - 0.05); let t = f * 5.0 - g.time * 7.0 * g.wind.w + foot.x * 0.7 + foot.y; let k = min(f, 1.4) * (0.5 + 0.5 * g.wind.z); n.x -= n.z * cos(t) * 0.6 * k; p.z += sin(t) * 0.12 * k; }
#endif`,
  surface: /* wgsl */`
    var glow = v.surf.w; s.rough = v.surf.x; s.metal = v.surf.y;
#if RICH
    s.coat *= v.surf.z;
#else
    s.rough = mix(s.rough, 0.16, v.surf.z);
#endif
#if !PLAIN
    if (v.belt > 0.5) { let q = fract((v.rest.z * select(1.0, -1.0, v.rest.y > 0.45) - m.uBelt) * 4.0); s.albedo *= 0.35 + 0.65 * smoothstep(0.08, 0.16, q) * smoothstep(0.66, 0.58, q); }
    if (m.uShine > 0.0) { s.albedo = mix(s.albedo, 0.5 + 0.5 * cos(2.0 * PI * (v.rest.z * 0.35 + v.rest.y * 0.3 - g.time * 1.6 + vec3f(0, 0.33, 0.67))), m.uShine * 0.65); glow += m.uShine * 0.35; }
#endif
    s.glow += s.albedo * glow;`,
  lit: EDGE,
}
/** Paint, rubber, chrome, cloth and lamps in one material: what each point is made of is written in the mesh. */
export function paintMaterial(g: Game, paint: Tint, accent: Tint, o: { /** Copies hop up and down, as a crowd does. */ hop?: boolean; /** Anything far from its foot along x flutters, as a flag does. */ wave?: boolean; /** Without lacquer, belts and the rainbow. */ plain?: boolean } = {}): MeshStandardMaterial & { userData: PaintUniforms } {
  const rich = !o.plain && g.render.quality.name !== 'low', m = (rich ? new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.04 }) : new MeshStandardMaterial()) as MeshStandardMaterial
  m.vertexColors = true; m.map = pictures(); m.name = 'vehicle'
  const uniforms: PaintUniforms = { uPaint: { value: toColor(paint, new Color()) }, uPaint2: { value: toColor(accent, new Color()) }, uBrake: { value: 0 }, uBelt: { value: 0 }, uShine: { value: 0 } }
  Object.assign(m.userData, uniforms); return hook(m, { ...BODY, uniforms: { ...uniforms }, alike: !o.wave, flags: { RICH: rich, PLAIN: !!o.plain, HOP: !!o.hop, WAVE: !!o.wave } }) as any
}
/** Turns a shop's bones and geometry into a mesh with its own skeleton. */
export function weld(geometry: BufferGeometry, bones: Shop['bones'], material: Material) {
  const mesh = new SkinnedMesh(geometry, material), by: Record<string, Bone> = {}, list = bones.map((b) => { const x = new Bone(); x.name = b.name; by[b.name] = x; return x })
  bones.forEach((b, k) => { const p = b.parent ? bones.find((x) => x.name === b.parent)! : null; list[k].position.set(b.at[0] - (p?.at[0] ?? 0), b.at[1] - (p?.at[1] ?? 0), b.at[2] - (p?.at[2] ?? 0)); (b.parent ? by[b.parent] : mesh).add(list[k]) })
  mesh.updateMatrixWorld(true); mesh.bind(new Skeleton(list)); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = geometry.boundingSphere!.clone(); mesh.boundingSphere.radius *= 1.25
  return { mesh, bones: by }
}
