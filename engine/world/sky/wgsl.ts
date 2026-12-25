// The shaders of the sky. Directions are in world space, distances inside clouds in kilometres.
import { part } from '../../gpu/wgsl'

/** Colour of the clear air in a direction: three painted colours on the sun's side, three away from it, and glow around the sun. Whoever includes this brings the values of skyUniforms(). */
part('sky', /* wgsl */`
#include maths
fn pictureUv(d: vec3f) -> vec2f { return vec2f(fract((atan2(d.z, d.x) + m.uMode.w) * 0.15915494 + 0.5), 0.5 - asin(clamp(d.y, -1.0, 1.0)) * 0.31830989); }
fn unfold(c: vec3f, k: vec2f) -> vec3f { let w = min(c.r, min(c.g, c.b)); return select((exp2(c * k.x) - 1.0) * k.y, c * (1.0 - k.x * w * w), k.x < 0.0); } // below 0: a plain picture, whose whites are lifted
fn skyPicture(d: vec3f, lod: f32) -> vec3f { return unfold(textureSampleLevel(tPicture, tPictureS, pictureUv(d), lod).rgb, m.uPicture.xy); }
fn skyAir(d: vec3f) -> vec3f {
  let y = max(d.y, 0.0); let a = d.xz / max(length(d.xz), 1e-4); let b = m.uSun.xz / max(length(m.uSun.xz), 1e-4);
  var side = 0.5 + 0.5 * dot(a, b); side = mix(side * side * (1.5 - 0.5 * side), 0.35, smoothstep(0.25, 1.0, y));
  let hor = mix(m.uHorA, m.uHorS, side); let mid = mix(m.uMidA, m.uMidS, side); let c = m.uZen + (mid - m.uZen) * exp(-y * 2.9) + (hor - mid) * exp(-y * 11.0);
  if (m.uMode.y > 0.0) { return mix(c, skyPicture(d, 4.0), m.uMode.y); } return c;
}
fn skyGlow(d: vec3f, sharp: f32) -> vec3f {
  let k = max(dot(d, m.uKey), 0.0); let low = exp(-max(d.y, 0.0) * 3.0); let wide = pow(k, 6.0) * 0.16 + pow(k, 28.0) * 0.34; let near = pow(k, 220.0) * 0.9 + pow(k, 1800.0) * 2.4;
  return m.uGlow * m.uAir.x * (wide * (0.55 + 0.45 * low) + near * sharp) * mix(smoothstep(-0.16, 0.02, d.y), 1.0, m.uMode.x);
}
`)
/** The clouds live in a round picture: straight up in the middle, the horizon at the rim, with more room near the horizon. */
part('cloud_map', /* wgsl */`
fn cloudUv(d: vec3f) -> vec2f { let l = max(length(d.xz), 1e-5); let t = min(atan2(l, max(d.y, 0.0)) * 0.636619772, 1.0); return 0.5 + d.xz / l * (0.49 * t * (0.62 + 0.38 * t * t)); }
fn cloudDir(uv: vec2f) -> vec3f { let q = (uv - 0.5) / 0.49; let r = length(q); var t = min(r, 1.0); for (var i = 0; i < 4; i++) { t -= (t * (0.62 + 0.38 * t * t) - r) / (0.62 + 1.14 * t * t); } let a = t * 1.570796327; return vec3f(q / max(r, 1e-5) * sin(a), cos(a)).xzy; }
`)
/** Clouds as they are drawn: the picture holds light from the sun, light from the sky, distance and cover, so their colours stay free. */
part('clouds', /* wgsl */`
#include sky, cloud_map
fn cloudAt(t: texture_2d<f32>, s: sampler, drift: vec4f, d: vec3f, lod: f32) -> vec4f {
  // Clouds slide over the land with the wind, on a plane two kilometres up, and the whole sky turns a little.
  var q = vec3f(d.x * drift.z - d.z * drift.w, d.y, d.x * drift.w + d.z * drift.z); q = vec3f(q.x + drift.x * max(q.y, 0.0), q.y, q.z + drift.y * max(q.y, 0.0)); return textureSampleLevel(t, s, cloudUv(normalize(q)), lod);
}
fn cloudsAt(d: vec3f, lod: f32) -> vec4f {
  if (m.uFade <= 0.0) { return cloudAt(tCloudA, tCloudAS, m.uDriftA, d, lod); } if (m.uFade >= 1.0) { return cloudAt(tCloudB, tCloudBS, m.uDriftB, d, lod); }
  return mix(cloudAt(tCloudA, tCloudAS, m.uDriftA, d, lod), cloudAt(tCloudB, tCloudBS, m.uDriftB, d, lod), m.uFade);
}
fn paintClouds(c: vec4f, d: vec3f, air: vec3f) -> vec3f {
  let side = 0.5 + 0.5 * dot(d, m.uKey); let lit = mix(m.uLitA, m.uLit, smoothstep(0.25, 0.95, side)); let col = lit * c.r + m.uLo * (c.a - c.g) + m.uHi * c.g;
  let far = 1.0 - exp(-c.b / max(c.a, 1e-3) * m.uAir.z) * smoothstep(-0.004, 0.06, d.y); return mix(col, air * c.a, far); // everything dissolves in haze at the horizon
}
`)

