// Small hard bits by the ten thousand: sparks that skip over a floor, drops, grit, leaves, snow. The graphics card throws, moves and lights them by itself: the game only says "four hundred sparks, from here, that way".
// Right after everything solid is drawn one compute shader (FLY) goes through all that are alive. That picture tells how far away things are at every pixel, so whatever is seen stops them: a floor, a roof, a shoulder,
// a car. They bounce off it, slide, lie there or burst, as their recipe says. Beside the picture and behind things they know only the height of the ground where they began. The same shader lights each of them once
// and writes down where its four corners lie, so drawing them is cheap. Particles whose order matters, such as smoke and fire, stay with the processor (particles.ts).
// They live in blocks of 64. The processor knows how long everything lasts, so it hands out blocks and takes them back without ever asking the card, and only blocks in which something may be alive cost anything.
import { BufferAttribute, CustomBlending, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, UnsignedIntType, Vector3, Vector4, ZeroFactor, type Box3, type Texture } from 'three'
import type { Entity } from '../core/entity'
import { clamp, fxRng } from '../core/math'
import type { Gpu } from '../gpu/gpu'
import { Shader } from '../gpu/shader'
import { part, type Uniforms } from '../gpu/wgsl'
import { Work } from '../gpu/work'
import type { Eye } from '../render/eyes'
import type { Pipeline } from '../render/pipeline'
import type { Layer } from './recipe'

/** How a bit is drawn, and what becomes of it where it lands. */
export const LOOKS = { dot: 0, streak: 1, drop: 2, leaf: 3, petal: 4, paper: 5, shard: 6, picture: 7, rain: 8 } as const, LANDS = { through: 0, bounce: 1, lie: 2, ring: 3, stain: 4, gone: 5 } as const
/** Where they start, and which way they go. */
const SHAPES: Record<string, number> = { ball: 0, shell: 1, disc: 2, ring: 3, line: 4, box: 5, body: 5 }, GOES: Record<string, number> = { out: 0, any: 1, in: 2, flat: 3, dir: 4, up: 4 }
/** Bytes of a bit, words of what is drawn of it, numbers of a throw, and how many share a block. */
const BIT = 48, WORDS = 10, JOB = 36, BLOCK = 64
/** As many owners as there are emitters (particles.ts), and numbers of each. The last of them stand for what falls around the eyes. */ const OWNERS = 256, OWN = 16
export const FALLS = 32

part('swarm', /* wgsl */`
#include maths
/// One of them. life: at that age it is over. size: below 0 over water, which stops it though it hides nothing. floor: the height of the ground where nobody sees any, or of that water; 1e6: it lies where the map of the roofs says, which knows heights only roughly, and has to be set down on what is seen. turn: how far round it is. what: its row in the table, whose it is, what it does just now, a number of chance.
struct Bit { at: vec3f, age: f32, vel: vec3f, life: f32, size: f32, floor: f32, turn: f32, what: u32 }
const FLIES = 0u; const LIES = 1u; const RINGS = 2u; const NEW = 3u;
fn rowOf(w: u32) -> i32 { return i32(w & 1023u); }
fn ownerOf(w: u32) -> u32 { return (w >> 10u) & 255u; }
fn roundOf(w: u32) -> u32 { return (w >> 18u) & 15u; }
fn doesOf(w: u32) -> u32 { return (w >> 22u) & 3u; }
fn doing(w: u32, does: u32) -> u32 { return (w & ~(3u << 22u)) | (does << 22u); }
/// A row of the table: colour and opacity over life, size and brightness over life, then what never changes.
fn style(x: i32, y: i32) -> vec4f { return textureLoad(table, vec2i(x, y), 0); }
/// Four numbers of chance, 0..1. k: which throw of the dice.
fn dice(i: u32, k: u32) -> vec4f {
  var v = vec4u(i, k, i ^ 0x9e3779b9u, k * 31u + 7u) * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> vec4u(16u);
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return vec4f(v >> vec4u(8u)) / 16777216.0;
}
/// Any direction, from two numbers of chance.
fn anyway(a: f32, b: f32) -> vec3f { let z = a * 2.0 - 1.0; let q = sqrt(max(1.0 - z * z, 0.0)); return vec3f(cos(b * 2.0 * PI) * q, z, sin(b * 2.0 * PI) * q); }
/// Two directions across a third.
fn across(n: vec3f) -> mat2x3f { let a = select(vec3f(0, 1, 0), vec3f(0, 0, 1), abs(n.y) > 0.5); let u = normalize(a - n * dot(n, a)); return mat2x3f(u, cross(n, u)); }
`)

/** Throws them. The words of a throw mean what they mean for particles of the processor: Effects.spawn(). */
const BEAR = /* wgsl */`#include swarm
struct Job { start: vec4f, goal: vec4f, way: vec4f, carry: vec4f, room: vec4f, speed: vec4f, life: vec4f, time: vec4f, what: vec4u }
@compute @workgroup_size(${BLOCK}) fn bear(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) one: u32) {
  // which throw, the first place it gets, how many of its bits stand in this block (256 more: nobody was here before), and the number of the first of them
  let s = segs[group.x]; let first = s.y % ${BLOCK}u; let i = s.y - first + one; if (one < first || one >= first + (s.z & 255u)) { if (s.z > 255u) { bits[i].life = 0.0; bits[i].age = 1.0; } return; }
  let J = jobs[s.x]; let nth = f32(s.w + one - first); let k = u32(m.deal); let a = dice(i, k); let b = dice(i, k + 1u); let c = dice(i, k + 2u); let d = dice(i, k + 3u);
  let row = J.what.x + min(u32(a.x * f32(J.what.y)), J.what.y - 1u); let drag = style(41, i32(row)).x; let falls = style(41, i32(row)).y; let lands = style(42, i32(row)).y > 0.5; let even = (J.what.z & 4096u) > 0u; let warm = J.time.z > 0.0;
  let along = select(a.y, 1.0, warm); let life = mix(J.life.x, J.life.y, a.z); let early = select((1.0 - along) * J.time.y, a.w * J.life.x, warm);
  let round = select(b.x, (nth + 0.5) / f32(J.what.w), even) * 2.0 * PI; let shape = u32(J.start.w); let go = u32(J.goal.w); let way = J.way.xyz; let U = across(way); let r = J.room.x; let h = J.room.y; let size = J.room.z; var o = vec3f(0);
  if (shape < 2u) { o = anyway(b.x, b.y) * r * select(pow(b.z, 1.0 / 3.0), 1.0, shape == 1u); } else if (shape < 4u) { o = (U[0] * cos(round) + U[1] * sin(round)) * r * select(sqrt(b.z), 1.0, shape == 3u); }
  else if (shape == 4u) { o = way * b.z * h; } else { o = vec3f((b.x * 2.0 - 1.0) * r, b.y * h, (b.z * 2.0 - 1.0) * r); }
  if (shape < 4u) { o.y += h; } var at = mix(J.start.xyz, J.goal.xyz, along) + o; var v: vec3f; var speed = mix(J.speed.x, J.speed.y, b.w);
  if (go < 2u) { v = anyway(c.x, c.y); if (go == 0u && r > 0.0 && dot(o, o) > 1e-8) { v = normalize(o); } if (v.y < 0.0 && at.y - J.room.w < 0.5 * size) { v.y *= -0.7; } }
  else if (go == 2u) { let l = length(o); v = -o / max(l, 1e-4); speed = l / life; }
  else if (go == 3u) { v = U[0] * cos(round) + U[1] * sin(round); if (J.way.w > 0.0) { v = normalize(v + way * c.x * tan(min(1.4, J.way.w))); } }
  else { let e = select(way, vec3f(0, 1, 0), J.time.w > 0.0); let E = across(e); let z = mix(cos(J.way.w * 0.5), 1.0, c.x); let q = sqrt(max(1.0 - z * z, 0.0)); v = e * z + (E[0] * cos(c.y * 2.0 * PI) + E[1] * sin(c.y * 2.0 * PI)) * q; }
  v = v * speed + J.carry.xyz; v.y += mix(J.speed.z, J.speed.w, c.z);
  // What was in the air before the first picture has come some way already.
  let age = J.time.x + early - mix(J.life.z, J.life.w, c.w); if (age > 0.0) {
    let brakes = drag > 0.01; let t = select(age, (1.0 - exp(-drag * age)) / max(drag, 0.01), brakes); at += v * t; at.y -= falls * select(0.5 * age * age, (age - t) / max(drag, 0.01), brakes); v *= 1.0 - select(0.0, drag * t, brakes); v.y -= falls * t; if (lands) { at.y = max(at.y, J.room.w + 0.02); }
  }
  bits[i] = Bit(at, age, v, life, size * (1.0 - J.carry.w + 2.0 * J.carry.w * d.x) * select(1.0, -1.0, (J.what.z & 16384u) > 0u), J.room.w, d.y * 2.0 * PI, row | ((J.what.z & 4095u) << 10u) | (select(FLIES, NEW, (J.what.z & 8192u) > 0u) << 22u) | (u32(d.z * 255.99) << 24u));
}`

