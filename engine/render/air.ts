// Light one can see on its way: beams of the sun between trees, the cone of a torch with the shadows of whoever stands in it, the glow around a lamp in the rain; and banks of fog.
// The space before an eye is cut into cells, whose layers lie closer together near it. In every picture one compute shader works out how much light of sun and lamps arrives in each cell, what dust and haze
// throw on of it towards the eye, and how thick a bank of fog is there (LIGHT). A second one keeps most of what the cell's place had in the last picture and adds up along every column, front to
// back (SUM). With one look into that sum every shader finds what the air adds up to a place and how much it lets through: airLit() in gpu/parts.ts.
// The haze itself stays what it was, a colour by direction and distance. The grid takes away what the sun would have to give it where there is shade.
import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping, UnsignedByteType, Vector2, Vector3, Vector4, type Camera } from 'three'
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
/** How many pictures are made at once where there is no last one. */
const ROUNDS = 6

part('cells', /* wgsl */`
#include globals, air
/// The place in the world of a point in the grid: 0..1 across from the left, down from the top, and from its first layer to its last.
fn cellAt(q: vec3f) -> vec3f { let z = g.air.x + (exp2(q.z / g.air.z) - 1.0) / g.air.y; return (g.toWorld * vec4f(vec2f(q.x * 2.0 - 1.0 + g.proj[2][0], 1.0 - q.y * 2.0 + g.proj[2][1]) / vec2f(g.proj[0][0], g.proj[1][1]) * z, -z, 1)).xyz; }
/// The so many-th of several pictures that are made at once where there is no last one, from 0.
fn bout() -> f32 { return floor(g.frame / 1024.0); }
`)

