// The shore in the mirror of still water. Every pixel of the solid picture is thrown to where the water shows it, all of them at once, by the card itself: so a whole lake costs as much as
// a puddle, and what comes out is a picture like any other: with smaller copies of itself, so that rough water blurs it instead of breaking it into sparks.
// For devices of the middle; the best follow a ray for every pixel instead (mirrored() in gpu/parts.ts), which shows ripples better. Needs WebGPU: without it each pixel of the water looks for itself, where the device can.
import { Vector3 } from 'three'
import type { Sheet } from '../gpu/pictures'
import { Work } from '../gpu/work'
import type { Pipeline, View } from './pipeline'

const THROW = /* wgsl */`#include behind
@compute @workgroup_size(8, 8) fn throwBack(@builtin(global_invocation_id) id: vec3u) {
  let size = m.mirror.xy; let p = vec2f(id.xy); if (any(p >= size)) { return; } let uv = (p + 0.5) / size; let z = behindDepth(uv); if (z > g.nearFar.y * 0.98) { return; }
  let e = vec3f((vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) + g.proj[2].xy) / vec2f(g.proj[0][0], g.proj[1][1]) * z, -z); let at = (g.toWorld * vec4f(e, 1)).xyz; let up = at.y - m.mirror.z; if (up < 0.0) { return; } // what is under water shows no mirror image
  let c = g.viewProj * vec4f(at.x, m.mirror.z - up, at.z, 1); let s = vec2f(c.x, -c.y) / c.w * 0.5 + 0.5; if (c.w < 0.05 || any(s < vec2f(0)) || any(s >= vec2f(1))) { return; }
  let q = vec2u(s * size); atomicMax(&found[q.y * u32(size.x) + q.x], (u32(1023.0 * 8.0 / (8.0 + c.w)) << 22u) | (id.y << 11u) | id.x); // of several the nearest is seen
}`
const GATHER = /* wgsl */`#include behind
fn thrown(p: vec2i) -> u32 { let q = vec2u(clamp(p, vec2i(0), vec2i(m.mirror.xy) - 1)); return found[q.y * u32(m.mirror.x) + q.x]; }
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let size = m.mirror.xy; let p = vec2i(id.xy); if (any(vec2f(id.xy) >= size)) { return; } var f = thrown(p);
  if (f == 0u) { for (var k = 0; k < 4; k++) { f = max(f, thrown(p + vec2i(k & 1, 1 - (k & 1)) * (1 - (k & 2)))); } } // small holes take what lies beside them
  let uv = (vec2f(f32(f & 2047u), f32((f >> 11u) & 2047u)) + 0.5) / size; let e = smoothstep(vec2f(0), vec2f(0.03, 0.06), uv) * smoothstep(vec2f(0), vec2f(0.03, 0.02), 1.0 - uv); // beyond the rims of the picture nobody knows what there is
  textureStore(to, p, select(vec4f(0), vec4f(min(behindColor(uv), vec3f(8)), 1) * e.x * e.y, f != 0u));
}`
/** The next smaller copy of a picture. */
const HALVE = /* wgsl */`@compute @workgroup_size(8, 8) fn half(@builtin(global_invocation_id) at: vec3u) { let n = textureDimensions(to); if (any(at.xy >= n)) { return; } textureStore(to, at.xy, textureSampleLevel(finer, finerS, (vec2f(at.xy) + 0.5) / vec2f(n), 0)); }`
export class Mirror {
  /** What the water shows at each place of the screen: colour times share, and the share; the rest is sky. For the material of the water. */ readonly map: { value: Sheet | null } = { value: null }
  private works: Work[] = []; private halves?: Work; private readonly finer: { value: Sheet | null; mip?: number } = { value: null }; private found?: GPUBuffer; private device?: GPUDevice; private readonly mirror = { value: new Vector3() }
  /** It asks for the height of the water in every view's picture; undefined where the water is not in sight. */
  constructor(readonly pipeline: Pipeline, readonly level: (view: View) => number | undefined) { pipeline.stages.late.push(this.take) }
  /** Has everything it needs to mirror a picture of about so many pixels: half of them each way do. It stays as it is while the size changes a little, as it does when the device cannot keep up. */
  fit(w: number, h: number) {
    const { gpu } = this.pipeline, k = Math.max(2, Math.ceil(w / 1024)), W = Math.ceil(w / k), H = Math.ceil(h / k), { map, mirror } = this, was = map.value, near = (a: number, b: number) => Math.abs(Math.log2(a / b)) < 0.35; if (was && near(was.w, W) && near(was.h, H) && this.device === gpu.device) return
    this.empty(); this.device = gpu.device; const sheet = map.value = gpu.pictures.sheet('mirror', W, H, 'rgba16float', { storage: true, mips: Math.min(6, 1 + Math.floor(Math.log2(Math.max(W, H)))) }), buffer = this.found = gpu.device.createBuffer({ label: 'mirror', size: W * H * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })
    this.works = [new Work(gpu, { name: 'mirror', code: THROW, uniforms: { mirror }, lists: { found: { buffer, type: 'array<atomic<u32>>', write: true } } }), new Work(gpu, { name: 'mirror picture', code: GATHER, uniforms: { mirror }, lists: { found: { buffer, type: 'array<u32>' } }, onto: { to: { sheet } } })]
    this.finer.value = sheet; this.finer.mip = 0; this.halves = new Work(gpu, { name: 'mirror, smaller', code: HALVE, uniforms: { finer: this.finer }, onto: { to: { sheet, mip: 1 } } })
  }
  private take = (p: Pipeline, view: View) => {
    const s = this.map.value, level = s ? this.level(view) : undefined, { gpu } = p; if (level === undefined || level >= p.eyes.eye.value.y) return; this.mirror.value.set(s!.w, s!.h, level)
    const groups = (i: number): [number, number] => [Math.ceil(Math.max(1, s!.w >> i) / 8), Math.ceil(Math.max(1, s!.h >> i) / 8)]
    gpu.encoder.clearBuffer(this.found!); for (const w of this.works) p.work(w, groups(0)); for (let i = 1; i < s!.tex.mipLevelCount; i++) { this.finer.mip = i - 1; this.halves!.onto.to.mip = i; p.work(this.halves!, groups(i)) }
  }
  private empty() { this.map.value?.dispose(); this.map.value = null; if (this.found && this.device === this.pipeline.gpu.device) this.pipeline.gpu.pictures.later(this.found); for (const w of this.works) w.dispose(); this.halves?.dispose(); this.halves = undefined; this.works = []; this.found = undefined }
  dispose() { this.empty(); const l = this.pipeline.stages.late, i = l.indexOf(this.take); if (i >= 0) l.splice(i, 1) }
}
