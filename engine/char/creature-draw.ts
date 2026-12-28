// Draws every creature of a scene in one draw call for each shape. What is known of a creature lies where the bones of everybody lie: colours and face first, then its bones.
// One material reads that and paints skin, eyes, lids and mouth, so all of them can blink and grin at once.
import { BatchedMesh, Color, Matrix4, MeshStandardMaterial, Scene, type BufferGeometry, type Material, type Object3D, type PerspectiveCamera } from 'three'
import type { Game } from '../game'
import type { Copy, Paint } from '../gpu/draw'
import { hook, type Hook } from '../gpu/shader'
import { part } from '../gpu/wgsl'
import { Pane } from '../gpu/pane'
import { nobody, type Body } from './creature-body'
import { PARAMS, SLOT } from './creature-slots'
import { HIDDEN } from './merge'
import type { PortraitOptions, Sitter } from './creature'
import type { CreatureKind } from './creature-kinds'

/** Creatures that may have real fur at one time, and its layers. */
export const FURRY = 6, SHELLS = 12

part('limbs', /* wgsl */`
#include object
/// Bends the corners of a creature with its bones, in its own space. first: where what is known of it begins.
struct Limb { a: vec4f, b: vec4f, c: vec4f }
fn limb(first: u32, which: vec4u, weight: vec4f) -> Limb {
  var r = Limb(vec4f(0), vec4f(0), vec4f(0)); for (var i = 0; i < 4; i++) { let t = weight[i]; if (t > 0.0) { let k = first + ${PARAMS}u + which[i] * 3u; r.a += bone(k) * t; r.b += bone(k + 1u) * t; r.c += bone(k + 2u) * t; } } return r;
}
fn moved(l: Limb, p: vec3f) -> vec3f { let q = vec4f(p, 1); return vec3f(dot(l.a, q), dot(l.b, q), dot(l.c, q)); }
fn turned(l: Limb, n: vec3f) -> vec3f { return normalize(vec3f(dot(cross(l.b.xyz, l.c.xyz), n), dot(cross(l.c.xyz, l.a.xyz), n), dot(cross(l.a.xyz, l.b.xyz), n))); }
`)
const PAINT = /* wgsl */`
#include limbs, maths
/// Where this creature begins in the list of bones, and what its paint says besides the colour.
var<private> mine: u32; var<private> hRough: f32; var<private> hMetal: f32; var<private> hAo: f32; var<private> hSheen: f32; var<private> hInner: f32; var<private> hSpec: f32; var<private> hGlow: vec3f;
fn row(i: i32) -> vec4f { return bone(mine + u32(i)); }
fn seed3(x: vec3f) -> f32 { let p = fract(x * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
fn grain3(x: vec3f) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(seed3(i), seed3(i + vec3f(1, 0, 0)), u.x), mix(seed3(i + vec3f(0, 1, 0)), seed3(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(seed3(i + vec3f(0, 0, 1)), seed3(i + vec3f(1, 0, 1)), u.x), mix(seed3(i + vec3f(0, 1, 1)), seed3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
fn edge(d: f32, least: f32) -> f32 { let w = max(fwidth(d) * 0.75, least); return smoothstep(-w, w, d); }

/// An eye. e runs -1..1 across it, side is 0 for the creature's left and 1 for its right.
fn paintEye(e: vec2f, side: f32) -> vec3f {
  let look = row(${SLOT.look}); let lids = row(${SLOT.lids}); let iris = row(${SLOT.iris}); let white = row(${SLOT.white}); let dark = row(${SLOT.pupil}); let lid = row(${SLOT.lid}); let gaze = look.xy;
  let style = row(${SLOT.hat}).w; let shine = row(${SLOT.hat2}).w; let left = side < 0.5; let open = select(look.w, look.z, left); let out1 = select(-e.x, e.x, left); let mode = lids.w; let aa = max(fwidth(e.y), fwidth(e.x)) * 0.8 + 0.004; let x2 = e.x * e.x; let r = length(e);
  var col: vec3f; hRough = 0.16; hSpec = 0.55;
  if (mode > 1.5) { // not an eye for the moment: a sign
    var on = 0.0; var ink = dark.rgb; col = select(white.rgb, mix(lid.rgb, vec3f(1), 0.75), style < 0.5 || style > 2.5);
    if (mode < 2.5) { let a = atan2(e.y, e.x) + select(-1.0, 1.0, left) * g.time * 5.0; let s = abs(fract(a / 6.2832 + r * 2.1) - 0.5) * 0.48; on = (1.0 - smoothstep(0.085, 0.085 + aa, s / 1.6)) * (1.0 - smoothstep(0.86, 0.9, r)); }
    else if (mode < 3.5) { let q = abs(vec2f(e.x + e.y, e.x - e.y)) * 0.7071; on = (1.0 - smoothstep(0.15, 0.15 + aa, min(q.x, q.y))) * (1.0 - smoothstep(0.7, 0.7 + aa, max(q.x, q.y))); col = lid.rgb; hRough = 0.6; }
    else if (mode < 4.5) { let x = abs(e.x) * 1.12; let h = length(vec2f(x, e.y * 1.1 + 0.22 - 0.62 * sqrt(x))) - 0.66; on = 1.0 - smoothstep(0.0, aa * 1.5, h); col = lid.rgb; let hl = length((e - vec2f(-0.34, 0.34)) * vec2f(1, 1.3)); ink = mix(vec3f(0.95, 0.08, 0.2), vec3f(1), 1.0 - smoothstep(0.16, 0.16 + aa, hl)); }
    else { let a = abs(wrap(atan2(e.x, e.y) + 0.6283, 1.2566) - 0.6283) / 0.6283; on = 1.0 - smoothstep(0.0, aa * 1.5, r - mix(0.95, 0.42, pow(a, 0.7))); ink = vec3f(1, 0.75, 0.1); col = lid.rgb; }
    if (style > 2.5) { col = dark.rgb; if (mode < 3.5) { ink = iris.rgb; } hGlow += ink * on * 1.2; hRough = 0.08; hSpec = 1.0; }
    return mix(col, ink, on);
  }
  if (style < 0.5) { // glossy beads: dark, lit from below with the iris colour
    let low = smoothstep(0.15, -0.95, e.y + 0.55 * x2) * (1.0 - smoothstep(0.72, 0.98, r)); col = mix(dark.rgb, iris.rgb, low * iris.w);
    let h = e - vec2f(-0.3, 0.36) - gaze * 0.18; let a = 1.0 - smoothstep(1.0 - aa * 3.0, 1.0, length(h / vec2f(0.3, 0.34))); let b = 0.75 * (1.0 - smoothstep(1.0 - aa * 6.0, 1.0, length((e - vec2f(0.32, -0.42) - gaze * 0.1) / 0.15))); col = mix(col, vec3f(1.25), max(a, b) * shine);
  } else if (style < 1.5) { // white, iris and pupil
    col = white.rgb * mix(1.0, 0.72, smoothstep(0.1, 1.0, e.y)); let q = e - vec2f(gaze.x * 0.46 + select(0.07, -0.07, left), gaze.y * 0.4); let ir = iris.w; let d = length(q) / ir;
    var i = mix(iris.rgb * 0.5, iris.rgb * 1.35, smoothstep(0.55, -0.75, q.y / ir)); i = mix(i, iris.rgb * 0.22, smoothstep(0.74, 0.92, d)); col = mix(col, i, 1.0 - smoothstep(1.0 - aa / ir, 1.0 + aa / ir, d));
    let p = length(q / vec2f(dark.w, 1)) / (white.w * lids.z); col = mix(col, dark.rgb, 1.0 - smoothstep(1.0 - aa * 3.0, 1.0 + aa, p));
    let a = 1.0 - smoothstep(1.0 - aa * 4.0, 1.0, length((q - vec2f(-0.36, 0.38) * ir) / (vec2f(0.34, 0.38) * ir))); let b = 0.7 * (1.0 - smoothstep(1.0 - aa * 6.0, 1.0, length((q - vec2f(0.36, -0.4) * ir) / (0.17 * ir)))); col = mix(col, vec3f(1.25), max(a, b) * shine);
    col = mix(col, dark.rgb, smoothstep(0.88, 0.96, r) * lid.w);
  } else if (style < 2.5) { // burning: brightest in the middle
    let d = length((e - gaze * 0.25) / vec2f(iris.w, 1)); col = mix(iris.rgb * 0.35, iris.rgb, 1.0 - smoothstep(0.35, 1.0, d)); hGlow += (iris.rgb * 1.8 + 0.5 * (1.0 - smoothstep(0.0, 0.5, d))) * (1.0 - smoothstep(0.55, 1.0, d)) * shine; hRough = 0.5; hSpec = 0.2;
  } else { // a lit screen: bars that shrink to a line, arches when happy
    hRough = 0.08; hSpec = 1.0; let q = e - gaze * 0.22; let high = mix(0.09, iris.w, open); let round = 0.16 * min(1.0, high * 4.0); var d = length(max(abs(q) - vec2f(0.46, high) + round, vec2f(0))) - round;
    if (mode > 0.5) { d = max(abs(q.y - 0.24 + 1.1 * q.x * q.x) * 0.85 - 0.13, abs(q.x) - 0.52); }
    let on = (1.0 - smoothstep(-aa, aa, d)) * select(1.0, smoothstep(-aa, aa, lids.x * out1 * 0.95 + 0.42 - e.y), abs(lids.x) > 0.04); hGlow += iris.rgb * on * 1.7 * shine * (0.82 + 0.18 * step(0.35, fract(e.y * 9.0))); return mix(dark.rgb, iris.rgb, on);
  }
  // Lids: the upper one falls, the lower one rises with a smile.
  var top = mix(-0.34 + 0.34 * x2, 1.2 - 0.12 * x2, open) + lids.x * out1 * 0.85 - 0.42 * abs(lids.x); var low = mix(-1.3, 0.12 - 0.5 * x2, lids.y); var line = 0.1; if (mode > 0.5) { top = 0.3 - 0.8 * x2; low = top; line = 0.17; }
  let seen = smoothstep(-aa, aa, min(top - e.y, e.y - low)); let shut = 1.0 - smoothstep(0.02, 0.22, top - low); let under = e.y < low;
  let lash = (1.0 - smoothstep(line - aa, line + aa, abs(e.y - select(top, low, under)) * 0.86)) * (1.0 - smoothstep(0.72, 0.9, abs(e.x) * mix(1.0, 0.98, shut) + 0.04));
  if (top < 1.0 - 0.1 * x2 || lids.y > 0.35) { col *= 0.62 + 0.38 * smoothstep(0.0, 0.5, top - e.y); }
  let cover = mix(lid.rgb * select(1.0, 1.03, under), row(${SLOT.lash}).rgb, lash * select(0.85, 1.0, mode > 0.5 || shut > 0.5)); hRough = mix(0.6, hRough, seen); hSpec = mix(0.8, hSpec, seen); return mix(cover, col, seen);
}
/// Smiles, frowns and open mouths, straight on the skin.
fn paintMouth(p: vec3f, skin: vec3f) -> vec3f {
  let k = row(${SLOT.mouth}); let q = vec2f(p.x, p.y - k.x) / k.z; let aa = fwidth(q.y) * 0.8 + 0.004; if (k.w < 0.5 || p.z < k.y || abs(q.x) > 1.35 || abs(q.y) > 2.6) { return skin; }
  let j = row(${SLOT.jaw}); let x = abs(q.x); let t = min(x, 1.0); let open = j.x; let kind = k.w; var up: f32;
  if (kind < 1.5) { up = j.y * 0.55 * (t * t - 0.35); }
  else if (kind < 2.5) { up = -0.34 * pow(abs(sin(t * PI)), 0.8) + j.y * 0.32 * t * t; }
  else if (kind < 3.5) { up = j.y * 0.4 * (t * t - 0.35) + 0.13 * (abs(fract(q.x * 2.5 + 0.25) - 0.5) * 4.0 - 1.0) * (1.0 - open); }
  else { up = 0.32 * sqrt(max(0.0, 1.0 - t * t)) * (0.45 + open); }
  let deep = select(open * 1.35, 0.64 * (0.45 + open) + open * 0.5, kind > 3.5); let lo = up - deep * pow(max(0.0, 1.0 - t * t), 0.55); let inside = smoothstep(-aa, aa, min(up - q.y, q.y - lo)) * step(x, 1.0) * smoothstep(0.0, 0.05, deep);
  let along = min(abs(q.y - up), select(9.0, abs(q.y - lo), deep > 0.02)) * select(0.8, 0.92, kind < 1.5); let line = 1.0 - smoothstep(0.085 - aa, 0.085 + aa, select(length(vec2f(x - 1.0, q.y - up)), along, x < 1.0) * (1.0 + 0.25 * t));
  var c = mix(vec3f(0.16, 0.012, 0.02), vec3f(0.42, 0.03, 0.05), smoothstep(up, lo - 0.1, q.y)); c = mix(c, vec3f(0.9, 0.2, 0.24), 1.0 - smoothstep(0.92, 1.0, length((q - vec2f(0, lo - 0.05)) / vec2f(0.62, max(0.05, 0.42 * deep))))); // the tongue
  if (j.z > 0.5 && j.z < 1.5) { c = mix(c, vec3f(0.95, 0.94, 0.9), smoothstep(-aa, aa, q.y - (up - 0.26 * min(1.0, open * 3.0)))); }
  if (j.z > 1.5 && j.z < 2.5) { let f = 1.0 - abs(x - 0.52) / 0.17; c = mix(c, vec3f(0.97, 0.95, 0.88), smoothstep(-aa, aa, q.y - (up - 0.42 * f)) * step(0.0, f)); }
  if (j.z > 2.5) { let s = abs(fract(q.x * 3.0 + 0.5) - 0.5) * 2.0; let h = min(0.36, deep * 0.45); c = mix(c, vec3f(0.95, 0.92, 0.82), max(smoothstep(-aa, aa, q.y - (up - h * (1.0 - s))), smoothstep(-aa, aa, lo + h * s - q.y))); }
  let own = max(line, inside); hRough = mix(hRough, 0.35, inside); hAo = mix(hAo, 1.0, line); hSheen *= 1.0 - own; hInner *= 1.0 - own; return mix(mix(skin, c, inside), row(${SLOT.dark}).rgb, line);
}
/// How far a corner lies inside each of the four marks is in marks.
fn paintSkin(p: vec3f, marks: vec4f) -> vec3f {
  let a = row(0); let b = row(1); let c = row(2); let d = row(3); let skin = row(${SLOT.skin}); let blur = a.w; hRough = row(4).w; hMetal = row(5).w; hSheen = d.w; hInner = skin.y;
  var col = mix(a.rgb, row(i32(b.w)).rgb, edge(marks.w, blur)); col = mix(col, c.rgb, edge(marks.x, blur * 1.6)); col = mix(col, b.rgb, edge(marks.y, blur)); col = mix(col, row(${SLOT.inner}).rgb, edge(marks.z, blur));
  let t = smoothstep(0.0, 0.85, p.y / row(${SLOT.size}).x); col = mix(col * mix(vec3f(1), col + 0.12, 0.6), col * 1.03, mix(1.0, t, c.w)); // a little darker and richer towards the feet, as painters do
  let ch = row(${SLOT.cheek}); let cc = row(${SLOT.cheekColor}); if (cc.w > 0.0) { col = mix(col, cc.rgb, cc.w * smoothstep(ch.w, ch.w * 0.5, length((vec3f(abs(p.x), p.yz) - ch.xyz) * vec3f(0.86, 1.15, 0.86)))); }
  if (skin.w > 0.0) { let n = grain3(p * 95.0) * 0.6 + grain3(p * 210.0) * 0.4; col *= 1.0 + (n - 0.5) * 0.34 * skin.w; hAo *= 1.0 - (0.55 - n) * 0.35 * skin.w; }
  if (skin.x > 0.5) { let n = grain3(p * 9.0) * 0.6 + grain3(p * 27.0) * 0.4; let crack = 1.0 - smoothstep(0.012, 0.03, abs(grain3(p * 7.0 + 3.0) - 0.5)); col *= 0.72 + 0.56 * n; col = mix(col, col * 0.35, crack); hAo *= 1.0 - 0.5 * crack; hRough = 0.95; }
  col = paintMouth(p, col);
  // Brows show up when it is cross or sad: a stroke over each eye, low on the inside or on the outside.
  let mood = row(${SLOT.lids}).x; let show = smoothstep(0.12, 0.5, abs(mood)); let at = row(${SLOT.extra}); let q = (vec2f(abs(p.x), p.y) - vec2f(at.y, at.z + at.w * (1.6 - 0.28 * max(mood, 0.0)))) / at.w; let aa = fwidth(q.y) + 0.01;
  if (show > 0.0 && at.w > 0.0 && p.z > 0.0) { let h = clamp(q.x / 0.85, -1.0, 1.0); let far = length(vec2f(q.x - h * 0.85, q.y - mood * 0.42 * h + 0.12 * h * h)); let w = 0.2 - 0.05 * abs(h); col = mix(col, select(row(${SLOT.pupil}).rgb, row(${SLOT.lash}).rgb, dot(col, vec3f(0.3, 0.6, 0.1)) < 0.06), show * (1.0 - smoothstep(w - aa, w + aa, far))); }
  return col;
}
/// uv.x of a hard piece runs from its root to its tip.
fn paintHard(slot: i32, flavour: f32, along: f32) -> vec3f {
  let c = row(slot); hRough = 0.62;
  if (flavour < 0.5) { return c.rgb; } if (flavour < 1.5) { hRough = 0.2; return c.rgb; } if (flavour < 2.5) { hRough = 0.3; hMetal = 0.85; return c.rgb; } if (flavour < 3.5) { hGlow += c.rgb * row(${SLOT.glow}).w; return c.rgb; }
  if (flavour < 4.5) { hRough = 0.34; return c.rgb * mix(vec3f(0.62, 0.55, 0.5), vec3f(1.06), smoothstep(0.0, 0.75, along)); } if (flavour < 5.5) { hRough = 0.4; hSheen = 0.8; return c.rgb * mix(0.8, 1.12, smoothstep(0.1, 0.9, along)); } hRough = 0.08; return c.rgb;
}
/// Bubbles at three depths of a jelly, sliding as you look from elsewhere.
fn bubbles(at: vec3f, way: vec3f, rim: f32) -> f32 {
  var sum = 0.0; for (var i = 0; i < 3; i++) {
    let deep = f32(i); var q = at - way * (0.04 + 0.07 * deep); q.y -= g.time * (0.012 + 0.01 * deep); q *= 9.0 - deep * 1.7; let n = seed3(floor(q) * 1.31 + deep * 7.0); if (n <= 0.62) { continue; }
    let d = length(fract(q) - 0.5 - (vec3f(fract(n * 5.1), fract(n * 7.3), fract(n * 13.7)) - 0.5) * 0.45) / (0.09 + 0.15 * fract(n * 31.0)); sum += (1.0 - smoothstep(0.86, 1.0, d)) * (0.12 + 0.75 * smoothstep(0.55, 1.0, d)) * (1.0 - rim) * (1.0 - deep * 0.25);
  } return sum;
}`

