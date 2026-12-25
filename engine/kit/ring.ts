// A ring that runs along the ground from a blow and throws whoever does not jump over it. The rules know exactly where it is, and it is drawn there.
import { CylinderGeometry, DoubleSide, Mesh, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { clamp, toColor, type Tint } from '../core/math'
import { Shader } from '../gpu/shader'
import { footingOf, type Threat } from '../ai/footing'

export interface RingOptions { r: number; speed: number; power: number; damage?: number; /** Can it be jumped over? */ jump: boolean; from?: Entity; by: string; color: Tint; hit?: (who: any) => any }
const WALL = /* wgsl */`#include object, air
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { at: vec3f, uv: vec2f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.at = place(o, in.position); v.uv = in.uv; v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let a = v.uv.x * 6.2832 * 24.0; let up = v.uv.y; let lick = 0.75 + 0.25 * sin(a + g.time * 13.0) * sin(a * 0.37 - g.time * 7.0); let k = m.strong * smoothstep(lick, lick * 0.15, up); let edge = smoothstep(0.24, 0.0, up);
  return vec4f(mix(m.color, vec3f(1), edge * 0.7) * (0.9 + 1.6 * edge) * k * (1.0 - airAmount(v.at, g.eye)), k * 0.6);
}`
/** Metres above the ground up to which it catches feet, and how thick it is. */
const HIGH = 0.45, THICK = 0.3
export class Ring implements Threat {
  alive = true; /** How far it has come, in metres. */ now = 0.4; private met = new Set<Entity>(); private wall?: Mesh; private strong = { value: 1 }
  constructor(readonly g: Game, readonly at: Vector3, readonly o: RingOptions) {
    footingOf(g).perils.push(this); if (!g.render) return
    const m = this.wall = new Mesh(new CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), new Shader({ name: 'ring on the ground', code: WALL, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { color: { value: toColor(o.color).clone() }, strong: this.strong } })); m.userData.noCollide = true; m.frustumCulled = false; m.renderOrder = 6; m.name = 'ring on the ground'; m.position.copy(at); g.render.pipeline.late.add(m); this.draw(0)
  }
  /** Seconds until it is here. */
  sweep(x: number, y: number, z: number, r: number) { if (Math.abs(y - this.at.y) > 2 || !this.o.jump) return Infinity; const d = Math.hypot(x - this.at.x, z - this.at.z); return d + r < this.now || d - r > this.o.r ? Infinity : Math.max(0, d - r - this.now) / this.o.speed }
  against(x: number, z: number) { const dx = this.at.x - x, dz = this.at.z - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d } }
  tick(dt: number) {
    const { g, o, at } = this; this.now += o.speed * dt; if (this.now > o.r) { this.end(); return }
    for (const e of g.all(o.by)) { if (this.met.has(e) || e === o.from || o.from?.team && e.team === o.from.team) continue; const x = e.pos.x - at.x, z = e.pos.z - at.z, d = Math.hypot(x, z), y = e.pos.y - at.y; if (Math.abs(d - this.now) > THICK + (e.radius ?? 0.4) * 0.6 || y < -1.5 || y > (o.jump ? HIGH : 3)) continue
      this.met.add(e); if (o.jump && e.grounded === false && y > 0.12) continue; if (o.hit?.(e) === false) continue; const fade = 1 - 0.35 * this.now / o.r; const k = o.power * fade; g.blow(e, { from: o.from, power: k, dir: d > 0.05 ? { x: x / d, z: z / d } : { x: 0, z: 1 }, damage: o.damage, push: 3 + 5 * k, lift: 4 + 4 * k }); g.emit('struck', e, 'ring') }
  }
  /** @internal */ draw(alpha: number) { const m = this.wall; if (!m) return; const r = Math.max(0.05, this.now + (alpha - 1) * this.o.speed / 60), left = clamp((this.o.r - this.now) / 1.4); m.scale.set(r, 0.62 * (0.4 + 0.6 * left), r); this.strong.value = left }
  mend() { this.end() }
  /** One that nobody sees, so that its shader is there before the first. */
  static ready(g: Game) { const r = new Ring(g, new Vector3(0, -900, 0), { r: 1, speed: 0, power: 0, jump: true, by: '\u0000', color: '#ffffff' }); footingOf(g).perils.pop(); r.now = 0.5; return r }
  end() { if (!this.alive) return; this.alive = false; const m = this.wall; if (m) { m.removeFromParent(); m.geometry.dispose(); (m.material as Shader).dispose() } }
}
