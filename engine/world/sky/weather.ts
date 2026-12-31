// Everything that falls, drifts and flashes: rain with splashes, snow, ash, dust, lightning, and the small things that make air feel alive.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, Object3D, OrthographicCamera, Vector3, Vector4 } from 'three'
import type { Fall } from '../../fx/swarm'
import type { Game } from '../../game'
import { clamp, fxRng, Rng } from '../../core/math'
import { GLOBALS, PICTURES } from '../../gpu/globals'
import type { Sheet } from '../../gpu/pictures'
import { Shader } from '../../gpu/shader'
import type { Flags } from '../../gpu/wgsl'
import type { Eye } from '../../render/eyes'
import { effect } from '../../render/passes'
import { face } from '../../render/pipeline'
import { u } from './bake'

export type Mote = 'fireflies' | 'pollen' | 'leaves' | 'petals' | 'embers' | 'dust' | 'snowflakes' | 'spores' | 'ash'
type Kind = Mote | 'rain' | 'snow' | 'splash' | 'sheet' | 'grit'
interface Recipe {
  /** Most at once on 'high'. */ n: number
  /** Metres the crowd fills around the view. */ box: [number, number, number]
  /** Half its size in metres, and the least size in pixels. */ size: number; px: number
  /** Falls (or rises) at this speed, and how much of the wind it takes. */ fall: number; wind: number
  colors: [string, string]
  /** 1 adds light, 0 covers what is behind. */ glow: number
  /** Metres ahead of the camera where the crowd is centred, at most. */ ahead: number
  /** So many on 'high' where the graphics card moves them (fx/swarm.ts): then they land on roofs, cars and shoulders, lie there and whirl up behind whoever comes by. How they do that says AIRS in fx/presets.ts. */ card?: number; /** And as wide as this, for what lies on the ground is seen from afar. */ wide?: number
}
const RECIPES: Record<Kind, Recipe> = {
  rain: { n: 6500, box: [24, 13, 24], size: 0.0035, px: 0.6, fall: -11, wind: 1.6, colors: ['#cfe0f0', '#ffffff'], glow: 0, ahead: 8, card: 12000 },
  splash: { n: 1100, box: [22, 1, 22], size: 0.05, px: 0.5, fall: 0, wind: 0, colors: ['#dfeaf5', '#ffffff'], glow: 0, ahead: 11 },
  snow: { n: 6500, box: [30, 15, 30], size: 0.021, px: 0.95, fall: -1.5, wind: 1.5, colors: ['#ffffff', '#eef4ff'], glow: 0, ahead: 10, card: 15000 },
  snowflakes: { n: 2000, box: [24, 12, 24], size: 0.024, px: 1, fall: -0.8, wind: 0.6, colors: ['#ffffff', '#e6f0ff'], glow: 0, ahead: 9, card: 2400 },
  ash: { n: 2600, box: [26, 13, 26], size: 0.022, px: 0.9, fall: -0.7, wind: 0.9, colors: ['#4a4644', '#8d8682'], glow: 0, ahead: 9 },
  grit: { n: 2600, box: [26, 11, 26], size: 0.009, px: 0.6, fall: -0.4, wind: 3.4, colors: ['#f0c890', '#c89a62'], glow: 0, ahead: 9 },
  sheet: { n: 34, box: [90, 14, 90], size: 9, px: 0, fall: 0, wind: 3.2, colors: ['#ffffff', '#ffffff'], glow: 0, ahead: 20 },
  dust: { n: 1500, box: [15, 8, 15], size: 0.0085, px: 0.75, fall: 0.03, wind: 0.12, colors: ['#ffe9c4', '#ffffff'], glow: 1, ahead: 6 },
  pollen: { n: 1100, box: [20, 9, 20], size: 0.021, px: 1, fall: 0.06, wind: 0.35, colors: ['#fff3c0', '#ffffff'], glow: 1, ahead: 8 },
  fireflies: { n: 420, box: [30, 4.5, 30], size: 0.13, px: 3, fall: 0, wind: 0, colors: ['#d8ff6a', '#ffe27a'], glow: 1, ahead: 11 },
  spores: { n: 800, box: [24, 10, 24], size: 0.06, px: 2, fall: 0.14, wind: 0.15, colors: ['#6affd8', '#8fb0ff'], glow: 1, ahead: 9 },
  embers: { n: 620, box: [24, 11, 24], size: 0.018, px: 1.1, fall: 1.1, wind: 0.8, colors: ['#ff5a14', '#ffc04a'], glow: 1, ahead: 9 },
  leaves: { n: 420, box: [28, 12, 28], size: 0.1, px: 0, fall: -0.9, wind: 1, colors: ['#c4552a', '#e6a93a'], glow: 0, ahead: 10, card: 4200, wide: 40 },
  petals: { n: 900, box: [24, 11, 24], size: 0.05, px: 0, fall: -0.6, wind: 0.9, colors: ['#ffb7d2', '#fff0f5'], glow: 0, ahead: 9, card: 2600 },
}
/** What comes out of the clouds is also there high above the woods; leaves, petals and pollen are not. */ const HIGH = new Set<Kind>(['rain', 'splash', 'snow', 'snowflakes', 'ash', 'sheet'])
/** uLook: size, least pixels, ahead, metres per pixel at 1 m. */
const SWARM = /* wgsl */`#include air, behind, open, maths
struct In { position: vec3f, seed: vec4f }
struct Vary { q: vec2f, color: vec4f, far: f32, s: vec2f }
fn tumble(a: vec3f) -> mat3x3f { let s = sin(a); let c = cos(a); return mat3x3f(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y); }
@vertex fn corner(in: In) -> Vary {
  let seed = in.seed; let position = in.position; var v: Vary; v.q = position.xy; v.s = seed.xy; var mid = g.eye + g.look * m.uLook.z; let t = g.time; let vary = 0.75 + 0.5 * seed.w;
#if LOW
  mid.y = min(mid.y, g.eye.y) - m.uBox.y * 0.12;
#endif
  let f = fract(seed.xyz + (m.uMove * vary - mid) / m.uBox); var p = mid + m.uBox * (f - 0.5); let edge = abs(f - 0.5) * 2.0;
  var a = (1.0 - smoothstep(0.8, 1.0, max(edge.x, edge.z))) * (1.0 - smoothstep(0.85, 1.0, edge.y)) * step(fract(seed.w * 7.31), m.uAmount);
#if SPLASH
  // each lives a moment on whatever is highest under it, then moves on
  let life = t * (2.4 + seed.w) + seed.x * 17.0; let k = fract(life); let at = mid.xz + m.uBox.xz * (fract(seed.xy * 1.7 + fract(floor(life) * vec2f(0.7548, 0.5698)) - mid.xz / m.uBox.xz) - 0.5);
  p = vec3f(at.x, g.roofBox.w + roofAt(at).b, at.y); a *= (1.0 - k) * step(0.5, roofRim(at)); v.s = vec2f(k, seed.y);
#else
  if (openAt(p) < 0.5) { a = 0.0; }
#endif
#if FLOAT
  p += vec3f(sin(t * (0.5 + seed.x) + seed.y * 40.0), 0.6 * sin(t * (0.7 + seed.y * 0.6) + seed.z * 50.0), cos(t * (0.45 + seed.z) + seed.x * 60.0)) * $FLOAT;
#endif
  let to = p - g.eye; let dist = max(length(to), 0.01); let w = max(m.uLook.x * (0.6 + 0.8 * seed.w), dist * m.uLook.w * m.uLook.y); a *= min(1.0, pow(m.uLook.x / w, 1.4) + $SEEN);
  let day = textureSampleLevel(airMap, soft, vec2f(0.5), 0).rgb * 0.5 + airColor(to / dist) * 0.5; let sun = g.sunColor * 0.318; var col = mix(m.uA, m.uB, fract(seed.x * 13.7));
  let right = g.toWorld[0].xyz; let up = g.toWorld[1].xyz; var q: vec3f;
#if STREAK
  let along = normalize(m.uVel * vec3f(vary, 1, vary)); let side = normalize(cross(along, to)); let len = max(w, length(m.uVel) * $STREAK * (0.6 + 0.8 * seed.w)); q = p + side * position.x * w + along * position.y * len;
#if ROUND
  a *= mix(1.0, sqrt(w / len), $LIT * 0.85 * smoothstep(9.0, 2.0, dist)); // close by, speed spreads a flake out and makes it fainter
#endif
#elif SPIN
  let R = tumble(vec3f(t * (0.8 + 1.7 * seed.x) + seed.y * 6.3, t * (0.5 + seed.z) + seed.x * 6.3, t * (1.1 + seed.y) + seed.w * 6.3)); q = p + R * vec3f(position.xy * w * vec2f(0.62, 1), 0.12 * w * position.y * position.y);
  col *= day * 1.1 + sun * (0.25 + 0.75 * abs(dot(R[2], g.sunDir)));
#elif SPLASH
  q = p + right * position.x * w * (0.5 + 1.3 * k) + vec3f(0, 1, 0) * (position.y + 0.8) * w * 0.9;
#else
  q = p + (right * position.x + up * position.y) * w;
#endif
  let air = airAt(p, g.eye);
  //!tint
#if STREAK
  a *= smoothstep(0.7, 2.4, dist);
#else
  a *= smoothstep(0.25, 0.9, dist);
#endif
  v.color = vec4f(mix(col, air.rgb, $LIT * air.a), a * (1.0 - (1.0 - $LIT * 0.5) * air.a)); let e = g.view * vec4f(q, 1); v.far = -e.z; v.clip = select(g.proj * e, vec4f(2, 2, 2, 1), a < 0.004); return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); var a: f32;
#if SHEET
  let z = behindDepth(screenUv(v.clip)); let n = textureSampleLevel(cloudMap, softAll, v.q * 0.23 + v.s * 5.0 + vec2f(g.time * 0.006, 0), 0).gb; a = smoothstep(1.0, 0.15, r) * smoothstep(0.25, 0.75, n.x * 0.75 + n.y * 0.25) * clamp((z - v.far) * 0.22, 0.0, 1.0) * smoothstep(2.0, 9.0, v.far);
#elif SPLASH
  let k = v.s.x; let up = 2.6 * k * (1.2 - k); let q = vec2f(v.q.x, v.q.y + 0.8); let ring = abs(length(q * vec2f(1, 3)) - (0.25 + 0.6 * k)); let crown = abs(abs(q.x) - (0.12 + 0.35 * k) * (0.6 + 0.5 * q.y));
  a = smoothstep(0.14, 0.0, ring) * 0.55 + smoothstep(0.1, 0.0, crown) * smoothstep(up, up * 0.3, q.y) * smoothstep(0.0, 0.1, q.y) + smoothstep(0.09, 0.0, length(q - vec2f((v.s.y - 0.5) * 0.5, up * 1.25)));
#elif STREAK && !ROUND
  a = (1.0 - v.q.x * v.q.x) * smoothstep(1.0, 0.4, abs(v.q.y));
#elif LEAF
  let q = v.q; let w = 0.62 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (1.0 - 0.28 * q.y); a = smoothstep(w, w - 0.12, abs(q.x)) * (1.0 - 0.3 * smoothstep(0.07, 0.0, abs(q.x))); if (a < 0.3) { discard; }
#elif PETAL
  let q = v.q; let w = 0.85 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.65 + 0.35 * q.y); a = smoothstep(w, w - 0.1, abs(q.x)) * smoothstep(0.72, 0.8, 1.0 - max(0.0, q.y - 0.7) * (1.0 - smoothstep(0.0, 0.25, abs(q.x)))); if (a < 0.3) { discard; }
#elif GLOW
  a = smoothstep(1.0, 0.0, r); a = a * a * a * 0.3 + smoothstep(0.24, 0.08, r);
#else
  a = smoothstep(1.0, 0.25, r);
#endif
  return vec4f(v.color.rgb, clamp(a, 0.0, 1.0) * v.color.a);
}`
const TINTS: Record<Kind, string> = {
  rain: 'col *= day * 2.1 + sun * 0.12; a *= 0.62;', splash: 'col *= day * 1.4 + sun * 0.15; a *= 0.7;',
  snow: 'col *= day * 1.5 + sun * 0.5;', snowflakes: 'col *= day * 1.5 + sun * 0.5;', grit: 'col *= day * 1.2 + sun * 0.3; a *= 0.75;', ash: 'col *= day * 1.3 + sun * 0.4; if (seed.x > 0.965) { col = vec3f(5, 1.3, 0.25) * (0.6 + 0.4 * sin(t * 9.0 + seed.y * 90.0)); }',
  sheet: 'col = hazeAt(p, g.eye).rgb * (1.0 + 0.16 * seed.y); a *= 0.42;',
  dust: 'let ph = pow(max(dot(to / dist, g.sunDir), 0.0), 5.0); col *= sun * (0.10 + 1.5 * ph) + day * 0.12; a *= 0.75 + 0.25 * sin(t * 1.3 + seed.x * 70.0);',
  pollen: 'let ph = pow(max(dot(to / dist, g.sunDir), 0.0), 3.0); col *= sun * (0.3 + 1.2 * ph) + day * 0.35;',
  fireflies: 'a *= smoothstep(0.1, 0.9, sin(t * (0.8 + 1.3 * seed.w) + seed.x * 90.0)); col *= 2.6;', spores: 'col *= 1.1 * (0.65 + 0.35 * sin(t * 1.7 + seed.x * 80.0));',
  embers: 'col *= 5.5 * (0.55 + 0.45 * sin(t * (5.0 + 7.0 * seed.w) + seed.x * 80.0));', leaves: '', petals: '',
}
const FLAGS: Record<Kind, Flags> = {
  rain: { STREAK: '0.042', SEEN: '0.22' }, splash: { SPLASH: 1, SEEN: '0.2' }, snow: { FLOAT: '0.22', STREAK: '0.012', ROUND: 1, SEEN: '0.35' }, snowflakes: { FLOAT: '0.35', SEEN: '0.35' }, ash: { FLOAT: '0.3', SEEN: '0.3' }, grit: { FLOAT: '0.3', STREAK: '0.016', ROUND: 1, SEEN: '0.3' }, sheet: { SHEET: 1, SEEN: '1.0', LOW: 1 },
  dust: { FLOAT: '0.35', SEEN: '0.25' }, pollen: { FLOAT: '0.6', SEEN: '0.3' }, fireflies: { FLOAT: '1.3', SEEN: '1.0', GLOW: 1, LOW: 1 }, spores: { FLOAT: '0.7', SEEN: '0.6', GLOW: 1 }, embers: { FLOAT: '0.4', SEEN: '0.6', STREAK: '0.012', ROUND: 1 }, leaves: { FLOAT: '0.7', SPIN: 1, SEEN: '1.0', LEAF: 1 }, petals: { FLOAT: '0.6', SPIN: 1, SEEN: '1.0', PETAL: 1 },
}

