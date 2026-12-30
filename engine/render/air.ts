// Light one can see on its way: beams of the sun between trees, the cone of a torch with the shadows of whoever stands in it, the glow around a lamp in the rain; and banks of fog.
// The space before an eye is cut into cells, whose layers lie closer together near it. Three compute shaders work on them in every picture. The first asks whether the sun reaches a cell, at another point of it each time, and
// remembers the answers: so leaves, bars and blinds cut clean beams (SUN). The second works out how much light of sun and lamps arrives in the cells of every other layer, what dust and haze
// throw on of it towards the eye, and how thick a bank of fog is there (LIGHT). The third keeps most of what the cell's place had in the last picture and adds up along every column, front to
// back (SUM). With one look into that sum every shader finds what the air adds up to a place and how much it lets through: airLit() in gpu/parts.ts.
// The haze itself stays what it was, a colour by direction and distance. The grid takes away what the sun would have to give it where there is shade.
import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping, UnsignedByteType, Matrix4, Vector2, Vector3, Vector4, type Camera, type Plane } from 'three'
import { Rng } from '../core/math'
import { GLOBALS, type EyeValues } from '../gpu/globals'
import type { Gpu } from '../gpu/gpu'
import type { Sheet } from '../gpu/pictures'
import { part } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import type { Pipeline } from './pipeline'

/** Most banks of fog in a view; and four numbers times so many for each of them, see bankAt(). */
export const BANKS = 24, BANK = 4
/** A bank of fog as the shaders know it: see world/mist.ts. */
export interface Bank {
  /** The middle of the box it fills, and half its size. */ mid: Vector3; half: Vector3
  /** Metres from its foot to its top; whatever of the box lies below that is as thick as the foot. */ high: number
  /** 0 lies on the ground, 1 a round cloud, 2 covers the floors of a level, 3 rises and spreads. */ kind: number
  /** Its colour, and how much a metre of it covers. */ color: { r: number; g: number; b: number }; thick: number
  /** How far its swirls have moved, and how large they are, in metres. */ flow: Vector3; swirl: number
}
/** Layers of the grid near the eye are so many times closer together than its last ones: two to the power of this. */
const GROWS = 6.5
/** Dust in ordinary air, as lamps show it at night: more than the sun does by day, for a beam in the dark is worth seeing. */
export const DUST = 0.006
/** No water anywhere. */
const DRY = new Vector4(0, 0, 0, -1e9)
const _m = new Matrix4()
/** How many pictures are made at once where there is no last one. */
const ROUNDS = 6

part('cells', /* wgsl */`
#include globals, air
/// The place in the world of a point in the grid: 0..1 across from the left, down from the top, and from its first layer to its last.
fn cellAt(q: vec3f) -> vec3f { let z = g.air.x + (exp2(q.z / g.air.z) - 1.0) / g.air.y; return (g.toWorld * vec4f(vec2f(q.x * 2.0 - 1.0 + g.proj[2][0], 1.0 - q.y * 2.0 + g.proj[2][1]) / vec2f(g.proj[0][0], g.proj[1][1]) * z, -z, 1)).xyz; }
/// The so many-th of several pictures that are made at once where there is no last one, from 0.
fn bout() -> f32 { return floor(g.frame / 1024.0); }
/// Each cell looks at another point of itself in every picture: spread evenly over the pictures, and never the same point as its neighbours. turn counts pictures.
fn cellDots(p: vec3f) -> vec3f { return vec3f(dots(p.xy + p.z * 7.0), dots(p.yx + p.z * 3.0 + 11.0), dots(p.xy + p.z * 5.0 + 29.0)); }
fn pointIn(p: vec3f, start: vec3f, turn: f32) -> vec3f { return p + fract(start + turn * vec3f(0.7548777, 0.5698403, 0.6180340)); }
/// Where the middle of a cell lay in the grid of the last picture; outside of 0..1 it was not in it. old: how its layers lay then.
fn cellBefore(q: vec3f, old: vec4f) -> vec3f { let w = g.before * vec4f(cellAt(q), 1); if (w.w <= 0.0) { return vec3f(-1); } return vec3f(w.x / w.w * 0.5 + 0.5, 0.5 - w.y / w.w * 0.5, log2(max(w.w - old.x, 0.0) * old.y + 1.0) * old.z); }
`)

