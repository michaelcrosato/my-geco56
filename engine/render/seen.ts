// What a view keeps of its last picture, for whatever looks back at it while the next one is drawn. Every camera has its own, so that two players, a portrait and a mirror never see each other's.
//  picture  the solid scene as light, half as wide and high as it was drawn, and how many metres ahead each of these small pixels lies. That is its upper half; the lower half says what things near by
//           do to the light at each of these places (bounce.ts). All in one, because a shader may read only 16 pictures.
//  depth    the same metres to the millimetre, and which way each of these places faces (see facing()): for compute shaders.
//  broad    the same light in squares of 8, 16, 32 and 64 pixels a side, for looks from far away. The sky does not count: a says how much of a square is something else, and rgb is multiplied by it.
//  deep     the nearest and the farthest metres in every square of 2 by 2 pixels of the whole picture, and in its smaller copies of 4 by 4, 8 by 8 … What is farther than the farthest was hidden there; a ray nearer than the nearest meets nothing.
// Nothing of it exists before somebody asks: count pipeline.keeps.picture up (depth comes along) or pipeline.keeps.deep, and down again when done with it.
// Whatever is drawn solid, and compute shaders in the stage 'lit', read the last picture with #include before: beforeAt(at), colorBefore(uv), depthBefore(uv), nearAt(at, loose). deep is a picture for a Work of one's own:
// uniforms: { deep: { value: … } }, set to pipeline.past.deep before p.work(). pipeline.past.kept says whether there is a last picture at all.
import { Matrix4, Vector3 } from 'three'
import type { Gpu } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import { Work } from '../gpu/work'
import type { Pipeline } from './pipeline'

const half = (x: number) => Math.max(1, Math.floor(x / 2))
/** So many squares of 8 by 8 pixels cover a picture. */
export const squares = (w: number, h: number): [number, number] => [Math.ceil(w / 8), Math.ceil(h / 8)]

export class Seen {
  /** Where the eye stood, where it looked, and when. */ readonly from = new Matrix4(); readonly at = new Vector3(); readonly dir = new Vector3(); w = 0; h = 0; time = -1; cuts = -1; /** @internal the recording it was last used in */ frame = 0
  /** Pictures in a row since the first one or the last cut, and since the eye moved. */ row = 0; still = 0; /** Is there a last picture? */ kept = false
  private pictures: Sheet[] = []; private metres?: Sheet; private squares?: Sheet; private pyramid?: Sheet; private turn = 0
  constructor(readonly gpu: Gpu) {}
  /** The width and height of what is half as wide and high. */ get small(): [number, number] { return [half(this.w), half(this.h)] }
  /** Two take turns. made: the one that is written now, not that of the last picture. */
  picture(made = false) { const [w, h] = this.small, P = this.gpu.pictures; while (this.pictures.length < 2) this.pictures.push(P.sheet('last picture', w, h * 2, 'rgba16float', { storage: true })); return this.pictures[this.turn ^ +made] }
  get depth() { const [w, h] = this.small; return this.metres ??= this.gpu.pictures.sheet('last depth', w, h, 'rg32float', { storage: true, hard: true }) }
  get broad() { const [w, h] = this.small; return this.squares ??= this.gpu.pictures.sheet('last picture, broad', Math.max(8, w >> 2), Math.max(8, h >> 2), 'rgba16float', { storage: true, mips: 4 }) }
  get deep() { const [w, h] = this.small; return this.pyramid ??= this.gpu.pictures.sheet('last depths', w, h, 'rg32float', { storage: true, hard: true, mips: Math.floor(Math.log2(Math.max(w, h))) + 1 }) }
  /** From here on what was written is the last picture. */ next() { this.turn ^= 1; this.kept = true }
  /** Forgets it all and gives the room back. */
  drop() { for (const s of [...this.pictures, this.metres, this.squares, this.pyramid]) s?.dispose(); this.pictures = []; this.metres = this.squares = this.pyramid = undefined; this.kept = false }
}

