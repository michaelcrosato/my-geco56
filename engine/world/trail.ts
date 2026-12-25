// Where somebody walks the grass lies down, and it takes some seconds to stand up again. The card keeps a map of that: for every quarter of a metre which way and
// how far the grass is pressed, and when that was. The map repeats, so it follows the players wherever they go; every point says which piece of the world it means.
import { Vector4 } from 'three'
import type { Gpu } from '../gpu/gpu'
import { part } from '../gpu/wgsl'
import { Work, type List } from '../gpu/work'

const POINTS = 384, MOST = 24
part('trail', /* wgsl */`
#include globals
/// What is still pressed at a point of the map: which way, and how far as its length, 0..1. quick: how fast this blade stands up, 1 as a rule.
fn trailPoint(q: vec2i, quick: f32) -> vec2f {
  let piece = vec2i(floor(vec2f(q) / ${POINTS}.0)); let at = q - piece * ${POINTS}; let p = trail[at.x + at.y * ${POINTS}]; if ((p.y >> 16u) != trailPiece(piece)) { return vec2f(0); }
  let t = g.time * 16.0 - f32(p.y & 65535u); let age = (t - floor(t / 65536.0) * 65536.0) / 16.0; return unpack2x16snorm(p.x) * max(0.0, exp2(-0.42 * quick * max(0.0, age - 0.25)) * 1.04 - 0.04);
}
fn trailPiece(piece: vec2i) -> u32 { return (u32(piece.x) & 255u) | ((u32(piece.y) & 255u) << 8u); }
fn trailAt(xz: vec2f, quick: f32) -> vec2f { let q = xz * 4.0 - 0.5; let i = vec2i(floor(q)); let f = fract(q); return mix(mix(trailPoint(i, quick), trailPoint(i + vec2i(1, 0), quick), f.x), mix(trailPoint(i + vec2i(0, 1), quick), trailPoint(i + 1, quick), f.x), f.y); }
`)
const PRESS = /* wgsl */`
#include trail
@compute @workgroup_size(8, 8) fn press(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) group: vec3u) {
  let who = m.uWho[group.z]; let q = vec2i(floor(who.xz * 4.0)) + vec2i(id.xy) - 12; let d = (vec2f(q) + 0.5) * 0.25 - who.xz; let l = length(d); if (l >= who.w) { return; }
  let push = d / max(l, 0.05) * (1.0 - l / who.w); let was = trailPoint(q, 1.0); if (dot(push, push) < dot(was, was)) { return; } // whoever trod harder decides which way it lies
  let piece = vec2i(floor(vec2f(q) / ${POINTS}.0)); let at = q - piece * ${POINTS}; trail[at.x + at.y * ${POINTS}] = vec2u(pack2x16snorm(push), (u32(g.time * 16.0) & 65535u) | (trailPiece(piece) << 16u));
}`
/** Needs WebGPU. */
export class Trail {
  /** For the shaders that #include trail. */ readonly list: List; /** Who presses the grass now: x, y, z and how wide around. */ readonly who = Array.from({ length: MOST }, () => new Vector4()); n = 0; private work: Work
  readonly device: GPUDevice
  constructor(gpu: Gpu) {
    const { device } = gpu, buffer = device.createBuffer({ label: 'trail', size: POINTS * POINTS * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }); this.device = device; this.list = { buffer, type: 'array<vec2u>' }
    this.work = new Work(gpu, { name: 'press', code: PRESS, uniforms: { uWho: { value: this.who } }, lists: { trail: { ...this.list, write: true } } })
  }
  add(x: number, y: number, z: number, r: number) { if (this.n < MOST) this.who[this.n++].set(x, y, z, Math.min(r, 2.9)) }
  /** Presses the grass under all who were added since the last time. */
  press() { if (this.n) this.work.run(3, 3, this.n); this.n = 0 }
}
let kept: Trail | undefined
/** The one map there is, or none where the card cannot keep one. */
export const trail = (gpu: Gpu) => gpu.card.kind !== 'webgpu' ? undefined : kept?.device === gpu.device ? kept : kept = new Trail(gpu)