/** Moves them, lets them meet what is seen, lights them and writes down what is drawn. */
const FLY = /* wgsl */`#include afloat, eyespace, swarm
/// Swirling air that nowhere piles up: sums of sines.
fn whirl(p: vec3f, fine: f32) -> vec3f { let q = p * fine + g.time * vec3f(0.5, -0.9, 0.4); let r = q.zxy * 2.13 + 1.7; return 0.45 * vec3f(sin(q.z) + cos(q.y), sin(q.x) + cos(q.z), sin(q.y) + cos(q.x)) + 0.3 * vec3f(sin(r.z) + cos(r.y), sin(r.x) + cos(r.z), sin(r.y) + cos(r.x)); }
/// How fast the air goes at a place: the wind in its gusts, of which each kind takes its share, what is dragged along by whoever runs or drives by, longer behind them than before, and blasts, which push everything away.
fn airAround(p: vec3f, share: f32) -> vec3f {
  let ph = dot(p.xz, vec2f(0.13, 0.17)); let gust = 0.75 + 0.45 * sin(g.time * 0.7 * g.wind.w + ph) * sin(g.time * 0.31 * g.wind.w + ph * 2.3); var v = vec3f(g.wind.x, 0, g.wind.y) * (g.wind.z * 2.4 * gust * share);
  for (var i = 0; i < 8; i++) {
    let c = m.who[i * 2]; if (c.w <= 0.0) { break; } let by = m.who[i * 2 + 1]; if (by.w < 0.0) { let d = p - c.xyz; let far = length(d); v += (d / max(far, 0.1) + vec3f(0, 0.4, 0)) * (-by.w * pow2(saturate(1.0 - far / c.w))); continue; } let fast = length(by.xyz); var q = p - c.xyz; let to = by.xyz / max(fast, 1e-3); q -= to * min(dot(q, to), 0.0) * (1.0 - 1.0 / (1.0 + fast * 0.2));
    q /= vec3f(c.w, by.w, c.w) * 1.25 + 0.3; let k = max(1.0 - dot(q, q), 0.0); if (k > 0.0) { v += (by.xyz * 0.75 + (whirl(p, 2.6) + vec3f(0, 0.45, 0) + normalize(q + 1e-4) * 0.3) * fast * 0.6) * k; }
  } return v;
}
/// How high things reach at a place, as the map of the roofs knows it: one height for each of its squares, for between the edge of a roof and the street there is nothing to land on.
fn topAt(p: vec2f) -> f32 { let n = vec2f(textureDimensions(roofMap)); return g.roofBox.w + textureLoad(roofMap, vec2i(clamp((p - g.roofBox.xy) * g.roofBox.z + 0.5, vec2f(0), vec2f(0.999)) * n), 0).b; }
/// What stops something on its way: which way that faces, and how deep the place lies in it already. Below 0: nothing does.
struct Stop { n: vec3f, deep: f32 }
const FREE = Stop(vec3f(0), -1.0);
/// The middle of the pixel where a place is seen.
fn pixelOf(c: vec4f) -> vec2f { return (floor((c.xy / c.w * vec2f(0.5, -0.5) + 0.5) * g.size) + 0.5) * g.texel; }
fn stopped(was: vec3f, at: vec3f, r: f32, ground: f32, high: bool, wet: bool) -> Stop {
  let k = g.soft.w; let sea = select(ground, g.tide.x, high && g.tide.y > 0.0); if ((wet || (high && g.tide.y > 0.0)) && at.y < sea + r && was.y > sea - 0.3 * k) { return Stop(vec3f(0, 1, 0), sea + r - at.y); } let c = g.viewProj * vec4f(at, 1); if (c.w > 0.02 && all(abs(c.xy) < vec2f(c.w))) {
    let uv = pixelOf(c); let z = behindDepth(uv); if (c.w < z - k - 0.1 * z) { return FREE; } // all that is seen there lies well behind it
    if (c.w < z + 1.5 * k) {
      // a point of what is seen there, and which way it faces, by whichever neighbours are nearer to it
      let x = vec2f(g.texel.x, 0); let y = vec2f(0, g.texel.y); let l = behindDepth(uv - x); let q = behindDepth(uv + x); let t = behindDepth(uv - y); let d = behindDepth(uv + y); let p = eyeAt(uv - vec2f(0.125, 0.375) * g.texel * m.pace.w, z); // where a pixel has four samples, its depth is that of the first of them
      let mid = eyeAt(uv, z); let X = select(eyeAt(uv + x, q) - mid, mid - eyeAt(uv - x, l), abs(l - z) < abs(q - z)); let Y = select(eyeAt(uv - y, t) - mid, mid - eyeAt(uv + y, d), abs(d - z) < abs(t - z)); let n = normalize(cross(X, Y));
      let now = dot((g.view * vec4f(at, 1)).xyz - p, n) - r; let then = dot((g.view * vec4f(was, 1)).xyz - p, n) - r; if (now < 0.0 && then > -0.06 * k) { return Stop(normalize((g.toWorld * vec4f(n, 0)).xyz), -now); } if (c.w < z) { return FREE; }
    }
  }
  // Hidden or beside the picture. What falls everywhere knows the roofs as well.
  var low = ground; if (high && roofRim(at.xz) > 0.5) { low = max(low, topAt(at.xz)); } low += r; if (at.y < low && (high || was.y > low - 0.3 * k)) { return Stop(vec3f(0, 1, 0), low - at.y); } return FREE;
}
/// Is there still something below what lies here? Only what is seen can say no.
fn held(at: vec3f, r: f32) -> bool {
  let c = g.viewProj * vec4f(at, 1); if (c.w <= 0.02 || any(abs(c.xy) >= vec2f(c.w))) { return true; } let uv = pixelOf(c); let z = behindDepth(uv); if (z < c.w) { return true; }
  let loose = abs(behindDepth(uv - vec2f(0, g.texel.y)) - behindDepth(uv + vec2f(0, g.texel.y))); return z - c.w < 0.12 * g.soft.w + r + loose * 1.5;
}
fn tumble(a: vec3f) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y); }
@compute @workgroup_size(${BLOCK}) fn fly(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) one: u32) {
  let i = blocks[group.x] * ${BLOCK}u + one; let to = (group.x * ${BLOCK}u + one) * ${WORDS}u; var b = bits[i]; shown[to + 3u] = 0u; shown[to + 4u] = 0u; shown[to + 5u] = 0u; // all corners in one place: nobody sees it
  let own = ownerOf(b.what); let E0 = owners[own * 4u]; let E1 = owners[own * 4u + 1u]; let E2 = owners[own * 4u + 2u]; let E3 = owners[own * 4u + 3u]; let high = E1.w > 1.5; let grow = select(1.0, E0.y, high); let deal = u32(m.deal);
  if (own > 0u && u32(E2.w) != roundOf(b.what)) { return; } // its effect was put out, and somebody else has its place
  // What falls around an eye belongs to its picture. All else moves on in the first one; the others only look whether it meets something that they see.
  let mine = !high || u32(E3.z) == u32(m.view); let only = m.pace.x <= 0.0 && !high; var left = select(m.pace.x, select(0.0, clamp(max(m.pace.x, m.pace.y), E0.x, 1.5), mine && m.pace.x + m.pace.y > 0.0), high); if (b.age >= b.life && (!high || left <= 0.0)) { return; }
  let row = rowOf(b.what); let A = style(41, row); let B = style(42, row); let C = style(43, row); let D = style(44, row); let look = u32(C.w + 0.5); let ends = u32(B.y + 0.5); let lot = dice(i, b.what >> 24u); let size = abs(b.size); let wet = b.size < 0.0; let r = D.x * size;
  if (b.age < 0.0) { let w = min(-b.age, left); b.age += w; left -= w; } // it waits
  let steps = select(i32(clamp(ceil(left / 0.02 - 0.01), 0.0, m.pace.z)), 1, only && m.pace.y > 0.0 && b.age >= 0.0); let dt = left / max(f32(steps), 1.0);
  for (var k = 0; k < steps; k++) {
    let q = dice(i, deal + u32(k)); if (b.age < 0.0) { b.age += dt; continue; } if (b.age >= b.life) { // it is over: only what falls everywhere begins anew, on top
      if (!high || lot.x >= E3.w) { break; } b.at = E1.xyz + E2.xyz * vec3f(q.x - 0.5, 0.5 - 0.1 * q.y, q.z - 0.5); b.vel = vec3f(0, -A.y / max(A.x, 0.05), 0) + airAround(b.at, A.z); b.age = 0.0; b.life = E3.x + E3.y * q.w; if (openAt(b.at) < 0.5) { b.age = b.life; } b.what = doing(b.what, FLIES);
    }
    if (doesOf(b.what) == NEW) { // the first of them are where they would be if it had gone on for a while: many lie, and what would begin in the ground or under a roof comes later, but not all at once
      let falls = 0.6 * E2.y * A.x / max(A.y, 0.05); b.what = doing(b.what, FLIES); if (lot.x >= E3.w) { b.age = b.life; continue; } if (ends == ${LANDS.lie}u && roofRim(b.at.xz) > 0.5 && lot.y * (falls + E3.x + 0.5 * E3.y) > falls) { b.at.y = topAt(b.at.xz) + r; b.vel = vec3f(0, 1, 0); b.floor = 1e6; b.age = q.x * b.life; b.what = doing(b.what, LIES); }
      else if (openAt(b.at) < 0.5) { b.life = 0.0; b.age = -q.w * falls; continue; }
    }
    let does = doesOf(b.what); if (!high || does != FLIES) { b.age += dt; if (b.age >= b.life) { continue; } } var was = b.at; if (!high && !only) { b.at += E0.xyz * (B.z * dt / m.pace.x); } if (does == RINGS || (only && does == LIES)) { continue; }
    if (does == LIES) { // until the air takes it up again, or what is below it goes away
      if (b.floor > 1e5 && k == 0) { let S = stopped(b.at + vec3f(0, 0.5 * g.soft.w, 0), b.at, r, -1e9, false, false); if (S.deep > 0.0) { b.at += S.n * S.deep; b.vel = S.n; b.floor = -1e5; } else if (behindDepth(pixelOf(g.viewProj * vec4f(b.at, 1))) > dot(b.at - g.eye, g.look)) { b.floor = -1e5; } continue; }
      if (D.z <= 0.0 && k > 0) { continue; } let v = airAround(b.at, 0.6); let hard = D.z > 0.0 && dot(v, v) > pow2(D.z * (0.7 + 0.7 * lot.y)); if (!hard && ((i + deal) % 8u != 0u || k > 0 || ends == ${LANDS.stain}u || (wet && b.at.y < b.floor + r + 0.05) || (high && g.tide.y > 0.0 && b.at.y < g.tide.x + r + 0.05) || held(b.at, r))) { continue; }
      b.vel = select(vec3f(0), v * (0.35 + 0.5 * q.x) + vec3f(0, length(v) * (0.15 + 0.4 * q.y), 0), hard); b.at.y += r + 0.02; b.what = doing(b.what, FLIES); if (high) { b.age = 0.0; } continue;
    }
    var v = b.vel; if (only) { was -= v * m.pace.y; } v.y -= A.y * dt; if (A.w > 0.0) { v += whirl(b.at, D.w) * (A.w * dt); } if (D.y > 0.0) { let t = g.time * (2.1 + 1.7 * lot.x) + lot.y * 40.0; v += vec3f(sin(t) * 5.5, abs(sin(t)) * 1.6, cos(t * 0.83 + lot.z * 9.0) * 5.5) * (D.y * dt); }
    v = (v + airAround(b.at, A.z) * (A.x * dt)) / (1.0 + A.x * dt); b.at += v * (dt * sqrt(grow)); b.turn += mix(C.y, C.z, lot.z) * select(-1.0, 1.0, lot.w > 0.5) * dt;
    if (B.w != 0.0) { let a = B.w * dt; let c = cos(a); let s = sin(a); let n = E3.xyz; let d = b.at - E1.xyz; b.at = E1.xyz + d * c + cross(n, d) * s + n * (dot(n, d) * (1.0 - c)); v = v * c + cross(n, v) * s + n * (dot(n, v) * (1.0 - c)); }
    if (E1.w == 1.0 && C.x > 0.0) { let t = b.age / b.life; let h = 1.0 - exp(-C.x * t * t * dt / max(0.04, 1.0 - t)); b.at = mix(b.at, E2.xyz, h); v *= 1.0 - h; }
    b.vel = v; if (ends == 0u) { continue; } let S = stopped(was, b.at, r, select(b.floor, -1e9, only), high, wet && !only); if (S.deep <= 0.0) { continue; } b.at += S.n * S.deep; let into = dot(v, S.n); if (into >= 0.0) { continue; }
    let sea = select(b.floor, g.tide.x, high); let drowns = D.y <= 0.0 && (wet || (high && g.tide.y > 0.0)) && abs(b.at.y - sea - r) < 0.01; let lands = select(ends, select(${LANDS.gone}u, ${LANDS.ring}u, into < -2.0), drowns); // only what flutters floats
    let up = S.n.y > 0.45; if (lands == ${LANDS.gone}u || (lands == ${LANDS.ring}u && !up)) { b.age = b.life; } else if (lands == ${LANDS.ring}u) { b.what = doing(b.what, RINGS); b.vel = S.n; b.age = 0.0; b.life = 0.2 + 0.12 * q.x; }
    else if (lands == ${LANDS.stain}u || (lands == ${LANDS.lie}u && up)) { b.what = doing(b.what, LIES); b.vel = S.n; }
    else { // rough ground throws every one of them another way; what hardly jumps any more lies down
      let n = normalize(S.n + anyway(q.x, q.y) * 0.3); v = (v - S.n * into) * 0.8 + n * (-into * B.x * (0.6 + 0.8 * q.z)); b.turn += q.w * 3.0; b.vel = v; if (up && dot(v, v) < 0.35 * g.soft.w && -into < 1.2) { b.what = doing(b.what, LIES); b.vel = S.n; }
    }
  }
  if (high && mine && doesOf(b.what) != RINGS) { // the air around an eye goes along with it: who is left behind comes in again before it
    let q = (b.at - E1.xyz) / E2.xyz + 0.5; if (any(q != saturate(q))) { b.at = E1.xyz + (fract(q) - 0.5) * E2.xyz; if (doesOf(b.what) == LIES && roofRim(b.at.xz) > 0.5) { b.at.y = topAt(b.at.xz) + r; b.floor = 1e6; } else { b.what = doing(b.what, FLIES); b.age = 0.0; } if (openAt(b.at) < 0.5) { b.age = b.life; } }
  }
  if (m.pace.x + m.pace.y > 0.0) { bits[i] = b; } if (b.age < 0.0 || b.age >= b.life) { return; }

  // ---- what is seen of it ----
  let does = doesOf(b.what); let mid = dot(b.at - g.eye, g.look); let clip = g.viewProj * vec4f(b.at, 1); let t = select(saturate(b.age / b.life), 0.0, high && does == FLIES) * 15.0; let k = i32(t); let k1 = min(k + 1, 15); let color = mix(style(k, row), style(k1, row), fract(t)); let now = mix(style(16 + k, row), style(16 + k1, row), fract(t));
  let takes = style(33, row); let shape = style(36, row); let more = style(39, row); let w = size * now.x * grow; let long = w * shape.y; var alpha = color.a * select(E0.w, 1.0, own == 0u); if (mid < 0.05 || w <= 0.0 || alpha < 0.004 || any(abs(clip.xy) > vec2f(clip.w * 1.05 + 0.4 + w))) { return; }
  let px = pixelAt(mid); let eye = normalize(g.eye - b.at); var at = b.at; var X: vec3f; var Y: vec3f; var N = vec3f(0, 1, 0); let sheet = look >= ${LOOKS.leaf}u && look <= ${LOOKS.shard}u; let narrow = select(1.0, 0.62, look == ${LOOKS.leaf}u);
  if (does == RINGS) { let q = b.age / b.life; let s = (0.07 * grow + 3.0 * w) * (0.5 + 1.4 * q); X = normalize(cross(vec3f(0, 1, 0), eye) + 1e-4) * s; Y = vec3f(0, 0.9 * s, 0); at.y += 0.36 * s; alpha = min(alpha * 1.8, 0.9) * (1.0 - q * q); }
  else if (does == LIES && (sheet || ends == ${LANDS.stain}u)) { let U = across(b.vel); let s = sin(b.turn); let c = cos(b.turn); N = b.vel; X = (U[0] * c + U[1] * s + N * (lot.x - 0.5) * select(0.0, 0.35, sheet)) * w * narrow; Y = (U[1] * c - U[0] * s) * long; at += eye * 0.012 * g.soft.w + N * w * 0.05; }
  else if (sheet) { let R = tumble(vec3f(b.turn * (0.6 + lot.x), b.turn * (0.4 + lot.y) + lot.z * 6.3, b.turn * 0.7 + lot.w * 6.3)); X = R[0] * w * narrow; Y = R[1] * long; N = R[2]; }
  else if (look == ${LOOKS.streak}u || look == ${LOOKS.rain}u || look == ${LOOKS.drop}u) {
    let fast = select(length(b.vel), 0.0, does == LIES); let d = select(across(eye)[0], b.vel / max(fast, 1e-3), fast > 0.05); let tail = fast * grow * select(min(shape.x, max(b.age, 0.004)), shape.x, high); let side = cross(d, eye); let l = length(side); X = select(g.toWorld[0].xyz, side / max(l, 1e-3), l > 0.02) * w; Y = d * (long + tail); at -= d * tail * 0.5;
  } else { let c = cos(b.turn); let s = sin(b.turn); let R = g.toWorld[0].xyz; let U = g.toWorld[1].xyz; X = (R * c + U * s) * w; Y = (U * c - R * s) * long; }
  if (shape.z > 0.0) { at += eye * min(shape.z, 0.5 * mid); }
  // What is thinner than two pixels would come and go: it is drawn wider and fainter instead, with as much light in all; but from high above one wants to see that it rains.
  let wide = length(X); let tall = length(Y); let least = px * select(select(2.4, 2.0, look == ${LOOKS.rain}u), 1.8, sheet); if (wide < least) { X *= least / wide; alpha *= max(wide / least, select(0.0, 0.6, grow > 1.2 && look == ${LOOKS.rain}u)); } if (tall < least) { Y *= least / tall; alpha *= tall / least; }
  // Right before the eye everything is too large: what falls around it begins some steps away, and near lamps and faces a leaf is only a leaf.
  alpha *= smoothstep(0.12, 0.3 + min(w, 1.0) * 0.6, mid); if (high && look != ${LOOKS.dot}u) { alpha *= smoothstep(0.7, 2.3, mid); } if (shape.z < 0.0) { alpha *= smoothstep(-0.4 * shape.z, -shape.z, mid); } if (high) { let q = abs(b.at.xz - E1.xz) / E2.xz; alpha *= smoothstep(0.5, 0.38, max(q.x, q.y)); } if (alpha < 0.004) { return; }
  var light = vec3f(1); if (takes.x + more.w > 0.0) {
    if (dot(N, eye) < 0.0) { N = -N; } var ways: mat3x3f; let lamps = lampsOn(b.at, w, clip, mid, &ways); let sun = g.sunColor * sunOn(b.at, mid);
    if (sheet) { let l = dot(N, g.sunDir); let toLamps = vec3f(dot(N, ways[0]), dot(N, ways[1]), dot(N, ways[2])); light = skyUnder(skyOn(N), b.at) + sun * (max(l, 0.0) + 0.45 * max(-l, 0.0)) + lamps * 0.3 + max(toLamps, vec3f(0)) + 0.45 * max(-toLamps, vec3f(0)); }
    else { // what is clear shines against the sun; a drop of rain holds the whole sky in it, and is seen by that
      let rain = look == ${LOOKS.rain}u; light = skyUnder((skyOn(vec3f(0, 1, 0)) + skyOn(vec3f(eye.x, 1e-3, eye.z))) * select(0.5, 0.9, rain), b.at) + sun * (0.45 + 1.4 * more.z * pow4(saturate(-dot(eye, g.sunDir)))) + select(lamps * (0.8 - 0.6 * more.z), lamps / (1.0 + 0.7 * max(lamps.r, max(lamps.g, lamps.b))), rain); // of a lamp clear water throws back less than paint does: as much as the foam under it
    }
  }
  let c = color.rgb * (0.88 + 0.24 * lot.x) * (light * takes.x + now.z * mix(vec3f(1), light, more.w));
  shown[to] = bitcast<u32>(at.x); shown[to + 1u] = bitcast<u32>(at.y); shown[to + 2u] = bitcast<u32>(at.z); shown[to + 3u] = pack2x16float(X.xy); shown[to + 4u] = pack2x16float(vec2f(X.z, Y.x)); shown[to + 5u] = pack2x16float(Y.yz); shown[to + 6u] = pack2x16float(c.rg); shown[to + 7u] = pack2x16float(vec2f(c.b, min(alpha, 1.0)));
  shown[to + 8u] = b.what; shown[to + 9u] = pack2x16float(vec2f(select(now.z, b.age / b.life, does == RINGS), 0.0));
}`

