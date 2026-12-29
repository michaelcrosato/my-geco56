// A soft frame on the ground round what the next press is for: a square of a field, the feet of a thing that is about to be set down.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, Vector3 } from 'three'
import type { Game } from '../game'
import { damp, toColor, type Tint } from '../core/math'
import { Shader } from '../gpu/shader'

/** Brighter at its corners, breathing while it waits. In the mesh x and z run from -1 to 1. */
const FRAME = /* wgsl */`#include object, air
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f, p: vec2f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.p = in.position.xz; v.at = place(o, in.position); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let half = m.wide.xy; let q = abs(v.p) * (half + 0.12); let r = 0.16; let d = length(max(q - half + r, vec2f(0))) + min(max(q.x - half.x, q.y - half.y) + r, 0.0) - r;
  let rim = smoothstep(0.034, 0.012, abs(d + 0.03)); let near = smoothstep(half - 0.36, half - 0.2, q); let corner = near.x * near.y; let fill = smoothstep(0.0, -0.06, d) * (0.1 + 0.05 * sin(g.time * 4.0));
  let a = (rim * mix(0.35, 1.0, corner) + fill) * m.much; if (a < 0.004) { discard; } return vec4f(m.color * (1.0 + 0.6 * rim) * g.white, a * (1.0 - airAmount(v.at, g.eye)));
}`
/** Light that stands up from its rim, for where grass would hide it. */
const CURTAIN = /* wgsl */`#include object, air
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f, h: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.h = in.position.y; v.at = place(o, in.position); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let up = 1.0 - clamp(v.h, 0.0, 1.0); return vec4f(m.color * 1.3 * g.white, up * up * (0.34 + 0.08 * sin(g.time * 4.0)) * m.much * (1.0 - airAmount(v.at, g.eye))); }`
let plate: BufferGeometry | undefined, sides: BufferGeometry | undefined; const asked = new WeakSet<Game>()
const flat = (p: number[], i: number[]) => { const b = new BufferGeometry(); b.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); b.setIndex(i); return b }
export class Frame {
  readonly mesh: Mesh; private curtain?: Mesh; private tall = 0; private readonly u = { wide: { value: new Vector3(0.5, 0.5, 0) }, color: { value: new Color('#fff3c4') }, much: { value: 0 } }; private want = 0; private readonly to = new Vector3(NaN); private sx = 0.5; private sz = 0.5; private tx = 0.5; private tz = 0.5
  constructor(private readonly g: Game) {
    plate ??= flat([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], [0, 1, 2, 0, 2, 3])
    const m = this.mesh = new Mesh(plate, new Shader({ name: 'frame on the ground', code: FRAME, transparent: true, depthWrite: false, uniforms: this.u })); m.name = 'frame on the ground'; m.userData.noCollide = true; m.renderOrder = 5; m.frustumCulled = false; m.visible = false; g.scene.add(m)
  }
  /** Asks for its shaders before anybody needs one, once in a scene. */
  static ahead(g: Game) { if (!g.render || asked.has(g)) return; asked.add(g); g.onEnd(() => { asked.delete(g) }); const f = new Frame(g); f.rises(); const all = [f.mesh, f.curtain!]; for (const m of all) { m.removeFromParent(); m.visible = true } void g.render.pipeline.foresee(all, g.camera.three) }
  /** Round these many metres, or nowhere. tall: light stands up from it as high as this. */
  show(at?: Vector3, yaw = 0, sx = 0.5, sz = 0.5, color: Tint = '#fff3c4', tall = 0) { this.want = at ? 1 : 0; if (!at) return; this.tall = tall; if (tall) this.rises(); if (this.u.much.value < 0.05) { this.mesh.position.copy(at); this.sx = sx; this.sz = sz } this.to.copy(at); this.mesh.rotation.y = yaw; this.tx = sx; this.tz = sz; toColor(color, this.u.color.value) }
  private rises() {
    if (this.curtain) return; sides ??= flat([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 1, -1, 1, 1, -1, 1, 1, 1, -1, 1, 1], [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]); const m = this.curtain = new Mesh(sides, new Shader({ name: 'light round a place', code: CURTAIN, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { color: this.u.color, much: this.u.much } })); m.name = 'light round a place'; m.userData.noCollide = true; m.renderOrder = 5; m.frustumCulled = false; this.g.scene.add(m)
  }
  frame(dt: number) {
    const u = this.u, c = this.curtain; u.much.value = damp(u.much.value, this.want, 14, dt); this.mesh.visible = u.much.value > 0.02; if (c) c.visible = this.mesh.visible && this.tall > 0; if (!this.mesh.visible || !Number.isFinite(this.to.x)) return
    const { position: p } = this.mesh; p.set(damp(p.x, this.to.x, 22, dt), damp(p.y, this.to.y, 22, dt), damp(p.z, this.to.z, 22, dt)); this.sx = damp(this.sx, this.tx, 18, dt); this.sz = damp(this.sz, this.tz, 18, dt); u.wide.value.set(this.sx, this.sz, 0); this.mesh.scale.set(this.sx + 0.12, 1, this.sz + 0.12); if (c) { c.position.copy(p); c.rotation.copy(this.mesh.rotation); c.scale.set(this.sx + 0.04, this.tall, this.sz + 0.04) }
  }
  dispose() { for (const m of [this.mesh, this.curtain]) { m?.removeFromParent(); (m?.material as Shader | undefined)?.dispose() } }
}
