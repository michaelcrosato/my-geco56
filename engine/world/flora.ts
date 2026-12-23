// Plants, rocks and landmarks grown from numbers: no files, any size, and all of one painterly family.
// Everything leafy shares one material and one set of painted pictures, so a whole forest is a handful of draw calls.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, IcosahedronGeometry, MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, Vector4, type Material, type Texture } from 'three'
import type { Game } from '../game'
import { Rng, clamp, lerp, noise3, smooth } from '../core/math'
import { GLOBALS, ownPaint } from '../render/chunks'
import { bakeArray, COVER_GLSL, NOISE_GLSL } from './bake'
import { LEAF_LIGHT } from './grass'
import { GRID_GLSL } from './terrain'

/** Painted pictures, by layer. */
export const PIC = { round: 0, small: 1, pine: 2, frond: 3, fern: 4, strand: 5, big: 6, bark: 7, twig: 8, maple: 9, skin: 10, birch: 11, blossom: 12, ivy: 13, scale: 14, plain: 15, foliage: 16, pine2: 17 } as const
type Pic = keyof typeof PIC
type P3 = [number, number, number]

// ---- building geometry ----
const _c = new Color()
const rgb = (s: string | number[]): P3 => typeof s === 'string' ? (_c.set(s), [_c.r, _c.g, _c.b]) : s as P3
export const mixc = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const ramp = (c: P3[], t: number): P3 => { t = clamp(t) * (c.length - 1); const i = Math.min(c.length - 2, Math.floor(t)); return c.length === 1 ? c[0] : mixc(c[i], c[i + 1], t - i) }
const norm = (v: P3): P3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Collects triangles. leaf marks what lets light through; sway is how far the wind moves it. */
export class Shape {
  /** Toy style: smooth plain shapes, no painted leaves. Set while a toy world builds its plants. */ static toy = false; /** Weak devices: crowns without tufts. */ static bare = false
  p: number[] = []; n: number[] = []; c: number[] = []; t: number[] = []; s: number[] = []; i: number[] = []
  constructor(readonly tall = 1, /** How far the top moves in the wind. */ readonly give = 1) {}
  get count() { return this.s.length }
  v(p: P3, n: P3, c: P3, u: number, v: number, pic: number, leaf = 0, sway = -1) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.t.push(u, v, Shape.toy ? PIC.plain : pic, Shape.toy ? Math.min(leaf, 0.15) + Math.max(0, leaf - 1) : leaf); const h = clamp(p[1] / this.tall); this.s.push(sway >= 0 ? sway : h * h * this.give * 0.22 + leaf * 0.05); return this.count - 1 }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c) }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d) }
  /** A bent tube through points with a radius at each. */
  tube(pts: P3[], rad: number[], sides: number, col: (t: number, a: number) => P3, pic: Pic, wrap = 2, tile = 1, lobes = 0, cap = false) {
    let run = 0, ref: P3 = Math.abs(norm(add(pts[1], pts[0], -1))[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const start = this.count
    for (let k = 0; k < pts.length; k++) {
      const d = norm(add(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(0, k - 1)], -1)), x = norm(cross(ref, d)), y = cross(d, x); ref = cross(x, d).map((q) => -q) as P3; ref = y; if (k) run += Math.hypot(...add(pts[k], pts[k - 1], -1))
      for (let s = 0; s <= sides; s++) { const a = s / sides * Math.PI * 2, r = rad[k] * (lobes ? 1 + lobes * Math.max(0, 1 - k / 1.6) * (0.5 + 0.5 * Math.cos(a * 4 + 0.7)) : 1), n = norm(add([x[0] * Math.cos(a), x[1] * Math.cos(a), x[2] * Math.cos(a)], y, Math.sin(a))); this.v(add(pts[k], n, r), n, col(k / (pts.length - 1), a), s / sides * wrap, run / tile, PIC[pic]) }
    }
    const w = sides + 1; for (let k = 0; k + 1 < pts.length; k++) for (let s = 0; s < sides; s++) { const a = start + k * w + s; this.quad(a, a + 1, a + w + 1, a + w) }
    if (cap) { const e = pts[pts.length - 1], d = norm(add(e, pts[pts.length - 2], -1)), m = this.v(e, d, col(1, 0), 0.5, run / tile, PIC[pic]), b = start + (pts.length - 1) * w; for (let s = 0; s < sides; s++) this.tri(b + s, b + s + 1, m) }
  }
  /** A flat picture standing at a place: x and y are half its width and height. Normals come from bend, so many of them shade like one round thing. */
  card(at: P3, x: P3, y: P3, pic: Pic, col: (p: P3) => P3, bend: (p: P3) => P3, leaf = 1, flip = 0) {
    const q: number[] = []; for (const [a, b] of Shape.toy ? [[0, -1], [0.55, 0], [0, 1], [-0.55, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = add(add(at, x, a), y, b); q.push(this.v(p, bend(p), col(p), (flip & 1 ? -a : a) * 0.5 + 0.5, (flip & 2 ? -b : b) * 0.5 + 0.5, PIC[pic], leaf)) } this.quad(q[0], q[1], q[2], q[3])
  }
  /** A round lump. */
  ball(at: P3, r: P3, detail: number, col: (p: P3, n: P3) => P3, pic: Pic, leaf = 0, wob = 0, seed = 0, uv = 1) {
    const g = ico(detail), s = this.count
    if (pic === 'foliage') { // the picture is laid on face by face: wrapped round, it would smear along the seam
      const at3 = (k: number): P3 => { const n = g.v[k], w = 1 + (wob ? noise3(n[0] * 1.7 + seed, n[1] * 1.7, n[2] * 1.7) * wob : 0); return [at[0] + n[0] * r[0] * w, at[1] + n[1] * r[1] * w, at[2] + n[2] * r[2] * w] }
      for (const f of g.f) { const a = add(add(g.v[f[0]], g.v[f[1]]), g.v[f[2]]).map(Math.abs), ax = a[0] > a[1] && a[0] > a[2] ? [2, 1] : a[1] > a[2] ? [0, 2] : [0, 1], i = f.map((k) => { const n = g.v[k], p = at3(k), m = norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]); return this.v(p, m, col(p, m), n[ax[0]] * 1.1 * uv + seed, n[ax[1]] * 1.1 * uv, PIC[pic], leaf) }); this.tri(i[0], i[1], i[2]) } return
    }
    for (let k = 0; k < g.v.length; k++) { const n = g.v[k], w = 1 + (wob ? noise3(n[0] * 1.7 + seed, n[1] * 1.7, n[2] * 1.7) * wob : 0), p: P3 = [at[0] + n[0] * r[0] * w, at[1] + n[1] * r[1] * w, at[2] + n[2] * r[2] * w], m = norm([n[0] / r[0], n[1] / r[1], n[2] / r[2]]); this.v(p, m, col(p, m), (Math.atan2(n[0], n[2]) / 6.283 + 0.5) * 3 * uv, n[1] * 1.2 * uv, PIC[pic], leaf) } for (const f of g.f) this.tri(s + f[0], s + f[1], s + f[2])
  }
  /** Spins an outline of [radius, height] around the up axis. */
  lathe(at: P3, line: [number, number][], sides: number, col: (t: number, a: number) => P3, pic: Pic, tile = 1, lobes = 0, count = 8, tilt: P3 = [0, 1, 0]) {
    const s = this.count, up = norm(tilt), x = norm(cross([0, 0, 1], up)), z = cross(x, up); let run = 0
    for (let k = 0; k < line.length; k++) {
      const a0 = line[Math.max(0, k - 1)], a1 = line[Math.min(line.length - 1, k + 1)], dr = a1[0] - a0[0], dy = a1[1] - a0[1]; if (k) run += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])
      for (let q = 0; q <= sides; q++) { const a = q / sides * Math.PI * 2, r = line[k][0] * (1 + lobes * (Math.abs(Math.cos(a * count / 2)) - 0.6)), c = Math.cos(a), si = Math.sin(a), out: P3 = [x[0] * c + z[0] * si, x[1] * c + z[1] * si, x[2] * c + z[2] * si]; let n = norm(add([out[0] * dy, out[1] * dy, out[2] * dy], up, -dr)); if (lobes) { const w = -lobes * count * 0.5 * Math.sin(a * count) * 0.9, t: P3 = [-x[0] * si + z[0] * c, 0, -x[2] * si + z[2] * c]; n = norm(add(n, t, -w)) } this.v(add(add(at, out, r), up, line[k][1]), n, col(k / (line.length - 1), a), q / sides * Math.max(1, Math.round(line[Math.floor(line.length / 2)][0] * 6.28 / tile)), run / tile, PIC[pic]) }
    }
    const w = sides + 1; for (let k = 0; k + 1 < line.length; k++) for (let q = 0; q < sides; q++) { const a = s + k * w + q; this.quad(a, a + w, a + w + 1, a + 1) }
  }
  build(): BufferGeometry {
    const g = new BufferGeometry(), f = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n)
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aPic', f(this.t, 4)); g.setAttribute('gSway', f(this.s, 1)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g
  }
}
const icos: { v: P3[]; f: [number, number, number][]; near: number[][] }[] = []
/** A ball of triangles with shared corners. */
export function ico(detail: number) {
  if (icos[detail]) return icos[detail]
  const g = new IcosahedronGeometry(1, [0, 1, 2, 4, 7, 11][detail]), p = g.attributes.position, seen = new Map<string, number>(), v: P3[] = [], ids: number[] = []
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; let id = seen.get(k); if (id === undefined) { seen.set(k, id = v.length); v.push(norm([p.getX(i), p.getY(i), p.getZ(i)])) } ids.push(id) }
  const f: [number, number, number][] = [], near: number[][] = v.map(() => []); for (let i = 0; i < ids.length; i += 3) { f.push([ids[i], ids[i + 1], ids[i + 2]]); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { near[ids[i + a]].push(ids[i + b]); near[ids[i + b]].push(ids[i + a]) } }
  return icos[detail] = { v, f, near }
}
const sphereDir = (k: number, n: number, turn = 0): P3 => { const y = 1 - (k + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = k * 2.39996 + turn; return [Math.cos(a) * r, y, Math.sin(a) * r] }

// ---- trees ----
export interface LeafColors { dark: string; mid: string; light: string }
interface Bark { dark: string; light: string; pic?: Pic }
const BARKS = { oak: { dark: '#3d2a1c', light: '#7d5a3c' }, grey: { dark: '#3a3632', light: '#7f776c' }, birch: { dark: '#8d897f', light: '#f2efe6', pic: 'birch' as Pic }, pine: { dark: '#44261a', light: '#96603f' }, palm: { dark: '#5d4a34', light: '#a88f68', pic: 'scale' as Pic }, pale: { dark: '#6d6152', light: '#b5a68e' }, black: { dark: '#1b181a', light: '#4d484a' }, cherry: { dark: '#33201f', light: '#6d4b45' } }
type BarkName = keyof typeof BARKS
const barkCol = (b: Bark, r: Rng) => { const d = rgb(b.dark), l = rgb(b.light), k = r.range(0.35, 0.6); return (t: number, a = 0) => mixc(d, l, clamp(k * 0.5 + t * 0.45 + 0.22 * Math.cos(a - 0.8))) }

/** A puff of leaves: pictures of twigs around a dark heart. */
function puff(s: Shape, r: Rng, at: P3, rad: number, squash: number, n: number, size: number, leaf: LeafColors, pic: Pic, crown: P3, lift: [number, number], core: number, jit = 0.5, slim = false, heart = 0.72) {
  const cols = [rgb(leaf.dark), rgb(leaf.mid), rgb(leaf.light)], hue = r.range(-0.12, 0.12), turn = r.range(0, 6)
  const shade = (p: P3): P3 => { const h = clamp((p[1] - lift[0]) / (lift[1] - lift[0])), out = clamp(Math.hypot((p[0] - at[0]) / rad, (p[1] - at[1]) / rad / squash, (p[2] - at[2]) / rad) - 0.35), up = clamp((p[1] - at[1]) / (rad * squash) * 0.5 + 0.5); return ramp(cols, clamp(0.02 + h * (slim ? 0.5 : 0.36) + up * (slim ? 0.2 : 0.42) + out * 0.2 + hue * (slim ? 0.5 : 1))) }
  const bend = (p: P3): P3 => norm(add(add(norm([p[0] - at[0], (p[1] - at[1]) / squash, p[2] - at[2]]), norm(slim ? [p[0] - crown[0], 0, p[2] - crown[2]] : add(p, crown, -1)), slim ? 1.5 : 0.75), [0, 1, 0], 0.32))
  if (Shape.toy) { s.ball(at, [rad, rad * squash, rad], core > 0 ? 2 : core + 1, (p) => mixc(shade(p), cols[1], 0.3), 'plain', 0.15, 0.1, r.range(0, 9)); if (core >= 1 && !Shape.bare) for (let k = 0; k < 7; k++) { const a = turn + k * 2.4, up = 0.85 - k * 0.2, f = Math.sqrt(Math.max(0, 1 - up * up)), q = rad * r.range(0.34, 0.46), c: P3 = [at[0] + Math.cos(a) * f * rad * 0.82, at[1] + up * rad * squash * 0.82, at[2] + Math.sin(a) * f * rad * 0.82], t = clamp(0.5 + up * 0.55 + r.range(-0.12, 0.12)); s.ball(c, [q, q * 0.86, q], 1, (p) => mixc(mixc(cols[0], cols[1], clamp(t * 1.5)), cols[2], clamp(t * 0.75 - 0.25 + (p[1] - c[1]) / q * 0.28)), 'plain', 0.15, 0.12, r.range(0, 9)) } return }
  if (core >= 0) { const dk = mixc(cols[0], cols[1], pic === 'blossom' ? 0.6 : 0.18); s.ball(at, [rad * heart, rad * heart * squash, rad * heart], core, (p) => mixc(dk, shade(p), heart > 0.8 ? 0.85 : 0.6), pic === 'blossom' ? 'plain' : 'foliage', 0.4, 0.3, r.range(0, 9), rad * 0.55) }
  for (let k = 0; k < n; k++) {
    const d = sphereDir(k, n, turn), c = add(at, [d[0], d[1] * squash, d[2]], rad * r.range(0.6, 0.86)), nrm = norm(add(d, [r.range(-jit, jit), r.range(-jit, jit) + 0.15, r.range(-jit, jit)])), a = r.range(0, 6.283), z = Math.abs(nrm[1]) > 0.9 ? [1, 0, 0] as P3 : [0, 1, 0] as P3, x0 = norm(cross(z, nrm)), y0 = cross(nrm, x0), w = size * r.range(0.8, 1.2)
    const x: P3 = add([x0[0] * Math.cos(a) * w, x0[1] * Math.cos(a) * w, x0[2] * Math.cos(a) * w], y0, Math.sin(a) * w), y: P3 = add([y0[0] * Math.cos(a) * w, y0[1] * Math.cos(a) * w, y0[2] * Math.cos(a) * w], x0, -Math.sin(a) * w); s.card(c, x, y, pic, shade, bend, 1, k)
  }
}
export interface TreeSpec {
  tall: number; r: number; /** Radius of the trunk at the ground. */ trunk: number; bark: BarkName; leaf?: LeafColors; pic?: Pic
  /** 0..1: where the crown begins. */ from: number; puffs: number; puffR: number; squash?: number; card?: number; /** round, flat like an acacia, tall like a poplar, hanging like a willow. */ form?: 'round' | 'flat' | 'tall' | 'weep' | 'bare'
  bend?: number; stems?: number; roots?: number; vines?: LeafColors; twist?: number
}
/** A broadleaf tree at one of three levels of detail. */
export function tree(seed: number, o: TreeSpec, lod: number): BufferGeometry {
  const r = new Rng(`tree${seed}`), s = new Shape(o.tall, 1), H = o.tall, form = o.form ?? 'round', bark = BARKS[o.bark] as Bark, bc = barkCol(bark, r), pic = o.pic ?? 'round', q = o.squash ?? 0.8, tubePic = bark.pic ?? 'bark'
  const lean = r.range(0, 6.283), bend = (o.bend ?? 0.12) * H, trunkTop = form === 'bare' ? 0.86 : lerp(o.from, 1, form === 'tall' ? 0.8 : 0.42), seg = [7, 4, 2][lod], sides = [8, 6, 4][lod], pts: P3[] = [], rad: number[] = []
  const wob = r.range(0, 9), axis = (t: number): P3 => [Math.cos(lean) * bend * t * t + noise3(wob, t * 2.2, 1) * H * 0.05 * (o.twist ?? 1), t * H * trunkTop, Math.sin(lean) * bend * t * t + noise3(wob, t * 2.2, 5) * H * 0.05 * (o.twist ?? 1)]
  for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push(k ? axis(t) : [0, -0.25, 0]); rad.push(o.trunk * (1 + 0.75 * Math.max(0, 1 - t * 6)) * lerp(1, 0.42, t)) }
  s.tube(pts, rad, sides, (t, a) => bc(t, a), tubePic, Math.max(1, Math.round(o.trunk * 4)), 1.6, o.roots ?? 0.35, form === 'bare')
  const top = pts[pts.length - 1], base = o.from * H, crown: P3 = [top[0], lerp(base, H, 0.42), top[2]], lift: [number, number] = [base - o.puffR * 0.6, H], heads: { at: P3; r: number }[] = []
  // Where the leaves sit: slim crowns follow the bend of their trunk.
  const mid = (y: number): P3 => form === 'tall' ? axis(clamp(y / (H * trunkTop))) : crown
  if (form !== 'bare') {
    heads.push({ at: [top[0] * 1.05, H - o.puffR * q, top[2] * 1.05], r: o.puffR })
    for (let k = 1; k < o.puffs; k++) {
      const u = (k - 0.5) / (o.puffs - 1), a = k * 2.39996 + lean, h = form === 'flat' ? lerp(0.8, 0.97, r.next()) : form === 'tall' ? lerp(0.03, 0.9, u) + r.range(-0.03, 0.03) : lerp(0.05, 0.72, u * 0.7 + r.next() * 0.3), wide = form === 'flat' ? Math.sqrt(u) : form === 'tall' ? Math.sin(Math.PI * (0.25 + h * 0.62)) : Math.sin(Math.PI * clamp(0.28 + h * 0.62)), rr = (o.r - o.puffR * 0.55) * wide * (form === 'tall' ? r.range(0.05, 0.6) : r.range(0.72, 1.05))
      const y = lerp(base, H - o.puffR * q, h), c = mid(y); heads.push({ at: [c[0] + Math.cos(a) * rr, y, c[2] + Math.sin(a) * rr], r: o.puffR * r.range(0.72, 1.08) * (form === 'tall' ? lerp(1.2, 0.62, h) : 1) })
    }
  }
  // Branches reach for them.
  const limb = (from: P3, to: P3, r0: number, n: number, sd: number, sag = 0.12) => { const m = add(from, add(to, from, -1), 0.5), l = Math.hypot(...add(to, from, -1)); m[1] -= l * sag; m[0] += r.range(-0.08, 0.08) * l; m[2] += r.range(-0.08, 0.08) * l; const p: P3[] = [], w: number[] = []; for (let k = 0; k <= n; k++) { const t = k / n, a = add(from, add(m, from, -1), t), b = add(m, add(to, m, -1), t); p.push(add(a, add(b, a, -1), t)); w.push(r0 * lerp(1, 0.22, t)) } s.tube(p, w, sd, (t, a) => bc(0.4 + t * 0.4, a), tubePic, 1, 1.4, 0, true) }
  if (form === 'bare') {
    const n = [9, 6, 4][lod]; for (let k = 0; k < n; k++) { const t = lerp(0.35, 0.97, k / (n - 1)), a = k * 2.4 + lean, l = H * lerp(0.42, 0.16, t) * r.range(0.8, 1.2), f = axis(t), e: P3 = [f[0] + Math.cos(a) * l, f[1] + l * r.range(0.45, 0.95), f[2] + Math.sin(a) * l]; limb(f, e, o.trunk * lerp(0.5, 0.2, t), [4, 3, 2][lod], [5, 4, 3][lod], 0.2)
      if (lod < 2) for (let j = 0; j < (lod ? 1 : 3); j++) { const u = r.range(0.4, 0.85), g = add(f, add(e, f, -1), u), b = a + (j - 1) * 1.1 + r.range(-0.4, 0.4), ll = l * r.range(0.35, 0.6); g[1] -= l * 0.14 * Math.sin(u * Math.PI); limb(g, [g[0] + Math.cos(b) * ll, g[1] + ll * r.range(0.3, 1), g[2] + Math.sin(b) * ll], o.trunk * 0.13, 2, 3, 0.15) } }
  } else if (lod < 2) heads.slice(1, lod ? 5 : 9).forEach((h) => { const t = clamp((h.at[1] - o.puffR * 0.8) / (H * trunkTop) * 0.82, 0.3, 0.95); limb(axis(t), add(h.at, [0, -h.r * 0.3, 0]), o.trunk * lerp(0.45, 0.24, t), lod ? 2 : 3, lod ? 3 : 5) })
  const n = [16, 6, 3][lod], size = (o.card ?? 0.62) * [1, 1.45, 1.6][lod], core = [1, 0, 0][lod]
  if (o.leaf && form !== 'bare') (lod === 2 && heads.length > 5 ? heads.filter((_, k) => k % 2 === 0).map((h) => { const k = form === 'tall' ? 0.5 : 0.16, c = mid(h.at[1]); return { at: [lerp(h.at[0], c[0], k), form === 'round' ? lerp(h.at[1], c[1], 0.14) : h.at[1], lerp(h.at[2], c[2], k)] as P3, r: h.r * 1.22 } }) : heads).forEach((h) => puff(s, r, h.at, h.r, form === 'tall' ? q * 1.45 : q, n, h.r * size, o.leaf!, pic, crown, lift, core, 0.5, form === 'tall', lod === 2 ? 0.98 : 0.72)) // far off the leaves are too small to draw, so the heart fills the whole puff
  // Curtains of leaves, for willows and jungle giants.
  const veil = form === 'weep' ? { n: [46, 20, 9][lod], c: o.leaf!, l: H * 0.52, p: 'strand' as Pic } : o.vines && lod < 2 && !Shape.toy ? { n: lod ? 5 : 12, c: o.vines, l: H * 0.42, p: 'ivy' as Pic } : null
  if (veil && !Shape.toy) { const cs = [rgb(veil.c.light), rgb(veil.c.mid), rgb(veil.c.dark)]; for (let k = 0; k < veil.n; k++) { const a = k * 2.39996, rr = o.r * r.range(0.62, 1.02), y = lerp(base, H, 0.55) - rr / o.r * H * 0.1, l = Math.min(veil.l * r.range(0.6, 1.1), y - 0.5), x: P3 = [-Math.sin(a) * 0.62 * [1, 1.6, 2.6][lod], 0, Math.cos(a) * 0.62 * [1, 1.6, 2.6][lod]], at: P3 = [crown[0] + Math.cos(a) * rr, y - l / 2, crown[2] + Math.sin(a) * rr]; s.card(at, x, [0, l / 2, 0], veil.p, (p) => ramp(cs, clamp((y - p[1]) / l)), (p) => norm([p[0] - crown[0], 1.6, p[2] - crown[2]]), 1, k & 1) } }
  return s.build()
}
/** A conifer: whorls of drooping branches, thinner to the top. */
export function pine(seed: number, o: { tall: number; r: number; trunk: number; leaf: LeafColors; from?: number; droop?: number; bark?: BarkName; snow?: number }, lod: number): BufferGeometry {
  const r = new Rng(`pine${seed}`), H = o.tall, s = new Shape(H, 0.7), bc = barkCol(BARKS[o.bark ?? 'pine'], r), tilt = r.range(-0.03, 0.03) * H, from = o.from ?? 0.16, droop = o.droop ?? 0.3, cols = [rgb(o.leaf.dark), rgb(o.leaf.mid), rgb(o.leaf.light)], white = rgb('#eef4fb')
  const pts: P3[] = [], rad: number[] = [], seg = [5, 3, 2][lod]; for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push([tilt * t * t, k ? t * H * 0.97 : -0.25, 0]); rad.push(o.trunk * lerp(1.25, 0.12, Math.sqrt(t)) * (k ? 1 : 1.35)) }
  s.tube(pts, rad, [7, 5, 3][lod], (t, a) => bc(t * 0.7, a), 'bark', 2, 1.6, 0.3)
  if (Shape.toy) { // stacked cones
    if (o.snow) cols.splice(0, 3, rgb('#174434'), rgb('#2b6a52'), rgb('#4f8f74'))
    const n = lod === 2 ? 3 : 4; for (let k = 0; k < n; k++) { const u = k / n, y = lerp(from * H, H * 0.8, u), w = o.r * (1 - u * 0.72), h = H * lerp(0.4, 0.27, u), c = mixc(cols[0], cols[1], 0.3 + u * 0.7); s.lathe([tilt * u * u, y, 0], [[w * 0.2, h * 0.1], [w * 0.97, -h * 0.05], [w, 0.02], [w * 0.52, h * 0.5], [0.01, h]], [14, 9, 6][lod], (t) => { const k2 = mixc(c, cols[2], clamp(t * 0.7 - 0.1)); return o.snow ? mixc(k2, white, clamp(o.snow * smooth(0.42, 0.62, t) * 1.2)) : k2 }, 'plain') }
    return s.build()
  }
  const tiers = [Math.round(9 + H * 0.62), Math.round(7 + H * 0.42), 7][lod], arms = [8, 6, 5][lod]
  for (let k = 0; k < tiers; k++) {
    const u = k / (tiers - 1), y = lerp(from * H, H * 0.965, u ** 0.8), L = o.r * ((1 - u) ** 0.86 * r.range(0.9, 1.08) + 0.1), a0 = r.range(0, 6.283), n = Math.max(4, Math.round(arms * (1 - u * 0.4)))
    for (let j = 0; j < n; j++) {
      const a = a0 + j / n * 6.283 + r.range(-0.16, 0.16), l = L * r.range(0.84, 1.14), c = Math.cos(a), d = Math.sin(a), dip = lerp(droop * 1.9, droop * 0.9, u), side: P3 = [-d, 0, c], q: number[] = [], steps = [3, 2, 1][lod], wide = l * (Math.PI / n) * [1.5, 1.6, 1.75][lod] + 0.1, roll = r.range(-0.12, 0.12), tone = clamp(0.2 + u * 0.32 + r.range(-0.1, 0.12))
      for (let e = 0; e <= steps; e++) {
        const t = e / steps, x = lerp(0.0, 1, t) * l, yy = y + l * 0.16 * t - dip * l * t * t, ww = wide * (0.42 + 0.58 * t)
        for (const m of [-1, 1]) { const p: P3 = [tilt * u * u + c * x + side[0] * ww * m, yy + roll * ww * m - ww * 0.2 * t, d * x + side[2] * ww * m]; let col = ramp(cols, tone * 0.75 + t * 0.5 - 0.12); if (o.snow) col = mixc(col, white, clamp(o.snow * (0.12 + 1 * t + r.range(-0.1, 0.1)))); q.push(s.v(p, norm([c * (0.5 + t * 0.4), 0.72, d * (0.5 + t * 0.4)]), col, m * 0.5 + 0.5, t, PIC.pine2, 1)) }
      }
      for (let e = 0; e < steps; e++) s.quad(q[e * 2], q[e * 2 + 1], q[e * 2 + 3], q[e * 2 + 2])
    }
  }
  // The leader: a small upright twig at the very top.
  for (const a of lod === 2 ? [0] : [0, 1.57]) { const w = 0.016 * H + 0.03, top: P3 = [tilt, H * 0.985, 0]; s.card(top, [Math.cos(a) * w, 0, Math.sin(a) * w], [0, H * 0.032 + 0.05, 0], 'pine', () => o.snow ? mixc(ramp(cols, 0.7), white, 0.85) : ramp(cols, 0.7), () => [0, 1, 0], 1) }
  return s.build()
}
/** A palm: a leaning ringed trunk and arching fronds. */
export function palm(seed: number, o: { tall: number; r: number; trunk: number; leaf: LeafColors; fronds?: number; nuts?: boolean; bend?: number }, lod: number): BufferGeometry {
  const r = new Rng(`palm${seed}`), H = o.tall, s = new Shape(H, 1.5), bc = barkCol(BARKS.palm, r), a0 = r.range(0, 6.283), b = (o.bend ?? 0.26) * H * r.range(0.4, 1.1), pts: P3[] = [], rad: number[] = [], seg = [9, 5, 3][lod]
  for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push([Math.cos(a0) * b * t ** 1.8, k ? H * t : -0.3, Math.sin(a0) * b * t ** 1.8]); rad.push(o.trunk * (1 + 0.8 * Math.max(0, 1 - t * 7)) * lerp(1, 0.62, t)) }
  s.tube(pts, rad, [8, 6, 4][lod], (t, a) => bc(t, a), 'scale', 2, 0.9, 0.1); const top = pts[seg], cols = [rgb(o.leaf.dark), rgb(o.leaf.mid), rgb(o.leaf.light)], n = [o.fronds ?? 13, 10, 7][lod]
  for (let k = 0; k < n; k++) {
    const dead = k >= n - 2 && lod < 2 && !Shape.toy, a = k / n * 6.283 * 2.0 + r.range(-0.2, 0.2), up = dead ? -0.9 : lerp(0.95, 0.05, k / n), L = o.r * r.range(0.85, 1.1), c = Math.cos(a), d = Math.sin(a), K = [6, 4, 2][lod], w = L * (lod === 2 ? 0.3 : 0.23), q: number[] = []; let x = 0.05, y = top[1] + 0.05, th = up
    for (let e = 0; e <= K; e++) {
      const t = e / K, ww = w * Math.sin(Math.PI * clamp(0.16 + t * 0.8)) ** 0.6, col = dead ? ramp([rgb('#6b5430'), rgb('#a08450')], t) : ramp(cols, 0.22 + t * 0.45 + (1 - k / n) * 0.35)
      for (const m of [-1, 0, 1]) { const p: P3 = [top[0] + c * x - d * ww * m, y - Math.abs(m) * ww * 0.42, top[2] + d * x + c * ww * m]; q.push(s.v(p, norm([c * 0.5 - d * m * 0.5, 0.9, d * 0.5 + c * m * 0.5]), m ? col : mixc(col, rgb(o.leaf.light), 0.25), m * 0.5 + 0.5, t, PIC.frond, 1, 0.22 + t * t * 0.42)) }
      x += Math.cos(th) * L / K; y += Math.sin(th) * L / K; th -= (dead ? 0.1 : 2.0 / K) * (0.7 + 0.6 * t)
    }
    for (let e = 0; e < K; e++) for (let m = 0; m < 2; m++) { const v = e * 3 + m; s.quad(q[v], q[v + 1], q[v + 4], q[v + 3]) }
  }
  if (o.nuts && lod < 2) for (let k = 0; k < 5; k++) { const a = k * 1.25; s.ball([top[0] + Math.cos(a) * 0.24, top[1] - 0.14 - (k % 2) * 0.12, top[2] + Math.sin(a) * 0.24], [0.15, 0.18, 0.15], 1, () => rgb(k % 2 ? '#6b4a2a' : '#7f8f3a'), 'plain') }
  return s.build()
}
/** A low round shrub, with or without blossom. */
export function bush(seed: number, o: { r: number; tall: number; leaf: LeafColors; pic?: Pic; bloom?: string[]; card?: number }, lod: number): BufferGeometry {
  const r = new Rng(`bush${seed}`), s = new Shape(o.tall, 0.5), n = [5, 4, 2][lod], heads: { at: P3; r: number }[] = []
  for (let k = 0; k < n; k++) { const a = k * 2.4 + r.next(), d = k ? o.r * 0.5 : 0, q = o.r * (k ? r.range(0.42, 0.62) : 0.66); heads.push({ at: [Math.cos(a) * d, k ? o.tall * r.range(0.28, 0.5) : o.tall * 0.58, Math.sin(a) * d], r: q }) }
  const sq = o.tall / (o.r * 1.5); for (const h of heads) puff(s, r, h.at, h.r, sq, [11, 5, 3][lod], h.r * (o.card ?? 0.72) * [1, 1.45, 1.9][lod], o.leaf, o.pic ?? 'small', [0, o.tall * 0.2, 0], [-o.tall * 0.1, o.tall], lod ? 0 : 1, 0.6)
  if (o.bloom && lod < 2) for (let k = 0; k < (lod ? 8 : 22); k++) { const h = r.pick(heads), d = sphereDir(k, 22, 1); if (d[1] < -0.2) continue; const c = add(h.at, [d[0], d[1] * sq, d[2]], h.r * 0.98), nr = norm(d), x = norm(cross([0, 1, 0.01], nr)), y = cross(nr, x), w = o.r * 0.12; const col = rgb(r.pick(o.bloom)); s.card(c, [x[0] * w, x[1] * w, x[2] * w], [y[0] * w, y[1] * w, y[2] * w], 'blossom', () => col, () => nr, 0.6) }
  return s.build()
}
/** Fronds or big leaves around one point: ferns, banana plants, agaves, monstera. */
export function rosette(seed: number, o: { r: number; n: number; up: number; wide: number; leaf: LeafColors; pic: Pic; arch?: number; rings?: number; fleshy?: boolean; bloom?: string; stalk?: number }, lod: number): BufferGeometry {
  const r = new Rng(`rosette${seed}`), s = new Shape(o.r, 0.6), cols = [rgb(o.leaf.dark), rgb(o.leaf.mid), rgb(o.leaf.light)], n = Math.max(3, Math.round(o.n * [1, 0.7, 0.45][lod])), K = [5, 3, 2][lod], rings = o.rings ?? 1
  for (let k = 0; k < n; k++) {
    const ring = k % rings, a = k * (rings > 1 ? 2.39996 : 6.283 / n) + r.range(-0.2, 0.2), L = o.r * r.range(0.8, 1.12) * (1 - ring * 0.18), w = o.wide * L * [1, 1.2, 1.5][lod], c = Math.cos(a), d = Math.sin(a), q: number[] = []; let x = 0.02, y = 0.02, th = o.up + ring * 0.3 + r.range(-0.12, 0.12)
    if (o.stalk) { y = o.stalk * r.range(0.6, 1.1) }
    for (let e = 0; e <= K; e++) { const t = e / K, ww = w * (o.fleshy || Shape.toy ? Math.max(0.02, (1 - t) ** 0.7 * (0.75 + t)) : 1), col = ramp(cols, 0.12 + t * 0.62 + r.range(-0.05, 0.05) + ring * 0.12); for (const m of [-1, 0, 1]) { const f = o.fleshy ? -1 : 1, p: P3 = [c * x - d * ww * m, y - (m ? ww * 0.35 * f : 0), d * x + c * ww * m]; q.push(s.v(p, norm([c * 0.25 - d * m * 0.55 * f, 0.95, d * 0.25 + c * m * 0.55 * f]), m || !o.fleshy ? col : mixc(col, cols[0], 0.25), m * 0.5 + 0.5, t, PIC[o.pic], o.fleshy ? 0.25 : 1, 0.02 + t * t * 0.16)) } x += Math.cos(th) * L / K; y += Math.sin(th) * L / K; th -= (o.arch ?? 1.5) / K * (0.6 + 0.8 * t) }
    for (let e = 0; e < K; e++) for (let m = 0; m < 2; m++) { const v = e * 3 + m; s.quad(q[v], q[v + 1], q[v + 4], q[v + 3]) }
  }
  if (o.stalk) s.tube([[0, -0.1, 0], [0, o.stalk * 0.6, 0], [0.02, o.stalk, 0]], [o.r * 0.06, o.r * 0.045, o.r * 0.03], 5, () => cols[0], 'plain')
  if (o.bloom && lod < 2) { const col = rgb(o.bloom); s.ball([0, o.r * 0.3, 0], [o.r * 0.12, o.r * 0.26, o.r * 0.12], 1, (p) => mixc(col, [1, 0.85, 0.5], clamp(p[1] / o.r - 0.3)), 'plain', 0.4, 0.4, seed) }
  return s.build()
}
/** Tall cactus with arms, or a round one. */
export function cactus(seed: number, o: { tall: number; r: number; arms: number; col: [string, string]; bloom?: string }, lod: number): BufferGeometry {
  const r = new Rng(`cactus${seed}`), s = new Shape(o.tall, 0.05), c0 = rgb(o.col[0]), c1 = rgb(o.col[1]), sides = [20, 10, 6][lod], col = (t: number, a: number) => mixc(c0, c1, clamp(0.25 + t * 0.4 + 0.45 * (Math.abs(Math.cos(a * 5)) - 0.3)))
  const post = (at: P3, h: number, w: number) => { const l: [number, number][] = [[w * 0.86, at[1] < 0.1 ? -0.2 : 0], [w, h * 0.16], [w * 1.04, h * 0.5], [w * 0.98, h * 0.8], [w * 0.74, h * 0.94], [w * 0.36, h * 0.995], [0.001, h]]; s.lathe(at, lod === 2 ? [l[0], l[2], l[4], l[6]] : l, sides, col, 'skin', 0.7, lod === 2 ? 0 : 0.2, 10); if (o.bloom && lod < 2) { const b = rgb(o.bloom); for (let k = 0; k < 4; k++) s.ball([at[0] + Math.cos(k * 1.6) * w * 0.4, at[1] + h * 0.98, at[2] + Math.sin(k * 1.6) * w * 0.4], [w * 0.2, w * 0.24, w * 0.2], 0, () => b, 'plain', 0.4) } }
  post([0, 0, 0], o.tall, o.r)
  for (let k = 0; k < o.arms; k++) { const a = k * (2.4 + r.range(-0.3, 0.3)) + seed, y = o.tall * r.range(0.32, 0.55), l = o.r * r.range(2.1, 2.8), w = o.r * r.range(0.6, 0.72), c = Math.cos(a), d = Math.sin(a), h = o.tall * r.range(0.24, 0.42); s.tube([[c * o.r * 0.5, y, d * o.r * 0.5], [c * l * 0.72, y + w * 0.1, d * l * 0.72], [c * l * 0.97, y + w * 0.5, d * l * 0.97], [c * l, y + w * 1.3, d * l]], [w * 0.82, w * 0.92, w * 0.96, w * 0.96], lod ? 6 : 10, col, 'skin', 2, 0.7); post([c * l, y + w * 1.1, d * l], h, w * 0.95) }
  return s.build()
}
/** A mushroom of any size, from a button to a house. */
export function mushroom(seed: number, o: { tall: number; r: number; stem: number; cap: [string, string]; spots?: string; under?: string; stalk?: string; form?: 'dome' | 'flat' | 'cone' | 'bell'; lean?: number }, lod: number): BufferGeometry {
  const r = new Rng(`mush${seed}`), H = o.tall, s = new Shape(H, 0.25), a = r.range(0, 6.283), b = (o.lean ?? 0.12) * H, st = rgb(o.stalk ?? '#e9ddc6'), c0 = rgb(o.cap[0]), c1 = rgb(o.cap[1]), un = rgb(o.under ?? '#f0dfc4'), seg = [6, 4, 2][lod], pts: P3[] = [], rad: number[] = [], form = o.form ?? 'dome', R = o.r
  const depth = { dome: 0.62, flat: 0.3, cone: 1.05, bell: 0.95 }[form] * R, y0 = H - depth
  for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push([Math.cos(a) * b * t * t, k ? t * (y0 + depth * 0.25) : -0.05 * H, Math.sin(a) * b * t * t]); rad.push(o.stem * lerp(1.25, 0.8, smooth(0, 0.6, t)) * (t > 0.85 ? 1.15 : 1)) }
  s.tube(pts, rad, [12, 7, 5][lod], (t, q) => mixc(mixc(st, [0.25, 0.18, 0.14], 0.5 * (1 - smooth(0, 0.35, t))), un, smooth(0.6, 1, t) * 0.4 + 0.1 * Math.cos(q * 3)), 'bark', 3, H * 0.3)
  const e = pts[seg], at: P3 = [e[0], y0, e[2]], tl = norm([Math.cos(a) * b * 1.1 / H, 1, Math.sin(a) * b * 1.1 / H]), n = [9, 5, 3][lod], line: [number, number][] = []
  const prof = (t: number): [number, number] => { const q = t * Math.PI / 2; return form === 'flat' ? [R * Math.cos(q) ** 0.55, depth * Math.sin(q) ** 1.3 - depth * 0.12 * (1 - t)] : form === 'cone' ? [R * (1 - t) ** 0.72, depth * t ** 1.15] : form === 'bell' ? [R * Math.cos(q) ** 0.72 * (1 + 0.12 * Math.sin(t * 3.14)), depth * Math.sin(q) ** 0.9] : [R * Math.cos(q) ** 0.8, depth * Math.sin(q)] }
  for (let k = 0; k <= n; k++) line.push(prof(k / n)); line[n][0] = 0.001
  const sides = [26, 14, 8][lod]; s.lathe(at, line, sides, (t, q) => mixc(c0, c1, clamp(t * 0.85 + 0.12 * Math.cos(q * 2 + seed))), 'skin', R * 0.6, 0, 8, tl)
  // The gills underneath, glowing a little lighter towards the rim.
  s.lathe(at, [[o.stem * 0.7, depth * 0.3], [R * 0.6, depth * 0.12], [R * 0.96, -depth * 0.03], [R, 0]].map((v) => v as [number, number]), sides, (t, q) => mixc(mixc(un, [0.3, 0.2, 0.2], 0.55 - t * 0.4), un, 0.5 + 0.5 * Math.cos(q * sides * 0.5 * 2)), 'plain', 1, 0, 8, tl)
  if (o.spots && lod < 2) { const c = rgb(o.spots); for (let k = 0; k < (lod ? 7 : 15); k++) { const t = r.range(0.12, 0.92), q = k * 2.39996, [pr, py] = prof(t), up = tl, x = norm(cross([0, 0, 1], up)), z = cross(x, up), p = add(add(add(at, x, Math.cos(q) * pr), z, Math.sin(q) * pr), up, py), w = R * r.range(0.07, 0.17) * (1 - t * 0.3); s.ball(p, [w, w * 0.55, w], lod ? 0 : 1, () => c, 'plain') } }
  return s.build()
}
/** Bamboo: a clump of ringed canes with leafy tops. */
export function bamboo(seed: number, o: { tall: number; canes: number; r: number; leaf: LeafColors; cane: [string, string] }, lod: number): BufferGeometry {
  const r = new Rng(`bamboo${seed}`), s = new Shape(o.tall, 2), c0 = rgb(o.cane[0]), c1 = rgb(o.cane[1]), cols = [rgb(o.leaf.dark), rgb(o.leaf.mid), rgb(o.leaf.light)]
  for (let k = 0; k < Math.round(o.canes * [1, 0.8, 0.5][lod]); k++) {
    const a = k * 2.4, d = o.r * Math.sqrt((k + 0.4) / o.canes), H = o.tall * r.range(0.72, 1.05), x = Math.cos(a) * d, z = Math.sin(a) * d, lx = Math.cos(a) * H * 0.13, lz = Math.sin(a) * H * 0.13, seg = [9, 5, 2][lod], pts: P3[] = [], rad: number[] = []; for (let q = 0; q <= seg; q++) { const t = q / seg; pts.push([x + lx * t * t, q ? H * t : -0.2, z + lz * t * t]); rad.push(0.055 * (1 - t * 0.6) * (q % 2 ? 1.12 : 1) * [1, 1.2, 1.7][lod]) }
    s.tube(pts, rad, [6, 4, 3][lod], (t, q) => mixc(c0, c1, clamp(0.3 + t * 0.4 + 0.3 * Math.cos(q))), 'scale', 1, 0.9)
    const n = [7, 4, 2][lod]; for (let j = 0; j < n; j++) { const t = lerp(0.42, 1, j / (n - 1)), p: P3 = [x + lx * t * t, H * t, z + lz * t * t], b = j * 2.4 + k, w = [0.62, 0.85, 1.4][lod] * r.range(0.8, 1.2) * (o.tall / 7), c = Math.cos(b), dd = Math.sin(b); s.card([p[0] + c * w * 0.7, p[1] + 0.1, p[2] + dd * w * 0.7], [c * w, -w * 0.25, dd * w], [-dd * w * 0.35, w * 0.7, c * w * 0.35], 'strand', (v) => ramp(cols, 0.3 + (v[1] / o.tall) * 0.6 + r.range(-0.1, 0.1)), (v) => norm([c * 0.6, 0.8, dd * 0.6]), 1, j) }
  }
  return s.build()
}
/** Reeds and bulrushes at the waterside. */
export function reeds(seed: number, o: { tall: number; n: number; r: number; col: [string, string]; head?: string }, lod: number): BufferGeometry {
  const r = new Rng(`reeds${seed}`), s = new Shape(o.tall, 1.4), c0 = rgb(o.col[0]), c1 = rgb(o.col[1])
  for (let k = 0; k < Math.round(o.n * [1, 0.6, 0.35][lod]); k++) { const a = k * 2.4, d = o.r * Math.sqrt((k + 0.5) / o.n) * r.range(0.8, 1.2), h = o.tall * r.range(0.6, 1.05), x = Math.cos(a) * d, z = Math.sin(a) * d, b = r.range(0, 6.283), w = 0.022 * [1, 1.6, 2.6][lod] * (1 + o.tall * 0.2), lx = Math.cos(b) * h * 0.22, lz = Math.sin(b) * h * 0.22, sx = -Math.sin(b + 0.5) * w, sz = Math.cos(b + 0.5) * w, n = norm([Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4]), q: number[] = []; for (const t of lod === 2 ? [0, 1] : [0, 0.55, 1]) { const ww = 1 - t * 0.9; for (const m of [-1, 1]) q.push(s.v([x + lx * t * t + sx * m * ww, h * t - 0.05, z + lz * t * t + sz * m * ww], n, mixc(c0, c1, t), m * 0.5 + 0.5, t, PIC.plain, 0.8)) } for (let e = 0; e + 3 < q.length; e += 2) s.quad(q[e], q[e + 1], q[e + 3], q[e + 2]); if (o.head && k % 3 === 0 && lod < 2) { const c = rgb(o.head); s.tube([[x + lx * 0.8, h * 0.86, z + lz * 0.8], [x + lx * 0.92, h * 0.96, z + lz * 0.92], [x + lx, h * 1.08, z + lz]], [0.028, 0.034, 0.02], 5, () => c, 'plain', 1, 1, 0, true) } }
  return s.build()
}
/** Water lilies: round pads, each with a notch, and a flower between them. */
export function lily(seed: number, o: { r: number; n: number; leaf: LeafColors; bloom?: string }, lod: number): BufferGeometry {
  const r = new Rng(`lily${seed}`), s = new Shape(9, 0), cols = [rgb(o.leaf.dark), rgb(o.leaf.mid), rgb(o.leaf.light)], m = [12, 8, 6][lod]
  for (let k = 0; k < o.n; k++) {
    const a = k * 2.39996 + r.next(), d = o.r * Math.sqrt((k + 0.15) / o.n), w = o.r * r.range(0.24, 0.42), x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.012 * k, turn = r.range(0, 6.283), tone = r.range(-0.16, 0.16), mid = s.v([x, y, z], [0, 1, 0], ramp(cols, 0.3 + tone), 0, 0, PIC.plain, 0.3, 0)
    for (let q = 0; q <= m; q++) { const b = turn + 0.3 + q / m * 5.683, c = Math.cos(b), e = Math.sin(b); s.v([x + c * w, y + 0.018, z + e * w], norm([c * 0.3, 1, e * 0.3]), ramp(cols, 0.72 + tone + 0.18 * Math.cos(q * 2.1)), 0, 0, PIC.plain, 0.3, 0); if (q) s.tri(mid, s.count - 1, s.count - 2) }
  }
  if (o.bloom && lod < 2) {
    const c = rgb(o.bloom), at: P3 = [o.r * 0.2, 0.03, -o.r * 0.24]
    for (const [n, l, up, off] of lod ? [[7, 0.19, 0.5, 0]] : [[9, 0.2, 0.3, 0], [7, 0.16, 0.85, 0.4]]) for (let k = 0; k < n; k++) { const a = off + k / n * 6.283, x = Math.cos(a), z = Math.sin(a), h = Math.sin(up), f = Math.cos(up), w = l * 0.3, p = (t: number, q: number): P3 => [at[0] + x * f * l * t - z * w * q, at[1] + h * l * t, at[2] + z * f * l * t + x * w * q], nr = norm([-x * h, f, -z * h]), i = [p(0, 0), p(0.55, 1), p(1, 0), p(0.55, -1)].map((v, j) => s.v(v, nr, mixc(c, [1, 1, 1], j === 2 ? 0.05 : j ? 0.35 : 0.6), 0, 0, PIC.plain, 0.6, 0)); s.quad(i[0], i[1], i[2], i[3]) }
    s.ball([at[0], at[1] + 0.05, at[2]], [0.035, 0.03, 0.035], 0, () => [1, 0.72, 0.12], 'plain')
  }
  return s.build()
}
/** A fallen trunk or a stump. */
export function log(seed: number, o: { long: number; r: number; bark: BarkName; moss?: string; stump?: boolean }, lod: number): BufferGeometry {
  const r = new Rng(`log${seed}`), s = new Shape(9, 0), bc = barkCol(BARKS[o.bark], r), ring = rgb('#c39a68'), moss = o.moss ? rgb(o.moss) : null, sides = [11, 7, 5][lod], n = [6, 4, 2][lod], pts: P3[] = [], rad: number[] = []
  if (o.stump) { for (let k = 0; k <= 3; k++) { const t = k / 3; pts.push([r.range(-0.02, 0.02), k ? t * o.long : -0.2, 0]); rad.push(o.r * lerp(1.6, 0.95, Math.sqrt(t))) } } else for (let k = 0; k <= n; k++) { const t = k / n - 0.5; pts.push([t * o.long, o.r * 0.78 + noise3(seed, t * 3, 0) * o.r * 0.25, noise3(seed, t * 2, 4) * o.r * 0.7]); rad.push(o.r * lerp(1.06, 0.86, k / n)) }
  s.tube(pts, rad, sides, (t, a) => bc(0.35 + t * 0.2, a), 'bark', 3, 1.3, o.stump ? 0.5 : 0)
  if (moss) for (let v = 0; v < s.count; v++) { const up = s.n[v * 3 + 1]; if (up > 0.3) { const m = smooth(0.35, 0.9, up + noise3(s.p[v * 3] * 2, s.p[v * 3 + 2] * 2, seed) * 0.5); for (let q = 0; q < 3; q++) s.c[v * 3 + q] = lerp(s.c[v * 3 + q], moss[q], m * 0.85) } }
  const end = (at: P3, d: P3, w: number) => { const x = norm(cross(Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], d)), y = cross(d, x), m = s.v(at, d, mixc(ring, [0, 0, 0], 0.35), 0, 0, PIC.plain), b = s.count; for (let k = 0; k <= sides; k++) { const a = k / sides * 6.283; s.v(add(add(at, x, Math.cos(a) * w), y, Math.sin(a) * w), d, ring, 0, 0, PIC.plain) } for (let k = 0; k < sides; k++) s.tri(m, b + k, b + k + 1) }
  if (o.stump) end(pts[3], [0, 1, 0], rad[3]); else { end(pts[n], [1, 0, 0], rad[n]); end(pts[0], [-1, 0, 0], rad[0]); if (lod < 2) for (let k = 0; k < 2; k++) { const x = o.long * r.range(-0.3, 0.3), a = r.range(-0.6, 0.6); s.tube([[x, o.r, 0], [x + 0.1, o.r * 1.9 + 0.15, a * 0.4], [x + 0.22, o.r * 2.5 + 0.3, a * 0.8]], [o.r * 0.32, o.r * 0.24, o.r * 0.1], 5, (t, q) => bc(0.4 + t * 0.4, q), 'bark', 1, 1, 0, true) } }
  return s.build()
}
/** Bulbs, tentacles and glowing stalks from somewhere else. */
export function strange(seed: number, o: { tall: number; kind: 'bulb' | 'coil' | 'fan' | 'pod'; col: [string, string]; tip: string }, lod: number): BufferGeometry {
  const r = new Rng(`strange${seed}`), H = o.tall, s = new Shape(H, 0.8), c0 = rgb(o.col[0]), c1 = rgb(o.col[1]), tip = rgb(o.tip), sd = [8, 6, 4][lod]
  if (o.kind === 'bulb') { const n = [5, 4, 3][lod]; for (let k = 0; k < n; k++) { const a = k * 2.4 + seed, h = H * (k ? r.range(0.4, 0.75) : 1), l = H * (k ? 0.3 : 0.06), x = Math.cos(a) * l, z = Math.sin(a) * l, w = H * 0.035 * (k ? 0.8 : 1.4); s.tube([[0, -0.1, 0], [x * 0.35, h * 0.45, z * 0.35], [x * 0.8, h * 0.8, z * 0.8], [x, h, z]], [w * 1.7, w, w * 0.75, w * 0.6], sd, (t) => mixc(c0, c1, t), 'skin', 2, H * 0.3); const b = H * (k ? 0.075 : 0.12); s.ball([x, h + b * 0.7, z], [b, b * 1.25, b], lod ? 1 : 2, (p) => mixc(tip, [1, 1, 1], clamp((p[1] - h) / b * 0.3)), 'plain', 1.5) } }
  else if (o.kind === 'coil') { const n = [3, 2, 2][lod]; for (let k = 0; k < n; k++) { const pts: P3[] = [], rad: number[] = [], m = [16, 9, 5][lod], a0 = k * 2.2 + seed, h = H * r.range(0.65, 1); for (let q = 0; q <= m; q++) { const t = q / m, th = a0 + t * t * 5.5, rr = H * 0.24 * Math.sin(t * 2.4) * (1 - t * 0.55); pts.push([Math.cos(a0) * H * 0.1 + Math.cos(th) * rr, q ? h * (t < 0.8 ? t : 0.8 + (t - 0.8) * 0.2) : -0.1, Math.sin(a0) * H * 0.1 + Math.sin(th) * rr]); rad.push(H * 0.055 * (1 - t * 0.88)) } s.tube(pts, rad, sd, (t) => t > 0.72 ? mixc(c1, tip, (t - 0.72) / 0.28) : mixc(c0, c1, t / 0.72), 'scale', 2, H * 0.18, 0, true) } }
  else if (o.kind === 'fan') { const n = [7, 5, 4][lod]; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r.range(-0.2, 0.2), h = H * r.range(0.6, 1), w = h * 0.34, c = Math.cos(a), d = Math.sin(a), at: P3 = [c * h * 0.28, h * 0.5, d * h * 0.28], tone = r.next() * 0.3; s.card(at, [-d * w, 0, c * w], [c * h * 0.26, h * 0.52, d * h * 0.26], 'big', (p) => mixc(mixc(c0, c1, clamp(p[1] / h + tone)), tip, smooth(0.75, 1.1, p[1] / h) * 0.7), () => norm([c * 0.6, 0.8, d * 0.6]), 1.2) } }
  else { const R = H * 0.42; s.lathe([0, 0, 0], [[R * 0.5, -0.1], [R * 0.9, H * 0.16], [R, H * 0.4], [R * 0.78, H * 0.68], [R * 0.34, H * 0.9], [R * 0.4, H], [R * 0.2, H * 0.93], [0.01, H * 0.8]], [18, 10, 6][lod], (t, a) => t > 0.72 ? mixc(c1, tip, 0.8) : mixc(c0, c1, clamp(t * 1.2 + 0.2 * Math.cos(a * 6))), 'skin', H * 0.4, 0.12, 6); if (lod < 2) for (let k = 0; k < 9; k++) { const d = sphereDir(k, 9, seed); if (Math.abs(d[1]) > 0.7) continue; s.ball([d[0] * R * 0.93, H * 0.42 + d[1] * H * 0.3, d[2] * R * 0.93], [R * 0.13, R * 0.13, R * 0.13], lod ? 0 : 1, () => tip, 'plain', 1.5) } }
  return s.build()
}

