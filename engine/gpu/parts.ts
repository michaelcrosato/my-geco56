// The engine's shader library in WGSL. A shader takes what it needs: #include air, noise. Everything here works in world space and metres; colours are linear light.
import { part } from './wgsl'

part('maths', /* wgsl */`
const PI = 3.14159265358979;
fn pow2(x: f32) -> f32 { return x * x; }
fn pow4(x: f32) -> f32 { let y = x * x; return y * y; }
fn pow5(x: f32) -> f32 { let y = x * x; return y * y * x; }
/// What is left over: never below 0, unlike %.
fn wrap(x: f32, y: f32) -> f32 { return x - y * floor(x / y); }
fn wrap2(x: vec2f, y: f32) -> vec2f { return x - y * floor(x / y); }
fn wrap3(x: vec3f, y: f32) -> vec3f { return x - y * floor(x / y); }
/// How bright a colour looks.
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.25, 0.65, 0.1)); }
fn max3(c: vec3f) -> f32 { return max(c.x, max(c.y, c.z)); }
fn turn(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
/// What is no number, or an endless one, becomes 0: it would spread through the glow over half the picture. Asks for the bits, because some drivers leave any other test out.
fn sound(c: vec4f) -> vec4f { return select(c, vec4f(0), (bitcast<vec4u>(c) & vec4u(0x7f800000u)) == vec4u(0x7f800000u)); }
/// A pattern of dots without clumps, for dither. p: whole pixels.
fn dots(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
/// The same without the slanted lines that dots() has, where every one of them is seen: whole pixels are numbered along a curve that fills the plane, and each takes a step of the golden section from the one before.
fn grains(p: vec2f) -> f32 { var q = vec2u(p) & vec2u(63u); var d = 0u; for (var s = 32u; s > 0u; s >>= 1u) { let r = min(q & vec2u(s), vec2u(1u)); d += s * s * ((3u * r.x) ^ r.y); if (r.y == 0u) { if (r.x == 1u) { q = 63u - q; } q = q.yx; } } return fract(0.5 + f32(d) * 0.6180340); }
/// The i-th of n places spread evenly over a disc of radius 1.
fn disc(i: i32, n: i32, phi: f32) -> vec2f { let r = sqrt((f32(i) + 0.5) / f32(n)); let a = f32(i) * 2.39996323 + phi; return vec2f(cos(a), sin(a)) * r; }
/// From red, green and blue as pictures hold them to light, and back.
fn toLight(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn fromLight(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
fn hue(h: f32, s: f32, v: f32) -> vec3f { return v * mix(vec3f(1), saturate(abs(fract(h + vec3f(1, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0), s); }
/// A sine that costs next to nothing and is nearly one. t counts whole turns.
fn swing(t: f32) -> f32 { let a = abs(fract(t - 0.25) * 4.0 - 2.0) - 1.0; return a * (1.5 - 0.5 * a * a); }
/// Two angles added, each as its cosine and sine.
fn around(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
`)

part('noise', /* wgsl */`
#include maths
/// Chance from a place: hashAB takes A numbers and gives B, each 0..1.
fn hash11(x: f32) -> f32 { var p = fract(x * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
fn hash21(x: vec2f) -> f32 { var p = fract(vec3f(x.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
fn hash31(x: vec3f) -> f32 { var p = fract(x * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
fn hash12(x: f32) -> vec2f { var p = fract(vec3f(x) * vec3f(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.xx + p.yz) * p.zy); }
fn hash22(x: vec2f) -> vec2f { var p = fract(vec3f(x.xyx) * vec3f(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.xx + p.yz) * p.zy); }
fn hash13(x: f32) -> vec3f { var p = fract(vec3f(x) * vec3f(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }
fn hash23(x: vec2f) -> vec3f { var p = fract(vec3f(x.xyx) * vec3f(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yzz) * p.zyx); }
fn hash33(x: vec3f) -> vec3f { var p = fract(x * vec3f(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/// Soft random hills, 0..1.
fn noise2(x: vec2f) -> f32 { let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2f(1, 0)), u.x), mix(hash21(i + vec2f(0, 1)), hash21(i + vec2f(1, 1)), u.x), u.y); }
fn noise3(x: vec3f) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3f(1, 0, 0)), u.x), mix(hash31(i + vec3f(0, 1, 0)), hash31(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(hash31(i + vec3f(0, 0, 1)), hash31(i + vec3f(1, 0, 1)), u.x), mix(hash31(i + vec3f(0, 1, 1)), hash31(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
/// Several sizes of hills on top of each other, 0..1.
fn fbm2(x: vec2f, layers: i32) -> f32 { var p = x; var a = 0.5; var s = 0.0; var w = 0.0; for (var i = 0; i < layers; i++) { s += a * noise2(p); w += a; p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / w; }
fn fbm3(x: vec3f, layers: i32) -> f32 { var p = x; var a = 0.5; var s = 0.0; var w = 0.0; for (var i = 0; i < layers; i++) { s += a * noise3(p); w += a; p = p * 2.02 + vec3f(17.1, 3.7, 9.2); a *= 0.5; } return s / w; }
`)

part('bump', /* wgsl */`
/// Dents from a picture, d as normal maps hold it: ax and ay say how the place changes from one pixel to the next, to the right and upwards on the screen, ux and uy how the place on the picture does.
fn dented(flat: vec3f, ax: vec3f, ay: vec3f, ux: vec2f, uy: vec2f, d: vec3f) -> vec3f { let a = cross(ay, flat); let b = cross(flat, ax); let T = a * ux.x + b * uy.x; let U = a * ux.y + b * uy.y; let l = max(dot(T, T), dot(U, U)); let k = select(inverseSqrt(l), 0.0, l == 0.0); return normalize(T * (k * d.x) + U * (k * d.y) + flat * d.z); }
/// The slopes of something that stands up from the surface, added to its normal n. h: how many metres higher the next pixel is, to the right and upwards.
fn raised(n: vec3f, flat: vec3f, ax: vec3f, ay: vec3f, h: vec2f) -> vec3f { let a = cross(ay, flat); let b = cross(flat, ax); let d = dot(ax, a); return normalize(max(abs(d), 1e-9) * n - sign(d) * (h.x * a + h.y * b)); }
`)

// ---- the thing that is drawn ----
part('object', /* wgsl */`
#include globals
/// What the engine keeps of every thing: where it stands (three rows of its matrix; of a sprite the third column says where its middle is), its own colour, tint and flash (colour and how much), and more: light of its own, the first of its bones, a number to tell it from others, how much of it is there, and twice the number of the opening that cuts it off (see cutOff()).
struct Obj { a: vec4f, b: vec4f, c: vec4f, color: vec4f, tint: vec4f, flash: vec4f, more: vec4f }
#if GL
// WebGL2 has no buffers that a shader can read where it likes: there these are textures, 1024 rows of four in a line.
@group(0) @binding(1) var objs: texture_2d<f32>;
@group(0) @binding(2) var bones: texture_2d<f32>;
fn objRow(i: u32, k: u32) -> vec4f { let n = i * 7u + k; return textureLoad(objs, vec2u(n & 1023u, n >> 10u), 0); }
fn bone(i: u32) -> vec4f { return textureLoad(bones, vec2u(i & 1023u, i >> 10u), 0); }
fn thing(i: u32) -> Obj { return Obj(objRow(i, 0u), objRow(i, 1u), objRow(i, 2u), objRow(i, 3u), objRow(i, 4u), objRow(i, 5u), objRow(i, 6u)); }
fn tintOf(i: u32) -> vec4f { return objRow(i, 4u); }
fn flashOf(i: u32) -> vec4f { return objRow(i, 5u); }
fn moreOf(i: u32) -> vec4f { return objRow(i, 6u); }
/// Where it stands.
fn whereIs(i: u32) -> vec3f { return vec3f(objRow(i, 0u).w, objRow(i, 1u).w, objRow(i, 2u).w); }
#else
@group(0) @binding(1) var<storage, read> objs: array<Obj>;
@group(0) @binding(2) var<storage, read> bones: array<vec4f>;
fn bone(i: u32) -> vec4f { return bones[i]; }
fn thing(i: u32) -> Obj { return objs[i]; }
fn tintOf(i: u32) -> vec4f { return objs[i].tint; }
fn flashOf(i: u32) -> vec4f { return objs[i].flash; }
fn moreOf(i: u32) -> vec4f { return objs[i].more; }
/// Where it stands.
fn whereIs(i: u32) -> vec3f { return vec3f(objs[i].a.w, objs[i].b.w, objs[i].c.w); }
#endif
#if GATES
/// So many metres before the opening in which a thing stands, if it stands in one: less than 0 is somewhere else. there: Obj.more.w.
fn cutOff(there: f32, at: vec3f) -> f32 { let k = u32(max(there, 0.0) * 0.5); if (k == 0u) { return 1.0; } let c = g.cut[k - 1u]; return dot(c.xyz, at) + c.w; }
/// Of what bends that is pressed flat against the opening, for then it has no open end.
fn pressed(there: f32, at: vec3f) -> vec3f { let k = u32(max(there, 0.0) * 0.5); if (k == 0u) { return at; } let c = g.cut[k - 1u]; return at - c.xyz * min(dot(c.xyz, at) + c.w + 0.004, 0.0); }
#endif
/// From the thing's own metres to the world.
fn place(o: Obj, p: vec3f) -> vec3f { let q = vec4f(p, 1); return vec3f(dot(o.a, q), dot(o.b, q), dot(o.c, q)); }
/// Turns a direction with the thing, without its size.
fn aim(o: Obj, d: vec3f) -> vec3f { return vec3f(dot(o.a.xyz, d), dot(o.b.xyz, d), dot(o.c.xyz, d)); }
/// Turns a normal, also of things stretched in one direction or mirrored.
fn face(o: Obj, n: vec3f) -> vec3f { let x = cross(o.b.xyz, o.c.xyz); let y = cross(o.c.xyz, o.a.xyz); let z = cross(o.a.xyz, o.b.xyz); return vec3f(dot(x, n), dot(y, n), dot(z, n)) * select(-1.0, 1.0, dot(o.a.xyz, x) >= 0.0); }
`)

