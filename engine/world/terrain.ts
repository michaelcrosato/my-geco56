// The ground: one grid of heights, a metre apart where people play and stretching out beyond, drawn in one call with
// distance levels that close without cracks, and a collider made of exactly the same triangles.
import { BufferAttribute, DataTexture, DataUtils, DynamicDrawUsage, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, MeshDepthMaterial, NearestFilter, RedFormat, RGBAFormat, Vector2, Vector3, Vector4, type Material, type Texture } from 'three'
import type { Game } from '../game'
import { clamp } from '../core/math'
import { GROUPS, type Touch } from '../physics/physics'
import { SHINE_GLSL } from './glow'

const Q = 8, TOP = 16, MARGIN = 28, GROW = 1.085
const NEAR = new Vector3()
/** The point of a triangle nearest to p, into NEAR. Returns the square of the distance. */
function closest(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, d1 = ux * (px - ax) + uy * (py - ay) + uz * (pz - az), d2 = vx * (px - ax) + vy * (py - ay) + vz * (pz - az); let s = 0, t = 0
  if (d1 > 0 || d2 > 0) {
    const d3 = ux * (px - bx) + uy * (py - by) + uz * (pz - bz), d4 = vx * (px - bx) + vy * (py - by) + vz * (pz - bz), d5 = ux * (px - cx) + uy * (py - cy) + uz * (pz - cz), d6 = vx * (px - cx) + vy * (py - cy) + vz * (pz - cz), A = d3 * d6 - d5 * d4, B = d5 * d2 - d1 * d6, C = d1 * d4 - d3 * d2
    if (d3 >= 0 && d4 <= d3) s = 1; else if (d6 >= 0 && d5 <= d6) t = 1
    else if (C <= 0 && d1 >= 0 && d3 <= 0) s = d1 / (d1 - d3); else if (B <= 0 && d2 >= 0 && d6 <= 0) t = d2 / (d2 - d6)
    else if (A <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + (d5 - d6)); s = 1 - t } else { const q = 1 / (A + B + C); s = B * q; t = C * q }
  }
  NEAR.set(ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t); return (px - NEAR.x) ** 2 + (py - NEAR.y) ** 2 + (pz - NEAR.z) ** 2
}
/** Heights are rounded, so every machine agrees on them to the last bit. */
export const snap = (h: number) => Math.round(h * 1024) / 1024

export class Terrain {
  readonly half: number; readonly step: number; readonly cells: number
  /** Cells along one side including the part beyond the play area, and points along one side. */ readonly T: number; readonly N: number
  readonly M = MARGIN
  /** World x (and z) of each grid line. */ readonly xs: Float64Array
  /** Heights, row by row: h[z * N + x]. */ readonly h: Float32Array
  /** Masks per point: 0 variation, 1 path, 2 wetness, 3 grass (0..255 each). */ readonly mask: Uint8Array
  /** Height of the water that a point belongs to; -1000 where there is none near. */ readonly sea: Float32Array
  readonly tHeight: DataTexture; readonly tNormal: DataTexture; readonly tMask: DataTexture
  /** Shared by every shader that stands on the ground. uGrid: half size, 1 / step, margin, points. uFar: step, growth, log(growth), top. */
  readonly uniforms: { tHeight: { value: Texture }; tNormal: { value: Texture }; tMask: { value: Texture }; uGrid: { value: Vector4 }; uGrow: { value: Vector4 }; uEyes: { value: Vector4[] }; uLod: { value: Vector4 }; uGridAt: { value: Vector2 }; /** Light on the ground from things that glow. */ tShine: { value: DataTexture | null } }
  mesh?: Mesh
  private patches!: InstancedBufferAttribute; private geo!: InstancedBufferGeometry
  private normals: Uint16Array; private body?: any; private stale = true; private key = ''

  constructor(readonly g: Game, readonly size: number) {
    const T = this.T = size <= 84 ? 128 : size <= 220 ? 256 : size <= 360 ? 384 : 512, N = this.N = T + 1
    this.cells = T - 2 * MARGIN; this.half = size / 2; this.step = size / this.cells
    this.xs = new Float64Array(N); for (let i = 0; i < N; i++) this.xs[i] = this.coord(i)
    this.h = new Float32Array(N * N); this.mask = new Uint8Array(N * N * 4); this.normals = new Uint16Array(N * N * 4); this.sea = new Float32Array(N * N).fill(-1000)
    const tex = (d: any, format: any, type: any, filter: any) => { const t = new DataTexture(d, N, N, format, type); t.magFilter = t.minFilter = filter; t.needsUpdate = true; return t }
    this.tHeight = tex(this.h, RedFormat, FloatType, NearestFilter); this.tNormal = tex(this.normals, RGBAFormat, HalfFloatType, LinearFilter); this.tMask = tex(this.mask, RGBAFormat, undefined, LinearFilter)
    this.uniforms = { tHeight: { value: this.tHeight }, tNormal: { value: this.tNormal }, tMask: { value: this.tMask }, uGrid: { value: new Vector4(this.half, 1 / this.step, MARGIN, N) }, uGrow: { value: new Vector4(this.step, GROW, Math.log(GROW), T) }, uEyes: { value: [0, 1, 2, 3].map(() => new Vector4(0, 0, 0, 0)) }, uLod: { value: new Vector4(48, 36, 0, 0) }, uGridAt: { value: new Vector2(0, 0) }, tShine: { value: null } }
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
    const T = this.T, N = this.N, m = this.mask, u = clamp(this.at(x), 0, T - 1e-6), v = clamp(this.at(z), 0, T - 1e-6), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * N + i) * 4 + channel
    return ((m[k] * (1 - a) + m[k + 4] * a) * (1 - b) + (m[k + N * 4] * (1 - a) + m[k + N * 4 + 4] * a) * b) / 255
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