// ---- stone ----
export interface RockSpec { size: P3; cuts?: number; rough?: number; /** 1 stands like a tooth, 0 lies. */ taper?: number; flat?: number; steps?: number }
/** A boulder: a ball with slices taken off, then worn. Colour carries wear on the edges (r) and shelter in the hollows (g). */
export function rock(seed: number, o: RockSpec, lod: number): BufferGeometry {
  const r = new Rng(`rock${seed}`), g = ico([4, 3, 1][lod]), [W, H, D] = o.size, planes: { n: P3; d: number }[] = [], n = o.cuts ?? 13
  for (let k = 0; k < n; k++) { const d = sphereDir(k, n, r.range(0, 1.2)); planes.push({ n: norm(add(d, [r.range(-0.4, 0.4), r.range(-0.4, 0.4), r.range(-0.4, 0.4)])), d: r.range(0.5, 0.84) }) }
  if (o.flat) planes.push({ n: norm([r.range(-0.12, 0.12), 1, r.range(-0.12, 0.12)]), d: o.flat })
  const s1 = r.range(0, 50), pos: P3[] = g.v.map((v) => { let p: P3 = [...v]; for (const c of planes) { const e = dot(p, c.n) - c.d; if (e > 0) p = add(p, c.n, -e * 0.985) } return p })
  const rough = o.rough ?? 0.032, tp = o.taper ?? 0
  for (let k = 0; k < pos.length; k++) { const p = pos[k]; let w = 1 + noise3(p[0] * 2.3 + s1, p[1] * 2.3, p[2] * 2.3) * rough * 1.8 + noise3(p[0] * 6 + s1, p[1] * 6, p[2] * 6) * rough * 0.8; if (o.steps) { const y = p[1] * o.steps + noise3(p[0], p[2], s1) * 0.8, f = y - Math.floor(y); w *= 1 - 0.1 * smooth(0.65, 0.95, f) } const t = clamp(p[1] * 0.5 + 0.5), k2 = 1 - tp * t * 0.75; pos[k] = [p[0] * w * W / 2 * k2, p[1] * w * H / 2, p[2] * w * D / 2 * k2] }
  let low = 1e9; for (const p of pos) low = Math.min(low, p[1]); const nor: P3[] = pos.map(() => [0, 0, 0]); for (const [a, b, c] of g.f) { const q = cross(add(pos[b], pos[a], -1), add(pos[c], pos[a], -1)); for (const i of [a, b, c]) nor[i] = add(nor[i], q) }
  const geo = new BufferGeometry(), P = new Float32Array(pos.length * 3), N = new Float32Array(pos.length * 3), C = new Float32Array(pos.length * 3), size = (W + H + D) / 3
  pos.forEach((p, k) => { const m = norm(nor[k]); let c = 0; for (const j of g.near[k]) c += dot(m, add(p, pos[j], -1)); c = c / g.near[k].length / size * [26, 14, 5][lod]; P.set([p[0], p[1] - low - H * 0.14, p[2]], k * 3); N.set(m, k * 3); C.set([clamp(0.5 + c * 1.6), clamp(1 + c * 1.4), clamp((p[1] - low) / H)], k * 3) })
  geo.setAttribute('position', new BufferAttribute(P, 3)); geo.setAttribute('normal', new BufferAttribute(N, 3)); geo.setAttribute('color', new BufferAttribute(C, 3)); geo.setIndex(g.f.flat()); geo.computeBoundingSphere(); geo.computeBoundingBox(); return geo
}
/** Several boulders welded into one geometry. */
export function merge(list: { geo: BufferGeometry; at: P3; rot?: P3; scale?: number | P3 }[]): BufferGeometry {
  const names = Object.keys(list[0].geo.attributes), out = new BufferGeometry(), idx: number[] = [], data: Record<string, number[]> = {}; for (const n of names) data[n] = []; let base = 0
  for (const l of list) { const g = l.geo.clone(); const s = l.scale ?? 1; g.scale(...(typeof s === 'number' ? [s, s, s] as P3 : s)); if (l.rot) { g.rotateX(l.rot[0]); g.rotateZ(l.rot[2]); g.rotateY(l.rot[1]) } g.translate(...l.at); for (const n of names) for (const v of g.attributes[n].array as any) data[n].push(v); for (const v of g.index!.array as any) idx.push(v + base); base += g.attributes.position.count }
  for (const n of names) out.setAttribute(n, new BufferAttribute(new Float32Array(data[n]), list[0].geo.attributes[n].itemSize)); out.setIndex(idx); out.computeBoundingSphere(); out.computeBoundingBox(); return out
}
/** Six-sided crystals growing from one spot. Colour r is height along the crystal, g random, b edge. */
export function crystals(seed: number, o: { tall: number; n: number; r: number }, lod: number): BufferGeometry {
  const r = new Rng(`crystal${seed}`), P: number[] = [], N: number[] = [], C: number[] = [], I: number[] = []
  for (let k = 0; k < Math.round(o.n * [1, 0.8, 0.5][lod]); k++) {
    const a = k * 2.39996, d = o.r * Math.sqrt(k / o.n) * 0.7, h = o.tall * (k ? r.range(0.3, 0.72) * (1 - d / o.r * 0.35) : 1), w = h * r.range(0.11, 0.17) + 0.02, tilt = k ? d / o.r * r.range(0.5, 1.0) : r.range(0, 0.12), ax = norm([Math.cos(a) * tilt, 1, Math.sin(a) * tilt]), x = norm(cross([0, 0, 1], ax)), z = cross(x, ax), b: P3 = [Math.cos(a) * d, -0.12 * h, Math.sin(a) * d], sides = 6, rr = r.next(), tip = add(b, ax, h * 1.1), off = r.range(-0.4, 0.4)
    const ring = (y: number, q: number) => Array.from({ length: sides }, (_, i) => { const t = i / sides * 6.283 + rr; return add(add(add(b, ax, y), x, Math.cos(t) * q * (i % 2 ? 0.86 : 1.08)), z, Math.sin(t) * q * (i % 2 ? 0.86 : 1.08)) }), lo = ring(0, w * 0.82), hi = ring(h * 0.78, w), tp = add(tip, x, off * w)
    const face = (v: P3[], hs: number[]) => { const n = norm(cross(add(v[1], v[0], -1), add(v[2], v[0], -1))), s = P.length / 3; v.forEach((p, i) => { P.push(...p); N.push(...n); C.push(hs[i], rr, 0) }); for (let i = 1; i + 1 < v.length; i++) I.push(s, s + i, s + i + 1) }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; face([lo[i], hi[i], hi[j], lo[j]], [0, 0.78, 0.78, 0]); face([hi[j], hi[i], tp], [0.78, 0.78, 1]) }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(C), 3)); g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); return g
}

