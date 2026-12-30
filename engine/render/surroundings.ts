// What the world around looks like, for all that mirrors it: a picture of the sky on the six sides of a cube, blurred step by step for rougher and rougher surfaces.
import { PerspectiveCamera, Vector3, type Scene, type Texture } from 'three'
import type { Gpu } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import { PICTURES, GLOBALS } from '../gpu/globals'
import type { Shader } from '../gpu/shader'
import { part } from '../gpu/wgsl'
import type { Shine } from './lights'
import { effect } from './passes'
import type { Pipeline } from './pipeline'

part('cube', /* wgsl */`
/// The direction that a place on one side of a cube stands for.
fn cubeAt(side: i32, uv: vec2f) -> vec3f { let q = uv * 2.0 - 1.0; switch side { case 0: { return normalize(vec3f(1, -q.y, -q.x)); } case 1: { return normalize(vec3f(-1, -q.y, q.x)); } case 2: { return normalize(vec3f(q.x, 1, q.y)); } case 3: { return normalize(vec3f(q.x, -1, -q.y)); } case 4: { return normalize(vec3f(q.x, -q.y, 1)); } default: { return normalize(vec3f(-q.x, -q.y, -1)); } } }
/// Two directions that stand at right angles to n and to each other.
fn beside(n: vec3f) -> mat3x3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
/// The i-th of n evenly spread pairs of numbers.
fn spread(i: u32, n: u32) -> vec2f { return vec2f((f32(i) + 0.5) / f32(n), f32(reverseBits(i)) * 2.3283064365386963e-10); }
`)
const blur = () => effect('blurred sky', /* wgsl */`#include cube
fn sky(d: vec3f, lod: f32) -> vec3f { return min(textureSampleLevel(tSky, tSkyS, vec3f(-d.x, d.y, d.z), lod).rgb, vec3f(m.most)); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let n = cubeAt(i32(m.side), uv); let N = u32(m.taps); let B = beside(n); var sum = vec3f(0); var w = 0.0;
  if (m.rough <= 0.0) { return vec4f(sky(n, 0.0), 1); }
  let a2 = pow4(m.rough); for (var i = 0u; i < N; i++) {
    let x = spread(i, N); let c2 = (1.0 - x.x) / (1.0 + (a2 - 1.0) * x.x); let c = sqrt(c2); let s = sqrt(1.0 - c2); let a = 2.0 * PI * x.y; let h = B * vec3f(s * cos(a), s * sin(a), c); let l = 2.0 * c * h - n; let nl = dot(n, l); if (nl <= 0.0) { continue; }
    let d = c2 * (a2 - 1.0) + 1.0; let pdf = a2 / (PI * d * d) / 4.0; sum += sky(l, max(0.0, 0.5 * log2(6.0 * m.width * m.width / (4.0 * PI * f32(N) * pdf)) + 1.0)) * nl; w += nl;
  } return vec4f(sum / max(w, 1e-4), 1);
}`, { tSky: { value: null, as: 'cube' }, side: { value: 0 }, rough: { value: 0 }, taps: { value: 32 }, width: { value: 128 }, most: { value: 60 } })
/** Unrolls a picture that shows all directions, twice as wide as high, onto the cube. */
const unroll = () => effect('sky picture', /* wgsl */`#include cube
fn paint(uv: vec2f, px: vec2f) -> vec4f { var d = cubeAt(i32(m.side), uv); d.x = -d.x; return vec4f(textureSampleLevel(tSky, tSkyS, vec2f(atan2(d.z, d.x) / (2.0 * PI) + 0.5, select(0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / PI, m.flip > 0.5)), 0).rgb, 1); }`, { tSky: { value: null }, side: { value: 0 }, flip: { value: 0 } })
/** Which way the camera looks for each side, and which way is up for it. The cube is stored mirrored, as any camera would take it. */
const WAYS = [[-1, 0, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, -1], [0, -1, 0, 0, 0, 1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]]

