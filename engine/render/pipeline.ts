// From the scene to the picture: HDR scene → ambient occlusion → water and effects → glow, light shafts, focus → grade.
import {
  BufferGeometry, Camera, CustomBlending, DataTexture, DepthTexture, DstColorFactor, Float32BufferAttribute, HalfFloatType, LinearFilter, Mesh, MultiplyBlending, NearestFilter, NoBlending,
  OrthographicCamera, PerspectiveCamera, RedFormat, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Texture, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, ZeroFactor, Matrix4, GLSL3,
} from 'three'
import { AIR_GLSL, GLOBALS } from './chunks'

/** Every knob of the final picture. Looks set these; games may change any of them at any time through g.look.post. */
export interface PostSettings {
  /** Overall brightness. */ exposure: number
  /** How strongly brightness adapts to the scene, 0..1. */ auto: number
  /** Film curve. */ tone: 'film' | 'agx' | 'neutral' | 'punch' | 'none'
  contrast: number; saturation: number
  /** Below 0 is cooler, above 0 warmer. */ warmth: number
  /** Below 0 is greener, above 0 pinker. */ tintShift: number
  /** Colour pushed into shadows and highlights, and how much. */ shadows: [number, number, number]; highlights: [number, number, number]; split: number
  /** Lifts black, as faded film does. */ fade: number
  bloom: number; bloomFrom: number
  /** Contact darkening. */ ao: number; aoRadius: number
  /** Light shafts from the sun. */ rays: number
  vignette: number; grain: number; fringe: number; sharpen: number
  /** Dark lines around things, in pixels at 1080p. */ ink: number; inkColor: [number, number, number]
  /** Blur away from the focus distance: 0 off, 1 strong. */ dof: number; focus: number; focusRange: number
  /** Blur towards the edges, for speed. */ rush: number
  /** Screen pixels per picture pixel, 0 for full detail. */ pixel: number
  /** Colours per channel, 0 for all. */ palette: number
  /** Colour laid over the picture, and how much. */ flash: [number, number, number, number]
}
export const POST_DEFAULTS: PostSettings = {
  exposure: 1, auto: 0.5, tone: 'film', contrast: 1.04, saturation: 1.06, warmth: 0, tintShift: 0, shadows: [0.45, 0.5, 0.62], highlights: [0.56, 0.51, 0.44], split: 0.12, fade: 0,
  bloom: 0.35, bloomFrom: 0.9, ao: 1, aoRadius: 0.9, rays: 0.5, vignette: 0.22, grain: 0.02, fringe: 0, sharpen: 0.25, ink: 0, inkColor: [0.05, 0.04, 0.08], dof: 0, focus: 10, focusRange: 6, rush: 0, pixel: 0, palette: 0, flash: [0, 0, 0, 0],
}
/** What a device can afford. */
export interface Quality { name: string; scale: number; maxPixels: number; msaa: number; ao: boolean; rays: boolean; bloom: boolean; dof: boolean; shadow: number; shadowFar: number; lights: number; grass: number; view: number; anisotropy: number }
export const QUALITIES: Record<string, Quality> = {
  low: { name: 'low', scale: 0.8, maxPixels: 9e5, msaa: 0, ao: false, rays: false, bloom: true, dof: false, shadow: 1024, shadowFar: 45, lights: 3, grass: 0.25, view: 0.6, anisotropy: 1 },
  medium: { name: 'medium', scale: 1, maxPixels: 1.6e6, msaa: 2, ao: false, rays: false, bloom: true, dof: true, shadow: 1536, shadowFar: 65, lights: 5, grass: 0.5, view: 0.8, anisotropy: 4 },
  high: { name: 'high', scale: 1, maxPixels: 3.7e6, msaa: 4, ao: true, rays: true, bloom: true, dof: true, shadow: 2048, shadowFar: 95, lights: 8, grass: 1, view: 1, anisotropy: 8 },
  ultra: { name: 'ultra', scale: 1, maxPixels: 8.3e6, msaa: 4, ao: true, rays: true, bloom: true, dof: true, shadow: 3072, shadowFar: 130, lights: 12, grass: 1.4, view: 1.3, anisotropy: 16 },
}

