// Every flat particle in the game, in one draw call: moved here on the processor, sorted for each camera, shaped and lit by one shader.
// A "style" is one row of a table texture: colours, size, wear, brightness over life, and how it takes light. Particles only carry which row they use.
import { Camera, CustomBlending, DataTexture, DynamicDrawUsage, FloatType, GLSL3, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Float32BufferAttribute, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, RGBAFormat, Vector3, Vector4, Matrix4, ZeroFactor } from 'three'
import * as chunks from '../render/chunks'
import { Rng, fxRng } from '../core/math'

const { AIR_GLSL, GLOBALS } = chunks
/** The engine's air, with the values it reads, for hand-made shaders that already name gSunDir. */
export const AIR = `\n#define texture2D texture\n${(chunks as any).AIR_PARS ?? 'uniform vec4 gFog; uniform vec3 gFogColor, gFogSun; uniform vec4 gFogMix;'}\n${AIR_GLSL}`

/** Numbers kept for each particle, for each instance sent to the graphics card, for each row's motion, and for each emitter. */
export const P = 20, PH = 13, EM = 14
const INST = 12, WIDE = 40, STEPS = 16
export const MAX_ROWS = 1024, MAX_EMITTERS = 256, MAX_LAMPS = 6

/** Where things are in a particle. */
export const enum F { x, y, z, vx, vy, vz, nx, ny, nz, age, life, size, rot, spin, seed, floor, gain, row, em, r }
/** Where things are in a row's motion. */
export const enum M { drag, gravity, wind, turb, turbScale, bounce, stick, orbit, home, trail, end, flat, land }
/** How a particle is turned. */
export const enum Turn { face, along, flat, up }

/** How one kind of particle looks. Lists have 16 values, spread over its life. */
export interface Visual {
  color: Float32Array /* rgb, opacity */; shape: Float32Array /* size, wear, brightness, heat */
  layer: number; layers: number; frames: number; turn: Turn
  lit: number; add: number; depth: number; orb: number
  cut: number; soft: number; noise: number; noiseScale: number
  driftX: number; driftY: number; warp: number; crisp: number
  stretch: number; aspect: number; bias: number; wipe: number
  core: [number, number, number, number]; deep: [number, number, number]; flip: number; /** Part of its height it is moved along its own upright: 0.5 stands it on its place. */ anchor: number; /** 1 for liquids: shiny. 2 for little pictures: a darker rim. 3 for flipbooks with fire in them. */ wet: number; /** How clear a liquid is. */ clear: number; /** For flat pictures: how much of their brightness comes from the light around them. */ shine: number
}

