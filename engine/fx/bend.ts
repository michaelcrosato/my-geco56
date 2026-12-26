// Bends the picture behind it: rings of pressed air from blasts, and the shimmer of heat.
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector3, DynamicDrawUsage, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three'
import type { Game } from '../game'
import { Shader } from '../gpu/shader'

const CODE = /* wgsl */`#include behind
struct In { ball: vec4f, how: vec4f }
struct Vary {
  q: vec2f,
  far: f32,           // metres straight ahead to its middle
  @flat how: vec4f,   // strength, width of the ring as a share of it, radius in metres, half its height on the screen
}
@vertex fn corner(in: In, @builtin(vertex_index) i: u32) -> Vary {
  let q = vec2f(select(-1.0, 1.0, i == 1u || i == 2u), select(-1.0, 1.0, i > 1u)); let e = g.view * vec4f(in.ball.xyz, 1); return Vary(g.proj * (e + vec4f(q * in.ball.w, 0, 0)), q, -e.z, vec4f(in.how.xy, in.ball.w, in.ball.w * g.proj[1][1] / max(-e.z, 0.2) * 0.5));
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); if (r >= 1.0) { discard; } let w = v.how.y; let uv = screenUv(v.clip); let gap = behindDepth(uv) - v.far + sqrt(max(1.0 - r * r, 0.0)) * v.how.z * 0.6;
  let k = v.how.x * smoothstep(1.0 - w, 1.0 - w * 0.35, r) * smoothstep(1.0, 1.0 - w * 0.35, r) * clamp(gap / (0.2 + v.how.z * 0.2), 0.0, 1.0) * smoothstep(0.35, 1.1, v.far / v.how.z); if (k < 0.004) { discard; }
  let d = v.q / max(r, 1e-3) * vec2f(g.size.y / g.size.x, -1) * k * min(v.how.w, 0.5) * 0.2; let c = vec3f(behindColor(uv - d * 1.12).r, behindColor(uv - d).g, behindColor(uv - d * 0.88).b); let a = smoothstep(0.0, 0.25, k); return vec4f(c * (1.0 + k * 0.25) * a, a);
}`

interface Ring { p: Vector3; r: number; age: number; life: number; power: number; wide: number }
export class Bends {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>; private list: Ring[] = []; private a = new InstancedBufferAttribute(new Float32Array(16 * 4), 4); private b = new InstancedBufferAttribute(new Float32Array(16 * 4), 4); private asking = false
  constructor(readonly g: Game) {
    const geo = new InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 0, 2, 3]); this.a.setUsage(DynamicDrawUsage); this.b.setUsage(DynamicDrawUsage); geo.setAttribute('ball', this.a); geo.setAttribute('how', this.b); geo.instanceCount = 0
    this.mesh = new Mesh(geo, new Shader({ name: 'bent air', code: CODE, depthWrite: false, depthTest: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2 }))
    // Drawn first: it shows a copy of the solid scene, and would wipe out marks, water and other effects drawn before it.
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = -20; this.mesh.name = 'bent air'
  }
  add(p: Vector3, r: number, seconds: number, power = 1) { if (this.g.render.quality.name === 'low') return; if (this.list.length >= 16) this.list.shift(); this.list.push({ p: p.clone(), r, age: 0, life: seconds, power, wide: 0.5 }) }
  frame(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].age += dt) >= this.list[i].life) this.list.splice(i, 1)
    this.list.forEach((x, i) => { const t = x.age / x.life, k = 1 - (1 - t) ** 3; this.a.setXYZW(i, x.p.x, x.p.y, x.p.z, x.r * (0.12 + 0.88 * k)); this.b.setXYZW(i, x.power * (1 - t) ** 1.3, x.wide * (1 - t * 0.55), 0, 0) }); this.mesh.geometry.instanceCount = this.list.length; this.a.needsUpdate = this.b.needsUpdate = true
    const pipe = this.g.render.pipeline; if (this.busy !== this.asking) { this.asking = this.busy; pipe.needsCopy += this.asking ? 1 : -1 }
  }
  get busy() { return this.list.length > 0 }
  clear() { this.list.length = 0; if (this.asking) { this.asking = false; this.g.render.pipeline.needsCopy-- } }
}