const VERT = /* glsl */`out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`
const HEAD = /* glsl */`precision highp float; in vec2 vUv; out vec4 o;`
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNearFar;
float viewZ( float d ) { return ( uNearFar.x * uNearFar.y ) / ( ( uNearFar.y - uNearFar.x ) * d - uNearFar.y ); }
vec3 viewPos( vec2 uv, float d ) { float z = viewZ( d ); return vec3( ( uv * 2.0 - 1.0 + uProj.zw ) / uProj.xy * -z, z ); }
`
const mat = (name: string, frag: string, uniforms: Record<string, any>, defines: Record<string, any> = {}) => new ShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERT, fragmentShader: HEAD + frag, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending })
const u = <T>(value: T) => ({ value })

export interface View { camera: PerspectiveCamera | OrthographicCamera; x: number; y: number; w: number; h: number }

/** Draws one view of the scene with every effect. */
export class Pipeline {
  readonly post: PostSettings = structuredClone(POST_DEFAULTS)
  quality: Quality = QUALITIES.high
  /** Things drawn after everything solid. They may read the solid picture (GLOBAL late.tScene, late.tDepth). */
  readonly late = new Scene()
  readonly lateUniforms = { tScene: u<Texture | null>(null), tDepth: u<Texture | null>(null), uRes: u(new Vector2()), uNearFar: u(new Vector2(0.1, 1000)) }
  /** Set by water and glass that need the picture behind them. */
  needsCopy = 0
  private quad: Mesh; private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private holder = new Scene()
  private sets = new Map<string, Targets>()
  private m: Record<string, ShaderMaterial> = {}
  private lum: WebGLRenderTarget[] = []; private lumIndex = 0; private lumFresh = true
  private frame = 0
  constructor(readonly gl: WebGLRenderer) {
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); geo.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.quad = new Mesh(geo); this.quad.frustumCulled = false; this.holder.add(this.quad)
    for (let i = 0; i < 2; i++) this.lum.push(new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }))
    this.build()
  }
  private build() {
    const m = this.m, depth = () => ({ tDepth: u(null), uProj: u(new Vector4()), uNearFar: u(new Vector2()) })
    m.ao = mat('ao', /* glsl */`${DEPTH}
uniform vec2 uTexel; uniform float uRadius; uniform float uFrame;
#define SLICES 3
#define STEPS 5
vec3 normalAt( vec2 uv, vec3 p, float d ) {
  vec2 e = uTexel; vec3 l = viewPos( uv - vec2( e.x, 0 ), texture( tDepth, uv - vec2( e.x, 0 ) ).r ), r = viewPos( uv + vec2( e.x, 0 ), texture( tDepth, uv + vec2( e.x, 0 ) ).r );
  vec3 b = viewPos( uv - vec2( 0, e.y ), texture( tDepth, uv - vec2( 0, e.y ) ).r ), t = viewPos( uv + vec2( 0, e.y ), texture( tDepth, uv + vec2( 0, e.y ) ).r );
  vec3 dx = abs( l.z - p.z ) < abs( r.z - p.z ) ? p - l : r - p, dy = abs( b.z - p.z ) < abs( t.z - p.z ) ? p - b : t - p;
  return normalize( cross( dx, dy ) );
}
void main() {
  float d = texture( tDepth, vUv ).r; if ( d >= 0.99999 ) { o = vec4( 1.0, 0.0, 0.0, 1.0 ); return; }
  vec3 p = viewPos( vUv, d ), n = normalAt( vUv, p, d ), v = normalize( -p );
  float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), noise2 = fract( noise * 7.31 + 0.37 );
  float rad = uRadius * ( 1.0 + min( 2.0, -p.z * 0.02 ) ); vec2 sr = 0.5 * rad * uProj.xy / -p.z; float px = sr.y / uTexel.y; if ( px < 1.5 ) { o = vec4( 1.0, -p.z, 0.0, 1.0 ); return; }
  sr *= min( 1.0, 90.0 / px ); float vis = 0.0;
  for ( int s = 0; s < SLICES; s ++ ) {
    float phi = ( float( s ) + noise ) * 3.14159265 / float( SLICES ); vec2 dir = vec2( cos( phi ), sin( phi ) );
    vec3 dv = vec3( dir, 0.0 ), ortho = dv - dot( dv, v ) * v, axis = normalize( cross( dv, v ) ), pn = n - axis * dot( n, axis );
    float pl = length( pn ), sg = sign( dot( ortho, pn ) ), cn = clamp( dot( pn, v ) / max( pl, 1e-4 ), -1.0, 1.0 ), na = sg * acos( cn );
    vec2 hc = vec2( -1.0 );
    for ( int side = 0; side < 2; side ++ ) for ( int i = 0; i < STEPS; i ++ ) {
      float t = ( float( i ) + noise2 ) / float( STEPS ); t = t * t + 0.03; vec2 q = vUv + ( side == 0 ? 1.0 : -1.0 ) * dir * sr * t;
      if ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) continue;
      vec3 sp = viewPos( q, texture( tDepth, q ).r ) - p; float len = length( sp ); float fall = clamp( 1.0 - ( len - rad * 0.4 ) / ( rad * 0.6 ), 0.0, 1.0 );
      float c = mix( -1.0, dot( sp, v ) / max( len, 1e-4 ), fall ); if ( side == 0 ) hc.x = max( hc.x, c ); else hc.y = max( hc.y, c );
    }
    float h1 = na + clamp( acos( clamp( hc.x, -1.0, 1.0 ) ) - na, -1.5707963, 1.5707963 ), h2 = na + clamp( -acos( clamp( hc.y, -1.0, 1.0 ) ) - na, -1.5707963, 1.5707963 );
    float sn = sin( na ); vis += pl * 0.25 * ( ( cn + 2.0 * h1 * sn - cos( 2.0 * h1 - na ) ) + ( cn + 2.0 * h2 * sn - cos( 2.0 * h2 - na ) ) );
  }
  o = vec4( clamp( vis / float( SLICES ), 0.0, 1.0 ), -p.z, 0.0, 1.0 );
}`, { ...depth(), uTexel: u(new Vector2()), uRadius: u(1), uFrame: u(0) })
    m.aoBlur = mat('aoBlur', /* glsl */`uniform sampler2D tMap; uniform vec2 uDir;