const LIGHT = /* wgsl */`#include cells, maths, open, sun, lamps
#if LEVEL
#include shade
#endif
/// Slow swirls in the air, about 0.5 on average.
fn swirl(p: vec3f) -> f32 { return textureSampleLevel(swirls, swirlsS, p, 0).r; }
/// How thick a bank of fog is at a place, 0..1.
fn bankAt(i: i32, at: vec3f) -> f32 {
  let mid = m.bank[i]; let half = m.bank[i + 1]; let flow = m.bank[i + 3]; var q = at - mid.xyz; let high = 1.0 - (half.y - q.y) / half.w; if (mid.w == 3.0) { q = q - vec3f(g.wind.x, 0, g.wind.y) * (g.wind.z * 0.18 * half.w * high * high); }
  let u = abs(q) / half.xyz; if (max(u.x, max(u.y, u.z)) >= 1.0) { return 0.0; } var body: f32;
  let p = at * flow.w + flow.xyz; let bend = swirl(p * 0.45 + 0.11) - 0.5; let n = clamp((swirl(p + bend * 0.7) * 0.55 + swirl(p * 2.3 + flow.xyz * 0.9 + bend) * 0.3 + swirl(p * 5.1 + flow.xyz * 1.7) * 0.15 - 0.5) * 2.3 + 0.5, 0.0, 1.2); // swirls of three sizes; the largest bends the others
  if (mid.w == 1.0) { body = saturate((1.0 - length(u)) * 2.2); }
  else { let w = u.xz / select(1.0, 0.35 + 0.65 * saturate(high), mid.w == 3.0); let r = w * w; body = select(smoothstep(1.0, 0.45, sqrt(sqrt(dot(r, r)))), 1.0, mid.w == 2.0) * smoothstep(1.0, 0.25, high / (0.55 + 0.9 * n)); }
#if LEVEL
  if (mid.w == 2.0) { let plan = lvAt(at.xz, lvStorey(at.y)); body *= step(0.25, plan.a) * smoothstep(0.0, 0.12, plan.r); }
#endif
  return smoothstep(0.1, 0.62, body * (0.25 + 1.5 * n));
}
/// What a bank leaves of the light on its way through it to a place: of the sun, and of the sky above.
fn bankShade(i: i32, at: vec3f) -> vec2f {
  let half = m.bank[i + 1].xyz; let q = at - m.bank[i].xyz; let thick = m.bank[i + 2].w; let to = select(vec3f(1e-4), g.sunDir, abs(g.sunDir) > vec3f(1e-4)); let way = (select(-half, half, to > vec3f(0)) - q) / to;
  return vec2f(0.28, 0.55) + vec2f(0.72, 0.45) * exp(vec2f(-0.35 * max(min(way.x, min(way.y, way.z)), 0.0), -0.5 * (half.y - q.y)) * thick);
}
@compute @workgroup_size(4, 4, 4) fn light(@builtin(global_invocation_id) id: vec3u) {
  // Each cell looks at another point of itself in every picture. Its points are spread evenly over the pictures, and neighbours are never at the same point of that round.
  let n = vec3f(textureDimensions(now)); let p = vec3f(id); let k = m.turn + bout(); let start = vec3f(dots(p.xy + p.z * 7.0), dots(p.yx + p.z * 3.0 + 11.0), dots(p.xy + p.z * 5.0 + 29.0));
  let q = (p + fract(start + k * vec3f(0.7548777, 0.5698403, 0.6180340))) / n; let at = cellAt(q); let way = at - g.eye; let far = length(way); let dir = way / far; let ahead = dot(way, g.look); let grain = fract(start.x + start.y + k * 0.6180340);
  let haze = hazeAt(at, g.eye); let sees = 1.0 - haze.a; let up = at.y - g.fog.z; let wisps = 0.35 + 1.3 * swirl(at * 0.21 + m.flow);
  // haze is what covers as well; dust only shows light
  let thin = (g.fog.x * exp(clamp(-up * g.fog.y, -10.0, 1.0)) + g.fogMix.z * exp(clamp(-up * g.fogMix.w, -10.0, 1.0))) * step(g.fog.w, far); let dust = m.dust * wisps;
  var direct = vec3f(0); var sunny = vec3f(0); var around = vec3f(0); var shade = 0.0; let c = dot(dir, g.sunDir);
  if (max3(g.sunColor) > 0.0) {
    // What the sun sends into shade stands out: between trees, through windows, where the air is damp or dusty as well. Under the open sky, where all is lit, the same would be a veil over the land.
    // So it asks how much shade there is some metres around, at another place in every picture.
    let lit = sunPlain(at, ahead) * cloudAt(at.xz); shade = 1.0 - lit; let to = max(c, 0.0); let ahead9 = 0.9 * pow(to, 9.0); let shut = (1.0 - sunPlain(at + (fract(start.zxy * 7.0 + k * vec3f(0.8191725, 0.6710436, 0.5497005)) - 0.5) * m.wide.y, ahead)) * mix(1.0, 0.5, openAt(at));
    direct = g.sunColor * (lit * m.power.x * ((0.12 + 0.35 * to * to + ahead9) * (thin + dust.x) + (0.2 + 0.4 * to * to + ahead9) * 0.13 * shut * (0.4 + 0.6 * wisps))); sunny = g.sunColor * (lit * (0.17 + 0.3 * pow(to, 6.0)));
  }
  var lamps = vec3f(0); let near = lampCount(vec4f(q.xy * g.size, 0, 1), ahead); let deep = 0.693 / (g.air.z * n.z) * (ahead - g.air.x + 1.0 / g.air.y); let cell = 0.06 + 0.3 * pow2(ahead * m.wide.x) + 0.25 * deep * deep; // a lamp within a cell is as bright as the cell is large, or it would flicker
  for (var i = 0u; i < near.y; i++) {
    let l = lampAt(near.x + i); let v = l.at - at; let d2 = dot(v, v); if ((l.range > 0.0 && d2 >= l.range * l.range) || any(at < l.lo) || any(at > l.hi)) { continue; } let to = v / (sqrt(d2) + 1e-4); let hand = l.kind > 1.5; let d = sqrt(d2 + cell); let edge = 0.25 * min(cell / d2, 1.0); var w = glowOf(d2, l.range);
    if (l.kind > 0.5) { let c0 = dot(to, l.dir); if (c0 <= l.outer - edge) { continue; } if (hand) { w = torch(to, l.dir, c0, l.inner) * 1.6; } else { w = smoothstep(l.outer - edge, l.inner, c0); } if (w > 0.002) { w *= lampShade(l, at, vec3f(0)); } }
#if LEVEL
    else if (l.shade < 0.0) { w *= lvSees(at, to, sqrt(d2), lvStorey(at.y), 0.1, grain); }
#endif
    let light = l.color * (w * fall(select(d, d + 1.2, hand), l.range, l.decay)); lamps += select(light, beamOf(light), l.kind > 0.5) * thrownOn(dot(v, dir) / sqrt(d2 + cell * 2.0));
  }
#if LEVEL
  if (lv.here > 0.5) { var bounced: vec3f; lamps += lvInAir(at, dir, grain, cell, &bounced); around += bounced; } else { around += (ambient(vec3f(0, 1, 0)) + ambient(vec3f(0, -1, 0))) * 0.5; }
#else
  around += (textureSampleLevel(envMap, soft, vec3f(0, 1, 0), g.env.y).rgb + textureSampleLevel(envMap, soft, vec3f(0, -1, 0), g.env.y).rgb) * (0.5 * g.env.x) + (g.hemiSky + g.hemiGround) * (0.5 / PI);
#endif
  lamps *= smoothstep(0.15, 1.1, far); // not right before the eye
  // What dust and haze throw on. Haze already has the light of an open sky in it: in the shade it loses what would come from the sun.
  var give = (direct + lamps * ((thin * 0.6 + dust.y + g.rain * 0.012 * openAt(at)) * m.power.y) - haze.rgb * (thin * shade * m.power.z)) * sees;
  var thick = 0.0; var tint = vec3f(0); var glow = vec3f(0);
  for (var i = 0; i < i32(m.many); i++) { let k = i * ${BANK}; let b = bankAt(k, at) * m.bank[k + 2].w; if (b > 0.0) { let left = bankShade(k, at); thick += b; tint += m.bank[k + 2].rgb * b; glow += m.bank[k + 2].rgb * (sunny * left.x + around * left.y) * b; } }
  if (m.murk.x > 0.0) { let b = m.murk.x * smoothstep(0.42, 0.74, swirl(at * vec3f(0.013, 0.05, 0.013) + m.flow * 0.12) * 0.7 + swirl(at * vec3f(0.047, 0.12, 0.047) + m.flow * 0.3) * 0.3) * exp(-max(up, 0.0) * m.murk.y); thick += b; give += haze.rgb * (b * (1.0 - 0.5 * shade)) * sees; }
  if (m.many > 0.0 && max3(tint) > 0.0) { let see = skyAt(at, vec3f(0, 1, 0)); give += mix(glow * (0.35 + 0.65 * see) + tint * lamps * 0.09, tint * haze.rgb, haze.a); }
  textureStore(now, id, sound(vec4f(give, thick)));
}`

