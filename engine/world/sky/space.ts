// Deep space: clouds of gas with colours of their own, a near star, a black hole, a belt of rocks, and dust that shows how fast you fly.
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, Vector3 } from 'three'
import { check, fail, pickNamed } from '../../core/errors'
import { Rng, toColor, type Tint } from '../../core/math'
import type { Sheet } from '../../gpu/pictures'
import { Shader } from '../../gpu/shader'
import type { Eye } from '../../render/eyes'
import { dotted } from './heavens'

export type SpaceName = 'ember' | 'lagoon' | 'orchid' | 'abyss' | 'aurora' | 'forge' | 'frost' | 'dusk'
export interface StarOptions {
  /** How wide it looks, in radians. Default 0.22; the real sun is 0.01. */
  size?: number
  color?: Tint
  /** Where it stands, in radians: 0 is along +Z. All light comes from there. */
  yaw?: number
  /** How high, in radians. */
  pitch?: number
}
export interface HoleOptions {
  /** How wide its shadow looks, in radians. Default 0.16; the glowing disc is five times as wide. */
  size?: number
  /** Colour of the disc of hot gas. */
  color?: Tint
  /** Where it stands, in radians: 0 is along +Z. */
  yaw?: number
  /** How high, in radians. */
  pitch?: number
  /** How far its disc is tipped, in radians. Default 0.2: seen almost from the edge. */
  tilt?: number
}
export interface SpaceOptions {
  /** A ready-made sky to start from. Without one, the seed picks one for you. */
  name?: SpaceName
  /** One to three colours of the gas: the wide clouds, their other half, and the hot folds. */
  gas?: Tint | Tint[]
  /** How much of the sky the gas fills, 0 to 1. Default 0.5. */
  density?: number
  /** Dark lanes of dust in front of it, 0 to 1. Default 0.5. */
  dust?: number
  /** Brightness of the gas; 1 is normal. */
  glow?: number
  /** A star so near that it shows a disc and flares. It becomes the sun of the scene. */
  star?: boolean | StarOptions
  /** A black hole that bends the sky around it. */
  hole?: boolean | HoleOptions
  /** A belt of far rocks across the sky. Rocks to fly between: g.asteroids. */
  belt?: boolean
  /** Specks that rush past and show how fast you fly: 1 is normal, 0 none. */
  specks?: number
  /** Another number, other clouds. Default the seed of the game. */
  seed?: number | string
}
type Look = Required<Pick<SpaceOptions, 'density' | 'dust' | 'glow'>> & { gas: string[]; star: string; /** Light of the sun. */ light: string }
export const SKIES: Record<SpaceName, Look> = {
  ember: { gas: ['#a3160c', '#ff6a1f', '#ffd9a0'], density: 0.6, dust: 0.75, glow: 1, star: '#ff9a4a', light: '#ffe2c4' },
  lagoon: { gas: ['#0a5c78', '#1fd1b0', '#fff0c2'], density: 0.55, dust: 0.55, glow: 0.95, star: '#fff3d6', light: '#fff4e4' },
  orchid: { gas: ['#5a1a9c', '#ff3f9a', '#ffd0ee'], density: 0.6, dust: 0.6, glow: 1, star: '#ffc6ee', light: '#ffe8f4' },
  abyss: { gas: ['#0b2a86', '#1c74e8', '#b4e4ff'], density: 0.45, dust: 0.7, glow: 0.9, star: '#a9d0ff', light: '#e6f0ff' },
  aurora: { gas: ['#0a7a4a', '#4b3cf0', '#c4ffd6'], density: 0.5, dust: 0.4, glow: 0.95, star: '#e4fff0', light: '#f2fff4' },
  forge: { gas: ['#7a1230', '#d8952a', '#fff0b0'], density: 0.7, dust: 0.95, glow: 1.1, star: '#ffd27a', light: '#ffeccc' },
  frost: { gas: ['#38537c', '#9cc6e8', '#ffffff'], density: 0.4, dust: 0.45, glow: 0.8, star: '#e8f4ff', light: '#f0f6ff' },
  dusk: { gas: ['#1b2f7a', '#e0562f', '#ffd6b0'], density: 0.55, dust: 0.8, glow: 1, star: '#ffb27a', light: '#ffe6d2' },
}
/** Space after names, defaults and the seed have had their say. */
export interface SpaceLook { gas: [Color, Color, Color]; density: number; dust: number; glow: number; star?: { size: number; color: Color; yaw: number; pitch: number }; hole?: Required<Omit<HoleOptions, 'color'>> & { color: Color }; belt: boolean; specks: number; light: Color; seed: string; rng: Rng }
const NAMES = Object.keys(SKIES) as SpaceName[]
/** Reads the space option of g.sky. tint is the older way to colour it. */
export function spaceLook(o: true | string | SpaceOptions, tint: Tint | undefined, seed: number | string): SpaceLook {
  const x: SpaceOptions = o === true ? {} : typeof o === 'string' ? { name: o as SpaceName } : check(o, 'SpaceOptions', 'g.sky space'), rng = new Rng(`${x.seed ?? seed}/space`)
  if (x.gas !== undefined && Array.isArray(x.gas) && (x.gas.length < 1 || x.gas.length > 3)) fail(`g.sky space: gas has ${x.gas.length} colours.`, "Give one to three: { gas: ['#0a5c78', '#1fd1b0', '#fff0c2'] }.")
  const picked = rng.pick(NAMES), L = pickNamed(SKIES, x.name ?? picked, 'space sky', 'g.sky space'), list = x.gas !== undefined ? (Array.isArray(x.gas) ? x.gas : [x.gas]) : tint !== undefined ? [tint] : L.gas
  const c = list.map((t) => toColor(t, new Color())), own = list !== L.gas, lift = (q: Color) => { const m = Math.max(q.r, q.g, q.b, 1e-3); return q.multiplyScalar(m ** -0.55) }, a = lift(c[0]), b = c[1] ? lift(c[1]) : a.clone().offsetHSL(0.045, 0, 0.06), h = c[2] ?? b.clone().lerp(new Color(1, 0.96, 0.9), 0.65)
  const S = x.star === true ? {} : x.star ? check(x.star, 'StarOptions', 'g.sky space star') : undefined, H = x.hole === true ? {} : x.hole ? check(x.hole, 'HoleOptions', 'g.sky space hole') : undefined
  return {
    gas: [a, b, h], density: x.density ?? (own ? 0.55 : L.density), dust: x.dust ?? (own ? 0.55 : L.dust), glow: x.glow ?? (own ? 1 : L.glow), belt: !!x.belt, specks: x.specks ?? 1, seed: `${x.seed ?? seed}/${x.name ?? ''}`, rng, light: S?.color !== undefined ? toColor(S.color, new Color()).lerp(new Color(1, 1, 1), 0.55) : own ? new Color('#fff2e2') : toColor(L.light, new Color()),
    star: S && { size: S.size ?? 0.22, color: toColor(S.color ?? (own ? '#ffd9a0' : L.star), new Color()), yaw: S.yaw ?? 0.95, pitch: S.pitch ?? 0.24 },
    hole: H && { size: H.size ?? 0.16, color: toColor(H.color ?? '#ffb066', new Color()), yaw: H.yaw ?? -0.2, pitch: H.pitch ?? 0.2, tilt: H.tilt ?? 0.2 },
  }
}

