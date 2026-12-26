// Marks on the ground and on walls: each is a box that paints whatever solid surface lies inside it, so it follows slopes and steps and never flickers.
// Paint (scorch, blood, prints) colours what is there and keeps its light and shadow; glow (rings, magic circles, warnings) shines on top. One draw call each.
import { BackSide, BoxGeometry, Color, CustomBlending, DstColorFactor, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, MaxEquation, Mesh, OneFactor, OneMinusSrcAlphaFactor, Quaternion, Texture, Vector3, type Camera } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { check, fail, suggest } from '../core/errors'
import { clamp, damp, fxRng, toColor, toVec, yawOf, type Place, type Tint } from '../core/math'
import { Shader, type ShaderOptions } from '../gpu/shader'
import type { Uniforms } from '../gpu/wgsl'
import { LAYER, SPRITES, type SpriteName } from './atlas'

/** Shapes the shader draws itself, sharp at any size. */
const SHAPES = { warn_circle: 1, warn_ring: 2, warn_cone: 3, warn_line: 4, circle: 5, target: 6, halo: 7, drop: 8, aim_circle: 9, aim_cone: 10, aim_line: 11, aim_reach: 12 } as const
/** What still glows in fresh soot: laid over it by itself. */
const HOT = 13
/** Marks by name: which picture, and whether it paints or glows. */
const MARKS = { scorch: 0, crack: 0, splat: 0, pool: 0, foot: 0, paw: 0, claw: 0, hole: 0, blob: 0, ring: 1, wave: 1, burst: 1, rays: 1, swirl: 1, rune: 1, star: 1, heart: 1, plus: 1, arrow: 1, skull: 1, flake: 1, hex: 1, square: 0, glow: 1, circle: 1, target: 1, halo: 1 }
export type DecalName = keyof typeof MARKS
/** Paint is multiplied with what it lies on. */
const COLORS: Partial<Record<string, string>> = { scorch: '#4d4842', crack: '#0a0806', splat: '#8a0f0f', pool: '#2c0406', foot: '#3b2f22', paw: '#3b2f22', claw: '#120c08', hole: '#0c0a09', blob: '#000000' }

export interface DecalOptions {
  /** Metres across, or [width, length]. Default 1.5. */
  size?: number | [number, number]
  /** The way the surface faces, for walls. Default: the ground's own. */
  normal?: Place
  /** Seconds until it has faded away. Default 15. 0 keeps it for the whole scene. */
  seconds?: number
  color?: Tint
  /** Turned by this angle in radians: 0 points along +Z. Default any. */
  rot?: number
  /** Shines with this strength instead of being painted on. */
  glow?: number
  /** Stays with this entity, like a ring under a chosen soldier. */
  on?: Entity
  /** 0..1. Default 1. */
  opacity?: number
  /** Radians per second. */
  spin?: number
}
export interface TelegraphOptions {
  /** Default 'circle'. */
  shape?: 'circle' | 'ring' | 'cone' | 'line'
  /** The middle of a circle or ring, the tip of a cone, the start of a line. */
  at?: Place
  /** Where a cone or line points: a direction, or an entity to aim at. */
  dir?: Place | Entity
  /** Metres: radius of a circle or ring, length of a cone, or [width, length] of a line. Default 3. */
  size?: number | [number, number]
  /** Width of a cone in radians. Default 1.2. */
  angle?: number
  /** Radius of the safe hole in a ring. Default half of size. */
  hole?: number
  /** Seconds until it is full, which is when to strike. Default 1. */
  seconds?: number
  /** Default by damage: amber for a scratch, red, crimson for the worst. */
  color?: Tint
  /** Health it is going to take. The mark shows how much that is: what takes more has a wider rim with teeth, what would kill the hero a skull. */
  damage?: number
  /** Stays with this entity. */
  on?: Entity
  /** Whose attack it is: computer players of other teams step out of it, its own do not mind. */
  from?: Entity
}

