// The road's surface, painted by the shader: grain, wear, lines, kerbs and the start, sharp from any distance.
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, Vector2, Vector4 } from 'three'
import { Rng, clamp } from '../../core/math'
import { hook } from '../../gpu/shader'
import { PATTERNS, type StyleDef } from './style'

/** Smooth noise on an n × n grid that repeats. */
function soft(g: Float32Array, n: number, x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), i0 = i % n, i1 = (i + 1) % n, j0 = (j % n) * n, j1 = ((j + 1) % n) * n, p = g[j0 + i0], q = g[j1 + i0]; return p + (g[j0 + i1] - p) * u + (q + (g[j1 + i1] - q) * u - p - (g[j0 + i1] - p) * u) * v }
/** Four seamless noises in one small picture: soft clouds, fine grain, cells (distance to an edge), blotches. */
let noise: DataTexture | undefined
export function surfaceNoise() {
  if (noise) return noise
  const S = 256, d = new Uint8Array(S * S * 4), r = new Rng('surface'), grid = (n: number) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r.next(); return g }, big = [4, 8, 16, 32, 64], o = big.map(grid), mid = [6, 12, 24], bl = mid.map(grid), C = 9, cx = grid(C), cy = grid(C)
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    let a = 0, w = 0.5, s = 0; for (let e = 0; e < 5; e++) { a += soft(o[e], big[e], x / S * big[e], y / S * big[e]) * w; s += w; w *= 0.55 } let b = 0; for (let e = 0; e < 3; e++) b += soft(bl[e], mid[e], x / S * mid[e], y / S * mid[e]) / (e + 1)
    let d1 = 99, d2 = 99; const px = x / S * C, py = y / S * C, ix = Math.floor(px), iy = Math.floor(py); for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) { const q = ((j + C) % C) * C + (i + C) % C, ex = i + cx[q] - px, ey = j + cy[q] - py, e = ex * ex + ey * ey; if (e < d1) { d2 = d1; d1 = e } else if (e < d2) d2 = e }
    d[k] = clamp((a / s - 0.5) * 1.7 + 0.5) * 255; d[k + 1] = r.next() * 255; d[k + 2] = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 1.6) * 255; d[k + 3] = clamp((b / 1.8333 - 0.5) * 2.4 + 0.5) * 255
  }
  noise = new DataTexture(d, S, S, RGBAFormat); noise.wrapS = noise.wrapT = RepeatWrapping; noise.magFilter = LinearFilter; noise.minFilter = LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.anisotropy = 8; noise.needsUpdate = true; return noise
}