export class Surroundings {
  private raw?: Sheet; private env?: Sheet; private cam = new PerspectiveCamera(90, 1, 0.1, 2000); private blurs: Shader[] = []; private rolls: Shader[] = []
  constructor(readonly gpu: Gpu, readonly pipeline: Pipeline) {}
  /** Has the shader that blurs made in the background: then nobody waits for it later. */ ahead() { return this.pipeline.ahead([this.blurs[0] ??= blur()], { w: 1, h: 1, colors: [], fine: [], formats: ['rgba16float'], samples: 1 }) }
  /** Takes the picture of a scene, or a panorama, and makes everything mirror it. at: from where it is taken. */
  from(source: Scene | Texture | null, at?: Vector3) { const was = this.env; this.env = undefined; if (source) { this.env = this.take(source, at); this.env.again = () => this.from(source, at) } else PICTURES.envMap.value = null; was?.dispose() }
  /** Was everything in the last picture of a scene? */ whole = true
  /** The same for somebody who keeps the picture, to come back to it later: it is theirs, and they dispose of it. shines: lamps that are no part of the scene. loose: see Pipeline.picture(). */
  take(source: Scene | Texture, at = new Vector3(), shines: Shine[] = [], loose = false): Sheet {
    this.whole = true
    const { gpu } = this, Q = this.pipeline.quality, soft = gpu.card.software, fine = Q.name === 'high' || Q.name === 'ultra', n = soft ? 64 : fine ? 256 : 128, taps = soft ? 12 : fine ? 40 : 24, P = gpu.pictures, mips = Math.floor(Math.log2(n)) + 1, steps = Math.log2(n) - 3 /* the last, for matt surfaces, has 16 pixels a side */
    if (this.raw?.w !== n) { this.raw?.dispose(); this.raw = P.sheet('sky', n, n, 'rgba16float', { mips, layers: 6, dim: 'cube', storage: true }) }
    const raw = this.raw!, env = P.sheet('mirrored sky', n, n, 'rgba16float', { mips: steps, layers: 6, dim: 'cube' }), on = (s: Sheet, side: number, mip = 0) => ({ w: Math.max(1, s.w >> mip), h: Math.max(1, s.h >> mip), colors: [s.faces[mip * 6 + side]], fine: [], formats: [s.made], samples: 1 })
    PICTURES.envMap.value = null // while it is taken nothing mirrors the old one
    if ((source as Scene).isScene) { // on a canvas like that of the picture itself: then its shaders are there already
      const { formats, depthFormat, samples } = this.pipeline.canvas, S = samples as 1 | 4, deep = P.sheet('sky depth', n, n, depthFormat!, { samples: S }), many = S > 1 ? P.sheet('sky, four samples', n, n, formats[0], { samples: S }) : undefined, c = this.cam
      for (let i = 0; i < 6; i++) { const w = WAYS[i]; c.position.copy(at); c.up.set(w[3], w[4], w[5]); c.lookAt(at.x + w[0], at.y + w[1], at.z + w[2]); const all = this.pipeline.picture(source as Scene, c, { ...on(raw, i), fine: many ? [many.faces[0]] : [], depth: deep.faces[0], depthFormat, samples }, { clear: [0, 0, 0, 1], shines, loose }); this.whole &&= all }
      deep.dispose(); many?.dispose()
    }
    gpu.record(() => {
      if (!(source as Scene).isScene) for (let i = 0; i < 6; i++) { const x = this.rolls[i] ??= unroll(); x.uniforms.tSky.value = source; x.uniforms.side.value = i; x.uniforms.flip.value = (source as Texture).flipY ? 1 : 0 /* its first row on the card is the lowest */; this.pipeline.pass(x, on(raw, i)) }
      P.halve(raw.tex, gpu.encoder); let k = 0
      for (let mip = 0; mip < steps; mip++) for (let i = 0; i < 6; i++) { const x = this.blurs[k++] ??= blur(), u = x.uniforms; u.tSky.value = raw; u.side.value = i; u.rough.value = 1 - Math.sqrt(1 - mip / (steps - 1)); u.taps.value = mip === steps - 1 ? taps * 2 : taps; u.width.value = n; this.pipeline.pass(x, on(env, i, mip)) }
    })
    PICTURES.envMap.value = env; GLOBALS.gEnv.value.y = steps - 1; return env
  }
}