// ---- air ----
part('air', /* wgsl */`
#include globals
/// Where a direction lies in the map of the sky's colours: straight up in the middle, the horizon at the rim.
fn airUv(d: vec3f) -> vec2f { return 0.5 + 0.48 * d.xz / (length(d.xz) + sqrt(max(d.y, 0.0)) + 1e-4); }
/// The colour of the haze in a direction.
fn airColor(dir: vec3f) -> vec3f { return mix(textureSampleLevel(airMap, soft, airUv(dir), 0).rgb, g.fogColor, clamp(-dir.y * 1.3, 0.0, 1.0)); }
fn airLayer(y: f32, dy: f32, L: f32, k: f32) -> f32 { let f = dy * L * k; let a = exp(clamp(-y * k, -60.0, 1.5)); let b = exp(clamp(-y * k - f, -60.0, 1.5)); return select(L * a, L * (a - b) / select(f, 1.0, f == 0.0), abs(f) > 1e-3); }
/// How much the air between two places covers, 0..1.
fn airAmount(at: vec3f, eye: vec3f) -> f32 {
  let d = at - eye; let len = max(length(d), 1e-4); let start = min(g.fog.w, len); let L = len - start; let dy = d.y / len; let y = eye.y + dy * start - g.fog.z;
  var path = airLayer(y, dy, L, g.fog.y) * g.fog.x; if (g.fogMix.z > 0.0) { path += airLayer(y, dy, L, g.fogMix.w) * g.fogMix.z; }
  return min(max(1.0 - exp(-path), smoothstep(0.7, 1.0, len / g.fogMix.y) * step(1e-7, g.fog.x)), g.fogMix.x);
}
/// The colour of that air and how much it covers.
fn hazeAt(at: vec3f, eye: vec3f) -> vec4f { let a = airAmount(at, eye); return vec4f(airColor(normalize(at - eye)) * mix(g.fogNear, vec3f(1), a), a); }
/// Which layer of the grid of light lies that many metres ahead: 0 at its beginning, 1 at its end.
fn airDeep(far: f32) -> f32 { return log2(max(far - g.air.x, 0.0) * g.air.y + 1.0) * g.air.z; }
/// What sun, lamps and banks of fog add to the air on the way to a place, and the share of all behind it that they let through (render/air.ts).
fn airLit(at: vec3f) -> vec4f {
#if AIR
  if (g.air.w > 0.0) {
    let c = g.viewProj * vec4f(at, 1); let n = f32(textureDimensions(airGrid).z); let deep = airDeep(c.w); if (deep <= 0.0) { return vec4f(0, 0, 0, 1); } // a layer holds all light up to its far side
    let l = textureSampleLevel(airGrid, soft, vec3f(c.x / c.w * 0.5 + 0.5, 0.5 - c.y / c.w * 0.5, deep - 0.5 / n), 0); return mix(vec4f(0, 0, 0, 1), l, min(deep * n, 1.0));
  }
#endif
  return vec4f(0, 0, 0, 1);
}
/// The same for the sky behind all things, at a pixel.
fn airBeyond(clip: vec4f) -> vec4f {
#if AIR
  if (g.air.w > 0.0) { return textureSampleLevel(airGrid, soft, vec3f(clip.xy * g.texel, 1), 0); }
#endif
  return vec4f(0, 0, 0, 1);
}
/// Is there anything in the air that could be seen?
fn airThere() -> bool { return g.fog.x + g.air.w > 0.0; }
/// Everything between a place and the eye, haze and light: its colour and how much it covers. For what mixes it in by itself.
fn airAt(at: vec3f, eye: vec3f) -> vec4f { let a = hazeAt(at, eye); let l = airLit(at); let all = max(1.0 - (1.0 - a.a) * l.a, 1e-4); return vec4f(max(a.rgb * a.a * l.a + l.rgb, vec3f(0)) / all, all); }
/// How much of a light of its own gets through to the eye.
fn airLeft(at: vec3f) -> f32 { return (1.0 - airAmount(at, g.eye)) * airLit(at).a; }
/// A colour seen through the air.
fn through(color: vec3f, at: vec3f) -> vec3f { let a = hazeAt(at, g.eye); let l = airLit(at); return max(mix(color, a.rgb, a.a) * l.a + l.rgb, vec3f(0)); }
`)

// ---- roofs, clouds, wind ----
part('open', /* wgsl */`
#include globals
/// Heights around a place: mean and mean square of a few metres, and the exact height at it.
fn roofAt(p: vec2f) -> vec4f { return textureSampleLevel(roofMap, soft, vec2f(p.x - g.roofBox.x, p.y - g.roofBox.y) * g.roofBox.z + 0.5, 0); }
fn roofRim(p: vec2f) -> f32 { let q = abs(p - g.roofBox.xy) * g.roofBox.z; return smoothstep(0.5, 0.44, max(q.x, q.y)) * g.shade.x; }
/// 1 under the open sky, 0 under a roof.
fn openAt(p: vec3f) -> f32 { return openOver(p, 1.0); }
/// The same for something that faces so far up. There it asks a hand's breadth aside, here more and there less: else snow would end before a house in the teeth of the picture that roofs are kept in.
fn openOver(p: vec3f, up: f32) -> f32 { let k = roofRim(p.xz); if (k <= 0.0) { return 1.0; } let top = roofAt(p.xz + (textureSampleLevel(cloudMap, softAll, p.xz * 0.61, 0).gb + textureSampleLevel(cloudMap, softAll, p.zx * 0.19 + 0.3, 0).gb - 1.0) * (0.85 * smoothstep(0.4, 0.8, up))).b; return select(mix(1.0, smoothstep(-0.75, -0.25, p.y - g.roofBox.w - top), k), 1.0, top < -109.0); }
/// How much of the sky a surface sees: less under trees, beside walls and inside houses. To an eye high above the box a square of another shade would lie on the land, so far from it that fades.
fn skyAt(at: vec3f, n: vec3f) -> f32 { let k = roofRim(at.xz) * g.shade.y * smoothstep(2.0, 1.0, distance(at, g.eye) * g.roofBox.z); if (k <= 0.0) { return 1.0; } let p = at + n * 1.3; let r = roofAt(p.xz).rg; let d = r.x - (p.y - g.roofBox.w + 0.35); if (d <= 0.0) { return 1.0; } let v = max(r.y - r.x * r.x, 0.0) + 0.4; return 1.0 - k * smoothstep(0.12, 0.92, 1.0 - v / (v + d * d)); }
/// Sunlight that the clouds let through at a place on the ground, 0..1.
fn cloudAt(p: vec2f) -> f32 {
  if (g.cover.z <= 0.0) { return 1.0; } let at = p * g.cover.w + g.cloudShift; var k = textureSampleLevel(cloudMap, softAll, at, 0).r;
  let far = smoothstep(180.0, 560.0, distance(p, g.eye.xz)); // from the air one would see that they repeat: far off they take turns with others that lie askew and are larger
  if (far > 0.0) { let two = textureSampleLevel(cloudMap, softAll, mat2x2f(0.43, 0.31, -0.31, 0.43) * at + 0.37, 0).r; let who = textureSampleLevel(cloudMap, softAll, mat2x2f(-0.07, 0.11, -0.11, -0.07) * at + 0.71, 0).r; k = mix(k, two, far * smoothstep(0.35, 0.65, who)); } return mix(1.0, k, g.cover.z);
}
`)
part('wind', /* wgsl */`
#include globals
/// Where the wind moves a place to, in metres. sway: 0 at the root, 1 at the tip; high: height within the plant.
fn windAt(p: vec3f, sway: f32, high: f32) -> vec3f {
  let ph = dot(p.xz, vec2f(0.13, 0.17)); let gust = 0.55 + 0.45 * sin(g.time * 0.7 * g.wind.w + ph) * sin(g.time * 0.31 * g.wind.w + ph * 2.3); let flut = sin(g.time * 5.3 + ph * 19.0 + high * 3.0) * 0.25;
  return vec3f(g.wind.x, 0, g.wind.y) * g.wind.z * (gust + flut * sway) * sway;
}
/// How far things that move through the grass push it aside.
fn pushAt(p: vec3f, sway: f32) -> vec3f {
  var d = vec3f(0); for (var i = 0; i < 4; i++) { let q = p - g.push[i].xyz; let r = g.push[i].w; let l = length(q.xz); if (r > 0.0 && l < r && abs(q.y) < r + 1.0) { let w = 1.0 - l / r; d += vec3f(q.x, -r * 0.5, q.z) / max(l, 0.05) * w * w * 0.7 * sway; } } return d;
}
`)

