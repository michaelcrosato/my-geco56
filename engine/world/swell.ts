// The waves that only the graphics card knows. Boats and swimmers are carried by five waves that every machine works out alike (Water.height()). A sea has ten thousand: all that is shorter than those five, and far off,
// where nobody can tell on which wave a boat stands, every single one. They lie in squares that go on without a seam, one for each range of lengths. In every picture four compute shaders say how high and at what
// moment of its swing each wave is (STIR), add all of them up at once along the rows and then along the columns (ADD, a fast Fourier transform in the memory of a work group), draw their crests together and note where
// they break (LAY), and make the smaller copies (SHRINK). The waves know nothing of the picture before, so one drawn alone is as good as the hundredth. Only foam stays behind where a crest broke: where there is no picture
// before, the last three seconds are made up for.
import { Vector4 } from 'three'
import type { Game } from '../game'
import { clamp } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import type { Sheet } from '../gpu/pictures'
import { part } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import type { Pipeline } from '../render/pipeline'

/** After so many seconds every wave stands as it did at first: all speeds are rounded to that, so that a game may run for days. */
const LOOP = 512
/** Metres of the squares where the longest wave of a sea has 16.5: the smallest is the same everywhere. Two do where three are too much. */
const SIZES: Record<number, number[]> = { 1: [5], 2: [6, 60], 3: [5, 23, 97] }, USUAL = 16.5
/** Seconds after which foam has gone to a third. */
const FADES = 2.2

