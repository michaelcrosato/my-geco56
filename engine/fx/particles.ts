// Every flat particle in the game, in one draw call: moved here on the processor, sorted for each eye, shaped and lit by one shader.
// A "style" is one row of a table texture: colours, size, wear, brightness over life, and how it takes light. Particles only carry which row they use.
import { CustomBlending, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, UnsignedIntType, Vector4, ZeroFactor, type Camera } from 'three'
import { clamp, Rng, fxRng } from '../core/math'
import { GLOBALS } from '../gpu/globals'
import { Shader } from '../gpu/shader'
import { part, type Uniforms } from '../gpu/wgsl'

/** Numbers kept for each particle, for each row's motion, and for each emitter; and how many whole numbers of 4 bytes the graphics card gets for a particle. */
export const P = 20, PH = 13, EM = 14
const INST = 8, WIDE = 45, STEPS = 16
export const MAX_ROWS = 1024, MAX_EMITTERS = 256

/** Where things are in a particle. */
export const enum F { x, y, z, vx, vy, vz, nx, ny, nz, age, life, size, rot, spin, seed, floor, gain, row, em, r }
/** Where things are in a row's motion. aim: what turns it, 0 its motion, 1 the surface it lies on, 2 nothing. */
export const enum M { drag, gravity, wind, turb, turbScale, bounce, stick, orbit, home, trail, end, aim, land }
/** How a particle is turned. */
export const enum Turn { face, along, flat, up }

/** How one kind of particle looks. Lists have 16 values, spread over its life. */
export interface Visual {
  color: Float32Array /* rgb, opacity */; shape: Float32Array /* size, wear, brightness, heat */
  layer: number; layers: number; frames: number; turn: Turn
  lit: number; add: number; depth: number; orb: number
  cut: number; soft: number; noise: number; noiseScale: number
  driftX: number; driftY: number; warp: number; crisp: number
  stretch: number; aspect: number; bias: number; wipe: number
  core: [number, number, number, number]; deep: [number, number, number]; flip: number; /** Part of its height it is moved along its own upright: 0.5 stands it on its place. */ anchor: number; /** 1 for liquids: shiny. 2 for little pictures: a darker rim. 3 for flipbooks with fire in them. */ wet: number; /** How clear a liquid is. */ clear: number; /** For flat pictures: how much of their brightness comes from the light around them. */ shine: number
  /** The part of the picture that is drawn: left, bottom, right, top, -1 to 1. */ box: readonly number[]
  /** Of what the card moves by itself (swarm.ts): how it flies and lands, 16 numbers. */ swarm?: readonly number[]
}

/** What all shaders of effects share: their pictures and their noise, how hard the edges of cartoon looks are, the ink around their clouds and how much of it, and whether the scene gives no light from all around at all. */
export const fxUniforms = () => ({ atlas: { value: null as any, as: 'layers' as const }, noisy: { value: null as any }, crisp: { value: 0 }, ink: { value: new Vector4(0.05, 0.04, 0.08, 0) }, bare: { value: 0 } })
export type FxUniforms = ReturnType<typeof fxUniforms>