/** Draws them: every shape is worked out from the place in it, as sharp as the picture allows. */
const DRAW = /* wgsl */`#include air, swarm
struct In { position: vec3f, a: vec4u, b: vec4u, c: vec2u }
struct Vary {
  q: vec2f, color: vec4f, air: vec4f, @flat core: vec4f,
  @flat kind: vec4f,  // its look, the layer of its picture, how much it adds, a number of chance
  @flat cut: vec4f,   // where the edge of its picture is, how soft; how bright it is, or how far its ring has come
}
@vertex fn corner(in: In) -> Vary {
  var v: Vary; v.clip = vec4f(2, 2, 2, 1); let xy = unpack2x16float(in.b.x); let X = vec3f(unpack2x16float(in.a.w), xy.x); let Y = vec3f(xy.y, unpack2x16float(in.b.y)); if (dot(X, X) <= 0.0) { return v; } let at = bitcast<vec3f>(in.a.xyz); let q = in.position.xy; let row = rowOf(in.c.x);
  v.clip = g.viewProj * vec4f(at + (X * q.x + Y * q.y) * 0.5, 1); v.q = q; v.color = vec4f(unpack2x16float(in.b.z), unpack2x16float(in.b.w)); let a = style(32, row); let lot = f32(in.c.x >> 24u) / 255.0;
  v.core = style(37, row); v.kind = vec4f(select(style(43, row).w, 9.0, doesOf(in.c.x) == RINGS), a.x + floor(lot * a.y * 0.999), style(33, row).y, lot); v.cut = vec4f(style(34, row).xy, unpack2x16float(in.c.y)); if (airThere()) { v.air = airAt(at, g.eye); } return v;
}
fn edge(d: f32) -> f32 { return saturate(0.5 - d / max(fwidth(d), 1e-4)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let q = v.q; let x = abs(q.x); var a = 0.0; var c = v.color.rgb; var hot = 0.0; let picture = textureSample(atlas, atlasS, q * 0.5 + 0.5, i32(v.kind.y + 0.5)); switch u32(v.kind.x + 0.5) {
    case ${LOOKS.streak}u: { let y = q.y * 0.5 + 0.5; let w = 0.95 * pow(y, 0.7) * sqrt(max(1.0 - pow(y, 9.0), 0.0)); let f = max(1.0 - x / max(w, 1e-3), 0.0); a = smoothstep(0.0, 0.7, f) * smoothstep(0.0, 0.3, y); hot = f * smoothstep(0.3, 0.95, y); }
    case ${LOOKS.rain}u: { a = (1.0 - x * x) * smoothstep(1.0, 0.4, abs(q.y)); }
    case ${LOOKS.drop}u: { let f = max(1.0 - x * x - pow(abs(q.y), 3.0), 0.0); a = smoothstep(0.0, 0.35, f) * mix(1.0, 0.45, smoothstep(0.35, 0.9, f)); c *= 0.8 + 1.4 * smoothstep(0.35, 0.0, length(q - vec2f(-0.3, 0.45))); }
    case ${LOOKS.leaf}u: { let w = 0.92 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (1.0 - 0.35 * q.y) * (0.94 + 0.06 * sin(q.y * 26.0)); a = edge(x - w); let rib = smoothstep(0.1, 0.02, x) + 0.5 * smoothstep(0.25, 0.0, abs(fract(q.y * 3.0 - x * 1.4) - 0.5) - 0.02); c *= 1.0 + 0.16 * q.x - 0.22 * rib * smoothstep(0.4, 0.1, fwidth(q.x)); }
    case ${LOOKS.petal}u: { let w = 0.95 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.68 + 0.32 * q.y); a = edge(x - w) * smoothstep(0.7, 0.8, 1.0 - max(0.0, q.y - 0.68) * (1.0 - smoothstep(0.0, 0.25, x))); c *= 0.92 + 0.14 * q.y; }
    case ${LOOKS.paper}u: { a = 1.0; c *= 1.0 + 0.12 * q.x; }
    case ${LOOKS.shard}u: { let k = v.kind.w * 40.0; var d = -1.0; for (var i = 0.0; i < 5.0; i += 1.0) { let e = i * 1.2566 + 0.5 * sin(k + i * 2.4); d = max(d, dot(q, vec2f(cos(e), sin(e))) - 0.62 - 0.24 * sin(k * 1.7 + i * 1.9)); } a = edge(d); c *= 0.85 + 0.35 * step(0.0, dot(q, vec2f(cos(k), sin(k))) - 0.1); }
    case ${LOOKS.picture}u: { a = smoothstep(v.cut.x, v.cut.x + v.cut.y, picture.a); hot = picture.b; }
    case 9u: { // where a drop came down: a ring that widens, and threads of water with a bead at the end of each, every one thrown another way
      let k = v.cut.z; let p = vec2f(q.x, q.y + 0.8); let ring = abs(length(p * vec2f(1, 3)) - (0.2 + 0.65 * k)); a = smoothstep(0.13, 0.0, ring) * 0.45;
      for (var i = 0; i < 5; i++) {
        let h = fract(sin(vec3f(1.0, 2.0, 3.0) * (f32(i) * 7.13 + v.kind.w * 91.7)) * vec3f(437.58, 961.23, 713.31)); let way = (f32(i) + h.x) * 0.4 - 1.0; let end = vec2f(way * (0.08 + 0.75 * k), (0.9 + 2.4 * h.y) * k * (1.12 - k)); let foot = vec2f(way * 0.16, 0.0);
        let u = end - foot; let t = clamp(dot(p - foot, u) / max(dot(u, u), 1e-4), 0.0, 1.0); a = max(a, smoothstep(0.06, 0.015, length(p - foot - u * t)) * (0.25 + 0.55 * t) * (1.0 - k)); a = max(a, smoothstep(0.075 + 0.03 * h.z, 0.02, length(p - end)) * 0.9);
      }
    }
    default: { let r = length(q); a = smoothstep(1.0, 0.3, r); hot = smoothstep(0.62, 0.15, r); }
  }
  if (m.crisp > 0.0) { a = mix(a, smoothstep(0.3, 0.45, a), m.crisp); } a *= v.color.a; if (a < 0.003) { discard; }
  if (v.core.a > 0.0 && hot > 0.0) { let h = hot * (1.0 - 0.6 * m.crisp); c = c * (1.0 - h * 0.6) + v.core.rgb * h * v.core.a * max(v.cut.z, 0.35); }
  let k = a * (1.0 - v.kind.z); return vec4f(mix(c * a, v.air.rgb * k, v.air.a), k);
}`

