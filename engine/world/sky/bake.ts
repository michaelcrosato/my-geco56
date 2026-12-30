// Pictures the sky paints once and then only looks at: a block of noise, the clouds, a small map of the air's colour, and the light it all gives.
import { Vector2, Vector3, Vector4 } from 'three'
import type { Canvas, Sheet } from '../../gpu/pictures'
import type { Shader } from '../../gpu/shader'
import { Work } from '../../gpu/work'
import type { Flags } from '../../gpu/wgsl'
import { effect } from '../../render/passes'
import { face, type Pipeline } from '../../render/pipeline'
import { GAS, type SpaceLook } from './space'
import { GALAXY, MARCH, NOISE, NOISE_BLOCK, SHADE, SMOOTH } from './wgsl'

export const u = <T>(value: T) => ({ value })

/** Everything the sky's shaders read. One set, shared by the dome, the air and the light. */
export const skyUniforms = () => ({
  uZen: u(new Vector3()), uMidA: u(new Vector3()), uMidS: u(new Vector3()), uHorA: u(new Vector3()), uHorS: u(new Vector3()), uGlow: u(new Vector3()), uLight: u(new Vector3()), uLit: u(new Vector3()), uLitA: u(new Vector3()), uHi: u(new Vector3()), uLo: u(new Vector3()), uGround: u(new Vector3()),
  /** Where the sun stands, also below the horizon, and where the light comes from: the sun or the moon. */ uSun: u(new Vector3(0, 1, 0)), uKey: u(new Vector3(0, 1, 0)), /** Glow strength, cloud amount, haze over clouds, night. */ uAir: u(new Vector4(1, 1, 2, 0)),
  tCloudA: u<any>(null), tCloudB: u<any>(null), uDriftA: u(new Vector4(0, 0, 1, 0)), uDriftB: u(new Vector4(0, 0, 1, 0)), uFade: u(0), /** How far into space, how far into a picture, how much studio, turn of the picture. */ uMode: u(new Vector4()), tSpace: { value: null as any, as: 'cube' as const }, tPicture: u<any>(null), tBackdrop: u<any>(null), /** How the light in the picture and in its backdrop is packed. */ uPicture: u(new Vector4()),
})
export type SkyUniforms = ReturnType<typeof skyUniforms>

/** What the clouds are like. Changing it means painting them again. */
export interface CloudLook { cover: number; thick: number; tall: number; high: number; sun: Vector3; shift: Vector3 }
export interface BakeSize { noise: number; clouds: number; steps: number; light: number; /** Edge of the square painted at a time, in pixels. */ tile: number; env: number; samples: number; space: number; gas: number }
export const BAKES: Record<string, BakeSize> = {
  /** Where there is no graphics card, as on test machines. */
  sketch: { noise: 32, clouds: 384, steps: 36, light: 3, tile: 64, env: 32, samples: 12, space: 128, gas: 6 },
  low: { noise: 64, clouds: 768, steps: 64, light: 4, tile: 64, env: 64, samples: 24, space: 320, gas: 10 },
  medium: { noise: 96, clouds: 1280, steps: 96, light: 5, tile: 80, env: 128, samples: 32, space: 512, gas: 14 },
  high: { noise: 128, clouds: 2048, steps: 180, light: 8, tile: 128, env: 256, samples: 64, space: 896, gas: 24 },
  ultra: { noise: 128, clouds: 2560, steps: 220, light: 9, tile: 160, env: 256, samples: 96, space: 1024, gas: 28 },
}
const HDR: GPUTextureFormat = 'rgba16float', smaller = (n: number) => Math.floor(Math.log2(n)) + 1, some = (sky: SkyUniforms, names: string) => Object.fromEntries(names.split(' ').map((k) => [k, (sky as any)[k]]))

