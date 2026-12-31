// What a view keeps of its last picture, for whatever looks back at it while the next one is drawn. Every camera has its own, so that two players, a portrait and a mirror never see each other's.
//  picture  the solid scene as light, half as wide and high as it was drawn, and how many metres ahead each of these small pixels lies. That is its upper half; the lower half says what things near by
//           do to the light at each of these places (bounce.ts). All in one, because a shader may read only 16 pictures.
//           Its smaller copies are squares of 4, 8, 16 … 128 pixels a side. Above, their light: the sky does not count, a says how much of a square is something else, and rgb is multiplied by it. Below,
//           for rays that look for what a mirror shows (metAlong() in gpu/parts.ts), what lies in rooms four times as high as wide, for what the floor mirrors stands upright: by how much the nearest thing
//           is nearer than the ground there, and how near the farthest and the nearest are. All as one over the metres, which changes evenly along a line on the screen; 0 is the sky.
//  depth    the same metres to the millimetre, and which way each of these places faces (see facing()): for compute shaders. -1 is the sky. Doors and mirrors, which show light but keep none away, say -2 less that.
//  deep     the nearest and the farthest metres in every square of 2 by 2 pixels of the whole picture, and in its smaller copies of 4 by 4, 8 by 8 … What is farther than the farthest was hidden there.
// Nothing of it exists before somebody asks: count pipeline.keeps.picture up (depth comes along) or pipeline.keeps.deep, and down again when done with it.
// Whatever is drawn solid, and compute shaders in the stage 'lit', read the last picture with #include before: beforeAt(at), colorBefore(uv), depthBefore(uv), nearAt(at, loose). For what is drawn late the
// picture that is just being made takes its place. deep is a picture for a Work of one's own: uniforms: { deep: { value: … } }, set to pipeline.past.deep before p.work(). pipeline.past.kept says whether there is a last picture at all.
import { Matrix4, Vector3 } from 'three'
import type { Gpu } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import { part } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import type { Pipeline } from './pipeline'

const half = (x: number) => Math.max(1, Math.floor(x / 2)), /** So many that six times half of it is still a whole number. */ even = (x: number) => Math.ceil(x / 64) * 64
/** So many squares of 8 by 8 pixels cover a picture. */
export const squares = (w: number, h: number): [number, number] => [Math.ceil(w / 8), Math.ceil(h / 8)]

export class Seen {
  /** Where the eye stood, where it looked, and when. */ readonly from = new Matrix4(); readonly at = new Vector3(); readonly dir = new Vector3(); /** The ground as it was seen: E.ground in gpu/globals.ts. */ readonly ground = new Vector3(); w = 0; h = 0; time = -1; cuts = -1; /** @internal the recording it was last used in */ frame = 0
  /** How far the eye has gone since the last picture. */ gone = 0; /** Pictures in a row since the first one or the last cut, and since the eye moved. */ row = 0; still = 0; /** Is there a last picture? */ kept = false; /** In which picture of the row its nearest and farthest depths were found out, and how wide and high a metre was then, one metre away. */ deepened = -1; readonly scale: [number, number] = [1, 1]
  private pictures: Sheet[] = []; private metres?: Sheet; private pyramid?: Sheet; private turn = 0; private lights: Sheet[] = []; private said = 0; /** After which cut its light meter began. */ metered = -1
  constructor(readonly gpu: Gpu) {}
  /** The width and height of what is half as wide and high. */ get small(): [number, number] { return [half(this.w), half(this.h)] }
  /** Two take turns. made: the one that is written now, not that of the last picture. It has some room to spare to the right of what is in it and below each of its halves. */
  picture(made = false) { const [w, h] = this.small, P = this.gpu.pictures; while (this.pictures.length < 2) this.pictures.push(P.sheet('last picture', even(w), even(h) * 2, 'rgba16float', { storage: true, mips: 7 })); return this.pictures[this.turn ^ +made] }
  get depth() { const [w, h] = this.small; return this.metres ??= this.gpu.pictures.sheet('last depth', w, h, 'rg32float', { storage: true, hard: true }) }
  get deep() { const [w, h] = this.small; return this.pyramid ??= this.gpu.pictures.sheet('last depths', w, h, 'rg32float', { storage: true, hard: true, mips: Math.floor(Math.log2(Math.max(w, h))) + 1 }) }
  /** From here on what was written is the last picture. */ next() { this.turn ^= 1; this.kept = true }
  /** Its light meter: what it said last, and what it says now. Every eye gets used to the light by itself, and goes on with that in a picture of another size. */
  meter(): [Sheet, Sheet] { while (this.lights.length < 2) this.lights.push(this.gpu.pictures.sheet('meter', 1, 1, 'rgba16float', { hard: true, storage: this.gpu.card.kind === 'webgpu' })); const [a, b] = this.lights; return (this.said ^= 1) ? [a, b] : [b, a] }
  /** Forgets the last picture and gives the room back. */
  drop() { for (const s of [...this.pictures, this.metres, this.pyramid]) s?.dispose(); this.pictures = []; this.metres = this.pyramid = undefined; this.kept = false; this.deepened = -1; this.w = this.h = 0 }
  /** Nobody looks through this eye any more. */
  end() { this.drop(); for (const s of this.lights) s.dispose(); this.lights = [] }
}

