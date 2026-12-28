// The soft light that hangs in the air around lamps, larger where the air is thick. Where the air itself shows light (render/air.ts) only the glare right around the lamp is left of it, more of it in the rain, and all of it farther off than the air is lit.
import { AdditiveBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Color, type Vector3 } from 'three'
import { Shader } from '../gpu/shader'

/** So many of them at once. */
export const HALOS = 48
export class Halos {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>; private at = new InstancedBufferAttribute(new Float32Array(HALOS * 4), 4); private tint = new InstancedBufferAttribute(new Float32Array(HALOS * 3), 3); private n = 0
  constructor() {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', this.at); g.setAttribute('tint', this.tint)
    this.mesh = new Mesh(g, new Shader({ name: 'halo', transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, code: /* wgsl */`
#include air, behind
struct In { position: vec3f, at: vec4f, tint: vec3f }
struct Vary { q: vec2f, color: vec3f, far: f32 }
@vertex fn corner(in: In) -> Vary {
  let e = g.view * vec4f(in.at.xyz, 1); let thick = clamp((g.fog.x + g.fogMix.z * 0.5) * 90.0, 0.0, 1.0); var own = 1.0; if (g.air.w > 0.0) { own = mix(0.4 + 0.3 * g.rain, 1.0, smoothstep(0.9, 1.0, airDeep(-e.z))); } let r = in.at.w * (1.0 + 1.5 * thick) * own; var v: Vary; v.q = in.position.xy; v.far = -e.z;
  v.color = in.tint * (0.55 + 0.9 * thick) * own * (1.0 - 0.8 * airAmount(in.at.xyz, g.eye)) * smoothstep(0.3, 1.5, v.far); v.clip = g.proj * (e + vec4f(in.position.xy * r, 0, 0)); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { let r = length(v.q); let z = behindDepth(screenUv(v.clip)); var a = max(0.0, 1.0 - r); a = a * a * (0.22 + 0.78 * exp(-r * 7.0)); return vec4f(v.color * a * smoothstep(-0.9, 0.35, z - v.far), 1); }` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.name = 'halos'; Object.assign(this.mesh, { visible: false, rests: true })
  }
  begin() { this.n = 0 }
  add(p: Vector3, c: Color, strength: number, size: number) { const i = this.n++; this.at.setXYZW(i, p.x, p.y, p.z, size); this.tint.setXYZ(i, c.r * strength, c.g * strength, c.b * strength) }
  end() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) this.at.needsUpdate = this.tint.needsUpdate = true }
}