// ---- pictures ----
let pics: Texture | undefined
/** Leaves, needles and bark, painted once: brightness in red and green, spare in blue, outline in alpha. */
export const leafPictures = (g: Game): Texture => pics ??= bakeArray(g, {
  w: g.render.quality.name === 'low' ? 128 : 256, layers: 18, repeat: true, mips: true, aniso: g.render.quality.anisotropy, frag: NOISE_GLSL + /* glsl */`
uniform int uLayer; float col = 0.5, a = 0.0;
void put( float m, float c ) { if ( m > 0.5 ) { col = c; a = 1.0; } else if ( m > 0.0 && a < 0.5 ) { col = c; a = max( a, m ); } }
float gnoiseV( vec2 x, vec2 p ) { vec2 i = floor( x ), f = x - i, w = f * f * ( 3.0 - 2.0 * f );
  #define GV( o ) dot( normalize( h2( mod( i + o, p ) + 200.0 ) * 2.0 - 0.9999 ), f - o )
  return mix( mix( GV( vec2( 0, 0 ) ), GV( vec2( 1, 0 ) ), w.x ), mix( GV( vec2( 0, 1 ) ), GV( vec2( 1, 1 ) ), w.x ), w.y ) * 1.4; }
mat2 rot( float t ) { float c = cos( t ), s = sin( t ); return mat2( c, - s, s, c ); }
/* one leaf from its stalk at 0 to its tip at len along +y */
void leaf( vec2 p, float len, float wid, float tone, float sharp ) { float v = p.y / len; if ( v < 0.0 || v > 1.0 ) return; float w = wid * pow( sin( 3.14159 * pow( v, sharp ) ), 0.8 ), d = abs( p.x ) - w; float m = smoothstep( 0.006, - 0.004, d ); float vein = smoothstep( 0.0, wid * 0.22, abs( p.x ) ); float half_ = p.x > 0.0 ? 0.1 : - 0.04; put( m, tone + half_ + v * 0.12 - 0.1 * ( 1.0 - vein ) - 0.25 * smoothstep( - 0.02, 0.0, d ) ); }
void main() {
  vec2 u = vUv, p = u * 2.0 - 1.0; float n = gfbm( u * 4.0, 4.0, 4 ), f = gfbm( u * 16.0, 16.0, 3 );
  if ( uLayer == 0 || uLayer == 1 || uLayer == 9 || uLayer == 12 || uLayer == 13 ) {
    int N = uLayer == 0 ? 120 : uLayer == 1 ? 190 : uLayer == 9 ? 90 : uLayer == 12 ? 190 : 70;
    for ( int i = 0; i < N; i ++ ) { float k = float( i ), t = k / float( N ); vec2 h = h2( vec2( k, float( uLayer ) * 7.0 + 1.0 ) ), g = h2( vec2( k + 90.0, 3.0 ) ); float r = sqrt( 1.0 - t ) * 0.8, an = k * 2.39996; vec2 c = vec2( cos( an ), sin( an ) ) * r * ( 0.85 + 0.2 * h.x ) + ( h - 0.5 ) * 0.09;
      if ( uLayer == 13 ) c = vec2( ( h.x - 0.5 ) * 0.9 * ( 1.0 - 0.4 * t ), 1.0 - 2.0 * fract( k * 0.618 ) );
      float a0 = atan( c.x, c.y ) * 0.4 + ( g.x - 0.5 ) * 4.4, tone = 0.34 + 0.5 * t + ( g.y - 0.5 ) * 0.22; vec2 q = rot( - a0 ) * ( p - c );
      if ( uLayer == 0 ) leaf( q + vec2( 0.0, 0.08 ), 0.235 + 0.06 * h.y, 0.07, tone, 0.85 );
      else if ( uLayer == 1 ) leaf( q + vec2( 0.0, 0.05 ), 0.14 + 0.04 * h.y, 0.045, tone, 0.9 );
      else if ( uLayer == 13 ) leaf( rot( 3.14 + ( g.x - 0.5 ) * 2.0 ) * ( p - c ), 0.24, 0.09, tone, 0.7 );
      else if ( uLayer == 9 ) { float rr = length( q ), an2 = atan( q.x, q.y ), lobes = 0.055 + 0.075 * pow( abs( cos( an2 * 2.5 ) ), 1.6 ) * step( abs( an2 ), 2.9 ); put( smoothstep( 0.006, - 0.004, rr - lobes ), tone + 0.12 * cos( an2 * 5.0 ) * step( 0.03, rr ) - 0.1 * step( abs( q.x ), 0.006 ) ); }
      else { q -= ( h2( vec2( k, 33.0 ) ) - 0.5 ) * 0.11; float rr = length( q ), an2 = atan( q.x, q.y ), pet = ( 0.044 + 0.046 * abs( cos( an2 * 2.5 ) ) ) * ( 0.8 + 0.5 * h.x ), tn = 0.56 + 0.24 * t + ( g.y - 0.5 ) * 0.26; put( smoothstep( 0.006, - 0.004, rr - pet ), rr < 0.013 ? tn - 0.14 * step( 0.5, h.y ) : tn + rr * 1.1 - 0.14 * smoothstep( pet * 0.72, pet, rr ) ); }
    }
    if ( uLayer == 13 ) put( smoothstep( 0.02, 0.01, abs( p.x + sin( p.y * 5.0 ) * 0.06 ) ) * step( a, 0.5 ), 0.25 );
  } else if ( uLayer == 2 ) { /* a spruce twig: out along +y */
    put( smoothstep( 0.03, 0.015, abs( p.x ) - 0.012 ) * step( u.y, 0.96 ), 0.2 );
    for ( int i = 0; i < 84; i ++ ) { float k = float( i ), t = k / 84.0, s = mod( k, 2.0 ) * 2.0 - 1.0; vec2 h = h2( vec2( k, 41.0 ) ); float y0 = - 1.0 + t * 1.86, len = ( 0.95 - 0.62 * pow( abs( t * 1.5 - 0.42 ), 1.6 ) ) * ( 0.75 + 0.35 * h.x ); len = min( len, 0.96 ); vec2 q = rot( - s * ( 1.02 - 0.55 * t + ( h.y - 0.5 ) * 0.3 ) ) * ( p - vec2( 0.0, y0 ) ); float v = q.y / len; if ( v < 0.0 || v > 1.0 ) continue; float w = 0.036 * ( 1.0 - v * 0.75 ) + 0.016 * abs( sin( v * 40.0 + k ) ); put( smoothstep( 0.008, - 0.004, abs( q.x ) - w ), 0.34 + v * 0.42 + ( h.y - 0.5 ) * 0.2 + ( q.x > 0.0 ? 0.08 : 0.0 ) ); }
  } else if ( uLayer == 3 ) { /* a palm frond along +y */
    for ( int i = 0; i < 60; i ++ ) { float k = float( i ), t = floor( k * 0.5 ) / 30.0, s = mod( k, 2.0 ) * 2.0 - 1.0; vec2 h = h2( vec2( k, 51.0 ) ); float y0 = - 1.0 + t * 1.94, len = 0.98 * pow( sin( 3.14159 * ( 0.16 + t * 0.78 ) ), 0.5 ) * ( 0.86 + 0.16 * h.x ); vec2 q = rot( - s * ( 1.12 - 0.62 * t + ( h.y - 0.5 ) * 0.14 ) ) * ( p - vec2( 0.0, y0 ) ); leaf( q, len * 1.04, 0.05, 0.42 + 0.2 * h.y + 0.1 * t, 0.55 ); } put( smoothstep( 0.03, 0.02, abs( p.x ) ) * step( u.y, 0.97 ), 0.74 );
  } else if ( uLayer == 4 ) { /* a fern frond along +y */
    for ( int i = 0; i < 52; i ++ ) { float k = float( i ), t = floor( k * 0.5 ) / 26.0, s = mod( k, 2.0 ) * 2.0 - 1.0; float y0 = - 0.96 + t * 1.9, len = 0.92 * ( 1.0 - t ) * smoothstep( - 0.05, 0.22, t ) + 0.07; vec2 q = rot( - s * ( 1.3 - 0.35 * t ) ) * ( p - vec2( 0.0, y0 ) ); float v = q.y / len; if ( v < 0.0 || v > 1.0 ) continue; float w = 0.046 * ( 1.0 - v * 0.82 ) * ( 0.72 + 0.34 * abs( sin( q.y * 46.0 ) ) ); put( smoothstep( 0.008, - 0.004, abs( q.x ) - w ), 0.38 + 0.3 * v + 0.12 * step( 0.0, q.x ) + 0.1 * t ); } put( smoothstep( 0.024, 0.014, abs( p.x ) ) * step( u.y, 0.97 ), 0.3 );
  } else if ( uLayer == 5 ) { /* hanging strands or bamboo leaves */
    for ( int s = 0; s < 6; s ++ ) { float k = float( s ), x0 = - 0.82 + k * 0.33 + ( h1( vec2( k, 3.0 ) ) - 0.5 ) * 0.16, end = - 0.97 + 0.55 * h1( vec2( k, 8.0 ) ); float cx = x0 + sin( p.y * 3.0 + k * 2.0 ) * 0.05; if ( p.y > end ) put( smoothstep( 0.014, 0.006, abs( p.x - cx ) ), 0.3 );
      for ( int i = 0; i < 15; i ++ ) { float y0 = 1.02 - float( i ) * 0.135 - k * 0.02, sd = mod( float( i ), 2.0 ) * 2.0 - 1.0; if ( y0 < end ) continue; vec2 q = rot( 3.14159 - sd * 0.62 ) * ( p - vec2( x0 + sin( y0 * 3.0 + k * 2.0 ) * 0.05, y0 ) ); leaf( q, 0.25, 0.034, 0.44 + 0.3 * h1( vec2( float( i ), k ) ), 0.7 ); } }
  } else if ( uLayer == 6 ) { /* one big leaf along +y */
    float v = u.y, w = 0.9 * pow( sin( 3.14159 * pow( clamp( v * 0.96 + 0.03, 0.0, 1.0 ), 0.72 ) ), 0.62 ); float rib = abs( fract( ( u.y - abs( p.x ) * 0.32 ) * 9.0 ) - 0.5 ) * 2.0; float cut = smoothstep( 0.72, 0.98, rib ) * smoothstep( 0.5, 0.95, abs( p.x ) / w ) * 0.3; put( smoothstep( 0.012, - 0.008, abs( p.x ) - w * ( 1.0 - cut ) ), 0.48 + ( p.x > 0.0 ? 0.09 : - 0.03 ) + 0.1 * smoothstep( 0.6, 0.95, rib ) + n * 0.16 + 0.12 * abs( p.x ) ); if ( a > 0.5 ) col = mix( col, 0.82, smoothstep( 0.035, 0.015, abs( p.x ) ) * 0.7 );
  } else if ( uLayer == 7 ) { /* bark: long furrows that split and join */
    a = 1.0; vec2 q = vec2( u.x * 7.0, u.y * 2.0 ) + vec2( gnoiseV( u * vec2( 3.0, 3.0 ), vec2( 3.0, 3.0 ) ) * 0.9, 0.0 ); float r1 = abs( gnoiseV( q, vec2( 7.0, 2.0 ) ) ), r2 = abs( gnoiseV( q * vec2( 2.0, 2.0 ) + 3.7, vec2( 14.0, 4.0 ) ) ), fur = smoothstep( 0.0, 0.3, r1 ) * mix( 0.72, 1.0, smoothstep( 0.0, 0.25, r2 ) ), chip = gnoiseV( vec2( u.x * 10.0, u.y * 9.0 ), vec2( 10.0, 9.0 ) ); col = 0.18 + 0.5 * fur + 0.12 * smoothstep( 0.1, 0.4, chip ) * fur + gnoiseV( vec2( u.x * 44.0, u.y * 8.0 ), vec2( 44.0, 8.0 ) ) * 0.12 + n * 0.1;
  } else if ( uLayer == 8 ) { for ( int i = 0; i < 9; i ++ ) { float k = float( i ); vec2 h = h2( vec2( k, 61.0 ) ); vec2 q = rot( ( h.x - 0.5 ) * 2.2 ) * ( p - vec2( 0.0, - 0.95 + k * 0.14 ) ); float v = q.y / ( 0.55 + 0.6 * h.y ); if ( v > 0.0 && v < 1.0 ) put( smoothstep( 0.02, 0.008, abs( q.x + sin( q.y * 9.0 ) * 0.02 ) - 0.022 * ( 1.0 - v ) ), 0.35 + 0.3 * h.x ); }
  } else if ( uLayer == 10 ) { a = 1.0; vec4 c = cells( u * 7.0 + n * 0.5, 7.0, 0.9 ); col = 0.62 + n * 0.22 + f * 0.1 - 0.12 * smoothstep( 0.35, 0.1, c.x ) * step( 0.7, h1( c.zw ) );
  } else if ( uLayer == 11 ) { a = 1.0; col = 0.86 + n * 0.12 + f * 0.06; for ( int i = 0; i < 26; i ++ ) { float k = float( i ); vec2 h = h2( vec2( k, 71.0 ) ), g = h2( vec2( k, 72.0 ) ); vec2 d = abs( fract( u - h + 0.5 ) - 0.5 ); float l = 0.05 + 0.2 * g.x * g.x; float m = smoothstep( l, l * 0.6, d.x ) * smoothstep( 0.013 + 0.012 * g.y, 0.003, d.y + 0.004 * sin( u.x * 60.0 ) ); col = mix( col, 0.13, m * 0.92 ); }
  } else if ( uLayer == 14 ) { a = 1.0; float y = u.y * 8.0, r = floor( y ), fy = y - r; float x = u.x * 4.0 + mod( r, 2.0 ) * 0.5, fx = abs( fract( x ) - 0.5 ) * 2.0; col = 0.3 + 0.45 * smoothstep( 0.0, 0.3, fy ) * ( 1.0 - 0.5 * smoothstep( 0.6, 1.0, fy ) ) + 0.12 * ( 1.0 - fx ) + f * 0.14 - 0.2 * smoothstep( 0.9, 1.0, fy );
  } else if ( uLayer == 16 ) { /* leaves all over, no gaps */
    a = 1.0; col = 0.34; float top = 0.0; for ( int l = 0; l < 4; l ++ ) { float sc = 7.0 + float( l ); vec2 x = u * sc + float( l ) * 3.3, i = floor( x ), fr = x - i; for ( int y = - 1; y <= 1; y ++ ) for ( int k = - 1; k <= 1; k ++ ) { vec2 c = wrap( i + vec2( k, y ), sc ), h = h2( c + float( l ) * 17.0 ); vec2 q = rot( h.x * 6.283 ) * ( fr - vec2( k, y ) - 0.5 - ( h2( c + 5.0 ) - 0.5 ) * 0.8 ); float v = q.y / 0.95 + 0.5, w = 0.27 * sqrt( max( 0.0, 1.0 - pow( abs( v * 2.0 - 1.0 ), 2.0 ) ) ); if ( abs( q.x ) < w ) col = 0.3 + 0.12 * float( l ) + 0.2 * h.y + ( q.x > 0.0 ? 0.07 : - 0.03 ) - 0.12 * smoothstep( w * 0.7, w, abs( q.x ) ); } }
  } else if ( uLayer == 17 ) { /* a broad fan of spruce: several twigs side by side, ragged at the end */
    for ( int b = 0; b < 7; b ++ ) { float s = ( float( b ) - 3.0 ) / 3.0, o1 = mod( float( b ) * 3.0, 7.0 ); vec2 base = vec2( s * 0.16, - 1.0 ); float ang = s * 0.62; vec2 q = rot( ang ) * ( p - base ); float L = 1.94 - abs( s ) * 0.42 - 0.16 * h1( vec2( float( b ), 9.0 ) ), v = q.y / L; if ( v < - 0.02 || v > 1.06 ) continue; put( smoothstep( 0.02, 0.01, abs( q.x ) - 0.01 ) * step( v, 0.95 ), 0.2 );
      for ( int i = 0; i < 44; i ++ ) { float k = float( i ), t = k / 44.0, sd = mod( k, 2.0 ) * 2.0 - 1.0; vec2 h = h2( vec2( k, 41.0 + float( b ) ) ); float len = ( 0.36 - 0.2 * t ) * ( 0.8 + 0.35 * h.x ); vec2 r = rot( - sd * ( 0.95 - 0.45 * t + ( h.y - 0.5 ) * 0.3 ) ) * ( q - vec2( 0.0, t * L * 0.98 ) ); float w = r.y / len; if ( w < 0.0 || w > 1.0 ) continue; put( smoothstep( 0.008, - 0.004, abs( r.x ) - 0.026 * ( 1.0 - w * 0.7 ) ), 0.32 + 0.05 * o1 + w * 0.24 + t * 0.16 + ( h.y - 0.5 ) * 0.16 ); } }
  } else { a = 1.0; col = 0.7 + n * 0.12 + f * 0.05; }
  o = vec4( clamp( col, 0.02, 1.0 ), clamp( col, 0.02, 1.0 ), 0.0, a ); }`,
})

