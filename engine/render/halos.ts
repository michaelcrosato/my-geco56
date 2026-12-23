// The soft light that hangs in the air around lamps, larger where the air is thick.
import { AdditiveBlending, MultiplyBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Color, type Vector3 } from 'three'
import { GLOBAL_PARS } from './chunks'
import type { Pipeline } from './pipeline'

const MOST = 48, BACKED = 12
export class Halos {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private tint = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3); private n = 0
  readonly shade: Mesh<InstancedBufferGeometry, ShaderMaterial>; private spot = new InstancedBufferAttribute(new Float32Array(BACKED * 4), 4); private dark = new InstancedBufferAttribute(new Float32Array(BACKED), 1)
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
    const b = new InstancedBufferGeometry(); b.setAttribute('position', g.attributes.position); b.setIndex(g.index); b.setAttribute('spot', this.spot); b.setAttribute('dark', this.dark)
    this.shade = new Mesh(b, new ShaderMaterial({
      name: 'backing', transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: MultiplyBlending, uniforms: { tDepth: L.tDepth, uRes: L.uRes, uNearFar: L.uNearFar },
      vertexShader: /* glsl */`attribute vec4 spot; attribute float dark; varying vec2 vQ; varying float vZ, vK; void main() { vec4 v = viewMatrix * vec4( spot.xyz, 1.0 ); vQ = position.xy; vZ = -v.z; vK = dark; gl_Position = projectionMatrix * ( v + vec4( position.xy * vec2( 0.8, 0.95 ) * spot.w, 0.0, 0.0 ) ); }`,
      fragmentShader: /* glsl */`varying vec2 vQ; varying float vZ, vK; uniform highp sampler2D tDepth; uniform vec2 uRes, uNearFar;
void main() { float d = texture2D( tDepth, gl_FragCoord.xy / uRes ).r, z = uNearFar.x * uNearFar.y / ( uNearFar.y - ( uNearFar.y - uNearFar.x ) * d ), a = max( 0.0, 1.0 - dot( vQ, vQ ) ); gl_FragColor = vec4( vec3( 1.0 - vK * a * a * smoothstep( 1.2, 4.5, z - vZ ) ), 1.0 ); }`,
    })); this.shade.frustumCulled = false; this.shade.renderOrder = -5; this.shade.name = 'backing'; this.shade.visible = false
  }
  begin() { this.n = 0 }
  private backs = 0
  /** Views with several small people: whatever lies behind one of them is a little darker right around the body, so that it stands out from a pale sky or a busy street. Nobody notices it as such. */
  back(p: Vector3, height: number, strength: number) { if (this.backs >= BACKED) return; const i = this.backs++; this.spot.setXYZW(i, p.x, p.y + height * 0.52, p.z, height); this.dark.setX(i, strength) }
  backed() { const m = this.shade; m.visible = this.backs > 0; m.geometry.instanceCount = this.backs; if (this.backs) this.spot.needsUpdate = this.dark.needsUpdate = true; this.backs = 0 }
  add(p: Vector3, c: Color, strength: number, size: number) { if (this.n >= MOST) return; const i = this.n++; this.at.setXYZW(i, p.x, p.y, p.z, size); this.tint.setXYZ(i, c.r * strength, c.g * strength, c.b * strength) }
  end() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) this.at.needsUpdate = this.tint.needsUpdate = true }
}