part('afloat', /* wgsl */`
#include shade
/// Light on what hangs in the air. From all around, out of one direction:
fn skyOn(d: vec3f) -> vec3f { return ambient(d) + m.bare * mix(0.12, 0.25, d.y * 0.5 + 0.5); }
/// What is left of that under trees and roofs: it has bounced around and lost the blue of the sky.
fn skyUnder(c: vec3f, at: vec3f) -> vec3f { let see = skyAt(at, vec3f(0, 1, 0)); return mix(lum(c) * vec3f(1.08, 1.0, 0.9), c, see) * see; }
/// How wide a pixel is that many metres straight ahead. What is thinner than two or three of them would come and go with every step: it is drawn wider and fainter instead, with as much light in all.
fn pixelAt(far: f32) -> f32 { return 2.0 * max(far, 0.1) / (g.proj[1][1] * g.size.y); }
/// From the sun, with its shadow and those of the clouds: how much of its colour gets there.
fn sunOn(at: vec3f, depth: f32) -> f32 { if (max3(g.sunColor) <= 0.0) { return 0.0; } return sunPlain(at, depth) * cloudAt(at.xz) / PI; }
/// From all lamps near a corner. ways gets where its red, its green and its blue come from: smoke between lamps of several colours shows each of them on the side that faces it. A torch in the hand does not burn dust and drops to white.
fn lampsOn(at: vec3f, size: f32, clip: vec4f, depth: f32, ways: ptr<function, mat3x3f>) -> vec3f {
  var sum = vec3f(0); var all = mat3x3f(); let px = clamp((clip.xy / max(clip.w, 1e-3) * vec2f(0.5, -0.5) + 0.5) * g.size, vec2f(0), g.size - 1.0); let near = lampCount(vec4f(px, 0, 1), depth);
  for (var i = 0u; i < near.y; i++) {
    let l = lampAt(near.x + i); let v = l.at - at; let d2 = dot(v, v); if ((l.range > 0.0 && d2 >= l.range * l.range) || any(at < l.lo) || any(at > l.hi)) { continue; } let to = v / (sqrt(d2) + 1e-4); var k = fall(sqrt(d2 + 0.5 + size * size * 0.15), l.range, l.decay);
#if CONES
    if (l.kind > 0.5) { let c0 = dot(to, l.dir); if (c0 <= l.outer) { continue; } if (l.kind > 1.5) { k *= torch(to, l.dir, c0, l.inner); } else { k *= smoothstep(l.outer, l.inner, c0); } k *= lampShade(l, at, vec3f(0)); } if (k <= 0.0) { continue; }
#endif
    let c = l.color * k; sum += c; all += mat3x3f(to * c.r, to * c.g, to * c.b);
  }
  let k = 1.0 / (PI + max3(sum) * 0.12); *ways = all * k; return sum * k;
}
`)
/** Columns of the table: 0 to 15 colour and opacity over life, 16 to 31 size, wear, brightness and heat, 32 to 40 what never changes, 41 to 44 how a swarm moves. */
const CODE = /* wgsl */`#include afloat, behind
struct In { a: vec4u, b: vec4u }
struct Vary {
  uv: vec4f,          // its place in the picture, and in the noise
  color: vec4f,
  now: vec4f,         // wear, brightness, heat, metres straight ahead
  mixes: vec4f,       // how much it ripples, takes light and adds; over how many metres it fades into what is solid
  sky: vec4f,         // light from all around, and how much more of it comes from above
  lamp: vec4f,        // light of lamps; what sort it is: 1 wiped along a stroke, 2 a liquid, 3 a little picture, 4 a flipbook with fire in it
  red: vec4f,         // where the red of that comes from, as the eye sees it, times how much of it there is; its width in metres
  green: vec4f,       // the same for its green; how much of the sun it gets
  blue: vec4f,        // and for its blue
  axes: vec4f,        // its right and its up on the screen
  @flat air: vec4f,
  @flat pic: vec4f,   // two layers and how far it is between them; 1 an orb, 2 a cage
  @flat cut: vec4f,   // where its edge is, how soft, how ragged, how hard under cartoon looks
  @flat core: vec4f,
  @flat deep: vec4f,  // and how clear a liquid is
}
fn style(x: i32, y: i32) -> vec4f { return textureLoad(table, vec2i(x, y), 0); }
@vertex fn corner(in: In, @builtin(vertex_index) i: u32) -> Vary {
  var v: Vary; v.clip = vec4f(2, 2, 2, 1); let row = i32(in.b.w & 65535u); let gain = unpack2x16unorm(in.b.w).y; let ages = unpack2x16unorm(in.b.z); let seed = ages.y;
  let k = i32(ages.x * ${STEPS - 1}.0); let next = min(k + 1, ${STEPS - 1}); let t = ages.x * ${STEPS - 1}.0 - f32(k); let color = mix(style(k, row), style(next, row), t); let now = mix(style(16 + k, row), style(16 + next, row), t);
  let w = bitcast<f32>(in.a.w) * now.x; if (color.a * gain <= 0.002 || w <= 0.0) { return v; }
  let a = style(32, row); let b = style(33, row); let c = style(34, row); let d = style(35, row); let e = style(36, row); let more = style(39, row); v.core = style(37, row); let deep = style(38, row); v.deep = vec4f(deep.rgb, more.z);
  let box = style(40, row); let q = 0.5 * vec2f(select(box.x, box.z, i == 1u || i == 2u), select(box.y, box.w, i > 1u)); var at = bitcast<vec3f>(in.a.xyz); let to = normalize(g.eye - at + 1e-5); let R = g.toWorld[0].xyz; let U = g.toWorld[1].xyz; var X: vec3f; var Y: vec3f; var h = w * e.y;
  let dir = vec3f(unpack2x16float(in.b.x), unpack2x16float(in.b.y).x); let turned = f32(in.b.y >> 16u) * 9.58738e-5; let cr = cos(turned); let sr = sin(turned); let turn = i32(a.w + 0.5);
  if (turn == 1) { let fast = length(dir); Y = select(vec3f(0, 1, 0), dir / max(fast, 1e-3), fast > 1e-3); X = cross(Y, to); let l = length(X); X = select(R, X / max(l, 1e-3), l > 0.02); let longer = fast * e.x; h += longer; at -= Y * longer * 0.5; }
  else if (turn == 2) { let n = normalize(dir + vec3f(0, 1e-6, 0)); var z = select(vec3f(0, 1, 0), vec3f(0, 0, 1), abs(n.y) > 0.5); z = normalize(z - n * dot(n, z)); Y = z * cr + cross(n, z) * sr; X = cross(Y, n); }
  else if (turn == 3) { X = normalize(cross(vec3f(0, 1, 0), to) + R * 1e-3); Y = normalize(vec3f(0, 1, 0) + X * sr); X = normalize(cross(Y, to)); }
  else { X = R * cr + U * sr; Y = U * cr - R * sr; }
  if (deep.a > 0.5 && fract(seed * 7.31) > 0.5) { X = -X; } at += Y * h * more.x; let mid = dot(at - g.eye, g.look); let orb = b.w > 0.5; var seen = select(smoothstep(0.12, 0.2 + min(w, 2.4) * 0.45, mid), 1.0, orb); if (e.z < 0.0) { seen *= smoothstep(-0.4 * e.z, -e.z, mid); }
  // What is big and lies over a fighter thins out: a burst is seen round them, not on them.
  let big = smoothstep(0.22, 0.7, max(w, h)); if (g.clear[0].w > 0.0 && big > 0.0 && !orb) { for (var j = 0; j < 8; j++) {
    let who = g.clear[j].xyz - g.eye; let r = g.clear[j].w; let ahead = dot(who, g.look); let off = distance((at - g.eye) * (ahead / max(mid, 0.1)), who); if (r > 0.0 && mid <= ahead + r * 1.6) { seen *= 1.0 - big * 0.8 * (1.0 - smoothstep(r * 0.5 + w * 0.2, r + w * 0.62, off)); }
  } }
  let least = pixelAt(mid) * 5.0 / (box.zw - box.xy); let wide = max(w, least.x); let high = max(h, least.y); seen *= w / wide * h / high; if (color.a * gain * seen <= 0.002) { return v; }
  var p = at + X * q.x * wide + Y * q.y * high; let z = dot(p - g.eye, g.look); let nearer = max(1.0 - max(e.z, 0.0) / max(z, 0.1), 0.02); p = g.eye + (p - g.eye) * nearer; v.clip = g.viewProj * vec4f(p, 1);
  v.color = vec4f(color.rgb * (0.9 + 0.2 * fract(seed * 3.77)), color.a * gain * seen); v.now = vec4f(now.yzw, z * nearer); v.mixes = vec4f(d.z, b.x, b.y, max(b.z * w, 0.02));
  let frame = select(floor(seed * a.y * 0.9999), ages.x * a.z * a.y + select(floor(seed * a.y), 0.0, a.z == 1.0), a.z > 0.0); v.pic = vec4f(a.x + wrap(floor(frame), a.y), a.x + wrap(floor(frame) + 1.0, a.y), select(0.0, fract(frame), a.z > 0.0), b.w);
  v.cut = vec4f(c.xyz, select(max(d.w, m.crisp), 0.0, d.w < 0.0)); v.uv = vec4f(q + 0.5, q * vec2f(1, h / w) * c.w + vec2f(seed * 17.3, seed * 9.7) + d.xy * ages.x); v.axes = vec4f(dot(X, R), dot(X, U), dot(Y, R), dot(Y, U));
  v.red.w = w; v.lamp.w = select(e.w, 1.0 + more.y, more.y > 0.5);
  if (b.x + more.w > 0.0) {
    var ways: mat3x3f; let lamps = lampsOn(p, w, v.clip, v.now.w, &ways); let sun = sunOn(p, mid); let up = skyOn(vec3f(0, 1, 0)); let side = skyOn(vec3f(to.x, 1e-3, to.z));
    if (b.x > 0.0) {
      let down = skyOn(vec3f(0, -1, 0)); let both = dot(up + down, vec3f(0.3)); v.sky = vec4f(skyUnder((up + down + side) / 3.0, p), select(0.0, clamp(dot(up - down, vec3f(0.3)) / both, -0.8, 0.8), both > 1e-5));
      let seen = mat3x3f(g.view[0].xyz, g.view[1].xyz, g.view[2].xyz) * ways; v.lamp = vec4f(lamps, v.lamp.w); v.red = vec4f(seen[0], w); v.green = vec4f(seen[1], sun); v.blue = vec4f(seen[2], 0);
    } else { v.color = vec4f(v.color.rgb * mix(vec3f(1), skyUnder((up + side) * 0.5, p) + (g.sunColor * sun + lamps) * 0.7, more.w), v.color.a); }
  }
  if (airThere()) { v.air = airAt(at, g.eye); } return v;
}
/// Ribs of a football-like cage, for energy shields: folds the ball into one of its 120 like corners.
fn cage(on: vec3f) -> f32 { let n = vec3f(-0.5, -0.809017, 0.309017); var p = on; for (var i = 0; i < 5; i++) { p = vec3f(abs(p.xy), p.z); p -= 2.0 * min(0.0, dot(p, n)) * n; } return min(abs(acos(clamp(dot(p, vec3f(0, 0.35682, 0.93417)), -1.0, 1.0)) - 0.355), abs(p.y * 0.94) + 0.02); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let wear = v.now.x; let heat = v.now.z; let crisp = v.cut.w; let power = v.now.y * (1.0 - 0.32 * crisp); let lit = v.mixes.y; let wide = v.red.w; let sort = v.lamp.w; let gap = behindDepth(screenUv(v.clip)) - v.now.w; let nz = textureSample(noisy, noisyS, v.uv.zw); var s: vec4f; var f: f32; var n: vec3f;
  if (v.pic.w > 0.5) {
    let p = v.uv.xy * 2.0 - 1.0; let r2 = dot(p, p); if (r2 > 1.0) { discard; } n = vec3f(p, sqrt(max(1.0 - r2, 0.0)));
    let on = (g.toWorld * vec4f(n, 0)).xyz; let rim = pow(1.0 - n.z, 2.4); let hit = pow2(1.0 - clamp(abs(gap + n.z * wide * 0.5) / (0.05 + wide * 0.07), 0.0, 1.0)); let web = select(0.0, smoothstep(0.05, 0.0, cage(on)), v.pic.w > 1.5); let flow = textureSample(noisy, noisyS, on.xy * 0.6 + vec2f(on.z * 0.3, on.z * 0.4 - g.time * 0.12)).b;
    f = clamp(rim * 0.95 + 0.05 + web * 0.3 * (0.35 + rim) + hit * 0.9 + flow * flow * 0.16 * v.cut.z, 0.0, 1.0) * smoothstep(1.0, 0.94, r2); s = vec4f(0.5, 0.5, hit * 0.8 + rim * rim * 0.8 + web * 0.15, f);
  } else {
    let uv = v.uv.xy + (nz.xy - 0.5) * v.mixes.x; s = textureSample(atlas, atlasS, uv, i32(v.pic.x + 0.5)); if (v.pic.z > 0.0) { s = mix(s, textureSample(atlas, atlasS, uv, i32(v.pic.y + 0.5)), v.pic.z); }
    var xy = (s.x * 2.0 - 1.0) * v.axes.xy + (s.y * 2.0 - 1.0) * v.axes.zw; let l = dot(xy, xy); if (l > 0.98) { xy *= 0.99 / sqrt(l); } n = vec3f(xy, sqrt(max(1.0 - dot(xy, xy), 0.0)));
    f = s.a * (1.0 + v.cut.z * (nz.z * 2.0 - 1.15));
  }
  let lo = mix(v.cut.x, 1.03, wear); let w = v.cut.y * (1.0 - wear * 0.45); var a = smoothstep(lo, lo + w, f); let sharp = fwidth(f) * 0.75 + 1e-4; if (crisp > 0.0) { a = mix(a, smoothstep(lo + w * 0.3 - sharp, lo + w * 0.3 + sharp, f), crisp); }
  if (sort > 0.5 && sort < 1.5) { let head = heat * 1.15; let tail = (heat - 1.0) * 1.4; a *= smoothstep(head, head - 0.14, s.x) * smoothstep(tail - 0.4, tail, s.x); }
  a *= v.color.a; if (v.mixes.w < 90.0 && v.pic.w < 0.5) { a *= clamp((gap + select(0.0, n.z * wide * 0.22 * s.a, lit > 0.0)) / v.mixes.w, 0.0, 1.0); } if (a < 0.003) { discard; }
  let sunV = (g.view * vec4f(g.sunDir, 0)).xyz; let up = g.view[1].xyz; let sun = g.sunColor * v.green.w; let toLamps = vec3f(dot(n, v.red.xyz), dot(n, v.green.xyz), dot(n, v.blue.xyz)) / max(v.lamp.rgb, vec3f(1e-4)); var light = vec3f(0);
  if (lit > 0.0) {
    var k = clamp((dot(n, sunV) + 0.35) / 1.35, 0.0, 1.0); var dark = select(1.0 - 0.45 * s.b, 1.0, sort > 3.5); var high = dot(n, up); var lamp = max(0.45 + 0.75 * toLamps, vec3f(0));
    if (crisp > 0.0) { // two flat tones, split along the whole cloud more than along each lobe
      let p = v.uv.xy * 2.0 - 1.0; let b = p.x * v.axes.xy + p.y * v.axes.zw; let all = dot(normalize(mix(n, vec3f(b, sqrt(max(1.0 - dot(b, b), 0.05))), 0.55)), sunV);
      k = mix(k, 0.42 + 0.4 * smoothstep(0.1, 0.16, all), crisp); dark = mix(dark, 1.0 - 0.16 * smoothstep(0.6, 0.66, s.b), crisp); high = mix(high, 0.25, crisp); lamp = mix(lamp, select(vec3f(0.55), vec3f(1), lamp > vec3f(0.6)), crisp);
    }
    let through = pow(max(-sunV.z, 0.0), 3.0) * (1.0 - smoothstep(0.1, 0.8, s.a)) * 0.9;
    light = v.sky.rgb * (1.0 + v.sky.w * high) * dark + sun * (k * dark + through + 0.12) + v.lamp.rgb * lamp * mix(1.0, dark, 0.5);
  }
  var c = v.color.rgb * (light * lit + power);
  if (v.core.a > 0.0) {
    if (sort > 3.5) { let h = clamp(s.b * heat, 0.0, 1.0); c = c * (1.0 - h) + mix(v.deep.rgb, v.core.rgb, h) * h * v.core.a; }
    else if (lit > 0.0 && sort != 1.0) {
      let b = s.b * 0.42 + nz.w * 0.3 + s.a * 0.42; var h = smoothstep(1.12 - heat, 1.55 - heat, b + heat * 0.25); var t = clamp(h * (0.08 + 0.5 * n.z + 0.95 * (b - 0.34)) * (0.55 + 0.4 * heat), 0.0, 1.0);
      if (crisp > 0.0) { t = mix(t, select(select(0.12, 0.5, t > 0.26), 1.0, t > 0.52), crisp); h = mix(h, step(0.3, h), crisp); }
      c = c * (1.0 - 0.8 * h) + mix(v.deep.rgb, v.core.rgb, t) * h * (mix(0.3, 0.62, crisp) + mix(0.7, 0.38, crisp) * t) * v.core.a * (1.0 - 0.66 * crisp);
    } else { let h = mix(s.b, smoothstep(0.45, 0.55, s.b), crisp); c = c * (1.0 - h * 0.6) + v.core.rgb * h * v.core.a * max(power, 0.35); }
  }
  if (m.ink.a > 0.0 && crisp > 0.5 && lit > 0.0) { c = mix(c, m.ink.rgb, (1.0 - smoothstep(lo + w * 0.3 + 0.07, lo + w * 0.3 + 0.12, f)) * m.ink.a); }
  if (sort > 2.5 && sort < 3.5) { c *= mix(0.3, 1.0, smoothstep(lo + w * 0.7, lo + w * 2.0, f)) * (0.85 + 0.3 * v.uv.y); }
  else if (sort > 1.5 && sort < 2.5) { // liquids: a clear body, a bright rim, sharp lights
    let rim = pow(1.0 - n.z, 2.0); let s1 = pow(max(dot(n, normalize(sunV + vec3f(0, 0, 1))), 0.0), 70.0) * 2.2; let s2 = smoothstep(0.55, 0.75, dot(n, normalize(up + vec3f(-0.5, 0, 0.9)))) * 0.22; let sky = v.sky.rgb * (1.0 + v.sky.w) * 1.25;
    a *= mix(1.0, clamp(0.16 + rim * 0.75 + s1 + s2, 0.0, 1.0), v.deep.w); c = mix(c, sky, rim * mix(0.14, 0.8, v.deep.w)) + sun * s1 + sky * s2 + min(v.lamp.rgb, vec3f(2)) * pow(max(toLamps, vec3f(0)), vec3f(12)) * 0.16;
  }
  let k = a * (1.0 - v.mixes.z); return vec4f(mix(c * a, v.air.rgb * k, v.air.a), k);
}`