/** The one material of all creatures. FUR: the same skin again and again, a little further out each time. */
const CREATURE: Hook = {
  name: 'creature', alike: true, flags: { PEOPLE: 1, NO_COVER: 1, FUR: 0 }, attrs: 'skinIndex: vec4u,\nskinWeight: vec4f,\naPaint: vec4f,\naPart: vec4f', vary: '@flat part: vec3f,\nmarks: vec4f,\n/// Its place in the creature at rest, and how much light gets there.\nrest: vec4f,\n/// Towards the eye, as the creature at rest sees it; and how far out in the fur.\nback: vec4f', defs: PAINT,
  vertex: /* wgsl */`
    let first = u32(o.more.y); let l = limb(first, in.skinIndex, in.skinWeight); p = moved(l, p);
#if !SHADOW
    n = turned(l, n); let part = round(in.aPart * 255.0); v.part = part.xyz; v.marks = in.aPaint; v.rest = vec4f(in.position, in.aPart.w);
#if FUR // round the eyes, nose and mouth and on fine parts it dives under the skin
    let out = f32(u32(o.more.z) % ${SHELLS}u + 1u) / ${SHELLS}.0; let len = select(max(0.0, bone(first + ${SLOT.extra}u).x * (1.0 - in.uv.x * 2.05)), 0.0, part.x > 0.5); v.back.w = select(-1.0, out, len > 0.0); p += n * select(-0.03, len * out, len > 0.0) - vec3f(0, 0.3 * len * out * out, 0); if (part.x > 0.5) { p = vec3f(0); }
#endif
    let x = vec3f(o.a.x, o.b.x, o.c.x); let y = vec3f(o.a.y, o.b.y, o.c.y); let z = vec3f(o.a.z, o.b.z, o.c.z); let far = g.eye - vec3f(o.a.w, o.b.w, o.c.w); let eye = vec3f(dot(x, far) / dot(x, x), dot(y, far) / dot(y, y), dot(z, far) / dot(z, z)) - p;
    v.back = vec4f(dot(vec3f(l.a.x, l.b.x, l.c.x), eye), dot(vec3f(l.a.y, l.b.y, l.c.y), eye), dot(vec3f(l.a.z, l.b.z, l.c.z), eye), v.back.w);
#endif`,
  surface: /* wgsl */`
#if FUR
    let strand = grain3(v.rest.xyz * 105.0) * 0.62 + grain3(v.rest.xyz * 231.0) * 0.38; let bar = mix(0.33, 0.78, v.back.w); let sharp = fwidth(strand) * 0.8 + 0.02; s.alpha = smoothstep(bar - sharp, bar + sharp, strand); if (v.back.w < 0.0 || v.marks.z > 0.0 || s.alpha < 0.05) { discard; }
#endif
    mine = u32(moreOf(v.id).y); hAo = v.rest.w; hSpec = 1.0; let e = uv * 2.0;
    if (v.part.x < 0.5) { s.albedo = paintSkin(v.rest.xyz, v.marks); if (row(${SLOT.skin}).x > 0.5) { flat = normalize(mix(flat, normalize(spot.slope), 0.85)); s.normal = flat; spot.flat = flat; } /* stone shows its facets */ } else if (v.part.x < 1.5) { s.albedo = paintEye(e, v.part.z); } else { s.albedo = paintHard(i32(v.part.y), v.part.z, e.x); }
#if FUR
    s.albedo *= mix(0.8, 1.14, v.back.w); hAo *= mix(0.75, 1.0, v.back.w);
#endif
    s.rough = hRough; s.metal = hMetal; s.glow = hGlow;`,
  // Light that belongs to the body: a soft edge for velvet and fur, sun shining through ears and jelly, a glowing heart.
  lit: /* wgsl */`
    let hc = s.albedo; let hv = spot.view; let hn = s.normal; let hs = g.sunDir; let given = parts.given * mix(hc * 0.35 + 0.1, vec3f(1), hAo) * mix(0.75, 1.0, hAo); let dull = parts.dull * mix(0.72, 1.0, hAo); let gleam = parts.gleam * (hAo * hAo * hSpec); let shiny = parts.shiny * hAo; color = given + dull + gleam + shiny + s.glow;
    let rim = 1.0 - saturate(dot(hv, hn)); let rim2 = rim * rim; color += (given + dull * 0.6) * hSheen * rim2 * (0.8 + rim); let skin = v.part.x < 0.5;
    if (skin) { color += hc * g.sunColor * (pow(saturate(0.5 - 0.5 * dot(hv, hs)), 3.0) * rim2 + 0.25 * saturate(-dot(hn, hs))) * 0.05 * (1.0 + hSheen); }
    if (hInner > 0.0) {
      let heart = row(${SLOT.glow}).rgb; let way = normalize(v.back.xyz); let top = row(${SLOT.size}).x; let high = v.rest.y / top; let here = 0.2 + 0.8 * saturate(dot(given, vec3f(1.7)) + 0.12 * dot(g.sunColor, vec3f(0.33))); let jelly = hInner > 0.75;
      let to = vec3f(0, top * 0.42, 0) - v.rest.xyz; let along = dot(to, way); let near = smoothstep(0.34, 0.0, sqrt(max(0.0, dot(to, to) - along * along)) / top); // how close the line of sight passes to the middle of the body
      if (jelly) { // deep in the middle, bright where the body is thin and where light gathers at the foot
        let pale = mix(hc, vec3f(1), 0.3 + 0.12 * smoothstep(0.2, 0.6, high)) * 1.18; let come = (given + dull * 0.3 * smoothstep(0.1, 0.5, dot(hn, hs))) / max(hc, vec3f(0.05)) + g.sunColor * 0.09 * (0.5 + 0.5 * dot(hn, hs));
        let thin = saturate(0.06 + 1.15 * rim2 + 0.75 * smoothstep(0.52, 0.02, high) + 0.35 * saturate(-dot(hn, hs))); let body = mix(hc * hc * 0.62 + hc * 0.1, mix(hc, pale, smoothstep(0.45, 1.0, thin)), smoothstep(0.0, 0.62, thin));
        color = body * mix(come * 0.85 + 0.12 * here, vec3f(0.66 * here), 0.8 * smoothstep(0.42, 0.12, high)) + (shiny + gleam) * 1.4 + pale * bubbles(v.rest.xyz, way, rim) * here;
      }
      color += here * heart * near * select(0.25, 0.16, jelly); if (!jelly) { color = mix(color, hc * (0.5 + 0.35 * here) + heart * (0.1 + 0.9 * rim2), 0.62) * mix(0.82, 1.0, smoothstep(0.0, 0.3, high)); }
    }
    let own = row(${SLOT.inner}).a; if (own > 0.0) { let least = min(hc.g, min(hc.r, hc.b)); color += hc * own * (0.5 + 1.8 * rim2) * (1.1 - 0.9 * max(hc.r, min(hc.g, hc.b) * 1.1) * step(0.6, least)); } // light of its own, most at the rim`,
}
const FUR: Hook = { ...CREATURE, name: 'creature fur', flags: { ...CREATURE.flags, FUR: 1, CUTS: 1 } }
const skinMaterial = (fur = false) => { const m = hook(new MeshStandardMaterial({ alphaToCoverage: fur, alphaTest: fur ? 0.5 : 0 /* where a pixel has one sample only */ }), fur ? FUR : CREATURE); m.name = fur ? 'fur' : 'creature'; return m }