void main() { vec4 c = texture( tMap, vUv ); float s = c.r, w = 1.0; for ( int i = -3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec4 t = texture( tMap, vUv + uDir * float( i ) ); float k = exp( -abs( t.g - c.g ) / ( 0.03 * c.g + 0.02 ) ) * ( 1.0 - abs( float( i ) ) * 0.2 ); s += t.r * k; w += k; } o = vec4( s / w, c.g, 0.0, 1.0 ); }`, { tMap: u(null), uDir: u(new Vector2()) })
    m.aoMix = mat('aoMix', /* glsl */`${DEPTH} uniform sampler2D tMap; uniform float uAmount; uniform mat4 uCamWorld; uniform vec4 gFog; uniform vec3 gFogColor; uniform vec3 gFogSun; uniform vec4 gFogMix; uniform vec3 gSunDir; uniform vec2 uTexel;
${AIR_GLSL}
void main() { float d = texture( tDepth, vUv ).r; if ( d >= 0.99999 ) { o = vec4( 1.0 ); return; } vec3 p = viewPos( vUv, d );
  float s = 0.0, w = 0.0; for ( int x = 0; x < 2; x ++ ) for ( int y = 0; y < 2; y ++ ) { vec4 t = texture( tMap, vUv + ( vec2( x, y ) - 0.5 ) * uTexel ); float k = 1e-3 + exp( -abs( t.g + p.z ) / ( 0.03 * -p.z + 0.02 ) ); s += t.r * k; w += k; }
  float a = s / w; vec3 cam = uCamWorld[ 3 ].xyz, wp = ( uCamWorld * vec4( p, 1.0 ) ).xyz; float air = gecoAir( wp, cam ).a;
  a = mix( 1.0, pow( a, uAmount ), 1.0 - air ); o = vec4( mix( vec3( a ), pow( vec3( a ), vec3( 0.86, 0.96, 0.92 ) ), 0.7 ), 1.0 ); }`,
      { ...depth(), tMap: u(null), uAmount: u(1), uCamWorld: u(new Matrix4()), uTexel: u(new Vector2()), gFog: GLOBALS.gFog, gFogColor: GLOBALS.gFogColor, gFogSun: GLOBALS.gFogSun, gFogMix: GLOBALS.gFogMix, gSunDir: GLOBALS.gSunDir })
    m.aoMix.blending = MultiplyBlending; m.aoMix.premultipliedAlpha = true
    m.copy = mat('copy', /* glsl */`uniform sampler2D tMap; void main() { o = texture( tMap, vUv ); }`, { tMap: u(null) })
    m.down = mat('down', /* glsl */`uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst; uniform float uFrom;
