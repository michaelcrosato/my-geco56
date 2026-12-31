// Water in all its forms: lakes, rivers, seas, swamps, lava and slime. The waves are the same sums in the shader and in
// height(), so things float exactly on what you see, on every machine alike.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, Vector2, Vector3, Vector4, type Texture } from 'three'
import type { Game } from '../game'
import { fail, pickNamed, warn } from '../core/errors'
import type { Handle } from '../core/time'
import { clamp, smooth, toColor, toVec, type Place, type Tint } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import type { Sheet } from '../gpu/pictures'
import { Sight } from '../gpu/draw'
import { Shader } from '../gpu/shader'
import type { Uniforms } from '../gpu/wgsl'
import type { Eye } from '../render/eyes'
import { Mirror } from '../render/mirror'
import { NearLamp } from './glow'
import { Murmur } from './murmur'
import { bake } from './bake'
import { overlap, RISE, type Course, type Shore } from './basin'
import type { WaterKind } from './biomes'
import { smoothLine } from './land'
import { ripplesOf } from './ripples'
import { leave, Swell } from './swell'
import type { Terrain } from './terrain'
import type { Wide } from './wide'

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
  /** Speed of the current in metres per second, for streams and rivers: in their middle, slower at the banks. Whatever floats goes as fast. */
  flow?: number
  /** What a stream sounds like to whoever is near its banks: by itself 'river', and 'fire' for lava. false: nothing. */
  sfx?: string | false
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

let froths: Sheet | undefined
/** How foam goes: in red at which share of it each spot is gone, from the threads that stay longest to the middle of the holes, all shares alike; in green how thick its bubbles stand; in blue and alpha their slopes: of the small ones alone, or thick foam would look like crumpled paper. */
const frothMap = (g: Game) => froths ??= bake(g, { name: 'froth', w: 512, repeat: true, mips: true, aniso: 8, code: /* wgsl */`#include tiles
fn dome(uv: vec2f, n: f32) -> f32 { let c = cells(uv * n + 7.0, n, 0.9); return sqrt(max(1.0 - c.x * c.x * 1.6, 0.0)); }
fn bubbles(uv: vec2f) -> f32 { return dome(uv, 24.0) * 0.45 + dome(uv + 0.37, 53.0) * 0.35 + dome(uv + 0.71, 101.0) * 0.2; }
/// How long foam stays there.
fn froth(uv: vec2f) -> f32 {
  let w = uv + vec2f(gfbm(uv * 4.0, 4.0, 4), gfbm(uv * 4.0 + 9.0, 4.0, 4)) * 0.16; let a = cells(w * 6.0, 6.0, 0.95); let b = cells(w * 15.0 + 3.0, 15.0, 0.95); let c = cells(uv * 42.0 + 7.0, 42.0, 0.9);
  return min((a.y - a.x) / 0.62, 1.0) * 0.8 + min((b.y - b.x) / 0.6, 1.0) * 0.385 + min((c.y - c.x) / 0.6, 1.0) * 0.154 + gfbm(uv * 7.0 + 3.0, 7.0, 4) * 0.64 - 0.13;
}
fn paint(uv: vec2f, px: vec2f) -> vec4f { let e = vec2f(1.0 / 512.0, 0); let h = bubbles(uv); return clamp(vec4f(froth(uv), h, 0.5 + (bubbles(uv + e) - h) * 2.2, 0.5 + (bubbles(uv + e.yx) - h) * 2.2), vec4f(0), vec4f(1)); }
` })