// ---- light ----
part('sun', /* wgsl */`
#include globals, maths
/// The maps of the sun hold only what throws its shadow into the picture: ask them about places the eye sees, or a step beside those.
fn sunTap(uv: vec2f, k: i32, z: f32) -> f32 { return textureSampleCompareLevel(sunMap, sunS, uv, k, z); }
/// Which map serves a distance, and how far the next one has taken over.
fn sunPart(depth: f32) -> vec2f { let n = i32(g.sunParts.x) - 1; var k = 0; while (k < n && depth >= g.sunCas[k].y) { k++; } return vec2f(f32(k), select(0.0, smoothstep(g.sunCas[k].z, g.sunCas[k].y, depth), k < n)); }
/// The mean of the four pixels that a card works on side by side. px: whole pixel. Only where all four come by.
fn together(x: vec2f, px: vec2f) -> vec2f { let q = px % 2.0 - 0.5; let l = x - dpdxFine(x) * q.x; return l - dpdyFine(l) * q.y; }
/// What the map k says about a place: how much sun, and how wide the edge of the shadow is where samples were scattered (0 where not). ask: false where nothing is to be found out; the four neighbours need each other all the same.
fn sunIn(k: i32, at: vec3f, normal: vec3f, G: vec3f, noise: f32, px: vec2f, ask: bool) -> vec2f {
  let M = g.sunMat[k]; var X = vec3f(M[0][0], M[1][0], M[2][0]); var Y = vec3f(M[0][1], M[1][1], M[2][1]); var Z = vec3f(M[0][2], M[1][2], M[2][2]);
  let per = vec3f(length(X), length(Y), length(Z)); X /= per.x; Y /= per.y; Z /= per.z; // shadow map units per metre, and the light's own axes
  let size = f32(textureDimensions(sunMap).y); let texel = 1.0 / (per.y * size); let nl = saturate(-dot(normal, Z)); let sn = sqrt(1.0 - nl * nl);
  let slope = clamp(vec2f(dot(G, X), dot(G, Y)) / max(-dot(G, Z), 0.08), vec2f(-8), vec2f(8)); // a filter that lies flat on the surface
  var p = (M * vec4f(at - g.origin + normal * texel * (0.4 + 1.6 * sn), 1)).xyz; let there = ask && p.z <= 1.0 && all(p.xy == saturate(p.xy)); p.z -= texel * 0.35 * per.z;
  let phi = noise * 2.0 * PI; var wide = 0.0; let n = i32(g.soft.x); var lit = 1.0;
#if SOFT
  // The further away the things are that throw the shadow, the softer it is. Some times four depths of the map, closer together towards the middle, so that nothing thin is missed. Four neighbours look at
  // other places and share what they find before anybody decides: otherwise one calls itself light and the next one dark, and wide edges show streaks. (WebGL2 cannot read depths: its shadows stay sharp.)
  if (n > 6) {
    let reach = g.soft.z * min(1.0, g.soft.w); var gap = 0.0; var hits = 0.0; var near = 0.0; let looks = 3 + n / 8; let touch = texel * 0.5 * per.z;
    for (var i = 0; i < select(0, looks, there); i++) {
      let a = phi + f32(i) * 2.39996; let o = vec2f(cos(a), sin(a)) * reach * pow((f32(i) + 0.4) / f32(looks), 1.3); let d = p.z + clamp(dot(o, slope), -1.0, 1.0) * per.z - textureGather(sunMap, hard, p.xy + o * per.xy, k);
      near += dot(step(vec4f(touch), d), vec4f(1)); let e = d - 0.02 * g.soft.w * per.z; let hit = step(vec4f(0), e); gap += dot(hit, e); hits += dot(hit, vec4f(1));
    }
    let found = together(vec2f(gap / per.z, hits), px); let any4 = together(vec2f(near), px).x; if (!there || any4 < 0.2) { return vec2f(1, 0); } if (found.y > f32(looks * 4) - 0.2) { return vec2f(0); }
    wide = min(found.x / max(found.y, 0.25) * g.soft.y, reach);
  }
#endif
  if (!there) { return vec2f(1, 0); } let far = smoothstep(1.4, 2.4, wide / texel);
  if (far < 1.0) { // a sharp edge: four looks, weighed by where between the pixels of the map the place lies. It is smooth and quiet however large those pixels are
    let q = p.xy * size; let b = floor(q + 0.5); let f = q + 0.5 - b; let w0 = 3.0 - 2.0 * f; let w1 = 1.0 + 2.0 * f; let lo = b - 0.5 + (2.0 - f) / w0 - 1.0 - q; let hi = b + 0.5 + f / w1 - q; let u = slope * per.z / (per.xy * size);
    lit = (w0.x * w0.y * sunTap((q + lo) / size, k, p.z + dot(lo, u)) + w1.x * w0.y * sunTap((q + vec2f(hi.x, lo.y)) / size, k, p.z + dot(vec2f(hi.x, lo.y), u)) + w0.x * w1.y * sunTap((q + vec2f(lo.x, hi.y)) / size, k, p.z + dot(vec2f(lo.x, hi.y), u)) + w1.x * w1.y * sunTap((q + hi) / size, k, p.z + dot(hi, u))) / 16.0;
  }
#if SOFT
  if (far > 0.0) { // a soft one
    var s = 0.0; for (var i = 0; i < n; i++) { let o = disc(i, n, phi) * wide; s += sunTap(p.xy + o * per.xy, k, p.z + dot(o, slope) * per.z); }
    lit = mix(lit, s / f32(n), far);
  }
#endif
  return vec2f(lit, wide * far);
}
/// How much of the sun reaches a place, 0..1: crisp where things touch, softer further from what casts the shadow. slope: the true face of the surface, from its neighbours on the screen. px: whole pixel. Give back mean() of it.
fn sunAt(at: vec3f, normal: vec3f, slope3: vec3f, depth: f32, px: vec2f) -> vec2f {
#if NO_SHADE && !SHADOW
  return vec2f(1, 0); // the mesh says receiveShadow = false
#else
  let quad = px % 2.0;
#if SOFT
  var noise = grains(floor(px * 0.5));
#else
  var noise = dots(floor(px * 0.5));
#endif
  noise = fract(noise + quad.x * 0.5 + quad.y * 0.25); // four neighbours turn their samples a quarter each and share the mean: four times the samples for nothing
  var G = select(slope3, -slope3, dot(slope3, normal) < 0.0); G /= max(length(G), 1e-9);
  let part = sunPart(depth); var lit = sunIn(i32(part.x) + i32(noise < part.y), at, normal, G, noise, px, depth < g.sunParts.y); if (part.y > 0.0) { lit.y = 1e3; } // where two maps meet, some pixels ask one and some the other, and mean() joins them
  return vec2f(mix(1.0, lit.x, g.sunShade * (1.0 - smoothstep(g.sunParts.z, g.sunParts.y, depth))), lit.y);
#endif
}
/// The mean of four neighbours on the screen, where a shadow's edge is wide. perPixel: metres that a pixel covers.
fn mean(lit: vec2f, px: vec2f, perPixel: f32) -> f32 { let q = (px % 2.0 - 0.5) * smoothstep(1.5, 5.0, lit.y / max(1e-6, perPixel)); let l = lit.x - dpdxFine(lit.x) * q.x; return l - dpdyFine(l) * q.y; }
/// The same for places in the air and on effects: one sample, no softness.
fn sunPlain(at: vec3f, depth: f32) -> f32 { if (depth >= g.sunParts.y) { return 1.0; } let k = i32(sunPart(depth).x); let p = (g.sunMat[k] * vec4f(at, 1)).xyz; return select(mix(1.0, sunTap(p.xy, k, p.z - 0.002), g.sunShade), 1.0, p.z > 1.0 || any(p.xy != saturate(p.xy))); }
`)

