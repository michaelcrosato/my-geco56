// How surfaces inside a level are lit. Every built-in material gets this, so walls, props and characters agree:
//  - each place knows the few lamps that reach it, whatever their number, and walls, pillars, furniture and people cast soft shadows from them;
//  - light that has bounced around the rooms comes from a small 3D picture made once when the level is built;
//  - corners, feet and the space under tables are darker.
// Three only compiles it while a level is in the scene (it counts as a light probe grid), so other games pay nothing.
import { Color, DataTexture, FloatType, RGBAFormat, ShaderChunk, Vector4, type Texture } from 'three'
import { GLOBALS } from '../../render/chunks'
import { HOODS } from './hoods'

const one = () => { const t = new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType); t.needsUpdate = true; return t }
/** What the shaders read about the level in the scene. */
export const LV = {
  /** One texture for everything flat. For each storey a plan: distance to walls, distance to low things, their height, 1 indoors and a half under the sky. Below that the lamps of each cell, then the lamps. */ gLvMap: { value: one() as Texture },
  /** corner x, corner z, texels per metre, height of the lowest floor */ gLvBox: { value: new Vector4() },
  /** texels across, texels down (one storey), storeys, metres from storey to storey */ gLvGrid: { value: new Vector4(1, 1, 1, 4) },
  /** first row of the lists, cells across, cells down, metres per cell */ gLvData: { value: new Vector4() },
  /** strength of the lamps, strength of the soft light, lamps per place, height of the ceiling */ gLvSet: { value: new Vector4(1, 1, 0, 4) },
  /** steps of a shadow, people that cast shadows, brightness reflections were taken at, how dark it is outside or -1 where nothing is */ gLvMore: { value: new Vector4(8, 0, 1, 0) },
  /** Towards the sun, 1 while it shines through windows; and its light */ gLvSun: { value: new Vector4(0, 1, 0, 0) }, gLvSunC: { value: new Color() },
  /** Seen from above: how high things may stand and how bright they are, square by square, before and after a change (cut.ts). */ gLvCutMap: { value: one() as Texture },
  /** 1 when seen from above, how far the change is, height of the floor in view, metres at the top of the scale */ gLvCut: { value: new Vector4() }, /** Colour of what is cut through; metres above the floor where the next storey begins. */ gLvCutTop: { value: new Vector4(0, 0, 0, 1e6) },
  /** Faint light that is always there, so that a dark room still has walls, doors and people in it; it grows as the power goes. */ gLvNight: { value: new Color() },
  /** Colour that light leans to where no lamp reaches, and how far. */ gLvShade: { value: new Vector4(1, 1, 1, 0) },
  /** How worn the place is, how mouldy, how much power is on. */ gLvWear: { value: new Vector4(0, 0, 1, 0) },
  /** The people nearest to the camera: feet x, y, z and radius. */ gLvBody: { value: Array.from({ length: 8 }, () => new Vector4()) },
}
Object.assign(GLOBALS, LV)

