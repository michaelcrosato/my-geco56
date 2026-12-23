// The ground's surface: up to six painted layers (two grounds, cliff, path, shore, heights) blended by slope, height,
// water, paths and noise. Library materials can take the place of any painted layer.
import { Color, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, SRGBColorSpace, Vector2, Vector3, Vector4, WebGLRenderTarget, type Texture } from 'three'
import type { Game } from '../game'
import { GLOBALS, ownPaint } from '../render/chunks'
import { bakeArray, freeTexture, NOISE_GLSL, Pass, worldNoise } from './bake'
import { GRID_GLSL, TERRAIN_VERT, type Terrain } from './terrain'

export const PAINTS = ['turf', 'soil', 'rock', 'strata', 'sand', 'snow', 'litter', 'moss', 'mud', 'cracked', 'pebbles', 'basalt', 'cobble', 'needles', 'ash', 'facets', 'cellular', 'furrows', 'ice'] as const
export type Paint = typeof PAINTS[number]
/** One layer: how it is painted, its colours from dark to light, and what it is called for footsteps. */
export interface Layer {
  paint: Paint; colors: [string, string, string]; /** Colour of its details: pebbles, leaves, glowing cracks. */ accent?: string
  /** Metres per repeat. */ tile?: number; /** Depth of the relief. */ bump?: number; rough?: number; /** Strength of glowing details. */ glow?: number
  /** Library material to use when the file has it, and how much of its own colour to keep. */ mat?: string; keep?: number; /** Keep its own colours altogether. */ raw?: boolean
  surface: Surface
}
export type Surface = 'grass' | 'rock' | 'sand' | 'snow' | 'path' | 'water' | 'mud' | 'dirt' | 'leaves' | 'gravel' | 'ice'
export interface GroundSpec {
  /** a and b share the open ground, cliff covers slopes, path the paths, shore the water's edge, top the heights. */
  layers: { a: Layer; b?: Layer; cliff: Layer; path?: Layer; shore?: Layer; top?: Layer }
  /** Where cliffs begin and are complete, as rise per metre. */ cliff?: [number, number]
  /** Metres above the water that the shore reaches. */ shore?: number
  /** Height where the top layer begins, and over how many metres it takes over. */ top?: [number, number]
  /** Tints of the large patches that hide repeats. */ tints?: [string, string]
  /** Coloured bands across the cliffs, 0..1. */ bands?: number
  /** Colour of the grass seen from afar, where grass grows. */ grass?: string
}
/** Roughness of the low and the high parts of shiny grounds. */
const WET: Partial<Record<Paint, [number, number]>> = { mud: [0.12, 0.75], ice: [0.14, 0.2], facets: [0.35, 0.35], snow: [0.6, 0.6], rock: [0.85, 0.85], strata: [0.88, 0.88], cellular: [0.6, 0.6], basalt: [0.8, 0.8], cobble: [0.85, 0.75] }
const ORDER = ['a', 'b', 'cliff', 'path', 'shore', 'top'] as const

