// Deep space: clouds of gas with colours of their own, a near star, a black hole, a belt of rocks, and dust that shows how fast you fly.
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, PerspectiveCamera, Points, ShaderMaterial, Vector3, type Data3DTexture, type Texture } from 'three'
import { check, fail, pickNamed } from '../../core/errors'
import { Rng, toColor, type Tint } from '../../core/math'

export type SpaceName = 'ember' | 'lagoon' | 'orchid' | 'abyss' | 'aurora' | 'forge' | 'frost' | 'dusk'
export interface StarOptions {
  /** How wide it looks, in radians. Default 0.22; the real sun is 0.01. */
  size?: number
  color?: Tint
  /** Where it stands, in radians: 0 is along +Z. All light comes from there. */
  yaw?: number
  /** How high, in radians. */
  pitch?: number
}
export interface HoleOptions {
  /** How wide its shadow looks, in radians. Default 0.16; the glowing disc is five times as wide. */
  size?: number
  /** Colour of the disc of hot gas. */
  color?: Tint
  /** Where it stands, in radians: 0 is along +Z. */
  yaw?: number
  /** How high, in radians. */
  pitch?: number
  /** How far its disc is tipped, in radians. Default 0.2: seen almost from the edge. */
  tilt?: number
}
export interface SpaceOptions {
  /** A ready-made sky to start from. Without one, the seed picks one for you. */
  name?: SpaceName
  /** One to three colours of the gas: the wide clouds, their other half, and the hot folds. */
  gas?: Tint | Tint[]
  /** How much of the sky the gas fills, 0 to 1. Default 0.5. */
  density?: number
  /** Dark lanes of dust in front of it, 0 to 1. Default 0.5. */
  dust?: number
  /** Brightness of the gas; 1 is normal. */
  glow?: number
  /** A star so near that it shows a disc and flares. It becomes the sun of the scene. */
  star?: boolean | StarOptions
  /** A black hole that bends the sky around it. */
  hole?: boolean | HoleOptions
  /** A belt of far rocks across the sky. Rocks to fly between: g.asteroids. */
  belt?: boolean
  /** Specks that rush past and show how fast you fly: 1 is normal, 0 none. */
  specks?: number
  /** Another number, other clouds. Default the seed of the game. */
  seed?: number | string
}
type Look = Required<Pick<SpaceOptions, 'density' | 'dust' | 'glow'>> & { gas: string[]; star: string; /** Light of the sun. */ light: string }
export const SKIES: Record<SpaceName, Look> = {
  ember: { gas: ['#a3160c', '#ff6a1f', '#ffd9a0'], density: 0.6, dust: 0.75, glow: 1, star: '#ff9a4a', light: '#ffe2c4' },
  lagoon: { gas: ['#0a5c78', '#1fd1b0', '#fff0c2'], density: 0.55, dust: 0.55, glow: 0.95, star: '#fff3d6', light: '#fff4e4' },
  orchid: { gas: ['#5a1a9c', '#ff3f9a', '#ffd0ee'], density: 0.6, dust: 0.6, glow: 1, star: '#ffc6ee', light: '#ffe8f4' },
  abyss: { gas: ['#0b2a86', '#1c74e8', '#b4e4ff'], density: 0.45, dust: 0.7, glow: 0.9, star: '#a9d0ff', light: '#e6f0ff' },
  aurora: { gas: ['#0a7a4a', '#4b3cf0', '#c4ffd6'], density: 0.5, dust: 0.4, glow: 0.95, star: '#e4fff0', light: '#f2fff4' },
  forge: { gas: ['#7a1230', '#d8952a', '#fff0b0'], density: 0.7, dust: 0.95, glow: 1.1, star: '#ffd27a', light: '#ffeccc' },
  frost: { gas: ['#38537c', '#9cc6e8', '#ffffff'], density: 0.4, dust: 0.45, glow: 0.8, star: '#e8f4ff', light: '#f0f6ff' },
  dusk: { gas: ['#1b2f7a', '#e0562f', '#ffd6b0'], density: 0.55, dust: 0.8, glow: 1, star: '#ffb27a', light: '#ffe6d2' },
}
/** Space after names, defaults and the seed have had their say. */
export interface SpaceLook { gas: [Color, Color, Color]; density: number; dust: number; glow: number; star?: { size: number; color: Color; yaw: number; pitch: number }; hole?: Required<Omit<HoleOptions, 'color'>> & { color: Color }; belt: boolean; specks: number; light: Color; seed: string; rng: Rng }
const NAMES = Object.keys(SKIES) as SpaceName[]
/** Reads the space option of g.sky. tint is the older way to colour it. */
export function spaceLook(o: true | string | SpaceOptions, tint: Tint | undefined, seed: number | string): SpaceLook {
  const x: SpaceOptions = o === true ? {} : typeof o === 'string' ? { name: o as SpaceName } : check(o, 'SpaceOptions', 'g.sky space'), rng = new Rng(`${x.seed ?? seed}/space`)
  if (x.gas !== undefined && Array.isArray(x.gas) && (x.gas.length < 1 || x.gas.length > 3)) fail(`g.sky space: gas has ${x.gas.length} colours.`, "Give one to three: { gas: ['#0a5c78', '#1fd1b0', '#fff0c2'] }.")
  const picked = rng.pick(NAMES), L = pickNamed(SKIES, x.name ?? picked, 'space sky', 'g.sky space'), list = x.gas !== undefined ? (Array.isArray(x.gas) ? x.gas : [x.gas]) : tint !== undefined ? [tint] : L.gas
  const c = list.map((t) => toColor(t, new Color())), own = list !== L.gas, lift = (q: Color) => { const m = Math.max(q.r, q.g, q.b, 1e-3); return q.multiplyScalar(m ** -0.55) }, a = lift(c[0]), b = c[1] ? lift(c[1]) : a.clone().offsetHSL(0.045, 0, 0.06), h = c[2] ?? b.clone().lerp(new Color(1, 0.96, 0.9), 0.65)
  const S = x.star === true ? {} : x.star ? check(x.star, 'StarOptions', 'g.sky space star') : undefined, H = x.hole === true ? {} : x.hole ? check(x.hole, 'HoleOptions', 'g.sky space hole') : undefined
  return {
    gas: [a, b, h], density: x.density ?? (own ? 0.55 : L.density), dust: x.dust ?? (own ? 0.55 : L.dust), glow: x.glow ?? (own ? 1 : L.glow), belt: !!x.belt, specks: x.specks ?? 1, seed: `${x.seed ?? seed}/${x.name ?? ''}`, rng, light: S?.color !== undefined ? toColor(S.color, new Color()).lerp(new Color(1, 1, 1), 0.55) : own ? new Color('#fff2e2') : toColor(L.light, new Color()),
    star: S && { size: S.size ?? 0.22, color: toColor(S.color ?? (own ? '#ffd9a0' : L.star), new Color()), yaw: S.yaw ?? 0.95, pitch: S.pitch ?? 0.24 },
    hole: H && { size: H.size ?? 0.16, color: toColor(H.color ?? '#ffb066', new Color()), yaw: H.yaw ?? -0.2, pitch: H.pitch ?? 0.2, tilt: H.tilt ?? 0.2 },
  }
}