/** A tiling block of noise: billows on waves, then billows at three sizes. */
const NOISY = /* wgsl */`
fn pcg(x: vec3u) -> vec3u { var v = x * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
fn chance(p: vec3i, n: i32) -> vec3f { return vec3f(pcg(vec3u((p % vec3i(n) + vec3i(n)) % vec3i(n)) + 7u)) * (1.0 / 4294967295.0); }
fn cells(at: vec3f, n: i32) -> f32 { let p = at * f32(n); let i = vec3i(floor(p)); let f = p - vec3f(i); var d = 1.0; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) { let q = vec3i(x, y, z); let r = vec3f(q) + chance(i + q, n) - f; d = min(d, dot(r, r)); } } } return 1.0 - sqrt(d); }
fn slope(i: vec3i, f: vec3f, a: vec3i, n: i32) -> f32 { return dot(chance(i + a, n) * 2.0 - 1.0, f - vec3f(a)); }
fn waves(at: vec3f, n: i32) -> f32 {
  let p = at * f32(n); let i = vec3i(floor(p)); let f = p - vec3f(i); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(slope(i, f, vec3i(0, 0, 0), n), slope(i, f, vec3i(1, 0, 0), n), u.x), mix(slope(i, f, vec3i(0, 1, 0), n), slope(i, f, vec3i(1, 1, 0), n), u.x), u.y), mix(mix(slope(i, f, vec3i(0, 0, 1), n), slope(i, f, vec3i(1, 0, 1), n), u.x), mix(slope(i, f, vec3i(0, 1, 1), n), slope(i, f, vec3i(1, 1, 1), n), u.x), u.y), u.z);
}
fn noiseAt(p: vec3f) -> vec4f {
  var c = vec4f(0); var w = 0.0; var n = 4; for (var i = 0; i < 4; i++) { c[i] = cells(p, n); w += waves(p, n) * 4.0 / f32(n); n *= 2; }
  return vec4f(clamp(0.5 + w * 0.62, 0.0, 1.0), c.x * 0.625 + c.y * 0.25 + c.z * 0.125, c.y * 0.625 + c.z * 0.25 + c.w * 0.125, c.z * 0.65 + c.w * 0.35);
}`
/** Fills one slice of it. */
export const NOISE = `${NOISY}\nfn paint(uv: vec2f, px: vec2f) -> vec4f { return noiseAt(vec3f(uv, m.uZ)); }`
/** Fills all of it in one go. */
export const NOISE_BLOCK = `${NOISY}\n@compute @workgroup_size(4, 4, 4) fn run(@builtin(global_invocation_id) id: vec3u) { textureStore(block, id, noiseAt((vec3f(id) + 0.5) / f32(textureDimensions(block).x))); }`

