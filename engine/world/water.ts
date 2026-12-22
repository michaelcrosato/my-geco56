// Water in all its forms: lakes, rivers, seas, swamps, lava and slime. The waves are the same sums in the shader and in
// height(), so things float exactly on what you see, on every machine alike.
import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, Mesh, NormalBlending, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, type Texture } from 'three'
import type { Game } from '../game'
import { pickNamed } from '../core/errors'
import { clamp, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBAL_PARS, globalUniforms } from '../render/chunks'
import { bake, NOISE_GLSL } from './bake'
import type { WaterKind } from './biomes'
import { smoothLine } from './land'
import type { Ripples } from './ripples'
import { GRID_GLSL, type Terrain } from './terrain'

export interface WaterArea {
  /** The middle. */ at: Place
  /** Radius of a round pool. */ r?: number
  /** Width and depth of a square one. */ size?: [number, number]
}
export interface WaterOptions {
  /** Height of the surface in metres. Default 0. */
  level?: number
  /** Which liquid it is. 'ocean' brings waves; 'lava' and 'toxic' glow. Default 'lake'. */
  kind?: WaterKind
  /** Where it is: { at, r } or { at, size: [w, d] }. Everywhere if left out. */
  area?: WaterArea
  /** Makes a stream along these points instead, following their heights. */
  path?: Place[]
  /** Width of the stream. Default 5. */
  width?: number
  /** Height of the waves in metres: 0 is a mirror, 0.5 a sea, 1.5 a storm. */
  waves?: number
  /** Colour in the shallows. */
  color?: Tint
  /** Colour in the depths. */
  deep?: Tint
  /** Metres you can see into it. */
  clear?: number
  /** Speed of the current in metres per second, for streams and rivers. */
  flow?: number
}
interface Look { color: string; deep: string; clear: number; waves: number; ripple: number; foam: number; gloss: number; glow?: string; hot?: number }
const LOOKS: Record<WaterKind, Look> = {
  lake: { color: '#5fb8a8', deep: '#0f4a5c', clear: 2.6, waves: 0.035, ripple: 0.5, foam: 0.55, gloss: 1 },
  river: { color: '#6fb9a6', deep: '#1a5560', clear: 1.8, waves: 0.03, ripple: 0.8, foam: 0.75, gloss: 1 },
  ocean: { color: '#3fd0c4', deep: '#0a4f86', clear: 4.6, waves: 0.5, ripple: 0.8, foam: 1, gloss: 1 },
  swamp: { color: '#6a7a3c', deep: '#1f2a16', clear: 0.6, waves: 0.012, ripple: 0.28, foam: 0.25, gloss: 0.8 },
  toxic: { color: '#a8d42a', deep: '#4c7a0c', clear: 0.45, waves: 0.03, ripple: 0.4, foam: 0.7, gloss: 0.9, glow: '#8fd010', hot: 0.5 },
  slime: { color: '#45e6b0', deep: '#0d7a70', clear: 0.8, waves: 0.05, ripple: 0.35, foam: 0.6, gloss: 1, glow: '#1fe0b0', hot: 0.42 },
  lava: { color: '#ff7a1a', deep: '#2a0f0a', clear: 0.01, waves: 0.05, ripple: 0.2, foam: 0, gloss: 0, glow: '#ff5a10', hot: 4.4 },
  ice: { color: '#cfe8f6', deep: '#5f9cc4', clear: 0.5, waves: 0, ripple: 0.05, foam: 0, gloss: 1 },
}
const WAVES = 5, SPREAD = [0, 0.62, -0.55, 1.15, -1.3], LENGTH = [1, 0.61, 0.37, 0.215, 0.13], SHARE = [0.4, 0.27, 0.17, 0.1, 0.06]
/** A cheap wave, the same here and in the shader. t counts whole turns. */
const sin1 = (t: number) => { t -= Math.floor(t); const a = t < 0.5 ? 1 - t * 4 : t * 4 - 3; return -a * (1.5 - 0.5 * a * a) } // -cos: starts in a trough
let ripples: Texture | undefined
const rippleMap = (g: Game) => ripples ??= bake(g, { w: 512, repeat: true, mips: true, aniso: 8, frag: NOISE_GLSL + /* glsl */`
float hgt( vec2 u ) { float s = 0.0; s += gnoise( u * 5.0, 5.0 ) * 0.5; s += ( 1.0 - abs( gnoise( u * 9.0 + 3.0, 9.0 ) ) ) * 0.34; s += ( 1.0 - abs( gnoise( u * 19.0 + 7.0, 19.0 ) ) ) * 0.17; s += gnoise( u * 41.0, 41.0 ) * 0.07; return s; }
void main() { float e = 1.0 / 512.0, h = hgt( vUv ); vec2 d = vec2( hgt( vUv + vec2( e, 0 ) ) - h, hgt( vUv + vec2( 0, e ) ) - h ) / e * 0.055;
  vec2 w = vUv + vec2( gfbm( vUv * 6.0, 6.0, 3 ), gfbm( vUv * 6.0 + 4.0, 6.0, 3 ) ) * 0.06; vec4 a = cells( w * 7.0, 7.0, 0.95 ), b = cells( w * 17.0 + 3.0, 17.0, 0.95 ); float lace = max( 1.0 - smoothstep( 0.0, 0.2, a.y - a.x ), ( 1.0 - smoothstep( 0.0, 0.16, b.y - b.x ) ) * 0.75 );
  o = vec4( clamp( d * 0.5 + 0.5, 0.0, 1.0 ), lace, clamp( h, 0.0, 1.0 ) ); }` })

