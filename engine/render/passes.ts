// The shaders between the scene and the picture, in WGSL. Each is one function: fn paint(uv, px) -> vec4f, with uv 0..1 from the top left and px the middle of the pixel.
import { Matrix4, Vector2, Vector3, Vector4 } from 'three'
import { part, type Flags, type Uniforms } from '../gpu/wgsl'
import { Shader, type ShaderOptions } from '../gpu/shader'

part('screen', /* wgsl */`
#include globals, maths, behind
struct Vary { uv: vec2f }
@vertex fn corner(@builtin(vertex_index) i: u32) -> Vary { let p = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1)); return Vary(vec4f(p, 0, 1), vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5)); }
`)
/** A shader for the whole picture. Its code is a function: fn paint(uv: vec2f, px: vec2f) -> vec4f { … }. */
export function effect(name: string, code: string, uniforms: Uniforms = {}, o: Partial<ShaderOptions> & { flags?: Flags } = {}) {
  return new Shader({ blending: 0, depthTest: false, depthWrite: false, ...o, name, uniforms, code: `#include screen\n//!material\n${code}\n@fragment fn pixel(v: Vary) -> @location(0) vec4f { return paint(v.uv, v.clip.xy); }` })
}
const u = <T>(value: T) => ({ value }), pic = () => u<any>(null), v2 = () => u(new Vector2()), v3 = () => u(new Vector3()), v4 = () => u(new Vector4())

part('eyespace', /* wgsl */`
#include screen
/// A place on the screen that lies z metres ahead, as the eye sees it: x right, y up, looking along -z.
fn eyeAt(uv: vec2f, z: f32) -> vec3f { return vec3f(vec2f(uv.x * 2.0 - 1.0 + g.proj[2][0], 1.0 - uv.y * 2.0 + g.proj[2][1]) / vec2f(g.proj[0][0], g.proj[1][1]) * z, -z); }
fn isSky(z: f32) -> bool { return z > g.nearFar.y * 0.98; }
/// How sharply the depth bends at a place, as a share of its distance: 0 on flat ground, large at the rim of a thing.
fn bendAt(q: vec2f, t: vec2f) -> f32 {
  let z = behindDepth(q); let d = vec4f(behindDepth(q + vec2f(t.x, 0)), behindDepth(q - vec2f(t.x, 0)), behindDepth(q + vec2f(0, t.y)), behindDepth(q - vec2f(0, t.y)));
  return select(0.0, (abs(d.x + d.y - 2.0 * z) + abs(d.z + d.w - 2.0 * z)) / z, !isSky(min(z, min(min(d.x, d.y), min(d.z, d.w)))));
}
`)
part('grain', /* wgsl */`
/// Film grain: whole numbers, so that it stays noise however long a game runs. A little of the neighbours in every grain makes it 1.3 pixels wide; 24 new pictures a second.
fn grainAt(at: vec2u, f: u32) -> f32 { var v = (at + f * vec2u(2447u, 7919u)) * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); return (f32(v.x & 65535u) + f32(v.y & 65535u)) / 65535.0 - 1.0; }
fn grain(at: vec2f, high: f32, time: f32) -> f32 { let p = vec2u(at / max(1.0, floor(high / 1080.0 + 0.4))); let f = u32(time * 24.0); return 0.62 * grainAt(p, f) + 0.22 * (grainAt(p + vec2u(1u, 0u), f) + grainAt(p + vec2u(0u, 1u), f)) + 0.12 * grainAt(p + 1u, f); }
`)

