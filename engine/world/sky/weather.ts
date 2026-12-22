// Everything that falls, drifts and flashes: rain with splashes, snow, ash, dust, lightning, and the small things that make air feel alive.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DepthTexture, Float32BufferAttribute, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial, NearestFilter, NormalBlending, Object3D, OrthographicCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type Material } from 'three'
import type { Game } from '../../game'
import { clamp, fxRng, Rng } from '../../core/math'
import { GLOBAL_PARS, GLOBALS } from '../../render/chunks'
import { passMaterial, u, type Painter } from './bake'

export type Mote = 'fireflies' | 'pollen' | 'leaves' | 'petals' | 'embers' | 'dust' | 'snowflakes' | 'spores' | 'ash'
type Kind = Mote | 'rain' | 'snow' | 'splash' | 'sheet' | 'grit'
interface Recipe {
  /** Most at once on 'high'. */ n: number
  /** Metres the crowd fills around the view. */ box: [number, number, number]
  /** Half its size in metres, and the least size in pixels. */ size: number; px: number
  /** Falls (or rises) at this speed, and how much of the wind it takes. */ fall: number; wind: number
  colors: [string, string]
  /** 1 adds light, 0 covers what is behind. */ glow: number
  /** Metres ahead of the camera where the crowd is centred, at most. */ ahead: number
}
const RECIPES: Record<Kind, Recipe> = {
  rain: { n: 6500, box: [24, 13, 24], size: 0.0035, px: 0.5, fall: -11, wind: 1.6, colors: ['#cfe0f0', '#ffffff'], glow: 0, ahead: 8 },
  splash: { n: 1100, box: [22, 1, 22], size: 0.05, px: 0.5, fall: 0, wind: 0, colors: ['#dfeaf5', '#ffffff'], glow: 0, ahead: 11 },
  snow: { n: 6500, box: [30, 15, 30], size: 0.021, px: 0.95, fall: -1.5, wind: 1.5, colors: ['#ffffff', '#eef4ff'], glow: 0, ahead: 10 },
  snowflakes: { n: 2000, box: [24, 12, 24], size: 0.024, px: 1, fall: -0.8, wind: 0.6, colors: ['#ffffff', '#e6f0ff'], glow: 0, ahead: 9 },
  ash: { n: 2600, box: [26, 13, 26], size: 0.022, px: 0.9, fall: -0.7, wind: 0.9, colors: ['#4a4644', '#8d8682'], glow: 0, ahead: 9 },
  grit: { n: 2600, box: [26, 11, 26], size: 0.009, px: 0.6, fall: -0.4, wind: 3.4, colors: ['#f0c890', '#c89a62'], glow: 0, ahead: 9 },
  sheet: { n: 34, box: [90, 14, 90], size: 9, px: 0, fall: 0, wind: 3.2, colors: ['#ffffff', '#ffffff'], glow: 0, ahead: 20 },
  dust: { n: 1500, box: [15, 8, 15], size: 0.0085, px: 0.75, fall: 0.03, wind: 0.12, colors: ['#ffe9c4', '#ffffff'], glow: 1, ahead: 6 },
  pollen: { n: 1100, box: [20, 9, 20], size: 0.021, px: 1, fall: 0.06, wind: 0.35, colors: ['#fff3c0', '#ffffff'], glow: 1, ahead: 8 },
  fireflies: { n: 420, box: [30, 4.5, 30], size: 0.13, px: 3, fall: 0, wind: 0, colors: ['#d8ff6a', '#ffe27a'], glow: 1, ahead: 11 },
  spores: { n: 800, box: [24, 10, 24], size: 0.06, px: 2, fall: 0.14, wind: 0.15, colors: ['#6affd8', '#8fb0ff'], glow: 1, ahead: 9 },
  embers: { n: 620, box: [24, 11, 24], size: 0.018, px: 1.1, fall: 1.1, wind: 0.8, colors: ['#ff5a14', '#ffc04a'], glow: 1, ahead: 9 },
  leaves: { n: 420, box: [28, 12, 28], size: 0.1, px: 0, fall: -0.9, wind: 1, colors: ['#c4552a', '#e6a93a'], glow: 0, ahead: 10 },
  petals: { n: 900, box: [24, 11, 24], size: 0.05, px: 0, fall: -0.6, wind: 0.9, colors: ['#ffb7d2', '#fff0f5'], glow: 0, ahead: 9 },
}
const VERT = /* glsl */`
attribute vec4 seed; varying vec2 vQ; varying vec4 vCol; varying float vZ; varying vec2 vS;
uniform vec3 uBox, uMove, uVel, uA, uB; uniform vec4 uLook; /* size, least pixels, ahead, metres per pixel at 1 m */ uniform float uAmount;
uniform vec4 gWind; ${GLOBAL_PARS}
mat3 turn( vec3 a ) { vec3 s = sin( a ), c = cos( a ); return mat3( c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y ); }
void main() {
  vQ = position.xy; vS = seed.xy; vec3 fwd = -vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] ), mid = cameraPosition + fwd * uLook.z; float t = gTime, vary = 0.75 + 0.5 * seed.w;
  #ifdef LOW
    mid.y = min( mid.y, cameraPosition.y ) - uBox.y * 0.12;
  #endif
  vec3 f = fract( seed.xyz + ( uMove * vary - mid ) / uBox ), p = mid + uBox * ( f - 0.5 ), edge = abs( f - 0.5 ) * 2.0;
  float a = ( 1.0 - smoothstep( 0.8, 1.0, max( edge.x, edge.z ) ) ) * ( 1.0 - smoothstep( 0.85, 1.0, edge.y ) ) * step( fract( seed.w * 7.31 ), uAmount );
  #ifdef SPLASH
    // each lives a moment on whatever is highest under it, then moves on
    float life = t * ( 2.4 + seed.w ) + seed.x * 17.0, k = fract( life ), turnN = floor( life ); p.xz = mid.xz + uBox.xz * ( fract( seed.xy * 1.7 + fract( turnN * vec2( 0.7548, 0.5698 ) ) - mid.xz / uBox.xz ) - 0.5 );
    p.y = gRoofBox.w + gecoRoof( p.xz ).b; a *= ( 1.0 - k ) * step( 0.5, gecoRim( p.xz ) ); vS = vec2( k, seed.y );
  #else
    if ( gecoOpen( p ) < 0.5 ) a = 0.0;
  #endif
  #ifdef FLOAT
    p += vec3( sin( t * ( 0.5 + seed.x ) + seed.y * 40.0 ), 0.6 * sin( t * ( 0.7 + seed.y * 0.6 ) + seed.z * 50.0 ), cos( t * ( 0.45 + seed.z ) + seed.x * 60.0 ) ) * FLOAT;
  #endif
  vec3 to = p - cameraPosition; float dist = max( length( to ), 0.01 ), w = max( uLook.x * ( 0.6 + 0.8 * seed.w ), dist * uLook.w * uLook.y ); a *= min( 1.0, pow( uLook.x / w, 1.4 ) + SEEN );
  vec3 day = texture2D( gAirMap, vec2( 0.5 ) ).rgb * 0.5 + gecoAirColor( to / dist ) * 0.5, sun = gSunColor * 0.318; vec3 col = mix( uA, uB, fract( seed.x * 13.7 ) );
  vec3 right = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), up = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] ), q;
  #if defined( STREAK )
    vec3 along = normalize( uVel * vec3( vary, 1.0, vary ) ), side = normalize( cross( along, to ) ); float len = max( w, length( uVel ) * STREAK * ( 0.6 + 0.8 * seed.w ) ); q = p + side * position.x * w + along * position.y * len;
    #ifdef ROUND
      a *= mix( 1.0, sqrt( w / len ), LIT * 0.85 * smoothstep( 9.0, 2.0, dist ) ); // close by, speed spreads a flake out and makes it fainter
    #endif
  #elif defined( SPIN )
    mat3 R = turn( vec3( t * ( 0.8 + 1.7 * seed.x ) + seed.y * 6.3, t * ( 0.5 + seed.z ) + seed.x * 6.3, t * ( 1.1 + seed.y ) + seed.w * 6.3 ) ); q = p + R * vec3( position.xy * w * vec2( 0.62, 1.0 ), 0.12 * w * position.y * position.y );
    float nl = dot( R[ 2 ], gSunDir ); col *= day * 1.1 + sun * ( 0.25 + 0.75 * abs( nl ) ); 
  #elif defined( SPLASH )
    q = p + right * position.x * w * ( 0.5 + 1.3 * k ) + vec3( 0.0, 1.0, 0.0 ) * ( position.y + 0.8 ) * w * 0.9;
  #else
    q = p + ( right * position.x + up * position.y ) * w;
  #endif
  vec4 air = gecoAir( p, cameraPosition );
  TINT
  #ifdef STREAK
    a *= smoothstep( 0.7, 2.4, dist );
  #else
    a *= smoothstep( 0.25, 0.9, dist );
  #endif
  vCol = vec4( mix( col, air.rgb, LIT * air.a ), a * ( 1.0 - ( 1.0 - LIT * 0.5 ) * air.a ) );
  vec4 mv = viewMatrix * vec4( q, 1.0 ); vZ = -mv.z; gl_Position = projectionMatrix * mv; if ( a < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
}`
const TINTS: Record<Kind, string> = {
  rain: 'col *= day * 1.25 + sun * 0.12; a *= 0.42;', splash: 'col *= day * 1.4 + sun * 0.15; a *= 0.7;',
  snow: 'col *= day * 1.5 + sun * 0.5;', snowflakes: 'col *= day * 1.5 + sun * 0.5;', grit: 'col *= day * 1.2 + sun * 0.3; a *= 0.75;', ash: 'col *= day * 1.3 + sun * 0.4; if ( seed.x > 0.965 ) col = vec3( 5.0, 1.3, 0.25 ) * ( 0.6 + 0.4 * sin( t * 9.0 + seed.y * 90.0 ) );',
  sheet: 'col = air.rgb * ( 1.0 + 0.16 * seed.y ); a *= 0.42;',
  dust: 'float ph = pow( max( dot( to / dist, gSunDir ), 0.0 ), 5.0 ); col *= sun * ( 0.10 + 1.5 * ph ) + day * 0.12; a *= 0.75 + 0.25 * sin( t * 1.3 + seed.x * 70.0 );',
  pollen: 'float ph = pow( max( dot( to / dist, gSunDir ), 0.0 ), 3.0 ); col *= sun * ( 0.3 + 1.2 * ph ) + day * 0.35;',
  fireflies: 'float bl = smoothstep( 0.1, 0.9, sin( t * ( 0.8 + 1.3 * seed.w ) + seed.x * 90.0 ) ); a *= bl; col *= 2.6;', spores: 'col *= 1.1 * ( 0.65 + 0.35 * sin( t * 1.7 + seed.x * 80.0 ) );',
  embers: 'col *= 5.5 * ( 0.55 + 0.45 * sin( t * ( 5.0 + 7.0 * seed.w ) + seed.x * 80.0 ) );', leaves: '', petals: '',
}
const DEFINES: Record<Kind, Record<string, any>> = {
  rain: { STREAK: 0.028, SEEN: 0.1 }, splash: { SPLASH: 1, SEEN: 0.2 }, snow: { FLOAT: 0.22, STREAK: 0.012, ROUND: 1, SEEN: 0.35 }, snowflakes: { FLOAT: 0.35, SEEN: 0.35 }, ash: { FLOAT: 0.3, SEEN: 0.3 }, grit: { FLOAT: 0.3, STREAK: 0.016, ROUND: 1, SEEN: 0.3 }, sheet: { SHEET: 1, SEEN: '1.0', LOW: 1 },
  dust: { FLOAT: 0.35, SEEN: 0.25 }, pollen: { FLOAT: 0.6, SEEN: 0.3 }, fireflies: { FLOAT: 1.3, SEEN: '1.0', GLOW: 1, LOW: 1 }, spores: { FLOAT: 0.7, SEEN: 0.6, GLOW: 1 }, embers: { FLOAT: 0.4, SEEN: 0.6, STREAK: 0.012, ROUND: 1 }, leaves: { FLOAT: 0.7, SPIN: 1, SEEN: '1.0', LEAF: 1 }, petals: { FLOAT: 0.6, SPIN: 1, SEEN: '1.0', PETAL: 1 },
}
const FRAG = /* glsl */`varying vec2 vQ; varying vec4 vCol; varying float vZ; varying vec2 vS; uniform highp sampler2D tDepth; uniform vec2 uRes, uNearFar; uniform sampler2D gCloudMap; uniform float gTime;
void main() { float r = length( vQ ), a;
  #if defined( SHEET )
    float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); vec2 n = texture2D( gCloudMap, vQ * 0.23 + vS * 5.0 + vec2( gTime * 0.006, 0.0 ) ).gb;
    a = smoothstep( 1.0, 0.15, r ) * smoothstep( 0.25, 0.75, n.x * 0.75 + n.y * 0.25 ) * clamp( ( z - vZ ) * 0.22, 0.0, 1.0 ) * smoothstep( 2.0, 9.0, vZ );
  #elif defined( SPLASH )
    float k = vS.x, up = 2.6 * k * ( 1.2 - k ); vec2 q = vec2( vQ.x, vQ.y + 0.8 ); float ring = abs( length( q * vec2( 1.0, 3.0 ) ) - ( 0.25 + 0.6 * k ) );
    float crown = abs( abs( q.x ) - ( 0.12 + 0.35 * k ) * ( 0.6 + 0.5 * q.y ) ); a = smoothstep( 0.14, 0.0, ring ) * 0.55 + smoothstep( 0.1, 0.0, crown ) * smoothstep( up, up * 0.3, q.y ) * smoothstep( 0.0, 0.1, q.y ) + smoothstep( 0.09, 0.0, length( q - vec2( ( vS.y - 0.5 ) * 0.5, up * 1.25 ) ) );
  #elif defined( STREAK ) && ! defined( ROUND )
    a = ( 1.0 - vQ.x * vQ.x ) * smoothstep( 1.0, 0.4, abs( vQ.y ) );
  #elif defined( LEAF )
    vec2 q = vQ; float w = 0.62 * sqrt( max( 0.0, 1.0 - q.y * q.y ) ) * ( 1.0 - 0.28 * q.y ); a = smoothstep( w, w - 0.12, abs( q.x ) ) * ( 1.0 - 0.3 * smoothstep( 0.07, 0.0, abs( q.x ) ) ); if ( a < 0.3 ) discard;
  #elif defined( PETAL )
    vec2 q = vQ; float w = 0.85 * sqrt( max( 0.0, 1.0 - q.y * q.y ) ) * ( 0.65 + 0.35 * q.y ); a = smoothstep( w, w - 0.1, abs( q.x ) ) * smoothstep( 0.72, 0.8, 1.0 - max( 0.0, q.y - 0.7 ) * ( 1.0 - smoothstep( 0.0, 0.25, abs( q.x ) ) ) ); if ( a < 0.3 ) discard;
  #elif defined( GLOW )
    a = smoothstep( 1.0, 0.0, r ); a = a * a * a * 0.3 + smoothstep( 0.24, 0.08, r );
  #else
    a = smoothstep( 1.0, 0.25, r );
  #endif
  a = clamp( a, 0.0, 1.0 ) * vCol.a; gl_FragColor = vec4( vCol.rgb, a ); }` // clamped: at the rim of a multisampled quad vQ may lie a little outside