const SUM = /* wgsl */`#include cells, maths
@compute @workgroup_size(8, 8, 1) fn sum(@builtin(global_invocation_id) id: vec3u) {
  let n = vec3i(textureDimensions(now)); let xy = vec2i(id.xy); if (any(xy >= n.xy)) { return; } let q = (vec2f(xy) + 0.5) / vec2f(n.xy); let turn = bout(); let edge = n.xy - 1;
  let slant = length(vec3f((q * 2.0 - 1.0 + vec2f(g.proj[2][0], g.proj[2][1])) / vec2f(g.proj[0][0], g.proj[1][1]), 1)); // metres of way for each metre ahead
  var light = vec3f(0); var left = 1.0; var from0 = 0.0; var last = textureLoad(now, vec3i(xy, 0), 0); var here = last;
  for (var z = 0; z < n.z; z++) {
    let next = textureLoad(now, vec3i(xy, min(z + 1, n.z - 1)), 0); var c = here;
    if (turn > 0.0) { c = mix(textureLoad(was, vec3i(xy, z), 0), here, 1.0 / (turn + 1.0)); } // the first pictures at once: all count alike
    else if (g.fresh < 0.5) {
      let a = textureLoad(now, vec3i(max(xy.x - 1, 0), xy.y, z), 0); let b = textureLoad(now, vec3i(min(xy.x + 1, edge.x), xy.y, z), 0); let d = textureLoad(now, vec3i(xy.x, max(xy.y - 1, 0), z), 0); let e = textureLoad(now, vec3i(xy.x, min(xy.y + 1, edge.y), z), 0); let mean = (here * 2.0 + a + b + d + e + last + next) / 8.0;
      // Where was it in the last picture? What it had there counts only as far as the cells around it now say something like it: so nothing that moves leaves a trail.
      let w = g.before * vec4f(cellAt(vec3f(q, (f32(z) + 0.5) / f32(n.z))), 1); let u = vec3f(w.x / w.w * 0.5 + 0.5, 0.5 - w.y / w.w * 0.5, log2(max(w.w - m.old.x, 0.0) * m.old.y + 1.0) * m.old.z);
      if (w.w <= 0.0 || any(u != saturate(u))) { c = mean; }
      else { let lo = min(min(min(a, b), min(d, e)), min(here, min(last, next))); let hi = max(max(max(a, b), max(d, e)), max(here, max(last, next))); let room = (hi - lo) * 0.25 + abs(mean) * 0.12; c = mix(clamp(textureSampleLevel(was, wasS, u, 0), lo - room, hi + room), here, m.fresh); }
    }
    textureStore(kept, vec3i(xy, z), c); let to = (exp2(f32(z + 1) / f32(n.z) / g.air.z) - 1.0) / g.air.y; let long = (to - from0) * slant; from0 = to;
    let t = exp(-c.a * long); light += left * c.rgb * select(long, (1.0 - t) / max(c.a, 1e-5), c.a > 1e-4); left *= t; textureStore(upto, vec3i(xy, z), vec4f(light, left)); last = here; here = next;
  }
}`