/** Light for anything drawn in the late pass by hand: sun with its shadow, sky, and the nearest lamps. In a vertex shader. */
export const LIGHT_VERT = /* glsl */`
uniform highp samplerCube uEnv; uniform vec4 uEnvK; uniform vec3 uHemiUp, uHemiDown; uniform highp sampler2DShadow uSunMap; uniform mat4 uSunMat[ 2 ]; uniform vec4 uSunCas[ 2 ]; uniform float uSunOn;
uniform vec4 uLampP[ ${MAX_LAMPS} ], uLampC[ ${MAX_LAMPS} ], uLampD[ ${MAX_LAMPS} ]; uniform vec3 gSunDir, gSunColor; uniform vec4 gCover; uniform sampler2D gCloudMap; uniform vec2 gCloudShift;
vec3 skyFrom( vec3 d ) { return textureLod( uEnv, d, uEnvK.y ).rgb * uEnvK.x + mix( uHemiDown, uHemiUp, d.y * 0.5 + 0.5 ); }
vec3 sunAt( vec3 p, float depth ) {
  vec3 c = gSunColor * 0.3183; float s = 1.0;
  if ( uSunOn > 0.5 ) for ( int i = 1; i >= 0; i -- ) if ( depth >= uSunCas[ i ].x && depth < uSunCas[ i ].y ) { vec4 q = uSunMat[ i ] * vec4( p, 1.0 ); q.xyz /= q.w; q.z -= 0.002; float l = q.z < 1.0 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture( uSunMap, q.xyz ) : 1.0; s = mix( l, s, smoothstep( uSunCas[ i ].z, uSunCas[ i ].y, depth ) ); }
  if ( gCover.z > 0.0 ) s *= mix( 1.0, texture( gCloudMap, p.xz * gCover.w + gCloudShift ).r, gCover.z );
  return c * s;
}
/* adds up lamps: light in all, and the direction most of it comes from (short when it comes from everywhere) */
void lampsAt( vec3 p, float size, out vec3 col, out vec3 dir ) {
  col = vec3( 0.0 ); dir = vec3( 0.0 ); float sum = 1e-4;
  for ( int i = 0; i < ${MAX_LAMPS}; i ++ ) { float R = uLampP[ i ].w; if ( R <= 0.0 ) continue; vec3 d = uLampP[ i ].xyz - p; float l2 = dot( d, d ), k = l2 / ( R * R ); if ( k >= 1.0 ) continue; k = 1.0 - k * k; d /= sqrt( l2 ) + 1e-4;
    float cone = uLampD[ i ].w > -1.5 ? smoothstep( uLampD[ i ].w, mix( uLampD[ i ].w, 1.0, 0.35 ), dot( -d, uLampD[ i ].xyz ) ) : 1.0; vec3 c = uLampC[ i ].rgb * cone * k * k / ( l2 + 0.5 + size * size * 0.15 ); float w = c.r + c.g + c.b; col += c; dir += d * w; sum += w; }
  dir /= sum; col *= 0.3183; col /= 1.0 + max( col.r, max( col.g, col.b ) ) * 0.12; // a torch in the hand does not burn dust and drops to white
}
`
const VERT = /* glsl */`precision highp float; precision highp int;
in vec3 position; in vec4 iA, iB, iC;
uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform sampler2D uTab; uniform vec4 uToon, gClear[ 8 ];
out vec4 vUv, vCol, vDyn, vMix, vSun, vAmb, vLamp, vLampD, vAxes, vAir; flat out vec4 vLay, vCut, vCore, vDeep;
${LIGHT_VERT}${AIR}
vec4 T( int x, int y ) { return texelFetch( uTab, ivec2( x, y ), 0 ); }
void main() {
  int row = int( iC.y + 0.5 ); float life = clamp( iC.x, 0.0, 1.0 ), t = life * ${STEPS - 1}.0; int k = int( t ), k2 = min( k + 1, ${STEPS - 1} ); t -= float( k );
  vec4 col = mix( T( k, row ), T( k2, row ), t ), dyn = mix( T( 16 + k, row ), T( 16 + k2, row ), t );
  vec4 a = T( 32, row ), b = T( 33, row ), c = T( 34, row ), d = T( 35, row ), e = T( 36, row ); vec4 h4 = T( 39, row ); vCore = T( 37, row ); vDeep = T( 38, row );
  float seed = iC.z, w = iA.w * dyn.x, h = w * e.y, cr = cos( iB.w ), sr = sin( iB.w ); vec3 at = iA.xyz, X, Y, toCam = cameraPosition - at; float dist = max( length( toCam ), 1e-3 ); toCam /= dist;
  vec3 R = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), U = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  int turn = int( a.w + 0.5 );
  if ( turn == 1 ) { float v = length( iB.xyz ); Y = v > 1e-3 ? iB.xyz / v : vec3( 0.0, 1.0, 0.0 ); X = cross( Y, toCam ); float l = length( X ); X = l > 0.02 ? X / l : R; float more = v * e.x; h += more; at -= Y * more * 0.5; }
  else if ( turn == 2 ) { vec3 n = normalize( iB.xyz ), z = abs( n.y ) > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 ); z = normalize( z - n * dot( n, z ) ); Y = z * cr + cross( n, z ) * sr; X = cross( Y, n ); }
  else if ( turn == 3 ) { X = cross( vec3( 0.0, 1.0, 0.0 ), toCam ); X = normalize( X + R * 1e-3 ); Y = normalize( vec3( 0.0, 1.0, 0.0 ) + X * sr ); X = normalize( cross( Y, toCam ) ); }
  else { X = R * cr + U * sr; Y = U * cr - R * sr; }
  if ( vDeep.w > 0.5 && fract( seed * 7.31 ) > 0.5 ) X = -X; at += Y * h * h4.x; vDeep.w = h4.z;
  vec2 q = position.xy; vec3 pos = at + X * q.x * w + Y * q.y * h; vec4 mv = viewMatrix * vec4( pos, 1.0 ); if ( e.z != 0.0 ) mv.xyz *= max( 1.0 - e.z / max( -mv.z, 0.1 ), 0.02 );
  gl_Position = projectionMatrix * mv;
  float mid = -( viewMatrix * vec4( at, 1.0 ) ).z, near = b.w > 0.5 ? 1.0 : smoothstep( 0.12, 0.2 + min( w, 2.4 ) * 0.45, mid );
  // What is big and lies over a fighter thins out: a burst is seen round them, not on them.
  float big = smoothstep( 0.22, 0.7, max( w, h ) ); if ( big > 0.0 && b.w < 0.5 ) { vec3 va = ( viewMatrix * vec4( at, 1.0 ) ).xyz; for ( int i = 0; i < 8; i ++ ) { if ( gClear[ i ].w <= 0.0 ) break; vec3 vf = ( viewMatrix * vec4( gClear[ i ].xyz, 1.0 ) ).xyz; if ( va.z < vf.z - gClear[ i ].w * 1.6 ) continue; float o = distance( va.xy * ( vf.z / min( va.z, -0.1 ) ), vf.xy ); near *= 1.0 - big * 0.8 * ( 1.0 - smoothstep( gClear[ i ].w * 0.5 + w * 0.2, gClear[ i ].w + w * 0.62, o ) ); } }
  vCol = vec4( col.rgb * ( 0.9 + 0.2 * fract( seed * 3.77 ) ), col.a * iC.w * near ); vDyn = vec4( dyn.yzw, -mv.z );
  if ( vCol.a <= 0.002 || w <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
  float fr = a.z > 0.0 ? life * a.z * a.y + ( a.z == 1.0 ? 0.0 : floor( seed * a.y ) ) : floor( seed * a.y * 0.9999 ); vLay = vec4( a.x + mod( floor( fr ), a.y ), a.x + mod( floor( fr ) + 1.0, a.y ), a.z > 0.0 ? fract( fr ) : 0.0, b.w );
  vCut = vec4( c.xyz, d.w < 0.0 ? 0.0 : max( d.w, uToon.x ) ); vMix = vec4( d.z, b.x, b.y, max( b.z * w, 0.02 ) );
  vec2 asp = vec2( 1.0, h / max( w, 1e-4 ) ); vUv = vec4( q + 0.5, q * asp * c.w + vec2( seed * 17.3, seed * 9.7 ) + d.xy * life );
  vAxes = vec4( ( mat3( viewMatrix ) * X ).xy, ( mat3( viewMatrix ) * Y ).xy ); vSun = vec4( 0.0, 0.0, 0.0, w ); vAmb = vec4( 0.0 ); vLamp = vec4( 0.0 ); vLampD = vec4( 0.0 ); vLamp.w = h4.y > 0.5 ? 1.0 + h4.y : e.w; vLampD.w = seed;
  if ( b.x > 0.0 ) {
    vec3 up = skyFrom( vec3( 0.0, 1.0, 0.0 ) ), dn = skyFrom( vec3( 0.0, -1.0, 0.0 ) ), side = skyFrom( vec3( toCam.x, 0.0, toCam.z ) ), l, ld; lampsAt( pos, w, l, ld );
    vSun.rgb = sunAt( pos, mid ); vAmb.rgb = ( up + dn + side ) / 3.0; float s = dot( up + dn, vec3( 0.3 ) ); vAmb.w = s > 1e-5 ? clamp( dot( up - dn, vec3( 0.3 ) ) / s, -0.8, 0.8 ) : 0.0; vLamp.rgb = l; vLampD.xyz = mat3( viewMatrix ) * ld;
  }
  if ( h4.w > 0.0 ) { vec3 l, ld; lampsAt( pos, w, l, ld ); vCol.rgb *= mix( vec3( 1.0 ), ( skyFrom( vec3( 0.0, 1.0, 0.0 ) ) + skyFrom( vec3( toCam.x, 0.0, toCam.z ) ) ) * 0.5 + sunAt( pos, mid ) * 0.7 + l * 0.7, h4.w ); }
  vAir = gFog.x > 0.0 ? gecoAir( at, cameraPosition ) : vec4( 0.0 );
}`
/** Reads how far away the solid world is behind this pixel. */
export const DEPTH_FRAG = /* glsl */`uniform highp sampler2D tDepth; uniform vec2 uNearFar;
float behind( ivec2 p ) { float d = texelFetch( tDepth, p, 0 ).r; return ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); }`
const FRAG = /* glsl */`precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uAtlas; uniform sampler2D uNoise; uniform vec4 uToon; uniform vec3 uSunV, uUpV, uInk; uniform mat4 viewMatrix, projectionMatrix; uniform float gTime;
in vec4 vUv, vCol, vDyn, vMix, vSun, vAmb, vLamp, vLampD, vAxes, vAir; flat in vec4 vLay, vCut, vCore, vDeep; out vec4 o;
${DEPTH_FRAG}
/* ribs of a football-like cage, for energy shields: folds the ball into one of its 120 like corners */
float cage( vec3 p ) { const vec3 nc = vec3( -0.5, -0.809017, 0.309017 ); for ( int i = 0; i < 5; i ++ ) { p.xy = abs( p.xy ); p -= 2.0 * min( 0.0, dot( p, nc ) ) * nc; } vec3 a = normalize( vec3( 0.0, 0.0, 1.0 ) ), b = normalize( vec3( 0.0, 0.35682, 0.93417 ) ); return min( abs( acos( clamp( dot( p, b ), -1.0, 1.0 ) ) - 0.355 ), abs( p.y * 0.94 ) + 0.02 ); }
void main() {
  vec4 nz = texture( uNoise, vUv.zw ); float wear = vDyn.x, heat = vDyn.z, crisp = vCut.w, power = vDyn.y * ( 1.0 - 0.32 * crisp ); vec4 s; float f, thick = 0.0; vec3 n;
  if ( vLay.w > 0.5 ) {
    vec2 p = vUv.xy * 2.0 - 1.0; float r2 = dot( p, p ); if ( r2 > 1.0 ) discard; n = vec3( p, sqrt( 1.0 - r2 ) ); thick = n.z * vSun.w * 0.5;
    vec3 wn = n * mat3( viewMatrix ); float rim = pow( 1.0 - n.z, 2.4 ), edge = smoothstep( 1.0, 0.94, r2 ), hit = 1.0 - clamp( abs( behind( ivec2( gl_FragCoord.xy ) ) - vDyn.w + thick ) / ( 0.05 + vSun.w * 0.07 ), 0.0, 1.0 );
    float web = vLay.w > 1.5 ? smoothstep( 0.05, 0.0, cage( wn ) ) : 0.0, flow = texture( uNoise, wn.xy * 0.6 + vec2( wn.z * 0.3, wn.z * 0.4 - gTime * 0.12 ) ).b;
    f = clamp( rim * 0.95 + 0.05 + web * 0.3 * ( 0.35 + rim ) + hit * hit * 0.9 + flow * flow * 0.16 * vCut.z, 0.0, 1.0 ) * edge; s = vec4( 0.5, 0.5, hit * hit * 0.8 + rim * rim * 0.8 + web * 0.15, f );
  } else {
    vec2 uv = vUv.xy + ( nz.xy - 0.5 ) * vMix.x; s = texture( uAtlas, vec3( uv, vLay.x ) ); if ( vLay.z > 0.0 ) s = mix( s, texture( uAtlas, vec3( uv, vLay.y ) ), vLay.z );
    n.xy = ( s.x * 2.0 - 1.0 ) * vAxes.xy + ( s.y * 2.0 - 1.0 ) * vAxes.zw; float l = dot( n.xy, n.xy ); if ( l > 0.98 ) n.xy *= 0.99 / sqrt( l ); n.z = sqrt( max( 1.0 - dot( n.xy, n.xy ), 0.0 ) );
    f = s.a * ( 1.0 + vCut.z * ( nz.z * 2.0 - 1.15 ) );
  }
  float lo = mix( vCut.x, 1.03, wear ), w = vCut.y * ( 1.0 - wear * 0.45 ), a = smoothstep( lo, lo + w, f );
  if ( crisp > 0.0 ) { float e = lo + w * 0.3, aw = fwidth( f ) * 0.75 + 1e-4; a = mix( a, smoothstep( e - aw, e + aw, f ), crisp ); }
  if ( vLamp.w > 0.5 && vLamp.w < 1.5 ) { float head = heat * 1.15, tail = ( heat - 1.0 ) * 1.4; a *= smoothstep( head, head - 0.14, s.x ) * smoothstep( tail - 0.4, tail, s.x ); }
  a *= vCol.a;
  if ( vMix.w < 90.0 && vLay.w < 0.5 ) { float gap = behind( ivec2( gl_FragCoord.xy ) ) - vDyn.w + ( vMix.y > 0.0 ? n.z * vSun.w * 0.22 * s.a : 0.0 ); a *= clamp( gap / vMix.w, 0.0, 1.0 ); }
  if ( a < 0.003 ) discard;
  vec3 light = vec3( 0.0 );
  if ( vMix.y > 0.0 ) {
    float sd = dot( n, uSunV ), k = clamp( ( sd + 0.35 ) / 1.35, 0.0, 1.0 ), dark = vLamp.w > 3.5 ? 1.0 : 1.0 - 0.45 * s.b, up = dot( n, uUpV ), ld = clamp( 0.45 + 0.75 * dot( n, vLampD.xyz ), 0.0, 1.3 );
    if ( crisp > 0.0 ) { // two flat tones, split along the whole cloud more than along each lobe
      vec2 p = ( vUv.xy * 2.0 - 1.0 ); vec3 b = vec3( p.x * vAxes.xy + p.y * vAxes.zw, 0.0 ); b.z = sqrt( max( 1.0 - dot( b.xy, b.xy ), 0.05 ) ); float all = dot( normalize( mix( n, b, 0.55 ) ), uSunV );
      k = mix( k, 0.42 + 0.4 * smoothstep( 0.1, 0.16, all ), crisp ); dark = mix( dark, 1.0 - 0.16 * smoothstep( 0.6, 0.66, s.b ), crisp ); up = mix( up, 0.25, crisp ); ld = mix( ld, ld > 0.6 ? 1.0 : 0.55, crisp ); }
    float thin = 1.0 - smoothstep( 0.1, 0.8, s.a ), through = pow( max( -uSunV.z, 0.0 ), 3.0 ) * thin * 0.9;
    light = vAmb.rgb * ( 1.0 + vAmb.w * up ) * dark + vSun.rgb * ( k * dark + through + 0.12 ) + vLamp.rgb * ld * mix( 1.0, dark, 0.5 );
  }
  vec3 c = vCol.rgb * ( light * vMix.y + power ), hot = vec3( 0.0 );
  if ( vCore.a > 0.0 ) {
    if ( vLamp.w > 3.5 ) { float h = clamp( s.b * heat, 0.0, 1.0 ); hot = mix( vDeep.rgb, vCore.rgb, h ) * h * vCore.a; c *= 1.0 - h; } else
    if ( vMix.y > 0.0 && vLamp.w != 1.0 ) { float g = s.b * 0.42 + nz.w * 0.3 + s.a * 0.42, h = smoothstep( 1.12 - heat, 1.55 - heat, g + heat * 0.25 ), t = clamp( h * ( 0.08 + 0.5 * n.z + 0.95 * ( g - 0.34 ) ) * ( 0.55 + 0.4 * heat ), 0.0, 1.0 );
      if ( crisp > 0.0 ) { t = mix( t, t > 0.52 ? 1.0 : t > 0.26 ? 0.5 : 0.12, crisp ); h = mix( h, step( 0.3, h ), crisp ); } hot = mix( vDeep.rgb, vCore.rgb, t ) * h * ( mix( 0.3, 0.62, crisp ) + mix( 0.7, 0.38, crisp ) * t ) * vCore.a * ( 1.0 - 0.66 * crisp ); c *= 1.0 - 0.8 * h; }
    else { float m = crisp > 0.0 ? mix( s.b, smoothstep( 0.45, 0.55, s.b ), crisp ) : s.b; hot = vCore.rgb * m * vCore.a * max( power, 0.35 ); c *= 1.0 - m * 0.6; }
  }
  c += hot;
  if ( uToon.z > 0.0 && crisp > 0.5 && vMix.y > 0.0 ) { float e = lo + w * 0.3; c = mix( c, uInk, ( 1.0 - smoothstep( e + 0.07, e + 0.12, f ) ) * uToon.z ); }
  if ( vLamp.w > 2.5 && vLamp.w < 3.5 ) c *= mix( vec3( 0.3 ), vec3( 1.0 ), smoothstep( lo + w * 0.7, lo + w * 2.0, f ) ) * ( 0.85 + 0.3 * vUv.y );
  else if ( vLamp.w > 1.5 && vLamp.w < 2.5 ) { // liquids: a clear body, a bright rim, sharp lights
    vec3 e = normalize( uSunV + vec3( 0.0, 0.0, 1.0 ) ); float rim = pow( 1.0 - n.z, 2.0 ), s1 = pow( max( dot( n, e ), 0.0 ), 70.0 ) * 2.2, s2 = smoothstep( 0.55, 0.75, dot( n, normalize( uUpV + vec3( -0.5, 0.0, 0.9 ) ) ) ) * 0.22;
    vec3 sky = vAmb.rgb * ( 1.0 + vAmb.w ) * 1.25; a *= mix( 1.0, clamp( 0.16 + rim * 0.75 + s1 + s2, 0.0, 1.0 ), vDeep.w ); c = mix( c, sky, rim * mix( 0.14, 0.8, vDeep.w ) ) + vSun.rgb * s1 + sky * s2 + min( vLamp.rgb, vec3( 2.0 ) ) * pow( max( dot( n, vLampD.xyz ), 0.0 ), 12.0 ) * 0.16;
  }
  float k = a * ( 1.0 - vMix.z ); o = vec4( mix( c * a, vAir.rgb * k, vAir.a ), k );
}`

