// Heroes and bosses stand out from what lies behind them when they are seen from above or from the side: a soft edge of light round them, or of shade where the ground is pale. How much of it they
// need is measured in the picture itself: the colours of the body against those that surround it, for every view, at any time of day. Whoever stands out anyway has none, and nobody notices it as such.
import { Box3, CustomBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, Vector3, ZeroFactor, type Object3D } from 'three'
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import { Shader } from '../gpu/shader'
import { SHAPES } from '../render/pipeline'
import { hiddenTwin } from './merge'

/** So many at once. */
const MOST = 12
const EDGE = /* wgsl */`
#include behind, glass, maths
struct In { position: vec3f, body: vec4f, wide: f32 }
/// light, dark: how much of an edge it needs, 0..1. pale: how pale the ground is.
struct Vary { q: vec2f, @flat far: f32, @flat light: f32, @flat dark: f32, @flat pale: f32 }
/// Where on the screen a place is, 0..1 from the top left, and how many metres ahead.
fn onScreen(p: vec3f) -> vec3f { let c = g.viewProj * vec4f(p, 1); return vec3f(c.x / c.w * 0.5 + 0.5, 0.5 - c.y / c.w * 0.5, dot(p - g.eye, g.look)); }
@vertex fn corner(in: In) -> Vary {
  let tall = in.body.w; let wide = in.wide; let mid = in.body.xyz + vec3f(0, tall * 0.52, 0); let e = g.view * vec4f(mid, 1); let x = g.toWorld[0].xyz; let y = g.toWorld[1].xyz; let half = vec2f(max(tall * 0.8, wide * 1.8), max(tall * 0.95, wide * 1.8));
  var v: Vary; v.q = in.position.xy; v.far = -e.z; v.clip = g.proj * (e + vec4f(in.position.xy * half, 0, 0));
  // Many looks, so that a floor of stones does not make it flicker: on the body in two rows, and all around it in two rings.
  var own = vec4f(0); for (var i = 0; i < 14; i++) { let s = onScreen(in.body.xyz + vec3f(0, tall * (0.12 + 0.06 * f32(i)), 0) + x * wide * select(-0.25, 0.25, i % 2 == 0)); if (abs(behindDepth(s.xy) - s.z) < wide * 2.0) { own += vec4f(behindColor(s.xy), 1); } }
  var all = vec4f(0); for (var i = 0; i < 24; i++) { let a = f32(i) * PI / 12.0; let s = onScreen(mid + (x * cos(a) * (wide + tall * 0.2) + y * sin(a) * max(tall * 0.62, wide)) * select(1.0, 1.4, i % 2 == 0)); if (behindDepth(s.xy) > v.far - wide) { all += vec4f(behindColor(s.xy), 1); } }
  if (own.a < 0.5 || all.a < 0.5) { return v; } let ground = all.rgb / all.a; let least = 0.008 * g.white; let apart = length(log2((own.rgb / own.a + least) / (ground + least))); // in stops, brighter, darker or of another colour
  v.pale = lum(ground) / g.white; let need = 1.0 - smoothstep(0.9, 2.2, apart); let turn = smoothstep(0.35, 0.45, v.pale); v.light = need * (1.0 - turn); v.dark = need * turn; return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let uv = screenUv(v.clip); let z = behindDepth(uv); let a = max(0.0, 1.0 - dot(v.q, v.q)); let shade = 0.34 * smoothstep(0.1, 0.3, v.pale) * a * a * smoothstep(1.2, 4.5, z - v.far); let px = vec2i(v.clip.xy); if (v.light + v.dark <= 0.0 || glassAt(px) < 1.0) { return vec4f(0, 0, 0, shade); } // what lies far behind it is a little darker
  let wide = 5.0 * max(0.7, g.size.y / 900.0); var sum = 0.0; var near = 1e9; for (var i = 0; i < 16; i++) { let t = f32(i) * 2.39996; let d = glassAt(px + vec2i(round(vec2f(cos(t), sin(t)) * wide * sqrt((f32(i) + 0.5) / 16.0)))); if (d < 1.0) { sum += 0.125; near = min(near, metres(1.0 - d)); } }
  let k = min(1.0, sum) * step(near - 0.4, z) * smoothstep(1.0, 0.8, max(abs(v.q.x), abs(v.q.y))); // nothing where something stands before the body
  return vec4f((behindColor(uv) * mix(0.9, 0.45, smoothstep(0.12, 0.22, v.pale)) + vec3f(0.86, 0.94, 1.0) * 0.02 * g.white) * k * v.light, 1.0 - (1.0 - shade) * (1.0 - 0.4 * k * v.dark));
}`
/** What is known of a body: all that throws its shadow is its shape, things in its hands as well. That may change. */
interface Body { meshes: Mesh[]; wide: number; tall: number; seen: number }
class Outlines {
  private at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); private wide = new InstancedBufferAttribute(new Float32Array(MOST), 1); private n = 0; private turn = 0; private held = false; private bodies = new Map<Entity, Body>()
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>
  constructor(readonly g: Game) {
    const q = new InstancedBufferGeometry(); q.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('body', this.at); q.setAttribute('wide', this.wide)
    this.mesh = new Mesh(q, new Shader({ name: 'outline', transparent: true, depthWrite: false, depthTest: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, uniforms: { glassDepth: SHAPES }, code: EDGE })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.name = 'outline'
  }
  /** A new scene: whoever had an edge is gone. */
  clear() { this.bodies.clear(); this.held = false }
  /** Once per drawn frame, when everybody has their pose. */
  frame() {
    const { g, bodies } = this, { pipeline: P, rigs } = g.render, { shapes } = P.drawer, herd = g.herd.edges; this.n = 0; this.turn++; shapes.clear(); herd.begin()
    if (rigs.some((r) => r.play > 0)) { for (const p of g.players) this.add(p.entity); for (const { mode, target: T } of rigs) if (mode === 'group' && Array.isArray(T)) for (const e of T as Entity[]) this.add(e); for (const e of g.entities) if (e.maxHp > 0 && (e.is('boss') || e.brain?.kind === 'boss')) this.add(e) }
    herd.end(); if (herd.visible) shapes.add(herd); for (const [e, b] of bodies) if (b.seen !== this.turn) bodies.delete(e)
    const m = this.mesh, on = this.n > 0; if (m.parent !== P.late) P.late.add(m); m.visible = on; m.geometry.instanceCount = this.n; if (on) this.at.needsUpdate = this.wide.needsUpdate = true; if (on !== this.held) { this.held = on; P.needsCopy += on ? 1 : -1 }
  }
  private add(e?: Entity) {
    if (!e?.alive || !e.visible || e.parent || this.n >= MOST) return; const x = e as any, { g } = this; let b = this.bodies.get(e); if (b?.seen === this.turn) return
    if (!b || (this.turn + e.id) % 40 === 0) {
      const was = b; b = { meshes: [], wide: x.radius ?? 0, tall: x.height ?? 0, seen: 0 }; this.bodies.set(e, b); const own = e.object; /* no longer drawn together with others of its kind */ own.traverse((o) => { if ((o as Mesh).isMesh && o.castShadow) b!.meshes.push(o as Mesh) })
      if (!b.tall) if (was) { b.wide = was.wide; b.tall = was.tall } else { const s = _b.setFromObject(own).getSize(_v); b.tall = Math.max(0.2, s.y); b.wide = Math.max(s.x, s.z) / 2 }
      if (!was && x.player) if (x._row >= 0) g.herd.ahead(g.herd.behind); else void g.render.pipeline.foresee(b.meshes.map(hiddenTwin), g.camera.three) // whoever plays may step behind a wall at any moment
    }
    b.seen = this.turn; const p = e._ob.position, i = this.n++; this.at.setXYZW(i, p.x, p.y, p.z, b.tall); this.wide.setX(i, b.wide || b.tall * 0.2); for (const m of b.meshes) g.render.pipeline.drawer.shapes.add(m)
    if (x._row >= 0 && g.herd.mesh.getVisibleAt(x._row)) { g.herd.mesh.getMatrixAt(x._row, _m); g.herd.edges.copy1(x._row, g.herd.mesh.getGeometryIdAt(x._row), _m) }
  }
}
const all = new WeakMap<Game, Outlines>(), _m = new Matrix4(), _b = new Box3(), _v = new Vector3()
export const outlinePlugin: Plugin = { name: 'outline', order: 49, install(g) { all.set(g, new Outlines(g)) }, sceneStart(g) { all.get(g)!.clear() }, frame(g) { all.get(g)!.frame() } }
