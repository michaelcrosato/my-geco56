// The glow round whatever is bright, and the light meter. The card halves the picture six times and lays the halves over each other again. On WebGPU it works that out in one go, which costs little more than
// the sums themselves; as twelve small pictures most of the time went into opening and closing them. The stand-in on WebGL2 still paints them (passes.ts): both use the sums below.
import { Work } from '../gpu/work'
import { part } from '../gpu/wgsl'
import type { Sheet } from '../gpu/pictures'
import type { Pipeline } from './pipeline'

part('halves', /* wgsl */`
#include maths
fn dab(uv: vec2f, x: f32, y: f32, t: vec2f) -> vec3f { return min(sound(textureSampleLevel(tMap, tMapS, uv + vec2f(x, y) * t, 0)).rgb, vec3f(60)); }
fn calmed(c: vec3f) -> f32 { return 1.0 / (1.0 + max3(c)); }
/// A quarter of the picture's pixels at a place, t: one over its size. The first time only what is brighter than from0 is left, and no single pixel may outshine the rest. Alpha carries the logarithm of the brightness down to the light meter.
fn halved(uv: vec2f, t: vec2f, first: bool, from0: f32) -> vec4f {
  let a = dab(uv, -2, 2, t); let b = dab(uv, 0, 2, t); let c = dab(uv, 2, 2, t); let d = dab(uv, -2, 0, t); let e = dab(uv, 0, 0, t); let f = dab(uv, 2, 0, t); let g1 = dab(uv, -2, -2, t); let h = dab(uv, 0, -2, t); let i = dab(uv, 2, -2, t); let j = dab(uv, -1, 1, t); let l = dab(uv, 1, 1, t); let m1 = dab(uv, -1, -1, t); let n = dab(uv, 1, -1, t); var r: vec3f; var mean: f32;
  if (first) { let q0 = (j + l + m1 + n) * 0.25; let q1 = (a + b + d + e) * 0.25; let q2 = (b + c + e + f) * 0.25; let q3 = (d + e + g1 + h) * 0.25; let q4 = (e + f + h + i) * 0.25; let w = vec4f(calmed(q1), calmed(q2), calmed(q3), calmed(q4)) * 0.125; let w0 = calmed(q0) * 0.5; r = (q0 * w0 + q1 * w.x + q2 * w.y + q3 * w.z + q4 * w.w) / (w0 + dot(w, vec4f(1)));
    let y = lum(q0); mean = log(select(0.0, y, y > 0.0 && y < 1e4) + 0.002); r *= smoothstep(from0 * 0.6, from0 * 1.6, max3(r)) * 0.92 + 0.08; // one pixel that is no number must not spoil the measure
  } else { r = e * 0.125 + (a + c + g1 + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + l + m1 + n) * 0.125; mean = 0.25 * (textureSampleLevel(tMap, tMapS, uv + t, 0).a + textureSampleLevel(tMap, tMapS, uv - t, 0).a + textureSampleLevel(tMap, tMapS, uv + vec2f(t.x, -t.y), 0).a + textureSampleLevel(tMap, tMapS, uv + vec2f(-t.x, t.y), 0).a); }
  return vec4f(max(r, vec3f(0)), mean);
}
`)
part('joins', /* wgsl */`
/// A half with the glow of all smaller ones over it, t: one over the size of the smaller one.
fn joined(uv: vec2f, t: vec2f, share: f32) -> vec4f { var r = vec3f(0); for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { r += textureSampleLevel(tMap, tMapS, uv + vec2f(f32(x), f32(y)) * t, 0).rgb * f32((2 - abs(x)) * (2 - abs(y))) / 16.0; } } return vec4f(textureSampleLevel(tBase, tBaseS, uv, 0).rgb + r * share, 1); }
`)
part('metering', /* wgsl */`
/// How bright the picture is, and its bright parts. It follows as an eye does.
fn metered(speed: f32) -> vec4f {
  var s = 0.0; var w = 0.0; for (var x = 0; x < 5; x++) { for (var y = 0; y < 5; y++) { let q = (vec2f(f32(x), f32(y)) + 0.5) / 5.0; let k = 1.2 - length(q - vec2f(0.5, 0.58)); s += textureSampleLevel(tMap, tMapS, q, 0).a * k; w += k; } } let l = clamp(exp(s / w), 0.004, 20.0);
  var p = 0.0; var v = 0.0; for (var x = 0; x < 9; x++) { for (var y = 0; y < 9; y++) { let q = (vec2f(f32(x), f32(y)) + 0.5) / 9.0; let k = 1.0 - length((q - 0.5) * vec2f(1.3, 1)); let e = min(exp(textureSampleLevel(tMap, tMapS, q, 0).a), 0.8); p += e * e * e * e * k; v += k; } } p = pow(p / v, 0.25);
  let was = max(textureLoad(tPrev, vec2i(0), 0).rg, vec2f(1e-4)); return vec4f(exp(mix(log(was), log(max(vec2f(l, p), vec2f(1e-4))), speed)), 0, 1);
}
`)
const each = (what: string) => /* wgsl */`@compute @workgroup_size(8, 8) fn all(@builtin(global_invocation_id) at: vec3u) { let n = textureDimensions(to); if (any(at.xy >= n)) { return; } let uv = (vec2f(at.xy) + 0.5) / vec2f(n); textureStore(to, at.xy, ${what}); }`
const HALVE = `#include halves\n${each('halved(uv, 1.0 / vec2f(textureDimensions(tMap)), $FIRST, m.from0)')}`, JOIN = `#include joins\n${each('joined(uv, 1.0 / vec2f(textureDimensions(tMap)), 0.85)')}`, METER = '#include metering\n@compute @workgroup_size(1) fn all() { textureStore(to, vec2i(0), metered(m.speed)); }'