const STIR = /* wgsl */`#include globals, maths
const N = $N; const NU = u32($N);
/// Two numbers of chance for one wave of a square, spread like a bell around 0.
fn bell(k: vec2i, i: u32) -> vec2f {
  var n = vec3u(vec2u(k + 4096), i) * 1664525u + 1013904223u; n.x += n.y * n.z; n.y += n.z * n.x; n.z += n.x * n.y; n ^= n >> vec3u(16u); n.x += n.y * n.z; n.y += n.z * n.x;
  let u = (vec2f(n.xy >> vec2u(8u)) + 0.5) / 16777216.0; let a = u.y * 2.0 * PI; return sqrt(-2.0 * log(u.x)) * vec2f(cos(a), sin(a));
}
/// How high the wave is that runs along k. Every doubling of the length has its share of all slopes; the longest are those that the wind has had time for; short ones run to more sides than long ones.
fn high(k: vec2f, i: u32) -> f32 {
  let s = m.square[i]; let l = length(k); let x = log2(l); let share = smoothstep(s.y - 0.3, s.y + 0.3, x) * (1.0 - smoothstep(s.z - 0.3, s.z + 0.3, x)); if (share <= 0.0) { return 0.0; }
  let longest = m.wind.w / l; let young = exp(-1.25 * longest * longest) * (1.0 + 2.0 * exp(-pow2((1.0 / longest - 1.0) * 3.0))); let narrow = min(1.4 + 6.0 * longest, 9.0);
  // Straight against the wind this is nothing, or by the last digit of a rounding less than that, of which there is no power: one such wave would leave no number in the whole square.
  let to = 0.5 * sqrt((narrow + 0.25) / PI) * pow(saturate(0.5 + 0.5 * dot(k / l, m.wind.xy)), narrow); return sqrt(share * young * to * s.w) / (l * l) * PI / s.x;
}
/// Height, slopes along x and z, and how far the water is drawn together there, all four as two complex numbers whose sum over all waves is made of real ones.
@compute @workgroup_size(8, 8) fn stir(@builtin(global_invocation_id) id: vec3u) {
  let q = vec2i(id.xy); let f = q - select(vec2i(0), vec2i(N), q >= vec2i(N / 2)); let at = (id.z * NU + id.y) * NU + id.x; let k = vec2f(f) * (2.0 * PI / m.square[id.z].x); let l = length(k);
  if (all(f == vec2i(0)) || any(f == vec2i(-N / 2))) { data[at] = vec4f(0); return; }
  let turn = fract(round(sqrt(9.81 * l + 7.4e-5 * l * l * l) * ($LOOP / (2.0 * PI))) * fract((m.time - (m.gone.z - floor(g.frame / 1024.0)) * m.gone.w) / $LOOP)) * 2.0 * PI; let e = vec2f(cos(turn), sin(turn));
  let a = bell(f, id.z) * high(k, id.z); let b = bell(-f, id.z) * high(-k, id.z); let h = vec2f((a.x + b.x) * e.x + (a.y + b.y) * e.y, (a.y - b.y) * e.x - (a.x - b.x) * e.y);
  data[at] = vec4f(h * (1.0 - k.x), vec2f(-h.y, h.x) * (k.y - l));
}`
/** Adds up the waves of one row, or of one column: in steps of four, each of which works on what lies in the group's own memory. */
const ADD = /* wgsl */`#include maths
const N = u32($N);
var<workgroup> line: array<vec4f, $N>;
fn spun(a: vec4f, w: vec2f) -> vec4f { return vec4f(a.x * w.x - a.y * w.y, a.x * w.y + a.y * w.x, a.z * w.x - a.w * w.y, a.z * w.y + a.w * w.x); }
fn way(turn: f32) -> vec2f { return vec2f(cos(turn * 2.0 * PI), sin(turn * 2.0 * PI)); }
fn cell(row: vec2u, i: u32) -> u32 {
#if DOWN
  return (row.y * N + i) * N + row.x;
#else
  return (row.y * N + row.x) * N + i;
#endif
}
@compute @workgroup_size(64) fn add(@builtin(workgroup_id) row: vec3u, @builtin(local_invocation_index) j: u32) {
  for (var i = j; i < N; i += 64u) { line[i] = data[cell(row.xy, i)]; } workgroupBarrier();
  for (var n = 1u; n * 4u <= N; n *= 4u) {
    let q = N / 4u; let k = j % n; var a = vec4f(0); var b = a; var c = a; var d = a;
    if (j < q) { let w = way(f32(k) / f32(n * 4u)); let w2 = around(w, w); a = line[j]; b = spun(line[j + q], w); c = spun(line[j + 2u * q], w2); d = spun(line[j + 3u * q], around(w2, w)); } workgroupBarrier();
    if (j < q) { let s = a + c; let t = a - c; let u = b + d; let v = vec4f(d.y - b.y, b.x - d.x, d.w - b.w, b.z - d.z); let to = (j - k) * 4u + k; line[to] = s + u; line[to + n] = t + v; line[to + 2u * n] = s - u; line[to + 3u * n] = t - v; } workgroupBarrier();
  }
#if ODD // twice a power of four
  let a = line[j]; let b = spun(line[j + 64u], way(f32(j) / 128.0)); workgroupBarrier(); line[j] = a + b; line[j + 64u] = a - b; workgroupBarrier();
#endif
  for (var i = j; i < N; i += 64u) { data[cell(row.xy, i)] = line[i]; }
}`
const LAY = /* wgsl */`#include globals, maths
const N = u32($N);
fn cell(p: vec2i, i: u32) -> u32 { let q = vec2u(p & vec2i($N - 1)); return (i * N + q.y) * N + q.x; }
/// Between the points of the square.
fn between(at: vec2f, i: u32) -> vec4f { let b = floor(at); let f = at - b; let p = vec2i(b); return mix(mix(data[cell(p, i)], data[cell(p + vec2i(1, 0), i)], f.x), mix(data[cell(p + vec2i(0, 1), i)], data[cell(p + 1, i)], f.x), f.y); }
/// A crest breaks where the water is drawn together the most, and high up on long waves sooner: so whole pieces of a crest go over side by side.
fn breaking(a: vec4f, i: u32) -> f32 { let b = m.break1[i]; return smoothstep(b.x, b.x + 1.0, a.x * m.tall[i].x - a.w / b.y); }
@compute @workgroup_size(8, 8) fn lay(@builtin(global_invocation_id) id: vec3u) {
  let i = id.z; let p = vec2i(id.xy); let c = data[cell(p, i)]; let b = m.break1[i];
  // Water swings to and fro as well as up and down, so crests are narrower than troughs: what is here now stood a little further down the slope.
  let a = between(vec2f(p) - c.yz * b.z, i); let slope = a.yz / max(1.0 + a.w, 0.4); var foam = breaking(a, i);
  if (m.gone.z > 0.0) { for (var k = 1; k < 5; k++) { foam = max(foam, breaking(data[cell(vec2i(vec2f(p) + m.wind.xy * (b.w * m.gone.w * f32(k) * 0.2)), i)], i)); } } // between two moments that lie further apart a crest has come by here
  if (m.gone.z < 1.0 || g.frame >= 1024.0) { foam = max(foam, left[cell(p, i)] * m.gone.x - m.gone.y); }
  left[cell(p, i)] = foam; textureStore(to, id.xy, i, vec4f(slope, dot(slope, slope), foam)); if (i > 0u) { return; }
  var h = vec4f(0); for (var k = 0u; k < u32($MANY); k++) { h[k] = data[cell(p, k)].x; } textureStore(to, id.xy, u32($MANY), h);
}`
/** Metres under water for which it is worked out how the smallest waves gather the light of the sun. */
const DEPTHS = [0.5, 1.5, 4]
/** Every point of the smallest square sends its light down, bent by the slope there. It meets the ground where that of other points does, or beside it. */
const CAST = /* wgsl */`
const N = u32($N); const DEEP = array<f32, 3>(${DEPTHS.join()});
@compute @workgroup_size(8, 8) fn sent(@builtin(global_invocation_id) id: vec3u) {
  let slope = data[id.y * N + id.x].yz; for (var k = 0u; k < 3u; k++) {
    let at = vec2f(id.xy) + slope * (0.25 * DEEP[k] * $PER); let b = floor(at); let f = at - b;
    for (var j = 0; j < 4; j++) { let o = vec2f(f32(j & 1), f32(j >> 1)); let w = mix(1.0 - f, f, o); let q = vec2u(vec2i(b + o) & vec2i($N - 1)); atomicAdd(&light[(k * N + q.y) * N + q.x], u32(w.x * w.y * 256.0 + 0.5)); }
  }
}`
const GATHER = /* wgsl */`
const N = u32($N);
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  var c = vec4f(0); for (var k = 0u; k < 3u; k++) { c[k] = f32(atomicExchange(&light[(k * N + id.y) * N + id.x], 0u)) / 256.0; } textureStore(to, id.xy, u32($MANY) + 1u, c);
}`
const SHRINK = /* wgsl */`
var<workgroup> all: array<vec4f, 256>;
/// The mean of n by n of them.
fn mean(q: vec2u, n: u32) -> vec4f { var s = vec4f(0); for (var i = 0u; i < n * n; i++) { s += all[(q.y * n + i / n) * 16u + q.x * n + i % n]; } return s / f32(n * n); }
@compute @workgroup_size(16, 16) fn shrink(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) w: vec3u) {
  all[one] = textureLoad(finer, id.xy, id.z, 0); workgroupBarrier();
  if (one < 64u) { let q = vec2u(one & 7u, one >> 3u); textureStore(by2, w.xy * 8u + q, id.z, mean(q, 2u)); }
  if (one < 16u) { let q = vec2u(one & 3u, one >> 2u); textureStore(by4, w.xy * 4u + q, id.z, mean(q, 4u)); }
  if (one < 4u) { let q = vec2u(one & 1u, one >> 1u); textureStore(by8, w.xy * 2u + q, id.z, mean(q, 8u)); }
#if WHOLE
  if (one < 1u) { textureStore(by16, w.xy, id.z, mean(vec2u(0), 16u)); }
#endif
}`