  /** Rounds the heights and builds the collider from them: enough for the game's rules. */
  collide() {
    const { N, M, cells: n, h } = this, R = this.g.physics.R, w = this.g.physics.world, H = new Float32Array((n + 1) * (n + 1))
    for (let i = 0; i < h.length; i++) h[i] = snap(h[i])
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) H[j + i * (n + 1)] = h[(j + M) * N + i + M]
    if (this.body) w.removeCollider(this.body, false)
    this.body = this.g.physics.addWorld(R.ColliderDesc.heightfield(n, n, H, { x: this.size, y: 1, z: this.size }, R.HeightFieldFlags.FIX_INTERNAL_EDGES)); this.body.setCollisionGroups(GROUPS.land); this.g.physics.land = this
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
  /** Call after changing heights or masks: collider, normals (with hollows and the height of the water beside them), and the pictures the shaders read. */
  finish() {
    this.collide(); const { N, T, h, xs } = this, out = this.normals, half = DataUtils.toHalfFloat
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const l = i > 0 ? 1 : 0, r = i < T ? 1 : 0, u = j > 0 ? N : 0, d = j < T ? N : 0
      const gx = (h[k + r] - h[k - l]) / (xs[i + r] - xs[i - l]), gz = (h[k + d] - h[k - u]) / (xs[j + (d ? 1 : 0)] - xs[j - (u ? 1 : 0)]), q = 1 / Math.sqrt(1 + gx * gx + gz * gz)
      // How sunken the place is compared with its surroundings: hollows are darker and greener.
      const w = 4, i0 = i > w ? w : i, i1 = i < T - w ? w : T - i, j0 = j > w ? w : j, j1 = j < T - w ? w : T - j, curve = (h[k - i0] + h[k + i1] + h[k - j0 * N] + h[k + j1 * N]) * 0.25 - h[k]
      out[k * 4] = half(-gx * q); out[k * 4 + 1] = half(-gz * q); out[k * 4 + 2] = half(clamp(curve / (xs[i + i1] - xs[i - i0]) * 2.2, -1, 1)); out[k * 4 + 3] = half(this.sea[k])
    }
    this.tHeight.needsUpdate = this.tNormal.needsUpdate = this.tMask.needsUpdate = true; this.stale = true
  }

  /** Makes the drawn ground. */
  build(material: Material) {
    const p = new Float32Array((Q + 1) * (Q + 1) * 3), idx: number[] = []
    for (let j = 0, k = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) { p[k++] = i; p[k++] = 0; p[k++] = j }
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1; idx.push(a, c, b, b, c, d) }
    const geo = this.geo = new InstancedBufferGeometry(); geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setIndex(idx)
    this.patches = new InstancedBufferAttribute(new Float32Array((this.T / Q) ** 2 * 3), 3); this.patches.setUsage(DynamicDrawUsage); geo.setAttribute('iPatch', this.patches); geo.instanceCount = 0
    const m = this.mesh = new Mesh(geo, material); m.name = 'terrain'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = this.g.render.quality.name !== 'low'; m.userData.noCollide = m.userData.noRoof = true
    const depth = new MeshDepthMaterial(); depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + TERRAIN_VERT).replace('#include <begin_vertex>', 'vec3 transformed = terrainVertex();') }; depth.customProgramCacheKey = () => 'geco-terrain-depth'
    m.customDepthMaterial = depth; return m
  }
  /** @internal picks which patches to draw for where the cameras are */
  frame(eyes: Vector3[], fine: number) {
    if (!this.mesh) return
    const E = this.uniforms.uEyes.value; let key = `${fine}`
    for (let i = 0; i < 4; i++) { const e = eyes[Math.min(i, eyes.length - 1)]; E[i].set(this.at(e.x), this.at(e.z), 0, 0); key += `,${E[i].x | 0},${E[i].y | 0}` }
    // A level may only start to change where no patch of the finer level can still be: half its range plus a parent's diagonal.
    this.uniforms.uLod.value.set(fine, fine / 2 + Q * Math.SQRT2 + 0.1, 0, 0)
    if (key === this.key && !this.stale) return
    this.key = key; this.stale = false
    const a = this.patches.array as Float32Array; let n = 0
    const near = (i: number, j: number, s: number, r: number) => { const w = Q * s; for (let q = 0; q < eyes.length && q < 4; q++) { const x = E[q].x, y = E[q].y, dx = x < i ? i - x : x > i + w ? x - i - w : 0, dy = y < j ? j - y : y > j + w ? y - j - w : 0; if (dx * dx + dy * dy < r * r) return true } return false }
    const pick = (i: number, j: number, s: number) => {
      if (s > 1 && near(i, j, s, fine * s / 2)) { const w = Q * s / 2; pick(i, j, s / 2); pick(i + w, j, s / 2); pick(i, j + w, s / 2); pick(i + w, j + w, s / 2) }
      else { a[n++] = i; a[n++] = j; a[n++] = s }
    }
    for (let j = 0; j < this.T; j += Q * TOP) for (let i = 0; i < this.T; i += Q * TOP) pick(i, j, TOP)
    this.geo.instanceCount = n / 3; this.patches.clearUpdateRanges(); this.patches.addUpdateRange(0, n); this.patches.needsUpdate = true
  }
  get triangles() { return (this.geo?.instanceCount ?? 0) * Q * Q * 2 }
  dispose() { this.geo?.dispose(); this.tHeight.dispose(); this.tNormal.dispose(); this.tMask.dispose(); (this.mesh?.customDepthMaterial as any)?.dispose() }
}

