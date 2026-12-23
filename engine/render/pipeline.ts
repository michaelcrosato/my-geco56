// From the scene to the picture: HDR scene → ambient occlusion → water and effects → glow, light shafts, focus → grade.
import {
  AlwaysDepth, BufferGeometry, DataTexture, DepthStencilFormat, DepthTexture, Float32BufferAttribute, GLSL3, HalfFloatType, LinearMipmapLinearFilter, Matrix4, Mesh, MeshDepthMaterial, MultiplyBlending, NearestFilter, NoBlending, OrthographicCamera, RedFormat, RepeatWrapping, Scene, ShaderMaterial,
  UnsignedByteType, UnsignedInt248Type, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Material, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three'
import { AIR_GLSL, AIR_PARS, GLOBALS } from './chunks'
import { solidTexture } from '../core/assets'

/** Every knob of the final picture. Looks set these; games may change any of them at any time through g.look.post. */
export interface PostSettings {
  /** Overall brightness. */ exposure: number
  /** Faint light round the player where it is too dark to see, through the eyes or from behind. 1 is normal, 0 none. */ eyes: number
  /** How strongly brightness adapts to the scene, 0..1. */ auto: number
  /** Indoors and at night: lifts the dark parts of the picture and holds the bright ones, each by itself, as the eye does. 0 none, 1 strong. */ local: number
  /** Film curve. */ tone: 'film' | 'agx' | 'neutral' | 'punch' | 'none'
  contrast: number; saturation: number
  /** Takes the colour out of what is dark, as the eye does at night. 0 not at all, 1 to grey. */ gloom: number
  /** Below 0 is cooler, above 0 warmer. */ warmth: number
  /** Below 0 is greener, above 0 pinker. */ tintShift: number
  /** Colour pushed into shadows and highlights, and how much. */ shadows: [number, number, number]; highlights: [number, number, number]; split: number
  /** Lifts black, as faded film does, towards the colour of the shadows. */ fade: number
  bloom: number; bloomFrom: number
  /** Contact darkening. */ ao: number; aoRadius: number
  /** Light shafts from the sun. */ rays: number
  vignette: number; grain: number; fringe: number; sharpen: number
  /** Dark lines around things, in pixels at 1080p. */ ink: number; inkColor: [number, number, number]
  /** Blur away from the focus distance: 0 off, 1 strong. */ dof: number; focus: number; focusRange: number
  /** Fades what lies well behind the focus: paler, greyer, softer, so that play stands out. 0 off, 1 strong. By itself (-1) it is 0.5 for the 'side' camera and takes the place of dof where a device cannot blur. */ backdrop: number
  /** Blur towards the edges, for speed. */ rush: number
  /** Screen pixels per picture pixel, 0 for full detail. */ pixel: number
  /** Colours per channel, 0 for all. */ palette: number
  /** Colour laid over the picture, and how much. */ flash: [number, number, number, number]
}
const _tint = new Vector3()
export const POST_DEFAULTS: PostSettings = {
  exposure: 1, eyes: 1, auto: 0.4, local: 0.4, tone: 'film', contrast: 1.05, saturation: 1.06, gloom: 0, warmth: 0, tintShift: 0, shadows: [0.45, 0.5, 0.62], highlights: [0.56, 0.51, 0.44], split: 0.12, fade: 0,
  bloom: 0.35, bloomFrom: 0.9, ao: 1, aoRadius: 0.9, rays: 0.5, vignette: 0.2, grain: 0.016, fringe: 0, sharpen: 0.25, ink: 0, inkColor: [0.05, 0.04, 0.08], dof: 0, focus: 10, focusRange: 6, backdrop: -1, rush: 0, pixel: 0, palette: 0, flash: [0, 0, 0, 0],
}
/** What a device can afford. */
export interface Quality { name: string; scale: number; maxPixels: number; msaa: number; /** Smooths edges in the finished picture as well. */ smooth: boolean; ao: boolean; rays: boolean; bloom: boolean; dof: boolean; shadow: number; shadowFar: number; /** Samples for the edge of a sun shadow; above 6 they soften with distance. */ taps: number; lights: number; grass: number; view: number; anisotropy: number }
export const QUALITIES: Record<string, Quality> = {
  low: { name: 'low', scale: 0.8, maxPixels: 1.25e6, msaa: 0, smooth: true, ao: false, rays: false, bloom: true, dof: false, shadow: 1024, shadowFar: 45, taps: 4, lights: 3, grass: 0.25, view: 0.6, anisotropy: 1 },
  medium: { name: 'medium', scale: 1, maxPixels: 1.6e6, msaa: 2, smooth: true, ao: false, rays: false, bloom: true, dof: true, shadow: 1536, shadowFar: 65, taps: 6, lights: 5, grass: 0.5, view: 0.8, anisotropy: 4 },
  high: { name: 'high', scale: 1, maxPixels: 3.7e6, msaa: 4, smooth: true, ao: true, rays: true, bloom: true, dof: true, shadow: 2048, shadowFar: 110, taps: 24, lights: 8, grass: 1, view: 1, anisotropy: 8 },
  ultra: { name: 'ultra', scale: 1, maxPixels: 8.3e6, msaa: 4, smooth: true, ao: true, rays: true, bloom: true, dof: true, shadow: 3072, shadowFar: 150, taps: 32, lights: 12, grass: 1.4, view: 1.3, anisotropy: 16 },
}

const VERT = /* glsl */`out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`
const HEAD = /* glsl */`precision highp float; in vec2 vUv; out vec4 o;`
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNearFar;
float viewZ( float d ) { return ( uNearFar.x * uNearFar.y ) / ( ( uNearFar.y - uNearFar.x ) * d - uNearFar.y ); }
vec3 viewPos( vec2 uv, float d ) { float z = viewZ( d ); return vec3( ( uv * 2.0 - 1.0 + uProj.zw ) / uProj.xy * -z, z ); }
`
// How sharply the depth bends at a place, as a share of its distance: 0 on flat ground, large at the rim of a thing.
const BEND = /* glsl */`
float bend( vec2 q, vec2 t ) {
  float z = -viewZ( texture( tDepth, q ).r ); vec4 d = -vec4( viewZ( texture( tDepth, q + vec2( t.x, 0 ) ).r ), viewZ( texture( tDepth, q - vec2( t.x, 0 ) ).r ), viewZ( texture( tDepth, q + vec2( 0, t.y ) ).r ), viewZ( texture( tDepth, q - vec2( 0, t.y ) ).r ) );
  return min( z, min( min( d.x, d.y ), min( d.z, d.w ) ) ) < uNearFar.y * 0.98 ? ( abs( d.x + d.y - 2.0 * z ) + abs( d.z + d.w - 2.0 * z ) ) / z : 0.0;
}
`
const mat = (name: string, frag: string, uniforms: Record<string, any>, defines: Record<string, any> = {}) => new ShaderMaterial({ name, glslVersion: GLSL3, vertexShader: VERT, fragmentShader: HEAD + frag, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending })
const u = <T>(value: T) => ({ value })

export interface View { camera: PerspectiveCamera | OrthographicCamera; x: number; y: number; w: number; h: number }

/** Draws one view of the scene with every effect. */
export class Pipeline {
  readonly post: PostSettings = structuredClone(POST_DEFAULTS)
  /** @internal How far the game has turned the place down, 0 to 1: the eye must not make up for that. */ dim = 1
  /** What a look grades differently by lamplight, and what it has instead under the sky; a setting that the game changed is left alone. */ lamplight?: { to: Partial<PostSettings>; from: PostSettings }
  /** 1 in a room, 0 under the sky. */ room = 0
  /** What the player has set the brightness to, -1 to 1: lifts or lowers what is dark, white stays white. */ bright = 0
  quality: Quality = QUALITIES.high
  /** Things drawn after everything solid. They may read the solid picture (GLOBAL late.tScene, late.tDepth). */
  readonly late = new Scene()
  readonly lateUniforms = { tScene: u<Texture | null>(null), tDepth: u<Texture | null>(null), uRes: u(new Vector2()), uNearFar: u(new Vector2(0.1, 1000)) }
  /** Set by water and glass that need the picture behind them. */
  needsCopy = 0
  /** The light whose shadows cut beams into the air, and how much dust there is to show them (per metre). */
  sun?: Object3D; /** How strongly this view's backdrop fades, worked out from post.backdrop and the camera. */ backdrop = 0; dust = 0.0008; /** Scale of the scene for contact darkening. */ size = 1
  private quad: Mesh; private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); private holder = new Scene()
  private sets = new Map<string, Targets>()
  private m: Record<string, ShaderMaterial> = {}
  private lum: WebGLRenderTarget[] = []; private lumIndex = 0; private lumFresh = true
  private frame = 0; private white = solidTexture(255, 255, 255)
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
  ivec2 px4 = ivec2( gl_FragCoord.xy ) & 3; float noise = float( ( ( px4.x + px4.y ) & 3 ) * 4 + px4.x ) / 16.0 + 0.03, noise2 = float( ( px4.y - px4.x ) & 3 ) * 0.25 + 0.125;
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
void main() { vec4 c = texture( tMap, vUv ); float s = c.r, w = 1.0; vec2 l = texture( tMap, vUv - uDir ).rg, r = texture( tMap, vUv + uDir ).rg; float g = abs( l.g - c.g ) < abs( r.g - c.g ) ? c.g - l.g : r.g - c.g; // follow the slope of the surface
  for ( int i = -2; i <= 2; i ++ ) { if ( i == 0 ) continue; vec4 t = texture( tMap, vUv + uDir * float( i ) ); float k = exp( -abs( t.g - c.g - g * float( i ) ) / ( 0.012 * c.g + 0.01 ) ) * ( abs( i ) == 2 ? 0.5 : 1.0 ); s += t.r * k; w += k; } o = vec4( s / w, c.g, 0.0, 1.0 ); }`, { tMap: u(null), uDir: u(new Vector2()) })
    m.aoMix = mat('aoMix', /* glsl */`${DEPTH} uniform sampler2D tMap; uniform sampler2D tLit; uniform float uAmount; uniform mat4 uCamWorld; uniform vec2 uTexel; ${AIR_PARS}
${AIR_GLSL}
void main() { float d = texture( tDepth, vUv ).r; if ( d >= 0.99999 ) { o = vec4( 1.0 ); return; } vec3 p = viewPos( vUv, d );
  float s = 0.0, w = 0.0; for ( int x = 0; x < 2; x ++ ) for ( int y = 0; y < 2; y ++ ) { vec4 t = texture( tMap, vUv + ( vec2( x, y ) - 0.5 ) * uTexel ); float k = 1e-3 + exp( -abs( t.g + p.z ) / ( 0.03 * -p.z + 0.02 ) ); s += t.r * k; w += k; }
  float a = s / w; vec3 cam = uCamWorld[ 3 ].xyz, wp = ( uCamWorld * vec4( p, 1.0 ) ).xyz; float air = gecoAirAmount( wp, cam );
  a = mix( 1.0, pow( a, uAmount ), ( 1.0 - air ) * clamp( texture( tLit, vUv ).a, 0.0, 1.0 ) ); o = vec4( mix( vec3( a ), pow( vec3( a ), vec3( 0.86, 0.96, 0.92 ) ), 0.7 ), 1.0 ); }`,
      { ...depth(), tMap: u(null), tLit: u(null), uAmount: u(1), uCamWorld: u(new Matrix4()), uTexel: u(new Vector2()) })
    m.aoMix.blending = MultiplyBlending; m.aoMix.premultipliedAlpha = true
    m.depth = mat('depth', /* glsl */`uniform sampler2D tDepth; void main() { gl_FragDepth = texture( tDepth, vUv ).r; o = vec4( 0.0 ); }`, { tDepth: u(null) }); m.depth.depthTest = m.depth.depthWrite = true; m.depth.depthFunc = AlwaysDepth
    m.copy = mat('copy', /* glsl */`uniform sampler2D tMap; void main() { o = texture( tMap, vUv ); }`, { tMap: u(null) })
    m.down = mat('down', /* glsl */`uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst; uniform float uFrom;
vec3 s( vec2 f ) { return min( texture( tMap, vUv + f * uTexel ).rgb, vec3( 60.0 ) ); } float k( vec3 c ) { return 1.0 / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
void main() { vec3 a = s( vec2( -2, 2 ) ), b = s( vec2( 0, 2 ) ), c = s( vec2( 2, 2 ) ), d = s( vec2( -2, 0 ) ), e = s( vec2( 0 ) ), f = s( vec2( 2, 0 ) ), g = s( vec2( -2, -2 ) ), h = s( vec2( 0, -2 ) ), i = s( vec2( 2, -2 ) ), j = s( vec2( -1, 1 ) ), l = s( vec2( 1, 1 ) ), m = s( vec2( -1, -1 ) ), n = s( vec2( 1, -1 ) );
  vec3 r; float mean; /* alpha carries the logarithm of the brightness down to the light meter */
  if ( uFirst > 0.5 ) { vec3 q0 = ( j + l + m + n ) * 0.25, q1 = ( a + b + d + e ) * 0.25, q2 = ( b + c + e + f ) * 0.25, q3 = ( d + e + g + h ) * 0.25, q4 = ( e + f + h + i ) * 0.25; vec4 w = vec4( k( q1 ), k( q2 ), k( q3 ), k( q4 ) ) * 0.125; float w0 = k( q0 ) * 0.5; r = ( q0 * w0 + q1 * w.x + q2 * w.y + q3 * w.z + q4 * w.w ) / ( w0 + dot( w, vec4( 1.0 ) ) );
    float y = dot( q0, vec3( 0.25, 0.65, 0.1 ) ); mean = log( ( y > 0.0 && y < 1e4 ? y : 0.0 ) + 0.002 ); /* one pixel that is no number must not spoil the measure */ float br = max( r.r, max( r.g, r.b ) ); r *= smoothstep( uFrom * 0.6, uFrom * 1.6, br ) * 0.92 + 0.08; }
  else { r = e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + l + m + n ) * 0.125; mean = 0.25 * ( texture( tMap, vUv + uTexel ).a + texture( tMap, vUv - uTexel ).a + texture( tMap, vUv + vec2( uTexel.x, -uTexel.y ) ).a + texture( tMap, vUv + vec2( -uTexel.x, uTexel.y ) ).a ); }
  o = vec4( max( r, vec3( 0.0 ) ), mean ); }`, { tMap: u(null), uTexel: u(new Vector2()), uFirst: u(0), uFrom: u(1) })
    m.up = mat('up', /* glsl */`uniform sampler2D tMap; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uMix;
void main() { vec3 r = vec3( 0.0 ); for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) r += texture( tMap, vUv + vec2( x, y ) * uTexel ).rgb * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) ) / 16.0; o = vec4( texture( tBase, vUv ).rgb + r * uMix, 1.0 ); }`, { tMap: u(null), tBase: u(null), uTexel: u(new Vector2()), uMix: u(1) })
    m.rayMask = mat('rayMask', /* glsl */`uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect;
void main() { float d = texture( tDepth, vUv ).r; vec2 q = ( vUv - uSun ) * vec2( uAspect, 1.0 ); float g = exp( -dot( q, q ) * 5.0 ); vec3 c = min( texture( tMap, vUv ).rgb, vec3( 6.0 ) ); o = vec4( d >= 0.99999 ? c * g : vec3( 0.0 ), 1.0 ); }`, { tMap: u(null), tDepth: u(null), uSun: u(new Vector2()), uAspect: u(1) })
    m.rayBlur = mat('rayBlur', /* glsl */`uniform sampler2D tMap; uniform vec2 uSun; uniform float uStep;
void main() { vec2 dir = ( uSun - vUv ) * uStep; float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec3 r = vec3( 0.0 ); float w = 0.0; for ( int i = 0; i < 12; i ++ ) { float k = 1.0 - float( i ) / 14.0; r += texture( tMap, vUv + dir * ( float( i ) + n ) ).rgb * k; w += k; } o = vec4( r / w, 1.0 ); }`, { tMap: u(null), uSun: u(new Vector2()), uStep: u(0.02) })
    // Beams of sunlight: walks from the eye into the picture and asks the shadow map, step by step, whether the air there is lit.
    m.beams = mat('beams', /* glsl */`${DEPTH} uniform highp sampler2DShadow tSun; uniform mat4 uSunM[ 2 ]; uniform vec4 uSunC[ 2 ]; uniform vec3 gSunDir; uniform mat4 uCamWorld; uniform vec2 uDust; ${AIR_PARS}
void main() { float d = texture( tDepth, vUv ).r; vec3 p = viewPos( vUv, min( d, 0.99999 ) ); float len = length( p ), far = min( len, uSunC[ 1 ].y * 1.1 ), perZ = -p.z / len, sum = 0.0, last = 0.0, T = 1.0; vec3 dir = ( uCamWorld * vec4( p / len, 0.0 ) ).xyz, cam = uCamWorld[ 3 ].xyz;
  ivec2 q = ivec2( gl_FragCoord.xy ) & 3; float j = ( float( ( ( q.x + q.y ) & 3 ) * 4 + q.x ) + 0.5 ) / 16.0;
  for ( int i = 0; i < 16; i ++ ) { float t = ( float( i ) + j ) / 16.0; t = far * t * ( 0.35 + 0.65 * t ); vec3 w = cam + dir * t; float z = t * perZ, up = w.y - gFog.z; int k = z < uSunC[ 0 ].y ? 0 : 1; vec3 s = k == 0 ? ( uSunM[ 0 ] * vec4( w, 1.0 ) ).xyz : ( uSunM[ 1 ] * vec4( w, 1.0 ) ).xyz;
    float lit = z > uSunC[ 1 ].y || s.z > 1.0 ? 1.0 : textureLod( tSun, s, 0.0 ), dens = uDust.x + gFog.x * exp( clamp( -up * gFog.y, -10.0, 1.0 ) ) + gFogMix.z * exp( clamp( -up * gFogMix.w, -10.0, 1.0 ) ), dt = t - last; last = t; sum += lit * dens * dt * T; T *= exp( -dens * dt ); }
  float c = max( dot( dir, gSunDir ), 0.0 ); o = vec4( sum * ( 0.12 + 0.35 * c * c + 0.9 * pow( c, 9.0 ) ) * ( d >= 0.99999 ? 0.4 : 1.0 ), -p.z, 0.0, 1.0 ); }`, { ...depth(), tSun: u(null), uSunM: u([new Matrix4(), new Matrix4()]), uSunC: u([new Vector4(), new Vector4()]), uCamWorld: u(new Matrix4()), uDust: u(new Vector2()) })
    m.lum = mat('lum', /* glsl */`uniform sampler2D tMap; uniform sampler2D tPrev; uniform float uK;
void main() { float s = 0.0, w = 0.0; for ( int x = 0; x < 5; x ++ ) for ( int y = 0; y < 5; y ++ ) { vec2 q = ( vec2( x, y ) + 0.5 ) / 5.0; float k = 1.2 - length( q - vec2( 0.5, 0.42 ) ); s += texture( tMap, q ).a * k; w += k; } float l = clamp( exp( s / w ), 0.004, 20.0 );
  float p = 0.0, v = 0.0; for ( int x = 0; x < 9; x ++ ) for ( int y = 0; y < 9; y ++ ) { vec2 q = ( vec2( x, y ) + 0.5 ) / 9.0; float k = 1.0 - length( ( q - 0.5 ) * vec2( 1.3, 1.0 ) ), e = min( exp( texture( tMap, q ).a ), 0.8 ); p += e * e * e * e * k; v += k; } p = pow( p / v, 0.25 );
  vec2 was = max( texture( tPrev, vec2( 0.5 ) ).rg, vec2( 1e-4 ) ); o = vec4( exp( mix( log( was ), log( max( vec2( l, p ), vec2( 1e-4 ) ) ), uK ) ), 0.0, 1.0 ); }`, { tMap: u(null), tPrev: u(null), uK: u(1) })
    m.dof = mat('dof', /* glsl */`${DEPTH} uniform sampler2D tMap; uniform vec2 uTexel; uniform vec3 uFocus; uniform float uAspect;
float coc( float d ) { float z = -viewZ( d ); return clamp( ( abs( z - uFocus.x ) - uFocus.y * 0.35 ) / ( uFocus.y + z * 0.35 ), 0.0, 1.0 ) * uFocus.z; }
void main() { float c0 = coc( texture( tDepth, vUv ).r ); vec3 r = texture( tMap, vUv ).rgb; float w = 1.0; float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.28;
  for ( int i = 1; i < 40; i ++ ) { float t = float( i ), rr = sqrt( t / 40.0 ); a += 2.39996; vec2 q = vUv + vec2( cos( a ), sin( a ) * uAspect ) * rr * 0.014; float c = coc( texture( tDepth, q ).r ); float k = smoothstep( rr - 0.15, rr + 0.05, max( c, min( c0, c + 0.35 ) ) ) + 1e-4; r += min( texture( tMap, q ).rgb, vec3( 24.0 ) ) * k; w += k; }
  o = vec4( r / w, c0 ); }`, { ...depth(), tMap: u(null), uTexel: u(new Vector2()), uFocus: u(new Vector3(10, 6, 1)), uAspect: u(1) })
    // Where ink lines would be. Its smaller copies tell how crowded they are, so ink does not clot in leaves and far detail.
    m.ink = mat('ink', /* glsl */`${DEPTH}${BEND} uniform vec2 uTexel; void main() { o = vec4( smoothstep( 0.012, 0.05, bend( vUv, uTexel ) ), 0.0, 0.0, 1.0 ); }`, { ...depth(), uTexel: u(new Vector2()) })
    // Smooths the stairs along edges in the finished picture (after FXAA 3.11 by Timothy Lottes): finds which way an edge runs, walks along it to both ends and moves the pixel by as much as the line has climbed there.
    m.smooth = mat('smooth', SMOOTH, { tMap: u(null), uTexel: u(new Vector2()), uTime: u(0), uGrain: u(0) })
    m.final = mat('final', FINAL, {
      ...depth(), tMap: u(null), tBloom: u(null), tRays: u(null), tLum: u(null), tDof: u(null), tInk: u(null), tBeams: u(null), tPart: u(null), uPart: u(new Vector4()), uBeams: u(new Vector2()), uSunlight: u(new Vector3()), uBack: u(new Vector3()), uRes: u(new Vector2()), uTime: u(0),
      uA: u(new Vector4()), uB: u(new Vector4()), uC: u(new Vector4()), uD: u(new Vector4()), uE: u(new Vector4()), uF: u(new Vector4()), uShadows: u(new Vector3()), uHighlights: u(new Vector3()), uInk: u(new Vector4()), uFlash: u(new Vector4()), uTone: u(0), uEye: u(new Vector2()), uOn: u(new Vector4()), uCamWorld: u(new Matrix4()),
    })
  }
  /** @internal Frees all pictures it draws on: from now on they have another size. */ drop() { for (const s of this.sets.values()) s.dispose(); this.sets.clear() }
  private targets(w: number, h: number): Targets {
    const key = `${w}x${h}x${this.quality.msaa}`; let t = this.sets.get(key)
    if (!t) { if (this.sets.size > 3) this.drop(); this.sets.set(key, t = new Targets(w, h, this.quality)) }
    return t
  }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.holder, this.cam) }

  private casts: Material[] = []
  /**
   * Translates the shaders of everything in sight while the loading screen still moves, all of them at the same time, so that the first pictures do not stutter.
   * A shader is made for its lights, its surroundings and its target: whatever is asked for here has to be just what drawing asks for, or it is translated twice.
   */
  async warm(scene: Scene, view: View, told?: (done: number) => void, most = 15000) {
    const { gl, post: P, quality: Q, m } = this, px = P.pixel > 0 ? P.pixel : 1, pr = gl.getPixelRatio(), size = (n: number) => Math.max(2, Math.round(Math.max(2, Math.round(n * pr)) / px)), T = this.targets(size(view.w), size(view.h)), was = gl.getRenderTarget(), old = this.casts
    gl.setRenderTarget(T.scene); gl.compile(scene, view.camera); if (this.late.children.length) gl.compile(this.late, view.camera)
    const shadows = this.shadowsOf(scene); if (shadows) gl.compile(shadows, view.camera, _bare); for (const x of old) x.dispose()
    const passes = [m.down, m.up, m.lum, m.depth, m.copy, ...(Q.ao && P.ao > 0 ? [m.ao, m.aoBlur, m.aoMix] : []), ...(Q.rays && P.rays > 0 ? [m.rayMask, m.rayBlur, m.beams, m.aoBlur] : []), ...(Q.dof && P.dof > 0 ? [m.dof] : []), ...(P.ink > 0 ? [m.ink] : [])]
    for (const x of passes) { this.quad.material = x; gl.compile(this.holder, this.cam) } if (this.smooths) { gl.setRenderTarget(T.needLast()); this.quad.material = m.final; gl.compile(this.holder, this.cam) } gl.setRenderTarget(null); this.quad.material = this.smooths ? m.smooth : m.final; gl.compile(this.holder, this.cam); gl.setRenderTarget(was)
    const all = [...gl.info.programs ?? []] as any[], start = performance.now(); let left = all, n = 0
    while ((left = left.filter((p) => !p.isReady())).length && performance.now() - start < most) { if (n !== left.length) told?.(1 - (n = left.length) / all.length); await new Promise((r) => setTimeout(r, 8)) }
    gl.setRenderTarget(T.scene); this.keep(scene, view.camera); gl.setRenderTarget(was)
  }
  /** Translates the shaders of a scene as it is now, calls done() to put it back as it was, and ends when they are there. The game goes on meanwhile. */
  async ahead(scene: Scene, view: View, done: () => void, most = 30000) {
    const { gl, post: P } = this, px = P.pixel > 0 ? P.pixel : 1, pr = gl.getPixelRatio(), size = (n: number) => Math.max(2, Math.round(Math.max(2, Math.round(n * pr)) / px)), was = gl.getRenderTarget(), old = new Set(gl.info.programs)
    try { gl.setRenderTarget(this.targets(size(view.w), size(view.h)).scene); gl.compile(scene, view.camera); if (this.late.children.length) gl.compile(this.late, view.camera) } finally { gl.setRenderTarget(was); done() }
    const start = performance.now(); let left = (gl.info.programs ?? []).filter((p) => !old.has(p)) as any[]; while ((left = left.filter((p) => !p.isReady())).length && performance.now() - start < most) await new Promise((r) => setTimeout(r, 30))
  }
  private kept = new Set<unknown>()
  /**
   * three.js throws a shader away with the last material that wears it, and the next scene would have to translate it again. So each stays in use:
   * by a stand-in that looks like its material while it is counted, and holds on to nothing afterwards.
   */
  private keep(scene: Scene, camera: PerspectiveCamera | OrthographicCamera) {
    const { gl, kept } = this, all = gl.info.programs as any[] ?? []; if (all.length > 400) return
    for (const from of [scene, this.late]) {
      const lights: Object3D[] = [], more: Object3D[] = [], stand: object[] = []
      from.traverseVisible((o: any) => { if (o.isLight) lights.push(o); for (const m of [o.material ?? []].flat() as any[]) if (m.isShaderMaterial && !kept.has(m.fragmentShader + m.vertexShader)) { kept.add(m.fragmentShader + m.vertexShader); const x = Object.create(m, { uuid: { value: 'kept' } }); stand.push(x); more.push(Object.create(o, { material: { value: x }, children: { value: [] } })) } })
      if (!more.length) continue; const s = new Scene(); s.children = [...lights, ...more]; gl.compile(s, camera, from); for (const x of stand) { Object.defineProperty(x, 'uniforms', { value: {} }); Object.setPrototypeOf(x, ShaderMaterial.prototype) }
    }
    for (const p of all) if (!kept.has(p) && !/^\d/.test(p.cacheKey)) { kept.add(p); p.usedTimes++ }
  }
  /** Everything that casts a shadow, once for each kind of shader, wearing what three.js puts on it for that (WebGLShadowMap, getDepthMaterial). */
  private shadowsOf(scene: Scene): Scene | undefined {
    const lights: Object3D[] = [], kinds = new Map<string, Object3D>(); this.casts = []
    scene.traverseVisible((o: any) => {
      if (o.isLight) lights.push(o); if (!o.isMesh || !o.castShadow) return
      for (const w of [o.material].flat() as any[]) {
        const cut = w.alphaTest > 0 && (w.map || w.alphaMap) || w.alphaToCoverage, side = w.shadowSide ?? TURNED[w.side as 0 | 1 | 2], key = [o.customDepthMaterial?.uuid, side, cut && w.uuid, o.isInstancedMesh, !!o.instanceColor, o.isSkinnedMesh, Object.keys(o.geometry.morphAttributes).length, o.isBatchedMesh].join(); if (kinds.has(key)) continue
        const wear = { side, alphaTest: w.alphaToCoverage ? 0.5 : w.alphaTest, map: w.map, alphaMap: w.alphaMap }, own = o.customDepthMaterial, d = own ? Object.create(own, Object.getOwnPropertyDescriptors(wear)) : Object.assign(new MeshDepthMaterial(), cut ? wear : { side }); if (!own) this.casts.push(d)
        kinds.set(key, Object.create(o, { material: { value: d }, children: { value: [] } }))
      }
    })
    if (!lights.some((l) => l.castShadow)) return; const all = new Scene(); all.children = [...lights, ...kinds.values()]; return all
  }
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
      setDepth(m.ao); m.ao.uniforms.uTexel.value.set(1 / T.ao[0].width, 1 / T.ao[0].height); m.ao.uniforms.uRadius.value = P.aoRadius * Math.max(0.12, this.size); this.pass(m.ao, T.ao[0])
      m.aoBlur.uniforms.tMap.value = T.ao[0].texture; m.aoBlur.uniforms.uDir.value.set(1 / T.ao[0].width, 0); this.pass(m.aoBlur, T.ao[1])
      m.aoBlur.uniforms.tMap.value = T.ao[1].texture; m.aoBlur.uniforms.uDir.value.set(0, 1 / T.ao[0].height); this.pass(m.aoBlur, T.ao[0])
      setDepth(m.aoMix); m.aoMix.uniforms.tMap.value = T.ao[0].texture; m.aoMix.uniforms.uTexel.value.set(1 / T.ao[0].width, 1 / T.ao[0].height); m.aoMix.uniforms.tLit.value = Q.msaa > 0 ? T.scene.texture : this.white; m.aoMix.uniforms.uAmount.value = P.ao * 1.4; m.aoMix.uniforms.uCamWorld.value.copy(cam.matrixWorld)
      this.pass(m.aoMix, T.scene)
    }
    // 3. water, glass, particles
    if (this.late.children.length) {
      const L = this.lateUniforms
      if (this.needsCopy > 0) { m.copy.uniforms.tMap.value = T.scene.texture; this.pass(m.copy, T.copy) }
      // Without multisampling the depth being drawn into cannot be read at the same time, so it is copied first.
      if (!Q.msaa) { m.depth.uniforms.tDepth.value = T.scene.depthTexture; this.pass(m.depth, T.needDepth()) }
      L.tScene.value = T.copy.texture; L.tDepth.value = Q.msaa ? T.scene.depthTexture : T.needDepth().depthTexture; L.uRes.value.set(w, h); L.uNearFar.value.set(cam.near, cam.far)
      gl.setRenderTarget(T.scene)
      // From here on the alpha says how much of the solid scene still shows. Effects cover it, and ink lines and the faded backdrop with it.
      if (P.ink > 0 || this.backdrop > 0) { const c = gl.getContext(); c.colorMask(false, false, false, true); c.clearColor(0, 0, 0, 1); c.clear(c.COLOR_BUFFER_BIT); c.colorMask(true, true, true, true); gl.state.buffers.color.reset() }
      gl.render(this.late, cam)
    }
    const src = T.scene.texture, F = m.final.uniforms
    // 4. glow
    if (Q.bloom && (P.bloom > 0 || P.auto > 0)) {
      let from: Texture = src, fw = w, fh = h
      T.bloom.forEach((b, i) => { const x = m.down.uniforms; x.tMap.value = from; x.uTexel.value.set(1 / fw, 1 / fh); x.uFirst.value = i ? 0 : 1; x.uFrom.value = P.bloomFrom; this.pass(m.down, b); from = b.texture; fw = b.width; fh = b.height })
      if (P.bloom > 0) for (let i = T.bloom.length - 2; i >= 0; i--) { const a = i === T.bloom.length - 2 ? T.bloom[i + 1] : T.bloomUp[i + 1], x = m.up.uniforms; x.tMap.value = a.texture; x.tBase.value = T.bloom[i].texture; x.uTexel.value.set(1 / a.width, 1 / a.height); x.uMix.value = 0.85; this.pass(m.up, T.bloomUp[i]) }
      F.tBloom.value = T.bloomUp[0].texture
      const x = m.lum.uniforms, prev = this.lum[this.lumIndex], next = this.lum[this.lumIndex ^= 1]; x.tMap.value = T.bloom[Math.min(3, T.bloom.length - 1)].texture; x.tPrev.value = prev.texture; x.uK.value = this.lumFresh ? 1 : 1 - Math.exp(-dt * 2.2); this.lumFresh = false; this.pass(m.lum, next); F.tLum.value = next.texture
      const part = T.bloom[Math.min(3, T.bloom.length - 1)]; F.tPart.value = part.texture; F.uPart.value.set(P.local, this.room, 1 / part.width, 1 / part.height)
    } else F.uPart.value.x = 0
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
    // Beams through the air, wherever something casts a shadow
    const map = (this.sun as any)?.shadow?.map?.depthTexture; let beams = 0
    if (Q.rays && P.rays > 0 && sunVisible > 0 && persp && map && this.dust >= 0) {
      const x = m.beams.uniforms, sh = (this.sun as any).shadow; setDepth(m.beams); x.tSun.value = map; x.uSunM.value = sh._matrices; x.uSunC.value = sh._cascadeData; x.uCamWorld.value.copy(cam.matrixWorld); x.uDust.value.x = this.dust; this.pass(m.beams, T.beams[0])
      m.aoBlur.uniforms.tMap.value = T.beams[0].texture; m.aoBlur.uniforms.uDir.value.set(1 / T.beams[0].width, 0); this.pass(m.aoBlur, T.beams[1]); m.aoBlur.uniforms.tMap.value = T.beams[1].texture; m.aoBlur.uniforms.uDir.value.set(0, 1 / T.beams[0].height); this.pass(m.aoBlur, T.beams[0])
      F.tBeams.value = T.beams[0].texture; F.uBeams.value.set(1 / T.beams[0].width, 1 / T.beams[0].height); beams = P.rays
    }
    F.uSunlight.value.copy(GLOBALS.gSunColor.value).multiplyScalar(beams * 0.36)
    // 6. focus
    const dof = Q.dof && P.dof > 0 && persp
    if (dof) { setDepth(m.dof); m.dof.uniforms.tMap.value = src; m.dof.uniforms.uTexel.value.set(1 / w, 1 / h); m.dof.uniforms.uFocus.value.set(P.focus, P.focusRange, P.dof); m.dof.uniforms.uAspect.value = w / h; this.pass(m.dof, T.dof); F.tDof.value = T.dof.texture }
    // 7. ink
    const ink = persp ? P.ink * Math.max(1, h / 1080) : 0
    if (ink > 0) { const t = T.needInk(); setDepth(m.ink); m.ink.uniforms.uTexel.value.set(ink / w, ink / h); this.pass(m.ink, t); F.tInk.value = t.texture }
    // 8. the grade
    setDepth(m.final); F.tMap.value = src; F.uRes.value.set(w, h); F.uTime.value = GLOBALS.gTime.value % 100
    const L = this.room > 0 ? this.lamplight : undefined, k = this.room, num = (n: 'saturation' | 'warmth' | 'split') => L?.to[n] !== undefined && P[n] === L.from[n] ? P[n] + (L.to[n]! - P[n]) * k : P[n], col = (n: 'shadows' | 'highlights', v: Vector3) => { v.fromArray(P[n]); if (L?.to[n] && P[n].every((x, i) => x === L.from[n][i])) v.lerp(_tint.fromArray(L.to[n]!), k) }
    F.uA.value.set(P.exposure * (this.dim < 1 && F.tLum.value ? Math.max(0.12, this.dim) ** P.auto : 1), P.auto * (F.tLum.value ? 1 : 0), P.contrast, num('saturation')); F.uB.value.set(num('warmth'), P.tintShift, num('split'), P.fade); F.uC.value.set(Q.bloom ? P.bloom : 0, P.rays * rays, P.vignette, P.grain); F.uD.value.set(P.fringe, px > 1 ? 0 : P.sharpen, P.rush, P.palette)
    F.uEye.value.set(P.gloom, 2 ** (this.bright > 0 ? -0.62 * this.bright : -0.32 * this.bright)); F.uBack.value.set(persp ? this.backdrop : 0, P.focus, P.focusRange); col('shadows', F.uShadows.value); col('highlights', F.uHighlights.value); F.uInk.value.set(...P.inkColor, ink); F.uFlash.value.fromArray(P.flash); F.uTone.value = { film: 0, agx: 1, neutral: 2, punch: 3, none: 4 }[P.tone]; F.uOn.value.set(dof ? 1 : 0, this.late.children.length ? 1 : 0, px > 1 ? 1 : 0, Math.max(1.5, 3.3 + Math.log2(h / 1080))); F.uCamWorld.value.copy(cam.matrixWorld)
    // 9. smooth edges, unless the look wants pixels. Grain comes after that.
    if (this.smooths) { const x = m.smooth.uniforms, t = T.needLast(); F.uC.value.w = 0; this.pass(m.final, t); x.tMap.value = t.texture; x.uTexel.value.set(1 / w, 1 / h); x.uTime.value = F.uTime.value; x.uGrain.value = P.grain }
    this.quad.material = this.smooths ? m.smooth : m.final; gl.setRenderTarget(out)
    if (!out) { gl.setViewport(view.x, view.y, view.w, view.h); gl.setScissor(view.x, view.y, view.w, view.h); gl.setScissorTest(true) }
    gl.render(this.holder, this.cam)
    if (!out) gl.setScissorTest(false)
    gl.autoClear = true
  }
  private get smooths() { const P = this.post; return this.quality.smooth && !(P.pixel > 1) && !(P.palette > 1) }
  /** Forget brightness adaptation, for a hard cut. */
  cut() { this.lumFresh = true }
}
/** The other side casts the shadow, as in three.js. */
const TURNED = [1, 0, 2] as const, _bare = new Scene()
const _v = new Vector3(), _v2 = new Vector3(), _v3 = new Vector3()

