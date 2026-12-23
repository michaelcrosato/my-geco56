// Changes to three.js's own shaders, made once before any material exists, so every material in a game,
// including ones the game makes itself, gets the same air, wind, tints and cloud shadows.
import { patchBeam } from './beam'
import { Color, DoubleSide, Material, Matrix4, Object3D, ShaderChunk, Texture, Vector2, Vector3, Vector4 } from 'three'
import { solidTexture } from '../core/assets'

const v3 = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) }), v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new Vector4(x, y, z, w) })
/** Values every material can read. Change .value; it reaches every shader on the next frame. */
export const GLOBALS = {
  gTime: { value: 0 },
  /** Faint light that goes with the eye: its colour and how far it reaches; and where it is. */ gEye: { value: new Vector4() }, gEyeAt: { value: new Vector3() },
  /** Direction towards the sun or moon. */ gSunDir: v3(0.4, 0.8, 0.4),
  /** Colour times strength of the sun, for things that glow through. */ gSunColor: v3(1, 0.95, 0.85),
  /** Haze: density, how fast it thins out with height, height of the ground, distance where it starts */ gFog: v4(0, 0.008, 0, 0),
  /** Colour of the haze, all around and towards the sun. gAirMap holds it for every direction. */ gFogColor: v3(0.6, 0.7, 0.8), gFogSun: v3(1, 0.85, 0.65),
  /** Thin air is bluer and darker than thick air: what the first metres of haze are multiplied by. */ gFogNear: v3(0.5, 0.74, 1),
  /** Most the air may cover, distance where it closes, density of the low mist, how fast that thins out with height */ gFogMix: v4(1, 1150, 0, 0.25),
  /** The colour of the sky near the horizon and above, read by direction with gecoAirColor(). */ gAirMap: { value: solidTexture(140, 165, 190) as Texture },
  /** direction x, z, strength, gust speed */ gWind: v4(0.8, 0.6, 1, 1),
  /** Up to four moving things that bend grass: x, y, z, radius. */ gPush: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
  /** snow cover, wetness, cloud shadow strength, cloud scale */ gCover: v4(0, 0, 0, 0.004),
  /** r: light that clouds let through, g and b: patchy noise at two scales. Repeats. */ gCloudMap: { value: solidTexture(255, 128, 128) as Texture }, gCloudShift: { value: new Vector2() },
  /** How high things reach around the camera, seen from above: what is under a roof stays dry and gets less light from the sky. gecoOpen() and gecoSky() read it. */ gRoof: { value: solidTexture(0, 0, 0) as Texture }, gRoofBox: v4(),
  /** Is that picture there (0 or 1), and how much a roof darkens. */ gShade: { value: new Vector2(0, 0.7) },
  /** How hard it rains right now, for ripples. */ gRain: { value: 0 },
  /** toon bands (0 = smooth), rim strength, rim power, how much stronger the rim of people is */ gStyle: v4(0, 0, 3, 1),
  gRim: v3(1, 1, 1),
  /** Sun shadows: samples per pixel, how fast they soften with distance from what casts them, widest edge in metres, size of the scene (1 for people, 0.2 for a table) */ gSoft: v4(12, 0.045, 0.7, 1),
  gCamInv: { value: new Matrix4() },
  /** People and creatures between the eye and the hero of this view open there: the middle of the hero, and how wide a gap (0: none). */ gGap: v4(),
  /** Fighters who must stay in sight: middle and size (0: nobody). Effects between them and the eye thin out. */ gClear: { value: Array.from({ length: 8 }, () => new Vector4()) },
  /** How bright a thing must be to look white: 1 by day, less at night. */ gWhite: { value: 1 },
}
export type Globals = typeof GLOBALS

