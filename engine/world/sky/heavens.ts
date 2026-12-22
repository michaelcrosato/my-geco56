// What hangs in the sky: the dome with sun and clouds, the stars, the moon and other worlds.
import { AdditiveBlending, BufferGeometry, Color, CustomBlending, Float32BufferAttribute, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget, type Data3DTexture } from 'three'
import type { Game } from '../../game'
import { Rng, toColor, type Tint } from '../../core/math'
import { AIR_MAP_GLSL } from '../../render/chunks'
import { u, type SkyUniforms } from './bake'
import { CLOUDS_GLSL, SKY_GLSL, SKY_PARS } from './glsl'

export interface PlanetOptions {
  /** Default 'gas', a giant with bands of cloud. */
  kind?: 'gas' | 'rock' | 'ice' | 'lava' | 'earth' | 'moon'
  /** Where it hangs: the direction in radians, 0 along +Z. */
  yaw?: number
  /** How high above the horizon, in radians. */
  pitch?: number
  /** How wide it looks, in radians. The real moon is 0.01; default 0.3. */
  size?: number
  color?: Tint
  /** Rings around it, or their colour. */
  rings?: boolean | Tint
}
const KINDS = { gas: 0, rock: 1, ice: 2, lava: 3, earth: 4, moon: 5 }, COLORS: Record<string, [string, string, string]> = { gas: ['#d9b48a', '#a8674a', '#f1e2c6'], rock: ['#9a7458', '#5c4334', '#c7a586'], ice: ['#bfe0ee', '#6fa5c9', '#ffffff'], lava: ['#3a2a28', '#1a1212', '#ff5a1a'], earth: ['#164a86', '#3f6238', '#ffffff'], moon: ['#d8d4cb', '#8f8b86', '#ffffff'] }
const FAR_VERT = /* glsl */`varying vec3 vDir; void main() { vec2 p = position.xy; gl_Position = vec4( p, 1.0, 1.0 ); vDir = vec3( ( p.x + projectionMatrix[ 2 ][ 0 ] ) / projectionMatrix[ 0 ][ 0 ], ( p.y + projectionMatrix[ 2 ][ 1 ] ) / projectionMatrix[ 1 ][ 1 ], -1.0 ) * mat3( viewMatrix ); }`

