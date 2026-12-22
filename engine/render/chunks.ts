// Changes to three.js's own shaders, made once before any material exists, so every material in a game,
// including ones the game makes itself, gets the same air, wind, tints and cloud shadows.
import { Color, Material, Matrix4, ShaderChunk, Texture, Vector2, Vector3, Vector4 } from 'three'
import { solidTexture } from '../core/assets'

const v3 = (x = 0, y = 0, z = 0) => ({ value: new Vector3(x, y, z) }), v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new Vector4(x, y, z, w) })
/** Values every material can read. Change .value; it reaches every shader on the next frame. */
export const GLOBALS = {
  gTime: { value: 0 },
  /** Direction towards the sun or moon. */ gSunDir: v3(0.4, 0.8, 0.4),
  /** Colour times strength of the sun, for things that glow through. */ gSunColor: v3(1, 0.95, 0.85),
  /** density, height falloff, base height, start distance */ gFog: v4(0.004, 0.03, 0, 10),
  /** air colour looking away from and towards the sun */ gFogColor: v3(0.6, 0.7, 0.8), gFogSun: v3(1, 0.85, 0.65),
  /** most the air may cover, sun glow size, unused, unused */ gFogMix: v4(1, 8, 0, 0),
  /** direction x, z, strength, gust speed */ gWind: v4(0.8, 0.6, 1, 1),
  /** Up to four moving things that bend grass: x, y, z, radius. */ gPush: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
  /** snow cover, wetness, cloud shadow strength, cloud scale */ gCover: v4(0, 0, 0, 0.004),
  gCloudMap: { value: solidTexture(255, 255, 255) as Texture }, gCloudShift: { value: new Vector2() },
  /** toon bands (0 = smooth), rim strength, rim power, ambient saturation */ gStyle: v4(0, 0, 3, 1),
  gRim: v3(1, 1, 1),
  gCamInv: { value: new Matrix4() },
}
export type Globals = typeof GLOBALS

const PARS = /* glsl */`
uniform float gTime; uniform vec3 gSunDir; uniform vec3 gSunColor; uniform vec4 gFog; uniform vec3 gFogColor; uniform vec3 gFogSun; uniform vec4 gFogMix;
uniform vec4 gCover; uniform sampler2D gCloudMap; uniform vec2 gCloudShift; uniform vec4 gStyle; uniform vec3 gRim;
`
/** Air between the camera and a point: thicker low down, warm towards the sun. */
export const AIR_GLSL = /* glsl */`
vec4 gecoAir( vec3 wpos, vec3 cam ) {
  vec3 d = wpos - cam; float len = max( length( d ), 1e-4 ); vec3 dir = d / len;
  float start = min( gFog.w, len ); float L = len - start; float y0 = cam.y + dir.y * start - gFog.z;
  float k = gFog.y; float fy = dir.y * L * k;
  float path = L * exp( clamp( -y0 * k, -8.0, 4.0 ) ) * ( abs( fy ) > 1e-3 ? ( 1.0 - exp( clamp( -fy, -30.0, 30.0 ) ) ) / fy : 1.0 );
  float a = min( 1.0 - exp( -path * gFog.x ), gFogMix.x );
  float s = pow( max( dot( dir, gSunDir ), 0.0 ), gFogMix.y );
  return vec4( mix( gFogColor, gFogSun, s ), a );
}
`
let done = false
/** @internal */
export function patchShaders() {
  if (done) return; done = true
  const C = ShaderChunk as Record<string, string>
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vGWorld;
#endif
uniform float gTime; uniform vec4 gWind; uniform vec4 gPush[4];
#ifdef GECO_WIND
attribute float gSway;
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
  }
#endif
`
  C.fog_pars_fragment = /* glsl */`
${PARS}
uniform vec4 gTint; uniform float gFill;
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
  // Tint and flash, rim light, before tone mapping and air.
  C.opaque_fragment = /* glsl */`
#if defined( STANDARD ) || defined( LAMBERT ) || defined( TOON ) || defined( PHONG )
  if ( gStyle.y > 0.0 ) { float gr = pow( 1.0 - saturate( dot( normalize( vViewPosition ), normal ) ), gStyle.z ); outgoingLight += gRim * gr * gStyle.y * ( 0.35 + 0.65 * saturate( normal.y * 0.5 + 0.5 ) ) * ( diffuseColor.rgb * 0.7 + 0.3 ); }
#endif
  outgoingLight += diffuseColor.rgb * gFill;
  outgoingLight = mix( outgoingLight, gTint.rgb, gTint.a );
` + C.opaque_fragment
  // Cloud shadows and toon bands act on the sun only.
  const sun = /* glsl */`getSunLightInfo( sunLight, directLight );`
  const add = /* glsl */`
    #ifdef USE_FOG
      if ( gCover.z > 0.0 ) directLight.color *= mix( 1.0, texture2D( gCloudMap, vGWorld.xz * gCover.w + gCloudShift ).r, gCover.z );
    #endif
`
  C.lights_fragment_begin = C.lights_fragment_begin.replace(sun, sun + add)
    .replace(/getDirectionalLightInfo\( directionalLight, directLight \);/, (s) => s + add)
  // Toon bands: quantise how much light arrives, after shadows.
  for (const chunk of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) {
    C[chunk] = C[chunk].replace(/float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);/, (s) => s + /* glsl */`
	if ( gStyle.x > 0.0 ) { float gb = gStyle.x; float gx = dotNL * gb; dotNL = ( floor( gx ) + smoothstep( 0.42, 0.58, fract( gx ) ) ) / gb; }`)
  }
  // Snow and rain on whatever faces up.
  C.roughnessmap_fragment = C.roughnessmap_fragment + /* glsl */`
#ifdef USE_FOG
  #ifndef GECO_NO_COVER
  if ( gCover.x + gCover.y > 0.0 ) {
    vec3 gup = normalize( cross( dFdx( vGWorld ), dFdy( vGWorld ) ) ); if ( ! gl_FrontFacing ) gup = -gup;
    float gn = fract( sin( dot( floor( vGWorld.xz * 3.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 0.15;
    float gs = smoothstep( 0.45 + gn, 0.75 + gn, gup.y ) * gCover.x;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.9, 0.96 ), gs ); roughnessFactor = mix( roughnessFactor, 0.75, gs );
    diffuseColor.rgb *= mix( 1.0, 0.62, gCover.y ); roughnessFactor = mix( roughnessFactor, 0.18 + 0.2 * gn, gCover.y * saturate( gup.y + 0.35 ) );
  }
  #endif
#endif
`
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
  const none = v4(), noFill = { value: 0 }
  Material.prototype.onBeforeCompile = function (this: any, shader: any) { Object.assign(shader.uniforms, GLOBALS); shader.uniforms.gTint = this.userData.gTint ?? none; shader.uniforms.gFill = this.userData.gFill ?? noFill }
  Material.prototype.customProgramCacheKey = function () { return 'geco' }
}
/** Uniforms for a hand-written ShaderMaterial that wants the engine's sun, wind and air. */
export const globalUniforms = () => ({ ...GLOBALS, gTint: v4(), gFill: { value: 0 } })
export const GLOBAL_PARS = PARS + AIR_GLSL
export const setColor = (u: { value: Vector3 }, c: Color, k = 1) => u.value.set(c.r * k, c.g * k, c.b * k)
