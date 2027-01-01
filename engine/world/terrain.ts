// The ground: one grid of heights, a metre apart where people play and stretching out beyond, drawn in one call with
// distance levels that close without cracks, and a collider made of exactly the same triangles.
import { BufferAttribute, DataArrayTexture, DataTexture, DataUtils, DynamicDrawUsage, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NearestFilter, RedFormat, RGBAFormat, Vector2, Vector3, Vector4, type Material, type Texture } from 'three'
import type { Game } from '../game'
import { Kept, nameOf } from '../core/kept'
import { clamp } from '../core/math'
import type { Strewn } from '../gpu/draw'
import { part } from '../gpu/wgsl'
import { GROUPS, type Touch } from '../physics/physics'
import { BEAT, CELLS, DOTS, RIM, ROUND, WAY, worn, type Grid } from './wide/tile'
import { EYES } from '../render/eyes'

const Q = 8, TOP = 16, MARGIN = 28, GROW = 1.085, /** Numbers for each square: see spans. */ SPAN = 6
/** @internal */ export const NEAR = new Vector3()
/** The point of a triangle nearest to p, into NEAR. Returns the square of the distance. */
export function closest(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, d1 = ux * (px - ax) + uy * (py - ay) + uz * (pz - az), d2 = vx * (px - ax) + vy * (py - ay) + vz * (pz - az); let s = 0, t = 0
  if (d1 > 0 || d2 > 0) {
    const d3 = ux * (px - bx) + uy * (py - by) + uz * (pz - bz), d4 = vx * (px - bx) + vy * (py - by) + vz * (pz - bz), d5 = ux * (px - cx) + uy * (py - cy) + uz * (pz - cz), d6 = vx * (px - cx) + vy * (py - cy) + vz * (pz - cz), A = d3 * d6 - d5 * d4, B = d5 * d2 - d1 * d6, C = d1 * d4 - d3 * d2
    if (d3 >= 0 && d4 <= d3) s = 1; else if (d6 >= 0 && d5 <= d6) t = 1
    else if (C <= 0 && d1 >= 0 && d3 <= 0) s = d1 / (d1 - d3); else if (B <= 0 && d2 >= 0 && d6 <= 0) t = d2 / (d2 - d6)
    else if (A <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + (d5 - d6)); s = 1 - t } else { const q = 1 / (A + B + C); s = B * q; t = C * q }
  }
  NEAR.set(ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t); return (px - NEAR.x) ** 2 + (py - NEAR.y) ** 2 + (pz - NEAR.z) ** 2
}
/** The picture of the masks of a ground, one layer or two: see Terrain.mask and Terrain.shine. */
export function masks(d: Uint8Array, N: number) { const t = new DataArrayTexture(d as Uint8Array<ArrayBuffer>, N, N, d.length / (N * N * 4)); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; return t }
/** Heights are rounded, so every machine agrees on them to the last bit. */
export const snap = (h: number) => Math.round(h * 1024) / 1024

/** What follows from the heights of the last landscapes. */ const known = new Kept<{ normals: Uint16Array; spans: Float32Array[] }>(2, 'ground')

export class Terrain implements Grid {
  readonly wide = false; readonly flags = {}; /** In a land of more than about 550 m its points lie so far apart that paths would be stairs: see WAY in wide/tile.ts. */ get lines() { return this.step > 1.2 }
  readonly half: number; readonly step: number; readonly cells: number
  /** Cells along one side including the part beyond the play area, and points along one side. */ readonly T: number; readonly N: number
  readonly M = MARGIN
  /** World x (and z) of each grid line. */ readonly xs: Float64Array
  /** Heights, row by row: h[z * N + x]. */ readonly h: Float32Array
  /** Masks per point: 0 variation, 1 path, 2 wetness, 3 grass (0..255 each). */ readonly mask: Uint8Array; /** Light on the ground from things that glow, red, green and blue (glow.ts): the second layer of the same picture. */ readonly shine: Uint8Array
  /** Height of the water that a point belongs to; -1000 where there is none near. */ readonly sea: Float32Array
  readonly tHeight: DataTexture; readonly tNormal: DataTexture; readonly tMask: DataArrayTexture
  /** Shared by every shader that stands on the ground. uGrid: half size, 1 / step, margin, points. uFar: step, growth, log(growth), top. */
  readonly uniforms: { tHeight: { value: Texture }; tNormal: { value: Texture }; tMask: { value: Texture }; uGrid: { value: Vector4 }; uGrow: { value: Vector4 }; uEyes: { value: Vector4[] }; uLod: { value: Vector4 }; uGridAt: { value: Vector2 }; /** 1 once something glows. */ uShine: { value: number } }
  mesh?: Mesh
  private patches!: InstancedBufferAttribute; private geo!: InstancedBufferGeometry
  private normals: Uint16Array; private body?: any; private stale = true; private key = ''; /** Of every square that can become a patch, the finest level first: its lowest and highest place, and how much it rises towards x and towards z, at least and at most. */ private spans: Float32Array[] = []