let crowd: { corners: BufferAttribute; index: BufferAttribute; seeds: InstancedBufferAttribute } | undefined
/** One kind of small thing filling the air around every camera. */
class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private move = new Vector3(); amount = 0; /** Where a mote's amount is heading. */ want = -1; readonly r: Recipe
  constructor(readonly g: Game, readonly kind: Kind, share: number) {
    if (!crowd) { const r = new Rng('swarm'), s = new Float32Array(6500 * 4); for (let i = 0; i < s.length; i++) s[i] = r.next(); crowd = { corners: new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3), index: new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), seeds: new InstancedBufferAttribute(s, 4) } }
    const r = this.r = RECIPES[kind], geo = new InstancedBufferGeometry(); geo.setAttribute('position', crowd.corners); geo.setIndex(crowd.index); geo.setAttribute('seed', crowd.seeds); geo.instanceCount = Math.ceil(r.n * share)
    const L = g.render.pipeline.lateUniforms, m = new ShaderMaterial({ name: kind, vertexShader: VERT.replace('TINT', TINTS[kind]), fragmentShader: FRAG, defines: { LIT: r.glow ? '0.0' : '1.0', ...DEFINES[kind] }, transparent: true, depthWrite: false, blending: r.glow ? AdditiveBlending : NormalBlending, side: 2,
      uniforms: { uBox: u(new Vector3(...r.box)), uMove: u(this.move), uVel: u(new Vector3()), uA: u(new Color(r.colors[0])), uB: u(new Color(r.colors[1])), uLook: u(new Vector4(r.size, r.px, r.ahead, 0.001)), uAmount: u(0), tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar } })
    this.mesh = new Mesh(geo, m); this.mesh.frustumCulled = false; this.mesh.name = kind; this.mesh.renderOrder = kind === 'sheet' ? 40 : 50; this.mesh.userData.noCollide = true; g.render.pipeline.late.add(this.mesh)
  }
  color(c: Color | null) { const x = this.mesh.material.uniforms; if (c) { x.uA.value.copy(c); x.uB.value.copy(c).lerp(new Color(1, 1, 1), 0.35) } else { x.uA.value.set(this.r.colors[0]); x.uB.value.set(this.r.colors[1]) } }
  frame(dt: number, wind: Vector3, pull = 1) {
    const x = this.mesh.material.uniforms, v = x.uVel.value as Vector3, rig = this.g.render.rigs[0], cam = rig.three; if (this.want >= 0) this.amount += clamp(this.want - this.amount, -dt * 0.4, dt * 0.4); this.mesh.visible = this.amount > 0.002; if (!this.mesh.visible) return
    v.copy(wind).multiplyScalar(this.r.wind); v.y = this.r.fall * pull; this.move.addScaledVector(v, dt); x.uAmount.value = this.amount
    x.uLook.value.z = Math.min(this.r.ahead, Math.max(1, rig.focus)); if (rig.focus > 18) { const k = rig.focus / 14; x.uBox.value.set(this.r.box[0] * k, this.r.box[1] * k, this.r.box[2] * k); x.uLook.value.z = rig.focus * 0.8 } else x.uBox.value.set(...this.r.box)
    x.uLook.value.w = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(300, this.g.render.height * this.g.render.gl.getPixelRatio()) / 1
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

const REACH = 96
/** Looks straight down on the land around the camera and remembers how high everything reaches: roofs keep things dry, and trees and walls keep out light from the sky. */
export class Roof {
  private top: WebGLRenderTarget; private hard: WebGLRenderTarget; private soft: WebGLRenderTarget[]; private cam = new OrthographicCamera(-REACH / 2, REACH / 2, REACH / 2, -REACH / 2, 0, 200); private flat: Material = new MeshBasicMaterial({ colorWrite: false, side: 2 }); private at = new Vector3(1e9, 0, 0); private age = 9; private runs = 0; private blur: ShaderMaterial
  constructor(readonly g: Game, readonly paint: Painter, size = 256) {
    const map = () => { const t = new WebGLRenderTarget(size, size), d = t.depthTexture = new DepthTexture(size, size, UnsignedIntType); d.minFilter = d.magFilter = NearestFilter; return t }; this.top = map(); this.hard = map(); this.cam.up.set(0, 0, -1)
    this.soft = [0, 1].map(() => new WebGLRenderTarget(size, size, { type: HalfFloatType, depthBuffer: false }))
    this.blur = passMaterial('roof', /* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tMap, tHard; uniform vec2 uStep; uniform float uFirst;
float height( sampler2D t, vec2 q ) { float d = textureLod( t, q, 0.0 ).r; return d > 0.999 ? -40.0 : 90.0 - d * 200.0; }
float roof( vec2 q ) { float h = 1e3; for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) h = min( h, height( tHard, q + vec2( x, y ) * uStep.x ) ); return h; } // thin things are no roof
vec2 at( vec2 q ) { if ( uFirst < 0.5 ) return textureLod( tMap, q, 0.0 ).rg; float h = height( tMap, q ); return vec2( h, h * h ); }
void main() { vec2 s = at( vUv ); float w = 1.0; for ( int i = 1; i < 8; i ++ ) { float g = exp( -float( i * i ) / 26.0 ); s += ( at( vUv + uStep * float( i ) ) + at( vUv - uStep * float( i ) ) ) * g; w += 2.0 * g; } o = vec4( s / w, uFirst > 0.5 ? roof( vUv ) : textureLod( tMap, vUv, 0.0 ).b, 1.0 ); }`, { tMap: u<any>(null), tHard: u<any>(null), uStep: u(new Vector2()), uFirst: u(1) })
  }
  frame(dt: number) {
    this.age += dt; const rig = this.g.render.rigs[0], p = _a.copy(rig.three.position).addScaledVector(rig.three.getWorldDirection(_b), Math.min(24, rig.focus)); p.x = Math.round(p.x / 6) * 6; p.z = Math.round(p.z / 6) * 6
    if (this.age < 0.35 || (this.age < 3 && this.runs > 3 && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 11 && Math.abs(p.y - this.at.y) < 25)) return
    this.age = 0; this.runs++; this.at.copy(p); const { gl } = this.g.render, scene = this.g.scene, cam = this.cam; cam.position.set(p.x, p.y + 90, p.z); cam.lookAt(p.x, p.y, p.z); cam.updateMatrixWorld()
    // Only what stands still: things that move would leave a dark patch behind. Leaves darken the ground below them but let rain and snow through.
    const hidden: Object3D[] = [], leaves: Object3D[] = [], hide = (o: Object3D) => { if (o.visible) { o.visible = false; hidden.push(o) } }
    for (const e of this.g.entities) if ((e.body && e.body.kind !== 'static') || e.vel.lengthSq() > 0) hide(e._ob)
    scene.traverseVisible((o: any) => {
      if (!o.isMesh) { if (o.isPoints || o.isLine || o.isSprite) hidden.push(o); return }
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (o.userData.noRoof || o.isSkinnedMesh || m?.transparent || m?.isShaderMaterial || (o.isInstancedMesh && (!o.castShadow || (!o.frustumCulled && o.name.startsWith('batch:'))))) hidden.push(o); else if (m?.alphaTest > 0 || m?.alphaToCoverage) leaves.push(o)
    }); for (const o of hidden) o.visible = false
    const old = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, om = scene.overrideMaterial; scene.overrideMaterial = this.flat; gl.shadowMap.autoUpdate = false
    for (const t of [this.hard, this.top]) { if (t === this.hard) for (const o of leaves) o.visible = false; gl.setRenderTarget(t); gl.clear(); gl.render(scene, cam); for (const o of leaves) o.visible = true; if (!leaves.length) break }
    gl.setRenderTarget(old); gl.shadowMap.autoUpdate = auto; scene.overrideMaterial = om; for (const o of hidden) o.visible = true
    const x = this.blur.uniforms, n = this.top.width; x.tHard.value = this.hard.depthTexture; x.tMap.value = (leaves.length ? this.top : this.hard).depthTexture; x.uFirst.value = 1; x.uStep.value.set(1 / n, 0); this.paint.run(this.blur, this.soft[0]); x.tMap.value = this.soft[0].texture; x.uFirst.value = 0; x.uStep.value.set(0, 1 / n); this.paint.run(this.blur, this.soft[1])
    GLOBALS.gRoof.value = this.soft[1].texture; GLOBALS.gRoofBox.value.set(p.x, p.z, 1 / REACH, p.y); GLOBALS.gShade.value.x = 1
  }
  dispose() { for (const t of [this.top, this.hard, ...this.soft]) { t.depthTexture?.dispose(); t.dispose() } this.flat.dispose(); this.blur.dispose(); GLOBALS.gShade.value.x = 0 }
}

/** A branching stroke of lightning: ribbons that bend with the stroke, a white core in a wide glow. */
class Bolt {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>; private life = 0; private points: number[][] = []
  constructor(readonly g: Game) {
    const geo = new BufferGeometry(), n = 600; for (const k of ['position', 'before', 'after', 'look']) geo.setAttribute(k, new Float32BufferAttribute(new Float32Array(n * 2 * 3), 3)); geo.setIndex(new BufferAttribute(new Uint16Array(n * 6), 1))
    this.mesh = new Mesh(geo, new ShaderMaterial({ name: 'lightning', transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, uniforms: { uOn: u(0) },
      vertexShader: /* glsl */`attribute vec3 before, after, look; varying vec2 vK; void main() { vec4 a = viewMatrix * vec4( before, 1.0 ), b = viewMatrix * vec4( after, 1.0 ), m = viewMatrix * vec4( position, 1.0 ); vec2 d = normalize( b.xy / max( -b.z, 0.1 ) - a.xy / max( -a.z, 0.1 ) + 1e-6 ); m.xy += vec2( -d.y, d.x ) * look.x * max( 1.4 * look.y, -m.z * 0.012 * ( 0.35 + 0.65 * look.y ) ); vK = look.xy; gl_Position = projectionMatrix * m; }`,
      fragmentShader: /* glsl */`varying vec2 vK; uniform float uOn; void main() { float x = abs( vK.x ), c = smoothstep( 0.16, 0.05, x ) * 22.0 * ( 0.3 + 0.7 * vK.y ) + pow( 1.0 - x, 3.0 ) * 0.9 * vK.y; gl_FragColor = vec4( vec3( 0.72, 0.8, 1.0 ) * c * uOn, 1.0 ); }` }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 30; g.render.pipeline.late.add(this.mesh)
  }
  strike(at: Vector3, high: number) {
    const A = this.mesh.geometry.attributes, get = (k: string) => A[k].array as Float32Array, pos = get('position'), pre = get('before'), post = get('after'), look = get('look'), index = this.mesh.geometry.index!.array as Uint16Array, r = fxRng; let n = 0, m = 0
    const line = (a: Vector3, b: Vector3, width: number, depth: number) => {
      const pts = [a.clone(), b.clone()]; for (let l = 0, amp = a.distanceTo(b) * 0.15; l < (depth ? 4 : 6); l++, amp *= 0.5) for (let i = pts.length - 1; i > 0; i--) pts.splice(i, 0, pts[i].clone().add(pts[i - 1]).multiplyScalar(0.5).add(new Vector3(r.range(-amp, amp), r.range(-amp, amp) * 0.35, r.range(-amp, amp))))
      if (n + pts.length > 600) return
      pts.forEach((p, i) => { for (const s of [-1, 1]) { const j = (n * 2 + (s > 0 ? 1 : 0)) * 3; p.toArray(pos, j); pts[Math.max(0, i - 1)].toArray(pre, j); pts[Math.min(pts.length - 1, i + 1)].toArray(post, j); look[j] = s; look[j + 1] = width * (1 - (depth ? 0.8 : 0.35) * i / pts.length) } if (i) { const q = n * 2; index.set([q - 2, q - 1, q, q, q - 1, q + 1], m); m += 6 } n++ })
      if (depth < 2) for (let i = 3; i < pts.length - 4; i++) if (r.chance(depth ? 0.08 : 0.13)) { const d = pts[i].clone().sub(a).normalize(), len = a.distanceTo(b) * r.range(0.15, 0.42) * (1 - i / pts.length * 0.5); line(pts[i], pts[i].clone().addScaledVector(d, len * 0.6).add(new Vector3(r.range(-len, len) * 0.7, -len * 0.35, r.range(-len, len) * 0.7)), width * 0.42, depth + 1) }
    }
    line(new Vector3(at.x + r.range(-0.35, 0.35) * high, at.y + high, at.z + r.range(-0.35, 0.35) * high), at, 1, 0); this.mesh.geometry.setDrawRange(0, m); for (const k of Object.keys(A)) A[k].needsUpdate = true; this.mesh.geometry.index!.needsUpdate = true
    this.life = 0.36; this.mesh.visible = true
  }
  frame(dt: number) { if (!this.mesh.visible) return; this.life -= dt; this.mesh.material.uniforms.uOn.value = this.life > 0.24 ? 1 : Math.max(0, this.life / 0.24) * (0.55 + 0.45 * Math.sin(this.life * 95)); if (this.life <= 0) this.mesh.visible = false }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

const _a = new Vector3(), _b = new Vector3()
/** What is in the air now, 0..1 each. */
export interface Falling { rain: number; snow: number; ash: number; dust: number; mist: number }
export class WeatherView {
  private swarms = new Map<Kind, Swarm>(); private roof?: Roof; private bolt?: Bolt; private wind = new Vector3(); /** Brightness of a flash right now. */ flash = 0; private flicker = 0
  constructor(readonly g: Game) {}
  private swarm(k: Kind) { let s = this.swarms.get(k); if (!s) this.swarms.set(k, s = new Swarm(this.g, k, clamp(0.35 + 0.65 * this.g.render.quality.grass, 0.3, 1.3) * (this.g.render.quality.name === 'low' ? 0.6 : 1))); return s }
  /** Small drifting things. They appear at once in a new scene and slowly later on. */
  motes(list: { kind: Mote; amount: number; color: Color | null }[], now: boolean) {
    for (const s of this.swarms.values()) if (s.want >= 0) s.want = 0
    for (const m of list) { const s = this.swarm(m.kind); s.want = Math.min(1, m.amount); if (now) s.amount = s.want; s.color(m.color) }
  }
  strike(at: Vector3, high: number) { (this.bolt ??= new Bolt(this.g)).strike(at, high); this.flash = 1; this.flicker = 0 }
  frame(dt: number, f: Falling, roofs: boolean, paint: Painter) {
    const w = GLOBALS.gWind.value; this.wind.set(w.x * w.z * 2.2, 0, w.y * w.z * 2.2)
    if (roofs) (this.roof ??= new Roof(this.g, paint)).frame(dt); else if (this.roof) { this.roof.dispose(); this.roof = undefined }
    const set = (k: Kind, a: number) => { if (a > 0.002 || this.swarms.has(k)) this.swarm(k).amount = a }
    set('rain', f.rain); set('splash', f.rain); set('snow', f.snow); if (f.ash > 0.002 && !(this.swarms.get('ash')?.want! >= 0)) set('ash', f.ash); set('sheet', Math.max(f.dust, f.mist)); set('grit', f.dust); GLOBALS.gRain.value = clamp(f.rain * 1.5)
    for (const s of this.swarms.values()) s.frame(dt, this.wind, s.kind === 'rain' ? 0.8 + 0.4 * f.rain : 1)
    this.bolt?.frame(dt); this.flicker += dt; if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.6) * (Math.sin(this.flicker * 70) > -0.4 ? 1 : 0.86)
  }
  dispose() { for (const s of this.swarms.values()) s.dispose(); this.roof?.dispose(); this.bolt?.dispose(); GLOBALS.gRain.value = 0 }
}