/** The far sky, painted once into a cube: gas lit from the star's side, dust in front of it, uncounted stars behind. Its colours are the ones it was given: only brightness is squeezed. */
export const GAS_FRAG = /* glsl */`precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform sampler3D tNoise; uniform mat3 uFace; uniform vec3 uSeed, uGas1, uGas2, uGas3, uStar; uniform vec4 uLook; // density, dust, glow, 0
float hash( vec3 p ) { p = fract( p * vec3( 443.897, 441.423, 437.195 ) ); p += dot( p, p.yzx + 19.19 ); return fract( ( p.x + p.y ) * p.z ); }
vec4 N( vec3 p, float l ) { return textureLod( tNoise, p, l ); }
void main() {
  vec3 d = normalize( uFace * vec3( vUv * 2.0 - 1.0, 1.0 ) ), pole = normalize( vec3( 0.35, 0.75, 0.5 ) + ( uSeed - 0.5 ) * 0.9 );
  float band = exp( -pow( dot( d, pole ) * 1.9, 2.0 ) ), T = 1.0, near = 0.5 + 0.5 * dot( d, uStar ); vec3 P = d * 0.52 + uSeed, sum = vec3( 0.0 );
  vec3 w = vec3( N( P * 0.6, 0.0 ).r, N( P * 0.6 + 0.33, 0.0 ).r, N( P * 0.6 + 0.71, 0.0 ).r ) - 0.5, w2 = vec3( N( P * 2.3 + w * 0.5, 0.0 ).r, N( P * 2.3 + 0.4 + w * 0.5, 0.0 ).r, N( P * 2.3 + 0.8, 0.0 ).r ) - 0.5;
  P += w * 0.2 + w2 * 0.05; vec3 toStar = ( uStar - d * dot( uStar, d ) ) * 0.045;
  float cover = mix( 0.68, 0.41, uLook.x ) - band * 0.08 - near * 0.03;
  for ( int i = 0; i < STEPS; i ++ ) {
    float k = ( float( i ) + hash( d * 71.0 ) * 0.7 ) / float( STEPS ); vec3 p = P + d * k * 0.15;
    vec4 a = N( p, 0.0 ), b = N( p * 2.9 + 0.17, 0.0 ), c = N( p * 8.3 + 0.43, 0.0 ), e = N( p * 21.0 + 0.7, 0.0 );
    float n = a.r * 0.54 + b.r * 0.28 + c.r * 0.13 + e.r * 0.07 - ( 1.0 - b.b ) * 0.05, m = N( p + toStar, 0.0 ).r * 0.54 + N( ( p + toStar * 0.6 ) * 2.9 + 0.17, 0.0 ).r * 0.28 + 0.085, lit = clamp( 0.55 + ( n - m ) * 4.6, 0.06, 1.7 );
    float dens = smoothstep( cover, cover + 0.24, n ), ridge = 1.0 - abs( 2.0 * ( b.r * 0.62 + c.r * 0.38 ) - 1.0 ), thread = pow( ridge, 11.0 ) * smoothstep( cover - 0.07, cover + 0.12, n );
    float h = smoothstep( 0.42, 0.58, N( p * 0.8 + 0.61, 0.0 ).r * 0.7 + b.r * 0.3 ), hot = smoothstep( 0.45, 1.0, dens * lit * ( 0.55 + 0.45 * near ) ); vec3 col = mix( uGas1, uGas2, h );
    sum += T * ( col * dens * ( 0.18 + lit * 0.95 ) + mix( col, uGas3, 0.5 ) * thread * lit * 0.85 + uGas3 * hot * 0.75 ) / float( STEPS );
    float dust = smoothstep( 0.52, 0.68, N( p * 1.45 + 0.27, 0.0 ).r * 0.62 + b.g * 0.2 + c.g * 0.18 + dens * 0.05 ); T *= exp( -( dust * uLook.y * 11.0 + dens * 0.7 ) * ( 1.0 - k * 0.4 ) / float( STEPS ) );
  }
  sum *= 1.75 * uLook.z * ( 0.5 + 0.8 * near * near ); float l = max( sum.r, max( sum.g, sum.b ) ); sum *= ( 0.22 + 1.1 * l ) / ( 1.0 + 1.5 * l * l ); // contrast and shoulder on brightness alone
  float grain = 0.0; vec3 g = d * 190.0; for ( int i = 0; i < 2; i ++ ) { vec3 c = floor( g ), f = fract( g ) - 0.5; float h = hash( c + uSeed * 91.0 ); grain += step( 1.0 - 0.035 - band * 0.13, h ) * smoothstep( 0.42, 0.04, length( f ) ) * ( 0.2 + fract( h * 77.0 ) ); g *= 1.73; }
  sum += mix( uGas1, uGas2, 0.5 ) * 0.006 + vec3( 1.0, 0.94, 0.88 ) * ( band * band * 0.012 * T + grain * ( 0.05 + band * 0.12 ) * ( 0.12 + 0.88 * T ) );
  o = vec4( sum, 1.0 ); }`