/** A ball far away, with weather, craters or fire, and rings if it has them. */
class World {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>; readonly dir = new Vector3(0, 0, 1)
  constructor(readonly o: PlanetOptions, own: Heavens['own'], sky: SkyUniforms, noise: Data3DTexture, geo: BufferGeometry) {
    const kind = o.kind ?? 'gas', c = COLORS[kind].map((x) => new Color(x)); if (o.color !== undefined) { const t = toColor(o.color); c[0].copy(t); c[1].copy(t).multiplyScalar(0.45); c[2].copy(t).lerp(new Color(1, 1, 1), 0.5) }
    const ring = new Color('#cdb79a'); if (o.rings && o.rings !== true) toColor(o.rings, ring)
    this.mesh = new Mesh(geo, new ShaderMaterial({
      name: 'planet', depthWrite: false, transparent: true, premultipliedAlpha: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, defines: { KIND: KINDS[kind], ...(o.rings ? { RINGS: 1 } : {}) },
      uniforms: { ...sky, ...own, tNoise: u(noise), uDir: u(this.dir), uSize: u((o.size ?? 0.3) / 2), uSun2: u(new Vector3(1, 0, 0)), uC1: u(c[0]), uC2: u(c[1]), uC3: u(c[2]), uRing: u(ring), uShow: u(new Vector4(1, 1, 1, 0)), uSeed: u((o.yaw ?? 0) * 3.7 + (o.pitch ?? 0) * 9.1 + KINDS[kind] * 0.37) },
      vertexShader: /* glsl */`varying vec2 vQ; varying vec3 vD; uniform vec3 uDir; uniform float uSize;
void main() { vec3 x = normalize( cross( uDir, vec3( 0.0, 1.0, 0.001 ) ) ), y = cross( x, uDir ); float k = MARGIN; vQ = position.xy * k; vD = uDir + ( x * vQ.x + y * vQ.y ) * tan( uSize ); vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * vD, 1.0 ); gl_Position = p.w > 0.0 ? p.xyww : vec4( 2.0, 2.0, 2.0, 1.0 ); }`.replace('MARGIN', o.rings ? '2.6' : '1.25'),
      fragmentShader: /* glsl */`precision highp sampler3D; varying vec2 vQ; varying vec3 vD; uniform sampler3D tNoise; uniform vec3 uDir, uSun2, uC1, uC2, uC3, uRing; uniform vec4 uShow; /* light, how much it hides, glow of its air, 0 */ uniform float uSeed, gTime;
${SKY_PARS} ${CLOUDS_GLSL}
vec4 N( vec3 p ) { return textureLod( tNoise, p + uSeed, 0.0 ); }
void main() {
  vec3 bx = normalize( cross( uDir, vec3( 0.0, 1.0, 0.001 ) ) ), by = cross( bx, uDir ), L = vec3( dot( uSun2, bx ), dot( uSun2, by ), -dot( uSun2, uDir ) );
  float r2 = dot( vQ, vQ ), r = sqrt( r2 ), px = max( fwidth( r ), 1e-4 ), ball = 1.0 - smoothstep( 1.0 - px * 1.5, 1.0, r ); vec4 o = vec4( 0.0 );
  vec3 tilt = normalize( vec3( 0.34, 0.92, 0.18 ) );
  if ( r < 1.0 ) {
    vec3 n = vec3( vQ, sqrt( max( 0.0, 1.0 - r2 ) ) ), e1 = normalize( cross( tilt, vec3( 0.0, 0.0, 1.0 ) ) ), e2 = cross( tilt, e1 ), p = vec3( dot( n, e1 ), dot( n, tilt ), dot( n, e2 ) ); float s = gTime * 0.002; p.xz = mat2( cos( s ), sin( s ), -sin( s ), cos( s ) ) * p.xz;
    vec3 col, glow = vec3( 0.0 ); float bump = 0.0, wet = 0.0, city = 0.0;
    #if KIND == 0
      float w = ( N( p * vec3( 0.25, 0.7, 0.25 ) ).r - 0.5 ) * 0.22 + ( N( p * 0.9 ).r - 0.5 ) * 0.07; float b = p.y + w; vec4 t = N( vec3( 0.1, b * 0.9, 0.3 ) ), t2 = N( vec3( p.x * 0.35, b * 3.0, p.z * 0.35 ) ); float m = t.r * 0.7 + t2.r * 0.3; col = mix( uC2, uC1, smoothstep( 0.32, 0.56, m ) ); col = mix( col, uC3, smoothstep( 0.52, 0.72, t2.r * 0.55 + t.g * 0.5 ) * 0.85 );
      vec2 sp = ( vec2( atan( p.z, p.x ) - 1.9, p.y + 0.32 ) ) * vec2( 2.2, 5.5 ); col = mix( col, uC2 * 1.1, smoothstep( 1.0, 0.7, length( sp ) ) * 0.7 );
    #elif KIND == 3
      vec4 t = N( p * 0.45 ), t2 = N( p * 1.7 ); col = mix( uC2, uC1, t.r ); float crack = smoothstep( 0.60, 0.42, t.g * 0.6 + t2.g * 0.4 ) * smoothstep( 0.35, 0.6, t.r ); glow = uC3 * crack * 5.0; bump = t2.g;
    #elif KIND == 4
      vec4 t = N( p * 0.4 ), t2 = N( p * 1.7 ), t3 = N( p * 6.0 ); float h = t.r * 0.56 + t2.r * 0.29 + t3.r * 0.15, land = smoothstep( 0.5, 0.52, h ); col = mix( uC1 * mix( 0.55, 1.15, smoothstep( 0.38, 0.5, h ) ), mix( uC2, vec3( 0.36, 0.27, 0.15 ), smoothstep( 0.42, 0.66, t2.g + ( t3.r - 0.5 ) * 0.5 ) ), land ) * ( 0.75 + 0.5 * t3.r ); wet = 1.0 - land; bump = h * land; col = mix( col, vec3( 0.95 ), smoothstep( 0.8, 0.88, abs( p.y ) + ( t2.r - 0.5 ) * 0.2 ) );
      vec3 cp = p * vec3( 0.7, 1.3, 0.7 ) + ( t.rgb - 0.5 ) * 0.5 + ( t2.rgb - 0.5 ) * 0.12; float cl = smoothstep( 0.46, 0.72, N( cp + 0.3 ).r * 0.55 + N( cp * 3.1 + 0.3 ).r * 0.3 + N( cp * 9.0 ).r * 0.15 ); col = mix( col, uC3, cl * 0.9 ); wet *= 1.0 - cl; city = land * ( 1.0 - cl ) * smoothstep( 0.6, 0.8, N( p * 17.0 ).b ) * smoothstep( 0.45, 0.6, t2.r );
    #else
      vec4 t = N( p * 0.4 ), t2 = N( p * 1.4 ), t3 = N( p * 4.6 ); float seas = smoothstep( 0.44, 0.6, t.r ); col = mix( uC2, uC1, seas ); float pits = smoothstep( 0.62, 0.78, t2.b ) * 0.6 + smoothstep( 0.6, 0.8, t3.b ) * 0.35; col *= 0.86 + 0.3 * t3.r; col = mix( col, uC3, smoothstep( 0.72, 0.8, t2.b ) * 0.25 ); bump = -pits * 0.7 + t2.r * 0.5;
      #if KIND == 2
        col = mix( col, uC2 * 0.8, smoothstep( 0.06, 0.0, abs( t2.r - 0.5 ) ) * 0.6 ); wet = 0.4;
      #endif
    #endif
    float nl = dot( n, L ), day = smoothstep( -0.06, 0.32, nl + ( bump - 0.35 ) * 0.12 * ( 1.0 - max( nl, 0.0 ) ) ); vec3 lit = col * ( day * ( 0.35 + 0.65 * max( nl, 0.0 ) ) * 1.15 + 0.012 ) + glow * ( 1.0 - 0.6 * day ) + vec3( 1.0, 0.62, 0.25 ) * city * smoothstep( 0.05, -0.12, nl ) * 0.9;
    lit += wet * vec3( 1.0, 0.95, 0.85 ) * pow( max( dot( reflect( -L, n ), vec3( 0.0, 0.0, 1.0 ) ), 0.0 ), 28.0 ) * 0.9 * day;
    float rim = pow( 1.0 - n.z, 3.0 ); lit = mix( lit, uC3 * vec3( 0.75, 0.9, 1.1 ) * smoothstep( -0.25, 0.5, nl ), rim * uShow.z );
    #ifdef RINGS
      vec3 q = n - L * ( dot( n, tilt ) / dot( L, tilt ) ); float rr = length( q ); if ( dot( n, tilt ) * dot( L, tilt ) < 0.0 ) lit *= 1.0 - 0.6 * smoothstep( 1.35, 1.45, rr ) * smoothstep( 2.35, 2.2, rr ) * smoothstep( 0.3, 0.6, N( vec3( rr * 0.7, 0.2, 0.7 ) ).r );
    #endif
    o = vec4( lit, 1.0 ) * ball;
  }
  float halo = exp( -max( r - 1.0, 0.0 ) * 16.0 ) * ( 1.0 - ball ) * smoothstep( -0.35, 0.6, dot( normalize( vec3( vQ, 0.0 ) ), L ) ) * uShow.z * smoothstep( 1.25, 1.05, r ); o.rgb += uC3 * vec3( 0.7, 0.88, 1.1 ) * halo * 0.55;
  #ifdef RINGS
    vec3 P = vec3( vQ, -( tilt.x * vQ.x + tilt.y * vQ.y ) / tilt.z ); float R = length( P ), f = max( fwidth( R ), 1e-4 ); if ( R > 1.3 && R < 2.45 && ( r >= 1.0 || P.z > 0.0 ) ) {
      float d = N( vec3( R * 0.7, 0.2, 0.7 ) ).r * 0.7 + N( vec3( R * 3.3, 0.6, 0.1 ) ).r * 0.3; d = smoothstep( 0.3, 0.66, d ) * smoothstep( 1.3, 1.4, R ) * smoothstep( 2.45, 2.3, R ) * ( 1.0 - 0.85 * smoothstep( 0.05, 0.02, abs( R - 1.98 ) ) ); vec3 c = P - L * dot( P, L ); float sh = dot( P, L ) < 0.0 ? smoothstep( 0.97, 1.03, length( c ) ) : 1.0;
      vec4 ring = vec4( uRing * ( 0.06 + 0.94 * sh ) * ( 0.6 + 0.6 * d ), 1.0 ) * d * 0.92; o = o * ( 1.0 - ring.a ) + ring; }
  #endif
  vec3 dir = normalize( vD ); float seen = smoothstep( -0.01, 0.05, dir.y ); if ( uMode.x > 0.0 ) seen = mix( seen, 1.0, uMode.x ); if ( uAir.y > 0.0 && dir.y > 0.0 ) seen *= 1.0 - cloudsAt( dir, 0.0 ).a * uAir.y;
  gl_FragColor = vec4( o.rgb * uShow.x, o.a * uShow.y ) * seen;
}` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 902; this.mesh.name = kind
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose() }
}

export class Heavens {
  readonly root = new Object3D(); readonly dome: Mesh<BufferGeometry, ShaderMaterial>; readonly stars: Points<BufferGeometry, ShaderMaterial>; private worlds: World[] = []; private moon?: World
  readonly own = { uDisc: u(new Vector4(1, 0.02, 0, 0)), uTurn: u(new Vector3(1, 0, 0)), uSoft: u(0) }
  /** @internal */ readonly quad = new BufferGeometry()
  constructor(readonly sky: SkyUniforms, readonly noise: () => Data3DTexture, stars = 2600) {
    const tri = new BufferGeometry(); tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.quad.setIndex([0, 1, 2, 0, 2, 3])
    this.dome = new Mesh(tri, new ShaderMaterial({
      name: 'sky', depthWrite: false, uniforms: { ...sky, ...this.own }, vertexShader: FAR_VERT,
      fragmentShader: /* glsl */`varying vec3 vDir; uniform vec4 uDisc; /* strength, size, rays, how much thick air hides */ uniform vec3 uTurn; uniform float uSoft; uniform vec3 gFogColor; uniform sampler2D gAirMap; ${AIR_MAP_GLSL} ${SKY_PARS} ${SKY_GLSL} ${CLOUDS_GLSL}
void main() {
  vec3 d = normalize( vDir ), air = skyAir( d ), col = uMode.y > 0.0 ? mix( air, unpack( textureLod( tBackdrop, pictureUv( d ), uSoft ).rgb, uPicture.zw ), uMode.y ) : air;
  if ( uMode.x + uAir.w > 0.0 ) { vec3 s = vec3( d.x, d.y * uTurn.x + d.z * uTurn.y, d.z * uTurn.x - d.y * uTurn.y ), sp = textureLod( tSpace, s, 0.0 ).rgb; float grey = dot( sp, vec3( 0.3, 0.5, 0.2 ) ); col = mix( col + mix( vec3( grey ), sp, 0.35 ) * uAir.w * smoothstep( 0.03, 0.45, d.y ) * vec3( 0.34, 0.37, 0.46 ), sp, uMode.x ); }
  col += skyGlow( d, 1.0 );
  if ( uDisc.x > 0.0 ) { // the sun: a soft disc that burns out to white, with long rays where there is no air
    vec3 c = cross( d, uSun ); float a = length( c ), front = step( 0.0, dot( d, uSun ) ), low = mix( smoothstep( -0.012, 0.004, d.y ), 1.0, uMode.x ); col += uLight * uDisc.x * front * smoothstep( uDisc.y, uDisc.y * 0.72, a ) * low;
    if ( uDisc.z > 0.0 && a < 0.7 && front > 0.0 ) { vec3 x = normalize( cross( vec3( 0.0, 1.0, 0.001 ), uSun ) ); vec2 q = vec2( dot( d, x ), dot( d, cross( uSun, x ) ) ); float an = atan( q.y, q.x ), ray = pow( abs( cos( an * 2.0 + 0.4 ) ), 90.0 ) + 0.55 * pow( abs( cos( an * 3.0 - 0.5 ) ), 70.0 ) + 0.12 * pow( abs( cos( an * 11.0 ) ), 8.0 ); col += uGlow * uDisc.z * ( ray * exp( -a * 13.0 ) * 1.6 + 0.05 / ( a * 7.0 + 0.06 ) * exp( -a * 5.0 ) ); }
  }
  if ( uAir.y > 0.0 ) { vec4 c = cloudsAt( d, 0.0 ) * smoothstep( -0.03, 0.0, d.y ) * uAir.y; col = col * ( 1.0 - c.a ) + paintClouds( c, d, air ); }
  if ( d.y < 0.0 ) col = mix( col, mix( air * vec3( 0.86, 0.89, 0.93 ), col, uMode.x ), smoothstep( 0.0, -0.5, d.y ) * ( 1.0 - uMode.y ) );
  if ( uDisc.w > 0.0 ) col = mix( col, texture2D( gAirMap, gecoAirUv( vec3( d.x, max( d.y, 0.0 ), d.z ) ) ).rgb, 1.0 - exp( -uDisc.w / ( max( d.y, 0.0 ) + 0.05 ) ) );
  gl_FragColor = vec4( col, 1.0 );
}`,
    }))
    this.dome.name = 'sky'; this.dome.frustumCulled = false; this.dome.renderOrder = 900
    // Stars: many faint, few bright, crowding along the galaxy.
    const r = new Rng('stars'), pos: number[] = [], look: number[] = [], c = new Color(), v = new Vector3(), pole = new Vector3(0.45, 0.6, 0.66).normalize()
    while (pos.length < stars * 3) {
      v.set(r.bell(), r.bell(), r.bell()); if (v.lengthSq() < 0.02) continue; v.normalize(); const band = Math.exp(-((v.dot(pole) * 3.2) ** 2)); if (r.next() > 0.3 + band) continue
      const b = 0.1 + 0.9 * r.next() ** 8, k = r.next(); c.set(k < 0.2 ? '#ffd2a6' : k < 0.45 ? '#fff1de' : k < 0.8 ? '#e4ecff' : '#b4ccff'); pos.push(v.x, v.y, v.z); look.push(c.r, c.g, c.b, b)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('look', new Float32BufferAttribute(look, 4))
    this.stars = new Points(g, new ShaderMaterial({
      name: 'stars', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...sky, ...this.own, uSize: u(1), uMany: u(1) },
      vertexShader: /* glsl */`attribute vec4 look; varying vec4 vLook; uniform float uSize, uMany; uniform vec3 uTurn; uniform float gTime; ${SKY_PARS} ${CLOUDS_GLSL}
void main() { vec3 p = position; p = vec3( p.x, p.y * uTurn.x - p.z * uTurn.y, p.y * uTurn.y + p.z * uTurn.x ); vec4 q = projectionMatrix * vec4( mat3( viewMatrix ) * p, 1.0 ); gl_Position = q.xyww;
  float low = mix( smoothstep( 0.02, 0.35, p.y ), 1.0, uMode.x ), tw = 1.0 - ( 0.55 - 0.35 * low ) * ( 1.0 - 0.8 * uMode.x ) * ( 0.5 + 0.5 * sin( gTime * ( 2.0 + 5.0 * fract( position.x * 91.7 ) ) + position.z * 400.0 ) ), a = uAir.w * low * tw * uMany; if ( uAir.y > 0.0 && p.y > 0.0 ) a *= 1.0 - cloudsAt( p, 0.0 ).a * uAir.y;
  vLook = vec4( look.rgb, a * ( 0.22 + 2.6 * look.a ) ); gl_PointSize = uSize * ( 1.35 + 2.6 * look.a ); if ( a < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
      fragmentShader: /* glsl */`varying vec4 vLook; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot( q, q ); gl_FragColor = vec4( vLook.rgb * vLook.a * exp( -r * 3.2 ) * smoothstep( 1.0, 0.7, r ), 1.0 ); }`,
    }))
    this.stars.frustumCulled = false; this.stars.renderOrder = 901; this.stars.name = 'stars'; this.root.add(this.dome, this.stars); this.root.name = 'heavens'
    for (const m of [this.dome, this.stars]) m.userData.noCollide = true
  }
  private warmed = false
  /** Lets the driver translate the shaders while the clouds are being painted. */
  warm(g: Game) { if (this.warmed) return; this.warmed = true; const { gl } = g.render, back = gl.getRenderTarget(), t = new WebGLRenderTarget(1, 1); gl.setRenderTarget(t); gl.compile(this.root, g.render.rigs[0].three, g.scene); gl.setRenderTarget(back); t.dispose() }
  planets(list: PlanetOptions[]) {
    for (const w of this.worlds) w.dispose()
    this.worlds = list.map((o, i) => { const w = new World(o, this.own, this.sky, this.noise(), this.quad), y = o.yaw ?? -0.55 + i * 0.95, p = o.pitch ?? 0.32 + i * 0.12; w.dir.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); w.mesh.renderOrder = 903 + i; this.root.add(w.mesh); return w })
  }
  /** Sets how bright other worlds are, and where their light comes from. */
  frame(sun: Vector3, moonDir: Vector3, night: number, space: number, room: number, moon: { size: number; full: number; show: number }) {
    for (const w of this.worlds) { const x = w.mesh.material.uniforms; x.uSun2.value.copy(space > 0.5 || sun.y > -0.1 ? sun : moonDir); x.uShow.value.set((0.55 + 0.45 * Math.max(night, space)) * (1 - room), Math.max(night, space) * (1 - room), 1, 0); w.mesh.visible = room < 1 }
    if (moon.show > 0.01 && !this.moon) { this.moon = new World({ kind: 'moon', size: 0.066 }, this.own, this.sky, this.noise(), this.quad); this.root.add(this.moon.mesh) }
    if (this.moon) {
      const m = this.moon, x = m.mesh.material.uniforms; m.mesh.visible = moon.show > 0.01 && moonDir.y > -0.05; if (!m.mesh.visible) return
      // The lit side turns away from the viewer as the moon wanes.
      m.dir.copy(moonDir); x.uSize.value = moon.size / 2; const a = (1 - moon.full) * Math.PI; _s.set(0, 1, 0.001).cross(moonDir).normalize(); x.uSun2.value.copy(moonDir).multiplyScalar(-Math.cos(a)).addScaledVector(_s, Math.sin(a) * 0.9).add(_t.set(0, 0.25 * Math.sin(a) + 0.12, 0)).normalize(); x.uShow.value.set(1.5 * moon.show, night, 0, 0)
    }
  }
  dispose() { for (const w of this.worlds) w.dispose(); this.moon?.dispose(); this.quad.dispose(); for (const m of [this.dome, this.stars]) { m.geometry.dispose(); m.material.dispose() } }
}
const _s = new Vector3(), _t = new Vector3()