export class Glow {
  private works?: { first: Work; more: Work; join: Work; meter: Work }; private on?: GPUDevice
  constructor(readonly p: Pipeline) {}
  /** Its shaders, asked for the first time somebody wants them. */
  private get all() { return this.on === this.p.gpu.device && this.works || this.make() }
  private make() {
    const { gpu } = this.p; this.on = gpu.device; const sheet = gpu.pictures.sheet('nothing yet', 1, 1, 'rgba16float', { storage: true }), pic = () => ({ value: sheet as any }), half = (FIRST: boolean) => new Work(gpu, { name: 'half', code: HALVE, flags: { FIRST: String(FIRST) }, uniforms: { tMap: pic(), from0: { value: 1 } }, onto: { to: { sheet } } })
    return this.works = { first: half(true), more: half(false), join: new Work(gpu, { name: 'glow', code: JOIN, uniforms: { tMap: pic(), tBase: pic() }, onto: { to: { sheet } } }), meter: new Work(gpu, { name: 'light meter', code: METER, uniforms: { tMap: pic(), tPrev: pic(), speed: { value: 1 } }, onto: { to: { sheet } } }) }
  }
  /** Are they translated? Whoever asks has them made. */ get ready() { return Object.values(this.all).every((x) => x.ready) }
  /** halves: the picture half as wide and high, again and again. glows: what comes of each. part: which half the meter looks at. */
  run(scene: Sheet, halves: Sheet[], glows: Sheet[], o: { from0: number; glow: boolean; part: Sheet; was: Sheet; now: Sheet; speed: number }) {
    const { p } = this, { first, more, join, meter } = this.all, go = (x: Work, from: Sheet, to: Sheet) => { x.uniforms.tMap.value = from; x.onto.to.sheet = to; p.work(x, [Math.ceil(to.w / 8), Math.ceil(to.h / 8)]) }, last = halves.length - 1
    first.uniforms.from0.value = o.from0; halves.forEach((h, i) => go(i ? more : first, i ? halves[i - 1] : scene, h)); if (o.glow) for (let i = last - 1; i >= 0; i--) { join.uniforms.tBase.value = halves[i]; go(join, i === last - 1 ? halves[i + 1] : glows[i + 1], glows[i]) }
    meter.uniforms.tPrev.value = o.was; meter.uniforms.speed.value = o.speed; go(meter, o.part, o.now)
  }
}