export class Bakery {
  private noise?: Sheet; private noiseFx = effect('noise', NOISE, { uZ: u(0) }); private shadeFx = effect('cloud shadows', SHADE, { tNoise: u<any>(null), uCover: u(0) }); private march: Shader; private job?: { to: Sheet; at: number; n: number }; private raw?: Sheet; private smoothFx = effect('cloud smooth', SMOOTH, { tMap: u<any>(null), uTexel: u(new Vector2()) })
  readonly clouds: Sheet[] = []
  readonly air: Sheet; private airFx: Shader
  private src: Sheet; /** One for each side, */ private srcFx: Shader[]; private env: Sheet[]; /** and one for each side of each step of blur: so all of them fit into one recording. */ private envFx: Shader[]; private envAt = 0; private envStep = -1; /** Steps of blur in the light of the sky. */ readonly levels: number
  constructor(readonly pipeline: Pipeline, readonly size: BakeSize, readonly sky: SkyUniforms, /** Paints as soon as these shaders are there: see Render.soon. */ private readonly soon: (shaders: [Shader, Canvas][], run: () => void) => void) {
    const P = pipeline.gpu.pictures, flags: Flags = { SPREAD: size.light > 6 ? '1.55' : '1.8', LEAP: size.steps > 150 ? '1.0' : size.steps > 80 ? '1.6' : '2.3' }
    this.march = effect('clouds', MARCH, { uSteps: u(new Vector2(size.steps, size.light)), tNoise: u<any>(null), uSunDir: u(new Vector3()), uShift: u(new Vector3()), uCloud: u(new Vector4()), uMore: u(new Vector4()) }, { flags })
    this.air = P.sheet('air', 64, 64, HDR)
    this.airFx = effect('air', /* wgsl */`#include clouds
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let q = (uv - 0.5) / 0.48; let r = length(q); var lo = 0.0; var hi = 1.0; for (var i = 0; i < 12; i++) { let s = 0.5 * (lo + hi); let p = sqrt(1.0 - s * s * s * s); if (p / (p + s) > r) { lo = s; } else { hi = s; } }
  let y = select(lo * lo, 0.0, r >= 1.0); let d = vec3f(q / max(r, 1e-4) * sqrt(1.0 - y * y), y).xzy; var col = skyAir(d) + skyGlow(d, 0.0);
  if (m.uAir.y > 0.0) { let e = normalize(vec3f(d.x, max(d.y, 0.045), d.z)); let c = cloudsAt(e, 5.0) * m.uAir.y; col = col * (1.0 - c.a) + paintClouds(c, e, col); } // the haze takes the colour of the clouds behind it
  return vec4f(col, 1);
}`, some(sky, 'uZen uMidA uMidS uHorA uHorS uGlow uLit uLitA uHi uLo uSun uKey uAir tCloudA tCloudB uDriftA uDriftB uFade uMode tPicture uPicture'))
    const cube = (label: string, mips: number, storage = false) => P.sheet(label, size.env, size.env, HDR, { layers: 6, dim: 'cube', mips, storage }); this.levels = Math.log2(size.env) - 2; this.src = cube('surroundings', smaller(size.env), true); this.env = [0, 1].map(() => cube('light of the sky', this.levels))
    this.srcFx = [0, 1, 2, 3, 4, 5].map((side) => effect('surroundings', /* wgsl */`#include clouds, cube
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let d = cubeAt(i32(m.uSide), uv); var air = skyAir(d) + skyGlow(d, 0.0); if (m.uMode.y > 0.0) { air = mix(air, skyPicture(d, 0.0), m.uMode.y); } if (m.uAir.y > 0.0) { let c = cloudsAt(d, 2.0) * smoothstep(-0.02, 0.02, d.y) * m.uAir.y; air = air * (1.0 - c.a) + paintClouds(c, d, air); }
  var col = mix(mix(m.uGround, air, smoothstep(-0.05, 0.03, d.y)), air, m.uMode.y); if (m.uMode.x > 0.0) { col = mix(col, textureSampleLevel(tSpace, tSpaceS, d, 2.0).rgb + m.uGround * (0.6 - 0.4 * d.y), m.uMode.x); }
  // two soft boxes and a strip, for shiny things in a room
  if (m.uMode.z > 0.0 && d.y > 0.05) { let p = d.xz / d.y; let a = smoothstep(vec2f(0.55, 0.4), vec2f(0.35, 0.24), abs(p - vec2f(0.75, -0.5))); let b = smoothstep(vec2f(0.3, 1.3), vec2f(0.18, 0.9), abs(p - vec2f(-1.7, 0.4))); col += (m.uZen * 1.5 + 0.004) * (a.x * a.y * 7.0 + b.x * b.y * 3.5) * m.uMode.z; }
  return vec4f(col, 1);
}`, { ...some(sky, 'uZen uMidA uMidS uHorA uHorS uGlow uLit uLitA uHi uLo uGround uSun uKey uAir tCloudA tCloudB uDriftA uDriftB uFade uMode tSpace tPicture uPicture'), uSide: u(side) }))
    // Few samples are enough, because nothing here is small and bright.
    this.envFx = Array.from({ length: this.levels * 6 }, (_, i) => effect('light of the sky', /* wgsl */`#include cube
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let n = cubeAt(i32(m.uSide), uv); if (m.uRough < 0.01) { return vec4f(textureSampleLevel(tMap, tMapS, n, 0).rgb, 1); }
  let a = m.uRough * m.uRough; let a2 = a * a; let count = u32(m.uCount); let B = beside(n); var sum = vec3f(0); var w = 0.0; let bias = log2(m.uSize) + 0.5 * log2(6.0 / (m.uCount * a2)) + 0.5;
  for (var i = 0u; i < count; i++) {
    let s = spread(i, count); let x = s.x; let f = 6.283185307 * s.y; let q = 1.0 / (1.0 - x + a2 * x); let nl = (1.0 - x - a2 * x) * q; if (nl <= 0.0) { continue; }
    let l = n * nl + (B[0] * cos(f) + B[1] * sin(f)) * 2.0 * a * sqrt(x * (1.0 - x)) * q; sum += textureSampleLevel(tMap, tMapS, l, max(log2(a2 * q) + bias, 0.0)).rgb * nl; w += nl;
  }
  return vec4f(sum / w, 1);
}`, { tMap: u<any>(this.src), uSide: u(i % 6), uRough: u(1 - Math.sqrt(1 - Math.floor(i / 6) / (this.levels - 1))), uSize: u(size.env), uCount: u(size.samples) }))
  }
  /** The block of noise, for others who need some. */
  get volume(): Sheet { return this.needNoise() }
  /** Is it in the middle of working out the light? */
  get lighting() { return this.envStep >= 0 }
  private noisy = false
  /** The block, painted or not. */
  private get block() { const n = this.size.noise; return this.noise ??= this.pipeline.gpu.pictures.sheet('noise', n, n, 'rgba8unorm', { layers: n, dim: '3d', mips: smaller(n), repeat: true, storage: this.pipeline.gpu.card.kind === 'webgpu' }) }
  private noiseWork?: Work
  /** What fills it in one go, where the card can compute. */
  private get noiser() { const { gpu } = this.pipeline; return gpu.card.kind === 'webgpu' ? this.noiseWork ??= new Work(gpu, { name: 'noise', code: NOISE_BLOCK, onto: { block: { sheet: this.block } } }) : undefined }
  private needNoise() {
    const t = this.block; if (this.noisy) return t; this.noisy = true; const n = this.size.noise, { gpu } = this.pipeline, w = this.noiser
    if (w?.ready) { w.run(n / 4, n / 4, n / 4); gpu.begin(); gpu.submit() } else for (let z = 0; z < n; z++) { this.noiseFx.uniforms.uZ.value = (z + 0.5) / n; this.pipeline.paint(this.noiseFx, t, { slice: z }) }
    gpu.pictures.halve(t.tex); return t
  }
  /** A picture to paint clouds into: 0 or 1. */
  private target(i: number, n: number) { const t = this.clouds[i]; if (t?.w === n) return t; t?.dispose(); return this.clouds[i] = this.picture(n, true) }
  private picture(n: number, mips: boolean) { return this.pipeline.gpu.pictures.sheet('clouds', n, n, HDR, { mips: mips ? smaller(n) : 1 }) }
  /** Is a first draft of the clouds much quicker than the picture itself? */
  get drafts() { return this.size.clouds > 1000 }
  /** Starts painting clouds. Call step() until it says true. draft: half as large and in half as many steps, which costs an eighth. */
  begin(i: number, c: CloudLook, draft = false) {
    const m = this.march.uniforms; m.tNoise.value = this.needNoise(); m.uSunDir.value.copy(c.sun); m.uShift.value.copy(c.shift); m.uCloud.value.set(c.cover, c.thick, c.tall, c.high); m.uMore.value.set(c.cover > 0.9 ? 0.6 : 0, this.size.noise < 128 ? -0.5 : 0, 0.013, 0)
    const n = this.size.clouds / (draft ? 2 : 1); m.uSteps.value.set(this.size.steps / (draft ? 2 : 1), this.size.light); if (this.raw?.w !== n) { this.raw?.dispose(); this.raw = this.picture(n, false) } this.job = { to: this.target(i, n), at: 0, n }
  }
  get busy() { return !!this.job }
  /** How many tiles one picture takes. */
  get tiles() { return (this.size.clouds / this.size.tile) ** 2 }
  /** Paints some tiles. True when the picture is finished. */
  step(tiles: number): boolean {
    const j = this.job; if (!j) return true
    const { tile } = this.size, clouds = j.n, n = clouds / tile
    // Sixteen at a time go to the card: it stays free for others in between.
    while (tiles > 0 && j.at < n * n) this.pipeline.together(() => { for (let some = 16; some > 0 && tiles > 0 && j.at < n * n; some--, tiles--) {
      const k = j.at++, x = k % n, y = Math.floor(k / n), far = Math.hypot(Math.max(0, Math.abs(x + 0.5 - n / 2) - 0.5), Math.max(0, Math.abs(y + 0.5 - n / 2) - 0.5)) / n
      if (far > 0.5) { tiles++; some++; continue } // outside the round picture
      this.pipeline.paint(this.march, this.raw!, { only: [x * tile, y * tile, tile, tile] })
    } })
    if (j.at < n * n) return false
    const m = this.smoothFx.uniforms; m.tMap.value = this.raw!; m.uTexel.value.set(1 / clouds, 1 / clouds); this.pipeline.paint(this.smoothFx, j.to); this.pipeline.gpu.pictures.halve(j.to.tex); this.job = undefined; m.tMap.value = null; this.raw!.dispose(); this.raw = undefined /* 32 MB, until clouds are painted again */; return true
  }
  private shadeMap?: Sheet; private spaceMap?: Sheet
  /** The shadows clouds throw on the land. */
  shade(cover: number): Sheet {
    const P = this.pipeline.gpu.pictures, t = this.shadeMap ??= P.sheet('cloud shadows', 256, 256, 'rgba8unorm', { mips: 9, repeat: true, aniso: 4 }), x = this.shadeFx; x.uniforms.tNoise.value = this.needNoise(); x.uniforms.uCover.value = cover; this.pipeline.paint(x, t); P.halve(t.tex); return t
  }
  private gas(seed: Vector3, gas: Vector3[], deep?: SpaceLook, star = seed) { return effect('space', deep ? GAS : GALAXY, { tNoise: u<any>(this.needNoise()), uSide: u(0), uSeed: u(seed), uGas1: u(gas[0]), uGas2: u(gas[1]), uGas3: u(gas[2]), uDense: u(0), uStar: u(star), uLook: u(new Vector4(deep?.density, deep?.dust, deep?.glow, 0)) }, { flags: { STEPS: this.size.gas } }) }
  /** Asks for all its shaders at once, beside the main thread of the card. The first scene may take its time to be built meanwhile. */
  early() {
    this.march.uniforms.tNoise.value = this.shadeFx.uniforms.tNoise.value = this.block; const P = this.pipeline, on = (format: GPUTextureFormat): Canvas => ({ w: 1, h: 1, colors: [], fine: [], formats: [format], samples: 1 })
    if (!this.noiser) void P.ahead([this.noiseFx], on('rgba8unorm')); void P.ahead([this.shadeFx], on('rgba8unorm')); void P.ahead([this.march, this.smoothFx], on(HDR)); void P.ahead([this.airFx], face(this.air)); void P.ahead([this.srcFx[0]], face(this.src)); void P.ahead([this.envFx[0]], face(this.env[0]))
  }
  /** Has the shader translated that paints a clear night, so that nobody waits for it at dusk. */
  dusk() { this.pipeline.later(() => { if (this.over) return /* another card has come meanwhile, and with it another of these */; const o = new Vector3(), x = this.gas(o, [o, o, o]); void this.pipeline.ahead([x], face(this.air)).then(() => x.dispose()) }) }
  /** What lies behind the air: the thin veils of a clear night, or the thick gas of deep space when it is given a look. */
  space(seed: Vector3, gas: [Vector3, Vector3, Vector3], deep?: SpaceLook, star = new Vector3(0, 1, 0)): Sheet {
    const P = this.pipeline.gpu.pictures, n = this.size.space, t = this.spaceMap ??= P.sheet('space', n, n, HDR, { layers: 6, dim: 'cube', mips: smaller(n) })
    const x = this.gas(seed, gas, deep, star)
    this.soon([[x, face(t)]], () => { if (t.card) { for (let f = 0; f < 6; f++) { x.uniforms.uSide.value = f; this.pipeline.paint(x, t, { side: f }) } P.halve(t.tex) } x.dispose() }); return t
  }
  paintAir() { this.pipeline.paint(this.airFx, this.air) }
  /** Works out the light the surroundings give, all at once or a part at a time. Returns the finished picture when it is done. */
  light(all: boolean, again = false): Sheet | null {
    const { pipeline } = this; if (this.envStep < 0 || again) { pipeline.together(() => this.srcFx.forEach((x, side) => pipeline.paint(x, this.src, { side }))); pipeline.gpu.pictures.halve(this.src.tex); this.envStep = 0; if (!all) return null }
    const to = this.env[this.envAt ^ 1], total = this.levels * 6
    pipeline.together(() => { for (let n = all ? total : 3; n > 0 && this.envStep < total; n--, this.envStep++) pipeline.paint(this.envFx[this.envStep], to, { side: this.envStep % 6, mip: Math.floor(this.envStep / 6) }) })
    if (this.envStep < total) return null
    this.envStep = -1; this.envAt ^= 1; return to
  }
  private get all() { return [this.noiseFx, this.shadeFx, this.march, this.smoothFx, this.airFx, ...this.srcFx, ...this.envFx] }
  private over = false
  dispose() { this.over = true; for (const t of [this.noise, this.raw, this.shadeMap, this.spaceMap, ...this.clouds, this.air, this.src, ...this.env]) t?.dispose(); for (const m of this.all) m.dispose() }
}