/** What AIR_GLSL reads. Every material gets the values by itself; a shader only has to name them. */
export const AIR_PARS = /* glsl */`uniform vec4 gFog; uniform vec4 gFogMix; uniform vec3 gFogColor; uniform vec3 gFogSun; uniform vec3 gFogNear; uniform sampler2D gAirMap;`
const PARS = /* glsl */`
uniform float gTime; uniform vec3 gSunDir; uniform vec3 gSunColor; ${AIR_PARS}
uniform vec4 gCover; uniform sampler2D gCloudMap; uniform vec2 gCloudShift; uniform vec4 gStyle; uniform vec3 gRim; uniform float gRain;
uniform highp sampler2D gRoof; uniform vec4 gRoofBox; uniform vec2 gShade;
// Heights around a place: mean and mean square of a few metres, and the exact height at it.
vec4 gecoRoof( vec2 p ) { return textureLod( gRoof, vec2( p.x - gRoofBox.x, gRoofBox.y - p.y ) * gRoofBox.z + 0.5, 0.0 ); }
float gecoRim( vec2 p ) { vec2 q = abs( p - gRoofBox.xy ) * gRoofBox.z; return smoothstep( 0.5, 0.44, max( q.x, q.y ) ) * gShade.x; }
// 1 under the open sky, 0 under a roof
float gecoOpen( vec3 p ) { float k = gecoRim( p.xz ); if ( k <= 0.0 ) return 1.0; float top = gecoRoof( p.xz ).b; return top < -39.0 ? 1.0 : mix( 1.0, smoothstep( -0.75, -0.25, p.y - gRoofBox.w - top ), k ); }
// How much of the sky a surface sees: less under trees, beside walls and inside houses
float gecoSky( vec3 p, vec3 n ) { float k = gecoRim( p.xz ) * gShade.y; if ( k <= 0.0 ) return 1.0; p += n * 1.3; vec2 r = gecoRoof( p.xz ).rg; float d = r.x - ( p.y - gRoofBox.w + 0.35 ); if ( d <= 0.0 ) return 1.0; float v = max( r.y - r.x * r.x, 0.0 ) + 0.4; return 1.0 - k * smoothstep( 0.12, 0.92, 1.0 - v / ( v + d * d ) ); }
`
/** Where a direction lies in gAirMap: straight up in the middle, the horizon at the rim. */
export const AIR_MAP_GLSL = /* glsl */`vec2 gecoAirUv( vec3 d ) { return 0.5 + 0.48 * d.xz / ( length( d.xz ) + sqrt( max( d.y, 0.0 ) ) + 1e-4 ); }`
/** Air between the camera and a point: how much it covers, and the colour of the sky behind it, so far things melt into the sky. */
export const AIR_GLSL = /* glsl */`
${AIR_MAP_GLSL}
vec3 gecoAirColor( vec3 dir ) { return mix( texture2D( gAirMap, gecoAirUv( dir ) ).rgb, gFogColor, clamp( -dir.y * 1.3, 0.0, 1.0 ) ); }
float gecoLayer( float y, float dy, float L, float k ) { float f = dy * L * k, a = exp( clamp( -y * k, -60.0, 1.5 ) ), b = exp( clamp( -y * k - f, -60.0, 1.5 ) ); return abs( f ) > 1e-3 ? L * ( a - b ) / f : L * a; }
float gecoAirAmount( vec3 wpos, vec3 cam ) {
  vec3 d = wpos - cam; float len = max( length( d ), 1e-4 ), start = min( gFog.w, len ), L = len - start, dy = d.y / len, y = cam.y + dy * start - gFog.z;
  float path = gecoLayer( y, dy, L, gFog.y ) * gFog.x; if ( gFogMix.z > 0.0 ) path += gecoLayer( y, dy, L, gFogMix.w ) * gFogMix.z;
  return min( max( 1.0 - exp( -path ), smoothstep( 0.7, 1.0, len / gFogMix.y ) * step( 1e-7, gFog.x ) ), gFogMix.x );
}
vec4 gecoAir( vec3 wpos, vec3 cam ) { float a = gecoAirAmount( wpos, cam ); vec3 c = gecoAirColor( normalize( wpos - cam ) ); return vec4( c * mix( gFogNear, vec3( 1.0 ), a ), a ); }
`
const SUN_SHADOW = /* glsl */`
#if NUM_SUN_LIGHT_SHADOWS > 0
  uniform vec4 gSoft;
  float getSunShadow( sampler2DShadow shadowMap, SunLightShadow sunLightShadow, int shadowIndex ) {
    vec3 G = cross( dFdx( vSunShadowWorldPosition.xyz ), dFdy( vSunShadowWorldPosition.xyz ) ); float depth = vSunShadowWorldPosition.w, lit = 1.0, blur = 0.0; int k = shadowIndex * SUN_LIGHT_CASCADES;
    vec2 px = floor( gl_FragCoord.xy ), quad = mod( px, 2.0 ); float noise = fract( interleavedGradientNoise( floor( px * 0.5 ) ) + quad.x * 0.5 + quad.y * 0.25 ); // four neighbours turn their samples a quarter each and share the mean: four times the samples for nothing
    vec4 c0 = sunShadowCascade[ k ], c1 = sunShadowCascade[ k + 1 ]; if ( depth < c1.y ) {
    if ( smoothstep( c0.z, c0.y, depth ) > noise ) k ++;
    mat4 M = sunShadowMatrix[ k ]; vec3 X = vec3( M[ 0 ][ 0 ], M[ 1 ][ 0 ], M[ 2 ][ 0 ] ), Y = vec3( M[ 0 ][ 1 ], M[ 1 ][ 1 ], M[ 2 ][ 1 ] ), Z = vec3( M[ 0 ][ 2 ], M[ 1 ][ 2 ], M[ 2 ][ 2 ] );
    vec3 per = vec3( length( X ), length( Y ), length( Z ) ); X /= per.x; Y /= per.y; Z /= per.z; // shadow map units per metre, and the light's own axes
    float texel = 1.0 / ( per.y * float( textureSize( shadowMap, 0 ).y ) ), len = length( vSunShadowWorldNormal ); vec3 N = len > 0.0 ? vSunShadowWorldNormal / len : -Z;
    #ifdef DOUBLE_SIDED
      if ( dot( N, Z ) > 0.0 ) N = -N;
    #endif
    float nl = saturate( -dot( N, Z ) ), sn = sqrt( 1.0 - nl * nl ); G = dot( G, N ) < 0.0 ? -G : G; G /= max( length( G ), 1e-9 ); // the true slope of the surface, for a filter that lies flat on it
    vec2 slope = clamp( vec2( dot( G, X ), dot( G, Y ) ) / max( -dot( G, Z ), 0.08 ), -8.0, 8.0 );
    vec3 p = ( M * vec4( vSunShadowWorldPosition.xyz + N * texel * ( 0.4 + 1.6 * sn ), 1.0 ) ).xyz; if ( p.z <= 1.0 ) { p.z -= texel * 0.35 * per.z;
    float phi = noise * PI2, wide = texel * 1.1; int n = int( gSoft.x );
    if ( n > 6 ) { // lift the point towards the sun until it leaves the shadow: that is how far away the thing is that casts it
      float gap = 0.0, last = 0.0, lift = 0.35 * gSoft.w; for ( int i = 0; i < 6; i ++ ) { vec2 o = vogelDiskSample( i, 6, phi ) * min( gSoft.z, 0.12 * gSoft.w + lift * gSoft.y * 2.0 ); gap += ( lift - last ) * ( 1.0 - textureLod( shadowMap, vec3( p.xy + o * per.xy, p.z + ( clamp( dot( o, slope ), -1.0, 1.0 ) - last - 0.05 * gSoft.w ) * per.z ), 0.0 ) ); last = lift; lift *= 2.1; }
      wide = clamp( gap * gSoft.y, wide, gSoft.z ) ;
    }
    blur = wide;
    // A few samples decide whether this is an edge at all; only edges get the rest.
    #define GTAP( i ) { vec2 o = vogelDiskSample( i, n, phi ) * wide; s += textureLod( shadowMap, vec3( p.xy + o * per.xy, p.z + dot( o, slope ) * per.z ), 0.0 ); }
    float s = 0.0, c = 0.0; int m = max( 1, n / 6 ); for ( int i = 0; i < n; i += m ) { GTAP( i ) c += 1.0; }
    if ( m > 1 && s > 0.01 && s < c - 0.01 ) { for ( int i = 0; i < n; i ++ ) if ( i % m != 0 ) GTAP( i ) c = float( n ); }
    lit = mix( 1.0, s / c, sunLightShadow.shadowIntensity * ( 1.0 - smoothstep( c1.z, c1.y, depth ) ) ); } }
    vec2 mean = ( quad - 0.5 ) * smoothstep( 1.5, 5.0, blur / max( 1e-6, length( fwidth( vSunShadowWorldPosition.xyz ) ) ) ); lit -= dFdx( lit ) * mean.x; return lit - dFdy( lit ) * mean.y; // edges a pixel wide stay sharp
  }
#endif
`
let done = false
/** @internal */
export function patchShaders() {
  if (done) return; done = true; patchBeam()
  const C = ShaderChunk as Record<string, string>
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vGWorld;
#endif
uniform float gTime; uniform vec4 gWind; uniform vec4 gPush[4];
#ifdef GECO_WIND
attribute float gSway;
#endif
#ifdef GECO_FADE
attribute vec2 aFade; varying float vFade;
#endif
#ifdef GECO_WEAR
varying vec3 vGWear; uniform mat4 gWearM;
#endif
`
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  {
    vec4 gw = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
      gw = batchingMatrix * gw;
    #endif
    #ifdef USE_INSTANCING
      gw = instanceMatrix * gw;
    #endif
    vGWorld = ( modelMatrix * gw ).xyz;
    #ifdef GECO_WEAR
      vGWear = ( gWearM * vec4( vGWorld, 1.0 ) ).xyz;
    #endif
    #ifdef GECO_FADE // the crown goes, the trunk stays: see veil.ts
      vFade = mix( 1.0, aFade.x, smoothstep( - 0.8, 0.5, vGWorld.y - aFade.y ) );
      #ifdef GECO_LEAF
        vFade = aFade.x;
      #endif
      if ( vFade < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
    #endif
  }
#endif
`
  C.fog_pars_fragment = /* glsl */`
${PARS}
uniform vec4 gTint, gFlash, gGap; uniform float gFill, gWhite;
#ifdef GECO_FADE
  varying float vFade;
#endif
#ifdef GECO_WEAR
  varying vec3 vGWear; uniform vec4 gWear; uniform sampler2D gWearN; vec2 gecoStain( vec2 q ) { return ( texture2D( gWearN, q ).rg - 0.5 ) * 1.8 + 0.5; }
#endif
// Another colour with the light and dark of the surface kept.
vec3 gecoTinted( vec3 c, vec3 t ) { return min( t * clamp( sqrt( dot( max( c, vec3( 0.0 ) ), vec3( 0.25, 0.65, 0.1 ) ) / 0.18 ), 0.3, 1.75 ), vec3( 1.0 ) ); }
#ifdef USE_FOG
  varying vec3 vGWorld; uniform vec3 fogColor; uniform float fogDensity;
  ${AIR_GLSL}
#endif
`
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  #ifndef GECO_NO_AIR
  { vec4 air = gecoAir( vGWorld, cameraPosition ); gl_FragColor.rgb = mix( gl_FragColor.rgb, air.rgb, air.a ); }
  #endif
#endif
`
  C.alphahash_fragment = C.alphahash_fragment + /* glsl */`
#if defined( GECO_SKINNED ) && defined( USE_FOG )
  if ( gGap.w > 0.0 ) { vec3 ga = gGap.xyz - cameraPosition, gb = vGWorld - cameraPosition; float gl = length( ga ), gt = dot( gb, ga ) / gl, gd = length( gb - ga * gt / gl ), gw = gGap.w * ( 0.4 + 0.6 * gt / gl );
    if ( gt < gl - 0.7 && smoothstep( 0.72, 1.12, gd / gw ) <= fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard; }
#endif
#ifdef GECO_FADE
  if ( vFade < 0.996 ) { float gq = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    #ifdef ALPHA_TO_COVERAGE
      diffuseColor.a *= clamp( vFade + ( gq - 0.5 ) * 0.26, 0.0, 1.0 ); if ( diffuseColor.a < 0.02 ) discard;
    #else
      if ( smoothstep( 0.22, 0.78, vFade ) <= gq ) discard; // no half tones here, so as few dots as possible
    #endif
  }
#endif
`
  // Rim light and flashes, before tone mapping and air. A tint belongs to the surface, so it comes before the light; only things without light get it here.
  C.opaque_fragment = /* glsl */`
#if defined( STANDARD ) || defined( LAMBERT ) || defined( TOON ) || defined( PHONG )
  float gEdge = gStyle.y; vec3 gLight = gRim;
  #ifdef GECO_SKINNED
    gEdge = max( gEdge, 0.25 ) * gStyle.w * ( 1.0 + 3.6 * ( 1.0 - gWhite ) ); gLight = max( gLight, vec3( 0.07, 0.08, 0.1 ) ); // people and creatures keep a bright edge in the dark
  #endif
  if ( gEdge > 0.0 ) { float gr = pow( 1.0 - saturate( dot( normalize( vViewPosition ), normal ) ), gStyle.z ) * ( 1.0 - 0.9 * smoothstep( 0.7, 0.98, dot( normal, viewMatrix[ 1 ].xyz ) ) ); outgoingLight += gLight * gr * gEdge * ( 0.35 + 0.65 * saturate( normal.y * 0.5 + 0.5 ) ) * ( diffuseColor.rgb * 0.7 + 0.3 ); }
#endif
  outgoingLight += diffuseColor.rgb * gFill;
  #if ! defined( STANDARD ) && ! defined( LAMBERT ) && ! defined( TOON ) && ! defined( PHONG )
    outgoingLight = mix( outgoingLight, gecoTinted( outgoingLight, gTint.rgb ), gTint.a );
  #endif
  outgoingLight = mix( outgoingLight, gFlash.rgb * max( gWhite, 2.4 * dot( outgoingLight, vec3( 0.25, 0.65, 0.1 ) ) ), gFlash.a );
` + C.opaque_fragment + /* glsl */`
#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( TOON ) || defined( PHONG ) )
  { vec3 gi = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular; gl_FragColor.a = 1.0 - 0.7 * saturate( 1.0 - ( gi.r + gi.g + gi.b ) / max( outgoingLight.r + outgoingLight.g + outgoingLight.b, 1e-4 ) ); } // how much contact darkening may take away
#endif
`
  // Cloud shadows and toon bands act on the sun only.
  const sun = /* glsl */`getSunLightInfo( sunLight, directLight );`
  const add = /* glsl */`
    #ifdef USE_FOG
      if ( gCover.z > 0.0 ) directLight.color *= mix( 1.0, texture2D( gCloudMap, vGWorld.xz * gCover.w + gCloudShift ).r, gCover.z );
    #endif
`
  C.lights_fragment_begin = C.lights_fragment_begin.replace(sun, sun + add)
    .replace(/getDirectionalLightInfo\( directionalLight, directLight \);/, (s) => s + add)
  // Leaves let the sun shine through.
  const loop = C.lights_fragment_begin.indexOf(sun), call = C.lights_fragment_begin.indexOf('RE_Direct(', loop), end = C.lights_fragment_begin.indexOf(';', call) + 1
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, end) + /* glsl */`
		#if defined( STANDARD ) && defined( DOUBLE_SIDED ) && ( defined( USE_ALPHATEST ) || defined( ALPHA_TO_COVERAGE ) )
			reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor * vec3( 1.15, 1.05, 0.55 ) ) * saturate( 0.12 - dot( geometryNormal, directLight.direction ) ) * ( 0.45 + 0.75 * pow2( saturate( -dot( geometryViewDir, directLight.direction ) ) ) );
		#endif
` + C.lights_fragment_begin.slice(end)
  // Light from the sky fades under trees and roofs.
  C.lights_fragment_maps = C.lights_fragment_maps + /* glsl */`
#if defined( USE_FOG ) && defined( RE_IndirectDiffuse ) && ! defined( GECO_NO_COVER )
  if ( gShade.x * gShade.y > 0.0 ) { float gsee = gecoSky( vGWorld, inverseTransformDirection( geometryNormal, viewMatrix ) ); float gl = dot( irradiance, vec3( 0.25, 0.65, 0.1 ) ); irradiance = mix( gl * vec3( 1.08, 1.0, 0.9 ), irradiance, gsee ) * gsee; // what is left has bounced around: it loses the blue of the sky
    #if defined( RE_IndirectSpecular )
      radiance *= 0.25 + 0.75 * gsee;
    #endif
  }
#endif
`
  // Sun shadows: crisp where things touch the ground, softer further away, and without a bright gap at the contact.
  const at = C.shadowmap_pars_fragment.indexOf('#if NUM_SUN_LIGHT_SHADOWS > 0', C.shadowmap_pars_fragment.indexOf('float getShadow(')), to = C.shadowmap_pars_fragment.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0', at)
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, at) + SUN_SHADOW + C.shadowmap_pars_fragment.slice(to)
  Object3D.prototype.onBeforeShadow = function (_r, _o, _c, _s, _g, depth: any) { depth.side = DoubleSide }
  // Toon bands: quantise how much light arrives, after shadows.
  for (const chunk of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) {
    C[chunk] = C[chunk].replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);/, (s) => s + /* glsl */`
	if ( gStyle.x > 0.0 ) { float gb = gStyle.x; float gx = dotNL * gb; dotNL = ( floor( gx ) + smoothstep( 0.42, 0.58, fract( gx ) ) ) / gb; }`)
  }
  // Snow and rain on whatever faces up and is not under a roof: snow fills in from the flattest places, water darkens, then stands in puddles.
  // This comes last before the light, so it also covers materials that make their own colours and normals.
  // Plants keep some of their colour, and characters only get a dusting on head and shoulders (gkeep: share of snow, share of water, how flat it must be).
  // Before that, a thing may be tinted, and look old: bleached and flaking paint, streaks, dirt at its foot, moss on top and rust on metal.
  const cover = (shiny: boolean) => /* glsl */`
  if ( gTint.a > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, gecoTinted( diffuseColor.rgb, gTint.rgb ), gTint.a );
#ifdef GECO_SKINNED
  { // dark clothes would be black holes at night, and black specks on someone who is small in the picture
    float gFar = smoothstep( 0.007, 0.024, length( fwidth( vViewPosition ) ) ), gl = dot( diffuseColor.rgb, vec3( 0.25, 0.65, 0.1 ) ), miss = max( ( 1.0 - gWhite ) * 0.8, 0.7 * gFar ) * max( 0.0, 0.15 - gl );
    diffuseColor.rgb = ( diffuseColor.rgb + mix( vec3( miss ), diffuseColor.rgb * miss / max( gl, 0.03 ), 0.6 ) ) * ( 1.0 + 0.15 * gFar );
  }
#endif
#ifdef GECO_WEAR
  if ( gWear.x > 0.0 ) {
    float w = gWear.x, wup = dot( nonPerturbedNormal, viewMatrix[ 1 ].xyz ), wall = smoothstep( 0.75, 0.3, abs( wup ) ), across = vGWear.x + vGWear.z; vec2 wq = ( abs( wup ) > 0.6 ? vGWear.xz : vec2( across, vGWear.y ) ) * gWear.z + gWear.w;
    vec2 wa = gecoStain( wq * 0.09 ), wb = gecoStain( wq * 0.41 + 0.3 ), wc = gecoStain( wq * 1.3 + 0.7 ); float wn = wa.x * 0.6 + wb.y * 0.4, foot = smoothstep( 1.0, 0.0, vGWear.y / gWear.y + ( wn - 0.5 ) * 1.6 ), run = gecoStain( vec2( across * 0.5, vGWear.y * 0.035 ) * gWear.z + 0.6 ).x * 0.65 + gecoStain( vec2( across * 1.7, vGWear.y * 0.06 ) * gWear.z ).x * 0.35;
    vec3 raw = diffuseColor.rgb; float wl = dot( raw, vec3( 0.25, 0.65, 0.1 ) );
    raw = mix( raw, mix( vec3( wl ), raw, 0.4 ) * 0.8 + vec3( 0.036, 0.032, 0.025 ), w * ( 0.55 + 0.45 * smoothstep( 0.38, 0.62, wn ) ) );
    float bare = smoothstep( 0.0, 0.05, wb.x * 0.5 + wc.y * 0.3 + wa.y * 0.2 - 0.79 + w * 0.22 ) * smoothstep( 0.25, 0.6, w ); raw = mix( raw, mix( vec3( 0.2, 0.15, 0.11 ), vec3( 0.34, 0.29, 0.23 ), wc.x ) * mix( 0.75, 1.15, wl ), 0.7 * bare );
    raw *= 1.0 - w * ( 0.5 * wall * smoothstep( 0.48, 0.66, run ) + 0.16 * smoothstep( 0.55, 0.35, wn ) ); raw = mix( raw, vec3( 0.085, 0.066, 0.045 ), w * foot * 0.6 * wall );
    float moss = smoothstep( 0.0, 0.2, wn * 0.7 + wc.x * 0.3 + max( wup, 0.0 ) * 0.17 + foot * 0.1 - wall * 0.12 - 0.79 + w * 0.17 ) * smoothstep( 0.15, 0.6, w ), rust = 0.0;
    ${shiny ? 'rust = metalnessFactor * w * smoothstep( 0.0, 0.14, wn + foot * 0.1 - 0.72 + w * 0.3 ); raw = mix( raw, mix( vec3( 0.3, 0.11, 0.035 ), vec3( 0.12, 0.05, 0.025 ), wb.x ), rust ); metalnessFactor *= 1.0 - rust; roughnessFactor = mix( roughnessFactor, 0.96, max( w * 0.75, max( rust, moss ) ) );' : ''}
    diffuseColor.rgb = mix( raw, mix( vec3( 0.045, 0.058, 0.018 ), vec3( 0.19, 0.2, 0.062 ), wc.y * 0.6 + wb.x * 0.4 ), moss * 0.85 * ( 1.0 - rust ) );
  }
#endif
#if defined( USE_FOG ) && ! defined( GECO_NO_COVER )
  if ( gCover.x + gCover.y > 0.0 ) {
    float gup = dot( nonPerturbedNormal, viewMatrix[ 1 ].xyz ), gopen = gecoOpen( vGWorld ), gdrift = 0.0, gpool = 0.0; vec2 gn = texture2D( gCloudMap, vGWorld.xz * 0.037 ).gb;
    #if defined( GECO_SKINNED )
      const vec3 gkeep = vec3( 0.65, 0.7, 0.5 );
    #elif defined( GECO_WIND )
      const vec3 gkeep = vec3( 0.72, 0.35, 0.0 );
    #else
      const vec3 gkeep = vec3( 1.0, 1.0, 0.0 );
    #endif
    if ( gCover.x > 0.0 ) {
      gdrift = smoothstep( 0.0, 0.28, gup * 1.5 - 1.32 - gkeep.z + gCover.x * 1.05 + ( gn.x - 0.5 ) * 0.5 + ( gn.y - 0.5 ) * 0.25 ) * smoothstep( 0.0, 0.12, gCover.x ) * gopen * gkeep.x;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.74, 0.795, 0.875 ), gdrift );
    }
    float gwet = gCover.y * gopen * ( 1.0 - gdrift ) * gkeep.y;
    ${shiny ? 'gpool = smoothstep( 0.66, 0.74, gn.x * 0.72 + gn.y * 0.28 + gCover.y * 0.13 ) * smoothstep( 0.965, 0.992, gup ) * smoothstep( 0.35, 0.8, gwet ) * smoothstep( 130.0, 35.0, vViewPosition.z );' : ''}
    diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.6 ), sqrt( max( diffuseColor.rgb, vec3( 0.0 ) ) ), 0.35 ), gwet * saturate( gup * 0.7 + 0.6 ) ) * ( 1.0 - 0.35 * gpool );
    normal = normalize( mix( normal, nonPerturbedNormal, max( gdrift * 0.7, gwet * saturate( gup ) * 0.55 ) ) ); // snow and a film of water fill the small dents
    ${shiny ? `roughnessFactor = mix( mix( roughnessFactor, 0.72, gdrift ), min( roughnessFactor, 0.4 ), gwet * saturate( gup + 0.5 ) ); roughnessFactor = mix( roughnessFactor, mix( 0.03, 0.16, gRain ), gpool ); metalnessFactor *= 1.0 - gdrift;
    if ( gpool > 0.0 ) {
      vec2 gr = vec2( 0.0 ); float gfar = smoothstep( 0.05, 0.012, fwidth( vGWorld.x ) + fwidth( vGWorld.z ) );
      if ( gRain * gfar > 0.0 ) for ( int i = 0; i < 3; i ++ ) { // rings where drops fall
        vec2 q = vGWorld.xz * ( 1.7 + float( i ) * 0.8 ) + float( i ) * 17.3, c = floor( q ); float h = fract( sin( dot( c, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), t = gTime * 1.3 + h, k = fract( t ), h2 = fract( h * 97.31 + floor( t ) * 0.618 );
        vec2 d = fract( q ) - 0.5 - ( vec2( h2, fract( h2 * 57.7 ) ) - 0.5 ) * 0.5; float l = length( d ), w = l - k * 0.42; gr += d / max( l, 1e-3 ) * sin( w * 60.0 ) * smoothstep( 0.07, 0.0, abs( w ) ) * ( 1.0 - k ) * gRain * gfar;
      }
      normal = normalize( mix( normal, ( viewMatrix * vec4( gr.x * 0.35, 1.0, gr.y * 0.35, 0.0 ) ).xyz, gpool ) );
    }` : ''}
  }