const FLORA_PARS = /* glsl */`uniform highp sampler2DArray tPic; uniform vec4 uLeaf; varying vec4 vPic; float leafTone;`
const FLORA_MAP = /* glsl */`
{ vec2 pd = fwidth( vPic.xy ) * float( textureSize( tPic, 0 ).x ); vec4 px = texture( tPic, vec3( vPic.xy, floor( vPic.z + 0.5 ) ) ); px.a *= 1.0 + max( 0.0, log2( max( pd.x, pd.y ) ) ) * 0.28; diffuseColor.a = px.a; if ( vPic.w > 0.9 && ( vPic.z < 1.5 || abs( vPic.z - 9.0 ) < 0.5 || abs( vPic.z - 12.0 ) < 0.5 ) ) { vec3 fc = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ); float rough = step( float( textureSize( tPic, 0 ).x ), 200.0 ); diffuseColor.a *= smoothstep( 0.06 + 0.16 * rough, 0.34 + 0.24 * rough, abs( dot( fc, normalize( vViewPosition ) ) ) ); } /* twigs seen from the side would be stripes, all the more where weak devices filter less */
  if ( diffuseColor.a < 0.45 ) discard; diffuseColor.a = 1.0;
  /* a leaf right before the lens would only be a blot; crowns in the way fade as a whole (render/veil.ts) */
  if ( vPic.w > 0.1 ) { float see = smoothstep( 0.3, 0.9, length( vViewPosition ) ); if ( see < 1.0 && see < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard; }
  leafTone = px.r / 0.55; diffuseColor.rgb *= mix( leafTone, leafTone * leafTone, 0.35 ); }`
