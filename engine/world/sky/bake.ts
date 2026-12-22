// Pictures the sky paints once and then only looks at: a block of noise, the clouds, a small map of the air's colour, and the light it all gives.
import {
  BufferGeometry, Float32BufferAttribute, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix3, Mesh, NoBlending, OrthographicCamera, RepeatWrapping,
  RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGL3DRenderTarget, WebGLCubeRenderTarget, WebGLRenderTarget, type Data3DTexture, type WebGLRenderer,
} from 'three'
import { GAS_FRAG, type SpaceLook } from './space'
import { CLOUDS_GLSL, MARCH_FRAG, NOISE_FRAG, SHADE_FRAG, SKY_GLSL, SKY_PARS, SMOOTH_FRAG, SPACE_FRAG } from './glsl'

const VERT = /* glsl */`out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`
const HEAD = /* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o;`
export const u = <T>(value: T) => ({ value })
export const passMaterial = (name: string, fragmentShader: string, uniforms: Record<string, any>, defines: Record<string, any> = {}) => new ShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending })

/** Everything the sky's shaders read. One set, shared by the dome, the air and the light. */
export const skyUniforms = () => ({
  uZen: u(new Vector3()), uMidA: u(new Vector3()), uMidS: u(new Vector3()), uHorA: u(new Vector3()), uHorS: u(new Vector3()), uGlow: u(new Vector3()), uLight: u(new Vector3()), uLit: u(new Vector3()), uLitA: u(new Vector3()), uHi: u(new Vector3()), uLo: u(new Vector3()), uGround: u(new Vector3()),
  uSun: u(new Vector3(0, 1, 0)), uKey: u(new Vector3(0, 1, 0)), uAir: u(new Vector4(1, 1, 2, 0)), tCloudA: u<any>(null), tCloudB: u<any>(null), uDriftA: u(new Vector4(0, 0, 1, 0)), uDriftB: u(new Vector4(0, 0, 1, 0)), uFade: u(0), uMode: u(new Vector4()), tSpace: u<any>(null), tPicture: u<any>(null), tBackdrop: u<any>(null), uPicture: u(new Vector4()),
})
export type SkyUniforms = ReturnType<typeof skyUniforms>

/** Runs a shader over a picture. */
export class Painter {
  private quad: Mesh; private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private holder = new Scene()
  constructor(readonly gl: WebGLRenderer) {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.quad = new Mesh(g); this.quad.frustumCulled = false; this.holder.add(this.quad)
  }
  /** Hands shaders to the driver ahead of time; it translates them side by side while the game loads. */
  warm(list: ShaderMaterial[]) {
    const { gl } = this, back = gl.getRenderTarget(), s = new Scene(), t = new WebGLRenderTarget(1, 1, { depthBuffer: false }); for (const m of list) { const q = new Mesh(this.quad.geometry, m); q.frustumCulled = false; s.add(q) }
    gl.setRenderTarget(t); gl.compile(s, this.cam); gl.setRenderTarget(back); t.dispose()
  }
  run(m: ShaderMaterial, to: WebGLRenderTarget | WebGLCubeRenderTarget | WebGL3DRenderTarget, layer = 0, mip = 0, box?: [number, number, number, number]) {
    const { gl } = this, back = gl.getRenderTarget(), auto = gl.autoClear, size = to.width >> mip
    if (mip || (to as any).isWebGLCubeRenderTarget) to.viewport.set(0, 0, size, size)
    if (box) { to.scissorTest = true; to.scissor.set(...box) }
    this.quad.material = m; gl.autoClear = false; gl.setRenderTarget(to, layer, mip); gl.render(this.holder, this.cam)
    to.viewport.set(0, 0, to.width, to.height); to.scissorTest = false; gl.autoClear = auto; gl.setRenderTarget(back)
  }
}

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
// Axes of the six faces of a cube picture: right, up, forward.
const FACES = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]].map((a) => new Matrix3().fromArray(a))