/** One throw: so many bits of a layer, out of one place. */
export interface Throw {
  L: Layer; n: number; /** Between which places it is spread, for whoever moves. */ from: Vector3; to: Vector3; dir: Vector3; /** Speed that all of them have as well. */ vel?: Vector3; scale: number; /** The height of the ground, for where nobody sees it. */ floor: number; /** It is water. */ wet?: boolean
  /** Of its shape, if another than that of the layer. */ r?: number; h?: number; /** Whose it is, 0 for nobody. */ em?: number; /** Seconds over which it is spread. */ wide?: number; /** The air is full of them already. */ warm?: boolean; /** The one row that all of them take, so that a burst has one colour. */ row?: number
}
/** What falls or drifts everywhere around whoever looks, and never ends by itself. */
export interface Fall { L: Layer; n: number; /** Metres that it fills around the eye. */ box: Vector3; /** Metres before the eye where the middle of that is. */ ahead: number; /** 0..1: so much of it is there. */ amount: number; /** Seen from afar everything in it is so many times as large, and falls faster: on the screen it looks as it does nearby. */ grow?: number }

const _v = new Vector3(), UP = new Vector3(0, 1, 0), HOME = new Vector3()
export class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, Shader>
  /** Seconds that have gone by for effects, and up to when the card has followed. */ private clock = 0; private done = 0; /** No view has asked yet in this picture. */ private first = true; private last = 0; private view = 0
  private jobs = new Float32Array(JOB * 64); private words = new Uint32Array(this.jobs.buffer); private n = 0; private told: { at: number; ends: number; n: number; fall: number }[] = []
  /** Until when somebody in each block may be alive, and which fall it belongs to. */ private ends = new Float64Array(0); private kept = new Uint8Array(0); /** The block that is being filled, for lives of each length, and how full it is. */ private open: [block: number, full: number][] = []; private near = 0
  private segs = new Uint32Array(4 * 256); private blocks = new Uint32Array(0); private live = 0
  /** What every owner did since the card last followed: see E0 to E3 in FLY. */ private own = new Float32Array(OWNERS * OWN); private rounds = new Uint8Array(OWNERS)
  private bear?: Work; private flies?: Work; private on: Partial<Record<'bits' | 'shown' | 'blocks' | 'owners' | 'jobs' | 'segs', GPUBuffer>> = {}; private device?: GPUDevice; private readonly u: Uniforms
  constructor(readonly gpu: Gpu, shared: Uniforms, table: Texture, /** How many there may be at once. */ readonly most: () => number, /** How big somebody is. */ private readonly shape: (e: Entity) => Box3) {
    this.u = { table: { value: table }, bare: shared.bare, deal: { value: 0 }, /** Which of the views it is. */ view: { value: 0 }, /** Seconds to go, or how long the last step was for any view after the first; most steps; 1 if a pixel has four samples. */ pace: { value: new Vector4() }, /** Who moves: middle and half the width, speed and half the height; or a blast: middle and reach, how fast it pushes, below 0. */ who: { value: Array.from({ length: 16 }, () => new Vector4()) } }
    const geo = new InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.instanceCount = 0
    this.mesh = new Mesh(geo, new Shader({ name: 'swarm', code: DRAW, uniforms: { atlas: shared.atlas, crisp: shared.crisp, table: { value: table } }, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, side: 2 }))
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 61; this.mesh.name = 'swarm'; this.wear()
  }
  /** Can the card do this at all, on this quality? */ get able() { return this.gpu.card.kind === 'webgpu' && this.most() > 0 }
  /** The first picture of a game comes without it: only behind that is there time to make it. */ waits = true
  /** Is all of it there? Tools get it as soon as they ask; a player's card makes it in the background, also when quality goes up while playing. */
  get ready() { if (!this.able) return false; if (this.gpu.patient || !this.waits) this.make(); return !!this.bear?.ready && !!this.flies?.ready }
  /** Makes what the card needs. Nobody waits for it. */
  make() {
    const { gpu } = this, { device } = gpu, cap = Math.ceil(this.most() / BLOCK), U = GPUBufferUsage; if (!this.able || this.device === device && this.ends.length >= cap) return
    this.drop(); this.device = device; this.ends = new Float64Array(cap); this.kept = new Uint8Array(cap); this.blocks = new Uint32Array(cap)
    const buffer = (name: string, size: number, usage = 0) => device.createBuffer({ label: name, size, usage: usage | U.STORAGE | U.COPY_DST | U.COPY_SRC }), on = { bits: buffer('swarm: bits', cap * BLOCK * BIT), shown: buffer('swarm: shown', cap * BLOCK * WORDS * 4, U.VERTEX), blocks: buffer('swarm: blocks', cap * 4), owners: buffer('swarm: owners', this.own.byteLength), jobs: buffer('swarm: jobs', this.jobs.byteLength), segs: buffer('swarm: segs', this.segs.byteLength) }
    this.on = on; this.wear(); const bits = { buffer: on.bits, type: 'array<Bit>', write: true }
    this.bear = new Work(gpu, { name: 'swarm, thrown', code: BEAR, uniforms: { table: this.u.table, deal: { value: 0 } }, lists: { bits, jobs: { buffer: on.jobs, type: 'array<Job>' }, segs: { buffer: on.segs, type: 'array<vec4u>' } } })
    this.flies = new Work(gpu, { name: 'swarm', code: FLY, uniforms: this.u, lists: { bits: { ...bits }, blocks: { buffer: on.blocks, type: 'array<u32>' }, owners: { buffer: on.owners, type: 'array<vec4f>' }, shown: { buffer: on.shown, type: 'array<u32>', write: true } } })
  }
  /** Its corners are read from what the card has written; until there is any, from a list of one that shows nothing. */
  private wear() { const list = Object.assign(new InstancedInterleavedBuffer(new Uint32Array(WORDS), WORDS), this.on.shown ? { onCard: this.on.shown } : {}), g = this.mesh.geometry; [4, 4, 2].forEach((n, k) => g.setAttribute('abc'[k], Object.assign(new InterleavedBufferAttribute(list, n, k * 4), { gpuType: UnsignedIntType }))) }
  private drop() { this.bear?.dispose(); this.flies?.dispose(); for (const b of Object.values(this.on)) this.gpu.pictures.later(b); this.on = {}; this.bear = this.flies = undefined; this.clear() }
  /** @internal Another graphics card has taken the place of a lost one, and only that one had them. */
  renew() { if (!this.device) return; this.on = {}; this.device = undefined; this.make() }
  /** Nobody is in the air any more. */
  clear() { this.n = this.told.length = this.open.length = this.blasts.length = this.live = this.mesh.geometry.instanceCount = 0; this.ends.fill(0); this.kept.fill(0); this.own.fill(0); this.done = this.clock; for (const x of this.falls) x.at.length = 0 }
  /** At most so many are alive. */ get count() { let n = 0; for (const t of this.ends) if (t > this.clock) n++; return n * BLOCK + this.told.reduce((s, x) => s + (x.ends > this.clock ? x.n : 0), 0) }
  get busy() { return this.live > 0 || this.n > 0 || this.falls.length > 0 }

  /** Throws some. Nothing happens before the next picture; if that comes late, they are where they would have come to by then. */
  throw(t: Throw, fall = 0) {
    // A larger effect has more of them rather than larger ones: a drop is a drop.
    const n = Math.floor(t.n * clamp(t.scale, 0.4, 4)), em = t.em ?? 0; if (n < 1 || !this.device) return; if (this.n >= 1024) this.prune(); if (this.n >= 4096) return
    if ((this.n + 1) * JOB > this.jobs.length) { const was = this.jobs; this.jobs = new Float32Array(was.length * 2); this.jobs.set(was); this.words = new Uint32Array(this.jobs.buffer) }
    const { L, from, to, dir, vel = HOME, scale: s } = t, o = L.o, d = this.jobs, k = this.n * JOB, fast = (o.drag ?? 0) >= 1.5 || !o.gravity ? s : s ** 0.6, lift = s ** 0.6, long = s ** 0.3, wide = t.wide ?? 0, life = L.life[1] * long
    d.set([from.x, from.y, from.z, SHAPES[o.shape ?? 'ball'], to.x, to.y, to.z, GOES[o.go ?? 'out'], dir.x, dir.y, dir.z, o.spread ?? (o.go === 'dir' || o.go === 'up' ? 0.5 : 0), vel.x, vel.y, vel.z, L.vary, (t.r ?? L.r) * s, (t.h ?? L.h) * s, s ** 0.4, t.floor, L.speed[0] * fast, L.speed[1] * fast, L.lift[0] * lift, L.lift[1] * lift, L.life[0] * long, life, L.delay[0], L.delay[1], 0, wide, t.warm ? 1 : 0, o.go === 'up' ? 1 : 0], k)
    this.words.set([t.row ?? L.rows[0], t.row === undefined ? L.rows.length : 1, em | this.rounds[em] << 8 | (o.even ? 4096 : 0) | (fall ? 8192 : 0) | (t.wet ? 16384 : 0), n], k + 32); this.told[this.n++] = { at: this.clock, ends: this.clock + L.delay[1] + life + wide, n, fall }
  }
  /** Forgets what nobody will see any more: tools play for minutes without a picture. */
  private prune() { let n = 0; for (let i = 0; i < this.n; i++) if (this.told[i].fall || this.told[i].ends > this.clock) { if (n < i) { this.jobs.copyWithin(n * JOB, i * JOB, i * JOB + JOB); this.told[n] = this.told[i] } n++ } this.n = this.told.length = n }

  /** What falls everywhere, and who stands for it at each eye: an owner, and whether its bits are in the air. */ private readonly falls: { f: Fall; at: { em: number; there: boolean }[] }[] = []
  /** Lets something fall around everybody who looks, until stop(). */
  fall(f: Fall) { this.falls.push({ f, at: [] }) }
  /** Takes it out of the air. again: it begins anew at once, as it is when its layer is another one. */
  stop(f: Fall, again = false) { const i = this.falls.findIndex((x) => x.f === f); if (i < 0) return; for (const a of this.falls[i].at.splice(0)) this.lift(a.em); if (!again) this.falls.splice(i, 1) }
  private lift(em: number) { this.gone(em); this.kept.forEach((k, b) => { if (k === em) this.kept[b] = this.ends[b] = 0 }); this.open[100 + em] = [0, BLOCK] }
  /** Whoever had this place among the owners is gone, and all of its bits with it. */ gone(em: number) { this.rounds[em] = (this.rounds[em] + 1) % 16; this.own.fill(0, em * OWN, em * OWN + OWN) }
  /** What an owner does, as in Particles.em: how far it has gone, how much of its bits is seen, where it is, where they are drawn to, and the axis round which they circle. */
  tell(em: number, e: Float32Array, k: number) { const o = this.own, a = em * OWN; for (let i = 0; i < 3; i++) o[a + i] += e[k + i]; for (let i = 3; i < 11; i++) o[a + i] = e[k + i]; o[a + 11] = this.rounds[em]; for (let i = 11; i < 14; i++) o[a + i + 1] = e[k + i] }
  /** Time goes by. */ frame(dt: number) { this.clock += dt; this.last = dt; this.first = true }

  /** Room for so many, whose lives end at some time: where each piece of it begins, how many it holds, and whether the block was empty. */
  private room(n: number, end: number, fall: number, take: (at: number, n: number, fresh: boolean) => void) {
    const kind = fall ? 100 + fall : Math.max(0, Math.ceil(Math.log2(Math.max(0.5, end - this.clock)) * 1.5)); while (n > 0) {
      let o = this.open[kind], fresh = false; if (!o || o[1] >= BLOCK || !(this.ends[o[0]] > this.clock)) { const b = this.free(); if (b < 0) return; o = this.open[kind] = [b, 0]; fresh = true; this.ends[b] = end; this.kept[b] = fall }
      const many = Math.min(n, BLOCK - o[1]); take(o[0] * BLOCK + o[1], many, fresh); o[1] += many; n -= many; if (end > this.ends[o[0]]) this.ends[o[0]] = end
    }
  }
  /** A block where nobody is alive. If there is none, the one that ends soonest: whoever was thrown first makes room. */
  private free(): number { const { ends, kept } = this, N = Math.min(ends.length, Math.ceil(this.most() / BLOCK)); let best = -1; for (let j = 0; j < N; j++) { const b = (this.near + j) % N; if (ends[b] <= this.clock) { this.near = b + 1; return b } if (!kept[b] && (best < 0 || ends[b] < ends[best])) best = b } if (best >= 0) for (const k in this.open) if (this.open[k][0] === best) this.open[k][1] = BLOCK; return best }

  /** A view's picture has everything solid in it: those that were thrown start, all move, and what this eye sees of them is written down. */
  run(p: Pipeline, entities: readonly Entity[], eyes: readonly Eye[]) {
    const g = this.mesh.geometry; if (!this.busy) { g.instanceCount = 0; return } if (!this.ready) return
    const { queue } = this.gpu.device, { u, on, first } = this, time = first ? this.clock - this.done : 0
    if (first) {
      this.start(p, time, eyes); this.movers(p, entities); let n = 0; for (let b = 0; b < this.ends.length; b++) if (this.ends[b] > this.clock) this.blocks[n++] = b
      this.live = n; if (n) queue.writeBuffer(on.blocks!, 0, this.blocks as Uint32Array<ArrayBuffer>, 0, n); this.view = 0; queue.writeBuffer(on.owners!, 0, this.own as Float32Array<ArrayBuffer>); for (let i = 0; i < OWNERS; i++) this.own.fill(0, i * OWN, i * OWN + 3); u.deal.value = fxRng.int(0, 65535)
    }
    g.instanceCount = this.live * BLOCK; if (this.live) { u.pace.value.set(time, first ? 0 : this.last, 48, p.quality.msaa ? 1 : 0); u.view.value = this.view++; p.work(this.flies!, [this.live]) } this.done = this.clock; this.first = false
  }
  /** Pressure that is still on its way. */ private blasts: { at: Vector3; r: number; ends: number }[] = []
  /** Something goes off: whatever small lies or drifts within r metres is blown away. */
  blast(at: Vector3, r: number) { if (this.busy) this.blasts.push({ at: at.clone(), r, ends: this.clock + 0.16 }) }
  /** Who moves near this eye, and how fast: they drag the air along, and leaves with it. */
  private movers(p: Pipeline, entities: readonly Entity[]) {
    const who = this.u.who.value as Vector4[], eye = p.eyes.eye.value, near: [number, Entity][] = [], bangs = this.blasts = this.blasts.filter((b) => b.ends > this.clock).slice(-4); for (const e of entities) { const { x, y, z } = e._vel; if (x * x + y * y + z * z < 2 || e.parent || !e._ob.visible) continue; const d = e._ob.position.distanceToSquared(eye); if (d < 1600) near.push([d, e]) } near.sort((a, b) => a[0] - b[0])
    bangs.forEach((b, i) => { who[i * 2].set(b.at.x, b.at.y, b.at.z, b.r); who[i * 2 + 1].set(0, 0, 0, -9 * b.r ** 0.4) })
    for (let i = bangs.length; i < 8; i++) { const e = near[i - bangs.length]?.[1]; if (!e) { who[i * 2].w = 0; break } const { min, max } = this.shape(e), at = e._ob.position; who[i * 2].set(at.x, at.y + (min.y + max.y) / 2, at.z, clamp(Math.max(max.x - min.x, max.z - min.z) * 0.6, 0.15, 4)); who[i * 2 + 1].set(e.vel.x, e.vel.y, e.vel.z, clamp((max.y - min.y) / 2, 0.15, 3)) }
  }
  /** Hands out room to what was thrown since the last picture, and has the card fill it. */
  private start(p: Pipeline, time: number, eyes: readonly Eye[]) {
    for (const x of this.falls) this.around(x, eyes); if (!this.n) return; const { device, pictures } = this.gpu, { queue } = device; let n = 0
    for (let i = 0; i < this.n; i++) {
      const t = this.told[i]; if (!t.fall && t.ends <= this.clock) continue; this.jobs[i * JOB + 28] = t.fall ? 0 /* it is there already, however long nobody looked */ : this.clock - t.at - time; let at = 0
      this.room(t.n, t.fall ? Infinity : t.ends + 0.1, t.fall, (first, many, fresh) => { if (n * 4 + 4 > this.segs.length) { const was = this.segs; this.segs = new Uint32Array(was.length * 2); this.segs.set(was) } this.segs.set([i, first, many + (fresh ? 256 : 0), at], n++ * 4); at += many })
    }
    const send = (k: 'jobs' | 'segs', bytes: number) => { const data = this[k], was = this.on[k]!; if (was.size < data.byteLength) { pictures.later(was); this.bear!.lend({ [k]: this.on[k] = device.createBuffer({ label: was.label, size: data.byteLength, usage: was.usage }) }) } queue.writeBuffer(this.on[k]!, 0, data.buffer as ArrayBuffer, 0, bytes) }
    if (n) { send('jobs', this.n * JOB * 4); send('segs', n * 16); this.bear!.uniforms.deal.value = fxRng.int(0, 65535); p.work(this.bear!, [n]) } this.n = this.told.length = 0
  }
  /** Places the boxes in which something falls before each eye. What begins there has been falling for a while. */
  private around({ f, at }: Swarm['falls'][0], eyes: readonly Eye[]) {
    const [lo, hi] = f.L.life, { gravity = 0, drag = 1 } = f.L.o, down = -gravity / Math.max(0.05, drag); while (at.length > eyes.length) this.lift(at.pop()!.em)
    eyes.forEach((eye, i) => {
      let a = at[i]; if (!a) { const taken = new Set(this.falls.flatMap((x) => x.at.map((y) => y.em))); let em = OWNERS - 1; while (taken.has(em)) em--; if (em < OWNERS - FALLS) return; at[i] = a = { em, there: false } }
      const e = eye.three.matrixWorld.elements, { box } = f, begins = f.amount > 0 && !a.there; _v.set(e[12] - e[8] * f.ahead, e[13] - e[9] * f.ahead, e[14] - e[10] * f.ahead); this.own.set([begins ? 0.6 : 0, f.grow ?? 1, 0, 1, _v.x, _v.y, _v.z, 2, box.x, box.y, box.z, this.rounds[a.em], lo, hi - lo, i, f.amount], a.em * OWN); if (!begins) return
      a.there = true; const low = _v.clone(); low.y -= box.y / 2; this.throw({ L: { ...f.L, o: { ...f.L.o, shape: 'box' }, speed: [0, 0], lift: [down, down], delay: [0, 0] }, n: f.n / Math.sqrt(eyes.length), from: low, to: low, dir: UP, scale: 1, r: box.x / 2, h: box.y, floor: -1e5, em: a.em }, a.em)
    })
  }
}