const v4 = (l: number[]) => l.slice(0, 4).map((x) => x.toFixed(3)).join(', ')
const PARS = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler2D gLvMap; uniform vec4 gLvBox; uniform vec4 gLvGrid; uniform vec4 gLvData; uniform vec4 gLvSet; uniform vec4 gLvMore; uniform vec4 gLvSun; uniform vec3 gLvSunC; uniform vec4 gLvBody[ 8 ]; uniform sampler2D gLvCutMap; uniform vec4 gLvCut; uniform vec4 gLvCutTop; uniform vec4 gLvWear; uniform vec4 gLvShade; uniform vec3 gLvNight; float lvShown = 1.0; bool lvSolid = false; /* the night outside, which no power cut puts out */ bool lvSky = false;
float lvCeil = 4.0;
const vec4 lvFrom = vec4( ${v4(HOODS.from)} ), lvFull = vec4( ${v4(HOODS.full)} ), lvLeak = vec4( ${v4([...HOODS.leak, 0])} );
float lvStorey( float y ) { return clamp( floor( ( y - gLvBox.w + 0.05 ) / gLvGrid.w ), 0.0, gLvGrid.z - 1.0 ); }
vec4 lvAt( vec2 p, float f ) { vec2 t = clamp( ( p - gLvBox.xy ) * gLvBox.z, vec2( 0.5 ), gLvGrid.xy - 0.5 ); return textureLod( gLvMap, vec2( t.x, t.y + f * gLvGrid.y ) / vec2( textureSize( gLvMap, 0 ) ), 0.0 ); }
// Lamps in a ceiling shine down, and what is round them makes the pool of light smaller.
float lvHood( float y, int h ) { float k = lvLeak[ h ]; return k + ( 1.0 - k ) * smoothstep( lvFrom[ h ], lvFull[ h ], y ); }
float lvGrain() { return fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float lvHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }
float lvN2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( lvHash( i ), lvHash( i + vec2( 1, 0 ) ), f.x ), mix( lvHash( i + vec2( 0, 1 ) ), lvHash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
// How much of a lamp of some size a point sees: walks towards it in steps as long as the way is surely free. What a lamp stands in does not hide it. Walls may be a little thinner than the plan says.
float lvClear( vec3 p, vec3 d, float D, float f, float size ) {
  float run = length( d.xz ); if ( run * D < 0.25 ) { vec4 m = lvAt( p.xz, f ); return p.y < gLvBox.w + f * gLvGrid.w + 0.12 ? smoothstep( 0.0, 0.4, m.g ) : 1.0; }
  float grain = lvGrain(), wide = 0.88 + 0.24 * grain /* steps of one length would draw rings round whatever stands under a lamp */, base = gLvBox.w + f * gLvGrid.w, t = 0.07 + 0.08 * grain, r = 1.0, left = step( p.y - base, 0.12 ), end = D - 0.32, own = 0.3 + size * 1.7, out_ = 0.0; int n = int( gLvMore.x );
  { vec3 l = p + d * D; vec4 m = lvAt( l.xz, f ); if ( m.g > 0.05 || l.y - base > m.b + 0.15 ) { own = 0.06; end = D - 0.06; } } // a lamp beside a cupboard throws its shadow, one that stands on or in a thing does not
  for ( int i = 0; i < 16; i ++ ) {
    if ( i >= n || t > end ) break;
    vec3 q = p + d * t; vec4 m = lvAt( q.xz, f ); float w = ( 0.012 + size * t / D ) * max( run, 0.3 ), over = max( q.y - base - m.b, 0.0 ), low = m.g > 0.0 ? length( vec2( m.g, over ) ) : over > 0.0 ? over : m.g;
    if ( low > 0.05 ) left = 1.0; // a thing does not shade itself, only the floor it stands on
    if ( out_ > 0.5 ) r = min( r, m.r / w ); else if ( m.r > 0.1 || t > 0.45 ) out_ = 1.0; if ( left > 0.5 && t < D - own ) r = min( r, 0.5 + low / w * 0.5 );
    if ( r < 0.03 ) return 0.0;
    t += max( clamp( left > 0.5 ? min( m.r, max( low, 0.06 ) ) : min( m.r, 0.2 ), 0.07 + t * 0.05, 1.6 ) / max( run, 0.25 ), ( end - t ) / float( n - i ) ) * wide; // the last step always arrives: who gives up on the way takes shade for light
  }
  return r * r * ( 3.0 - 2.0 * r );
}
// How much sun a window lets through to a point: its opening, its bars, and what stands in between.
float lvWindow( vec3 p, vec4 a, vec4 b, float f ) {
  vec3 L = gLvSun.xyz; bool x = b.x > 0.0; float hw = abs( b.x ), n = x ? L.z : L.x, t = ( x ? a.y - p.z : a.x - p.x ) / n; if ( t <= 0.0 ) return 0.0;
  vec3 q = p + L * t; float u = x ? q.x - a.x : q.z - a.y, deep = 0.35 * b.w / abs( n ), du = abs( x ? L.x : L.z ) * deep, dy = L.y * deep, k = 0.012 + t * 0.011, high = a.w, e = min( abs( u ) / hw, 1.0 );
  if ( b.y > 1.5 ) high -= min( hw * 1.6, ( a.w - a.z ) * 0.5 ) * pow( e, 1.6 ); else if ( b.y > 0.5 ) high -= min( hw, ( a.w - a.z ) * 0.45 ) * ( 1.0 - sqrt( 1.0 - e * e ) );
  float s = smoothstep( - k, k, hw - du - abs( u ) ) * smoothstep( - k, k, q.y - dy - a.z ) * smoothstep( - k, k, high - dy - q.y ); if ( s <= 0.0 ) return 0.0;
  float w = 2.0 * hw / max( b.z, 1.0 ), v = ( q.y - a.z ) / ( a.w - a.z ), bar = min( abs( fract( ( u + hw ) / w + 0.5 ) - 0.5 ) * w, min( abs( v - 0.42 ), abs( v - 0.78 ) ) * ( a.w - a.z ) ); s *= mix( 0.12 + min( t * 0.05, 0.4 ), 1.0, smoothstep( 0.022 - k * 0.4, 0.03 + k, bar ) );
  return s * lvClear( p, L, max( t - b.w * 0.5 / abs( n ), 0.1 ), f, 0.02 );
}
// People are upright capsules about five times as tall as they are wide.
float lvBodies( vec3 p, vec3 d, float D, float size ) {
  float r = 1.0; int n = int( gLvMore.y );
  for ( int i = 0; i < 8; i ++ ) {
    if ( i >= n ) break; vec4 b = gLvBody[ i ]; vec3 a = b.xyz + vec3( 0.0, b.w * 0.7, 0.0 ), w = p - a; float len = b.w * 3.9; if ( dot( w.xz, w.xz ) < b.w * b.w * 1.7 && w.y > - b.w && w.y < len + b.w * 1.5 ) continue;
    float e = dot( d, w ), s = clamp( ( w.y - d.y * e ) / max( 1.0 - d.y * d.y, 1e-3 ), 0.0, len ), t = clamp( d.y * s - e, 0.0, D ); s = clamp( w.y + d.y * t, 0.0, len );
    float k = 0.05 + size * t / D * 1.4 + t * 0.02, q = length( w + d * t - vec3( 0.0, s, 0.0 ) ) - b.w * mix( 0.8, 0.62, s / len ); r = min( r, smoothstep( - k, k, q ) );
  }
  return r;
}
// Darkness of corners, of the floor around furniture and of feet.
float lvCreases( vec3 p, vec3 n, float f ) {
  float side = length( n.xz ), h = p.y - gLvBox.w - f * gLvGrid.w; vec4 m = lvAt( p.xz + n.xz * 0.36, f );
  float a = mix( 0.42, 1.0, smoothstep( -0.02, 1.0, m.r / mix( 0.7, 0.36, side ) ) ) * mix( 0.62, 1.0, smoothstep( 0.0, 0.5, h + saturate( n.y ) * 0.5 ) ) * mix( 0.68, 1.0, smoothstep( 0.0, 0.7, lvCeil - h + saturate( - n.y ) * 0.7 ) );
  // Next to things and on the wall behind them, fading towards their top.
  if ( h < m.b && ( m.g > 0.0 || ( h < 0.1 && n.y > 0.5 ) || ( side > 0.5 && m.r < 0.42 ) ) ) a *= mix( 1.0, mix( 0.45, 1.0, smoothstep( 0.0, 0.42, m.g ) ), saturate( ( m.b - h ) * 2.4 + step( 0.5, n.y ) * 0.4 ) );
  if ( n.y > 0.5 ) { int c = int( gLvMore.y ); for ( int i = 0; i < 8; i ++ ) { if ( i >= c ) break; vec4 b = gLvBody[ i ]; float up = b.y - p.y; if ( up > -0.4 && up < 1.2 ) a *= mix( mix( 0.4, 1.0, saturate( up * 0.8 ) ), 1.0, smoothstep( b.w * 0.15, b.w * 1.7, distance( p.xz, b.xz ) ) ); } }
  return a;
}
float lvLobe( vec4 c, vec3 n ) { float len = length( c.yzw ); if ( c.x < 1e-5 ) return 0.0; float k = min( len / c.x, 0.98 ), q = max( 0.5 + 0.5 * dot( c.yzw, n ) / max( len, 1e-6 ), 1e-4 ), e = 1.0 + 2.0 * k, a = ( 1.0 - k ) / ( 1.0 + k ); return c.x * ( a + ( 1.0 - a ) * ( e + 1.0 ) * pow( q, e ) ); }
vec3 lvSoft( vec3 p, vec3 off, vec3 n ) {
  vec3 res = probesResolution[ 0 ], size = probesMax[ 0 ] - probesMin[ 0 ], q = clamp( ( p - probesMin[ 0 ] ) / size + off * 0.5 / res, 0.5 / res, 1.0 - 0.5 / res ); float pad = res.y + 2.0, D = 3.0 * pad, z = q.y * res.y + 1.0;
  return vec3( lvLobe( textureLod( probesSH[ 0 ], vec3( q.x, q.z, z / D ), 0.0 ), n ), lvLobe( textureLod( probesSH[ 0 ], vec3( q.x, q.z, ( z + pad ) / D ), 0.0 ), n ), lvLobe( textureLod( probesSH[ 0 ], vec3( q.x, q.z, ( z + 2.0 * pad ) / D ), 0.0 ), n ) );
}
#endif
`
const BEGIN = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0
  vec3 lvP = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, lvN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ), lvG = transformNormalByInverseViewMatrix( nonPerturbedNormal, viewMatrix );
  float lvIn = 0.0, lvRoof = 0.0, lvF = lvStorey( lvP.y ), lvA = 1.0; vec3 lvQ = lvP + lvG * 0.05; float lvRoofA = lvAt( lvP.xz + lvG.xz * 0.3, lvF ).a; lvCeil = lvRoofA > 1.0 ? lvRoofA - 1.0 : gLvSet.w;
  if ( probesIntensity[ 0 ] < 0.0 && gLvCut.x > 0.5 ) {
    float h = lvP.y - gLvCut.z; if ( h > gLvCutTop.w ) discard; vec2 u = ( lvP.xz - gLvBox.xy ) * gLvBox.z / gLvGrid.xy;
    if ( all( greaterThan( u, vec2( 0.0 ) ) ) && all( lessThan( u, vec2( 1.0 ) ) ) ) { vec4 c = textureLod( gLvCutMap, u, 0.0 ); float top = mix( c.r, c.b, gLvCut.y ); if ( top < 0.99 ) { if ( h > top * gLvCut.w ) discard; float in_ = lvAt( lvP.xz, lvF ).r; if ( ! gl_FrontFacing && in_ > 0.35 && h > 1.2 ) discard; lvSolid = h > -0.3 && ( ! gl_FrontFacing || ( h < 0.06 && in_ < -0.03 ) ); }
      #ifdef LV_BARE
        else if ( ! gl_FrontFacing || ( h > lvCeil * 0.78 && lvAt( lvP.xz, lvF ).r > 0.3 ) ) discard; // the undersides of ceilings, beams and what hangs from them
      #endif
      lvShown = mix( c.g, c.a, gLvCut.y ); }
    if ( ( h > lvCeil - 0.03 && lvG.y > 0.5 ) || ( gLvMore.w < 0.0 && lvAt( lvP.xz + lvG.xz * 0.3, lvF ).a < 0.25 ) ) lvSolid = true;
  }
  if ( probesIntensity[ 0 ] < 0.0 && all( greaterThan( lvP + lvG * 0.1, probesMin[ 0 ] - 0.05 ) ) && all( lessThan( lvP + lvG * 0.1, probesMax[ 0 ] + 0.05 ) ) ) { float a = lvRoofA; if ( gLvMore.w >= 0.0 && lvP.y > gLvBox.w + lvF * gLvGrid.w + lvCeil + 0.04 ) a = min( a, 0.5 ); lvIn = step( 0.25, a ); lvRoof = step( 0.75, a ); if ( lvIn > 0.5 ) lvA = lvCreases( lvP, lvG, lvF ); }
  #if defined( USE_FOG ) && defined( RE_Direct )
  if ( vLvStill > 0.5 && lvIn > 0.5 && ! lvSky ) { vec3 e = totalEmissiveRadiance;
    if ( e.r > 0.2 && e.r > e.b * 9.0 && e.g < e.r * 0.12 ) totalEmissiveRadiance *= mix( 1.4, 0.05, smoothstep( 0.4, 0.6, gLvWear.z ) ); // red lamps are dark glass until the power fails
    else if ( gLvWear.z < 1.0 && ( e.g < e.r * 12.0 || e.g < e.b * 4.0 ) && /* signs over the way out have a battery */ lvAt( lvP.xz, lvF ).r > -0.02 ) totalEmissiveRadiance *= gLvWear.z; }
  // Relief finer than a pixel would glitter: it becomes roughness.
  float lvPx = length( fwidth( lvP ) ); vec3 lvBump = max( abs( dFdx( geometryNormal ) ), abs( dFdy( geometryNormal ) ) );
  if ( lvIn > 0.5 && vLvStill > 0.5 ) { float k = smoothstep( 0.0035, 0.022, lvPx ); geometryNormal = normalize( mix( geometryNormal, nonPerturbedNormal, k * 0.85 ) );
    #ifdef STANDARD
      material.roughness = min( 1.0, sqrt( material.roughness * material.roughness + min( dot( lvBump, lvBump ) * 0.6, 0.3 ) + k * 0.06 ) ); if ( gLvWear.x > 0.0 || gLvWear.y > 0.0 ) lvAge( material.diffuseColor, material.diffuseContribution, material.roughness, material.metalness, lvP, lvG, lvF, lvA );
    #endif
  }
  #endif
#endif
`
// What years do to a place, worked out from where things are: drips from the ceiling, damp and scuffs at the foot of walls, rings on
// ceilings, dirt along the edges of floors, rust on metal, dust on whatever faces up.
const AGE = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( STANDARD )
void lvAge( inout vec3 c, inout vec3 c2, inout float rough, float metal, vec3 p, vec3 n, float f, float a ) {
  float w = gLvWear.x, h = p.y - gLvBox.w - f * gLvGrid.w, top = lvCeil - h, far = lvAt( p.xz, f ).r; bool side = abs( n.y ) < 0.5, wall = side && far < 0.1;
  vec2 q = side ? vec2( dot( p.xz, vec2( n.z, - n.x ) ), p.y ) + floor( dot( p.xz, n.xz ) + 0.5 ) * 3.7 * vec2( 1, 0 ) : p.xz; float big = lvN2( q * 0.55 + 3.1 ), mid = lvN2( q * 2.1 + 9.7 ), fine = lvN2( q * 11.0 ), dirt = 0.0, wet = 0.0; vec3 tone = vec3( 0.46, 0.4, 0.32 );
  if ( wall ) {
    float run = 0.3 + 2.6 * pow2( lvN2( vec2( q.x * 1.9, 5.0 ) ) ) * gLvSet.w * 0.45, drip = smoothstep( 0.52, 0.86, lvN2( vec2( q.x * 8.0, p.y * 0.4 ) ) ) * ( 1.0 - smoothstep( run * 0.4, run, top + mid * 0.3 ) );
    drip *= smoothstep( 0.45, 0.62, lvN2( vec2( q.x * 0.42 + 17.0, 2.0 ) ) ); dirt = drip * 0.6 + ( 1.0 - smoothstep( 0.0, 0.12 + 0.5 * big, h + mid * 0.12 ) ) * 0.6 + smoothstep( 0.62, 0.95, big * 0.7 + mid * 0.3 ) * 0.18; // water comes down in a few places, not everywhere
    dirt += smoothstep( 0.66, 0.74, lvN2( vec2( q.x * 1.7, p.y * 31.0 ) ) ) * smoothstep( 0.6, 0.2, abs( h - 0.45 ) ) * 0.25;
  } else if ( n.y < -0.5 && top < 0.1 ) { float r = big * 0.7 + mid * 0.25 + fine * 0.05, in_ = smoothstep( 0.68, 0.76, r ); dirt = in_ * 0.22 + smoothstep( 0.05, 0.0, abs( r - 0.72 ) ) * 0.3 + ( 1.0 - smoothstep( 0.0, 0.45, far ) ) * 0.3; tone = vec3( 0.56, 0.47, 0.36 ); }
  else if ( n.y > 0.5 && h < 0.1 ) { dirt = ( 1.0 - smoothstep( 0.05, 0.7 + mid * 0.5, far ) ) * 0.8 + smoothstep( 0.5, 0.75, big * 0.65 + mid * 0.35 ) * 0.75 + smoothstep( 0.7, 0.9, fine ) * 0.2; rough = mix( rough, 0.8, saturate( dirt ) * w * 0.7 ); wet = smoothstep( 0.72, 0.76, lvN2( p.xz * 0.6 + 41.0 ) + ( mid - 0.5 ) * 0.1 ) * smoothstep( 0.55, 0.9, w ); }
  else { float r = lvN2( q * 4.6 + n.xz * 5.0 ) * 0.5 + lvN2( q * 14.0 ) * 0.32 + lvN2( q * 41.0 ) * 0.18; dirt = smoothstep( 0.35, 0.8, r ) * 0.6 + ( 1.0 - smoothstep( 0.0, 0.35, h ) ) * 0.4; if ( metal > 0.12 ) { float rust = 0.8 * smoothstep( 1.0 - w * 0.34, 1.12 - w * 0.28, r + 0.16 * ( 1.0 - smoothstep( 0.0, 0.5, h ) ) ); vec3 iron = mix( vec3( 0.2, 0.075, 0.028 ), vec3( 0.09, 0.04, 0.022 ), fine ); c = mix( c, iron, rust ); c2 = mix( c2, iron, rust ); rough = mix( rough, 0.92, rust ); } else if ( n.y > 0.7 ) { vec3 dust = vec3( 0.2, 0.185, 0.16 ); float k = w * 0.4 * ( 0.5 + 0.5 * mid ); c = mix( c, dust, k ); c2 = mix( c2, dust, k ); rough = mix( rough, 0.95, k ); } }
  vec3 k = mix( vec3( 1.0 ), tone, saturate( dirt * w * ( 0.65 + 0.7 * fine ) * 1.25 ) );
  if ( gLvWear.y > 0.0 ) { float m = smoothstep( 0.62, 0.8, mid * 0.45 + big * 0.35 + ( 1.0 - a ) * 0.55 + ( fine - 0.5 ) * 0.35 ) * gLvWear.y; k *= mix( vec3( 1.0 ), vec3( 0.14, 0.17, 0.1 ), m * 0.9 ); rough = mix( rough, 1.0, m ); }
  c *= k * ( 1.0 - wet * 0.45 ); c2 *= k * ( 1.0 - wet * 0.45 ); rough = mix( rough, 0.07, wet );
}
#endif
`
const EYE = /* glsl */`
#if defined( RE_IndirectDiffuse ) && defined( USE_FOG )
  if ( gEye.w > 0.0 ) { vec3 eyD = gEyeAt - vGWorld; float eyL = length( eyD ), eyK = ( 1.0 - smoothstep( gEye.w * 0.35, gEye.w, eyL ) ) / ( 1.0 + eyL * eyL * 0.16 ) * smoothstep( 0.1, 0.9, eyL ); // not what the hands hold up
    #ifdef STANDARD
      eyK *= 0.4 / ( 0.06 + 2.2 * dot( material.diffuseContribution, vec3( 0.3, 0.55, 0.15 ) ) ); // dark floors need more of it than pale walls
    #endif
    if ( eyK > 0.0 ) irradiance += gEye.rgb * eyK * ( 0.4 + 0.6 * saturate( dot( transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ), eyD / max( eyL, 0.01 ) ) ) ) * saturate( 1.0 - ( dot( irradiance, vec3( 0.33 ) ) + dot( reflectedLight.directDiffuse, vec3( 4.0 ) ) ) * 0.9 ); }