class Targets {
  scene: WebGLRenderTarget; copy: WebGLRenderTarget; ao: WebGLRenderTarget[]; beams: WebGLRenderTarget[]; bloom: WebGLRenderTarget[] = []; bloomUp: WebGLRenderTarget[] = []; rays: WebGLRenderTarget[]; dof: WebGLRenderTarget
  constructor(w: number, h: number, q: Quality) {
    const half = (x: number, k: number) => Math.max(1, Math.round(x / k)), hdr = (a: number, b: number) => new WebGLRenderTarget(a, b, { type: HalfFloatType, depthBuffer: false })
    this.scene = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: q.msaa, depthBuffer: true, stencilBuffer: true }) // the stencil keeps heroes behind walls from being painted twice where their limbs overlap
    const d = this.scene.depthTexture = new DepthTexture(w, h, UnsignedInt248Type); d.format = DepthStencilFormat; d.minFilter = d.magFilter = NearestFilter
    this.copy = hdr(half(w, 2), half(h, 2)); this.ao = [0, 1].map(() => hdr(half(w, 2), half(h, 2))); this.beams = [0, 1].map(() => q.rays ? hdr(half(w, 2), half(h, 2)) : hdr(1, 1))
    for (let i = 0, a = half(w, 2), b = half(h, 2); i < 6 && Math.min(a, b) > 3; i++, a = half(a, 2), b = half(b, 2)) { this.bloom.push(hdr(a, b)); this.bloomUp.push(hdr(a, b)) }
    this.rays = [0, 1].map(() => hdr(half(w, 4), half(h, 4))); this.dof = hdr(half(w, 2), half(h, 2))
  }
  private depth?: WebGLRenderTarget; private ink?: WebGLRenderTarget; private last?: WebGLRenderTarget
  /** The finished picture, before its edges are smoothed. */
  needLast() { return this.last ??= new WebGLRenderTarget(this.scene.width, this.scene.height, { depthBuffer: false }) }
  needDepth() { if (!this.depth) { const { width: w, height: h } = this.scene; this.depth = new WebGLRenderTarget(w, h); const d = this.depth.depthTexture = new DepthTexture(w, h, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter } return this.depth }
  needInk() { return this.ink ??= new WebGLRenderTarget(this.copy.width, this.copy.height, { format: RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }) }
  dispose() { this.ink?.dispose(); this.last?.dispose(); this.depth?.depthTexture?.dispose(); this.depth?.dispose(); for (const t of [this.scene, this.copy, this.dof, ...this.ao, ...this.beams, ...this.bloom, ...this.bloomUp, ...this.rays]) t.dispose(); this.scene.depthTexture?.dispose() }
}