part('lamps', /* wgsl */`
#include globals, maths
/// A lamp: kind 0 shines all around, 1 is a cone, 2 a hand torch. Its light stays inside the box lo … hi. 3 stands in a room and shines out of its window, which has the corners lo and hi and is deep metres before it. 4 shines through a hole that may be turned as it likes: lo is its middle, hi the way to its right rim, inner half its height, m1 is 1 if it is round. For all others m1 is 1 if what their map does not show is dark: they shine out of an opening, at which it begins.
struct Lamp { at: vec3f, range: f32, color: vec3f, decay: f32, dir: vec3f, outer: f32, lo: vec3f, inner: f32, hi: vec3f, kind: f32, shade: f32, deep: f32, m1: f32, m2: f32 }
#if GL
struct LampList { list: array<Lamp, 16> }
@group(0) @binding(3) var<uniform> lampList: LampList;
fn lampCount(clip: vec4f, depth: f32) -> vec2u { return vec2u(0, u32(g.lamps.x)); }
fn lampAt(i: u32) -> Lamp { return lampList.list[i]; }
#else
@group(0) @binding(3) var<storage, read> lampList: array<Lamp>;
@group(0) @binding(4) var<storage, read> lampGrid: array<u32>;
/// The lamps that can reach this pixel: where they begin in the list of its cell, and how many there are.
fn lampCount(clip: vec4f, depth: f32) -> vec2u {
  if (g.lamps.y < 0.5) { return vec2u(0, u32(g.lamps.x)); }
  let c = vec3u(vec2u(clip.xy * g.lampCells.xy), u32(clamp(log2(max(depth, 0.01)) * g.lampCells.z + g.lampCells.w, 0.0, 23.0))); let e = lampGrid[u32(g.lamps.z) + c.x + 16u * (c.y + 9u * c.z)]; return vec2u(e >> 8u, e & 255u);
}
fn lampAt(i: u32) -> Lamp { return lampList[select(i, lampGrid[i], g.lamps.y > 0.5)]; }
#endif
/// A hand torch: a hot middle, a plateau with the smear and the faint rings of its lens, a clear edge, and soft spill around it. c: how straight ahead the place lies; per: 1 / half the width of the whole cone, in radians.
fn torch(d: vec3f, axis: vec3f, c: f32, per: f32) -> f32 {
  let h = max(1.0 - c, 0.0) * 0.5; let r = 2.0 * sqrt(h) * (1.0 + h * (0.166667 + h * 0.075)) * per; // the angle, as a share of the whole
  let u = normalize(cross(axis, select(vec3f(1, 0, 0), vec3f(0, 1, 0), abs(axis.y) < 0.9))); let q = vec2f(dot(d, u), dot(d, cross(axis, u))); let e1 = q / max(length(q), 1e-6);
  let e2 = around(e1, e1); let e3 = around(e2, e1); let e4 = around(e2, e2); let e5 = around(e2, e3); // cosine and sine of two to five times the angle round the axis
  let e = 0.44 * (1.0 + 0.022 * dot(e2, vec2f(0.6442, 0.7648)) + 0.012 * dot(e5, vec2f(0.8632, -0.5048))); let x = r / e; let beam = smoothstep(1.16, 0.74, x);
  let lens = 1.0 + 0.1 * swing(x * 2.3873 + 0.2228 * dot(e3, vec2f(0.8415, 0.5403))) * smoothstep(0.2, 0.7, x) + 0.06 * dot(e4, vec2f(swing(x * 0.7958), swing(x * 0.7958 + 0.25))) * smoothstep(0.1, 0.5, x);
  let spill = 1.0 - r; return beam * (0.36 + 1.05 * exp(-x * x * 5.0) + 0.1 * exp(-pow2((x - 0.86) * 11.0))) * lens + 0.15 * spill * spill * (1.0 + spill);
}
fn fall(d: f32, range: f32, decay: f32) -> f32 { let f = 1.0 / max(pow(d, decay), 0.01); return select(f, f * pow2(saturate(1.0 - pow4(d / range))), range > 0.0); }
/// Where a place lies in the shadow map of a cone light, and how deep: some centimetres nearer to the lamp, more where the pixels of its map are larger, so that nothing shades itself. Below 0 where nothing can shade it.
fn lampPlace(l: Lamp, at: vec3f) -> vec3f {
  if (l.shade < 0.0) { return vec3f(-1); } let q = g.lampMat[i32(l.shade)] * vec4f(at, 1); if (q.w <= 0.0) { return vec3f(-1); } let p = q.xyz / q.w; if (any(abs(p.xy - 0.5) > vec2f(0.5)) || p.z <= 0.0) { return vec3f(-1); }
  return vec3f(p.xy, max(p.z - (0.02 + 0.004 * q.w) * 0.08 / (q.w * q.w), 0.0));
}
/// The shadow of a lamp that has a map of it, 1 where it shines.
fn lampShade(l: Lamp, at: vec3f, n: vec3f) -> f32 {
  let p = lampPlace(l, at + n * 0.03); if (p.z < 0.0) { return step(l.m1, 0.5); } let t = 1.0 / vec2f(textureDimensions(lampMap)); var s = 0.0;
  for (var i = 0; i < 4; i++) { s += textureSampleCompareLevel(lampMap, sunS, p.xy + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * t * 1.5, i32(l.shade), p.z); } return s * 0.25;
}
/// The same with a harder edge, for a quarter of the work.
fn lampTap(l: Lamp, at: vec3f) -> f32 { let p = lampPlace(l, at); if (p.z < 0.0) { return step(l.m1, 0.5); } return textureSampleCompareLevel(lampMap, sunS, p.xy, i32(l.shade), p.z); }
/// What dust throws on of light that comes from one side, as a share of what it would if it threw it evenly all around. c: 1 looking straight at the lamp, -1 looking the way it shines.
fn thrownOn(c: f32) -> f32 { return 0.84 / pow(1.16 - 0.8 * c, 1.5); }
/// What is seen in the air of a naked flame or bulb whose light arrives at a place: a glow right around it, larger where it is wet (0..1). In dry air hardly any of it is seen farther away: the glows of a few torches would add up to a bright veil that takes the shadows out of a room.
fn glowOf(light: vec3f, d2: f32, range: f32, wet: f32) -> vec3f { let r = 0.3 + 0.1 * range * (1.0 + 1.2 * wet); let l = light / ((1.0 + 0.15 * max3(light)) * (1.0 + d2 / (r * r))); let k = max3(l); return l * (1.4 * k / (k + 3.0 - 2.4 * wet + 1e-6)); }
/// What is seen of a beam: hardly anything where it is weak, or its spill would draw a veil over the dark instead of a beam into it.
fn beamOf(light: vec3f) -> vec3f { let l = max3(light); return light * (l / (l + 4.0)); }
/// The light of a lamp at a place: its colour times strength. dir gets the way to the lamp.
fn lampLight(l: Lamp, at: vec3f, n: vec3f, dir: ptr<function, vec3f>) -> vec3f {
  let v = l.at - at; let d = length(v); *dir = v / max(d, 1e-5);
#if CONES
  if (l.kind > 3.5) {
    let ahead = dot(v, l.dir); if (ahead <= l.deep || d >= l.range) { return vec3f(0); } let q = l.at - v * (l.deep / ahead) - l.lo; let soft = 0.012 + 0.1 * (1.0 - l.deep / ahead); let wide = length(l.hi); let r = l.hi / wide; let p = abs(vec2f(dot(q, r) / wide, dot(q, cross(r, l.dir)) / l.inner));
    let e = saturate(0.5 - (p - 1.0) * vec2f(wide, l.inner) / (2.0 * soft)); return l.color * (select(e.x * e.y, saturate(0.5 - (length(p) - 1.0) * min(wide, l.inner) / (2.0 * soft)), l.m1 > 0.5) * fall(d, l.range, l.decay));
  }
  if (l.kind > 2.5) { // a picture of the window on whatever stands before it, less sharp the further away that is
    let ahead = dot(v, l.dir); if (ahead <= l.deep || d >= l.range) { return vec3f(0); } let q = l.at - v * (l.deep / ahead); let soft = 0.012 + 0.1 * (1.0 - l.deep / ahead); let half = (l.hi - l.lo) * 0.5; let off = abs(q - l.lo - half); let e = off - half - abs(l.dir) * 1e3; let s = saturate(0.5 - e / (2.0 * soft));
    let across = vec2f(dot(off, 1.0 - abs(l.dir) - vec3f(0, 1, 0)), abs(q.y - l.lo.y - half.y * 1.1)); let bar = 1.0 - 0.75 * smoothstep(0.03 + soft * 0.5, 0.012, min(across.x, across.y)) * (0.04 / (0.04 + soft)); return l.color * (s.x * s.y * s.z * bar * fall(d, l.range, 1.7));
  }
#endif
  if ((d >= l.range && l.range > 0.0) || any(at < l.lo) || any(at > l.hi)) { return vec3f(0); }
#if !CONES
  return l.color * fall(d, l.range, l.decay);
#else
  var k = 1.0; let hand = l.kind > 1.5; if (l.kind > 0.5) {
    let c = dot(*dir, l.dir); if (c <= l.outer) { return vec3f(0); }
    if (hand) { k = torch(*dir, l.dir, c, l.inner); } else { k = smoothstep(l.outer, l.inner, c); }
  }
#if !NO_SHADE || SHADOW
  k *= lampShade(l, at, n);
#endif
  return l.color * (k * fall(select(d, d + 1.2, hand), l.range, l.decay));
#endif
}
`)