export const PASSES = {
  /** The depth of one sample of every pixel, for everything that comes after the solid scene. */
  depth: () => new Shader({ name: 'depth', blending: 0, depthFunc: 1, uniforms: { fine: pic() }, code: /* wgsl */`#include screen
//!material
@fragment fn pixel(v: Vary) -> @builtin(frag_depth) f32 { return textureLoad(fine, vec2i(v.clip.xy), 0); }` }),
  /** Four samples of every pixel become one, bright ones counting less, so that the rim of a dark thing before the sky stays smooth; and corners get darker. */
  compose: () => effect('compose', /* wgsl */`#include eyespace, air
fn taken(p: vec2i) -> vec4f {
#if MANY
  var s = vec4f(0); var w = 0.0; for (var i = 0; i < 4; i++) { let c = min(sound(textureLoad(tScene, p, i)), vec4f(500)); let k = 1.0 / (1.0 + max3(c.rgb)); s += vec4f(c.rgb * k, c.a * k); w += k; } return s / w;
#else
  return sound(textureLoad(tScene, p, 0));
#endif
}
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let c = taken(vec2i(px)); let keep = select(c.a, 1.0, m.blank > 0.5); let z = behindDepth(uv); if (m.amount <= 0.0 || isSky(z)) { return vec4f(c.rgb, keep); }
  var s = 0.0; var w = 0.0; for (var i = 0; i < 4; i++) { let t = textureSampleLevel(tAo, tAoS, uv + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * m.step, 0); let k = 1e-3 + exp(-abs(t.g - z) / (0.03 * z + 0.02)); s += t.r * k; w += k; }
  let at = (g.toWorld * vec4f(eyeAt(uv, z), 1)).xyz; let a = mix(1.0, pow(s / w, m.amount), (1.0 - airAmount(at, g.eye)) * saturate(c.a)); return vec4f(c.rgb * mix(vec3f(a), pow(vec3f(a), vec3f(0.86, 0.96, 0.92)), 0.7), keep);
}`, { tScene: pic(), tAo: pic(), step: v2(), amount: u(1), blank: u(0) }),
  ao: () => effect('contact shadows', /* wgsl */`#include eyespace
/// The place that a pixel shows: its depth belongs to its middle, and read as if it lay beside it flat ground would become steps that darken each other.
fn placeAt(q: vec2f) -> vec3f { let t = (floor(q * g.size) + 0.5) * g.texel; return eyeAt(t, behindDepth(t)); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let p = placeAt(uv); let z = -p.z; if (isSky(z)) { return vec4f(1, 0, 0, 1); }
  let e = m.step; let l = placeAt(uv - vec2f(e.x, 0)); let r = placeAt(uv + vec2f(e.x, 0)); let b = placeAt(uv + vec2f(0, e.y)); let t = placeAt(uv - vec2f(0, e.y));
  let n = normalize(cross(select(r - p, p - l, abs(l.z - p.z) < abs(r.z - p.z)), select(t - p, p - b, abs(b.z - p.z) < abs(t.z - p.z)))); let v = normalize(-p);
  let q4 = vec2i(px) & vec2i(3); let noise = f32(((q4.x + q4.y) & 3) * 4 + q4.x) / 16.0 + 0.03; let noise2 = f32((q4.y - q4.x) & 3) * 0.25 + 0.125;
  let rad = m.radius * (1.0 + min(2.0, z * 0.02)); var sr = 0.5 * rad * vec2f(g.proj[0][0], g.proj[1][1]) / z; let wide = sr.y / e.y; if (wide < 1.5) { return vec4f(1, z, 0, 1); } sr *= min(1.0, 90.0 / wide); let least = 1.3 / min(wide, 90.0); var vis = 0.0; // the nearest look goes to another pixel than this one, which says nothing about its surroundings
  for (var s = 0; s < 3; s++) {
    let phi = (f32(s) + noise) * PI / 3.0; let dir = vec2f(cos(phi), sin(phi)); let dv = vec3f(dir, 0); let ortho = dv - dot(dv, v) * v; let axis = normalize(cross(dv, v)); let pn = n - axis * dot(n, axis); let pl = length(pn); let cn = clamp(dot(pn, v) / max(pl, 1e-4), -1.0, 1.0); let na = sign(dot(ortho, pn)) * acos(cn);
    var hc = vec2f(-1); for (var side = 0; side < 2; side++) { for (var i = 0; i < 5; i++) {
      var k = (f32(i) + noise2) / 5.0; k = mix(least, 1.0, k * k); let q = uv + select(-1.0, 1.0, side == 0) * vec2f(dir.x, -dir.y) * sr * k; if (any(q < vec2f(0)) || any(q > vec2f(1))) { continue; }
      let sp = placeAt(q) - p; let len = length(sp); if (len < 1e-5) { continue; } let fade = clamp(1.0 - (len - rad * 0.4) / (rad * 0.6), 0.0, 1.0); let c = mix(-1.0, dot(sp, v) / max(len, 1e-4), fade); hc[side] = max(hc[side], c);
    } }
    let h1 = na + clamp(acos(clamp(hc.x, -1.0, 1.0)) - na, -PI / 2.0, PI / 2.0); let h2 = na + clamp(-acos(clamp(hc.y, -1.0, 1.0)) - na, -PI / 2.0, PI / 2.0); let sn = sin(na); vis += pl * 0.25 * ((cn + 2.0 * h1 * sn - cos(2.0 * h1 - na)) + (cn + 2.0 * h2 * sn - cos(2.0 * h2 - na)));
  }
  return vec4f(clamp(vis / 3.0, 0.0, 1.0), z, 0, 1);
}`, { step: v2(), radius: u(1) }),
  /** Blurs along one direction without crossing the rim of things. */
  soften: () => effect('soften', /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let c = textureSampleLevel(tMap, tMapS, uv, 0); var s = c.r; var w = 1.0; let l = textureSampleLevel(tMap, tMapS, uv - m.dir, 0).rg; let r = textureSampleLevel(tMap, tMapS, uv + m.dir, 0).rg; let slope = select(r.g - c.g, c.g - l.g, abs(l.g - c.g) < abs(r.g - c.g)); // follow the slope of the surface
  for (var i = -2; i <= 2; i++) { if (i == 0) { continue; } let t = textureSampleLevel(tMap, tMapS, uv + m.dir * f32(i), 0); let k = exp(-abs(t.g - c.g - slope * f32(i)) / (0.012 * c.g + 0.01)) * select(1.0, 0.5, abs(i) == 2); s += t.r * k; w += k; } return vec4f(s / w, c.g, 0, 1);
}`, { tMap: pic(), dir: v2() }),
  copy: () => effect('copy', /* wgsl */`fn paint(uv: vec2f, px: vec2f) -> vec4f { return textureSampleLevel(tMap, tMapS, uv, 0); }`, { tMap: pic() }),
  /** Alpha becomes 1: from here on it says how much of the solid scene still shows. */
  blank: () => effect('blank', /* wgsl */`fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(0, 0, 0, 1); }`, {}, { blending: 5, blendSrc: 200, blendDst: 201, blendSrcAlpha: 201, blendDstAlpha: 200 }),
  down: () => effect('half', /* wgsl */`
