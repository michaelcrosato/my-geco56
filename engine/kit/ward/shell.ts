// The shell itself: plates of light round a body, brightest at the rim, that ring where a blow meets them, crack while they give way, and fall apart plate by plate. Whoever is in it stays in sight.
import { CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, SphereGeometry, Vector3, Vector4 } from 'three'
import type { Game } from '../../game'
import type { Ward } from '../ward'
import { clamp } from '../../core/math'
import { Shader } from '../../gpu/shader'

const CODE = /* wgsl */`#include object, air, behind
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec3f, q: vec3f, n: vec3f }
fn spotIn(cell: vec3f) -> vec3f { let k = vec3f(dot(cell, vec3f(127.1, 311.7, 74.7)), dot(cell, vec3f(269.5, 183.3, 246.1)), dot(cell, vec3f(113.5, 271.9, 124.6))); return fract(sin(k) * 43758.5453); }
@vertex fn corner(in: In) -> Vary {
  let o = thing(in.slot); var v: Vary; v.q = in.position; let burst = 1.0 + m.wardHow.y * 0.5; v.at = place(o, in.position * burst); v.n = face(o, in.position); v.clip = g.viewProj * vec4f(v.at, 1); return v;
}
@fragment fn paint(v: Vary, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let here = m.wardHow.x; let gone = m.wardHow.y; let worn = m.wardHow.z; let q = normalize(v.q);
  // Plates: every place belongs to the nearest of some points, and lies by so much on its side of the seam.
  let p = q * 2.6 + 7.0; let base = floor(p); var near = 9.0; var next = 9.0; var id = vec3f(0);
  for (var i = 0; i < 27; i++) { let cell = base + vec3f(f32(i % 3) - 1.0, f32((i / 3) % 3) - 1.0, f32(i / 9) - 1.0); let d = distance(p, cell + 0.15 + 0.7 * spotIn(cell)); if (d < near) { next = near; near = d; id = cell; } else if (d < next) { next = d; } }
  let own = spotIn(id + 3.7); let seam = smoothstep(0.02 + 0.16 * worn, 0.0, next - near); if (gone > 0.0 && own.x < gone * 1.25) { discard; }
  // It grows from the feet up, with a bright edge.
  let up = q.y * 0.5 + 0.5; let edge = here * 1.25 - up; if (edge < 0.0) { discard; } let growing = smoothstep(0.16, 0.0, edge) * step(here, 0.999);
  let look = normalize(g.eye - v.at); let across = abs(dot(look, normalize(v.n))); let rim = pow(1.0 - across, 2.6);
  // Where a blow met it a ring runs out over it.
  let since = g.time - m.wardHit.w; let away = acos(clamp(dot(q, m.wardHit.xyz), -1.0, 1.0)); let off = (away - since * 6.0) * 4.0; let wave = exp(-off * off) * exp(-since * 3.0) + exp(-away * 3.4) * exp(-since * 9.0) * 1.4; let struck = select(0.0, wave, since >= 0.0 && since < 2.0);
  let gleam = pow(max(0.0, dot(reflect(-look, normalize(v.n + (own - 0.5) * 0.7)), g.sunDir)), 24.0) * 0.5; let breath = 0.85 + 0.15 * sin(g.time * 1.7 + own.y * 6.0);
  var light = rim * 0.95 * breath + seam * (0.1 + 0.5 * rim + 1.1 * struck + 0.9 * worn) + own.z * 0.05 + struck * 0.5 + growing * 1.6 + gleam; light *= select(0.4, 1.0, front);
  let gap = behindDepth(screenUv(v.clip)) - dot(v.at - g.eye, g.look); let foot = smoothstep(0.35, 0.0, gap) * 0.5; let fade = smoothstep(0.6, 1.6, distance(g.eye, v.at)) * (1.0 - gone) * (1.0 - airAmount(v.at, g.eye)); light = (light + foot) * smoothstep(0.0, 0.04, gap);
  let tint = mix(m.wardColor, vec3f(1), clamp(light * 0.35 - 0.1 + struck * 0.3, 0.0, 0.7)); let a = clamp(light * 0.75 + 0.05, 0.0, 0.85) * fade; return vec4f(tint * light * g.white * 1.1 * fade, a * select(0.3, 0.55, front));
}`
interface Shown { w: Ward; mesh: Mesh<SphereGeometry, Shader>; how: Vector4; hit: Vector4; half: Vector3; mid: number }
/** Seconds in which it grows and in which it falls apart. */
const GROWS = 0.7, FALLS = 0.45
let ball: SphereGeometry | undefined