const SUN = /* wgsl */`#include cells, maths, open, sun
@compute @workgroup_size(4, 4, 4) fn shine(@builtin(global_invocation_id) id: vec3u) {
  let n = vec3f(textureDimensions(sunny)); let p = vec3f(id); let start = cellDots(p); let turn = bout(); var q = vec3f(-1); if (turn == 0.0 && g.fresh < 0.5 && m.fresh < 1.0) { q = cellBefore((p + 0.5) / n, m.old); } let known = all(q == saturate(q));
  var sum = vec2f(0); let tries = select(1, 4, turn == 0.0 && !known); // what comes into view has nothing to remember
  for (var i = 0; i < tries; i++) {
    let k = m.turn + turn + f32(i) * 4.0; let at = cellAt(pointIn(p, start, k) / n); let ahead = dot(at - g.eye, g.look); let lit = sunPlain(at, ahead); if (lit <= 0.0) { continue; }
    // How much shade is there some metres around? What the sun sends into shade stands out. Never below, where the ground itself is dark.
    let near = at + (fract(start.zxy * 7.0 + k * vec3f(0.8191725, 0.6710436, 0.5497005)) * vec3f(1, 0.4, 1) - vec3f(0.5, 0, 0.5)) * m.wide; sum += lit * cloudAt(at.xz) * vec2f(1, 1.0 - sunPlain(near, ahead));
  }
  var c = sum / f32(tries); if (turn > 0.0) { c = mix(textureLoad(was, id, 0).xy, c, 1.0 / (turn + 1.0)); } else if (known) { c = mix(textureSampleLevel(was, wasS, q, 0).xy, c, m.fresh); }
  textureStore(sunny, id, vec4f(sound(vec4f(c, 0, 0)).xy, 0, 0));
}`

