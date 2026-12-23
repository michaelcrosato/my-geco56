// The land under a town: one drawing whose roads, yards, fields and paving are painted by distance, so that every bend stays soft and nothing has to be laid in pieces; and the water around it.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry, RedFormat, RGBAFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import { GLOBALS } from '../../render/chunks'
import { clamp, smooth, toColor } from '../../core/math'
import { GLEAM, NIGHT } from './stock'
import { S, WATER, type TownLand } from './ground'
import type { TownFamily } from './kinds'
import type { Season, TownSim } from './sim'

export interface Skin { grass: Record<Season, [string, string]>; dry: string; sand: string; rock: string; soil: string; water: [string, string]; foam: string; ice?: boolean }
const green: Skin['grass'] = { spring: ['#6a9c46', '#8bb35a'], summer: ['#5f923f', '#80aa50'], autumn: ['#878d42', '#a99a50'], winter: ['#9aa587', '#b5bca2'] }
export const SKINS: Record<TownLand, Skin> = {
  river: { grass: green, dry: '#c2a463', sand: '#ecd9a4', rock: '#a9a294', soil: '#8a5c38', water: ['#5fd0d8', '#1c7fb4'], foam: '#ffffff' }, bay: { grass: green, dry: '#c2a463', sand: '#f2dfae', rock: '#b0a698', soil: '#8a5c38', water: ['#66dcd6', '#167fb8'], foam: '#ffffff' },
  island: { grass: { spring: ['#75a548', '#97bd5e'], summer: ['#6d9d45', '#8fb556'], autumn: ['#999a45', '#b9a452'], winter: ['#93a474', '#adb990'] }, dry: '#d6b56a', sand: '#f7e6b8', rock: '#b8a994', soil: '#94643e', water: ['#6ff0de', '#1389c4'], foam: '#ffffff' },
  valley: { grass: { spring: ['#659a4b', '#85b05c'], summer: ['#588e44', '#76a552'], autumn: ['#968a42', '#b59a50'], winter: ['#b4bda4', '#d2d8c8'] }, dry: '#a89a5a', sand: '#cfc3a0', rock: '#98979a', soil: '#7a5236', water: ['#64c4cc', '#1f6f9c'], foam: '#ffffff' },
  desert: { grass: { spring: ['#e3bd7a', '#efcf92'], summer: ['#e6b871', '#f2cb8a'], autumn: ['#dfae6a', '#ebc284'], winter: ['#dcc095', '#e8d0aa'] }, dry: '#a8b255', sand: '#f0d9a2', rock: '#c0805a', soil: '#a8683e', water: ['#52d6c6', '#15808f'], foam: '#fff8e8' },
  snow: { grass: { spring: ['#b8c9a0', '#dfe8dc'], summer: ['#8fb565', '#a9c97c'], autumn: ['#c2b888', '#dcd8c0'], winter: ['#e2ebf4', '#ffffff'] }, dry: '#a8a07a', sand: '#d5dae0', rock: '#8f98a5', soil: '#7d6b62', water: ['#8fd9ee', '#245f8f'], foam: '#ffffff', ice: true },
  planet: { grass: { spring: ['#c96f48', '#dc8a5c'], summer: ['#cf6a40', '#e08555'], autumn: ['#b8604a', '#cf7c5c'], winter: ['#b87f78', '#d0a098'] }, dry: '#8f4a5a', sand: '#e8a878', rock: '#8a5148', soil: '#7a3a30', water: ['#58e8d0', '#1f7f9a'], foam: '#d8fff4' },
}
/** How roads of a family look: half their width, what they are made of. */
const WAYS: Record<TownFamily, { half: number; a: string; b: string; c: string; line: string }> = { village: { half: 0.6, a: '#cba671', b: '#c4ad87', c: '#ab9b84', line: '#7d6a55' }, city: { half: 0.8, a: '#5b6068', b: '#565b63', c: '#4f545c', line: '#f3efe2' }, colony: { half: 0.64, a: '#9a7468', b: '#8d8884', c: '#8f9498', line: '#6fe8ff' } }
const P = 8, SPAN = 0.9, enc = (d: number) => clamp(d / SPAN * 0.5 + 0.5) * 255