  constructor(readonly g: Game, readonly size: number) {
    const T = this.T = size <= 84 ? 128 : size <= 220 ? 256 : size <= 360 ? 384 : 512, N = this.N = T + 1
    this.cells = T - 2 * MARGIN; this.half = size / 2; this.step = size / this.cells
    this.xs = new Float64Array(N); for (let i = 0; i < N; i++) this.xs[i] = this.coord(i)
    this.h = new Float32Array(N * N); const two = new Uint8Array(N * N * 8); this.mask = two.subarray(0, N * N * 4); this.shine = two.subarray(N * N * 4); this.normals = new Uint16Array(N * N * 4); this.sea = new Float32Array(N * N).fill(-1000)
    const tex = (d: any, format: any, type: any, filter: any) => { const t = new DataTexture(d, N, N, format, type); t.magFilter = t.minFilter = filter; t.needsUpdate = true; return t }
    this.tHeight = tex(this.h, RedFormat, FloatType, NearestFilter); this.tNormal = tex(this.normals, RGBAFormat, HalfFloatType, LinearFilter); this.tMask = masks(two, N)
    this.uniforms = { tHeight: { value: this.tHeight }, tNormal: { value: this.tNormal }, tMask: { value: this.tMask }, uGrid: { value: new Vector4(this.half, 1 / this.step, MARGIN, N) }, uGrow: { value: new Vector4(this.step, GROW, Math.log(GROW), T) }, uEyes: { value: Array.from({ length: EYES }, () => new Vector4()) }, uLod: { value: new Vector4(48, 36, 0, 0) }, uGridAt: { value: new Vector2(0, 0) }, uShine: { value: 0 } }
  }
  private beyond(k: number) { let s = 0, c = 1; const n = Math.floor(k); for (let i = 0; i < n; i++) { s += c; c *= GROW } return (s + c * (k - n)) * this.step }
  private coord(i: number) { const { M, T, half, step } = this as any; return i < M ? -half - this.beyond(M - i) : i > T - M ? half + this.beyond(i - T + M) : -half + (i - M) * step }
  /** How far the grid reaches from the middle. */
  get reach() { return this.xs[this.T] }
  /** Grid position of a world x or z. */
  at(x: number) {
    const { half, M, T } = this, a = x < 0 ? -x : x
    if (a <= half) return (x + half) / this.step + M
    const k = Math.min(M, Math.log(1 + (a - half) * (GROW - 1) / this.step) / Math.log(GROW)), n = Math.floor(k), lo = this.xs[T - M + n], hi = this.xs[Math.min(T, T - M + n + 1)], f = hi > lo ? clamp((a - lo) / (hi - lo)) : 0
    return x < 0 ? M - n - f : T - M + n + f
  }
  /** Height of the drawn ground, the same triangles as the picture and the collider. */
  height(x: number, z: number): number {
    const T = this.T, N = this.N, h = this.h; let u = this.at(x), v = this.at(z)
    u = u < 0 ? 0 : u > T - 1e-6 ? T - 1e-6 : u; v = v < 0 ? 0 : v > T - 1e-6 ? T - 1e-6 : v
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i
    return a + b < 1 ? h[k] + a * (h[k + 1] - h[k]) + b * (h[k + N] - h[k]) : h[k + N + 1] + (1 - a) * (h[k + N] - h[k + N + 1]) + (1 - b) * (h[k + 1] - h[k + N + 1])
  }
  /** Rise per metre towards +X and +Z. */
  gradient(x: number, z: number, out = { x: 0, z: 0 }) { const e = this.step; out.x = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e); out.z = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e); return out }
  /** One of the masks at a place, 0..1. */
  read(channel: number, x: number, z: number) {
    const T = this.T, N = this.N, m = this.mask, u = clamp(this.at(x), 0, T - 1e-6), v = clamp(this.at(z), 0, T - 1e-6), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * N + i) * 4 + channel, y = ((m[k] * (1 - a) + m[k + 4] * a) * (1 - b) + (m[k + N * 4] * (1 - a) + m[k + N * 4 + 4] * a) * b) / 255
    return channel === 1 && this.lines ? worn(y, this.step) : y
  }
  /** Height of the water near a place, -1000 where there is none. */
  seaAt(x: number, z: number) { return this.sea[Math.round(clamp(this.at(z), 0, this.T)) * this.N + Math.round(clamp(this.at(x), 0, this.T))] }
  /** Runs fn on every grid point within a rectangle: index, x, z. */
  each(x0: number, z0: number, x1: number, z1: number, fn: (k: number, x: number, z: number) => void) {
    const N = this.N, i0 = Math.max(0, Math.floor(this.at(x0))), i1 = Math.min(this.T, Math.ceil(this.at(x1))), j0 = Math.max(0, Math.floor(this.at(z0))), j1 = Math.min(this.T, Math.ceil(this.at(z1)))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, this.xs[i], this.xs[j])
  }
  /** Runs fn on every grid point near a line of points: index, distance from the line, how far along it (metres), x, z. */
  along(pts: { x: number; z: number }[], reach: number, fn: (k: number, d: number, s: number, x: number, z: number) => void) {
    const N = this.N, best = new Map<number, [number, number]>(); let run = 0
    for (let q = 0; q + 1 < pts.length; q++) {
      const a = pts[q], b = pts[q + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, l = Math.sqrt(l2)
      if (l2 > 1e-9) this.each(Math.min(a.x, b.x) - reach, Math.min(a.z, b.z) - reach, Math.max(a.x, b.x) + reach, Math.max(a.z, b.z) + reach, (k, x, z) => {
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2), px = a.x + dx * t - x, pz = a.z + dz * t - z, d = Math.sqrt(px * px + pz * pz)
        if (d <= reach) { const was = best.get(k); if (!was) best.set(k, [d, run + l * t]); else if (d < was[0]) { was[0] = d; was[1] = run + l * t } }
      })
      run += l
    }
    for (const [k, [d, s]] of best) fn(k, d, s, this.xs[k % N], this.xs[(k / N) | 0])
  }

  /** Changes the land within a box: see Wide.stamp(). */
  stamp(_box: readonly number[], fn: (t: Grid) => void) { fn(this) }
  /** Water that lay at one height within a square lies at another now. Land that is lower, but where it does not reach, stays dry to the eye. */
  soak(x0: number, z0: number, x1: number, z1: number, was: number | ((x: number, z: number, sea: number) => boolean), now: number, reaches: (x: number, z: number) => boolean) {
    const { N, h, sea, normals } = this, old = typeof was === 'number' ? Math.fround(was) : 0, mine = typeof was === 'number' ? (_x: number, _z: number, y: number) => y === old : was; let a = N, b = 0; this.each(x0, z0, x1, z1, (k, x, z) => { if (!mine(x, z, sea[k])) return; sea[k] = now; normals[k * 4 + 3] = DataUtils.toHalfFloat(h[k] < now && !reaches(x, z) ? -1000 : now); const j = (k / N) | 0; if (j < a) a = j; if (j > b) b = j })
    if (b >= a) { this.tNormal.addUpdateRange(a * N * 4, (b - a + 1) * N * 4); this.tNormal.needsUpdate = true }
  }
  /** Rounds the heights and builds the collider from them: enough for the game's rules. */
  collide() {
    const { N, M, cells: n, h } = this, R = this.g.physics.R, w = this.g.physics.world, H = new Float32Array((n + 1) * (n + 1))
    for (let i = 0; i < h.length; i++) h[i] = snap(h[i])
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) H[j + i * (n + 1)] = h[(j + M) * N + i + M]
    if (this.body) w.removeCollider(this.body, false)
    // A ray that comes down exactly on the line between two of its triangles finds nothing: moved aside by less than a tenth of a millimetre these lines are not at whole metres, where games put things.
    this.body = this.g.physics.addWorld(R.ColliderDesc.heightfield(n, n, H, { x: this.size, y: 1, z: this.size }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(0.000087, 0, 0.000059)); this.body.setCollisionGroups(GROUPS.land); this.g.physics.land = this
  }
  /** @internal The nearest point of the ground, if it is closer than r. Under the ground, but not deep, it is the point straight above. */
  touch(x: number, y: number, z: number, r: number, out: Touch): boolean {
    const g = this.height(x, z), P = out.point; out.isInside = false
    if (y < g) { if (g - y > r * 1.5) return false; out.isInside = true; P.set(x, g, z); return true }
    const { T, N, h, xs } = this, i0 = Math.max(0, Math.floor(this.at(x - r))), i1 = Math.min(T - 1, Math.floor(this.at(x + r))), j0 = Math.max(0, Math.floor(this.at(z - r))), j1 = Math.min(T - 1, Math.floor(this.at(z + r))); let best = r * r, hit = false
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1]; if (y - Math.max(a, b, c, d) >= r) continue; const X = xs[i], X1 = xs[i + 1], Z = xs[j], Z1 = xs[j + 1]
      let q = closest(x, y, z, X, a, Z, X, c, Z1, X1, b, Z); if (q < best) { best = q; hit = true; P.copy(NEAR) }
      q = closest(x, y, z, X1, d, Z1, X1, b, Z, X, c, Z1); if (q < best) { best = q; hit = true; P.copy(NEAR) }
    }
    return hit
  }
  /** Call after changing heights or masks: normals (with hollows and the height of the water beside them), and the pictures the shaders read. Whoever changes heights later on calls collide() on the same step: this here waits for the next picture, and pictures come at other moments on every machine. */
  finish() {
    if (!this.body) this.collide(); const { normals, spans } = known.get(nameOf(this.h, this.sea, this.xs), () => ({ normals: this.slopes(), spans: this.measure() })); this.normals.set(normals); this.spans = spans
    this.tNormal.clearUpdateRanges(); this.tHeight.needsUpdate = this.tNormal.needsUpdate = this.tMask.needsUpdate = true; this.stale = true
  }
  private slopes() {
    const { N, T, h, xs } = this, out = new Uint16Array(N * N * 4), half = DataUtils.toHalfFloat
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const l = i > 0 ? 1 : 0, r = i < T ? 1 : 0, u = j > 0 ? N : 0, d = j < T ? N : 0
      const gx = (h[k + r] - h[k - l]) / (xs[i + r] - xs[i - l]), gz = (h[k + d] - h[k - u]) / (xs[j + (d ? 1 : 0)] - xs[j - (u ? 1 : 0)]), q = 1 / Math.sqrt(1 + gx * gx + gz * gz)
      // How sunken the place is compared with its surroundings: hollows are darker and greener.
      const w = 4, i0 = i > w ? w : i, i1 = i < T - w ? w : T - i, j0 = j > w ? w : j, j1 = j < T - w ? w : T - j, curve = (h[k - i0] + h[k + i1] + h[k - j0 * N] + h[k + j1 * N]) * 0.25 - h[k]
      out[k * 4] = half(-gx * q); out[k * 4 + 1] = half(-gz * q); out[k * 4 + 2] = half(clamp(curve / (xs[i + i1] - xs[i - i0]) * 2.2, -1, 1)); out[k * 4 + 3] = half(this.sea[k])
    } return out
  }
  private measure() {
    const { T, N, h, xs } = this, all: Float32Array[] = []
    for (let w = T / Q, s = 1; s <= TOP; s *= 2, w /= 2) {
      const fine = all.at(-1), to = new Float32Array(w * w * SPAN); all.push(to)
      for (let j = 0, k = 0; j < w; j++) for (let i = 0; i < w; i++, k += SPAN) {
        for (let q = 0; q < SPAN; q += 2) { to[k + q] = Infinity; to[k + q + 1] = -Infinity } const take = (q: number, lo: number, hi = lo) => { if (lo < to[k + q]) to[k + q] = lo; if (hi > to[k + q + 1]) to[k + q + 1] = hi }
        if (fine) for (let c = 0; c < 4; c++) { const o = ((j * 2 + (c >> 1)) * w * 2 + i * 2 + (c & 1)) * SPAN; for (let q = 0; q < SPAN; q += 2) take(q, fine[o + q], fine[o + q + 1]) }
        else for (let b = 0; b <= Q; b++) for (let a = 0, x = i * Q, z = j * Q + b, q = z * N + x; a <= Q; a++, q++) { take(0, h[q]); if (a < Q) take(2, (h[q + 1] - h[q]) / (xs[x + a + 1] - xs[x + a])); if (b < Q) take(4, (h[q + N] - h[q]) / (xs[z + 1] - xs[z])) }
      }
    } return all
  }

  /** Makes the drawn ground. */
  build(material: Material) {
    const p = new Float32Array((Q + 1) * (Q + 1) * 3), idx: number[] = []
    for (let j = 0, k = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) { p[k++] = i; p[k++] = 0; p[k++] = j }
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
    const geo = this.geo = new InstancedBufferGeometry(); geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setIndex(idx)
    this.patches = new InstancedBufferAttribute(new Float32Array((this.T / Q) ** 2 * 3), 3); this.patches.setUsage(DynamicDrawUsage); geo.setAttribute('iPatch', this.patches); geo.instanceCount = 0; const most = (this.T / Q) ** 2 * 4; Object.assign(geo, { balls: new Float32Array(most), rise: new Float32Array(most) } satisfies Partial<Strewn>)
    const m = this.mesh = new Mesh(geo, material); m.name = 'terrain'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.userData.noCollide = m.userData.noRoof = true
    m.renderOrder = 800; return m // no pixel costs more than one of the ground: so it comes after all that stands on it and hides it, and before the sky
  }
  /** @internal picks which patches to draw for where the cameras are */
  frame(eyes: Vector3[], fine: number) {
    if (!this.mesh) return; this.mesh.castShadow = this.g.render.quality.name !== 'low'
    const E = this.uniforms.uEyes.value, m = Math.min(EYES, eyes.length); let key = `${fine}`
    for (let i = 0; i < m; i++) { E[i].set(this.at(eyes[i].x), this.at(eyes[i].z), 0, 0); key += `,${E[i].x | 0},${E[i].y | 0}` }
    // A level may only start to change where no patch of the finer level can still be: half its range plus a parent's diagonal.
    this.uniforms.uLod.value.set(fine, fine / 2 + Q * Math.SQRT2 + 0.1, m, 0)
    if (key === this.key && !this.stale) return
    this.key = key; this.stale = false
    const a = this.patches.array as Float32Array, { balls, rise } = this.geo as Strewn, B = balls!, { xs, T } = this; let n = 0
    const near = (i: number, j: number, s: number, r: number) => { const w = Q * s; for (let q = 0; q < m; q++) { const x = E[q].x, y = E[q].y, dx = x < i ? i - x : x > i + w ? x - i - w : 0, dy = y < j ? j - y : y > j + w ? y - j - w : 0; if (dx * dx + dy * dy < r * r) return true } return false }
    const pick = (i: number, j: number, s: number, level: number) => {
      const w = Q * s; if (s > 1 && near(i, j, s, fine * s / 2)) { const k = w / 2; pick(i, j, s / 2, level - 1); pick(i + k, j, s / 2, level - 1); pick(i, j + k, s / 2, level - 1); pick(i + k, j + k, s / 2, level - 1); return }
      const k = n / 3 * 4, q = (j / w * (T / w) + i / w) * SPAN, S = this.spans[level], lo = S[q], hi = S[q + 1], x = xs[i], z = xs[j], X = xs[i + w], Z = xs[j + w]
      B[k] = (x + X) / 2; B[k + 1] = (lo + hi) / 2; B[k + 2] = (z + Z) / 2; B[k + 3] = Math.hypot(X - x, hi - lo, Z - z) / 2; for (let c = 0; c < 4; c++) rise![k + c] = S[q + 2 + c]; a[n++] = i; a[n++] = j; a[n++] = s
    }
    for (let j = 0; j < T; j += Q * TOP) for (let i = 0; i < T; i += Q * TOP) pick(i, j, TOP, Math.log2(TOP))
    this.geo.instanceCount = n / 3; this.patches.clearUpdateRanges(); this.patches.addUpdateRange(0, n); this.patches.needsUpdate = true
  }
  get triangles() { return (this.geo?.instanceCount ?? 0) * Q * Q * 2 }
  dispose() { this.geo?.dispose(); this.tHeight.dispose(); this.tNormal.dispose(); this.tMask.dispose() }
}