let crowd: { corners: BufferAttribute; index: BufferAttribute; seeds: InstancedBufferAttribute } | undefined
/** One kind of small thing filling the air around every camera. */
class Swarm {
  private mesh?: Mesh<InstancedBufferGeometry, Shader>; private fall?: Fall; private tint: Color | null = null; private move = new Vector3(); amount = 0; /** Where a mote's amount is heading. */ want = -1; readonly r: Recipe
  constructor(readonly g: Game, readonly kind: Kind, private readonly share: number) { this.r = RECIPES[kind] }
  /** Does the card do it by itself? */ get carded() { return !!this.fall }
  private make() {
    const { g, kind, share, r } = this
    if (!crowd) { const r = new Rng('swarm'), s = new Float32Array(6500 * 4); for (let i = 0; i < s.length; i++) s[i] = r.next(); crowd = { corners: new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3), index: new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), seeds: new InstancedBufferAttribute(s, 4) } }
    const geo = new InstancedBufferGeometry(); geo.setAttribute('position', crowd.corners); geo.setIndex(crowd.index); geo.setAttribute('seed', crowd.seeds); geo.instanceCount = Math.ceil(r.n * share)
    const m = new Shader({ name: kind, code: SWARM.replace('//!tint', TINTS[kind]), flags: { LIT: r.glow ? '0.0' : '1.0', ...FLAGS[kind] }, transparent: true, depthWrite: false, blending: r.glow ? AdditiveBlending : NormalBlending, side: 2,
      uniforms: { uBox: u(new Vector3(...r.box)), uMove: u(this.move), uVel: u(new Vector3()), uA: u(new Color(r.colors[0])), uB: u(new Color(r.colors[1])), uLook: u(new Vector4(r.size, r.px, r.ahead, 0.001)), uAmount: u(0) } })
    const mesh = this.mesh = new Mesh(geo, m); mesh.frustumCulled = false; mesh.name = kind; mesh.renderOrder = kind === 'sheet' ? 40 : 50; mesh.userData.noCollide = true; g.render.pipeline.late.add(mesh); this.paint(); return mesh
  }
  color(c: Color | null) { if (this.tint?.getHex() !== c?.getHex()) this.dry(); this.tint = c; this.paint() }
  private paint() { const c = this.tint, x = this.mesh?.material.uniforms; if (!x) return; if (c) { x.uA.value.copy(c); x.uB.value.copy(c).lerp(new Color(1, 1, 1), 0.35) } else { x.uA.value.set(this.r.colors[0]); x.uB.value.set(this.r.colors[1]) } }
  frame(dt: number, wind: Vector3, pull = 1) {
    const { own } = this.g.render.eyes, cam = own[0].three; let focus = 0; for (const e of own) focus = Math.max(focus, e.rig!.focus); if (this.want >= 0) this.amount += clamp(this.want - this.amount, -dt * 0.4, dt * 0.4); const up = this.g.render.loft - 1 /* metres over a large land, in some way */, much = this.amount * (HIGH.has(this.kind) ? 1 : clamp(1 - up * 1.2)), on = much > 0.002
    // For an eye that looks down on somebody from afar it falls round him; not for one that looks out over kilometres, or a box of leaves would hang in the sky.
    const far = focus > 18 && up < 0.5 && cam.matrixWorld.elements[9] > 0.3; if (!on && !this.mesh && !this.fall) return
    if (this.r.card) { // near the eye the card moves them, as soon as it can
      const fx = this.g.fx?.system, ready = on && !!fx?.swarm.ready; if (!ready && on || !on && up > 1.5 /* nobody falls behind a plane so slowly */) this.dry(); if (ready) this.fall ??= fx.fall(`_${this.kind}`, { n: this.r.card, box: new Vector3(), ahead: 0, amount: 0 }, this.tint)
      const f = this.fall; if (f) { const k = far ? focus / 14 : 1; f.amount = on ? much : 0; const { box, wide = box[0], ahead } = this.r; f.box.set(wide, box[1], wide).multiplyScalar(k); f.grow = k; f.ahead = far ? focus * 0.8 : Math.min(ahead + (wide - box[0]) / 3, Math.max(1, focus * 1.4)); if (this.mesh) this.mesh.visible = false; return }
    }
    const mesh = this.mesh ?? this.make(), x = mesh.material.uniforms, v = x.uVel.value as Vector3; mesh.visible = on; if (!on) return
    v.copy(wind).multiplyScalar(this.r.wind); v.y = this.r.fall * pull; this.move.addScaledVector(v, dt); x.uAmount.value = much
    x.uLook.value.z = Math.min(this.r.ahead, Math.max(1, focus)); if (far) { const k = focus / 14; x.uBox.value.set(this.r.box[0] * k, this.r.box[1] * k, this.r.box[2] * k); x.uLook.value.z = focus * 0.8 } else x.uBox.value.set(...this.r.box)
    x.uLook.value.w = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(300, this.g.render.height * this.g.render.density)
  }
  /** Lets the card go on with other things. */ private dry() { if (this.fall) this.g.fx.system.dry(this.fall); this.fall = undefined }
  dispose() { this.dry(); const { mesh } = this; if (!mesh) return; mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); this.mesh = undefined }
}