const AT = /* glsl */`varying vec2 vQ; varying vec3 vD; uniform vec3 uDir; uniform float uSize;
void main() { vec3 x = normalize( cross( uDir, vec3( 0.0, 1.0, 0.001 ) ) ), y = cross( x, uDir ); vQ = position.xy * REACH; vD = uDir + ( x * vQ.x + y * vQ.y ) * tan( uSize ); vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * vD, 1.0 ); gl_Position = p.w > 0.0 ? p.xyww : vec4( 2.0, 2.0, 2.0, 1.0 ); }`
const u = <T>(value: T) => ({ value })
/** A star near enough to show its face: boiling, darker at the rim, with a crown of flares. */
function starMesh(quad: BufferGeometry, noise: Data3DTexture, time: { value: number }, dir: Vector3, size: number, color: Color) {
  return new Mesh(quad, new ShaderMaterial({
    name: 'near star', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { tNoise: u(noise), gTime: time, uDir: u(dir), uSize: u(size / 2), uColor: u(color) }, vertexShader: AT.replace('REACH', '4.0'),
    fragmentShader: /* glsl */`precision highp sampler3D; varying vec2 vQ; varying vec3 vD; uniform sampler3D tNoise; uniform float gTime; uniform vec3 uColor;
void main() { float r = length( vQ ), a = atan( vQ.y, vQ.x ), px = fwidth( r ), t = gTime * 0.006; vec3 hot = mix( uColor, vec3( 1.0 ), 0.55 ), deep = uColor * uColor; vec3 col = vec3( 0.0 ); float ball = 1.0 - smoothstep( 1.0 - px * 1.5, 1.0, r );
  if ( r < 1.0 ) { float z = sqrt( 1.0 - r * r ); vec3 n = vec3( vQ, z ); vec4 g = textureLod( tNoise, n * 0.42 + t, 0.0 ), f = textureLod( tNoise, n * 1.7 + ( g.rgb - 0.5 ) * 0.2 - t * 1.7, 0.0 ); float cell = f.g * 0.55 + f.a * 0.45, spot = smoothstep( 0.4, 0.3, g.r ), k = cell * 1.5 - 0.2 - spot * 0.55; col = mix( deep * 1.2, mix( uColor * 2.6, hot * 4.6, smoothstep( 0.45, 0.95, k ) ), clamp( k, 0.0, 1.0 ) ) * ( 0.42 + 0.58 * pow( z, 0.55 ) ); col += uColor * pow( 1.0 - z, 3.0 ) * 1.7; }
  vec2 dr = normalize( vQ + 1e-5 ); vec4 f1 = textureLod( tNoise, vec3( dr * 0.62, r * 0.16 - t * 5.0 ), 0.0 ), f2 = textureLod( tNoise, vec3( dr * 1.9, r * 0.3 - t * 9.0 ), 0.0 ); float out_ = max( r - 1.0, 0.0 ), fl = f1.r * 0.6 + f2.r * 0.4, crown = exp( -out_ * ( 9.0 - 7.0 * smoothstep( 0.35, 0.7, fl ) ) ) * smoothstep( 0.3, 0.8, fl ) * 1.1, halo = exp( -out_ * 2.6 ) * 0.2 + exp( -out_ * 14.0 ) * 0.8;
  col = col * ball + ( hot * crown + uColor * halo ) * ( 1.0 - ball ) * smoothstep( 4.0, 2.2, r ); gl_FragColor = vec4( col, 1.0 ); }`,
  }))
}
/** A black hole: rays are bent on their way, so the sky swims round it and the far side of its disc stands above it. */
function holeMesh(quad: BufferGeometry, noise: Data3DTexture, space: { value: Texture | null }, time: { value: number }, dir: Vector3, o: NonNullable<SpaceLook['hole']>, steps: number) {
  return new Mesh(quad, new ShaderMaterial({
    name: 'black hole', transparent: true, depthWrite: false, uniforms: { tNoise: u(noise), tSpace: space, gTime: time, uDir: u(dir), uSize: u(o.size / 2), uColor: u(o.color), uTilt: u(o.tilt) }, defines: { STEPS: steps }, vertexShader: AT.replace('REACH', '9.0'),
    fragmentShader: /* glsl */`precision highp sampler3D; varying vec2 vQ; varying vec3 vD; uniform sampler3D tNoise; uniform samplerCube tSpace; uniform float gTime, uTilt, uSize; uniform vec3 uDir, uColor;
void main() { float edge = length( vQ ); if ( edge > 9.0 ) discard;
  vec3 bx = normalize( cross( uDir, vec3( 0.0, 1.0, 0.001 ) ) ), by = cross( bx, uDir ), n = normalize( vec3( sin( 0.35 ), cos( 0.35 ) * cos( uTilt ), -sin( uTilt ) ) );
  vec3 p = vec3( vQ * 2.6, -26.0 ), v = vec3( 0.0, 0.0, 1.0 ), light = vec3( 0.0 ); vec3 hv = cross( p, v ); float h2 = dot( hv, hv ), T = 1.0; bool gone = false; // in units of the hole's own radius; its shadow is 2.6 wide
  for ( int i = 0; i < STEPS; i ++ ) {
    float r2 = dot( p, p ), r = sqrt( r2 ), dt = clamp( r * 0.14, 0.04, 2.6 ); if ( r < 1.0 ) { gone = true; break; } if ( p.z > 26.0 ) break;
    vec3 q = p + v * dt; float s0 = dot( p, n ), s1 = dot( q, n );
    if ( s0 * s1 < 0.0 ) { vec3 c = mix( p, q, s0 / ( s0 - s1 ) ); float R = length( c ); if ( R > 2.4 && R < 13.0 ) {
      vec3 e1 = normalize( cross( n, vec3( 0.0, 0.0, 1.0 ) ) ), e2 = cross( n, e1 ); float a = atan( dot( c, e2 ), dot( c, e1 ) ), sp = gTime * 1.1 / pow( R, 1.5 ) , ca = cos( a + sp * 2.0 ), sa = sin( a + sp * 2.0 );
      vec4 g = textureLod( tNoise, vec3( ca * 0.11, sa * 0.11, R * 0.23 ), 0.0 ), f = textureLod( tNoise, vec3( ca * 0.3, sa * 0.3, R * 0.9 ), 0.0 ); float streak = 0.35 + 1.25 * smoothstep( 0.32, 0.72, g.r * 0.55 + f.r * 0.45 );
      float dens = smoothstep( 2.4, 3.3, R ) * smoothstep( 13.0, 6.5, R ) * streak, dop = dot( normalize( cross( n, c ) ), vec3( 0.0, 0.0, -1.0 ) ), beam = pow( 1.0 / ( 1.0 - 0.52 * dop / sqrt( R * 0.36 ) ), 3.2 ), heat = pow( 3.2 / R, 1.35 );
      vec3 hue = mix( uColor * uColor, mix( uColor, vec3( 1.0, 0.97, 0.92 ), clamp( heat * beam * 0.62, 0.0, 1.0 ) ), clamp( heat * 1.3, 0.0, 1.0 ) ); light += T * hue * dens * heat * beam * 2.1; T *= 1.0 - clamp( dens * 0.85, 0.0, 0.92 ); } }
    v += -1.5 * h2 * p / ( r2 * r2 * r ) * dt; p = q;
  }
  vec3 dir = normalize( vD ), bent = normalize( v ); vec3 sky = textureLod( tSpace, normalize( dir + ( bx * bent.x + by * bent.y ) * 1.0 + uDir * ( bent.z - 1.0 ) ), 0.0 ).rgb; // far off, the bending fades to nothing
  gl_FragColor = vec4( ( gone ? vec3( 0.0 ) : sky * T ) + light, smoothstep( 9.0, 6.5, edge ) ); }`,
  }))
}
/** Far rocks along a great circle, thousands of them in one draw call. */
function beltMesh(rng: Rng, sun: { value: Vector3 }, light: Color, size: { value: number }) {
  const pos: number[] = [], look: number[] = [], pole = new Vector3(rng.range(-0.3, 0.3), 1, rng.range(-0.35, -0.1)).normalize(), a = new Vector3(1, 0, 0).cross(pole).normalize(), b = pole.clone().cross(a), v = new Vector3()
  for (let i = 0; i < 5200; i++) { const t = rng.next() * 6.283, w = rng.bell() * 0.055 * (1 + 0.5 * Math.sin(t * 3 + 1)), big = rng.next() ** 14; v.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)).addScaledVector(pole, w).normalize(); pos.push(v.x, v.y, v.z); look.push(0.3 + rng.next() * 0.7, 1 + big * 9, rng.next(), rng.next()) }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('look', new Float32BufferAttribute(look, 4))
  return [g, new ShaderMaterial({
    name: 'belt', transparent: true, depthWrite: false, uniforms: { uSun: sun, uLight: u(light), uSize: size },
    vertexShader: /* glsl */`attribute vec4 look; varying vec4 vL; varying vec3 vS; uniform vec3 uSun; uniform float uSize; void main() { vec4 q = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = q.xyww; gl_PointSize = uSize * ( 1.2 + look.y ); vL = look; vS = mat3( viewMatrix ) * uSun; }`,
    fragmentShader: /* glsl */`varying vec4 vL; varying vec3 vS; uniform vec3 uLight; void main() { vec2 q = ( gl_PointCoord * 2.0 - 1.0 ) * vec2( 1.0, -1.0 ); float a = atan( q.y, q.x ), r = length( q ) * ( 1.0 + 0.2 * sin( a * 3.0 + vL.z * 9.0 ) + 0.12 * sin( a * 5.0 + vL.w * 7.0 ) ) * 1.25; if ( r > 1.0 ) discard; vec3 n = vec3( q, sqrt( max( 0.0, 1.0 - r * r ) ) ); float d = max( 0.0, dot( n, vS ) ); gl_FragColor = vec4( mix( vec3( 0.2, 0.17, 0.14 ), vec3( 0.36, 0.33, 0.3 ), vL.z ) * uLight * ( d * 1.7 + 0.09 ) * vL.x, smoothstep( 1.0, 0.8, r ) * ( vL.y > 3.0 ? 1.0 : 0.6 ) ); }`,
  })] as const
}