#endif
`
  C.lights_physical_fragment = cover(true) + C.lights_physical_fragment
  for (const kind of ['lambert', 'phong', 'toon']) C[`lights_${kind}_fragment`] = cover(false) + C[`lights_${kind}_fragment`]
  // Wind: anything with a gSway attribute (0 at the root, 1 at the tip) moves; grass also bends away from things.
  C.begin_vertex = C.begin_vertex + /* glsl */`
#ifdef GECO_WIND
  {
    mat4 gm = modelMatrix;
    #ifdef USE_INSTANCING
      gm = gm * instanceMatrix;
    #endif
    vec3 gp = ( gm * vec4( transformed, 1.0 ) ).xyz;
    float gph = dot( gp.xz, vec2( 0.13, 0.17 ) );
    float gust = 0.55 + 0.45 * sin( gTime * 0.7 * gWind.w + gph ) * sin( gTime * 0.31 * gWind.w + gph * 2.3 );
    float flut = sin( gTime * 5.3 + gph * 19.0 + transformed.y * 3.0 ) * 0.25;
    vec3 gd = vec3( gWind.x, 0.0, gWind.y ) * gWind.z * ( gust + flut * gSway ) * gSway * GECO_WIND;
    #ifdef GECO_BEND
      for ( int i = 0; i < 4; i ++ ) { vec3 q = gp - gPush[ i ].xyz; float r = gPush[ i ].w; float dd = length( q.xz ); if ( r > 0.0 && dd < r && abs( q.y ) < r + 1.0 ) { float w = 1.0 - dd / r; gd += vec3( q.x, -r * 0.5, q.z ) / max( dd, 0.05 ) * w * w * 0.7 * gSway; } }
    #endif
    vec3 gs = vec3( length( gm[ 0 ].xyz ), length( gm[ 1 ].xyz ), length( gm[ 2 ].xyz ) );
    transformed += ( transpose( mat3( gm ) ) * gd ) / ( gs * gs );
  }