#endif
`
const POINT = /* glsl */`
    #if NUM_LIGHT_PROBE_GRIDS > 0
      if ( lvIn > 0.5 && directLight.visible && max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) > 0.004 ) { vec3 lvL = ( ( vec4( pointLight.position, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz - lvQ; float lvD = length( lvL ); directLight.color *= lvClear( lvQ, lvL / lvD, lvD, lvF, 0.1 ) * mix( 1.0, lvA, 0.6 ); }
    #endif
`
const LAMPS = /* glsl */`
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( RE_Direct )
  #define LV_AT( i, row ) texelFetch( gLvMap, ivec2( ( i ) % lvS.x, ( row ) + ( i ) / lvS.x ), 0 )
  if ( lvIn > 0.5 && gLvSet.z > 0.5 ) {
    ivec2 lvS = textureSize( gLvMap, 0 ); vec2 lvU = ( lvP.xz + lvG.xz * 0.05 - gLvBox.xy ) / gLvData.w, lvC = clamp( floor( lvU ), vec2( 0.0 ), gLvData.yz - 1.0 ); lvU = clamp( lvU - lvC, 0.0, 1.0 ); int lvI = 3 * int( lvC.x + ( lvC.y + lvF * gLvData.z ) * gLvData.y ), lvR = int( gLvData.x );
    vec4 lvIds = LV_AT( lvI, lvR ), lvEdge = LV_AT( lvI + 1, lvR ); int lvL0 = lvR + ( 3 * int( gLvData.y * gLvData.z * gLvGrid.z ) + lvS.x - 1 ) / lvS.x;
    for ( int i = 0; i < 4; i ++ ) {
      if ( float( i ) >= gLvSet.z || lvIds[ i ] < 0.5 ) break; int e = int( lvEdge[ i ] + 0.5 ); if ( e == 0 ) continue; float own = mix( mix( float( e & 1 ), float( ( e >> 1 ) & 1 ), lvU.x ), mix( float( ( e >> 2 ) & 1 ), float( ( e >> 3 ) & 1 ), lvU.x ), lvU.y );
      int k = int( lvIds[ i ] + 0.5 ) * 2 - 2; vec4 a = LV_AT( k, lvL0 ), b = LV_AT( k + 1, lvL0 );
      vec3 L = a.xyz - lvQ; float D = length( L ), hood = a.w < 0.0 ? floor( - a.w / 32.0 ) : 0.0, range = abs( a.w ) - hood * 32.0, size = fract( b.w ) * 2.0; L /= D; float win = 1.0 - pow2( pow2( min( D / range, 1.0 ) ) ); if ( win <= 0.0 ) continue;
      float power = own * win * win / ( D * D + 1.0 ) * gLvSet.x * ( a.w < 0.0 ? lvHood( L.y, int( hood ) ) : 1.0 );
      float flick = floor( b.w ) * 0.1; if ( flick > 0.0 ) power *= 1.0 - flick * ( 0.5 + 0.28 * sin( gTime * 9.1 + float( k ) * 2.4 ) + 0.22 * sin( gTime * 23.7 + float( k ) * 5.1 ) );
      directLight.color = b.rgb * power; if ( max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) < 0.006 ) continue;
      directLight.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz ); directLight.visible = true; if ( dot( geometryNormal, directLight.direction ) <= 0.0 ) continue;
      directLight.color *= ( gLvMore.x > 0.5 ? lvClear( lvQ, L, D, lvF, size ) : 1.0 ) * mix( 1.0, lvA, 0.55 ); if ( gLvMore.y > 0.5 ) directLight.color *= lvBodies( lvQ, L, D, size );
      #ifdef USE_FOG
        if ( vLvStill < 0.5 ) { float n = 0.7 * smoothstep( 1.3, 0.8, distance( lvP, cameraPosition ) ), g = dot( directLight.color, vec3( 0.3, 0.55, 0.15 ) ); directLight.color = mix( directLight.color, vec3( 1.08, 0.98, 0.94 ) * g, n ); } // one's own hands fill the view: in red light they would be all one sees
      #endif
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
    if ( gLvSun.w > 0.5 && dot( lvG, gLvSun.xyz ) > 0.0 ) {
      vec4 q = LV_AT( lvI + 2, lvR ); float sunny = 0.0; for ( int i = 0; i < 4; i ++ ) { if ( q[ i ] < 0.5 ) break; int k = int( q[ i ] + 0.5 ) * 2 - 2; sunny = max( sunny, lvWindow( lvQ, LV_AT( k, lvL0 ), LV_AT( k + 1, lvL0 ), lvF ) ); }
      if ( sunny > 0.003 ) { if ( gLvMore.y > 0.5 ) sunny *= lvBodies( lvQ, gLvSun.xyz, 12.0, 0.1 ); directLight.color = gLvSunC * sunny; directLight.direction = normalize( ( viewMatrix * vec4( gLvSun.xyz, 0.0 ) ).xyz ); directLight.visible = true; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    }
  }
  #undef LV_AT
#endif
`
const SOFT = /* glsl */`
  if ( probesIntensity[ 0 ] < 0.0 ) { if ( lvIn > 0.5 ) { float lvDark = 1.0;
    #ifdef STANDARD
      lvDark = 0.3 + 0.42 / ( 0.035 + 2.4 * dot( material.diffuseContribution, gLvNight * vec3( 0.3, 0.55, 0.15 ) ) / max( dot( gLvNight, vec3( 0.3, 0.55, 0.15 ) ), 1e-4 ) ); // dark wood and brick need more of the night light than pale walls
    #endif
    vec3 lvS = lvSoft( lvP, lvG, lvN ) * gLvSet.y * lvA * ( lvRoof > 0.5 ? 1.0 : max( gLvMore.w, 0.0 ) );
    float lvB = dot( lvS, vec3( 0.3, 0.55, 0.15 ) ); irradiance += mix( lvS, gLvShade.rgb * lvB, gLvShade.a * ( 1.0 - 0.9 * lvB / ( lvB + gLvMore.z * 0.45 ) ) ); /* what is thrown back close to a lamp keeps its colour */ irradiance += gLvNight * lvDark * lvRoof * ( 0.4 + 0.6 * lvA ) * ( 0.62 + 0.18 * lvN.y + 0.38 * dot( lvN, vec3( 0.55, 0.0, 0.83 ) ) );
    #ifdef USE_FOG
      if ( vLvStill < 0.5 ) irradiance += gLvNight * lvRoof * 3.2 * pow2( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ) ); // whoever moves has an edge of light in the dark
    #endif
    } } else {`
let done = false
/** Teaches three's lights to look at the level. Called once, before anything is drawn. */
export function patchLights() {
  if (done) return; done = true; const C = ShaderChunk as Record<string, string>, swap = (chunk: string, a: string, b: string) => { if (!C[chunk].includes(a)) throw new Error(`three.js has changed: "${a.slice(0, 60)}" is no longer in ${chunk}.`); C[chunk] = C[chunk].replace(a, () => b) }
  // Declared after three's own probe grid, whose texture and box carry the soft light.
  C.lightprobes_pars_fragment += '\n#define LV_LIT\n' + PARS + AGE
  // What stands still in a level shows its age; what moves does not.
  const still = '\n#ifdef USE_FOG\nvarying float vLvStill;\n#endif\n'; C.fog_pars_vertex += still; C.lights_pars_begin = '\n#if defined( USE_FOG ) && ! defined( LV_EYE )\n#define LV_EYE\nuniform vec4 gEye; uniform vec3 gEyeAt; varying float vLvStill;\n#endif\n' + C.lights_pars_begin; C.fog_vertex += '\n#ifdef USE_FOG\n#ifdef USE_BATCHING\nvLvStill = 1.0;\n#else\nvLvStill = 0.0;\n#endif\n#endif\n'
  // Materials that take no light know nothing of the level.
  C.opaque_fragment = '#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( LV_LIT )\n  outgoingLight = mix( vec3( dot( outgoingLight, vec3( 0.3, 0.59, 0.11 ) ) ), outgoingLight, 0.45 + 0.55 * lvShown ) * lvShown; if ( lvSolid ) outgoingLight = gLvCutTop.rgb;\n#endif\n' + C.opaque_fragment
  swap('lights_fragment_begin', 'IncidentLight directLight;', 'IncidentLight directLight;\n' + BEGIN)
  swap('lights_fragment_begin', 'getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );' + POINT)
  swap('lights_fragment_begin', '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', LAMPS + '\n#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )')
  const at = C.lights_fragment_begin.indexOf('#if NUM_LIGHT_PROBE_GRIDS > 0', C.lights_fragment_begin.indexOf('#if defined( RE_IndirectDiffuse )')), to = C.lights_fragment_begin.indexOf('#endif', at), own = C.lights_fragment_begin.slice(at + '#if NUM_LIGHT_PROBE_GRIDS > 0'.length, to)
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, at) + '#if NUM_LIGHT_PROBE_GRIDS > 0\n' + SOFT + own + '}\n' + C.lights_fragment_begin.slice(to)
  // Indoors the sky does not reach, and reflections are as bright as the place they are seen in.
  swap('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', `#if NUM_LIGHT_PROBE_GRIDS > 0
				if ( lvRoof < 0.5 ) irradiance += getIBLIrradiance( geometryNormal ) * lvA;
			#else
				irradiance += getIBLIrradiance( geometryNormal );
			#endif`)
  swap('lights_fragment_maps', 'radiance += iblRadiance;', `#if NUM_LIGHT_PROBE_GRIDS > 0
			if ( lvRoof > 0.5 ) { float lvB = dot( irradiance, vec3( 0.3, 0.55, 0.15 ) ); iblRadiance *= mix( vec3( 1.0 ), irradiance / max( lvB, 1e-4 ), 0.5 ) * clamp( lvB / max( gLvMore.z, 1e-3 ), 0.04, 2.5 ); }
		#endif
		radiance += iblRadiance;`)
  C.lights_fragment_maps += EYE
}