const REACH = 96, tents = new WeakMap<Game, Set<Object3D>>()
/** @internal Things that nobody sees and that keep snow and puddles off what lies below, but no light: warm earth. */
export const tentsOf = (g: Game): Set<Object3D> => { let s = tents.get(g); if (!s) tents.set(g, s = new Set()); return s }
/** Looks straight down on the land around an eye and remembers how high everything reaches: roofs keep things dry, and trees and walls keep out light from the sky. In split screen everybody has their own. */
export class Roof {
  private top: Sheet; private hard: Sheet; private soft: Sheet[]; private cam = new OrthographicCamera(-REACH / 2, REACH / 2, REACH / 2, -REACH / 2, 0, 200); private at = new Vector3(1e9, 0, 0); private age = 9; private runs = 0; private blur: Shader[]
  /** The square it shows: middle x and z, one over its width, height of its zero. */ private box = new Vector4()
  /** When its eye has looked last. */ seen = 0
  constructor(readonly g: Game, readonly eye: Eye, private readonly turn = 0, size = 256) {
    const P = g.render.gpu.pictures; this.top = P.sheet('heights', size, size, 'depth16unorm'); this.hard = P.sheet('heights without leaves', size, size, 'depth16unorm') /* steps of three millimetres, and the shaders are those of the sun's shadows */; this.cam.up.set(0, 0, -1); this.soft = [0, 1].map(() => P.sheet('roof', size, size, 'rgba16float')); this.top.again = () => { this.age = 9; this.runs = 0 }
    const tail = 'fn paint(uv: vec2f, px: vec2f) -> vec4f { var s = at(px, 0); var w = 1.0; for (var i = 1; i < 8; i++) { let k = exp(-f32(i * i) / 26.0); s += (at(px, i) + at(px, -i)) * k; w += 2.0 * k; } return vec4f(s / w, roof(px), 1); }'
    this.blur = [effect('roof', /* wgsl */`
#if GL
fn height(t: texture_2d<f32>, p: vec2f) -> f32 { let d = textureLoad(t, clamp(vec2i(p), vec2i(0), vec2i(textureDimensions(t)) - 1), 0).r;
#else
fn height(t: texture_depth_2d, p: vec2f) -> f32 { let d = textureLoad(t, clamp(vec2i(p), vec2i(0), vec2i(textureDimensions(t)) - 1), 0);
#endif
  return select(90.0 - d * 200.0, -110.0, d > 0.999); }
fn roof(p: vec2f) -> f32 { var h = 1e3; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { h = min(h, height(tHard, p + vec2f(f32(x), f32(y)))); } } return h; } // thin things are no roof
fn at(p: vec2f, i: i32) -> vec2f { let h = height(tMap, p + vec2f(f32(i), 0)); return vec2f(h, h * h); }
${tail}`, { tMap: u<any>(this.top), tHard: u<any>(this.hard) }), effect('roof, the other way', /* wgsl */`
fn read(p: vec2f) -> vec4f { return textureLoad(tMap, clamp(vec2i(p), vec2i(0), vec2i(textureDimensions(tMap)) - 1), 0); }
fn roof(p: vec2f) -> f32 { return read(p).b; }
fn at(p: vec2f, i: i32) -> vec2f { return read(p + vec2f(0, f32(i))).rg; }
${tail}`, { tMap: u<any>(this.soft[0]) })]
    const { pipeline } = g.render, ahead = () => pipeline.ahead(this.blur, face(this.soft[0])).then(() => { this.ready = true }); if (g.tool.hold) { void ahead(); this.ready = true } else pipeline.later(() => void ahead())
  }
  /** Can it be painted yet? Nobody misses it in the first picture. */ private ready = false
  /** Metres from the middle of what it shows to a place. */ off(p: Vector3) { return Math.hypot(this.at.x - p.x, this.at.z - p.z) }
  frame(dt: number) {
    if (!this.ready) return; this.age += dt; const { three, from, rig } = this.eye, down = Math.max(0, -three.getWorldDirection(_b).y - 0.3), p = _a.copy(from).addScaledVector(_b, Math.min(24 + 100 * down /* from high above the land below counts, not the air before the eye */, rig?.focus ?? 24)); p.x = Math.round(p.x / 6) * 6; p.z = Math.round(p.z / 6) * 6
    if (this.age < 0.35 || (this.age < 3 && this.runs > 3 && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 11 && Math.abs(p.y - this.at.y) < 25)) return
    this.age = this.turn * 0.1 /* not all in one picture */; this.runs++; this.at.copy(p); const { pipeline } = this.g.render, scene = this.g.scene, cam = this.cam; cam.position.set(p.x, p.y + 90, p.z); cam.lookAt(p.x, p.y, p.z); cam.updateMatrixWorld()
    // Only what stands still: things that move would leave a dark patch behind. Leaves darken the ground below them but let rain and snow through.
    const hidden: Object3D[] = [], leaves: Object3D[] = [], hide = (o: Object3D) => { if (o.visible) { o.visible = false; hidden.push(o) } }
    for (const e of this.g.entities) if ((e.body && e.body.kind !== 'static') || e.vel.lengthSq() > 0) hide(e._ob)
    scene.traverseVisible((o: any) => {
      if (!o.isMesh) { if (o.isPoints || o.isLine || o.isSprite) hidden.push(o); return }
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (o.userData.noRoof || o.isSkinnedMesh || m?.transparent || m?.isShader || (o.isInstancedMesh || o.isThrong) && !o.castShadow) hidden.push(o); else if (m?.alphaTest > 0 || m?.alphaToCoverage) leaves.push(o)
    }); for (const o of hidden) o.visible = false
    const warm = [...tentsOf(this.g)], two = leaves.length + warm.length > 0; for (const o of warm) o.visible = true; for (const o of leaves) o.visible = false; let there = pipeline.heights(scene, cam, this.hard); for (const o of warm) o.visible = false; for (const o of leaves) o.visible = true; if (two) there = pipeline.heights(scene, cam, this.top) && there; for (const o of hidden) o.visible = true
    if (!there) { this.age = 0.3; this.runs--; return } // some of it has no shader yet
    this.blur[0].uniforms.tMap.value = two ? this.top : this.hard; pipeline.paint(this.blur[0], this.soft[0]); pipeline.paint(this.blur[1], this.soft[1])
    this.box.set(p.x, p.z, 1 / REACH, p.y)
  }
  /** From now on shaders look into this one. */
  show() { const { box } = this; GLOBALS.gShade.value.x = box.z ? 1 : 0; if (box.z) { PICTURES.roofMap.value = this.soft[1]; GLOBALS.gRoofBox.value.copy(box) } }
  dispose() { for (const t of [this.top, this.hard, ...this.soft]) t.dispose(); for (const b of this.blur) b.dispose(); GLOBALS.gShade.value.x = 0; if (PICTURES.roofMap.value === this.soft[1]) PICTURES.roofMap.value = null as any }
}