/** Where somebody is in the world: of one who is carried, pos is only a place on board. */
const standing = (e: Entity) => e.parent ? e.place : e.pos
/** A mark you can move, change or take away. */
export class Decal {
  readonly pos = new Vector3(); readonly normal = new Vector3(0, 1, 0); readonly color = new Color()
  /** Half its width and length, in metres. */ w = 0.75; l = 0.75
  rot = 0; opacity = 1; alive = true
  /** @internal */ _kind = 0; _layer = 0; _glow = 0; _age = 0; _life = 15; _on?: Entity; _off = new Vector3(); _ready = false; _own = false; _spin = 0; _a = 0; _b = 0; _fill = 0; _tex?: Texture; _deep = 0; /** Seconds that its rim glows, and in which colour. */ _hot = 0; _ember?: Color; /** What a warning says: how far it reaches, the health it takes, whether its colour goes by that, and how thick its coat is among all those it lies on. */ _warns?: { r: number; damage?: number; hue: boolean; coat: number }; _curve?: { sizes: Float32Array; alphas: Float32Array; powers: Float32Array; w: number; l: number }
  /** Takes it away, fading over some seconds. */
  remove(seconds = 0.3) { if (seconds <= 0) this.alive = false; else { this._curve = undefined; this._life = Math.min(this._life, this._age + seconds); this._fadeFrom = this._life - seconds } }
  /** @internal */ _fadeFrom = Infinity
  /** @internal Goes along with somebody from here on. */ _stick(e: Entity) { this._on = e; this._off.copy(this.pos).sub(standing(e)) }
}
/** A warning on the ground. Wait for it, then strike whoever is still inside. */
export class Telegraph implements PromiseLike<void> {
  readonly pos = new Vector3(); readonly dir = new Vector3(0, 0, 1); done = false; cancelled = false
  /** When it lands, in g.time. */ readonly until: number; from?: Entity; /** Health it is going to take, if that was said. */ damage?: number
  /** @internal seconds after landing during which something still comes through here */ _stay = 0
  /** @internal keeps the mark on the ground, fading, while a charge or a shot goes through */ stay(seconds: number) { this._stay = seconds; this._decal._life = Math.max(this._decal._life, this.seconds + seconds) }
  /** @internal */ _wait: Promise<void>; _r = 3; _w = 1; _half = 0.6; _hole = 0; _on?: Entity; _decal!: Decal
  constructor(readonly g: Game, readonly shape: string, readonly seconds: number) { this.until = g.time + seconds; this._wait = g.wait(seconds).then(() => { this.done = true }) }
  then<A = void, B = never>(ok?: ((v: void) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) { return this._wait.then(() => this.cancelled ? new Promise<A>(() => {}) : ok ? ok() : undefined as any, bad) as Promise<A | B> }
  /** Calls it off. Code waiting for it never goes on. */
  cancel() { this.cancelled = true; this._decal.remove(0.15) }
  /** Is a place inside the marked area? */
  has(p: Place, extra = 0): boolean {
    const c = this._on ? standing(this._on) : this.pos, v = toVec(p), x = v.x - c.x, z = v.z - c.z, d = Math.hypot(x, z)
    if (this.shape === 'circle') return d <= this._r + extra
    if (this.shape === 'ring') return d <= this._r + extra && d >= this._hole - extra
    const along = x * this.dir.x + z * this.dir.z, side = Math.abs(x * this.dir.z - z * this.dir.x)
    if (this.shape === 'line') return along >= -extra && along <= this._r + extra && side <= this._w / 2 + extra
    return d <= this._r + extra && (d <= extra || Math.atan2(side, along) <= this._half + Math.asin(Math.min(1, extra / Math.max(d, 1e-3))))
  }
  /** Everything with this tag that stands inside now. */
  inside(tag: string): any[] { return this.g.all(tag).filter((e: any) => this.has(e, typeof e.radius === 'number' ? e.radius : 0.3)) }
}

/** Metres round a warning for the shade outside its rim. */
const RIM_ROOM = 0.12
const CODE = /* wgsl */`#include air, behind, maths
struct In { position: vec3f, at: vec4f, turned: vec4f, shape: vec4f, dye: vec4f, more: vec4f }
struct Vary {
  @flat at: vec4f,     // its middle, and half its depth
  @flat turned: vec4f,
  @flat shape: vec4f,  // half its width and length, what it is, its picture: below 0 one of the game's own
  @flat dye: vec4f,
  @flat more: vec4f,   // where its edge is, or the angle of a cone or the hole of a ring; how full; a number of its own; how strongly it glows
}
fn turnBy(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
fn turnBack(q: vec4f, v: vec3f) -> vec3f { return v - 2.0 * cross(q.xyz, q.w * v - cross(q.xyz, v)); }
@vertex fn corner(in: In) -> Vary { return Vary(g.viewProj * vec4f(in.at.xyz + turnBy(in.turned, in.position * 2.0 * vec3f(in.shape.x, in.at.w, in.shape.y)), 1), in.at, in.turned, in.shape, in.dye, in.more); }
/// The solid surface behind a pixel, as the eye sees it.
fn solidAt(px: vec2f) -> vec3f { let uv = px * g.texel; let z = behindDepth(uv); return vec3f(vec2f(uv.x * 2.0 - 1.0 + g.proj[2][0], 1.0 - uv.y * 2.0 + g.proj[2][1]) / vec2f(g.proj[0][0], g.proj[1][1]) * z, -z); }
fn line(d: f32, w: f32) -> f32 { let a = fwidth(d) + 1e-5; return 1.0 - smoothstep(w - a, w + a, abs(d)); }
fn inside(d: f32) -> f32 { let a = fwidth(d) + 1e-5; return smoothstep(a, -a, d); }
fn coat(c: vec4f, color: vec3f, a: f32) -> vec4f { return c * (1.0 - a) + vec4f(color * a, a); }
/// A warning. Where: a rim of its colour with shade outside and light within, so that it stands out from sand and snow, soot and lava alike. When: a front runs through it and strikes as it reaches the rim.
/// How much: what takes more health has a wider rim with teeth, and what would kill whoever looks shows them a skull. All of it is a thin coat that never glows: at most a quarter of the ground goes, however many lie on each other.
fn warning(v: Vary, p: vec2f, at: vec2f, kind: i32, R: f32) -> vec4f {
  let hole = v.more.x; let fill = v.more.y; let heavy = min(v.more.z, 1.0); let w = clamp(R * 0.013, 0.05, 0.11) * (0.75 + heavy); let r = length(p); let a = atan2(p.x, p.y); let wide = v.shape.x - ${RIM_ROOM};
  var d = r - R; var go = r / R; var along = a * R;
  if (kind == 2) { d = max(d, hole - r); go = (r - hole) / max(R - hole, 1e-3); along = a * select(R, hole, r - hole < R - r); }
  else if (kind == 3) { let side = r * sin(min(abs(a) - hole, 1.5708)); along = select(a * R, r, side > d); d = max(d, side); }
  else if (kind == 4) { let side = abs(p.x) - wide; let ends = max(-p.y, p.y - R); d = max(side, ends); go = p.y / R; along = select(p.x + 0.5 * wide, p.y, side > ends); }
  let color = v.dye.rgb * g.white; let light = mix(color, vec3f(g.white), 0.6); let all = inside(d); let soft = fwidth(go); let last = smoothstep(0.82, 1.0, fill); let reached = all * smoothstep(fill + soft, fill, go);
  // Where it is going to: arrows along a lane, waves in a fan.
  let run = select(select(-1.0, r, kind == 3), p.y - abs(p.x) * 0.8, kind == 4); let wave = select(0.0, smoothstep(0.55, 0.8, abs(fract(run * 0.55 - g.time * 1.3) - 0.5) * 2.0) * 0.4, kind >= 3);
  var c = coat(vec4f(0), color * mix(0.35, 0.65, g.white), all * v.shape.w * (mix(0.3, 1.0, reached) + wave * (1.0 - reached) + 0.4 * last)); let near = smoothstep(max(0.2, R * 0.06) / R + soft, 0.0, fill - go) * smoothstep(fill + soft, fill, go) * step(0.01, fill) * step(fill, 0.995) * all; c = coat(c, color, near * near * 0.8);
  // Teeth point inwards all along the rim, and leave the middle of what is narrow free.
  var room = R; if (kind == 2) { room = (R - hole) * 0.5; } else if (kind == 3) { room = r * sin(min(hole, 1.5708)); } else if (kind == 4) { room = wide; } var gap = min(max(0.3, w * 5.0), max(select(room, R, kind == 3) * 0.6, 0.12));
  if (kind <= 2) { let round = 2.0 * PI * abs(along / select(a, 1e-3, abs(a) < 1e-3)); gap = round / floor(round / gap + 0.5); } let tooth = smoothstep(0.35, 0.8, heavy) * min(gap * 0.62, room * 0.4) * (1.0 - abs(fract(along / gap) - 0.5) * 2.0); let rim = all * inside(-(d + 2.0 * w + tooth)); let edge = smoothstep(0.1, 0.0, d) * (1.0 - all);
  c = coat(c, vec3f(0), edge * 0.45); c = coat(c, mix(color, light, 0.35 * last), rim * 0.94); c = coat(c, light, line(d + w * 0.9, w * 0.28) * 0.9);
  if (v.more.z > 1.5 && kind != 2) { // it stands upright for whoever looks
    let up = normalize(g.look.xz + g.toWorld[1].xz + vec2f(1e-5, 0)); let f = at - v.at.xz - turnBy(v.turned, vec3f(0, 0, select(0.0, R * 0.12, kind == 3))).xz; let q = vec2f(dot(f, normalize(g.toWorld[0].xz)), dot(f, up)) / min(R * 0.34, 0.9);
    if (max(abs(q.x), abs(q.y)) < 1.0) { let s = textureSampleLevel(atlas, atlasS, q * 0.5 + 0.5, ${LAYER.skull}, 0).a; c = coat(c, vec3f(0), smoothstep(0.1, 0.4, s) * 0.4); c = coat(c, color, smoothstep(0.38, 0.54, s) * 0.95); }
  }
  return c;
}
/// A mark that a player sets: a calm rim that turns, ticks towards the middle, and light that rises in it while something is wound up. Nothing in it blinks: that is what danger does.
fn aims(v: Vary, p: vec2f, kind: i32, R: f32) -> vec4f {
  let w = clamp(R * 0.02, 0.055, 0.08); let r = length(p); let a = atan2(p.x, p.y); let k = v.more.y; var d = r - R; var go = r / R; var rim = 1.0; var tick = 0.0;
  if (kind == 12) { let dash = smoothstep(0.32, 0.27, abs(fract(a * floor(R * 5.0) / (2.0 * PI) - g.time * 0.1) - 0.5)); let l = line(d + w, 0.035) * dash; return vec4f(v.dye.rgb * l * 1.2, l * 0.85); }
  if (kind == 10) { d = max(d, r * sin(min(abs(a) - v.more.x, 1.5708))); } else if (kind == 11) { d = max(abs(p.x) - v.shape.x, max(-p.y, p.y - R)); go = p.y / R; }
  else { let q = abs(fract((a - g.time * 0.45) / (0.5 * PI)) - 0.5); rim = smoothstep(0.44, 0.425, q) + 0.35; let near = (0.5 - q) * 0.5 * PI * r; tick = inside(max(near - 0.03 - 0.03 * R, abs(d + R * 0.16) - R * 0.13)) + inside(r - max(0.05, R * 0.03)); }
  let all = inside(d); let edge = line(d + w, w); let soft = fwidth(go); let run = select(r, p.y - abs(p.x) * 0.8, kind == 11); let wave = select(0.0, smoothstep(0.3, 0.5, abs(fract(run * 0.55 - g.time * 0.9) - 0.5)) * 0.11, kind != 9);
  let wash = all * (0.05 + 0.11 * smoothstep(-R * 0.45, 0.0, d) + wave); let rise = all * smoothstep(k + soft, k, go) * step(0.01, k) * (0.14 + 0.1 * step(0.999, k)); let front = all * smoothstep(0.05 + soft, 0.0, abs(go - k)) * step(0.01, k) * step(k, 0.999);
  // A lane and a fan begin at somebody's feet, not behind them.
  if (kind != 9) { rim *= smoothstep(0.25, 1.3, select(r, p.y, kind == 11)); }
  let e = saturate(edge * min(rim, 1.0) + tick * 0.9); let al = clamp(e * 0.95 + wash + rise + front * 0.5, 0.0, 0.96);
  // A breath of shade within the rim, so that it is seen on sand and snow.
  let dark = line(d + w * 3.4, w * 1.6) * min(rim, 1.0) * 0.5 * (1.0 - e); return vec4f(v.dye.rgb * (al * 0.85 + e * 0.35 + front * 0.6) + e * 0.05, min(0.96, al + dark));
}
fn runes(a: f32, r: f32, n: f32, r0: f32, r1: f32, roll: f32) -> f32 { let s = a * n; let u = vec2f((fract(s) - 0.5) * 1.25 + 0.5, (r - r0) / (r1 - r0)); let c = textureSampleLevel(atlas, atlasS, u, ${LAYER.rune} + i32(wrap(floor(s) * 5.0 + roll, 6.0)), 0).a; return select(0.0, smoothstep(0.36, 0.5, c), u.y >= 0.0 && u.y <= 1.0); }
fn magic(v: Vary, p: vec2f) -> vec4f {
  let r = length(p); let a = atan2(p.x, p.y) / (2.0 * PI); let w = 0.009; let spin = g.time * 0.035 + v.more.z * 0.2;
  var c = max(max(line(r - 0.965, w * 1.5), line(r - 0.9, w * 0.8)), max(line(r - 0.7, w), line(r - 0.34, w * 0.9))); c = max(c, runes(fract(a + spin), r, 18.0, 0.72, 0.885, 1.0) * 0.95);
  for (var k = 0.0; k < 2.0; k += 1.0) { let third = 2.0 * PI / 3.0; let b = (a - spin * 1.6 + k / 6.0) * 2.0 * PI; c = max(c, line(r * cos(wrap(b + third * 0.5, third) - third * 0.5) - 0.35, w) * step(r, 0.7)); }
  c = max(c, runes(fract(a - spin * 2.0), r, 6.0, 0.36, 0.52, 3.0) * 0.5 * step(0.36, r)); c = max(c, line(r - 0.14, w * 0.8)); let open = smoothstep(0.0, 0.18, v.more.y * 1.3 - r * 0.3 - fract(a + 0.5) * 0.4); c *= open;
  let haze = (exp(-abs(r - 0.93) * 9.0) * 0.3 + exp(-r * 3.0) * 0.25) * step(r, 1.0) * open; let base = smoothstep(1.0, 0.94, r) * open * 0.42; return vec4f(mix(v.dye.rgb, vec3f(1), 0.42) * c * 1.35 + v.dye.rgb * (haze * 0.8 + base * 0.32), clamp(c * 0.9 + haze * 0.5 + base, 0.0, 1.0));
}
fn crosshair(v: Vary, p: vec2f) -> vec4f {
  let r = length(p); let s = abs(fract((atan2(p.x, p.y) + g.time * 0.9) / (0.5 * PI) + 0.5) - 0.5) * 0.5 * PI; let c = max(line(r - 0.8, 0.045) * step(0.24, s), inside(max(abs(r - 0.84) - 0.13, s * r - 0.13 * smoothstep(1.02, 0.66, r))));
  let haze = exp(-abs(r - 0.8) * 11.0) * 0.35 * step(r, 1.0); return vec4f(v.dye.rgb * (c * 1.15 + haze) + c * 0.06, clamp(c * 0.95 + haze * 0.6, 0.0, 1.0));
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let px = v.clip.xy; let e = solidAt(px); let at = (g.toWorld * vec4f(e, 1)).xyz; let q = turnBack(v.turned, at - v.at.xyz); let high = abs(q.y) / v.at.w; let u = q.xz / v.shape.xy; if (-e.z > g.nearFar.y * 0.98 || high > 1.0 || abs(u.x) > 1.0 || abs(u.y) > 1.0) { discard; }
  // which way the surface faces, from its neighbours on the screen: only what looks towards the mark is marked
  let a = solidAt(px + vec2f(1, 0)) - e; let b = e - solidAt(px - vec2f(1, 0)); let c = e - solidAt(px + vec2f(0, 1)); let d = solidAt(px - vec2f(0, 1)) - e; let n = turnBack(v.turned, (g.toWorld * vec4f(normalize(cross(select(b, a, abs(a.z) < abs(b.z)), select(d, c, abs(c.z) < abs(d.z)))), 0)).xyz);
  let glow = v.more.w; var k = v.dye.a * smoothstep(1.0, 0.55, high) * mix(select(0.0, 0.25, glow > 0.0), 1.0, smoothstep(0.15, 0.6, n.y)); if (airThere()) { k *= airLeft(at); }
  let p = vec2f(-u.x, u.y); let r = length(p); let kind = i32(v.shape.z + 0.5); var o: vec4f;
  if (kind >= 1 && kind <= 4) { let long = kind == 4 || (kind == 3 && v.more.x <= 1.5); let reach = select(v.shape.x, v.shape.y * 2.0, long) - ${RIM_ROOM} * select(1.0, 2.0, long); o = warning(v, vec2f(p.x * v.shape.x, select(p.y, u.y + 1.0, long) * v.shape.y - select(0.0, ${RIM_ROOM}, long)), at.xz, kind, reach); }
  else if (kind >= 9 && kind <= 12) { let long = kind == 10 || kind == 11; o = aims(v, vec2f(p.x * v.shape.x, select(p.y, u.y + 1.0, long) * v.shape.y), kind, select(v.shape.x, v.shape.y * 2.0, long)); }
  else if (kind == 5) { o = magic(v, p); } else if (kind == 6) { o = crosshair(v, p); }
  else if (kind == 7) { let c = smoothstep(1.0, 0.72, r) * smoothstep(0.2, 0.78, r); let l = line(r - 0.8, 0.02); o = vec4f(v.dye.rgb * (c * 0.75 + l * 1.1) + l * 0.12, clamp(c * 0.65 + l * 0.6, 0.0, 1.0)); }
  else if (kind == 8) { o = vec4f(vec3f(0.03 * smoothstep(1.0, 0.93, r) * smoothstep(0.74, 0.9, r)), smoothstep(1.0, 0.42, r)); } // where somebody will land: dark, with a breath of light around it that shows on black ground
  else if (kind == 13) { // fresh soot still glows along its rim, in threads that go out one by one
    let n = textureSample(noisy, noisyS, at.xz * 0.9 + v.more.z * 5.0); let t = textureSample(atlas, atlasS, p * 0.5 + 0.5, i32(v.shape.w + 0.5)).a * (0.8 + 0.4 * n.b); let rim = smoothstep(0.05, 0.2, t) * smoothstep(0.75, 0.3, t);
    let hot = rim * smoothstep(v.more.y, v.more.y + 0.3, n.a * 0.5 + n.r * 0.55 + 0.12 * rim); o = vec4f(mix(v.dye.rgb, vec3f(1.0, 0.62, 0.22), hot * hot * 0.7) * hot * g.white, hot * 0.35);
  }
  else {
    var base = v.dye.rgb; var al: f32; var core = 0.0;
    if (v.shape.w < 0.0) { let t = textureSample(map, mapS, p * 0.5 + 0.5); base *= t.rgb; al = t.a; }
    else { let s = textureSample(atlas, atlasS, p * 0.5 + 0.5, i32(v.shape.w + 0.5)); let wear = mix(v.more.x, 1.0, v.more.y); core = s.b; al = smoothstep(wear, wear + mix(0.5, 0.12, m.crisp), s.a * (0.8 + 0.4 * textureSample(noisy, noisyS, at.xz * 0.35 + v.more.z * 7.0).b)); }
    if (glow > 0.0) { o = vec4f((base * (0.75 + 0.6 * core) + core * 0.1) * al, al * 0.72); } else { o = vec4f(base * 3.4 * (1.0 - 0.25 * core), al); }
    // A crack is a gap one can see into, not a hole in the picture, and its edges have splintered.
    if (glow <= 0.0 && i32(v.shape.w + 0.5) >= ${LAYER.crack} && i32(v.shape.w + 0.5) < ${LAYER.crack + SPRITES.crack.n} && v.shape.w >= 0.0) { let deep = smoothstep(0.35, 0.8, al); o = vec4f(mix(vec3f(1.22, 1.2, 1.16), max(base * 3.4, vec3f(0.15, 0.14, 0.13)), deep), smoothstep(0.02, 0.3, al)); }
    // Soot is darkest along its rim. In the middle the blast has swept the ground paler, in streaks.
    if (glow <= 0.0 && i32(v.shape.w + 0.5) == ${LAYER.scorch} && max3(base) < 0.2) { let n = textureSample(noisy, noisyS, at.xz * 0.8 + v.more.z * 3.0); let dust = textureSample(noisy, noisyS, at.xz * 2.9).b; o = vec4f(base * 3.4 * mix(1.25, 2.7, saturate(smoothstep(0.75, 0.1, r) * (0.25 + 0.9 * n.b) + dust * 0.35 - 0.12)), al); }
  }
#if LEAST
  // However much soot lies there, it leaves a third of the light. The picture of the ground is half as fine as this one: its darkest place round here, so that who stands in the soot gets no light edge.
  let uv = px * g.texel; let t = 2.0 * g.texel; let s = vec2f(t.x, -t.y); return vec4f(min(min(behindColor(uv + t), behindColor(uv - t)), min(behindColor(uv + s), behindColor(uv - s))) * vec3f(0.35, 0.33, 0.31) * smoothstep(0.05, 0.25, o.a * k), 0);
#else
  if (glow > 0.0) { o = vec4f(o.rgb * glow, o.a) * k; } else { o = vec4f(o.rgb, 1) * o.a * k; } if (o.r + o.g + o.b + o.a < 0.002) { discard; } return o;
#endif
}`

const AMBER = new Color('#ffa617'), RED = new Color('#ff3b1f'), CRIMSON = new Color('#ff0f3c'), _hue = new Color()
const RIM = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]], INST = 20, _q = new Quaternion(), _y = new Quaternion(), UP = new Vector3(0, 1, 0)
/** What marks do to the picture. Textures of the game's own have groups besides these. */
const KINDS = ['soot', 'paint', 'glow'] as const
class Group {
  readonly meshes: Mesh<InstancedBufferGeometry, Shader>[] = []; readonly geo = new InstancedBufferGeometry(); readonly buf: InstancedInterleavedBuffer; n = 0
  constructor(cap: number, kind: typeof KINDS[number], shared: Uniforms, map?: Texture) {
    const box = new BoxGeometry(1, 1, 1), { geo } = this, uniforms = { ...shared, map: { value: map ?? null } }; geo.setAttribute('position', box.attributes.position); geo.setIndex(box.index); this.buf = new InstancedInterleavedBuffer(new Float32Array(cap * INST), INST); this.buf.setUsage(DynamicDrawUsage); geo.instanceCount = 0
    ;['at', 'turned', 'shape', 'dye', 'more'].forEach((k, i) => geo.setAttribute(k, new InterleavedBufferAttribute(this.buf, 4, i * 4)))
    const add = (name: string, order: number, o: Partial<ShaderOptions>) => { const m = new Mesh(geo, new Shader({ name, code: CODE, uniforms, flags: { LEAST: false }, side: BackSide, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendDst: OneMinusSrcAlphaFactor, ...o })); m.frustumCulled = m.matrixAutoUpdate = false; m.renderOrder = order; m.name = name; this.meshes.push(m) }
    if (kind === 'glow') add('glowing marks', -8, { blendSrc: OneFactor }); else add('painted marks', kind === 'soot' ? -12 : -10, { blendSrc: DstColorFactor })
    if (kind === 'soot') add('soot on soot', -11, { flags: { LEAST: true }, blendEquation: MaxEquation }) // before cracks and blood, which may be black
  }
}
export class Decals {
  readonly list: Decal[] = []; readonly groups = new Map<string, Group>(); readonly cap: number
  constructor(readonly g: Game, readonly shared: Uniforms, readonly floorAt: (p: Vector3, up?: number) => number) { this.cap = g.render.quality.name === 'low' ? 96 : 256; for (const k of KINDS) this.group(k) }
  private group(key: string, map?: Texture) { let x = this.groups.get(key); if (!x) this.groups.set(key, x = new Group(map ? 32 : this.cap, key.startsWith('glow') ? 'glow' : key === 'soot' ? key : 'paint', this.shared, map)); return x }
  private push(d: Decal) { if (this.list.length >= this.cap) { const i = this.list.findIndex((x) => x._life < Infinity); this.list.splice(Math.max(0, i), 1)[0].alive = false } this.list.push(d); return d }