fn s(uv: vec2f, x: f32, y: f32) -> vec3f { return min(sound(textureSampleLevel(tMap, tMapS, uv + vec2f(x, y) * m.step, 0)).rgb, vec3f(60)); }
fn k(c: vec3f) -> f32 { return 1.0 / (1.0 + max3(c)); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let a = s(uv, -2, 2); let b = s(uv, 0, 2); let c = s(uv, 2, 2); let d = s(uv, -2, 0); let e = s(uv, 0, 0); let f = s(uv, 2, 0); let g1 = s(uv, -2, -2); let h = s(uv, 0, -2); let i = s(uv, 2, -2); let j = s(uv, -1, 1); let l = s(uv, 1, 1); let m1 = s(uv, -1, -1); let n = s(uv, 1, -1); var r: vec3f; var mean: f32; // alpha carries the logarithm of the brightness down to the light meter
#if FIRST
  let q0 = (j + l + m1 + n) * 0.25; let q1 = (a + b + d + e) * 0.25; let q2 = (b + c + e + f) * 0.25; let q3 = (d + e + g1 + h) * 0.25; let q4 = (e + f + h + i) * 0.25; let w = vec4f(k(q1), k(q2), k(q3), k(q4)) * 0.125; let w0 = k(q0) * 0.5; r = (q0 * w0 + q1 * w.x + q2 * w.y + q3 * w.z + q4 * w.w) / (w0 + dot(w, vec4f(1)));
  let y = lum(q0); mean = log(select(0.0, y, y > 0.0 && y < 1e4) + 0.002); r *= smoothstep(m.from0 * 0.6, m.from0 * 1.6, max3(r)) * 0.92 + 0.08; // one pixel that is no number must not spoil the measure
#else
  r = e * 0.125 + (a + c + g1 + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + l + m1 + n) * 0.125; let t = m.step; mean = 0.25 * (textureSampleLevel(tMap, tMapS, uv + t, 0).a + textureSampleLevel(tMap, tMapS, uv - t, 0).a + textureSampleLevel(tMap, tMapS, uv + vec2f(t.x, -t.y), 0).a + textureSampleLevel(tMap, tMapS, uv + vec2f(-t.x, t.y), 0).a);
#endif
  return vec4f(max(r, vec3f(0)), mean);
}`, { tMap: pic(), step: v2(), from0: u(1) }),
  up: () => effect('glow', /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f { var r = vec3f(0); for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { r += textureSampleLevel(tMap, tMapS, uv + vec2f(f32(x), f32(y)) * m.step, 0).rgb * f32((2 - abs(x)) * (2 - abs(y))) / 16.0; } } return vec4f(textureSampleLevel(tBase, tBaseS, uv, 0).rgb + r * m.share, 1); }`, { tMap: pic(), tBase: pic(), step: v2(), share: u(0.85) }),
  /** The light meter: how bright the picture is, and its bright parts. It follows as an eye does. */
  meter: () => effect('light meter', /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  var s = 0.0; var w = 0.0; for (var x = 0; x < 5; x++) { for (var y = 0; y < 5; y++) { let q = (vec2f(f32(x), f32(y)) + 0.5) / 5.0; let k = 1.2 - length(q - vec2f(0.5, 0.58)); s += textureSampleLevel(tMap, tMapS, q, 0).a * k; w += k; } } let l = clamp(exp(s / w), 0.004, 20.0);
  var p = 0.0; var v = 0.0; for (var x = 0; x < 9; x++) { for (var y = 0; y < 9; y++) { let q = (vec2f(f32(x), f32(y)) + 0.5) / 9.0; let k = 1.0 - length((q - 0.5) * vec2f(1.3, 1)); let e = min(exp(textureSampleLevel(tMap, tMapS, q, 0).a), 0.8); p += e * e * e * e * k; v += k; } } p = pow(p / v, 0.25);
  let was = max(textureLoad(tPrev, vec2i(0), 0).rg, vec2f(1e-4)); return vec4f(exp(mix(log(was), log(max(vec2f(l, p), vec2f(1e-4))), m.speed)), 0, 1);
}`, { tMap: pic(), tPrev: pic(), speed: u(1) }),
  rayMask: () => effect('sun mask', /* wgsl */`#include eyespace