/** @internal The line of a stream: points close together, each with its height. A drop of more than two metres is a fall and gets more. */
export function courseOf(at: { x: number; y: number; z: number }[]): Course {
  const flat = smoothLine(at, at.some((p, i) => i && at[i - 1].y - p.y > 2) ? 0.16 : 0.8), line: Course = []; let q = 0, run = 0, total = 0
  const len = at.map((p, i) => i ? (total += Math.hypot(p.x - at[i - 1].x, p.z - at[i - 1].z)) : 0)
  for (let i = 0; i < flat.length; i++) { if (i) run += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].z - flat[i - 1].z); while (q < len.length - 2 && len[q + 1] < run) q++; const f = clamp((run - len[q]) / Math.max(1e-6, len[q + 1] - len[q])); line.push({ x: flat[i].x, z: flat[i].z, y: at[q].y + (at[q + 1].y - at[q].y) * f }) }
  return line
}
let swell: Swell | undefined
/** The fine waves of all water in the scene. */
const swellOf = (g: Game) => swell ??= new Swell(g)
/** One body of water. */
export class Water {
  level: number; readonly kind: WaterKind; readonly look: Look
  readonly mesh: Mesh<BufferGeometry, Shader>; readonly material: Shader
  /** Metres per second at which a pool or a sea carries things along: pool.current.x = 1. A stream has its flow instead; g.water.flow(x, z) tells how any water runs at a place. */ readonly current = new Vector3()
  alive = true; /** It has no rim of its own and goes on to the horizon. */ readonly open: boolean; /** The wind ripples it. */ private readonly finer: boolean
  /** The waves that carry things: which way and how close they follow each other, how high, how fast. */ private sums: { x: number; z: number; a: number; w: number; l: number }[] = []; private box?: [number, number, number, number]; /** @internal */ round = false; line?: Course; /** @internal Metres across a stream. */ wide = 0; private flow = 0
  /** Where it meets the land, when it dug its own bed. */ readonly shore?: Shore
  /** @internal The level it was made for. */ readonly born: number; /** @internal The level its banks and what lies on it know of. */ wet: number; /** @internal The level that whoever plans ways knows of. */ told = NaN
  /** The highest its waves were made for. */ private readonly most: number
  /** How high its waves are, in metres. A storm comes up with g.tween(sea, { waves: 1.5 }, 30). Make a sea with the highest waves it will have: how long they are follows from that. */
  get waves() { return this.look.waves }
  set waves(v: number) {
    if (!(v >= 0)) fail(`The waves of some water were set to ${v}.`, 'Give their height in metres: sea.waves = 0.5.'); if (v > this.most * 1.4 + 0.02) warn(`Some water has waves far higher than the ${this.most} m it was made with, so they are too short and steep.`, 'Make it with the highest waves it will have, g.water({ waves: 1.5 }), and lower them at once: sea.waves = 0.4.')
    const { uWave, uSea } = this.u; this.sums.forEach((w, i) => { uWave.value[i].z = w.a = round(v * SHARE[i]) }); uSea.value.y = this.look.waves = v
  }
  /** @internal Its waves gather the light of the sun on whatever lies under them, so nobody else has to paint that there. */ get lights() { return !!this.material.flags.SWELL && !!this.material.flags.COPY }
  /** @internal Everything below it is under water, and what stands in it gets wet. */ get wets() { return !this.box && this.kind !== 'lava' && this.kind !== 'ice' }
  constructor(readonly g: Game, o: WaterOptions, readonly terrain?: Terrain | Wide, bed: { shore?: Shore; line?: Course } = {}) {
    const kind = this.kind = o.kind ?? (o.path ? 'river' : 'lake'), L = this.look = { ...pickNamed(LOOKS, kind, 'water kind', 'g.water') }, q = g.render.quality
    this.level = this.born = this.wet = o.level ?? 0; if (o.waves !== undefined && !(o.waves >= 0)) fail(`g.water() was given waves: ${o.waves}.`, 'Give their height in metres: 0 is a mirror, 0.5 a sea, 1.5 a storm.'); if (o.waves !== undefined) L.waves = o.waves; else if (o.area) L.waves *= clamp((o.area.r ?? Math.min(...o.area.size ?? [16])) / 24, 0.3, 1); if (o.clear) L.clear = o.clear; else if (bed.shore) L.clear = Math.min(L.clear, 0.5 + (o.depth ?? bed.shore.r * 0.28) * 0.55) /* a small pool still gets dark in the middle */; this.most = L.waves; this.shore = bed.shore; this.flow = o.flow ?? (o.path || kind === 'river' ? 1.1 : 0)
    if (o.area) { const p = toVec(o.area.at), far = bed.shore?.far, w = far ? far * 2 : o.area.size?.[0] ?? (o.area.r ?? 8) * 2, d = far ? w : o.area.size?.[1] ?? w; this.round = !o.area.size && !far; this.box = [p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2] }
    const base = 3.5 + L.waves * 26
    for (let i = 0; i < WAVES; i++) { const l = base * LENGTH[i]; this.sums.push({ x: 0, z: 0, l, a: round(L.waves * SHARE[i]), w: round(Math.sqrt(9.8 / (6.2832 * l)) * 0.8) }) }
    this.light.set(kind === 'lava' ? '#ffa552' : L.glow ?? '#000'); const col = (t: Tint) => { const c = toColor(t); return new Vector3(c.r, c.g, c.b) }, hot = kind === 'lava', { pipeline } = g.render, u: Uniforms = this.u = {
      ...(terrain?.uniforms ?? {}), tRip: { value: rippleMap(g) }, uWave: { value: this.sums.map((w) => new Vector4(0, 0, w.a, 0)) }, /** Height of its surface, of its waves, strength of ripples and of foam. */ uSea: { value: new Vector4(this.level, L.waves, L.ripple, L.foam) }, uShallow: { value: col(o.color ?? L.color) }, uDeep: { value: o.deep === undefined && o.color !== undefined ? col(o.color).multiplyScalar(0.16) : col(o.deep ?? L.deep) }, /** Metres one sees into it, how it shines, how it glows. */ uClear: { value: new Vector4(L.clear, L.gloss, L.hot ?? 0, 0) }, uGlowCol: { value: col(L.glow ?? '#000') },
      uScroll: { value: new Vector4() }, uTurn: { value: 0 }, uBox: { value: new Vector4(...(this.box ?? [0, 0, 0, 0])) }, uMeets: { value: this.meets }, uFlow: { value: new Vector2() }, tFlow: { value: null }, tWake: ripplesOf(g).map, /** For each eye the squares of water in which things make waves: see ripples.ts. */ uWake: ripplesOf(g).boxes, uHeads: ripplesOf(g).heads,
      tSwell: swellOf(g).map, uSquares: swellOf(g).squares, tFroth: { value: null }, /** From which share of its greatest height on a crest breaks, and how grey the sea is of all the air that is stirred into it. */ uBreak: { value: new Vector2(0.8, 0) }, /** The eye of this picture: 0 above the surface, below it 1 and the metres to whom it looks at; and for whom of those who play the waves were laid out that it sees. */ uEye: { value: new Vector2() },
    }, sea = !o.path && !this.box, high = this.most > SURF && !g.render.software, fine = q.name === 'low' ? high ? 40 : 28 : q.name === 'medium' ? high ? 64 : 40 : high ? 96 : 48
    this.open = sea; this.finer = !o.path && kind !== 'lava' && kind !== 'ice' && L.ripple > 0; const m = this.material = new Shader({ name: `water ${kind}`, code: WATER, uniforms: u, transparent: !hot, premultipliedAlpha: true, depthWrite: hot, side: DoubleSide, flags: { ...terrain?.flags, BED: !!terrain, SURF: this.most > SURF, SHORE: !!bed.shore, STREAM: !!o.path, ROUND: this.round, SEA: sea, NET: `${fine}.0`, CELL: (RING * 2 / fine).toFixed(3), SWELL: 0, LAVA: hot, GLOWS: !!L.glow, ICE: kind === 'ice' } }); m.userData.skin = true
    this.mesh = new Mesh(o.path ? this.stream(o, bed.line) : bed.shore ? this.disc(bed.shore) : this.box ? this.pool() : net(fine), m); this.mesh.name = m.name; this.mesh.frustumCulled = !!(this.box || o.path); this.mesh.userData.noCollide = this.mesh.userData.noRoof = true
    if (hot) g.scene.add(this.mesh); else pipeline.late.add(this.mesh)
    if (this.line) this.sounds(this.line, this.wide, o.sfx); else if (o.sfx) fail(`g.water() was given sfx: '${o.sfx}' for water that does not run.`, "Only a stream is heard along its banks: path: [[-30, 10], [30, 8]]. For a pool say where: g.sfx('bubbles', { at: [4, 0, 9], loop: true }).")
    // What the eye sees below the surface: everything further off drowns in the water's colour.
    const veil = this.veil = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new Shader({ name: 'under water', code: UNDER, uniforms: u, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, flags: { SWELL: 0, COPY: 0 } }))
    veil.frustumCulled = false; veil.renderOrder = 40; veil.matrixAutoUpdate = false; veil.geometry.setDrawRange(0, 0) /* its shader is ready all the same when somebody dives */; veil.userData.noCollide = veil.userData.noRoof = true; pipeline.late.add(veil); this.head(); this.suit(); if (this.finer) this.stir() /* their shaders are asked for while the scene is being built */
  }
  /**
   * Lets it rise or fall to a height, in metres, over so many seconds: await sea.rise(2, 40). Its banks, what it wets, free places and whatever floats go along; where it falls it leaves wet ground behind. A flood that comes
   * quickly boils. For a lock take a pool of its own: chamber.rise(canal.level, 12). Can be awaited; cancel() stops it where it is.
   */
  rise(to: number, seconds = 10): Handle & PromiseLike<void> {
    if (!Number.isFinite(to)) fail(`water.rise() was given ${to}.`, 'Give the height its surface shall have, in metres: await sea.rise(2, 40).'); if (!(seconds >= 0)) fail(`water.rise() was given ${seconds} seconds.`, 'Give 0 or more: await sea.rise(2, 40) takes 40 seconds. To go down give a lower height.'); if (this.line) warn('water.rise(): a stream runs down from its spring, so all of it is lifted alike.', 'For a lock or a flood take a pool or a sea: g.water({ level: 0, area: { at: [0, 0], size: [6, 20] } }).')
    this.rises?.cancel(); return this.rises = this.g.tween(this, { level: to }, Math.max(0.02, seconds), { ease: 'inOut' })
  }
  private rises?: Handle
  /** All values of its shaders. */ private readonly u: Uniforms
  /** @internal The waves that carry things run with the wind the scene begins with, whatever was made first, and keep to it. The rules ask the sky: the wind of the last picture is another one on every machine. */
  head() { const yaw = this.g.sky?.now.windYaw ?? 0.93; this.sums.forEach((w, i) => { const a = Math.PI / 2 - yaw + SPREAD[i], q = this.u.uWave.value[i]; q.x = w.x = round(Math.cos(a) / w.l); q.y = w.z = round(Math.sin(a) / w.l) }) }
  /** Gives the shader the pictures it reads as it is now, and no others: many cards allow a shader sixteen, and the engine needs nine of them for itself. */
  private wear() { const { material: m, u } = this, { tRip, tFlow, tMirror, tSwell, tFroth, ...rest } = u, f = m.flags; m.uniforms = { ...rest, ...(f.SWELL ? { tSwell, tFroth } : {}), ...(!f.SWELL || f.GLOWS ? { tRip } : {}), ...(f.RUNS ? { tFlow } : {}), ...(f.MIRROR === 2 ? { tMirror } : {}) }; m.needsUpdate = this.veil.material.needsUpdate = true }
  private veil: Mesh<BufferGeometry, Shader>; private readonly sea = new Vector4(); private fine = ''; private copies = 0; /** @internal What the water shows of the shore on devices that cannot follow a ray for every pixel of it. */ mirror?: Mirror
  /** What the device can afford: weak ones see the ground through it as it is, the others see it bent and the shore in its mirror: the best as in all that is wet or polished, ray by ray. */
  private suit() {
    const { render } = this.g, { pipeline } = render, { name, swell: [n, squares] } = render.quality, all = pipeline.mirrors, key = [name, all, n, squares].join(); if (key === this.fine) return; this.fine = key; const copies = +(name !== 'low' && this.kind !== 'lava'), own = n && this.finer && render.gpu.card.kind === 'webgpu' ? this.open && this.most > SURF ? squares : 1 : 0
    pipeline.needsCopy += copies - this.copies; this.copies = copies; const { flags } = this.material, uniforms = this.u, wide = !this.line && Math.min(...this.box ? [this.box[2] - this.box[0], this.box[3] - this.box[1]] : [99]) > 5
    if (copies && wide && !all && render.gpu.card.kind === 'webgpu') this.mirror ??= new Mirror(pipeline, () => this.box && !SIGHT.from(pipeline.eyes.viewProj.value).sees((this.box[0] + this.box[2]) / 2, this.level, (this.box[1] + this.box[3]) / 2, Math.hypot(this.box[2] - this.box[0], this.box[3] - this.box[1]) / 2) ? undefined : this.level); else { if (this.mirror) leave(this.g, this.mirror); this.mirror = undefined } uniforms.tMirror = this.mirror?.map ?? { value: null }
    flags.SWELL = own; if (own) uniforms.tFroth.value = frothMap(this.g); flags.COPY = copies; flags.MIRROR = this.mirror ? 2 : !copies ? 0 : all ? 3 : name === 'high' || name === 'ultra' ? 1 : 0; Object.assign(this.veil.material.flags, { SWELL: own, COPY: copies }); this.wear()
  }
  /** Has the fine waves made as this device can, also on another graphics card. */
  private stir() {
    const { quality: { swell: [n, squares] }, software } = this.g.render, S = swellOf(this.g); S.fit(this.material.flags.SWELL ? software ? Math.min(n, 128) : n : 0, squares); leave(this.g)
    if (this.u.tSwell !== S.map) { this.u.tSwell = S.map; this.wear() }
  }
  private pool() { const [x0, z0, x1, z1] = this.box!, w = x1 - x0, d = z1 - z0, n = clamp(Math.round(w / 0.8), 2, 80), k = clamp(Math.round(d / 0.8), 2, 80), geo = new PlaneGeometry(w, d, n, k); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, this.level, (z0 + z1) / 2); return geo }
  /** Rings that follow the shore and end a little beyond it, inside the bank. */
  private disc(s: Shore) {
    const past = overlap(this.terrain!.step), n = clamp(Math.round(s.far * 7), 24, 168), R = clamp(Math.round(s.far / 0.9), 3, 48), p = new Float32Array((R * n + 1) * 3), e0 = new Float32Array(R * n + 1), idx: number[] = []; p.set([s.x, this.level, s.z]); e0[0] = s.near
    for (let a = 0; a < n; a++) { const t = a / n * Math.PI * 2, d = s.reach(t) + past, c = Math.cos(t), e = Math.sin(t), b = (a + 1) % n; idx.push(0, 1 + b, 1 + a); for (let k = 0; k < R; k++) { const f = (k + 1) / R; p.set([s.x + c * d * f, this.level, s.z + e * d * f], (1 + k * n + a) * 3); e0[1 + k * n + a] = d * (1 - f) - past; if (k) { const i = 1 + (k - 1) * n; idx.push(i + a, i + b, i + n + b, i + a, i + n + b, i + n + a) } } }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aIn', new BufferAttribute(e0, 1)); g.setIndex(idx); return g
  }
  private stream(o: WaterOptions, given?: Course) {
    const line = this.line = given ?? courseOf(o.path!.map((p) => toVec(p, new Vector3(), (x, z) => this.g.groundAt(x, z) + 0.25))), wide = this.wide = Math.max(o.width ?? 0, ...line.map((q) => q.w ?? 0)) || 5, past = given ? 2 * overlap(this.terrain!.step) - 0.8 : 0, w = given ? wide * 1.26 + past : wide /* the banks hide its edges */, u = this.u, pace = Math.max(0.1, Math.abs(this.flow)); let run = 0, under = 0
    const X = line.map((v) => v.x), Z = line.map((v) => v.z); this.box = [Math.min(...X) - w / 2, Math.min(...Z) - w / 2, Math.max(...X) + w / 2, Math.max(...Z) + w / 2]; u.uBox.value.set(w, wide / 2, 0, 0); u.uFlow.value.set(this.flow, pace)
    const n = line.length, K = 6, p = new Float32Array(n * (K + 1) * 3), uv = new Float32Array(n * (K + 1) * 2), fl = new Float32Array(n * (K + 1) * 4), foot = new Float32Array(n * (K + 1)), idx: number[] = [], steeper = !!this.terrain?.wide; let fell = 0
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, down = Math.max(0, a.y - b.y) / l, drop = steeper ? down / (down + 0.7) /* on a mountain side there is everything from a ripple to a fall */ : Math.min(1, down * 1.4); if (i) { const d = Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z); run += d; under += d / (pace + 3 * drop) /* it falls faster than it runs */; const calms = fell * Math.exp(-d / (1 + wide * 0.2)); fell = drop > 0.25 ? Math.min(steeper ? Math.max(calms, 2.5 * smooth(0.6, 0.8, drop)) /* what runs down for hundreds of metres is not white from bank to bank for that */ : 2.5, fell + line[i - 1].y - line[i].y) : calms }
      for (let j = 0; j <= K; j++) { const v = i * (K + 1) + j, s = (j / K - 0.5) * (line[i].w ? line[i].w! * 1.26 + past : w), u = (v - K - 1) * 3; let x = line[i].x - dz / l * s, z = line[i].z + dx / l * s; if (i && (x - p[u]) * dx + (z - p[u + 2]) * dz < 0) { x = p[u]; z = p[u + 2] } /* the inner bank of a tight bend waits, or the sheet would fold over */ p[v * 3] = x; p[v * 3 + 1] = line[i].y; p[v * 3 + 2] = z; uv[v * 2] = j / K; uv[v * 2 + 1] = run; foot[v] = line[i].out ? -line[i].out! : Math.min(1, fell * 0.6); fl.set([dx / l, dz / l, Math.min(0.999, drop) + Math.round((line[i].w ?? wide) / wide * 64) /* how much of its full width it has here */, under], v * 4); if (i < n - 1 && j < K) idx.push(v, v + K + 1, v + 1, v + 1, v + K + 1, v + K + 2) }
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(p, 3)); geo.setAttribute('uv', new BufferAttribute(uv, 2)); geo.setAttribute('aFlow', new BufferAttribute(fl, 4)); geo.setAttribute('aFoot', new BufferAttribute(foot, 1)); geo.setIndex(idx); return geo
  }
  /** Makes the water run along a line of points, as in a river bed. */
  course(line: { x: number; z: number }[], width: number) {
    const t = this.terrain; if (!t || t.wide) return; const N = t.N, d = new Uint8Array(N * N * 4).fill(128), at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)); let q = 0
    t.along(line, width * 1.4, (k, dist, s) => { while (q > 0 && at[q] > s) q--; while (q < line.length - 2 && at[q + 1] < s) q++; const a = line[q], b = line[q + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, v = 1 - smooth(width * 0.2, width * 0.8, dist); d[k * 4] = 128 + (b.x - a.x) / l * v * 127; d[k * 4 + 1] = 128 + (b.z - a.z) / l * v * 127 })
    this.run = { d, N }; const m = new DataTexture(d, N, N, RGBAFormat); m.magFilter = m.minFilter = LinearFilter; m.needsUpdate = true; const { u } = this; u.tFlow.value = m; u.uFlow.value.set(this.flow, 0); this.material.flags.RUNS = 1; this.wear()
  }
  private run?: { d: Uint8Array; N: number }
  /** [minX, minZ, maxX, maxZ] around all of it. A sea without an area has no end. */
  get bounds(): [number, number, number, number] { return this.box ?? [-1e6, -1e6, 1e6, 1e6] }
  /** Its colour where it is shallow. */
  get tint(): string { const c = this.u.uShallow.value; return `rgb(${[c.x, c.y, c.z].map((v: number) => Math.round(Math.sqrt(v) * 255)).join()})` }
  /** Is there water of this body over a place? */
  covers(x: number, z: number) { const b = this.box; if (!b) return true; if (this.shore) return this.shore.edge(x, z) < 0.3 + this.wider; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false; if (this.line) { const n = this.nearest(x, z); return n.d <= n.w / 2 } if (!this.round) return true; const r = (b[2] - b[0]) / 2, dx = x - b[0] - r, dz = z - b[1] - r; return dx * dx + dz * dz <= r * r }
  /** How far it stands above the level it was made for, and how many metres that carries it up its banks. */
  private get up() { return this.level - this.born }
  private get wider() { return Math.max(0, this.up) / RISE }
  /** Pieces of a long river by squares of the land, so that nobody has to walk along all of it to find the nearest one; beside it there is none. */ private beds?: Map<number, number[]>; private readonly every: number[] = []
  private bed(x: number, z: number): number[] {
    const l = this.line!, key = (i: number, j: number) => (i + 4096) * 8192 + j; if (l.length < 240) { while (this.every.length < l.length - 1) this.every.push(this.every.length); return this.every }
    if (!this.beds) { this.beds = new Map(); const far = this.wide / 2 + 9; for (let k = 0; k + 1 < l.length; k++) { const a = l[k], b = l[k + 1]; for (let i = Math.floor((Math.min(a.x, b.x) - far) / BED); i <= Math.floor((Math.max(a.x, b.x) + far) / BED); i++) for (let j = Math.floor((Math.min(a.z, b.z) - far) / BED); j <= Math.floor((Math.max(a.z, b.z) + far) / BED); j++) { const q = this.beds.get(key(i, j)); if (q) q.push(k); else this.beds.set(key(i, j), [k]) } } }
    return this.beds.get(key(Math.floor(x / BED), Math.floor(z / BED))) ?? NOWHERE
  }
  /** @internal */ nearest(x: number, z: number) { let d = 1e9, y = 0, dx = 0, dz = 0, w = this.wide; const l = this.line!; for (const i of this.bed(x, z)) { const a = l[i], b = l[i + 1], ex = b.x - a.x, ez = b.z - a.z, q = ex * ex + ez * ez, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (q || 1)), px = a.x + ex * t - x, pz = a.z + ez * t - z, e = Math.sqrt(px * px + pz * pz); if (e < d) { d = e; y = a.y + (b.y - a.y) * t; if (a.w) w = a.w + (b.w! - a.w) * t; const s = Math.sqrt(q) || 1; dx = ex / s; dz = ez / s } } return { d, y: y + this.up, dx, dz, w } }
  /** @internal Height of its surface at a place without any waves, -Infinity where it does not reach. */ still(x: number, z: number) { if (this.line) { const n = this.nearest(x, z); return n.d <= n.w / 2 ? n.y : -Infinity } return this.covers(x, z) ? this.level : -Infinity }
  /** Height of the surface at x, z, waves included; -Infinity where this body does not reach. t is in seconds of game time. */
  height(x: number, z: number, t = this.g.time): number {
    if (!this.covers(x, z)) return -Infinity
    const made = this.g._wakes?.height(x, z) ?? 0; if (this.line) return this.nearest(x, z).y + made
    if (this.look.waves <= 0) return this.level + made
    // Waves also move sideways, so look for the point that ends up here.
    let qx = x, qz = z, y = 0; const calm = this.calm(x, z)
    for (let k = 0; k < 3; k++) { let dx = 0, dz = 0; y = 0; for (const w of this.sums) { const p = w.x * qx + w.z * qz - w.w * t, s = sin1(p), c = sin1(p + 0.25), l = Math.sqrt(w.x * w.x + w.z * w.z); y += w.a * s; dx += w.x / l * w.a * c; dz += w.z / l * w.a * c } qx = x - dx * calm * 0.9; qz = z - dz * calm * 0.9 }
    return this.level + y * calm + this.lap(x, z, t) + made
  }
  /** Surf runs up the beach and back. */
  private lap(x: number, z: number, t: number) { const w = this.look.waves; if (this.most <= SURF || !this.terrain) return 0; return w * 0.2 * (sin1(t * 0.11 + x * 0.013 + z * 0.009) * 0.7 + sin1(t * 0.17 + x * 0.021 - z * 0.017) * 0.3) * (1 - smooth(0.1, 1.1, this.level - this.terrain.height(x, z))) }
  /** Waves die down in the shallows. */
  private calm(x: number, z: number) { const b = this.box, m = this.meets; let k = 1; if (b && !this.line) { if (m.x) k *= smooth(0, HUSH, x - b[0]); if (m.y) k *= smooth(0, HUSH, z - b[1]); if (m.z) k *= smooth(0, HUSH, b[2] - x); if (m.w) k *= smooth(0, HUSH, b[3] - z) } if (!this.terrain) return k; const d = this.level - this.terrain.height(x, z); return k * smooth(0, 0.6 + this.look.waves * 3.4, d) }
  /** @internal On which of its sides another water goes on, 1 for each: -X, -Z, +X, +Z. There its waves die down, so that both stand equally high where they meet. */ readonly meets = new Vector4(0, 0, 0, 0)
  /** @internal which way the water moves at a place */
  flowAt(x: number, z: number, out: Vector3) { if (this.line) { const n = this.nearest(x, z), v = this.flow * (1 - Math.min(0.6, 2.4 * (n.d / n.w) ** 2)) /* it runs fastest in the middle */; return out.set(n.dx * v, 0, n.dz * v) } if (this.run && this.terrain) { const t = this.terrain as Terrain, k = (Math.round(clamp(t.at(z), 0, t.T)) * t.N + Math.round(clamp(t.at(x), 0, t.T))) * 4; return out.set((this.run.d[k] - 128) / 127 * this.flow, 0, (this.run.d[k + 1] - 128) / 127 * this.flow) } return out.copy(this.current) }
  /** @internal Balls around all places where it can be seen, for what floods a whole land but shows only in its hollows. */ places?: { x: number; z: number; r: number }[]
  /** @internal sees: does any eye see a ball there? */ frame(alpha: number, sees?: (x: number, y: number, z: number, r: number) => boolean) {
    const { g, u } = this, t = g.time - (1 - alpha) / 60, f = (v: number) => v - Math.floor(v), { canvas } = g.render; this.suit(); this.mirror?.fit(canvas.width, canvas.height); if (this.finer) this.stir()
    this.sums.forEach((w, i) => { u.uWave.value[i].w = f(w.w * t) }); u.uSea.value.x = this.level; u.uTurn.value = t % 1000; this.mesh.renderOrder = -10 + clamp(this.level * 0.001, -0.9, 0.9) // the lower of two waters first: a pool lies over the lakes that go on under its bed, a flood over the pool
    u.uScroll.value.set(f(t * 0.031), f(t * 0.023), f(t * 0.047), f(t * 0.036)); if (!this.run && !this.line) u.uFlow.value.set(this.current.x, this.current.z)
    const b = this.box, there = this.places ?? (b ? [{ x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, r: Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 }] : null)
    if (this.finer && u.tSwell.value && (!sees || !there || there.some((p) => sees(p.x, this.level, p.z, p.r + 3)))) { const [a] = this.sums, { waves } = this.look; swellOf(g).want(t, !!this.material.flags.COPY && this.look.clear > 0.3, this.open && this.most > SURF ? 1 / Math.hypot(a.x, a.z) : 0, waves) } const wild = Swell.rage(this.look.waves, GLOBALS.gWind.value.z); u.uBreak.value.set(0.94 - 0.27 * wild, 0.6 * wild)
    if (this.box) { const { shore: s, mesh: { position: p, scale } } = this, k = s ? 1 + this.wider / s.r : 1; scale.set(k, 1, k); p.set(s ? s.x * (1 - k) : 0, this.up, s ? s.z * (1 - k) : 0) } // a pool that rises covers more of its banks
    const { air } = g.render.pipeline, c = u.uShallow.value; let below = false
    for (const e of g.render.eyes.list) below ||= this.over(e.at)
    this.shine(); this.murmur?.frame(); this.veil.geometry.setDrawRange(0, below ? 3 : 0); if (below && this.kind !== 'lava') air.sea = this.sea.set(c.x, c.y, c.z, this.level); else if (air.sea === this.sea) air.sea = undefined
  }
  /** Is a place below its surface? */ private over(p: Vector3) { return p.y < this.level + this.look.waves + 0.3 && p.y < this.height(p.x, p.z) + 0.02 && !((this.g.terrainHeight?.(p.x, p.z) ?? -Infinity) > p.y + 1) /* in a crypt below the land it is dry */ }
  /** @internal The picture of this eye comes next: of two people on one screen only one may have dived. */
  viewed(eye: Eye) {
    const { rig, at } = eye, { own } = this.g.render.eyes, him = rig?.mode === 'third' ? rig.target as { drawnAt?: Vector3 } | undefined : undefined
    this.u.uEye.value.set(this.over(at) ? 1 + (him?.drawnAt?.distanceTo(at) ?? 0) : 0, Math.max(0, own.indexOf(eye.root ?? own[0])))
  }
  private lamp?: NearLamp
  private murmur?: Murmur
  /** @internal It is heard along a line. */
  sounds(line: readonly { x: number; y?: number; z: number }[], wide: number, sfx?: string | false) {
    if (sfx === false || this.kind === 'ice' && !sfx) return; const hot = this.kind === 'lava' && !sfx; this.murmur = new Murmur(this.g, line, this.level, { name: sfx || (hot ? 'fire' : 'river'), volume: clamp(0.26 + wide * 0.05, 0.3, 0.75), range: clamp(12 + wide * 2, 14, 32), pitch: hot ? 0.5 : clamp(1.32 - wide * 0.045, 0.9, 1.3) })
  }
  /** Lava, slime and poison light whoever stands beside them. */
  private shine() {
    const L = this.look; if (!L.glow || !L.hot) return
    this.lamp ??= new NearLamp(this.g, 12, (who, out) => {
      out.color.copy(this.light); out.power = this.kind === 'lava' ? 1.7 : 0.7
      if (Math.abs(who.y - this.level) > 14 && !this.line) return 99; let near = 99
      for (const r of [0, 1.2, 2.6, 4.4, 7, 10]) { if (near < 99) break; for (let a = 0; a < 14; a++) { const d = r + 0.6, x = who.x + Math.cos(a * 0.4488 + r) * d, z = who.z + Math.sin(a * 0.4488 + r) * d; if (r < near && this.covers(x, z) && (this.line || !this.terrain || this.level - this.terrain.height(x, z) > 0.05)) { near = r; out.at.set(x, (this.line ? this.nearest(x, z).y : this.level) + 0.7, z) } } } return near
    }); this.lamp.frame()
  }
  /** Colour of the light it gives. */ readonly light = new Color()
  remove() { if (!this.alive) return; this.alive = false; this.murmur?.stop(); if (this.g.render.pipeline.air.sea === this.sea) this.g.render.pipeline.air.sea = undefined; this.lamp?.remove(); this.u.tFlow.value?.dispose(); this.veil.removeFromParent(); this.veil.geometry.dispose(); this.veil.material.dispose(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.mirror?.dispose(); const { pipeline } = this.g.render; pipeline.needsCopy = Math.max(0, pipeline.needsCopy - this.copies) }
}
const round = (v: number) => Math.round(v * 4096) / 4096, SIGHT = new Sight()
/** Metres of the squares of a long river. */ const BED = 24, NOWHERE: number[] = []
/** Waves above this height break on the shore; lower water lies calm. */
const SURF = 0.12
/** @internal Tells the author when a pool is no pool: hardly any water over the ground, or a surface that hangs in the air beside it. */
export function inspect(w: Water, o: WaterOptions) {
  const g = w.g, a = o.area; if (!w.alive || !a || w.kind === 'ice' || g._iced?.((w.bounds[0] + w.bounds[2]) / 2, (w.bounds[1] + w.bounds[3]) / 2) !== undefined) return
  const [x0, z0, x1, z1] = w.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, land = !!w.terrain, at = `[${Math.round(cx)}, ${Math.round(cz)}]`, out = (t: number) => w.shore ? w.shore.reach(t) : a.size ? Math.min(a.size[0] / 2 / Math.max(1e-6, Math.abs(Math.cos(t))), a.size[1] / 2 / Math.max(1e-6, Math.abs(Math.sin(t)))) : (x1 - x0) / 2
  let deep = w.level - g.groundAt(cx, cz), open = 0, drop = 0; for (let i = 0; i < 24; i++) {
    const t = i / 24 * 6.283185, c = Math.cos(t), s = Math.sin(t), r = out(t); deep = Math.max(deep, w.level - g.groundAt(cx + c * r * 0.5, cz + s * r * 0.5)); const y = w.level - g.groundAt(cx + c * (r + 0.4), cz + s * (r + 0.4))
    if (y > 0.25 && !g.physics.ray([cx + c * Math.max(0, r - 0.8), w.level - 0.06, cz + s * Math.max(0, r - 0.8)], [c, 0, s], { max: 1.5 })) { open++; drop = Math.max(drop, y) }
  }
  if (deep < 0.4 && o.depth === undefined && x1 - x0 > 3) warn(`g.water(): the pool at ${at} is only ${Math.max(0, deep).toFixed(2)} m deep: the ground comes up to its surface.`, land ? 'Leave out level and dig: a pool in a landscape finds its height and digs its own bed. For a puddle say depth: 0.2.' : `Raise its level to ${(w.level - deep + 0.6).toFixed(1)} or lower the floor under it.`)
  if (open > 5) warn(`g.water(): the pool at ${at} hangs over its rim: beside it the ground lies up to ${drop.toFixed(1)} m lower.`, land ? 'Leave out level and dig, and it lies in the ground; or build a wall round it.' : `Build a wall round it (g.box), or set level: ${(w.level - drop + 0.05).toFixed(1)}.`)
}
/** Metres from the middle of the finest ring of the net to its rim, and how many rings there are. */
const RING = 9.6, RINGS = 9
/** The net of an open sea, which the shader lays around every eye: see netAt(). n: meshes across each ring, a multiple of four. What lies further from the eye is drawn first, on all sides: so waves hide those behind them, though water leaves no depth. */
function net(n: number) {
  const p: number[] = [], idx: number[] = [], h = n / 2, q = n / 4, corners = (x0: number, y0: number, x1: number, y1: number, code: (x: number, y: number) => number) => { const at = p.length / 3; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) p.push(x, y, code(x, y)); return at }
  /** A mesh as two triangles, cut across the way from the eye, the one further off first. */ const mesh = (a: number, w: number, x: number, y: number) => { const b = a + 1, c = a + w, d = c + 1; if (x >= 0 === y >= 0) { if (x < 0) idx.push(a, c, b, b, c, d); else idx.push(b, c, d, a, c, b) } else if (x < 0) idx.push(a, c, d, a, d, b); else idx.push(a, d, b, a, c, d) }
  const strip = (x1: number, y1: number, code: number) => { const w = x1 + q + 1, at = corners(-q, -q, x1, y1, () => code); for (let y = 0; y < y1 + q; y++) for (let x = 0; x < w - 1; x++) mesh(at + y * w + x, w, x - q, y - q) }
  for (let r = RINGS - 1; r >= 0; r--) {
    const at = corners(-h, -h, h, h, (x, y) => r * 4 + (r === RINGS - 1 && Math.max(Math.abs(x), Math.abs(y)) === h ? 3 : 0)), put = (x: number, y: number) => { if (!r || x < -q || x > q || y < -q || y > q) mesh(at + (y + h) * (n + 1) + x + h, n + 1, x, y) }
    for (let k = h - 1; k >= (r ? q : 0); k--) for (let j = k; j >= 0; j--) for (const a of [j, -j - 1]) for (const b of [k, -k - 1]) { put(a, b); if (j < k) put(b, a) } // from the corners of a square to the middles of its sides
    if (r) { strip(1 - q, q + 1, r * 4 + 1); strip(q, 1 - q, r * 4 + 2) }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx); return g
}

