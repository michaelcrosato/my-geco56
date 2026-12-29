// Pictures painted by the graphics card while loading: noise, ground textures, leaves. They cost no bytes in the file.
import type { Game } from '../game'
import type { Sheet } from '../gpu/pictures'
import { part, type Flags, type Uniforms } from '../gpu/wgsl'
import { effect } from '../render/passes'
import { face } from '../render/pipeline'

/** Noise that repeats: p, a whole number of cells, says after how many. */
part('tiles', /* wgsl */`
#include maths
fn tileHash(c: vec2f) -> u32 { let q = vec2u(vec2i(c) + 4096) * vec2u(1597334673u, 3812015801u); var n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15u; n *= 2246822519u; return n ^ (n >> 13u); }
/// Chance from the place of a cell: one or two numbers, 0..1.
fn h2(c: vec2f) -> vec2f { let n = tileHash(c); return vec2f(f32(n & 65535u), f32(n >> 16u)) / 65535.0; }
fn h1(c: vec2f) -> f32 { return h2(c).x; }
fn tileSlope(i: vec2f, f: vec2f, o: vec2f, p: f32) -> f32 { return dot(normalize(h2(wrap2(i + o, p)) * 2.0 - 0.9999), f - o); }
/// Soft hills around 0, and several sizes of them on top of each other.
fn gnoise(x: vec2f, p: f32) -> f32 { let i = floor(x); let f = x - i; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(tileSlope(i, f, vec2f(0, 0), p), tileSlope(i, f, vec2f(1, 0), p), u.x), mix(tileSlope(i, f, vec2f(0, 1), p), tileSlope(i, f, vec2f(1, 1), p), u.x), u.y) * 1.4; }
fn gfbm(at: vec2f, every: f32, layers: i32) -> f32 { var x = at; var p = every; var s = 0.0; var a = 0.5; for (var i = 0; i < layers; i++) { s += a * gnoise(x + f32(i) * 17.0, p); x *= 2.0; p *= 2.0; a *= 0.5; } return s; }
/// Points strewn over a grid: how far to the nearest and to the second nearest, and the cell of the nearest.
fn cells(x: vec2f, p: f32, jitter: f32) -> vec4f {
  let i = floor(x); let f = x - i; var a = 9.0; var b = 9.0; var id = vec2f(0);
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) { let o = vec2f(f32(k), f32(y)); let c = wrap2(i + o, p); let r = o + 0.5 + (h2(c) - 0.5) * jitter - f; let d = dot(r, r); if (d < a) { b = a; a = d; id = c; } else if (d < b) { b = d; } } }
  return vec4f(sqrt(a), sqrt(b), id);
}
`)
export interface BakeSpec {
  name: string
  /** WGSL: fn paint(uv: vec2f, px: vec2f) -> vec4f { … }, with uv from the corner of the first pixel. #include tiles brings noise. */ code: string
  uniforms?: Uniforms; flags?: Flags; w: number; h?: number
  /** What it is made of. Default 'rgba8unorm'. */ format?: GPUTextureFormat
  repeat?: boolean; mips?: boolean; aniso?: number
}
/** Runs a shader once into a picture, and once more should the graphics card be lost. */
export const bake = (g: Game, s: BakeSpec): Sheet => paint(g, s, 0)
/** Runs a shader once for each layer of a stack of pictures. m.uLayer says which. each sets its values, done comes after the last. */
export const bakeArray = (g: Game, s: BakeSpec & { layers: number; each?: (i: number, u: Uniforms) => void; done?: (u: Uniforms) => void }): Sheet => paint(g, s, s.layers, s.each, s.done)
function paint(g: Game, s: BakeSpec, layers: number, each?: (i: number, u: Uniforms) => void, done?: (u: Uniforms) => void) {
  const { w, h = w } = s, { pipeline, gpu } = g.render, u: Uniforms = layers ? { ...s.uniforms, uLayer: { value: 0 } } : s.uniforms ?? {}
  const to = gpu.pictures.sheet(s.name, w, h, s.format ?? 'rgba8unorm', { layers: layers || 1, dim: layers ? '2d-array' : '2d', mips: s.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, repeat: s.repeat, aniso: s.aniso })
  const make = () => effect(s.name, s.code, u, { flags: s.flags })
  to.again = () => {
    const fx = make(); for (let i = 0; i < (layers || 1); i++) { if (layers) u.uLayer.value = i; each?.(i, u); pipeline.paint(fx, to, { side: i }) }
    if (s.mips) gpu.pictures.halve(to.tex); fx.dispose(); done?.(u)
  }
  if (layers) each?.(0, u); if (s.mips) gpu.halvers(to.made); const asked = make(); g.render.soon([[asked, face(to)]], () => { asked.dispose(); if (to.card) to.again!() }); return to
}