const FLORA_COVER = /* glsl */`#include <color_fragment>
#ifdef USE_FOG
  { float up = dot( normalize( vNormal ), viewMatrix[ 1 ].xyz ) * ( vPic.w < 0.2 && ! gl_FrontFacing ? - 1.0 : 1.0 ); if ( abs( vPic.z - ${PIC.pine2.toFixed(1)} ) < 0.5 ) up -= 0.75 - 0.6 * vPic.y; /* branches stay green near the trunk */
  diffuseColor.rgb = covered( diffuseColor.rgb, up, clamp( leafTone * 0.6, 0.0, 1.0 ) ); }
#endif`
/** The material of everything that grows. */
export function floraMaterial(g: Game, shine = 0): { material: Material; depth: Material } {
  const uniforms: Record<string, any> = { tPic: { value: leafPictures(g) }, uLeaf: { value: new Vector4(0.9, 0, 0, shine) } }
  const m = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true }); m.name = 'flora'; m.defines = { ...m.defines, GECO_WIND: '1.0' }
  const vert = (s: any) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPic; varying vec4 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPic = aPic;').replace('#include <fog_vertex>', '#include <fog_vertex>\n#if defined( GECO_FADE ) && defined( USE_FOG )\nif ( aPic.w > 0.1 ) { vFade = aFade.x; if ( vFade < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }\n#endif') }
  // Twigs would throw stripes of shadow on themselves, so they look for shade a little nearer to the sun.
  const lift = (s: any) => { s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\nuniform vec3 gSunDir;').replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>\n#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0\nvSunShadowWorldPosition.xyz += ( gSunDir * 0.55 + normalize( shadowWorldNormal ) * 0.6 ) * mix( 0.08, min( 1.0, 0.2 * length( position ) ), aPic.w > 0.2 ? 1.0 : aPic.w > 0.1 ? 0.8 : 0.0 );\n#endif`) }
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, uniforms, ownPaint(m)); vert(s); lift(s)
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FLORA_PARS + `\n#ifdef USE_FOG\n${COVER_GLSL}\n#endif`).replace('#include <map_fragment>', FLORA_MAP).replace('#include <color_fragment>', FLORA_COVER)
      .replace('#include <lights_lambert_pars_fragment>', LEAF_LIGHT.replace(/uLeaf\.x/g, '( uLeaf.x * min( vPic.w, 1.0 ) )'))
      .replace('float faceDirection', 'float unusedFace').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); if ( vPic.w < 0.2 && ! gl_FrontFacing ) normal = - normal; vec3 nonPerturbedNormal = normal; totalEmissiveRadiance += diffuseColor.rgb * max( 0.0, vPic.w - 1.0 ) * uLeaf.w;')
  }
  m.customProgramCacheKey = () => 'geco-flora'
  const d = new MeshDepthMaterial(); d.side = DoubleSide; d.defines = { GECO_WIND: '1.0' }
  d.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, { tPic: uniforms.tPic, gTime: GLOBALS.gTime, gWind: GLOBALS.gWind, gPush: GLOBALS.gPush }); vert(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvDeep = mvPosition.xyz;').replace('vPic = aPic;', `vPic = aPic; transformed -= normal * ( aPic.w > 0.9 ? min( 0.45, 0.08 * length( position ) ) : aPic.w > 0.2 ? min( 1.2, 0.17 * length( position ) ) : aPic.w > 0.1 ? min( 0.6, 0.09 * length( position ) ) : 0.05 ); /* leaves, the dark heart of a crown, toy crowns and bark each stay clear of their own shadow */`).replace('#include <common>', '#include <common>\nuniform float gTime; uniform vec4 gWind; uniform vec4 gPush[4]; attribute float gSway; varying vec3 vDeep;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tPic; varying vec4 vPic; varying vec3 vDeep;').replace('#include <map_fragment>', 'if ( texture( tPic, vec3( vPic.xy, floor( vPic.z + 0.5 ) ) ).a < 0.45 || ( vPic.w > 0.9 && abs( normalize( cross( dFdx( vDeep ), dFdy( vDeep ) ) ).z ) < 0.4 ) ) discard;') }
  d.customProgramCacheKey = () => 'geco-flora-depth'
  return { material: m, depth: d }
}
/** Stone that belongs to its ground: painted like the cliffs, with moss, sand or snow from the ground on top. */
export function rockMaterial(ground: { uniforms: Record<string, { value: any }>; loose?: boolean } | null, o: { color?: string; top?: number; tile?: number } = {}): Material {
  const m = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); m.name = 'stone'; if (!ground) { m.color.set(o.color ?? '#8b877d'); m.flatShading = true; return m }
  if (ground.loose) m.defines = { ...m.defines, LOOSE: 1 }; const layer = ground.loose ? '0.0' : '2.0', own = { uRock: { value: new Vector4(o.top ?? 0.6, 1 / (o.tile ?? 3.4), 0, 0) }, uRockTint: { value: new Color(o.color ?? '#ffffff') } }
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, ground.uniforms, own, ownPaint(m))
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#ifndef LOOSE\n${GRID_GLSL}\n#endif\nattribute vec3 color; varying vec3 vWear; varying vec3 vAt; varying vec3 vN; varying float vOver;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vWear = color; mat4 im = modelMatrix;\n#ifdef USE_INSTANCING\nim = im * instanceMatrix;\n#endif\nvAt = ( im * vec4( transformed, 1.0 ) ).xyz; vN = normalize( mat3( im ) * objectNormal );\n#ifdef LOOSE\nvOver = ( im * vec4( transformed, 1.0 ) - im[ 3 ] ).y;\n#else\nvOver = vAt.y - groundY( vAt.xz );\n#endif\n}')
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n#ifndef LOOSE\n${GRID_GLSL}\n#endif\nprecision highp sampler2DArray; uniform sampler2DArray tGroundA; uniform sampler2DArray tGroundB; uniform sampler2D tColor; uniform sampler2D tNoise; uniform vec4 uRock; uniform vec3 uRockTint; uniform vec3 uTintA; uniform vec3 uTintB; varying vec3 vWear; varying vec3 vAt; varying vec3 vN; varying float vOver; vec3 rockN; float rockAo;`)
      .replace('#include <map_fragment>', /* glsl */`{
  vec3 n0 = normalize( vN ), w = pow( abs( n0 ), vec3( 4.0 ) ); w /= w.x + w.y + w.z; vec3 q = vAt * uRock.y; vec4 a = texture( tGroundA, vec3( q.zy, ${layer} ) ) * w.x + texture( tGroundA, vec3( q.xz + 0.3, ${layer} ) ) * w.y + texture( tGroundA, vec3( q.xy + 0.6, ${layer} ) ) * w.z; vec3 c = a.rgb * a.rgb * uRockTint;
  #ifndef GROUND_LOW
    vec4 bx = texture( tGroundB, vec3( q.zy, ${layer} ) ), by = texture( tGroundB, vec3( q.xz + 0.3, ${layer} ) ), bz = texture( tGroundB, vec3( q.xy + 0.6, ${layer} ) ); rockN = normalize( n0 + ( vec3( 0.0, bx.y, bx.x ) * 2.0 - vec3( 0.0, 1.0, 1.0 ) ) * w.x * 0.8 + ( vec3( by.x, 0.0, by.y ) * 2.0 - vec3( 1.0, 0.0, 1.0 ) ) * w.y * 0.8 + ( vec3( bz.x, bz.y, 0.0 ) * 2.0 - vec3( 1.0, 1.0, 0.0 ) ) * w.z * 0.8 );
  #else
    rockN = n0;
  #endif
  float g1 = texture( tNoise, vAt.xz * 0.21 + vAt.y * 0.13 ).g; c *= mix( 0.55, 1.0, vWear.g ) * mix( 0.84, 1.42, smoothstep( 0.46, 0.95, vWear.r + ( g1 - 0.5 ) * 0.2 ) ) * ( 0.8 + 0.35 * vWear.b ); rockAo = vWear.g;
  #ifdef LOOSE
    vec4 gr = vec4( 0.0 ); float cap = 0.0, foot = 0.0;
  #else
    vec4 gr = texture( tColor, gridUv( vAt.xz ) ); float cap = smoothstep( 0.55, 0.86, rockN.y * 0.5 + n0.y * 0.5 + ( g1 - 0.5 ) * 0.5 ) * uRock.x, foot = smoothstep( 0.42, 0.0, vOver + ( g1 - 0.5 ) * 0.45 );
  #endif
  c = mix( c, gr.rgb * ( 0.8 + 0.5 * g1 ), max( cap, foot * 0.8 ) ); diffuseColor.rgb = c;
  #if defined( GROUND_SHINE ) && ! defined( LOOSE )
    totalEmissiveRadiance += ( c + 0.012 ) * shineAt( gridUv( vAt.xz + n0.xz * 0.8 ) ) * exp( - max( 0.0, vOver ) * 0.7 );
  #endif
  rockAo *= mix( 1.0, 0.62, smoothstep( 0.5, 0.0, vOver ) ); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( rockN, 0.0 ) ).xyz );').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= rockAo; reflectedLight.indirectSpecular *= rockAo;')
  }
  m.customProgramCacheKey = () => 'geco-stone' + (ground.loose ? '-loose' : ''); return m
}
/** Clear glowing stone. */
export function crystalMaterial(colors: [string, string, string], power = 1): Material {
  const m = new MeshStandardMaterial({ roughness: 0.12, metalness: 0, flatShading: true }); m.name = 'crystal'; const c = colors.map((x) => ({ value: new Color(x) })), u = { uC0: c[0], uC1: c[1], uC2: c[2], uPow: { value: power } }
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, GLOBALS, u, ownPaint(m))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 vCry; varying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCry = color; vLoc = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uC0, uC1, uC2; uniform float uPow; varying vec3 vCry; varying vec3 vLoc;').replace('#include <emissivemap_fragment>', /* glsl */`{ float rimc = 1.0 - abs( dot( normalize( vViewPosition ), normal ) ); vec3 cc = mix( mix( uC0, uC1, 0.35 + 0.65 * vCry.g ), uC2, smoothstep( 0.45, 1.05, vCry.r ) * 0.75 ); float inner = 0.5 + 0.5 * sin( vLoc.y * 1.7 + vCry.g * 19.0 + sin( vLoc.x * 2.3 + vLoc.z * 1.9 + vLoc.y * 0.9 ) * 1.4 ); diffuseColor.rgb = cc * 0.45; totalEmissiveRadiance += cc * uPow * ( 0.22 + 0.55 * vCry.r * vCry.r + 0.9 * pow( rimc, 2.5 ) + 0.16 * inner ) * ( 0.9 + 0.1 * sin( gTime * 1.1 + vCry.g * 20.0 ) ); }`)
  }
  m.customProgramCacheKey = () => 'geco-crystal'; return m
}