/** Marches through the clouds once for every direction. uSteps: through the clouds, towards the sun. uCloud: cover, thickness, tallness, thin high cloud. uMore: flatness, noise lod bias, softness. */
export const MARCH = /* wgsl */`#include cloud_map
const R = 2600.0; const BASE = 1.3; const SPAN = 5.2;
fn N(p: vec3f, lod: f32) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p, lod); }
fn reach(y: f32, h: f32) -> f32 { let b = R * y; let c = h * (2.0 * R + h); return c / (b + sqrt(b * b + c)); }
fn rise(y: f32, t: f32) -> f32 { let q = t * (2.0 * R * y + t); return q / (sqrt(R * R + q) + R); }
// How deep a point is inside a cloud, as a share of the layer's height: above 0 is inside.
fn body(p: vec3f, h: f32, lod: f32, fine: f32) -> f32 {
  let q = p + m.uShift; let big = N(vec3f(q.x * 0.0083, 0.31, q.z * 0.0083), 0.0).r; let mid = N(vec3f(q.z * 0.041, 0.77, q.x * 0.041), 0.0).r; let puff = N(vec3f(q.x * 0.083, 0.02 + p.y * 0.07, q.z * 0.083), 0.0).ga; // changes with height, so walls bulge
  var c = (big - 0.5) * 0.55 + (mid - 0.5) * 1.35 + (puff.x - 0.45) * 1.9 * (1.0 - m.uMore.x) + 0.5; c -= 0.27 * smoothstep(12.0, 0.5, length(p.xz)) * smoothstep(0.8, 0.5, m.uCloud.x); // fair weather keeps the sky overhead open
  var in0 = (c - 1.06 + m.uCloud.x * 1.06) * 1.5 + max(m.uCloud.x - 0.85, 0.0) * 9.0; in0 += (0.04 - clamp(0.62 - puff.y, 0.0, 0.5) * 0.7) * smoothstep(0.4, 0.0, abs(in0)) * (1.0 - m.uMore.x); // thin rims are torn
  if (in0 <= 0.0) { return min(in0 * 0.4, -0.015); }
  let tower = smoothstep(0.42, 0.7, big) * smoothstep(0.35, 0.75, mid); var top = pow(min(in0 * 1.5, 1.0), 0.42) * mix(mix(0.13, 0.3, tower), mix(0.25, 1.0, tower), m.uCloud.z) - 0.03; top = max(top, m.uMore.x * 0.28); // a closed deck has no thin spots
  let n = N(q * vec3f(0.17, 0.21, 0.17), lod); let grow = 0.3 + 0.7 * smoothstep(0.0, select(clamp(top * 0.4, 0.03, 0.16), 0.16, m.uMore.x > 0.0), h); // flat below, billows above, whatever the size of the cloud; a closed deck stays whole
  var d = top - h - ((1.0 - n.g) * (0.1 + 0.26 * top) + (1.0 - n.b) * 0.13 + (1.0 - n.a) * 0.04) * grow;
  if (fine > 0.0 && d > -0.07) { let l2 = log2(1.0 + length(p.xz) * 0.17); let e = N(q * 0.79 + n.gba * 0.1, l2); d -= ((1.0 - e.g) * 0.062 + (1.0 - e.b) * 0.03) * fine * grow; if (l2 < 2.0) { d -= (1.0 - N(q * 3.7 + e.gba * 0.07, l2).b) * 0.022 * fine * (1.0 - l2 * 0.5); } }
  let base = (n.a - 0.5) * 0.03 + (1.0 - mid) * 0.04; return min(d, (h - base) * 1.6);
}
fn hg(c: f32, k: f32) -> f32 { let q = 1.0 + k * k - 2.0 * k * c; return (1.0 - k * k) / (q * sqrt(q)); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let e = uv - 0.5; if (dot(e, e) > 0.2515) { return vec4f(0); }
  let d = cloudDir(uv); let y = max(d.y, 0.0); let c = dot(d, m.uSunDir); var t = reach(y, BASE); let end = min(reach(y, BASE + SPAN), t + 70.0); let noise = dots(px);
  let ph0 = mix(hg(c, 0.78), hg(c, -0.15), 0.45); let ph1 = mix(hg(c, 0.5), hg(c, -0.1), 0.5); var T = 1.0; var sun = 0.0; var amb = 0.0; var dist = 0.0; var w = 0.0; var last = t; var inside = false; t += noise * 0.1;
  for (var i = 0; i < i32(m.uSteps.x); i++) {
    if (t > end || T < 0.015) { break; }
    var hk = rise(y, t); var h = (hk - BASE) / SPAN; var p = vec3f(d.x * t, hk, d.z * t); let lod = log2(1.0 + t * 0.035) + m.uMore.y; var b = body(p, h, lod, 1.0); let fineStep = 0.022 + t * 0.0046;
    if (b > 0.0) {
      if (!inside) { // find the surface exactly, so that far towers do not fall into slices
        var lo = last; var hi = t; for (var j = 0; j < 5; j++) { let q = 0.5 * (lo + hi); let hq = rise(y, q); if (body(vec3f(d.x * q, hq, d.z * q), (hq - BASE) / SPAN, lod, 1.0) > 0.0) { hi = q; } else { lo = q; } }
        inside = true; t = hi + fineStep * 0.5; hk = rise(y, t); h = (hk - BASE) / SPAN; p = vec3f(d.x * t, hk, d.z * t); b = max(body(p, h, lod, 1.0), 0.001);
      }
      let edge = m.uMore.z + t * 0.0006; let dens = smoothstep(0.0, edge, b) * m.uCloud.y * (0.5 + 0.5 * smoothstep(0.0, 0.3, h)) * 24.0; var tau = 0.0; var s = 0.055; var at = -0.03 * noise;
      for (var j = 0; j < i32(m.uSteps.y); j++) { at += s; let q = p + m.uSunDir * (at - s * 0.4); let hq = (q.y - BASE) / SPAN; if (hq > 1.0 || hq < -0.02) { break; } let mq = body(q, hq, lod + 0.4 + f32(j) * 0.4, select(0.0, 1.0, j < 3)); tau += smoothstep(0.0, edge, mq) * s; s *= $SPREAD; }
      tau *= m.uCloud.y * 24.0;
      let open = body(p + vec3f(0, 0.3, 0), h + 0.3 / SPAN, lod + 0.8, 1.0); let lift = smoothstep(-0.05, 0.5, h / max(0.25, m.uCloud.z)); let a = clamp(1.0 - smoothstep(-0.08, 0.1, open), 0.0, 1.0) * 0.55 + lift * 0.45;
      var S = ph0 * exp(-tau) * 0.62 + ph1 * exp(-tau * 0.32) * 0.42 + exp(-tau * 0.08) * 0.1; S *= 1.0 - 0.45 * exp(-dens * 0.16) * (0.5 - 0.5 * c);
      let step1 = min(fineStep, 0.3) * clamp(b / edge, 0.3, 1.0); let Ts = exp(-dens * step1); let k = T * (1.0 - Ts); sun += S * k; amb += a * k; dist += t * k; w += k; T *= Ts; last = t; t += step1 * (0.9 + 0.2 * noise);
    } else { inside = false; last = t; t += clamp(-b * SPAN * 0.45, fineStep, (0.26 + t * 0.008) * $LEAP); }
  }
  var A = 1.0 - T; if (A > 0.97) { A = 1.0; }
  // Thin ice clouds, very high and drawn out by the wind.
  let tc = reach(y, 8.5); let q0 = d.xz * tc + m.uShift.zx * 0.7; let q = vec2f(q0.x * 0.8 + q0.y * 0.6, q0.y * 0.8 - q0.x * 0.6);
  let w1 = N(vec3f(q * vec2f(0.006, 0.013), 0.13), 0.0).r; let w2 = N(vec3f(q * vec2f(0.012, 0.045) + w1 * 0.55, 0.53), 0.0).r; let w3 = N(vec3f(q * vec2f(0.05, 0.2) + w2 * 0.8, 0.83), 0.0).r;
  let ci = smoothstep(0.62 - m.uCloud.w * 0.35, 1.05 - m.uCloud.w * 0.25, w1 * 0.55 + w2 * 0.45 + (w3 - 0.5) * 0.35) * m.uCloud.w * 0.75 * smoothstep(0.0, 0.1, y); let cs = 0.55 + 0.35 * hg(c, 0.6);
  sun = min(sun, 3.0 * w + 1e-4); let add = ci * (1.0 - A); return vec4f(sun + cs * add, amb + 0.9 * add, dist / 80.0 + min(tc, 80.0) / 80.0 * add * 0.6, A + add);
}`