/** A block of soft noise that repeats, for swirls in dust and fog. */
function swirls(n = 32): Data3DTexture {
  const r = new Rng('swirls'), out = new Float32Array(n ** 3); let amp = 1, sum = 0
  for (const cells of [4, 8, 16]) { // hills of three sizes
    const w = cells - 1, dots = Float32Array.from({ length: cells ** 3 }, () => r.next()), at = (x: number, y: number, z: number) => dots[((z & w) * cells + (y & w)) * cells + (x & w)], ease = (t: number) => t * t * (3 - 2 * t), k = cells / n
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const X = Math.floor(x * k), Y = Math.floor(y * k), Z = Math.floor(z * k), a = ease(x * k - X), b = ease(y * k - Y), c = ease(z * k - Z), row = (dy: number, dz: number) => at(X, Y + dy, Z + dz) * (1 - a) + at(X + 1, Y + dy, Z + dz) * a
      out[i] += amp * ((row(0, 0) * (1 - b) + row(1, 0) * b) * (1 - c) + (row(0, 1) * (1 - b) + row(1, 1) * b) * c)
    } sum += amp; amp *= 0.5
  }
  let lo = Infinity, hi = -Infinity; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v) } const t = new Data3DTexture(Uint8Array.from(out, (v) => (v - lo) / (hi - lo) * 255), n, n, n)
  t.name = 'swirls'; t.format = RedFormat; t.type = UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t
}

/** What one view has: the light of this picture, that of the last ones, and the sum along every column. */
class Grid {
  now: Sheet; kept: [Sheet, Sheet]; upto: Sheet; turn = 0; used = 0; /** Where its layers lay in the last picture. */ readonly old = new Vector4()
  constructor(gpu: Gpu, readonly w: number, readonly h: number, readonly d: number) { const block = (name: string) => gpu.pictures.sheet(name, w, h, 'rgba16float', { storage: true, dim: '3d', layers: d }); this.now = block('light in the air'); this.kept = [block('light before'), block('light before, the other')]; this.upto = block('light up to a place') }
  dispose() { for (const s of [this.now, ...this.kept, this.upto]) s.dispose() }
}