part('ambient', /* wgsl */`
#include globals, maths
/// Where a direction lies in the picture of the surroundings, which may have been turned.
fn envDir(d: vec3f) -> vec3f { return d + vec3f(d.x * g.env.w - d.z * g.env.z, 0, d.z * g.env.w + d.x * g.env.z); }
/// Light from all around on a surface that faces n.
fn ambient(n: vec3f) -> vec3f { return mix(g.hemiGround, g.hemiSky, n.y * 0.5 + 0.5) / PI + textureSampleLevel(envMap, soft, envDir(n), g.env.y).rgb * g.env.x; }
/// The surroundings as a mirror shows them, blurred as much as it is rough.
fn mirror(d: vec3f, rough: f32) -> vec3f { return textureSampleLevel(envMap, soft, envDir(d), rough * (2.0 - rough) * g.env.y).rgb * g.env.x; }
`)
part('shade', /* wgsl */`
#include globals, maths, air, open, sun, lamps, ambient
#if NEAR
#include before
#endif
#if SHINE
#include mirrors
#endif
#if LEVEL
#include level
#endif
#if VEIL || PRINTS
#include veilLight
#endif
/// All that decides how a surface looks. Change it as you like before the light falls on it.
struct Surface {
  albedo: vec3f,   // its colour
  alpha: f32,
  normal: vec3f,   // where it faces, with all its dents
  rough: f32,      // 0 a mirror, 1 chalk
  glow: vec3f,     // light of its own
  metal: f32,
  ao: f32,         // light from all around that gets here, 0..1
  coat: f32,       // lacquer on top, 0..1
  coatRough: f32,
  leaf: f32,       // light that shines through from behind, 0..1
  through: vec3f,  // what its colour is multiplied by on the way
  wax: f32,        // what glances off a leaf
  sheen: f32,      // the soft edge of velvet and fur
  matt: f32,       // 1: nothing glances off it at all
  env: f32,        // how strongly the surroundings mirror in it
  free: f32,       // how far something thin stands out of what grows around it, 0..1: the tips of grass are not in the dark between the blades
  again: vec3f,    // what it sends back of light that bounced within its own roughness; shade() works it out
}
/// Where the light arrives and who looks.
struct Spot {
  at: vec3f,       // its place in the world
  view: vec3f,     // towards the eye
  flat: vec3f,     // where the surface faces without its dents
  slope: vec3f,    // the same, as the neighbours on the screen say
  shadeAt: vec3f,  // the place that is asked whether the sun shines on it
  clip: vec4f,
  depth: f32,      // metres straight ahead
  perPixel: f32,   // metres that a pixel covers
  front: bool,     // it is seen from its front side
}

/// Where a surface looks for what it mirrors: the rougher it is, the more from right above itself, and not from behind its own edge.
fn glance(view: vec3f, n: vec3f, rough: f32) -> vec3f { return normalize(mix(reflect(-view, n), n, pow4(rough))); }
/// What is seen in a surface that faces n. The flag GREY says how much of its colour the lower half of that loses: a car stands on a road, not on the meadow all around.
fn seenIn(view: vec3f, n: vec3f, rough: f32) -> vec3f {
  let d = glance(view, n, rough); var c = mirror(d, rough);
#if GREY
  c = mix(c, vec3f(lum(c)), $GREY * smoothstep(0.05, -0.35, d.y));
#endif
  return c;
}
/// How much of the light from all around a surface sends back to the eye: times its own colour (x), and on top of that (y). A fit to measured values, from MaterialX. nv: 1 seen from above, 0 at a flat angle.
fn dfg(rough: f32, nv: f32) -> vec2f {
  let y = rough * rough; let r = vec4f(0.1003, 0.9345, 1, 1) + vec4f(-0.6303, -2.323, -1.765, 0.2281) * nv + vec4f(9.748, 2.229, 8.263, 15.94) * y + vec4f(-2.038, -3.748, 11.53, -55.83) * (nv * y) + vec4f(29.34, 1.424, 28.96, 13.08) * (nv * nv) + vec4f(-8.245, -0.7684, -7.507, 41.26) * (y * y)
    + vec4f(-26.44, 1.436, -36.11, 54.9) * (nv * nv * y) + vec4f(19.99, 0.2913, 15.86, 300.2) * (nv * y * y) + vec4f(-5.448, 0.6286, 33.37, -285.1) * (nv * nv * y * y); return saturate(r.xy / r.zw);
}
/// What a rough surface sends to the eye of light from one direction, without the angle it falls in at.
fn glint(n: vec3f, v: vec3f, l: vec3f, rough: f32, f0: vec3f) -> vec3f {
  let h = normalize(l + v); let nl = saturate(dot(n, l)); let nv = saturate(dot(n, v)) + 1e-5; let nh = saturate(dot(n, h)); let vh = saturate(dot(v, h)); let a = rough * rough; let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 / (PI * d * d); let V = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-6); return (f0 + (1.0 - f0) * pow5(1.0 - vh)) * (V * D);
}
/// How much of the surroundings a surface mirrors, at once and after several throws in its own roughness.
fn thrown(f0: vec3f, k: vec2f) -> vec3f { let one = f0 * k.x + k.y; let left = 1.0 - (k.x + k.y); let avg = f0 + (1.0 - f0) * 0.047619; return one + one * avg / (1.0 - left * avg) * left; }
fn banded(x: f32) -> f32 { let b = g.style.x; if (b <= 0.0) { return x; } let y = x * b; return (floor(y) + smoothstep(0.42, 0.58, fract(y))) / b; }
/// Light from one direction, added to what is dull and what is shiny.
fn lightFrom(s: Surface, p: Spot, dir: vec3f, color: vec3f, f0: vec3f, dull: ptr<function, vec3f>, shiny: ptr<function, vec3f>) {
  var nl = saturate(dot(s.normal, dir));
  if (s.leaf > 0.0) { let w = saturate(dot(s.normal, dir) * 0.6 + 0.4); nl = mix(nl, w * w, 0.6); let t = (pow(saturate(-dot(p.view, dir)), 3.0) + (1.0 - nl) * 0.16) * s.leaf; *dull += t * color * s.albedo * s.through / PI; *shiny += color * (pow(saturate(dot(s.normal, normalize(dir + p.view))), 18.0) * nl * s.wax); }
  nl = banded(nl); if (nl <= 0.0) { return; } let c = color * nl;
  if (s.matt > 0.5) { *dull += c * s.albedo / PI; } else { *dull += c * s.albedo * (1.0 - s.metal) / PI * (0.96 - 0.96 * pow5(1.0 - saturate(dot(p.view, normalize(dir + p.view))))); *shiny += c * glint(s.normal, p.view, dir, s.rough, f0) * (1.0 + s.again); } // what glances off does not get into the surface
  if (s.coat > 0.0) { let cl = saturate(dot(p.flat, dir)); *shiny += color * cl * glint(p.flat, p.view, dir, s.coatRough, vec3f(0.04)) * s.coat; }
}
/// What is left of light from all around in a crease. Light surfaces throw it back and forth in there, so they darken less.
fn creased(open: f32, c: vec3f) -> vec3f { let x = ((open * (2.0404 * c - 0.3324) - 4.7951 * c + 0.6417) * open + 2.7552 * c + 0.6903) * open; return max(vec3f(open), x); }
/// What that light was made of when shade() was asked last, for hooks at //!lit: scattered and thrown back by the surface, from lamps and sun (dull, shiny) and from all around (given, gleam). left: how much of the
/// light from all around things close by let through, which is in there already; what a hook adds that comes from outside goes by it too.
struct Parts { dull: vec3f, shiny: vec3f, given: vec3f, gleam: vec3f, left: vec3f }
var<private> parts: Parts;
/// The darkness where things touch is a little warmer than grey.
fn dimmed(a: f32) -> vec3f { return mix(vec3f(a), pow(vec3f(a), vec3f(0.86, 0.96, 0.92)), 0.7); }
/// The light that leaves a surface towards the eye.
fn shade(surface: Surface, p: Spot) -> vec3f {
  var s = surface; let px = floor(p.clip.xy); let bend = max(abs(dpdx(p.flat)), abs(dpdy(p.flat))); s.rough = min(max(s.rough, 0.045) + max3(bend), 1.0); s.coatRough = min(max(s.coatRough, 0.045) + max3(bend), 1.0);
  var back = vec2f(0, 1); if (s.matt < 0.5) { back = dfg(s.rough, saturate(dot(s.normal, p.view))); } // before a level smooths what is finer than a pixel: each wave still mirrors as much as its slope says
#if LEVEL
  let room = lvEnter(&s, p, px); if (room.gone) { return vec3f(0); } let closed = room.roof && lv.more.w < 0.0; // a place with a roof of its own has lamps and windows; sun and sky are for what stands outside
#endif
  let nv = saturate(dot(s.normal, p.view)); let f0 = mix(vec3f(0.04), s.albedo, s.metal); s.again = f0 * (1.0 / max(back.x + back.y, 0.05) - 1.0); var dull = vec3f(0); var shiny = vec3f(0);
#if SUN
#if LEVEL
  if (!closed && g.sunColor.r + g.sunColor.g + g.sunColor.b > 0.0) {
#else
  if (g.sunColor.r + g.sunColor.g + g.sunColor.b > 0.0) {
#endif
    var lit = mean(sunAt(p.shadeAt, p.flat, p.slope, p.depth, px), px, p.perPixel) * cloudAt(p.at.xz);
#if VEIL || PRINTS
    lit *= sunLeft;
#endif
    lightFrom(s, p, g.sunDir, g.sunColor * lit, f0, &dull, &shiny);
#if BOTH && (CUT || A2C) // what is cut out of a thin sheet lets the sun shine through, as leaves do: warmer and greener than it was. Those with s.leaf have a rule of their own.
    if (s.matt < 0.5 && s.leaf <= 0.0) { dull += g.sunColor * lit * s.albedo * vec3f(1.15, 1.05, 0.55) * (1.0 - s.metal) / PI * saturate(0.12 - dot(s.normal, g.sunDir)) * (0.45 + 0.75 * pow2(saturate(-dot(p.view, g.sunDir)))); }
#endif
  }
#endif
  let near = lampCount(p.clip, p.depth); for (var i = 0u; i < near.y; i++) {
    var dir: vec3f; let l = lampAt(near.x + i); var c = lampLight(l, p.at, p.flat, &dir); if (max3(c) <= 0.0) { continue; }
#if LEVEL
    c *= lvShade(room, l, p.at, dir);
#endif
#if CONES // on pale walls the hot middle of a hand torch would be a white hole: what is brighter than paper is held down
    if (l.kind > 1.5 && l.kind < 2.5) { let much = max3(c * s.albedo) * saturate(dot(s.normal, dir)) * 0.5; c /= sqrt(1.0 + much * much); }
#endif
#if CONES // light out of a window has no bulb that could glint in a puddle: what is seen there is the window
    let before = shiny; lightFrom(s, p, dir, c, f0, &dull, &shiny); if (l.kind > 2.5) { shiny = mix(before, shiny, smoothstep(0.2, 0.5, s.rough)); }
#else
    lightFrom(s, p, dir, c, f0, &dull, &shiny);
#endif
  }
#if LEVEL
  lvLamps(room, s, p, f0, &dull, &shiny);
#endif
  // from all around
  var see = 1.0; var tone = vec3f(1);
#if ROOF && !NO_COVER
  see = skyAt(p.at, p.flat);
#if LEVEL
  if (closed) { see = 1.0; }
#endif
#endif
#if LEVEL
  var around = lvAround(room, s, p, nv, &tone);
#else
  var around = ambient(s.normal);
#endif
#if VEIL || PRINTS
  around *= skyLeft; tone *= skyLeft;
#endif
  if (see < 1.0) { around = mix(lum(around) * vec3f(1.08, 1.0, 0.9), around, see) * see; tone *= 0.25 + 0.75 * see; } // what is left has bounced around: it loses the blue of the sky
  if (g.eyeLight.w > 0.0) { // faint light round the player: most on what is dark, none where there is light already, and not on what the hands hold up
    let v = g.eyeLightAt - p.at; let d = length(v); var k = (1.0 - smoothstep(g.eyeLight.w * 0.35, g.eyeLight.w, d)) / (1.0 + d * d * 0.16) * smoothstep(0.1, 0.9, d); if (s.matt < 0.5) { k *= 0.4 / (0.06 + 2.2 * dot(s.albedo * (1.0 - s.metal), vec3f(0.3, 0.55, 0.15))); }
    if (k > 0.0) { around += g.eyeLight.rgb / PI * (k * (0.4 + 0.6 * saturate(dot(s.normal, v / max(d, 0.01)))) * saturate(1.0 - (dot(around, vec3f(0.33)) * PI + dot(dull, vec3f(4))) * 0.9)); }
  }
  var left = vec3f(1); var lent = vec3f(0);
#if NEAR
  { // what stands close by keeps light away, mostly that from all around, and gives some of its own
#if THIN
    var l = nearRound(p.at); l.a = mix(l.a, 1.0, s.free);
#else
    let l = nearAt(p.at, 2.0 * fwidth(p.depth));
#endif
#if A2C
    let direct = dimmed(mix(1.0, l.a, 0.6)); // the map of the sun's shadow does not know single leaves and hairs: less of its light gets in between them than it says
#else
    let direct = dimmed(mix(1.0, l.a, 0.3));
#endif
    dull *= direct; shiny *= direct; left = dimmed(l.a); around = max(around * left + l.rgb, around * left * 0.3); lent = l.rgb * smoothstep(0.2, 0.7, s.rough);
  }
#endif
#if SHINE // of a lacquered thing the lacquer mirrors
  let found = mirrored(p.at, p.view, select(s.normal, p.flat, s.coat > 0.0), p.flat, select(select(s.rough, s.coatRough, s.coat > 0.0), 1.0, s.matt > 0.5), left.g, px);
#endif
  var given = vec3f(0); var gleam = vec3f(0);
  if (s.matt > 0.5) { given = around * s.albedo * s.ao; }
  else {
    let hid = saturate(pow(nv + s.ao, exp2(-16.0 * s.rough - 1.0)) - 1.0 + s.ao); let body = s.albedo * (1.0 - s.metal);
    var seen = seenIn(p.view, s.normal, s.rough) * tone * left;
#if SHINE
    if (s.coat <= 0.0) { seen = mix(seen, vec3f(0), found.a) + found.rgb; }
#endif
    gleam = max(seen + lent, vec3f(0)) * thrown(f0, back) * s.env * creased(hid, f0); given = around * body * (1.0 - thrown(vec3f(0.04), back).x) * creased(s.ao, body);
  }
  if (s.coat > 0.0) {
    let cv = saturate(dot(p.flat, p.view)); let k = dfg(s.coatRough, cv); let f = 0.04 * k.x + k.y; var c = seenIn(p.view, p.flat, s.coatRough) * tone * left;
#if SHINE
    c = mix(c, vec3f(0), found.a) + found.rgb;
#endif
    let keep = 1.0 - s.coat * (0.04 + 0.96 * pow5(1.0 - cv)); dull *= keep; given *= keep; gleam = gleam * keep + c * (f * s.env * s.coat);
  }
  if (s.sheen > 0.0) { given += around * s.sheen * pow(1.0 - nv, 3.0) * s.ao; }
  parts = Parts(dull, shiny, given, gleam, left); var out = dull + shiny + given + gleam + s.glow;
#if LEVEL
  out = lvShow(room, out);
#endif
  return out;
}
`)