const lin = (c: string) => new Color(c)
/** Material for the road mesh. aRoad: metres across, metres along, half width, kerb (0..1); aWear: place of the racing line across, how hard it bends. */
export function roadMaterial(s: StyleDef, o: { length: number; closed: boolean; grid: number; verge: number; feather: boolean; /** The sea beside it, which wets it. */ sea?: { look: { waves: number } } }) {
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 }), kerb = s.kerb ?? [s.line ?? '#ffffff', s.line ?? '#ffffff'], edge = s.edge ?? kerb; m.name = 'road'
  const u = {
    rNoise: { value: surfaceNoise() }, rA: { value: lin(s.a) }, rB: { value: lin(s.b) }, rS1: { value: lin(o.feather ? s.soil?.[0] ?? '#5a4c33' : s.side[0]) }, rS2: { value: lin(o.feather ? s.soil?.[1] ?? '#77684a' : s.side[1]) }, rLine: { value: lin(s.line ?? '#ffffff') }, rMid: { value: lin(s.middle ?? '#ffffff') }, rK1: { value: lin(kerb[0]) }, rK2: { value: lin(kerb[1]) }, rE1: { value: lin(edge[0]) }, rE2: { value: lin(edge[1]) },
    /** grain, roughness, wear, glow */ rP: { value: new Vector4(s.grain, s.rough, s.wear, s.glow ?? 0) }, /** length, line strength, middle strength, starting places */ rQ: { value: new Vector4(o.length, s.line ? 1 : 0, s.middle ? 1 : 0, o.closed || o.grid ? o.grid : -1) }, /** verge, melts into a landscape, painted stones along the edge, lava instead of a shoulder */ rV: { value: new Vector4(o.verge, o.feather ? 1 : 0, s.edge ? 1 : 0, s.molten ? 1 : 0) }, /** level of the sea, how high its waves run up */ rSea: { value: new Vector2(-1e4, 0.1 + (o.sea?.look.waves ?? 0) * 0.3) },
  }
  m.userData.road = u
  return hook(m, { name: 'road', uniforms: u, flags: { PATTERN: PATTERNS.indexOf(s.pattern), RAINBOW: u.rA.value.r > 0.9, SEA: !!o.sea, OWN_SHORE: !!o.sea }, attrs: 'aRoad: vec4f, aWear: vec2f', vary: 'road: vec4f, wear: vec2f', vertex: 'v.road = in.aRoad; v.wear = in.aWear;', defs: DEFS, surface: PAINT })
}
const DEFS = /* wgsl */`
fn band(x: f32, c: f32, w: f32, aa: f32) -> f32 { return 1.0 - smoothstep(w - aa, w + aa, abs(x - c)); }
fn dust(q: vec2f) -> vec4f { return textureSample(rNoise, rNoiseS, q); }
/// A groove, d metres from its middle and w wide to each side. From afar it is wider and fainter, so that it does not break up into dots.
fn groove(d: f32, w: f32, px: f32) -> f32 { return (1.0 - smoothstep(w * 0.4, w + px * 1.5, d)) * w / (w + px); }
fn chance(q: vec2f) -> f32 { return fract(sin(dot(q, vec2f(12.9, 78.2))) * 43758.5); }
`
const PAINT = /* wgsl */`
  let ru = v.road.x; let rv = v.road.y; let hw = v.road.z; let au = abs(ru); let aa = fwidth(ru) * 0.8 + 1e-4; var av = fwidth(rv) * 0.8 + 1e-4; if (av > 40.0) { av = 0.05; }
  let rp = vec2f(ru, rv); let n0 = dust(rp * 0.017); let n1 = dust(rp * 0.071 + 0.31); let n2 = dust(rp * 0.33); let n3 = dust(rp * 1.7); let dist = length(apart); let near = 1.0 / (1.0 + dist * 0.03);
  var high = 0.0; var steep = 0.0; var rough = m.rP.y; var glow = vec3f(0); var road = mix(m.rA, m.rB, saturate(n0.r * 0.5 + n1.a * 0.6 - 0.05));
  // ---- the surface itself ----
#if PATTERN == 0
  road *= 1.0 + (n3.g - 0.5) * m.rP.x * near + (n2.r - 0.5) * 0.16; road *= 1.0 - 0.24 * (1.0 - smoothstep(0.0, 0.2, dust(rp * 0.27 + n1.rg * 0.12).b)) * smoothstep(0.7, 0.86, n0.a + n1.r * 0.12) * near;
  let patchy = smoothstep(0.64, 0.65, dust(rp * vec2f(0.021, 0.009) + 0.6).a); road *= 1.0 - 0.112 * patchy; rough -= patchy * 0.08; high = n3.g * 0.35 + n2.r * 0.8; steep = 0.01;
#elif PATTERN == 1
  road *= 0.8 + n2.r * 0.4 + (n3.g - 0.5) * m.rP.x * 0.35 * near; let pebbles = smoothstep(0.42, 0.62, dust(rp * 0.8).b) * smoothstep(0.5, 0.8, n1.a); road *= 1.0 + 0.175 * pebbles; high = n2.r * 1.6 + n3.r * 0.5 + pebbles * 0.6; steep = 0.06;
#elif PATTERN == 2
  let ripple = sin(rv * 5.2 + n1.r * 9.0 + ru * 0.7) * 0.5 + 0.5; road *= 0.93 + n2.r * 0.12 + (n3.g - 0.5) * m.rP.x * 0.22 * near; high = ripple * 0.5 * smoothstep(0.35, 0.8, n0.a) + n2.r + n3.r * 0.3; steep = 0.05;
#elif PATTERN == 3
  road *= 0.96 + n2.r * 0.07; rough += (n3.g - 0.5) * 0.3; glow += vec3f(0.9, 0.95, 1.0) * step(0.985, n3.g) * near * 0.35; high = n1.r * 1.5 + n2.r; steep = 0.05;
#elif PATTERN == 4
  let cracks = smoothstep(0.06, 0.0, dust(rp * 0.03 + n1.rg * 0.03).b) + 0.6 * smoothstep(0.05, 0.0, dust(rp * 0.09).b) * n0.a; road = mix(road * (0.72 + n1.r * 0.4), vec3f(0.92, 0.97, 1.0), saturate(cracks) * 0.65);
  let frost = smoothstep(0.5, 0.8, n0.a + n2.r * 0.25); road = mix(road, vec3f(0.93, 0.97, 1.0), frost * 0.55); rough = mix(rough, 0.7, frost); high = cracks * 0.4 + n1.r * 0.3; steep = 0.02;
#elif PATTERN == 5
  let plank = rv / 0.42; let which = floor(plank); let across = fract(plank); let away = smoothstep(0.3, 1.1, av / 0.42); road = mix(m.rA, m.rB, mix(fract(sin(which * 91.7) * 437.5), 0.5, away)) * (0.86 + 0.22 * dust(vec2f(ru * 0.05, which * 0.37 + across * 0.03)).r);
  let gap = mix(smoothstep(0.05, 0.02, min(across, 1.0 - across)), 0.07, away); road *= 1.0 - gap * 0.75; high = -gap * 2.0 * (1.0 - away); steep = 0.03;
#elif PATTERN == 6
  var cp = vec2f(ru / 0.62, rv / 0.46); cp.x += 0.5 * wrap(floor(cp.y), 2.0); let px = vec2f(aa / 0.62, av / 0.46); let most = max(px.x, px.y); let away = smoothstep(0.35, 1.2, most); let tone = mix(fract(sin(dot(floor(cp), vec2f(41.3, 289.1))) * 7331.7), 0.5, away);
  let joint = smoothstep(0.42 - px * 0.6, 0.485 + px * 0.6, abs(fract(cp) - 0.5) + n2.r * 0.05); let stone = mix(1.0 - max(joint.x, joint.y), 0.82, away); road = mix(m.rA, m.rB, tone) * (0.75 + n2.r * 0.4); road *= mix(0.42, 1.0, stone); high = stone * (1.0 + tone * 0.4) + n3.r * 0.2; steep = 0.055 / (1.0 + most * 5.0); rough -= stone * 0.12 * tone;
#elif PATTERN == 7
  let joint = groove(min(fract(rv / 6.0), 1.0 - fract(rv / 6.0)) * 6.0, 0.05, av); let rib = groove(abs(au - hw * 0.5), 0.06, aa); road *= (1.0 - 0.45 * joint) * (1.0 - rib * 0.12); high = rib * 0.4 - joint; steep = 0.03;
#elif PATTERN == 8
  let pp = vec2f(ru / 2.4, rv / 3.2); let pf = min(fract(pp), 1.0 - fract(pp)) * vec2f(2.4, 3.2); let seam = max(groove(pf.x, 0.05, aa), groove(pf.y, 0.05, av)); let tone = chance(floor(pp)); road = mix(m.rA, m.rB, tone) * (0.9 + n2.r * 0.15) * (1.0 - seam * 0.6); rough += tone * 0.18; high = -seam; steep = 0.02; glow += m.rLine * step(0.94, tone) * band(pf.x, 0.5, 0.05, 0.02) * 0.7;
#elif RAINBOW
  let tint = hue(fract(rv / 26.0 + ru / (hw * 2.0) * 0.9 - g.time * 0.05), 1.0, 1.0); let q = min(fract(rp / 1.5), 1.0 - fract(rp / 1.5)) * 1.5; let line = 1.0 - smoothstep(0.03, 0.03 + aa * 2.0, min(q.x, q.y)); road = tint * 0.35 + 0.05;
  glow += tint * (0.32 + line * 0.8 + 0.6 * step(0.965, fract(chance(floor(rp / 1.5)) + floor(g.time * 2.0) * 0.17)));
#else
  let q = min(fract(rp / 2.0), 1.0 - fract(rp / 2.0)) * 2.0; let line = max(1.0 - smoothstep(0.015, 0.02 + aa * 2.0, q.x), 1.0 - smoothstep(0.015, 0.02 + av * 2.0, q.y)); road *= 0.8 + n2.r * 0.4; glow += m.rLine * line * 0.06; rough += n1.r * 0.12;
#endif
  // ---- what tyres did to it ----
  let off = au - hw; let lane = abs(ru - v.wear.x); var ride = 0.0; if (off < 0.0) { ride = (exp(-pow2((lane - 0.72) / 0.4)) * 0.75 + exp(-pow2(lane / 2.1)) * 0.5) * (0.5 + 0.5 * n1.r) * (0.8 + 0.4 * dust(vec2f(ru * 0.6, rv * 0.01)).r) * m.rP.z * (0.6 + min(0.7, abs(v.wear.y) * 22.0)); }
#if PATTERN >= 1 && PATTERN <= 3
  road *= 1.0 - ride * 0.42; high -= ride * 2.2;
#else
  road *= 1.0 - min(0.72, ride * 0.75); rough -= ride * 0.14;
#endif
  // ---- paint ----
  let worn = 0.62 + 0.38 * smoothstep(0.32, 0.5, n2.r + n1.a * 0.25); let edge = band(au, hw - 0.42, 0.13, aa) * m.rQ.y;
#if PATTERN >= 8
  road = mix(road, m.rLine, edge); glow += m.rLine * (edge + exp(-pow2((off + 0.42) / 0.35)) * 0.16) * m.rP.w * m.rQ.y; glow += m.rMid * band(ru, 0.0, 0.07, aa) * step(0.45, fract(rv / 7.0)) * m.rQ.z * m.rP.w * 0.8;
#else
  road = mix(road, m.rLine, edge * worn); glow += m.rLine * edge * m.rP.w; road = mix(road, m.rMid, band(ru, 0.0, 0.08, aa) * smoothstep(0.0, av / 7.0 + 0.001, fract(rv / 7.0) - 0.5) * worn * m.rQ.z);
#endif
  if (m.rQ.w >= 0.0 && off < -0.5) {
    if (rv < 2.4) { road = mix(vec3f(0.03), vec3f(0.88), wrap(floor(ru / 0.8) + floor(rv / 0.8), 2.0)); rough = 0.6; }
    let back = m.rQ.x - rv - 2.0; if (back > 0.0 && back < m.rQ.w * 3.0) { let y = wrap(back, 6.0) - select(0.0, 3.0, ru > 0.0); let x = abs(au - hw * 0.45); road = mix(road, vec3f(0.9), max(band(y, 0.6, 0.07, av) * step(x, 1.05), band(x, 1.0, 0.07, aa) * step(0.55, y) * step(y, 1.7)) * worn); }
  }
  // ---- kerbs, verge and the ragged edge ----
  var beyond = smoothstep(-aa, aa, off); let deck = step(v.road.w, -0.5); let verge = mix(m.rS1, m.rS2, saturate(n0.a * 0.6 + n1.r * 0.5)) * (0.82 + n2.r * 0.36); let kerb = select(0.0, 1.0 - smoothstep(0.9 - aa, 0.9 + aa, off), v.road.w > 0.02); let striped = mix(m.rK1, m.rK2, smoothstep(-av, av, abs(fract(rv / 2.6) - 0.5) * 2.6 - 0.65)) * (0.8 + 0.2 * worn);
#if PATTERN < 5 || PATTERN == 6
  let rag = off + (n1.r - 0.5) * 1.1 + (n2.r - 0.5) * 0.5; road = mix(road, mix(verge, road, 0.35), smoothstep(-0.9, 0.1, rag) * (1.0 - kerb) * 0.5); if (kerb + deck <= 0.5) { beyond = smoothstep(0.05, 0.35, rag + 0.25); }
#endif
  if (m.rV.y > 0.5 && m.rV.w < 0.5 && kerb + deck < 0.5 && (m.rV.z < 0.5 || off > 0.62) && off + (n2.r - 0.5) * 0.9 + (n1.r - 0.5) * 0.8 > 0.55) { discard; }
  // Painted stones: half a metre wide, so that they are still seen a hundred metres ahead, with a dark foot that sets them off. Far away the two colours would mix to mud, so the light one stays.
  let far = smoothstep(0.25, 0.9, av / 1.2); let ep = rv / 2.4; let stones = m.rV.z * (1.0 - kerb) * smoothstep(-0.12 - aa, -0.12 + aa, off) * (1.0 - smoothstep(0.62 - aa, 0.62 + aa, off));
  let painted = mix(m.rE1, m.rE2, step(0.72, fract(ep)) * (1.0 - far)) * (0.9 + 0.1 * worn) * (1.0 - (1.0 - far) * (1.0 - smoothstep(0.03, 0.05 + av, min(fract(ep * 2.0), 1.0 - fract(ep * 2.0)))) * 0.45);
  road *= 1.0 - m.rV.z * (1.0 - kerb) * exp(-pow2((off + 0.32) / 0.16)) * 0.45; road = mix(mix(road, mix(verge, striped, kerb), beyond), painted, stones); rough = mix(mix(rough, mix(0.95, 0.5, kerb), beyond), 0.6, stones);
#if PATTERN == 6
  if (m.rV.w > 0.5 && deck < 0.5) {
    // Lava runs along both edges: plates of crust that drift on something bright, darker towards the road and the bank.
    let reach = m.rV.x + (n1.r - 0.5) * 1.2 + (n2.r - 0.5) * 0.5; if (kerb < 0.5 && off > reach) { discard; }
    let lq = vec2f(au * 0.12, rv * 0.075 - g.time * 0.035); let hot = 1.0 - smoothstep(0.03, 0.34, dust(lq + dust(lq * 0.4).rg * 0.09).b); let shoulder = beyond * (1.0 - kerb); let flow = shoulder * smoothstep(0.1, 0.8, off - kerb * 0.9) * (1.0 - smoothstep(reach - 0.7, reach - 0.1, off));
    road = mix(road, vec3f(0.05, 0.03, 0.03), shoulder); glow += flow * mix(vec3f(1.0, 0.13, 0.01), vec3f(1.0, 0.6, 0.14), hot * hot) * (0.32 + hot * 2.6) * (0.85 + 0.3 * sin(g.time * 1.4 + n0.a * 12.0)); rough = mix(rough, 0.7, flow);
  }
#endif
  // By night the edge throws light back and the road before the driver is lit, as if by lamps.
#if PATTERN < 8
  let night = 1.0 - smoothstep(0.5, 2.0, max(g.sunColor.r, g.sunColor.g)); let rim = max(max(stones, kerb * beyond), edge * m.rQ.y * 0.8); glow += road * ((1.0 - beyond * (1.0 - rim)) * exp(-dist * 0.016) * 0.32 + rim * 0.55) * night;
#else
  glow += striped * kerb * beyond * 0.9;
#endif
#if SEA
  // The sea wets it as it wets the beach, so that the two are one (see soilAt in ground.ts). OWN_SHORE keeps it from being wetted twice.
  let damp = m.rSea.x - v.at.y + (n1.r - 0.5) * 0.22; let soaked = smoothstep(-m.rSea.y - 0.03, 0.02 - m.rSea.y * 0.6, damp); road *= mix(1.0, 0.78, smoothstep(-m.rSea.y - 0.34, -m.rSea.y - 0.06, damp)) * mix(1.0, 0.6, soaked); rough = mix(rough, 0.3, soaked); steep *= 1.0 - 0.5 * soaked;
#endif
  if (steep > 0.0) { s.normal = raised(s.normal, flat, ax, ay, vec2f(dpdxFine(high), dpdyFine(high) * $UP) * steep * (1.0 - beyond * 0.4) / (1.0 + dist * 0.05)); }
  s.albedo = road; s.rough = rough; s.glow += glow;`