const old: { x: { dispose(): void }; at: number }[] = []
/** Lets pictures go, but only when whoever wears them has got other shaders: until then the water is drawn as it was. Called in every picture. */
export function leave(g: Game, x?: { dispose(): void }) { const { gpu } = g.render, now = gpu.frame; if (x) old.push({ x, at: now }); while (old.length && now - old[0].at > 600 && !gpu.pending().length /* a slow device may take far longer to have them made */) old.shift()!.x.dispose() }
/** What one simulation is made of on the card. */
interface Pool { n: number; many: number; device: GPUDevice; sheet: Sheet; stir: Work; add: [Work, Work]; lay: Work; light: [Work, Work]; shrink: [Work, Work]; buffers: GPUBuffer[] }
/** The squares of waves of a scene. All water in it looks into the same ones; still water only into the smallest. */
export class Swell {
  /** Slopes in red and green, the square of both in blue and foam in alpha, a layer for each square, the shortest waves first; then one with the heights of all of them, and one with the light that the smallest gather at three depths. Another holder whenever it is made anew. */ map = { value: null as Sheet | null, as: 'layers' as const }
  /** Of each square: one over its metres; how steep its waves are, as the mean square of their slope; and two free ones. */ readonly squares = { value: [new Vector4(), new Vector4(), new Vector4()] }
  private pool?: Pool; /** Metres of the longest wave that carries things in the open sea, 0 where there is none, and how high all five stand. */ private base = 0; private high = 0; private wind = 0; /** The second of the game that it shows. */ private at = -Infinity; private now = 0; private asked = false; private shallow = false
  private readonly u = { square: { value: [new Vector4(), new Vector4(), new Vector4()] }, /** Of each square: how much more than usual water must be drawn together for a crest to break, how much is usual, how far crests are pulled together, and how fast they run, both in points of the square. */ break1: { value: [new Vector4(), new Vector4(), new Vector4()] }, tall: { value: [new Vector4(), new Vector4(), new Vector4()] }, wind: { value: new Vector4(1, 0, 1, 1) }, time: { value: 0 }, /** What foam keeps from one moment to the next, and loses besides; how many moments before this one are made up for, and the seconds between them. */ gone: { value: new Vector4() } }
  constructor(readonly g: Game) {}
  /** How wild the sea is, 0 to 1, by its waves and the wind: so many crests break. */
  static rage(waves: number, wind: number) { return clamp(0.46 * clamp((waves - 0.2) / 1.3) * 1.3 + 0.5 * clamp((wind - 0.6) / 2.4)) }
  /** Makes it so fine: points along a side of a square, and how many squares. Nothing with 0. */
  fit(n: number, many: number) {
    const { gpu, pipeline } = this.g.render, was = this.pool; if (was ? was.n === n && was.many === many && was.device === gpu.device : !n) return; this.drop(); if (!n) return
    const mips = Math.log2(n) + 1, sheet = gpu.pictures.sheet('swell', n, n, 'rgba16float', { storage: true, mips, layers: many + 2, dim: '2d-array', repeat: true, aniso: pipeline.quality.anisotropy }), buffer = (label: string, size: number) => gpu.device.createBuffer({ label, size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }), data = buffer('swell', n * n * many * 16), left = buffer('foam', n * n * many * 4), light = { light: { buffer: buffer('caustics', n * n * 12), type: 'array<atomic<u32>>', write: true } }
    const flags = { N: n, MANY: many, LOOP: LOOP.toFixed(1), PER: (n / SIZES[many][0]).toFixed(3), ODD: Math.log2(n) % 2 === 1 }, { square, break1, tall, wind, time, gone } = this.u, all = { data: { buffer: data, type: 'array<vec4f>', write: true } }, work = (name: string, code: string, o: object) => new Work(gpu, { name, code, lists: all, ...o })
    const smaller = (from: number) => { const last = from + 4 <= mips - 1; return new Work(gpu, { name: 'waves, smaller', code: SHRINK, flags: { WHOLE: last }, uniforms: { finer: { value: sheet, mip: from } }, onto: { by2: { sheet, mip: from + 1 }, by4: { sheet, mip: from + 2 }, by8: { sheet, mip: from + 3 }, ...(last ? { by16: { sheet, mip: from + 4 } } : {}) } }) }
    this.pool = { n, many, device: gpu.device, sheet, buffers: [data, left, light.light.buffer], stir: work('waves', STIR, { flags, uniforms: { square, wind, time, gone } }), add: [false, true].map((DOWN) => work('waves, added up', ADD, { flags: { ...flags, DOWN } })) as [Work, Work], lay: work('waves, laid out', LAY, { flags, lists: { data: { buffer: data, type: 'array<vec4f>' }, left: { buffer: left, type: 'array<f32>', write: true } }, uniforms: { break1, tall, wind, gone }, onto: { to: { sheet } } }),
      light: [work('caustics', CAST, { flags, lists: { data: { buffer: data, type: 'array<vec4f>' }, ...light } }), work('caustics, gathered', GATHER, { flags, lists: light, onto: { to: { sheet } } })], shrink: [smaller(0), smaller(4)] }
    this.map = { value: sheet, as: 'layers' }; this.at = -Infinity; pipeline.stages.lit.push(this.draw)
  }
  /** Somebody will look at it in the next picture, at this second of the game. shallow: one can see the ground through it. An open sea says how long the longest of its five waves is and how high all of them stand. */
  want(time: number, shallow: boolean, base = 0, high = 0) { if (!this.asked) { this.base = this.high = 0; this.shallow = false } this.shallow ||= shallow; this.asked = true; this.now = time; if (base) { this.base = base; this.high = high } }
  /** Shares out the lengths of waves among the squares, and says how steep they are in this wind. */
  private lay(p: Pool, /** How much of the way to the wind that blows now it goes. */ k: number) {
    const { square, break1, tall, wind: to } = this.u, w = GLOBALS.gWind.value, l = Math.hypot(w.x, w.y) || 1, x = to.value.x + (w.x / l - to.value.x) * k, z = to.value.y + (w.y / l - to.value.y) * k, m = Math.hypot(x, z) || 1; this.wind += (w.z - this.wind) * k
    const base = this.base || USUAL, grown = Math.min(1.5, (0.4 * 6.2832 * this.high / base / 0.076) ** 2), sizes = SIZES[p.many], big = clamp(base / USUAL, 0.5, 3), size = sizes.map((s, i) => i ? s * big : s), log = Math.log2, windy = Math.min(3, this.wind), wild = Swell.rage(this.high, this.wind), { squares } = this; to.value.set(x / m, z / m, windy, 6.2832 / base)
    for (let i = 0; i < p.many; i++) {
      // A square leaves to the next smaller one what is too short for its points, and to the next larger one what does not fit in often enough.
      const last = i === p.many - 1, top = i ? log(6.2832 / size[i - 1] * 5) : log(Math.PI * p.n / size[0] * 0.72), low = log(6.2832 / size[i] * (last ? 1.5 : 5)), from = Math.max(low, last && i ? log(6.2832 / base) - 0.4 : low), steep = (0.0034 + 0.0026 * windy) * (i ? grown : 1), all = steep * (top - from) * Math.LN2, texel = size[i] / p.n
      square.value[i].set(size[i], low, top, steep); squares.value[i].set(1 / size[i], all, 0, 0); tall.value[i].x = 0.9 / Math.sqrt(0.62 * steep / 4 ** from); break1.value[i].set((i ? 3.3 - wild : 3.4 - wild) * 1.5, Math.sqrt(all), 1 / (1.7 * 2 ** from) / texel, Math.sqrt(9.81 / 2 ** (from + 0.6)) / texel)
    }
  }
  /** Works out this moment, before the first view of a picture is drawn. */
  private draw = Object.assign((p: Pipeline) => {
    const P = this.pool; if (!P || !this.asked) return; this.asked = false; const parts = [P.stir, ...P.add, P.lay, ...P.light, ...P.shrink], past = this.now - this.at, fresh = past < 0 || past > 0.4; if (!past || !parts.every((x) => x.ready)) return
    const { gone, time } = this.u, { n, many: M } = P, many = this.base ? M : 1, k = n / 8; this.lay(P, fresh ? 1 : 1 - Math.exp(-past)); this.at = this.now; time.value = this.now % LOOP; { const step = fresh ? 0.3 : past, rounds = fresh && this.base ? 10 : 0; gone.value.set(Math.exp(-step / FADES), step * 0.03, rounds, step)
      for (let i = 0; i <= rounds; i++) { p.work(P.stir, [k, k, many], i); for (const x of P.add) p.work(x, [n, many], i); p.work(P.lay, [k, k, many], i); if (i % 3 === 2) p.gpu.split() /* no recording keeps the card busy for long */ } }
    if (this.shallow) for (const x of P.light) p.work(x, [k, k]); const layers = M + (this.shallow ? 2 : 1); p.work(P.shrink[0], [n / 16, n / 16, layers]); p.work(P.shrink[1], [Math.ceil(n / 256), Math.ceil(n / 256), layers])
  }, { stays: true })
  private drop() {
    const P = this.pool, { gpu, pipeline } = this.g.render, L = pipeline.stages.lit, i = L.indexOf(this.draw); if (i >= 0) L.splice(i, 1); this.pool = undefined; this.map = { value: null, as: 'layers' }; if (!P) return
    if (P.device !== gpu.device) P.sheet.dispose(); else { leave(this.g, P.sheet); for (const x of [P.stir, ...P.add, P.lay, ...P.light, ...P.shrink]) x.dispose(); for (const b of P.buffers) gpu.pictures.later(b) }
  }
}