/** Reads the ground in a vertex shader: grid position to world, world to grid, height, normal. */
export const GRID_GLSL = SHINE_GLSL + /* glsl */`
uniform highp sampler2D tHeight; uniform sampler2D tNormal; uniform sampler2D tMask; uniform vec4 uGrid; uniform vec4 uGrow; uniform vec2 uGridAt;
float gridH( ivec2 q ) { return texelFetch( tHeight, clamp( q, ivec2( 0 ), ivec2( int( uGrow.w ) ) ), 0 ).r; }
float gridOut( float k ) { return uGrow.x * ( pow( uGrow.y, k ) - 1.0 ) / ( uGrow.y - 1.0 ); }
float gridX( float i ) { float m = uGrid.z, e = uGrow.w - m; return i < m ? -uGrid.x - gridOut( m - i ) : i > e ? uGrid.x + gridOut( i - e ) : ( i - m ) * uGrow.x - uGrid.x; }
float gridAt( float x ) { float a = abs( x ); if ( a <= uGrid.x ) return ( x + uGrid.x ) * uGrid.y + uGrid.z; float k = log( 1.0 + ( a - uGrid.x ) * ( uGrow.y - 1.0 ) * uGrid.y ) / uGrow.z; return x < 0.0 ? uGrid.z - k : uGrow.w - uGrid.z + k; }
vec2 gridUv( vec2 xz ) { xz -= uGridAt; return ( vec2( gridAt( xz.x ), gridAt( xz.y ) ) + 0.5 ) / uGrid.w; }
/* the same two triangles per cell as the drawn ground */
float groundY( vec2 xz ) { xz -= uGridAt; vec2 q = clamp( vec2( gridAt( xz.x ), gridAt( xz.y ) ), vec2( 0.0 ), vec2( uGrow.w - 0.001 ) ), f = fract( q ); ivec2 i = ivec2( q ); float b = gridH( i + ivec2( 1, 0 ) ), c = gridH( i + ivec2( 0, 1 ) );
  if ( f.x + f.y < 1.0 ) { float a = gridH( i ); return a + f.x * ( b - a ) + f.y * ( c - a ); } float d = gridH( i + 1 ); return d + ( 1.0 - f.x ) * ( c - d ) + ( 1.0 - f.y ) * ( b - d ); }
vec3 groundN( vec2 uv ) { vec2 n = texture2D( tNormal, uv ).xy; return vec3( n.x, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ), n.y ); }
`
/** Vertex code of the terrain: far patches slide into the coarser shape before the next level takes over. */
export const TERRAIN_VERT = GRID_GLSL + /* glsl */`
attribute vec3 iPatch; uniform vec4 uEyes[4]; uniform vec4 uLod;
vec2 terrainIJ() { return iPatch.xy + position.xz * iPatch.z; }
vec3 terrainVertex() {
  vec2 q = terrainIJ(); ivec2 i = ivec2( q + 0.5 ); int s = int( iPatch.z + 0.5 ); float h = gridH( i );
  float d = 1e9; for ( int e = 0; e < 4; e ++ ) d = min( d, distance( q, uEyes[ e ].xy ) );
  float r = uLod.x * iPatch.z, k = s >= ${TOP} ? 0.0 : clamp( ( d - uLod.y * iPatch.z ) / ( r * 0.985 - uLod.y * iPatch.z ), 0.0, 1.0 );
  if ( k > 0.0 ) { ivec2 o = ( i / s ) & 1; if ( o.x + o.y > 0 ) { ivec2 a = ivec2( o.x * s, - o.y * s ); float c = 0.5 * ( gridH( i - a ) + gridH( i + a ) ); h = mix( h, c, k ); } }
  return vec3( gridX( q.x ), h, gridX( q.y ) );
}
`