const LIGHT = /* wgsl */`#include cells, maths, open, lamps
#if LEVEL
#include shade
#endif
/// Slow swirls in the air, about 0.5 on average.
fn swirl(p: vec3f) -> f32 { return textureSampleLevel(swirls, swirlsS, p, 0).r; }
/// Swirls of three sizes in fog, 0..1.2; the largest bends the others.
fn billow(p: vec3f, flow: vec3f) -> f32 { let bend = swirl(p * 0.45 + 0.11) - 0.5; return clamp((swirl(p + bend * 0.7) * 0.55 + swirl(p * 2.3 + flow * 0.9 + bend) * 0.3 + swirl(p * 5.1 + flow * 1.7) * 0.15 - 0.5) * 2.3 + 0.5, 0.0, 1.2); }
/// How thick a bank of fog is at a place, 0..1; and how much light its billows catch there: more on the side of the sun than behind.
fn bankAt(i: i32, at: vec3f) -> vec2f {
  let mid = m.bank[i]; let half = m.bank[i + 1]; let flow = m.bank[i + 3]; var q = at - mid.xyz; let high = 1.0 - (half.y - q.y) / half.w; if (mid.w == 3.0) { q = q - vec3f(g.wind.x, 0, g.wind.y) * (g.wind.z * 0.18 * half.w * high * high); }
  let u = abs(q) / half.xyz; if (max(u.x, max(u.y, u.z)) >= 1.0) { return vec2f(0, 1); } var body: f32;
  let p = at * flow.w + flow.xyz; let n = billow(p, flow.xyz);
  if (mid.w == 1.0) { body = saturate((1.0 - length(u)) * 2.2); }
  else { let w = u.xz / select(1.0, 0.35 + 0.65 * saturate(high), mid.w == 3.0); let r = w * w; body = select(smoothstep(1.0, 0.45, sqrt(sqrt(dot(r, r)))), 1.0, mid.w == 2.0) * smoothstep(1.0, 0.25, high / (0.55 + 0.9 * n)); }
#if LEVEL
  if (mid.w == 2.0) { let plan = lvAt(at.xz, lvStorey(at.y)); body *= step(0.25, plan.a) * smoothstep(0.0, 0.12, plan.r); }
#endif
  let thick = smoothstep(0.1, 0.62, body * (0.25 + 1.5 * n)); if (thick <= 0.0) { return vec2f(0, 1); }
  return vec2f(thick, clamp(1.0 + (n - billow(p + normalize(g.sunDir + vec3f(0, 0.7, 0)) * 0.14, flow.xyz)) * 1.1, 0.5, 1.6));
}
/// What a bank leaves of the light on its way through it to a place: of the sun, and of the sky above.
fn bankShade(i: i32, at: vec3f) -> vec2f {
  let half = m.bank[i + 1].xyz; let q = at - m.bank[i].xyz; let thick = m.bank[i + 2].w; let to = select(vec3f(1e-4), g.sunDir, abs(g.sunDir) > vec3f(1e-4)); let way = (select(-half, half, to > vec3f(0)) - q) / to;
  return vec2f(0.28, 0.55) + vec2f(0.72, 0.45) * exp(vec2f(-0.35 * max(min(way.x, min(way.y, way.z)), 0.0), -0.5 * (half.y - q.y)) * thick);
}
/// What a cell throws on of a lamp that shines one way. Near its lamp a beam is thinner than a cell is deep, and shadows have edges: so it is asked at several places on the way through the cell. at: a place in it, that share of its depth from its near side; deep and wide: its metres.
fn beamIn(l: Lamp, at: vec3f, dir: vec3f, share: f32, deep: f32, wide: f32) -> vec3f {
  let hand = l.kind > 1.5; let steep = sqrt(max(1.0 - l.outer * l.outer, 0.0)); let n = select(3, 6, distance(l.at, at) < deep * 3.0); let soft = 0.06 + 0.3 * wide * wide + 0.25 * pow2(deep / f32(n)); var sum = vec3f(0);
  for (var i = 0; i < n; i++) {
    let p = at + dir * (deep * (fract(share + f32(i) / f32(n)) - share)); let v = l.at - p; let d2 = dot(v, v); let d = sqrt(d2) + 1e-4; let to = v / d; let c = dot(to, l.dir); let a = 0.5 * wide / d; let outer = l.outer - a * (steep + a * 0.5); if (c <= outer) { continue; }
    var w: f32; if (hand) { w = torch(to, l.dir, c, l.inner) * 1.5 * mix(1.0, 0.2, smoothstep(0.5, 0.94, -dot(dir, l.dir))); } else { w = smoothstep(outer, l.inner, c); } if (w > 0.002) { w *= lampTap(l, p); } if (w <= 0.0) { continue; }
    let far = sqrt(d2 + soft); let light = l.color * (w * fall(select(far, far + 1.2, hand), l.range, l.decay)); let thrown = thrownOn(dot(v, dir) / sqrt(d2 + soft * 2.0)); sum += beamOf(light) * select(thrown, min(thrown, 0.8), l.m1 > 1.5 /* one's own beam comes back out of a mirror: without its glare one still sees who is in there */) / (1.0 + select(0.0, 0.03, hand) * max3(light)); // whoever holds a torch looks along its beam: what lit up all the way there would lie as a white cloud over what it shines on
  }
  return sum / f32(n);
}
/// What a shaft of sunlight in the shade throws on towards the eye, by how far the eye looks towards the sun.
fn shaft(to: f32) -> f32 { return (0.36 + 0.36 * to * to + 0.8 * pow(to, 9.0)) * 0.13; }
@compute @workgroup_size(4, 4, 4) fn light(@builtin(global_invocation_id) call: vec3u) {
  let id = vec3u(call.xy, call.z * u32(m.each.x) + u32(m.each.y)); if (id.z >= textureDimensions(now).z) { return; }
  let n = vec3f(textureDimensions(now)); let p = vec3f(id); let k = m.turn + bout(); let start = cellDots(p); let q = pointIn(p, start, k) / n; let at = cellAt(q); if (dot(m.cut.xyz, at) + m.cut.w < 0.0) { textureStore(now, id, vec4f(0)); return; } let way = at - g.eye; let far = length(way); let dir = way / far; let ahead = dot(way, g.look); let grain = fract(start.x + start.y + k * 0.6180340);
  let haze = hazeAt(at, g.eye); let sees = 1.0 - haze.a; let up = at.y - g.fog.z; let wisps = 0.35 + 1.3 * swirl(at * 0.21 + m.flow);
  // haze is what covers as well; dust only shows light
  let thin = (g.fog.x * exp(clamp(-up * g.fog.y, -10.0, 1.0)) + g.fogMix.z * exp(clamp(-up * g.fogMix.w, -10.0, 1.0))) * step(g.fog.w, far); let dust = m.dust * wisps;
  var direct = vec3f(0); var beam = vec3f(0); var shade = 0.0; let c = dot(dir, g.sunDir); let shines = max3(g.sunColor) > 0.0; var sun = vec2f(0); if (shines) { sun = textureLoad(sunny, id, 0).xy; } var open = 1.0; if (sun.y + g.rain > 0.0) { open = openAt(at); }
  if (shines) {
    // Between trees and behind windows, where the sun shines into shade, the air is damp or dusty as well. Under the open sky, where all is lit, as much light would be a veil over the land: there it is a
    // breath of it some steps before the eye, no stronger towards the sun. So a wood keeps its colours also in the evening, when shade and light take turns everywhere.
    shade = 1.0 - sun.x; let to = max(c, 0.0);
    direct = g.sunColor * (m.power.x * (sun.x * (0.12 + 0.35 * to * to + 0.9 * pow(to, 9.0)) * (thin * 0.3 + dust.x * 0.5) + sun.y * mix(shaft(to), 0.009 * (1.0 + 0.5 * to) * exp2(-0.04 * far), open) * (0.7 + 0.3 * wisps) * min(m.dust.x * 1100.0, 1.0))); beam = g.sunColor * (sun.x * (0.17 + 0.3 * pow(to, 6.0)));
  }
  let wet = clamp(g.rain + (g.fog.x + g.fogMix.z * 0.5) * 60.0, 0.0, 1.0); var lamps = vec3f(0); let near = lampCount(vec4f(q.xy * g.size, 0, 1), ahead); let deep = 0.693 / (g.air.z * n.z) * (ahead - g.air.x + 1.0 / g.air.y); let cell = 0.06 + 0.3 * pow2(ahead * m.wide) + 0.25 * deep * deep; // a lamp within a cell is as bright as the cell is large, or it would flicker
  for (var i = 0u; i < near.y; i++) {
    let l = lampAt(near.x + i); let v = l.at - at; let d2 = dot(v, v); if ((l.range > 0.0 && d2 >= l.range * l.range) || any(at < l.lo) || any(at > l.hi)) { continue; }
    if (l.kind > 0.5) { lamps += beamIn(l, at, dir, fract(q.z * n.z), deep * far / ahead, ahead * m.wide); continue; } var w = 1.0;
#if LEVEL
    if (l.shade < 0.0) { let d = sqrt(d2) + 1e-4; w = lvSees(at, v / d, d, lvStorey(at.y), 0.1, grain); }
#endif
    lamps += glowOf(l.color * (w * fall(sqrt(d2 + cell), l.range, l.decay)), d2, l.range, wet) * thrownOn(dot(v, dir) / sqrt(d2 + cell * 2.0));
  }
  // the light from all around, which only fog shows
  var around = vec3f(0); var room = false;
#if LEVEL
  room = lv.here > 0.5; if (room) { var pane = 0.0; lamps += lvInAir(at, dir, grain, cell, &around, &pane); room = max3(around) > 0.0; if (room && lv.more.w < 0.0) { direct = vec3f(0); beam = vec3f(0); } if (pane > 0.0) { let to = max(dot(dir, lv.sun.xyz), 0.0); direct += lv.sunColor * (pane * m.power.x * shaft(to) * (0.7 + 0.3 * wisps)); beam += lv.sunColor * (pane * (0.17 + 0.3 * pow(to, 6.0))); } }
#endif
  if (!room && m.many > 0.0) { around = (textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb + textureSampleLevel(envMap, soft, vec3f(0, -1, 0), g.env.y).rgb) * (0.5 * g.env.x) + (g.hemiSky + g.hemiGround) * (0.5 / PI); }
  lamps *= smoothstep(0.15, 1.1, far); // not right before the eye
  if (max(at.y, g.eye.y) < m.sea.w) {
    // Under water: waves above gather the light of the sun into shafts, which fish and hulls cut off.
    let up = m.sea.w - at.y; let s = normalize(g.sunDir + vec3f(0, 0.4, 0)); let on = at.xz + s.xz / s.y * up; let t = g.time * 0.035; let waves = swirl(vec3f(on.x * 0.13 + t, t * 1.7, on.y * 0.13)) * 0.6 + swirl(vec3f(on.x * 0.31, 0.5 - t * 2.3, on.y * 0.31 - t)) * 0.4;
    textureStore(now, id, sound(vec4f(g.sunColor * m.sea.rgb * ((1.0 - shade) * smoothstep(0.5, 0.78, waves) * (0.5 + 0.5 * max(c, 0.0)) * 0.05 * exp(-up * 0.12 - far * 0.09)) + lamps * m.sea.rgb * 0.02, 0))); return;
  }
  // What dust and haze throw on. Haze already has the light of an open sky in it: in the shade it loses what would come from the sun.
  var give = (direct + lamps * ((thin * 0.6 + dust.y + g.rain * 0.022 * open) * m.power.y) - haze.rgb * (thin * shade * m.power.z)) * sees;
  var thick = 0.0; var tint = vec3f(0); var glow = vec3f(0);
  for (var i = 0; i < i32(m.many); i++) { let k = i * ${BANK}; let bank = bankAt(k, at); let b = bank.x * m.bank[k + 2].w; if (b > 0.0) { let left = bankShade(k, at) * bank.y; thick += b; tint += m.bank[k + 2].rgb * b; glow += m.bank[k + 2].rgb * (beam * left.x + around * left.y) * b; } }
  if (m.murk.x > 0.0) { let b = m.murk.x * smoothstep(0.42, 0.74, swirl(at * vec3f(0.013, 0.05, 0.013) + m.flow * 0.12) * 0.7 + swirl(at * vec3f(0.047, 0.12, 0.047) + m.flow * 0.3) * 0.3) * exp(-max(up, 0.0) * m.murk.y); thick += b; give += haze.rgb * (b * (1.0 - 0.5 * shade)) * sees; }
  if (m.many > 0.0 && max3(tint) > 0.0) { let see = skyAt(at, vec3f(0, 1, 0)); give += mix(glow * (0.35 + 0.65 * see) + tint * lamps * 0.09, tint * haze.rgb, haze.a); }
  textureStore(now, id, sound(vec4f(give, thick)));
}`