export class Shells {
  private list: Shown[] = []; private ready = false
  constructor(readonly g: Game, readonly live: readonly Ward[]) {}
  add(w: Ward) {
    const { g } = this; if (!g.fx) return; if (!this.ready) { this.ready = true; g.fx.define('_ward', { about: 'A shell falls apart', color: '#8fdcff', light: { power: 2.4, range: 9, seconds: 0.35 }, bend: 2.2, layers: [
      { sprite: 'glow', life: 0.18, size: [1.6, 3], power: [2.2, 0], vary: 0 }, { sprite: 'ring', life: 0.34, size: [0.9, 4.4], power: [2.2, 0.3], wear: [0, 0.9], vary: 0 }, { mesh: 'glass', count: 26, size: 0.24, vary: 0.8, shape: 'shell', r: 0.95, go: 'out', spread: 0.7, speed: [3, 8], lift: [0.5, 3], life: [0.7, 1.4], gravity: 13 },
      { sprite: 'shard', count: 16, shape: 'shell', r: 0.9, go: 'out', speed: [2, 6], drag: 2.4, gravity: 5, life: [0.4, 0.9], size: [[0, 0.3], [1, 0]], power: 1.6, spin: 5 }, { sprite: 'glint', count: 14, delay: [0, 0.25], life: [0.25, 0.5], shape: 'ball', r: 1.3, size: [0, 0.4, 0], power: 3, spin: 1.5 }] }) }
    ball ??= new SphereGeometry(1, 40, 28); const how = new Vector4(0, 0, 0, 0), hit = new Vector4(0, 0, 1, -9), { box } = g.fx.system.shapeOf(w.e), who = w.e as { radius?: number; rig?: unknown }, high = Math.max(0.3, box.max.y - box.min.y), x = Math.max(box.max.x - box.min.x, (who.radius ?? 0.2) * 2) / 2, z = Math.max(box.max.z - box.min.z, (who.radius ?? 0.2) * 2) / 2, wide = who.rig ? Math.max(high * 0.36, (who.radius ?? 0) * 1.7) /* arms reach out farther than bodies at rest */ : 0
    const mesh = new Mesh(ball, new Shader({ name: 'ward', code: CODE, uniforms: { wardColor: { value: w.color }, wardHow: { value: how }, wardHit: { value: hit } }, side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }))
    mesh.name = 'ward'; mesh.renderOrder = 7; mesh.frustumCulled = false; mesh.userData.noCollide = true; mesh.userData.effect = true; g.render.pipeline.late.add(mesh); this.list.push({ w, mesh, how, hit, half: new Vector3(Math.max(x * 1.25, wide) + 0.12, high * 0.58 + 0.1, Math.max(z * 1.25, wide) + 0.12), mid: (box.min.y + box.max.y) / 2 })
  }
  private drop(s: Shown) { s.mesh.removeFromParent(); s.mesh.material.dispose() }
  clear() { for (const s of this.list) this.drop(s); this.list = [] }
  frame() {
    const { g } = this, now = g.time; for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i], { w, mesh, how, hit } = s, { e } = w; if (w.over || !g.entities.includes(e)) { this.drop(s); this.list.splice(i, 1); continue }
      const gone = w.on ? 0 : clamp((now - w.gone) / FALLS), there = w.on && e.alive || gone < 1 && w.gone > 0; mesh.visible = there && e._ob.visible; if (!mesh.visible) continue
      how.set(clamp((now - w.came) / GROWS), gone, w.on ? clamp(1 - w.left / w.most) * 0.9 : 1, 0); const p = e.drawnAt, { x, y, z } = w.hit, c = Math.cos(e.yaw), n = Math.sin(e.yaw); hit.set(x * c - z * n, y, x * n + z * c, w.hitAt); mesh.position.set(p.x, p.y + s.mid, p.z); mesh.rotation.y = e.yaw; mesh.scale.copy(s.half)
    }
  }
}