/** A branching stroke of lightning: ribbons that bend with the stroke, a white core in a wide glow. */
class Bolt {
  readonly mesh: Mesh<BufferGeometry, Shader>; private life = 0; private points: number[][] = []
  constructor(readonly g: Game) {
    const geo = new BufferGeometry(), n = 600; for (const k of ['position', 'before', 'after', 'look']) geo.setAttribute(k, new Float32BufferAttribute(new Float32Array(n * 2 * 3), 3)); geo.setIndex(new BufferAttribute(new Uint16Array(n * 6), 1))
    this.mesh = new Mesh(geo, new Shader({ name: 'lightning', transparent: true, depthWrite: false, side: 2, blending: AdditiveBlending, uniforms: { uOn: u(0) }, code: /* wgsl */`#include globals
struct In { position: vec3f, before: vec3f, after: vec3f, look: vec3f }
struct Vary { k: vec2f }
@vertex fn corner(in: In) -> Vary {
  let a = g.view * vec4f(in.before, 1); let b = g.view * vec4f(in.after, 1); var c = g.view * vec4f(in.position, 1); let d = normalize(b.xy / max(-b.z, 0.1) - a.xy / max(-a.z, 0.1) + 1e-6); let wide = max(1.4 * in.look.y, -c.z * 0.012 * (0.35 + 0.65 * in.look.y));
  c += vec4f(vec2f(-d.y, d.x) * in.look.x * wide, 0, 0); var v: Vary; v.k = in.look.xy; v.clip = g.proj * c; return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { let x = abs(v.k.x); let c = smoothstep(0.16, 0.05, x) * 22.0 * (0.3 + 0.7 * v.k.y) + pow(1.0 - x, 3.0) * 0.9 * v.k.y; return vec4f(vec3f(0.72, 0.8, 1) * c * m.uOn, 1); }` }))
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 30; g.render.pipeline.late.add(this.mesh)
  }
  strike(at: Vector3, high: number) {
    const A = this.mesh.geometry.attributes, get = (k: string) => A[k].array as Float32Array, pos = get('position'), pre = get('before'), post = get('after'), look = get('look'), index = this.mesh.geometry.index!.array as Uint16Array, r = fxRng; let n = 0, m = 0
    const line = (a: Vector3, b: Vector3, width: number, depth: number) => {
      const pts = [a.clone(), b.clone()]; for (let l = 0, amp = a.distanceTo(b) * 0.15; l < (depth ? 4 : 6); l++, amp *= 0.5) for (let i = pts.length - 1; i > 0; i--) pts.splice(i, 0, pts[i].clone().add(pts[i - 1]).multiplyScalar(0.5).add(new Vector3(r.range(-amp, amp), r.range(-amp, amp) * 0.35, r.range(-amp, amp))))
      if (n + pts.length > 600) return
      pts.forEach((p, i) => { for (const s of [-1, 1]) { const j = (n * 2 + (s > 0 ? 1 : 0)) * 3; p.toArray(pos, j); pts[Math.max(0, i - 1)].toArray(pre, j); pts[Math.min(pts.length - 1, i + 1)].toArray(post, j); look[j] = s; look[j + 1] = width * (1 - (depth ? 0.8 : 0.35) * i / pts.length) } if (i) { const q = n * 2; index.set([q - 2, q - 1, q, q, q - 1, q + 1], m); m += 6 } n++ })
      if (depth < 2) for (let i = 3; i < pts.length - 4; i++) if (r.chance(depth ? 0.08 : 0.13)) { const d = pts[i].clone().sub(a).normalize(), len = a.distanceTo(b) * r.range(0.15, 0.42) * (1 - i / pts.length * 0.5); line(pts[i], pts[i].clone().addScaledVector(d, len * 0.6).add(new Vector3(r.range(-len, len) * 0.7, -len * 0.35, r.range(-len, len) * 0.7)), width * 0.42, depth + 1) }
    }
    line(new Vector3(at.x + r.range(-0.35, 0.35) * high, at.y + high, at.z + r.range(-0.35, 0.35) * high), at, 1, 0); this.mesh.geometry.setDrawRange(0, m); for (const k of Object.keys(A)) A[k].needsUpdate = true; this.mesh.geometry.index!.needsUpdate = true
    this.life = 0.36; this.mesh.visible = true
  }
  frame(dt: number) { if (!this.mesh.visible) return; this.life -= dt; this.mesh.material.uniforms.uOn.value = this.life > 0.24 ? 1 : Math.max(0, this.life / 0.24) * (0.55 + 0.45 * Math.sin(this.life * 95)); if (this.life <= 0) this.mesh.visible = false }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

const _a = new Vector3(), _b = new Vector3(), /** So many such pictures at most. */ MOST = 6
/** One that shows the roofs round a place, if there is one. */
const near = (R: Roof[], p: Vector3): Roof | undefined => { let best: Roof | undefined, d = REACH * 0.3; for (const r of R) { const x = r.off(p); if (x < d) { d = x; best = r } } return best }
/** What is in the air now, 0..1 each. */
export interface Falling { rain: number; snow: number; ash: number; dust: number; mist: number }
export class WeatherView {
  private swarms = new Map<Kind, Swarm>(); private roofs: Roof[] = []; private bolt?: Bolt; private wind = new Vector3(); /** Brightness of a flash right now. */ flash = 0; private flicker = 0
  constructor(readonly g: Game) {}
  private swarm(k: Kind) { let s = this.swarms.get(k); if (!s) this.swarms.set(k, s = new Swarm(this.g, k, clamp(0.35 + 0.65 * this.g.render.quality.grass, 0.3, 1.3) * (this.g.render.quality.name === 'low' ? 0.6 : 1))); return s }
  /** Small drifting things. They appear at once in a new scene and slowly later on. */
  motes(list: { kind: Mote; amount: number; color: Color | null }[], now: boolean) {
    for (const s of this.swarms.values()) if (s.want >= 0) s.want = 0
    for (const m of list) { const s = this.swarm(m.kind); s.want = Math.min(1, m.amount); if (now) s.amount = s.want; s.color(m.color) }
  }
  strike(at: Vector3, high: number) { (this.bolt ??= new Bolt(this.g)).strike(at, high); this.flash = 1; this.flicker = 0 }
  /** Before the picture of an eye: the roofs around that one, or those that somebody near it has. */
  look(eye?: Eye) { const R = this.roofs; if (!R.length) return; const own = R.find((r) => r.eye === eye) ?? (eye ? near(R, eye.from) : R[0]); if (own) own.show(); else GLOBALS.gShade.value.x = 0 }
  /** Everybody who plays has roofs of their own. Whoever looks at a place far from all of them, as through a portal, gets some as well, and gives them back when nobody has looked there for a while. */
  private cover(dt: number) {
    const R = this.roofs, { eyes, warming } = this.g.render, add = (e: Eye) => { const r = new Roof(this.g, e, R.length); R.push(r); return r }
    for (const e of eyes.own) if (!R.some((r) => r.eye === e)) add(e)
    if (!warming) for (const e of eyes.list) if (!e.rig) { const r = R.find((x) => x.eye === e) ?? (near(R, e.from) || R.length >= MOST ? undefined : add(e)); if (r) r.seen = 0 }
    for (const r of [...R]) { if (eyes.own.includes(r.eye)) r.seen = 0; else if ((r.seen += dt) > 4) { R.splice(R.indexOf(r), 1); r.dispose(); continue } r.frame(dt) }
  }
  frame(dt: number, f: Falling, roofs: boolean) {
    const w = GLOBALS.gWind.value; this.wind.set(w.x * w.z * 2.2, 0, w.y * w.z * 2.2)
    if (roofs) { this.cover(dt); this.look(this.g.render.eyes.own[0]) } else for (const r of this.roofs.splice(0)) r.dispose()
    const set = (k: Kind, a: number) => { if (a > 0.002 || this.swarms.has(k)) this.swarm(k).amount = a }
    set('rain', f.rain); set('splash', this.swarms.get('rain')?.carded ? 0 : f.rain) /* else every drop makes its own */; set('snow', f.snow); if (f.ash > 0.002 && !(this.swarms.get('ash')?.want! >= 0)) set('ash', f.ash); set('sheet', Math.max(f.dust, f.mist)); set('grit', f.dust); GLOBALS.gRain.value = clamp(f.rain * 1.5)
    for (const s of this.swarms.values()) s.frame(dt, this.wind, s.kind === 'rain' ? 0.8 + 0.4 * f.rain : 1)
    this.bolt?.frame(dt); this.flicker += dt; if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.6) * (Math.sin(this.flicker * 70) > -0.4 ? 1 : 0.86)
  }
  dispose() { for (const s of this.swarms.values()) s.dispose(); for (const r of this.roofs) r.dispose(); this.bolt?.dispose(); GLOBALS.gRain.value = 0 }
}