// ---- weather, age and paint ----
part('paint', /* wgsl */`
#include globals, maths
/// Another colour with the light and dark of the surface kept.
fn tinted(c: vec3f, t: vec3f) -> vec3f { return min(t * clamp(sqrt(lum(max(c, vec3f(0))) / 0.18), 0.3, 1.75), vec3f(1)); }
`)
part('cover', /* wgsl */`
#include globals, maths, open
#if VEIL
#include veilLight
#endif
/// What stands in the sea or beside it is wet as high as the waves reach: dark, and above the surface it shines. Far below, where the water hides it, nothing is: a cellar may lie there.
fn soaked(surface: Surface, p: Spot, keep: f32) -> Surface {
  var s = surface; let high = p.at.y - g.tide.x; if (g.tide.y <= 0.0 || high > g.tide.y + 0.15 || high < -1.8) { return s; }
  let wet = smoothstep(g.tide.y + 0.05, g.tide.y * 0.4, high + 0.2 * (textureSampleLevel(cloudMap, softAll, (p.at.xz + p.at.y) * 0.31, 0).g - 0.5)) * smoothstep(-1.8, -0.6, high) * keep; let film = wet * smoothstep(-0.12, 0.0, high);
  s.albedo *= 1.0 - 0.4 * wet; s.rough = mix(s.rough, min(s.rough, 0.3), film); s.normal = normalize(mix(s.normal, p.flat, film * 0.4)); return s;
}
/// Snow and rain on whatever faces up and is not under a roof: snow fills in from the flattest places, water darkens, then stands in puddles. keep: share of snow, share of water, how flat it must be.
fn covered(surface: Surface, p: Spot, keep: vec3f) -> Surface {
  var s = surface; if (g.cover.x + g.cover.y <= 0.0) { return s; }
  let up = p.flat.y; let open = openOver(p.at, up); var drift = 0.0; var pool = 0.0; let n = textureSample(cloudMap, softAll, p.at.xz * 0.037).gb;
  var white = g.cover.x;
#if VEIL
  white *= snowLeft;
#endif
  if (white > 0.0) { drift = smoothstep(0.0, 0.28, up * 1.5 - 1.32 - keep.z + white * 1.05 + (n.x - 0.5) * 0.5 + (n.y - 0.5) * 0.25) * smoothstep(0.0, 0.12, white) * open * keep.x; s.albedo = mix(s.albedo, vec3f(0.74, 0.795, 0.875), drift); }
  let wet = g.cover.y * open * (1.0 - drift) * keep.y;
  if (s.matt < 0.5) { pool = smoothstep(0.66, 0.74, n.x * 0.72 + n.y * 0.28 + g.cover.y * 0.13) * smoothstep(0.965, 0.992, up) * smoothstep(0.35, 0.8, wet) * smoothstep(130.0, 35.0, p.depth); }
  s.albedo *= mix(vec3f(1), mix(vec3f(0.6), sqrt(max(s.albedo, vec3f(0))), 0.35), wet * saturate(up * 0.7 + 0.6)) * (1.0 - 0.35 * pool);
  s.normal = normalize(mix(s.normal, p.flat, max(drift * 0.7, wet * saturate(up) * 0.55))); // snow and a film of water fill the small dents
  if (s.matt < 0.5) {
    s.rough = mix(mix(s.rough, 0.72, drift), min(s.rough, 0.4), wet * saturate(up + 0.5)); s.rough = mix(s.rough, mix(0.03, 0.16, g.rain), pool); s.metal *= 1.0 - drift;
    if (pool > 0.0) {
      var r = vec2f(0); let near = smoothstep(0.05, 0.012, p.perPixel);
      if (g.rain * near > 0.0) { for (var i = 0; i < 3; i++) { // rings where drops fall
        let q = p.at.xz * (1.7 + f32(i) * 0.8) + f32(i) * 17.3; let h = fract(sin(dot(floor(q), vec2f(12.9898, 78.233))) * 43758.5453); let t = g.time * 1.3 + h; let k = fract(t); let h2 = fract(h * 97.31 + floor(t) * 0.618);
        let d = fract(q) - 0.5 - (vec2f(h2, fract(h2 * 57.7)) - 0.5) * 0.5; let l = length(d); let w = l - k * 0.42; r += d / max(l, 1e-3) * sin(w * 60.0) * smoothstep(0.07, 0.0, abs(w)) * (1.0 - k) * g.rain * near;
      } }
      s.normal = normalize(mix(s.normal, vec3f(r.x * 0.35, 1, r.y * 0.35), pool));
    }
  }
  return s;
}
`)

// ---- what a view showed last ----
part('before', /* wgsl */`
#include globals
/// Where a place was in the last picture of this view: 0..1 from the top left, and its depth. Depth -1: it was not in sight, or there is no last picture.
fn beforeAt(at: vec3f) -> vec3f { let c = g.before * vec4f(at, 1); let p = c.xyz / max(c.w, 1e-6); if (g.fresh > 0.5 || c.w <= 0.0 || any(abs(p.xy) > vec2f(1))) { return vec3f(0, 0, -1); } return vec3f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5, p.z); }
#if !GL
// What follows reads what the view has kept (render/seen.ts). It is there while solid things are drawn, and in the stage 'lit'.
/// How many small pixels the last picture has, each for 2 by 2 of this one. They fill the upper half of sceneColor, but for some room to spare where there is nothing.
fn smallSize() -> vec2f { return max(floor(g.size * 0.5), vec2f(1)); }
/// The solid scene of the last picture at a place on the screen (0..1): its light, and how many metres ahead it was.
fn colorBefore(uv: vec2f) -> vec3f { let size = smallSize(); return textureSampleLevel(sceneColor, soft, clamp(uv * size, vec2f(0.5), size - 0.5) / vec2f(textureDimensions(sceneColor)), 0).rgb; }
fn depthBefore(uv: vec2f) -> f32 { return textureLoad(sceneColor, vec2i(clamp(uv, vec2f(0), vec2f(0.99999)) * smallSize()), 0).a; }
/// One over the distance of the ground at a small pixel of the last picture, 0 from the horizon up.
fn groundThere(p: vec2f) -> f32 { return max(dot(g.ground, vec3f(p, 1)), 0.0); }
/// A direction towards the eye as one whole number, as a single float holds it without loss, and back.
fn wayOf(n: vec3f) -> f32 { let q = round(clamp(n.xy, vec2f(-1), vec2f(1)) * 2047.0 + 2047.0); return q.x + q.y * 4096.0; }
fn facing(way: f32) -> vec3f { let y = floor(way / 4096.0); let q = vec2f(way - y * 4096.0, y) / 2047.0 - 1.0; return vec3f(q, sqrt(max(0.0, 1.0 - dot(q, q)))); }
/// Where what is at a place now was in the last picture: whoever moves takes the ground right around them along, and the darkness on it (render/moved.ts).
fn wasAt(at: vec3f) -> vec3f {
  var by = vec3f(0); var most = 0.0; for (var i = 0; i < 8; i++) { let c = g.moved[i * 2]; if (c.w <= 0.0) { break; } let d = g.moved[i * 2 + 1]; let q = (at - c.xyz) / (vec3f(c.w, d.w, c.w) + 0.7 * g.soft.w); let k = 1.0 - smoothstep(0.6, 1.0, dot(q, q)); if (k > most) { most = k; by = d.xyz * k; } } return at - by;
}
/// What things near by do to the light at a place (render/bounce.ts): the light they send there, less what was thought to come from where they stand (rgb), and how much they leave of the light from all around (a; nearFound() before it is made stronger, nearAt() after).
/// loose: by how many metres its depth changes from pixel to pixel. fits: 0 where the last picture showed something else.
fn nearFound(at: vec3f, loose: f32, fits: ptr<function, f32>) -> vec4f {
  *fits = 0.0; if (g.seen <= 0.0) { return vec4f(0, 0, 0, 1); } let c = g.before * vec4f(wasAt(at), 1); if (c.w <= 0.0) { return vec4f(0, 0, 0, 1); }
  let all = vec2f(textureDimensions(sceneColor)); let q = clamp((vec2f(c.x, -c.y) / c.w * 0.25 + 0.25) * g.size - 0.25, vec2f(0.5), smallSize() - 0.51);
  let four = min(floor(q - 0.49), smallSize() - 2.0); // the upper left one of the four pixels around it, which are asked where they meet: in the very middle of a pixel, where whatever stands still is, cards do not agree which four those are
  let off = abs(textureGather(3, sceneColor, soft, (four + 1.0) / all) - c.w) / (0.02 * c.w + 0.03 * g.soft.w + loose);
  let side = min(off.xy, off.wz); var u = q; if (max(max(off.x, off.y), max(off.z, off.w)) > 1.0) { let right = side.y < side.x; u = four + 0.5 + vec2f(select(0.0, 1.0, right), select(0.0, 1.0, select(off.x < off.w, off.y < off.z, right))); } // at the rim of a thing: the one pixel that lies as far away as this place
  *fits = saturate(2.0 - min(side.x, side.y)); return textureSampleLevel(sceneColor, soft, u / all + vec2f(0, 0.5), 0);
}
/// The same for what is drawn: where something moved out of the way, whatever lies beside it at the same distance says what it may be like.
fn nearAt(at: vec3f, loose: f32) -> vec4f {
  var fits = 0.0; var l = nearFound(at, loose, &fits);
  if (g.seen > 0.0 && fits < 0.5) {
    let c = g.before * vec4f(wasAt(at), 1); let size = vec2i(smallSize()); let q = vec2i((vec2f(c.x, -c.y) / max(c.w, 1e-3) * 0.25 + 0.25) * g.size); var least = 1e9; var u = q;
    for (var k = 0; k < 8; k++) { let far = select(5, 13, k > 3); let t = clamp(q + select(vec2i(0, far), vec2i(far, 0), (k & 2) == 0) * select(1, -1, (k & 1) == 0), vec2i(0), size - 1); let off = abs(textureLoad(sceneColor, t, 0).a - c.w); if (off < least) { least = off; u = t; } }
    let other = saturate(2.0 - least / (0.05 * c.w + 0.1 * g.soft.w + 4.0 * loose)); if (other > fits) { fits = other; l = textureLoad(sceneColor, u + vec2i(0, i32(textureDimensions(sceneColor).y) / 2), 0); }
  }
  return vec4f(l.rgb * fits, pow(l.a, max(g.seen, 1e-3)));
}
/// The same for what is thin: leaves, hair, blades of grass. Such a thing hardly ever finds its own pixel in the last picture, and beside its edge another one at every step, which would make a saw of it.
/// So it gets what was found around it on the whole, whatever that belongs to, and not all of the darkness: how leaves lie to each other a picture tells only roughly.
fn nearRound(at: vec3f) -> vec4f {
#if PEOPLE
  let c = g.before * vec4f(wasAt(at), 1);
#else
  let c = g.before * vec4f(at, 1);
#endif
  if (g.seen <= 0.0 || c.w <= 0.0) { return vec4f(0, 0, 0, 1); } let all = vec2f(textureDimensions(sceneColor)); let size = smallSize(); let p = (vec2f(c.x, -c.y) / c.w * 0.25 + 0.25) * g.size - 0.25; var l = vec4f(0);
  for (var i = 0; i < 4; i++) { let o = select(vec2f(1.6, 0.6), vec2f(-0.6, 1.6), (i & 1) == 1) * select(1.0, -1.0, i > 1); l += 0.25 * textureSampleLevel(sceneColor, soft, clamp(p + o, vec2f(0.5), size - 0.51) / all + vec2f(0, 0.5), 0); }
  return vec4f(l.rgb, pow(l.a, max(g.seen * 0.75, 1e-3)));
}
/// For what lies behind everything, such as the sky: how much of its light comes through in one direction. Between leaves that stand close together it is as dark as they are, or a crown before a bright sky would look like frost.
/// Leaves are told from walls and people by how much they are apart in depth from pixel to pixel. ray: the way from the eye to one metre ahead.
fn throughGaps(ray: vec3f) -> f32 {
  if (g.seen <= 0.0) { return 1.0; } let all = vec2f(textureDimensions(sceneColor)); let size = smallSize(); let sky = g.nearFar.y * 0.98; var z = g.nearFar.y; var q = vec2f(0); var far = vec4f(0);
  for (var k = 0; k < 2; k++) { // what stood before that part of the sky in the last picture, and whether it still does
    let c = g.before * vec4f(g.eye + ray * z, 1); if (c.w <= 0.0) { return 1.0; } q = clamp((vec2f(c.x, -c.y) / c.w * 0.25 + 0.25) * g.size - 0.25, vec2f(0.5), size - 0.51);
    far = textureGather(3, sceneColor, soft, q / all); z = min(min(far.x, far.y), min(far.z, far.w)); if (z > sky) { return 1.0; }
  }
  let there = far <= vec4f(sky); let apart = select(vec4f(0), far - z, there); let dark = select(vec4f(1), textureGather(3, sceneColor, soft, q / all + vec2f(0, 0.5)), there);
  return mix(1.0, pow(dot(dark, vec4f(0.25)), g.seen), saturate(max(max(apart.x, apart.y), max(apart.z, apart.w)) / (0.015 * z)));
}
#endif
`)

