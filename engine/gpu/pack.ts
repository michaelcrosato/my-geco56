// Packs pictures on the graphics card itself, while the game loads: a quarter of the memory, and the card reads them faster. Files stay as small as they are.
// Every four by four pixels become sixteen bytes. Computers get BC7 and BC5, phones ASTC and EAC: each block is a line through the colours of its pixels, and how far along it each one lies.
import type { Pictures } from './pictures'

/** What a picture holds: colours, with holes or without; numbers in up to four channels; or the two numbers of a normal. */
export type Kind = 'colour' | 'numbers' | 'normal'

const HEAD = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> to: array<vec4u>;
/// blocks: how many across and down. row: blocks from one row to the next in memory. first: where this picture begins.
struct Job { blocks: vec2u, row: u32, first: u32 }
@group(0) @binding(2) var<uniform> job: Job;
var<private> px: array<vec4f, 16>;
fn take(b: vec2u) {
  let most = vec2i(textureDimensions(src)) - 1; var seen = vec4f(0); for (var i = 0; i < 16; i++) { px[i] = textureLoad(src, min(vec2i(b) * 4 + vec2i(i & 3, i >> 2), most), 0) * 255.0; if (px[i].a > 7.5) { seen += vec4f(px[i].rgb, 1); } }
  // nobody sees what colour a hole has: it takes that of its neighbours, and all of the block is spent on what shows
  if (seen.a > 0.0 && seen.a < 16.0) { for (var i = 0; i < 16; i++) { if (px[i].a <= 7.5) { px[i] = vec4f(seen.rgb / seen.a, px[i].a); } } }
}
var<private> word: vec4u;
/// Writes the lowest n bits of v at place p of the block.
fn put(p: u32, n: u32, v: u32) { let w = p >> 5u; let s = p & 31u; word[w] |= v << s; if (s + n > 32u) { word[w + 1u] |= v >> (32u - s); } }
`
/** The line that lies closest to all sixteen colours: its two ends. */
const LINE = /* wgsl */`
struct Ends { a: vec4f, b: vec4f }
fn line() -> Ends {
  var mid = vec4f(0); for (var i = 0; i < 16; i++) { mid += px[i]; } mid /= 16.0;
  var M = mat4x4f(); for (var i = 0; i < 16; i++) { let d = px[i] - mid; M[0] += d * d.x; M[1] += d * d.y; M[2] += d * d.z; M[3] += d * d.w; }
  let g = vec4f(M[0].x, M[1].y, M[2].z, M[3].w); var v = M[0]; var most = g.x; if (g.y > most) { v = M[1]; most = g.y; } if (g.z > most) { v = M[2]; most = g.z; } if (g.w > most) { v = M[3]; most = g.w; }
  if (most < 0.01) { return Ends(mid, mid); }
  for (var i = 0; i < 6; i++) { v = M * v; v /= max(max(abs(v.x), abs(v.y)), max(abs(v.z), max(abs(v.w), 1e-9))); } v = normalize(v);
  var lo = 1e9; var hi = -1e9; for (var i = 0; i < 16; i++) { let t = dot(px[i] - mid, v); lo = min(lo, t); hi = max(hi, t); } return Ends(clamp(mid + v * lo, vec4f(0), vec4f(255)), clamp(mid + v * hi, vec4f(0), vec4f(255)));
}
/// Better ends for the places that the pixels have now, by least squares. steps: how many places there are, less one.
fn better(e: Ends, steps: f32) -> Ends {
  let d = e.b - e.a; let l = dot(d, d); if (l < 0.01) { return e; } var aa = 0.0; var ab = 0.0; var bb = 0.0; var A = vec4f(0); var B = vec4f(0);
  for (var i = 0; i < 16; i++) { let w = round(saturate(dot(px[i] - e.a, d) / l) * steps) / steps; let u = 1.0 - w; aa += u * u; ab += u * w; bb += w * w; A += u * px[i]; B += w * px[i]; }
  let det = aa * bb - ab * ab; if (abs(det) < 1e-4) { return e; } return Ends(clamp((bb * A - ab * B) / det, vec4f(0), vec4f(255)), clamp((aa * B - ab * A) / det, vec4f(0), vec4f(255)));
}
fn along(i: i32, a: vec4f, b: vec4f, steps: f32) -> u32 { let d = b - a; return u32(round(saturate(dot(px[i] - a, d) / max(dot(d, d), 1e-4)) * steps)); }
`
const MAIN = /* wgsl */`
@compute @workgroup_size(8, 8) fn pack(@builtin(global_invocation_id) at: vec3u) { if (any(at.xy >= job.blocks)) { return; } take(at.xy); word = vec4u(0); block(); to[job.first + at.y * job.row + at.x] = word; }
`
/** BC7, mode 6: one line, sixteen places on it, all four channels. */
const BC7 = `${HEAD}${LINE}
fn block() {
  var least = 255.0; for (var i = 0; i < 16; i++) { least = min(least, px[i].a); } let full = least > 254.5; var e = better(better(line(), 15.0), 15.0);
  var q = array<vec4u, 2>(); var p = vec2u(1); var c = array<vec4f, 2>(e.a, e.b);
  for (var i = 0; i < 2; i++) { // seven bits for each channel, and one more that all of an end share
    let one = clamp(round((c[i] - 1.0) / 2.0), vec4f(0), vec4f(127)); let none = clamp(round(c[i] / 2.0), vec4f(0), vec4f(127)); let d1 = one * 2.0 + 1.0 - c[i]; let d0 = none * 2.0 - c[i];
    if (full || dot(d1, d1) <= dot(d0, d0)) { q[i] = vec4u(one); if (full) { q[i].a = 127u; } } else { q[i] = vec4u(none); p[i] = 0u; } c[i] = vec4f(q[i] * 2u + p[i]);
  }
  var turn = along(0, c[0], c[1], 15.0) > 7u; if (turn) { let t = q[0]; q[0] = q[1]; q[1] = t; let u = c[0]; c[0] = c[1]; c[1] = u; p = p.yx; } // the first pixel has one bit less: its half of the line comes first
  put(0u, 7u, 64u); for (var k = 0u; k < 4u; k++) { put(7u + k * 14u, 7u, q[0][k]); put(14u + k * 14u, 7u, q[1][k]); } put(63u, 1u, p.x); put(64u, 1u, p.y);
  put(65u, 3u, min(along(0, c[0], c[1], 15.0), 7u)); for (var i = 1; i < 16; i++) { put(64u + u32(i) * 4u, 4u, along(i, c[0], c[1], 15.0)); }
}${MAIN}`
/** BC5: red and green each by itself, eight places between the least and the most. */
const BC5 = `${HEAD}
fn one(k: i32, at: u32) {
  var lo = 255.0; var hi = 0.0; for (var i = 0; i < 16; i++) { lo = min(lo, px[i][k]); hi = max(hi, px[i][k]); } let a = round(hi); let b = round(lo); put(at, 8u, u32(a)); put(at + 8u, 8u, u32(b)); if (a <= b) { return; }
  for (var i = 0; i < 16; i++) { let n = u32(round(saturate((a - px[i][k]) / (a - b)) * 7.0)); put(at + 16u + u32(i) * 3u, 3u, select(select(n + 1u, 1u, n == 7u), 0u, n == 0u)); }
}
fn block() { one(0, 0u); one(1, 64u); }${MAIN}`
/** ASTC, four by four pixels: eight places on the line without holes, four with them. */
const ASTC = `${HEAD}${LINE}
fn block() {
  var least = 255.0; for (var i = 0; i < 16; i++) { least = min(least, px[i].a); } let full = least > 254.5; let steps = select(3.0, 7.0, full); var e = better(better(line(), steps), steps); var a = round(e.a); var b = round(e.b);
  if (dot(a.rgb, vec3f(1)) > dot(b.rgb, vec3f(1))) { let t = a; a = b; b = t; } // the brighter end comes last, or the card takes them for something else
  let A = vec4u(a); let B = vec4u(b); put(0u, 11u, select(66u, 83u, full)); put(13u, 4u, select(12u, 8u, full)); for (var k = 0u; k < 3u; k++) { put(17u + k * 16u, 8u, A[k]); put(25u + k * 16u, 8u, B[k]); }
  let bits = select(2u, 3u, full); var w = vec2u(0); for (var i = 0; i < 16; i++) { let v = along(i, a, b, steps); let at = u32(i) * bits; if (at < 32u) { w.x |= v << at; if (at + bits > 32u) { w.y |= v >> (32u - at); } } else { w.y |= v << (at - 32u); } }
  if (!full) { put(65u, 8u, A.a); put(73u, 8u, B.a); } word.w |= reverseBits(w.x); word.z |= reverseBits(w.y); // the places are written backwards from the end
}${MAIN}`
/** EAC: red and green each by itself, a middle and one of sixteen patterns of eight steps around it. */
const EAC = `${HEAD}
const STEP = array<vec4f, 32>(vec4f(-3, -6, -9, -15), vec4f(2, 5, 8, 14), vec4f(-3, -7, -10, -13), vec4f(2, 6, 9, 12), vec4f(-2, -5, -8, -13), vec4f(1, 4, 7, 12), vec4f(-2, -4, -6, -13), vec4f(1, 3, 5, 12), vec4f(-3, -6, -8, -12), vec4f(2, 5, 7, 11), vec4f(-3, -7, -9, -11), vec4f(2, 6, 8, 10), vec4f(-4, -7, -8, -11), vec4f(3, 6, 7, 10), vec4f(-3, -5, -8, -11), vec4f(2, 4, 7, 10),
  vec4f(-2, -6, -8, -10), vec4f(1, 5, 7, 9), vec4f(-2, -5, -8, -10), vec4f(1, 4, 7, 9), vec4f(-2, -4, -8, -10), vec4f(1, 3, 7, 9), vec4f(-2, -5, -7, -10), vec4f(1, 4, 6, 9), vec4f(-3, -4, -7, -10), vec4f(2, 3, 6, 9), vec4f(-1, -2, -3, -10), vec4f(0, 1, 2, 9), vec4f(-4, -6, -8, -9), vec4f(3, 5, 7, 8), vec4f(-3, -5, -7, -9), vec4f(2, 4, 6, 8));