/** For the shader of water: uniforms tSwell and uSquares are map and squares of a Swell. */
part('swell', /* wgsl */`
#include maths, noise, open
/// One square of waves at a place, over a pixel that is dx by dy metres large: slope, its square, foam.
fn squareAt(i: i32, q: vec2f, dx: vec2f, dy: vec2f) -> vec4f { let s = m.uSquares[i].x; return textureSampleGrad(tSwell, tSwellS, q * s, i, dx * s, dy * s); }
/// Where a place lies in a net of triangles, each corner of which shows another part of a square: what to add for each of the three, and how much each counts.
struct Corners { a: vec2f, b: vec2f, c: vec2f, w: vec3f }
fn cornersAt(p: vec2f) -> Corners {
  let t = vec2f(p.x - 0.57735 * p.y, 1.1547 * p.y) * 1.7; let b = floor(t); let f = t - b; let z = 1.0 - f.x - f.y; let up = z > 0.0; let w = select(vec3f(-z, 1.0 - f.y, 1.0 - f.x), vec3f(z, f.y, f.x), up);
  return Corners(hash22(b + select(91.7, 90.7, up) + 1.0), hash22(b + select(vec2f(1, 0), vec2f(0, 1), up) + 91.7), hash22(b + select(vec2f(0, 1), vec2f(1, 0), up) + 91.7), w * w);
}
/// A square without ever repeating. Three parts of it are mixed so that the waves stay as high as they are.
fn strewnAt(i: i32, q: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
  let s = m.uSquares[i].x; let at = q * s; let gx = dx * s; let gy = dy * s; let k = cornersAt(at); let v = k.w * k.w; let all = v.x + v.y + v.z;
  let A = textureSampleGrad(tSwell, tSwellS, at + k.a, i, gx, gy); let B = textureSampleGrad(tSwell, tSwellS, at + k.b, i, gx, gy); let C = textureSampleGrad(tSwell, tSwellS, at + k.c, i, gx, gy);
  return vec4f((A.xy * k.w.x + B.xy * k.w.y + C.xy * k.w.z) / sqrt(all), (A.zw * v.x + B.zw * v.y + C.zw * v.z) / all);
}
/// How high its waves are there, for a net with meshes of so many metres.
fn strewnHigh(i: i32, q: vec2f, cell: f32) -> f32 {
  let s = m.uSquares[i].x; let at = q * s; let k = cornersAt(at); let l = log2(max(cell * s * f32(textureDimensions(tSwell).x) * 0.7, 1.0)); let top = i32(textureNumLayers(tSwell)) - 2;
  return dot(vec3f(textureSampleLevel(tSwell, tSwellS, at + k.a, top, l)[i], textureSampleLevel(tSwell, tSwellS, at + k.b, top, l)[i], textureSampleLevel(tSwell, tSwellS, at + k.c, top, l)[i]), k.w) / length(k.w);
}
/// Light of the sun that waves gather at a place so many metres under them: 1 is as much as under still water. steep: how much steeper they are than in the square. Its picture is drawn larger than it is: such nets of light are woven by the longer ones of these waves.
fn gathered(q: vec2f, deep: f32, steep: f32, grain: f32) -> f32 {
  let s = m.uSquares[0].x * 0.45; let k = cornersAt(q * s * 0.6); let l = log2(max(grain * s * f32(textureDimensions(tSwell).x), 1.0)); let layer = i32(textureNumLayers(tSwell)) - 1; let way = g.sunDir.xz / (1.33 * sqrt(1.0 - dot(g.sunDir.xz, g.sunDir.xz) / 1.77)) * deep; let at = (q + way) * s; let w = k.w * k.w;
  let c = (textureSampleLevel(tSwell, tSwellS, at + k.a, layer, l).rgb * w.x + textureSampleLevel(tSwell, tSwellS, at + k.b, layer, l).rgb * w.y + textureSampleLevel(tSwell, tSwellS, at + k.c, layer, l).rgb * w.z) / (w.x + w.y + w.z);
  let e = deep * steep * 0.45; if (e < 0.5) { return mix(1.0, c.r, e * 2.0); } let x = clamp(log2(e * 2.0) / 1.585, 0.0, 2.0); return mix(mix(c.r, c.g, min(x, 1.0)), c.b, max(x - 1.0, 0.0));
}
/// Sunlight that the clouds let through (cloudAt), without ever repeating.
fn cloudsAt(q: vec2f) -> f32 { let at = q * g.cover.w + g.cloudShift; let k = cornersAt(q * g.cover.w * 0.8); let w = k.w * k.w; let c = vec3f(textureSampleLevel(cloudMap, softAll, at + k.a, 0).r, textureSampleLevel(cloudMap, softAll, at + k.b, 0).r, textureSampleLevel(cloudMap, softAll, at + k.c, 0).r); return mix(1.0, dot(c, w) / (w.x + w.y + w.z), g.cover.z); }
`)