/** Softens the picture of the clouds where the march left grain, keeping edges. */
export const SMOOTH = /* wgsl */`
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let c = textureSampleLevel(tMap, tMapS, uv, 0); var s = c * 1.5; var w = 1.5;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { if (x == 0 && y == 0) { continue; } let t = textureSampleLevel(tMap, tMapS, uv + vec2f(f32(x), f32(y)) * m.uTexel, 0); let k = select(0.6, 1.0, x == 0 || y == 0) * exp(-abs(t.a - c.a) * 0.8 - abs(t.r - c.r) * 1.2); s += t * k; w += k; } } return s / w;
}`

/** A repeating picture of cloud shadows (red) and of patches at two scales (green, blue) for snow and puddles. */
export const SHADE = /* wgsl */`
fn N(p: vec3f) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p, 0); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let w = (N(vec3f(uv, 0.4)).rg - 0.5) * 0.16; let n = N(vec3f(uv + w, 0.22)).r * 0.62 + N(vec3f(uv * 2.0 + w, 0.61)).g * 0.38; let t = mix(0.72, 0.3, m.uCover); let p = N(vec3f(uv, 0.93)).r; let q = N(vec3f(uv * 3.0, 0.57)).r;
  return vec4f(1.0 - smoothstep(t - 0.05, t + 0.08, n), clamp((p - 0.5) * 1.7 + 0.5, 0.0, 1.0), clamp((q - 0.5) * 1.7 + 0.5, 0.0, 1.0), 1);
}`

