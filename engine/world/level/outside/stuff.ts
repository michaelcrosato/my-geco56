// Gathers what a house is made of outside: everything of one surface becomes one shape, however many boards, stones and tiles that are, so that a house costs a few draw calls.
import { BufferAttribute, BufferGeometry, Color, Euler, IcosahedronGeometry, Matrix4, Mesh, Quaternion, Vector3, type Material } from 'three'
import { boxGeometry } from '../../props'
import type { Sheet, Stills } from '../mesh'
import type { Run } from '../lattice'
import type { Surf } from '../surface'
import type { Pane } from './fronts'
import { area, cross, dot, unit, type V3 } from './solid'

export interface How { /** Belongs to the roof: it goes when somebody looks into the house from above. */ top?: boolean; /** A detail that nobody sees from afar. */ fine?: boolean; yaw?: number; pitch?: number; roll?: number; round?: number }
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _p = new Vector3(), _one = new Vector3(1, 1, 1), boxes = new Map<string, BufferGeometry>()
export class Stuff {
  /** All shapes that count from afar, with their surface. */ private readonly large = new Map<Sheet, Surf>()
  constructor(readonly stills: Stills) {}
  sheet(s: Surf, o: How = {}): Sheet { const S = this.stills.sheet(s, -1, !!o.top, true /* all in one batch: see Outside.shade */, o.fine ? 46 : undefined); if (!o.fine && !this.large.has(S)) this.large.set(S, s); return S }
  /** A flat face with its picture laid on upright, in metres of the world: courses go on from face to face. Its corners may come either way round; the first one sees all others. soft: another way to face for each corner. */
  face(p: V3[], n: V3, s: Surf, o: How = {}, soft?: (p: V3) => V3) {
    if (p.length < 3) return; if (dot(area(p), n) < 0) p = [p[0], ...p.slice(1).reverse()]; const S = this.sheet(s, o), up = Math.abs(n[1]) > 0.999, u: V3 = up ? [1, 0, 0] : unit(cross([0, 1, 0], n)), rise = Math.sqrt(Math.max(1e-9, 1 - n[1] * n[1])), at = p.map((q) => { const m = soft ? soft(q) : n; return S.vert(q[0], q[1], q[2], m[0], m[1], m[2], dot(q, u), up ? -q[2] * Math.sign(n[1]) : q[1] / rise) }); for (let i = 1; i + 1 < at.length; i++) S.idx.push(at[0], at[i], at[i + 1])
  }
  box(s: Surf, w: number, h: number, d: number, x: number, y: number, z: number, o: How = {}) {
    const r = o.round ?? 0, key = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r}`; let g = boxes.get(key); if (!g) boxes.set(key, g = boxGeometry(w, h, d, r, 1))
    this.shape(s, g, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ')), _one), o)
  }
  /** Any shape whose uv count metres. */
  shape(s: Surf, g: BufferGeometry, m: Matrix4, o: How = {}) { const S = this.sheet(s, o), from = S.uv.length; S.add(g, m); for (let i = from; i < S.uv.length; i++) S.uv[i] /= S.tile }
  /** A beam from place to place: w across, h high, seen along it. up says where its upper side looks. */
  beam(s: Surf, a: V3, b: V3, w: number, h: number, up: V3 = [0, 1, 0], o: How = {}) {
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), r = unit(cross(up, t)), u = cross(t, r), P = (e: V3, i: number, j: number): V3 => [e[0] + r[0] * i * w / 2 + u[0] * j * h / 2, e[1] + r[1] * i * w / 2 + u[1] * j * h / 2, e[2] + r[2] * i * w / 2 + u[2] * j * h / 2], S = this.sheet(s, o), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), neg = (v: V3): V3 => [-v[0], -v[1], -v[2]]
    const quad = (p: V3[], n: V3, x: number, y: number) => { const i = S.vert(...p[0], ...n, 0, 0); S.vert(...p[1], ...n, x, 0); S.vert(...p[2], ...n, x, y); S.vert(...p[3], ...n, 0, y); S.idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    quad([P(b, 1, -1), P(a, 1, -1), P(a, 1, 1), P(b, 1, 1)], r, len, h); quad([P(a, -1, -1), P(b, -1, -1), P(b, -1, 1), P(a, -1, 1)], neg(r), len, h); quad([P(a, -1, 1), P(b, -1, 1), P(b, 1, 1), P(a, 1, 1)], u, len, w); quad([P(b, -1, -1), P(a, -1, -1), P(a, 1, -1), P(b, 1, -1)], neg(u), len, w); quad([P(a, 1, -1), P(a, -1, -1), P(a, -1, 1), P(a, 1, 1)], neg(t), w, h); quad([P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], t, w, h)
  }
  /** A pipe, or part of one, from place to place: r may change from piece to piece as with tiles laid one over the other. from, to: how far round, 0 is upwards. */
  tube(s: Surf, a: V3, b: V3, r: number, o: How & { r2?: number; from?: number; to?: number; sides?: number; up?: V3; inside?: boolean } = {}) {
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = unit(cross(t, o.up ?? (Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]))), y = cross(x, t), n = o.sides ?? 8, f = o.from ?? 0, e = o.to ?? Math.PI * 2, S = this.sheet(s, o), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), r2 = o.r2 ?? r, sg = o.inside ? -1 : 1, ring: number[] = []
    for (let i = 0; i <= n; i++) { const q = f + (e - f) * i / n, c = Math.cos(q), d = Math.sin(q), N: V3 = [y[0] * c + x[0] * d, y[1] * c + x[1] * d, y[2] * c + x[2] * d]; for (const [p, R, v] of [[a, r, 0], [b, r2, len]] as const) ring.push(S.vert(p[0] + N[0] * R, p[1] + N[1] * R, p[2] + N[2] * R, N[0] * sg, N[1] * sg, N[2] * sg, q * r, v)) }
    for (let i = 0; i < n; i++) { const k = i * 2, q = [ring[k], ring[k + 2], ring[k + 3], ring[k + 1]]; if (o.inside) q.reverse(); S.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]) }
  }
  /** Runs a profile along an edge of the house, mitred at its corners: points [out of the edge, height] from the inner side over the top to the outer side. */
  sweep(s: Surf, r: Run, pts: [number, number][], o: How & { left?: number; right?: number; ends?: boolean } = {}) {
    const S = this.sheet(s, o), a = o.left ?? 0, b = r.len - (o.right ?? 0), off = (e: Run['left'], d: number, cut?: number) => cut !== undefined || e === 'on' ? 0 : e === 'in' ? d : -d, P = (q: number, d: number, h: number): V3 => [r.x + r.dx * q + r.nx * d, h, r.z + r.dz * q + r.nz * d], u = (q: number) => (r.x + r.dx * q) * r.dx + (r.z + r.dz * q) * r.dz; let v = 0
    for (let i = 0; i + 1 < pts.length; i++) {
      const [d0, h0] = pts[i], [d1, h1] = pts[i + 1], l = Math.hypot(d1 - d0, h1 - h0); if (l < 1e-6) continue; const nd = -(h1 - h0) / l, nh = (d1 - d0) / l, N: V3 = [r.nx * nd, nh, r.nz * nd], q0 = a + off(r.left, d0, o.left), q1 = a + off(r.left, d1, o.left), e0 = b - off(r.right, d0, o.right), e1 = b - off(r.right, d1, o.right); if (e0 <= q0 || e1 <= q1) { v += l; continue } // shorter than it is deep
      const k = S.vert(...P(q1, d1, h1), ...N, u(q1), -v - l); S.vert(...P(e1, d1, h1), ...N, u(e1), -v - l); S.vert(...P(e0, d0, h0), ...N, u(e0), -v); S.vert(...P(q0, d0, h0), ...N, u(q0), -v); S.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); v += l
    }
    for (const [e, q, g] of [[r.left, a, -1], [r.right, b, 1]] as const) if (o.ends && (e === 'on' || (g < 0 ? o.left : o.right) !== undefined)) this.face(pts.map(([d, h]) => P(q, d, h)), [r.dx * g, 0, r.dz * g], s, o)
  }
  /** The same outline all along a stretch of wall, from s0 to s1: points [out of the wall, height] once round, the first one where it stands on the wall. */
  prism(s: Surf, r: Run, s0: number, s1: number, pts: [number, number][], o: How = {}) {
    const P = (q: number, [d, h]: [number, number]): V3 => [r.x + r.dx * q + r.nx * d, h, r.z + r.dz * q + r.nz * d], turn = Math.sign(pts.reduce((n, [d, h], i) => { const [e, k] = pts[(i + 1) % pts.length]; return n + d * k - e * h }, 0))
    this.face(pts.map((p) => P(s0, p)), [-r.dx, 0, -r.dz], s, o); this.face(pts.map((p) => P(s1, p)), [r.dx, 0, r.dz], s, o); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return; const d = (q[1] - p[1]) / l * turn, h = -(q[0] - p[0]) / l * turn; this.face([P(s0, p), P(s1, p), P(s1, q), P(s0, q)], [r.nx * d, h, r.nz * d], s, o) })
  }
  /** A plate t thick: p goes round its middle, n looks out of its broad side. */
  plate(s: Surf, p: V3[], n: V3, t: number, o: How = {}) {
    const off = (q: V3, k: number): V3 => [q[0] + n[0] * k, q[1] + n[1] * k, q[2] + n[2] * k], mid = p.reduce((m, q): V3 => [m[0] + q[0] / p.length, m[1] + q[1] / p.length, m[2] + q[2] / p.length], [0, 0, 0] as V3); this.face(p.map((q) => off(q, t / 2)), n, s, o); this.face(p.map((q) => off(q, -t / 2)), [-n[0], -n[1], -n[2]], s, o)
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], e = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], n)), out = dot(e, a) > dot(e, mid) ? e : [-e[0], -e[1], -e[2]] as V3; this.face([off(a, t / 2), off(b, t / 2), off(b, -t / 2), off(a, -t / 2)], out, s, o) })
  }
  /** A flat round lid. */
  disc(s: Surf, at: V3, n: V3, r: number, o: How = {}) { const u = unit(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : cross([0, 1, 0], n)), v = cross(n, u), p: V3[] = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, c = Math.cos(a) * r, d = Math.sin(a) * r; p.push([at[0] + u[0] * c + v[0] * d, at[1] + u[1] * c + v[1] * d, at[2] + u[2] * c + v[2] * d]) } this.face(p, n, s, o) }
  /** Something small and round, such as a flower. */
  lump(s: Surf, at: V3, r: number, yaw: number, o: How = { fine: true }) { this.shape(s, ball ??= new IcosahedronGeometry(1, 0), _m.compose(_p.set(...at), _q.setFromEuler(_e.set(yaw * 0.7, yaw, 0)), new Vector3(r, r * 0.85, r)), o) }
  /** All of it in one shape of plain colours, with windows that shine. */
  far(m: Material, panes: Pane[], light: (p: Pane) => Color): Mesh | undefined {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], lit: number[] = [], idx: number[] = []; for (const [S, s] of this.large) { const c = this.stills.surfaces.color(s), at = pos.length / 3; for (const v of S.pos) pos.push(v); for (const v of S.nor) nor.push(v); for (let i = 0; i < S.pos.length / 3; i++) { col.push(c.r, c.g, c.b); lit.push(0) } for (const i of S.idx) idx.push(at + i) }
    for (const p of panes) { const c = light(p), t = unit(cross([0, 1, 0], p.n)), i = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(p.at[0] + t[0] * a * p.w, p.at[1] + b * p.h, p.at[2] + t[2] * a * p.w); nor.push(...p.n); col.push(c.r, c.g, c.b); lit.push(1) } idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    if (!idx.length) return; const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.setAttribute('aLit', new BufferAttribute(new Float32Array(lit), 1)); g.setIndex(idx); const x = new Mesh(g, m); x.name = 'house from afar'; x.castShadow = true; x.matrixAutoUpdate = false; x.userData.noCollide = true; return x
  }
}
let ball: BufferGeometry | undefined
