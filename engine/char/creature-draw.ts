// Draws every creature of a scene in one draw call. Each creature is a row in a texture: colours and face first, then
// its bones. One material reads the row and paints skin, eyes, lids and mouth, so all of them can blink and grin at once.
import { BatchedMesh, BufferGeometry, Color, DataTexture, FloatType, Material, Matrix4, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, RGBAFormat, Vector2, type Vector4, type WebGLRenderer } from 'three'
import type { Game } from '../game'
import { hiddenMaterial } from './merge'

/** Texels before the bones, most bones, texels per row. */
export const PARAMS = 25, MAX_BONES = 48, WIDTH = PARAMS + MAX_BONES * 3
/** Where things are in a row. Colours 0 to 11 double as the palette for hard pieces. */
export const SLOT = { main: 0, second: 1, belly: 2, accent: 3, dark: 4, horn: 5, iris: 6, white: 7, pupil: 8, hat: 9, hat2: 10, glow: 11, tint: 12, look: 13, lids: 14, mouth: 15, jaw: 16, cheek: 17, cheekColor: 18, skin: 19, lid: 20, size: 21, inner: 22, lash: 23, extra: 24 } as const
/** Creatures that may have real fur at one time, and its layers. */
const FURRY = 6, SHELLS = 12
/** Kinds of vertices: soft skin, an eye, a hard piece. */
export const SKIN = 0, EYE = 1, HARD = 2
/** Flavours of hard pieces. */
export const MATTE = 0, GLOSS = 1, METAL = 2, GLOWS = 3, HORN = 4, WING = 5, SCREEN = 6