fn paint(uv: vec2f, px: vec2f) -> vec4f { let q = (uv - m.sunAt) * vec2f(m.aspect, 1); return vec4f(select(vec3f(0), min(sound(textureSampleLevel(tMap, tMapS, uv, 0)).rgb, vec3f(6)) * exp(-dot(q, q) * 5.0), isSky(behindDepth(uv))), 1); }`, { tMap: pic(), sunAt: v2(), aspect: u(1) }),
  rayBlur: () => effect('sun rays', /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f { let dir = (m.sunAt - uv) * m.stride; let n = dots(floor(px)); var r = vec3f(0); var w = 0.0; for (var i = 0; i < 12; i++) { let k = 1.0 - f32(i) / 14.0; r += textureSampleLevel(tMap, tMapS, uv + dir * (f32(i) + n), 0).rgb * k; w += k; } return vec4f(r / w, 1); }`, { tMap: pic(), sunAt: v2(), stride: u(0.02) }),
  /** Beams of sunlight: walks from the eye into the picture and asks the shadow map, step by step, whether the air there is lit. */
  beams: () => effect('beams', /* wgsl */`#include eyespace, sun
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let z = behindDepth(uv); let p = eyeAt(uv, z); let len = length(p); let far = min(len, min(g.sunParts.y, 110.0) * 1.1); let ahead = z / len; var sum = 0.0; var last = 0.0; var T = 1.0; let dir = (g.toWorld * vec4f(p / len, 0)).xyz; let q = vec2i(px) & vec2i(3); let j = (f32(((q.x + q.y) & 3) * 4 + q.x) + 0.5) / 16.0;
  for (var i = 0; i < 16; i++) { var t = (f32(i) + j) / 16.0; t = far * t * (0.35 + 0.65 * t); let w = g.eye + dir * t; let up = w.y - g.fog.z; let lit = sunPlain(w, t * ahead); let dens = m.dust + g.fog.x * exp(clamp(-up * g.fog.y, -10.0, 1.0)) + g.fogMix.z * exp(clamp(-up * g.fogMix.w, -10.0, 1.0)); let dt = t - last; last = t; sum += lit * dens * dt * T; T *= exp(-dens * dt); }
  let c = max(dot(dir, g.sunDir), 0.0); return vec4f(sum * (0.12 + 0.35 * c * c + 0.9 * pow(c, 9.0)) * select(1.0, 0.4, isSky(z)), z, 0, 1);
}`, { dust: u(0) }),
  dof: () => effect('focus', /* wgsl */`#include eyespace
fn coc(q: vec2f) -> f32 { let z = behindDepth(q); return clamp((abs(z - m.focus.x) - m.focus.y * 0.35) / (m.focus.y + z * 0.35), 0.0, 1.0) * m.focus.z; }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let c0 = coc(uv); var r = sound(textureSampleLevel(tMap, tMapS, uv, 0)).rgb; var w = 1.0; var a = dots(floor(px)) * 6.28;
  for (var i = 1; i < 40; i++) { let rr = sqrt(f32(i) / 40.0); a += 2.39996; let q = uv + vec2f(cos(a), sin(a) * m.aspect) * rr * 0.014; let c = coc(clamp(q, vec2f(0), vec2f(1))); let k = smoothstep(rr - 0.15, rr + 0.05, max(c, min(c0, c + 0.35))) + 1e-4; r += min(sound(textureSampleLevel(tMap, tMapS, q, 0)).rgb, vec3f(24)) * k; w += k; } return vec4f(r / w, c0);
}`, { tMap: pic(), focus: v3(), aspect: u(1) }),
  /** Where ink lines would be. Its smaller copies tell how crowded they are, so ink does not clot in leaves and far detail. */
  ink: () => effect('ink', /* wgsl */`#include eyespace
fn paint(uv: vec2f, px: vec2f) -> vec4f { return vec4f(smoothstep(0.012, 0.05, bendAt(uv, m.step)), 0, 0, 1); }`, { step: v2() }),
  grade: () => effect('grade', GRADE, { tMap: pic(), tBloom: pic(), tRays: pic(), tLum: pic(), tDof: pic(), tInk: pic(), tBeams: pic(), tPart: pic(), part0: v4(), beamStep: v2(), sunlight: v3(), back: v3(), res: v2(), time: u(0), uA: v4(), uB: v4(), uC: v4(), uD: v4(), shadows: v3(), highlights: v3(), ink: v4(), flash: v4(), tone: u(0), eyes: v2(), on: v4(), peak: u(1) }),
  smooth: () => effect('smooth', SMOOTH, { tMap: pic(), step: v2(), time: u(0), grainy: u(0), peak: u(1) }),
}
export { Matrix4 }

