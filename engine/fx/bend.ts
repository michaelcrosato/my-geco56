// Bends the picture behind it: rings of pressed air from blasts, and the shimmer of heat.
import { GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, RawShaderMaterial, Vector3, DynamicDrawUsage, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three'
import type { Game } from '../game'
import { DEPTH_FRAG } from './particles'

const VERT = /* glsl */`precision highp float; in vec3 position; in vec4 b0, b1; uniform mat4 viewMatrix, projectionMatrix; out vec2 vP; flat out vec4 vB; out vec2 vZ;
void main() { vec4 c = viewMatrix * vec4( b0.xyz, 1.0 ); vP = position.xy * 2.0; vB = b1; vec4 p = c + vec4( vP * b0.w, 0.0, 0.0 ); vZ = vec2( -c.z, b0.w ); gl_Position = projectionMatrix * p; vB.w = b0.w * projectionMatrix[ 1 ][ 1 ] / max( -c.z, 0.2 ) * 0.5; }`
const FRAG = /* glsl */`precision highp float; uniform sampler2D tScene; uniform vec2 uRes; in vec2 vP; flat in vec4 vB; in vec2 vZ; out vec4 o; ${DEPTH_FRAG}
void main() { float r = length( vP ); if ( r >= 1.0 ) discard; float w = vB.y, k = smoothstep( 1.0 - w, 1.0 - w * 0.35, r ) * smoothstep( 1.0, 1.0 - w * 0.35, r ); float z = vZ.x - sqrt( 1.0 - r * r ) * vZ.y * 0.6;
  k *= vB.x * clamp( ( behind( ivec2( gl_FragCoord.xy ) ) - z ) / ( 0.2 + vZ.y * 0.2 ), 0.0, 1.0 ); if ( k < 0.004 ) discard; vec2 q = gl_FragCoord.xy / uRes, d = vP / max( r, 1e-3 ) * vec2( uRes.y / uRes.x, 1.0 ) * k * min( vB.w, 0.5 ) * 0.2;
  vec3 c = vec3( texture( tScene, q - d * 1.12 ).r, texture( tScene, q - d ).g, texture( tScene, q - d * 0.88 ).b ); float a = smoothstep( 0.0, 0.25, k ); o = vec4( c * ( 1.0 + k * 0.25 ) * a, a ); }`

interface Ring { p: Vector3; r: number; age: number; life: number; power: number; wide: number }
export class Bends {
  readonly mesh: Mesh; private list: Ring[] = []; private geo = new InstancedBufferGeometry(); private a = new InstancedBufferAttribute(new Float32Array(16 * 4), 4); private b = new InstancedBufferAttribute(new Float32Array(16 * 4), 4); private asking = false
  constructor(readonly g: Game, shared: Record<string, any>) {
    this.geo.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.a.setUsage(DynamicDrawUsage); this.b.setUsage(DynamicDrawUsage); this.geo.setAttribute('b0', this.a); this.geo.setAttribute('b1', this.b); this.geo.instanceCount = 0
    const uniforms = { tScene: g.render.pipeline.lateUniforms.tScene, tDepth: shared.tDepth, uNearFar: shared.uNearFar, uRes: shared.uRes }
    this.mesh = new Mesh(this.geo, new RawShaderMaterial({ name: 'bent air', glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms, depthWrite: false, depthTest: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2 }))
    // Drawn first: it shows a copy of the solid scene, and would wipe out marks, water and other effects drawn before it.
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = -20; this.mesh.name = 'bent air'
  }
  add(p: Vector3, r: number, seconds: number, power = 1) { if (this.g.render.quality.name === 'low') return; if (this.list.length >= 16) this.list.shift(); this.list.push({ p: p.clone(), r, age: 0, life: seconds, power, wide: 0.5 }) }
  frame(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].age += dt) >= this.list[i].life) this.list.splice(i, 1)
    this.list.forEach((x, i) => { const t = x.age / x.life, k = 1 - (1 - t) ** 3; this.a.setXYZW(i, x.p.x, x.p.y, x.p.z, x.r * (0.12 + 0.88 * k)); this.b.setXYZW(i, x.power * (1 - t) ** 1.3, x.wide * (1 - t * 0.55), 0, 0) }); this.geo.instanceCount = this.list.length; this.a.needsUpdate = this.b.needsUpdate = true
    const pipe = this.g.render.pipeline; if (this.busy !== this.asking) { this.asking = this.busy; pipe.needsCopy += this.asking ? 1 : -1 }
  }
  get busy() { return this.list.length > 0 }
  clear() { this.list.length = 0; if (this.asking) { this.asking = false; this.g.render.pipeline.needsCopy-- } }
}