const VERT_PARS = /* glsl */`
attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 aPaint; attribute vec4 aPart; attribute vec2 aUv;
uniform highp sampler2D tHerd;
#ifndef HERD_DEPTH
flat varying int vRow; flat varying vec3 vPart; varying vec4 vPaint; varying vec3 vRest; varying vec3 vUvAo; varying vec3 vLook;
#endif
vec3 herdPos, herdNor;
#ifdef HERD_DEPTH
uniform vec2 uBias; float herdLow;
#endif
#ifdef HERD_FUR
uniform int uRows[ ${FURRY} ]; varying float vShell; float herdShell;
#endif
void herdSkin( int row, mat4 im ) {
  vec4 a = vec4( 0.0 ), b = vec4( 0.0 ), c = vec4( 0.0 );
  for ( int i = 0; i < 4; i ++ ) { float w = aWeight[ i ]; if ( w <= 0.0 ) continue; int x = ${PARAMS} + int( aBone[ i ] ) * 3; a += texelFetch( tHerd, ivec2( x, row ), 0 ) * w; b += texelFetch( tHerd, ivec2( x + 1, row ), 0 ) * w; c += texelFetch( tHerd, ivec2( x + 2, row ), 0 ) * w; }
  vec4 p = vec4( position, 1.0 ); herdPos = vec3( dot( a, p ), dot( b, p ), dot( c, p ) );
#ifdef HERD_DEPTH
  // Shadows are looked up a little above the ground and nearer to the sun, which would leave a bright gap round small feet: move the feet as much.
  herdLow = 1.0 - smoothstep( 0.1, 0.34, herdPos.y ); herdPos.y += uBias.y / length( im[ 1 ].xyz ) * ( 1.0 - smoothstep( 0.02, 0.24, herdPos.y ) );
#else
  herdNor = normalize( vec3( dot( cross( b.xyz, c.xyz ), normal ), dot( cross( c.xyz, a.xyz ), normal ), dot( cross( a.xyz, b.xyz ), normal ) ) );
#ifdef HERD_FUR
  // Shells: the same skin again and again, a little further out each time; round the eyes, nose and mouth and on fine parts it dives under the skin.
  float len = aPart.x > 0.5 ? 0.0 : max( 0.0, texelFetch( tHerd, ivec2( ${SLOT.extra}, row ), 0 ).x * ( 1.0 - aUv.x * 2.05 ) ); vShell = len > 0.0 ? herdShell : -1.0; herdPos += herdNor * ( len > 0.0 ? len * herdShell : - 0.03 ) - vec3( 0.0, 0.3 * len * herdShell * herdShell, 0.0 ); if ( aPart.x > 0.5 ) herdPos = vec3( 0.0 );
#endif
  vRow = row; vPart = aPart.xyz; vPaint = aPaint; vRest = position; vUvAo = vec3( aUv * 2.0, aPart.w / 255.0 );
  vec3 cam = cameraPosition - im[ 3 ].xyz, eye = vec3( dot( im[ 0 ].xyz, cam ) / dot( im[ 0 ].xyz, im[ 0 ].xyz ), dot( im[ 1 ].xyz, cam ) / dot( im[ 1 ].xyz, im[ 1 ].xyz ), dot( im[ 2 ].xyz, cam ) / dot( im[ 2 ].xyz, im[ 2 ].xyz ) ) - herdPos; vLook = vec3( dot( vec3( a.x, b.x, c.x ), eye ), dot( vec3( a.y, b.y, c.y ), eye ), dot( vec3( a.z, b.z, c.z ), eye ) );
#endif
}
`
const FRAG_PARS = /* glsl */`
#ifdef HERD_FUR
varying float vShell;
#endif
flat varying int vRow; flat varying vec3 vPart; varying vec4 vPaint; varying vec3 vRest; varying vec3 vUvAo; varying vec3 vLook;
uniform highp sampler2D tHerd;
vec4 row( int i ) { return texelFetch( tHerd, ivec2( i, vRow ), 0 ); }
float hRough, hMetal, hAo, hSheen, hInner, hSpec; vec3 hGlow;
float edge( float d, float soft ) { float w = max( fwidth( d ) * 0.75, soft ); return smoothstep( - w, w, d ); }
float hash3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float noise3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( hash3( i ), hash3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 0 ) ), hash3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash3( i + vec3( 0, 0, 1 ) ), hash3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash3( i + vec3( 0, 1, 1 ) ), hash3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }

/** An eye. e runs -1..1 across it, side is 0 for the creature's left and 1 for its right. */
vec3 paintEye( vec2 e, float side ) {
  vec4 look = row( ${SLOT.look} ), lids = row( ${SLOT.lids} ), iris = row( ${SLOT.iris} ), white = row( ${SLOT.white} ), dark = row( ${SLOT.pupil} ), hat = row( ${SLOT.hat} ), hat2 = row( ${SLOT.hat2} ), lid = row( ${SLOT.lid} );
  float style = hat.w, shine = hat2.w, open = side < 0.5 ? look.z : look.w, out1 = side < 0.5 ? e.x : - e.x, mode = lids.w, aa = max( fwidth( e.y ), fwidth( e.x ) ) * 0.8 + 0.004, x2 = e.x * e.x;
  vec3 col; hRough = 0.16; hSpec = 0.55; vec2 g = look.xy; float r = length( e );
  if ( mode > 1.5 ) {
    // Not an eye for the moment: a sign.
    float on = 0.0; vec3 ink = dark.rgb; col = style < 0.5 || style > 2.5 ? mix( lid.rgb, vec3( 1.0 ), 0.75 ) : white.rgb;
    if ( mode < 2.5 ) { float a = atan( e.y, e.x ) + ( side < 0.5 ? 1.0 : - 1.0 ) * gTime * 5.0, s = abs( fract( ( a / 6.2832 + r * 2.1 ) ) - 0.5 ) * 0.48; on = 1.0 - smoothstep( 0.085, 0.085 + aa, s / 1.6 ); on *= 1.0 - smoothstep( 0.86, 0.9, r ); }
    else if ( mode < 3.5 ) { vec2 q = abs( vec2( e.x + e.y, e.x - e.y ) ) * 0.7071; on = 1.0 - smoothstep( 0.15, 0.15 + aa, min( q.x, q.y ) ); on *= 1.0 - smoothstep( 0.7, 0.7 + aa, max( q.x, q.y ) ); col = lid.rgb; hRough = 0.6; }
    else if ( mode < 4.5 ) { vec2 q = vec2( abs( e.x ) * 1.12, e.y * 1.1 + 0.22 ); q.y -= 0.62 * sqrt( abs( q.x ) ); float h = length( q ) - 0.66; on = 1.0 - smoothstep( 0.0, aa * 1.5, h ); ink = vec3( 0.95, 0.08, 0.2 ); col = lid.rgb; float hl = length( ( e - vec2( -0.34, 0.34 ) ) * vec2( 1.0, 1.3 ) ); ink = mix( ink, vec3( 1.0 ), 1.0 - smoothstep( 0.16, 0.16 + aa, hl ) ); }
    else { float a = abs( mod( atan( e.x, e.y ) + 0.6283, 1.2566 ) - 0.6283 ) / 0.6283; on = 1.0 - smoothstep( 0.0, aa * 1.5, r - mix( 0.95, 0.42, pow( a, 0.7 ) ) ); ink = vec3( 1.0, 0.75, 0.1 ); col = lid.rgb; }
    if ( style > 2.5 ) { col = dark.rgb; if ( mode < 3.5 ) ink = iris.rgb; hGlow += ink * on * 1.2; hRough = 0.08; hSpec = 1.0; }
    return mix( col, ink, on );
  }
  if ( style < 0.5 ) {
    // Glossy beads: dark, lit from below with the iris colour.
    col = dark.rgb; float low = smoothstep( 0.15, -0.95, e.y + 0.55 * x2 ) * ( 1.0 - smoothstep( 0.72, 0.98, r ) ); col = mix( col, iris.rgb, low * iris.w );
    vec2 h = e - vec2( -0.3, 0.36 ) - g * 0.18; float a = 1.0 - smoothstep( 1.0 - aa * 3.0, 1.0, length( h / vec2( 0.3, 0.34 ) ) ); a = max( a, 0.75 * ( 1.0 - smoothstep( 1.0 - aa * 6.0, 1.0, length( ( e - vec2( 0.32, -0.42 ) - g * 0.1 ) / 0.15 ) ) ) ); col = mix( col, vec3( 1.25 ), a * shine );
  } else if ( style < 1.5 ) {
    // White, iris and pupil.
    col = white.rgb * mix( 1.0, 0.72, smoothstep( 0.1, 1.0, e.y ) ); vec2 c = vec2( g.x * 0.46 + ( side < 0.5 ? - 0.07 : 0.07 ), g.y * 0.4 ), q = e - c; float ir = iris.w, d = length( q ) / ir, up = q.y / ir;
    vec3 i = mix( iris.rgb * 0.5, iris.rgb * 1.35, smoothstep( 0.55, - 0.75, up ) ); i = mix( i, iris.rgb * 0.22, smoothstep( 0.74, 0.92, d ) ); col = mix( col, i, 1.0 - smoothstep( 1.0 - aa / ir, 1.0 + aa / ir, d ) );
    float p = length( q / vec2( dark.w, 1.0 ) ) / ( white.w * lids.z ); col = mix( col, dark.rgb, ( 1.0 - smoothstep( 1.0 - aa * 3.0, 1.0 + aa, p ) ) );
    float a = 1.0 - smoothstep( 1.0 - aa * 4.0, 1.0, length( ( q - vec2( -0.36, 0.38 ) * ir ) / ( vec2( 0.34, 0.38 ) * ir ) ) ); a = max( a, 0.7 * ( 1.0 - smoothstep( 1.0 - aa * 6.0, 1.0, length( ( q - vec2( 0.36, -0.4 ) * ir ) / ( 0.17 * ir ) ) ) ) ); col = mix( col, vec3( 1.25 ), a * shine );
    col = mix( col, dark.rgb, smoothstep( 0.88, 0.96, r ) * lid.w );
  } else if ( style < 2.5 ) {
    // Burning: brightest in the middle.
    float d = length( ( e - g * 0.25 ) / vec2( iris.w, 1.0 ) ); col = mix( iris.rgb * 0.35, iris.rgb, 1.0 - smoothstep( 0.35, 1.0, d ) ); hGlow += ( iris.rgb * 1.8 + vec3( 0.5 ) * ( 1.0 - smoothstep( 0.0, 0.5, d ) ) ) * ( 1.0 - smoothstep( 0.55, 1.0, d ) ) * shine; hRough = 0.5; hSpec = 0.2;
  } else {
    // A lit screen: bars that shrink to a line, arches when happy.
    col = dark.rgb; hRough = 0.08; hSpec = 1.0; vec2 q = e - g * 0.22; float w = 0.46, hgt = mix( 0.09, iris.w, open ), d = length( max( abs( q ) - vec2( w, hgt ) + 0.16 * min( 1.0, hgt * 4.0 ), 0.0 ) ) - 0.16 * min( 1.0, hgt * 4.0 );
    if ( mode > 0.5 ) { float y = 0.24 - 1.1 * q.x * q.x; d = max( abs( q.y - y ) * 0.85 - 0.13, abs( q.x ) - 0.52 ); }
    float on = ( 1.0 - smoothstep( - aa, aa, d ) ) * ( abs( lids.x ) > 0.04 ? smoothstep( - aa, aa, lids.x * out1 * 0.95 + 0.42 - e.y ) : 1.0 );
    float line = 0.82 + 0.18 * step( 0.35, fract( e.y * 9.0 ) ); col = mix( col, iris.rgb, on ); hGlow += iris.rgb * on * 1.7 * shine * line; return col;
  }
  // Lids: the upper one falls, the lower one rises with a smile.
  float top = mix( -0.34 + 0.34 * x2, 1.2 - 0.12 * x2, open ) + lids.x * out1 * 0.85 - 0.42 * abs( lids.x ), low = mix( -1.3, 0.12 - 0.5 * x2, lids.y ), line = 0.1;
  if ( mode > 0.5 ) { top = low = 0.3 - 0.8 * x2; line = 0.17; }
  float seen = smoothstep( - aa, aa, min( top - e.y, e.y - low ) ), shut = 1.0 - smoothstep( 0.02, 0.22, top - low );
  vec3 skin = lid.rgb; if ( e.y < low ) skin *= 1.03; float lash = 1.0 - smoothstep( line - aa, line + aa, abs( e.y - ( e.y < low ? low : top ) ) * 0.86 ); lash *= 1.0 - smoothstep( 0.72, 0.9, abs( e.x ) * mix( 1.0, 0.98, shut ) + 0.04 );
  float falls = top < 1.0 - 0.1 * x2 || lids.y > 0.35 ? 1.0 : 0.0; col *= mix( 1.0, 0.62 + 0.38 * smoothstep( 0.0, 0.5, top - e.y ), falls );
  vec3 cover = mix( skin, row( ${SLOT.lash} ).rgb, lash * ( mode > 0.5 || shut > 0.5 ? 1.0 : 0.85 ) ); hRough = mix( 0.6, hRough, seen ); hSpec = mix( 0.8, hSpec, seen ); return mix( cover, col, seen );
}
/** Smiles, frowns and open mouths, straight on the skin. */
void paintMouth( vec3 p, inout vec3 col ) {
  vec4 m = row( ${SLOT.mouth} ); if ( m.w < 0.5 || p.z < m.y ) return; vec2 q = vec2( p.x, p.y - m.x ) / m.z; if ( abs( q.x ) > 1.35 || abs( q.y ) > 2.6 ) return;
  vec4 j = row( ${SLOT.jaw} ), ink = row( ${SLOT.dark} ); float x = abs( q.x ), t = min( x, 1.0 ), aa = fwidth( q.y ) * 0.8 + 0.004, up, open = j.x, kind = m.w;
  if ( kind < 1.5 ) up = j.y * 0.55 * ( t * t - 0.35 );
  else if ( kind < 2.5 ) up = - 0.34 * pow( abs( sin( t * 3.14159 ) ), 0.8 ) + j.y * 0.32 * t * t;
  else if ( kind < 3.5 ) up = j.y * 0.4 * ( t * t - 0.35 ) + 0.13 * ( abs( fract( q.x * 2.5 + 0.25 ) - 0.5 ) * 4.0 - 1.0 ) * ( 1.0 - open );
  else { up = 0.32 * sqrt( max( 0.0, 1.0 - t * t ) ) * ( 0.45 + open ); }
  float deep = kind > 3.5 ? 0.64 * ( 0.45 + open ) + open * 0.5 : open * 1.35, lo = up - deep * pow( max( 0.0, 1.0 - t * t ), 0.55 ), d = min( up - q.y, q.y - lo ), inside = smoothstep( - aa, aa, d ) * step( x, 1.0 ) * smoothstep( 0.0, 0.05, deep );
  float th = 0.085, l = min( abs( q.y - up ), deep > 0.02 ? abs( q.y - lo ) : 9.0 ) * ( kind < 1.5 ? 0.92 : 0.8 ); float ends = length( vec2( x - 1.0, q.y - up ) ); float line = x < 1.0 ? l : ends; line = 1.0 - smoothstep( th - aa, th + aa, line * ( 1.0 + 0.25 * t ) );
  vec3 in1 = mix( vec3( 0.16, 0.012, 0.02 ), vec3( 0.42, 0.03, 0.05 ), smoothstep( up, lo - 0.1, q.y ) ); float tongue = length( ( q - vec2( 0.0, lo - 0.05 ) ) / vec2( 0.62, max( 0.05, 0.42 * deep ) ) ); in1 = mix( in1, vec3( 0.9, 0.2, 0.24 ), 1.0 - smoothstep( 0.92, 1.0, tongue ) );
  if ( j.z > 0.5 && j.z < 1.5 ) in1 = mix( in1, vec3( 0.95, 0.94, 0.9 ), smoothstep( - aa, aa, q.y - ( up - 0.26 * min( 1.0, open * 3.0 ) ) ) );
  if ( j.z > 1.5 && j.z < 2.5 ) { float f = 1.0 - abs( x - 0.52 ) / 0.17; in1 = mix( in1, vec3( 0.97, 0.95, 0.88 ), smoothstep( - aa, aa, q.y - ( up - 0.42 * f ) ) * step( 0.0, f ) ); }
  if ( j.z > 2.5 ) { float s = abs( fract( q.x * 3.0 + 0.5 ) - 0.5 ) * 2.0, h = min( 0.36, deep * 0.45 ); float f = max( smoothstep( - aa, aa, q.y - ( up - h * ( 1.0 - s ) ) ), smoothstep( - aa, aa, ( lo + h * s ) - q.y ) ); in1 = mix( in1, vec3( 0.95, 0.92, 0.82 ), f ); }
  col = mix( col, in1, inside ); col = mix( col, ink.rgb, line * ( 1.0 - inside * 0.0 ) ); hRough = mix( hRough, 0.35, inside ); hAo = mix( hAo, 1.0, line ); hSheen *= 1.0 - max( line, inside ); hInner *= 1.0 - max( line, inside );
}
vec3 paintSkin() {
  vec4 a = row( 0 ), b = row( 1 ), c = row( 2 ), d = row( 3 ), skin = row( ${SLOT.skin} ), size = row( ${SLOT.size} ); vec3 p = vRest;
  float soft = a.w; vec3 col = a.rgb; hRough = row( 4 ).w; hMetal = row( 5 ).w; hSheen = d.w; hInner = skin.y; hSpec = 1.0;
  col = mix( col, row( int( b.w ) ).rgb, edge( vPaint.w, soft ) );
  col = mix( col, c.rgb, edge( vPaint.x, soft * 1.6 ) );
  col = mix( col, b.rgb, edge( vPaint.y, soft ) );
  col = mix( col, row( ${SLOT.inner} ).rgb, edge( vPaint.z, soft ) );
  // A little darker and richer towards the feet, as painters do.
  float t = smoothstep( 0.0, 0.85, p.y / size.x ); col = mix( col * mix( vec3( 1.0 ), col + 0.12, 0.6 ), col * 1.03, mix( 1.0, t, c.w ) );
  vec4 ch = row( ${SLOT.cheek} ), cc = row( ${SLOT.cheekColor} ); if ( cc.w > 0.0 ) col = mix( col, cc.rgb, cc.w * smoothstep( ch.w, ch.w * 0.5, length( ( vec3( abs( p.x ), p.yz ) - ch.xyz ) * vec3( 0.86, 1.15, 0.86 ) ) ) );
  if ( skin.w > 0.0 ) { float n = noise3( p * 95.0 ) * 0.6 + noise3( p * 210.0 ) * 0.4; col *= 1.0 + ( n - 0.5 ) * 0.34 * skin.w; hAo *= 1.0 - ( 0.55 - n ) * 0.35 * skin.w; }
  if ( skin.x > 0.5 ) { float n = noise3( p * 9.0 ) * 0.6 + noise3( p * 27.0 ) * 0.4, c1 = abs( noise3( p * 7.0 + 3.0 ) - 0.5 ), crack = 1.0 - smoothstep( 0.012, 0.03, c1 ); col *= 0.72 + 0.56 * n; col = mix( col, col * 0.35, crack ); hAo *= 1.0 - 0.5 * crack; hRough = 0.95; }
  paintMouth( p, col );
  // Brows show up when it is cross or sad: a stroke over each eye, low on the inside or on the outside.
  float mood = row( ${SLOT.lids} ).x, show = smoothstep( 0.12, 0.5, abs( mood ) ); vec4 at = row( ${SLOT.extra} );
  if ( show > 0.0 && at.w > 0.0 && p.z > 0.0 ) { vec2 q = ( vec2( abs( p.x ), p.y ) - vec2( at.y, at.z + at.w * ( 1.6 - 0.28 * max( mood, 0.0 ) ) ) ) / at.w; float h = clamp( q.x / 0.85, - 1.0, 1.0 ), up = mood * 0.42 * h - 0.12 * h * h, d = length( vec2( q.x - h * 0.85, q.y - up ) ), w = 0.2 - 0.05 * abs( h ), aa = fwidth( q.y ) + 0.01; col = mix( col, dot( col, vec3( 0.3, 0.6, 0.1 ) ) < 0.06 ? row( ${SLOT.lash} ).rgb : row( ${SLOT.pupil} ).rgb, show * ( 1.0 - smoothstep( w - aa, w + aa, d ) ) ); }
  return col;
}
vec3 paintHard( int slot, float flavour ) {
  vec3 col = row( slot ).rgb; hRough = 0.62; hSpec = 1.0;
  if ( flavour < 0.5 ) {} else if ( flavour < 1.5 ) hRough = 0.2;
  else if ( flavour < 2.5 ) { hRough = 0.3; hMetal = 0.85; }
  else if ( flavour < 3.5 ) { hGlow += col * row( ${SLOT.glow} ).w; }
  else if ( flavour < 4.5 ) { col *= mix( vec3( 0.62, 0.55, 0.5 ), vec3( 1.06 ), smoothstep( 0.0, 0.75, vUvAo.x ) ); hRough = 0.34; }
  else if ( flavour < 5.5 ) { col = mix( col * 0.8, col * 1.12, smoothstep( 0.1, 0.9, vUvAo.x ) ); hRough = 0.4; hSheen = 0.8; }
  else { hRough = 0.08; }
  return col;
}
`
const MAP = /* glsl */`
  hAo = vUvAo.z; hMetal = 0.0; hSheen = 0.0; hInner = 0.0; hGlow = vec3( 0.0 ); hSpec = 1.0;
  if ( vPart.x < 0.5 ) diffuseColor.rgb = paintSkin(); else if ( vPart.x < 1.5 ) diffuseColor.rgb = paintEye( vUvAo.xy, vPart.z ); else diffuseColor.rgb = paintHard( int( vPart.y ), vPart.z );
  totalEmissiveRadiance += hGlow; { vec4 ht = row( ${SLOT.tint} ); if ( ht.a > 0.0 && ht.a < 1.5 ) diffuseColor.rgb = mix( diffuseColor.rgb, gecoTinted( diffuseColor.rgb, ht.rgb ), ht.a ); }
  #ifdef HERD_FUR
    if ( vShell < 0.0 || vPaint.z > 0.0 ) discard; float strand = noise3( vRest * 105.0 ) * 0.62 + noise3( vRest * 231.0 ) * 0.38, bar = mix( 0.33, 0.78, vShell ), sharp = fwidth( strand ) * 0.8 + 0.02;
    diffuseColor.a = smoothstep( bar - sharp, bar + sharp, strand ); if ( diffuseColor.a < 0.05 ) discard; diffuseColor.rgb *= mix( 0.8, 1.14, vShell ); hAo *= mix( 0.75, 1.0, vShell );
  #endif
`
// Light that belongs to the body: a soft edge for velvet and fur, sun shining through ears and jelly, a glowing heart.
const LIGHT = /* glsl */`
  {
    vec3 hv = normalize( vViewPosition ), hn = normal; float hf = 1.0 - saturate( dot( hv, hn ) ), hf2 = hf * hf; vec3 hl = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.6, hs = normalize( ( viewMatrix * vec4( gSunDir, 0.0 ) ).xyz ), hc = diffuseColor.rgb;
    outgoingLight += hl * hSheen * hf2 * ( 0.8 + hf );
    float through = pow( saturate( dot( hv, - hs ) * 0.5 + 0.5 ), 3.0 ) * hf2 + 0.25 * saturate( dot( hn, - hs ) );
    if ( vPart.x < 0.5 ) outgoingLight += hc * gSunColor * through * 0.05 * ( 1.0 + hSheen );
    if ( hInner > 0.0 ) {
      vec4 hg = row( ${SLOT.glow} ); vec3 lv = normalize( vLook ); float top = row( ${SLOT.size} ).x, y = vRest.y / top, lit = 0.2 + 0.8 * saturate( dot( reflectedLight.indirectDiffuse, vec3( 1.7 ) ) + 0.12 * dot( gSunColor, vec3( 0.33 ) ) ), jelly = hInner > 0.75 ? 1.0 : 0.0, spark = 0.0;
      // The heart: how close the line of sight passes to the middle of the body.
      vec3 to = vec3( 0.0, top * 0.42, 0.0 ) - vRest; float along = dot( to, - lv ), miss = sqrt( max( 0.0, dot( to, to ) - along * along ) ) / top, heart = smoothstep( 0.34, 0.0, miss );
      if ( jelly > 0.5 ) for ( int i = 0; i < 3; i ++ ) { // bubbles at three depths, sliding as you look from elsewhere
        float dep = float( i ), sc = 9.0 - dep * 1.7; vec3 q = vRest - lv * ( 0.04 + 0.07 * dep ); q.y -= gTime * ( 0.012 + 0.01 * dep ); q *= sc; vec3 id = floor( q ), f = fract( q ) - 0.5; float n = hash3( id * 1.31 + dep * 7.0 );
        if ( n > 0.62 ) { vec3 o = ( vec3( fract( n * 5.1 ), fract( n * 7.3 ), fract( n * 13.7 ) ) - 0.5 ) * 0.45; float rr = 0.09 + 0.15 * fract( n * 31.0 ), dd = length( f - o ) / rr; spark += ( 1.0 - smoothstep( 0.86, 1.0, dd ) ) * ( 0.12 + 0.75 * smoothstep( 0.55, 1.0, dd ) ) * ( 1.0 - hf ) * ( 1.0 - dep * 0.25 ); }
      }
      vec3 deepc = hc * hc * 0.62 + hc * 0.1, pale = mix( hc, vec3( 1.0 ), 0.3 + 0.12 * smoothstep( 0.2, 0.6, y ) ) * 1.18, arrive = ( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.3 * smoothstep( 0.1, 0.5, dot( hn, hs ) ) ) / max( hc, vec3( 0.05 ) ) + gSunColor * 0.09 * ( 0.5 + 0.5 * dot( hn, hs ) );
      // Deep in the middle, bright where the body is thin and where light gathers at the foot.
      float g = saturate( 0.06 + 1.15 * hf * hf + 0.75 * smoothstep( 0.52, 0.02, y ) + 0.35 * saturate( dot( hn, - hs ) ) ); vec3 body = mix( deepc, mix( hc, pale, smoothstep( 0.45, 1.0, g ) ), smoothstep( 0.0, 0.62, g ) );
      if ( jelly > 0.5 && vPart.x < 0.5 ) outgoingLight = body * mix( arrive * 0.85 + 0.12 * lit, vec3( 0.66 * lit ), 0.8 * smoothstep( 0.42, 0.12, y ) ) + ( reflectedLight.directSpecular + reflectedLight.indirectSpecular ) * 1.4 + pale * spark * lit;
      outgoingLight += lit * hg.rgb * heart * mix( 0.25, 0.16, jelly );
      if ( jelly < 0.5 ) outgoingLight = mix( outgoingLight, hc * ( 0.5 + 0.35 * lit ) + hg.rgb * ( 0.1 + 0.9 * hf2 ), 0.62 ) * mix( 0.82, 1.0, smoothstep( 0.0, 0.3, y ) );
    }
    float own = row( ${SLOT.inner} ).a; if ( own > 0.0 ) { float edge1 = 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ); outgoingLight += diffuseColor.rgb * own * ( 0.5 + 1.8 * edge1 * edge1 ) * ( 1.1 - 0.9 * max( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) * 1.1 ) * step( 0.6, min( diffuseColor.g, min( diffuseColor.r, diffuseColor.b ) ) ) ); } // light of its own, most at the rim
    vec4 hf4 = row( ${SLOT.tint} ); if ( hf4.a > 1.5 ) outgoingLight = mix( outgoingLight, hf4.rgb, hf4.a - 2.0 ); // a flash lies over the light, a tint under it
  }
`
/** Stone shows its facets. */
const CUT = /* glsl */`
#include <normal_fragment_begin>
  if ( vPart.x < 0.5 && row( ${SLOT.skin} ).x > 0.5 ) normal = normalize( mix( normal, normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), 0.85 ) );
`
const base = () => (Material.prototype as any).onBeforeCompile