/** Under the water: everything further off drowns in its colour, and light falls in slanting shafts. */
const UNDER = /* wgsl */`#include behind, air
#if SWELL && COPY && SUN
#include swell, sun
#endif
struct In { position: vec3f }
struct Vary { ray: vec3f, @flat him: f32 }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; let p = in.position.xy; v.ray = (g.toWorld * vec4f((p.x + g.proj[2][0]) / g.proj[0][0], (p.y + g.proj[2][1]) / g.proj[1][1], -1, 0)).xyz;
  v.clip = select(vec4f(2, 2, 2, 1), vec4f(p, 0, 1), m.uEye.x > 0.5); v.him = m.uEye.x - 1.0; return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let l = length(v.ray); let dir = v.ray / l; let deep = max(0.0, m.uSea.x - g.eye.y); let there = behindDepth(screenUv(v.clip)); var far = min(there * l, 1e4); if (dir.y > 0.0) { far = min(far, deep / dir.y); }
  let sky = textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb; let light = sky + g.sunColor * max(g.sunDir.y, 0.0) * 0.35; let up = smoothstep(-0.5, 0.9, dir.y);
  let s = normalize(g.sunDir + vec3f(0, 0.4, 0)); let q = g.eye.xz + dir.xz * 5.0 - s.xz / s.y * (g.eye.y + dir.y * 5.0); let shaft = textureSample(tRip, tRipS, q * 0.035 + m.uTurn * 0.006).a * textureSample(tRip, tRipS, q * 0.061 - m.uTurn * 0.008).a * select(1.0, 0.0, g.air.w > 0.0); // where the air shows light, so does water, with the shadows of what swims in it (render/air.ts)
  let c = mix(m.uDeep, m.uShallow, 0.18 + 0.5 * up) * light * exp(-deep * 0.05) + g.sunColor * m.uShallow * smoothstep(0.28, 0.6, shaft) * 0.16 * up * exp(-deep * 0.12) + airLit(g.eye + dir * far).rgb;
  // Near by it is clear, up to whoever dives, who keeps his colours, and paler right behind him. So one sees him over any bed.
  let reach = max(m.uClear.x * 2.6 + 0.6, v.him * 0.9 /* in a swamp as well he is more than a shape */); let near = far / max(reach, v.him * 1.8); let past = max(far - v.him - 0.4, 0.0) * step(0.2, v.him) / reach; let much = 1.0 - exp(-near * near * 0.7 - past * 1.7); var more = vec3f(0);
  // A soft light from above lies on him as well, more of it where he is far off or the water is thick: brighter towards his upper edge, and no line round him.
  let dim = 0.25 + 0.75 * max(smoothstep(6.0, 14.0, v.him), smoothstep(0.45, 0.9, much));
  if (v.him > 0.2 && abs(there * l - v.him) < 1.5 && there * l * dir.y < deep - 0.08 /* what is over the water has none */) {
    let uv = screenUv(v.clip); let w = 0.012 * g.proj[1][1] / v.him; var edge = 0.0; for (var i = 1; i <= 4; i++) { edge += smoothstep(0.25, 1.2, behindDepth(uv - vec2f(0, w * f32(i) * 0.5)) - there) * 0.25; }
    more = light * mix(m.uShallow, vec3f(1), 0.4) * edge * edge * 0.45 * dim * (1.0 - much) * exp(-deep * 0.12);
  }
#if SWELL && COPY && SUN
  let at = g.eye + dir * far; let down = m.uSea.x - at.y; if (down > 0.05 && far < 40.0 && g.sunDir.y > 0.05) { // the waves above weave a net of light over all that lies here
    let share = lum(g.sunColor) * g.sunDir.y * 0.3; more += behindColor(screenUv(v.clip)) * ((gathered(at.xz, down, m.uSea.z * 1.25, far * 2.0 * g.texel.y / g.proj[1][1]) - 1.0) * sunPlain(at, there) * share / (share + lum(sky)) * smoothstep(0.02, 0.2, down) * exp(-down * 0.14) * (1.0 - much));
  }
#endif
  return vec4f(c * much + more, much);
}`
/** Metres from another water within which the waves of a pool die down. */
const HUSH = 1.5
/** @internal Finds out which square pools touch: a lock and the canal behind it, two basins. Gives the metres of a gap between two of them that were meant to. */
export function meet(w: Water, all: readonly Water[]): { gap: number; other: Water } | undefined {
  let found: { gap: number; other: Water } | undefined; const square = (q: Water) => q.alive && !q.line && !q.round && !q.shore && !q.open; if (!square(w)) return; const [a, b, c, d] = w.bounds
  for (const o of all) {
    if (o === w || !square(o)) continue; const [e, f, g, h] = o.bounds, over = (p: number, q: number, r: number, s: number) => Math.min(q, s) - Math.max(p, r) > 0.5
    for (const [gap, side, across] of [[a - g, 'x', over(b, d, f, h)], [e - c, 'z', over(b, d, f, h)], [b - h, 'y', over(a, c, e, g)], [f - d, 'w', over(a, c, e, g)]] as const) if (across && Math.abs(gap) < 0.06) { w.meets[side] = 1; o.meets[({ x: 'z', z: 'x', y: 'w', w: 'y' } as const)[side]] = 1 } else if (across && gap > 0 && gap < 2.5) found = { gap, other: o }
  }
  return found
}
/** Where its picture lies: at the eye for a sea, else where the mesh is. Its five waves are the sums of Water.height(); the finer ones come from the card (swell.ts), or from a painting where that cannot. */
const WATER = /* wgsl */`#include object, shade, behind
#if BED
#include grid
#endif
#if SWELL
#include swell
#endif
#if VEIL
#include frozen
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
  aFoot: f32,
#endif
}
struct Vary {
  at: vec3f,
  born: vec2f, // where the point is when there are no waves
  @flat who: f32, // which of the eyes looks
  wave: vec4f, // how freely waves run here, 0..1; how far up on one it is, -1..1; whether one breaks here now, 0..1, or has done so a while ago
#if SHORE
  rim: f32,    // metres to the shore
#endif
#if STREAM
  uv: vec2f,
  run: vec4f,  // which way it runs, how steeply it falls, and the seconds the water has been under way
  foot: f32,   // how white a fall has made it, 0..1: that is gone some metres further down
#endif
}
#if ROUND
fn outside(at: vec2f) -> bool { return distance(at, (m.uBox.xy + m.uBox.zw) * 0.5) > (m.uBox.z - m.uBox.x) * 0.5; }
#endif
/// Metres of water over the land.
fn bedDepth(at: vec2f) -> f32 {
#if BED
  return mix(m.uSea.x - groundY(at), 30.0, smoothstep(-9.0, -0.5, landRim(at)));
#else
  return 30.0;
#endif
}
/// The waves that things make, laid out for the i-th eye, at a place: height, slopes along x and z, foam. Close to the eye they are laid out finer; nothing beside its square.
fn madeAt(q: vec2f, i: i32) -> vec4f {
  for (var n = i * 2 + 1; n >= i * 2; n--) { let b = m.uWake[n]; let k = (q - b.xy) * b.z + 0.5; if (b.w > 0.0 && all(k == saturate(k))) { return textureSampleLevel(tWake, tWakeS, k, n, 0); } } return vec4f(0);
}
/// Whoever plays and lies in the water stays in sight: how much of the foam before him goes, and how many metres of water one looks through as if there were less of it.
fn sight(at: vec3f, V: vec3f) -> vec2f {
  var o = vec2f(0); for (var i = 0; i < 4; i++) { let h = m.uHeads[i]; if (h.w <= 0.0) { break; } let to = h.xyz - g.eye; let near = smoothstep(1.3, 0.55, length(cross(to, V)) / h.w) * step(dot(to, V), 0.0); o = max(o, near * vec2f(1, max(h.w - dot(h.xyz - at, V), 0.0))); }
  return o;
}
/// How freely waves run so close to the side of a pool where another water goes on: they die down there.
fn hush(at: vec2f) -> f32 { let r = mix(vec4f(1), smoothstep(vec4f(0), vec4f(${HUSH.toFixed(1)}), vec4f(at - m.uBox.xy, m.uBox.zw - at)), m.uMeets); return r.x * r.y * r.z * r.w; }
#if SEA
/// The net of the open sea: rings around the eye, each with meshes twice as wide as the one within it. Its knots stay where they are in the world while the eye moves, so no wave changes its shape for that; towards its rim every
/// ring slides into the coarser net of the next. From high above the meshes are as much wider as they are further away. c: which knot, and four times its ring, plus 1 or 2 for the strips that close the gap around the ring
/// within, 3 for the outermost rim, which lies on the horizon. cell gets the metres of a mesh there.
fn netAt(c: vec3f, cell: ptr<function, f32>) -> vec3f {
  let high = max(log2(abs(g.eye.y - m.uSea.x) / 5.0), 0.0); let skip = floor(high); let ring = floor(c.z * 0.25); let part = c.z - ring * 4.0; let s = $CELL * exp2(ring + skip); let mid = floor(g.eye.xz / (2.0 * s)) * 2.0; var q = c.xy;
  if (part > 0.5 && part < 2.5) { let o = floor(g.eye.xz / s) - mid; if (part < 1.5) { q.x += select($NET * 0.5, 0.0, o.x > 0.5); } else { q += vec2f(o.x, select($NET * 0.5, 0.0, o.y > 0.5)); } }
  var at = (mid + q) * s; let far = max(abs(at.x - g.eye.x), abs(at.y - g.eye.z)) / s; var k = smoothstep($NET * 0.3, $NET * 0.5 - 2.0, far); if (ring < 0.5) { k = max(k, smoothstep(0.5, 1.0, high - skip)); }
  at -= fract(q * 0.5) * 2.0 * s * k; *cell = s * (1.0 + k); if (part > 2.5) { at = g.eye.xz + (at - g.eye.xz) * 16.0; } return vec3f(at.x, m.uSea.x, at.y);
}
#endif
/// How far off a place is for its waves: 0 where things float on those that carry them, 1 where nobody can tell, and the sea is made of all the waves there are.
fn awayAt(p: vec3f) -> f32 {
#if SWELL > 1
  return smoothstep(4.0, 15.0, distance(p, g.eye) * length(m.uWave[0].xy));
#else
  return 0.0;
#endif
}
@vertex fn corner(in: In) -> Vary {
  var v: Vary; var cell = 0.0;
#if SEA
  var p = netAt(in.position, &cell);
#else
  var p = place(thing(in.slot), in.position);
#endif
#if SHORE
  v.rim = in.aIn;
#endif
  v.born = p.xz; let who = i32(m.uEye.y); v.who = f32(who);
#if STREAM
  p.y += madeAt(p.xz, who).x * (1.0 - smoothstep(0.04, 0.2, fract(in.aFlow.z)));
#if WIDE
  p.y += clamp((distance(p, g.eye) - 80.0) * 0.012, 0.0, 10.0); // far off the land is drawn with fewer corners than its bed has: there it lies above that
#endif
  v.uv = in.uv; v.foot = in.aFoot; v.run = vec4f(in.aFlow.xy, fract(in.aFlow.z), in.aFlow.w); v.wave = vec4f(1, 0, 0, floor(in.aFlow.z) / 64.0);
#else
  let bed = bedDepth(p.xz); var calm = smoothstep(0.0, 0.6 + m.uSea.y * 3.4, bed) * hush(p.xz);
#if VEIL && !LAVA
  calm *= 1.0 - smoothstep(0.25, 0.55, frozenAt(p)); // ice lies still
#endif
  let away = awayAt(p); var d = vec3f(0); var top = 0.0; var turns: array<f32, ${WAVES}>;
  for (var i = 0; i < ${WAVES}; i++) { let w = m.uWave[i]; let l = length(w.xy); let a = dot(w.xy, p.xz) - w.w; turns[i] = a - 0.25; let s = swing(a) * w.z; let y = swing(a - 0.25) * w.z; top += y; d += vec3f(w.xy / l * s, y).xzy * smoothstep(0.42, 0.2, cell * l); }
  v.wave = vec4f(calm, top / max(m.uSea.y, 0.001), 0, 0);
#if SURF
  // A crest that stands high enough breaks, and what it leaves on the water goes slowly: so one asks what stood here some moments ago.
  if (away < 1.0) { for (var j = 0; j < 7; j++) {
    let ago = f32(j) * (0.2 + 0.055 * f32(j)); var y = 0.0; for (var i = 0; i < ${WAVES}; i++) { let w = m.uWave[i]; y += w.z * swing(turns[i] + ago * 0.9991 * sqrt(length(w.xy))); }
    let much = smoothstep(m.uBreak.x, m.uBreak.x + 0.16, y / m.uSea.y) * calm; if (j == 0) { v.wave.z = much; } else { v.wave.w = max(v.wave.w, much * (1.0 - ago / 3.4)); }
  } }
#if BED
  var laps = 1.0 - smoothstep(0.1, 1.1, bed);
#if WIDE // from the air a pixel is deeper than the few centimetres by which the bed of a river lies above the sea near its mouth: there the sea keeps below it
  let far = smoothstep(40.0, 80.0, distance(p, g.eye)) * smoothstep(0.02, 0.12, -bed); laps *= 1.0 - far; p.y -= far * 0.1;
#endif
  p.y += m.uSea.y * 0.2 * (swing(m.uTurn * 0.11 + p.x * 0.013 + p.z * 0.009 - 0.25) * 0.7 + swing(m.uTurn * 0.17 + p.x * 0.021 - p.z * 0.017 - 0.25) * 0.3) * laps; // surf runs up the beach and back
#endif
#endif
  d *= vec3f(0.9, 1, 0.9) * (1.0 - away);
#if SWELL > 1
  let own = strewnHigh($SWELL - 1, p.xz, cell); d.y += mix(clamp(own * 0.35, -0.1 * m.uSea.y, 0.1 * m.uSea.y), own, away); // what carries things is not to be seen anywhere else than it is
#endif
  p += d * calm;
  p.y += madeAt(p.xz, who).x;
#endif
  v.at = p; v.clip = g.viewProj * vec4f(p, 1);
#if SEA
  v.clip.z = max(v.clip.z, v.clip.w * 1e-6); // it goes on beyond whatever else is drawn, up to the horizon
#endif
  return v;
}

#if SHADOW // only its depth is asked for, by what comes after all that is seen through
#if ROUND
@fragment fn paint(v: Vary) { if (outside(v.born)) { discard; } }
#endif
#else
/// Metres straight ahead to what is solid behind a place of the screen. Where that is the sky the water has no end.
fn solidAt(uv: vec2f) -> f32 { let z = behindDepth(uv); return select(z, 1e7, z > g.nearFar.y * 0.97); }
#if !STREAM
/// Which way the thing faces that is seen z metres ahead at a place of the screen. One over the distance is even across a plane, so its slope says it; of two neighbours the one that is more alike belongs to the same thing.
fn faceBehind(uv: vec2f, z: f32) -> vec3f {
  let w = 1.0 / z; let x = vec2f(g.texel.x, 0); let y = vec2f(0, g.texel.y); let a = vec2f(w - 1.0 / behindDepth(uv - x), 1.0 / behindDepth(uv + x) - w); let b = vec2f(w - 1.0 / behindDepth(uv - y), 1.0 / behindDepth(uv + y) - w);
  let lens = vec2f(2, -2) / vec2f(g.proj[0][0], g.proj[1][1]); let e = vec2f(select(a.x, a.y, abs(a.y) < abs(a.x)), select(b.x, b.y, abs(b.y) < abs(b.x))) / (g.texel * lens);
  return -normalize((g.toWorld * vec4f(e, dot(e, (uv - 0.5) * lens + g.proj[2].xy / vec2f(g.proj[0][0], g.proj[1][1])) - w, 0)).xyz);
}
#if BED
/// Does a slope go on uphill for so many metres as it is where one sees it? The bevelled edge of a step does not.
fn goesOn(on: vec3f, uphill: vec2f, far: f32, tilt: f32) -> bool {
  let way = uphill * (far / max(length(uphill), 1e-4)); let end = on + vec3f(way.x, far * tilt, way.y); let c = g.viewProj * vec4f(end, 1); let e = vec2f(c.x, -c.y) / c.w * 0.5 + 0.5; let z = dot(end - g.eye, g.look); let there = behindDepth(e);
  return any(e != saturate(e)) || select(end.y + g.look.y * (there - z), g.eye.y + (end.y - g.eye.y) * there / z, g.persp > 0.5) > on.y + far * tilt * 0.6;
}
#endif
#endif
/// Small ripples from a painting at a place: their slope, and the lace of foam. small: how much smaller than on a lake.
fn ripple(q: vec2f, small: f32) -> vec3f {
  let a = textureSample(tRip, tRipS, q * 0.11 * small + m.uScroll.xy); let b = textureSample(tRip, tRipS, vec2f(q.y, -q.x) * 0.19 * small - m.uScroll.zw); let c = textureSample(tRip, tRipS, q * 0.031 * small - m.uScroll.yx);
  return vec3f(a.rg + b.rg + (c.rg - 0.5) * 0.9 - 1.0, (a.b + b.b) * 0.6);
}
/// How foam covers a spot that it holds on to so long (order, 0..1: see frothMap()) where so much of it is left (0..1): closed at first, then a net with ever larger holes, at last threads. From afar (blur 1) only the share counts.
fn froth(left: f32, order: f32, blur: f32) -> f32 { return saturate((left - order) / mix(0.12, 1.0, blur) + 0.5) * smoothstep(0.0, 0.05, left); }
/// What the sun throws to the eye off a surface whose slopes scatter around one another: slope is the mean of what a pixel shows, spread the mean square of what it does not. After Ross, Dion and Potvin.
fn sparkle(slope: vec2f, spread: f32, V: vec3f) -> f32 {
  let h = normalize(g.sunDir + V); let y = max(h.y, 0.05); let d = -h.xz / y - slope; let one = spread * 0.5; let low = max(V.y, 0.0) / sqrt(max(1.0 - V.y * V.y, 1e-4) * spread); let hid = select((1.0 - low * (1.259 - 0.396 * low)) / (low * (3.535 + 2.181 * low) + 1e-3), 0.0, low > 1.6);
  return exp(-dot(d, d) / (2.0 * one)) / (2.0 * PI * one) * (0.02 + 0.98 * pow5(1.0 - saturate(dot(h, V)))) / (4.0 * y * y * y * y * max(V.y, 1e-3) * (1.0 + hid));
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
  let ex = dpdx(v.born); let ey = dpdy(v.born); let grain = max(length(ex), length(ey)); // metres of water in a pixel

  // the small waves: their slope, and the mean square of all slopes that are too fine for a pixel
  var lace = 0.0; var order = 1.0; var patchy = 1.0; var current = 0.0; var lost = 0.0; var foam = 0.0; let away = awayAt(v.at);
#if ICE
  let ia = textureSample(tRip, tRipS, q * 0.037); let ib = textureSample(tRip, tRipS, vec2f(q.y, -q.x) * 0.16 + 0.4); let ic = textureSample(tRip, tRipS, q * 0.019 + 0.7); let r = (ia.rg - 0.5) * 0.1 + (ib.rg - 0.5) * 0.07; var fine = r * calmFar;
#elif STREAM
  let along = v.run.w * m.uFlow.y - time * m.uFlow.x; var r = ripple(vec2f((v.uv.x - 0.5) * 5.0, along), 1.6); lace = textureSample(tRip, tRipS, vec2f((v.uv.x - 0.5) * 0.8, along * 0.095)).b; r = vec3f(v.run.x * r.y - v.run.y * r.x, v.run.x * r.x + v.run.y * r.y, 0); var fine = r.xy * m.uSea.z * 0.34 * calmFar;
#else
#if RUNS
  let run = (textureSampleLevel(tFlow, tFlowS, gridUv(q), 0).rg * 255.0 - 128.0) / 127.0 * m.uFlow.x;
#else
  let run = m.uFlow;
#endif
  current = length(run); let p1 = fract(time * 0.25); let p2 = fract(p1 + 0.5); // where it runs, two copies are carried along, one fading in while the other is taken back
#if SWELL
  let gust = 0.55 + 0.9 * textureSampleLevel(cloudMap, softAll, v.born * 0.0016 - g.wind.xy * time * 0.0035, 0).g; let free = 0.4 + 0.6 * v.wave.x; var one: vec4f;
#if SWELL > 1
  if (current < 0.03) { one = squareAt(0, v.born, ex, ey); }
#else // where nothing larger lies over it one would see that it repeats
  if (current < 0.03) { one = strewnAt(0, v.born, ex, ey); }
#endif
  else { one = mix(squareAt(0, v.born - run * p1 * 4.0, ex, ey), squareAt(0, v.born - run * p2 * 4.0 + 7.3, ex, ey), abs(p1 * 2.0 - 1.0)); }
  patchy = smoothstep(0.7, 1.05, gust + 0.25 * g.wind.z - 0.1); let k1 = m.uSea.z * 1.25 * gust * free; var fine = one.xy * k1; lost = max(one.z - dot(one.xy, one.xy), 0.0) * k1 * k1;
#if SURF // small ones break on the backs of large ones
  let rides = smoothstep(0.1, 0.65, v.wave.y) * (1.0 - away); foam = one.w * gust * 0.5 * rides;
#endif
#if SWELL > 2
  { let s = squareAt(1, v.born, ex, ey); let k = free * (0.75 + 0.25 * gust); fine += s.xy * k; lost += max(s.z - dot(s.xy, s.xy), 0.0) * k * k;
#if SURF
    foam = max(foam, s.w * rides);
#endif
  }
#endif
#if SWELL > 1
  { let s = strewnAt($SWELL - 1, v.born, ex, ey); let k = v.wave.x * mix(0.35, 1.0, away); fine += s.xy * k; lost += max(s.z - dot(s.xy, s.xy), 0.0) * k * k;
#if SURF
    foam = max(foam, s.w * away * v.wave.x * min(gust, 1.0));
#endif
  }
#endif
  let r = one.xy * 4.0; let mark = textureSample(tFroth, tFrothS, v.born * 0.13); order = mark.r; let wide = normalize(m.uWave[0].xy) * 0.027; let broad = textureSample(tFroth, tFrothS, vec2f(dot(v.born, wide) * 0.45, dot(v.born, vec2f(-wide.y, wide.x)))).r;
#else
  var r: vec3f;
#if !RUNS
  if (current < 0.03) { r = ripple(q, 1.0); } else
#endif
  { r = mix(ripple(q - run * p1 * 4.0, 1.3), ripple(q - run * p2 * 4.0 + 7.3, 1.3), abs(p1 * 2.0 - 1.0)); }
  lace = r.z; order = 1.0 - lace; var fine = r.xy * m.uSea.z * 0.34 * calmFar; lost = pow2(m.uSea.z * 0.07) * (1.0 - calmFar * calmFar);
#endif
#endif
  var bed = bedDepth(q); var sd = 1e3; var rise = 0.4; var known = 1.0; // depth over the land, metres to the shore along the surface, how steeply the land goes down, and how surely there is a shore at all: not towards the rim of the land, and not over a level floor
#if !STREAM
  bed += v.at.y - m.uSea.x;
#if BED
  let slant = landSlope(q).xy; let gs = length(slant); rise = clamp(gs / sqrt(max(0.05, 1.0 - gs * gs)), 0.14, 1.2); let toRim = landRim(q); let strange = smoothstep(-9.0, -0.5, toRim); let sinks = smoothstep(-26.0, -4.0, toRim); sd = mix(bed / rise, 1e3, strange); known = smoothstep(-9.0, -24.0, toRim) * smoothstep(0.02, 0.07, gs); bed += sinks * max(bed - 1.2, 0.0) * 8.0; // the sea floor drops towards the rim of the land
#if !SURF
  fine += slant / max(gs, 0.02) * sin(sd * 6.5 + time * 1.702743 + r.x * 2.5) * 0.055 * exp(-sd * 0.5) * smoothstep(0.0, 0.4, sd) * m.uSea.z * calmFar; // small rings run along the shore of still water
#endif
#endif
#endif
  let made = madeAt(q, i32(v.who + 0.5)); if (made.w < -0.5) { discard; } fine += made.yz; var churned = max(made.w, 0.0); // there is none in a boat
  let sails = m.uWake[8]; if (sails.w > 0.5) { // trails behind ships: beyond the square before the eye all of them, within it those that lie where there are no waves
    let k = (q - sails.xy) * sails.z + 0.5; let wide = m.uWake[i32(v.who + 0.5) * 2]; let n = abs((q - wide.xy) * wide.z); let out = select(1.0, smoothstep(0.42, 0.5, max(n.x, n.y)), wide.w > 0.0); let rim = min(k, 1.0 - k); let t = textureSampleLevel(tWake, tWakeS, k, i32(sails.w) - 1, 0).xy; churned = max(churned, max(t.y, t.x * out) * smoothstep(0.0, 0.06, min(rim.x, rim.y)));
  }
  // How sharply the waves that something has made bend here, below 0 on their crests. A crest catches the light, and gathers it on the floor of a pool. Only close by, where they are laid out finely.
  let layer = i32(v.who + 0.5) * 2 + 1; let close = m.uWake[layer]; let nu = (q - close.xy) * close.z; let brink = max(abs(nu.x), abs(nu.y)); var bend = 0.0;
  if (close.w > 0.0 && brink < 0.5) {
    let a = nu + 0.5; let e = vec2f(0.13 * close.z, 0); bend = (textureSampleLevel(tWake, tWakeS, a + e, layer, 0).y - textureSampleLevel(tWake, tWakeS, a - e, layer, 0).y + textureSampleLevel(tWake, tWakeS, a + e.yx, layer, 0).z - textureSampleLevel(tWake, tWakeS, a - e.yx, layer, 0).z) * 3.85 * smoothstep(0.5, 0.4, brink);
  }
  if (g.rain > 0.01) { // rings where drops fall
    lost += 0.006 * g.rain; if (dist < 42.0) { for (var i = 0; i < 3; i++) {
      let p = q * (1.2 + f32(i) * 0.6) + f32(i) * 17.3; let h = fract(sin(dot(floor(p), vec2f(12.9898, 78.233))) * 43758.5453); let t = time * 1.2 + h; let k = fract(t); let h2 = fract(h * 97.31 + floor(t) * 0.618);
      let d = fract(p) - 0.5 - (vec2f(h2, fract(h2 * 57.7)) - 0.5) * 0.5; let l = length(d); let w = l - k * 0.42; fine += d / max(l, 1e-3) * sin(w * 52.0) * smoothstep(0.09, 0.0, abs(w)) * (1.0 - k) * g.rain * 0.5 * smoothstep(42.0, 10.0, dist);
    } }
  }

  // which way it faces: the waves that carry things are worked out for every pixel, less those it is too large for
#if STREAM
#if WIDE
  let steep = smoothstep(0.62, 0.8, v.run.z); let down = 0.7 * v.run.z / max(1.0 - v.run.z, 0.05); let plain = vec3f(v.run.x * down, 1, v.run.y * down); // how much of a fall it is: down most of a mountain side it only tumbles
#else
  let steep = v.run.z; let plain = vec3f(v.run.x * steep * 1.6, 1.0 - 0.92 * steep, v.run.y * steep * 1.6);
#endif
  let up = 1.0; let seen = select(-1.0, 1.0, dot(plain, V) > 0.0); let face = normalize(plain) * seen; let N = normalize(plain + vec3f(-fine.x, fine.y * steep, -fine.y)) * seen; // a fall is seen from behind as well
#else
  let face = vec3f(0, 1, 0); let up = select(-1.0, 1.0, front || g.eye.y > v.at.y + 0.2); var wave = vec2f(0); var width = 1.0; // of what lies there: narrow on crests, for the water is drawn together under them
  var born = v.born; var much = 1.0;
#if SEA && !(SWELL > 1) // far off one sees that so few waves repeat, and on a weak device nothing finer takes over there: they bend, and come in gusts
  { let off = smoothstep(3.0, 14.0, dist * length(m.uWave[0].xy)); if (off > 0.0) {
    let one = textureSampleLevel(cloudMap, softAll, v.born * 0.0031, 0).gb; let two = textureSampleLevel(cloudMap, softAll, v.born.yx * 0.0009 + 0.3, 0).gb; let gust = textureSampleLevel(cloudMap, softAll, v.born * 0.0013 - g.wind.xy * time * 0.0035, 0).g;
    born += ((one - 0.5) * 9.0 + (two - 0.5) * 70.0) * off; much = mix(1.0, saturate(0.9 * gust), off);
  } }
#endif
  for (var i = 0; i < ${WAVES}; i++) {
    let w = m.uWave[i]; let t = dot(w.xy, born) - w.w; let per = vec2f(dot(w.xy, ex), dot(w.xy, ey)); let shows = exp(-9.0 * dot(per, per)) * much; let k = w.z * 6.2832 * v.wave.x * (1.0 - away); let l = length(w.xy);
    wave += w.xy * (k * shows * swing(t)); width -= 0.9 * k * shows * l * swing(t - 0.25); lost += 0.5 * k * k * l * l * (1.0 - shows * shows);
  }
  wave /= max(width, 0.5); let N = normalize(vec3f(-wave - fine, 1).xzy) * up;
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
#if SWELL > 1 && SUN
  var clouds = cloudAt(q); if (g.cover.z > 0.0 && away > 0.0) { clouds = mix(clouds, cloudsAt(q), away); } // seen from the air the shadows of clouds must not repeat, either
#elif SUN
  let clouds = cloudAt(q);
#endif
#if !SUN
  let lit = 0.0;
#elif COPY
  let lit = mean(sunAt(v.at + vec3f(N.x, 0, N.z) * 0.15, face, face, ahead, px), px, ahead * 2.0 * g.texel.y / g.proj[1][1]) * clouds; // shadows as soft as they are beside it
#else
  let lit = sunPlain(v.at + vec3f(N.x, 0, N.z) * 0.15, ahead) * clouds;
#endif
#if ICE
  let sun = g.sunColor * max(g.sunDir.y, 0.0) * lit;
#else // under a shadow comes light that went in beside it
  let sun = g.sunColor * max(g.sunDir.y, 0.0) * (0.45 + 0.55 * lit);
#endif
  lost += 0.0012; let rough = clamp(sqrt(sqrt(lost)), 0.17, 0.6); 
#if STREAM
  let open = normalize(vec3f(face.x, abs(face.y), face.z)); // a fall is lit from the side
#else
  let open = vec3f(0, 1, 0);
#endif
  let sky = textureSampleLevel(envMap, soft, open, g.env.y).rgb * 0.95; var light = sky + sun * 0.3; var glimmer = vec3f(0); let sharp = normalize(vec3f(N.x * 1.4, N.y, N.z * 1.4));
#if !GLOWS // what shines by itself is not lit by the lamp that stands for its shine
  let near = lampCount(v.clip, ahead); for (var i = 0u; i < near.y; i++) { var to: vec3f; let c = lampLight(lampAt(near.x + i), v.at, N, &to); if (max3(c) <= 0.0) { continue; } let nl = saturate(dot(sharp, to)); light += c * nl * 0.3; glimmer += c * nl * glint(sharp, V, to, rough, vec3f(0.02)); }
#endif
  let suv = screenUv(v.clip); var beyond = solidAt(suv); let ray = dist / ahead; let straight = max(0.0, (beyond - ahead) * ray); var thick = straight; // metres of water that the eye looks through
#if !STREAM
  let on = v.at - V * straight; // what it sees there
#if BED
  let own = smoothstep(0.03, 0.06, (on.y - groundY(on.xz)) / (1.0 + dist * 0.12)); // is it something that is not of the land? Far off that is drawn a little lower than it is
#else
  let own = 1.0;
#endif
  var slab = vec3f(0, 1, 0); if (own > 0.0) { slab = faceBehind(suv, beyond); } let flat = smoothstep(0.35, 0.7, slab.y); // is it a floor, or a wall or the belly of a ship?
#endif
#if COPY
  let bent = (g.view * vec4f(N.x - made.y, 0, N.z - made.z, 0)).xy * vec2f(1, -1) * 0.07 * min(thick, 1.6) / (1.0 + ahead * 0.08); var ruv = clamp(suv + bent, vec2f(0.002), vec2f(0.998)); let there = solidAt(ruv); if (there < ahead) { ruv = suv; } else { beyond = there; }
  thick = mix(thick, max(0.0, (beyond - ahead) * ray), 0.7);
#endif
#if BED && SEA
  thick += sinks * max(straight * V.y - 1.2, 0.0) * 8.0 / max(V.y, 0.2) + strange * 200.0 * smoothstep(420.0, 950.0, length(q - m.uGridAt)); // around it only the shores of hills far off are shallow: their feet end somewhere, and would be seen to do so from the air
#endif
  var alpha = smoothstep(0.0, 0.22, thick + dist * 0.002);
  // how deep that lies, and how deep the water is altogether: a bed makes it bright, a post or the side of a ship does not. Both in lengths of sight
#if STREAM
  if (seen < 0.0 || steep > 0.3) { thick = min(thick, 0.5); } let deep = thick * abs(V.y) / m.uClear.x; let column = deep; // a fall is a thin sheet, and so is what hangs over its edge
#elif BED
  let deep = max(min(bed, thick * max(V.y, 0.25) + 0.02), 0.0) / m.uClear.x; let column = mix(deep, max(bed, 0.0) / m.uClear.x, own * (1.0 - strange));
#else
  let deep = max(thick * max(V.y, 0.25) + 0.02, 0.0) / m.uClear.x;
#if SEA
  let column = mix(4.0, deep, flat);
#else
  let column = deep * mix(2.5, 1.0, flat);
#endif
#endif
  let depths = mix(m.uDeep, lum(m.uDeep) * vec3f(0.75, 1.05, 1.0), m.uBreak.y); let shallows = mix(m.uShallow, lum(m.uShallow) * vec3f(0.86, 1.03, 0.95), m.uBreak.y * 0.9); // a stirred up sea is grey
  let heed = sight(v.at, V); let murky = 1.0 - 0.6 * min(heed.y / max(thick, 0.01), 1.0); let see = exp(-thick * murky / m.uClear.x); let tint = mix(vec3f(1), shallows * 1.5 + 0.12, 0.8 * (1.0 - see * see)) * exp(-deep * 0.55 * murky) * see;
  let shine = shallows * g.sunColor * lit * pow4(max(0.0, dot(V, -normalize(vec3f(g.sunDir.x, 0.12, g.sunDir.z))))) * clamp(v.wave.y * 0.5 + 0.35, 0.0, 1.0) * m.uSea.y * 0.35 * (1.0 - away); // light shines through the backs of the waves
  let body = mix(depths, shallows, exp(-column * 1.1) * 0.7) * (light + g.sunColor * (lit * 0.3 * (saturate(dot(N, g.sunDir)) - max(g.sunDir.y, 0.0)))) * 0.82 + shine; // more light gets in on the sides that face the sun
  var show = 0.0; // how much of what is really behind it still has to come through: nothing where its picture, bent, is part of the colour already
  let gathers = mix(1.0, 1.0 / clamp(1.0 + bend * (0.45 + 0.5 * min(thick * max(V.y, 0.2), 1.5)), 0.64, 1.35), lit);
#if COPY
  var under = behindColor(ruv);
#if SWELL && SUN
  if (thick < 40.0 && g.sunDir.y > 0.05) { // what lies there is lit by the sun through the waves
    let bottom = v.at - V * thick; let down = max(v.at.y - bottom.y, 0.0); let share = lum(g.sunColor) * g.sunDir.y * 0.3; under *= max(1.0 + (gathered(bottom.xz, down, k1, grain) - 1.0) * sunPlain(bottom, dot(bottom - g.eye, g.look)) * share / (share + lum(sky)) * smoothstep(0.02, 0.2, down) * exp(-down * 0.14), 0.0);
  }
#endif
  var col = body * (1.0 - see) + under * tint * gathers;
#else
  var col = body * (1.0 - see); show = min(lum(tint) * gathers, 1.0);
#endif

#if ICE // clouded depths, white cracks, and snow blown over it that the ground below lends its light and shade
  let some = smoothstep(0.4, 0.62, ic.a); let crack = smoothstep(0.72, 1.0, ia.b) * mix(0.12, 0.62, some) + smoothstep(0.8, 1.0, ib.b) * 0.14 * some + smoothstep(0.62, 0.9, ia.a * 0.6 + ib.a * 0.5) * 0.22; var drift = smoothstep(0.52, 0.74, ic.a * 0.75 + ib.a * 0.3);
#if SHORE || STREAM // it lies thickest along the banks: metres to them, and how small the water is
#if SHORE
  let rim = v.rim; let small = min(1.0, (m.uBox.z - m.uBox.x) * 0.1);
#else
  let rim = (m.uBox.y - abs(v.uv.x - 0.5) * m.uBox.x) * v.wave.w; let small = min(1.0, m.uBox.y * 0.2);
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

  // The mirror of the sky and, where the device can, of the shore. At a flat angle one sees the sides of waves that lean towards the eye: so the far sea shows the sky high up and is darker than the rim of it, and it mirrors less than a level one would.
  let flatly = length(V.xz); let leans = lost * 0.5 / (V.y / max(flatly, 1e-3) + 0.8 * sqrt(lost * 0.5) + 1e-3); var way = reflect(-V, normalize(N + vec3f(V.x, 0, V.z) / max(flatly, 1e-3) * leans)); let sees = smoothstep(-0.32, -0.04, way.y); /* on the back of a steep wave the mirror looks down, and there is water again and no sky */ way = normalize(vec3f(way.x, abs(way.y) + 0.01, way.z)); var mir = mirror(way, rough);
#if MIRROR == 3 && SHINE
  let shown = mirrored(v.at, V, normalize(mix(face, N, 0.85)), face, clamp(rough * 0.6, 0.06, 0.4), 1.0, px); mir = mir * (1.0 - shown.a) + shown.rgb;
#elif MIRROR == 1
  let shown = reflected(v.at, way, dist, px); mir = mix(mir, shown.rgb, shown.a);
#elif MIRROR == 2 // a ripple that leans towards the eye shows what stands higher, one that leans aside what stands beside it; and none is so flat that it shows one place alone
  let lean = vec2f(dot(N.xz, g.toWorld[0].xz) * V.y, dot(N.xz, V.xz) / max(length(V.xz), 0.05)) * vec2f(g.proj[0][0], g.proj[1][1]) * 0.85; var shown = vec4f(0);
  for (var i = 0; i < 3; i++) { shown += textureSample(tMirror, tMirrorS, suv + lean * (0.55 + 0.45 * f32(i))); } mir = mix(mir, shown.rgb / max(shown.a, 1e-3), shown.a / 3.0);
#endif
  let scatter = sqrt(lost); let F = (0.02 + 0.98 * pow(saturate(1.0 - max(dot(N, V), 0.02)), 5.0 * exp(-2.69 * scatter)) / (1.0 + 22.7 * scatter * sqrt(scatter))) * m.uClear.y * sees; col = mix(col, mir, F); show *= 1.0 - F; // after Bruneton
  var spark = vec3f(0);
#if SUN
  spark = g.sunColor * (lit * step(0.0, g.sunDir.y) * min(sparkle(-N.xz / max(N.y, 0.1), lost, V), 9.0));
#endif
  col += (spark + glimmer) * m.uClear.y; // the sun breaks into sparks
#if !STREAM && !ICE // from straight above neither mirror nor sun tells a ring from still water: there its sides are shaded, as those of hills are on a map
  let above = smoothstep(0.55, 0.92, V.y); if (above > 0.0) { let hill = clamp(-dot(made.yz, normalize(g.sunDir.xz + g.toWorld[1].xz * 0.8 - g.toWorld[0].xz * 0.5 + 1e-4)) * 2.2, -0.6, 1.0) * above; col = col * (1.0 + hill * 0.55) + sky * max(hill, 0.0) * 0.16; }
#endif

  // foam at the shore, around things and on the crests
  if (m.uSea.w > 0.0) {
    var spread = 0.92; var whole = 0.0; var strand = 1.0;
#if STREAM
    let side = abs(v.uv.x * 2.0 - 1.0); let fall = steep; foam = smoothstep(0.62, 0.95, textureSample(tRip, tRipS, vec2f(v.uv.x * 1.3 + 0.3, v.uv.y * 0.05 - time * 0.06)).a + pow4(side) * 0.22 + fall * 0.4) * (0.1 + 0.6 * smoothstep(0.03, 0.3, fall));
    let across = (v.uv.x - 0.5) * m.uBox.x; let s1 = textureSample(tRip, tRipS, vec2f(across * 0.17 + 0.1, v.uv.y * 0.021 - time * 0.24)).a; let s2 = textureSample(tRip, tRipS, vec2f(across * 0.43 + 0.4, v.uv.y * 0.043 - time * 0.5)).a; let s3 = textureSample(tRip, tRipS, vec2f(across * 1.1, v.uv.y * 0.09 - time * 1.0)).a; // it comes down in strands, which outrun each other
    strand = smoothstep(0.36, 0.72, s1 * 0.4 + s2 * 0.36 + s3 * 0.26); foam = max(foam, smoothstep(0.2, 0.0, thick * V.y) * smoothstep(0.3, 0.7, lace) * (0.3 + 0.7 * smoothstep(0.05, 0.4, fall))); foam = mix(foam, 0.12 + 1.05 * strand + 0.4 * smoothstep(0.6, 1.0, side), smoothstep(0.25, 0.7, fall));
    if (v.foot > 0.01) { let a = textureSampleGrad(tRip, tRipS, v.at.xz * 0.24 - v.run.xy * time * 0.21, ex * 0.24, ey * 0.24); let b = textureSampleGrad(tRip, tRipS, v.at.zx * 0.41 + v.run.xy * time * 0.13, ex.yx * 0.41, ey.yx * 0.41); foam = max(foam, smoothstep(0.62, 0.4, a.a * 0.5 + b.a * 0.4 + 0.8 * (1.0 - v.foot) - 0.3 * max(a.b, b.b)) * smoothstep(0.0, 0.3, v.foot)); } // and boils up at its foot
#if WIDE // white where it is torn over stones, which stay where they are
    let rush = smoothstep(0.08, 0.42, v.run.z) * (1.0 - steep); let torn = textureSample(tRip, tRipS, vec2f(across * 0.3 + 0.7, v.uv.y * 0.13 - time * 0.55)).a * 0.45 + textureSample(tRip, tRipS, vec2f(across * 0.12 + 0.2, v.uv.y * 0.045 - time * 0.19)).a * 0.35 + textureSample(tRip, tRipS, v.at.xz * 0.09).a * 0.3; foam = max(foam, smoothstep(0.5, 0.74, torn + pow4(side) * 0.1 + smoothstep(0.4, 0.62, v.run.z) * 0.12 - (1.0 - rush) * 0.22) * smoothstep(0.0, 0.25, rush) * 0.9);
#endif
#else
    let depth = v.at.y - on.y;
#if BED // a floor or a road that comes up out of the water has a shore of its own, what stands in it a rim of foam
    if (own > 0.5) { let tilt = sqrt(1.0 - slab.y * slab.y) / max(abs(slab.y), 0.05); let far = depth / max(tilt, 0.14); if (flat > 0.5 && tilt > 0.04 && far < sd && goesOn(on, -slab.xz, min(far, max(0.3, beyond * 0.02)), tilt)) { sd = far; known = 1.0; } bed = mix(30.0, depth, flat); } else if (bed < 0.0) { sd = depth / rise; }
#else
    sd = select(1e3, depth * 2.5, flat > 0.5); bed = select(30.0, depth, flat > 0.5);
#endif
    let u = sd + (r.x - r.y) * 0.22;
#if SWELL // what is seen from further away is drawn out along the wind in larger strands
    let further = smoothstep(0.06, 0.3, grain); order = mix(order + (broad - 0.5) * 0.35, broad, further); let blur = mix(smoothstep(0.03, 0.4, grain), smoothstep(0.4, 4.0, grain), further);
#else
    let blur = smoothstep(0.04, 0.5, grain);
#endif
#if SURF // the edge of the swash, lace that dissolves behind it, breakers that roll in one after the other, and crests that break further out
    let surf = smoothstep(0.03, 0.45, m.uSea.y); let reach = max(1.0, m.uSea.y * 2.0); /* high waves break further out */ let edge = smoothstep(0.6, 0.05, u); let trail = smoothstep(3.0 + 2.5 * reach, 0.4, u); let roll = fract(u * 0.085 + time * 0.1 + r.x * 0.04); let breaks = smoothstep(0.7, 0.96, roll) * smoothstep(1.0, 0.985, roll) * smoothstep(30.0 * reach, 9.0 * reach, u) * smoothstep(1.5, 5.0, u) * known * smoothstep(1.0 + m.uSea.y * 3.0, 0.5 + m.uSea.y * 1.5, bed); // where it is hardly deeper than they are high
    foam = max(max(foam, edge * surf), max(max(trail * trail * 0.55, breaks * 0.8 * surf) * surf, max(v.wave.z, v.wave.w * 0.62) * (1.0 - away) * patchy * smoothstep(0.12, 0.35, m.uSea.y)));
#else // still water: a thin bright lip, broken here and there
    foam = max(foam, max(smoothstep(0.22, 0.02, u) * 0.44, smoothstep(1.6, 0.3, u) * 0.25 * smoothstep(0.3, 1.0, current)));
#endif
    if (own > 0.5 && straight < 2.0) { let rim = abs(dot(v.at - on, slab)) / max(length(slab.xz), 0.05); foam = max(foam, smoothstep(0.24 + grain, 0.02, rim) * (1.0 - flat) * smoothstep(0.2, 0.7, bed) * (0.4 + 0.5 * smoothstep(0.02, 0.2, m.uSea.y))); } // metres along the surface to where that thing comes out of it
    whole = max(foam, churned) * (1.0 - 0.65 * heed.x);
#if SWELL // right before the eye it falls into finer threads and smaller bubbles, and one sees through it
    let close = smoothstep(0.035, 0.006, grain); var bubbles = mark; if (close * whole > 0.001) { bubbles = mix(mark, textureSampleGrad(tFroth, tFrothS, v.born.yx * 0.71 + 0.37, ex.yx * 0.71, ey.yx * 0.71), close * 0.75); order += (bubbles.r - mark.r) * 0.6; }
#endif
    foam = froth(whole, order, blur);
#endif
    foam = clamp(foam * m.uSea.w, 0.0, 1.0); var puff = N;
#if SWELL // it lies on the water like a thin skin of snow, with bubbles in it and a rim that catches the light, and air is stirred into the water under it
    puff = normalize(N + vec3f(bubbles.b - 0.5, 0, bubbles.a - 0.5) * (2.4 * (1.0 - further))); foam *= 1.0 - (1.0 - further) * ((0.25 + 0.25 * close) * (1.0 - bubbles.g) + 0.4 * smoothstep(0.3, 0.95, order)) /* marbled, also where it is closed */ - 0.2 * close * (1.0 - whole); col = mix(col, (mix(m.uDeep, m.uShallow, 0.35) + 0.08) * light, whole * 0.45 * (1.0 - further) * m.uSea.w * (1.0 - foam));
#endif
#if STREAM
    strand = mix(1.0, 0.8 + 0.65 * strand, steep);
#endif
    let white = strand * (sky + g.sunColor * (lit * saturate(dot(puff, g.sunDir)) * 0.318) + (light - sky - sun * 0.3)) * mix(vec3f(0.9, 0.93, 0.93), m.uShallow * 1.4 + 0.3, step(0.001, m.uClear.z) * 0.8);
    col = mix(col, white, foam * spread); show *= 1.0 - foam * spread; alpha = max(alpha, foam * smoothstep(0.0, 0.05, thick));
  }
#if STREAM
  alpha *= mix(1.0, smoothstep(1.0, 0.72, abs(v.uv.x * 2.0 - 1.0) + (lace - 0.4) * 0.5), smoothstep(0.3, 0.8, steep)); // a fall frays at its sides
  { let out = saturate(-v.foot); alpha *= (1.0 - smoothstep(0.0, 1.0, out)) * mix(1.0, smoothstep(1.0, 0.5, abs(v.uv.x * 2.0 - 1.0)), smoothstep(0.0, 0.3, out)); } // where it runs out into the sea that takes over, from its sides too
#endif
#if GLOWS
  let bubble = smoothstep(0.55, 0.9, textureSample(tRip, tRipS, q * 0.07 + m.uScroll.xy * 0.4).a); col += m.uGlowCol * m.uClear.z * (0.35 + bubble * 0.9) * (0.85 + 0.15 * sin(time * 1.3 + q.x * 0.4));
#endif
#if VEIL && !ICE
  { let there = onWater(vec4f(col, 1), v.at, light, px, dist * 2.0 * g.texel.y / g.proj[1][1]); col = mix(there.rgb, mir, F * there.a * 0.5); alpha = mix(alpha, 1.0, there.a * smoothstep(-0.02, 0.05, thick)); show *= 1.0 - there.a; }
#endif
  return vec4f(mix(col, air.rgb, air.a) * alpha, alpha * (1.0 - show * (1.0 - air.a)));
#endif
}
#endif`