/** The colours and light every hand-made late material shares. Kept up to date by lightUp() in fx.ts. */
export function lightUniforms() {
  const v4 = (n: number) => Array.from({ length: n }, () => new Vector4())
  return {
    uEnv: { value: null as any }, uEnvK: { value: new Vector4() }, uHemiUp: { value: new Vector3() }, uHemiDown: { value: new Vector3() }, uSunMap: { value: null as any }, uSunMat: { value: [new Matrix4(), new Matrix4()] }, uSunCas: { value: v4(2) }, uSunOn: { value: 0 },
    uLampP: { value: v4(MAX_LAMPS) }, uLampC: { value: v4(MAX_LAMPS) }, uLampD: { value: v4(MAX_LAMPS) }, uToon: { value: new Vector4() }, uInk: { value: new Vector3(0.05, 0.04, 0.08) }, uSunV: { value: new Vector3() }, uUpV: { value: new Vector3() },
  }
}

/** Swirling air: a small block of curling directions that repeats. */
function swirls() {
  const N = 32, W = N - 1, r = new Rng('swirl'), at = (x: number, y: number, z: number) => ((z & W) * N + (y & W)) * N + (x & W), pot = [0, 1, 2].map(() => Float32Array.from({ length: N * N * N }, () => r.next() - 0.5))
  for (const p of pot) for (let pass = 0; pass < 2; pass++) for (const [ax, ay, az] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const c = p.slice(); for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let k = -3; k <= 3; k++) s += c[at(x + ax * k, y + ay * k, z + az * k)]; p[at(x, y, z)] = s / 7 }
  }
  const out = new Float32Array(N * N * N * 3); let sum = 0
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = at(x, y, z) * 3, d = (p: Float32Array, a: number, b: number, c: number) => p[at(x + a, y + b, z + c)] - p[at(x - a, y - b, z - c)]
    out[i] = d(pot[2], 0, 1, 0) - d(pot[1], 0, 0, 1); out[i + 1] = d(pot[0], 0, 0, 1) - d(pot[2], 1, 0, 0); out[i + 2] = d(pot[1], 1, 0, 0) - d(pot[0], 0, 1, 0); sum += out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2
  }
  const k = 1 / Math.sqrt(sum / (N * N * N)); for (let i = 0; i < out.length; i++) out[i] *= k
  return out
}