/** Film grain: whole numbers, so that it stays noise however long a game runs. A little of the neighbours in every grain makes it 1.3 pixels wide; 24 new pictures a second. */
const GRAIN = /* glsl */`
float grainAt( highp uvec2 v, highp uint f ) { v = ( v + f * uvec2( 2447u, 7919u ) ) * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return ( float( v.x & 65535u ) + float( v.y & 65535u ) ) / 65535.0 - 1.0; }
float grain( vec2 at, float high, float time ) { highp uvec2 p = uvec2( at / max( 1.0, floor( high / 1080.0 + 0.4 ) ) ); highp uint f = uint( time * 24.0 ); return 0.62 * grainAt( p, f ) + 0.22 * ( grainAt( p + uvec2( 1u, 0u ), f ) + grainAt( p + uvec2( 0u, 1u ), f ) ) + 0.12 * grainAt( p + 1u, f ); }
`
const FINAL = /* glsl */`${DEPTH}${BEND}
${GRAIN}uniform sampler2D tMap, tBloom, tRays, tLum, tDof, tInk, tBeams, tPart; uniform vec4 uPart; uniform vec2 uRes, uBeams, uEye; uniform vec3 uSunlight, uBack; uniform float uTime, uTone; uniform vec4 uA, uB, uC, uD, uInk, uFlash, uOn; uniform vec3 uShadows, uHighlights; uniform mat4 uCamWorld;
${AIR_PARS}
${AIR_GLSL}
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
// Leaves the middle as it was painted, rounds off the darks a little and rolls bright light off to white, keeping most of its hue.
vec3 roll( vec3 x ) { const float M = 0.22, S = 0.53; vec3 toe = M * pow( x / M, vec3( 1.28 ) ), top = 1.0 - ( 1.0 - S ) * exp( ( S - x ) / ( 1.0 - S ) ); return mix( mix( toe, x, smoothstep( 0.0, M, x ) ), top, step( S, x ) ); }
// Firelight on red and brown things would end in plain red. The brighter such an orange gets, the more it leans towards yellow, as to the eye and on film; reds without orange in them stay red.
vec3 ember( vec3 x ) { float g = x.g / x.r, k = smoothstep( 0.3, 2.2, x.r ) * smoothstep( 0.012, 0.07, ( x.g - x.b ) / x.r ) * ( 1.0 - smoothstep( 0.3, 0.62, g ) ); x.g += x.r * max( 0.0, 0.44 - g ) * 0.58 * k; return x; }
vec3 film( vec3 x ) { x = ember( max( x, vec3( 1e-5 ) ) ); float m = max( x.r, max( x.g, x.b ) ); vec3 t = roll( vec3( m ) ), keep = mix( x * ( t.x / m ), t, smoothstep( 1.2, 14.0, m ) * 0.85 ); return clamp( mix( keep, roll( x ), 0.5 ), 0.0, 1.0 ); }
vec3 agx( vec3 c ) { const mat3 I = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 ), O = mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 );
  c = I * max( c, vec3( 1e-10 ) ); c = clamp( ( log2( c ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  float l = lum( c ); c = l + 1.35 * ( pow( max( c, vec3( 0.0 ) ), vec3( 1.2 ) ) - l ); c = O * c; return pow( max( c, vec3( 0.0 ) ), vec3( 2.2 ) ); }
vec3 neutral( vec3 c ) { float x = min( c.r, min( c.g, c.b ) ), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off; float p = max( c.r, max( c.g, c.b ) ); if ( p < 0.76 ) return c; float d = 0.24, n = 1.0 - d * d / ( p + d - 0.76 ); c *= n / p; float g = 1.0 - 1.0 / ( 0.15 * ( p - n ) + 1.0 ); return mix( c, vec3( n ), g ); }
vec3 punch( vec3 x ) { x *= 1.12; float l = lum( x ); return film( max( l + ( x - l ) * mix( 1.18, 1.0, smoothstep( 0.5, 3.0, l ) ), vec3( 0.0 ) ) ); }
vec3 scene( vec2 q ) { vec3 c = texture( tMap, q ).rgb; if ( uOn.x > 0.5 ) { vec2 e = 1.6 / uRes; vec4 d = 0.25 * ( texture( tDof, q + e * vec2( 0.4, 1.0 ) ) + texture( tDof, q + e * vec2( -1.0, 0.4 ) ) + texture( tDof, q + e * vec2( -0.4, -1.0 ) ) + texture( tDof, q + e * vec2( 1.0, -0.4 ) ) ); c = mix( c, d.rgb, smoothstep( 0.04, 0.3, d.a ) ); } return c; }
void main() {
  vec2 q = uOn.z > 0.5 ? ( floor( vUv * uRes ) + 0.5 ) / uRes : vUv, c = q - 0.5; // whole pixels for the old-console look
  float asp = uRes.x / uRes.y, r2 = dot( c, c ), back = 0.0; vec3 col;
  if ( uBack.x > 0.0 ) { float z = -viewZ( texture( tDepth, q ).r ); back = uBack.x * smoothstep( uBack.y + uBack.z * 0.25, uBack.y * 1.25 + uBack.z * 1.7, z ) * ( z > uNearFar.y * 0.98 ? 0.4 : 1.0 ) * mix( 1.0, smoothstep( 0.35, 1.0, texture( tMap, q ).a ), uOn.y ); }
  if ( uD.z > 0.0 ) { col = vec3( 0.0 ); float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); vec2 wide = c * vec2( 1.0, 0.62 ); float k = uD.z * 0.09 * smoothstep( 0.09, 0.32, dot( wide, wide ) ); for ( int i = 0; i < 9; i ++ ) col += scene( q - c * k * ( float( i ) + n ) / 9.0 ); col /= 9.0; }
  else if ( uD.x > 0.0 ) { vec2 e = c * r2 * uD.x * 0.05; col = vec3( scene( q + e ).r, scene( q ).g, scene( q - e ).b ); }
  else col = scene( q );
  if ( uD.y + back > 0.0 ) { vec2 t = ( 1.0 + back * 1.4 ) / uRes; vec3 a = texture( tMap, q + vec2( t.x, 0 ) ).rgb, b = texture( tMap, q - vec2( t.x, 0 ) ).rgb, d = texture( tMap, q + vec2( 0, t.y ) ).rgb, e = texture( tMap, q - vec2( 0, t.y ) ).rgb; vec3 av = ( a + b + d + e ) * 0.25; vec3 lo = min( min( a, b ), min( d, e ) ), hi = max( max( a, b ), max( d, e ) ); col = mix( clamp( col + ( col - av ) * uD.y, min( lo, col ), max( hi, col ) ), col * 0.2 + av * 0.8, min( 1.0, back * 1.6 ) ); }
  if ( uInk.w > 0.0 ) {
    float d0 = texture( tDepth, q ).r, k = bend( q, uInk.w / uRes ), crowd = textureLod( tInk, q, uOn.w ).r, edge = smoothstep( 0.012, 0.05, k ) * max( smoothstep( 0.42, 0.2, crowd ), smoothstep( 0.35, 0.9, k ) );
    vec3 p = viewPos( q, min( d0, 0.9999 ) ); float air = gecoAirAmount( ( uCamWorld * vec4( p, 1.0 ) ).xyz, uCamWorld[ 3 ].xyz ); col = mix( col, uInk.rgb, edge * ( 1.0 - air ) * 0.92 * mix( 1.0, texture( tMap, q ).a, uOn.y ) );
  }
  if ( uSunlight.r > 0.0 ) { float z = -viewZ( texture( tDepth, q ).r ), s = 0.0, w = 0.0; for ( int x = 0; x < 2; x ++ ) for ( int y = 0; y < 2; y ++ ) { vec2 t = texture( tBeams, q + ( vec2( x, y ) - 0.5 ) * uBeams ).rg; float k = 1e-3 + exp( -abs( t.g - z ) / ( 0.05 * z + 0.05 ) ); s += t.r * k; w += k; } col += uSunlight * s / w; }
  if ( uC.x > 0.0 ) { vec3 b = texture( tBloom, q ).rgb; col += b * uC.x * 0.22; }
  if ( uC.y > 0.0 ) col += texture( tRays, q ).rgb * uC.y * 0.55;
  float ex = uA.x, mean = uA.y > 0.0 ? texture( tLum, vec2( 0.5 ) ).r : 0.25; if ( uA.y > 0.0 ) ex *= pow( clamp( 0.36 / mean, 0.3, 14.0 ), uA.y );
  float part = uPart.x * ( uA.y > 0.0 ? max( uPart.y, smoothstep( 0.22, 0.08, mean ) ) : uPart.y );
  if ( uA.y > 0.0 ) ex *= mix( 1.0, pow( min( 1.0, 0.3 / max( texture( tLum, vec2( 0.5 ) ).g * ex, 1e-4 ) ), 1.0 - 0.75 * min( 1.0, part * 1.6 ) ), smoothstep( 0.2, 0.05, mean ) ); // in the dark the eye follows what is lit: a face in a beam is no white patch
  if ( part > 0.0 ) { // every part of the picture is exposed a little for itself; what is as bright as this point counts most, so that no edge gets a halo
    float me = log( max( lum( col ), 0.0 ) + 0.002 ), s = 0.0, w = 0.0; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) { float t = texture( tPart, q + vec2( x, y ) * uPart.zw * 1.6 ).a, k = exp( -abs( t - me ) * 0.7 ) * float( ( 2 - abs( x ) ) * ( 2 - abs( y ) ) ); s += t * k; w += k; }
    float d = s / w + log( ex ) + 2.35; ex *= exp( part * ( d < 0.0 ? 2.1 * ( 1.0 - exp( d * 0.42 ) ) : mix( -0.7, -2.3, smoothstep( 0.3, 0.06, mean ) ) * ( 1.0 - exp( -d * 0.5 ) ) ) );
  }
  if ( back > 0.0 ) { vec3 haze = gFogColor + 1e-4; haze = mix( vec3( 1.0 ), haze / lum( haze ), 0.55 ) * mean * 1.15; float l = lum( col ); back *= 1.0 - 0.72 * smoothstep( 1.6, 6.0, l / mean ); col = mix( mix( col, vec3( l ), back * 0.6 ), haze * ( 0.75 + 0.25 * l / ( l + mean ) ), back * 0.62 ); } // the backdrop: less colour, less contrast, towards the haze; fire and lamps keep theirs
  float vg = smoothstep( 1.02, 0.2, length( c * vec2( mix( 1.0, asp, 0.35 ), 1.0 ) ) * 1.15 ); col *= ex; col *= 1.0 - min( uC.z * 1.3, 0.96 ) * ( 1.0 - vg * vg ) * mix( 0.35, 1.0, smoothstep( 0.0, 0.3, lum( col ) ) ); // the edges of the picture dim what is lit there more than what is dark anyway
  col *= vec3( 1.0 + uB.x * 0.12, 1.0 - abs( uB.x ) * 0.01 - uB.y * 0.07, 1.0 - uB.x * 0.14 );
  if ( uTone < 0.5 ) col = film( col ); else if ( uTone < 1.5 ) col = agx( col ); else if ( uTone < 2.5 ) col = neutral( col ); else if ( uTone < 3.5 ) col = punch( col );
  col = pow( clamp( col, 0.0, 1.0 ), vec3( 1.0 / 2.2 ) );
  float l = lum( col ); col = mix( vec3( l ), col, uA.w * ( 1.0 - uEye.x * ( 1.0 - smoothstep( 0.04, 0.5, max( col.r, max( col.g, col.b ) ) ) ) ) ); if ( uA.z > 1.0 ) { col = clamp( col, 0.0, 1.0 ); col = mix( 0.5 * pow( 2.0 * col, vec3( uA.z ) ), 1.0 - 0.5 * pow( 2.0 - 2.0 * col, vec3( uA.z ) ), step( 0.5, col ) ); } else col = ( col - 0.5 ) * uA.z + 0.5; // a curve: a straight line would cut off all that is dark
  vec3 st = mix( uShadows, uHighlights, smoothstep( 0.1, 0.85, l ) ); vec3 soft = mix( 2.0 * col * st + col * col * ( 1.0 - 2.0 * st ), sqrt( max( col, vec3( 0.0 ) ) ) * ( 2.0 * st - 1.0 ) + 2.0 * col * ( 1.0 - st ), step( 0.5, st ) ); col = mix( col, soft, uB.z * 2.0 );
  col = col * ( 1.0 - uB.w ) + uB.w * 1.4 * uShadows * uShadows; // 0.35 of grey where the shadows have no colour
  if ( uEye.y != 1.0 ) { float w = max( col.r, max( col.g, col.b ) ); if ( w > 0.0 ) col *= pow( w, uEye.y ) / w; }
  col = mix( col, uFlash.rgb, uFlash.a * mix( 1.0, smoothstep( 0.0, 0.5, length( c ) ), 0.55 ) );
  float gn = grain( gl_FragCoord.xy, uRes.y, uTime ); col += gn * uC.w * ( 1.0 - 0.6 * l ) * ( 0.3 + 0.7 * smoothstep( 0.0, 0.2, l ) );
  if ( uD.w > 1.0 ) { float bay = fract( 52.9829189 * fract( dot( floor( q * uRes ), vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; col = floor( col * uD.w + 0.5 + bay * 0.7 ) / uD.w; }
  else col += gn / 255.0;
  o = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
}`
const SMOOTH = /* glsl */`${GRAIN}uniform sampler2D tMap; uniform vec2 uTexel; uniform float uTime, uGrain;
float lm( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); } float at( vec2 q ) { return lm( textureLod( tMap, q, 0.0 ).rgb ); }
void main() {
  vec3 mid = textureLod( tMap, vUv, 0.0 ).rgb; vec2 t = uTexel, q = vUv; float M = lm( mid ), N = at( q + vec2( 0, t.y ) ), S = at( q - vec2( 0, t.y ) ), E = at( q + vec2( t.x, 0 ) ), W = at( q - vec2( t.x, 0 ) ), hi = max( M, max( max( N, S ), max( E, W ) ) ), lo = min( M, min( min( N, S ), min( E, W ) ) ), range = hi - lo;
  vec3 col = mid;
  if ( range > max( 0.045, hi * 0.11 ) ) {
    float NE = at( q + t ), SW = at( q - t ), NW = at( q + vec2( -t.x, t.y ) ), SE = at( q + vec2( t.x, -t.y ) );
    float level = abs( NW + SW - 2.0 * W ) + 2.0 * abs( N + S - 2.0 * M ) + abs( NE + SE - 2.0 * E ), upright = abs( NW + NE - 2.0 * N ) + 2.0 * abs( W + E - 2.0 * M ) + abs( SW + SE - 2.0 * S );
    bool flat_ = level >= upright; float a = flat_ ? S : W, b = flat_ ? N : E, ga = abs( a - M ), gb = abs( b - M ), side = flat_ ? t.y : t.x, grad = 0.25 * max( ga, gb ), edge;
    if ( ga >= gb ) { side = -side; edge = 0.5 * ( a + M ); } else edge = 0.5 * ( b + M );
    vec2 p = q, run = flat_ ? vec2( t.x, 0 ) : vec2( 0, t.y ); if ( flat_ ) p.y += side * 0.5; else p.x += side * 0.5;
    vec2 p1 = p - run, p2 = p + run; float e1 = at( p1 ) - edge, e2 = at( p2 ) - edge; bool d1 = abs( e1 ) >= grad, d2 = abs( e2 ) >= grad;
    for ( int i = 0; i < 9 && ! ( d1 && d2 ); i ++ ) { float k = i < 3 ? 1.0 : i < 6 ? 2.0 : 4.0; if ( ! d1 ) { p1 -= run * k; e1 = at( p1 ) - edge; d1 = abs( e1 ) >= grad; } if ( ! d2 ) { p2 += run * k; e2 = at( p2 ) - edge; d2 = abs( e2 ) >= grad; } }
    float l1 = flat_ ? q.x - p1.x : q.y - p1.y, l2 = flat_ ? p2.x - q.x : p2.y - q.y, near = min( l1, l2 ), off = ( ( l1 < l2 ? e1 : e2 ) < 0.0 ) != ( M < edge ) ? 0.5 - near / ( l1 + l2 ) : 0.0;
    float lone = clamp( abs( ( 2.0 * ( N + S + E + W ) + NE + SW + NW + SE ) / 12.0 - M ) / range, 0.0, 1.0 ); lone = smoothstep( 0.0, 1.0, lone ); off = max( off, lone * lone * 0.6 ); // single bright or dark pixels
    if ( flat_ ) q.y += off * side; else q.x += off * side; col = textureLod( tMap, q, 0.0 ).rgb;
  }
  if ( uGrain > 0.0 ) { float l = lm( col ); col = clamp( col + grain( gl_FragCoord.xy, 1.0 / uTexel.y, uTime ) * uGrain * ( 1.0 - 0.6 * l ) * ( 0.3 + 0.7 * smoothstep( 0.0, 0.2, l ) ), 0.0, 1.0 ); }
  o = vec4( col, 1.0 );
}`
/** A small tiling random texture, for shaders. */
export function noiseTexture(size = 64) { const d = new Uint8Array(size * size); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 255; const t = new DataTexture(d, size, size, RedFormat, UnsignedByteType); t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true; return t }