/** The far sky, painted once into a cube: gas lit from the star's side, dust in front of it, uncounted stars behind. Its colours are the ones it was given: only brightness is squeezed. uLook: density, dust, glow. */
export const GAS = /* wgsl */`#include cube
fn chance(x: vec3f) -> f32 { var p = fract(x * vec3f(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
fn N(p: vec3f) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p, 0); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let d = cubeAt(i32(m.uSide), uv); let pole = normalize(vec3f(0.35, 0.75, 0.5) + (m.uSeed - 0.5) * 0.9); let band = exp(-pow2(dot(d, pole) * 1.9)); var T = 1.0; let near = 0.5 + 0.5 * dot(d, m.uStar); var P = d * 0.52 + m.uSeed; var sum = vec3f(0); let n0 = f32($STEPS);
  let w = vec3f(N(P * 0.6).r, N(P * 0.6 + 0.33).r, N(P * 0.6 + 0.71).r) - 0.5; let w2 = vec3f(N(P * 2.3 + w * 0.5).r, N(P * 2.3 + 0.4 + w * 0.5).r, N(P * 2.3 + 0.8).r) - 0.5; P += w * 0.2 + w2 * 0.05; let toStar = (m.uStar - d * dot(m.uStar, d)) * 0.045; let cover = mix(0.68, 0.41, m.uLook.x) - band * 0.08 - near * 0.03;
  for (var i = 0; i < $STEPS; i++) {
    let k = (f32(i) + chance(d * 71.0) * 0.7) / n0; let p = P + d * k * 0.15; let a = N(p); let b = N(p * 2.9 + 0.17); let c = N(p * 8.3 + 0.43); let e = N(p * 21.0 + 0.7);
    let n = a.r * 0.54 + b.r * 0.28 + c.r * 0.13 + e.r * 0.07 - (1.0 - b.b) * 0.05; let q = N(p + toStar).r * 0.54 + N((p + toStar * 0.6) * 2.9 + 0.17).r * 0.28 + 0.085; let lit = clamp(0.55 + (n - q) * 4.6, 0.06, 1.7);
    let dens = smoothstep(cover, cover + 0.24, n); let ridge = 1.0 - abs(2.0 * (b.r * 0.62 + c.r * 0.38) - 1.0); let thread = pow(ridge, 11.0) * smoothstep(cover - 0.07, cover + 0.12, n);
    let h = smoothstep(0.42, 0.58, N(p * 0.8 + 0.61).r * 0.7 + b.r * 0.3); let hot = smoothstep(0.45, 1.0, dens * lit * (0.55 + 0.45 * near)); let col = mix(m.uGas1, m.uGas2, h);
    sum += T * (col * dens * (0.18 + lit * 0.95) + mix(col, m.uGas3, 0.5) * thread * lit * 0.85 + m.uGas3 * hot * 0.75) / n0;
    let dust = smoothstep(0.52, 0.68, N(p * 1.45 + 0.27).r * 0.62 + b.g * 0.2 + c.g * 0.18 + dens * 0.05); T *= exp(-(dust * m.uLook.y * 11.0 + dens * 0.7) * (1.0 - k * 0.4) / n0);
  }
  sum *= 1.5 * m.uLook.z * (0.5 + 0.8 * near * near); let l = max3(sum); sum *= (0.22 + 1.1 * l) / (1.0 + 1.5 * l * l); // contrast and shoulder on brightness alone
  var grain = 0.0; var s = d * 300.0; for (var i = 0; i < 2; i++) { let c = floor(s); let f = fract(s) - 0.5; let h = chance(c + m.uSeed * 91.0); grain += step(1.0 - 0.03 - band * 0.06, h) * smoothstep(0.42, 0.04, length(f)) * (0.2 + fract(h * 77.0)); s *= 1.73; }
  return vec4f(sum + mix(m.uGas1, m.uGas2, 0.5) * 0.006 + vec3f(1, 0.94, 0.88) * (band * band * 0.012 * T + grain * (0.05 + band * 0.07) * (0.12 + 0.88 * T)), 1);
}`