  add(what: DecalName | string | Texture, at: Place | Entity, o: DecalOptions = {}): Decal {
    check(o, 'DecalOptions', 'g.decal'); const d = new Decal(), g = this.g, name = typeof what === 'string' ? what : ''
    if (typeof what !== 'string') { if (!(what as any)?.isTexture) fail('g.decal() needs the name of a mark first.', `One of: ${Object.keys(MARKS).join(', ')}; a library texture, or your own three.js texture.`); d._tex = what }
    else if (name in SHAPES) d._kind = (SHAPES as any)[name]
    else if (name in MARKS) { d._layer = LAYER[name as SpriteName]; const n = SPRITES[name as SpriteName].n; if (n > 1) d._layer += Math.floor(fxRng.next() * n) }
    else if (g.assets.has('texture', name)) d._tex = g.assets.texture(name, 'g.decal')
    else fail(`g.decal(): there is no mark called "${name}".`, `${suggest(name, Object.keys(MARKS))} Library textures work too: ./geco find --kind texture ${name}`)
    if (at === undefined || at === null) fail(`g.decal('${name}') was not told where.`, `Example: g.decal('${name || 'scorch'}', [2, 5], { size: 2 }).`)
    toVec(at as Place, d.pos, (x, z) => g.groundAt(x, z), 'g.decal'); const s = o.size ?? 1.5; if (typeof s === 'number') d.w = d.l = s / 2; else { d.w = s[0] / 2; d.l = s[1] / 2 }
    if (o.normal) { toVec(o.normal, d.normal, undefined, 'g.decal normal').normalize(); d._own = true }
    toColor(o.color ?? COLORS[name] ?? '#ffffff', d.color); d.rot = o.rot ?? fxRng.next() * 6.283; d.opacity = o.opacity ?? 1; d._glow = o.glow ?? ((MARKS as any)[name] ? 1.6 : 0); d._life = o.seconds === 0 ? Infinity : o.seconds ?? 15; d._spin = o.spin ?? 0; d._a = d._tex || d._kind ? 0 : SPRITES[name as SpriteName].cut
    if (o.on) d._stick(o.on); else if (at instanceof Entity) d._on = o.seconds === 0 ? at : undefined
    return this.push(d)
  }
  /** @internal a mark that is a layer of an effect */
  grow(name: string, at: Vector3, o: { sizes: Float32Array; alphas: Float32Array; powers: Float32Array; scale: number; seconds: number; delay: number; color: Color; rot: number; glow: boolean; on?: any; spin: number; /** The colour of the fire that left it. */ hot?: Color }) {
    const d = this.add(name, at, { rot: o.rot, spin: o.spin }); d.color.copy(o.color); d._glow = o.glow ? 1 : 0; d._life = o.seconds; d._age = -o.delay; d._curve = { sizes: o.sizes, alphas: o.alphas, powers: o.powers, w: o.scale / 2, l: o.scale / 2 }; if (o.hot && !o.glow && name === 'scorch' && Math.max(o.color.r, o.color.g, o.color.b) < 0.2) { d._hot = 2.2 * Math.max(0.6, o.scale) ** 0.4; d._ember = o.hot.clone() } if (o.on instanceof Entity) { d._on = o.on; d._off.copy(at).sub(o.on.drawnAt) } return d
  }
  telegraph(o: TelegraphOptions): Telegraph {
    const g = this.g; check(o, 'TelegraphOptions', 'g.telegraph'); const shape = o.shape ?? 'circle', at = o.at ?? o.on; if (!at) fail('g.telegraph() was not told where.', "Example: await g.telegraph({ shape: 'circle', at: hero, size: 3, seconds: 1.2 }).")
    const t = new Telegraph(g, shape, o.seconds ?? 1), s = o.size ?? (shape === 'line' ? [1.6, 8] : 3); toVec(at as Place, t.pos, (x, z) => g.groundAt(x, z), 'g.telegraph at'); t._on = o.on; t.from = o.from; (g as any).ai?.dangers.push(t)
    t._r = typeof s === 'number' ? s : s[1]; t._w = typeof s === 'number' ? 1.6 : s[0]; t._half = (o.angle ?? 1.2) / 2; t._hole = o.hole ?? t._r / 2
    if (o.dir) { if (o.dir instanceof Entity) t.dir.copy(o.dir.pos).sub(t.pos); else toVec(o.dir, t.dir); t.dir.y = 0; if (t.dir.lengthSq() < 1e-8) t.dir.set(0, 0, 1); t.dir.normalize() } else if (o.on) { t.dir.copy(o.on.forward).setY(0).normalize() }
    const d = t._decal = new Decal(), long = shape === 'line' || shape === 'cone' && t._half <= 1.5, wide = shape === 'line' ? t._w / 2 : long ? t._r * Math.sin(t._half) : t._r
    d._kind = SHAPES[`warn_${shape}` as keyof typeof SHAPES]; d.w = wide + RIM_ROOM; d.l = (long ? t._r / 2 : t._r) + RIM_ROOM; d.pos.copy(t.pos); if (long) d.pos.addScaledVector(t.dir, t._r / 2); d.rot = yawOf(t.dir.x, t.dir.z); d._glow = 1; d._life = t.seconds + 0.16; d._fadeFrom = t.seconds; d._a = shape === 'cone' ? t._half : t._hole; d._fill = t.seconds; d._deep = Math.max(1.2, t._r * 0.35); d._warns = { r: t._r, damage: t.damage = o.damage, hue: o.color === undefined, coat: 0 }; toColor(o.color ?? RED, d.color)
    if (o.on) d._stick(o.on); this.push(d); return t
  }
  frame(dt: number) {
    // Warnings that lie on each other share one coat between them.
    for (const d of this.list) if (d._warns) { let n = 0; for (const q of this.list) if (q._warns && q !== d && Math.hypot(q.pos.x - d.pos.x, q.pos.z - d.pos.z) < Math.max(q.w, q.l) + Math.max(d.w, d.l) - 0.6) n++; const to = 0.25 * clamp(1.3 - d._warns.r / 14, 0.55, 1) / (1 + n * 0.8), w = d._warns; w.coat = w.coat ? damp(w.coat, to, 10, dt) : to }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]; d._age += dt; d.rot += d._spin * dt
      if (d._on) { if (!d._on.alive) { d._on = undefined; d.remove(0.3) } else { d.pos.copy(d._on.drawnAt).add(d._off); if (!d._own) { const y = this.floorAt(d.pos, 1); if (y > -1e4) d.pos.y = y } } }
      if (d._age >= d._life) d.alive = false
      if (!d.alive) { this.list.splice(i, 1); continue }
      if (!d._ready && !this.g.physics.dirty) { d._ready = true; if (!d._own) this.settle(d) }
    }
  }
  /** @internal Lays a mark onto the ground under it. Whoever moves one by hand calls it again. */
  settle(d: Decal) {
    const t = this.g.terrainHeight, h = this.g.physics.ground(d.pos.x, d.pos.z, d.pos.y + 1), y = t?.(d.pos.x, d.pos.z)
    if (h && !(y !== undefined && y > h.y) && h.y > d.pos.y - 3) { d.pos.y = h.y; d.normal.copy(h.normal) } else if (t && y !== undefined && y > d.pos.y - 3) { const e = Math.max(0.3, Math.min(1.5, d.w)); d.pos.y = y; d.normal.set(t(d.pos.x - e, d.pos.z) - t(d.pos.x + e, d.pos.z), 2 * e, t(d.pos.x, d.pos.z - e) - t(d.pos.x, d.pos.z + e)).normalize() }
    if (d.normal.y < 0.3 || d.w > 2.5) d.normal.copy(UP)
    // Warnings lie on the ground and not on whoever stands in them: no deeper than the ground is uneven.
    if (d._deep && d._kind && !d._on) {
      let most = 0; const s = Math.sin(d.rot), c = Math.cos(d.rot), n = d.normal; for (const [u, v] of RIM) { const x = u * d.w * c + v * d.l * s, z = v * d.l * c - u * d.w * s, X = d.pos.x + x, Z = d.pos.z + z, a = t?.(X, Z), b = this.g.physics.ground(X, Z, d.pos.y + 1.2)?.y, g = b === undefined ? a : a === undefined ? b : Math.max(a, b); if (g === undefined) continue; const off = Math.abs((g - d.pos.y) * n.y + x * n.x + z * n.z); if (off < d._deep) most = Math.max(most, off) }
      d._deep = Math.min(d._deep, most < 0.02 ? 0.07 : most * 1.25 + 0.14)
    }
  }
  /** What was asked last weighs that much: 0 nothing, 1 half of the hero's health or more, 2 all that is left of it. */ private weight = 0
  /** How heavy an attack is for the hero who is nearest to its mark, and the colour that says so. */
  private weigh(d: Decal): Color {
    const { damage, hue } = d._warns!; if (damage === undefined) { this.weight = 0.35; return d.color } let far = Infinity, share = damage / 100, dies = false
    for (const p of this.g.players) { const e = p.entity; if (!e?.alive || !p.local || p.bot || !(e.maxHp > 0)) continue; const l = e.drawnAt.distanceToSquared(d.pos); if (l < far) { far = l; share = damage / e.maxHp; dies = damage >= e.hp } }
    this.weight = dies ? 2 : clamp(share * 2); const k = clamp(share * 2); return !hue ? d.color : k < 0.35 ? _hue.copy(AMBER).lerp(RED, k / 0.35) : _hue.copy(RED).lerp(CRIMSON, (k - 0.35) / 0.65)
  }
  private asking = false
  /** Soot on soot looks at the picture as it was without any: that is kept only while there is some. */
  private ask(on: boolean) { if (on !== this.asking) { this.asking = on; this.g.render.pipeline.needsCopy += on ? 1 : -1 } }
  /** Hands the marks before a camera to the graphics card. */
  view(cam: Camera) {
    const c = cam.matrixWorld.elements; for (const g of this.groups.values()) g.n = 0
    for (const d of this.list) {
      if (d._age < 0) continue
      let w = d.w, l = d.l, a = d.opacity, glow = d._glow, t = d._life === Infinity ? 0 : clamp(d._age / d._life)
      if (d._curve) { const x = t * 15, i = Math.min(14, Math.floor(x)), f = x - i, at = (v: Float32Array) => v[i] + (v[i + 1] - v[i]) * f; w = d._curve.w * at(d._curve.sizes); l = d._curve.l * at(d._curve.sizes); a *= at(d._curve.alphas); if (glow) glow = at(d._curve.powers) }
      else { a *= Math.min(1, d._age * 14 + 0.25); if (d._fadeFrom < Infinity) a *= clamp((d._life - d._age) / Math.max(0.01, d._life - d._fadeFrom)); else if (d._life < Infinity) a *= Math.min(1, (d._life - d._age) / Math.min(2.5, d._life * 0.35)) }
      if (a <= 0.003 || w <= 0.001) continue
      const depth = (d.pos.x - c[12]) * -c[8] + (d.pos.y - c[13]) * -c[9] + (d.pos.z - c[14]) * -c[10]; if (depth < -(w + l) - 2) continue
      const g = this.group(d._tex ? `${glow ? 'glow' : 'paint'}${d._tex.uuid}` : glow ? 'glow' : d._layer === LAYER.scorch && !d._kind ? 'soot' : 'paint', d._tex)
      const deep = d._deep || clamp(Math.max(w, l) * 0.5, 0.25, 1.6); _q.setFromUnitVectors(UP, d.normal).multiply(_y.setFromAxisAngle(UP, d.rot))
      const lay = (g: Group, c: Color, kind: number, a: number, fill: number, seed: number, glow: number) => {
        if (g.n >= g.buf.count) return; const o = g.n++ * INST, b = g.buf.array as Float32Array
        b[o] = d.pos.x; b[o + 1] = d.pos.y; b[o + 2] = d.pos.z; b[o + 3] = deep; b[o + 4] = _q.x; b[o + 5] = _q.y; b[o + 6] = _q.z; b[o + 7] = _q.w; b[o + 8] = w; b[o + 9] = l; b[o + 10] = kind; b[o + 11] = d._tex ? -1 : d._warns ? d._warns.coat : d._layer
        b[o + 12] = c.r; b[o + 13] = c.g; b[o + 14] = c.b; b[o + 15] = a; b[o + 16] = d._a; b[o + 17] = fill; b[o + 18] = seed; b[o + 19] = glow
      }
      lay(g, d._warns ? this.weigh(d) : d.color, d._kind, a, d._fill ? clamp(d._age / d._fill) : d._kind === 5 ? clamp(d._age * 1.6) : d._b, d._warns ? this.weight : d._layer * 0.37 + d.rot, glow)
      if (d._age < d._hot) lay(this.group('glow'), d._ember!, HOT, Math.min(1, a * 1.4), 0.12 + 0.95 * d._age / d._hot, d.rot, 2.6)
    }
    this.ask(this.group('soot').n > 0); for (const x of this.groups.values()) { x.geo.instanceCount = x.n; for (const m of x.meshes) { m.visible = x.n > 0; if (!m.parent) this.g.render.pipeline.late.add(m) } if (x.n) { x.buf.clearUpdateRanges(); x.buf.addUpdateRange(0, x.n * INST); x.buf.needsUpdate = true } }
  }
  /** Takes everything away, and with it what was made for textures of the game's own. */
  clear() {
    for (const d of this.list) d.alive = false; this.list.length = 0; this.ask(false)
    for (const [k, x] of this.groups) if (!KINDS.includes(k as any)) { for (const m of x.meshes) { m.removeFromParent(); m.material.dispose() } x.geo.dispose(); this.groups.delete(k) }
  }
}