export class Land {
  readonly mesh: Mesh; readonly water: Mesh; readonly u: Record<string, { value: any }>; readonly wu: Record<string, { value: any }>; private X: number[]; private Z: number[]; private way: Uint8Array; private wayTex: DataTexture; private tint: Uint8Array; private tintTex: DataTexture; private depth: Uint16Array; private depthTex: DataTexture; private pad: Float32Array; readonly grade: Float32Array; private D: number; readonly half: number; private out = 34
  private a = new Color(); private b = new Color(); private gleam: Uint8Array; private gleamTex: DataTexture
  constructor(readonly g: Game, readonly t: TownSim, readonly family: TownFamily, readonly skin: Skin) {
    const n = t.n, H = this.half = n * S / 2, low = g.render.quality.name === 'low', step = low ? 1 : 0.5; this.pad = new Float32Array(n * n).fill(NaN); this.grade = new Float32Array(n * n)
    const axis = () => { const a: number[] = []; for (let q = -H; q <= H + 1e-6; q += step) a.push(q); let s = step; for (let x = H; x < H + this.out + 46;) { s *= 1.22; x += s; a.push(x); a.unshift(-x) } return a }; this.X = axis(); this.Z = axis()
    const W = n * P; this.way = new Uint8Array(W * W * 4); this.wayTex = new DataTexture(this.way, W, W, RGBAFormat, UnsignedByteType); this.wayTex.magFilter = this.wayTex.minFilter = LinearFilter; this.tint = new Uint8Array(n * n * 4); this.tintTex = new DataTexture(this.tint, n, n, RGBAFormat, UnsignedByteType); this.tintTex.magFilter = this.tintTex.minFilter = NearestFilter
    this.D = n * 2 + 40; this.depth = new Uint16Array(this.D * this.D); this.depthTex = new DataTexture(this.depth, this.D, this.D, RedFormat, HalfFloatType); this.depthTex.magFilter = this.depthTex.minFilter = LinearFilter
    this.gleam = new Uint8Array(n * n * 4); this.gleamTex = new DataTexture(this.gleam, n * 2, n * 2, RedFormat, UnsignedByteType); this.gleamTex.magFilter = this.gleamTex.minFilter = LinearFilter; GLEAM.tex.value = this.gleamTex; GLEAM.half.value = H
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) this.settle(c, r)
    const nx = this.X.length, nz = this.Z.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), wet = new Float32Array(nx * nz), idx: number[] = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = this.X[i]; pos[k + 2] = this.Z[j]; wet[k / 3] = t.ground.dry(this.X[i], this.Z[j]) } for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('normal', new BufferAttribute(nor, 3)); geo.setAttribute('aWet', new BufferAttribute(wet, 1)); geo.setIndex(idx); const w = WAYS[family], c = (s: string) => ({ value: toColor(s, new Color()) })
    this.u = { tWay: { value: this.wayTex }, tTint: { value: this.tintTex }, uSpan: { value: new Vector4(H, n, SPAN, w.half) }, uG1: { value: this.a }, uG2: { value: this.b }, uDry: c(skin.dry), uSand: c(skin.sand), uRock: c(skin.rock), uSoil: c(skin.soil), uW1: c(w.a), uW2: c(w.b), uW3: c(w.c), uLine: c(w.line), uCrop: { value: new Vector4(0, 0, 0, 0) }, uGrid: { value: 0 }, uTicks: GLOBALS.gTime, uDark: { value: 0 }, uRing: { value: new Vector4(0, 0, 0, 0) }, uHigh: { value: 0 }, uSnow: { value: 0 }, tGleam: GLEAM.tex }
    this.mesh = new Mesh(geo, this.paint()); Object.assign(this.mesh, { name: 'town land', receiveShadow: true, castShadow: true }); this.mesh.userData.noRoof = this.mesh.userData.noCollide = true; g.scene.add(this.mesh); this.rise(0, 0, nx - 1, nz - 1); this.ways(0, 0, n - 1, n - 1); this.season(t.season, 0)
    this.wu = { tDepth: { value: this.depthTex }, uShal: c(skin.water[0]), uDeep: c(skin.water[1]), uFoam: c(skin.foam), uTicks: GLOBALS.gTime, uArea: { value: new Vector3(H + 20, this.D, 0) }, uIce: { value: 0 }, uFlow: { value: new Vector2(0.4, 0.12) } }
    const wg = new PlaneGeometry(H * 2 + 170, H * 2 + 170, 1, 1); wg.rotateX(-Math.PI / 2); this.water = new Mesh(wg, this.sea()); Object.assign(this.water, { name: 'town water', receiveShadow: true, renderOrder: 1 }); this.water.userData.noRoof = this.water.userData.noCollide = true; g.scene.add(this.water)
    g.terrainHeight = (x, z) => this.height(x, z); g.onEnd(() => { for (const x of [geo, wg, this.wayTex, this.tintTex, this.depthTex, this.gleamTex, this.mesh.material as any, this.water.material as any]) x.dispose() })
  }
  /** Height of the ground, with the level places under houses and roads. */
  height(x: number, z: number) {
    const y = this.t.ground.height(x, z), n = this.t.n, cx = (x + this.half) / S, cz = (z + this.half) / S; let most = 0, sum = 0, all = 0
    for (let r = Math.floor(cz) - 1; r <= Math.floor(cz) + 1; r++) for (let c = Math.floor(cx) - 1; c <= Math.floor(cx) + 1; c++) { if (c < 0 || r < 0 || c >= n || r >= n) continue; const p = this.pad[r * n + c]; if (p !== p) continue; const ex = Math.max(0, Math.abs(cx - c - 0.5) - 0.42), ez = Math.max(0, Math.abs(cz - r - 0.5) - 0.42), w = smooth(0.62, 0, Math.hypot(ex, ez)); if (w <= 0) continue; most = Math.max(most, w); sum += w * w; all += w * w * p } return most ? y + (all / sum - y) * most : y
  }
  /** What the ground under a cell should be: level under houses, evened out under roads. */
  private settle(c: number, r: number) {
    const t = this.t, i = t.i(c, r), h = t.at(c, r), G = t.ground; let p = NaN; if (h) { let s = 0; for (let x = 0; x < h.w; x++) for (let z = 0; z < h.d; z++) s += Math.max(0.22, G.heights[t.i(h.c + x, h.r + z)]); p = s / h.w / h.d } else if (t.way[i] && !(G.flags[i] & WATER)) { let s = Math.max(0.2, G.heights[i]) * 2, k = 2; for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const j = t.i(c + a, r + b); if (j >= 0 && t.way[j]) { s += Math.max(0.2, G.heights[j]); k++ } } p = s / k } this.pad[i] = p
  }
  /** Draws again what changed between two cells. */
  change(c0: number, r0: number, c1: number, r1: number) {
    const n = this.t.n, a = Math.max(0, c0 - 2), b = Math.max(0, r0 - 2), c = Math.min(n - 1, c1 + 2), d = Math.min(n - 1, r1 + 2); for (let r = b; r <= d; r++) for (let q = a; q <= c; q++) this.settle(q, r); const lo = (l: number[], v: number) => { let i = 0; while (i < l.length - 1 && l[i + 1] < v) i++; return i }, hi = (l: number[], v: number) => { let i = lo(l, v); while (i < l.length - 1 && l[i] < v) i++; return i }
    this.rise(lo(this.X, a * S - this.half - 2), lo(this.Z, b * S - this.half - 2), hi(this.X, (c + 1) * S - this.half + 2), hi(this.Z, (d + 1) * S - this.half + 2)); this.ways(a, b, c, d)
  }
  private rise(i0: number, j0: number, i1: number, j1: number) {
    const g = this.mesh.geometry, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Float32Array, nx = this.X.length, nz = this.Z.length; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) P[(j * nx + i) * 3 + 1] = this.height(this.X[i], this.Z[j])
    for (let j = Math.max(0, j0 - 1); j <= Math.min(nz - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(nx - 1, i1 + 1); i++) { const k = j * nx + i, l = i ? k - 1 : k, r = i < nx - 1 ? k + 1 : k, u = j ? k - nx : k, d = j < nz - 1 ? k + nx : k, dx = (P[r * 3 + 1] - P[l * 3 + 1]) / (P[r * 3] - P[l * 3]), dz = (P[d * 3 + 1] - P[u * 3 + 1]) / (P[d * 3 + 2] - P[u * 3 + 2]), q = 1 / Math.hypot(dx, 1, dz); N[k * 3] = -dx * q; N[k * 3 + 1] = q; N[k * 3 + 2] = -dz * q } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; if (!g.boundingSphere || i1 - i0 > 100) g.computeBoundingSphere()
    const D = this.D, R = this.half + 20, a = Math.max(0, Math.floor(this.X[i0] + R)), b = Math.max(0, Math.floor(this.Z[j0] + R)), c = Math.min(D - 1, Math.ceil(this.X[i1] + R)), d = Math.min(D - 1, Math.ceil(this.Z[j1] + R)); for (let r = b; r <= d; r++) for (let q = a; q <= c; q++) this.depth[r * D + q] = DataUtils.toHalfFloat(this.height(q + 0.5 - R, r + 0.5 - R)); this.depthTex.needsUpdate = true
  }
  /** Distances to roads, yards and fields, a few points to a cell. */
  private ways(c0: number, r0: number, c1: number, r1: number) {
    const t = this.t, n = t.n, W = n * P, half = WAYS[this.family].half, link = (c: number, r: number) => { const o: [number, number][] = []; for (const [a, b] of [[0, -1], [-1, 0], [0, 1], [1, 0]] as const) if (t.isRoad(c + a, r + b)) o.push([a, b]); return o }
    const seg = (x: number, z: number, bx: number, bz: number) => { const k = clamp((x * bx + z * bz) / (bx * bx + bz * bz || 1)); return Math.hypot(x - bx * k, z - bz * k) }
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const near: { x: number; z: number; l: [number, number][] }[] = [], yard: { x0: number; z0: number; x1: number; z1: number; f: boolean }[] = [], seen = new Set<number>(); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (t.isRoad(c + a, r + b)) near.push({ x: a * S, z: b * S, l: link(c + a, r + b) }); const h = t.at(c + a, r + b); if (h && !seen.has(h.id)) { seen.add(h.id); const f = t.kind(h).look === 'field'; yard.push({ x0: (h.c - c) * S - 1, z0: (h.r - r) * S - 1, x1: (h.c - c + h.w) * S - 1, z1: (h.r - r + h.d) * S - 1, f }) } } const grade = this.grade[r * n + c]
      for (let q = 0; q < P; q++) for (let p = 0; p < P; p++) {
        const x = (p + 0.5) / P * S - 1, z = (q + 0.5) / P * S - 1; let d = 9
        for (const N of near) { const X = x - N.x, Z = z - N.z, L = N.l; let e = 9; if (L.length === 2 && L[0][0] !== -L[1][0] && L[0][1] !== -L[1][1]) { const kx = L[0][0] + L[1][0], kz = L[0][1] + L[1][1]; if (X * kx >= -1 && Z * kz >= -1 && Math.abs(X) <= 1.01 && Math.abs(Z) <= 1.01) e = Math.abs(Math.hypot(X - kx, Z - kz) - 1); else for (const [a, b] of L) e = Math.min(e, Math.hypot(X - a, Z - b)) } else if (!L.length) e = Math.hypot(X, Z); else for (const [a, b] of L) { const v = seg(X, Z, a, b), k = 0.55, m = Math.max(0, k - Math.abs(e - v)) / k; e = L.length > 2 ? Math.min(e, v) - (e < 8 ? m * m * k * 0.25 : 0) : Math.min(e, v) } d = Math.min(d, e) } d -= half
        let y = 9, f = 9; for (const h of yard) { const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, k = h.f ? 0.04 : 0.34, ax = Math.abs(x - cx) - (h.x1 - h.x0) / 2 + k + (h.f ? 0 : 0.06), az = Math.abs(z - cz) - (h.z1 - h.z0) / 2 + k + (h.f ? 0 : 0.06), v = Math.hypot(Math.max(ax, 0), Math.max(az, 0)) + Math.min(0, Math.max(ax, az)) - k; if (h.f) f = Math.min(f, v); else y = Math.min(y, v) }
        const k = ((r * P + q) * W + c * P + p) * 4; this.way[k] = enc(d); this.way[k + 1] = enc(y); this.way[k + 2] = grade * 255; this.way[k + 3] = enc(f)
      }
    } this.wayTex.needsUpdate = true
  }
  /** How well paved the streets are, cell by cell, 0 to 1. */
  pave(of: (c: number, r: number) => number) { const n = this.t.n; let any = false; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const v = this.t.isRoad(c, r) || this.t.on[r * n + c] ? of(c, r) : 0, i = r * n + c; if (Math.abs(v - this.grade[i]) > 0.04) { this.grade[i] = v; any = true; const W = n * P; for (let q = 0; q < P; q++) for (let p = 0; p < P; p++) this.way[((r * P + q) * W + c * P + p) * 4 + 2] = v * 255 } } if (any) this.wayTex.needsUpdate = true }
  /** Colours whole cells: [cell, colour, strength]. */
  marks(l: [number, string, number][]) { this.tint.fill(0); const c = new Color(); for (const [i, s, a] of l) { toColor(s, c); const k = i * 4; this.tint[k] = Math.sqrt(c.r) * 255; this.tint[k + 1] = Math.sqrt(c.g) * 255; this.tint[k + 2] = Math.sqrt(c.b) * 255; this.tint[k + 3] = a * 255 } this.tintTex.needsUpdate = true }
  /** Light on the ground: [x, z, metres, strength]. */
  lights(l: [number, number, number, number][]) { const N = this.t.n * 2, a = new Float32Array(N * N); for (const [x, z, r, k] of l) { const cx = x + this.half - 0.5, cz = z + this.half - 0.5; for (let j = Math.max(0, Math.floor(cz - r)); j <= Math.min(N - 1, Math.ceil(cz + r)); j++) for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(N - 1, Math.ceil(cx + r)); i++) { const v = 1 - Math.hypot(i - cx, j - cz) / r; if (v > 0) a[j * N + i] += v * v * k } } for (let i = 0; i < a.length; i++) this.gleam[i] = Math.min(255, a[i] * 200); this.gleamTex.needsUpdate = true }
  private from?: [Color, Color, Color, Color]; private k = 1
  season(s: Season, seconds = 6) { const [a, b] = this.skin.grass[s], A = toColor(a, new Color()), B = toColor(b, new Color()); if (!seconds) { this.a.copy(A); this.b.copy(B); this.k = 1 } else { this.from = [this.a.clone(), this.b.clone(), A, B]; this.k = 0; this.pace = 1 / seconds } }
  private pace = 1
  frame(dt: number) { const f = this.from; if (f && this.k < 1) { this.k = Math.min(1, this.k + dt * this.pace); this.a.lerpColors(f[0], f[2], this.k); this.b.lerpColors(f[1], f[3], this.k) } this.u.uDark.value = NIGHT.value; this.u.uSnow.value = this.g.sky.now.white; this.water.position.y = this.t.high; this.wu.uArea.value.z = this.t.high; this.u.uHigh.value = this.t.high; const ice = this.skin.ice && this.t.season === 'winter' ? 1 : 0, I = this.wu.uIce; I.value += (ice - I.value) * Math.min(1, dt * 0.3) }

  private paint() {
    const m = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), base = m.onBeforeCompile, u = this.u, fam = this.family, toy = /candy|diorama|clay|toon|retro/.test(String((this.g as any).config.look ?? '')); m.name = 'town ground'; m.defines = { ...m.defines, GECO_NO_COVER: '' }
    m.onBeforeCompile = function (this: any, s: any, r: any) {
      base.call(this, s, r); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWet; varying float vWet; varying vec3 vAt; varying vec3 vUpN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet; vAt = position; vUpN = normal;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vWet; varying vec3 vAt; varying vec3 vUpN; uniform sampler2D tWay, tTint, tGleam; uniform vec4 uSpan, uCrop, uRing; uniform vec3 uG1, uG2, uDry, uSand, uRock, uSoil, uW1, uW2, uW3, uLine; uniform float uGrid, uTicks, uDark, uHigh, uSnow; float gSnow = 0.0; vec3 gGlow = vec3( 0.0 ); float gFlat = 0.0;
float bH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float bN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( bH( i ), bH( i + vec2( 1, 0 ) ), f.x ), mix( bH( i + vec2( 0, 1 ) ), bH( i + 1.0 ), f.x ), f.y ); }
float bF( vec2 p ) { return bN( p ) * 0.5 + bN( p * 2.1 + 7.0 ) * 0.3 + bN( p * 4.3 + 3.0 ) * 0.2; }
vec3 bE( vec2 p ) { vec2 i = floor( p ), f = fract( p ); float a = 9.0, c = 9.0, b = 0.0; for ( int x = -1; x <= 1; x++ ) for ( int y = -1; y <= 1; y++ ) { vec2 o = vec2( x, y ), q = o + 0.15 + 0.7 * vec2( bH( i + o ), bH( i + o + 17.0 ) ) - f; float d = dot( q, q ); if ( d < a ) { c = a; a = d; b = bH( i + o + 5.0 ); } else c = min( c, d ); } return vec3( sqrt( c ) - sqrt( a ), b, sqrt( a ) ); }
float bS( float a, float v ) { float w = fwidth( v ) * 0.75 + 0.004; return smoothstep( a - w, a + w, v ); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vAt.xz; float big = bF( p * 0.16 ), mid = bF( p * 0.8 + 9.0 ), fine = bF( p * 5.0 ), flock = bN( p * 17.0 ) * 0.5 + bN( p * vec2( 37.0, 47.0 ) + 3.0 ) * 0.5; vec3 col = mix( uG1 * 0.84, uG2, smoothstep( 0.24, 0.74, big * 0.62 + mid * 0.38 ) ); col *= ${toy ? '0.7 + 0.55 * flock' : '0.82 + 0.2 * fine + 0.14 * flock'};
  col = mix( col, uDry * ( 0.85 + 0.3 * fine ), 0.55 * smoothstep( 0.6, 0.74, bF( p * 0.23 + 31.0 ) + ( flock - 0.5 ) * 0.12 ) ); col = mix( col, uG1 * vec3( 0.72, 0.82, 0.66 ), 0.4 * smoothstep( 0.58, 0.68, bF( p * 0.34 + 77.0 ) ) );
  float tread = 0.0; float wob = ( bN( p * 1.7 ) - 0.5 ) * 0.5 + ( fine - 0.5 ) * 0.2, sand = 1.0 - bS( 0.62, vWet + wob ); col = mix( col, uSand * ( 0.9 + 0.16 * fine ), sand ); col = mix( col, uSand * vec3( 0.7, 0.74, 0.74 ), smoothstep( 0.12, -0.05, vAt.y - uHigh ) * 0.8 );
  float slope = 1.0 - normalize( vUpN ).y; float cliff = bS( 0.115, slope + ( fine - 0.5 ) * 0.05 ) * step( 0.5, vWet ); vec3 rk = uRock * ( 0.66 + 0.4 * mid + 0.24 * bN( vec2( p.x * 0.9 + p.y * 0.6, vAt.y * 5.0 ) ) ); col = mix( col, rk, cliff );
  vec2 q = ( p + uSpan.x ) / ( uSpan.x * 2.0 ); if ( q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ) {
    vec4 w = texture2D( tWay, q ); vec2 cell = q * uSpan.y, inC = abs( fract( cell ) - 0.5 ); float edge = ( bN( p * 3.3 ) - 0.5 ) * ${fam === 'village' ? '0.13 * ( 1.0 - w.b )' : fam === 'colony' ? '0.05' : '0.0'}, road = ( w.r - 0.5 ) * 2.0 * uSpan.z + edge, yard = ( w.g - 0.5 ) * 2.0 * uSpan.z + ( bN( p * 2.7 + 5.0 ) - 0.5 ) * 0.22, field = ( w.a - 0.5 ) * 2.0 * uSpan.z, land = step( 0.02, vAt.y );
    // fields: furrows, and what the season makes of them
    float fd = 1.0 - bS( -0.06, field ); if ( fd > 0.0 ) { float fur = 0.5 + 0.5 * sin( p.x * 15.708 ); vec3 so = mix( uSoil * 0.62, uSoil * 1.18, fur ) * ( 0.85 + 0.3 * fine ); so = mix( so, mix( uSoil, uDry, 0.6 ), uCrop.x * 0.5 ); col = mix( col, so, fd ); } col = mix( col, uG1 * 0.62, ( 1.0 - bS( 0.05, abs( field + 0.02 ) ) ) * 0.6 );
    // yards: trodden earth that becomes paving
    float yd = 1.0 - bS( 0.02, yard ); vec3 yc = mix( mix( uSoil, uDry, 0.55 ) * ( 0.95 + 0.3 * fine ), uW2 * ( 0.92 + 0.2 * fine ), smoothstep( 0.2, 0.7, w.b ) ); ${fam === 'village' ? '{ vec3 e = bE( p * 4.1 ); yc = mix( yc, uW3 * mix( 0.72, 0.95 + 0.25 * e.y, bS( 0.06, e.x ) ), smoothstep( 0.45, 0.8, w.b ) ); }' : ''} col = mix( col, yc, yd * ${fam === 'village' ? '0.86' : '0.95'} );
    // roads
    float rd = ( 1.0 - bS( 0.0, road ) ) * land; tread = max( rd * 0.8, max( yd * 0.5, fd * 0.45 * smoothstep( 0.35, 0.7, 0.5 + 0.5 * sin( p.x * 15.708 ) ) ) ); col = mix( col, col * 0.66, ( 1.0 - smoothstep( 0.0, 0.26, road ) ) * land * 0.75 ); vec3 rc;
    ${fam === 'village' ? `{ float rut = abs( abs( road + uSpan.w ) - 0.27 ); vec3 dirt = mix( uW1 * 0.8, uW1, smoothstep( 0.0, 0.3, -road ) ) * ( 0.84 + 0.3 * fine + 0.1 * flock ); dirt *= 1.0 - 0.16 * exp( -rut * rut * 160.0 ); vec3 e = bE( p * 5.2 ); vec3 cob = mix( uLine, mix( uW2, uW3, e.y ) * ( 0.94 + 0.2 * fine + 0.1 * ( 1.0 - e.z ) ), bS( 0.1, e.x ) ); cob = mix( cob, uW2 * 1.1, bS( -0.13, road ) * 0.9 ); float g = smoothstep( 0.28, 0.5, w.b + ( e.y - 0.5 ) * 0.3 ); rc = mix( dirt, cob, g ); gFlat = g * rd; }`
      : fam === 'city' ? `{ rc = uW1 * ( 0.9 + 0.12 * flock + 0.08 * mid ); float walk = bS( -0.21, road ); vec2 sl = abs( fract( p * 2.0 ) - 0.5 ); rc = mix( rc, vec3( 0.62, 0.6, 0.57 ) * ( 0.94 + 0.08 * flock ) * ( 1.0 - 0.14 * bS( 0.47, max( sl.x, sl.y ) ) ), walk ); rc = mix( rc, vec3( 0.8, 0.78, 0.74 ), bS( -0.235, road ) * ( 1.0 - bS( -0.185, road ) ) ); float mid0 = road + uSpan.w; rc = mix( rc, uLine, ( 1.0 - bS( 0.028, abs( mid0 ) ) ) * step( 0.5, fract( ( p.x + p.y ) * 1.0 ) ) * 0.85 ); }`
      : `{ vec2 pl = abs( fract( p * 1.5 ) - 0.5 ); vec3 dust = uW1 * ( 0.84 + 0.3 * fine ); vec3 met = mix( uW2, uW3, bN( floor( p * 1.5 ) ) ) * ( 0.9 + 0.1 * flock ) * ( 1.0 - 0.3 * bS( 0.47, max( pl.x, pl.y ) ) ); float g = smoothstep( 0.15, 0.4, w.b ); rc = mix( dust, met, g ); float el = ( 1.0 - bS( 0.03, abs( road + 0.09 ) ) ) * ( 0.35 + 0.65 * g ); rc = mix( rc, uLine, el * 0.8 ); gGlow += uLine * el * rd * ( 0.25 + 1.1 * uDark ); gFlat = g * rd * 0.6; }`} col = mix( col, rc, rd );
    vec4 tn = texture2D( tTint, q ); if ( tn.a > 0.003 ) { float box = 1.0 - smoothstep( 0.43, 0.47, max( inC.x, inC.y ) + 0.04 * smoothstep( 0.36, 0.5, min( inC.x, inC.y ) ) ), rim = box * smoothstep( 0.36, 0.42, max( inC.x, inC.y ) ); vec3 tc = tn.rgb * tn.rgb; col = mix( col, tc, tn.a * box * ( 0.62 + 0.38 * rim ) ); gGlow += tc * tn.a * box * ( 0.1 + 0.25 * uDark ) * ( 0.6 + 0.8 * rim ); }
    { float gm = texture2D( tGleam, q ).r; gGlow += col * vec3( 1.0, 0.62, 0.3 ) * gm * uDark * 1.5; }
    float gl = max( inC.x, inC.y ); col = mix( col, col * 0.8, uGrid * bS( 0.487, gl ) * land );
    if ( uRing.z > 0.0 ) { float d = length( p - uRing.xy ) - uRing.z; float ln = 1.0 - bS( 0.06, abs( d ) ); col = mix( col, vec3( 1.0 ), ln * 0.85 * uRing.w + step( d, 0.0 ) * 0.07 * uRing.w ); gGlow += vec3( 1.0 ) * ln * 0.2 * uRing.w; } }
  if ( uSnow > 0.01 ) { float sn = smoothstep( 0.0, 0.3, uSnow * 1.35 - 0.12 + ( mid - 0.5 ) * 0.7 + ( flock - 0.5 ) * 0.25 - tread * ( 0.75 + 0.5 * fine ) - cliff * 0.75 - smoothstep( 0.9, 0.1, vWet ) * 0.8 ); gSnow = sn; col = mix( col, vec3( 0.80, 0.85, 0.93 ) * ( 0.94 + 0.1 * big + 0.05 * flock ), sn ); gGlow *= 1.0 - 0.35 * sn; }
  diffuseColor.rgb = col; }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.72, gFlat );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;')
    }
    m.customProgramCacheKey = () => `geco-townland-${fam}-${toy}`; return m
  }
  private sea() {
    const m = new MeshStandardMaterial({ roughness: 0.16, metalness: 0, transparent: true }), base = m.onBeforeCompile; m.name = 'town water'; m.defines = { ...m.defines, GECO_NO_COVER: '' }; const at = this
    m.onBeforeCompile = function (this: any, s: any, r: any) {
      base.call(this, s, r); Object.assign(s.uniforms, at.wu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; uniform sampler2D tDepth; uniform vec3 uShal, uDeep, uFoam, uArea; uniform vec2 uFlow; uniform float uTicks, uIce; float gIce = 0.0;
float bH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float bN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( bH( i ), bH( i + vec2( 1, 0 ) ), f.x ), mix( bH( i + vec2( 0, 1 ) ), bH( i + 1.0 ), f.x ), f.y ); }
float gW( vec2 p ) { return bN( p * 0.9 + uTicks * vec2( 0.22, 0.13 ) ) * 0.6 + bN( p * 2.3 - uTicks * vec2( 0.31, -0.2 ) ) * 0.4; }`).replace('#include <color_fragment>', `#include <color_fragment>
float depth = uArea.z - texture2D( tDepth, ( vAt.xz + uArea.x ) / uArea.y ).r; { vec2 p = vAt.xz; if ( max( abs( p.x ), abs( p.y ) ) > uArea.x - 0.6 ) depth = max( depth, 0.9 ); float k = smoothstep( 0.0, 1.5, depth ), n = gW( p ); vec3 col = mix( uShal, uDeep, k ); col *= 0.93 + 0.14 * bN( p * 0.12 + uTicks * 0.02 ) + 0.06 * n;
  float lace = abs( bN( p * 1.5 + uTicks * uFlow * 0.7 ) - bN( p * 1.7 - uTicks * uFlow.yx * 0.6 + 9.0 ) ); col = mix( col, uFoam, ( 1.0 - smoothstep( 0.012, 0.05, lace ) ) * 0.26 * ( 1.0 - smoothstep( 0.2, 1.6, depth ) * 0.75 ) * ( 1.0 - 0.6 * smoothstep( 0.0, 0.3, uArea.z ) ) );
  float beat = depth * 5.5 + n * 0.9 - uTicks * 0.55, band = smoothstep( 0.72, 0.8, fract( beat ) ) * ( 1.0 - smoothstep( 0.9, 0.97, fract( beat ) ) ); float foam = max( ( 1.0 - smoothstep( 0.035, 0.075, depth + ( n - 0.5 ) * 0.06 ) ), band * ( 1.0 - smoothstep( 0.08, 0.42, depth ) ) * 0.85 * ( 1.0 - 0.8 * smoothstep( 0.0, 0.3, uArea.z ) ) ); foam *= 1.0 - uIce; col = mix( col, uFoam, foam );
  gIce = uIce * smoothstep( 0.62, 0.42, bN( p * 0.16 ) * 0.7 + k * 0.45 ); if ( gIce > 0.0 ) { float cr = abs( bN( p * 0.8 ) - bN( p * 0.83 + 4.0 ) ); vec3 ice = mix( vec3( 0.72, 0.86, 0.94 ), vec3( 0.95, 0.98, 1.0 ), bN( p * 0.5 + 3.0 ) ); ice = mix( ice, vec3( 0.55, 0.75, 0.88 ), ( 1.0 - smoothstep( 0.0, 0.025, cr ) ) * 0.7 ); gIce = smoothstep( 0.4, 0.55, gIce ); col = mix( col, ice, gIce ); }
  diffuseColor = vec4( col, max( smoothstep( -0.02, 0.05, depth ) * mix( 0.62, 0.97, smoothstep( 0.0, 0.9, depth ) ), foam * smoothstep( -0.04, 0.0, depth ) ) ); }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 p = vAt.xz; float e = 0.12, a = gW( p * 1.4 ), dx = gW( ( p + vec2( e, 0.0 ) ) * 1.4 ) - a, dz = gW( ( p + vec2( 0.0, e ) ) * 1.4 ) - a; vec3 wn = normalize( vec3( -dx * 1.1, 1.0, -dz * 1.1 ) ); normal = normalize( mix( ( viewMatrix * vec4( wn, 0.0 ) ).xyz, normal, gIce ) ); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.5, gIce );')
    }
    m.customProgramCacheKey = () => 'geco-townsea'; return m
  }
}