/** The colours of a season on what is green, as strong as it is green: bark, petals and earth stay as they are. */
part('season', /* wgsl */`
#include maths, globals
fn greenOf(c: vec3f) -> f32 { return smoothstep(0.02, 0.4, (c.g - max(c.r * 0.92, c.b)) / max(c.g, 1e-3)); }
fn dyed(c: vec3f, to: vec3f, much: f32) -> vec3f { return mix(c, to * (0.35 + 1.1 * lum(c) / max(lum(to), 0.04) * 0.65), much); }
/// Leaves: a tree with a number of its own, 0..1, turns to one colour or the other, some earlier than others.
fn seasoned(c: vec3f, own: f32) -> vec3f { return dyed(c, mix(g.seasonA.rgb, g.seasonB.rgb, smoothstep(0.35, 0.75, own)), g.seasonA.w * greenOf(c) * (0.78 + 0.22 * fract(own * 7.3))); }
/// Grass, and land seen from afar.
fn seasonedLow(c: vec3f) -> vec3f { return dyed(c, g.seasonLow.rgb, g.seasonLow.w * greenOf(c)); }
`)

let shared: Sheet | undefined
/** Four tiling noises in one picture: soft blotches, fine blotches, cells, grain. */
export function worldNoise(g: Game): Sheet {
  return shared ??= bake(g, { name: 'world noise', w: 256, repeat: true, mips: true, aniso: 4, code: /* wgsl */`#include tiles
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let a = gfbm(uv * 4.0, 4.0, 5); let b = gfbm(uv * 16.0 + 3.0, 16.0, 4); let c = cells(uv * 8.0 + vec2f(gfbm(uv * 8.0, 8.0, 3), gfbm(uv * 8.0 + 9.0, 8.0, 3)) * 0.6, 8.0, 0.9);
  return vec4f(clamp(a * 0.95 + 0.5, 0.0, 1.0), clamp(b * 0.95 + 0.5, 0.0, 1.0), clamp(c.y - c.x, 0.0, 1.0), h1(floor(uv * 256.0) + 7.0));
}` })
}
let blots: Sheet | undefined
/** Patches of two sizes in green and blue, as every shader finds them in cloudMap under a sky: for scenes that have none, such as rooms. */
export function patches(g: Game): Sheet {
  return blots ??= bake(g, { name: 'patches', w: 256, repeat: true, mips: true, aniso: 4, code: /* wgsl */`#include tiles
fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(1.0, clamp(gfbm(uv * 5.0, 5.0, 6) * 0.95 + 0.5, 0.0, 1.0), clamp(gfbm(uv * 15.0 + 3.0, 15.0, 4) * 0.95 + 0.5, 0.0, 1.0), 1.0); }` })
}
/** Weather on things that paint their own colours: snow settles on what faces up, rain darkens. */
part('dusted', /* wgsl */`
#include globals
#if VEIL
#include veilLight
#endif
fn dusted(c: vec3f, up: f32, grain: f32) -> vec3f {
  var white = g.cover.x;
#if VEIL
  white *= snowLeft;
#endif
  if (white + g.cover.y <= 0.0) { return c; } let s = smoothstep(0.0, 0.28, up * 1.5 - 1.32 + white * 1.05 + (grain - 0.5) * 0.7) * smoothstep(0.0, 0.12, white);
  return mix(c * mix(vec3f(1), mix(vec3f(0.8), sqrt(max(c, vec3f(0))), 0.25), g.cover.y), vec3f(0.84, 0.89, 0.96) * (0.82 + 0.25 * grain), s);
}
`)
