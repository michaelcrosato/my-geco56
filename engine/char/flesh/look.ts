// What the bodies of a game's own look like: one material for all of them. Every corner says what it is made of; weave, grain, scales, patterns
// and the painted eye are worked out for each pixel from its place on the body, so that they are sharp however near one comes and need no
// pictures. Whatever is finer than a pixel fades out before it flickers.
import { MeshStandardMaterial } from 'three'
import { hook, type Hook } from '../../gpu/shader'

/** Surfaces by name: the number the shader knows them by, how rough and how metallic they are. */
export const STUFF: Record<string, { id: number; rough: number; metal: number; glow?: number }> = {
  plain: { id: 0, rough: 0.7, metal: 0 }, eye: { id: 1, rough: 0.12, metal: 0 }, skin: { id: 2, rough: 0.5, metal: 0 }, cloth: { id: 3, rough: 0.92, metal: 0 }, wool: { id: 4, rough: 1, metal: 0 }, leather: { id: 5, rough: 0.52, metal: 0 }, hair: { id: 6, rough: 0.55, metal: 0 }, fur: { id: 7, rough: 0.95, metal: 0 },
  scales: { id: 8, rough: 0.42, metal: 0 }, stone: { id: 9, rough: 0.95, metal: 0 }, wood: { id: 10, rough: 0.8, metal: 0 }, metal: { id: 11, rough: 0.34, metal: 1 }, wet: { id: 12, rough: 0.2, metal: 0 }, silk: { id: 13, rough: 0.42, metal: 0 }, rubber: { id: 14, rough: 0.3, metal: 0 }, straw: { id: 15, rough: 0.85, metal: 0 }, glow: { id: 0, rough: 0.6, metal: 0, glow: 1.6 },
}
/** Patterns of cloth by name. */
export const PATTERNS: Record<string, number> = { stripes: 1, hoops: 2, checks: 3, tartan: 4, dots: 5, diamonds: 6, patches: 7 }