export class Air {
  /** Banks of fog in the scene. */ readonly banks: Bank[] = []
  /** Fog in drifts all over the land: how thick, and how fast it thins out with height. */ readonly murk = new Vector2(0, 0.25)
  /** How much of the sun, of lamps, and of the haze in the shade dust throws on or takes away: set by eye, against pictures of what it took the place of. */ readonly power = new Vector3(0.36, 0.2, 0.25)
  /** Dust that lamps shine through, per metre. */ dust = DUST
  /** Light can be seen in the air of this picture. */ on = false
  /** Where dust and swirls have been carried by the wind. */ private readonly flow = new Vector3()
  private grids = new Map<Camera, Grid>(); private works = new Map<string, { light: Work; sum: Work }>(); private noise?: Data3DTexture; private readonly bank = new Float32Array(BANKS * BANK * 4)
  constructor(readonly p: Pipeline) {}
  /** Can this device do it, and does the look want it? */
  get wanted() { const { gpu, quality: Q, post: P } = this.p; return Q.air[0] > 0 && gpu.card.kind === 'webgpu' && (P.rays > 0 || this.banks.length > 0 || this.murk.x > 0) }
  /** Its shaders, for scenes in a level and for others. */
  private work() {
    const { gpu } = this.p, level = !!gpu.common, key = level ? 'level' : ''; let w = this.works.get(key); if (w) return w; const some = { value: [...this.grids.values()][0]?.now ?? null as any, as: 'block' as const }, onto = { sheet: this.blank() }
    const light = new Work(gpu, { name: `light in the air${level ? ' of rooms' : ''}`, code: LIGHT, common: level, flags: { LEVEL: level, SUN: 1, CONES: 1 }, onto: { now: { ...onto } }, uniforms: { turn: { value: 0 }, dust: { value: new Vector2() }, wide: { value: new Vector2() }, many: { value: 0 }, power: { value: new Vector3() }, murk: { value: this.murk }, flow: { value: this.flow }, bank: { value: this.bank }, swirls: { value: this.noise ??= swirls(), as: 'block' } } })
    const sum = new Work(gpu, { name: 'light up to a place', code: SUM, onto: { kept: { ...onto }, upto: { ...onto } }, uniforms: { now: { ...some }, was: { ...some }, old: { value: new Vector4() }, fresh: { value: 0.07 } } })
    this.works.set(key, w = { light, sum }); return w
  }
  private empty?: Sheet; private blank() { return this.empty ??= this.p.gpu.pictures.sheet('no light', 1, 1, 'rgba16float', { storage: true, dim: '3d', layers: 1 }) }
  /** Asks for its shaders. */ ready() { if (this.wanted) this.work() }
  private get there() { const { light, sum } = this.work(); return light.ready && sum.ready }
  /** Once per picture: time passes for dust and fog, and views that are no longer drawn give their grids back. */
  drift(dt: number) {
    const w = GLOBALS.gWind.value, now = this.p.gpu.frame; for (const [cam, q] of this.grids) if (now - q.used > 90) { q.dispose(); this.grids.delete(cam) }
    this.flow.x -= (w.x * w.z * 0.11 + 0.006) * dt; this.flow.y += 0.009 * dt; this.flow.z -= (w.y * w.z * 0.11 - 0.005) * dt
  }
  /** Lays the grid before an eye. Says no where there is none: then nothing in the air is lit. */
  lay(E: EyeValues, cam: Camera, w: number, h: number, /** How much of the screen it fills. */ share: number): boolean {
    const { p } = this, at = E.air.value, G = GLOBALS, light = G.gSunColor.value, haze = G.gFog.value; at.w = 0; this.on = false; if (!this.wanted || !E.persp.value || !this.there) return false
    // In space, or in a room with nothing but the even light of a studio, there is nothing to see.
    if (!this.banks.length && !this.murk.x && (haze.x + G.gFogMix.value.z + Math.max(0, p.dust) < 1e-6 || light.x + light.y + light.z <= 0 && !p.lights.n && !p.gpu.common)) return false
    const [cells, layers] = p.quality.air, size = Math.max(0.05, p.size), room = Math.max(4, 4 * Math.round(Math.sqrt(Math.min(cells * share, w * h / 9) * h / w) / 4)), across = Math.max(4, 4 * Math.round(room * w / h / 4)); let q = this.grids.get(cam)
    if (!q || q.w !== across || q.h !== room || q.d !== layers) { q?.dispose(); this.grids.set(cam, q = new Grid(p.gpu, across, room, layers)); E.fresh.value = 1 } q.used = p.gpu.frame
    // It begins where the haze does, and reaches as far as shadows of the sun do; at night as far as lamps are seen.
    const from = Math.max(0, haze.w * 0.9 - 2 * size), sun = E.sunParts.value.y, far = from + (sun > 0 ? Math.min(220, Math.max(30, sun * 1.05)) : 80 * size), first = (2 ** GROWS - 1) / (far - from)
    at.set(from, first, 1 / GROWS, 1); this.on = true; return true
  }
  /** Fills it, and gives back what shaders are to look into. */
  fill(cam: Camera): GPUTextureView {
    const { p } = this, q = this.grids.get(cam)!, { light, sum } = this.work(), E = p.eyes, L = light.uniforms, S = sum.uniforms, P = p.post, groups: [number, number, number] = [q.w / 4, q.h / 4, Math.ceil(q.d / 4)]
    L.dust.value.set(Math.max(0, p.dust), p.dust > 0 ? this.dust : 0); L.wide.value.set(2 / (E.proj.value.elements[5] * q.h), 8 * Math.max(0.05, p.size)); L.power.value.set(this.power.x * P.rays, this.power.y * Math.min(1, P.rays * 2), this.power.z * Math.min(1, P.rays * 2)); L.many.value = this.pick(E.eye.value); L.turn.value = q.turn % 4096; light.onto.now.sheet = q.now; S.now.value = q.now; sum.onto.upto.sheet = q.upto; S.old.value.copy(q.old)
    const rounds = p.anew ? ROUNDS : 1; for (let i = 0; i < rounds; i++) { S.was.value = q.kept[q.turn & 1]; sum.onto.kept.sheet = q.kept[++q.turn & 1]; p.work(light, groups, i); p.work(sum, [Math.ceil(q.w / 8), Math.ceil(q.h / 8)], i) }
    q.old.copy(E.air.value); return q.upto.card.view
  }
  /** Writes down the banks that are nearest to an eye. */
  private pick(eye: Vector3): number {
    const list = this.banks.filter((b) => b.thick > 1e-4), far = (b: Bank) => Math.hypot(Math.max(0, Math.abs(eye.x - b.mid.x) - b.half.x), Math.max(0, Math.abs(eye.y - b.mid.y) - b.half.y), Math.max(0, Math.abs(eye.z - b.mid.z) - b.half.z)); if (list.length > BANKS) { list.sort((a, b) => far(a) - far(b)); list.length = BANKS }
    list.forEach((b, i) => this.bank.set([b.mid.x, b.mid.y, b.mid.z, b.kind, b.half.x, b.half.y, b.half.z, b.high, b.color.r, b.color.g, b.color.b, b.thick, b.flow.x, b.flow.y, b.flow.z, 1 / b.swirl], i * BANK * 4)); return list.length
  }
  /** Frees everything it has on the card; it makes it anew when it is next needed. */
  drop() { for (const q of this.grids.values()) q.dispose(); this.grids.clear() }
  /** @internal the card is another one */ rest() { this.drop(); this.works.clear(); this.empty?.dispose(); this.empty = undefined }
}