const NO_SWARM = new Array(16).fill(0)

/** Swirling air: a small block of curling directions that repeats. */
function swirls() {
  const N = 32, W = N - 1, r = new Rng('swirl'), pot = [0, 1, 2].map(() => { const p = new Float32Array(N * N * N); for (let i = 0; i < p.length; i++) p[i] = r.next() - 0.5; return p }), row = new Float32Array(N + 6)
  // Each is made soft along all three ways, twice: rows of numbers that lie 1, N and N * N apart, and go on at the other end.
  for (const p of pot) for (let pass = 0; pass < 2; pass++) for (const step of [1, N, N * N]) for (let u = 0; u < N * N; u++) {
    const from = step === 1 ? u * N : step === N ? (u >> 5) * N * N + (u & W) : u; for (let i = 0; i < N + 6; i++) row[i] = p[from + (i - 3 & W) * step]
    for (let i = 0; i < N; i++) p[from + i * step] = (row[i] + row[i + 1] + row[i + 2] + row[i + 3] + row[i + 4] + row[i + 5] + row[i + 6]) / 7
  }
  const out = new Float32Array(N * N * N * 3), [a, b, c] = pot; let sum = 0
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 3) {
    const q = (z * N + y) * N, X = q + (x + 1 & W), x0 = q + (x - 1 & W), Y = (z * N + (y + 1 & W)) * N + x, y0 = (z * N + (y - 1 & W)) * N + x, Z = ((z + 1 & W) * N + y) * N + x, z0 = ((z - 1 & W) * N + y) * N + x
    out[i] = c[Y] - c[y0] - (b[Z] - b[z0]); out[i + 1] = a[Z] - a[z0] - (c[X] - c[x0]); out[i + 2] = b[X] - b[x0] - (a[Y] - a[y0]); sum += out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2
  }
  const k = 1 / Math.sqrt(sum / (N * N * N)); for (let i = 0; i < out.length; i++) out[i] *= k
  return out
}

