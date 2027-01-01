// The ground's surface: up to six painted layers (two grounds, cliff, path, shore, heights) blended by slope, height,
// water, paths and noise. Library materials can take the place of any painted layer.
import { Color, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { Game } from '../game'
import { clamp } from '../core/math'
import type { Sheet } from '../gpu/pictures'
import { hook, type Shader } from '../gpu/shader'
import { part } from '../gpu/wgsl'
import { effect } from '../render/passes'
import { face } from '../render/pipeline'
import { bakeArray, worldNoise } from './bake'
import type { Terrain } from './terrain'
import type { Wide } from './wide'
import { DOTS, RIM } from './wide/tile'

export const PAINTS = ['turf', 'soil', 'rock', 'strata', 'sand', 'snow', 'litter', 'moss', 'mud', 'cracked', 'pebbles', 'basalt', 'cobble', 'needles', 'ash', 'facets', 'cellular', 'furrows', 'ice'] as const
export type Paint = typeof PAINTS[number]
/** One layer: how it is painted, its colours from dark to light, and what it is called for footsteps. */
export interface Layer {
  paint: Paint; colors: [string, string, string]; /** Colour of its details: pebbles, leaves, glowing cracks. */ accent?: string
  /** Metres per repeat. */ tile?: number; /** Depth of the relief. */ bump?: number; rough?: number; /** Strength of glowing details. */ glow?: number
  /** Library material to use when the file has it, and how much of its own colour to keep. */ mat?: string; keep?: number; /** Keep its own colours altogether. */ raw?: boolean
  surface: Surface
}
export type Surface = 'grass' | 'rock' | 'sand' | 'snow' | 'path' | 'water' | 'mud' | 'dirt' | 'leaves' | 'gravel' | 'ice' | 'stone' | 'wood' | 'metal' | 'carpet'
export interface GroundSpec {
  /** a and b share the open ground, cliff covers slopes, path the paths, shore the water's edge, top the heights. */
  layers: { a: Layer; b?: Layer; cliff: Layer; path?: Layer; shore?: Layer; top?: Layer }
  /** Where cliffs begin and are complete, as rise per metre. */ cliff?: [number, number]
  /** Metres above the water that the shore reaches. */ shore?: number
  /** Height where the top layer begins, and over how many metres it takes over. */ top?: [number, number]
  /** Tints of the large patches that hide repeats. */ tints?: [string, string]
  /** Coloured bands across the cliffs, 0..1. */ bands?: number
  /** Colour of the grass seen from afar, where grass grows. */ grass?: string
}
/** Roughness of the low and the high parts of shiny grounds. */
const WET: Partial<Record<Paint, [number, number]>> = { mud: [0.12, 0.75], ice: [0.14, 0.2], facets: [0.35, 0.35], snow: [0.6, 0.6], rock: [0.85, 0.85], strata: [0.88, 0.88], cellular: [0.6, 0.6], basalt: [0.8, 0.8], cobble: [0.85, 0.75] }
const ORDER = ['a', 'b', 'cliff', 'path', 'shore', 'top'] as const

part('ink', /* wgsl */`
#include tiles
/// What a brush leaves behind: height, tone (dark to light), accent, roughness.
struct Ink { h: f32, t: f32, k: f32, r: f32 }
fn over(i: Ink, a: f32, h: f32, t: f32, k: f32, r: f32) -> Ink { if (a <= 0.0) { return i; } return Ink(mix(i.h, h, a), mix(i.t, t, a), mix(i.k, k, a), mix(i.r, r, a)); }
/// Scattered strokes of a brush or leaves: how long, wide and pointed they are, how high they lie, how many wear the accent, and whether they lie all ways (1) or side by side (0).
fn strokes(was: Ink, x: vec2f, p: f32, len: f32, wide: f32, tip: f32, up: f32, accent: f32, ways: f32) -> Ink {
  var ink = was; let i = floor(x); let f = x - i;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let o = vec2f(f32(k), f32(y)); let c = wrap2(i + o, p); let r = h2(c + 31.0); let s = h2(c + 77.0); var q = turn(-mix((s.y - 0.5) * 0.9, r.x * 6.283, ways)) * (f - o - 0.5 - (h2(c) - 0.5) * 0.9); q.x += q.y * q.y * (r.y - 0.5) * 1.2;
    let v = q.y / len; let w = max(wide * mix(1.0, sqrt(max(0.0, 1.0 - v * v)), tip) * (0.7 + 0.6 * s.x), 1e-4); let a = smoothstep(1.0, 0.8, abs(v)) * smoothstep(w, w * 0.55, abs(q.x)); let lift = up * (0.55 + 0.45 * r.y); let rib = 1.0 - smoothstep(0.0, w * 0.35, abs(q.x)) * 0.25;
    if (lift * a > ink.h * step(0.5, a) * 0.98 || a < 0.5) { ink = over(ink, a, lift * (0.8 + 0.2 * v) * rib, 0.25 + 0.6 * s.x + 0.15 * v, step(1.0 - accent, r.x), 0.8); }
  } } return ink;
}
fn stones(was: Ink, x: vec2f, p: f32, amount: f32, size: f32, accent: f32) -> Ink {
  var ink = was; let i = floor(x); let f = x - i;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let o = vec2f(f32(k), f32(y)); let c = wrap2(i + o, p); let r = h2(c + 11.0); let s = h2(c + 53.0); if (r.x > amount) { continue; } var q = turn(-s.x * 6.283) * (f - o - 0.5 - (h2(c) - 0.5) * 0.6); q.y *= 1.0 + s.y * 0.7;
    let an = atan2(q.y, q.x); let rad = size * (0.5 + 0.5 * r.y) * (1.0 + 0.1 * sin(an * 3.0 + s.x * 9.0) + 0.06 * sin(an * 5.0 + s.y * 9.0)); let d = length(q) / rad; let a = smoothstep(1.0, 0.86, d); let dome = sqrt(max(0.0, 1.0 - d * d * 0.9));
    ink = over(ink, a, 0.35 + 0.6 * dome * (0.6 + 0.4 * r.y), 0.35 + 0.5 * s.y - 0.1 * (q.x + q.y) / rad, accent, 0.7); ink = over(ink, smoothstep(1.5, 1.0, d) * (1.0 - a) * 0.55, ink.h * 0.7, ink.t * 0.6, ink.k, 0.9);
  } } return ink;
}
/// Slabs of stone: how high each lies, a number of its own, and how far it is to its edge.
fn plates(x: vec2f, p: f32) -> vec3f { let c = cells(x, p, 0.95); let id = h1(c.zw + 5.0); return vec3f(id * 0.5 + 0.25 + dot(h2(c.zw + 19.0) - 0.5, fract(x) - 0.5) * 0.5, id, c.y - c.x); }
`)
// u runs 0..1 over one tile. n and fine are soft and fine blotches, grit is grain; i.h height, i.t tone, i.k accent, i.r roughness.
const PAINT_CODE: Record<Paint, string> = {
  turf: `i.h = 0.2 + n * 0.12; i.t = 0.3 + n * 0.4; for (var l = 0; l < 5; l++) { let f = f32(l); i = strokes(i, u * (23.0 + f * 3.0) + f * 3.7, 23.0 + f * 3.0, 0.6, 0.075, 0.9, 0.3 + f * 0.1, 0.0, 0.55); } i.h = mix(0.4 + n * 0.3, i.h, 0.6); i.t = i.t * 0.62 + 0.2 + n * 0.5 + fine * 0.12;`,
  soil: `i.h = 0.42 + n * 0.35 + fine * 0.16; i.t = 0.5 + n * 0.75 + fine * 0.25; i = stones(i, u * 22.0, 22.0, 0.3, 0.3, 0.6); i = stones(i, u * 9.0 + 4.0, 9.0, 0.22, 0.3, 0.8); i.t += (grit - 0.5) * 0.06;`,
  rock: `let w = u * 4.0 + vec2f(n, gfbm(u * 4.0 + 8.0, 4.0, 4)) * 0.7; let a = plates(w, 4.0); let b = plates(w * 2.0 + 1.5 + fine * 0.2, 8.0); let some = smoothstep(0.35, 0.65, b.y); let s2 = gfbm(vec2f(u.x * 9.0 + u.y * 3.0, u.y * 9.0), 9.0, 4); let gap = step(0.45, a.y);
    i.h = 0.3 + a.x * 0.42 + b.x * 0.24 * some + fine * 0.1 + s2 * 0.12 - (1.0 - smoothstep(0.0, 0.05, a.z)) * 0.09 * gap; i.t = 0.36 + a.x * 0.34 + (b.x - 0.5) * 0.34 * some + n * 0.34 + fine * 0.14 + s2 * 0.14 + smoothstep(0.1, 0.04, a.z) * smoothstep(0.0, 0.04, a.z) * 0.16 - (1.0 - smoothstep(0.0, 0.03, a.z)) * 0.2 * gap; i.k = smoothstep(0.3, 0.5, n + fine * 0.5) * 0.5; i.r = 0.85;`,
  strata: `let warp = gfbm(u * 2.0 + 6.0, 2.0, 4); let y = u.y * 7.0 + warp * 1.1 + fine * 0.14; let l = floor(y); let f = y - l; let r = h1(vec2f(wrap(l, 7.0), 3.0)); let r2 = h1(vec2f(wrap(l, 7.0), 9.0)); let c = cells(vec2f(u.x * 5.0 + r * 5.0 + (f - 0.5) * (r2 - 0.5) * 1.2 + fine * 0.3, l + 0.5 + (f - 0.5) * 0.15), 35.0, 1.0); let crack = mix(1.0, smoothstep(0.0, 0.05, c.y - c.x), step(0.42, h1(c.zw + 3.0))); let seam = smoothstep(0.0, 0.05, abs(f - 0.35 - r2 * 0.3 + n * 0.1));
    i.h = (0.35 + r * 0.45) * smoothstep(0.0, 0.14, f) * (0.75 + 0.25 * smoothstep(1.0, 0.7, f)) * mix(0.8, 1.0, crack) * mix(0.9, 1.0, seam) + fine * 0.14 + n * 0.08; i.t = 0.28 + r2 * 0.5 + n * 0.32 + fine * 0.12 + smoothstep(0.72, 0.95, f) * 0.2 - (1.0 - smoothstep(0.0, 0.1, f)) * 0.32 - (1.0 - crack) * 0.16 - (1.0 - seam) * 0.08; i.k = step(0.75, r) * 0.7; i.r = 0.88;`,
  sand: `let f = fract(u.y * 13.0 + gfbm(u * 3.0, 3.0, 4) * 1.9); let rip = smoothstep(0.0, 1.0, select((1.0 - f) / 0.3, f / 0.7, f < 0.7)) * smoothstep(-0.35, 0.35, gfbm(u * 2.0 + 4.0, 2.0, 4)); i.h = 0.35 + n * 0.25 + rip * 0.26; i.t = 0.39 + n * 0.45 + rip * 0.2 + (grit - 0.5) * 0.1; i.r = 0.95;`,
  snow: `i.h = 0.5 + gfbm(u * 3.0, 3.0, 4) * 0.6 + fine * 0.06; i.t = 0.62 + n * 0.5 + fine * 0.12; i.k = step(0.985, grit); i.r = 0.62 - i.k * 0.3;`,
  litter: `i.h = 0.15 + n * 0.12; i.t = 0.18 + n * 0.3; for (var l = 0; l < 5; l++) { let f = f32(l); i = strokes(i, u * (13.0 + f) + f * 5.3, 13.0 + f, 0.36, 0.2, 1.0, 0.3 + f * 0.14, 0.3, 1.0); }`,
  moss: `let b = cells(u * 34.0 + vec2f(n, fine) * 1.2, 34.0, 0.95); let s = gfbm(u * 7.0 + 2.0, 7.0, 4); let d = 1.0 - b.x * b.x; i.h = 0.4 + s * 0.55 + d * 0.16 + fine * 0.12; i.t = 0.42 + s * 0.55 + d * 0.16 + n * 0.3; i.k = step(0.94, h1(b.zw)) * smoothstep(0.35, 0.2, b.x);`,
  mud: `i.h = 0.45 + gfbm(u * 3.0, 3.0, 4) * 0.7 + fine * 0.1; let w = smoothstep(0.42, 0.3, i.h); i.t = 0.5 + n * 0.5 - w * 0.25; i.r = mix(0.75, 0.12, w); i.h = mix(i.h, 0.32, w); i = stones(i, u * 11.0, 11.0, 0.16, 0.26, 0.7);`,
  cracked: `let w = u * 6.0 + vec2f(fine, n) * 0.3; let c = cells(w, 6.0, 0.95); let d = cells(w * 3.0, 18.0, 0.95); let e = c.y - c.x; let big = smoothstep(0.015, 0.1, e); let whole = big * mix(1.0, smoothstep(0.0, 0.08, d.y - d.x), 0.4 * step(0.5, h1(c.zw))); i.h = (0.4 + 0.3 * h1(c.zw) + 0.25 * smoothstep(0.35, 0.05, e)) * whole + fine * 0.06; i.t = (0.4 + 0.35 * h1(c.zw + 2.0) + n * 0.4 + 0.12 * smoothstep(0.3, 0.08, e)) * mix(0.3, 1.0, whole);`,
  pebbles: `i.h = 0.12; i.t = 0.2 + n * 0.2; i = stones(i, u * 24.0 + 7.0, 24.0, 0.9, 0.5, 0.0); i = stones(i, u * 13.0, 13.0, 0.75, 0.52, 0.25); i = stones(i, u * 7.0 + 2.0, 7.0, 0.35, 0.5, 0.0);`,
  basalt: `let w = u * 4.0 + vec2f(n, fine) * 0.7; let a = plates(w, 4.0); let b = plates(w * 4.0, 16.0); let pore = smoothstep(0.25, 0.05, cells(u * 40.0, 40.0, 0.9).x); i.h = (0.35 + a.x * 0.4 + b.x * 0.12) * mix(0.2, 1.0, smoothstep(0.0, 0.09, a.z)) - pore * 0.05 + fine * 0.1; i.t = 0.3 + a.x * 0.35 + b.x * 0.2 + n * 0.3 - pore * 0.15; i.k = 1.0 - smoothstep(0.0, 0.05, a.z); i.r = 0.8;`,
  cobble: `let c = cells(u * 9.0 + vec2f(fine, n) * 0.12, 9.0, 0.55); let e = c.y - c.x; let s = smoothstep(0.04, 0.2, e); let id = h1(c.zw); i.h = mix(0.12, 0.5 + 0.3 * id + 0.18 * smoothstep(0.1, 0.45, e), s) + fine * 0.08; i.t = mix(0.1, 0.35 + id * 0.45 + smoothstep(0.15, 0.3, e) * 0.1 + n * 0.25, s); i.k = 1.0 - s; i.r = 0.8;`,
  needles: `i.h = 0.15 + n * 0.15; i.t = 0.25 + n * 0.4; for (var l = 0; l < 6; l++) { let f = f32(l); i = strokes(i, u * (13.0 + f * 2.0) + f * 2.9, 13.0 + f * 2.0, 0.6, 0.026, 0.6, 0.3 + f * 0.1, 0.18, 1.0); }`,
  ash: `i.h = 0.45 + n * 0.4 + fine * 0.12; i.t = 0.5 + n * 0.6 + fine * 0.2 + (grit - 0.5) * 0.08; i = stones(i, u * 17.0, 17.0, 0.18, 0.24, 0.9); i.r = 0.95;`,
  facets: `let w = u * 5.0 + vec2f(n, fine) * 0.25; let a = plates(w, 5.0); let b = plates(w * 2.0 + 0.5, 10.0); i.h = a.x * 0.65 + b.x * 0.35; i.t = 0.2 + a.x * 0.6 + b.x * 0.25 + smoothstep(0.06, 0.0, a.z) * 0.35; i.k = smoothstep(0.05, 0.0, a.z); i.r = 0.35;`,
  cellular: `let c = cells(u * 7.0 + vec2f(n, fine) * 0.5, 7.0, 0.9); let b = 1.0 - c.x; i.h = b * 0.7 + (1.0 - cells(u * 21.0, 21.0, 0.9).x) * 0.15; i.t = b * 0.6 + n * 0.4 + 0.1; i.k = smoothstep(0.22, 0.12, c.x) * step(0.6, h1(c.zw)); i.r = 0.6;`,
  furrows: `let f = abs(fract(u.x * 6.0 + n * 0.12) - 0.5) * 2.0; let ridge = 1.0 - f * f; i.h = ridge * 0.6 + fine * 0.2 + 0.1; i.t = 0.3 + ridge * 0.4 + n * 0.3 + fine * 0.2; i = stones(i, u * 24.0, 24.0, 0.25, 0.3, 0.2);`,
  ice: `let a = plates(u * 3.0 + vec2f(n, fine) * 0.6, 3.0); i.h = 0.5 + n * 0.12; i.t = 0.55 + n * 0.5 + a.y * 0.15; i.k = smoothstep(0.03, 0.0, a.z) * 0.8 + smoothstep(0.72, 0.9, gnoise(u * 9.0, 9.0) * 0.5 + 0.5); i.r = 0.12 + fine * 0.1 + i.k * 0.4;`,
}
/** The painter for a few kinds of ground; leaving the others out keeps it quick to translate. */
const painter = (kinds: Iterable<Paint>) => /* wgsl */`#include ink
fn paintGround(kind: i32, u: vec2f) -> Ink {
  let n = gfbm(u * 4.0, 4.0, 5); let fine = gfbm(u * 12.0 + 5.0, 12.0, 4); let grit = h1(floor(u * 512.0)); var i = Ink(0.4 + n * 0.3, 0.5 + n * 0.5, 0.0, 0.92);
  ${[...new Set(kinds)].map((k) => `if (kind == ${PAINTS.indexOf(k)}) { ${PAINT_CODE[k]} }`).join('\n  else ')}
  i.h = clamp(i.h, 0.0, 1.0); i.t = clamp(i.t, 0.0, 1.0); return i;
}
`
/** Weights of the layers at a place. Shared by the ground, its colour map and the far hills, so that all of them agree. For materials with the uniforms of a Ground. */
part('rules', /* wgsl */`
/// The big noise and the middle one at a place.
struct Around { a: vec4f, b: vec4f }
#if WIDE // over kilometres one sheet alone would be a wallpaper to a pilot: two that lie askew never meet in the same way again
fn lookAround(xz: vec2f) -> Around { return Around(saturate(0.5 + (textureSample(tNoise, tNoiseS, xz * 0.0052) + textureSample(tNoise, tNoiseS, mat2x2f(0.0029, 0.0021, -0.0021, 0.0029) * xz + 0.17) - 1.0) * 0.75), textureSample(tNoise, tNoiseS, xz * 0.043)); }
#else
fn lookAround(xz: vec2f) -> Around { return Around(textureSample(tNoise, tNoiseS, xz * 0.0052), textureSample(tNoise, tNoiseS, xz * 0.043)); }
#endif
/// The same where walls stand: seen from above alone all of a wall would be one place, and every blotch a streak from its foot to its rim.
fn roundWalls(p: vec3f, slope: f32) -> Around { return lookAround(p.xz + p.y * vec2f(0.62, -0.47) * smoothstep(0.7, 1.5, slope)); }
/// How much of each layer lies there: ground, second ground, cliff, path, shore, heights. mask: see Terrain.mask.
fn layerWeights(p: vec3f, slope: f32, mask: vec4f, s: Around) -> array<f32, 6> {
  var w: array<f32, 6>; let wob = (s.b.r - 0.5) * 0.7 + (s.b.g - 0.5) * 0.5; var rest = 1.0; let path = m.uHas[3].x * smoothstep(0.36, 0.64, mask.g + wob * 0.5 * smoothstep(0.0, 0.3, mask.g) * (1.0 - smoothstep(0.8, 1.0, mask.g)));
#if WIDE // high up snow holds on slopes that are bare rock further down
  let snowy = m.uHas[5].x * smoothstep(m.uTop.x - m.uTop.y * 0.5, m.uTop.x + m.uTop.y * 2.0, p.y + (s.a.r - 0.5) * m.uTop.y); w[2] = smoothstep(m.uCliff.x + 0.3 * snowy, m.uCliff.y + 0.55 * snowy, slope * (1.0 + wob * 0.6)) * (1.0 - path * 0.85); rest -= w[2];
#else
  w[2] = smoothstep(m.uCliff.x, m.uCliff.y, slope * (1.0 + wob * 0.5)) * (1.0 - path * 0.85); rest -= w[2];
#endif
  w[3] = path * rest; rest -= w[3];
  w[4] = m.uHas[4].x * rest * max(mask.b, 1.0 - smoothstep(m.uCliff.z * 0.55, m.uCliff.z, p.y - m.uLevel + wob * m.uCliff.z * 0.8)); rest -= w[4];
  w[5] = m.uHas[5].x * rest * smoothstep(m.uTop.x, m.uTop.x + m.uTop.y, p.y + wob * m.uTop.y * 0.9 + (s.a.r - 0.5) * m.uTop.y); rest -= w[5];
  w[1] = m.uHas[1].x * rest * smoothstep(0.4, 0.6, mask.r + wob * 0.45); w[0] = rest - w[1]; return w;
}
/// Large patches of another tint hide the repeats; hollows are darker.
fn bigTint(s: Around, hollow: f32) -> vec3f { return mix(m.uTintA, m.uTintB, smoothstep(0.32, 0.68, s.a.r * 0.65 + s.a.g * 0.15 + s.b.r * 0.2)) * (1.0 - hollow * 0.22); }
/// Coloured bands across the cliffs.
fn rockBands(y: f32, s: Around) -> vec3f { let v = y * 0.42 + (s.a.r - 0.5) * 5.0 + (s.b.r - 0.5) * 0.7; return mix(vec3f(1), mix(vec3f(0.74, 0.62, 0.6), vec3f(1.24, 1.13, 1.0), smoothstep(0.3, 0.7, textureSample(tNoise, tNoiseS, vec2f(v * 0.061, 0.37)).r * 0.65 + textureSample(tNoise, tNoiseS, vec2f(v * 0.27, 0.71)).g * 0.35)), m.uTop.w); }
`)

/** Metres from one far tree to the next where a wood is closed. */ const CROWN = 11
/** A colour as a vector for shaders. */
const col = (s: string) => { const c = new Color(s); return new Vector3(c.r, c.g, c.b) }
/** Paints layers of ground into two stacks of pictures: colour with height, and slope with roughness and shade. */
export function paintLayers(g: Game, L: (Layer | undefined)[], toy = false): { a: Sheet; b: Sheet } {
  const q = g.render.quality, low = q.name === 'low', none = L[0]!, layers = L.length, size = !low && L.some((l) => l?.keep === 1 && g.assets.has('texture', `${l.mat}/color`)) ? 1024 : 512 /* scans have more to show than paint */, u = <T>(value: T) => ({ value })
  const lib = L.map((l) => l?.mat && g.assets.has('texture', `${l.mat}/color`) ? { c: g.assets.texture(`${l.mat}/color`), n: g.assets.has('texture', `${l.mat}/normal`) ? g.assets.texture(`${l.mat}/normal`) : null, o: g.assets.has('texture', `${l.mat}/orm`) ? g.assets.texture(`${l.mat}/orm`) : null } : null)
  const colours = () => bakeArray(g, {
    name: 'ground colours', w: size, layers, repeat: true, mips: !low, aniso: q.anisotropy,
    uniforms: { uKind: u(0), c0: u(new Vector3()), c1: u(new Vector3()), c2: u(new Vector3()), c3: u(new Vector3()), tMap: u(null), tO: u(null), /** Is there a picture from the library, how much of its own colour it keeps, has it heights, does it stay as it is. */ uLib: u(new Vector4()), uToy: u(toy ? 1 : 0) },
    each: (i, u) => { const l = L[i] ?? none, m = lib[i]; u.uKind.value = PAINTS.indexOf(l.paint); u.c0.value.copy(col(l.colors[0])); u.c1.value.copy(col(l.colors[1])); u.c2.value.copy(col(l.colors[2])); u.c3.value.copy(col(l.accent ?? l.colors[2])); u.tMap.value = m?.c ?? null; u.tO.value = m?.o ?? null; u.uLib.value.set(m ? 1 : 0, l.keep ?? 0.35, m?.o ? 1 : 0, l.raw ? 1 : 0) },
    code: painter(L.map((l) => (l ?? none).paint)) + /* wgsl */`
fn ramp(t: f32) -> vec3f { return select(mix(m.c1, m.c2, t * 2.0 - 1.0), mix(m.c0, m.c1, t * 2.0), t < 0.5); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let i = paintGround(i32(m.uKind), uv); var c = mix(ramp(i.t), m.c3 * (0.6 + 0.6 * i.t), clamp(i.k, 0.0, 1.0)); var h = i.h;
  if (m.uLib.x > 0.5) {
    let t = textureSample(tMap, tMapS, uv); let mean = textureSampleLevel(tMap, tMapS, uv, 12.0).rgb; let l = dot(t.rgb, vec3f(0.3, 0.6, 0.1)); let lm = dot(mean, vec3f(0.3, 0.6, 0.1)); c = mix(ramp(clamp(0.5 + (l - lm) / max(lm, 0.05) * 0.55, 0.0, 1.0)), t.rgb / max(mean, vec3f(0.02)) * m.c1, m.uLib.y);
    if (m.uLib.w > 0.5) { c = t.rgb; } h = select(clamp(0.5 + (l - lm) * 1.5, 0.0, 1.0), textureSample(tO, tOS, uv).b, m.uLib.z > 0.5);
  }
  if (m.uToy > 0.5) { c = mix(m.c1, c, 0.12); h = 0.5; }
  return vec4f(sqrt(c), h);
}`,
  })
  // Weak devices draw the ground without its relief, so there light and shade are painted into its colours.
  const plain = colours(), a = !low ? plain : bakeArray(g, {
    name: 'ground colours with relief', w: size, layers, repeat: true, mips: true, aniso: 2, uniforms: { tA: { value: plain as Sheet | null, as: 'layers' }, uSize: u(size), uBump: u(1) },
    each: (i, u) => { if (!i) u.tA.value ??= colours() /* on another graphics card */; u.uBump.value = toy ? 0 : (L[i] ?? none).bump ?? 1 }, done: (u) => { u.tA.value.dispose(); u.tA.value = null },
    code: /* wgsl */`#include maths
fn H(q: vec2f) -> f32 { return textureSampleLevel(tA, tAS, q, i32(m.uLayer), 0).a; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let e = 1.0 / m.uSize; let t = textureSampleLevel(tA, tAS, uv, i32(m.uLayer), 0); let d = vec2f(H(uv + vec2f(e, 0)) - H(uv - vec2f(e, 0)), H(uv + vec2f(0, e)) - H(uv - vec2f(0, e))) * m.uSize * 0.0275 * m.uBump; var wide = 0.0; for (var i = 0; i < 8; i++) { let a = f32(i) * 0.785; wide += H(uv + vec2f(cos(a), sin(a)) * e * 7.0) * 0.125; }
  return vec4f(t.rgb * sqrt(clamp(1.0 - dot(d, vec2f(0.62, 0.5)) * 0.85, 0.45, 1.6) * clamp(1.0 - (wide - t.a) * 1.5 * m.uBump, 0.5, 1.15)), t.a);
}`,
  })
  const b = bakeArray(g, {
    name: 'ground relief', w: low ? 256 : size, layers, repeat: true, mips: true, aniso: q.anisotropy,
    uniforms: { uDry: u(new Vector2()), tA: u(a), tN: u(null), tO: u(null), /** Has the library its slopes, its roughness; how deep the relief is. */ uLib: u(new Vector4()), uSize: u(size), uRough: u(0), uToy: u(toy ? 1 : 0) },
    each: (i, u) => { const l = L[i] ?? none, m = lib[i]; u.uDry.value.set(...(WET[l.paint] ?? [0.9, 0.9])); u.tN.value = m?.n ?? null; u.tO.value = m?.o ?? null; u.uLib.value.set(m?.n ? 1 : 0, m?.o ? 1 : 0, l.bump ?? 1, 0); u.uRough.value = l.rough ?? -1 },
    code: /* wgsl */`
fn H(q: vec2f, lod: f32) -> f32 { return textureSampleLevel(tA, tAS, q, i32(m.uLayer), lod).a; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let e = 1.0 / m.uSize; let h = H(uv, 0.0); var n = -vec2f(H(uv + vec2f(e, 0), 0.0) - H(uv - vec2f(e, 0), 0.0), H(uv + vec2f(0, e), 0.0) - H(uv - vec2f(0, e), 0.0)) * m.uSize * 0.0275 * m.uLib.z; var r = mix(m.uDry.x, m.uDry.y, smoothstep(0.3, 0.42, h)); var ao = clamp(1.0 - (H(uv, 3.5) - h) * 1.6, 0.35, 1.0);
  if (m.uLib.x > 0.5) { n = (textureSample(tN, tNS, uv).xy * 2.0 - 1.0) * m.uLib.z; } if (m.uLib.y > 0.5) { let t = textureSample(tO, tOS, uv).rgb; r = t.g; ao = t.r; }
  if (m.uRough >= 0.0) { r = m.uRough; } if (m.uToy > 0.5) { n = vec2f(0); ao = 1.0; r = 0.9; }
  return vec4f(n / max(1.0, length(n) / 0.92) * 0.5 + 0.5, r, ao);
}`,
  })
  return { a, b }
}

const stones = new WeakMap<Game, { uniforms: Record<string, { value: any }>; loose: true }>()
/** What rocks are made of where there is no landscape. */
export function looseStone(g: Game) {
  let s = stones.get(g); if (!s) { const { a, b } = paintLayers(g, [{ paint: 'rock', colors: ['#57554f', '#858178', '#b4afa1'], accent: '#7b8f4a', surface: 'rock' }]); stones.set(g, s = { uniforms: { tGroundA: { value: a }, tGroundB: { value: b }, tNoise: { value: worldNoise(g) } }, loose: true }) }
  return s
}

export class Ground {
  readonly material: MeshStandardMaterial
  /** What the ground looks like from above, in one picture: grass, rocks and the minimap take their colours from it. */
  readonly tColor: Sheet
  readonly uniforms: Record<string, { value: any }>
  private a: Sheet; private b: Sheet; private fromAbove?: Shader
  readonly layers: (Layer | undefined)[]
  constructor(readonly g: Game, readonly terrain: Terrain | Wide, readonly spec: GroundSpec, level: number, toy = false, leaf: [string, string] = ['#23401c', '#5f8a34']) {
    const L = this.layers = ORDER.map((k) => spec.layers[k]), low = g.render.quality.name === 'low', W = !terrain.wide && terrain.T >= 384 && !low ? 2048 : 1024
    const { a, b } = paintLayers(g, L, toy), tNoise = { value: worldNoise(g) } /* before the picture that is painted from it: after a loss of the card everything comes back in the order in which it was made */; this.a = a; this.b = b
    if (terrain.wide) this.tColor = terrain.sheets.above(); else { this.tColor = g.render.gpu.pictures.sheet('ground from above', W, W, 'rgba8unorm-srgb' /* eight bits, spread as the eye sees them */, { mips: Math.log2(W) + 1, aniso: 4 }); this.tColor.again = () => this.paintMap() }
    const tile = L.map((l) => 1 / (l?.tile ?? 4)), cl = spec.cliff ?? [0.62, 0.95], tints = spec.tints ?? ['#e6f0d8', '#fff4dc'], top = spec.top ?? [1e4, 1], gr = spec.grass ? col(spec.grass) : new Vector3(-1, 0, 0)
    this.uniforms = {
      ...terrain.uniforms, tNoise, tGroundA: { value: a }, tGroundB: { value: b }, tColor: { value: this.tColor },
      uTiles: { value: tile }, /** Roughness of each layer as a whole. */ uDry: { value: L.map((l) => low ? 0.92 : l?.rough ?? (WET[l?.paint ?? 'turf'] ?? [0.9, 0.9]).reduce((p, q) => (p + q) / 2)) }, uGlow: { value: L.map((l) => l?.glow ?? 0) }, uAccent: { value: L.map((l) => col(l?.accent ?? '#000')) }, uHas: { value: L.map((l) => l ? 1 : 0) },
      uCliff: { value: new Vector4(cl[0], cl[1], spec.shore ?? 0.9, 0) }, uTop: { value: new Vector4(top[0], top[1], 0, spec.bands ?? 0) }, uTintA: { value: col(tints[0]) }, uTintB: { value: col(tints[1]) }, uLevel: { value: level },
      uGrassFar: { value: new Vector4(gr.x, gr.y, gr.z, spec.grass ? 1 : 0) }, uFade: { value: new Vector4(26, 80, 0, 0) }, uCaustic: { value: new Vector4(0, 0, 0, 0) }, uSeaTime: { value: 0 }, ...(terrain.wide ? { /** From which level of its pieces on woods are a colour of the ground, between which distances they are painted there tree by tree, and from which level on pieces get that colour now; and their colours in shade and light. */ uWood: { value: new Vector4(99, 0, 1, 99) }, uLeafA: { value: col(leaf[0]) }, uLeafB: { value: col(leaf[1]) } } : {}), /** The height of the sea when the land was made, and now. */ uTide: { value: new Vector2(level, level) },
    }
    this.material = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); this.material.name = 'ground'
    hook(this.material, {
      name: 'ground', uniforms: this.uniforms, corners: 'tHeight', flags: { ...terrain.flags, LINES: terrain.lines, LEAN: low, OWN_SHORE: 1 }, defs: SOIL, ...(terrain.wide ? { attrs: 'iPatch: vec4f, iTile: vec4f', vary: 'ij: vec2f, @flat corner: vec3f, @flat tile: vec4f', vertex: 'v.ij = in.iPatch.xy + in.position.xz * in.iPatch.z; v.corner = in.iPatch.xyw; v.tile = in.iTile; p = wideAt(v.ij, in.iPatch.xy, in.iPatch.z, in.iPatch.w, in.iTile); v.ij = p.xz + m.uRoot.x;' } : { attrs: 'iPatch: vec3f', vary: 'ij: vec2f', vertex: 'v.ij = in.iPatch.xy + in.position.xz * in.iPatch.z; p = terrainAt(v.ij, in.iPatch.z);' }),
      surface: `let soil = soilAt(v.at, ${terrain.wide ? 'lieIn(v.ij, v.corner, v.tile, v.at, dpdx(v.rel), dpdy(v.rel))' : 'lieOn(v.ij)'}, dpdx(v.rel), dpdy(v.rel)); s.albedo = soil.color; s.glow = soil.glow; s.rough = soil.rough; s.ao = soil.ao; s.normal = soil.n; spot.flat = soil.flat;`,
    })
    if (terrain.wide) terrain.sheets.dress((own) => effect('ground from above', FROM_ABOVE, { ...this.uniforms, ...own }, { flags: terrain.flags }))
  }
  /** Paints the picture from above again, after paths or heights changed. */
  paintMap() { if (this.terrain.wide) return /* its pieces get theirs one by one */; const r = this.g.render, x = this.fromAbove ??= effect('ground from above', FROM_ABOVE, this.uniforms, { flags: { LINES: this.terrain.lines } }); r.soon([[x, face(this.tColor)]], () => { if (!this.tColor.card) return; r.pipeline.paint(x, this.tColor); r.gpu.pictures.halve(this.tColor.tex) }) }
  /** Water lies on this ground: wet banks, and light that plays on the bed. waves is how high they run up the shore; own: that water weaves the light on its bed by itself; ebb: how far above it the ground has not dried yet. */
  wet(waves = 0, own = false, ebb = 0) { const high = 0.1 + waves * 0.3; this.uniforms.uCaustic.value.set(1, Math.max(high, ebb), own ? 1 : 0, clamp((ebb - high) * 3)) }
  dispose() { this.a.dispose(); this.b.dispose(); if (!this.terrain.wide) this.tColor.dispose(); this.fromAbove?.dispose(); this.material.dispose() }
}
const FROM_ABOVE = /* wgsl */`#include grid, rules
fn paint(uv: vec2f, px: vec2f) -> vec4f {
#if WIDE
  let P = pieceOf(m.uTile.xy, m.uTile.z, m.uTile.w); let q = clamp(P.corner + (uv * ${DOTS}.0 - ${RIM}.0) / ${DOTS - 2 * RIM}.0 * P.side, P.corner, P.corner + P.side); let at = q - m.uRoot.x; let p = vec3f(at.x, pieceY(q, P), at.y); let lie = textureSampleLevel(tNormal, tNormalS, pieceUv(q, P), P.layer, 0); let n = facing(lie.xy); var mask = textureSampleLevel(tMask, tMaskS, pieceUv(q, P), P.layer, 0); mask.g = wornAt(mask.g, P.side / 64.0, P.side / 128.0);
#else
  let q = uv * m.uGrid.w - 0.5; var p = vec3f(gridX(q.x), 0, gridX(q.y)); p.y = groundY(p.xz); let lie = textureSampleLevel(tNormal, tNormalS, uv, 0); let n = facing(lie.xy); var mask = textureSampleLevel(tMask, tMaskS, uv, 0, 0);
#if LINES
  mask.g = wornAt(mask.g, m.uGrow.x, m.uGrow.x * 0.5);
#endif
#endif
  let slope = sqrt(1.0 - n.y * n.y) / max(n.y, 0.05);
#if WIDE
  let s = roundWalls(p, slope);
#else
  let s = lookAround(p.xz);
#endif
  let w = layerWeights(p, slope, mask, s);
  var c = vec3f(0); for (var i = 0; i < 6; i++) { var a = textureSampleLevel(tGroundA, tGroundAS, vec2f(0.5), i, 12.0).rgb; a *= a; if (i == 2) { a *= rockBands(p.y, s); } c += a * w[i]; }
  let grass = mask.a * (1.0 - w[2]) * (1.0 - w[3]) * m.uGrassFar.w; c = mix(c, m.uGrassFar.rgb * (0.8 + 0.2 * dot(c, vec3f(0.3, 0.6, 0.1)) / max(0.02, dot(m.uGrassFar.rgb, vec3f(0.3, 0.6, 0.1)))), smoothstep(0.1, 0.75, grass) * 0.8);
#if WIDE
  if (m.uTile.z >= m.uWood.w - 0.5) { // so far off woods are a colour, made of two sheets of noise that lie askew: one alone would be a wallpaper to a pilot
    let one = textureSample(tNoise, tNoiseS, p.xz * 0.031 + p.y * 0.02); let two = textureSample(tNoise, tNoiseS, mat2x2f(0.0133, 0.0092, -0.0092, 0.0133) * p.xz + 0.3); let leaf = 0.5 + (one - 0.5) * 0.75 + (two - 0.5) * 0.75; let wood = smoothstep(0.12, 0.62, mask.r + (leaf.r - 0.5) * 0.4); return vec4f(mix(c * bigTint(s, 0.0), mix(m.uLeafA, m.uLeafB, smoothstep(0.2, 0.85, leaf.b * 0.6 + leaf.g * 0.5) * 0.8), wood), mask.r); }
#endif
  return vec4f(c * bigTint(s, lie.z), grass);
}`

