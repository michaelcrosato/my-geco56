// Everything that flies without a model of its own, drawn together: streaks of light that turn towards the eye, one draw call for hundreds.
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Color } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { Shader } from '../gpu/shader'
import { LIGHT } from './garage/bodyshop'

/** A shot as the layer sees it. */
export interface Streak extends Entity { _glow: Color; _thick: number; _long: number }
export class Streaks {
  readonly list: Streak[] = []; private mesh?: Mesh<InstancedBufferGeometry, Shader>; private a!: InstancedBufferAttribute; private b!: InstancedBufferAttribute; private c!: InstancedBufferAttribute; private room = 0
  constructor(readonly g: Game) {}
  private grow(n: number) {
    this.room = Math.max(64, n * 2); this.mesh?.geometry.dispose(); const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const make = (k: string) => { const a = new InstancedBufferAttribute(new Float32Array(this.room * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(k, a); return a }; this.a = make('head'); this.b = make('tail'); this.c = make('hue')
    if (this.mesh) { this.mesh.geometry = g; return }
    this.mesh = new Mesh(g, new Shader({ ...LIGHT, name: 'shots', side: DoubleSide, uniforms: { uPixel: { value: 0.001 } }, code: /* wgsl */`#include globals
struct In { position: vec3f, head: vec4f, tail: vec4f, hue: vec4f }
struct Vary { q: vec2f, @flat hue: vec4f, long: f32 }
// Seen from the side a line, from behind a ball: the ends always stand off by the thickness, and far ones never get thinner than a pixel.
@vertex fn corner(in: In) -> Vary {
  var a = g.view * vec4f(in.head.xyz, 1); var b = g.view * vec4f(in.tail.xyz, 1); let near = -0.3; if (b.z > near && a.z < near) { b = mix(a, b, (near - a.z) / (b.z - a.z)); } else if (a.z > near && b.z < near) { a = mix(b, a, (near - b.z) / (a.z - b.z)); }
  var d = a.xy / -a.z - b.xy / -b.z; let l = length(d); d = select(vec2f(0, 1), d / l, l > 1e-5); var p = select(b, a, in.position.y > 0.5); let w = in.head.w * 3.0; let thin = -p.z * m.uPixel * 2.6; let k = max(w, thin); let long = l * max(0.1, -p.z) / k; p += vec4f((vec2f(-d.y, d.x) * in.position.x + d * (in.position.y * 2.0 - 1.0)) * k, 0, 0);
  return Vary(g.proj * p, vec2f(in.position.x, in.position.y * (long + 2.0) - 1.0), vec4f(in.hue.rgb, in.hue.a * min(1.0, 0.35 + 0.65 * w / thin) * smoothstep(0.2, 2.5, -p.z)), long);
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(vec2f(v.q.x, select(max(0.0, v.q.y - v.long), v.q.y, v.q.y < 0.0))); if (r > 1.0) { discard; } let along = select(1.0, clamp(v.q.y / v.long, 0.0, 1.0), v.long > 0.05); let body = exp(-r * r * 7.0) - 0.0009; let core = smoothstep(0.34, 0.12, r);
  return vec4f((v.hue.rgb * body * 2.4 + mix(v.hue.rgb, vec3f(1), 0.72) * core * 3.6) * (0.12 + 0.88 * along * along) * v.hue.a, 0);
}` }))
    this.mesh.frustumCulled = false; this.mesh.name = 'shots'; this.mesh.renderOrder = 6; this.mesh.userData.noCollide = true
  }
  /** There, but empty: its shader is made with the scene, not with the first shot. */ ready() { if (!this.mesh) this.grow(1); this.mesh!.geometry.instanceCount = 0; this.g.scene.add(this.mesh!) }
  frame(alpha: number) {
    const L = this.list; let n = 0; for (let i = L.length - 1; i >= 0; i--) if (!L[i].alive) { L[i] = L[L.length - 1]; L.pop() }
    if (!L.length) { if (this.mesh) this.mesh.geometry.instanceCount = 0; return } if (L.length > this.room) this.grow(L.length)
    const A = this.a.array as Float32Array, B = this.b.array as Float32Array, C = this.c.array as Float32Array
    for (const s of L) {
      const v = s.vel, speed = v.length() || 1, k = s._jump ? 1 : alpha, x = s._p0.x + (s.pos.x - s._p0.x) * k, y = s._p0.y + (s.pos.y - s._p0.y) * k, z = s._p0.z + (s.pos.z - s._p0.z) * k, len = Math.min(s._long, speed * Math.max(0, s.age - (1 - k) / 60)) / speed, o = n++ * 4
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = s._thick * s.scale.x; B[o] = x - v.x * len; B[o + 1] = y - v.y * len; B[o + 2] = z - v.z * len; C[o] = s._glow.r; C[o + 1] = s._glow.g; C[o + 2] = s._glow.b; C[o + 3] = s.visible ? 1 : 0
    }
    const m = this.mesh!, r = this.g.render; if (m.parent !== this.g.scene) this.g.scene.add(m); m.geometry.instanceCount = n; m.material.uniforms.uPixel.value = 2 * Math.tan(r.rigs[0].three.fov * Math.PI / 360) / Math.max(200, r.height)
    for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
  }
  clear() { this.list.length = 0; this.mesh?.removeFromParent() }
}