/** Called when a particle that leaves things behind, or bursts at its end, does so. scale is how much bigger than usual it is. */
export type Shed = (x: number, y: number, z: number, vx: number, vy: number, vz: number, em: number, scale: number) => void

export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>
  /** All particles, P numbers each; the first n are alive. */
  readonly d: Float32Array; n = 0
  /** How each row moves, PH numbers each. */
  readonly motion = new Float32Array(MAX_ROWS * PH)
  /** What each emitter did since the last frame, EM numbers each: dx, dy, dz, opacity, its place, 1 if there is a goal, the goal, the axis things circle around. */
  readonly em = new Float32Array(MAX_EMITTERS * EM)
  /** Functions called while particles live or when they end. Rows point at them by number + 1. */
  readonly sheds: { rate: number; fn: Shed }[] = []
  private readonly table: Float32Array; readonly tab: DataTexture; private readonly inst: InstancedInterleavedBuffer; /** The same bytes as fractions. */ private readonly fine: Float32Array
  private readonly bucket: Uint16Array; private readonly heads = new Uint32Array(4097); /** Made with the rest, not when the first spark flies: that is when the picture must not wait. */ private readonly field = swirls(); private time = 0
  /** How many were drawn in the last view. */
  drawn = 0
  rows = 0
  constructor(readonly cap: number, shared: Uniforms) {
    this.d = new Float32Array(cap * P); this.bucket = new Uint16Array(cap)
    this.table = new Float32Array(WIDE * MAX_ROWS * 4); this.tab = new DataTexture(this.table, WIDE, MAX_ROWS, RGBAFormat, FloatType); this.tab.minFilter = this.tab.magFilter = NearestFilter; this.tab.needsUpdate = true
    // 32 bytes for each: place and size, then packed two by two its direction and turn, age and seed, style and opacity.
    const geo = new InstancedBufferGeometry(), words = new Uint32Array(cap * INST); this.fine = new Float32Array(words.buffer); this.inst = new InstancedInterleavedBuffer(words, INST); this.inst.setUsage(DynamicDrawUsage); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = 0
    ;['a', 'b'].forEach((k, i) => geo.setAttribute(k, Object.assign(new InterleavedBufferAttribute(this.inst, 4, i * 4), { gpuType: UnsignedIntType })))
    // In the alpha of the picture they leave how much of the solid scene still shows, so that ink lines are not drawn over smoke.
    this.mesh = new Mesh(geo, new Shader({ name: 'particles', code: CODE, uniforms: { ...shared, table: { value: this.tab } }, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, side: 2 }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.name = 'particles'; this.mesh.matrixAutoUpdate = false
    for (let i = 0; i < MAX_EMITTERS; i++) this.em[i * EM + 3] = 1
  }
  /** Writes one row of the table and gives its number. */
  addRow(v: Visual, motion: ArrayLike<number>, row = this.rows < MAX_ROWS ? this.rows++ : this.rows++ % MAX_ROWS): number {
    row %= MAX_ROWS; const t = this.table, o = row * WIDE * 4; t.set(v.color, o); t.set(v.shape, o + 64)
    t.set([v.layer, v.layers, v.frames, v.turn, v.lit, v.add, v.depth, v.orb, v.cut, v.soft, v.noise, v.noiseScale, v.driftX, v.driftY, v.warp, v.crisp, v.stretch, v.aspect, v.bias, v.wipe, ...v.core, ...v.deep, v.flip, v.anchor, v.wet, v.clear, v.shine, ...v.box, ...(v.swarm ?? NO_SWARM)], o + 128)
    this.motion.set(motion, row * PH); this.tab.addUpdateRange(o, WIDE * 4); this.tab.needsUpdate = true; return row
  }
  /** Makes room for one more particle and says where it starts in d, or -1 when there is no room. */
  add(): number { if (this.n >= this.cap) return -1; return this.n++ * P }
  clear() { this.n = 0 }
  /** Takes away all of one emitter. */
  drop(em: number) { const { d } = this; for (let i = this.n - 1; i >= 0; i--) if (d[i * P + F.em] === em && i < --this.n) d.copyWithin(i * P, this.n * P, this.n * P + P) }

  /** Moves everything. */
  step(dt: number) {
    if (!this.n) return
    const d = this.d, m = this.motion, em = this.em, wind = GLOBALS.gWind.value, wx = wind.x * wind.z * 2.4, wz = wind.y * wind.z * 2.4, swirl = this.field, later: number[] = []
    this.time += dt; const flow = this.time * 1.7
    let n = this.n
    for (let i = 0, k = 0; i < n;) {
      const age = d[k + F.age] + dt, life = d[k + F.life], q = d[k + F.row] * PH, e = d[k + F.em] * EM
      if (age >= life) {
        const end = m[q + M.end]; if (end) later.push(end - 1, d[k], d[k + 1], d[k + 2], d[k + F.vx], d[k + F.vy], d[k + F.vz], d[k + F.em], d[k + F.size])
        if (i < --n) d.copyWithin(k, n * P, n * P + P); continue
      }
      d[k + F.age] = age
      const stick = m[q + M.stick]; let x = d[k], y = d[k + 1], z = d[k + 2]
      if (stick !== 0 && e) { x += em[e] * stick; y += em[e + 1] * stick; z += em[e + 2] * stick }
      if (age > 0) {
        let vx = d[k + F.vx], vy = d[k + F.vy], vz = d[k + F.vz]
        const drag = m[q] * dt, slow = 1 / (1 + drag), blow = drag * m[q + M.wind], turb = m[q + M.turb]
        vy -= m[q + M.gravity] * dt
        if (turb !== 0) { const s = m[q + M.turbScale], j = (((z * s + flow * 0.6 + 512) & 31) * 1024 + ((y * s - flow + 512) & 31) * 32 + ((x * s + 512) & 31)) * 3, f = turb * dt; vx += swirl[j] * f; vy += swirl[j + 1] * f; vz += swirl[j + 2] * f }
        vx = (vx + blow * wx) * slow; vy *= slow; vz = (vz + blow * wz) * slow
        x += vx * dt; y += vy * dt; z += vz * dt
        const orbit = m[q + M.orbit]
        if (orbit !== 0) {
          const a = orbit * dt, c = Math.cos(a), s = Math.sin(a), ax = em[e + 11], ay = em[e + 12], az = em[e + 13], rx = x - em[e + 4], ry = y - em[e + 5], rz = z - em[e + 6], k1 = (ax * rx + ay * ry + az * rz) * (1 - c), k2 = (ax * vx + ay * vy + az * vz) * (1 - c)
          x = em[e + 4] + rx * c + (ay * rz - az * ry) * s + ax * k1; y = em[e + 5] + ry * c + (az * rx - ax * rz) * s + ay * k1; z = em[e + 6] + rz * c + (ax * ry - ay * rx) * s + az * k1
          const ux = vx * c + (ay * vz - az * vy) * s + ax * k2, uy = vy * c + (az * vx - ax * vz) * s + ay * k2; vz = vz * c + (ax * vy - ay * vx) * s + az * k2; vx = ux; vy = uy
        }
        const home = m[q + M.home]
        if (home !== 0 && em[e + 7]) { const t = age / life, h = 1 - Math.exp(-home * t * t * dt / Math.max(0.04, 1 - t)); x += (em[e + 8] - x) * h; y += (em[e + 9] - y) * h; z += (em[e + 10] - z) * h; vx *= 1 - h; vy *= 1 - h; vz *= 1 - h }
        const bounce = m[q + M.bounce]
        if (bounce < -1.5) { const low = d[k + F.floor] + d[k + F.r] * Math.min(1, age / life * 5); if (y < low) { y = low; if (vy < 0) vy = 0 } }
        else if (bounce >= 0) { const low = d[k + F.floor] + d[k + F.r]; if (y < low && vy <= 0) {
            const land = m[q + M.land]; if (land) { later.push(land - 1, x, d[k + F.floor], z, vx, vy, vz, d[k + F.em], d[k + F.size]); if (i < --n) d.copyWithin(k, n * P, n * P + P); continue }
            y = low; vy = vy < -0.6 ? -vy * bounce : 0; vx *= 0.72; vz *= 0.72; d[k + F.spin] *= 0.6
          } }
        d[k + F.vx] = vx; d[k + F.vy] = vy; d[k + F.vz] = vz; d[k + F.rot] += d[k + F.spin] * dt
        const tr = m[q + M.trail]; if (tr && fxRng.next() < this.sheds[tr - 1].rate * dt) later.push(tr - 1, x, y, z, vx, vy, vz, d[k + F.em], d[k + F.size])
      }
      d[k] = x; d[k + 1] = y; d[k + 2] = z
      i++; k += P
    }
    this.n = n
    for (let i = 0; i < later.length; i += 9) this.sheds[later[i]].fn(later[i + 1], later[i + 2], later[i + 3], later[i + 4], later[i + 5], later[i + 6], later[i + 7], later[i + 8])
  }

  /** Sorts from far to near for a camera and hands the result to the graphics card. */
  view(cam: Camera) {
    const d = this.d, n = this.n, m = this.motion, b = this.bucket, heads = this.heads, fine = this.fine, out = this.inst.array as Uint32Array, c = cam.matrixWorld.elements, cx = c[12], cy = c[13], cz = c[14], fx = -c[8], fy = -c[9], fz = -c[10]
    heads.fill(0); let count = 0
    for (let i = 0, k = 0; i < n; i++, k += P) {
      const s = d[k + F.size] * 3, depth = d[k + F.age] < 0 ? -1e9 : (d[k] - cx) * fx + (d[k + 1] - cy) * fy + (d[k + 2] - cz) * fz
      if (depth < -s) { b[i] = 65535; continue }
      const q = depth > 0 ? Math.sqrt(depth) * 260 | 0 : 0; heads[b[i] = q > 4095 ? 4095 : q]++; count++
    }
    // Where each depth ends in the list, counted from the far side.
    let at = 0; for (let i = 4095; i >= 0; i--) { at += heads[i]; heads[i] = at }
    for (let i = 0, k = 0; i < n; i++, k += P) {
      const q = b[i]; if (q === 65535) continue
      const o = --heads[q] * INST, row = d[k + F.row], aim = m[row * PH + M.aim]
      fine[o] = d[k]; fine[o + 1] = d[k + 1]; fine[o + 2] = d[k + 2]; fine[o + 3] = d[k + F.size]; let turn = (d[k + F.rot] * 10430.378 & 65535) << 16
      if (aim < 2) { const a = k + (aim ? F.nx : F.vx); out[o + 4] = half(d[a]) | half(d[a + 1]) << 16; turn |= half(d[a + 2]) } out[o + 5] = turn
      out[o + 6] = d[k + F.age] / d[k + F.life] * 65535 | d[k + F.seed] * 65535 << 16; out[o + 7] = row | clamp(d[k + F.gain] * this.em[d[k + F.em] * EM + 3]) * 65535 << 16
    }
    this.mesh.geometry.instanceCount = this.drawn = count
    if (count) { this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, count * INST); this.inst.needsUpdate = true }
  }
}
const _f = new Float32Array(1), _i = new Int32Array(_f.buffer)
/** A number in 16 bits, as graphics cards read it. */
const half = (x: number) => { _f[0] = x; const b = _i[0], e = (b >> 23 & 255) - 112; return b >> 16 & 0x8000 | (e <= 0 ? 0 : e > 30 ? 0x7bff : e << 10 | b >> 13 & 1023) }
