// Flames, halos around lamps and the glass of lamps: everything about a fixture that shines. One draw call for all flames, one for all halos.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, OneFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor, OneMinusSrcAlphaFactor } from 'three'
import type { Game } from '../../game'
import { globalUniforms } from '../../render/chunks'
import type { LevelLamp, SunWindow } from './light'

interface Flame { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp }
interface Halo { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp; power: number }
/** Adds light to the picture and leaves its alpha alone. */
const ADD = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
/** Fire hides a little of what is behind it, or it would turn pink against a blue sky. */
const OVER = { ...ADD, blendDst: OneMinusSrcAlphaFactor } as const
const quad = (list: { x: number; y: number; z: number; size: number; color: Color }[], extra: (i: number) => number) => {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  const at = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4); list.forEach((f, i) => { at.set([f.x, f.y, f.z, f.size], i * 4); col.set([f.color.r, f.color.g, f.color.b, extra(i)], i * 4) })
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aCol', new InstancedBufferAttribute(col, 4)); g.instanceCount = list.length; return g
}
/** Flames and halos go with the wall they hang on when it is cut low, and are weaker in rooms nobody is in. */
const CUT = /* glsl */`uniform sampler2D gLvCutMap; uniform vec4 gLvCut, gLvBox, gLvGrid; float lvStill( vec3 p ) { if ( gLvCut.x < 0.5 ) return 1.0; float h = p.y - gLvCut.z; vec2 u = ( p.xz - gLvBox.xy ) * gLvBox.z / gLvGrid.xy, d = 0.45 * gLvBox.z / gLvGrid.xy; vec4 c = textureLod( gLvCutMap, u, 0.0 ), m = min( min( textureLod( gLvCutMap, u + vec2( d.x, 0.0 ), 0.0 ), textureLod( gLvCutMap, u - vec2( d.x, 0.0 ), 0.0 ) ), min( textureLod( gLvCutMap, u + vec2( 0.0, d.y ), 0.0 ), textureLod( gLvCutMap, u - vec2( 0.0, d.y ), 0.0 ) ) ); m = min( m, c ); float top = mix( m.r, m.b, gLvCut.y ); return h > gLvCut.w + 1.0 || ( top < 0.99 && h > top * gLvCut.w + 0.15 ) ? 0.0 : mix( c.g, c.a, gLvCut.y ); }`
const SNOW = new Color('#ffffff')
export class Glow {
  flames: Flame[] = []; halos: Halo[] = []; private rays: { pos: number[]; q: number[]; col: number[]; idx: number[] } = { pos: [], q: [], col: [], idx: [] }; private meshes: Mesh[] = []; private late: Object3D[] = []
  constructor(readonly g: Game) {}
  flame(x: number, y: number, z: number, size: number, color: Color, lamp?: LevelLamp) { this.flames.push({ x, y, z, size, color, lamp }) }
  halo(x: number, y: number, z: number, size: number, color: Color, power = 1, lamp?: LevelLamp) { this.halos.push({ x, y, z, size, color, power, lamp }) }
  /** Dusty air that a window's sun lights up: a few thin sheets along the beam. */
  shaft(w: SunWindow, sun: Vector3, floor: number, color: Color, power: number) {
    const { pos, q, col, idx } = this.rays, P = (u: number, y: number, t: number) => { pos.push(w.x + (w.alongX ? u : 0) - sun.x * t, y - sun.y * t, w.z + (w.alongX ? 0 : u) - sun.z * t) }, end = (y: number) => (y - floor) / sun.y, n = 4, h = w.y1 - w.y0
    const sheet = (a: [number, number], b: [number, number], k: number) => { const i = pos.length / 3; P(...a, 0); P(...b, 0); P(...b, end(b[1])); P(...a, end(a[1])); q.push(-1, 0, 1, 0, 1, 1, -1, 1); for (let c = 0; c < 4; c++) col.push(color.r * k, color.g * k, color.b * k); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, y = w.y0 + h * v, u = w.half * (v * 2 - 1) * 0.9; sheet([-w.half, y], [w.half, y], power * h / 1.4); sheet([u, w.y0], [u, w.y1], power * w.half / 0.7) }
  }
  /** Daylight that falls through an opening in the ceiling: crossed sheets from top to bottom. */
  fall(x: number, z: number, w: number, d: number, top: number, low: number, color: Color, power: number) {
    const { pos, q, col, idx } = this.rays, sheet = (ax: number, az: number, bx: number, bz: number) => { const i = pos.length / 3; pos.push(x + ax, top, z + az, x + bx, top, z + bz, x + bx * 1.25, low, z + bz * 1.25, x + ax * 1.25, low, z + az * 1.25); q.push(-1, 0, 1, 0, 1, 1, -1, 1); for (let c = 0; c < 4; c++) col.push(color.r * power, color.g * power, color.b * power); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    for (const k of [-0.6, 0, 0.6]) { sheet(-w, d * k, w, d * k); sheet(w * k, -d, w * k, d) }
  }
  private cones: { x: number; y: number; z: number; h: number; r0: number; r1: number; color: Color; power: number; lamp: LevelLamp }[] = []; private falls: { kind: 'snow' | 'rain'; box: [number, number, number, number, number, number] }[] = []
  /** The light of a strong lamp in dusty air: a cone from its glass to the floor. */
  cone(x: number, y: number, z: number, h: number, r0: number, r1: number, color: Color, power: number, lamp: LevelLamp) { this.cones.push({ x, y, z, h, r0, r1, color, power, lamp }) }
  /** Snow or rain in a place without a roof. */
  fallIn(kind: 'snow' | 'rain', x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { this.falls.push({ kind, box: [x0, y0, z0, x1, y1, z1] }) }
  private beams?: Mesh
  private finishCones() {
    const { g } = this, L = g.render.pipeline.lateUniforms, late = (m: Mesh, name: string) => { m.frustumCulled = false; m.name = name; g.render.pipeline.late.add(m); this.meshes.push(m) }, soft = { ...globalUniforms(), tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar }
    if (this.cones.length) {
      const n = g.render.quality.name === 'low' ? 14 : 26, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
      for (const c of this.cones) { const at = pos.length / 3, s = (c.r1 - c.r0) / c.h; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319, u = Math.sin(a), v = Math.cos(a); for (const t of [0, 1]) { const r = c.r0 + (c.r1 - c.r0) * t; pos.push(c.x + u * r, c.y - c.h * t, c.z + v * r); nor.push(u, s, v, t); col.push(c.color.r, c.color.g, c.color.b, c.power) } } for (let i = 0; i < n; i++) { const q = at + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2) } }
      const b = new BufferGeometry(); b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); b.setAttribute('aN', new BufferAttribute(new Float32Array(nor), 4)); b.setAttribute('aCol', new BufferAttribute(new Float32Array(col), 4)); b.setIndex(idx)
      late(this.beams = new Mesh(b, new ShaderMaterial({ name: 'cones', uniforms: { ...soft, uShine: this.shine }, ...ADD, depthTest: false, side: 2,
        vertexShader: CUT + /* glsl */`attribute vec4 aN, aCol; varying vec4 vN, vC; varying vec3 vP; varying float vZ; void main() { vN = aN; vC = aCol; vC.a *= lvStill( position ); vP = position; vec4 v = viewMatrix * vec4( position, 1.0 ); vZ = - v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes, uNearFar; uniform float gTime, uShine; varying vec4 vN, vC; varying vec3 vP; varying float vZ;
          float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }
          float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
          void main() { float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); float a = smoothstep( 0.0, 0.8, z - vZ ) * smoothstep( 0.4, 2.2, vZ ) * vC.a * uShine; if ( a <= 0.001 ) discard;
            vec3 to = normalize( cameraPosition - vP ); vec3 side = normalize( vN.xyz ); float e = abs( dot( side, to ) ) / max( length( to.xz ), 0.25 ); e = min( e, 1.0 ); a *= e * e * ( 3.0 - 2.0 * e ); a *= pow( 1.0 - vN.w, 1.35 ) * ( 0.62 + 0.76 * n( vP.xy * 1.3 + vP.zz * 0.9 + vec2( gTime * 0.06, gTime * -0.05 ) ) );
            gl_FragColor = vec4( vC.rgb * a * 0.085, 1.0 ); }` })), 'cones')
    }
    for (const f of this.falls) {
      const near = this.cones.filter((c) => c.x > f.box[0] - 1 && c.x < f.box[3] + 1 && c.z > f.box[2] - 1 && c.z < f.box[5] + 1).slice(0, 6), [x0, y0, z0, x1, y1, z1] = f.box, rain = f.kind === 'rain', n = Math.min(1400, Math.round((x1 - x0) * (z1 - z0) * (g.render.quality.name === 'low' ? 3 : 9))), list = Array.from({ length: n }, (_, i) => ({ x: (i * 0.7549) % 1, y: (i * 0.5698) % 1, z: (i * 0.3247 + i * i * 0.137) % 1, size: 0.6 + (i * 0.618) % 1, color: SNOW }))
      late(new Mesh(quad(list, (i) => (i * 0.4142) % 1), new ShaderMaterial({ name: 'weather', uniforms: { ...soft, uLamp: { value: Array.from({ length: 6 }, (_, i) => { const c = near[i]; return c ? new Vector4(c.x, c.y, c.z, (c.r1 - c.r0) / c.h) : new Vector4(0, -1e4, 0, 1) }) }, uTone: { value: Array.from({ length: 6 }, (_, i) => near[i] ? near[i].color.clone().multiplyScalar(2.6 * Math.min(1.3, near[i].power)) : new Color(0)) }, uA: { value: new Vector3(x0, y0, z0) }, uB: { value: new Vector3(x1 - x0, y1 - y0, z1 - z0) } }, ...ADD, depthTest: false,
        vertexShader: /* glsl */`attribute vec4 aAt, aCol; uniform vec3 uA, uB; uniform vec4 uLamp[ 6 ]; uniform vec3 uTone[ 6 ]; uniform float gTime; varying vec2 vQ; varying float vZ; varying vec3 vLit; void main() { vQ = position.xy; float t = gTime * ${rain ? '7.5' : '1.1'} * ( 0.8 + 0.4 * aCol.a ); vec3 q = aAt.xyz * uB; q.x += gTime * ${rain ? '0.8' : '1.5'} + ${rain ? '0.0' : 'sin( gTime * 1.3 + aCol.a * 40.0 ) * 0.35'}; q.y -= t; q = uA + mod( q, uB ); vLit = vec3( 0.0 ); for ( int i = 0; i < 6; i ++ ) { float h = uLamp[ i ].y - q.y, r = 0.3 + h * uLamp[ i ].w; if ( h > 0.0 ) vLit += uTone[ i ] * smoothstep( r * 1.25, r * 0.55, distance( uLamp[ i ].xz, q.xz ) ) / ( 1.0 + h * h * 0.06 ); } vec4 v = viewMatrix * vec4( q, 1.0 ); ${rain ? 'vec4 w = viewMatrix * vec4( q + vec3( 0.03, 0.34, 0.0 ), 1.0 ); v.xyz += ( w.xyz - v.xyz ) * position.y; v.x += position.x * 0.0035;' : 'v.xy += position.xy * 0.017 * aAt.w;'} vZ = - v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes, uNearFar; varying vec2 vQ; varying float vZ; varying vec3 vLit; void main() { float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ); if ( z < vZ ) discard; float a = ${rain ? '( 1.0 - abs( vQ.x ) ) * ( 1.0 - abs( vQ.y ) ) * 0.12' : 'smoothstep( 1.0, 0.2, length( vQ ) ) * 0.42'} * smoothstep( 0.3, 1.4, vZ ); gl_FragColor = vec4( ( vec3( 0.16, 0.24, 0.42 ) + vLit ) * a, 1.0 ); /* what falls is seen where a lamp shines on it */ }` })), 'weather')
    }
  }
  /** Strength of all halos: they fade by day. */ readonly shine = { value: 1 }
  finish(root: Object3D) {
    const { g } = this; this.finishCones()
    if (this.rays.idx.length) {
      const L = g.render.pipeline.lateUniforms, b = new BufferGeometry(), r = this.rays; b.setAttribute('position', new BufferAttribute(new Float32Array(r.pos), 3)); b.setAttribute('aQ', new BufferAttribute(new Float32Array(r.q), 2)); b.setAttribute('aCol', new BufferAttribute(new Float32Array(r.col), 3)); b.setIndex(r.idx)
      const m = new Mesh(b, new ShaderMaterial({
        name: 'sunbeams', uniforms: { ...globalUniforms(), tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar }, ...ADD, depthTest: false, side: 2,
        vertexShader: /* glsl */`attribute vec2 aQ; attribute vec3 aCol; varying vec2 vQ; varying vec3 vC, vP; varying float vZ; void main() { vQ = aQ; vC = aCol; vP = position; vec4 v = viewMatrix * vec4( position, 1.0 ); vZ = - v.z; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNearFar; uniform float gTime; varying vec2 vQ; varying vec3 vC, vP; varying float vZ;
          float h( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1137, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z * 13.7 ); }
          float n( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
          void main() { float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ), a = smoothstep( 0.0, 0.7, z - vZ ) * smoothstep( 0.3, 1.6, vZ ); if ( a <= 0.0 ) discard;
            a *= smoothstep( 1.0, 0.55, abs( vQ.x ) ) * ( 1.0 - vQ.y ) * ( 0.55 + 0.45 * ( 1.0 - vQ.y ) ) * ( 0.45 + 0.9 * n( vP * 1.1 + vec3( gTime * 0.12, - gTime * 0.07, gTime * 0.05 ) ) ); gl_FragColor = vec4( vC * a * 0.055, 1.0 ); }`,
      })); m.frustumCulled = false; m.name = 'sunbeams'; g.render.pipeline.late.add(m); this.meshes.push(m)
    }
    if (this.flames.length) {
      const m = new Mesh(quad(this.flames, (i) => (i * 0.618) % 1), new ShaderMaterial({
        name: 'flames', uniforms: globalUniforms(), ...OVER,
        vertexShader: CUT + /* glsl */`attribute vec4 aAt; attribute vec4 aCol; varying vec2 vQ; varying vec4 vC;
          void main() { vQ = position.xy; vC = aCol; float still = lvStill( aAt.xyz ); vC.rgb *= still; vec3 to = cameraPosition - aAt.xyz; vec3 side = normalize( vec3( to.z, 0.0, - to.x ) ); vec3 up = normalize( mix( vec3( 0.0, 1.0, 0.0 ), cross( normalize( to ), side ), 0.35 ) ); if ( up.y < 0.0 ) up = - up;
            vec3 p = aAt.xyz + side * position.x * aAt.w * 0.62 + up * ( position.y + 0.72 ) * aAt.w + normalize( to ) * aAt.w * 0.12; gl_Position = projectionMatrix * viewMatrix * vec4( p, still > 0.0 ? 1.0 : 0.0 ); }`,
        fragmentShader: /* glsl */`uniform float gTime; varying vec2 vQ; varying vec4 vC;
          float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }
          float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
          void main() { float t = gTime * 1.7 + vC.a * 40.0, y = vQ.y * 0.5 + 0.5; vec2 q = vQ;
            float sway = ( n( vec2( y * 1.6 - t * 1.4, vC.a * 17.0 ) ) - 0.5 ) * y * 1.1, lick = n( vec2( q.x * 2.6 + vC.a * 9.0, y * 2.4 - t * 2.3 ) ) * 0.62 + n( vec2( q.x * 5.7, y * 5.0 - t * 3.9 + vC.a * 5.0 ) ) * 0.38; q.x += sway;
            float wide = 0.62 * pow( max( y, 0.0 ), 0.34 ) * pow( max( 1.0 - y, 0.0 ), 0.72 ) * 1.55, body = 1.0 - abs( q.x ) / max( wide, 0.02 ) - ( lick - 0.42 ) * ( 0.5 + 1.7 * y );
            if ( vC.r + vC.g + vC.b < 1e-4 ) discard; float a = smoothstep( 0.0, 0.42, body ) * smoothstep( 0.0, 0.07, y ), core = smoothstep( 0.28, 0.95, body + ( 0.42 - y ) * 0.55 ); if ( a < 0.004 ) discard;
            vec3 c = mix( vC.rgb * vec3( 1.7, 0.5, 0.16 ), mix( vC.rgb * vec3( 2.0, 1.25, 0.5 ), mix( vC.rgb * 2.6, vec3( 2.4, 1.9, 1.05 ), 0.6 ), core ), smoothstep( 0.05, 0.75, core * 0.75 + ( 1.0 - y ) * 0.35 ) );
            c = mix( c, c * vec3( 0.5, 0.5, 0.8 ), smoothstep( 0.16, 0.02, y ) * 0.5 ); gl_FragColor = vec4( c * a * 1.9, a * 0.85 ); }`,
      })); m.frustumCulled = false; m.renderOrder = 6; m.name = 'flames'; this.fire = m; root.add(m); this.meshes.push(m)
    }
    if (this.halos.length) {
      const L = g.render.pipeline.lateUniforms, m = new Mesh(quad(this.halos, (i) => this.halos[i].power), new ShaderMaterial({
        name: 'halos', uniforms: { ...globalUniforms(), uShine: this.shine, tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar }, ...ADD, depthTest: false,
        vertexShader: CUT + /* glsl */`attribute vec4 aAt; attribute vec4 aCol; varying vec2 vQ; varying vec4 vC; varying float vZ;
          void main() { vQ = position.xy; vC = aCol; vec4 v = viewMatrix * vec4( aAt.xyz, 1.0 ); vZ = - v.z; vC.a *= smoothstep( 0.3, 2.0, vZ ) * lvStill( aAt.xyz ); v.xy += position.xy * aAt.w; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNearFar; uniform float uShine; varying vec2 vQ; varying vec4 vC; varying float vZ;
          void main() { float r = length( vQ ); if ( r > 1.0 ) discard; float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d );
            float f = pow( 1.0 - r, 2.4 ) * smoothstep( -0.25, 0.9, z - vZ + 0.35 ); gl_FragColor = vec4( vC.rgb * f * vC.a * 0.16 * uShine, 1.0 ); }`,
      })); m.frustumCulled = false; m.name = 'halos'; this.aura = m; g.render.pipeline.late.add(m); this.late.push(m); this.meshes.push(m)
    }
  }
  private aura?: Mesh; private fire?: Mesh; private lit: number[] = []; private was = new Float32Array(0)
  /** Halos and flames burn as their lamps do. */
  follow() {
    const b = this.beams?.geometry.attributes.aCol as BufferAttribute | undefined; if (b) { const per = b.count / this.cones.length; for (let i = 0; i < this.cones.length; i++) { const c = this.cones[i], l = c.lamp, v = l.on && l.power > 0 ? c.power * l.live : 0; if (Math.abs(b.getW(i * per) - v) < 0.002) continue; for (let k = 0; k < per; k++) b.setW(i * per + k, v); b.needsUpdate = true } }
    const f = this.fire?.geometry.attributes.aCol as BufferAttribute | undefined; if (f) for (let i = 0; i < this.flames.length; i++) { const q = this.flames[i], l = q.lamp; if (!l) continue; const v = l.on && l.power > 0 && l.live > 0.05 ? 1 : 0; if (this.lit[i] === v) continue; this.lit[i] = v; f.setXYZ(i, q.color.r * v, q.color.g * v, q.color.b * v); f.needsUpdate = true }
    const c = this.aura?.geometry.attributes.aCol as BufferAttribute | undefined, n = this.halos.length; if (!c || !n) return; if (this.was.length !== n) this.was = new Float32Array(n).fill(-1); const per = c.count / n; let changed = false
    for (let i = 0; i < n; i++) { const h = this.halos[i], l = h.lamp; if (!l) continue; const v = l.on && l.power > 0 ? h.power * l.live : 0; if (Math.abs(v - this.was[i]) < 0.002) continue; this.was[i] = v; changed = true; for (let k = 0; k < per; k++) c.setW(i * per + k, v) } if (changed) c.needsUpdate = true
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as ShaderMaterial).dispose() } this.meshes = [] }
}
