// The soft light that hangs in the air around lamps, larger where the air is thick. Where the air itself shows light (render/air.ts) only the glare right around the lamp is left of it.
import { AdditiveBlending, MultiplyBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Color, type Vector3 } from 'three'
import { Shader } from '../gpu/shader'

const MOST = 48, BACKED = 12
export class Halos {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>; private at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private tint = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3); private n = 0
  readonly shade: Mesh<InstancedBufferGeometry, Shader>; private spot = new InstancedBufferAttribute(new Float32Array(BACKED * 4), 4); private dark = new InstancedBufferAttribute(new Float32Array(BACKED), 1)
  constructor() {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', this.at); g.setAttribute('tint', this.tint)
    this.mesh = new Mesh(g, new Shader({ name: 'halo', transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, code: /* wgsl */`
#include air, behind
struct In { position: vec3f, at: vec4f, tint: vec3f }
struct Vary { q: vec2f, color: vec3f, far: f32 }
@vertex fn corner(in: In) -> Vary {
  let e = g.view * vec4f(in.at.xyz, 1); let thick = clamp((g.fog.x + g.fogMix.z * 0.5) * 90.0, 0.0, 1.0); let own = select(1.0, 0.4, g.air.w > 0.0); let r = in.at.w * (1.0 + 1.5 * thick) * own; var v: Vary; v.q = in.position.xy; v.far = -e.z;
  v.color = in.tint * (0.55 + 0.9 * thick) * own * (1.0 - 0.8 * airAmount(in.at.xyz, g.eye)) * smoothstep(0.3, 1.5, v.far); v.clip = g.proj * (e + vec4f(in.position.xy * r, 0, 0)); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { let r = length(v.q); let z = behindDepth(screenUv(v.clip)); var a = max(0.0, 1.0 - r); a = a * a * (0.22 + 0.78 * exp(-r * 7.0)); return vec4f(v.color * a * smoothstep(-0.9, 0.35, z - v.far), 1); }` }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.name = 'halos'; this.mesh.visible = false
    const b = new InstancedBufferGeometry(); b.setAttribute('position', g.attributes.position); b.setIndex(g.index); b.setAttribute('spot', this.spot); b.setAttribute('dark', this.dark)
    this.shade = new Mesh(b, new Shader({ name: 'backing', transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: MultiplyBlending, code: /* wgsl */`
#include behind
struct In { position: vec3f, spot: vec4f, dark: f32 }
struct Vary { q: vec2f, far: f32, dark: f32 }
@vertex fn corner(in: In) -> Vary { let e = g.view * vec4f(in.spot.xyz, 1); var v: Vary; v.q = in.position.xy; v.far = -e.z; v.dark = in.dark; v.clip = g.proj * (e + vec4f(in.position.xy * vec2f(0.8, 0.95) * in.spot.w, 0, 0)); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let z = behindDepth(screenUv(v.clip)); let a = max(0.0, 1.0 - dot(v.q, v.q)); return vec4f(vec3f(1.0 - v.dark * a * a * smoothstep(1.2, 4.5, z - v.far)), 1); }` })); this.shade.frustumCulled = false; this.shade.renderOrder = -5; this.shade.name = 'backing'; this.shade.visible = false
  }
  begin() { this.n = 0 }
  private backs = 0
  /** Views with several small people: whatever lies behind one of them is a little darker right around the body, so that it stands out from a pale sky or a busy street. Nobody notices it as such. */
  back(p: Vector3, height: number, strength: number) { if (this.backs >= BACKED) return; const i = this.backs++; this.spot.setXYZW(i, p.x, p.y + height * 0.52, p.z, height); this.dark.setX(i, strength) }
  backed() { const m = this.shade; m.visible = this.backs > 0; m.geometry.instanceCount = this.backs; if (this.backs) this.spot.needsUpdate = this.dark.needsUpdate = true; this.backs = 0 }
  add(p: Vector3, c: Color, strength: number, size: number) { if (this.n >= MOST) return; const i = this.n++; this.at.setXYZW(i, p.x, p.y, p.z, size); this.tint.setXYZ(i, c.r * strength, c.g * strength, c.b * strength) }
  end() { this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) this.at.needsUpdate = this.tint.needsUpdate = true }
}
