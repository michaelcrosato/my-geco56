// How surfaces inside a level are lit. Everything that takes light gets this while a level is in the scene, so walls, props and characters agree:
//  - each place knows the few lamps that reach it, whatever their number, and walls, pillars, furniture and people cast soft shadows from them;
//  - light that has bounced around the rooms comes from a small 3D picture made once when the level is built;
//  - corners, feet and the space under tables are darker.
// It is the part 'level' of the shader library: shade() in gpu/parts.ts calls lvEnter, lvShade, lvLamps, lvAround and lvShow. Other games pay nothing for it.
import { Color, Data3DTexture, DataTexture, HalfFloatType, RGBAFormat, Vector3, Vector4, type Texture } from 'three'
import { bindings } from '../../gpu/common'
import { part } from '../../gpu/wgsl'
import { HOODS } from './hoods'

/** Of the same make as what takes its place: phones mix numbers of 16 bits, and few of them those of 32. */
const one = () => { const t = new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType); t.needsUpdate = true; return t }
/** So many openings of portals its walls make way for, the nearest to each eye. */ export const HOLES = 8
/** What the shaders read about the level in the scene, as lv.this and lv.that. */
export const LV = {
  /** 1 while the scene of the level is drawn. */ here: { value: 1 },
  /** corner x, corner z, texels per metre, height of the lowest floor */ box: { value: new Vector4() },
  /** texels across, texels down (one storey), storeys, metres from storey to storey */ grid: { value: new Vector4(1, 1, 1, 4) },
  /** first row of the lists, cells across, cells down, metres per cell */ data: { value: new Vector4() },
  /** strength of the lamps, strength of the soft light, lamps per place, height of the ceiling */ much: { value: new Vector4(1, 1, 0, 4) },
  /** steps of a shadow, people that cast shadows, brightness reflections were taken at, how dark it is outside, -1 where nothing is, -2 for rooms with a roof on a land */ more: { value: new Vector4(8, 0, 1, 0) },
  /** Towards the sun, 1 while it shines through windows; and its light */ sun: { value: new Vector4(0, 1, 0, 0) }, sunColor: { value: new Color() },
  /** The space the soft light fills, and its points across, up and down. */ softLo: { value: new Vector3() }, softHi: { value: new Vector3() }, softSize: { value: new Vector3(1, 1, 1) },
  /** 1 when seen from above, how far the change is, height of the floor in view, metres at the top of the scale */ cut: { value: new Vector4() }, /** Colour of what is cut through; metres above the floor where the next storey begins. */ cutTop: { value: new Vector4(0, 0, 0, 1e6) },
  /** Faint light that is always there, so that a dark room still has walls, doors and people in it; it grows as the power goes. */ night: { value: new Color() },
  /** Colour that light leans to where no lamp reaches, and how far. */ lean: { value: new Vector4(1, 1, 1, 0) },
  /** How worn the place is, how mouldy, how much power is on, and by how much the beds of its tracks lie deeper than the floor. */ wear: { value: new Vector4(0, 0, 1, 0) },
  /** Where rooms are of different age: first row of the plan that says how worn and how mouldy each place is. */ years: { value: 0 },
  /** Which of the plans seen from above is that of this eye. */ nth: { value: 0 },
  /** Openings in its walls that lead elsewhere (kit/portal.ts), three rows each: the middle and half the width; the way to the right and half the height; the way it looks, and 1 for a square one, 2 for a round one, 0 for none, and 4, 8, 16, 32 more where a wall, the floor or the ceiling ends at its left, right, lower or upper rim. What lies on the wall there makes way: panels, mouldings. */ holes: { value: Array.from({ length: HOLES * 3 }, () => new Vector4(0, 0, 0, 0)) },
  /** The people nearest to the camera: feet x, y, z and radius. */ body: { value: Array.from({ length: 8 }, () => new Vector4()) },
  /** One texture for everything flat. For each storey a plan: distance to walls, distance to low things, their height, 1 indoors and a half under the sky. Below that the lamps of each cell, then the lamps; last the plans seen from above, one for each eye that looks from there (cut.ts). */ planMap: { value: one() as Texture },
  /** The light that has bounced: for red, green and blue how much there is and where it comes from, one block above the other. */ softMap: { value: null as Data3DTexture | null, as: 'block' as const },
}