const INK_GLSL = NOISE_GLSL + /* glsl */`
struct Ink { float h, t, k, r; }; /* height, tone (dark to light), accent, roughness */
void over( inout Ink i, float m, float h, float t, float k, float r ) { if ( m > 0.0 ) { i.h = mix( i.h, h, m ); i.t = mix( i.t, t, m ); i.k = mix( i.k, k, m ); i.r = mix( i.r, r, m ); } }
/* scattered brush strokes or leaves: long, wide, pointed */
void strokes( inout Ink ink, vec2 x, float p, float len, float wid, float tip, float up, float acc, float turn ) {
  vec2 i = floor( x ), f = x - i;
  for ( int y = -1; y <= 1; y ++ ) for ( int k = -1; k <= 1; k ++ ) { vec2 o = vec2( k, y ), c = wrap( i + o, p ), r = h2( c + 31.0 ), s = h2( c + 77.0 ); vec2 q = f - o - 0.5 - ( h2( c ) - 0.5 ) * 0.9;
    float a = mix( ( s.y - 0.5 ) * 0.9, r.x * 6.283, turn ), ca = cos( a ), sa = sin( a ); q = vec2( ca * q.x + sa * q.y, ca * q.y - sa * q.x ); q.x += q.y * q.y * ( r.y - 0.5 ) * 1.2;
    float v = q.y / len, w = wid * mix( 1.0, sqrt( max( 0.0, 1.0 - v * v ) ), tip ) * ( 0.7 + 0.6 * s.x ), m = smoothstep( 1.0, 0.8, abs( v ) ) * smoothstep( w, w * 0.55, abs( q.x ) );
    float lift = up * ( 0.55 + 0.45 * r.y ), rib = 1.0 - smoothstep( 0.0, w * 0.35, abs( q.x ) ) * 0.25;
    if ( lift * m > ink.h * step( 0.5, m ) * 0.98 || m < 0.5 ) over( ink, m, lift * ( 0.8 + 0.2 * v ) * rib, 0.25 + 0.6 * s.x + 0.15 * v, step( 1.0 - acc, r.x ), 0.8 ); } }
void stones( inout Ink ink, vec2 x, float p, float amount, float size, float acc ) {
  vec2 i = floor( x ), f = x - i;
  for ( int y = -1; y <= 1; y ++ ) for ( int k = -1; k <= 1; k ++ ) { vec2 o = vec2( k, y ), c = wrap( i + o, p ), r = h2( c + 11.0 ), s = h2( c + 53.0 ); if ( r.x > amount ) continue;
    vec2 q = f - o - 0.5 - ( h2( c ) - 0.5 ) * 0.6; float a = s.x * 6.283; q = vec2( cos( a ) * q.x + sin( a ) * q.y, cos( a ) * q.y - sin( a ) * q.x ); q.y *= 1.0 + s.y * 0.7;
    float an = atan( q.y, q.x ), rad = size * ( 0.5 + 0.5 * r.y ) * ( 1.0 + 0.1 * sin( an * 3.0 + s.x * 9.0 ) + 0.06 * sin( an * 5.0 + s.y * 9.0 ) ), d = length( q ) / rad, m = smoothstep( 1.0, 0.86, d );
    float dome = sqrt( max( 0.0, 1.0 - d * d * 0.9 ) ); over( ink, m, 0.35 + 0.6 * dome * ( 0.6 + 0.4 * r.y ), 0.35 + 0.5 * s.y + 0.2 * ( q.x + q.y ) / rad * -0.5, acc, 0.7 ); over( ink, smoothstep( 1.5, 1.0, d ) * ( 1.0 - m ) * 0.55, ink.h * 0.7, ink.t * 0.6, ink.k, 0.9 ); } }
float plates( vec2 x, float p, out float id, out float edge ) { vec4 c = cells( x, p, 0.95 ); id = h1( c.zw + 5.0 ); edge = c.y - c.x; vec2 g = h2( c.zw + 19.0 ) - 0.5; vec2 rel = fract( x ) - 0.5; return id * 0.5 + 0.25 + dot( g, rel ) * 0.5; }
`
// u runs 0..1 over one tile. n and m are soft and fine blotches, g is grain; i.h height, i.t tone, i.k accent, i.r roughness.
const PAINT_CODE: Record<Paint, string> = {
  turf: `i.h = 0.2 + n * 0.12; i.t = 0.3 + n * 0.4; for ( int l = 0; l < 5; l ++ ) { float f = float( l ); strokes( i, u * ( 23.0 + f * 3.0 ) + f * 3.7, 23.0 + f * 3.0, 0.6, 0.075, 0.9, 0.3 + f * 0.1, 0.0, 0.55 ); } i.h = mix( 0.4 + n * 0.3, i.h, 0.6 ); i.t = i.t * 0.62 + 0.2 + n * 0.5 + m * 0.12;`,
  soil: `i.h = 0.42 + n * 0.35 + m * 0.16; i.t = 0.5 + n * 0.75 + m * 0.25; stones( i, u * 22.0, 22.0, 0.3, 0.3, 0.6 ); stones( i, u * 9.0 + 4.0, 9.0, 0.22, 0.3, 0.8 ); i.t += ( g - 0.5 ) * 0.06;`,
  rock: `vec2 w = u * 4.0 + vec2( n, gfbm( u * 4.0 + 8.0, 4.0, 4 ) ) * 0.7; float id, e, id2, e2, a = plates( w, 4.0, id, e ), b = plates( w * 2.0 + 1.5 + vec2( m ) * 0.2, 8.0, id2, e2 ), some = smoothstep( 0.35, 0.65, id2 ), s2 = gfbm( vec2( u.x * 9.0 + u.y * 3.0, u.y * 9.0 ), 9.0, 4 ); i.h = 0.3 + a * 0.42 + b * 0.24 * some + m * 0.1 + s2 * 0.12; i.h -= ( 1.0 - smoothstep( 0.0, 0.05, e ) ) * 0.09 * step( 0.45, id ); i.t = 0.36 + a * 0.34 + ( b - 0.5 ) * 0.34 * some + n * 0.34 + m * 0.14 + s2 * 0.14; i.t += smoothstep( 0.1, 0.04, e ) * smoothstep( 0.0, 0.04, e ) * 0.16; i.t -= ( 1.0 - smoothstep( 0.0, 0.03, e ) ) * 0.2 * step( 0.45, id ); i.k = smoothstep( 0.3, 0.5, n + m * 0.5 ) * 0.5; i.r = 0.85;`,
  strata: `float warp = gfbm( u * vec2( 2.0, 2.0 ) + 6.0, 2.0, 4 ), y = u.y * 7.0 + warp * 1.1 + m * 0.14, l = floor( y ), f = y - l, r = h1( vec2( wrap( vec2( l ), 7.0 ).x, 3.0 ) ), r2 = h1( vec2( wrap( vec2( l ), 7.0 ).x, 9.0 ) ); vec4 c = cells( vec2( u.x * 5.0 + r * 5.0 + ( f - 0.5 ) * ( r2 - 0.5 ) * 1.2 + m * 0.3, l * 1.0 + 0.5 + ( f - 0.5 ) * 0.15 ), 35.0, 1.0 ); float crack = mix( 1.0, smoothstep( 0.0, 0.05, c.y - c.x ), step( 0.42, h1( c.zw + 3.0 ) ) ), half_ = smoothstep( 0.0, 0.05, abs( f - 0.35 - r2 * 0.3 + n * 0.1 ) );
    i.h = ( 0.35 + r * 0.45 ) * smoothstep( 0.0, 0.14, f ) * ( 0.75 + 0.25 * smoothstep( 1.0, 0.7, f ) ) * mix( 0.8, 1.0, crack ) * mix( 0.9, 1.0, half_ ) + m * 0.14 + n * 0.08; i.t = 0.28 + r2 * 0.5 + n * 0.32 + m * 0.12 + smoothstep( 0.72, 0.95, f ) * 0.2 - ( 1.0 - smoothstep( 0.0, 0.1, f ) ) * 0.32 - ( 1.0 - crack ) * 0.16 - ( 1.0 - half_ ) * 0.08; i.k = step( 0.75, r ) * 0.7; i.r = 0.88;`,
  sand: `float y = u.y * 13.0 + gfbm( u * 3.0, 3.0, 4 ) * 1.9, f = fract( y ), rip = f < 0.7 ? f / 0.7 : ( 1.0 - f ) / 0.3; rip = rip * rip * ( 3.0 - 2.0 * rip ); float s = smoothstep( -0.35, 0.35, gfbm( u * 2.0 + 4.0, 2.0, 4 ) ); i.h = 0.35 + n * 0.25 + rip * 0.26 * s; i.t = 0.45 + n * 0.45 + rip * 0.2 * s - 0.06 + ( g - 0.5 ) * 0.1; i.r = 0.95;`,
  snow: `i.h = 0.5 + gfbm( u * 3.0, 3.0, 4 ) * 0.6 + m * 0.06; i.t = 0.62 + n * 0.5 + m * 0.12; i.k = step( 0.985, g ); i.r = 0.62 - i.k * 0.3;`,
  litter: `i.h = 0.15 + n * 0.12; i.t = 0.18 + n * 0.3; for ( int l = 0; l < 5; l ++ ) { float f = float( l ); strokes( i, u * ( 13.0 + f ) + f * 5.3, 13.0 + f, 0.36, 0.2, 1.0, 0.3 + f * 0.14, 0.3, 1.0 ); }`,
  moss: `vec4 b = cells( u * 34.0 + vec2( n, m ) * 1.2, 34.0, 0.95 ); float s = gfbm( u * 7.0 + 2.0, 7.0, 4 ), d = 1.0 - b.x * b.x; i.h = 0.4 + s * 0.55 + d * 0.16 + m * 0.12; i.t = 0.42 + s * 0.55 + d * 0.16 + n * 0.3; i.k = step( 0.94, h1( b.zw ) ) * smoothstep( 0.35, 0.2, b.x );`,
  mud: `i.h = 0.45 + gfbm( u * 3.0, 3.0, 4 ) * 0.7 + m * 0.1; float w = smoothstep( 0.42, 0.3, i.h ); i.t = 0.5 + n * 0.5 - w * 0.25; i.r = mix( 0.75, 0.12, w ); i.h = mix( i.h, 0.32, w ); stones( i, u * 11.0, 11.0, 0.16, 0.26, 0.7 );`,
  cracked: `vec2 w = u * 6.0 + vec2( m, n ) * 0.3; vec4 c = cells( w, 6.0, 0.95 ), d = cells( w * 3.0, 18.0, 0.95 ); float e = c.y - c.x, e2 = d.y - d.x, big = smoothstep( 0.015, 0.1, e ), sm = mix( 1.0, smoothstep( 0.0, 0.08, e2 ), 0.4 * step( 0.5, h1( c.zw ) ) ); i.h = ( 0.4 + 0.3 * h1( c.zw ) + 0.25 * smoothstep( 0.35, 0.05, e ) ) * big * sm + m * 0.06; i.t = ( 0.4 + 0.35 * h1( c.zw + 2.0 ) + n * 0.4 + 0.12 * smoothstep( 0.3, 0.08, e ) ) * mix( 0.3, 1.0, big * sm );`,
  pebbles: `i.h = 0.12; i.t = 0.2 + n * 0.2; stones( i, u * 24.0 + 7.0, 24.0, 0.9, 0.5, 0.0 ); stones( i, u * 13.0, 13.0, 0.75, 0.52, 0.25 ); stones( i, u * 7.0 + 2.0, 7.0, 0.35, 0.5, 0.0 );`,
  basalt: `vec2 w = u * 4.0 + vec2( n, m ) * 0.7; float id, e, id2, e2, a = plates( w, 4.0, id, e ), b = plates( w * 4.0, 16.0, id2, e2 ); float c = smoothstep( 0.0, 0.09, e ), por = smoothstep( 0.25, 0.05, cells( u * 40.0, 40.0, 0.9 ).x ); i.h = ( 0.35 + a * 0.4 + b * 0.12 ) * mix( 0.2, 1.0, c ) - por * 0.05 + m * 0.1; i.t = 0.3 + a * 0.35 + b * 0.2 + n * 0.3 - por * 0.15; i.k = 1.0 - smoothstep( 0.0, 0.05, e ); i.r = 0.8;`,
  cobble: `vec4 c = cells( u * 9.0 + vec2( m, n ) * 0.12, 9.0, 0.55 ); float e = c.y - c.x, s = smoothstep( 0.04, 0.2, e ), id = h1( c.zw ); i.h = mix( 0.12, 0.5 + 0.3 * id + 0.18 * smoothstep( 0.1, 0.45, e ), s ) + m * 0.08; i.t = mix( 0.1, 0.35 + id * 0.45 + smoothstep( 0.15, 0.3, e ) * 0.1 + n * 0.25, s ); i.k = ( 1.0 - s ); i.r = 0.8;`,
  needles: `i.h = 0.15 + n * 0.15; i.t = 0.25 + n * 0.4; for ( int l = 0; l < 6; l ++ ) { float f = float( l ); strokes( i, u * ( 13.0 + f * 2.0 ) + f * 2.9, 13.0 + f * 2.0, 0.6, 0.026, 0.6, 0.3 + f * 0.1, 0.18, 1.0 ); }`,
  ash: `i.h = 0.45 + n * 0.4 + m * 0.12; i.t = 0.5 + n * 0.6 + m * 0.2 + ( g - 0.5 ) * 0.08; stones( i, u * 17.0, 17.0, 0.18, 0.24, 0.9 ); i.r = 0.95;`,
  facets: `vec2 w = u * 5.0 + vec2( n, m ) * 0.25; float id, e, id2, e2, a = plates( w, 5.0, id, e ), b = plates( w * 2.0 + 0.5, 10.0, id2, e2 ); i.h = a * 0.65 + b * 0.35; i.t = 0.2 + a * 0.6 + b * 0.25 + smoothstep( 0.06, 0.0, e ) * 0.35; i.k = smoothstep( 0.05, 0.0, e ); i.r = 0.35;`,
  cellular: `vec4 c = cells( u * 7.0 + vec2( n, m ) * 0.5, 7.0, 0.9 ), d = cells( u * 21.0, 21.0, 0.9 ); float b = 1.0 - c.x; i.h = b * 0.7 + ( 1.0 - d.x ) * 0.15; i.t = b * 0.6 + n * 0.4 + 0.1; i.k = smoothstep( 0.22, 0.12, c.x ) * step( 0.6, h1( c.zw ) ); i.r = 0.6;`,
  furrows: `float y = u.x * 6.0 + n * 0.12, f = abs( fract( y ) - 0.5 ) * 2.0, rid = 1.0 - f * f; i.h = rid * 0.6 + m * 0.2 + 0.1; i.t = 0.3 + rid * 0.4 + n * 0.3 + m * 0.2; stones( i, u * 24.0, 24.0, 0.25, 0.3, 0.2 );`,
  ice: `float id, e, a = plates( u * 3.0 + vec2( n, m ) * 0.6, 3.0, id, e ); i.h = 0.5 + n * 0.12; i.t = 0.55 + n * 0.5 + id * 0.15; i.k = smoothstep( 0.03, 0.0, e ) * 0.8 + smoothstep( 0.72, 0.9, gnoise( u * 9.0, 9.0 ) * 0.5 + 0.5 ); i.r = 0.12 + m * 0.1 + i.k * 0.4;`,
}
/** @internal the painter for a few kinds of ground; leaving the others out keeps it quick to compile */
export const paintGlsl = (kinds: Iterable<Paint>) => `${INK_GLSL}Ink paintGround( int kind, vec2 u ) {
  float n = gfbm( u * 4.0, 4.0, 5 ), m = gfbm( u * 12.0 + 5.0, 12.0, 4 ), g = h1( floor( u * 512.0 ) ); Ink i = Ink( 0.4 + n * 0.3, 0.5 + n * 0.5, 0.0, 0.92 );
  ${[...new Set(kinds)].map((k) => `if ( kind == ${PAINTS.indexOf(k)} ) { ${PAINT_CODE[k]} }`).join('\n  else ')}
  i.h = clamp( i.h, 0.0, 1.0 ); i.t = clamp( i.t, 0.0, 1.0 ); return i; }
`
/** Weights of the layers at a place. Shared by the ground, its colour map and nothing else, so both always agree. */
export const RULES_GLSL = /* glsl */`
uniform sampler2D tNoise; uniform vec4 uCliff; uniform vec4 uTop; uniform vec3 uTintA; uniform vec3 uTintB; uniform float uLevel; uniform float uHas[6];
struct Spot { vec4 a, b; float cliff; };
Spot lookAround( vec2 xz ) { Spot s; s.a = texture( tNoise, xz * 0.0052 ); s.b = texture( tNoise, xz * 0.043 ); return s; }
void layerWeights( vec3 p, float slope, vec4 mask, Spot s, out float w[6] ) {
  float wob = ( s.b.r - 0.5 ) * 0.7 + ( s.b.g - 0.5 ) * 0.5, rest = 1.0;
  float path = uHas[3] * smoothstep( 0.36, 0.64, mask.g + wob * 0.5 * smoothstep( 0.0, 0.3, mask.g ) * ( 1.0 - smoothstep( 0.8, 1.0, mask.g ) ) );
  w[2] = smoothstep( uCliff.x, uCliff.y, slope * ( 1.0 + wob * 0.5 ) ) * ( 1.0 - path * 0.85 ); rest -= w[2];
  w[3] = path * rest; rest -= w[3];
  w[4] = uHas[4] * rest * max( mask.b, 1.0 - smoothstep( uCliff.z * 0.55, uCliff.z, p.y - uLevel + wob * uCliff.z * 0.8 ) ); rest -= w[4];
  w[5] = uHas[5] * rest * smoothstep( uTop.x, uTop.x + uTop.y, p.y + wob * uTop.y * 0.9 + ( s.a.r - 0.5 ) * uTop.y ); rest -= w[5];
  w[1] = uHas[1] * rest * smoothstep( 0.4, 0.6, mask.r + wob * 0.45 ); w[0] = rest - w[1];
}
vec3 bigTint( Spot s, float hollow ) { float v = s.a.r * 0.65 + s.a.g * 0.15 + s.b.r * 0.2; return mix( uTintA, uTintB, smoothstep( 0.32, 0.68, v ) ) * ( 1.0 - hollow * 0.22 ); }
vec3 rockBands( float y, vec2 xz, Spot s ) { float v = y * 0.42 + ( s.a.r - 0.5 ) * 5.0 + ( s.b.r - 0.5 ) * 0.7; float f = texture( tNoise, vec2( v * 0.061, 0.37 ) ).r, k = texture( tNoise, vec2( v * 0.27, 0.71 ) ).g; return mix( vec3( 1.0 ), mix( vec3( 0.74, 0.62, 0.6 ), vec3( 1.24, 1.13, 1.0 ), smoothstep( 0.3, 0.7, f * 0.65 + k * 0.35 ) ), uTop.w ); }
`