const DEFS = /* wgsl */`
#include noise, bump, nearer
/// Metres that a corner counts as nearer than it is: see nearly() in knit.ts.
var<private> fNear: f32;
/// What the pixel is made of, for all that comes after its surface.
var<private> fStuff: i32;
/// How much of a band of a pattern covers this pixel: x in repeats, on for a share of each. w: repeats that a pixel covers.
fn bandAt(x: f32, share: f32, w: f32) -> f32 { let d = abs(fract(x) - 0.5) - share * 0.5; return mix(saturate(0.5 - d / max(w, 1e-4)), share, saturate(w * 1.6 - 0.4)); }
/// Patterns of cloth. q: repeats along the limb and round it. The answer says how much of the second colour is there.
fn printed(kind: i32, q: vec2f, w: vec2f) -> f32 {
  switch kind {
    case 1: { return bandAt(q.y, 0.5, w.y); } case 2: { return bandAt(q.x, 0.5, w.x); }
    case 3: { return 0.5 * bandAt(q.x, 0.5, w.x) + 0.5 * bandAt(q.y, 0.5, w.y); }
    case 4: { let a = max(bandAt(q.x, 0.3, w.x) * 0.55, bandAt(q.x + 0.5, 0.05, w.x)); let b = max(bandAt(q.y, 0.3, w.y) * 0.55, bandAt(q.y + 0.5, 0.05, w.y)); return saturate(0.62 * (a + b)); }
    case 5: { let row = floor(q.x * 1.15); let c = fract(vec2f(q.x * 1.15, q.y + 0.5 * (row - 2.0 * floor(row * 0.5)))) - 0.5; let e = max(w.x, w.y); return mix(saturate(0.5 - (length(c) - 0.27) / max(e, 1e-4)), 0.23, saturate(e * 1.6 - 0.4)); }
    case 6: { let c = abs(fract(q) - 0.5); let e = 2.0 * max(w.x, w.y); return mix(saturate(0.5 - (c.x + c.y - 0.5) / max(e, 1e-4)), 0.5, saturate(e * 1.6 - 0.4)); }
    default: { let c = q * 0.62 + 0.35 * vec2f(noise2(q * 0.9), noise2(q * 0.9 + 7.0)); return step(0.5, hash21(floor(c))) * (1.0 - 0.45 * smoothstep(0.06, 0.02, min(min(fract(c).x, fract(c).y), min(1.0 - fract(c).x, 1.0 - fract(c).y)))); }
  }
}
/// An eye seen from its front: at runs from -1 to 1, wide says how large the iris is.
fn eyeAt(at: vec2f, back: f32, white: vec3f, iris: vec3f, wide: f32, pupil: i32) -> vec3f {
  let r = length(at); let a = atan2(at.y, at.x); let aa = max(fwidth(r), 1e-4) * 0.9; let e = aa / wide;
  var c = white * mix(1.0, 0.72, smoothstep(0.55, 1.0, r)); c = mix(c, c * vec3f(1.0, 0.8, 0.76), smoothstep(0.62, 0.98, r) * 0.55); c *= 0.7 + 0.3 * smoothstep(0.62, 0.12, at.y); // the lid throws its shadow
  let q = r / wide; let fibre = 0.5 + 0.5 * sin(a * 23.0 + 3.0 * sin(a * 7.0)); var i = iris * mix(1.15, 0.5, smoothstep(0.5, 1.0, q)); i *= 0.86 + 0.28 * fibre * smoothstep(0.35, 0.7, q) * smoothstep(1.0, 0.75, q); i *= 0.62 + 0.38 * smoothstep(0.6, -0.1, at.y / wide);
  i = mix(i, iris * 1.9 + 0.03, 0.75 * smoothstep(0.15, -0.8, at.y / wide) * smoothstep(1.0, 0.6, q) * smoothstep(0.3, 0.6, q)); // light gathers in its lower half
  var p = q; if (pupil == 1) { p = length(at * vec2f(2.7, 0.62)) / wide; } else if (pupil == 2) { p = length(at * vec2f(0.62, 2.3)) / wide; }
  i = mix(vec3f(0.006), i, smoothstep(0.42 - e, 0.46 + e, p)); c = mix(c, i, 1.0 - smoothstep(1.0 - e, 1.0 + e * 1.6 + 0.03, q)); c *= mix(1.0, 0.62, smoothstep(0.88, 1.0, q) * (1.0 - smoothstep(1.0, 1.1, q))); return mix(c, white * 0.5, back);
}`
const FLESH: Hook = {
  name: 'flesh', alike: true, flags: { PEOPLE: 1 }, attrs: 'gMat: vec4f,\naLie: vec4f,\naDye: vec4f', vary: 'made: vec4f,\nlie: vec4f,\ndye: vec4f,\nrest: vec3f', defs: DEFS,
  vertex: /* wgsl */`v.made = in.gMat; v.lie = in.aLie; v.dye = in.aDye; v.rest = in.position;
#if COLOR == 4 // in crowds these four numbers mean something else
    let x = 1.0 - in.color.a; fNear = select((x - 0.5) * 0.5, x * -0.5, x <= 0.5); c.a = o.color.a;
#endif`,
  clip: '#if SKIN\n    if (abs(fNear) > 1e-4) { v.clip = nearer(v.clip, v.at, fNear * length(B.a.xyz)); }\n#endif',
  surface: /* wgsl */`
    let kind = i32(v.made.w * 255.0 + 0.5); let stuff = kind & 15; let pattern = kind >> 4u; let dye = v.dye.rgb * v.dye.rgb; let p = v.rest; let much = select(v.dye.a, 1.0, pattern > 0); let print = v.dye.a * 0.5 /* metres of a repeat of a pattern */; fStuff = stuff; s.rough = v.made.x; s.metal = v.made.y; s.glow = s.albedo * v.made.z * 4.0;
    let turnsA = fwidth(v.lie.y); let turnsB = fwidth(v.lie.z); let turn = select(v.lie.y, v.lie.z, turnsB < turnsA * 0.5); let count = round(v.lie.w * 255.99); let along = v.lie.x * select(4.0, 64.0, pattern > 0);
    let px = spot.perPixel; let fine = saturate(0.0009 / px - 0.5); let mid = saturate(0.005 / px - 0.6); // how much of what is a millimetre, and what is four of them wide, can still be seen
    if (pattern > 0) { let q = vec2f(along, turn * count); let k = printed(pattern, q, vec2f(fwidth(along), min(turnsA, turnsB) * count)) * much; s.albedo = mix(s.albedo, s.albedo / max(lum(s.albedo), 0.03) * 0.0 + dye * (0.75 + 0.25 * lum(s.albedo) / max(lum(s.albedo), 0.2)), k); }
    spot.shadeAt += spot.flat * 0.012 + g.sunDir * 0.024; // what throws his shadow is made of fewer corners: cloth would lie in the shade of itself here and there
    var h = 0.0; // metres that the surface stands up
    switch stuff {
      case 1: { let e = eyeAt(v.lie.yz, step(0.98, v.lie.x), s.albedo, dye, much, i32(count)); s.albedo = e; s.glow = e * v.made.z * 4.0; }
      case 2: { let n = noise3(p * 34.0); s.albedo *= 0.965 + 0.07 * n; let pore = noise3(p * 900.0); h = pore * 0.00006 * fine; s.rough += (pore - 0.5) * 0.12 * fine;
        if (much > 0.0) { let c = p * 210.0; let i = floor(c); let d = length(fract(c) - 0.5 - 0.3 * (hash33(i) - 0.5)); let big = 0.16 + 0.2 * hash31(i + 3.0); s.albedo = mix(s.albedo, dye, much * step(0.58, hash31(i)) * smoothstep(big, big * 0.55, d) * saturate(0.0035 / px)); } }
      case 3, 13: { let n = noise3(p * 21.0) * 0.6 + noise3(p * 63.0) * 0.4; s.albedo *= 0.93 + 0.14 * n; let a = abs(spot.flat); var q = p.xy; if (a.y > max(a.x, a.z)) { q = p.xz; } else if (a.x > a.z) { q = p.zy; } let w = sin(q.x * 2100.0) * sin(q.y * 2100.0); s.albedo *= 1.0 + 0.1 * w * fine; h = w * 0.00016 * fine; if (stuff == 3) { s.sheen = 0.25; } else { s.sheen = 0.5; s.albedo *= 1.05; } }
      case 4: { let rows = select(1.0, print, pattern > 0) * 118.0; let round_ = select(max(count, 24.0), count * max(1.0, round(print / 0.0095)), pattern > 0); let q = vec2f(along * rows, turn * round_); let c = fract(q.y); let e = q.x + abs(c - 0.5) * 1.1; let st = (0.5 + 0.5 * cos(e * 6.2832)) * sin(c * PI); let see = saturate((0.5 - max(fwidth(along) * rows, min(turnsA, turnsB) * round_)) * 4.0); /* stitches of less than four pixels fade: they would shimmer */ if (count > 0.0) { h = st * 0.0022 * see; s.albedo *= mix(0.87, 0.72 + 0.42 * st, see); } else { let n = noise3(p * 260.0); h = n * 0.0011 * mid; s.albedo *= 0.86 + 0.26 * n; } s.albedo *= 0.94 + 0.12 * noise3(p * 90.0); s.sheen = 0.5; }
      case 5: { let n = noise3(p * 190.0); let c = noise3(p * 46.0); let worn = noise3(p * 17.0); s.albedo *= 0.8 + 0.32 * worn + 0.12 * (n - 0.5) * mid; s.rough += 0.22 * (0.5 - c); h = (abs(n - 0.5) * 0.0011 + c * 0.0009) * mid; }
      case 6: { let q = select(abs(v.lie.y), 0.5 - abs(v.lie.z), turnsB < turnsA * 0.5) * 30.0; let l = along * 5.0; /* alike on both sides, so that no seam shows behind */  let a = noise2(vec2f(q, l)); let b = noise2(vec2f(q * 2.3 + 9.0, l * 1.7)); let see = saturate(0.0034 / px - 0.5); s.albedo *= mix(1.0, 0.7 + 0.42 * a + 0.18 * b, 0.3 + 0.7 * see); h = a * 0.0012 * saturate(0.0024 / px - 0.6); s.rough = 0.62; }
      case 7: { let n = noise3(p * vec3f(330.0, 120.0, 330.0)); let c = noise3(p * 60.0); s.albedo *= mix(0.96, 0.66 + 0.42 * n, 0.4 + 0.6 * mid) * (0.86 + 0.28 * c); h = (n * 0.0016 + c * 0.002) * mid; s.sheen = 1.0; }
      case 8: { let a = abs(spot.flat); var q = p.xy; if (a.x > max(a.y, a.z)) { q = p.zy; } else if (a.y > a.z) { q = p.xz; } q *= vec2f(62.0, 62.0); let row = floor(q.y); q.x += 0.5 * (row - 2.0 * floor(row * 0.5)); let c = vec2f(fract(q.x) - 0.5, fract(q.y)); let d = length(vec2f(c.x, max(0.0, c.y - 0.0) * 0.62 - 0.12)); let edge = smoothstep(0.62, 0.38, d); let see = saturate(0.006 / px); s.albedo *= mix(0.9, (0.62 + 0.46 * edge) * (0.86 + 0.28 * hash21(floor(q))), see); h = edge * 0.0016 * see; s.rough = 0.38; }
      case 9: { let n = fbm3(p * 11.0, 4); let g1 = noise3(p * 160.0); let c = abs(noise3(p * 6.5 + 3.0) - 0.5); let crack = smoothstep(0.022, 0.004, c * (0.7 + 0.6 * n)); s.albedo *= (0.62 + 0.72 * n) * (0.9 + 0.2 * g1) * (1.0 - 0.62 * crack); h = n * 0.012 + g1 * 0.0012 * mid - crack * 0.006; if (much > 0.0) { let m = smoothstep(0.42, 0.6, fbm3(p * 7.0 + 5.0, 3) + 0.34 * saturate(s.normal.y) - 0.1) * much; s.albedo = mix(s.albedo, dye * (0.6 + 0.8 * noise3(p * 120.0)), m); h += m * 0.006 * noise3(p * 90.0); } }
      case 10: { let a = abs(spot.flat); let l = select(p.x + p.z, p.x, a.z > a.x); let r = noise2(vec2f(l * 46.0, p.y * 3.4)); let g1 = noise2(vec2f(l * 260.0, p.y * 9.0)); s.albedo *= 0.62 + 0.5 * r + 0.24 * (g1 - 0.5) * mid; h = (r * 0.0012 + g1 * 0.0006) * mid; }
      case 11: { let n = noise3(p * 24.0); let g1 = noise3(p * vec3f(60.0, 520.0, 60.0)); let dirt = noise3(p * 13.0 + 2.0); s.rough += (n - 0.5) * 0.3 + (g1 - 0.5) * 0.16 * mid; s.albedo *= 0.82 + 0.26 * n - 0.12 * smoothstep(0.5, 0.75, dirt); h = n * 0.0016; }
      case 12: { let n = noise3(p * 26.0); let c = noise3(p * 110.0); s.albedo *= 0.8 + 0.4 * n; h = (c * 0.0014 + n * 0.002) * mid; s.rough += 0.25 * (n - 0.5); if (much > 0.0) { s.albedo = mix(s.albedo, dye * (0.8 + 0.4 * c), smoothstep(0.56, 0.62, noise3(p * 17.0 + 4.0)) * much); } }
      case 15: { let r = length(p.xz) + p.y * 1.0; let ring = r * 150.0; let row = floor(ring); let a = atan2(p.x, p.z) * 46.0 * (1.0 - 2.0 * (row - 2.0 * floor(row * 0.5))) + ring * 3.0; let w = (0.5 + 0.5 * cos((fract(ring) - 0.5) * 6.2832)) * (0.62 + 0.38 * sin(a)); let see = saturate(0.006 / px - 0.4); s.albedo *= mix(0.88, 0.6 + 0.55 * w, see) * (0.9 + 0.2 * noise3(p * 60.0)); h = w * 0.0016 * see; }
      default: { s.albedo *= 0.965 + 0.07 * noise3(p * 38.0); }
    }
    if (stuff == 7 && much > 0.0 && pattern == 0) { let c = p * 19.0; let i = floor(c); let d = length(fract(c) - 0.5 - 0.35 * (hash33(i) - 0.5)); s.albedo = mix(s.albedo, dye, much * smoothstep(0.4, 0.3, d + 0.1 * noise3(p * 90.0)) * step(0.42, hash31(i))); }
    if (h != 0.0) { s.normal = raised(s.normal, spot.flat, ax, ay, vec2f(dpdx(h), dpdy(h) * $UP)); }`,
  // Light goes a little way through skin: it is redder where it turns away from the light. Strands throw it back in a ring. An eye has a gleam that stays with whoever looks.
  lit: /* wgsl */`
    if (fStuff == 2) { let come = parts.dull / max(s.albedo, vec3f(0.04)); let full = max(lum(g.sunColor) * 0.3, 1e-4); color += parts.dull * vec3f(0.55, 0.06, -0.02) * saturate(1.0 - lum(come) / full) + s.albedo * vec3f(0.5, 0.16, 0.1) * parts.given * 0.12 * pow2(1.0 - saturate(dot(spot.view, s.normal))); }
    if (fStuff == 6) { let D = vec3f(0.06, -1.0, 0.09); let T = normalize(D - s.normal * (dot(D, s.normal) - 0.12)); let H = normalize(spot.view + g.sunDir); let th = dot(T, H); let ring = pow(max(1e-4, 1.0 - th * th), 48.0); color += (parts.dull * 1.5 + parts.given * 0.25) * ring * 0.9; } /* strands hang down on whatever they lie */
    if (fStuff == 1) { let r = reflect(-spot.view, s.normal); let up = normalize(g.toWorld[1].xyz * 0.75 + g.toWorld[0].xyz * -0.55 + spot.view * 0.75); color += vec3f(1.0) * g.white * smoothstep(0.93, 0.955, dot(r, up)) * 0.9; }`,
}
let shared: MeshStandardMaterial | undefined
/** One material for everybody. */
export function fleshMaterial() { if (!shared) { shared = hook(new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), FLESH); shared.name = 'flesh' } return shared }
