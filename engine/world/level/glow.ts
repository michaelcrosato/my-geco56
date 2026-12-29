// Flames, halos around lamps and the glass of lamps: everything about a fixture that shines. One draw call for all flames, one for all halos.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Object3D, OneFactor, Vector3, Vector4, ZeroFactor, OneMinusSrcAlphaFactor } from 'three'
import type { Game } from '../../game'
import { Shader } from '../../gpu/shader'
import type { LevelLamp, SunWindow } from './light'
import { LV } from './wgsl'

interface Flame { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp; /** It hangs from the ceiling, and goes with that when somebody looks in from above. */ top?: boolean }
interface Halo { x: number; y: number; z: number; size: number; color: Color; lamp?: LevelLamp; power: number }
/** Adds light to the picture and leaves its alpha alone. */
const ADD = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
/** Fire hides a little of what is behind it, or it would turn pink against a blue sky. */
const OVER = { ...ADD, blendDst: OneMinusSrcAlphaFactor } as const
const quad = (list: { x: number; y: number; z: number; size: number; color: Color }[], extra: (i: number) => number) => {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  const at = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4); list.forEach((f, i) => { at.set([f.x, f.y, f.z, f.size], i * 4); col.set([f.color.r, f.color.g, f.color.b, extra(i)], i * 4) })
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aCol', new InstancedBufferAttribute(col, 4)); g.instanceCount = list.length; return g
}
/** Flames and halos go with the wall they hang on when it is cut low, and are weaker in rooms nobody is in. */
const CUT = /* wgsl */`
fn cutAt(t: vec2f) -> vec4f { let size = vec2f(textureDimensions(planMap)); return textureSampleLevel(planMap, planMapS, (clamp(t, vec2f(0.5), m.grid.xy - 0.5) + vec2f(0, size.y - m.grid.y * (1.0 + m.nth))) / size, 0); } // as lvCut()
fn still(p: vec3f) -> f32 {
  if (m.cut.x < 0.5) { return 1.0; } let h = p.y - m.cut.z; let t = (p.xz - m.box.xy) * m.box.z; let d = 0.45 * m.box.z; let c = cutAt(t);
  let low = min(c, min(min(cutAt(t + vec2f(d, 0)), cutAt(t - vec2f(d, 0))), min(cutAt(t + vec2f(0, d)), cutAt(t - vec2f(0, d))))); let top = mix(low.r, low.b, m.cut.y);
  return select(mix(c.g, c.a, m.cut.y), 0.0, h > m.cut.w + 1.0 || (top < 0.99 && h > top * m.cut.w + 0.15));
}`, CUTS = { planMap: LV.planMap, cut: LV.cut, box: LV.box, grid: LV.grid, nth: LV.nth }
const SNOW = new Color('#ffffff')
export class Glow {
  flames: Flame[] = []; halos: Halo[] = []; private rays: { pos: number[]; q: number[]; col: number[]; idx: number[] } = { pos: [], q: [], col: [], idx: [] }; private meshes: Mesh[] = []
  constructor(readonly g: Game) {}
  /** Nobody sees the place it belongs to, or somebody does again. */
  show(on: boolean) { if (this.shown !== on) for (const m of this.meshes) m.visible = on; this.shown = on } private shown = true
  flame(x: number, y: number, z: number, size: number, color: Color, lamp?: LevelLamp, top?: boolean) { this.flames.push({ x, y, z, size, color, lamp, top }) }
  halo(x: number, y: number, z: number, size: number, color: Color, power = 1, lamp?: LevelLamp) { this.halos.push({ x, y, z, size, color, power, lamp }) }
  /** Dusty air that a window's sun lights up: a few thin sheets along the beam. */
  shaft(w: SunWindow, sun: Vector3, floor: number, color: Color, power: number) {
    const { pos, q, col, idx } = this.rays, P = (u: number, y: number, t: number) => { pos.push(w.x + (w.alongX ? u : 0) - sun.x * t, y - sun.y * t, w.z + (w.alongX ? 0 : u) - sun.z * t) }, end = (y: number) => (y - floor) / sun.y, n = 4, h = w.y1 - w.y0
    const sheet = (a: [number, number], b: [number, number], k: number) => { const i = pos.length / 3; P(...a, 0); P(...b, 0); P(...b, end(b[1])); P(...a, end(a[1])); q.push(-1, 0, 1, 0, 1, 1, -1, 1); for (let c = 0; c < 4; c++) col.push(color.r * k, color.g * k, color.b * k); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, y = w.y0 + h * v, u = w.half * (v * 2 - 1) * 0.9; sheet([-w.half, y], [w.half, y], power * h / 1.4); sheet([u, w.y0], [u, w.y1], power * w.half / 0.7) }
  }
  /** Daylight that falls through an opening in the ceiling: crossed sheets from top to bottom. */
  fall(x: number, z: number, w: number, d: number, top: number, low: number, color: Color, power: number) {
    const { pos, q, col, idx } = this.rays, sheet = (ax: number, az: number, bx: number, bz: number) => { const i = pos.length / 3; pos.push(x + ax, top, z + az, x + bx, top, z + bz, x + bx * 1.25, low, z + bz * 1.25, x + ax * 1.25, low, z + az * 1.25); q.push(-1, 0, 1, 0, 1, 1, -1, 1); for (let c = 0; c < 4; c++) col.push(color.r * power, color.g * power, color.b * power); idx.push(i, i + 1, i + 2, i, i + 2, i + 3) }
    for (const k of [-0.6, 0, 0.6]) { sheet(-w, d * k, w, d * k); sheet(w * k, -d, w * k, d) }
  }
  private cones: { x: number; y: number; z: number; h: number; r0: number; r1: number; color: Color; power: number; lamp: LevelLamp }[] = []; private falls: { kind: 'snow' | 'rain'; box: [number, number, number, number, number, number] }[] = []
  /** The light of a strong lamp in dusty air: a cone from its glass to the floor. */
  cone(x: number, y: number, z: number, h: number, r0: number, r1: number, color: Color, power: number, lamp: LevelLamp) { this.cones.push({ x, y, z, h, r0, r1, color, power, lamp }) }
  /** Snow or rain in a place without a roof. */
  fallIn(kind: 'snow' | 'rain', x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) { this.falls.push({ kind, box: [x0, y0, z0, x1, y1, z1] }) }
  private beams?: Mesh
  /** Drawn after all that is solid, and after the flames. */
  private late(m: Mesh, name: string) { m.frustumCulled = false; m.renderOrder = 7; m.name = name; this.g.render.pipeline.late.add(m); this.meshes.push(m) }
  private finishCones() {
    const { g } = this; if (this.cones.length) {
      const n = g.render.quality.name === 'low' ? 14 : 26, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = []
      for (const c of this.cones) { const at = pos.length / 3, s = (c.r1 - c.r0) / c.h; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319, u = Math.sin(a), v = Math.cos(a); for (const t of [0, 1]) { const r = c.r0 + (c.r1 - c.r0) * t; pos.push(c.x + u * r, c.y - c.h * t, c.z + v * r); nor.push(u, s, v, t); col.push(c.color.r, c.color.g, c.color.b, c.power) } } for (let i = 0; i < n; i++) { const q = at + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2) } }
      const b = new BufferGeometry(); b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); b.setAttribute('aN', new BufferAttribute(new Float32Array(nor), 4)); b.setAttribute('aCol', new BufferAttribute(new Float32Array(col), 4)); b.setIndex(idx)
      this.late(this.beams = new Mesh(b, new Shader({ name: 'cones', uniforms: { ...CUTS, shine: this.shine }, ...ADD, depthTest: false, side: 2, code: /* wgsl */`
#include behind, patches
struct In { position: vec3f, aN: vec4f, aCol: vec4f }
struct Vary { n: vec4f, color: vec4f, at: vec3f, far: f32 }
${CUT}
@vertex fn corner(in: In) -> Vary { var v: Vary; v.n = in.aN; v.color = vec4f(in.aCol.rgb, in.aCol.a * still(in.position)); v.at = in.position; let e = g.view * vec4f(in.position, 1); v.far = -e.z; v.clip = select(g.proj * e, vec4f(2, 2, 2, 1), g.air.w > 0.0); return v; } // not where the air itself shows light
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  var a = smoothstep(0.0, 0.8, behindDepth(screenUv(v.clip)) - v.far) * smoothstep(0.4, 2.2, v.far) * v.color.a * m.shine; if (a <= 0.001) { discard; }
  let to = normalize(g.eye - v.at); let e = min(abs(dot(normalize(v.n.xyz), to)) / max(length(to.xz), 0.25), 1.0); a *= e * e * (3.0 - 2.0 * e) * pow(1.0 - v.n.w, 1.35) * (0.62 + 0.76 * lvNoise(v.at.xy * 1.3 + v.at.zz * 0.9 + vec2f(g.time * 0.06, g.time * -0.05)));
  return vec4f(v.color.rgb * a * 0.085, 1);
}` })), 'cones')
    }
    for (const f of this.falls) {
      const near = this.cones.filter((c) => c.x > f.box[0] - 1 && c.x < f.box[3] + 1 && c.z > f.box[2] - 1 && c.z < f.box[5] + 1).slice(0, 6), [x0, y0, z0, x1, y1, z1] = f.box, n = Math.min(1400, Math.round((x1 - x0) * (z1 - z0) * (g.render.quality.name === 'low' ? 3 : 9))), list = Array.from({ length: n }, (_, i) => ({ x: (i * 0.7549) % 1, y: (i * 0.5698) % 1, z: (i * 0.3247 + i * i * 0.137) % 1, size: 0.6 + (i * 0.618) % 1, color: SNOW }))
      this.late(new Mesh(quad(list, (i) => (i * 0.4142) % 1), new Shader({ name: 'weather', flags: { RAIN: f.kind === 'rain' }, uniforms: { lamp: { value: Array.from({ length: 6 }, (_, i) => { const c = near[i]; return c ? new Vector4(c.x, c.y, c.z, (c.r1 - c.r0) / c.h) : new Vector4(0, -1e4, 0, 1) }) }, tone: { value: Array.from({ length: 6 }, (_, i) => near[i] ? near[i].color.clone().multiplyScalar(2.6 * Math.min(1.3, near[i].power)) : new Color(0)) }, from0: { value: new Vector3(x0, y0, z0) }, size: { value: new Vector3(x1 - x0, y1 - y0, z1 - z0) } }, ...ADD, depthTest: false, code: /* wgsl */`
#include behind
struct In { position: vec3f, aAt: vec4f, aCol: vec4f }
struct Vary { q: vec2f, far: f32, lit: vec3f }
@vertex fn corner(in: In) -> Vary {
  var v: Vary; v.q = in.position.xy; let pace = 0.8 + 0.4 * in.aCol.a; var q = in.aAt.xyz * m.size;
#if RAIN
  q += vec3f(g.time * 0.8, -g.time * 7.5 * pace, 0);
#else
  q += vec3f(g.time * 1.5 + sin(g.time * 1.3 + in.aCol.a * 40.0) * 0.35, -g.time * 1.1 * pace, 0);
#endif
  q = m.from0 + q - m.size * floor(q / m.size);
  for (var i = 0; i < 6; i++) { let l = m.lamp[i]; let h = l.y - q.y; let r = 0.3 + h * l.w; if (h > 0.0) { v.lit += m.tone[i].rgb * smoothstep(r * 1.25, r * 0.55, distance(l.xz, q.xz)) / (1.0 + h * h * 0.06); } }
  var e = g.view * vec4f(q, 1);
#if RAIN
  e = mix(e, g.view * vec4f(q + vec3f(0.03, 0.34, 0), 1), in.position.y); e.x += in.position.x * 0.0035;
#else
  e += vec4f(in.position.xy * 0.017 * in.aAt.w, 0, 0);
#endif
  v.far = -e.z; v.clip = g.proj * e; return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  if (behindDepth(screenUv(v.clip)) < v.far) { discard; }
#if RAIN
  let a = (1.0 - abs(v.q.x)) * (1.0 - abs(v.q.y)) * 0.12;
#else
  let a = smoothstep(1.0, 0.2, length(v.q)) * 0.42;
#endif
  return vec4f((vec3f(0.16, 0.24, 0.42) + v.lit) * a * smoothstep(0.3, 1.4, v.far), 1); // what falls is seen where a lamp shines on it
}` })), 'weather')
    }
  }
  /** Strength of all halos: they fade by day. */ readonly shine = { value: 1 }
  finish(root: Object3D) {
    this.finishCones()
    if (this.rays.idx.length) {
      const b = new BufferGeometry(), r = this.rays; b.setAttribute('position', new BufferAttribute(new Float32Array(r.pos), 3)); b.setAttribute('aQ', new BufferAttribute(new Float32Array(r.q), 2)); b.setAttribute('aCol', new BufferAttribute(new Float32Array(r.col), 3)); b.setIndex(r.idx)
      this.late(new Mesh(b, new Shader({ name: 'sunbeams', ...ADD, depthTest: false, side: 2, code: /* wgsl */`
#include behind, noise
struct In { position: vec3f, aQ: vec2f, aCol: vec3f }
struct Vary { q: vec2f, color: vec3f, at: vec3f, far: f32 }
@vertex fn corner(in: In) -> Vary { var v: Vary; v.q = in.aQ; v.color = in.aCol; v.at = in.position; let e = g.view * vec4f(in.position, 1); v.far = -e.z; v.clip = select(g.proj * e, vec4f(2, 2, 2, 1), g.air.w > 0.0); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let a = smoothstep(0.0, 0.7, behindDepth(screenUv(v.clip)) - v.far) * smoothstep(0.3, 1.6, v.far); if (a <= 0.0) { discard; }
  return vec4f(v.color * a * smoothstep(1.0, 0.55, abs(v.q.x)) * (1.0 - v.q.y) * (0.55 + 0.45 * (1.0 - v.q.y)) * (0.45 + 0.9 * noise3(v.at * 1.1 + g.time * vec3f(0.12, -0.07, 0.05))) * 0.055, 1);
}` })), 'sunbeams')
    }
    if (this.flames.length) {
      const m = this.fire = new Mesh(quad(this.flames, (i) => (i * 0.618) % 1 + (this.flames[i].top ? 1 : 0)), new Shader({ name: 'flames', uniforms: CUTS, ...OVER, code: /* wgsl */`
#include globals, patches
struct In { position: vec3f, aAt: vec4f, aCol: vec4f }
struct Vary { q: vec2f, color: vec4f }
${CUT}
@vertex fn corner(in: In) -> Vary {
  var v: Vary; v.q = in.position.xy; let shown = select(still(in.aAt.xyz), 0.0, in.aCol.a >= 1.0 && m.cut.x > 0.5); v.color = vec4f(in.aCol.rgb * shown, fract(in.aCol.a)); if (shown <= 0.0) { v.clip = vec4f(2, 2, 2, 1); return v; }
  let to = g.eye - in.aAt.xyz; let side = normalize(vec3f(to.z, 0, -to.x)); var up = normalize(mix(vec3f(0, 1, 0), cross(normalize(to), side), 0.35)); if (up.y < 0.0) { up = -up; }
  v.clip = g.viewProj * vec4f(in.aAt.xyz + side * in.position.x * in.aAt.w * 0.62 + up * (in.position.y + 0.72) * in.aAt.w + normalize(to) * in.aAt.w * 0.12, 1); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  if (v.color.r + v.color.g + v.color.b < 1e-4) { discard; } let t = g.time * 1.7 + v.color.a * 40.0; let y = v.q.y * 0.5 + 0.5; let x = v.q.x + (lvNoise(vec2f(y * 1.6 - t * 1.4, v.color.a * 17.0)) - 0.5) * y * 1.1;
  let lick = lvNoise(vec2f(v.q.x * 2.6 + v.color.a * 9.0, y * 2.4 - t * 2.3)) * 0.62 + lvNoise(vec2f(v.q.x * 5.7, y * 5.0 - t * 3.9 + v.color.a * 5.0)) * 0.38; let wide = 0.62 * pow(max(y, 0.0), 0.34) * pow(max(1.0 - y, 0.0), 0.72) * 1.55; let body = 1.0 - abs(x) / max(wide, 0.02) - (lick - 0.42) * (0.5 + 1.7 * y);
  let a = smoothstep(0.0, 0.42, body) * smoothstep(0.0, 0.07, y); let core = smoothstep(0.28, 0.95, body + (0.42 - y) * 0.55); if (a < 0.004) { discard; }
  var c = mix(v.color.rgb * vec3f(1.7, 0.5, 0.16), mix(v.color.rgb * vec3f(2, 1.25, 0.5), mix(v.color.rgb * 2.6, vec3f(2.4, 1.9, 1.05), 0.6), core), smoothstep(0.05, 0.75, core * 0.75 + (1.0 - y) * 0.35));
  c = mix(c, c * vec3f(0.5, 0.5, 0.8), smoothstep(0.16, 0.02, y) * 0.5); return vec4f(c * a * 1.9, a * 0.85);
}` })); m.frustumCulled = false; m.renderOrder = 6; m.name = 'flames'; root.add(m); this.meshes.push(m)
    }
    if (this.halos.length) this.late(this.aura = new Mesh(quad(this.halos, (i) => this.halos[i].power), new Shader({ name: 'level halos', uniforms: { ...CUTS, shine: this.shine }, ...ADD, depthTest: false, code: /* wgsl */`
#include behind
struct In { position: vec3f, aAt: vec4f, aCol: vec4f }
struct Vary { q: vec2f, color: vec3f, far: f32 }
${CUT}
@vertex fn corner(in: In) -> Vary { var v: Vary; v.q = in.position.xy; let e = g.view * vec4f(in.aAt.xyz, 1); v.far = -e.z; let own = select(1.0, 0.5, g.air.w > 0.0); v.color = in.aCol.rgb * (in.aCol.a * smoothstep(0.3, 2.0, v.far) * still(in.aAt.xyz) * 0.16 * m.shine * own); v.clip = g.proj * (e + vec4f(in.position.xy * in.aAt.w * own, 0, 0)); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let r = length(v.q); if (r > 1.0) { discard; } return vec4f(v.color * pow(1.0 - r, 2.4) * smoothstep(-0.25, 0.9, behindDepth(screenUv(v.clip)) - v.far + 0.35), 1); }` })), 'halos')
  }
  private aura?: Mesh; private fire?: Mesh; private lit: number[] = []; private was = new Float32Array(0)
  /** Halos and flames burn as their lamps do. */
  follow() {
    const b = this.beams?.geometry.attributes.aCol as BufferAttribute | undefined; if (b) { const per = b.count / this.cones.length; for (let i = 0; i < this.cones.length; i++) { const c = this.cones[i], l = c.lamp, v = l.on && l.power > 0 ? c.power * l.live : 0; if (Math.abs(b.getW(i * per) - v) < 0.002) continue; for (let k = 0; k < per; k++) b.setW(i * per + k, v); b.needsUpdate = true } }
    const f = this.fire?.geometry.attributes.aCol as BufferAttribute | undefined; if (f) for (let i = 0; i < this.flames.length; i++) { const q = this.flames[i], l = q.lamp; if (!l) continue; const v = l.on && l.power > 0 && l.live > 0.05 ? 1 : 0; if (this.lit[i] === v) continue; this.lit[i] = v; f.setXYZ(i, q.color.r * v, q.color.g * v, q.color.b * v); f.needsUpdate = true }
    const c = this.aura?.geometry.attributes.aCol as BufferAttribute | undefined, n = this.halos.length; if (!c || !n) return; if (this.was.length !== n) this.was = new Float32Array(n).fill(-1); const per = c.count / n; let changed = false
    for (let i = 0; i < n; i++) { const h = this.halos[i], l = h.lamp; if (!l) continue; const v = l.on && l.power > 0 ? h.power * l.live : 0; if (Math.abs(v - this.was[i]) < 0.002) continue; this.was[i] = v; changed = true; for (let k = 0; k < per; k++) c.setW(i * per + k, v) } if (changed) c.needsUpdate = true
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as Shader).dispose() } this.meshes = [] }
}