/** A colour as a vector for shaders. */
const col = (s: string) => { const c = new Color(s); return new Vector3(c.r, c.g, c.b) }
/** Paints layers of ground into two stacks of pictures: colour with height, and slope with roughness and shade. */
export function paintLayers(g: Game, L: (Layer | undefined)[], toy = false): { a: Texture; b: Texture } {
  const q = g.render.quality, low = q.name === 'low', none = L[0]!, size = !low && L.some((l) => l?.keep === 1 && g.assets.has('texture', `${l.mat}/color`)) ? 1024 : 512 /* scans have more to show than paint */
  const lib = L.map((l) => l?.mat && g.assets.has('texture', `${l.mat}/color`) ? { c: g.assets.texture(`${l.mat}/color`), n: g.assets.has('texture', `${l.mat}/normal`) ? g.assets.texture(`${l.mat}/normal`) : null, o: g.assets.has('texture', `${l.mat}/orm`) ? g.assets.texture(`${l.mat}/orm`) : null } : null)
  const paint = paintGlsl(L.map((l) => (l ?? none).paint))
  let a = bakeArray(g, {
    w: size, layers: L.length, repeat: true, mips: !low, aniso: q.anisotropy,
    uniforms: { uKind: { value: 0 }, c0: { value: new Vector3() }, c1: { value: new Vector3() }, c2: { value: new Vector3() }, c3: { value: new Vector3() }, tMap: { value: null }, tO: { value: null }, uLib: { value: new Vector4() }, uToy: { value: toy ? 1 : 0 } },
    each: (i, u) => { const l = L[i] ?? none, m = lib[i]; u.uKind.value = PAINTS.indexOf(l.paint); u.c0.value.copy(col(l.colors[0])); u.c1.value.copy(col(l.colors[1])); u.c2.value.copy(col(l.colors[2])); u.c3.value.copy(col(l.accent ?? l.colors[2])); u.tMap.value = m?.c ?? null; u.tO.value = m?.o ?? null; u.uLib.value.set(m ? 1 : 0, l.keep ?? 0.35, m?.o ? 1 : 0, l.raw ? 1 : 0) },
    frag: paint + /* glsl */`uniform int uKind; uniform vec3 c0, c1, c2, c3; uniform sampler2D tMap; uniform sampler2D tO; uniform vec4 uLib; uniform float uToy;
vec3 ramp( float t ) { return t < 0.5 ? mix( c0, c1, t * 2.0 ) : mix( c1, c2, t * 2.0 - 1.0 ); }
void main() { Ink i = paintGround( uKind, vUv ); vec3 c = mix( ramp( i.t ), c3 * ( 0.6 + 0.6 * i.t ), clamp( i.k, 0.0, 1.0 ) ); float h = i.h;
  if ( uLib.x > 0.5 ) { vec4 t = texture( tMap, vUv ), av = textureLod( tMap, vUv, 12.0 ); float l = dot( t.rgb, vec3( 0.3, 0.6, 0.1 ) ), la = dot( av.rgb, vec3( 0.3, 0.6, 0.1 ) ); vec3 own = t.rgb / max( av.rgb, vec3( 0.02 ) ) * c1; c = mix( ramp( clamp( 0.5 + ( l - la ) / max( la, 0.05 ) * 0.55, 0.0, 1.0 ) ), own, uLib.y ); if ( uLib.w > 0.5 ) c = t.rgb; h = uLib.z > 0.5 ? texture( tO, vUv ).b : clamp( 0.5 + ( l - la ) * 1.5, 0.0, 1.0 ); }
  if ( uToy > 0.5 ) { c = mix( c1, c, 0.12 ); h = 0.5; }
  o = vec4( sqrt( c ), h ); }`,
  })
  // Weak devices draw the ground without its relief, so there light and shade are painted into its colours.
  if (low) { const flat = a; a = bakeArray(g, { w: size, layers: L.length, repeat: true, mips: true, aniso: 2, uniforms: { tA: { value: flat }, uSize: { value: size }, uBump: { value: 1 } }, each: (i, u) => { const l = L[i] ?? none; u.uBump.value = toy ? 0 : l.bump ?? 1 }, frag: /* glsl */`uniform int uLayer; uniform sampler2DArray tA; uniform float uSize, uBump;
float H( vec2 q ) { return texture( tA, vec3( q, float( uLayer ) ) ).a; }
void main() { float e = 1.0 / uSize; vec4 t = texture( tA, vec3( vUv, float( uLayer ) ) ); vec2 d = vec2( H( vUv + vec2( e, 0 ) ) - H( vUv - vec2( e, 0 ) ), H( vUv + vec2( 0, e ) ) - H( vUv - vec2( 0, e ) ) ) * uSize * 0.0275 * uBump; float wide = 0.0; for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 0.785; wide += H( vUv + vec2( cos( a ), sin( a ) ) * e * 7.0 ) * 0.125; }
  o = vec4( t.rgb * sqrt( clamp( 1.0 - dot( d, vec2( 0.62, 0.5 ) ) * 0.85, 0.45, 1.6 ) * clamp( 1.0 - ( wide - t.a ) * 1.5 * uBump, 0.5, 1.15 ) ), t.a ); }` }); freeTexture(flat) }
  const b = bakeArray(g, {
    w: low ? 256 : size, layers: L.length, repeat: true, mips: true, aniso: q.anisotropy,
    uniforms: { uDry: { value: new Vector2() }, tA: { value: a }, tN: { value: null }, tO: { value: null }, uLib: { value: new Vector4() }, uSize: { value: size }, uRough: { value: 0 }, uTile: { value: 1 }, uToy: { value: toy ? 1 : 0 } },
    each: (i, u) => { const l = L[i] ?? none, m = lib[i], wet = WET[l.paint]; u.uDry.value.set(...(wet ?? [0.9, 0.9])); u.tN.value = m?.n ?? null; u.tO.value = m?.o ?? null; u.uLib.value.set(m?.n ? 1 : 0, m?.o ? 1 : 0, l.bump ?? 1, 0); u.uRough.value = l.rough ?? -1; u.uTile.value = l.tile ?? 4 },
    frag: /* glsl */`uniform int uLayer; uniform vec2 uDry; uniform sampler2DArray tA; uniform sampler2D tN, tO; uniform vec4 uLib; uniform float uSize, uRough, uTile, uToy;
float H( vec2 q, float lod ) { return textureLod( tA, vec3( q, float( uLayer ) ), lod ).a; }
void main() { float e = 1.0 / uSize; vec2 d = vec2( H( vUv + vec2( e, 0 ), 0.0 ) - H( vUv - vec2( e, 0 ), 0.0 ), H( vUv + vec2( 0, e ), 0.0 ) - H( vUv - vec2( 0, e ), 0.0 ) ) * uSize * 0.0275;
  vec2 n = -d * uLib.z; float h = H( vUv, 0.0 ), r = mix( uDry.x, uDry.y, smoothstep( 0.3, 0.42, h ) ), ao = clamp( 1.0 - ( H( vUv, 3.5 ) - h ) * 1.6, 0.35, 1.0 );
  if ( uLib.x > 0.5 ) { n = ( texture( tN, vUv ).xy * 2.0 - 1.0 ) * uLib.z; } if ( uLib.y > 0.5 ) { vec3 m = texture( tO, vUv ).rgb; r = m.g; ao = m.r; }
  if ( uRough >= 0.0 ) r = uRough; if ( uToy > 0.5 ) { n = vec2( 0.0 ); ao = 1.0; r = 0.9; }
  n = n / max( 1.0, length( n ) / 0.92 ); o = vec4( n * 0.5 + 0.5, r, ao ); }`,
  })
  return { a, b }
}