/** Reads the ground, for every shader whose material has the uniforms of a Terrain: from a place in the world to the grid, its height and which way it faces, and back. */
part('grid', /* wgsl */`
#if WIDE
#include pieces
#else
fn gridH(q: vec2i) -> f32 { return textureLoad(tHeight, clamp(q, vec2i(0), vec2i(i32(m.uGrow.w))), 0).r; }
fn gridOut(k: f32) -> f32 { return m.uGrow.x * (pow(m.uGrow.y, k) - 1.0) / (m.uGrow.y - 1.0); }
/// World x or z of a line of the grid, and the other way round.
fn gridX(i: f32) -> f32 { let a = m.uGrid.z; let e = m.uGrow.w - a; if (i < a) { return -m.uGrid.x - gridOut(a - i); } if (i > e) { return m.uGrid.x + gridOut(i - e); } return (i - a) * m.uGrow.x - m.uGrid.x; }
fn gridAt(x: f32) -> f32 { let a = abs(x); if (a <= m.uGrid.x) { return (x + m.uGrid.x) * m.uGrid.y + m.uGrid.z; } let k = log(1.0 + (a - m.uGrid.x) * (m.uGrow.y - 1.0) * m.uGrid.y) / m.uGrow.z; return select(m.uGrow.w - m.uGrid.z + k, m.uGrid.z - k, x < 0.0); }
/// Where a place in the world (x, z) lies in the pictures of the ground.
fn gridUv(at: vec2f) -> vec2f { let q = at - m.uGridAt; return (vec2f(gridAt(q.x), gridAt(q.y)) + 0.5) / m.uGrid.w; }
/// Height of the ground there: the same two triangles per cell as it is drawn with.
fn groundY(at: vec2f) -> f32 {
  let p = at - m.uGridAt; let q = clamp(vec2f(gridAt(p.x), gridAt(p.y)), vec2f(0), vec2f(m.uGrow.w - 0.001)); let f = fract(q); let i = vec2i(q); let b = gridH(i + vec2i(1, 0)); let c = gridH(i + vec2i(0, 1));
  if (f.x + f.y < 1.0) { let a = gridH(i); return a + f.x * (b - a) + f.y * (c - a); } let d = gridH(i + 1); return d + (1.0 - f.x) * (c - d) + (1.0 - f.y) * (b - d);
}
/// What the pictures of the ground know of a place in the world: its slopes, how sunken it lies and how high the water beside it stands.
fn landSlope(at: vec2f) -> vec4f { return textureSampleLevel(tNormal, tNormalS, gridUv(at), 0); }
/// How many meshes of the land's net lie between a place and its rim, below 0 inside. Beyond it nobody knows how deep the water is.
fn landRim(at: vec2f) -> f32 { let p = at - m.uGridAt; let q = abs(vec2f(gridAt(p.x), gridAt(p.y)) - m.uGrow.w * 0.5); return max(q.x, q.y) - m.uGrow.w * 0.5; }
#endif
/// How much of a path is at a place, from what the masks of a land say whose points lie so many metres apart: how far its edge is. f: metres that a pixel covers; a path does not get narrower than one.
fn wornAt(v: f32, step_: f32, f: f32) -> f32 { return saturate(0.5 + ((v - 0.5) * ${(2 * WAY).toFixed(1)} * step_ + 0.5 * f) * 0.8 / (0.6 + f)); }
/// Which way it faces.
fn facing(n: vec2f) -> vec3f { return vec3f(n.x, sqrt(max(0.0, 1.0 - dot(n, n))), n.y); }
fn groundN(at: vec2f) -> vec3f { return facing(landSlope(at).xy); }
`)
/** The same of a land of kilometres, whose pictures lie in pieces: see wide/sheets.ts. Places are counted from its corner in here. */
part('pieces', /* wgsl */`
/// The finest piece there is at a place: its layer, its corner and its side.
struct Piece { layer: i32, corner: vec2f, side: f32 }
fn pieceOf(corner: vec2f, level: f32, layer: f32) -> Piece { let side = ${CELLS}.0 * exp2(level); return Piece(i32(layer), floor(corner / side) * side, side); }
/// What the map of pieces says of a cell of 64 metres: the layer of the finest one there, its level, and how new it is. It lies behind the heights, in as many layers more, for a card allows no more pictures than all others need.
fn pieceCell(c: vec2i) -> vec3f { let v = textureLoad(tHeight, c & vec2i(${CELLS - 1}), i32(m.uRoot.w + 0.5) + c.y / ${CELLS} * (i32(m.uRoot.y + 0.5) / ${CELLS}) + c.x / ${CELLS}, 0).r; let new_ = floor(v / 65536.0); let r = v - new_ * 65536.0; let level = floor(r / 1024.0); return vec3f(r - level * 1024.0, level, new_); }
fn pieceAt(p: vec2f) -> Piece { let t = pieceCell(vec2i(p / ${CELLS}.0)); return pieceOf(p, t.y, t.x); }
fn fromCorner(at: vec2f) -> vec2f { return clamp(at + m.uRoot.x, vec2f(0.01), vec2f(m.uRoot.x * 2.0 - 0.01)); }
fn pieceH(l: i32, q: vec2i) -> f32 { return textureLoad(tHeight, q, l, 0).r; }
/// Its height there: the same two triangles per square as it is drawn with.
fn pieceY(p: vec2f, P: Piece) -> f32 {
  let q = (p - P.corner) / P.side * ${CELLS}.0; let i = vec2i(clamp(q, vec2f(0), vec2f(${CELLS - 1}))); let f = q - vec2f(i); let b = pieceH(P.layer, i + vec2i(1, 0)); let c = pieceH(P.layer, i + vec2i(0, 1));
  // Written so that on a line between two pieces both come to the very same number.
  if (f.x + f.y <= 1.0) { return pieceH(P.layer, i) * (1.0 - f.x - f.y) + b * f.x + c * f.y; } return pieceH(P.layer, i + 1) * (f.x + f.y - 1.0) + c * (1.0 - f.x) + b * (1.0 - f.y);
}
fn pieceUv(p: vec2f, P: Piece) -> vec2f { return ((p - P.corner) / P.side * ${CELLS}.0 + 0.5) / ${CELLS + 1}.0; }
fn dyeUv(p: vec2f, P: Piece) -> vec2f { return ((p - P.corner) / P.side * ${DOTS - 2 * RIM}.0 + ${RIM}.0) / ${DOTS}.0; }
/// How far the next coarser piece has taken over so far from an eye: all of it before this one goes, and it comes in slowly where it comes late.
fn pieceGone(far: f32, side: f32, born: f32) -> f32 { return max(smoothstep(0.6, 0.97, far / (side * m.uRoot.z)), 1.0 - clamp((g.time - born) * 1.6, 0.0, 1.0)); }
/// Where up to four pieces meet all must lay a point in the same place, so there the newest of them counts: 1 as long as it has only just come, then less and less. 2: one of them is a coarser one.
fn pieceMeet(p: vec2f, level: f32) -> f32 {
  var k = 0.0; let n = i32(m.uRoot.y + 0.5); for (var e = 0; e < 4; e++) {
    let c = vec2i(floor((p + vec2f(f32(e & 1), f32(e >> 1)) - 0.5) / ${CELLS}.0)); if (min(c.x, c.y) < 0 || max(c.x, c.y) >= n) { continue; } let t = pieceCell(c); let l = t.y; if (l > level + 0.5) { return 2.0; }
    if (l > level - 0.5 && t.z > 0.5) { let a = g.time * ${BEAT}.0 - t.z + 1.0; k = max(k, 1.0 - clamp((a - ${ROUND}.0 * floor(a / ${ROUND}.0)) / ${BEAT}.0 * 1.6, 0.0, 1.0)); }
  } return k;
}
fn groundY(at: vec2f) -> f32 { let p = fromCorner(at); return pieceY(p, pieceAt(p)); }
fn landSlope(at: vec2f) -> vec4f { let p = fromCorner(at); let P = pieceAt(p); return textureSampleLevel(tNormal, tNormalS, pieceUv(p, P), P.layer, 0); }
fn landRim(at: vec2f) -> f32 { return (max(abs(at.x), abs(at.y)) - m.uRoot.x) / 32.0; }
`)
/** More of what the pictures of the ground know of a place: its colour from above and how much grass grows there; and its masks (see Terrain.mask). Parts of their own, for whatever a text names is one picture more for the card, and in a house it has none to spare. */
part('dyed', /* wgsl */`
#include grid
#if WIDE
fn landColor(at: vec2f) -> vec4f { let p = fromCorner(at); let P = pieceAt(p); return textureSampleLevel(tColor, tColorS, dyeUv(p, P), P.layer, 0); }
#else
fn landColor(at: vec2f) -> vec4f { return textureSampleLevel(tColor, tColorS, gridUv(at), 0); }
#endif
`)
part('lands', /* wgsl */`
#include dyed
#if WIDE
fn landMask(at: vec2f) -> vec4f { let p = fromCorner(at); let P = pieceAt(p); return textureSampleLevel(tMask, tMaskS, pieceUv(p, P), P.layer, 0); }
#else
fn landMask(at: vec2f) -> vec4f { return textureSampleLevel(tMask, tMaskS, gridUv(at), 0, 0); }
#endif
`)
part('terrain', /* wgsl */`
#include grid
#if WIDE
/// A corner of the drawn ground in the world. p: its place from the corner of the land, corner: that of its patch, s: how many metres lie between the patch's corners. tile: its piece, the coarser one below, since when it is there, and the one below that.
fn wideAt(p: vec2f, corner: vec2f, s: f32, level: f32, tile: vec4f) -> vec3f {
  let P = pieceOf(corner, level, tile.x); let U = pieceOf(corner, level + 1.0, tile.y);
  // Before the next coarser patch takes over every second corner has slid into its neighbour: then both have the very same corners, and no point of the picture falls between them. Where that one slides as well, so do they.
  var to = p; var each = s; for (var n = 0; n < 3; n++) { let k = clamp((wideFar(to, P, U, wideNew(to, P, level, tile)) - m.uLod.y * each) / (m.uLod.x * each * 0.985 - m.uLod.y * each), 0.0, 1.0); let o = vec2f(vec2i(to / each + 0.5) & vec2i(1)); to -= vec2f(o.x, -o.y) * each * k; if (k < 1.0) { break; } each *= 2.0; }
  // From here on only the place counts to which it has slid.
  let fresh = wideNew(to, P, level, tile); let d = wideFar(to, P, U, fresh); var y = pieceY(to, P); let gone = select(max(smoothstep(0.6, 0.97, d / (P.side * m.uRoot.z)), min(fresh, 1.0)), 0.0, tile.y < 0.0); if (gone > 0.0) {
    var u = pieceY(to, U); let on = smoothstep(0.6, 0.97, d / (U.side * m.uRoot.z)); if (on > 0.0 && tile.w >= 0.0) { u = mix(u, pieceY(to, pieceOf(corner, level + 2.0, tile.w)), on); } y = mix(y, u, gone); // the coarser one may already be on its way into the next
  } return vec3f(to.x - m.uRoot.x, y, to.y - m.uRoot.x);
}
/// How new its piece is at a corner: see pieceMeet.
fn wideNew(p: vec2f, P: Piece, level: f32, tile: vec4f) -> f32 {
  if (tile.y < 0.0) { return 0.0; } let q = p - P.corner; if (min(min(q.x, q.y), min(P.side - q.x, P.side - q.y)) < 0.01) { return pieceMeet(p, level); } return 1.0 - clamp((g.time - tile.z) * 1.6, 0.0, 1.0);
}
/// How far a corner is from the nearest eye. Both sides of a seam have to come to the same number: beside a coarser piece it is measured from that one.
fn wideFar(p: vec2f, P: Piece, U: Piece, fresh: f32) -> f32 { let at = p - m.uRoot.x; var y = 0.0; if (fresh > 1.5) { y = pieceY(p, U); } else { y = pieceY(p, P); } var d = 1e9; for (var e = 0; e < 4; e++) { d = min(d, distance(vec3f(at.x, y, at.y), m.uEyes[e].xyz) * m.uEyes[e].w); } return d; }
#else
/// A corner of the drawn ground in the world. q: its place on the grid, s: how many lines of the grid its patch skips. Far patches slide into the coarser shape before the next level takes over.
fn terrainAt(q: vec2f, s: f32) -> vec3f {
  let i = vec2i(q + 0.5); let n = i32(s + 0.5); var h = gridH(i); var d = 1e9; for (var e = 0; e < i32(m.uLod.z); e++) { d = min(d, distance(q, m.uEyes[e].xy)); }
  let k = select(clamp((d - m.uLod.y * s) / (m.uLod.x * s * 0.985 - m.uLod.y * s), 0.0, 1.0), 0.0, n >= ${TOP});
  if (k > 0.0) { let o = (i / n) & vec2i(1); if (o.x + o.y > 0) { let a = vec2i(o.x * n, -o.y * n); h = mix(h, 0.5 * (gridH(i - a) + gridH(i + a)), k); } }
  return vec3f(gridX(q.x), h, gridX(q.y));
}
#endif
`)