/** A square that faces the eye around a direction. */
const AT = /* wgsl */`#include far
struct In { position: vec3f }
struct Vary { q: vec2f, d: vec3f }
@vertex fn corner(in: In) -> Vary { let x = rightOf(m.uDir); let y = cross(x, m.uDir); var v: Vary; v.q = in.position.xy * $REACH; v.d = m.uDir + (x * v.q.x + y * v.q.y) * tan(m.uSize); v.clip = farAway(v.d); return v; }
`
const u = <T>(value: T) => ({ value })
/** A star near enough to show its face: boiling, darker at the rim, with a crown of flares. */
function starMesh(quad: BufferGeometry, noise: Sheet, dir: Vector3, size: number, color: Color) {
  return new Mesh(quad, new Shader({
    name: 'near star', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { tNoise: u(noise), uDir: u(dir), uSize: u(size / 2), uColor: u(color) }, flags: { REACH: '4.0' }, code: AT + /* wgsl */`#include maths
fn N(p: vec3f) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p, 0); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); let px = fwidth(r); let t = g.time * 0.006; let hot = mix(m.uColor, vec3f(1), 0.55); let deep = m.uColor * m.uColor; var col = vec3f(0); let ball = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r);
  if (r < 1.0) { let z = sqrt(1.0 - r * r); let n = vec3f(v.q, z); let a = N(n * 0.42 + t); let f = N(n * 1.7 + (a.rgb - 0.5) * 0.2 - t * 1.7); let cell = f.g * 0.55 + f.a * 0.45; let spot = smoothstep(0.4, 0.3, a.r); let k = cell * 1.5 - 0.2 - spot * 0.55; col = mix(deep * 1.2, mix(m.uColor * 2.6, hot * 4.6, smoothstep(0.45, 0.95, k)), clamp(k, 0.0, 1.0)) * (0.42 + 0.58 * pow(z, 0.55)); col += m.uColor * pow(1.0 - z, 3.0) * 1.7; }
  let dr = normalize(v.q + 1e-5); let f1 = N(vec3f(dr * 0.62, r * 0.16 - t * 5.0)); let f2 = N(vec3f(dr * 1.9, r * 0.3 - t * 9.0)); let out = max(r - 1.0, 0.0); let fl = f1.r * 0.6 + f2.r * 0.4; let crown = exp(-out * (9.0 - 7.0 * smoothstep(0.35, 0.7, fl))) * smoothstep(0.3, 0.8, fl) * 1.1; let halo = exp(-out * 2.6) * 0.2 + exp(-out * 14.0) * 0.8;
  return vec4f(col * ball + (hot * crown + m.uColor * halo) * (1.0 - ball) * smoothstep(4.0, 2.2, r), 1);
}` }))
}
/** A black hole: rays are bent on their way, so the sky swims round it and the far side of its disc stands above it. */
function holeMesh(quad: BufferGeometry, noise: Sheet, space: { value: Sheet | null }, dir: Vector3, o: NonNullable<SpaceLook['hole']>, steps: number) {
  return new Mesh(quad, new Shader({
    name: 'black hole', transparent: true, depthWrite: false, uniforms: { tNoise: u(noise), tSpace: space, uDir: u(dir), uSize: u(o.size / 2), uColor: u(o.color), uTilt: u(o.tilt) }, flags: { STEPS: steps, REACH: '9.0' }, code: AT + /* wgsl */`#include maths
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let edge = length(v.q); if (edge > 9.0) { discard; }
  let bx = rightOf(m.uDir); let by = cross(bx, m.uDir); let n = normalize(vec3f(sin(0.35), cos(0.35) * cos(m.uTilt), -sin(m.uTilt)));
  var p = vec3f(v.q * 2.6, -26); var way = vec3f(0, 0, 1); var light = vec3f(0); let hv = cross(p, way); let h2 = dot(hv, hv); var T = 1.0; var gone = false; // in units of the hole's own radius; its shadow is 2.6 wide
  for (var i = 0; i < $STEPS; i++) {
    let r2 = dot(p, p); let r = sqrt(r2); let dt = clamp(r * 0.14, 0.04, 2.6); if (r < 1.0) { gone = true; break; } if (p.z > 26.0) { break; }
    let q = p + way * dt; let s0 = dot(p, n); let s1 = dot(q, n);
    if (s0 * s1 < 0.0) { let c = mix(p, q, s0 / (s0 - s1)); let R = length(c); if (R > 2.4 && R < 13.0) {
      let e1 = normalize(cross(n, vec3f(0, 0, 1))); let e2 = cross(n, e1); let a = atan2(dot(c, e2), dot(c, e1)); let sp = g.time * 1.1 / pow(R, 1.5); let ca = cos(a + sp * 2.0); let sa = sin(a + sp * 2.0);
      let w = textureSampleLevel(tNoise, tNoiseS, vec3f(ca * 0.11, sa * 0.11, R * 0.23), 0); let f = textureSampleLevel(tNoise, tNoiseS, vec3f(ca * 0.3, sa * 0.3, R * 0.9), 0); let streak = 0.35 + 1.25 * smoothstep(0.32, 0.72, w.r * 0.55 + f.r * 0.45);
      let dens = smoothstep(2.4, 3.3, R) * smoothstep(13.0, 6.5, R) * streak; let dop = dot(normalize(cross(n, c)), vec3f(0, 0, -1)); let beam = pow(1.0 / (1.0 - 0.52 * dop / sqrt(R * 0.36)), 3.2); let heat = pow(3.2 / R, 1.35);
      let hue = mix(m.uColor * m.uColor, mix(m.uColor, vec3f(1, 0.97, 0.92), clamp(heat * beam * 0.62, 0.0, 1.0)), clamp(heat * 1.3, 0.0, 1.0)); light += T * hue * dens * heat * beam * 2.1; T *= 1.0 - clamp(dens * 0.85, 0.0, 0.92);
    } }
    way += -1.5 * h2 * p / (r2 * r2 * r) * dt; p = q;
  }
  let dir = normalize(v.d); let bent = normalize(way); let sky = textureSampleLevel(tSpace, tSpaceS, normalize(dir + (bx * bent.x + by * bent.y) + m.uDir * (bent.z - 1.0)), 0).rgb; // far off, the bending fades to nothing
  return vec4f(select(sky * T, vec3f(0), gone) + light, smoothstep(9.0, 6.5, edge));
}` }))
}
/** Far rocks along a great circle, thousands of them in one draw call. */
function beltMesh(quad: BufferGeometry, rng: Rng, sun: { value: Vector3 }, light: Color, size: { value: number }) {
  const pos: number[] = [], look: number[] = [], pole = new Vector3(rng.range(-0.3, 0.3), 1, rng.range(-0.35, -0.1)).normalize(), a = new Vector3(1, 0, 0).cross(pole).normalize(), b = pole.clone().cross(a), v = new Vector3()
  for (let i = 0; i < 5200; i++) { const t = rng.next() * 6.283, w = rng.bell() * 0.055 * (1 + 0.5 * Math.sin(t * 3 + 1)), big = rng.next() ** 14; v.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)).addScaledVector(pole, w).normalize(); pos.push(v.x, v.y, v.z); look.push(0.3 + rng.next() * 0.7, 1 + big * 9, rng.next(), rng.next()) }
  return new Mesh(dotted(quad, pos, look), new Shader({ name: 'belt', transparent: true, depthWrite: false, uniforms: { uSun: sun, uLight: u(light), uSize: size }, code: /* wgsl */`#include far
struct In { position: vec3f, at: vec3f, look: vec4f }
struct Vary { q: vec2f, look: vec4f, sun: vec3f }
@vertex fn corner(in: In) -> Vary { var v: Vary; let c = farAway(in.at); v.clip = c + vec4f(in.position.xy * m.uSize * (1.2 + in.look.y) * g.texel * c.w, 0, 0); v.q = in.position.xy; v.look = in.look; v.sun = (g.view * vec4f(m.uSun, 0)).xyz; return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let L = v.look; let a = atan2(v.q.y, v.q.x); let r = length(v.q) * (1.0 + 0.2 * sin(a * 3.0 + L.z * 9.0) + 0.12 * sin(a * 5.0 + L.w * 7.0)) * 1.25; if (r > 1.0) { discard; } let n = vec3f(v.q, sqrt(max(0.0, 1.0 - r * r))); let d = max(0.0, dot(n, v.sun));
  return vec4f(mix(vec3f(0.2, 0.17, 0.14), vec3f(0.36, 0.33, 0.3), L.z) * m.uLight * (d * 1.7 + 0.09) * L.x, smoothstep(1.0, 0.8, r) * select(0.6, 1.0, L.y > 3.0));
}` }))
}