/** What only space has: the near star, the black hole, the belt, and specks that show speed. */
export class Deep {
  readonly root = new Object3D(); readonly holeDir = new Vector3(0, 0, 1); private parts: (Mesh | Points)[] = []; private specks?: Mesh<InstancedBufferGeometry, ShaderMaterial>; private was = new Vector3(NaN, 0, 0); private flow = new Vector3()
  private quad?: BufferGeometry
  set(L: SpaceLook | undefined, quad: BufferGeometry, o: { sun: Vector3; noise: () => Data3DTexture; space: { value: Texture | null }; time: { value: number }; size: { value: number }; steps: number; weak: boolean }) {
    this.dispose(); if (!L) return; this.quad = quad; const add = (m: Mesh | Points, order: number) => { m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = true; this.parts.push(m); this.root.add(m) }
    if (L.hole) { const h = L.hole; this.holeDir.set(Math.sin(h.yaw) * Math.cos(h.pitch), Math.sin(h.pitch), Math.cos(h.yaw) * Math.cos(h.pitch)); add(holeMesh(quad, o.noise(), o.space, o.time, this.holeDir, h, o.steps), 902) }
    if (L.star) add(starMesh(quad, o.noise(), o.time, o.sun, L.star.size, L.star.color), 902)
    if (L.belt) add(new Points(...beltMesh(new Rng(L.seed + '/belt'), { value: o.sun }, L.light, o.size)), 904)
    if (L.specks > 0) {
      const n = Math.round((o.weak ? 130 : 260) * Math.min(3, L.specks)), g = new InstancedBufferGeometry(), r = new Rng('specks'), at = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) at[i] = r.next(); g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new InstancedBufferAttribute(at, 4)); g.instanceCount = n
      const m = this.specks = new Mesh(g, new ShaderMaterial({
        name: 'space dust', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uFlow: u(this.flow), uColor: u(L.gas[2].clone().lerp(new Color(1, 1, 1), 0.5)), uBox: u(150) },
        // Each speck lives in a box that repeats around the eye, drawn as a streak along the way it passes.
        vertexShader: /* glsl */`attribute vec4 at; uniform vec3 uFlow; uniform float uBox; varying vec2 vQ; varying float vA;
void main() { vec3 p = ( fract( at.xyz - cameraPosition / uBox ) - 0.5 ) * uBox; float d = length( p ), v = length( uFlow ); vec3 dir = v > 0.5 ? uFlow / v : vec3( 0.0, 1.0, 0.0 ), side = normalize( cross( dir, p ) + 1e-5 ); float w = 0.018 + 0.03 * at.w + d * 0.0007, len = clamp( v * 0.026, w * 2.0, 7.0 );
  vA = smoothstep( 0.5, 0.36, d / uBox ) * smoothstep( 3.0, 9.0, d ) * ( 0.25 + 0.75 * at.w ) * smoothstep( 4.0, 45.0, v ) * 0.5; vQ = position.xy; p += dir * ( position.y - 0.5 ) * len + side * position.x * w; gl_Position = vA > 0.002 ? projectionMatrix * viewMatrix * vec4( cameraPosition + p, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
        fragmentShader: /* glsl */`varying vec2 vQ; varying float vA; uniform vec3 uColor; void main() { gl_FragColor = vec4( uColor * vA * ( 1.0 - vQ.x * vQ.x ) * sin( vQ.y * 3.14159 ), 1.0 ); }`,
      })); add(m, 5)
    }
  }
  /** Measures how fast the eye moves. A cut is not a flight. */
  frame(dt: number, cam: PerspectiveCamera, show: number) {
    this.root.visible = show > 0.5; if (!this.specks) return; const p = cam.position
    if (Number.isNaN(this.was.x) || p.distanceTo(this.was) > 60 || dt <= 0) this.flow.multiplyScalar(0.9); else this.flow.lerp(p.clone().sub(this.was).divideScalar(dt), 1 - Math.exp(-12 * dt)); this.was.copy(p)
  }
  dispose() { for (const m of this.parts) { m.removeFromParent(); (m.material as ShaderMaterial).dispose(); if (m.geometry !== this.quad) m.geometry.dispose() } this.parts = []; this.specks = undefined }
}
