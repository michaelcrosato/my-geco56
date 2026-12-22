// Flames, halos around lamps and the glass of lamps: everything about a fixture that shines. One draw call for all flames, one for all halos.
import { BufferAttribute, Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, OneFactor, ShaderMaterial, ZeroFactor } from 'three'
import type { Game } from '../../game'
import { globalUniforms } from '../../render/chunks'
import type { LevelLamp } from './light'

interface Flame { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp }
interface Halo { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp; power: number }
/** Adds light to the picture and leaves its alpha alone. */
const ADD = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
const quad = (list: { x: number; y: number; z: number; size: number; color: Color }[], extra: (i: number) => number) => {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  const at = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4); list.forEach((f, i) => { at.set([f.x, f.y, f.z, f.size], i * 4); col.set([f.color.r, f.color.g, f.color.b, extra(i)], i * 4) })
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aCol', new InstancedBufferAttribute(col, 4)); g.instanceCount = list.length; return g
}
export class Glow {
  flames: Flame[] = []; halos: Halo[] = []; private meshes: Mesh[] = []; private late: Object3D[] = []
  constructor(readonly g: Game) {}
  flame(x: number, y: number, z: number, size: number, color: Color, lamp?: LevelLamp) { this.flames.push({ x, y, z, size, color, lamp }) }
  halo(x: number, y: number, z: number, size: number, color: Color, power = 1, lamp?: LevelLamp) { this.halos.push({ x, y, z, size, color, power, lamp }) }
  finish(root: Object3D) {
    const { g } = this
    if (this.flames.length) {
      const m = new Mesh(quad(this.flames, (i) => (i * 0.618) % 1), new ShaderMaterial({
        name: 'flames', uniforms: globalUniforms(), ...ADD,
        vertexShader: /* glsl */`attribute vec4 aAt; attribute vec4 aCol; varying vec2 vQ; varying vec4 vC;
          void main() { vQ = position.xy; vC = aCol; vec3 to = cameraPosition - aAt.xyz; vec3 side = normalize( vec3( to.z, 0.0, - to.x ) ); vec3 up = normalize( mix( vec3( 0.0, 1.0, 0.0 ), cross( normalize( to ), side ), 0.35 ) ); if ( up.y < 0.0 ) up = - up;
            vec3 p = aAt.xyz + side * position.x * aAt.w * 0.62 + up * ( position.y + 0.72 ) * aAt.w + normalize( to ) * aAt.w * 0.12; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
        fragmentShader: /* glsl */`uniform float gTime; varying vec2 vQ; varying vec4 vC;
          float h( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }
          float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
          void main() { float t = gTime * 1.7 + vC.a * 40.0, y = vQ.y * 0.5 + 0.5; vec2 q = vQ;
            float sway = ( n( vec2( y * 1.6 - t * 1.4, vC.a * 17.0 ) ) - 0.5 ) * y * 1.1, lick = n( vec2( q.x * 2.6 + vC.a * 9.0, y * 2.4 - t * 2.3 ) ) * 0.62 + n( vec2( q.x * 5.7, y * 5.0 - t * 3.9 + vC.a * 5.0 ) ) * 0.38; q.x += sway;
            float wide = 0.62 * pow( max( y, 0.0 ), 0.34 ) * pow( max( 1.0 - y, 0.0 ), 0.72 ) * 1.55, body = 1.0 - abs( q.x ) / max( wide, 0.02 ) - ( lick - 0.42 ) * ( 0.5 + 1.7 * y );
            float a = smoothstep( 0.0, 0.42, body ) * smoothstep( 0.0, 0.07, y ), core = smoothstep( 0.28, 0.95, body + ( 0.42 - y ) * 0.55 ); if ( a < 0.004 ) discard;
            vec3 c = mix( vC.rgb * vec3( 1.5, 0.62, 0.34 ), mix( vC.rgb * vec3( 1.9, 1.35, 0.8 ), vec3( 2.2, 2.0, 1.6 ), core ), smoothstep( 0.05, 0.75, core * 0.75 + ( 1.0 - y ) * 0.35 ) );
            c = mix( c, c * vec3( 0.45, 0.6, 1.2 ), smoothstep( 0.2, 0.02, y ) * 0.6 ); gl_FragColor = vec4( c * a * 2.6, 1.0 ); }`,
      })); m.frustumCulled = false; m.renderOrder = 6; m.name = 'flames'; root.add(m); this.meshes.push(m)
    }
    if (this.halos.length) {
      const L = g.render.pipeline.lateUniforms, m = new Mesh(quad(this.halos, (i) => this.halos[i].power), new ShaderMaterial({
        name: 'halos', uniforms: { ...globalUniforms(), tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar }, ...ADD, depthTest: false,
        vertexShader: /* glsl */`attribute vec4 aAt; attribute vec4 aCol; varying vec2 vQ; varying vec4 vC; varying float vZ;
          void main() { vQ = position.xy; vC = aCol; vec4 v = viewMatrix * vec4( aAt.xyz, 1.0 ); vZ = - v.z; vC.a *= smoothstep( 0.3, 2.0, vZ ); v.xy += position.xy * aAt.w; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNearFar; varying vec2 vQ; varying vec4 vC; varying float vZ;
          void main() { float r = length( vQ ); if ( r > 1.0 ) discard; float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = ( uNearFar.x * uNearFar.y ) / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d );
            float f = pow( 1.0 - r, 2.4 ) * smoothstep( -0.25, 0.9, z - vZ + 0.35 ); gl_FragColor = vec4( vC.rgb * f * vC.a * 0.16, 1.0 ); }`,
      })); m.frustumCulled = false; m.name = 'halos'; g.render.pipeline.late.add(m); this.late.push(m); this.meshes.push(m)
    }
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as ShaderMaterial).dispose() } this.meshes = [] }
}