part('rooms', /* wgsl */`
/// The rooms of a square of pixels are half as high and twice as many across as its squares: two rows of them lie one below the other, taking turns. Which one lies at a place, and where one lies.
fn roomOf(q: vec2u) -> vec2u { return vec2u(q.x * 2u + (q.y & 1u), q.y >> 1u); }
fn placeOf(r: vec2u) -> vec2u { return vec2u(r.x >> 1u, r.y * 2u + (r.x & 1u)); }
/// What two of them hold together: the most by which something is nearer than the ground, the farthest and the nearest.
fn joined(a: vec3f, b: vec3f) -> vec3f { return vec3f(max(a.x, b.x), min(a.y, b.y), max(a.z, b.z)); }
const EMPTY = vec3f(-1e4, 1e4, 0);
`)
const TAKE = /* wgsl */`#include eyespace, before, rooms
fn far(p: vec2i) -> f32 { return behindDepth((vec2f(p) + 0.5) * g.texel); }
var<workgroup> light: array<vec4f, 64>; var<workgroup> lies: array<vec3f, 64>;
/// One pixel stands for four. Its depth has to be a true one: the mean of near and far lies nowhere. Its light is the mean of all four.
@compute @workgroup_size(8, 8) fn take(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) w: vec3u) {
  let there = all(id.xy < textureDimensions(depth)); let p = vec2i(id.xy) * 2 + 1; let z = far(p); var way = -1.0;
  if (there && !isSky(z)) { // which way it faces, by whichever neighbours are nearer to it
    let l = far(p - vec2i(1, 0)); let r = far(p + vec2i(1, 0)); let t = far(p - vec2i(0, 1)); let b = far(p + vec2i(0, 1)); let uv = (vec2f(p) + 0.5) * g.texel; let at = eyeAt(uv, z); let e = g.texel;
    let x = select(eyeAt(uv + vec2f(e.x, 0), r) - at, at - eyeAt(uv - vec2f(e.x, 0), l), abs(l - z) < abs(r - z)); let y = select(eyeAt(uv - vec2f(0, e.y), t) - at, at - eyeAt(uv + vec2f(0, e.y), b), abs(b - z) < abs(t - z)); way = wayOf(normalize(cross(x, y)));
  }
  let seen = sound(textureSampleLevel(scene, sceneS, (vec2f(id.xy) * 2.0 + 1.0) * g.texel, 0)); let c = max(seen.rgb, vec3f(0)); if (way >= 0.0 && seen.a < 0.5) { way = -2.0 - way; } /* a hole: see panes.ts */ let some = way != -1.0; if (there) { textureStore(depth, id.xy, vec4f(z, way, 0, 0)); textureStore(picture, id.xy, vec4f(c, z)); }
  light[one] = vec4f(c, 1) * select(0.0, 1.0, some); lies[one] = select(EMPTY, vec3f(select(0.0, 1.0 / z, some)) - vec3f(groundThere(vec2f(id.xy) + 0.5), 0, 0), there); workgroupBarrier();
  for (var k = 0u; k < 2u; k++) { // squares of 2 by 2 of these pixels and rooms of 1 by 4, then 4 by 4 and 2 by 8
    let n = 2u << k; let row = 8u / n; if (one >= row * row) { continue; } let q = vec2u(one % row, one / row); let r = roomOf(q); var sum = vec4f(0); var d = EMPTY;
    for (var i = 0u; i < n * n; i++) { sum += light[(q.y * n + i / n) * 8u + q.x * n + i % n]; d = joined(d, lies[(((r.y * 4u) << k) + (i >> k)) * 8u + (r.x << k) + (i & k)]); } sum /= f32(n * n); let to = w.xy * row + q;
    if (k == 0u) { textureStore(by2, to, sum); textureStore(by2, to + vec2u(0, textureDimensions(by2).y / 2u), vec4f(d, 1)); } else { textureStore(by4, to, sum); textureStore(by4, to + vec2u(0, textureDimensions(by4).y / 2u), vec4f(d, 1)); }
  }
}`
const BROADEN = /* wgsl */`#include rooms
var<workgroup> light: array<vec4f, 256>; var<workgroup> lies: array<vec3f, 256>;
struct Square { light: vec4f, lies: vec3f }
/// n by n squares as one, and as many rooms.
fn square(q: vec2u, n: u32) -> Square { let r = roomOf(q) * n; var s = Square(vec4f(0), EMPTY); for (var i = 0u; i < n * n; i++) { let p = vec2u(i % n, i / n); let j = q * n + p; s.light += light[j.y * 16u + j.x]; if (n < 16u) { let k = placeOf(r + p); s.lies = joined(s.lies, lies[k.y * 16u + k.x]); } } s.light /= f32(n * n); return s; }
@compute @workgroup_size(16, 16) fn broaden(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) w: vec3u) {
  let high = textureDimensions(finer).y / 2u; light[one] = textureLoad(finer, id.xy, 0); let d = textureLoad(finer, id.xy + vec2u(0, high), 0); lies[one] = select(EMPTY, d.rgb, d.a > 0.0); workgroupBarrier(); // nobody has written beside the picture
  if (one < 64u) { let q = vec2u(one & 7u, one >> 3u); let s = square(q, 2u); textureStore(by8, w.xy * 8u + q, s.light); textureStore(by8, w.xy * 8u + q + vec2u(0, high / 2u), vec4f(s.lies, 0)); }
  if (one < 16u) { let q = vec2u(one & 3u, one >> 2u); let s = square(q, 4u); textureStore(by16, w.xy * 4u + q, s.light); textureStore(by16, w.xy * 4u + q + vec2u(0, high / 4u), vec4f(s.lies, 0)); }
  if (one < 4u) { let q = vec2u(one & 1u, one >> 1u); let s = square(q, 8u); textureStore(by32, w.xy * 2u + q, s.light); textureStore(by32, w.xy * 2u + q + vec2u(0, high / 8u), vec4f(s.lies, 0)); }
  if (one < 1u) { let s = square(vec2u(0), 16u); textureStore(by64, w.xy, s.light); }
}`
const REDUCE = /* wgsl */`#include behind
#if FIRST
fn size() -> vec2i { return vec2i(textureDimensions(sceneDepth)); }
fn at(p: vec2i) -> vec2f { return vec2f(metres(textureLoad(sceneDepth, p, 0))); }
#else
fn size() -> vec2i { return vec2i(textureDimensions(finer)); }
fn at(p: vec2i) -> vec2f { return textureLoad(finer, p, 0).rg; }
#endif
/// The last of an odd number of columns or rows belongs to the one before it, so that nothing is left out.
@compute @workgroup_size(8, 8) fn reduce(@builtin(global_invocation_id) id: vec3u) {
  let to = textureDimensions(deep); if (any(id.xy >= to)) { return; } let p = vec2i(id.xy) * 2; let n = select(vec2i(2), size() - p, id.xy + 1u == to); var r = vec2f(1e9, 0);
  for (var y = 0; y < n.y; y++) { for (var x = 0; x < n.x; x++) { let d = at(p + vec2i(x, y)); r = vec2f(min(r.x, d.x), max(r.y, d.y)); } } textureStore(deep, id.xy, vec4f(r, 0, 0));
}`
/** Writes what a view keeps, once everything solid is drawn. One serves all views. */
export class Keeper {
  private taking?: Work; private broadening?: Work; private reducing?: Work[]; private readonly scene = { value: null as any }; private readonly by4 = { value: null as any, mip: 2 }; private readonly finer = { value: null as any, mip: 0 }
  constructor(readonly p: Pipeline) {}
  /** @internal Has its shaders translated, before they are needed. */
  ask(s: Seen, scene: Sheet): [Work, Work] {
    const { gpu } = this.p, sheet = this.by4.value = s.picture(true); this.scene.value = scene
    return [this.taking ??= new Work(gpu, { name: 'last picture', code: TAKE, uniforms: { scene: this.scene }, onto: { picture: { sheet }, depth: { sheet: s.depth }, by2: { sheet, mip: 1 }, by4: { sheet, mip: 2 } } }),
      this.broadening ??= new Work(gpu, { name: 'last picture, broad', code: BROADEN, uniforms: { finer: this.by4 }, onto: { by8: { sheet, mip: 3 }, by16: { sheet, mip: 4 }, by32: { sheet, mip: 5 }, by64: { sheet, mip: 6 } } })]
  }
  /** Light and depth. both: into the last picture as well, where there is none. False while the shaders are not there yet. */
  take(s: Seen, scene: Sheet, both = false) {
    const [T, B] = this.ask(s, scene), { p } = this; T.onto.depth.sheet = s.depth
    for (const made of both ? [false, true] : [true]) { const sheet = this.by4.value = s.picture(made); for (const x of [...Object.entries(T.onto), ...Object.entries(B.onto)]) if (x[0] !== 'depth') x[1].sheet = sheet; p.work(T, squares(...s.small)); p.work(B, [sheet.w / 64, sheet.h / 128]) } return T.ready && B.ready
  }
  /** The nearest and farthest depths, copy by copy. */
  deepen(s: Seen) {
    const sheet = s.deep, [w, h] = s.small, { finer } = this; finer.value = sheet; const [first, more] = this.reducing ??= [true, false].map((FIRST) => new Work(this.p.gpu, { name: 'last depths', code: REDUCE, uniforms: FIRST ? {} : { finer }, onto: { deep: { sheet, mip: 0 } }, flags: { FIRST } }))
    s.deepened = first.ready && more.ready ? s.row : -1; first.onto.deep.sheet = more.onto.deep.sheet = sheet; this.p.work(first, squares(w, h)); for (let i = 1; i < sheet.tex.mipLevelCount; i++) { finer.mip = i - 1; more.onto.deep.mip = i; this.p.work(more, squares(Math.max(1, w >> i), Math.max(1, h >> i))) }
  }
}