/** Clouds of gas between the stars, seen from inside. */
export const GALAXY = /* wgsl */`#include cube
fn chance(x: vec3f) -> f32 { var p = fract(x * vec3f(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
fn N(p: vec3f) -> vec4f { return textureSampleLevel(tNoise, tNoiseS, p, 0); }
fn paint(uv: vec2f, px: vec2f) -> vec4f {
  let d = cubeAt(i32(m.uSide), uv); var sum = vec3f(0); var T = 1.0; let pole = normalize(vec3f(0.45, 0.6, 0.66) + (m.uSeed - 0.5) * 0.6); let band = exp(-pow2(dot(d, pole) * 2.4)); let n0 = f32($STEPS);
  for (var i = 0; i < $STEPS; i++) {
    let k = f32(i) / n0; var p = d * (0.15 + 0.13 * k) + m.uSeed; p += (N(p * 0.8 + 0.37).rgb - 0.5) * 0.17; let a = N(p); let b = N(p * 2.7 + 0.2); let c = N(p * 7.3);
    let n = a.r * 0.58 + b.r * 0.28 + c.r * 0.14; let dens = smoothstep(0.5, 0.78, n + band * 0.1 + m.uDense * 0.04); let ridge = 1.0 - abs(2.0 * (b.r * 0.7 + c.r * 0.3) - 1.0); let thread = pow(ridge, 9.0) * smoothstep(0.44, 0.62, n + band * 0.06); let dust = smoothstep(0.5, 0.7, b.g * 0.6 + c.g * 0.4) * smoothstep(0.42, 0.6, a.r);
    sum += T * (m.uGas1 * dens * 0.9 + m.uGas2 * (thread * 0.75 + dens * dens * 0.8) + m.uGas3 * (pow4(dens) * 1.6 + thread * dens * 0.5)) * (0.1 + 0.9 * band) * 1.1 / n0; T *= exp(-(dust * 7.0 + dens * 0.6) * 1.6 / n0);
  }
  // the thick of the galaxy: uncounted stars
  var grain = 0.0; var s = d * 210.0; for (var i = 0; i < 2; i++) { let c = floor(s); let f = fract(s) - 0.5; let h = chance(c + m.uSeed * 91.0); grain += step(1.0 - 0.05 - band * 0.16, h) * smoothstep(0.45, 0.05, length(f)) * (0.25 + fract(h * 77.0)); s *= 1.7; }
  let l = dot(sum, vec3f(0.6, 0.9, 0.5)); sum *= (0.22 + 0.9 * l) / (1.0 + 1.9 * l);
  return vec4f(sum + vec3f(1, 0.93, 0.85) * (band * band * 0.02 * T + grain * (0.04 + band * 0.12) * (0.3 + 0.7 * T)), 1);
}`