const stones = new WeakMap<Game, { uniforms: Record<string, { value: any }>; loose: true }>()
/** What rocks are made of where there is no landscape. */
export function looseStone(g: Game) {
  let s = stones.get(g); if (!s) { const { a, b } = paintLayers(g, [{ paint: 'rock', colors: ['#57554f', '#858178', '#b4afa1'], accent: '#7b8f4a', surface: 'rock' }]); stones.set(g, s = { uniforms: { tGroundA: { value: a }, tGroundB: { value: b }, tNoise: { value: worldNoise(g) } }, loose: true }) }
  return s
}

export class Ground {
  readonly material: MeshStandardMaterial
  /** What the ground looks like from above, in one picture: grass, rocks and the minimap take their colours from it. */
  tColor!: Texture
  readonly uniforms: Record<string, { value: any }>
  private a: Texture; private b: Texture; private pass?: Pass; private target: WebGLRenderTarget
  readonly layers: (Layer | undefined)[]
  constructor(readonly g: Game, readonly terrain: Terrain, readonly spec: GroundSpec, level: number, toy = false) {
    const L = this.layers = ORDER.map((k) => spec.layers[k]), q = g.render.quality
    const { a, b } = paintLayers(g, L, toy); this.a = a; this.b = b
    const tile = L.map((l) => 1 / (l?.tile ?? 4)), cl = spec.cliff ?? [0.62, 0.95], tints = spec.tints ?? ['#e6f0d8', '#fff4dc'], top = spec.top ?? [1e4, 1], gr = spec.grass ? col(spec.grass) : new Vector3(-1, 0, 0)
    this.uniforms = {
      ...terrain.uniforms, tNoise: { value: worldNoise(g) }, tGroundA: { value: this.a }, tGroundB: { value: this.b }, tColor: { value: null },
      uTiles: { value: tile }, uGlow: { value: L.map((l) => l?.glow ?? 0) }, uAccent: { value: L.map((l) => col(l?.accent ?? '#000')) }, uHas: { value: L.map((l) => l ? 1 : 0) },
      uCliff: { value: new Vector4(cl[0], cl[1], spec.shore ?? 0.9, 0) }, uTop: { value: new Vector4(top[0], top[1], 0, spec.bands ?? 0) }, uTintA: { value: col(tints[0]) }, uTintB: { value: col(tints[1]) }, uLevel: { value: level },
      uGrassFar: { value: new Vector4(gr.x, gr.y, gr.z, spec.grass ? 1 : 0) }, uFade: { value: new Vector4(26, 80, 0, 0) }, uCaustic: { value: new Vector4(0, 0, 0, 0) }, uSeaTime: { value: 0 },
    }
    const W = terrain.T >= 384 && q.name !== 'low' ? 2048 : 1024; this.target = new WebGLRenderTarget(W, W, { colorSpace: SRGBColorSpace /* eight bits, spread as the eye sees them */, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 }); this.tColor = this.uniforms.tColor.value = this.target.texture
    const m = this.material = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'ground'
    const low = q.name === 'low'
    m.defines = { ...m.defines, ...(low ? { GROUND_LOW: 1 } : {}) }
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, GLOBALS, this.uniforms, ownPaint(m))
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TERRAIN_VERT}\nvarying vec2 vIJ; varying vec3 vAt;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = groundN( ( terrainIJ() + 0.5 ) / uGrid.w );')
        .replace('#include <begin_vertex>', 'vec3 transformed = terrainVertex(); vIJ = terrainIJ(); vAt = transformed;')
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${GROUND_FRAG}`)
        .replace('#include <map_fragment>', 'Surf surf = groundSurface(); diffuseColor.rgb = surf.color; totalEmissiveRadiance += surf.glow;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= surf.rough;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( surf.n, 0.0 ) ).xyz ); nonPerturbedNormal = normalize( ( viewMatrix * vec4( surf.flatN, 0.0 ) ).xyz );')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= surf.ao; reflectedLight.indirectSpecular *= surf.ao;')
    }
    m.customProgramCacheKey = () => 'geco-ground' + low
  }
  /** Paints the picture from above again, after paths or heights changed. */
  paintMap() { this.uniforms.tColor.value = null; this.pass ??= new Pass(this.g, MAP_FRAG, this.uniforms); this.pass.run(this.target); this.uniforms.tColor.value = this.tColor = this.target.texture }
  /** Water lies on this ground: wet banks, and light that plays on the bed. waves is how high they run up the shore. */
  wet(waves = 0) { const c = this.uniforms.uCaustic.value; c.x = 1; c.y = Math.max(c.y, 0.1 + waves * 0.3) }
  dispose() { freeTexture(this.a); freeTexture(this.b); this.target.dispose(); this.pass?.dispose(); this.material.dispose() }
}
const MAP_FRAG = GRID_GLSL + RULES_GLSL + /* glsl */`uniform sampler2DArray tGroundA; uniform vec4 uGrassFar;
void main() { vec2 q = vUv * uGrid.w - 0.5; vec3 p = vec3( gridX( q.x ), 0.0, gridX( q.y ) ); p.y = groundY( p.xz ); vec3 n = groundN( vUv ); vec4 mask = texture( tMask, vUv ); Spot s = lookAround( p.xz ); float w[6]; layerWeights( p, sqrt( 1.0 - n.y * n.y ) / max( n.y, 0.05 ), mask, s, w );
  vec3 c = vec3( 0.0 ); for ( int i = 0; i < 6; i ++ ) { vec3 a = textureLod( tGroundA, vec3( 0.5, 0.5, float( i ) ), 12.0 ).rgb; a *= a; if ( i == 2 ) a *= rockBands( p.y, p.xz, s ); c += a * w[ i ]; }
  float grass = mask.a * ( 1.0 - w[ 2 ] ) * ( 1.0 - w[ 3 ] ) * uGrassFar.w; c = mix( c, uGrassFar.rgb * ( 0.8 + 0.4 * dot( c, vec3( 0.3, 0.6, 0.1 ) ) / max( 0.02, dot( uGrassFar.rgb, vec3( 0.3, 0.6, 0.1 ) ) ) * 0.5 ), smoothstep( 0.1, 0.75, grass ) * 0.8 );
  o = vec4( c * bigTint( s, texture( tNormal, vUv ).z ), grass ); }`

const GROUND_FRAG = GRID_GLSL + /* glsl */`
precision highp sampler2DArray;
varying vec2 vIJ; varying vec3 vAt;
${RULES_GLSL}
uniform sampler2DArray tGroundA; uniform sampler2DArray tGroundB; uniform sampler2D tColor; uniform float uTiles[6]; uniform float uGlow[6]; uniform vec3 uAccent[6]; uniform vec4 uGrassFar; uniform vec4 uFade; uniform vec4 uCaustic; uniform float uSeaTime; uniform mat4 projectionMatrix;
struct Surf { vec3 color, n, flatN, glow; float rough, ao; };
Surf groundSurface() {
  vec2 uv = ( vIJ + 0.5 ) / uGrid.w; vec4 nm = texture( tNormal, uv ); vec3 N = vec3( nm.x, sqrt( max( 0.02, 1.0 - dot( nm.xy, nm.xy ) ) ), nm.y ); vec4 mask = texture( tMask, uv ), far = texture( tColor, uv );
  Spot s = lookAround( vAt.xz ); float w[6]; layerWeights( vAt, sqrt( 1.0 - N.y * N.y ) / max( N.y, 0.05 ), mask, s, w );
  float dist = distance( vAt, cameraPosition ) * 1.7320508 / projectionMatrix[ 1 ][ 1 ], fade = smoothstep( uFade.x, uFade.y, dist ); Surf r; r.flatN = N; r.glow = vec3( 0.0 );
  vec3 dx = dFdx( vAt ), dy = dFdy( vAt );
  vec4 ca[6], cb[6]; float top = 0.0; vec3 nn[6];
  /* the two walls a cliff is painted on */
  vec3 an = abs( N ); vec3 tw = pow( an, vec3( 5.0 ) ); tw /= tw.x + tw.y + tw.z;
  for ( int i = 0; i < 6; i ++ ) {
    if ( w[ i ] < 0.004 ) { w[ i ] = 0.0; continue; } float t = uTiles[ i ], L = float( i );
    if ( i == 2 ) {
      vec4 a = vec4( 0.0 ), b = vec4( 0.0 ); vec3 n = vec3( 0.0 );
      if ( tw.x > 0.05 ) { vec2 q = vAt.zy * t; vec4 k = textureGrad( tGroundA, vec3( q, L ), dx.zy * t, dy.zy * t ); a += k * tw.x;
        #ifndef GROUND_LOW
          vec4 m = textureGrad( tGroundB, vec3( q, L ), dx.zy * t, dy.zy * t ); b += m * tw.x; n += vec3( 0.0, m.y * 2.0 - 1.0, m.x * 2.0 - 1.0 ) * tw.x;
        #endif
      }
      if ( tw.z > 0.05 ) { vec2 q = vAt.xy * t + 0.37; vec4 k = textureGrad( tGroundA, vec3( q, L ), dx.xy * t, dy.xy * t ); a += k * tw.z;
        #ifndef GROUND_LOW
          vec4 m = textureGrad( tGroundB, vec3( q, L ), dx.xy * t, dy.xy * t ); b += m * tw.z; n += vec3( m.x * 2.0 - 1.0, m.y * 2.0 - 1.0, 0.0 ) * tw.z;
        #endif
      }
      if ( tw.y > 0.05 ) { vec2 q = vAt.xz * t + 0.71; vec4 k = textureGrad( tGroundA, vec3( q, L ), dx.xz * t, dy.xz * t ); a += k * tw.y;
        #ifndef GROUND_LOW
          vec4 m = textureGrad( tGroundB, vec3( q, L ), dx.xz * t, dy.xz * t ); b += m * tw.y; n += vec3( m.x * 2.0 - 1.0, 0.0, m.y * 2.0 - 1.0 ) * tw.y;
        #endif
      }
      float z = ( tw.x > 0.05 ? tw.x : 0.0 ) + ( tw.y > 0.05 ? tw.y : 0.0 ) + ( tw.z > 0.05 ? tw.z : 0.0 ); ca[ i ] = a / z; cb[ i ] = b / z; nn[ i ] = n / z; ca[ i ].rgb *= sqrt( rockBands( vAt.y, vAt.xz, s ) );
    } else {
      vec2 q = vAt.xz * t; ca[ i ] = textureGrad( tGroundA, vec3( q, L ), dx.xz * t, dy.xz * t );
      /* a second, larger and turned copy breaks up the repeats */
      vec2 q2 = vec2( q.x * 0.31 + q.y * 0.21, q.y * 0.31 - q.x * 0.21 ) + 0.5; vec4 a2 = texture( tGroundA, vec3( q2, L ) ); ca[ i ] = mix( ca[ i ], a2, smoothstep( 0.35, 0.65, s.b.r ) * 0.55 );
      #ifndef GROUND_LOW
        cb[ i ] = textureGrad( tGroundB, vec3( q, L ), dx.xz * t, dy.xz * t ); nn[ i ] = vec3( cb[ i ].x * 2.0 - 1.0, 0.0, cb[ i ].y * 2.0 - 1.0 );
      #endif
    }
    #ifdef GROUND_LOW
      cb[ i ] = vec4( 0.5, 0.5, 0.92, 1.0 ); nn[ i ] = vec3( 0.0 );
    #endif
    w[ i ] = w[ i ] + ca[ i ].a * 0.55 * smoothstep( 0.0, 0.25, w[ i ] ); top = max( top, w[ i ] );
  }
  float sum = 0.0; vec3 c = vec3( 0.0 ), n = vec3( 0.0 ); r.rough = 0.0; r.ao = 0.0;
  for ( int i = 0; i < 6; i ++ ) { float k = max( 0.0, w[ i ] - top + 0.22 ); if ( w[ i ] <= 0.0 || k <= 0.0 ) continue; sum += k; vec3 a = ca[ i ].rgb * ca[ i ].rgb; c += a * k; n += nn[ i ] * k; r.rough += cb[ i ].z * k; r.ao += cb[ i ].w * k; if ( uGlow[ i ] > 0.0 ) r.glow += uAccent[ i ] * uGlow[ i ] * k * smoothstep( 0.55, 0.9, dot( a, uAccent[ i ] ) / max( 0.01, dot( uAccent[ i ], uAccent[ i ] ) ) ) * ( 0.7 + 0.3 * sin( gTime * 1.3 + s.b.r * 20.0 ) ); }
  sum = max( sum, 1e-4 ); c /= sum; n /= sum; r.rough /= sum; r.ao = mix( r.ao / sum, 1.0, fade ); r.glow /= sum;
  c *= bigTint( s, nm.z );
  /* under grass the ground is dark, and further off it takes the colour of the grass itself */
  float turf = far.a * ( 1.0 - smoothstep( uFade.z, uFade.w, dist ) ); c *= 1.0 - 0.45 * turf;
  r.color = mix( c, far.rgb, fade );
  r.n = normalize( N + n * ( 1.0 - fade * 0.8 ) * 1.1 );
  float d = nm.w - vAt.y; /* the water beside this place */
  if ( uCaustic.x > 0.0 && d > - uCaustic.y - 0.4 && nm.w > - 900.0 ) {
    float damp = d + ( s.b.r - 0.5 ) * 0.22, soaked = smoothstep( - uCaustic.y - 0.03, 0.02 - uCaustic.y * 0.6, damp ); r.color *= mix( 1.0, 0.78, smoothstep( - uCaustic.y - 0.34, - uCaustic.y - 0.06, damp ) ) * mix( 1.0, 0.6, soaked ); r.rough = mix( r.rough, 0.3, soaked * ( 1.0 - 0.5 * fade ) );
    if ( d > 0.0 ) { vec2 q = vAt.xz * 0.11; vec4 k1 = texture( tNoise, q + vec2( uSeaTime * 0.013, uSeaTime * 0.009 ) ), k2 = texture( tNoise, q * 1.37 - vec2( uSeaTime * 0.011, -uSeaTime * 0.012 ) + 0.31 );
      r.color *= 1.0 + pow( clamp( 1.0 - ( k1.b + k2.b ) * 0.9, 0.0, 1.0 ), 3.0 ) * 2.0 * smoothstep( 0.1, 0.9, d ) * exp( - d * 0.3 ); }
  }
  #ifdef GROUND_SHINE
    r.glow += ( r.color + 0.016 ) * shineAt( uv ) * ( 0.93 + 0.07 * sin( gTime * 1.7 + vAt.x * 0.21 + vAt.z * 0.17 ) );
  #endif
  return r;
}
`