vec3 s( vec2 f ) { return min( texture( tMap, vUv + f * uTexel ).rgb, vec3( 60.0 ) ); } float k( vec3 c ) { return 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
void main() { vec3 a = s( vec2( -2, 2 ) ), b = s( vec2( 0, 2 ) ), c = s( vec2( 2, 2 ) ), d = s( vec2( -2, 0 ) ), e = s( vec2( 0 ) ), f = s( vec2( 2, 0 ) ), g = s( vec2( -2, -2 ) ), h = s( vec2( 0, -2 ) ), i = s( vec2( 2, -2 ) ), j = s( vec2( -1, 1 ) ), l = s( vec2( 1, 1 ) ), m = s( vec2( -1, -1 ) ), n = s( vec2( 1, -1 ) );
  vec3 r; if ( uFirst > 0.5 ) { vec3 q0 = ( j + l + m + n ) * 0.25, q1 = ( a + b + d + e ) * 0.25, q2 = ( b + c + e + f ) * 0.25, q3 = ( d + e + g + h ) * 0.25, q4 = ( e + f + h + i ) * 0.25; vec4 w = vec4( k( q1 ), k( q2 ), k( q3 ), k( q4 ) ) * 0.125; float w0 = k( q0 ) * 0.5; r = ( q0 * w0 + q1 * w.x + q2 * w.y + q3 * w.z + q4 * w.w ) / ( w0 + dot( w, vec4( 1.0 ) ) );
    float br = max( r.r, max( r.g, r.b ) ); r *= smoothstep( uFrom * 0.6, uFrom * 1.6, br ) * 0.92 + 0.08; }
  else r = e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + l + m + n ) * 0.125;
  o = vec4( max( r, vec3( 0.0 ) ), 1.0 ); }`, { tMap: u(null), uTexel: u(new Vector2()), uFirst: u(0), uFrom: u(1) })
    m.up = mat('up', /* glsl */`uniform sampler2D tMap; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uMix;
void main() { vec3 r = vec3( 0.0 ); for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) r += texture( tMap, vUv + vec2( x, y ) * uTexel ).rgb * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) ) / 16.0; o = vec4( texture( tBase, vUv ).rgb + r * uMix, 1.0 ); }`, { tMap: u(null), tBase: u(null), uTexel: u(new Vector2()), uMix: u(1) })
    m.rayMask = mat('rayMask', /* glsl */`uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect;
void main() { float d = texture( tDepth, vUv ).r; vec2 q = ( vUv - uSun ) * vec2( uAspect, 1.0 ); float g = exp( -dot( q, q ) * 5.0 ); vec3 c = min( texture( tMap, vUv ).rgb, vec3( 6.0 ) ); o = vec4( d >= 0.99999 ? c * g : vec3( 0.0 ), 1.0 ); }`, { tMap: u(null), tDepth: u(null), uSun: u(new Vector2()), uAspect: u(1) })
    m.rayBlur = mat('rayBlur', /* glsl */`uniform sampler2D tMap; uniform vec2 uSun; uniform float uStep;
void main() { vec2 dir = ( uSun - vUv ) * uStep; float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec3 r = vec3( 0.0 ); float w = 0.0; for ( int i = 0; i < 12; i ++ ) { float k = 1.0 - float( i ) / 14.0; r += texture( tMap, vUv + dir * ( float( i ) + n ) ).rgb * k; w += k; } o = vec4( r / w, 1.0 ); }`, { tMap: u(null), uSun: u(new Vector2()), uStep: u(0.02) })
    m.lum = mat('lum', /* glsl */`uniform sampler2D tMap; uniform sampler2D tPrev; uniform float uK;
void main() { float s = 0.0, w = 0.0; for ( int x = 0; x < 5; x ++ ) for ( int y = 0; y < 5; y ++ ) { vec2 q = ( vec2( x, y ) + 0.5 ) / 5.0; float k = 1.2 - length( q - 0.5 ); vec3 c = texture( tMap, q ).rgb; s += log( dot( c, vec3( 0.25, 0.65, 0.1 ) ) + 0.002 ) * k; w += k; } float l = clamp( exp( s / w ), 0.004, 20.0 ); o = vec4( mix( texture( tPrev, vec2( 0.5 ) ).r, l, uK ), 0.0, 0.0, 1.0 ); }`, { tMap: u(null), tPrev: u(null), uK: u(1) })
    m.dof = mat('dof', /* glsl */`${DEPTH} uniform sampler2D tMap; uniform vec2 uTexel; uniform vec3 uFocus; uniform float uAspect;