/** One body of water. */
export class Water {
  level: number; readonly kind: WaterKind; readonly look: Look
  readonly mesh: Mesh; readonly material: ShaderMaterial
  /** Metres per second the current carries things: x, z. */ readonly current = new Vector3()
  alive = true
  private waves: { x: number; z: number; a: number; w: number }[] = []; private box?: [number, number, number, number]; private round = false; private line?: { x: number; y: number; z: number }[]; private wide = 0; private flow = 0
  constructor(readonly g: Game, o: WaterOptions, readonly terrain?: Terrain) {
    const kind = this.kind = o.kind ?? (o.path ? 'river' : 'lake'), L = this.look = { ...pickNamed(LOOKS, kind, 'water kind', 'g.water') }, q = g.render.quality
    this.level = o.level ?? 0; if (o.waves !== undefined) L.waves = o.waves; if (o.clear) L.clear = o.clear; this.flow = o.flow ?? (o.path || kind === 'river' ? 1.1 : 0)
    if (o.area) { const p = toVec(o.area.at), w = o.area.size?.[0] ?? (o.area.r ?? 8) * 2, d = o.area.size?.[1] ?? w; this.round = !o.area.size; this.box = [p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2] }
    const wind = g.render && globalUniforms().gWind.value, wa = Math.atan2(wind.y, wind.x), base = 3.5 + L.waves * 26
    for (let i = 0; i < WAVES; i++) { const a = wa + SPREAD[i], l = base * LENGTH[i]; this.waves.push({ x: round(Math.cos(a) / l), z: round(Math.sin(a) / l), a: round(L.waves * SHARE[i]), w: round(Math.sqrt(9.8 / (6.2832 * l)) * 0.8) }) }
    const col = (t: Tint) => { const c = toColor(t); return new Vector3(c.r, c.g, c.b) }, late = q.name !== 'low' && kind !== 'lava', ssr = late && (q.name === 'high' || q.name === 'ultra')
    const u: Record<string, any> = {
      ...globalUniforms(), ...(late ? g.render.pipeline.lateUniforms : {}), ...(terrain?.uniforms ?? {}), tRip: { value: rippleMap(g) }, uEnv: { value: null }, uEnvLod: { value: 5 },
      uWave: { value: this.waves.map((w) => new Vector4(w.x, w.z, w.a, 0)) }, uSea: { value: new Vector4(this.level, L.waves, L.ripple, L.foam) }, uShallow: { value: col(o.color ?? L.color) }, uDeep: { value: col(o.deep ?? L.deep) }, uClear: { value: new Vector4(L.clear, L.gloss, L.hot ?? 0, 0) }, uGlowCol: { value: col(L.glow ?? '#000') },
      uScroll: { value: new Vector4() }, uTurn: { value: 0 }, uBox: { value: new Vector4(...(this.box ?? [0, 0, 0, 0])) }, uFlow: { value: new Vector2() }, tFlow: { value: null }, tWake: { value: null }, uWake: { value: new Vector4(0, 0, 0, 0) }, uRain: { value: 0 },
    }
    const m = this.material = new ShaderMaterial({ name: 'water ' + kind, uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: kind !== 'lava', blending: NormalBlending, depthWrite: kind === 'lava', side: DoubleSide, defines: { WAVES, ...(late ? { LATE: 1 } : {}), ...(ssr ? { SSR: 1 } : {}), ...(terrain ? { BED: 1 } : {}), ...(o.path ? { STREAM: 1 } : this.box ? (this.round ? { POOL: 1, ROUND: 1 } : { POOL: 1 }) : { SEA: 1 }), ...(kind === 'lava' ? { LAVA: 1 } : {}) } })
    m.extensions = { ...m.extensions } as any
    this.mesh = new Mesh(o.path ? this.stream(o) : this.box ? this.pool() : sea(q.name === 'low' ? 48 : 96, q.name === 'low' ? 26 : 52), m); this.mesh.name = m.name; this.mesh.frustumCulled = !!(this.box || o.path); this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = -10; this.mesh.userData.noCollide = this.mesh.userData.noRoof = true
    if (late) { g.render.pipeline.late.add(this.mesh); g.render.pipeline.needsCopy++ } else g.scene.add(this.mesh)
    this.late = late
    // What the eye sees below the surface: everything further off drowns in the water's colour.
    const veil = this.veil = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new ShaderMaterial({ name: 'under water', transparent: true, depthTest: false, depthWrite: false, uniforms: { ...u, ...g.render.pipeline.lateUniforms }, vertexShader: UNDER_VERT, fragmentShader: UNDER_FRAG }))
    veil.frustumCulled = false; veil.renderOrder = 40; veil.matrixAutoUpdate = false; veil.visible = false; veil.userData.noCollide = veil.userData.noRoof = true; g.render.pipeline.late.add(veil)
  }
  private veil: Mesh
  private late: boolean
  private pool() { const [x0, z0, x1, z1] = this.box!, w = x1 - x0, d = z1 - z0, n = clamp(Math.round(w / 0.8), 2, 80), k = clamp(Math.round(d / 0.8), 2, 80), geo = new PlaneGeometry(w, d, n, k); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, this.level, (z0 + z1) / 2); return geo }
  private stream(o: WaterOptions) {
    const at = o.path!.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z) + 0.25)), w = this.wide = o.width ?? 5, flat = smoothLine(at, at.some((p, i) => i && at[i - 1].y - p.y > 2) ? 0.16 : 0.8), line = this.line = [] as { x: number; y: number; z: number }[]; let q = 0, run = 0, total = 0
    const len = at.map((p, i) => i ? (total += Math.hypot(p.x - at[i - 1].x, p.z - at[i - 1].z)) : 0)
    for (let i = 0; i < flat.length; i++) { if (i) run += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].z - flat[i - 1].z); while (q < len.length - 2 && len[q + 1] < run) q++; const f = clamp((run - len[q]) / Math.max(1e-6, len[q + 1] - len[q])); line.push({ x: flat[i].x, z: flat[i].z, y: at[q].y + (at[q + 1].y - at[q].y) * f }) }
    const X = line.map((v) => v.x), Z = line.map((v) => v.z); this.box = [Math.min(...X) - w / 2, Math.min(...Z) - w / 2, Math.max(...X) + w / 2, Math.max(...Z) + w / 2]
    const n = line.length, K = 6, p = new Float32Array(n * (K + 1) * 3), uv = new Float32Array(n * (K + 1) * 2), fl = new Float32Array(n * (K + 1) * 3), idx: number[] = []; run = 0
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, drop = Math.max(0, a.y - b.y) / l; if (i) run += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z)
      for (let j = 0; j <= K; j++) { const v = i * (K + 1) + j, s = (j / K - 0.5) * w; p[v * 3] = line[i].x - dz / l * s; p[v * 3 + 1] = line[i].y; p[v * 3 + 2] = line[i].z + dx / l * s; uv[v * 2] = j / K; uv[v * 2 + 1] = run; fl[v * 3] = dx / l; fl[v * 3 + 1] = dz / l; fl[v * 3 + 2] = Math.min(1, drop * 1.4); if (i < n - 1 && j < K) idx.push(v, v + K + 1, v + 1, v + 1, v + K + 1, v + K + 2) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2)); geo.setAttribute('aFlow', new BufferAttribute(fl, 3)); geo.setIndex(idx); return geo
  }
  /** Makes the water run along a line of points, as in a river bed. */
  course(line: { x: number; z: number }[], width: number) {
    const t = this.terrain; if (!t) return; const N = t.N, d = new Uint8Array(N * N * 4).fill(128), at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)); let q = 0
    t.along(line, width * 1.4, (k, dist, s) => { while (q > 0 && at[q] > s) q--; while (q < line.length - 2 && at[q + 1] < s) q++; const a = line[q], b = line[q + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, v = 1 - smooth(width * 0.2, width * 0.8, dist); d[k * 4] = 128 + (b.x - a.x) / l * v * 127; d[k * 4 + 1] = 128 + (b.z - a.z) / l * v * 127 })
    this.run = { d, N }; const m = new DataTexture(d, N, N, RGBAFormat); m.magFilter = m.minFilter = LinearFilter; m.needsUpdate = true; const u = this.material.uniforms; u.tFlow.value = m; u.uFlow.value.set(this.flow, 0); this.material.defines.RUNS = 1; this.material.needsUpdate = true
  }
  private run?: { d: Uint8Array; N: number }
  /** [minX, minZ, maxX, maxZ] around all of it. A sea without an area has no end. */
  get bounds(): [number, number, number, number] { return this.box ?? [-1e6, -1e6, 1e6, 1e6] }
  /** Its colour where it is shallow. */
  get tint(): string { const c = this.material.uniforms.uShallow.value; return `rgb(${[c.x, c.y, c.z].map((v: number) => Math.round(Math.sqrt(v) * 255)).join()})` }
  /** Is there water of this body over a place? */
  covers(x: number, z: number) { const b = this.box; if (!b) return true; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false; if (this.line) return this.nearest(x, z).d <= this.wide / 2; if (!this.round) return true; const r = (b[2] - b[0]) / 2, dx = x - b[0] - r, dz = z - b[1] - r; return dx * dx + dz * dz <= r * r }
  private nearest(x: number, z: number) { let d = 1e9, y = 0, dx = 0, dz = 0; const l = this.line!; for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], ex = b.x - a.x, ez = b.z - a.z, q = ex * ex + ez * ez, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (q || 1)), px = a.x + ex * t - x, pz = a.z + ez * t - z, e = Math.sqrt(px * px + pz * pz); if (e < d) { d = e; y = a.y + (b.y - a.y) * t; const s = Math.sqrt(q) || 1; dx = ex / s; dz = ez / s } } return { d, y, dx, dz } }
  /** Height of the surface at x, z, waves included; -Infinity where this body does not reach. t is in seconds of game time. */
  height(x: number, z: number, t = this.g.time): number {
    if (!this.covers(x, z)) return -Infinity
    if (this.line) return this.nearest(x, z).y
    if (this.look.waves <= 0) return this.level
    // Waves also move sideways, so look for the point that ends up here.
    let qx = x, qz = z, y = 0; const calm = this.calm(x, z)
    for (let k = 0; k < 3; k++) { let dx = 0, dz = 0; y = 0; for (const w of this.waves) { const p = w.x * qx + w.z * qz - w.w * t, s = sin1(p), c = sin1(p + 0.25), l = Math.sqrt(w.x * w.x + w.z * w.z); y += w.a * s; dx += w.x / l * w.a * c; dz += w.z / l * w.a * c } qx = x - dx * calm * 0.9; qz = z - dz * calm * 0.9 }
    return this.level + y * calm
  }
  /** Waves die down in the shallows. */
  private calm(x: number, z: number) { if (!this.terrain) return 1; const d = this.level - this.terrain.height(x, z); return smooth(0, 0.6 + this.look.waves * 3.4, d) }
  /** @internal which way the water moves at a place */
  flowAt(x: number, z: number, out: Vector3) { if (this.line) { const n = this.nearest(x, z); return out.set(n.dx * this.flow, 0, n.dz * this.flow) } if (this.run && this.terrain) { const t = this.terrain, k = (Math.round(clamp(t.at(z), 0, t.T)) * t.N + Math.round(clamp(t.at(x), 0, t.T))) * 4; return out.set((this.run.d[k] - 128) / 127 * this.flow, 0, (this.run.d[k + 1] - 128) / 127 * this.flow) } return out.copy(this.current) }
  /** @internal */ frame(alpha: number, rings?: Ripples) {
    const g = this.g, u = this.material.uniforms, t = g.time - (1 - alpha) / 60, f = (v: number) => v - Math.floor(v), env: any = g.scene.environment
    this.waves.forEach((w, i) => { u.uWave.value[i].w = f(w.w * t) }); u.uSea.value.x = this.level; u.uTurn.value = t % 1000; u.uRain.value = (globalUniforms() as any).gRain?.value ?? 0
    u.uScroll.value.set(f(t * 0.031), f(t * 0.023), f(t * 0.047), f(t * 0.036)); if (!this.run) u.uFlow.value.set(this.current.x, this.current.z)
    if (rings) { u.tWake.value = rings.texture; if (rings.texture) u.uWake.value.copy(rings.box); else u.uWake.value.w = 0 }
    this.veil.visible = g.render.rigs.some((r) => { const p = r.three.position; return p.y < this.level + this.look.waves + 0.3 && p.y < this.height(p.x, p.z) + 0.02 })
    u.uEnv.value = env?.isCubeTexture ? env : null; u.uEnvLod.value = env?.mipmaps?.length ? env.mipmaps.length - 1 : 5
  }
  remove() { if (!this.alive) return; this.alive = false; this.material.uniforms.tFlow.value?.dispose(); this.veil.removeFromParent(); this.veil.geometry.dispose(); (this.veil.material as ShaderMaterial).dispose(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); if (this.late) this.g.render.pipeline.needsCopy = Math.max(0, this.g.render.pipeline.needsCopy - 1) }
}
const round = (v: number) => Math.round(v * 4096) / 4096
/** Rings of points that grow with distance; the shader keeps them around the camera. */
function sea(around: number, rings: number) {
  const p = new Float32Array(((rings + 1) * around + 1) * 3), idx: number[] = []; let k = 3
  for (let r = 0; r <= rings; r++) { const d = 0.7 * 1.0 * (1160 / 0.7) ** (r / rings); for (let a = 0; a < around; a++) { const v = (a + (r & 1) * 0.5) / around * Math.PI * 2; p[k++] = Math.cos(v) * d; p[k++] = 0; p[k++] = Math.sin(v) * d } }
  for (let a = 0; a < around; a++) idx.push(0, 1 + (a + 1) % around, 1 + a)
  for (let r = 0; r < rings; r++) for (let a = 0; a < around; a++) { const A = 1 + r * around + a, B = 1 + r * around + (a + 1) % around, C = A + around, D = B + around; if (r & 1) idx.push(A, B, D, A, D, C); else idx.push(A, B, C, B, D, C) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(idx); return g
}

const UNDER_VERT = /* glsl */`uniform vec4 uSea; varying vec3 vRay; varying vec2 vUvU;
void main() { vec3 r = vec3( ( position.x + projectionMatrix[2][0] ) / projectionMatrix[0][0], ( position.y + projectionMatrix[2][1] ) / projectionMatrix[1][1], - 1.0 ); vRay = transpose( mat3( viewMatrix ) ) * r; vUvU = position.xy * 0.5 + 0.5; gl_Position = cameraPosition.y < uSea.x + uSea.y + 0.3 ? vec4( position.xy, 0.0, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); }`
const UNDER_FRAG = /* glsl */`${GLOBAL_PARS}
uniform vec4 uSea; uniform vec4 uClear; uniform vec3 uShallow, uDeep; uniform samplerCube uEnv; uniform float uEnvLod; uniform float uTurn; uniform sampler2D tRip; uniform highp sampler2D tDepth; uniform vec2 uNearFar; varying vec3 vRay; varying vec2 vUvU;
void main() { float d = texture2D( tDepth, vUvU ).r, z = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ), l = length( vRay ), far = z * l; vec3 dir = vRay / l; float deep = max( 0.0, uSea.x - cameraPosition.y ); if ( dir.y > 0.0 ) far = min( far, deep / dir.y );
  vec3 light = textureLod( uEnv, vec3( 0.0, 1.0, 0.0 ), uEnvLod ).rgb + gSunColor * max( gSunDir.y, 0.0 ) * 0.35; float a = 1.0 - exp( - far / ( uClear.x * 2.6 + 0.6 ) ), up = smoothstep( - 0.5, 0.9, dir.y ); vec3 c = mix( uDeep, uShallow, 0.18 + 0.5 * up ) * light * exp( - deep * 0.05 );
  /* shafts of light, slanting with the sun */
  vec3 s = normalize( gSunDir + vec3( 0.0, 0.4, 0.0 ) ); vec2 q = ( cameraPosition.xz + dir.xz * 5.0 ) - s.xz / s.y * ( cameraPosition.y + dir.y * 5.0 ); float shaft = texture2D( tRip, q * 0.035 + uTurn * 0.006 ).a * texture2D( tRip, q * 0.061 - uTurn * 0.008 ).a; c += gSunColor * uShallow * smoothstep( 0.28, 0.6, shaft ) * 0.16 * up * exp( - deep * 0.12 );
  gl_FragColor = vec4( c, clamp( a + 0.12, 0.0, 1.0 ) ); }`
const SHARED = /* glsl */`
#ifdef BED
${GRID_GLSL}
#endif
uniform vec4 uWave[ WAVES ]; uniform vec4 uSea; uniform vec4 uScroll; uniform float uTurn; uniform vec4 uWake; uniform sampler2D tWake;
float sin1( float t ) { t = fract( t ); float a = t < 0.5 ? 1.0 - t * 4.0 : t * 4.0 - 3.0; return - a * ( 1.5 - 0.5 * a * a ); }
float bedDepth( vec2 xz ) {
  #ifdef BED
    return uSea.x - groundY( xz );
  #else
    return 30.0;
  #endif
}
float calmAt( vec2 xz ) { return smoothstep( 0.0, 0.6 + uSea.y * 3.4, bedDepth( xz ) ); }
`
const VERT = /* glsl */`
${SHARED}
varying vec3 vPos; varying vec4 vAux; /* where the point came from, calm, crest */
varying vec3 vRun;
#ifdef STREAM
attribute vec3 aFlow; varying vec2 vUvS;
#endif
void main() {
  vec3 p = position; vRun = vec3( 0.0 );
  #ifdef SEA
    p.xz += floor( cameraPosition.xz ); p.y = uSea.x;
  #endif
  #ifdef STREAM
    vUvS = uv; vRun = aFlow; vAux = vec4( p.xz, 1.0, 0.0 );
  #else
    float far = 1.0 - smoothstep( 90.0, 220.0, distance( p.xz, cameraPosition.xz ) ), calm = calmAt( p.xz ); vec3 d = vec3( 0.0 );
    for ( int i = 0; i < WAVES; i ++ ) { vec4 w = uWave[ i ]; float a = dot( w.xy, p.xz ) - w.w; d.y += w.z * sin1( a ); d.xz += w.xy / length( w.xy ) * w.z * sin1( a + 0.25 ); }
    vAux = vec4( p.xz, calm, d.y / max( uSea.y, 0.001 ) ); p += d * vec3( 0.9, 1.0, 0.9 ) * calm * far;
    if ( uWake.w > 0.0 ) { vec2 q = ( p.xz - uWake.xy ) * uWake.z + 0.5; if ( q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) p.y += ( texture2D( tWake, q ).r ) * 0.6; }
  #endif
  vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`
const FRAG = /* glsl */`
${GLOBAL_PARS}
${SHARED}
varying vec3 vPos; varying vec4 vAux; varying vec3 vRun;
#ifdef STREAM
varying vec2 vUvS;
#endif
uniform sampler2D tRip; uniform sampler2D tFlow; uniform samplerCube uEnv; uniform float uEnvLod; uniform vec3 uShallow, uDeep, uGlowCol; uniform vec4 uClear; uniform vec4 uBox; uniform vec2 uFlow; uniform float uRain; uniform mat4 projectionMatrix;
#ifdef LATE
uniform sampler2D tScene; uniform highp sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNearFar;
float farOf( vec2 q ) { float d = texture2D( tDepth, q ).r; return uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); }
#endif
vec3 skyAt( vec3 d, float lod ) { return textureLod( uEnv, d, lod ).rgb; }
vec3 ripple( vec2 q, float s ) { vec4 a = texture2D( tRip, q * 0.11 * s + uScroll.xy ), b = texture2D( tRip, vec2( q.y, - q.x ) * 0.19 * s - uScroll.zw ), c = texture2D( tRip, q * 0.031 * s - uScroll.yx ); return vec3( a.rg + b.rg + ( c.rg - 0.5 ) * 0.9 - 1.0, a.b * 0.6 + b.b * 0.6 ); }
void main() {
  #ifdef ROUND
    vec2 rc = ( uBox.xy + uBox.zw ) * 0.5; if ( length( vAux.xy - rc ) > ( uBox.z - uBox.x ) * 0.5 ) discard;
  #endif
  vec3 V = cameraPosition - vPos; float dist = length( V ); V /= dist; float up = gl_FrontFacing ? 1.0 : -1.0;
  /* the shape of the waves, worked out for every pixel */
  vec2 slope = vec2( 0.0 );
  #ifndef STREAM
    for ( int i = 0; i < WAVES; i ++ ) { vec4 w = uWave[ i ]; slope += w.xy * w.z * sin1( dot( w.xy, vAux.xy ) - w.w + 0.25 ) * 6.2832; }
    slope *= vAux.z;
  #endif
  vec2 q = vPos.xz; float lace; vec3 r;
  #ifdef STREAM
    vec2 fuv = vec2( ( vUvS.x - 0.5 ) * 5.0, vUvS.y * mix( 1.0, 0.35, vRun.z ) ); float sp = 1.1 + vRun.z * 3.0; r = ripple( fuv - vec2( 0.0, uTurn * sp ), 1.6 ); lace = texture2D( tRip, vec2( fuv.x * 0.16, ( vUvS.y - uTurn * ( 1.2 + vRun.z * 4.0 ) ) * mix( 0.09, 0.05, vRun.z ) ) ).b; r.xy = vec2( - vRun.y * r.x + vRun.x * r.y, vRun.x * r.x + vRun.y * r.y );
  #else
    #ifdef RUNS
      vec2 run = ( texture2D( tFlow, gridUv( q ) ).rg * 255.0 - 128.0 ) / 127.0 * uFlow.x;
    #else
      vec2 run = uFlow;
    #endif
    if ( dot( run, run ) > 1e-3 ) { float p1 = fract( uTurn * 0.25 ), p2 = fract( p1 + 0.5 ), k = abs( p1 * 2.0 - 1.0 ); r = mix( ripple( q - run * p1 * 4.0, 1.3 ), ripple( q - run * p2 * 4.0 + 7.3, 1.3 ), k ); } else r = ripple( q, 1.0 );
    lace = r.z;
  #endif
  float calmFar = 1.0 / ( 1.0 + dist * 0.012 ); vec2 fine = r.xy * uSea.z * 0.34 * calmFar;
  float wakeFoam = 0.0;
  if ( uWake.w > 0.0 ) { vec2 k = ( q - uWake.xy ) * uWake.z + 0.5; if ( k.x > 0.0 && k.x < 1.0 && k.y > 0.0 && k.y < 1.0 ) { float e = 1.0 / 256.0; float wx = texture2D( tWake, k + vec2( e, 0 ) ).r - texture2D( tWake, k - vec2( e, 0 ) ).r, wz = texture2D( tWake, k + vec2( 0, e ) ).r - texture2D( tWake, k - vec2( 0, e ) ).r; fine += vec2( wx, wz ) * 1.6; wakeFoam = smoothstep( 0.06, 0.8, texture2D( tWake, k + ( r.xy ) * 0.004 ).b ); } }
  if ( uRain > 0.01 && dist < 42.0 ) for ( int i = 0; i < 3; i ++ ) { /* rings where drops fall */
    vec2 g = q * ( 1.2 + float( i ) * 0.6 ) + float( i ) * 17.3, c = floor( g ); float h = fract( sin( dot( c, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), t = uTurn * 1.2 + h, k = fract( t ), h2 = fract( h * 97.31 + floor( t ) * 0.618 ); vec2 d = fract( g ) - 0.5 - ( vec2( h2, fract( h2 * 57.7 ) ) - 0.5 ) * 0.5; float l = length( d ), wv = l - k * 0.42;
    fine += d / max( l, 1e-3 ) * sin( wv * 52.0 ) * smoothstep( 0.09, 0.0, abs( wv ) ) * ( 1.0 - k ) * uRain * 0.5 * smoothstep( 42.0, 10.0, dist );
  }
  #ifdef STREAM
    up = 1.0; vec3 N = normalize( vec3( vRun.x * vRun.z * 1.6, 1.0 - 0.92 * vRun.z, vRun.y * vRun.z * 1.6 ) + vec3( - fine.x, fine.y * vRun.z, - fine.y ) );
  #else
    vec3 N = normalize( vec3( - slope.x - fine.x, 1.0, - slope.y - fine.y ) ) * up;
  #endif
  float NV = max( dot( N, V ), 0.02 );
  #ifdef LAVA
    #ifdef STREAM
      vec2 lq = vec2( vUvS.x * 7.0, ( vUvS.y - uTurn * ( 0.5 + vRun.z * 1.5 ) ) * 0.6 ); float edge = smoothstep( 0.5, 0.95, abs( vUvS.x * 2.0 - 1.0 ) );
    #else
      vec2 lq = q; float edge = 1.0 - smoothstep( 0.02, 0.42, bedDepth( q ) );
    #endif
    float cr = texture2D( tRip, lq * 0.05 + uScroll.xy * 0.25 + r.xy * 0.012 ).b, cs = texture2D( tRip, lq * 0.021 - uScroll.zw * 0.12 ).a, hot = pow( clamp( cr * 0.9 + cs * 0.75 - 0.32, 0.0, 1.0 ), 1.7 );
    hot = max( mix( hot, 0.5, smoothstep( 50.0, 180.0, dist ) ) + vRun.z * 0.2, 0.0 ); hot = max( hot, edge * 0.7 ); vec3 crust = uDeep * ( 0.6 + 0.8 * r.x + 0.4 ); vec3 heat = mix( vec3( 0.55, 0.03, 0.0 ), mix( uGlowCol, vec3( 1.0, 0.72, 0.2 ), smoothstep( 0.55, 1.0, hot ) ), smoothstep( 0.05, 0.6, hot ) );
    vec3 lcol = mix( crust * 0.6, heat * uClear.z * ( 0.25 + hot * 1.15 ) * ( 0.9 + 0.1 * sin( uTurn * 1.7 + q.x * 0.3 ) ), smoothstep( 0.06, 0.32, hot ) ); vec4 la = gecoAir( vPos, cameraPosition ); gl_FragColor = vec4( mix( lcol, la.rgb, la.a ), 1.0 ); return;
  #endif
  vec3 ambient = skyAt( vec3( 0.0, 1.0, 0.0 ), uEnvLod ), sun = gSunColor * max( gSunDir.y, 0.0 ); float cloud = mix( 1.0, texture2D( gCloudMap, q * gCover.w + gCloudShift ).r, gCover.z ); vec3 light = ambient * 0.95 + sun * 0.3 * cloud;
  float deepY = bedDepth( q ), thick = deepY / max( V.y, 0.12 );
  vec3 under; float alpha = 1.0;
  #ifdef LATE
    vec2 suv = gl_FragCoord.xy / uRes; float wz = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * gl_FragCoord.z ), sz = farOf( suv ), ray = dist / wz; thick = max( 0.0, ( sz - wz ) * ray );
    vec2 off = ( N.xz * vec2( 1.0, 1.0 ) ); off = ( viewMatrix * vec4( N.x, 0.0, N.z, 0.0 ) ).xy * 0.07 * min( thick, 1.6 ) / ( 1.0 + wz * 0.08 ); vec2 ruv = clamp( suv + off, 0.002, 0.998 ); float rz = farOf( ruv ); if ( rz < wz ) { ruv = suv; rz = sz; } float thr = max( 0.0, ( rz - wz ) * ray );
    under = texture2D( tScene, ruv ).rgb; thick = mix( thick, thr, 0.7 ); alpha = smoothstep( 0.0, 0.22, thick + dist * 0.002 );
    #ifdef STREAM
      deepY = thick * V.y;
    #else
      deepY = min( deepY, thick * max( V.y, 0.25 ) + 0.02 );
    #endif
  #else
    #ifdef STREAM
      thick = 1.2; deepY = 0.6 - 0.6 * pow( abs( vUvS.x * 2.0 - 1.0 ), 3.0 );
    #endif
    under = uShallow * light * 0.5; alpha = clamp( 1.0 - exp( - thick * 1.5 / uClear.x ) + 0.12, 0.0, 1.0 ) * smoothstep( 0.0, 0.16, deepY );
  #endif
  float see = exp( - thick / uClear.x ); vec3 body = mix( uDeep, uShallow, exp( - max( deepY, 0.0 ) * 0.9 / uClear.x ) * 0.75 ) * light;
  /* light shines through the backs of the waves */
  body += uShallow * gSunColor * cloud * pow( max( 0.0, dot( V, - normalize( vec3( gSunDir.x, 0.12, gSunDir.z ) ) ) ), 4.0 ) * clamp( vAux.w * 0.5 + 0.35, 0.0, 1.0 ) * uSea.y * 0.35;
  vec3 col = mix( body, under * mix( vec3( 1.0 ), uShallow * 1.6 + 0.2, 0.55 * ( 1.0 - see * see ) ), see );
  if ( up < 0.0 ) { col = mix( under, uShallow * light, 0.35 ); vec4 aa = gecoAir( vPos, cameraPosition ); gl_FragColor = vec4( mix( col, aa.rgb, aa.a ), 0.92 ); return; }
  /* mirror of the sky and, where the device can, of the shore */
  float F = 0.02 + 0.98 * pow( 1.0 - NV, 5.0 ); F *= uClear.y / ( 1.0 + uSea.y * 0.7 ); vec3 R = reflect( - V, normalize( mix( vec3( 0.0, 1.0, 0.0 ), N, 0.85 ) ) ); R.y = abs( R.y ) + 0.01; vec3 mir = skyAt( normalize( R ), 1.0 + uSea.y );
  #ifdef SSR
  {
    vec3 vp = ( viewMatrix * vec4( vPos, 1.0 ) ).xyz, vr = normalize( ( viewMatrix * vec4( normalize( R ), 0.0 ) ).xyz ); float len = 0.35 + dist * 0.02, t = len * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), last = 0.0, hit = 0.0; vec2 huv = vec2( 0.0 );
    if ( vr.z < 0.15 ) for ( int i = 0; i < 22; i ++ ) { t += len; len *= 1.21; vec3 p = vp + vr * t; if ( p.z > - 0.1 ) break; vec4 c = projectionMatrix * vec4( p, 1.0 ); vec2 s = c.xy / c.w * 0.5 + 0.5; if ( s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 ) break; float z = farOf( s ), dz = - p.z - z;
      if ( dz > 0.0 && dz < len * 1.6 + 0.6 ) { float a = last, b = t; for ( int k = 0; k < 5; k ++ ) { float m = ( a + b ) * 0.5; vec3 pm = vp + vr * m; vec4 cm = projectionMatrix * vec4( pm, 1.0 ); vec2 sm = cm.xy / cm.w * 0.5 + 0.5; if ( - pm.z > farOf( sm ) ) { b = m; huv = sm; } else a = m; } if ( huv.x == 0.0 ) huv = s; hit = 1.0; break; } last = t; }
    if ( hit > 0.0 ) { vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.12, 0.1 ), huv ) * smoothstep( vec2( 0.0 ), vec2( 0.12, 0.06 ), 1.0 - huv ); mir = mix( mir, min( texture2D( tScene, huv ).rgb, vec3( 8.0 ) ), e.x * e.y ); }
  }
  #endif
  col = mix( col, mir, F );
  /* the sun breaks into sparks */
  vec3 H = normalize( gSunDir + V ); vec3 Ns = normalize( vec3( N.x * 1.4, N.y, N.z * 1.4 ) ); float sharp = mix( 900.0, 140.0, clamp( dist / 160.0, 0.0, 1.0 ) ), glit = pow( max( dot( Ns, H ), 0.0 ), sharp ); col += gSunColor * cloud * glit * uClear.y * step( 0.0, gSunDir.y ) * 2.2;
  /* foam at the shore, around things and on the crests */
  float foam = 0.0;
  if ( uSea.w > 0.0 ) {
    #ifdef STREAM
      float bank = pow( abs( vUvS.x * 2.0 - 1.0 ), 4.0 ); foam = smoothstep( 0.72, 1.0, lace + bank * 0.35 ) * 0.5;
      float s1 = texture2D( tRip, vec2( vUvS.x * 0.9 + 0.1, vUvS.y * 0.045 - uTurn * 0.42 ) ).a, s2 = texture2D( tRip, vec2( vUvS.x * 1.7 + 0.4, vUvS.y * 0.09 - uTurn * 0.7 ) ).b; foam = mix( foam, 0.34 + 0.75 * smoothstep( 0.3, 0.75, s1 + s2 * 0.35 ) + 0.7 * smoothstep( 0.45, 0.8, abs( vUvS.x * 2.0 - 1.0 ) ), smoothstep( 0.25, 0.8, vRun.z ) ); foam = max( foam, smoothstep( 0.35, 0.0, deepY ) * smoothstep( 0.3, 0.7, lace ) );
    #else
      float reach = 0.32 + uSea.y * 0.8, wash = sin( uTurn * 0.85 + vAux.x * 0.06 + vAux.y * 0.05 + r.x * 1.5 ) * 0.5 + 0.5, d = deepY + ( r.x - r.y ) * 0.12;
      float line = 1.0 - smoothstep( 0.0, reach * ( 0.45 + 0.55 * wash ), d ); foam = line * smoothstep( 0.95 - line, 1.15 - line * 0.6, lace + line * 0.55 );
      float band = fract( d / ( reach * 2.6 ) + uTurn * 0.11 ); foam += smoothstep( 0.55, 0.95, band ) * smoothstep( 1.0, 0.96, band ) * smoothstep( reach * 5.0, reach, d ) * smoothstep( 0.42, 0.9, lace + 0.1 ) * 0.75;
      float crest = smoothstep( 0.35, 0.95, vAux.w ) * vAux.z * smoothstep( 0.08, 0.5, uSea.y ); foam += crest * smoothstep( 0.62, 1.05, lace + crest * 0.45 ) * 0.9;
    #endif
    foam = clamp( ( foam + wakeFoam * smoothstep( 0.62 - wakeFoam * 0.4, 1.0 - wakeFoam * 0.25, lace + wakeFoam * 0.25 ) ) * uSea.w, 0.0, 1.0 ) * ( 1.0 - smoothstep( 120.0, 300.0, dist ) );
  }
  col = mix( col, ( ambient * 0.9 + sun * 0.33 * cloud ) * mix( vec3( 0.97, 1.0, 1.0 ), uShallow * 1.4 + 0.3, step( 0.001, uClear.z ) * 0.8 ), foam * 0.92 ); alpha = max( alpha, foam * smoothstep( 0.0, 0.05, thick ) );
  #ifdef STREAM
    alpha *= mix( 1.0, smoothstep( 1.0, 0.72, abs( vUvS.x * 2.0 - 1.0 ) + ( lace - 0.4 ) * 0.5 ), smoothstep( 0.3, 0.8, vRun.z ) );
  #endif
  if ( uClear.z > 0.0 ) { float bub = smoothstep( 0.55, 0.9, texture2D( tRip, q * 0.07 + uScroll.xy * 0.4 ).a ); col += uGlowCol * uClear.z * ( 0.35 + bub * 0.9 ) * ( 0.85 + 0.15 * sin( uTurn * 1.3 + q.x * 0.4 ) ); }
  vec4 air = gecoAir( vPos, cameraPosition ); gl_FragColor = vec4( mix( col, air.rgb, air.a ), alpha );
}`