// ---- mirrors ----
part('mirrors', /* wgsl */`
#include globals, maths, air, before
#if GL
fn mirrored(at: vec3f, view: vec3f, n: vec3f, flat: vec3f, rough: f32, open: f32, px: vec2f) -> vec4f { return vec4f(0); }
#else
/// The light in the last picture around a small pixel, over a square of 2^level of them, and how much of that square is not sky (a). rgb is multiplied by it.
fn squareSeen(at: vec2f, level: f32) -> vec4f {
  let all = vec2f(textureDimensions(sceneColor)); let size = smallSize(); let p = clamp(at, vec2f(0.5), size - 0.51); let l = clamp(level, 0.0, 5.0); let side = exp2(l); let there = saturate((size - p) / side + 0.5);
  let c = textureSampleLevel(sceneColor, soft, min(p, vec2f(all.x, all.y * 0.5 - exp2(ceil(l)) * 0.5)) / all, max(l, 1.0)) / max(there.x * there.y, 0.25); if (l >= 1.0) { return c; }
  return mix(vec4f(textureSampleLevel(sceneColor, soft, p / all, 0).rgb, 1), c, l);
}
/// One over the distance of what lies around a small pixel, 0 for the sky.
fn nearnessSeen(at: vec2f) -> f32 { let z = textureSampleLevel(sceneColor, soft, clamp(at, vec2f(0.5), smallSize() - 0.51) / vec2f(textureDimensions(sceneColor)), 0).a; return select(1.0 / z, 0.0, z > g.nearFar.y * 0.98); }
/// What a ray meets: where on the last picture (small pixels), after how many metres, how sure that is, how many pixels beyond the rim it was guessed to lie, and one pixel along its way.
struct Met { at: vec2f, run: f32, sure: f32, over: f32, step: vec2f }
/// Follows a ray that leaves a surface (which faces flat) through the last picture. half: half the height of what it stands for, as an angle: the image in a rough mirror is made of many rays, of which only a few are
/// followed, so each is as thick as its share. free: 0 where things stand so close to the place it leaves that nothing should be guessed.
/// On the screen it is a straight line, along which one over the distance changes evenly. Rooms of all sizes know the nearest and the farthest thing in them, and by how much something in them stands nearer
/// than the ground (render/seen.ts): so the ray crosses empty floor in strides that double, and feels its way where things are near.
/// Where it runs beside the picture, as it does where the eye has just turned to, things are taken to be much like those at its rim.
fn metAlong(at: vec3f, dir: vec3f, flat: vec3f, half: f32, free: f32) -> Met {
  var met = Met(vec2f(0), 0.0, 0.0, 0.0, vec2f(0)); let a = g.before * vec4f(at, 1); let d = g.before * vec4f(dir, 0); if (a.w < 0.02) { return met; }
  let away = d.w > 1e-3; let till = select(min(40.0 * g.soft.w, 0.9 * a.w / max(-d.w, 1e-3)), 1.0, away); let b = select(a + d * till, d, away); // it ends infinitely far away, or short of the eye
  let k0 = 1.0 / a.w; let k1 = select(1.0 / b.w, 0.0, away); let falls = 1.0 / max(k0 - k1, 1e-9); let root = (vec2f(a.x, -a.y) * k0 * 0.25 + 0.25) * g.size - 0.25; var way = (vec2f(b.x, -b.y) / b.w * 0.25 + 0.25) * g.size - 0.25 - root; way = select(way, vec2f(1e-3), abs(way) < vec2f(1e-3));
  let size = smallSize(); let one = 1.0 / max(max(abs(way.x), abs(way.y)), 1.0); let aside = vec2f(0.12 * size.x, 0); let r0 = (-aside - root) / way; let r1 = (size + aside - root) / way; let lo = min(r0, r1); let hi = max(r0, r1);
  let end = min(min(hi.x, hi.y), 1.0); var u = max(max(lo.x, lo.y), 0.0) + 1.5 * one; if (u >= end) { return met; }
  // how thick it is, at u = 1: along its way, and as one over the distance to either side. But it does not dip into the surface that it leaves, which goes on to a horizon of its own
  let h = g.before * vec4f(dir - flat * dot(dir, flat), 0); let rim = dot((vec2f(h.x, -h.y) / max(h.w, 1e-6) * 0.25 + 0.25) * g.size - 0.25 - root, way) / dot(way, way); let thick = select(0.0, half * g.proj[1][1] * g.size.y * 0.25 / b.w * one, away);
  let rise = thick * (k0 - k1); let sink = select(min(rise, 0.7 * max(k0 / rim - k0 + k1, 0.0)), rise, h.w <= 0.0 || rim <= 0.0);
  let below = i32(textureDimensions(sceneColor).y) / 2; let per = 1.0 / way; let air = 0.25 * g.soft.w; var l = 1; var wait = 0; var hidden = 0.0; var gone = 0.0; var meets = 9.0; var look = -1.0;
  for (var i = 0; i < 32; i++) {
    let p = root + way * u; let x = clamp(p.x, 1.0, size.x - 1.0); let s = f32(1 << u32(l)); let room = select(vec2f(1), vec2f(0.5, 2) * s, l > 0); let c = floor(vec2f(x, p.y) / room); var out = ((c + step(vec2f(0), way)) * room - root) * per;
    if (x != p.x) { out.x = (x - root.x) * per.x; if (out.x <= u) { out.x = 9.0; } } let next = min(min(out.x, out.y) + 0.02 * one, end); // beside the picture: until it comes in, if it does
    let q = vec2i(c); let t = textureLoad(sceneColor, select(q, vec2i(q.x >> 1u, ((q.y << 1u) | (q.x & 1)) + (below >> u32(l))), l > 0), l); var lies = t.rgb; // how much nearer than the ground, the farthest, the nearest
    if (l == 0) { lies = vec3f(select(1.0 / t.a, 0.0, t.a > g.nearFar.y * 0.98)) - vec3f(groundThere(c + 0.5), 0, 0); }
    let k = vec2f(mix(k0, k1, u), mix(k0, k1, next)); let low = k - sink * vec2f(u, next); let high = max(k.x + rise * u, k.y + rise * next);
    if (lies.x < min(low.x - groundThere(p), low.y - groundThere(root + way * next)) + 1e-6 || min(low.x, low.y) > lies.z) { hidden = 0.0; u = next; if (wait > 0) { wait--; } else { l = min(l + 1, 5); } } // before all there is in this room
    else if (high * (1.04 + air * lies.y) < lies.y) { // behind it all: what it meets there is hidden
      if (hidden == 0.0) { // what was seen beside this thing goes on behind it, one may guess: a wall behind a beam, a ceiling behind a lamp
        hidden = lies.y; gone = max(u - 0.6 * one, 0.0); let z = textureLoad(sceneColor, vec2i(clamp(root + way * gone, vec2f(0.5), size - 0.51)), 0).a; meets = select(9.0, (k0 - 1.0 / z) * falls, away && z < g.nearFar.y * 0.98); if (meets < u) { meets = 9.0; }
      } else if (lies.y * (1.2 + 2.0 * air * hidden) < hidden) { if (l > 0) { l--; continue; } met.sure = 0.8 * free; met.over = 4.0; break; } // it comes out from behind one thing and is behind another: that it has met on the way
      if (meets <= next) { met.sure = 0.9 * free; u = meets; look = gone; break; } u = next; l = min(l + 1, 5);
    } else {
      let first = (k0 - lies.z) * falls; let last = (k0 - lies.y) * falls; let reach = thick * u; let small = l == 0 || room.y * one <= reach; // no closer than its own thickness
      if (small && high * (1.04 + air * lies.z) < lies.z) { u = next; } // it passes behind the nearest, and there is more
      else if (small || (away && last - first < max(1.5 * one, reach) && last > u - one)) { met.sure = 1.0; if (away) { u = clamp(first, u - reach, next + reach); } break; }
      else { l--; wait = 1; if (away) { u = clamp((k0 - lies.z) / (k0 - k1 + sink), u, next); } } // nothing is nearer than the nearest
    }
    if (u >= end) { // it leaves the picture above or below. What stands at the rim goes on beyond it, one may guess, for a while
      if (end < 1.0 && away && hidden == 0.0) {
        let kr = nearnessSeen(root + way * end); let there = (k0 - kr) * falls;
        if (kr > 0.0 && there < 1.0 && there > end) { met.over = (there - end) / one; met.sure = free * exp(-met.over * 4.0 / size.y); u = there; }
      } break;
    }
  }
  if (away && met.sure == 1.0 && thick * u < one) { // what it has met is flat there, most likely: two looks tell where it goes through
    let f0 = mix(k0, k1, u) - nearnessSeen(root + way * u); let f1 = mix(k0, k1, u + one) - nearnessSeen(root + way * (u + one)); let on = f0 / max(f0 - f1, 1e-9); if (abs(on) < 2.0) { u += on * one; }
  }
  let q = u / b.w; met.run = till * q / max((1.0 - u) * k0 + select(q, 0.0, away), 1e-6); let p = root + way * min(select(u, look, look >= 0.0), end); let x = clamp(p.x, 1.0, size.x - 1.0); let off = (p.x - x) / aside.x; met.sure *= max(1.0 - off * off, 0.0); met.at = vec2f(x, p.y) + 0.25; met.step = way * one; return met;
}
/// Who has moved since the last picture (render/moved.ts) and holds this place, or stands in the way of a ray from it: a number, the nearest first; -1 if nobody.
fn whoMoved(at: vec3f, dir: vec3f) -> i32 {
  var who = -1; var near = 1e9; for (var i = 0; i < 8; i++) { let c = g.moved[i * 2]; if (c.w <= 0.0) { break; } let k = 1.0 / vec3f(c.w, g.moved[i * 2 + 1].w, c.w); let p = (at - c.xyz) * k; let d = dir * k; let t = max(-dot(p, d) / dot(d, d), 0.0); let q = p + d * t; if (dot(q, q) < 1.0 && t < near) { near = t; who = i; } } return who;
}
/// What is seen in a surface that faces n, as far as the last picture shows it: its light times the share of the mirror image that it fills (rgb), and that share (a). flat: where the surface faces without its dents.
/// The rougher the surface, the more an image is drawn out towards the eye, as lamps are on a wet road, and the softer it is to its sides. Four neighbours look at other parts of that and share what they find.
fn mirrored(at: vec3f, view: vec3f, n: vec3f, flat: vec3f, rough: f32, open: f32, px: vec2f) -> vec4f {
  let nx = dpdx(n); let ny = dpdy(n); let rougher = pow(min(pow4(rough) + 0.5 * (dot(nx, nx) + dot(ny, ny)), max(pow4(rough), 0.026)), 0.25); // dents finer than a pixel blur what they show
  var m = vec4f(0); let q = px % 2.0; let share = smoothstep(0.045, 0.08, rougher); let fine = (1.0 - smoothstep(0.38, 0.52, rough)) * g.mirrors;
  if (fine > 0.0) {
    // Which way its dents lean: a quarter of all leans for each of the four. On something rough other groups of four have others: with the same ones everywhere one would see four images with hard ends, one above the other.
    // On something wet or polished all have the same, for there a lamp is a thin streak: it would fall to bits if every group found it or missed it by itself.
    let nv = saturate(dot(n, view)); let a = rougher * rougher * share; let apiece = smoothstep(0.2, 0.34, rough); let own = floor(px * 0.5); let t = (2.0 * q.x + q.y + 0.5 + 0.7 * apiece * (grains(own) - 0.5)) * 0.5 - 1.0; let b = 2.0 * fract(q.x * 0.5 + q.y * 0.25 + 0.25 * grains(own.yx + 31.0)) - 1.0;
    let tall = a * select(1.15, 3.0, abs(t) > 0.5); let lean = a * t * inverseSqrt(1.0 - t * t); let aside = a * 0.45 * apiece * b * inverseSqrt(1.12 - b * b); let along = normalize(view - n * nv + vec3f(1e-4, 0, 0));
    var dir = reflect(-view, normalize(n + along * lean + cross(n, along) * aside)); let up = dot(dir, flat); dir = normalize(dir + flat * (max(abs(up), 0.02) - up)); // never into the surface itself
    // Somebody who moves is looked for where they were in the last picture, with this ray moved there too; after that comes what stands still, without them
    let who = whoMoved(at, dir); var root = at; var past = 0.0; var met = Met(); var k = vec3f(1); var old = vec3f(0); if (who >= 0) { let c = g.moved[who * 2]; let by = g.moved[who * 2 + 1]; k = 1.0 / vec3f(c.w, by.w, c.w); old = c.xyz - by.xyz; root -= by.xyz; }
    for (var i = select(1, 0, who >= 0); i < 2; i++) {
      met = metAlong(root, dir, flat, tall * 0.5, smoothstep(0.45, 0.85, open)); let p = (root + dir * met.run - old) * k; let them = who >= 0 && dot(p, p) < 1.2; if (i == 0) { if (them && met.sure > 0.0) { break; } root = at; let o = (at - old) * k; let d = dir * k; let e = dot(o, d); let f = dot(o, o) - 1.0; if (f < 0.0) { past = (sqrt(e * e - dot(d, d) * f) - e) / dot(d, d); root += dir * past; } } else if (them) { met.sure = 0.0; }
    }
    if (met.sure > 0.0) {
      let hit = root + dir * met.run; let scale = (met.run + past) / max((g.before * vec4f(hit, 1)).w, 0.05) * g.proj[1][1] * g.size.y * 0.25; let wide = max(a * 1.2 * nv * scale, 1.0); let high = tall * scale;
      // some looks up and down where it arrives, a little to the left and to the right in turns: what is drawn out as high as a lamp's light on a wet road is not as wide
      let looks = select(clamp(ceil(high / wide), 2.0, 8.0), 1.0, high < 1.2); let apart = high / looks; let level = log2(max(max(wide, apart) * (select(0.6, 1.0, looks < 1.5) + 0.3 * apiece) + met.over * 0.25, 1.0)); let beside = vec2f(-met.step.y, met.step.x) * wide * 0.4;
      for (var i = 0.5; i < looks; i += 1.0) { m += squareSeen(met.at + met.step * (apart * i - high * 0.5) + beside * select(-1.0, 1.0, fract(i * 0.5) < 0.5) * select(1.0, 0.0, looks < 1.5), level); } m /= looks;
      let haze = airAt(hit, g.eye); let clear = min((1.0 - airAmount(hit, at)) / max(1.0 - haze.a, 0.02), 6.0); m = vec4f(max(m.rgb * clear + haze.rgb * m.a * (1.0 - clear), vec3f(0)), m.a) * (met.sure * fine); // the air between that thing and this surface, not between it and the eye
    }
  }
  let x = m - dpdxFine(m) * (q.x - 0.5); return mix(m, x - dpdyFine(x) * (q.y - 0.5), share);
}
#endif
`)