/** Called when a particle that leaves things behind, or bursts at its end, does so. scale is how much bigger than usual it is. */
export type Shed = (x: number, y: number, z: number, vx: number, vy: number, vz: number, em: number, scale: number) => void

export class Particles {
  readonly mesh: Mesh; readonly material: RawShaderMaterial
  /** All particles, P numbers each; the first n are alive. */
  readonly d: Float32Array; n = 0
  /** How each row moves, PH numbers each. */
  readonly motion = new Float32Array(MAX_ROWS * PH)
  /** What each emitter did since the last frame, EM numbers each: dx, dy, dz, opacity, its place, 1 if there is a goal, the goal, the axis things circle around. */
  readonly em = new Float32Array(MAX_EMITTERS * EM)
  /** Functions called while particles live or when they end. Rows point at them by number + 1. */
  readonly sheds: { rate: number; fn: Shed }[] = []
  private readonly table: Float32Array; private readonly tab: DataTexture; private readonly geo = new InstancedBufferGeometry(); private readonly inst: InstancedInterleavedBuffer
  private readonly bucket: Uint16Array; private readonly heads = new Uint32Array(4097); /** Made with the rest, not when the first spark flies: that is when the picture must not wait. */ private readonly field = swirls(); private time = 0
  /** How many were drawn in the last view. */
  drawn = 0
  rows = 0
  constructor(readonly cap: number, shared: Record<string, { value: any }>) {
    this.d = new Float32Array(cap * P); this.bucket = new Uint16Array(cap)
    this.table = new Float32Array(WIDE * MAX_ROWS * 4); this.tab = new DataTexture(this.table, WIDE, MAX_ROWS, RGBAFormat, FloatType); this.tab.minFilter = this.tab.magFilter = NearestFilter; this.tab.needsUpdate = true
    const g = this.geo; g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.inst = new InstancedInterleavedBuffer(new Float32Array(cap * INST), INST); this.inst.setUsage(DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new InterleavedBufferAttribute(this.inst, 4, i * 4))); g.instanceCount = 0
    // In the alpha of the picture they leave how much of the solid scene still shows, so that ink lines are not drawn over smoke.
    this.material = new RawShaderMaterial({ name: 'particles', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...GLOBALS, ...shared, uTab: { value: this.tab } }, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, side: 2 })
    this.mesh = new Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.name = 'particles'; this.mesh.matrixAutoUpdate = false
    for (let i = 0; i < MAX_EMITTERS; i++) this.em[i * EM + 3] = 1
  }
  /** Writes one row of the table and gives its number. */
  addRow(v: Visual, motion: ArrayLike<number>, row = this.rows < MAX_ROWS ? this.rows++ : this.rows++ % MAX_ROWS): number {
    row %= MAX_ROWS; const t = this.table, o = row * WIDE * 4; t.set(v.color, o); t.set(v.shape, o + 64)
    t.set([v.layer, v.layers, v.frames, v.turn, v.lit, v.add, v.depth, v.orb, v.cut, v.soft, v.noise, v.noiseScale, v.driftX, v.driftY, v.warp, v.crisp, v.stretch, v.aspect, v.bias, v.wipe, ...v.core, ...v.deep, v.flip, v.anchor, v.wet, v.clear, v.shine], o + 128)
    this.motion.set(motion, row * PH); this.tab.addUpdateRange(o, WIDE * 4); this.tab.needsUpdate = true; return row
  }
  /** Makes room for one more particle and says where it starts in d, or -1 when there is no room. */
  add(): number { if (this.n >= this.cap) return -1; return this.n++ * P }
  clear() { this.n = 0 }

  /** Moves everything. */
  step(dt: number) {
    if (!this.n) return
    const d = this.d, m = this.motion, em = this.em, wind = GLOBALS.gWind.value, wx = wind.x * wind.z * 2.4, wz = wind.y * wind.z * 2.4, swirl = this.field, later: number[] = []
    this.time += dt; const flow = this.time * 1.7
    let n = this.n
    for (let i = 0, k = 0; i < n;) {
      const age = d[k + F.age] + dt, life = d[k + F.life], q = d[k + F.row] * PH, e = d[k + F.em] * EM
      if (age >= life) {
        const end = m[q + M.end]; if (end) later.push(end - 1, d[k], d[k + 1], d[k + 2], d[k + F.vx], d[k + F.vy], d[k + F.vz], d[k + F.em], d[k + F.size])
        if (i < --n) d.copyWithin(k, n * P, n * P + P); continue
      }
      d[k + F.age] = age
      const stick = m[q + M.stick]; let x = d[k], y = d[k + 1], z = d[k + 2]
      if (stick !== 0 && e) { x += em[e] * stick; y += em[e + 1] * stick; z += em[e + 2] * stick }
      if (age > 0) {
        let vx = d[k + F.vx], vy = d[k + F.vy], vz = d[k + F.vz]
        const drag = m[q] * dt, slow = 1 / (1 + drag), blow = drag * m[q + M.wind], turb = m[q + M.turb]
        vy -= m[q + M.gravity] * dt
        if (turb !== 0) { const s = m[q + M.turbScale], j = (((z * s + flow * 0.6 + 512) & 31) * 1024 + ((y * s - flow + 512) & 31) * 32 + ((x * s + 512) & 31)) * 3, f = turb * dt; vx += swirl[j] * f; vy += swirl[j + 1] * f; vz += swirl[j + 2] * f }
        vx = (vx + blow * wx) * slow; vy *= slow; vz = (vz + blow * wz) * slow
        x += vx * dt; y += vy * dt; z += vz * dt
        const orbit = m[q + M.orbit]
        if (orbit !== 0) {
          const a = orbit * dt, c = Math.cos(a), s = Math.sin(a), ax = em[e + 11], ay = em[e + 12], az = em[e + 13], rx = x - em[e + 4], ry = y - em[e + 5], rz = z - em[e + 6], k1 = (ax * rx + ay * ry + az * rz) * (1 - c), k2 = (ax * vx + ay * vy + az * vz) * (1 - c)
          x = em[e + 4] + rx * c + (ay * rz - az * ry) * s + ax * k1; y = em[e + 5] + ry * c + (az * rx - ax * rz) * s + ay * k1; z = em[e + 6] + rz * c + (ax * ry - ay * rx) * s + az * k1
          const ux = vx * c + (ay * vz - az * vy) * s + ax * k2, uy = vy * c + (az * vx - ax * vz) * s + ay * k2; vz = vz * c + (ax * vy - ay * vx) * s + az * k2; vx = ux; vy = uy
        }
        const home = m[q + M.home]
        if (home !== 0 && em[e + 7]) { const t = age / life, h = 1 - Math.exp(-home * t * t * dt / Math.max(0.04, 1 - t)); x += (em[e + 8] - x) * h; y += (em[e + 9] - y) * h; z += (em[e + 10] - z) * h; vx *= 1 - h; vy *= 1 - h; vz *= 1 - h }
        const bounce = m[q + M.bounce]
        if (bounce < -1.5) { const low = d[k + F.floor] + d[k + F.r] * Math.min(1, age / life * 5); if (y < low) { y = low; if (vy < 0) vy = 0 } }
        else if (bounce >= 0) { const low = d[k + F.floor] + d[k + F.r]; if (y < low && vy <= 0) {
            const land = m[q + M.land]; if (land) { later.push(land - 1, x, d[k + F.floor], z, vx, vy, vz, d[k + F.em], d[k + F.size]); if (i < --n) d.copyWithin(k, n * P, n * P + P); continue }
            y = low; vy = vy < -0.6 ? -vy * bounce : 0; vx *= 0.72; vz *= 0.72; d[k + F.spin] *= 0.6
          } }
        d[k + F.vx] = vx; d[k + F.vy] = vy; d[k + F.vz] = vz; d[k + F.rot] += d[k + F.spin] * dt
        const tr = m[q + M.trail]; if (tr && fxRng.next() < this.sheds[tr - 1].rate * dt) later.push(tr - 1, x, y, z, vx, vy, vz, d[k + F.em], d[k + F.size])
      }
      d[k] = x; d[k + 1] = y; d[k + 2] = z
      i++; k += P
    }
    this.n = n
    for (let i = 0; i < later.length; i += 9) this.sheds[later[i]].fn(later[i + 1], later[i + 2], later[i + 3], later[i + 4], later[i + 5], later[i + 6], later[i + 7], later[i + 8])
  }

  /** Sorts from far to near for a camera and hands the result to the graphics card. */
  view(cam: Camera) {
    const d = this.d, n = this.n, m = this.motion, b = this.bucket, heads = this.heads, out = this.inst.array as Float32Array, c = cam.matrixWorld.elements, cx = c[12], cy = c[13], cz = c[14], fx = -c[8], fy = -c[9], fz = -c[10]
    heads.fill(0); let count = 0
    for (let i = 0, k = 0; i < n; i++, k += P) {
      const s = d[k + F.size] * 3, depth = d[k + F.age] < 0 ? -1e9 : (d[k] - cx) * fx + (d[k + 1] - cy) * fy + (d[k + 2] - cz) * fz
      if (depth < -s) { b[i] = 65535; continue }
      const q = depth > 0 ? Math.sqrt(depth) * 260 | 0 : 0; heads[b[i] = q > 4095 ? 4095 : q]++; count++
    }
    // Where each depth ends in the list, counted from the far side.
    let at = 0; for (let i = 4095; i >= 0; i--) { at += heads[i]; heads[i] = at }
    for (let i = 0, k = 0; i < n; i++, k += P) {
      const q = b[i]; if (q === 65535) continue
      const o = --heads[q] * INST, a = m[d[k + F.row] * PH + M.flat] ? F.nx : F.vx
      out[o] = d[k]; out[o + 1] = d[k + 1]; out[o + 2] = d[k + 2]; out[o + 3] = d[k + F.size]
      out[o + 4] = d[k + a]; out[o + 5] = d[k + a + 1]; out[o + 6] = d[k + a + 2]; out[o + 7] = d[k + F.rot]
      out[o + 8] = d[k + F.age] / d[k + F.life]; out[o + 9] = d[k + F.row]; out[o + 10] = d[k + F.seed]; out[o + 11] = d[k + F.gain] * this.em[d[k + F.em] * EM + 3]
    }
    this.geo.instanceCount = this.drawn = count
    if (count) { this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, count * INST); this.inst.needsUpdate = true }
  }
}