const v4 = (l: number[]) => `vec4f(${l.slice(0, 4).join(', ')})`
part('patches', /* wgsl */`
/// Chance from a place, and soft patches of it, 0..1: the pattern of dirt, damp and flames in levels.
fn lvHash(q: vec2f) -> f32 { var p = fract(q * vec2f(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
fn lvNoise(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lvHash(i), lvHash(i + vec2f(1, 0)), f.x), mix(lvHash(i + vec2f(0, 1)), lvHash(i + vec2f(1, 1)), f.x), f.y); }
`)
part('level', /* wgsl */`
#include globals, maths, lamps, patches
${bindings('lv', LV)}
/// Where in the level a surface is.
struct LvRoom {
  at: vec3f,      // just before the surface: the place that is asked for light
  n: vec3f,       // where it faces, with all its dents: soft light sees them from afar, too
  px: vec2f,
  storey: f32,
  tall: f32,      // from the floor to the ceiling here
  crease: f32,    // light that gets into its corner, 0..1
  shown: f32,     // how bright the room is drawn when seen from above
  inside: bool,   // it belongs to the level
  roof: bool,     // no sky above it
  solid: bool,    // it is the cut through a wall
  gone: bool,     // cut away
}
const LV_FROM = ${v4(HOODS.from)}; const LV_FULL = ${v4(HOODS.full)}; const LV_LEAK = ${v4([...HOODS.leak, 0])};
const LV_GREY = vec3f(0.3, 0.55, 0.15);
/// Is a place in the box that the soft light fills? The bed of a track lies a little below it.
fn lvWithin(p: vec3f, by: f32) -> bool { return all(p > lv.softLo - vec3f(by, by + lv.wear.w, by)) && all(p < lv.softHi + by); }
fn lvStorey(y: f32) -> f32 { return clamp(floor((y - lv.box.w + 0.05) / lv.grid.w), 0.0, lv.grid.z - 1.0); }
fn lvFloor(f: f32) -> f32 { return lv.box.w + f * lv.grid.w; }
/// The plan at a place: metres to the next wall, metres to the next low thing, how high that is, 1 + height of the ceiling (a half under the sky).
fn lvAt(p: vec2f, f: f32) -> vec4f { let t = clamp((p - lv.box.xy) * lv.box.z, vec2f(0.5), lv.grid.xy - 0.5); return textureSampleLevel(planMap, planMapS, vec2f(t.x, t.y + f * lv.grid.y) / vec2f(textureDimensions(planMap)), 0); }
/// How worn and how mouldy it is at a place, a little before what stands there.
fn lvYears(p: vec2f, f: f32) -> vec2f {
#if LV_YEARS
  let t = clamp((p - lv.box.xy) * lv.box.z, vec2f(0.5), lv.grid.xy - 0.5); return textureSampleLevel(planMap, planMapS, vec2f(t.x, t.y + f * lv.grid.y + lv.years) / vec2f(textureDimensions(planMap)), 0).xy;
#else
  return lv.wear.xy;
#endif
}
/// Seen from above: how high things may stand there and how bright they are, before a change and after it.
fn lvCut(p: vec2f) -> vec4f { let size = vec2f(textureDimensions(planMap)); var t = clamp((p - lv.box.xy) * lv.box.z, vec2f(0.5), lv.grid.xy - 0.5); if (lv.cut.x > 1.5) { t = floor(t) + 0.5; } /* a wall with a face of its own is hollow: it ends upright, not along a slope through which one sees */ return textureSampleLevel(planMap, planMapS, vec2f(t.x, t.y + size.y - lv.grid.y * (1.0 + lv.nth)) / size, 0); }
fn lvTall(p: vec2f, f: f32) -> f32 { let a = lvAt(p, f).a; return select(lv.much.w, a - 1.0, a > 1.0); }
fn lvList(i: i32, row: i32) -> vec4f { let w = i32(textureDimensions(planMap).x); return textureLoad(planMap, vec2i(i % w, row + i / w), 0); }
/// Lamps in a ceiling shine down, and what is round them makes the pool of light smaller.
fn lvHood(y: f32, h: i32) -> f32 { let k = LV_LEAK[h]; return k + (1.0 - k) * smoothstep(LV_FROM[h], LV_FULL[h], y); }

/// How much of a lamp of some size a point sees: walks towards it in steps as long as the way is surely free. What a lamp stands in does not hide it. Walls may be a little thinner than the plan says.
fn lvClear(p: vec3f, d: vec3f, D: f32, f: f32, size: f32, px: vec2f) -> f32 {
  let run = length(d.xz); let base = lvFloor(f); if (run * D < 0.25) { return select(1.0, smoothstep(0.0, 0.4, lvAt(p.xz, f).g), p.y < base + 0.12); }
  let grain = dots(px); let wide = 0.88 + 0.24 * grain; /* steps of one length would draw rings round whatever stands under a lamp */ let foot = lvAt(p.xz, f).r;
  var t = 0.07 + 0.08 * grain; var r = 1.0; var left = p.y - base <= 0.12; var end = D - 0.32; var own = 0.3 + size * 1.7; var out = false; let n = min(i32(lv.more.x), 16);
  { let l = p + d * D; let m = lvAt(l.xz, f); if (m.g > 0.05 || l.y - base > m.b + 0.15) { own = 0.06; end = D - 0.06; } } // a lamp beside a cupboard throws its shadow, one that stands on or in a thing does not
  for (var i = 0; i < n && t <= end; i++) {
    let q = p + d * t; let m = lvAt(q.xz, f); let w = (0.012 + size * t / D) * max(run, 0.3); let over = max(q.y - base - m.b, 0.0); let low = select(select(m.g, over, over > 0.0), length(vec2f(m.g, over)), m.g > 0.0);
    left = left || low > 0.05; // a thing does not shade itself, only the floor it stands on
    if (out) { r = min(r, m.r / w); } else { if (foot < 0.1 && m.r < foot - 0.04) { return 0.0; } out = m.r > 0.1 || t > 0.45; } // from the foot of a wall on into it: the lamp is behind that wall
    if (left && t < D - own) { r = min(r, 0.5 + low / w * 0.5); }
    if (r < 0.03) { return 0.0; }
    t += max(clamp(select(min(m.r, 0.2), min(m.r, max(low, 0.06)), left), 0.07 + t * 0.05, 1.6) / max(run, 0.25), (end - t) / f32(n - i)) * wide; // the last step always arrives: who gives up on the way takes shade for light
  }
  return r * r * (3.0 - 2.0 * r);
}
/// A point, and a window the sun shines in at: how much of a beam to the point its opening and its bars let through, and how far it is to there.
fn lvPane(p: vec3f, a: vec4f, b: vec4f) -> vec2f {
  let L = lv.sun.xyz; let x = b.x > 0.0; let hw = abs(b.x); let n = select(L.x, L.z, x); let t = select(a.x - p.x, a.y - p.z, x) / n; if (t <= 0.0) { return vec2f(0); }
  let q = p + L * t; let u = select(q.z - a.y, q.x - a.x, x); let deep = 0.35 * b.w / abs(n); let du = abs(select(L.z, L.x, x)) * deep; let dy = L.y * deep; let k = 0.012 + t * 0.011; var high = a.w; let e = min(abs(u) / hw, 1.0);
  if (b.y > 1.5) { high -= min(hw * 1.6, (a.w - a.z) * 0.5) * pow(e, 1.6); } else if (b.y > 0.5) { high -= min(hw, (a.w - a.z) * 0.45) * (1.0 - sqrt(1.0 - e * e)); }
  var s = smoothstep(-k, k, hw - du - abs(u)) * smoothstep(-k, k, q.y - dy - a.z) * smoothstep(-k, k, high - dy - q.y); if (s <= 0.0) { return vec2f(0); }
  let w = 2.0 * hw / max(b.z, 1.0); let v = (q.y - a.z) / (a.w - a.z); let bar = min(abs(fract((u + hw) / w + 0.5) - 0.5) * w, min(abs(v - 0.42), abs(v - 0.78)) * (a.w - a.z)); s *= mix(0.12 + min(t * 0.05, 0.4), 1.0, smoothstep(0.022 - k * 0.4, 0.03 + k, bar));
  return vec2f(s, max(t - b.w * 0.5 / abs(n), 0.1));
}
/// How much sun a window lets through to a point, past what stands in between.
fn lvWindow(p: vec3f, a: vec4f, b: vec4f, f: f32, px: vec2f) -> f32 { let s = lvPane(p, a, b); if (s.x <= 0.0) { return 0.0; } return s.x * lvClear(p, lv.sun.xyz, s.y, f, 0.02, px); }
/// People are upright capsules about five times as tall as they are wide.
fn lvBodies(p: vec3f, d: vec3f, D: f32, size: f32) -> f32 {
  var r = 1.0; let n = min(i32(lv.more.y), 8);
  for (var i = 0; i < n; i++) {
    let b = lv.body[i]; let w = p - b.xyz - vec3f(0, b.w * 0.7, 0); let len = b.w * 3.9; if (dot(w.xz, w.xz) < b.w * b.w * 1.7 && w.y > -b.w * 0.5 && w.y < len + b.w * 1.5) { continue; } // nobody shades himself, but the floor under his feet: with that left out there was a pale disc round them
    let e = dot(d, w); var s = clamp((w.y - d.y * e) / max(1.0 - d.y * d.y, 1e-3), 0.0, len); let t = clamp(d.y * s - e, 0.0, D); s = clamp(w.y + d.y * t, 0.0, len);
    let k = 0.05 + size * t / D * 1.4 + t * 0.02; let q = length(w + d * t - vec3f(0, s, 0)) - b.w * mix(0.8, 0.62, s / len); r = min(r, smoothstep(-k, k, q));
  }
  return r;
}
/// Metres to the nearest wall, where one of them may have an opening that leads on: there it counts as far as its posts.
fn lvWalls(p: vec3f, far: f32) -> f32 {
  var d = far;
#if LV_CUT
  for (var i = 0; i < ${HOLES * 3} && lv.holes[i + 2].w > 0.5; i += 3) { let to = lv.holes[i + 2].xyz; let q = p - lv.holes[i].xyz; let out = dot(q, to); if (abs(to.y) > 0.5 || out < -0.05 || out > 1.0 || abs(q.y) > lv.holes[i + 1].w + 0.05) { continue; } d = max(d, lv.holes[i].w - abs(dot(q, lv.holes[i + 1].xyz))); }
#endif
  return d;
}
/// Darkness of corners, of the floor around furniture and of feet.
fn lvCreases(p: vec3f, n: vec3f, f: f32, tall: f32) -> f32 {
  let side = length(n.xz); let h = p.y - lvFloor(f); var m = lvAt(p.xz + n.xz * 0.36, f); m.r = lvWalls(p + n * 0.36, m.r);
  var a = mix(0.42, 1.0, smoothstep(-0.02, 1.0, m.r / mix(0.7, 0.36, side))) * mix(0.62, 1.0, smoothstep(0.0, 0.5, h + saturate(n.y) * 0.5 + select(0.0, lv.wear.w, n.y < 0.5 || h < -0.05))) * mix(0.68, 1.0, smoothstep(0.0, 0.7, tall - h + saturate(-n.y) * 0.7));
  // Next to things and on the wall behind them, fading towards their top.
  if (h < m.b && (m.g > 0.0 || (h < 0.1 && n.y > 0.5) || (side > 0.5 && m.r < 0.42))) { a *= mix(1.0, mix(0.45, 1.0, smoothstep(0.0, 0.42, m.g)), saturate((m.b - h) * 2.4 + step(0.5, n.y) * 0.4)); }
  if (n.y > 0.5) { let c = min(i32(lv.more.y), 8); for (var i = 0; i < c; i++) { let b = lv.body[i]; let up = b.y - p.y; if (up > -0.4 && up < 1.2) { a *= mix(mix(0.4, 1.0, saturate(up * 0.8)), 1.0, smoothstep(b.w * 0.15, b.w * 1.7, distance(p.xz, b.xz))); } } }
  return a;
}
fn lvLobe(c: vec4f, n: vec3f) -> f32 { if (c.x < 1e-5) { return 0.0; } let len = length(c.yzw); let k = min(len / c.x, 0.98); let q = max(0.5 + 0.5 * dot(c.yzw, n) / max(len, 1e-6), 1e-4); let e = 1.0 + 2.0 * k; let a = (1.0 - k) / (1.0 + k); return c.x * (a + (1.0 - a) * (e + 1.0) * pow(q, e)); }
/// Light that has bounced, on a surface that faces n. off: a direction to look it up a little further.
fn lvSoft(p: vec3f, off: vec3f, n: vec3f) -> vec3f {
  let res = lv.softSize; let q = clamp((p - lv.softLo) / (lv.softHi - lv.softLo) + off * 0.5 / res, 0.5 / res, 1.0 - 0.5 / res); let pad = res.y + 2.0; let D = 3.0 * pad; let z = q.y * res.y + 1.0;
  return vec3f(lvLobe(textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, z / D), 0), n), lvLobe(textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, (z + pad) / D), 0), n), lvLobe(textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, (z + 2.0 * pad) / D), 0), n));
}

/// What years do to a place, worked out from where things are: drips from the ceiling, damp and scuffs at the foot of walls, rings on
/// ceilings, dirt along the edges of floors, rust on metal, dust on whatever faces up.
fn lvAge(s: ptr<function, Surface>, p: vec3f, n: vec3f, f: f32, tall: f32, a: f32) {
  let years = lvYears(p.xz + n.xz * 0.3, f); let w = years.x; let h = p.y - lvFloor(f); let top = tall - h; let far = lvAt(p.xz, f).r; let side = abs(n.y) < 0.5;
  let q = select(p.xz, vec2f(dot(p.xz, vec2f(n.z, -n.x)) + floor(dot(p.xz, n.xz) + 0.5) * 3.7, p.y), side); let big = lvNoise(q * 0.55 + 3.1); let mid = lvNoise(q * 2.1 + 9.7); let fine = lvNoise(q * 11.0); var dirt = 0.0; var wet = 0.0; var tone = vec3f(0.46, 0.4, 0.32); var c = (*s).albedo; var rough = (*s).rough;
  if (side && far < 0.1) {
    let run = 0.3 + 2.6 * pow2(lvNoise(vec2f(q.x * 1.9, 5.0))) * lv.much.w * 0.45; var drip = smoothstep(0.52, 0.86, lvNoise(vec2f(q.x * 8.0, p.y * 0.4))) * (1.0 - smoothstep(run * 0.4, run, top + mid * 0.3));
    drip *= smoothstep(0.45, 0.62, lvNoise(vec2f(q.x * 0.42 + 17.0, 2.0))); dirt = drip * 0.6 + (1.0 - smoothstep(0.0, 0.12 + 0.5 * big, h + mid * 0.12)) * 0.6 + smoothstep(0.62, 0.95, big * 0.7 + mid * 0.3) * 0.18; // water comes down in a few places, not everywhere
    dirt += smoothstep(0.66, 0.74, lvNoise(vec2f(q.x * 1.7, p.y * 31.0))) * smoothstep(0.6, 0.2, abs(h - 0.45)) * 0.25;
  } else if (n.y < -0.5 && top < 0.1) { let r = big * 0.7 + mid * 0.25 + fine * 0.05; dirt = smoothstep(0.68, 0.76, r) * 0.22 + smoothstep(0.05, 0.0, abs(r - 0.72)) * 0.3 + (1.0 - smoothstep(0.0, 0.45, far)) * 0.3; tone = vec3f(0.56, 0.47, 0.36); }
  else if (n.y > 0.5 && h < 0.1) { dirt = (1.0 - smoothstep(0.05, 0.7 + mid * 0.5, far)) * 0.8 + smoothstep(0.5, 0.75, big * 0.65 + mid * 0.35) * 0.75 + smoothstep(0.7, 0.9, fine) * 0.2; rough = mix(rough, 0.8, saturate(dirt) * w * 0.7); wet = smoothstep(0.72, 0.76, lvNoise(p.xz * 0.6 + 41.0) + (mid - 0.5) * 0.1) * smoothstep(0.55, 0.9, w); }
  else {
    let r = lvNoise(q * 4.6 + n.xz * 5.0) * 0.5 + lvNoise(q * 14.0) * 0.32 + lvNoise(q * 41.0) * 0.18; dirt = smoothstep(0.35, 0.8, r) * 0.6 + (1.0 - smoothstep(0.0, 0.35, h)) * 0.4;
    if ((*s).metal > 0.12) { let rust = 0.8 * smoothstep(1.0 - w * 0.34, 1.12 - w * 0.28, r + 0.16 * (1.0 - smoothstep(0.0, 0.5, h))); c = mix(c, mix(vec3f(0.2, 0.075, 0.028), vec3f(0.09, 0.04, 0.022), fine), rust); rough = mix(rough, 0.92, rust); (*s).metal *= 1.0 - rust; }
    else if (n.y > 0.5) { let k = w * 0.4 * (0.5 + 0.5 * mid) * smoothstep(0.5, 0.92, n.y); c = mix(c, vec3f(0.2, 0.185, 0.16), k); rough = mix(rough, 0.95, k); }
  }
  var k = mix(vec3f(1), tone, saturate(dirt * w * (0.65 + 0.7 * fine) * 1.25));
  if (years.y > 0.0) { let m = smoothstep(0.62, 0.8, mid * 0.45 + big * 0.35 + (1.0 - a) * 0.55 + (fine - 0.5) * 0.35) * years.y; k *= mix(vec3f(1), vec3f(0.14, 0.17, 0.1), m * 0.9); rough = mix(rough, 1.0, m); }
  (*s).albedo = c * k * (1.0 - wet * 0.45); (*s).rough = mix(rough, 0.07, wet);
}

/// Finds out where in the level a surface is, cuts away what stands before the view from above, and lets its age show.
fn lvEnter(s: ptr<function, Surface>, p: Spot, px: vec2f) -> LvRoom {
  let at = p.at; let n = p.flat; let f = lvStorey(at.y); var r = LvRoom(at + n * 0.05, (*s).normal, px, f, lv.much.w, 1.0, 1.0, false, false, false, false);
  let bump = max(abs(dpdx((*s).normal)), abs(dpdy((*s).normal))); if (lv.here < 0.5) { return r; }
  let plan = lvAt(at.xz + n.xz * 0.3, f).a; r.tall = select(lv.much.w, plan - 1.0, plan > 1.0);
#if LV_CUT
#if BATCH && !PEOPLE // walls and what lies on them, not who stands in the opening
  for (var i = 0; i < ${HOLES * 3}; i += 3) {
    let kind = u32(lv.holes[i + 2].w); if (kind == 0u) { break; } let to = lv.holes[i + 2].xyz; let q = at - lv.holes[i].xyz; let out = dot(q, to); if (out > 0.25 || out < -0.04) { continue; }
    let r = lv.holes[i + 1].xyz; let up = cross(to, r); let e = vec2f(dot(q, r), dot(q, up)); let half = vec2f(lv.holes[i].w, lv.holes[i + 1].w) - 0.004; let u = abs(e) / half; if (select(max(u.x, u.y), length(u), (kind & 3u) == 2u) >= 1.0) { continue; }
    // Where another wall, the floor or the ceiling ends at its rim, that and what lies on it stays.
    let near = half - abs(e); let beside = (kind & select(4u, 8u, e.x > 0.0)) > 0u; let below = (kind & select(16u, 32u, e.y > 0.0)) > 0u; if (abs(dot(n, to)) < 0.6 && ((beside && near.x < 0.25) || (below && near.y < select(0.25, 0.04, abs(dot(n, up)) > 0.9)))) { continue; }
    discard;
  }
#endif
  if (lv.cut.x > 0.5) {
    let h = at.y - lv.cut.z; r.gone = h > lv.cutTop.w; let u = (at.xz - lv.box.xy) * lv.box.z / lv.grid.xy; var ground = false;
    if (all(u > vec2f(0)) && all(u < vec2f(1))) {
      let c = lvCut(at.xz); let top = mix(c.r, c.b, lv.cut.y); let free = lvAt(at.xz, f).r; ground = free < -0.03 && n.y > 0.5; r.shown = mix(c.g, c.a, lv.cut.y);
      if (top < 0.99) { r.gone = r.gone || h > top * lv.cut.w || (!p.front && free > 0.35 && h > 1.2); r.solid = h > -0.3 && !p.front; }
#if LV_BARE
      else { r.gone = r.gone || !p.front || (h > r.tall * 0.78 && free > 0.3); } // the undersides of ceilings, beams and what hangs from them
#endif
    }
    if (r.gone) { discard; return r; } if (plan >= 0.25 || ground) { r.solid = r.solid || (ground && h < 0.06) || (h > r.tall - 0.03 && n.y > 0.5); } else if (lv.more.w < 0.0 && lv.more.w > -1.5) { r.solid = true; } else { r.shown = 1.0; } // around it is rock, or a land that nobody cuts
  }
#endif
  if (!lvWithin(at + n * 0.1, 0.05)) { return r; }
  let over = at.y > lvFloor(f) + r.tall + 0.04; if (over && lv.more.w < -1.5) { return r; } // the roofs of a house on a land
  let a = select(plan, min(plan, 0.5), lv.more.w >= 0.0 && over); r.inside = a >= 0.25; r.roof = a >= 0.75; if (!r.inside) { return r; }
  r.crease = lvCreases(at, n, f, r.tall);
#if BATCH && !PEOPLE // what stands still shows the age of the place, what moves does not
#if !LV_SKY
  { let c = (*s).glow; if (c.r > 0.2 && c.r > c.b * 9.0 && c.g < c.r * 0.12) { (*s).glow *= mix(1.4, 0.05, smoothstep(0.4, 0.6, lv.wear.z)); } // red lamps are dark glass until the power fails
    else if (lv.wear.z < 1.0 && (c.g < c.r * 12.0 || c.g < c.b * 4.0) && lvAt(at.xz, f).r > -0.02) { (*s).glow *= lv.wear.z; } } // signs over the way out have a battery
#endif
  // Relief finer than a pixel would glitter: it becomes roughness.
  let k = smoothstep(0.0035, 0.022, p.perPixel); (*s).normal = normalize(mix((*s).normal, n, k * 0.85));
  if ((*s).matt < 0.5) { (*s).rough = min(1.0, sqrt((*s).rough * (*s).rough + min(dot(bump, bump) * 0.6, 0.3) + k * 0.06 * smoothstep(0.05, 0.4, (*s).rough))); // but not where it is polished
#if LV_AGE
    lvAge(s, at, n, f, r.tall, r.crease);
#endif
  }
#endif
  return r;
}
/// What walls and furniture leave of the light of a lamp that the game itself has put up.
fn lvShade(r: LvRoom, l: Lamp, at: vec3f, dir: vec3f) -> f32 { if (!r.inside || l.shade >= 0.0) { return 1.0; } let d = l.at - r.at; let D = length(d); let far = select(D, max(D * (1.0 - l.deep / max(dot(d, l.dir), l.deep)) - 0.15, 0.05), l.kind > 3.5) /* through an opening: what lies behind that is elsewhere */; return lvClear(r.at, d / D, far, r.storey, 0.1, r.px) * mix(1.0, r.crease, 0.6); }
/// The lamps of the level, and the sun in its windows.
fn lvLamps(r: LvRoom, s: Surface, p: Spot, f0: vec3f, dull: ptr<function, vec3f>, shiny: ptr<function, vec3f>) {
  if (!r.inside || lv.much.z < 0.5) { return; }
  let u = (r.at.xz - lv.box.xy) / lv.data.w; let c = clamp(floor(u), vec2f(0), lv.data.yz - 1.0); let q = saturate(u - c); let id = 3 * i32(c.x + (c.y + r.storey * lv.data.z) * lv.data.y); let row = i32(lv.data.x); let wide = i32(textureDimensions(planMap).x);
  let ids = lvList(id, row); let edge = lvList(id + 1, row); let first = row + (3 * i32(lv.data.y * lv.data.z * lv.grid.z) + wide - 1) / wide;
  for (var i = 0; i < i32(lv.much.z); i++) {
    if (ids[i] < 0.5) { break; } let e = u32(edge[i] + 0.5); if (e == 0u) { continue; } let own = mix(mix(f32(e & 1u), f32((e >> 1u) & 1u), q.x), mix(f32((e >> 2u) & 1u), f32((e >> 3u) & 1u), q.x), q.y);
    let k = i32(ids[i] + 0.5) * 2 - 2; let a = lvList(k, first); let b = lvList(k + 1, first); let hood = select(0.0, floor(-a.w / 32.0), a.w < 0.0); let range = abs(a.w) - hood * 32.0; let size = fract(b.w) * 2.0;
    let v = a.xyz - r.at; let D = length(v); let L = v / D; let win = 1.0 - pow4(min(D / range, 1.0)); if (win <= 0.0 || dot(s.normal, L) <= 0.0) { continue; }
    var power = own * win * win / (D * D + 1.0) * lv.much.x; if (a.w < 0.0) { power *= lvHood(L.y, i32(hood)); }
    let flick = floor(b.w) * 0.1; if (flick > 0.0) { power *= 1.0 - flick * (0.5 + 0.28 * sin(g.time * 9.1 + f32(k) * 2.4) + 0.22 * sin(g.time * 23.7 + f32(k) * 5.1)); }
    var color = b.rgb * power; if (max3(color) < 0.006) { continue; }
    if (lv.more.x > 0.5) { color *= lvClear(r.at, L, D, r.storey, size, r.px); } color *= mix(1.0, r.crease, 0.55); if (lv.more.y > 0.5) { color *= lvBodies(r.at, L, D, size); }
#if !BATCH || PEOPLE // one's own hands fill the view: in red light they would be all one sees
    color = mix(color, vec3f(1.08, 0.98, 0.94) * dot(color, LV_GREY), 0.7 * smoothstep(1.3, 0.8, distance(p.at, g.eye)));
#endif
    lightFrom(s, p, L, color, f0, dull, shiny);
  }
#if LV_SUN
  if (dot(p.flat, lv.sun.xyz) > 0.0) {
    let w = lvList(id + 2, row); var sunny = 0.0; for (var i = 0; i < 4; i++) { if (w[i] < 0.5) { break; } let k = i32(w[i] + 0.5) * 2 - 2; sunny = max(sunny, lvWindow(r.at, lvList(k, first), lvList(k + 1, first), r.storey, r.px)); }
    if (sunny > 0.003) { if (lv.more.y > 0.5) { sunny *= lvBodies(r.at, lv.sun.xyz, 12.0, 0.1); } lightFrom(s, p, lv.sun.xyz, lv.sunColor * sunny, f0, dull, shiny); }
  }
#endif
}
/// Light that a place in the level is thought to get from one direction, as bright as something would look that sends it. a: 0 where the sky lights it instead.
fn lvFrom(at: vec3f, n: vec3f, dir: vec3f) -> vec4f {
  if (lv.here < 0.5 || !lvWithin(at, 0.05)) { return vec4f(0); } let f = lvStorey(at.y); let a = lvAt(at.xz + n.xz * 0.3, f).a; if (a < 0.25 || (lv.more.w < -1.5 && at.y > lvFloor(f) + select(lv.much.w, a - 1.0, a > 1.0) + 0.04)) { return vec4f(0); }
  let soft = lvSoft(at, n, dir) * lv.much.y; let l = dot(soft, LV_GREY); return vec4f((mix(soft, lv.lean.rgb * l, lv.lean.a * (1.0 - 0.9 * l / (l + lv.more.z * 0.45))) + lv.night) / PI, select(0.0, 1.0, a >= 0.75));
}
/// lvClear for a place in the air: a few long steps, which always arrive. The light there is soft anyway, and gathered over several pictures.
fn lvSees(p: vec3f, d: vec3f, D: f32, f: f32, size: f32, grain: f32) -> f32 {
  let run = length(d.xz); if (run * D < 0.25) { return 1.0; } let base = lvFloor(f); let end = D - 0.3 - size * 1.7; var t = 0.08 + 0.3 * grain; var r = 1.0; var out = false;
  for (var i = 0; i < 6 && t < end; i++) {
    let q = p + d * t; let m = lvAt(q.xz, f); let w = (0.03 + size * t / D) * max(run, 0.3); let over = max(q.y - base - m.b, 0.0); let low = select(select(m.g, over, over > 0.0), length(vec2f(m.g, over)), m.g > 0.0);
    if (out) { r = min(r, m.r / w); } else { out = m.r > 0.1 || t > 0.45; } r = min(r, 0.5 + low / w * 0.5); if (r < 0.03) { return 0.0; } t += max(min(m.r, max(low, 0.1)) / max(run, 0.25), (end - t) / f32(6 - i));
  }
  return r * r * (3.0 - 2.0 * r);
}
/// Light of the level's lamps at a place in the air, as much of it as is thrown on towards an eye that looks along way. It fades a little slower than on surfaces, so that a cone can be seen down to the floor. cell: square metres that the place stands for. around gets the light that comes from everywhere, sun how much of the sun shines there through a window.
fn lvInAir(at: vec3f, way: vec3f, grain: f32, cell: f32, around: ptr<function, vec3f>, sun: ptr<function, f32>) -> vec3f {
  var sum = vec3f(0); *around = vec3f(0); *sun = 0.0; if (!lvWithin(at, 0.0)) { return sum; } let f = lvStorey(at.y); let h = at.y - lvFloor(f); let plan = lvAt(at.xz, f); if (plan.a < 0.25 || plan.r < 0.02 || h > select(lv.much.w, plan.a - 1.0, plan.a > 1.0)) { return sum; }
  var shown = 1.0; if (lv.cut.x > 0.5) { let c = lvCut(at.xz); shown = mix(c.g, c.a, lv.cut.y) * smoothstep(1.2, 0.0, at.y - lv.cut.z - lv.cut.w); if (shown <= 0.0) { return sum; } } // seen from above: only what is left of the rooms
  { let res = lv.softSize; let q = clamp((at - lv.softLo) / (lv.softHi - lv.softLo), 0.5 / res, 1.0 - 0.5 / res); let pad = res.y + 2.0; let D = 3.0 * pad; let z = q.y * res.y + 1.0;
    *around = (vec3f(textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, z / D), 0).x, textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, (z + pad) / D), 0).x, textureSampleLevel(softMap, softMapS, vec3f(q.x, q.z, (z + 2.0 * pad) / D), 0).x) * lv.much.y + lv.night * 0.6) * (shown / PI); }
  let u = (at.xz - lv.box.xy) / lv.data.w; let c = clamp(floor(u), vec2f(0), lv.data.yz - 1.0); let q = saturate(u - c); let id = 3 * i32(c.x + (c.y + f * lv.data.z) * lv.data.y); let row = i32(lv.data.x); let wide = i32(textureDimensions(planMap).x);
  let ids = lvList(id, row); let edge = lvList(id + 1, row); let first = row + (3 * i32(lv.data.y * lv.data.z * lv.grid.z) + wide - 1) / wide;
  for (var i = 0; i < i32(lv.much.z); i++) {
    if (ids[i] < 0.5) { break; } let e = u32(edge[i] + 0.5); let own = mix(mix(f32(e & 1u), f32((e >> 1u) & 1u), q.x), mix(f32((e >> 2u) & 1u), f32((e >> 3u) & 1u), q.x), q.y); let k = i32(ids[i] + 0.5) * 2 - 2; let a = lvList(k, first); let b = lvList(k + 1, first);
    let hood = select(0.0, floor(-a.w / 32.0), a.w < 0.0); let v = a.xyz - at; let D = max(length(v), 0.05); let L = v / D; let win = 1.0 - pow4(min(D / (abs(a.w) - hood * 32.0), 1.0)); var power = own * win * win / (D * D + 0.35 + cell) * lv.much.x; if (a.w < 0.0) { power *= pow2(smoothstep(LV_FROM[i32(hood)], LV_FULL[i32(hood)], L.y)) * min(1.0 + D * 0.4, 2.4); } // the edge of a beam is seen where its light has nearly its full strength
    let flick = floor(b.w) * 0.1; if (flick > 0.0) { power *= 1.0 - flick * (0.5 + 0.28 * sin(g.time * 9.1 + f32(k) * 2.4) + 0.22 * sin(g.time * 23.7 + f32(k) * 5.1)); }
    if (max3(b.rgb) * power < 0.01) { continue; } let size = fract(b.w) * 2.0; if (lv.more.x > 0.5) { power *= lvSees(at, L, D, f, size, grain); if (lv.more.y > 0.5) { power *= lvBodies(at, L, D, size); } } let c = b.rgb * power; sum += select(glowOf(c, D * D, a.w, 0.0), beamOf(c), a.w < 0.0) * thrownOn(dot(v, way) / sqrt(D * D + cell * 2.0));
  }
  if (lv.sun.w > 0.5) {
    let w = lvList(id + 2, row); var sunny = 0.0; for (var i = 0; i < 4; i++) { if (w[i] < 0.5) { break; } let k = i32(w[i] + 0.5) * 2 - 2; let s = lvPane(at, lvList(k, first), lvList(k + 1, first)); if (s.x > sunny) { sunny = max(sunny, s.x * lvSees(at, lv.sun.xyz, s.y, f, 0.02, grain)); } }
    if (sunny > 0.0) { *sun = sunny * lvBodies(at, lv.sun.xyz, 12.0, 0.1) * shown; }
  }
  return sum * shown;
}
/// Light from all around. tone: what becomes of the picture that shiny things mirror, which is as bright as the place they are seen in.
fn lvAround(r: LvRoom, s: Surface, p: Spot, nv: f32, tone: ptr<function, vec3f>) -> vec3f {
  if (!r.inside) { return ambient(s.normal); } let n = r.n; let night = dot(lv.night, LV_GREY); let roof = select(0.0, 1.0, r.roof);
  var at = p.at; if (!r.roof && lv.more.w > 0.0 && p.flat.y > 0.5) { // a street by night: the light of a house does not come through under its walls, so the ground at their foot looks a little further off
    let far = 0.5 * (lv.softHi.x - lv.softLo.x) / lv.softSize.x; let m = lvAt(at.xz, r.storey).r; if (m < far) { let away = vec2f(lvAt(at.xz + vec2f(0.2, 0), r.storey).r, lvAt(at.xz + vec2f(0, 0.2), r.storey).r) - m; at += vec3f(away.x, 0, away.y) * (far - m) / max(length(away), 1e-4); }
  }
  let bounced = lvSoft(at, p.flat, n) * lv.much.y * r.crease * select(max(lv.more.w, 0.0), 1.0, r.roof); let l = dot(bounced, LV_GREY);
  var sum = mix(g.hemiGround, g.hemiSky, n.y * 0.5 + 0.5) + mix(bounced, lv.lean.rgb * l, lv.lean.a * (1.0 - 0.9 * l / (l + lv.more.z * 0.45))); // what is thrown back close to a lamp keeps its colour
  var dark = 1.0; if (s.matt < 0.5) { dark = 0.3 + 0.42 / (0.035 + 2.4 * dot(s.albedo * (1.0 - s.metal), lv.night * LV_GREY) / max(night, 1e-4)); } // dark wood and brick need more of the night light than pale walls
  sum += lv.night * roof * (dark * (0.4 + 0.6 * r.crease) * (0.62 + 0.18 * n.y + 0.38 * dot(n, vec3f(0.55, 0, 0.83))));
#if !BATCH || PEOPLE // whoever moves has an edge of light in the dark
  sum += lv.night * roof * 3.2 * pow2(1.0 - nv);
#endif
  if (!r.roof) { return sum / PI + textureSampleLevel(envMap, soft, s.normal, g.env.y).rgb * g.env.x * r.crease; }
  let bright = dot(sum, LV_GREY); *tone = mix(vec3f(1), sum / max(bright, 1e-4), 0.5) * clamp(bright / max(lv.more.z, 1e-3), 0.04, 2.5); return sum / PI;
}
/// Rooms nobody is in step back when seen from above, and what is cut through shows a dark, even face.
fn lvShow(r: LvRoom, c: vec3f) -> vec3f { if (r.solid) { return lv.cutTop.rgb; } return mix(vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), c, 0.45 + 0.55 * r.shown) * r.shown; }
`)