export class Bakery {
  readonly paint: Painter
  private noise?: WebGL3DRenderTarget; private noiseMat = passMaterial('noise', NOISE_FRAG, { uZ: u(0), uOne: u(1) }); private shadeMat = passMaterial('cloud shadows', SHADE_FRAG, { tNoise: u<any>(null), uCover: u(0) }); private march: ShaderMaterial; private job?: { to: WebGLRenderTarget; at: number }; private raw?: WebGLRenderTarget; private smoothMat = passMaterial('cloud smooth', SMOOTH_FRAG, { tMap: u<any>(null), uTexel: u(new Vector2()) })
  readonly clouds: WebGLRenderTarget[] = []
  readonly air: WebGLRenderTarget; private airMat: ShaderMaterial
  private src: WebGLCubeRenderTarget; private srcMat: ShaderMaterial; private env: WebGLCubeRenderTarget[]; private envMat: ShaderMaterial; private envAt = 0; private envStep = -1; readonly levels: number
  constructor(readonly gl: WebGLRenderer, readonly size: BakeSize, readonly sky: SkyUniforms) {
    this.paint = new Painter(gl)
    this.march = passMaterial('clouds', MARCH_FRAG, { uSteps: u(new Vector2(size.steps, size.light)), tNoise: u<any>(null), uSunDir: u(new Vector3()), uShift: u(new Vector3()), uCloud: u(new Vector4()), uMore: u(new Vector4()) }, { SPREAD: size.light > 6 ? 1.55 : 1.8, LEAP: size.steps > 150 ? '1.0' : size.steps > 80 ? '1.6' : '2.3' })
    this.air = new WebGLRenderTarget(64, 64, { type: HalfFloatType, depthBuffer: false })
    this.airMat = passMaterial('air', /* glsl */`${HEAD} ${SKY_PARS} ${SKY_GLSL} ${CLOUDS_GLSL}
void main() { vec2 q = ( vUv - 0.5 ) / 0.48; float r = length( q ), lo = 0.0, hi = 1.0; for ( int i = 0; i < 12; i ++ ) { float s = 0.5 * ( lo + hi ), p = sqrt( 1.0 - s * s * s * s ); if ( p / ( p + s ) > r ) lo = s; else hi = s; }
  float y = r >= 1.0 ? 0.0 : lo * lo; vec3 d = vec3( q / max( r, 1e-4 ) * sqrt( 1.0 - y * y ), y ).xzy, col = skyAir( d ) + skyGlow( d, 0.0 );
  if ( uAir.y > 0.0 ) { vec3 e = normalize( vec3( d.x, max( d.y, 0.045 ), d.z ) ); vec4 c = cloudsAt( e, 5.0 ) * uAir.y; col = col * ( 1.0 - c.a ) + paintClouds( c, e, col ); } // the haze takes the colour of the clouds behind it
  o = vec4( col, 1.0 ); }`, sky)
    const cube = (n: number, mips: boolean) => new WebGLCubeRenderTarget(n, { type: HalfFloatType, colorSpace: LinearSRGBColorSpace, minFilter: LinearMipmapLinearFilter, generateMipmaps: mips, depthBuffer: false })
    this.src = cube(size.env, true); this.levels = Math.log2(size.env) - 2
    this.env = [0, 1].map(() => { const t = cube(size.env, false); for (let l = 0; l < this.levels; l++) (t.texture.mipmaps as any).push({ width: size.env >> l, height: size.env >> l }); t.texture.name = 'sky light'; (t.texture as any).isPMREMTexture = true; return t })
    this.srcMat = passMaterial('surroundings', /* glsl */`${HEAD} uniform mat3 uFace; ${SKY_PARS} ${SKY_GLSL} ${CLOUDS_GLSL}
void main() { vec3 d = normalize( uFace * vec3( vUv * 2.0 - 1.0, 1.0 ) ), air = mix( skyAir( d ) + skyGlow( d, 0.0 ), uMode.y > 0.0 ? skyPicture( d, 0.0 ) : vec3( 0.0 ), uMode.y ); if ( uAir.y > 0.0 ) { vec4 c = cloudsAt( d, 2.0 ) * smoothstep( -0.02, 0.02, d.y ) * uAir.y; air = air * ( 1.0 - c.a ) + paintClouds( c, d, air ); }
  vec3 col = mix( mix( uGround, air, smoothstep( -0.05, 0.03, d.y ) ), air, uMode.y );
  if ( uMode.x > 0.0 ) col = mix( col, textureLod( tSpace, d, 2.0 ).rgb + uGround * ( 0.6 - 0.4 * d.y ), uMode.x );
  // two soft boxes and a strip, for shiny things in a room
  if ( uMode.z > 0.0 && d.y > 0.05 ) { vec2 p = d.xz / d.y; vec2 a = smoothstep( vec2( 0.55, 0.4 ), vec2( 0.35, 0.24 ), abs( p - vec2( 0.75, -0.5 ) ) ), b = smoothstep( vec2( 0.3, 1.3 ), vec2( 0.18, 0.9 ), abs( p - vec2( -1.7, 0.4 ) ) ); col += ( uZen * 1.5 + 0.004 ) * ( a.x * a.y * 7.0 + b.x * b.y * 3.5 ) * uMode.z; }
  o = vec4( col, 1.0 ); }`, { ...sky, uFace: u(FACES[0]) })
    // The same filter three.js uses for surroundings, with fewer samples, because nothing here is small and bright.
    this.envMat = passMaterial('sky light', /* glsl */`${HEAD} uniform samplerCube tMap; uniform mat3 uFace; uniform float uRough; uniform float uSize; uniform int uCount;
float vdc( uint b ) { b = ( b << 16u ) | ( b >> 16u ); b = ( ( b & 0x55555555u ) << 1u ) | ( ( b & 0xAAAAAAAAu ) >> 1u ); b = ( ( b & 0x33333333u ) << 2u ) | ( ( b & 0xCCCCCCCCu ) >> 2u ); b = ( ( b & 0x0F0F0F0Fu ) << 4u ) | ( ( b & 0xF0F0F0F0u ) >> 4u ); b = ( ( b & 0x00FF00FFu ) << 8u ) | ( ( b & 0xFF00FF00u ) >> 8u ); return float( b ) * 2.3283064365386963e-10; }
void main() { vec3 n = normalize( uFace * vec3( vUv * 2.0 - 1.0, 1.0 ) ); if ( uRough < 0.01 ) { o = vec4( textureLod( tMap, n, 0.0 ).rgb, 1.0 ); return; }
  float a = uRough * uRough, a2 = a * a; vec3 up = abs( n.z ) < 0.999 ? vec3( 0, 0, 1 ) : vec3( 1, 0, 0 ), tx = normalize( cross( up, n ) ), ty = cross( n, tx ), sum = vec3( 0.0 ); float w = 0.0, bias = log2( uSize ) + 0.5 * log2( 6.0 / ( float( uCount ) * a2 ) ) + 0.5;
  for ( int i = 0; i < uCount; i ++ ) { float x = ( float( i ) + 0.5 ) / float( uCount ), f = 6.283185307 * vdc( uint( i ) ), q = 1.0 / ( 1.0 - x + a2 * x ), nl = ( 1.0 - x - a2 * x ) * q; if ( nl <= 0.0 ) continue;
    vec3 l = n * nl + ( tx * cos( f ) + ty * sin( f ) ) * 2.0 * a * sqrt( x * ( 1.0 - x ) ) * q; sum += textureLod( tMap, l, max( log2( a2 * q ) + bias, 0.0 ) ).rgb * nl; w += nl; }
  o = vec4( sum / w, 1.0 ); }`, { tMap: u<any>(this.src.texture), uFace: u(FACES[0]), uRough: u(0), uSize: u(size.env), uCount: u(size.samples) })
  }
  /** The block of noise, for others who need some. */
  get volume() { return this.needNoise().texture as any as Data3DTexture }
  /** Is it in the middle of working out the light? */
  get lighting() { return this.envStep >= 0 }
  private needNoise() {
    if (this.noise) return this.noise
    const n = this.size.noise, t = this.noise = new WebGL3DRenderTarget(n, n, n, { type: UnsignedByteType, format: RGBAFormat, depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, wrapS: RepeatWrapping, wrapT: RepeatWrapping })
    ;(t.texture as any).wrapR = RepeatWrapping; t.texture.mipmapsAutoUpdate = false
    for (let z = 0; z < n; z++) { if (z === n - 1) t.texture.mipmapsAutoUpdate = true; this.noiseMat.uniforms.uZ.value = (z + 0.5) / n; this.paint.run(this.noiseMat, t, z) }
    return t
  }
  /** A picture to paint clouds into: 0 or 1. */
  target(i: number) { return this.clouds[i] ??= this.picture(true) }
  private picture(mips: boolean) { return new WebGLRenderTarget(this.size.clouds, this.size.clouds, { type: HalfFloatType, depthBuffer: false, minFilter: mips ? LinearMipmapLinearFilter : LinearFilter, magFilter: LinearFilter, generateMipmaps: mips }) }
  /** Starts painting clouds. Call step() until it says true. */
  begin(i: number, c: CloudLook) {
    const m = this.march.uniforms; m.tNoise.value = this.needNoise().texture; m.uSunDir.value.copy(c.sun); m.uShift.value.copy(c.shift); m.uCloud.value.set(c.cover, c.thick, c.tall, c.high); m.uMore.value.set(c.cover > 0.9 ? 0.6 : 0, this.size.noise < 128 ? -0.5 : 0, 0.013, 0)
    this.raw ??= this.picture(false); this.job = { to: this.target(i), at: 0 }
  }
  get busy() { return !!this.job }
  /** How many tiles one picture takes. */
  get tiles() { return (this.size.clouds / this.size.tile) ** 2 }
  /** Paints some tiles. True when the picture is finished. */
  step(tiles: number): boolean {
    const j = this.job; if (!j) return true
    const { tile, clouds } = this.size, n = clouds / tile
    for (; tiles > 0 && j.at < n * n; tiles--) {
      const k = j.at++, x = k % n, y = Math.floor(k / n), far = Math.hypot(Math.max(0, Math.abs(x + 0.5 - n / 2) - 0.5), Math.max(0, Math.abs(y + 0.5 - n / 2) - 0.5)) / n
      if (far > 0.5) { tiles++; continue } // outside the round picture
      this.paint.run(this.march, this.raw!, 0, 0, [x * tile, y * tile, tile, tile])
    }
    if (j.at < n * n) return false
    const m = this.smoothMat.uniforms; m.tMap.value = this.raw!.texture; m.uTexel.value.set(1 / clouds, 1 / clouds); this.paint.run(this.smoothMat, j.to); this.job = undefined; return true
  }
  private shadeMap?: WebGLRenderTarget; private spaceMap?: WebGLCubeRenderTarget
  /** The shadows clouds throw on the land. */
  shade(cover: number) {
    const t = this.shadeMap ??= new WebGLRenderTarget(256, 256, { type: UnsignedByteType, depthBuffer: false, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 4 })
    const m = this.shadeMat; m.uniforms.tNoise.value = this.needNoise().texture; m.uniforms.uCover.value = cover; this.paint.run(m, t); return t.texture
  }
  /** What lies behind the air: the thin veils of a clear night, or the thick gas of deep space when it is given a look. */
  space(seed: Vector3, gas: [Vector3, Vector3, Vector3], deep?: SpaceLook, star = new Vector3(0, 1, 0)) {
    const t = this.spaceMap ??= new WebGLCubeRenderTarget(this.size.space, { type: HalfFloatType, colorSpace: LinearSRGBColorSpace, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false })
    const m = passMaterial('space', deep ? GAS_FRAG : SPACE_FRAG, { tNoise: u<any>(this.needNoise().texture), uFace: u(FACES[0]), uSeed: u(seed), uGas1: u(gas[0]), uGas2: u(gas[1]), uGas3: u(gas[2]), uDense: u(0), uStar: u(star), uLook: u(new Vector4(deep?.density, deep?.dust, deep?.glow, 0)) }, { STEPS: this.size.gas })
    for (let f = 0; f < 6; f++) { t.texture.mipmapsAutoUpdate = f === 5; m.uniforms.uFace.value = FACES[f]; this.paint.run(m, t, f) } m.dispose(); return t.texture
  }
  paintAir() { this.paint.run(this.airMat, this.air) }
  /** Works out the light the surroundings give, all at once or a part at a time. Returns the finished picture when it is done. */
  light(all: boolean, again = false) {
    if (this.envStep < 0 || again) { for (let f = 0; f < 6; f++) { this.src.texture.mipmapsAutoUpdate = f === 5; this.srcMat.uniforms.uFace.value = FACES[f]; this.paint.run(this.srcMat, this.src, f) } this.envStep = 0; if (!all) return null }
    const to = this.env[this.envAt ^ 1], total = this.levels * 6
    for (let n = all ? total : 3; n > 0 && this.envStep < total; n--, this.envStep++) { const l = Math.floor(this.envStep / 6), x = this.envMat.uniforms, k = l / (this.levels - 1); x.uRough.value = 1 - Math.sqrt(1 - k); x.uFace.value = FACES[this.envStep % 6]; this.paint.run(this.envMat, to, this.envStep % 6, l) }
    if (this.envStep < total) return null
    this.envStep = -1; this.envAt ^= 1; return to.texture
  }
  /** Every shader needed for a first picture. */
  warm() { this.paint.warm(this.all) }
  private get all() { return [this.noiseMat, this.shadeMat, this.march, this.smoothMat, this.airMat, this.srcMat, this.envMat] }
  dispose() { for (const t of [this.noise, this.raw, this.shadeMap, this.spaceMap, ...this.clouds, this.air, this.src, ...this.env]) t?.dispose(); for (const m of this.all) m.dispose() }
}