const SUM = /* wgsl */`#include cells, maths
@compute @workgroup_size(8, 8, 1) fn sum(@builtin(global_invocation_id) id: vec3u) {
  let n = vec3i(textureDimensions(now)); let xy = vec2i(id.xy); if (any(xy >= n.xy)) { return; } let q = (vec2f(xy) + 0.5) / vec2f(n.xy); let turn = bout(); let edge = n.xy - 1;
  let slant = length(vec3f((q * 2.0 - 1.0 + vec2f(g.proj[2][0], g.proj[2][1])) / vec2f(g.proj[0][0], g.proj[1][1]), 1)); // metres of way for each metre ahead
  var light = vec3f(0); var left = 1.0; var from0 = 0.0;
  for (var z = 0; z < n.z; z++) {
    let here = textureLoad(now, vec3i(xy, z), 0); var c = here;
    if (turn > 0.0) { c = mix(textureLoad(was, vec3i(xy, z), 0), here, 1.0 / (turn + 1.0)); } // the first pictures at once: all count alike
    else if (g.fresh < 0.5) {
      let u = cellBefore(vec3f(q, (f32(z) + 0.5) / f32(n.z)), m.old); let known = all(u == saturate(u));
      if (known && m.each.x > 1.5 && (z & 1) != i32(m.each.y)) { c = textureSampleLevel(was, wasS, u, 0); } // it was lit in the last picture, and will be in the next one
      else {
        let a = textureLoad(now, vec3i(max(xy.x - 1, 0), xy.y, z), 0); let b = textureLoad(now, vec3i(min(xy.x + 1, edge.x), xy.y, z), 0); let d = textureLoad(now, vec3i(xy.x, max(xy.y - 1, 0), z), 0); let e = textureLoad(now, vec3i(xy.x, min(xy.y + 1, edge.y), z), 0);
        let mean = (here * 2.0 + a + b + d + e) / 6.0;
        // Where was it in the last picture? What it had there counts only as far as the cells beside it now say something like it: so nothing that moves leaves a trail.
        if (!known) { c = (mean * 2.0 + textureLoad(now, vec3i(xy, max(z - 1, 0)), 0) + textureLoad(now, vec3i(xy, min(z + 1, n.z - 1)), 0)) / 4.0; }
        else { let lo = min(min(min(a, b), min(d, e)), here); let hi = max(max(max(a, b), max(d, e)), here); let room = (hi - lo) * 0.25 + abs(mean) * 0.12; c = mix(clamp(textureSampleLevel(was, wasS, u, 0), lo - room, hi + room), here, m.fresh); }
      }
    }
    textureStore(kept, vec3i(xy, z), c); let to = (exp2(f32(z + 1) / f32(n.z) / g.air.z) - 1.0) / g.air.y; let long = (to - from0) * slant; from0 = to;
    let t = exp(-c.a * long); light += left * c.rgb * select(long, (1.0 - t) / max(c.a, 1e-5), c.a > 1e-4); left *= t; textureStore(upto, vec3i(xy, z), vec4f(light, left));
  }
}`