const _v = new Vector3()
/** What only space has: the near star, the black hole, the belt, and specks that show speed. */
export class Deep {
  readonly root = new Object3D(); readonly holeDir = new Vector3(0, 0, 1); private parts: Mesh[] = []; private specks?: Mesh<InstancedBufferGeometry, Shader>; /** How fast each eye flies. */ private readonly flows = new WeakMap<Eye, { was: Vector3; flow: Vector3 }>(); private readonly flow = new Vector3()
  private quad?: BufferGeometry
  set(L: SpaceLook | undefined, quad: BufferGeometry, o: { sun: Vector3; noise: () => Sheet; space: { value: Sheet | null }; size: { value: number }; steps: number; weak: boolean }) {
    this.dispose(); if (!L) return; this.quad = quad; const add = (m: Mesh, order: number) => { m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = true; this.parts.push(m); this.root.add(m) }
    if (L.hole) { const h = L.hole; this.holeDir.set(Math.sin(h.yaw) * Math.cos(h.pitch), Math.sin(h.pitch), Math.cos(h.yaw) * Math.cos(h.pitch)); add(holeMesh(quad, o.noise(), o.space, this.holeDir, h, o.steps), 902) }
    if (L.star) add(starMesh(quad, o.noise(), o.sun, L.star.size, L.star.color), 902)
    if (L.belt) add(beltMesh(quad, new Rng(L.seed + '/belt'), { value: o.sun }, L.light, o.size), 904)
    if (L.specks > 0) {
      const n = Math.round((o.weak ? 130 : 260) * Math.min(3, L.specks)), g = new InstancedBufferGeometry(), r = new Rng('specks'), at = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) at[i] = r.next(); g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new InstancedBufferAttribute(at, 4)); g.instanceCount = n
      const m = this.specks = new Mesh(g, new Shader({
        name: 'space dust', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uFlow: u(this.flow), uColor: u(L.gas[2].clone().lerp(new Color(1, 1, 1), 0.5)), uBox: u(150) },
        // Each speck lives in a box that repeats around the eye, drawn as a streak along the way it passes.
        code: /* wgsl */`#include globals
struct In { position: vec3f, at: vec4f }
struct Vary { q: vec2f, a: f32 }
@vertex fn corner(in: In) -> Vary {
  var p = (fract(in.at.xyz - g.eye / m.uBox) - 0.5) * m.uBox; let d = length(p); let speed = length(m.uFlow); let dir = select(vec3f(0, 1, 0), m.uFlow / max(speed, 1e-3), speed > 0.5); let side = normalize(cross(dir, p) + 1e-5); let w = 0.018 + 0.03 * in.at.w + d * 0.0007; let len = clamp(speed * 0.026, w * 2.0, 7.0); var v: Vary;
  v.a = smoothstep(0.5, 0.36, d / m.uBox) * smoothstep(3.0, 9.0, d) * (0.25 + 0.75 * in.at.w) * smoothstep(4.0, 45.0, speed) * 0.5; v.q = in.position.xy; p += dir * (in.position.y - 0.5) * len + side * in.position.x * w; v.clip = select(vec4f(2, 2, 2, 1), g.viewProj * vec4f(g.eye + p, 1), v.a > 0.002); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(m.uColor * v.a * (1.0 - v.q.x * v.q.x) * sin(v.q.y * 3.14159), 1); }`,
      })); add(m, 5)
    }
  }
  /** Measures how fast each eye moves. A cut is not a flight. */
  frame(dt: number, eyes: readonly Eye[], show: number) {
    this.root.visible = show > 0.5; if (!this.specks) return
    for (const e of eyes) { let f = this.flows.get(e); if (!f) this.flows.set(e, f = { was: e.at.clone(), flow: new Vector3() }); const { was, flow } = f; if (e.at.distanceTo(was) > 60 || dt <= 0) flow.multiplyScalar(0.9); else flow.lerp(_v.copy(e.at).sub(was).divideScalar(dt), 1 - Math.exp(-12 * dt)); was.copy(e.at) }
  }
  /** The picture of this eye comes next: the dust rushes past as fast as it flies. In a mirror as past whoever looks into it. */
  viewed(eye: Eye) { const f = this.flows.get(eye.root ?? eye); if (f) this.flow.copy(f.flow) }
  dispose() { for (const m of this.parts) { m.removeFromParent(); (m.material as Shader).dispose(); if (m.geometry !== this.quad) m.geometry.dispose() } this.parts = []; this.specks = undefined }
}