/** Geometry of one creature at three levels of detail. ids: what is drawn of each, another one or nobody as long as it is still being grown. */
export interface Grown { ids: number[]; /** Those that are there. */ own: (number | undefined)[]; users: number; /** How many bones it has. */ bones: number; body: Body }
class Batch extends BatchedMesh { readonly each: Copy[] = [] }
/** More copies in the shapes of the herd, in another material: fur over whoever is near, players behind walls, somebody who has their picture taken. */
export class Twins extends Batch {
  used = 0
  constructor(readonly of: Batch, readonly most: number, m: Material, name: string) {
    super(most, 1, 1, m); this.name = name; this.frustumCulled = this.perObjectFrustumCulled = false; this.userData.noCollide = true; this.matrixAutoUpdate = false; this.visible = false
    ;(this as any)._instanceInfo = Array.from({ length: most }, () => ({ visible: false, active: true, geometryIndex: 0 })); this.share()
  }
  /** Takes over the herd's geometry, which moves when it grows. */
  share() { const me = this as any, h = this.of as any; this.geometry = h.geometry; me._geometryInfo = h._geometryInfo; me._geometryCount = h._geometryCount; me._geometryInitialized = true }
  begin() { this.used = 0 }
  /** One more copy of a creature, in a shape and at a place. */
  copy1(id: number, shape: number, m: Matrix4, paint?: Paint) { if (this.used >= this.most) return; const k = this.used++, x = (this as any)._instanceInfo[k], c = this.each[k] ??= {}; x.visible = true; x.geometryIndex = shape; c.bones = this.of.each[id].bones; c.paint = paint; this.setMatrixAt(k, m) }
  end() { for (let i = this.used; i < this.most; i++) (this as any)._instanceInfo[i].visible = false; this.visible = this.used > 0 }
}
export class Herd {
  readonly mesh: Batch; readonly fur: Twins; readonly behind: Twins; /** Only their shapes, which nobody sees and no sun: see outline.ts. */ readonly edges: Twins; /** Where one of them has its picture taken, all by itself: its body, its fur, the colour behind it, and what photographs are drawn on. */ readonly booth: { scene: Scene; body: Twins; fur: Twins; back: Color; pane: Pane }; /** Somebody sits for a picture that others take: on what, and what puts a camera before them. */ photo!: <T>(of: any, o: PortraitOptions, take: (stage: Object3D[], aim: (cam: PerspectiveCamera) => void) => T) => T; /** @internal A portrait for the interface, which can wait: see creature.ts. */ likeness!: (of: any, o: PortraitOptions, put: (src: string) => void) => void; /** Somebody who sits there and lives, for a stage in a menu. */ sit!: (kind: CreatureKind, o: PortraitOptions) => Sitter; /** Ends when the body of somebody is there who will have their picture taken; nothing if nobody has to wait for it. */ grow!: (of: any) => Promise<void> | undefined; private grown = new Map<string, Grown>(); private verts = 24000; private inds = 140000; private all: Twins[]
  constructor(readonly g: Game) {
    const m = this.mesh = new Batch(32, this.verts, this.inds, skinMaterial()); m.name = 'creatures'; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.userData.noCollide = true; m.matrixAutoUpdate = false
    this.fur = new Twins(m, FURRY * SHELLS, skinMaterial(true), 'fur'); for (const x of [m, this.fur]) Object.assign(x, { sits: true }) /* for its picture, see Drawer.ready() */; this.behind = new Twins(m, 8, HIDDEN, 'hidden'); this.edges = new Twins(m, 12, m.material as Material, 'edge'); this.edges.castShadow = true; this.edges.layers.set(5)
    const B = this.booth = { scene: new Scene(), body: new Twins(m, 1, m.material as Material, 'creature'), fur: new Twins(m, SHELLS, this.fur.material as Material, 'fur'), back: new Color(), pane: new Pane(g.render.gpu) }; B.body.castShadow = true; B.scene.background = B.back; B.scene.add(B.body, B.fur); this.all = [this.fur, this.behind, this.edges, B.body, B.fur]
  }
  private get gpu() { return this.g.render.gpu }
  /** Is there real fur? Where the device can afford it, unless the look draws lines or large pixels. */
  get furry() { const { quality: q, pipeline: { post } } = this.g.render; return (q.msaa >= 4 || q.name !== 'low') && !post.ink && !(post.pixel > 1) }
  /** Has anybody been grown yet? */ get met() { return this.grown.size > 0 }
  /** Asks for the shaders of what may show up at any moment: fur up close, a player behind a wall, creatures at all. */
  ahead(on: Batch | Twins) { const P = this.g.render.pipeline; if (!P.coming.has(on)) void P.foresee([on], this.g.camera.three) }
  /** @internal Are the shaders there for taking somebody's picture? If not they are asked for, and this ends when they have come. Tools do not ask: they have each made when it is needed. */
  sitting(): Promise<unknown> | undefined {
    const { mesh: m, booth: B } = this, { gpu, pipeline } = this.g.render; if (gpu.patient) return
    this.nobody(); return pipeline.sitting(this.furry ? [B.body, B.fur] : [B.body])
  }
  /** For g.prepare(): what draws the creatures that were made just now. */
  unseen(): Batch[] { return this.mesh.instanceCount ? [this.mesh] : [] }
  private none = -1
  /** The shape of whoever has no body yet. */
  private nobody() { if (this.none < 0) { this.none = this.mesh.addGeometry(nobody()); for (const t of this.all) t.share() } return this.none }
  /** Geometry for a form, made once. */
  form(key: string, bones: number, body: Body): Grown {
    let f = this.grown.get(key); if (f) return f; const it: Grown = f = { ids: [], own: body.made.map(() => undefined), users: 0, bones, body }
    this.grown.set(key, it); this.fit(it); if (!body.there) body.tell(() => { if (this.grown.get(key) === it) this.fit(it) }); return it
  }
  /** Takes in what has been grown of it. */
  private fit(f: Grown) {
    const m = this.mesh, { made } = f.body, geos = made.filter((g, l): g is BufferGeometry => !!g && f.own[l] === undefined), v = geos.reduce((s, g) => s + g.attributes.position.count, 0), n = geos.reduce((s, g) => s + g.index!.count, 0)
    if (m.unusedVertexCount < v || m.unusedIndexCount < n) { for (const [k, x] of [...this.grown]) if (!x.users && x !== f) { for (const id of x.own) if (id !== undefined) m.deleteGeometry(id); this.grown.delete(k) } m.optimize() }
    if (m.unusedVertexCount < v || m.unusedIndexCount < n) { this.verts = Math.ceil((this.verts + v) * 1.6); this.inds = Math.ceil((this.inds + n) * 1.6); m.setGeometrySize(this.verts, this.inds) }
    made.forEach((g, l) => { if (g) f.own[l] ??= m.addGeometry(g) }); const there = f.own.filter((x) => x !== undefined); f.ids = f.own.map((x, l) => x ?? f.own.slice(l).find((y) => y !== undefined) ?? there[there.length - 1] ?? this.nobody()); for (const t of this.all) t.share()
  }
  private room(f: { bones: number }) { return PARAMS / 3 + f.bones }
  /** Gives a creature its number, and room for what is to be known of it. */
  join(f: Grown): number {
    const m = this.mesh; if (m.instanceCount >= m.maxInstanceCount) m.setInstanceCount(m.maxInstanceCount * 2)
    f.users++; const id = m.addInstance(f.ids[0]), at = this.gpu.boneRoom(this.room(f)); m.each[id] = { bones: at }; this.gpu.bones.fill(0, at * 4, (at + this.room(f) * 3) * 4); return id
  }
  /** Puts real fur on a creature for this picture. */
  coat(id: number, shape: number, m: Matrix4, on = this.fur) { for (let i = 0; i < SHELLS; i++) on.copy1(id, shape, m) }
  leave(id: number, f: Grown) { f.users--; this.gpu.boneDone(this.at(id), this.room(f)); this.mesh.deleteInstance(id); delete this.mesh.each[id] }
  level(id: number, f: Grown, lod: number) { const k = f.ids[Math.min(f.ids.length - 1, lod)]; if (this.mesh.getGeometryIdAt(id) !== k) this.mesh.setGeometryIdAt(id, k) }
  place(id: number, m: Matrix4, seen: boolean) { this.mesh.setVisibleAt(id, seen); if (seen) this.mesh.setMatrixAt(id, m) }
  /** Where what is known of a creature begins in the list of all bones. */
  at(id: number) { return this.mesh.each[id].bones! }
  color(id: number, slot: number, c: Color, w?: number) { const o = (this.at(id) + slot) * 4, d = this.gpu.bones; d[o] = c.r; d[o + 1] = c.g; d[o + 2] = c.b; if (w !== undefined) d[o + 3] = w }
  put(id: number, slot: number, a: number, b: number, c: number, e: number) { const o = (this.at(id) + slot) * 4, d = this.gpu.bones; d[o] = a; d[o + 1] = b; d[o + 2] = c; d[o + 3] = e }
  /** One number of a row. */
  set(id: number, slot: number, i: number, v: number) { this.gpu.bones[(this.at(id) + slot) * 4 + i] = v }
  /** What is known of a creature has changed, bones and all. */
  touched(id: number, f: Grown) { this.gpu.boneTouched(this.at(id), this.room(f)) }
  /** All that is known of a creature now, to be shown again later: see blend(). */
  take(id: number, f: Grown, to = new Float32Array(this.room(f) * 12)) { const o = this.at(id) * 4; to.set(this.gpu.bones.subarray(o, o + to.length)); return to }
  /** Shows a creature as it was, k of the way from one moment to another. Colours and faces do not blend, bones do. */
  blend(id: number, f: Grown, A: Float32Array, B: Float32Array, k: number) { const o = this.at(id) * 4, d = this.gpu.bones, skin = PARAMS * 4; for (let j = 0; j < A.length; j++) d[o + j] = j < skin ? A[j] : A[j] + (B[j] - A[j]) * k; this.touched(id, f) }
  /** The numbers behind a grown form, for copies of it. */
  shape(f: Grown, level: number) {
    f.body.whole(); const m = this.mesh as any, info = m._geometryInfo[f.ids[Math.min(level, f.ids.length - 1)]], a = this.mesh.geometry.attributes, s = info.vertexStart, n = info.vertexCount, part = (k: string, size: number) => (a[k].array as any).subarray(s * size, (s + n) * size), idx = (this.mesh.geometry.index!.array as any).slice(info.indexStart, info.indexStart + info.indexCount)
    for (let i = 0; i < idx.length; i++) idx[i] -= s; return { pos: part('position', 3) as Float32Array, bone: part('skinIndex', 4) as Uint8Array, wei: part('skinWeight', 4) as Uint8Array, part: part('aPart', 4) as Uint8Array, paint: part('aPaint', 4) as Int8Array, idx: idx as Uint32Array }
  }
}