float coc( float d ) { float z = -viewZ( d ); return clamp( ( abs( z - uFocus.x ) - uFocus.y * 0.35 ) / ( uFocus.y + z * 0.35 ), 0.0, 1.0 ) * uFocus.z; }
void main() { float c0 = coc( texture( tDepth, vUv ).r ); vec3 r = texture( tMap, vUv ).rgb; float w = 1.0; float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.28;
  for ( int i = 1; i < 28; i ++ ) { float t = float( i ), rr = sqrt( t / 28.0 ); a += 2.39996; vec2 q = vUv + vec2( cos( a ), sin( a ) * uAspect ) * rr * 0.014; float c = coc( texture( tDepth, q ).r ); float k = smoothstep( rr - 0.15, rr + 0.05, max( c, min( c0, c + 0.35 ) ) ) + 1e-4; r += min( texture( tMap, q ).rgb, vec3( 24.0 ) ) * k; w += k; }
  o = vec4( r / w, c0 ); }`, { ...depth(), tMap: u(null), uTexel: u(new Vector2()), uFocus: u(new Vector3(10, 6, 1)), uAspect: u(1) })
    m.final = mat('final', FINAL, {
      ...depth(), tMap: u(null), tBloom: u(null), tRays: u(null), tLum: u(null), tDof: u(null), uRes: u(new Vector2()), uTime: u(0),
      uA: u(new Vector4()), uB: u(new Vector4()), uC: u(new Vector4()), uD: u(new Vector4()), uE: u(new Vector4()), uF: u(new Vector4()), uShadows: u(new Vector3()), uHighlights: u(new Vector3()), uInk: u(new Vector4()), uFlash: u(new Vector4()), uTone: u(0), uOn: u(new Vector4()), uCamWorld: u(new Matrix4()),
      gFog: GLOBALS.gFog, gFogColor: GLOBALS.gFogColor, gFogSun: GLOBALS.gFogSun, gFogMix: GLOBALS.gFogMix, gSunDir: GLOBALS.gSunDir,
    })
    void CustomBlending; void DstColorFactor; void ZeroFactor
  }
  private targets(w: number, h: number): Targets {
    const key = `${w}x${h}x${this.quality.msaa}`; let t = this.sets.get(key)
    if (!t) { if (this.sets.size > 3) { for (const s of this.sets.values()) s.dispose(); this.sets.clear() } this.sets.set(key, t = new Targets(w, h, this.quality)) }
    return t
  }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.holder, this.cam) }

  /** Draws a view onto the screen (or into a target). */
  render(scene: Scene, view: View, dt: number, sunVisible: number, out: WebGLRenderTarget | null = null) {
    const { gl, m, post: P, quality: Q } = this, cam = view.camera, px = P.pixel > 0 ? P.pixel : 1
    const pr = gl.getPixelRatio(), W = Math.max(2, Math.round(view.w * pr)), H = Math.max(2, Math.round(view.h * pr)), w = Math.max(2, Math.round(W / px)), h = Math.max(2, Math.round(H / px)), T = this.targets(w, h)
    this.frame++
    const persp = (cam as PerspectiveCamera).isPerspectiveCamera, pm = cam.projectionMatrix.elements
    const setDepth = (x: ShaderMaterial) => { x.uniforms.tDepth.value = T.scene.depthTexture; x.uniforms.uProj?.value.set(pm[0], pm[5], pm[8], pm[9]); x.uniforms.uNearFar?.value.set(cam.near, cam.far) }
    // 1. everything solid
    gl.setRenderTarget(T.scene); gl.autoClear = true; gl.render(scene, cam); gl.autoClear = false
    // 2. contact shadows
    if (Q.ao && P.ao > 0 && persp) {
      setDepth(m.ao); m.ao.uniforms.uTexel.value.set(1 / T.ao[0].width, 1 / T.ao[0].height); m.ao.uniforms.uRadius.value = P.aoRadius; this.pass(m.ao, T.ao[0])
      m.aoBlur.uniforms.tMap.value = T.ao[0].texture; m.aoBlur.uniforms.uDir.value.set(1 / T.ao[0].width, 0); this.pass(m.aoBlur, T.ao[1])
      m.aoBlur.uniforms.tMap.value = T.ao[1].texture; m.aoBlur.uniforms.uDir.value.set(0, 1 / T.ao[0].height); this.pass(m.aoBlur, T.ao[0])
      setDepth(m.aoMix); m.aoMix.uniforms.tMap.value = T.ao[0].texture; m.aoMix.uniforms.uTexel.value.set(1 / T.ao[0].width, 1 / T.ao[0].height); m.aoMix.uniforms.uAmount.value = P.ao * 1.4; m.aoMix.uniforms.uCamWorld.value.copy(cam.matrixWorld)
      this.pass(m.aoMix, T.scene)
    }
    // 3. water, glass, particles
    if (this.late.children.length) {
      const L = this.lateUniforms
      if (this.needsCopy > 0) { m.copy.uniforms.tMap.value = T.scene.texture; this.pass(m.copy, T.copy) }
      L.tScene.value = T.copy.texture; L.tDepth.value = T.scene.depthTexture; L.uRes.value.set(w, h); L.uNearFar.value.set(cam.near, cam.far)
      gl.setRenderTarget(T.scene); gl.render(this.late, cam)
    }
    const src = T.scene.texture, F = m.final.uniforms
    // 4. glow
    if (Q.bloom && P.bloom > 0) {
      let from: Texture = src, fw = w, fh = h
      T.bloom.forEach((b, i) => { const x = m.down.uniforms; x.tMap.value = from; x.uTexel.value.set(1 / fw, 1 / fh); x.uFirst.value = i ? 0 : 1; x.uFrom.value = P.bloomFrom; this.pass(m.down, b); from = b.texture; fw = b.width; fh = b.height })
      for (let i = T.bloom.length - 2; i >= 0; i--) { const a = i === T.bloom.length - 2 ? T.bloom[i + 1] : T.bloomUp[i + 1], x = m.up.uniforms; x.tMap.value = a.texture; x.tBase.value = T.bloom[i].texture; x.uTexel.value.set(1 / a.width, 1 / a.height); x.uMix.value = 0.85; this.pass(m.up, T.bloomUp[i]) }
      F.tBloom.value = T.bloomUp[0].texture
      const x = m.lum.uniforms, prev = this.lum[this.lumIndex], next = this.lum[this.lumIndex ^= 1]; x.tMap.value = T.bloom[Math.min(3, T.bloom.length - 1)].texture; x.tPrev.value = prev.texture; x.uK.value = this.lumFresh ? 1 : 1 - Math.exp(-dt * 1.6); this.lumFresh = false; this.pass(m.lum, next); F.tLum.value = next.texture
    }
    // 5. shafts of light
    let rays = 0
    if (Q.rays && P.rays > 0 && sunVisible > 0) {
      const s = _v.copy(GLOBALS.gSunDir.value).multiplyScalar(1e4).add(cam.position as Vector3).project(cam)
      const facing = _v2.copy(GLOBALS.gSunDir.value).dot(_v3.set(0, 0, -1).transformDirection(cam.matrixWorld)), edge = Math.max(Math.abs(s.x), Math.abs(s.y))
      rays = facing > 0 ? sunVisible * Math.min(1, Math.max(0, 1.6 - edge) * 1.6) * Math.min(1, facing * 3) : 0
      if (rays > 0.01) {
        const sx = s.x * 0.5 + 0.5, sy = s.y * 0.5 + 0.5, x = m.rayMask.uniforms; x.tMap.value = src; x.tDepth.value = T.scene.depthTexture; x.uSun.value.set(sx, sy); x.uAspect.value = w / h; this.pass(m.rayMask, T.rays[0])
        const b = m.rayBlur.uniforms; b.uSun.value.set(sx, sy); b.tMap.value = T.rays[0].texture; b.uStep.value = 0.008; this.pass(m.rayBlur, T.rays[1]); b.tMap.value = T.rays[1].texture; b.uStep.value = 0.055; this.pass(m.rayBlur, T.rays[0]); F.tRays.value = T.rays[0].texture
      }
    }
    // 6. focus
    const dof = Q.dof && P.dof > 0 && persp
    if (dof) { setDepth(m.dof); m.dof.uniforms.tMap.value = src; m.dof.uniforms.uTexel.value.set(1 / w, 1 / h); m.dof.uniforms.uFocus.value.set(P.focus, P.focusRange, P.dof); m.dof.uniforms.uAspect.value = w / h; this.pass(m.dof, T.dof); F.tDof.value = T.dof.texture }
    // 7. the grade
    setDepth(m.final); F.tMap.value = src; F.uRes.value.set(w, h); F.uTime.value = GLOBALS.gTime.value % 100
    F.uA.value.set(P.exposure, P.auto * (F.tLum.value ? 1 : 0), P.contrast, P.saturation); F.uB.value.set(P.warmth, P.tintShift, P.split, P.fade); F.uC.value.set(Q.bloom ? P.bloom : 0, P.rays * rays, P.vignette, P.grain); F.uD.value.set(P.fringe, px > 1 ? 0 : P.sharpen, P.rush, P.palette)
    F.uShadows.value.fromArray(P.shadows); F.uHighlights.value.fromArray(P.highlights); F.uInk.value.set(...P.inkColor, P.ink * Math.max(1, h / 1080)); F.uFlash.value.fromArray(P.flash); F.uTone.value = { film: 0, agx: 1, neutral: 2, punch: 3, none: 4 }[P.tone]; F.uOn.value.set(dof ? 1 : 0, persp ? 1 : 0, 0, 0); F.uCamWorld.value.copy(cam.matrixWorld)
    this.quad.material = m.final; gl.setRenderTarget(out)
    if (!out) { gl.setViewport(view.x, view.y, view.w, view.h); gl.setScissor(view.x, view.y, view.w, view.h); gl.setScissorTest(true) }
    if (px > 1) T.scene.texture.magFilter = NearestFilter
    gl.render(this.holder, this.cam)
    if (px > 1) T.scene.texture.magFilter = LinearFilter
    if (!out) gl.setScissorTest(false)
    gl.autoClear = true
  }
  /** Forget brightness adaptation, for a hard cut. */
  cut() { this.lumFresh = true }
}
const _v = new Vector3(), _v2 = new Vector3(), _v3 = new Vector3()

class Targets {
  scene: WebGLRenderTarget; copy: WebGLRenderTarget; ao: WebGLRenderTarget[]; bloom: WebGLRenderTarget[] = []; bloomUp: WebGLRenderTarget[] = []; rays: WebGLRenderTarget[]; dof: WebGLRenderTarget
  constructor(w: number, h: number, q: Quality) {
    const half = (x: number, k: number) => Math.max(1, Math.round(x / k)), hdr = (a: number, b: number) => new WebGLRenderTarget(a, b, { type: HalfFloatType, depthBuffer: false })
    this.scene = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: q.msaa, depthBuffer: true, stencilBuffer: false })
    const d = this.scene.depthTexture = new DepthTexture(w, h, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter
    this.copy = hdr(half(w, 2), half(h, 2)); this.ao = [0, 1].map(() => hdr(half(w, 2), half(h, 2)))
    for (let i = 0, a = half(w, 2), b = half(h, 2); i < 6 && Math.min(a, b) > 3; i++, a = half(a, 2), b = half(b, 2)) { this.bloom.push(hdr(a, b)); this.bloomUp.push(hdr(a, b)) }
    this.rays = [0, 1].map(() => hdr(half(w, 4), half(h, 4))); this.dof = hdr(half(w, 2), half(h, 2))
  }
  dispose() { for (const t of [this.scene, this.copy, this.dof, ...this.ao, ...this.bloom, ...this.bloomUp, ...this.rays]) t.dispose(); this.scene.depthTexture?.dispose() }
}

const FINAL = /* glsl */`${DEPTH}
uniform sampler2D tMap, tBloom, tRays, tLum, tDof; uniform vec2 uRes; uniform float uTime, uTone; uniform vec4 uA, uB, uC, uD, uInk, uFlash, uOn; uniform vec3 uShadows, uHighlights; uniform mat4 uCamWorld;
uniform vec4 gFog; uniform vec3 gFogColor; uniform vec3 gFogSun; uniform vec4 gFogMix; uniform vec3 gSunDir;
${AIR_GLSL}
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 film( vec3 x ) { // ACES fit by Stephen Hill, a little gentler
  const mat3 A = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ), B = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  vec3 v = A * ( x * 0.95 ); v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 ); return clamp( B * v, 0.0, 1.0 ); }