const SOIL = /* wgsl */`
#include terrain, rules, season
#if WIDE
#include tiles
#endif
const CRAG = 0.6;
#if GLEAM
#include shine
#endif
struct Soil { color: vec3f, n: vec3f, flat: vec3f, glow: vec3f, rough: f32, ao: f32 }
/// What one layer is like at a place: colour (as a root) with height, roughness and shade, and its dents.
struct Sod { a: vec4f, b: vec2f, n: vec3f }
/// One wall of a cliff, painted from the side.
fn wall(was: Sod, much: f32, q: vec2f, dx: vec2f, dy: vec2f, right: vec3f, up: vec3f) -> Sod {
  if (much < 0.05) { return was; } var o = was; o.a += textureSampleGrad(tGroundA, tGroundAS, q, 2, dx, dy) * much;
#if !LEAN
  let k = textureSampleGrad(tGroundB, tGroundBS, q, 2, dx, dy); o.b += k.zw * much; o.n += (right * (k.x * 2.0 - 1.0) + up * (k.y * 2.0 - 1.0)) * much;
#endif
  return o;
}
fn sodAt(i: i32, at: vec3f, dx: vec3f, dy: vec3f, N: vec3f, s: Around) -> Sod {
  let t = m.uTiles[i].x; var o = Sod(vec4f(0), vec2f(0), vec3f(0));
  if (i == 2) { // a cliff is painted on two walls and a floor
    var k = pow(abs(N), vec3f(5)); k /= k.x + k.y + k.z; o = wall(o, k.x, at.zy * t, dx.zy * t, dy.zy * t, vec3f(0, 0, 1), vec3f(0, 1, 0)); o = wall(o, k.z, at.xy * t + 0.37, dx.xy * t, dy.xy * t, vec3f(1, 0, 0), vec3f(0, 1, 0)); o = wall(o, k.y, at.xz * t + 0.71, dx.xz * t, dy.xz * t, vec3f(1, 0, 0), vec3f(0, 0, 1));
    let z = dot(k, step(vec3f(0.05), k)); o = Sod(vec4f(o.a.rgb * sqrt(rockBands(at.y, s)), o.a.a) / z, o.b / z, o.n / z);
  } else {
    let q = at.xz * t; let qx = dx.xz * t; let qy = dy.xz * t; let big = mat2x2f(0.31, -0.21, 0.21, 0.31); // a second, larger and turned copy breaks up the repeats
    o.a = mix(textureSampleGrad(tGroundA, tGroundAS, q, i, qx, qy), textureSampleGrad(tGroundA, tGroundAS, big * q + 0.5, i, big * qx, big * qy), smoothstep(0.35, 0.65, s.b.r) * 0.55);
#if !LEAN
    let k = textureSampleGrad(tGroundB, tGroundBS, q, i, qx, qy); o.b = k.zw; o.n = vec3f(k.x * 2.0 - 1.0, 0, k.y * 2.0 - 1.0);
#endif
  }
#if LEAN
  o.b = vec2f(0.92, 1);
#endif
  return o;
}
#if WIDE
/// The grain of a layer alone, for places far off: its dents, and how much lighter or darker than the whole layer it is there.
fn grainAt(i: i32, at: vec3f, dx: vec3f, dy: vec3f, N: vec3f) -> vec4f {
  let t = m.uTiles[i].x; var o = Sod(vec4f(0), vec2f(0), vec3f(0)); let whole = lum(textureSampleLevel(tGroundA, tGroundAS, vec2f(0.5), i, 12.0).rgb);
  if (i == 2) { var k = pow(abs(N), vec3f(5)); k /= k.x + k.y + k.z; o = wall(o, k.x, at.zy * t, dx.zy * t, dy.zy * t, vec3f(0, 0, 1), vec3f(0, 1, 0)); o = wall(o, k.z, at.xy * t + 0.37, dx.xy * t, dy.xy * t, vec3f(1, 0, 0), vec3f(0, 1, 0)); o = wall(o, k.y, at.xz * t + 0.71, dx.xz * t, dy.xz * t, vec3f(1, 0, 0), vec3f(0, 0, 1)); let z = dot(k, step(vec3f(0.05), k)); o.a /= z; o.n /= z; }
  else { o.a = textureSampleGrad(tGroundA, tGroundAS, at.xz * t, i, dx.xz * t, dy.xz * t); 
#if !LEAN
    let k = textureSampleGrad(tGroundB, tGroundBS, at.xz * t, i, dx.xz * t, dy.xz * t); o.n = vec3f(k.x * 2.0 - 1.0, 0, k.y * 2.0 - 1.0);
#endif
  }
  return vec4f(o.n, clamp(pow2(lum(o.a.rgb) / max(whole, 0.05)), 0.3, 2.2));
}
#endif
#if WIDE
/// Woods from kilometres away: is a place under a crown, how light is that there, and does it lie in the shade of one? cover: the share of the ground that trunks and twigs hide.
fn crownsAt(p: vec2f, cover: f32) -> vec3f {
  let q = p / ${CROWN}.0; let i = floor(q); var o = vec2f(9); var id = vec2f(0); for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) { let c = i + vec2f(f32(k), f32(y)); let to = c + 0.5 + (h2(c) - 0.5) * 0.9 - q; if (dot(to, to) < dot(o, o)) { o = to; id = c; } } }
  if (h1(id + 7.0) > 1.0 - pow(max(1.0 - cover, 0.0), 9.0)) { return vec3f(0); } let r = 0.28 + 0.16 * h1(id + 3.0); let sun = g.sunDir.xz / max(g.sunDir.y, 0.3); let on = smoothstep(r, r * 0.8, length(o)); return vec3f(on, 0.75 - 0.55 * dot(o, normalize(sun + 1e-4)) / r, smoothstep(r, r * 0.7, length(sun * 0.42 - o)) * (1.0 - on));
}
#endif
/// Light of its own: the accent of a layer, where its colour comes near to it.
fn emberOf(i: i32, color: vec3f, s: Around) -> vec3f { let p = m.uGlow[i].x; if (p <= 0.0) { return vec3f(0); } let c = m.uAccent[i].xyz; return c * (p * smoothstep(0.55, 0.9, dot(color, c) / max(0.01, dot(c, c))) * (0.7 + 0.3 * sin(g.time * 1.3 + s.b.r * 20.0))); }
/// What the pictures of the ground say of a pixel: slopes, masks, its colour from afar.
struct Lie { uv: vec2f, slope: vec4f, mask: vec4f, far: vec4f, level: f32, /** How much of it woods cover, and is it drawn as such. */ cover: f32, woods: f32 }
#if WIDE
fn lieOf(p: vec2f, P: Piece, dx: vec3f, dy: vec3f) -> Lie { let uv = pieceUv(p, P); let k = ${DOTS - 2 * RIM}.0 / ${DOTS}.0 / P.side; let far = textureSampleGrad(tColor, tColorS, dyeUv(p, P), P.layer, dx.xz * k, dy.xz * k); let level = log2(P.side / 64.0); let woods = step(m.uWood.x - 0.5, level); var mask = textureSampleLevel(tMask, tMaskS, uv, P.layer, 0); mask.g = wornAt(mask.g, P.side / 64.0, max(length(dx.xz), length(dy.xz))); return Lie(uv, textureSampleLevel(tNormal, tNormalS, uv, P.layer, 0), mask, far, level, far.a * woods * (1.0 - smoothstep(0.1, 0.6, mask.g)) /* no tree stands on a way */, woods); }
/// Of the piece it is drawn from, and of the coarser one that takes over far off.
fn lieIn(p: vec2f, corner: vec3f, tile: vec4f, at: vec3f, dx: vec3f, dy: vec3f) -> Lie {
  let P = pieceOf(corner.xy, corner.z, tile.x); let gone = select(pieceGone(distance(at, g.eye) * 1.7320508 / g.proj[1][1], P.side, tile.z), 0.0, tile.y < 0.0); if (gone <= 0.0) { return lieOf(p, P, dx, dy); } let b = lieOf(p, pieceOf(corner.xy, corner.z + 1.0, tile.y), dx, dy); if (gone >= 1.0) { return b; }
  let a = lieOf(p, P, dx, dy); return Lie(a.uv, vec4f(mix(a.slope.xyz, b.slope.xyz, gone), select(a.slope.w, b.slope.w, gone > 0.5)), mix(a.mask, b.mask, gone), mix(a.far, b.far, gone), a.level + gone, max(a.cover, b.cover), mix(a.woods, b.woods, gone));
}
#else
fn lieOn(ij: vec2f) -> Lie {
  let uv = (ij + 0.5) / m.uGrid.w; var mask = textureSample(tMask, tMaskS, uv, 0);
#if LINES
  let wide = fwidth(ij) * m.uGrow.x; mask.g = wornAt(mask.g, m.uGrow.x, max(wide.x, wide.y));
#endif
  return Lie(uv, textureSample(tNormal, tNormalS, uv), mask, textureSample(tColor, tColorS, uv), 0.0, 0.0, 0.0);
}
#endif
fn soilAt(at: vec3f, lie: Lie, dx: vec3f, dy: vec3f) -> Soil {
  let nm = lie.slope; let N = vec3f(nm.x, sqrt(max(0.02, 1.0 - dot(nm.xy, nm.xy))), nm.y); let mask = lie.mask; let far = lie.far;
  let steepness = sqrt(1.0 - N.y * N.y) / max(N.y, 0.05);
#if WIDE
  let s = roundWalls(at, steepness);
#else
  let s = lookAround(at.xz);
#endif
  let all6 = layerWeights(at, steepness, mask, s); let dist = distance(at, g.eye) * 1.7320508 / g.proj[1][1]; let fade = smoothstep(m.uFade.x, m.uFade.y, dist);
  // The three layers that count most. Where a fourth is as strong as the third neither shows, so there is no line where they change places.
  var i = vec3i(0); var w = vec4f(-1); for (var k = 0; k < 6; k++) { let x = all6[k]; if (x > w.x) { w = vec4f(x, w.xyz); i = vec3i(k, i.xy); } else if (x > w.y) { w = vec4f(w.x, x, w.yz); i = vec3i(i.x, k, i.y); } else if (x > w.z) { w = vec4f(w.xy, x, w.z); i.z = k; } else if (x > w.w) { w.w = x; } }
  var r = Soil(far.rgb, N, N, vec3f(0), dot(max(w.xyz, vec3f(0)), vec3f(m.uDry[i.x].x, m.uDry[i.y].x, m.uDry[i.z].x)), 1.0);
  if (fade < 1.0) { // far off there is nothing but the picture from above
    let A = sodAt(i.x, at, dx, dy, N, s); var B = A; var C = A; if (w.y > 0.004) { B = sodAt(i.y, at, dx, dy, N, s); } if (w.z > 0.004) { C = sodAt(i.z, at, dx, dy, N, s); }
    // what stands higher shows first where two layers meet
    let high = w + vec4f(A.a.a, B.a.a, C.a.a, 0.5) * 0.55 * smoothstep(vec4f(0), vec4f(0.25), w); var k = max(vec3f(0), high.xyz - max(max3(high.xyz) - 0.22, high.w)) * step(vec3f(0.004), w.xyz); k /= max(k.x + k.y + k.z, 1e-4);
    let a = A.a.rgb * A.a.rgb; let b = B.a.rgb * B.a.rgb; let c = C.a.rgb * C.a.rgb; let look = A.b * k.x + B.b * k.y + C.b * k.z; let near = saturate((1.0 - fade) * 4.0); r.glow = (emberOf(i.x, a, s) * k.x + emberOf(i.y, b, s) * k.y + emberOf(i.z, c, s) * k.z) * near;
    // Under grass the ground is dark, and further off it takes the colour of the grass itself.
    r.color = mix((a * k.x + b * k.y + c * k.z) * bigTint(s, nm.z) * (1.0 - 0.45 * far.a * (1.0 - smoothstep(m.uFade.z, m.uFade.w, dist))), far.rgb, fade); r.rough = mix(look.x, r.rough, fade); r.ao = mix(look.y, 1.0, fade); r.n = normalize(N + (A.n * k.x + B.n * k.y + C.n * k.z) * (min(1.0 - fade * 0.8, near) * 1.1));
  }
#if WIDE
  // What one step of the land is too coarse to show from afar. Close by that is the grain of its layers; farther off the same grain comes again, larger and larger, for a cliff has ledges as a stone has cracks, and a lawn has tussocks.
  let much = smoothstep(26.0, 90.0, dist); let rock = all6[2] * much; let wood = smoothstep(0.1, 0.6, lie.cover) * lie.woods; if (much > 0.0) {
    if (rock > 0.01) { let bare = textureSampleLevel(tGroundA, tGroundAS, vec2f(0.5), 2, 12.0).rgb; r.color = mix(r.color, bare * bare * rockBands(at.y, s) * bigTint(s, nm.z), all6[2] * fade); } // a picture from above has hardly a point on a wall
    let n = log2(max(dist, 26.0) / 26.0); let k = floor(n); let f = smoothstep(0.2, 0.9, n - k); let z = exp2(k); let soft = much * (1.0 - wood);
    if (rock > 0.05) { let a = grainAt(2, at / (z * 4.0) + k * 0.37, dx / (z * 4.0), dy / (z * 4.0), N); let b = grainAt(2, at / (z * 8.0) + k * 0.37 + 0.37, dx / (z * 8.0), dy / (z * 8.0), N); let g1 = mix(a, b, f); r.color *= mix(1.0, g1.w, rock); r.n = normalize(r.n + g1.xyz * (1.5 * rock)); }
#if !LEAN
    let q = select(i.x, i.y, i.x == 2); let lawn = saturate(1.0 - all6[2] * 1.5) * soft; if (lawn > 0.05) { let a = grainAt(q, at / (z * 3.0) + k * 0.37, dx / (z * 3.0), dy / (z * 3.0), N); let b = grainAt(q, at / (z * 6.0) + k * 0.37 + 0.37, dx / (z * 6.0), dy / (z * 6.0), N); let g1 = mix(a, b, f); r.color *= mix(1.0, g1.w, lawn * 0.8); r.n = normalize(r.n + g1.xyz * (0.5 * lawn)); }
#endif
    if (rock + wood > 0.01) { // ribs down steep rock, ledges across it, the crowns of woods: laid on from two fixed sides, for coordinates that follow the slope would swirl like wood
      let side = smoothstep(0.35, 0.65, abs(N.x) / max(1e-3, abs(N.x) + abs(N.z))); let k1 = mix(textureSample(tNoise, tNoiseS, vec2f(at.x * 0.0085, at.y * 0.0022)), textureSample(tNoise, tNoiseS, vec2f(at.z * 0.0085 + 0.37, at.y * 0.0022)), side); let k2 = mix(textureSample(tNoise, tNoiseS, vec2f(at.x * 0.0031, at.y * 0.016) + 0.4), textureSample(tNoise, tNoiseS, vec2f(at.z * 0.0031, at.y * 0.016) + 0.7), side);
      let crag = (k1.r - 0.5) * 0.85 + (k2.g - 0.5) * 0.6 + (k1.b - 0.35) * 0.25; r.color *= mix(1.0, clamp(0.97 + crag * CRAG, 0.55, 1.4), rock); let e = textureSample(tNoise, tNoiseS, at.xz * 0.021 + at.y * 0.011).rg - 0.5; let e2 = textureSample(tNoise, tNoiseS, at.xz * 0.0055 + at.y * vec2f(0.004, 0.009)).rg - 0.5; let e3 = (textureSample(tNoise, tNoiseS, at.xz * 0.062).rg + textureSample(tNoise, tNoiseS, mat2x2f(0.031, 0.022, -0.022, 0.031) * at.xz).rg - 1.0) * 0.8;
      r.n = normalize(r.n + vec3f(e.x, 0, e.y) * (0.75 * rock + 0.5 * wood) + vec3f(e2.x, 0.3 * e2.x, e2.y) * (1.1 * rock) + vec3f(e3.x, 0, e3.y) * wood); r.color *= 1.0 - wood * 0.35 * saturate(0.5 - e3.x - e.y);
    }
    let fine = smoothstep(${CROWN * 0.5}, ${CROWN * 0.16}, max(length(dx.xz), length(dy.xz))) * lie.woods * smoothstep(m.uWood.y, m.uWood.z, dist) * (1.0 - all6[2]); if (fine > 0.01 && lie.cover > 0.004) { // each tree for itself, as long as it is larger than a few pixels
      let c = crownsAt(at.xz, lie.cover); let leaf = mix(m.uLeafA, m.uLeafB, c.y); r.color = mix(r.color * (1.0 - 0.55 * c.z * fine), max(mix(vec3f(lum(leaf)), leaf, 1.25), vec3f(0)) * (0.55 + 0.75 * c.y), c.x * fine);
    }
  }
#endif
#if SEASON
  r.color = seasonedLow(r.color);
#endif
  let deep = select(nm.w, m.uTide.y, abs(nm.w - m.uTide.x) < 0.02 + abs(m.uTide.x) * 0.002) - at.y; // the water beside this place, as high as it stands now
  if (m.uCaustic.x > 0.0 && deep > -m.uCaustic.y - 0.4 && nm.w > -900.0) {
    let damp = deep + (s.b.r - 0.5) * 0.22; let soaked = smoothstep(-m.uCaustic.y - 0.03, 0.02 - m.uCaustic.y * 0.6, damp); r.color *= mix(1.0, 0.78, smoothstep(-m.uCaustic.y - 0.34, -m.uCaustic.y - 0.06, damp)) * mix(1.0, 0.6, soaked); r.rough = mix(r.rough, 0.3, soaked * (1.0 - 0.5 * fade) * smoothstep(0.3, 0.0, deep)); // under water nothing has a film that shines
    if (m.uCaustic.w > 0.0) { // where the water has just gone a film of it stands on the flat places, and mirrors the sky
      let film = m.uCaustic.w * smoothstep(-m.uCaustic.y * 0.75, -m.uCaustic.y * 0.1, damp + (s.b.g - 0.5) * 0.5) * smoothstep(0.93, 0.995, N.y); r.rough = mix(r.rough, 0.07, film); r.n = normalize(mix(r.n, N, film * 0.92)); r.color *= 1.0 - 0.25 * film;
    }
    if (deep > 0.0 && m.uCaustic.z < 0.5) { let q = at.xz * 0.11; let k = textureSample(tNoise, tNoiseS, q + m.uSeaTime * vec2f(0.013, 0.009)).b + textureSample(tNoise, tNoiseS, q * 1.37 - m.uSeaTime * vec2f(0.011, -0.012) + 0.31).b; r.color *= 1.0 + pow(clamp(1.0 - k * 0.9, 0.0, 1.0), 3.0) * 2.0 * smoothstep(0.1, 0.9, deep) * exp(-deep * 0.3); }
  }
#if GLEAM
  r.glow += (r.color + 0.016) * shineAt(lie.uv) * (0.93 + 0.07 * sin(g.time * 1.7 + at.x * 0.21 + at.z * 0.17));
#endif
  return r;
}
`