#endif
`
  // Every built-in material shares the same uniform objects.
  Material.prototype.onBeforeCompile = function (this: any, shader: any) { Object.assign(shader.uniforms, GLOBALS, ownPaint(this)) }
  Material.prototype.customProgramCacheKey = function () { return 'geco' }
  const plain = Material.prototype.onBeforeCompile // people and creatures know that they are, so snow and night can treat them kindly
  Material.prototype.onBeforeCompile = function (this: any, shader: any, gl: any) { plain.call(this, shader, gl); if (shader.skinning || this.name === 'creature') shader.fragmentShader = '#define GECO_SKINNED\n' + shader.fragmentShader }
}
const none = v4(), noFill = { value: 0 }
/** What a material may have of its own: tint, flash, light of its own and age. Whoever writes onBeforeCompile for a built-in material adds these too. */
export const ownPaint = (m: { userData: Record<string, any> }) => { const u = m.userData; return { gTint: u.gTint ?? none, gFlash: u.gFlash ?? none, gFill: u.gFill ?? noFill, ...(u.gWear ? { gWear: u.gWear, gWearM: u.gWearM, gWearN: u.gWearN } : {}) } }
/** Uniforms for a hand-written ShaderMaterial that wants the engine's sun, wind and air. */
export const globalUniforms = () => ({ ...GLOBALS, gTint: v4(), gFlash: v4(), gFill: { value: 0 } })
export const GLOBAL_PARS = PARS + AIR_GLSL
export const setColor = (u: { value: Vector3 }, c: Color, k = 1) => u.value.set(c.r * k, c.g * k, c.b * k)