vec3 agx( vec3 c ) { const mat3 I = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 ), O = mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 );
  c = I * max( c, vec3( 1e-10 ) ); c = clamp( ( log2( c ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  float l = lum( c ); c = l + 1.25 * ( pow( max( c, vec3( 0.0 ) ), vec3( 1.12 ) ) - l ); c = O * c; return pow( max( c, vec3( 0.0 ) ), vec3( 2.2 ) ); }
vec3 neutral( vec3 c ) { float x = min( c.r, min( c.g, c.b ) ), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off; float p = max( c.r, max( c.g, c.b ) ); if ( p < 0.76 ) return c; float d = 0.24, n = 1.0 - d * d / ( p + d - 0.76 ); c *= n / p; float g = 1.0 - 1.0 / ( 0.15 * ( p - n ) + 1.0 ); return mix( c, vec3( n ), g ); }
vec3 punch( vec3 x ) { x *= 1.05; float l = lum( x ); vec3 t = x * ( 1.0 + x / 9.0 ) / ( 1.0 + x ), tl = x * ( 1.0 + l / 9.0 ) / ( 1.0 + l ); return clamp( mix( tl, t, t ) * 1.12, 0.0, 1.0 ); }
vec3 scene( vec2 q ) { vec3 c = texture( tMap, q ).rgb; if ( uOn.x > 0.5 ) { vec4 d = texture( tDof, q ); c = mix( c, d.rgb, smoothstep( 0.04, 0.3, d.a ) ); } return c; }
void main() {
  vec2 q = vUv, c = q - 0.5; float asp = uRes.x / uRes.y, r2 = dot( c, c ); vec3 col;
  if ( uD.z > 0.0 ) { col = vec3( 0.0 ); float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); float k = uD.z * 0.09 * smoothstep( 0.02, 0.4, r2 ); for ( int i = 0; i < 9; i ++ ) col += scene( q - c * k * ( float( i ) + n ) / 9.0 ); col /= 9.0; }
  else if ( uD.x > 0.0 ) { vec2 e = c * r2 * uD.x * 0.05; col = vec3( scene( q + e ).r, scene( q ).g, scene( q - e ).b ); }
  else col = scene( q );
  if ( uD.y > 0.0 ) { vec2 t = 1.0 / uRes; vec3 a = texture( tMap, q + vec2( t.x, 0 ) ).rgb, b = texture( tMap, q - vec2( t.x, 0 ) ).rgb, d = texture( tMap, q + vec2( 0, t.y ) ).rgb, e = texture( tMap, q - vec2( 0, t.y ) ).rgb; vec3 av = ( a + b + d + e ) * 0.25; vec3 lo = min( min( a, b ), min( d, e ) ), hi = max( max( a, b ), max( d, e ) ); col = clamp( col + ( col - av ) * uD.y, min( lo, col ), max( hi, col ) ); }
  if ( uInk.w > 0.0 && uOn.y > 0.5 ) {
    vec2 t = uInk.w / uRes; float d0 = texture( tDepth, q ).r; float z = -viewZ( d0 ); vec4 dz; dz.x = -viewZ( texture( tDepth, q + vec2( t.x, 0 ) ).r ); dz.y = -viewZ( texture( tDepth, q - vec2( t.x, 0 ) ).r ); dz.z = -viewZ( texture( tDepth, q + vec2( 0, t.y ) ).r ); dz.w = -viewZ( texture( tDepth, q - vec2( 0, t.y ) ).r );
    float e1 = abs( dz.x + dz.y - 2.0 * z ) + abs( dz.z + dz.w - 2.0 * z ); float edge = smoothstep( 0.012, 0.05, e1 / z ) * ( min( z, min( min( dz.x, dz.y ), min( dz.z, dz.w ) ) ) < uNearFar.y * 0.98 ? 1.0 : 0.0 );
    vec3 p = viewPos( q, min( d0, 0.9999 ) ); float air = gecoAir( ( uCamWorld * vec4( p, 1.0 ) ).xyz, uCamWorld[ 3 ].xyz ).a; col = mix( col, uInk.rgb, edge * ( 1.0 - air ) * 0.92 );
  }
  if ( uC.x > 0.0 ) { vec3 b = texture( tBloom, q ).rgb; col += b * uC.x * 0.22; }
  if ( uC.y > 0.0 ) col += texture( tRays, q ).rgb * uC.y * 0.55;
  float ex = uA.x; if ( uA.y > 0.0 ) { float l = texture( tLum, vec2( 0.5 ) ).r; ex *= mix( 1.0, clamp( 0.24 / l, 0.35, 3.2 ), uA.y ); }
  col *= ex;
  col *= vec3( 1.0 + uB.x * 0.12, 1.0 - abs( uB.x ) * 0.01 - uB.y * 0.07, 1.0 - uB.x * 0.14 );
  if ( uTone < 0.5 ) col = film( col ); else if ( uTone < 1.5 ) col = agx( col ); else if ( uTone < 2.5 ) col = neutral( col ); else if ( uTone < 3.5 ) col = punch( col );
  col = pow( clamp( col, 0.0, 1.0 ), vec3( 1.0 / 2.2 ) );
  float l = lum( col ); col = mix( vec3( l ), col, uA.w ); col = ( col - 0.5 ) * uA.z + 0.5;
  vec3 st = mix( uShadows, uHighlights, smoothstep( 0.1, 0.85, l ) ); vec3 soft = mix( 2.0 * col * st + col * col * ( 1.0 - 2.0 * st ), sqrt( max( col, vec3( 0.0 ) ) ) * ( 2.0 * st - 1.0 ) + 2.0 * col * ( 1.0 - st ), step( 0.5, st ) ); col = mix( col, soft, uB.z * 2.0 );
  col = col * ( 1.0 - uB.w ) + uB.w * 0.35;
  float vg = smoothstep( 0.9, 0.25, length( c * vec2( mix( 1.0, asp, 0.35 ), 1.0 ) ) * 1.15 ); col *= mix( 1.0, vg, uC.z * 1.6 );
  col = mix( col, uFlash.rgb, uFlash.a * mix( 1.0, smoothstep( 0.0, 0.5, length( c ) ), 0.55 ) );
  float gn = fract( sin( dot( gl_FragCoord.xy + uTime * 61.7, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5; col += gn * uC.w * ( 1.0 - 0.6 * l );
  if ( uD.w > 1.0 ) { float bay = fract( 52.9829189 * fract( dot( floor( q * uRes ), vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; col = floor( col * uD.w + 0.5 + bay * 0.7 ) / uD.w; }
  else col += gn / 255.0;
  o = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
}`
/** A small tiling random texture, for shaders. */
export function noiseTexture(size = 64) { const d = new Uint8Array(size * size); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 255; const t = new DataTexture(d, size, size, RedFormat, UnsignedByteType); t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true; return t }
void RGBAFormat; void Camera