fn swap(x: u32) -> u32 { return (x >> 24u) | ((x >> 8u) & 0xff00u) | ((x << 8u) & 0xff0000u) | (x << 24u); }
fn one(k: i32) -> vec2u {
  var c: array<f32, 16>; var lo = 1e9; var hi = -1e9; for (var i = 0; i < 16; i++) { c[i] = px[i][k] * 1.0034314 - 0.5; lo = min(lo, c[i]); hi = max(hi, c[i]); } var best = 1e9; var top = 0u; var low = 0u;
  for (var t = 0; t < 16; t++) {
    var S = STEP[t * 2]; var T = STEP[t * 2 + 1]; let many = clamp(round((hi - lo) / (T.w - S.w)), 1.0, 15.0); let mid = clamp(round((hi + lo - (T.w + S.w) * many) * 0.5), 0.0, 255.0); S = mid + S * many; T = mid + T * many; var off = 0.0; var a = 0u; var b = 0u;
    for (var n = 0; n < 16; n++) { // columns first
      let v = c[(n & 3) * 4 + (n >> 2)]; let d = abs(S - v); let e = abs(T - v); var j = 0u; var m = d.x; if (d.y < m) { m = d.y; j = 1u; } if (d.z < m) { m = d.z; j = 2u; } if (d.w < m) { m = d.w; j = 3u; } if (e.x < m) { m = e.x; j = 4u; } if (e.y < m) { m = e.y; j = 5u; } if (e.z < m) { m = e.z; j = 6u; } if (e.w < m) { m = e.w; j = 7u; }
      off += m * m; let s = 45 - n * 3; if (s >= 32) { a |= j << u32(s - 32); } else { b |= j << u32(s); if (s > 29) { a |= j >> u32(32 - s); } }
    }
    if (off < best) { best = off; top = (u32(mid) << 24u) | (u32(many) << 20u) | (u32(t) << 16u) | a; low = b; }
  }
  return vec2u(swap(top), swap(low));
}
fn block() { word = vec4u(one(0), one(1)); }${MAIN}`

export class Packer {
  private pipes = new Map<string, GPUComputePipeline>(); private readonly bc: boolean; private readonly mobile: boolean; private readonly eac: boolean
  constructor(readonly device: GPUDevice, private pictures: Pictures) { const has = (f: string) => device.features.has(f as GPUFeatureName); this.bc = has('texture-compression-bc'); this.mobile = has('texture-compression-astc'); this.eac = has('texture-compression-etc2') }
  /** What pictures of a kind become on this card. Nothing if it knows none of the ways. */
  format(kind: Kind, srgb: boolean): GPUTextureFormat | undefined { if (kind === 'normal') return this.bc ? 'bc5-rg-unorm' : this.eac ? 'eac-rg11unorm' : undefined; return this.bc ? srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm' : this.mobile ? srgb ? 'astc-4x4-unorm-srgb' : 'astc-4x4-unorm' : undefined }
  private pipe(f: string): GPUComputePipeline {
    const key = f.slice(0, 4); let p = this.pipes.get(key); if (!p) this.pipes.set(key, p = this.device.createComputePipeline(this.about(key))); return p
  }
  private about(key: string): GPUComputePipelineDescriptor { return { label: `pack ${key}`, layout: 'auto', compute: { module: this.device.createShaderModule({ label: `pack ${key}`, code: key === 'bc7-' ? BC7 : key === 'bc5-' ? BC5 : key === 'astc' ? ASTC : EAC }), entryPoint: 'pack' } } }
  private readonly asked = new Set<string>()
  /** Is the shader there that packs such pictures? If not it is translated from now on, while nobody waits for it. */
  there(kind: Kind) {
    const key = this.format(kind, false)!.slice(0, 4); if (this.pipes.has(key)) return true
    if (!this.asked.has(key)) { this.asked.add(key); void this.device.createComputePipelineAsync(this.about(key)).then((p) => { if (!this.pipes.has(key)) this.pipes.set(key, p) }, () => { /* then it is made on the spot, and says what is wrong */ }) } return false
  }
  /** Packs a picture with all its layers and smaller copies. from is made of rgba8unorm, however its colours are meant. seen: how shaders look at it. */
  pack(from: GPUTexture, kind: Kind, srgb: boolean, seen: GPUTextureViewDimension): GPUTexture | undefined {
    const { device } = this, format = this.format(kind, srgb), { width: w, height: h, mipLevelCount: mips, depthOrArrayLayers: layers } = from; if (!format || w % 4 || h % 4) return
    const to = this.pictures.make({ label: from.label, size: [w, h, layers], format, mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }, seen), pipe = this.pipe(format), jobs: { across: number; down: number; row: number; first: number; mip: number }[] = []; let first = 0
    for (let mip = 0; mip < mips; mip++) { const across = Math.ceil(Math.max(1, w >> mip) / 4), down = Math.ceil(Math.max(1, h >> mip) / 4), row = Math.ceil(across / 16) * 16 /* 256 bytes */; jobs.push({ across, down, row, first, mip }); first += Math.ceil(row * down / 16) * 16 }
    const mem = device.createBuffer({ label: 'packed', size: first * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), about = device.createBuffer({ label: 'packing', size: 256 * mips, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), d = new Uint32Array(64 * mips); jobs.forEach((j, i) => d.set([j.across, j.down, j.row, j.first], i * 64)); device.queue.writeBuffer(about, 0, d); const layout = pipe.getBindGroupLayout(0)
    const e = device.createCommandEncoder({ label: 'pack' }); for (let layer = 0; layer < layers; layer++) {
      const p = e.beginComputePass({ label: 'pack' }); p.setPipeline(pipe); for (const j of jobs) { p.setBindGroup(0, device.createBindGroup({ layout, entries: [{ binding: 0, resource: from.createView({ dimension: '2d', format: 'rgba8unorm', baseMipLevel: j.mip, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 }) }, { binding: 1, resource: { buffer: mem } }, { binding: 2, resource: { buffer: about, offset: j.mip * 256, size: 16 } }] })); p.dispatchWorkgroups(Math.ceil(j.across / 8), Math.ceil(j.down / 8)) } p.end()
      for (const j of jobs) e.copyBufferToTexture({ buffer: mem, offset: j.first * 16, bytesPerRow: j.row * 16, rowsPerImage: j.down }, { texture: to, mipLevel: j.mip, origin: [0, 0, layer] }, [j.across * 4, j.down * 4])
    }
    device.queue.submit([e.finish()]); this.pictures.later(mem); this.pictures.later(about); return to
  }
}
