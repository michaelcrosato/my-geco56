// A ring that runs along the ground from a blow and throws whoever does not jump over it. The rules know exactly where it is, and it is drawn there, also on a floor that leans, turns or travels.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, Quaternion, Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { clamp, toColor, type Tint } from '../core/math'
import { Shader } from '../gpu/shader'
import { footingOf, type Threat } from '../ai/footing'

export interface RingOptions { r: number; speed: number; power: number; damage?: number; /** Can it be jumped over? */ jump: boolean; from?: Entity; by: string; color: Tint; hit?: (who: any) => any }
/** A wave with a white crest that breaks outwards and trails off behind. In the mesh y is the height, uv.x the angle and uv.y how far before or behind the crest, in metres. */
const WAVE = /* wgsl */`#include object, air, noise
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { at: vec3f, turn: f32, off: f32, y: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; let r = max(0.02, m.r + in.uv.y); v.at = place(o, vec3f(in.position.x * r, in.position.y * m.strong, in.position.z * r)); v.turn = in.uv.x; v.off = in.uv.y; v.y = in.position.y; v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let k = noise2(vec2f(v.turn * 26.0, v.off * 3.0 + g.time * 5.0)); let trail = smoothstep(-1.5, -0.1, v.off + 0.35 * (k - 0.5)); let crest = smoothstep(0.2, 0.36, v.y + 0.1 * (k - 0.5));
  let a = clamp(trail * trail * 0.8 + crest * 0.5, 0.0, 0.96) * m.strong * (1.0 - airAmount(v.at, g.eye)); return vec4f(mix(m.color * (0.75 + 0.5 * k), vec3f(1.35), crest) * g.white, a);
}`
/** Metres above the ground up to which it catches feet, and how thick it is. */
const HIGH = 0.45, THICK = 0.3, ROUND = 96, SHAPE = [[-1.5, 0.02], [-0.8, 0.06], [-0.35, 0.2], [-0.1, 0.38], [0.02, 0.44], [0.09, 0.3], [0.12, 0.02]], UP = new Vector3(0, 1, 0), _n = new Vector3(), _q = new Quaternion()
let wave: BufferGeometry | undefined
const waveOf = () => {
  if (wave) return wave; const n = SHAPE.length, p: number[] = [], uv: number[] = [], f: number[] = []; for (let i = 0; i <= ROUND; i++) { const a = i / ROUND * Math.PI * 2; SHAPE.forEach(([off, y], j) => { p.push(Math.sin(a), y, Math.cos(a)); uv.push(i / ROUND, off); if (i && j) { const q = i * n + j; f.push(q, q - 1, q - n, q - 1, q - n - 1, q - n) } }) }
  wave = new BufferGeometry(); wave.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); wave.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); wave.setIndex(f); return wave
}
export class Ring implements Threat {
  alive = true; /** How far it has come, in metres. */ now = 0.4; private met = new Set<Entity>(); private body?: Mesh; private r = { value: 0.4 }; private strong = { value: 1 }; /** What it runs over, and where on it that was. */ private on?: Entity; private own = new Vector3()
  constructor(readonly g: Game, /** Its middle. */ readonly at: Vector3, readonly o: RingOptions) {
    footingOf(g).perils.push(this); const on = o.speed ? g.physics.ground(at.x, at.z, at.y + 0.6)?.entity : undefined; if (on?.body?.kind === 'kinematic') { this.on = on; this.own.copy(at).sub(on.pos).applyQuaternion(_q.copy(on.quat).invert()) }
    if (!g.render) return; const m = this.body = new Mesh(waveOf(), new Shader({ name: 'ring on the ground', code: WAVE, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { color: { value: toColor(o.color).clone() }, r: this.r, strong: this.strong } })); m.userData.noCollide = true; m.frustumCulled = false; m.renderOrder = 6; m.name = 'ring on the ground'; g.render.pipeline.late.add(m); this.draw(0)
  }
  /** How high a place is above the ground it runs over. */
  private above(x: number, y: number, z: number) { const { at, on } = this; if (!on) return y - at.y; _n.copy(UP).applyQuaternion(on.quat); return y - at.y + ((x - at.x) * _n.x + (z - at.z) * _n.z) / _n.y }
  /** Seconds until it is here. */
  sweep(x: number, y: number, z: number, r: number) { if (!this.o.jump || Math.abs(this.above(x, y, z)) > 2) return Infinity; const d = Math.hypot(x - this.at.x, z - this.at.z); return d + r < this.now || d - r > this.o.r ? Infinity : Math.max(0, d - r - this.now) / this.o.speed }
  against(x: number, z: number) { const dx = this.at.x - x, dz = this.at.z - z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d } }
  tick(dt: number) {
    const { g, o, at, on } = this; this.now += o.speed * dt; if (this.now > o.r) { this.end(); return } if (on?.alive) at.copy(this.own).applyQuaternion(on.quat).add(on.pos)
    for (const e of g.all(o.by)) {
      if (this.met.has(e) || e === o.from || o.from?.team && e.team === o.from.team) continue; const x = e.pos.x - at.x, z = e.pos.z - at.z, d = Math.hypot(x, z), y = this.above(e.pos.x, e.pos.y, e.pos.z); if (Math.abs(d - this.now) > THICK + (e.radius ?? 0.4) * 0.6 || y < -1.5 || y > (o.jump ? HIGH : 3)) continue
      this.met.add(e); if (o.jump && e.grounded === false && y > 0.12 || o.hit?.(e) === false) continue; const k = o.power * (1 - 0.35 * this.now / o.r)
      g.blow(e, { from: o.from, power: k, dir: d > 0.05 ? { x: x / d, z: z / d } : { x: 0, z: 1 }, damage: o.damage, push: 3 + 5 * k, lift: 4 + 4 * k }); g.emit('struck', e, 'ring')
    }
  }
  /** @internal */ draw(alpha: number) { const m = this.body; if (!m) return; this.r.value = Math.max(0.05, this.now + (alpha - 1) * this.o.speed / 60); this.strong.value = clamp((this.o.r - this.now) / 1.4); m.position.copy(this.at); if (this.on) m.quaternion.setFromUnitVectors(UP, _n.copy(UP).applyQuaternion(this.on.quat)) }
  mend() { this.end() }
  /** One that nobody sees, so that its shader is there before the first. */
  static ready(g: Game) { const r = new Ring(g, new Vector3(0, -900, 0), { r: 1, speed: 0, power: 0, jump: true, by: '\u0000', color: '#ffffff' }); footingOf(g).perils.pop(); return r }
  end() { if (!this.alive) return; this.alive = false; const m = this.body; if (m) { m.removeFromParent(); (m.material as Shader).dispose() } }
}