/** The one material of all creatures. */
function skinMaterial(tex: { value: DataTexture }, rows?: { value: Int32Array }) {
  const m = new MeshStandardMaterial({ roughness: 0.7, alphaToCoverage: !!rows }), id = rows ? `int id = int( getIndirectIndex( gl_DrawID ) ); herdShell = float( id % ${SHELLS} + 1 ) / ${SHELLS}.0; herdSkin( uRows[ id / ${SHELLS} ], batchingMatrix );` : 'herdSkin( int( getIndirectIndex( gl_DrawID ) ), batchingMatrix );'; m.name = 'creature'; m.defines = { ...m.defines, GECO_NO_COVER: '', ...(rows ? { HERD_FUR: '' } : {}) }
  m.onBeforeCompile = function (s) {
    base().call(this, s); s.uniforms.tHerd = tex; if (rows) s.uniforms.uRows = rows
    s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\n' + VERT_PARS)
      .replace('#include <beginnormal_vertex>', id + '\nvec3 objectNormal = herdNor;')
      .replace('#include <begin_vertex>', 'vec3 transformed = herdPos;')
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <normal_fragment_begin>', CUT).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix( diffuseColor.rgb * 0.35 + 0.1, vec3( 1.0 ), hAo ) * mix( 0.75, 1.0, hAo ); reflectedLight.directDiffuse *= mix( 0.72, 1.0, hAo ); reflectedLight.indirectSpecular *= hAo * hAo * hSpec; reflectedLight.directSpecular *= hAo;')
      .replace('#include <opaque_fragment>', LIGHT + '\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => rows ? 'geco-creature-fur' : 'geco-creature'; return m
}
function depthMaterial(tex: { value: DataTexture }, bias: { value: Vector2 }) {
  const m = new MeshDepthMaterial(); m.defines = { HERD_DEPTH: '' }
  m.onBeforeCompile = function (s) {
    base().call(this, s); s.uniforms.tHerd = tex; s.uniforms.uBias = bias
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += 2.0 * uBias.x * herdLow * gl_Position.w;').replace('#include <clipping_planes_pars_vertex>', '#include <clipping_planes_pars_vertex>\n' + VERT_PARS).replace('#include <begin_vertex>', 'herdSkin( int( getIndirectIndex( gl_DrawID ) ), batchingMatrix );\nvec3 transformed = herdPos;')
  }
  m.customProgramCacheKey = () => 'geco-creature-depth'; return m
}

/** Geometry of one creature at three levels of detail. */
export interface Grown { ids: number[]; users: number; tris: number }
class Batch extends BatchedMesh {
  /** What each instance casts its shadow with. */ shade: number[] = []
  onBeforeShadow(r: WebGLRenderer, o: any, cam: any, sun: any, geo: BufferGeometry, mat: Material) {
    const info = (this as any)._instanceInfo as { geometryIndex: number }[], keep = info.map((x) => x.geometryIndex); info.forEach((x, i) => { if (this.shade[i] !== undefined) x.geometryIndex = this.shade[i] })
    super.onBeforeShadow(r, o, cam, sun, geo, mat as any, undefined as any); info.forEach((x, i) => { x.geometryIndex = keep[i] })
  }
}
/** Shells over creatures that are near: another batch over the same geometry. */
class Fur extends BatchedMesh {
  readonly rows: { value: Int32Array }; used = 0; readonly most = FURRY
  constructor(readonly skin: Batch, tex: { value: DataTexture }) {
    const rows = { value: new Int32Array(FURRY) }; super(FURRY * SHELLS, 1, 1, skinMaterial(tex, rows)); this.rows = rows; this.name = 'fur'; this.frustumCulled = this.perObjectFrustumCulled = this.sortObjects = false; this.receiveShadow = true; this.userData.noCollide = true; this.matrixAutoUpdate = false; this.visible = false
    const me = this as any; me._instanceInfo = Array.from({ length: FURRY * SHELLS }, () => ({ visible: false, active: true, geometryIndex: 0 })); this.share()
  }
  /** Takes over the herd's geometry, which moves when it grows. */
  share() { const me = this as any, h = this.skin as any; this.geometry = h.geometry; me._geometryInfo = h._geometryInfo; me._geometryCount = h._geometryCount; me._geometryInitialized = true }
  begin() { this.used = 0 }
  wrap(row: number, geometry: number, m: Matrix4) { if (this.used >= FURRY) return; const k = this.used++; this.rows.value[k] = row; for (let i = 0; i < SHELLS; i++) { const id = k * SHELLS + i, x = (this as any)._instanceInfo[id]; x.visible = true; x.geometryIndex = geometry; this.setMatrixAt(id, m) } }
  end() { for (let i = this.used * SHELLS; i < FURRY * SHELLS; i++) (this as any)._instanceInfo[i].visible = false; (this as any)._visibilityChanged = true; this.visible = this.used > 0 }
}
/** Players behind walls, seen from above or from the side: their shape, drawn only where something solid stands before them. */
class Behind extends BatchedMesh {
  readonly rows = { value: new Int32Array(8) }; used = 0
  constructor(readonly skin: Batch, tex: { value: DataTexture }) {
    const m = hiddenMaterial(), rows = { value: new Int32Array(8) }; m.opacity = 1; m.defines = { HERD_DEPTH: '' }; m.onBeforeCompile = function (s) { base().call(this, s); s.uniforms.tHerd = tex; s.uniforms.uRows = rows; s.uniforms.uBias = { value: new Vector2() }; s.vertexShader = s.vertexShader.replace('#include <clipping_planes_pars_vertex>', '#include <clipping_planes_pars_vertex>\nuniform int uRows[ 8 ];\n' + VERT_PARS).replace('#include <begin_vertex>', 'herdSkin( uRows[ int( getIndirectIndex( gl_DrawID ) ) ], batchingMatrix );\nvec3 transformed = herdPos;') }; m.customProgramCacheKey = () => 'geco-creature-behind'
    super(8, 1, 1, m); this.rows = rows; this.name = 'hidden'; this.frustumCulled = this.perObjectFrustumCulled = this.sortObjects = false; this.userData.noCollide = true; this.matrixAutoUpdate = false; this.visible = false; this.renderOrder = 1
    const me = this as any; me._instanceInfo = Array.from({ length: 8 }, () => ({ visible: false, active: true, geometryIndex: 0 })); for (let i = 0; i < 8; i++) this.setColorAt(i, new Color('#ffffff')); this.share()
  }
  share() { const me = this as any, h = this.skin as any; this.geometry = h.geometry; me._geometryInfo = h._geometryInfo; me._geometryCount = h._geometryCount; me._geometryInitialized = true }
  begin() { this.used = 0 }
  add1(row: number, geometry: number, m: Matrix4, color: Vector4) { if (this.used >= 8) return; const k = this.used++, x = (this as any)._instanceInfo[k]; this.rows.value[k] = row; x.visible = true; x.geometryIndex = geometry; this.setMatrixAt(k, m); this.setColorAt(k, color) }
  end() { for (let i = this.used; i < 8; i++) (this as any)._instanceInfo[i].visible = false; (this as any)._visibilityChanged = true; this.visible = this.used > 0; this.skin.renderOrder = this.used ? 2 : 0 }
}
export class Herd {
  readonly mesh: Batch; readonly fur: Fur; readonly behind: Behind; data = new Float32Array(0)
  private bias = { value: new Vector2() }; private tex = { value: null as unknown as DataTexture }; private rows = 0; private grown = new Map<string, Grown>(); private verts = 24000; private inds = 140000
  constructor(readonly g: Game) {
    this.resize(32); this.mesh = new Batch(32, this.verts, this.inds, skinMaterial(this.tex)); this.mesh.name = 'creatures'; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.noCollide = true
    this.mesh.customDepthMaterial = depthMaterial(this.tex, this.bias); this.mesh.matrixAutoUpdate = false; this.fur = new Fur(this.mesh, this.tex); this.behind = new Behind(this.mesh, this.tex)
  }
  private resize(rows: number) {
    const d = new Float32Array(rows * WIDTH * 4); d.set(this.data.subarray(0, Math.min(d.length, this.data.length))); this.data = d; this.rows = rows; this.tex.value?.dispose()
    const t = new DataTexture(d, WIDTH, rows, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; this.tex.value = t
  }
  /** Geometry for a form, made once. */
  form(key: string, make: () => BufferGeometry[]): Grown {
    let f = this.grown.get(key)
    if (!f) {
      const geos = make(), m = this.mesh, v = geos.reduce((s, g) => s + g.attributes.position.count, 0), n = geos.reduce((s, g) => s + g.index!.count, 0)
      if (m.unusedVertexCount < v || m.unusedIndexCount < n) { for (const [k, x] of [...this.grown]) if (!x.users) { for (const id of x.ids) m.deleteGeometry(id); this.grown.delete(k) } m.optimize() }
      if (m.unusedVertexCount < v || m.unusedIndexCount < n) { this.verts = Math.ceil((this.verts + v) * 1.6); this.inds = Math.ceil((this.inds + n) * 1.6); m.setGeometrySize(this.verts, this.inds) }
      this.grown.set(key, f = { ids: geos.map((g) => m.addGeometry(g)), users: 0, tris: geos[0].index!.count / 3 }); this.fur.share(); this.behind.share()
    }
    return f
  }
  /** Gives a creature its row. */
  join(f: Grown): number {
    const m = this.mesh; if (m.instanceCount >= m.maxInstanceCount) { m.setInstanceCount(m.maxInstanceCount * 2); this.resize(this.rows * 2) }
    f.users++; const id = m.addInstance(f.ids[0]); m.shade[id] = f.ids[Math.min(1, f.ids.length - 1)]; this.data.fill(0, id * WIDTH * 4, (id + 1) * WIDTH * 4); return id
  }
  leave(id: number, f: Grown) { f.users--; this.mesh.deleteInstance(id) }
  level(id: number, f: Grown, lod: number) { const n = f.ids.length - 1, k = f.ids[Math.min(n, lod)]; if (this.mesh.getGeometryIdAt(id) !== k) this.mesh.setGeometryIdAt(id, k); this.mesh.shade[id] = f.ids[Math.min(n, Math.max(1, lod))] }
  place(id: number, m: Matrix4, seen: boolean) { this.mesh.setVisibleAt(id, seen); if (seen) this.mesh.setMatrixAt(id, m) }
  color(row: number, slot: number, c: Color, w?: number) { const o = (row * WIDTH + slot) * 4, d = this.data; d[o] = c.r; d[o + 1] = c.g; d[o + 2] = c.b; if (w !== undefined) d[o + 3] = w }
  put(row: number, slot: number, a: number, b: number, c: number, e: number) { const o = (row * WIDTH + slot) * 4, d = this.data; d[o] = a; d[o + 1] = b; d[o + 2] = c; d[o + 3] = e }
  upload() { this.tex.value.needsUpdate = true; const s = this.g.render.sun.shadow; this.bias.value.set(s.bias, s.normalBias) }
  /** The numbers behind a grown form, for copies of it. */
  shape(f: Grown, level: number) {
    const m = this.mesh as any, info = m._geometryInfo[f.ids[Math.min(level, f.ids.length - 1)]], a = this.mesh.geometry.attributes, s = info.vertexStart, n = info.vertexCount, part = (k: string, size: number) => (a[k].array as any).subarray(s * size, (s + n) * size), idx = (this.mesh.geometry.index!.array as any).slice(info.indexStart, info.indexStart + info.indexCount)
    for (let i = 0; i < idx.length; i++) idx[i] -= s; return { pos: part('position', 3) as Float32Array, bone: part('aBone', 4) as Uint8Array, wei: part('aWeight', 4) as Uint8Array, part: part('aPart', 4) as Uint8Array, paint: part('aPaint', 4) as Int8Array, idx: idx as Uint32Array }
  }
}