const GRADE = /* wgsl */`#include eyespace, air, grain
fn bright(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
// Leaves the middle as it was painted, rounds off the darks a little and rolls bright light off to white, keeping most of its hue.
fn roll(x: vec3f) -> vec3f { let M = 0.22; let S = 0.53; let toe = M * pow(x / M, vec3f(1.28)); let top = 1.0 - (1.0 - S) * exp((S - x) / (1.0 - S)); return mix(mix(toe, x, smoothstep(vec3f(0), vec3f(M), x)), top, step(vec3f(S), x)); }
// Firelight on red and brown things would end in plain red. The brighter such an orange gets, the more it leans towards yellow, as to the eye and on film; reds without orange in them stay red.
fn ember(x: vec3f) -> vec3f { let k0 = x.g / x.r; let k = smoothstep(0.3, 2.2, x.r) * smoothstep(0.012, 0.07, (x.g - x.b) / x.r) * (1.0 - smoothstep(0.3, 0.62, k0)); return vec3f(x.r, x.g + x.r * max(0.0, 0.44 - k0) * 0.58 * k, x.b); }
fn film(c: vec3f) -> vec3f { let x = ember(max(c, vec3f(1e-5))); let top = max3(x); let t = roll(vec3f(top)); let keep = mix(x * (t.x / top), t, smoothstep(1.2, 14.0, top) * 0.85); return clamp(mix(keep, roll(x), 0.5), vec3f(0), vec3f(1)); }
fn agx(x: vec3f) -> vec3f {
  let I = mat3x3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104); let O = mat3x3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  var c = I * max(x, vec3f(1e-10)); c = clamp((log2(c) + 12.47393) / 16.5, vec3f(0), vec3f(1)); let x2 = c * c; let x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  let l = bright(c); c = l + 1.35 * (pow(max(c, vec3f(0)), vec3f(1.2)) - l); c = O * c; return pow(max(c, vec3f(0)), vec3f(2.2));
}
fn neutral(x: vec3f) -> vec3f { let low = min(x.r, min(x.g, x.b)); let c = x - select(0.04, low - 6.25 * low * low, low < 0.08); let p = max3(c); if (p < 0.76) { return c; } let n = 1.0 - 0.0576 / (p + 0.24 - 0.76); return mix(c * (n / p), vec3f(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0)); }
fn punch(c: vec3f) -> vec3f { let x = c * 1.12; let l = bright(x); return film(max(l + (x - l) * mix(1.18, 1.0, smoothstep(0.5, 3.0, l)), vec3f(0))); }
fn at(q: vec2f) -> vec4f { return sound(textureSampleLevel(tMap, tMapS, q, 0)); }
fn seen(q: vec2f) -> vec3f {
  var c = at(q).rgb; if (m.on.x > 0.5) { let e = 1.6 / m.res; let d = 0.25 * (textureSampleLevel(tDof, tDofS, q + e * vec2f(0.4, 1), 0) + textureSampleLevel(tDof, tDofS, q + e * vec2f(-1, 0.4), 0) + textureSampleLevel(tDof, tDofS, q + e * vec2f(-0.4, -1), 0) + textureSampleLevel(tDof, tDofS, q + e * vec2f(1, -0.4), 0)); c = mix(c, d.rgb, smoothstep(0.04, 0.3, d.a)); } return c;
}
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let q = select(uv, (floor(uv * m.res) + 0.5) / m.res, m.on.z > 0.5); let c = q - 0.5; // whole pixels for the old-console look
  let asp = m.res.x / m.res.y; let r2 = dot(c, c); var back = 0.0; var col: vec3f; let z = behindDepth(q);
  if (m.back.x > 0.0) { back = m.back.x * smoothstep(m.back.y + m.back.z * 0.25, m.back.y * 1.25 + m.back.z * 1.7, z) * select(1.0, 0.4, isSky(z)) * mix(1.0, smoothstep(0.35, 1.0, at(q).a), m.on.y); }
  if (m.uD.z > 0.0) { col = vec3f(0); let n = dots(floor(px)); let wide = c * vec2f(1, 0.62); let k = m.uD.z * 0.09 * smoothstep(0.09, 0.32, dot(wide, wide)); for (var i = 0; i < 9; i++) { col += seen(q - c * k * (f32(i) + n) / 9.0); } col /= 9.0; }
  else if (m.uD.x > 0.0) { let e = c * r2 * m.uD.x * 0.05; col = vec3f(seen(q + e).r, seen(q).g, seen(q - e).b); }
  else { col = seen(q); }
  if (m.uD.y + back > 0.0) { let t = (1.0 + back * 1.4) / m.res; let a = at(q + vec2f(t.x, 0)).rgb; let b = at(q - vec2f(t.x, 0)).rgb; let d = at(q + vec2f(0, t.y)).rgb; let e = at(q - vec2f(0, t.y)).rgb; let av = (a + b + d + e) * 0.25; let lo = min(min(a, b), min(d, e)); let hi = max(max(a, b), max(d, e)); col = mix(clamp(col + (col - av) * m.uD.y, min(lo, col), max(hi, col)), col * 0.2 + av * 0.8, min(1.0, back * 1.6)); }
  if (m.ink.w > 0.0) {
    let k = bendAt(q, m.ink.w / m.res); let crowd = textureSampleLevel(tInk, tInkS, q, m.on.w).r; let edge = smoothstep(0.012, 0.05, k) * max(smoothstep(0.42, 0.2, crowd), smoothstep(0.35, 0.9, k));
    let far = airAmount((g.toWorld * vec4f(eyeAt(q, z), 1)).xyz, g.eye); col = mix(col, m.ink.rgb, edge * (1.0 - far) * 0.92 * mix(1.0, at(q).a, m.on.y));
  }
  if (m.sunlight.r > 0.0) { var s = 0.0; var w = 0.0; for (var i = 0; i < 4; i++) { let t = textureSampleLevel(tBeams, tBeamsS, q + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * m.beamStep, 0).rg; let k = 1e-3 + exp(-abs(t.g - z) / (0.05 * z + 0.05)); s += t.r * k; w += k; } col += m.sunlight * s / w; }
  if (m.uC.x > 0.0) { col += textureSampleLevel(tBloom, tBloomS, q, 0).rgb * m.uC.x * 0.22; }
  if (m.uC.y > 0.0) { col += textureSampleLevel(tRays, tRaysS, q, 0).rgb * m.uC.y * 0.55; }
  let light = textureLoad(tLum, vec2i(0), 0); var ex = m.uA.x; let mean = select(0.25, light.r, m.uA.y > 0.0); if (m.uA.y > 0.0) { ex *= pow(clamp(0.36 / mean, 0.3, 14.0), m.uA.y); }
  let part = m.part0.x * select(m.part0.y, max(m.part0.y, smoothstep(0.22, 0.08, mean)), m.uA.y > 0.0);
  if (m.uA.y > 0.0) { ex *= mix(1.0, pow(min(1.0, 0.3 / max(light.g * ex, 1e-4)), 1.0 - 0.75 * min(1.0, part * 1.6)), smoothstep(0.2, 0.05, mean)); } // in the dark the eye follows what is lit: a face in a beam is no white patch
  if (part > 0.0) { // every part of the picture is exposed a little for itself; what is as bright as this point counts most, so that no edge gets a halo
    let own = log(max(bright(col), 0.0) + 0.002); var s = 0.0; var w = 0.0; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { let t = textureSampleLevel(tPart, tPartS, q + vec2f(f32(x), f32(y)) * m.part0.zw * 1.6, 0).a; let k = exp(-abs(t - own) * 0.7) * f32((2 - abs(x)) * (2 - abs(y))); s += t * k; w += k; } }
    let d = s / w + log(ex) + 2.35;
    let hot = max(0.0, d - 2.55) * smoothstep(0.24, 0.08, mean); // in the dark a whole wall that would burn white is held back: a torch on tiles shows tiles. A lamp is too small for that, and stone too dark
    ex *= exp(part * select(mix(-0.7, -2.3, smoothstep(0.3, 0.06, mean)) * (1.0 - exp(-d * 0.5)), 2.1 * (1.0 - exp(d * 0.42)), d < 0.0) - 0.92 * hot);
  }
  if (back > 0.0) { var haze = g.fogColor + 1e-4; haze = mix(vec3f(1), haze / bright(haze), 0.55) * mean * 1.15; let l = bright(col); back *= 1.0 - 0.72 * smoothstep(1.6, 6.0, l / mean); col = mix(mix(col, vec3f(l), back * 0.6), haze * (0.75 + 0.25 * l / (l + mean)), back * 0.62); } // the backdrop: less colour, less contrast, towards the haze; fire and lamps keep theirs
  let vg = smoothstep(1.02, 0.2, length(c * vec2f(mix(1.0, asp, 0.35), 1)) * 1.15); col *= ex; col *= 1.0 - min(m.uC.z * 1.3, 0.96) * (1.0 - vg * vg) * mix(0.35, 1.0, smoothstep(0.0, 0.3, bright(col))); // the edges of the picture dim what is lit there more than what is dark anyway
  col *= vec3f(1.0 + m.uB.x * 0.12, 1.0 - abs(m.uB.x) * 0.01 - m.uB.y * 0.07, 1.0 - m.uB.x * 0.14);
  let heat = max3(col); if (m.tone < 0.5) { col = film(col); } else if (m.tone < 1.5) { col = agx(col); } else if (m.tone < 2.5) { col = neutral(col); } else if (m.tone < 3.5) { col = punch(col); }
  col = pow(clamp(col, vec3f(0), vec3f(1)), vec3f(1.0 / 2.2));
  let l = bright(col); col = mix(vec3f(l), col, m.uA.w * (1.0 - m.eyes.x * (1.0 - smoothstep(0.04, 0.5, max3(col))))); if (m.uA.z > 1.0) { col = clamp(col, vec3f(0), vec3f(1)); col = mix(0.5 * pow(2.0 * col, vec3f(m.uA.z)), 1.0 - 0.5 * pow(2.0 - 2.0 * col, vec3f(m.uA.z)), step(vec3f(0.5), col)); } else { col = (col - 0.5) * m.uA.z + 0.5; } // a curve: a straight line would cut off all that is dark
  let st = mix(m.shadows, m.highlights, smoothstep(0.1, 0.85, l)); let soften = mix(2.0 * col * st + col * col * (1.0 - 2.0 * st), sqrt(max(col, vec3f(0))) * (2.0 * st - 1.0) + 2.0 * col * (1.0 - st), step(vec3f(0.5), st)); col = mix(col, soften, m.uB.z * 2.0);
  col = col * (1.0 - m.uB.w) + m.uB.w * 1.4 * m.shadows * m.shadows; // 0.35 of grey where the shadows have no colour
  if (m.eyes.y != 1.0) { let w = max3(col); if (w > 0.0) { col *= pow(w, m.eyes.y) / w; } }
  col = mix(col, m.flash.rgb, m.flash.a * mix(1.0, smoothstep(0.0, 0.5, length(c)), 0.55));
  let gn = grain(px, m.res.y, m.time); col += gn * m.uC.w * (1.0 - 0.6 * l) * (0.3 + 0.7 * smoothstep(0.0, 0.2, l));
  if (m.uD.w > 1.0) { col = floor(col * m.uD.w + 0.5 + (dots(floor(q * m.res)) - 0.5) * 0.7) / m.uD.w; } else { col += gn / 255.0; }
  if (m.peak > 1.0) { col = clamp(col, vec3f(0), vec3f(1)) * pow(1.0 + (m.peak - 1.0) * (1.0 - exp(-0.5 * max(0.0, log2(max(heat, 1e-4) / 1.6)))), 1.0 / 2.2); } // a display that can show it gets back what the film curve has rolled off: how much brighter than white the sun, fire and lamps are
  return vec4f(clamp(col, vec3f(0), vec3f(m.peak)), 1);
}`
/** Smooths the stairs along edges in the finished picture (after FXAA 3.11 by Timothy Lottes): finds which way an edge runs, walks along it to both ends and moves the pixel by as much as the line has climbed there. */
const SMOOTH = /* wgsl */`#include grain
fn lm(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
fn at(q: vec2f) -> f32 { return lm(textureSampleLevel(tMap, tMapS, q, 0).rgb); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let mid = textureSampleLevel(tMap, tMapS, uv, 0).rgb; let t = m.step; var q = uv; let M = lm(mid); let N = at(q + vec2f(0, t.y)); let S = at(q - vec2f(0, t.y)); let E = at(q + vec2f(t.x, 0)); let W = at(q - vec2f(t.x, 0)); let hi = max(M, max(max(N, S), max(E, W))); let lo = min(M, min(min(N, S), min(E, W))); let range = hi - lo; var col = mid;
  if (range > max(0.045, hi * 0.11)) {
    let NE = at(q + t); let SW = at(q - t); let NW = at(q + vec2f(-t.x, t.y)); let SE = at(q + vec2f(t.x, -t.y));
    let level = abs(NW + SW - 2.0 * W) + 2.0 * abs(N + S - 2.0 * M) + abs(NE + SE - 2.0 * E); let upright = abs(NW + NE - 2.0 * N) + 2.0 * abs(W + E - 2.0 * M) + abs(SW + SE - 2.0 * S);
    let lies = level >= upright; let a = select(W, S, lies); let b = select(E, N, lies); let ga = abs(a - M); let gb = abs(b - M); var side = select(t.x, t.y, lies); let grad = 0.25 * max(ga, gb); var edge = 0.5 * (b + M); if (ga >= gb) { side = -side; edge = 0.5 * (a + M); }
    var p = q; let run = select(vec2f(0, t.y), vec2f(t.x, 0), lies); if (lies) { p.y += side * 0.5; } else { p.x += side * 0.5; }
    var p1 = p - run; var p2 = p + run; var e1 = at(p1) - edge; var e2 = at(p2) - edge; var d1 = abs(e1) >= grad; var d2 = abs(e2) >= grad;
    for (var i = 0; i < 9 && !(d1 && d2); i++) { let k = select(select(4.0, 2.0, i < 6), 1.0, i < 3); if (!d1) { p1 -= run * k; e1 = at(p1) - edge; d1 = abs(e1) >= grad; } if (!d2) { p2 += run * k; e2 = at(p2) - edge; d2 = abs(e2) >= grad; } }
    let l1 = select(q.y - p1.y, q.x - p1.x, lies); let l2 = select(p2.y - q.y, p2.x - q.x, lies); let near = min(l1, l2); var off = select(0.0, 0.5 - near / (l1 + l2), (select(e2, e1, l1 < l2) < 0.0) != (M < edge));
    var lone = clamp(abs((2.0 * (N + S + E + W) + NE + SW + NW + SE) / 12.0 - M) / range, 0.0, 1.0); lone = smoothstep(0.0, 1.0, lone); off = max(off, lone * lone * 0.6); // single bright or dark pixels
    if (lies) { q.y += off * side; } else { q.x += off * side; } col = textureSampleLevel(tMap, tMapS, q, 0).rgb;
  }
  if (m.grainy > 0.0) { let l = lm(col); col = clamp(col + grain(px, 1.0 / m.step.y, m.time) * m.grainy * (1.0 - 0.6 * l) * (0.3 + 0.7 * smoothstep(0.0, 0.2, l)), vec3f(0), vec3f(m.peak)); }
  return vec4f(col, 1);
}`