/** A block of soft noise that repeats, for swirls in dust and fog. */
function swirls(n = 32): Data3DTexture {
  const r = new Rng('swirls'), out = new Float32Array(n ** 3); let amp = 1, sum = 0
  for (const cells of [4, 8, 16]) { // hills of three sizes
    const w = cells - 1, dots = new Float32Array(cells ** 3), ease = (t: number) => t * t * (3 - 2 * t), k = cells / n; for (let i = 0; i < dots.length; i++) dots[i] = r.next()
    for (let z = 0, i = 0; z < n; z++) { const Z = Math.floor(z * k), c = ease(z * k - Z); for (let y = 0; y < n; y++) {
      const Y = Math.floor(y * k), b = ease(y * k - Y), p = (Z * cells + Y) * cells, q = (Z * cells + (Y + 1 & w)) * cells, P = ((Z + 1 & w) * cells + Y) * cells, Q = ((Z + 1 & w) * cells + (Y + 1 & w)) * cells
      for (let x = 0; x < n; x++, i++) { const X = Math.floor(x * k), a = ease(x * k - X), R = X + 1 & w; out[i] += amp * (((dots[p + X] * (1 - a) + dots[p + R] * a) * (1 - b) + (dots[q + X] * (1 - a) + dots[q + R] * a) * b) * (1 - c) + ((dots[P + X] * (1 - a) + dots[P + R] * a) * (1 - b) + (dots[Q + X] * (1 - a) + dots[Q + R] * a) * b) * c) }
    } } sum += amp; amp *= 0.5
  }
  let lo = Infinity, hi = -Infinity; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v } const all = new Uint8Array(out.length); for (let i = 0; i < all.length; i++) all[i] = (out[i] - lo) / (hi - lo) * 255; const t = new Data3DTexture(all, n, n, n)
  t.name = 'swirls'; t.format = RedFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t
}