// ---- what lies behind, for water, glass and effects ----
part('behind', /* wgsl */`
#include globals
/// Metres straight ahead to what a depth says.
fn metres(d: f32) -> f32 { return select(g.lens.z + d * g.lens.w, g.lens.x / (d + g.lens.y), g.lens.x != 0.0); }
/// The same at a place on the screen (0..1): in a mirror the view begins at the glass, however much that is turned, and one depth means more metres here than there.
fn metresAt(d: f32, uv: vec2f) -> f32 { return select(metres(d), g.lens.x / max(d + g.lens.y + dot(g.lens.zw, uv), g.lens.x / g.nearFar.y), g.lens.x != 0.0); }
/// The solid picture behind a place on the screen (0..1), and how far away it is.
fn behindColor(uv: vec2f) -> vec3f { return textureSampleLevel(sceneColor, soft, min(max(uv, vec2f(0)) * g.part.xy, g.part.zw), 0).rgb; }
fn behindDepth(uv: vec2f) -> f32 { let at = vec2i(clamp(uv, vec2f(0), vec2f(0.99999)) * vec2f(textureDimensions(sceneDepth)));
#if GL
  return metresAt(textureLoad(sceneDepth, at, 0).r, uv);
#else
  return metresAt(textureLoad(sceneDepth, at, 0), uv);
#endif
}
/// Where on the screen a pixel is, 0..1 from the top left.
fn screenUv(clip: vec4f) -> vec2f { return clip.xy * g.texel; }
/// The place in the world that is seen behind this pixel. at: any place on the same line of sight, such as the thing's own here.
fn behindPlace(clip: vec4f, at: vec3f) -> vec3f { let z = behindDepth(screenUv(clip)); let far = dot(at - g.eye, g.look); return select(at + g.look * (z - far), g.eye + (at - g.eye) * (z / far), g.persp > 0.5); }
/// For a flat mark on the ground, drawn without a depth test: how many metres that place stands out from it. n: where the mark faces. Feet and walls cover it, bumps of the ground do not.
fn standsOut(clip: vec4f, at: vec3f, n: vec3f) -> f32 { return dot(behindPlace(clip, at) - at, n); }
`)

// ---- bodies one looks through, and outlines ----
part('glass', /* wgsl */`
#include behind
/// How near such a body is at a pixel, from 0 near to 1 far; 1 where there is none. Wants uniforms: { glassDepth: GLASS } or SHAPES (render/pipeline.ts).
fn glassAt(px: vec2i) -> f32 { let at = clamp(px, vec2i(0), vec2i(textureDimensions(glassDepth)) - 1);
#if GL
  return textureLoad(glassDepth, at, 0).r;
#else
  return textureLoad(glassDepth, at, 0);
#endif
}
/// Is this the side of it that faces the eye? Whatever else is there would show through: an arm behind the chest, a shirt under a coat.
fn outermost(clip: vec4f) -> bool { return clip.z >= 1.0 - glassAt(vec2i(clip.xy)) - 1e-6; }
`)
