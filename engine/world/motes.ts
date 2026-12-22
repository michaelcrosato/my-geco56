// What drifts in the air: pollen, petals, leaves, snow, embers, fireflies. One draw call that travels with the camera.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, AdditiveBlending, ShaderMaterial, Vector3, Vector4 } from 'three'
import type { Game } from '../game'
import { Rng } from '../core/math'
import { GLOBAL_PARS, globalUniforms } from '../render/chunks'
import { GRID_GLSL, type Terrain } from './terrain'

export type MoteKind = 'pollen' | 'leaves' | 'petals' | 'snow' | 'dust' | 'fireflies' | 'embers' | 'spores' | 'mist' | 'sparkle'
/** count on a strong device, size, fall (down is minus), how much the wind carries it, how it is drawn (0 dot, 1 leaf, 2 petal, 3 glow, 4 puff), colours, box: width and height in metres */
const KINDS: Record<MoteKind, { n: number; size: [number, number]; fall: number; wind: number; form: number; colors: string[]; box: [number, number]; glow?: number; low?: number }> = {
  pollen: { n: 320, size: [0.014, 0.034], fall: -0.05, wind: 0.35, form: 0, colors: ['#fff6cc', '#ffffff', '#ffe9a0'], box: [26, 8], glow: 0.35 },
  leaves: { n: 240, size: [0.09, 0.17], fall: -0.75, wind: 0.9, form: 1, colors: ['#e0702a', '#c8431f', '#f0b040', '#a85a24'], box: [34, 13] },
  petals: { n: 420, size: [0.045, 0.085], fall: -0.5, wind: 0.9, form: 2, colors: ['#ffc4d8', '#ffe4ee', '#ff9ebf', '#ffffff'], box: [32, 11] },
  snow: { n: 900, size: [0.018, 0.045], fall: -0.85, wind: 0.6, form: 0, colors: ['#ffffff', '#eef5ff'], box: [30, 14] },
  dust: { n: 240, size: [0.012, 0.03], fall: 0.02, wind: 1.6, form: 0, colors: ['#f4d7a0', '#e8c48a', '#fff0d0'], box: [30, 6] },
  fireflies: { n: 90, size: [0.05, 0.09], fall: 0, wind: 0.08, form: 3, colors: ['#d8ff5a', '#a8ff6a', '#ffe86a'], box: [34, 3.4], glow: 3.2, low: 1 },
  embers: { n: 260, size: [0.018, 0.05], fall: 0.7, wind: 0.8, form: 3, colors: ['#ff7a1a', '#ffb43a', '#ff4a0a'], box: [32, 11], glow: 3 },
  spores: { n: 260, size: [0.025, 0.07], fall: 0.12, wind: 0.2, form: 3, colors: ['#8affea', '#d0a0ff', '#ffa8f0', '#a8ffb0'], box: [32, 7], glow: 1.5 },
  mist: { n: 34, size: [3.2, 6.5], fall: 0, wind: 0.35, form: 4, colors: ['#c4d2dc', '#aebccc'], box: [64, 1.2], low: 1 },
  sparkle: { n: 200, size: [0.02, 0.05], fall: -0.04, wind: 0.1, form: 3, colors: ['#ffffff', '#b8c8ff', '#ffd0ff'], box: [30, 7], glow: 1.8 },
}
/** Makes the drifting things of a landscape. */
export function motes(g: Game, kind: MoteKind, terrain: Terrain): Mesh {
  const K = KINDS[kind], q = g.render.quality.name, n = Math.round(K.n * (q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1)), r = new Rng('motes'), late = q !== 'low'
  const geo = new InstancedBufferGeometry(), quad = new BufferGeometry(); void quad; geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3])
  const S = new Float32Array(n * 4), C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { S.set([r.next(), r.next(), r.next(), r.next()], i * 4); const c = new Color(r.pick(K.colors)); C.set([c.r, c.g, c.b], i * 3) }
  geo.setAttribute('iSeed', new InstancedBufferAttribute(S, 4)); geo.setAttribute('iCol', new InstancedBufferAttribute(C, 3)); geo.instanceCount = n
  const m = new ShaderMaterial({
    name: 'motes', transparent: true, depthWrite: false, side: DoubleSide, blending: K.form === 3 ? AdditiveBlending : NormalBlending, defines: { FORM: K.form, ...(K.low ? { HUG: 1 } : {}), ...(late && K.form === 4 ? { SOFT: 1 } : {}) },
    uniforms: { ...globalUniforms(), ...terrain.uniforms, ...(late ? g.render.pipeline.lateUniforms : {}), uBoxM: { value: new Vector3(K.box[0], K.box[1], K.box[0]) }, uSizeM: { value: new Vector4(K.size[0], K.size[1], K.fall, K.wind) }, uGlowM: { value: K.glow ?? 0 }, uEnv: { value: null }, uEnvLod: { value: 5 } },
    vertexShader: GRID_GLSL + /* glsl */`uniform float gTime; uniform vec4 gWind; uniform vec3 uBoxM; uniform vec4 uSizeM; attribute vec4 iSeed; attribute vec3 iCol; varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vTurn;
void main() { vec4 s = iSeed; float t = gTime; vec3 go = vec3( gWind.x, 0.0, gWind.y ) * uSizeM.w * gWind.z * ( 0.6 + 0.8 * s.w ); go.y = uSizeM.z * ( 0.6 + 0.8 * s.x );
  vec3 c = cameraPosition + vec3( 0.0, uBoxM.y * 0.22, 0.0 ), p = s.xyz * uBoxM * 7.0 + go * t; p.x += sin( t * ( 0.5 + s.y ) + s.z * 40.0 ) * 0.5; p.z += cos( t * ( 0.4 + s.x ) + s.w * 40.0 ) * 0.5; p.y += sin( t * ( 0.7 + s.z ) + s.x * 40.0 ) * 0.22;
  p = mod( p - c, uBoxM ) - uBoxM * 0.5 + c; float gy = groundY( p.xz );
  #ifdef HUG
    p.y = gy + ( 0.12 + 0.88 * fract( s.y * 3.7 + s.x ) ) * uBoxM.y;
  #endif
  vec3 d = ( p - cameraPosition ) / uBoxM * 2.0; float edge = 1.0 - smoothstep( 0.72, 1.0, max( abs( d.x ), abs( d.z ) ) ), size = mix( uSizeM.x, uSizeM.y, s.w ), a = edge * step( gy, p.y + size );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); vec2 q = position.xy; vTurn = 1.0;
  #if FORM == 1 || FORM == 2
    float w = t * ( 1.5 + 2.5 * s.x ) + s.y * 40.0, v = t * ( 0.8 + 1.4 * s.z ) + s.w * 40.0; right = vec3( cos( w ), sin( v ) * 0.5, sin( w ) ); up = normalize( cross( right, vec3( sin( v ), cos( v ), 0.35 ) ) ); vTurn = 0.72 + 0.28 * abs( up.y );
  #endif
  #if FORM == 3
    a *= smoothstep( - 0.35, 0.9, sin( t * ( 0.9 + s.x * 1.7 ) + s.z * 60.0 ) );
  #endif
  #if FORM == 4
    a *= smoothstep( 3.0, 11.0, distance( p, cameraPosition ) ) * 0.17; q.y *= 0.34;
  #else
    a *= smoothstep( 0.25, 1.0, distance( p, cameraPosition ) );
  #endif
  vQ = position.xy; vC = vec4( iCol, a ); vP = p + ( right * q.x + up * q.y ) * size; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); if ( a <= 0.0 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); }`,
    fragmentShader: GLOBAL_PARS + /* glsl */`uniform float uGlowM; uniform samplerCube uEnv; uniform float uEnvLod; varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vTurn;
#ifdef SOFT
uniform highp sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNearFar;
float farOf( float d ) { return uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); }
#endif
void main() { float r = length( vQ ), a; vec3 light = textureLod( uEnv, vec3( 0.0, 1.0, 0.0 ), uEnvLod ).rgb * 0.9 + gSunColor * 0.28;
  #if FORM == 1
    float w = 0.62 * ( 1.0 - vQ.y * vQ.y ) * ( 1.0 - 0.25 * vQ.y ); a = smoothstep( w, w - 0.08, abs( vQ.x ) ); light *= vTurn * ( 0.85 + 0.2 * step( 0.0, vQ.x ) );
  #elif FORM == 2
    float w = 0.72 * sqrt( max( 0.0, 1.0 - vQ.y * vQ.y ) ) * ( 0.75 + 0.3 * vQ.y ), notch = smoothstep( 0.72, 1.0, vQ.y ) * smoothstep( 0.22, 0.0, abs( vQ.x ) ); a = smoothstep( w, w - 0.1, abs( vQ.x ) ) * ( 1.0 - notch ); light *= vTurn * ( 0.9 + 0.18 * vQ.y );
  #elif FORM == 3
    a = exp( - r * r * 5.0 ) - 0.0067; a += smoothstep( 0.32, 0.1, r ) * 0.8;
  #elif FORM == 4
    a = pow( max( 0.0, 1.0 - r ), 1.6 );
  #else
    a = smoothstep( 1.0, 0.25, r );
  #endif
  a *= vC.a; if ( a < 0.004 ) discard; vec3 c = vC.rgb * ( uGlowM > 1.0 ? vec3( uGlowM ) : light + uGlowM * ( light * 0.6 + 0.15 ) );
  #ifdef SOFT
    float sz = farOf( texture2D( tDepth, gl_FragCoord.xy / uRes ).r ), z = farOf( gl_FragCoord.z ); a *= smoothstep( 0.0, 2.2, sz - z );
  #endif
  vec4 air = gecoAir( vP, cameraPosition ); c = mix( c, uGlowM > 1.0 ? vec3( 0.0 ) : air.rgb, air.a ); gl_FragColor = vec4( c, a ); }`,
  })
  const mesh = new Mesh(geo, m); mesh.name = 'motes'; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.matrixAutoUpdate = false; mesh.userData.noCollide = true
  if (late) g.render.pipeline.late.add(mesh); else g.scene.add(mesh); return mesh
}