/** What one view has: the light of this picture, that of the last ones, and the sum along every column. */
class Grid {
  /** How much of the sun reaches a cell, and how much of that shines into shade. */ sunny: [Sheet, Sheet]; now: Sheet; kept: [Sheet, Sheet]; upto: Sheet; turn = 0; used = 0; /** The turn in which the sun was last asked. */ shone = -9; /** Where its layers lay in the last picture. */ readonly old = new Vector4(); /** Of an eye whose last picture nobody else remembers: how that saw the world, and when. */ readonly from = new Matrix4(); time = -9
  constructor(gpu: Gpu, readonly w: number, readonly h: number, readonly d: number) { const block = (name: string) => gpu.pictures.sheet(name, w, h, 'rgba16float', { storage: true, dim: '3d', layers: d }); this.sunny = [block('sun in the air'), block('sun in the air, the other')]; this.now = block('light in the air'); this.kept = [block('light before'), block('light before, the other')]; this.upto = block('light up to a place') }
  dispose() { for (const s of [...this.sunny, this.now, ...this.kept, this.upto]) s.dispose() }
}

export class Air {
  /** Banks of fog in the scene. */ readonly banks: Bank[] = []
  /** Fog in drifts all over the land: how thick, and how fast it thins out with height. */ readonly murk = new Vector2(0, 0.25)
  /** How much of the sun, of lamps, and of the haze in the shade dust throws on or takes away: set by eye, against pictures of what it took the place of. */ readonly power = new Vector3(0.36, 0.2, 0.25)
  /** Dust that lamps shine through, per metre. */ dust = DUST
  /** The water that an eye is under: its colour, and the height of its surface in w. */ sea?: Vector4
  /** Where dust and swirls have been carried by the wind. */ private readonly flow = new Vector3()
  private grids = new Map<Camera, Grid>(); private works = new Map<string, { sun: Work; light: Work; sum: Work }>(); private noise?: Data3DTexture; private readonly bank = new Float32Array(BANKS * BANK * 4)
  constructor(readonly p: Pipeline) {}
  /** Can this device do it, and does the look want it? */
  get wanted() { const { gpu, quality: Q, post: P } = this.p; return Q.air[0] > 0 && gpu.card.kind === 'webgpu' && (P.rays > 0 || this.banks.length > 0 || this.murk.x > 0) }
  /** Its shaders, for scenes in a level and for others. */
  private work() {
    const { gpu } = this.p, level = !!gpu.common, key = level ? 'level' : ''; let w = this.works.get(key); if (w) return w; const some = { value: [...this.grids.values()][0]?.now ?? null as any, as: 'block' as const }, onto = { sheet: this.blank() }
    const old = { value: new Vector4() }, turn = { value: 0 }, sun = new Work(gpu, { name: 'sun in the air', code: SUN, onto: { sunny: { ...onto } }, uniforms: { was: { ...some }, old, turn, fresh: { value: 0.06 }, wide: { value: 8 } } })
    const light = new Work(gpu, { name: `light in the air${level ? ' of rooms' : ''}`, code: LIGHT, common: level, flags: { LEVEL: level, CONES: 1 }, onto: { now: { ...onto } }, uniforms: { sunny: { ...some }, turn, each: { value: new Vector2(1, 0) }, dust: { value: new Vector2() }, wide: { value: 0 }, many: { value: 0 }, power: { value: new Vector3() }, murk: { value: this.murk }, flow: { value: this.flow }, sea: { value: DRY }, cut: { value: new Vector4(0, 0, 0, 1) }, bank: { value: this.bank }, swirls: { value: this.noise ??= swirls(), as: 'block' } } })
    const sum = new Work(gpu, { name: 'light up to a place', code: SUM, onto: { kept: { ...onto }, upto: { ...onto } }, uniforms: { now: { ...some }, was: { ...some }, old, fresh: { value: 0.1 }, each: light.uniforms.each } })
    this.works.set(key, w = { sun, light, sum }); return w
  }
  private empty?: Sheet; private blank() { return this.empty ??= this.p.gpu.pictures.sheet('no light', 1, 1, 'rgba16float', { storage: true, dim: '3d', layers: 1 }) }
  /** Asks for its shaders. */ ready(sure = false) { if (sure || this.wanted) this.work() }
  private get there() { return Object.values(this.work()).every((x) => x.ready) }
  /** Once per picture: time passes for dust and fog, and views that are no longer drawn give their grids back. */
  drift(dt: number) {
    const w = GLOBALS.gWind.value, now = this.p.gpu.frame; for (const [cam, q] of this.grids) if (now - q.used > 90) { q.dispose(); this.grids.delete(cam) }
    this.flow.x -= (w.x * w.z * 0.11 + 0.006) * dt; this.flow.y += 0.009 * dt; this.flow.z -= (w.y * w.z * 0.11 - 0.005) * dt
  }
  /** Lays the grid before an eye. Says no where there is none, and leaves the eye's `air` as it is, at nothing. */
  lay(E: EyeValues, cam: Camera, w: number, h: number, /** How much of the screen it fills. */ share: number): boolean {
    const { p } = this, at = E.air.value, G = GLOBALS, light = G.gSunColor.value, haze = G.gFog.value; if (!this.wanted || !E.persp.value || !this.there) return false
    // In space, or in a room with nothing but the even light of a studio, there is nothing to see.
    if (!this.banks.length && !this.murk.x && !this.sea && (haze.x + G.gFogMix.value.z + Math.max(0, p.dust) < 1e-6 || light.x + light.y + light.z <= 0 && !p.lights.n && !p.gpu.common)) return false
    const [cells, layers] = p.quality.air, size = Math.max(0.05, p.size), room = Math.max(4, 4 * Math.round(Math.sqrt(Math.min(cells * share, w * h / 9) * h / w) / 4)), across = Math.min(2048 /* a window as flat as a line */, Math.max(4, 4 * Math.round(room * w / h / 4))); let q = this.grids.get(cam)
    // A screen that grows or shrinks a little keeps what its cells know.
    if (!q || Math.abs(q.w - across) > 4 || Math.abs(q.h - room) > 4 || q.d !== layers) { q?.dispose(); this.grids.set(cam, q = new Grid(p.gpu, across, room, layers)); E.fresh.value = 1 } q.used = p.gpu.frame
    // It begins where the haze does, and reaches as far as shadows of the sun do; at night as far as lamps are seen.
    const from = Math.max(0, haze.w * 0.9 - 2 * size), sun = E.sunParts.value.y, far = from + (sun > 0 ? Math.min(220, Math.max(30, sun * 1.05)) : 80 * size), first = (2 ** GROWS - 1) / (far - from)
    at.set(from, first, 1 / GROWS, 1); return true
  }
  /** What the eye of a mirror or a portal saw last, if that was a moment ago: a matrix from the world to its screen. */
  last(cam: Camera, now: Matrix4, time: number): Matrix4 | undefined { const q = this.grids.get(cam)!, ok = time >= q.time && time - q.time < 0.5 && q.turn > 0; q.time = time; _m.copy(q.from); q.from.copy(now); return ok ? _m : undefined }
  /** Fills it, and gives back what shaders are to look into. cut: there is no air on the far side of that. */
  fill(cam: Camera, cut?: Plane): GPUTextureView {
    const { p } = this, q = this.grids.get(cam)!, { sun, light, sum } = this.work(), E = p.eyes, L = light.uniforms, S = sum.uniforms, P = p.post, c = GLOBALS.gSunColor.value, shines = c.x + c.y + c.z > 0
    L.dust.value.set(Math.max(0, p.dust), p.dust > 0 ? this.dust : 0); L.wide.value = 2 / (E.proj.value.elements[5] * q.h); sun.uniforms.wide.value = 8 * Math.max(0.05, p.size); sun.uniforms.fresh.value = q.shone === q.turn ? 0.06 : 1 /* it has been away */; L.power.value.set(this.power.x * P.rays, this.power.y * Math.min(1, P.rays * 2), this.power.z * Math.min(1, P.rays * 2)); L.many.value = this.pick(E.eye.value); L.sea.value = this.sea ?? DRY; if (cut) L.cut.value.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant); else L.cut.value.set(0, 0, 0, 1); L.turn.value = q.turn % 4096; light.onto.now.sheet = q.now; S.now.value = q.now; sum.onto.upto.sheet = q.upto; S.old.value.copy(q.old)
    const rounds = p.anew ? ROUNDS : 1, each = p.anew ? 1 : 2; L.each.value.set(each, q.turn % each); for (let i = 0; i < rounds; i++) {
      const last = q.turn & 1, next = ++q.turn & 1; L.sunny.value = q.sunny[next]; if (shines) { sun.uniforms.was.value = q.sunny[last]; sun.onto.sunny.sheet = q.sunny[next]; q.shone = q.turn; p.work(sun, [q.w / 4, q.h / 4, Math.ceil(q.d / 4)], i) }
      S.was.value = q.kept[last]; sum.onto.kept.sheet = q.kept[next]; p.work(light, [q.w / 4, q.h / 4, Math.ceil(q.d / 4 / each)], i); p.work(sum, [Math.ceil(q.w / 8), Math.ceil(q.h / 8)], i)
    }
    q.old.copy(E.air.value); return q.upto.card.view
  }
  /** Writes down the banks that are nearest to an eye. */
  private pick(eye: Vector3): number {
    const list = this.banks.filter((b) => b.thick > 1e-4), far = (b: Bank) => Math.hypot(Math.max(0, Math.abs(eye.x - b.mid.x) - b.half.x), Math.max(0, Math.abs(eye.y - b.mid.y) - b.half.y), Math.max(0, Math.abs(eye.z - b.mid.z) - b.half.z)); if (list.length > BANKS) { list.sort((a, b) => far(a) - far(b)); list.length = BANKS }
    list.forEach((b, i) => this.bank.set([b.mid.x, b.mid.y, b.mid.z, b.kind, b.half.x, b.half.y, b.half.z, b.high, b.color.r, b.color.g, b.color.b, b.thick, b.flow.x, b.flow.y, b.flow.z, 1 / b.swirl], i * BANK * 4)); return list.length
  }
  /** Forgets all views, and the water they were under: when a scene begins, or the card is another one. */
  drop() { for (const q of this.grids.values()) q.dispose(); this.grids.clear(); this.sea = undefined }
  /** @internal the card is another one */ rest() { this.drop(); this.works.clear(); this.empty?.dispose(); this.empty = undefined }
}
