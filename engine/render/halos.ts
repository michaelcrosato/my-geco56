// The soft light that hangs in the air around lamps, larger where the air is thick.
import { AdditiveBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Color, type Vector3 } from 'three'
import { GLOBAL_PARS } from './chunks'
import type { Pipeline } from './pipeline'

const MOST = 48
export class Halos {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private tint = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3); private n = 0
  constructor(pipeline: Pipeline) {
    const g = new InstancedBufferGeometry(), L = pipeline.lateUniforms; g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', this.at); g.setAttribute('tint', this.tint)
    this.mesh = new Mesh(g, new ShaderMaterial({
      name: 'halo', transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar },
      vertexShader: /* glsl */`attribute vec4 at; attribute vec3 tint; varying vec2 vQ; varying vec3 vC; varying float vZ; ${GLOBAL_PARS}
void main() { vec4 v = viewMatrix * vec4( at.xyz, 1.0 ); float thick = clamp( ( gFog.x + gFogMix.z * 0.5 ) * 90.0, 0.0, 1.0 ), r = at.w * ( 1.0 + 1.5 * thick ); vQ = position.xy; vZ = -v.z; vC = tint * ( 0.55 + 0.9 * thick ) * ( 1.0 - 0.8 * gecoAirAmount( at.xyz, cameraPosition ) ) * smoothstep( 0.3, 1.5, vZ ); gl_Position = projectionMatrix * ( v + vec4( position.xy * r, 0.0, 0.0 ) ); }`,
      fragmentShader: /* glsl */`varying vec2 vQ; varying vec3 vC; varying float vZ; uniform highp sampler2D tDepth; uniform vec2 uRes, uNearFar;
void main() { float r = length( vQ ), d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ), a = max( 0.0, 1.0 - r ); a = a * a * ( 0.22 + 0.78 * exp( -r * 7.0 ) ); gl_FragColor = vec4( vC * a * smoothstep( -0.9, 0.35, z - vZ ), 1.0 ); }`,
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.name = 'halos'; this.mesh.visible = false
  }
  begin() { this.n = 0 }
  add(p: Vector3, c: Color, strength: number, size: number) { if (this.n >= MOST) return; const i = this.n++; this.at.setXYZW(i, p.x, p.y, p.z, size); this.tint.setXYZ(i, c.r * strength, c.g * strength, c.b * strength) }
  end() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) this.at.needsUpdate = this.tint.needsUpdate = true }
}