const TAKE = /* wgsl */`#include eyespace, before
fn far(p: vec2i) -> f32 { return behindDepth((vec2f(p) + 0.5) * g.texel); }
var<workgroup> tile: array<vec4f, 64>;
/// One pixel stands for four. Its depth has to be a true one: the mean of near and far lies nowhere. Its light is the mean of all four.
@compute @workgroup_size(8, 8) fn take(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) w: vec3u) {
  let there = all(id.xy < textureDimensions(depth)); let p = vec2i(id.xy) * 2 + 1; let z = far(p); var way = -1.0;
  if (there && !isSky(z)) { // which way it faces, by whichever neighbours are nearer to it
    let l = far(p - vec2i(1, 0)); let r = far(p + vec2i(1, 0)); let t = far(p - vec2i(0, 1)); let b = far(p + vec2i(0, 1)); let uv = (vec2f(p) + 0.5) * g.texel; let at = eyeAt(uv, z); let e = g.texel;
    let x = select(eyeAt(uv + vec2f(e.x, 0), r) - at, at - eyeAt(uv - vec2f(e.x, 0), l), abs(l - z) < abs(r - z)); let y = select(eyeAt(uv - vec2f(0, e.y), t) - at, at - eyeAt(uv + vec2f(0, e.y), b), abs(b - z) < abs(t - z)); way = wayOf(normalize(cross(x, y)));
  }
  let c = max(sound(textureSampleLevel(scene, sceneS, (vec2f(id.xy) * 2.0 + 1.0) * g.texel, 0)).rgb, vec3f(0)); tile[one] = vec4f(c, 1) * select(0.0, 1.0, way >= 0.0); if (there) { textureStore(depth, id.xy, vec4f(z, way, 0, 0)); textureStore(picture, id.xy, vec4f(c, z)); }
  workgroupBarrier(); if (one < 4u) { var sum = vec4f(0); for (var i = 0u; i < 16u; i++) { sum += tile[(one >> 1u) * 32u + (one & 1u) * 4u + (i >> 2u) * 8u + (i & 3u)]; } textureStore(broad, w.xy * 2u + vec2u(one & 1u, one >> 1u), sum / 16.0); }
  if (one == 4u) { var sum = vec4f(0); for (var i = 0u; i < 64u; i++) { sum += tile[i]; } textureStore(broader, w.xy, sum / 64.0); }
}`
const BROADEN = /* wgsl */`
var<workgroup> tile: array<vec4f, 64>;
@compute @workgroup_size(8, 8) fn broaden(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) one: u32, @builtin(workgroup_id) w: vec3u) {
  tile[one] = textureLoad(finer, min(id.xy, textureDimensions(finer) - 1u), 0); workgroupBarrier();
  if (one < 16u) { let p = vec2u(one & 3u, one >> 2u); var sum = vec4f(0); for (var i = 0u; i < 4u; i++) { sum += tile[(p.y * 2u + (i >> 1u)) * 8u + p.x * 2u + (i & 1u)]; } textureStore(broad, w.xy * 4u + p, sum / 4.0); }
  else if (one < 20u) { let p = vec2u(one & 1u, (one >> 1u) & 1u); var sum = vec4f(0); for (var i = 0u; i < 16u; i++) { sum += tile[(p.y * 4u + (i >> 2u)) * 8u + p.x * 4u + (i & 3u)]; } textureStore(broader, w.xy * 2u + p, sum / 16.0); }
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
  private taking?: Work; private broadening?: Work; private reducing?: Work[]; private readonly scene = { value: null as any }; private readonly half = { value: null as any, mip: 1 }; private readonly finer = { value: null as any, mip: 0 }
  constructor(readonly p: Pipeline) {}
  /** @internal Has its shaders translated, before they are needed. */
  ask(s: Seen, scene: Sheet) {
    this.scene.value = scene; this.half.value = s.broad; this.broadening ??= new Work(this.p.gpu, { name: 'last picture, broad', code: BROADEN, uniforms: { finer: this.half }, onto: { broad: { sheet: s.broad, mip: 2 }, broader: { sheet: s.broad, mip: 3 } } })
    return this.taking ??= new Work(this.p.gpu, { name: 'last picture', code: TAKE, uniforms: { scene: this.scene }, onto: { picture: { sheet: s.picture(true) }, depth: { sheet: s.depth }, broad: { sheet: s.broad }, broader: { sheet: s.broad, mip: 1 } } })
  }
  /** Colours and depth. both: into the last picture as well, where there is none. False while the shader is not there yet. */
  take(s: Seen, scene: Sheet, both = false) {
    const W = this.ask(s, scene), B = this.broadening!; W.onto.depth.sheet = s.depth; W.onto.broad.sheet = W.onto.broader.sheet = B.onto.broad.sheet = B.onto.broader.sheet = s.broad; for (const made of both ? [false, true] : [true]) { W.onto.picture.sheet = s.picture(made); this.p.work(W, squares(...s.small)) }
    this.p.work(B, squares(Math.max(1, s.broad.w >> 1), Math.max(1, s.broad.h >> 1))); return W.ready && B.ready
  }
  /** The nearest and farthest depths, copy by copy. */
  deepen(s: Seen) {
    const sheet = s.deep, [w, h] = s.small, { finer } = this; finer.value = sheet; const [first, more] = this.reducing ??= [true, false].map((FIRST) => new Work(this.p.gpu, { name: 'last depths', code: REDUCE, uniforms: FIRST ? {} : { finer }, onto: { deep: { sheet, mip: 0 } }, flags: { FIRST } }))
    first.onto.deep.sheet = more.onto.deep.sheet = sheet; this.p.work(first, squares(w, h)); for (let i = 1; i < sheet.tex.mipLevelCount; i++) { finer.mip = i - 1; more.onto.deep.mip = i; this.p.work(more, squares(Math.max(1, w >> i), Math.max(1, h >> i))) }
  }
}
