// Water in all its forms: lakes, rivers, seas, swamps, lava and slime. The waves are the same sums in the shader and in
// height(), so things float exactly on what you see, on every machine alike.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, Vector2, Vector3, Vector4, type Texture } from 'three'
import type { Game } from '../game'
import { pickNamed, warn } from '../core/errors'
import { clamp, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import type { Sheet } from '../gpu/pictures'
import { Sight } from '../gpu/draw'
import { Shader } from '../gpu/shader'
import type { Uniforms } from '../gpu/wgsl'
import { Mirror } from '../render/mirror'
import { NearLamp } from './glow'
import { bake } from './bake'
import { overlap, RISE, type Course, type Shore } from './basin'
import type { WaterKind } from './biomes'
import { smoothLine } from './land'
import type { Ripples } from './ripples'
import type { Terrain } from './terrain'

export interface WaterArea {
  /** The middle. */ at: Place
  /** Radius of a round pool. */ r?: number
  /** Width and depth of a square one. */ size?: [number, number]
}
export interface WaterOptions {
  /** Height of the surface in metres. Default: a pool or stream in a landscape lies just below the ground around it; otherwise 0. */
  level?: number
  /** Which liquid it is. 'ocean' brings waves; 'lava' and 'toxic' glow. Default 'lake'. */
  kind?: WaterKind
  /** Where it is: { at, r } or { at, size: [w, d] }. Everywhere if left out. In a landscape it digs its own bed and gets a shore. */
  area?: WaterArea
  /** Makes a stream along these points instead. [x, z] lies in the ground and runs downhill, [x, y, z] is exact; steep parts fall. */
  path?: Place[]
  /** Width of the stream. Default 5. */
  width?: number
  /** Metres of water in the middle of the bed that a pool or stream digs. Default: what suits its size, up to 2.2. */
  depth?: number
  /** Set false to leave the land as it is, for a basin you built yourself. */
  dig?: boolean
  /** Set false for a bare shore: no reeds, stones or lilies. */
  plants?: boolean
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
  lake: { color: '#6fae9c', deep: '#12414f', clear: 2.4, waves: 0.035, ripple: 0.5, foam: 0.7, gloss: 1 },
  river: { color: '#84b09a', deep: '#1c4a4e', clear: 1.6, waves: 0.03, ripple: 0.8, foam: 0.8, gloss: 1 },
  ocean: { color: '#3fd0c4', deep: '#0a4f86', clear: 4.6, waves: 0.5, ripple: 0.8, foam: 1, gloss: 1 },
  swamp: { color: '#5a6632', deep: '#10160c', clear: 0.5, waves: 0.012, ripple: 0.24, foam: 0.2, gloss: 1 },
  toxic: { color: '#a8d42a', deep: '#4c7a0c', clear: 0.45, waves: 0.03, ripple: 0.4, foam: 0.7, gloss: 0.9, glow: '#8fd010', hot: 0.5 },
  slime: { color: '#45e6b0', deep: '#0d7a70', clear: 0.8, waves: 0.05, ripple: 0.35, foam: 0.6, gloss: 1, glow: '#1fe0b0', hot: 0.42 },
  lava: { color: '#ff7a1a', deep: '#2a0f0a', clear: 0.01, waves: 0.05, ripple: 0.2, foam: 0, gloss: 0, glow: '#ff5a10', hot: 4.4 },
  ice: { color: '#a6d2e6', deep: '#1f5f86', clear: 0.5, waves: 0, ripple: 0, foam: 0, gloss: 1.1 },
}
const WAVES = 5, SPREAD = [0, 0.62, -0.55, 1.15, -1.3], LENGTH = [1, 0.61, 0.37, 0.215, 0.13], SHARE = [0.4, 0.27, 0.17, 0.1, 0.06]
/** A cheap wave, the same here and in the shader. t counts whole turns. */
const sin1 = (t: number) => { t -= Math.floor(t); const a = t < 0.5 ? 1 - t * 4 : t * 4 - 3; return -a * (1.5 - 0.5 * a * a) } // -cos: starts in a trough
let ripples: Sheet | undefined
/** Slopes of small ripples in red and green, the lace of foam in blue, their height in alpha. */
const rippleMap = (g: Game) => ripples ??= bake(g, { name: 'ripples', w: 512, repeat: true, mips: true, aniso: 8, code: /* wgsl */`#include tiles
fn high(u: vec2f) -> f32 { return gnoise(u * 5.0, 5.0) * 0.5 + (1.0 - abs(gnoise(u * 9.0 + 3.0, 9.0))) * 0.34 + (1.0 - abs(gnoise(u * 19.0 + 7.0, 19.0))) * 0.17 + gnoise(u * 41.0, 41.0) * 0.07; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let e = 1.0 / 512.0; let h = high(uv); let d = vec2f(high(uv + vec2f(e, 0)) - h, high(uv + vec2f(0, e)) - h) / e * 0.055;
  let w = uv + vec2f(gfbm(uv * 6.0, 6.0, 3), gfbm(uv * 6.0 + 4.0, 6.0, 3)) * 0.06; let a = cells(w * 7.0, 7.0, 0.95); let b = cells(w * 17.0 + 3.0, 17.0, 0.95);
  return clamp(vec4f(d * 0.5 + 0.5, max(1.0 - smoothstep(0.0, 0.2, a.y - a.x), (1.0 - smoothstep(0.0, 0.16, b.y - b.x)) * 0.75), h), vec4f(0), vec4f(1));
}` })

/** @internal The line of a stream: points close together, each with its height. A drop of more than two metres is a fall and gets more. */
export function courseOf(at: { x: number; y: number; z: number }[]): Course {
  const flat = smoothLine(at, at.some((p, i) => i && at[i - 1].y - p.y > 2) ? 0.16 : 0.8), line: Course = []; let q = 0, run = 0, total = 0
  const len = at.map((p, i) => i ? (total += Math.hypot(p.x - at[i - 1].x, p.z - at[i - 1].z)) : 0)
  for (let i = 0; i < flat.length; i++) { if (i) run += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].z - flat[i - 1].z); while (q < len.length - 2 && len[q + 1] < run) q++; const f = clamp((run - len[q]) / Math.max(1e-6, len[q + 1] - len[q])); line.push({ x: flat[i].x, z: flat[i].z, y: at[q].y + (at[q + 1].y - at[q].y) * f }) }
  return line
}
/** One body of water. */
export class Water {
  level: number; readonly kind: WaterKind; readonly look: Look
  readonly mesh: Mesh<BufferGeometry, Shader>; readonly material: Shader
  /** Metres per second the current carries things: x, z. */ readonly current = new Vector3()
  alive = true
  private waves: { x: number; z: number; a: number; w: number }[] = []; private box?: [number, number, number, number]; private round = false; line?: Course; private wide = 0; private flow = 0
  /** Where it meets the land, when it dug its own bed. */ readonly shore?: Shore
  /** The level it was made for. */ private readonly born: number; /** @internal The level its banks know of. */ wet: number
  /** @internal Everything below it is under water, and what stands in it gets wet. */ get wets() { return !this.box && this.kind !== 'lava' && this.kind !== 'ice' }
  constructor(readonly g: Game, o: WaterOptions, readonly terrain?: Terrain, bed: { shore?: Shore; line?: Course } = {}) {
    const kind = this.kind = o.kind ?? (o.path ? 'river' : 'lake'), L = this.look = { ...pickNamed(LOOKS, kind, 'water kind', 'g.water') }, q = g.render.quality
    this.level = this.born = this.wet = o.level ?? 0; if (o.waves !== undefined) L.waves = o.waves; else if (o.area) L.waves *= clamp((o.area.r ?? Math.min(...o.area.size ?? [16])) / 24, 0.3, 1); if (o.clear) L.clear = o.clear; else if (bed.shore) L.clear = Math.min(L.clear, 0.5 + (o.depth ?? bed.shore.r * 0.28) * 0.55) /* a small pool still gets dark in the middle */; this.shore = bed.shore; this.flow = o.flow ?? (o.path || kind === 'river' ? 1.1 : 0)
    if (o.area) { const p = toVec(o.area.at), far = bed.shore?.far, w = far ? far * 2 : o.area.size?.[0] ?? (o.area.r ?? 8) * 2, d = far ? w : o.area.size?.[1] ?? w; this.round = !o.area.size && !far; this.box = [p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2] }
    const wind = GLOBALS.gWind.value, wa = Math.atan2(wind.y, wind.x), base = 3.5 + L.waves * 26
    for (let i = 0; i < WAVES; i++) { const a = wa + SPREAD[i], l = base * LENGTH[i]; this.waves.push({ x: round(Math.cos(a) / l), z: round(Math.sin(a) / l), a: round(L.waves * SHARE[i]), w: round(Math.sqrt(9.8 / (6.2832 * l)) * 0.8) }) }
    this.light.set(kind === 'lava' ? '#ffa552' : L.glow ?? '#000'); const col = (t: Tint) => { const c = toColor(t); return new Vector3(c.r, c.g, c.b) }, hot = kind === 'lava', { pipeline } = g.render, u: Uniforms = {
      ...(terrain?.uniforms ?? {}), tRip: { value: rippleMap(g) }, uWave: { value: this.waves.map((w) => new Vector4(w.x, w.z, w.a, 0)) }, /** Height of its surface, of its waves, strength of ripples and of foam. */ uSea: { value: new Vector4(this.level, L.waves, L.ripple, L.foam) }, uShallow: { value: col(o.color ?? L.color) }, uDeep: { value: o.deep === undefined && o.color !== undefined ? col(o.color).multiplyScalar(0.16) : col(o.deep ?? L.deep) }, /** Metres one sees into it, how it shines, how it glows. */ uClear: { value: new Vector4(L.clear, L.gloss, L.hot ?? 0, 0) }, uGlowCol: { value: col(L.glow ?? '#000') },
      uScroll: { value: new Vector4() }, uTurn: { value: 0 }, uBox: { value: new Vector4(...(this.box ?? [0, 0, 0, 0])) }, uFlow: { value: new Vector2() }, tFlow: { value: null }, tWake: { value: null }, uWake: { value: new Vector4() },
    }
    const m = this.material = new Shader({ name: `water ${kind}`, code: WATER, uniforms: u, transparent: !hot, premultipliedAlpha: true, depthWrite: hot, side: DoubleSide, flags: { BED: !!terrain, SURF: L.waves > SURF, SHORE: !!bed.shore, STREAM: !!o.path, ROUND: this.round, SEA: !o.path && !this.box, LAVA: hot, GLOWS: !!L.glow, ICE: kind === 'ice' } }); m.userData.skin = true
    this.mesh = new Mesh(o.path ? this.stream(o, bed.line) : bed.shore ? this.disc(bed.shore) : this.box ? this.pool() : sea(q.name === 'low' ? 48 : 96, q.name === 'low' ? 26 : 52), m); this.mesh.name = m.name; this.mesh.frustumCulled = !!(this.box || o.path); this.mesh.renderOrder = -10; this.mesh.userData.noCollide = this.mesh.userData.noRoof = true
    if (hot) g.scene.add(this.mesh); else pipeline.late.add(this.mesh); this.suit()
    // What the eye sees below the surface: everything further off drowns in the water's colour.
    const veil = this.veil = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new Shader({ name: 'under water', code: UNDER, uniforms: u, transparent: true, depthTest: false, depthWrite: false }))
    veil.frustumCulled = false; veil.renderOrder = 40; veil.matrixAutoUpdate = false; veil.geometry.setDrawRange(0, 0) /* its shader is ready all the same when somebody dives */; veil.userData.noCollide = veil.userData.noRoof = true; pipeline.late.add(veil)
  }
  private veil: Mesh<BufferGeometry, Shader>; private readonly sea = new Vector4(); private fine = ''; private copies = 0; /** @internal What the water shows of the shore on devices that cannot follow a ray for every pixel of it. */ mirror?: Mirror
  /** What the device can afford: weak ones see the ground through it as it is, the others see it bent and the shore in its mirror: the best as in all that is wet or polished, ray by ray. */
  private suit() {
    const { render } = this.g, { pipeline } = render, { name } = render.quality, all = pipeline.mirrors, key = name + all; if (key === this.fine) return; this.fine = key; const copies = +(name !== 'low' && this.kind !== 'lava')
    pipeline.needsCopy += copies - this.copies; this.copies = copies; const { flags, uniforms } = this.material, wide = !this.line && Math.min(...this.box ? [this.box[2] - this.box[0], this.box[3] - this.box[1]] : [99]) > 5
    if (copies && wide && !all && render.gpu.card.kind === 'webgpu') this.mirror ??= new Mirror(pipeline, () => this.box && !SIGHT.from(pipeline.eyes.viewProj.value).sees((this.box[0] + this.box[2]) / 2, this.level, (this.box[1] + this.box[3]) / 2, Math.hypot(this.box[2] - this.box[0], this.box[3] - this.box[1]) / 2) ? undefined : this.level); else { this.mirror?.dispose(); this.mirror = undefined } uniforms.tMirror = this.mirror?.map ?? { value: null }
    flags.COPY = copies; flags.MIRROR = this.mirror ? 2 : !copies ? 0 : all ? 3 : name === 'high' || name === 'ultra' ? 1 : 0; this.material.needsUpdate = true
  }
  private pool() { const [x0, z0, x1, z1] = this.box!, w = x1 - x0, d = z1 - z0, n = clamp(Math.round(w / 0.8), 2, 80), k = clamp(Math.round(d / 0.8), 2, 80), geo = new PlaneGeometry(w, d, n, k); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, this.level, (z0 + z1) / 2); return geo }
  /** Rings that follow the shore and end a little beyond it, inside the bank. */
  private disc(s: Shore) {
    const past = overlap(this.terrain!.step), n = clamp(Math.round(s.far * 7), 24, 168), R = clamp(Math.round(s.far / 0.9), 3, 48), p = new Float32Array((R * n + 1) * 3), e0 = new Float32Array(R * n + 1), idx: number[] = []; p.set([s.x, this.level, s.z]); e0[0] = s.near
    for (let a = 0; a < n; a++) { const t = a / n * Math.PI * 2, d = s.reach(t) + past, c = Math.cos(t), e = Math.sin(t), b = (a + 1) % n; idx.push(0, 1 + b, 1 + a); for (let k = 0; k < R; k++) { const f = (k + 1) / R; p.set([s.x + c * d * f, this.level, s.z + e * d * f], (1 + k * n + a) * 3); e0[1 + k * n + a] = d * (1 - f) - past; if (k) { const i = 1 + (k - 1) * n; idx.push(i + a, i + b, i + n + b, i + a, i + n + b, i + n + a) } } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aIn', new BufferAttribute(e0, 1)); g.setIndex(idx); return g
  }
  private stream(o: WaterOptions, given?: Course) {
    const line = this.line = given ?? courseOf(o.path!.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z) + 0.25))), wide = this.wide = o.width ?? 5, w = given ? wide * 1.26 + 2 * overlap(this.terrain!.step) - 0.8 : wide /* the banks hide its edges */, u = this.material.uniforms, pace = Math.max(0.1, Math.abs(this.flow)); let run = 0, under = 0
    const X = line.map((v) => v.x), Z = line.map((v) => v.z); this.box = [Math.min(...X) - w / 2, Math.min(...Z) - w / 2, Math.max(...X) + w / 2, Math.max(...Z) + w / 2]; u.uBox.value.set(w, wide / 2, 0, 0); u.uFlow.value.set(this.flow, pace)
    const n = line.length, K = 6, p = new Float32Array(n * (K + 1) * 3), uv = new Float32Array(n * (K + 1) * 2), fl = new Float32Array(n * (K + 1) * 4), idx: number[] = []
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, drop = Math.min(1, Math.max(0, a.y - b.y) / l * 1.4); if (i) { const d = Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z); run += d; under += d / (pace + 3 * drop) /* it falls faster than it runs */ }
      for (let j = 0; j <= K; j++) { const v = i * (K + 1) + j, s = (j / K - 0.5) * w; p[v * 3] = line[i].x - dz / l * s; p[v * 3 + 1] = line[i].y; p[v * 3 + 2] = line[i].z + dx / l * s; uv[v * 2] = j / K; uv[v * 2 + 1] = run; fl.set([dx / l, dz / l, drop, under], v * 4); if (i < n - 1 && j < K) idx.push(v, v + K + 1, v + 1, v + 1, v + K + 1, v + K + 2) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2)); geo.setAttribute('aFlow', new BufferAttribute(fl, 4)); geo.setIndex(idx); return geo
  }
  /** Makes the water run along a line of points, as in a river bed. */
  course(line: { x: number; z: number }[], width: number) {
    const t = this.terrain; if (!t) return; const N = t.N, d = new Uint8Array(N * N * 4).fill(128), at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)); let q = 0
    t.along(line, width * 1.4, (k, dist, s) => { while (q > 0 && at[q] > s) q--; while (q < line.length - 2 && at[q + 1] < s) q++; const a = line[q], b = line[q + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, v = 1 - smooth(width * 0.2, width * 0.8, dist); d[k * 4] = 128 + (b.x - a.x) / l * v * 127; d[k * 4 + 1] = 128 + (b.z - a.z) / l * v * 127 })
    this.run = { d, N }; const m = new DataTexture(d, N, N, RGBAFormat); m.magFilter = m.minFilter = LinearFilter; m.needsUpdate = true; const u = this.material.uniforms; u.tFlow.value = m; u.uFlow.value.set(this.flow, 0); this.material.flags.RUNS = 1; this.material.needsUpdate = true
  }
  private run?: { d: Uint8Array; N: number }
  /** [minX, minZ, maxX, maxZ] around all of it. A sea without an area has no end. */
  get bounds(): [number, number, number, number] { return this.box ?? [-1e6, -1e6, 1e6, 1e6] }
  /** Its colour where it is shallow. */
  get tint(): string { const c = this.material.uniforms.uShallow.value; return `rgb(${[c.x, c.y, c.z].map((v: number) => Math.round(Math.sqrt(v) * 255)).join()})` }
  /** Is there water of this body over a place? */
  covers(x: number, z: number) { const b = this.box; if (!b) return true; if (this.shore) return this.shore.edge(x, z) < 0.3 + this.wider; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false; if (this.line) return this.nearest(x, z).d <= this.wide / 2; if (!this.round) return true; const r = (b[2] - b[0]) / 2, dx = x - b[0] - r, dz = z - b[1] - r; return dx * dx + dz * dz <= r * r }
  /** How far it stands above the level it was made for, and how many metres that carries it up its banks. */
  private get up() { return this.level - this.born }
  private get wider() { return Math.max(0, this.up) / RISE }
  private nearest(x: number, z: number) { let d = 1e9, y = 0, dx = 0, dz = 0; const l = this.line!; for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], ex = b.x - a.x, ez = b.z - a.z, q = ex * ex + ez * ez, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (q || 1)), px = a.x + ex * t - x, pz = a.z + ez * t - z, e = Math.sqrt(px * px + pz * pz); if (e < d) { d = e; y = a.y + (b.y - a.y) * t; const s = Math.sqrt(q) || 1; dx = ex / s; dz = ez / s } } return { d, y: y + this.up, dx, dz } }
  /** Height of the surface at x, z, waves included; -Infinity where this body does not reach. t is in seconds of game time. */
  height(x: number, z: number, t = this.g.time): number {
    if (!this.covers(x, z)) return -Infinity
    if (this.line) return this.nearest(x, z).y
    if (this.look.waves <= 0) return this.level
    // Waves also move sideways, so look for the point that ends up here.
    let qx = x, qz = z, y = 0; const calm = this.calm(x, z)
    for (let k = 0; k < 3; k++) { let dx = 0, dz = 0; y = 0; for (const w of this.waves) { const p = w.x * qx + w.z * qz - w.w * t, s = sin1(p), c = sin1(p + 0.25), l = Math.sqrt(w.x * w.x + w.z * w.z); y += w.a * s; dx += w.x / l * w.a * c; dz += w.z / l * w.a * c } qx = x - dx * calm * 0.9; qz = z - dz * calm * 0.9 }
    return this.level + y * calm + this.lap(x, z, t)
  }
  /** Surf runs up the beach and back. */
  private lap(x: number, z: number, t: number) { const w = this.look.waves; if (w <= SURF || !this.terrain) return 0; return w * 0.2 * (sin1(t * 0.11 + x * 0.013 + z * 0.009) * 0.7 + sin1(t * 0.17 + x * 0.021 - z * 0.017) * 0.3) * (1 - smooth(0.1, 1.1, this.level - this.terrain.height(x, z))) }
  /** Waves die down in the shallows. */
  private calm(x: number, z: number) { if (!this.terrain) return 1; const d = this.level - this.terrain.height(x, z); return smooth(0, 0.6 + this.look.waves * 3.4, d) }
  /** @internal which way the water moves at a place */
  flowAt(x: number, z: number, out: Vector3) { if (this.line) { const n = this.nearest(x, z); return out.set(n.dx * this.flow, 0, n.dz * this.flow) } if (this.run && this.terrain) { const t = this.terrain, k = (Math.round(clamp(t.at(z), 0, t.T)) * t.N + Math.round(clamp(t.at(x), 0, t.T))) * 4; return out.set((this.run.d[k] - 128) / 127 * this.flow, 0, (this.run.d[k + 1] - 128) / 127 * this.flow) } return out.copy(this.current) }
  /** @internal */ frame(alpha: number, rings?: Ripples) {
    const g = this.g, u = this.material.uniforms, t = g.time - (1 - alpha) / 60, f = (v: number) => v - Math.floor(v), { canvas } = g.render; this.suit(); this.mirror?.fit(canvas.width, canvas.height)
    this.waves.forEach((w, i) => { u.uWave.value[i].w = f(w.w * t) }); u.uSea.value.x = this.level; u.uTurn.value = t % 1000
    u.uScroll.value.set(f(t * 0.031), f(t * 0.023), f(t * 0.047), f(t * 0.036)); if (!this.run && !this.line) u.uFlow.value.set(this.current.x, this.current.z)
    if (rings) { u.tWake.value = rings.texture; if (rings.texture) u.uWake.value.copy(rings.box); else u.uWake.value.w = 0 }
    if (this.box) { const { shore: s, mesh: { position: p, scale } } = this, k = s ? 1 + this.wider / s.r : 1; scale.set(k, 1, k); p.set(s ? s.x * (1 - k) : 0, this.up, s ? s.z * (1 - k) : 0) } // a pool that rises covers more of its banks
    const { air } = g.render.pipeline, c = u.uShallow.value, below = g.render.rigs.some((r) => { const p = r.three.position; return p.y < this.level + this.look.waves + 0.3 && p.y < this.height(p.x, p.z) + 0.02 })
    this.shine(); this.veil.geometry.setDrawRange(0, below ? 3 : 0); if (below && this.kind !== 'lava') air.sea = this.sea.set(c.x, c.y, c.z, this.level); else if (air.sea === this.sea) air.sea = undefined
  }
  private lamp?: NearLamp
  /** Lava, slime and poison light whoever stands beside them. */
  private shine() {
    const L = this.look; if (!L.glow || !L.hot) return
    this.lamp ??= new NearLamp(this.g, 12, (who, out) => {
      if (Math.abs(who.y - this.level) > 14 && !this.line) return 99; let near = 99
      for (const r of [0, 1.2, 2.6, 4.4, 7, 10]) { if (near < 99) break; for (let a = 0; a < 14; a++) { const d = r + 0.6, x = who.x + Math.cos(a * 0.4488 + r) * d, z = who.z + Math.sin(a * 0.4488 + r) * d; if (r < near && this.covers(x, z) && (this.line || !this.terrain || this.level - this.terrain.height(x, z) > 0.05)) { near = r; out.set(x, (this.line ? this.nearest(x, z).y : this.level) + 0.7, z) } } } return near
    }); this.lamp.frame(this.light, this.kind === 'lava' ? 1.7 : 0.7)
  }
  /** Colour of the light it gives. */ readonly light = new Color()
  remove() { if (!this.alive) return; this.alive = false; if (this.g.render.pipeline.air.sea === this.sea) this.g.render.pipeline.air.sea = undefined; this.lamp?.remove(); this.material.uniforms.tFlow.value?.dispose(); this.veil.removeFromParent(); this.veil.geometry.dispose(); this.veil.material.dispose(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.mirror?.dispose(); const { pipeline } = this.g.render; pipeline.needsCopy = Math.max(0, pipeline.needsCopy - this.copies) }
}
const round = (v: number) => Math.round(v * 4096) / 4096, SIGHT = new Sight()
/** Waves above this height break on the shore; lower water lies calm. */
const SURF = 0.12
/** @internal Tells the author when a pool is no pool: hardly any water over the ground, or a surface that hangs in the air beside it. */
export function inspect(w: Water, o: WaterOptions) {
  const g = w.g, a = o.area; if (!w.alive || !a || w.kind === 'ice') return
  const [x0, z0, x1, z1] = w.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, land = !!w.terrain, at = `[${Math.round(cx)}, ${Math.round(cz)}]`, out = (t: number) => w.shore ? w.shore.reach(t) : a.size ? Math.min(a.size[0] / 2 / Math.max(1e-6, Math.abs(Math.cos(t))), a.size[1] / 2 / Math.max(1e-6, Math.abs(Math.sin(t)))) : (x1 - x0) / 2
  let deep = w.level - g.groundAt(cx, cz), open = 0, drop = 0; for (let i = 0; i < 24; i++) {
    const t = i / 24 * 6.283185, c = Math.cos(t), s = Math.sin(t), r = out(t); deep = Math.max(deep, w.level - g.groundAt(cx + c * r * 0.5, cz + s * r * 0.5)); const y = w.level - g.groundAt(cx + c * (r + 0.4), cz + s * (r + 0.4))
    if (y > 0.25 && !g.physics.ray([cx + c * Math.max(0, r - 0.8), w.level - 0.06, cz + s * Math.max(0, r - 0.8)], [c, 0, s], { max: 1.5 })) { open++; drop = Math.max(drop, y) }
  }
  if (deep < 0.4 && o.depth === undefined && x1 - x0 > 3) warn(`g.water(): the pool at ${at} is only ${Math.max(0, deep).toFixed(2)} m deep: the ground comes up to its surface.`, land ? 'Leave out level and dig: a pool in a landscape finds its height and digs its own bed. For a puddle say depth: 0.2.' : `Raise its level to ${(w.level - deep + 0.6).toFixed(1)} or lower the floor under it.`)
  if (open > 5) warn(`g.water(): the pool at ${at} hangs over its rim: beside it the ground lies up to ${drop.toFixed(1)} m lower.`, land ? 'Leave out level and dig, and it lies in the ground; or build a wall round it.' : `Build a wall round it (g.box), or set level: ${(w.level - drop + 0.05).toFixed(1)}.`)
}
/** Rings of points that grow with distance; the shader keeps them around the camera. */
function sea(around: number, rings: number) {
  const p = new Float32Array(((rings + 1) * around + 1) * 3), idx: number[] = []; let k = 3
  for (let r = 0; r <= rings; r++) { const d = 0.7 * 1.0 * (1160 / 0.7) ** (r / rings); for (let a = 0; a < around; a++) { const v = (a + (r & 1) * 0.5) / around * Math.PI * 2; p[k++] = Math.cos(v) * d; p[k++] = 0; p[k++] = Math.sin(v) * d } }
  for (let a = 0; a < around; a++) idx.push(0, 1 + (a + 1) % around, 1 + a)
  for (let r = 0; r < rings; r++) for (let a = 0; a < around; a++) { const A = 1 + r * around + a, B = 1 + r * around + (a + 1) % around, C = A + around, D = B + around; if (r & 1) idx.push(A, B, D, A, D, C); else idx.push(A, B, C, B, D, C) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(idx); return g
}

/** Under the water: everything further off drowns in its colour, and light falls in slanting shafts. */
const UNDER = /* wgsl */`#include behind, air
struct In { position: vec3f }
struct Vary { ray: vec3f }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; let p = in.position.xy; v.ray = (g.toWorld * vec4f((p.x + g.proj[2][0]) / g.proj[0][0], (p.y + g.proj[2][1]) / g.proj[1][1], -1, 0)).xyz;
  v.clip = select(vec4f(2, 2, 2, 1), vec4f(p, 0, 1), g.eye.y < m.uSea.x + m.uSea.y + 0.3); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let l = length(v.ray); let dir = v.ray / l; let deep = max(0.0, m.uSea.x - g.eye.y); var far = min(behindDepth(screenUv(v.clip)) * l, 1e4); if (dir.y > 0.0) { far = min(far, deep / dir.y); }
  let light = textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb + g.sunColor * max(g.sunDir.y, 0.0) * 0.35; let up = smoothstep(-0.5, 0.9, dir.y);
  let s = normalize(g.sunDir + vec3f(0, 0.4, 0)); let q = g.eye.xz + dir.xz * 5.0 - s.xz / s.y * (g.eye.y + dir.y * 5.0); let shaft = textureSample(tRip, tRipS, q * 0.035 + m.uTurn * 0.006).a * textureSample(tRip, tRipS, q * 0.061 - m.uTurn * 0.008).a * select(1.0, 0.0, g.air.w > 0.0); // where the air shows light, so does water, with the shadows of what swims in it (render/air.ts)
  let c = mix(m.uDeep, m.uShallow, 0.18 + 0.5 * up) * light * exp(-deep * 0.05) + g.sunColor * m.uShallow * smoothstep(0.28, 0.6, shaft) * 0.16 * up * exp(-deep * 0.12) + airLit(g.eye + dir * far).rgb;
  return vec4f(c, min(1.12 - exp(-far / (m.uClear.x * 2.6 + 0.6)), 1.0));
}`
/** Where its picture lies: at the eye for a sea, else where the mesh is. Its waves are the sums of Water.height(). */
const WATER = /* wgsl */`#include object, shade, behind
#if BED
#include grid
#endif
struct In {
  position: vec3f,
#if !SEA
  slot: u32,
#endif
#if SHORE
  aIn: f32,
#endif
#if STREAM
  uv: vec2f,
  aFlow: vec4f,
#endif
}
struct Vary {
  at: vec3f,
  born: vec2f, // where the point is when there are no waves
  wave: vec2f, // how freely waves run here, 0..1, and how far up on one it is
#if SHORE
  rim: f32,    // metres to the shore
#endif
#if STREAM
  uv: vec2f,
  run: vec4f,  // which way it runs, how steeply it falls, and the seconds the water has been under way
#endif
}
#if ROUND
fn outside(at: vec2f) -> bool { return distance(at, (m.uBox.xy + m.uBox.zw) * 0.5) > (m.uBox.z - m.uBox.x) * 0.5; }
#endif
/// Metres of water over the land.
fn bedDepth(at: vec2f) -> f32 {
#if BED
  return m.uSea.x - groundY(at);
#else
  return 30.0;
#endif
}
@vertex fn corner(in: In) -> Vary {
  var v: Vary;
#if SEA
  var p = vec3f(in.position.x + floor(g.eye.x), m.uSea.x, in.position.z + floor(g.eye.z)); // a sea without an end goes along with the eye
#else
  var p = place(thing(in.slot), in.position);
#endif
#if SHORE
  v.rim = in.aIn;
#endif
  v.born = p.xz;
#if STREAM
  v.uv = in.uv; v.run = in.aFlow; v.wave = vec2f(1, 0);
#else
  let bed = bedDepth(p.xz); let calm = smoothstep(0.0, 0.6 + m.uSea.y * 3.4, bed); var d = vec3f(0);
  for (var i = 0; i < ${WAVES}; i++) { let w = m.uWave[i]; let a = dot(w.xy, p.xz) - w.w; let s = swing(a) * w.z; d += vec3f(normalize(w.xy) * s, swing(a - 0.25) * w.z).xzy; }
  v.wave = vec2f(calm, d.y / max(m.uSea.y, 0.001));
#if SURF && BED
  p.y += m.uSea.y * 0.2 * (swing(m.uTurn * 0.11 + p.x * 0.013 + p.z * 0.009 - 0.25) * 0.7 + swing(m.uTurn * 0.17 + p.x * 0.021 - p.z * 0.017 - 0.25) * 0.3) * (1.0 - smoothstep(0.1, 1.1, bed)); // surf runs up the beach and back
#endif
  p += d * vec3f(0.9, 1, 0.9) * (calm * (1.0 - smoothstep(90.0, 220.0, distance(p.xz, g.eye.xz))));
  if (m.uWake.w > 0.0) { let q = (p.xz - m.uWake.xy) * m.uWake.z + 0.5; if (all(q == saturate(q))) { p.y += textureSampleLevel(tWake, tWakeS, q, 0).r * 0.6; } }
#endif
  v.at = p; v.clip = g.viewProj * vec4f(p, 1); return v;
}

#if SHADOW // only its depth is asked for, by what comes after all that is seen through
#if ROUND
@fragment fn paint(v: Vary) { if (outside(v.born)) { discard; } }
#endif
#else
#if !STREAM
/// Which way the thing faces that is seen z metres ahead at a place of the screen. One over the distance is even across a plane, so its slope says it; of two neighbours the one that is more alike belongs to the same thing.
fn faceBehind(uv: vec2f, z: f32) -> vec3f {
  let w = 1.0 / z; let x = vec2f(g.texel.x, 0); let y = vec2f(0, g.texel.y); let a = vec2f(w - 1.0 / behindDepth(uv - x), 1.0 / behindDepth(uv + x) - w); let b = vec2f(w - 1.0 / behindDepth(uv - y), 1.0 / behindDepth(uv + y) - w);
  let lens = vec2f(2, -2) / vec2f(g.proj[0][0], g.proj[1][1]); let e = vec2f(select(a.x, a.y, abs(a.y) < abs(a.x)), select(b.x, b.y, abs(b.y) < abs(b.x))) / (g.texel * lens);
  return normalize((g.toWorld * vec4f(e, dot(e, (uv - 0.5) * lens + g.proj[2].xy / vec2f(g.proj[0][0], g.proj[1][1])) - w, 0)).xyz);
}
#if BED
/// Does a slope go on uphill for so many metres as it is where one sees it? The bevelled edge of a step does not.
fn goesOn(on: vec3f, uphill: vec2f, far: f32, tilt: f32) -> bool {
  let way = uphill * (far / max(length(uphill), 1e-4)); let end = on + vec3f(way.x, far * tilt, way.y); let c = g.viewProj * vec4f(end, 1); let e = vec2f(c.x, -c.y) / c.w * 0.5 + 0.5; let z = dot(end - g.eye, g.look); let there = behindDepth(e);
  return any(e != saturate(e)) || select(end.y + g.look.y * (there - z), g.eye.y + (end.y - g.eye.y) * there / z, g.persp > 0.5) > on.y + far * tilt * 0.6;
}
#endif
#endif
/// Small ripples at a place: their slope, and the lace of foam. small: how much smaller than on a lake.
fn ripple(q: vec2f, small: f32) -> vec3f {
  let a = textureSample(tRip, tRipS, q * 0.11 * small + m.uScroll.xy); let b = textureSample(tRip, tRipS, vec2f(q.y, -q.x) * 0.19 * small - m.uScroll.zw); let c = textureSample(tRip, tRipS, q * 0.031 * small - m.uScroll.yx);
  return vec3f(a.rg + b.rg + (c.rg - 0.5) * 0.9 - 1.0, (a.b + b.b) * 0.6);
}
#if MIRROR == 1
/// Where on the screen something is seen that the eye has at p, 0..1 from the top left.
fn onScreen(p: vec3f) -> vec2f { let c = g.proj * vec4f(p, 1); return vec2f(c.x, -c.y) / c.w * 0.5 + 0.5; }
/// What of the picture shows in the water: walks along the mirrored ray until it is behind something. The colour, and how sure it is.
fn reflected(at: vec3f, way: vec3f, dist: f32, px: vec2f) -> vec4f {
  let p0 = (g.view * vec4f(at, 1)).xyz; let d = (g.view * vec4f(way, 0)).xyz; if (d.z >= 0.15) { return vec4f(0); } var len = 0.35 + dist * 0.02; var t = len * dots(px); var last = 0.0;
  for (var i = 0; i < 22; i++) {
    t += len; len *= 1.21; let p = p0 + d * t; if (p.z > -0.1) { break; } var s = onScreen(p); if (any(s != saturate(s))) { break; } let deep = -p.z - behindDepth(s);
    if (deep > 0.0 && deep < len * 1.6 + 0.6) {
      var a = last; var b = t; for (var k = 0; k < 5; k++) { let c = (a + b) * 0.5; let q = p0 + d * c; let sq = onScreen(q); if (-q.z > behindDepth(sq)) { b = c; s = sq; } else { a = c; } }
      let e = smoothstep(vec2f(0), vec2f(0.12, 0.06), s) * smoothstep(vec2f(0), vec2f(0.12, 0.1), 1.0 - s); return vec4f(min(behindColor(s), vec3f(8)), e.x * e.y);
    } last = t;
  } return vec4f(0);
}
#endif
@fragment fn paint(v: Vary, @builtin(front_facing) front: bool) -> @location(0) vec4f {
#if ROUND
  if (outside(v.born)) { discard; }
#endif
  let q = v.at.xz; let time = m.uTurn; let px = floor(v.clip.xy); let apart = g.eye - v.at; let dist = length(apart); let ahead = dot(-apart, g.look); let V = select(-g.look, apart / dist, g.persp > 0.5); let calmFar = 1.0 / (1.0 + dist * 0.012);

  // ripples
  var lace = 0.0; var current = 0.0;
#if ICE
  let ia = textureSample(tRip, tRipS, q * 0.037); let ib = textureSample(tRip, tRipS, vec2f(q.y, -q.x) * 0.16 + 0.4); let ic = textureSample(tRip, tRipS, q * 0.019 + 0.7); let r = (ia.rg - 0.5) * 0.1 + (ib.rg - 0.5) * 0.07; var fine = r * calmFar;
#else
#if STREAM
  let along = v.run.w * m.uFlow.y - time * m.uFlow.x; var r = ripple(vec2f((v.uv.x - 0.5) * 5.0, along), 1.6); lace = textureSample(tRip, tRipS, vec2f((v.uv.x - 0.5) * 0.8, along * 0.095)).b; r = vec3f(v.run.x * r.y - v.run.y * r.x, v.run.x * r.x + v.run.y * r.y, 0);
#else
#if RUNS
  let run = (textureSampleLevel(tFlow, tFlowS, gridUv(q), 0).rg * 255.0 - 128.0) / 127.0 * m.uFlow.x;
#else
  let run = m.uFlow;
#endif
  current = length(run); var r: vec3f; // where it runs, two copies are carried along, one fading in while the other is taken back
#if !RUNS
  if (current < 0.03) { r = ripple(q, 1.0); } else
#endif
  { let p1 = fract(time * 0.25); let p2 = fract(p1 + 0.5); r = mix(ripple(q - run * p1 * 4.0, 1.3), ripple(q - run * p2 * 4.0 + 7.3, 1.3), abs(p1 * 2.0 - 1.0)); }
  lace = r.z;
#endif
  var fine = r.xy * m.uSea.z * 0.34 * calmFar;
#endif
  var bed = bedDepth(q); var sd = 30.0; var rise = 0.4; // depth over the land, metres to the shore along the surface, and how steeply the land goes down
#if !STREAM
  bed += v.at.y - m.uSea.x;
#if BED
  let slant = textureSampleLevel(tNormal, tNormalS, gridUv(q), 0).xy; let gs = length(slant); rise = clamp(gs / sqrt(max(0.05, 1.0 - gs * gs)), 0.14, 1.2); sd = bed / rise;
#if !SURF
  fine += slant / max(gs, 0.02) * sin(sd * 6.5 + time * 1.702743 + r.x * 2.5) * 0.055 * exp(-sd * 0.5) * smoothstep(0.0, 0.4, sd) * m.uSea.z * calmFar; // small rings run along the shore of still water
#endif
#endif
#endif
  var churned = 0.0; if (m.uWake.w > 0.0) { let k = (q - m.uWake.xy) * m.uWake.z + 0.5; if (all(k == saturate(k))) {
    let e = vec2f(1.0 / 256.0, 0); let slope = vec2f(textureSampleLevel(tWake, tWakeS, k + e, 0).r - textureSampleLevel(tWake, tWakeS, k - e, 0).r, textureSampleLevel(tWake, tWakeS, k + e.yx, 0).r - textureSampleLevel(tWake, tWakeS, k - e.yx, 0).r); fine += slope * 1.6; churned = smoothstep(0.06, 0.8, textureSampleLevel(tWake, tWakeS, k + r.xy * 0.004, 0).b);
  } }
  if (g.rain > 0.01 && dist < 42.0) { for (var i = 0; i < 3; i++) { // rings where drops fall
    let p = q * (1.2 + f32(i) * 0.6) + f32(i) * 17.3; let h = fract(sin(dot(floor(p), vec2f(12.9898, 78.233))) * 43758.5453); let t = time * 1.2 + h; let k = fract(t); let h2 = fract(h * 97.31 + floor(t) * 0.618);
    let d = fract(p) - 0.5 - (vec2f(h2, fract(h2 * 57.7)) - 0.5) * 0.5; let l = length(d); let w = l - k * 0.42; fine += d / max(l, 1e-3) * sin(w * 52.0) * smoothstep(0.09, 0.0, abs(w)) * (1.0 - k) * g.rain * 0.5 * smoothstep(42.0, 10.0, dist);
  } }

  // which way it faces: the waves are worked out for every pixel
#if STREAM
  let up = 1.0; let plain = vec3f(v.run.x * v.run.z * 1.6, 1.0 - 0.92 * v.run.z, v.run.y * v.run.z * 1.6); let face = normalize(plain); let N = normalize(plain + vec3f(-fine.x, fine.y * v.run.z, -fine.y));
#else
  let face = vec3f(0, 1, 0);
  let up = select(-1.0, 1.0, front); var wave = vec2f(0); for (var i = 0; i < ${WAVES}; i++) { let w = m.uWave[i]; wave += w.xy * (w.z * swing(dot(w.xy, v.born) - w.w) * 6.2832); }
  let N = normalize(vec3f(-wave * v.wave.x - fine, 1).xzy) * up;
#endif
  let air = airAt(v.at, g.eye);
#if LAVA
#if STREAM
  let lq = vec2f(v.uv.x * 7.0, along * 0.6); let edge = smoothstep(0.5, 0.95, abs(v.uv.x * 2.0 - 1.0));
#else
  let lq = q; let edge = 1.0 - smoothstep(0.02, 0.42, bedDepth(q));
#endif
  let cr = textureSample(tRip, tRipS, lq * 0.05 + m.uScroll.xy * 0.25 + r.xy * 0.012).b; let cs = textureSample(tRip, tRipS, lq * 0.021 - m.uScroll.zw * 0.12).a; var hot = pow(clamp(cr * 0.9 + cs * 0.75 - 0.32, 0.0, 1.0), 1.7);
  hot = mix(hot, 0.5, smoothstep(50.0, 180.0, dist));
#if STREAM
  hot += v.run.z * 0.2;
#endif
  hot = max(hot, edge * 0.7); let crust = m.uDeep * (1.0 + 0.8 * r.x) * 0.6; let heat = mix(vec3f(0.55, 0.03, 0), mix(m.uGlowCol, vec3f(1, 0.72, 0.2), smoothstep(0.55, 1.0, hot)), smoothstep(0.05, 0.6, hot)) * m.uClear.z * (0.25 + hot * 1.15) * (0.9 + 0.1 * sin(time * 1.7 + q.x * 0.3));
  return vec4f(mix(mix(crust, heat, smoothstep(0.06, 0.32, hot)), air.rgb, air.a), 1);
#else

  // the light on it, and what is under it
#if !SUN
  let lit = 0.0;
#elif COPY
  let lit = mean(sunAt(v.at + vec3f(N.x, 0, N.z) * 0.15, face, face, ahead, px), px, ahead * 2.0 * g.texel.y / g.proj[1][1]) * cloudAt(q); // shadows as soft as they are beside it
#else
  let lit = sunPlain(v.at + vec3f(N.x, 0, N.z) * 0.15, ahead) * cloudAt(q);
#endif
#if ICE
  let sun = g.sunColor * max(g.sunDir.y, 0.0) * lit;
#else // under a shadow comes light that went in beside it
  let sun = g.sunColor * max(g.sunDir.y, 0.0) * (0.45 + 0.55 * lit);
#endif
  let sky = textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb; var light = sky * 0.95 + sun * 0.3; var glimmer = vec3f(0); let sharp = normalize(vec3f(N.x * 1.4, N.y, N.z * 1.4));
#if !GLOWS // what shines by itself is not lit by the lamp that stands for its shine
  let near = lampCount(v.clip, ahead); for (var i = 0u; i < near.y; i++) { var to: vec3f; let c = lampLight(lampAt(near.x + i), v.at, N, &to); if (max3(c) <= 0.0) { continue; } let nl = saturate(dot(sharp, to)); light += c * nl * 0.3; glimmer += c * nl * glint(sharp, V, to, 0.17, vec3f(0.02)); }
#endif
  let suv = screenUv(v.clip); var beyond = behindDepth(suv); let ray = dist / ahead; let straight = max(0.0, (beyond - ahead) * ray); var thick = straight; // metres of water that the eye looks through
#if !STREAM
  let on = v.at - V * straight; // what it sees there
#if BED
  let own = smoothstep(0.03, 0.06, (on.y - groundY(on.xz)) / (1.0 + dist * 0.12)); // is it something that is not of the land? Far off that is drawn a little lower than it is
#else
  let own = 1.0;
#endif
  var slab = vec3f(0, 1, 0); if (own > 0.0) { slab = faceBehind(suv, beyond); } let flat = smoothstep(0.35, 0.7, abs(slab.y)); // is it a floor or a wall?
#endif
#if COPY
  let bent = (g.view * vec4f(N.x, 0, N.z, 0)).xy * vec2f(1, -1) * 0.07 * min(thick, 1.6) / (1.0 + ahead * 0.08); var ruv = clamp(suv + bent, vec2f(0.002), vec2f(0.998)); let there = behindDepth(ruv); if (there < ahead) { ruv = suv; } else { beyond = there; }
  thick = mix(thick, max(0.0, (beyond - ahead) * ray), 0.7);
#endif
  var alpha = smoothstep(0.0, 0.22, thick + dist * 0.002);
  // how deep that lies, and how deep the water is altogether: a bed makes it bright, a post or the side of a ship does not. Both in lengths of sight
#if STREAM
  let deep = thick * V.y / m.uClear.x; let column = deep;
#elif BED
  let deep = max(min(bed, thick * max(V.y, 0.25) + 0.02), 0.0) / m.uClear.x; let column = mix(deep, max(bed, 0.0) / m.uClear.x, own);
#else
  let deep = max(thick * max(V.y, 0.25) + 0.02, 0.0) / m.uClear.x; let column = deep * mix(2.5, 1.0, flat);
#endif
  let see = exp(-thick / m.uClear.x); let tint = mix(vec3f(1), m.uShallow * 1.5 + 0.12, 0.8 * (1.0 - see * see)) * exp(-deep * 0.55) * see;
  let shine = m.uShallow * g.sunColor * lit * pow4(max(0.0, dot(V, -normalize(vec3f(g.sunDir.x, 0.12, g.sunDir.z))))) * clamp(v.wave.y * 0.5 + 0.35, 0.0, 1.0) * m.uSea.y * 0.35; // light shines through the backs of the waves
  let body = mix(m.uDeep, m.uShallow, exp(-column * 1.1) * 0.7) * light * 0.82 + shine;
  var show = 0.0; // how much of what is really behind it still has to come through: nothing where its picture, bent, is part of the colour already
#if COPY
  let under = behindColor(ruv); var col = body * (1.0 - see) + under * tint;
#else
  var col = body * (1.0 - see); show = lum(tint);
#endif
#if ICE // clouded depths, white cracks, and snow blown over it that the ground below lends its light and shade
  let some = smoothstep(0.4, 0.62, ic.a); let crack = smoothstep(0.72, 1.0, ia.b) * mix(0.12, 0.62, some) + smoothstep(0.8, 1.0, ib.b) * 0.14 * some + smoothstep(0.62, 0.9, ia.a * 0.6 + ib.a * 0.5) * 0.22; var drift = smoothstep(0.52, 0.74, ic.a * 0.75 + ib.a * 0.3);
#if SHORE || STREAM // it lies thickest along the banks: metres to them, and how small the water is
#if SHORE
  let rim = v.rim; let small = min(1.0, (m.uBox.z - m.uBox.x) * 0.1);
#else
  let rim = m.uBox.y - abs(v.uv.x - 0.5) * m.uBox.x; let small = min(1.0, m.uBox.y * 0.2);
#endif
  drift = max(drift, smoothstep(1.7, 0.1, rim / small + (ib.a - 0.5) * 3.0));
#endif
  col = mix(mix(m.uDeep, m.uShallow, clamp(0.2 + ia.a * 0.55 + ic.a * 0.3, 0.0, 1.0)), vec3f(0.86, 0.94, 1.0), crack) * light; show = 0.0; alpha = 1.0 - drift * 0.94;
#endif
  if (up < 0.0) { // from below one sees the world above through a round window, and beyond its rim only the depths mirrored
    let window = smoothstep(0.6, 0.74, dot(N, V)); let murk = mix(m.uDeep, m.uShallow, 0.5) * light;
#if COPY
    col = mix(murk, mix(under, m.uShallow * light, 0.25), window); show = 0.0;
#else
    col = mix(murk, m.uShallow * light * 0.25, window); show = 0.75 * window;
#endif
    return vec4f(mix(col, air.rgb, air.a), 1.0 - show * (1.0 - air.a));
  }

  // mirror of the sky and, where the device can, of the shore
  var way = reflect(-V, normalize(mix(vec3f(0, 1, 0), N, 0.85))); way = normalize(vec3f(way.x, abs(way.y) + 0.01, way.z)); var mir = textureSampleLevel(envMap, soft, way, 1.0 + m.uSea.y).rgb;
#if MIRROR == 3 && SHINE
  let shown = mirrored(v.at, V, normalize(mix(face, N, 0.85)), face, 0.06 + 0.1 * smoothstep(0.0, 0.5, m.uSea.y), 1.0, px); mir = mir * (1.0 - shown.a) + shown.rgb;
#elif MIRROR == 1
  let shown = reflected(v.at, way, dist, px); mir = mix(mir, shown.rgb, shown.a);
#elif MIRROR == 2 // a ripple that leans towards the eye shows what stands higher, one that leans aside what stands beside it; and none is so flat that it shows one place alone
  let lean = vec2f(dot(N.xz, g.toWorld[0].xz) * V.y, dot(N.xz, V.xz) / max(length(V.xz), 0.05)) * vec2f(g.proj[0][0], g.proj[1][1]) * 0.85; var shown = vec4f(0);
  for (var i = 0; i < 3; i++) { shown += textureSample(tMirror, tMirrorS, suv + lean * (0.55 + 0.45 * f32(i))); } mir = mix(mir, shown.rgb / max(shown.a, 1e-3), shown.a / 3.0);
#endif
  let F = (0.02 + 0.98 * pow5(1.0 - max(dot(N, V), 0.02))) * m.uClear.y / (1.0 + m.uSea.y * 0.7); col = mix(col, mir, F); show *= 1.0 - F;
  let glit = pow(max(dot(sharp, normalize(g.sunDir + V)), 0.0), mix(900.0, 140.0, clamp(dist / 160.0, 0.0, 1.0))); col += (g.sunColor * lit * glit * step(0.0, g.sunDir.y) * 2.2 + glimmer) * m.uClear.y; // the sun breaks into sparks

  // foam at the shore, around things and on the crests
  if (m.uSea.w > 0.0) {
    var foam = 0.0;
#if STREAM
    let side = abs(v.uv.x * 2.0 - 1.0); let fall = v.run.z; foam = smoothstep(0.62, 0.95, textureSample(tRip, tRipS, vec2f(v.uv.x * 1.3 + 0.3, v.uv.y * 0.05 - time * 0.06)).a + pow4(side) * 0.22 + fall * 0.4) * (0.1 + 0.6 * smoothstep(0.03, 0.3, fall));
    let s1 = textureSample(tRip, tRipS, vec2f(v.uv.x * 0.9 + 0.1, v.uv.y * 0.045 - time * 0.42)).a; let s2 = textureSample(tRip, tRipS, vec2f(v.uv.x * 1.7 + 0.4, v.uv.y * 0.09 - time * 0.7)).b;
    foam = mix(foam, 0.34 + 0.75 * smoothstep(0.3, 0.75, s1 + s2 * 0.35) + 0.7 * smoothstep(0.45, 0.8, side), smoothstep(0.25, 0.8, fall)); foam = max(foam, smoothstep(0.2, 0.0, thick * V.y) * smoothstep(0.3, 0.7, lace) * (0.3 + 0.7 * smoothstep(0.05, 0.4, fall)));
#else
    let depth = v.at.y - on.y;
#if BED // a floor or a road that comes up out of the water has a shore of its own, what stands in it a rim of foam
    if (own > 0.5) { let tilt = sqrt(1.0 - slab.y * slab.y) / max(abs(slab.y), 0.05); let far = depth / max(tilt, 0.14); if (flat > 0.5 && tilt > 0.04 && far < sd && goesOn(on, slab.xz * -sign(slab.y), min(far, max(0.3, beyond * 0.02)), tilt)) { sd = far; } bed = mix(30.0, depth, flat); } else if (bed < 0.0) { sd = depth / rise; }
#else
    sd = select(30.0, depth * 2.5, flat > 0.5);
#endif
    let u = sd + (r.x - r.y) * 0.22;
#if SURF // the edge of the swash, lace that dissolves behind it, and breakers that roll in one after the other
    let edge = smoothstep(0.6, 0.05, u); let trail = smoothstep(5.5, 0.4, u); let roll = fract(u * 0.085 + time * 0.1 + r.x * 0.04); let breaks = smoothstep(0.7, 0.96, roll) * smoothstep(1.0, 0.985, roll) * smoothstep(30.0, 9.0, u) * smoothstep(1.5, 5.0, u);
    foam = edge * smoothstep(0.1, 0.6, lace + edge * 0.4) * 0.9 + trail * trail * smoothstep(1.0 - 0.5 * trail, 1.2 - 0.4 * trail, lace) * 0.7 + breaks * smoothstep(0.35, 0.85, lace + breaks * 0.3) * 0.85;
    let crest = smoothstep(0.35, 0.95, v.wave.y) * v.wave.x * smoothstep(0.08, 0.5, m.uSea.y); foam += crest * smoothstep(0.62, 1.05, lace + crest * 0.45) * 0.9;
#else // still water: a thin bright lip, broken here and there
    foam = smoothstep(0.2, 0.02, u) * smoothstep(0.05, 0.75, lace + 0.25) * 0.5 + smoothstep(0.9, 1.15, lace + 0.3 * smoothstep(1.6, 0.3, u)) * 0.4 * smoothstep(0.3, 1.0, current);
#endif
    foam += smoothstep(0.28, 0.0, thick) * smoothstep(0.2, 0.7, bed) * smoothstep(0.2, 0.7, lace + 0.15) * (0.35 + 0.65 * smoothstep(0.02, 0.2, m.uSea.y)); // where the picture behind is much nearer than the bed, something stands in the water
#endif
    foam = clamp((foam + churned * smoothstep(0.62 - churned * 0.4, 1.0 - churned * 0.25, lace + churned * 0.25)) * m.uSea.w, 0.0, 1.0) * (1.0 - smoothstep(120.0, 300.0, dist));
    col = mix(col, (light * 0.95 + sun * 0.045) * mix(vec3f(0.97, 1, 1), m.uShallow * 1.4 + 0.3, step(0.001, m.uClear.z) * 0.8), foam * 0.92); show *= 1.0 - foam * 0.92; alpha = max(alpha, foam * smoothstep(0.0, 0.05, thick));
  }
#if STREAM
  alpha *= mix(1.0, smoothstep(1.0, 0.72, abs(v.uv.x * 2.0 - 1.0) + (lace - 0.4) * 0.5), smoothstep(0.3, 0.8, v.run.z)); // a fall frays at its sides
#endif
#if GLOWS
  let bubble = smoothstep(0.55, 0.9, textureSample(tRip, tRipS, q * 0.07 + m.uScroll.xy * 0.4).a); col += m.uGlowCol * m.uClear.z * (0.35 + bubble * 0.9) * (0.85 + 0.15 * sin(time * 1.3 + q.x * 0.4));
#endif
  return vec4f(mix(col, air.rgb, air.a) * alpha, alpha * (1.0 - show * (1.0 - air.a)));
#endif
}
#endif`
