// The lanes: a road, a wall down which notes fall, or a ring. Everything on them is drawn in a few calls, with its own light.
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, OctahedronGeometry, PlaneGeometry, Quaternion, Shape, Vector3, type Material } from 'three'
import { Shader, type ShaderOptions } from '../../gpu/shader'
import type { Live, Track } from './rules'

export type RhythmLook = 'road' | 'ring' | 'fall'
export const LOOKS: RhythmLook[] = ['road', 'ring', 'fall']
const LANE = 1, R = 2.7, CORE = 0.42, NOTES = 96, BANDS = 40, BURSTS = 40
const _m = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), Z = new Vector3(0, 0, 1), GOLD = new Color('#ffd23f'), BAD = new Color('#ff2a3c')

/** What all of a board's shaders share: how many lanes there are, and where a place on it lies. */
const PLACE = /* wgsl */`#include object, maths
const LANES = $LANES.0; const FAR = $FAR; const R = ${R}; const CORE = ${CORE};
fn onBoard(slot: u32, p: vec3f) -> vec4f { return g.viewProj * vec4f(place(thing(slot), p), 1); }
fn angleOf(lane: f32) -> f32 { return m.uAngle[u32(clamp(lane, 0.0, 4.0))].x; }
/// Lane (0 is left) and how far ahead, 0..1 of what is seen.
fn placed(lane: f32, ahead: f32, side: f32) -> vec3f {
#if RING
  let a = mix(angleOf(floor(lane)), angleOf(ceil(lane)), fract(lane)); let d = vec2f(-cos(a), sin(a)); return vec3f(d * mix(R, CORE, ahead) + vec2f(d.y, -d.x) * side * mix(1.0, 0.3, ahead), 0);
#else
  return vec3f((LANES - 1.0) * 0.5 - lane - side, 0, ahead * FAR);
#endif
}
fn chance(n: f32) -> f32 { return fract(sin(n) * 43758.5453); }
`
const BOARD = /* wgsl */`${PLACE}
struct In { position: vec3f, slot: u32 }
struct Vary { at: vec2f }
@vertex fn corner(in: In) -> Vary { return Vary(onBoard(in.slot, in.position), in.position.xy); }
fn line(d: f32, w: f32) -> f32 { let f = fwidth(d); return 1.0 - smoothstep(w - f, w + f, abs(d)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  var c: vec3f; var a: f32; let gold = vec3f(1.0, 0.72, 0.18); let power = m.uPower; let pulse = m.uPulse;
#if RING
  let r = length(v.at); let k = r / R; a = smoothstep(R + 0.75, R - 0.1, r) * 0.72; c = m.uDark * (0.16 + 0.22 * k * k);
  let wave = log(max(r, 0.05)) * 2.2 - m.uBeat * 0.5; c += vec3f(0.6, 0.7, 1.0) * line((fract(wave) - 0.5) / 2.2 * r, 0.012) * 0.10 * smoothstep(0.35, 1.5, r) * step(r, R); c += mix(m.uColor[0].rgb, gold, power) * (line(r - R, 0.022) * (0.8 + pulse * 0.8 + power) + exp(-abs(r - R) * 9.0) * (0.10 + 0.12 * pulse + 0.3 * power));
  for (var i = 0; i < $LANES; i++) {
    let w0 = m.uAngle[i].x; let tint = m.uColor[i].rgb; let press = m.uPress[i].x; let hit = m.uHit[i].x; let e = vec2f(-cos(w0), sin(w0)); let along = dot(v.at, e); let off = abs(dot(v.at, vec2f(e.y, -e.x))); let w = mix(0.12, 0.44, saturate(along / R)); let on = step(0.3, along) * step(along, R);
    c += tint * on * (line(off - w, 0.010) * 0.42 + smoothstep(w, 0.0, off) * (0.05 + (press * 0.4 + hit * 0.9) * along / R)) + vec3f(0.6, 0.02, 0.05) * on * m.uMiss[i].x * smoothstep(w, 0.0, off) * 0.6;
    let d = length(v.at - e * R); c += tint * (line(d - 0.42, 0.024) * (1.0 + pulse * 0.8 + press * 1.5) + smoothstep(0.42, 0.1, d) * (0.10 + press * 0.8 + hit * 1.6)); if (d < 0.46) { a = max(a, 0.9); }
  }
  c += mix(m.uColor[1].rgb, gold, power) * exp(-r * 3.4) * (0.7 + 0.5 * pulse);
#else
  let x = LANES * 0.5 - v.at.x; let z = v.at.y; let k = z / FAR; let i = u32(clamp(x, 0.0, LANES - 1.0)); let within = step(0.0, x) * step(x, LANES); let f = fract(x); let tint = m.uColor[i].rgb; let press = m.uPress[i].x; let hit = m.uHit[i].x;
  let there = (1.0 - smoothstep(0.55, 1.0, k)) * smoothstep(-0.95, -0.4, z); let ahead = max(z, 0.0); c = mix(m.uDark * 0.34, m.uDark * 0.16 + tint * 0.02, abs(f - 0.5) * 1.2);
  let beat = z / m.uBeatLen + m.uBeat; let bar = 1.0 - step(0.5, wrap(floor(beat + 0.5), 4.0)); c += (0.10 + 0.24 * bar) * line((fract(beat + 0.5) - 0.5) * m.uBeatLen, 0.018) * mix(vec3f(1), tint, 0.5) * step(0.05, z);
  c += line(f - 0.5 - 0.5 * sign(f - 0.5), 0.014) * mix(vec3f(0.5, 0.6, 0.9), tint, 0.5) * 0.35;
  // the lane lights up under a finger, and more when something was hit
  c += tint * press * 0.55 * exp(-ahead * 0.45) + tint * hit * 1.5 * exp(-ahead * 0.8) * (1.0 - abs(f - 0.5) * 1.1); c = mix(c, vec3f(0.5, 0.02, 0.05), m.uMiss[i].x * 0.5 * exp(-ahead * 0.7));
  // where notes are hit
  let b = abs(vec2f(f - 0.5, z * 0.9)) - vec2f(0.3, 0.13); let d = length(max(b, vec2f(0))) + min(max(b.x, b.y), 0.0) - 0.11; c += (line(d, 0.022) * (0.9 + pulse * 0.9 + press * 1.6) + exp(-max(d, 0.0) * 13.0) * (0.10 + press * 0.55 + pulse * 0.12)) * tint; c += smoothstep(0.02, -0.06, d) * tint * (0.06 + press * 0.7 + hit * 1.6);
  c += line(z, 0.012) * 0.35;
  let edge = min(x, LANES - x); let rail = exp(-abs(edge) * 26.0) + exp(-abs(edge) * 5.0) * 0.12; let flow = 0.55 + 0.45 * sin(z * 2.2 + m.uBeat * 2.0 * PI); let rim = mix(mix(m.uColor[0].rgb, vec3f(1), 0.15), gold * 1.3, power); c += rim * rail * (0.75 + m.uStreak * 0.5 + power * flow * 1.4 + pulse * 0.35);
  c += gold * power * 0.10 * (0.6 + 0.4 * sin(z * 5.0 + x * 9.0 - m.uTime * 9.0)) + gold * power * step(0.985, chance(floor(x * 9.0) + floor(z * 5.0 + m.uTime * 14.0) * 17.0)) * 0.5;
  a = 0.86 * within * there; c = c * within * there + rim * exp(-max(-edge, 0.0) * 7.0) * (1.0 - within) * 0.10 * there;
#endif
  return vec4f(c, a) * m.uFade;
}`
const PUCK = /* wgsl */`${PLACE}
struct In { position: vec3f, normal: vec3f, im0: vec4f, im1: vec4f, im2: vec4f, im3: vec4f, aTint: vec4f, slot: u32 }
struct Vary { n: vec3f, p: vec3f, e: vec3f, @flat tint: vec4f }
@vertex fn corner(in: In) -> Vary {
  let M = mat4x4f(in.im0, in.im1, in.im2, in.im3); let o = thing(in.slot); let e = g.view * vec4f(place(o, (M * vec4f(in.position, 1)).xyz), 1);
  return Vary(g.proj * e, (g.view * vec4f(aim(o, (M * vec4f(in.normal, 0)).xyz), 0)).xyz, in.position, -e.xyz, in.aTint);
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  // tint.w: its whole part says 0 plain, 1 gold, 2 to avoid, 3 dim; the fraction fades it in
  let kind = i32(v.tint.w); let there = fract(v.tint.w) * 1.02 * m.uFade; let n = normalize(v.n); let rim = pow2(1.0 - max(dot(n, normalize(v.e)), 0.0)); let up = max(dot(n, normalize(vec3f(0.2, 0.9, 0.5))), 0.0); let t = v.tint.rgb; var c: vec3f;
#if THORN
  if (there <= dots(floor(v.clip.xy))) { discard; }
  c = vec3f(0.03, 0.0, 0.01) + t * (rim * 2.4 * (0.6 + 0.4 * sin(m.uTime * 11.0)) + up * 0.16) + 0.25 * pow(up, 12.0); return vec4f(c, 0);
#else
  let r = max(abs(v.p.x) * 2.35, abs(v.p.z) * 5.2); let top = step(0.05, v.p.y); let core = smoothstep(0.62, 0.30, r) * top; let ring = smoothstep(0.62, 0.72, r) * smoothstep(1.02, 0.9, r) * top;
  c = t * (0.30 + 0.55 * up + rim * 0.5) + pow(up, 24.0) * 0.4; c = mix(c, 1.25 + t * 0.5, core) + t * ring * 0.9;
  if (kind == 1) { let s = 0.5 + 0.5 * sin(m.uTime * 7.0 + v.p.x * 14.0); c += vec3f(1.0, 0.6, 0.12) * (0.35 + 0.6 * s * s) * (1.0 - core * 0.6); } if (kind == 3) { c *= 0.28; }
  return vec4f(c, there);
#endif
}`
const BAND = /* wgsl */`${PLACE}
// aSpan: from lane, to lane, beginning and end ahead
struct In { uv: vec2f, aSpan: vec4f, aTint: vec4f, slot: u32 }
struct Vary { uv: vec2f, @flat tint: vec4f }
@vertex fn corner(in: In) -> Vary {
  let k = in.uv.y; var p = placed(mix(in.aSpan.x, in.aSpan.y, smoothstep(0.0, 1.0, k)), mix(in.aSpan.z, in.aSpan.w, k), (in.uv.x - 0.5) * 0.42);
#if RING
  p.z = -0.03;
#else
  p.y = 0.05;
#endif
  return Vary(onBoard(in.slot, p), in.uv, in.aTint);
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let s = min(1.0, abs(v.uv.x - 0.5) * 2.0); let held = v.tint.w; if (held < 0.0) { return vec4f(v.tint.rgb * 0.16, 0.45 * m.uFade); } // lost
  let edge = smoothstep(0.72, 0.9, s) * smoothstep(1.0, 0.94, s); let run = 0.5 + 0.5 * sin(v.uv.y * 26.0 - m.uTime * 16.0); return vec4f(v.tint.rgb * (0.30 + edge * 1.1 + held * (0.7 + 0.8 * run) * (1.0 - s)) + held * pow4(1.0 - s) * 0.8, (0.55 + 0.4 * max(edge, held)) * m.uFade);
}`
const BURST = /* wgsl */`${PLACE}
// aAt.w: 0 a hit, 1 a perfect one, 2 only a ring; aTint.w: how much of its time is over
struct In { position: vec3f, uv: vec2f, aAt: vec4f, aTint: vec4f, slot: u32 }
struct Vary { q: vec2f, @flat tint: vec4f, @flat kind: f32 }
@vertex fn corner(in: In) -> Vary { let kind = in.aAt.w; let at = onBoard(in.slot, in.aAt.xyz + in.position * select(select(1.4, 2.5, kind < 1.5), 1.9, kind < 0.5)); return Vary(select(at, vec4f(2, 2, 2, 1), in.aTint.w >= 1.0), in.uv * 2.0 - 1.0, in.aTint, kind); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let t = v.tint.w; let left = 1.0 - t; let r = length(v.q); let far = 1.0 - pow(left, 3.0); var a: f32;
  if (v.kind > 1.5) { a = smoothstep(0.12, 0.0, abs(r - far * 0.8)) * left * 0.5; } else {
    a = smoothstep(0.10 * left + 0.015, 0.0, abs(r - far * 0.72)) * left * 0.9 + exp(-r * (5.0 + t * 12.0)) * left * left * 2.2;
    let w = atan2(v.q.y, v.q.x); let n = floor((w + PI) / (2.0 * PI) * 13.0); let off = abs(w - ((n + 0.5) / 13.0 * 2.0 * PI - PI)) * r; let long = far * (0.45 + 0.5 * chance(n * 7.3 + floor(v.tint.r * 91.0))); a += smoothstep(0.035 * left, 0.0, off) * smoothstep(0.16, 0.0, abs(r - long)) * left * 1.6;
    a += exp(-abs(v.q.x) * 16.0) * smoothstep(-0.05, 0.1, v.q.y) * smoothstep(1.0, 0.0, v.q.y) * pow(left, 3.0) * 1.1;
  }
  a *= smoothstep(1.0, 0.85, r); return vec4f(mix(v.tint.rgb, vec3f(1), clamp(a * 0.45, 0.0, 0.7)) * a * 1.5, 1);
}`

/** Angles of the lanes of a ring: a fan from left over the top to the right, or the four directions. */
export const angles = (lanes: number, arrows: boolean) => arrows ? [Math.PI, Math.PI * 1.5, Math.PI / 2, 0] : Array.from({ length: lanes }, (_, i) => Math.PI * (1.09 - 1.18 * i / (lanes - 1)))
/** Colours of the lanes: the same for both hands. */
export const laneColors = (lanes: number, c: string[]) => Array.from({ length: lanes }, (_, i) => c.length >= lanes ? c[i] : Math.min(i, lanes - 1 - i) === 0 ? c[0] : lanes % 2 && i === (lanes - 1) / 2 && lanes > 3 ? '#f4f6ff' : c[1])

export class Board {
  readonly group = new Group(); readonly u: Record<string, { value: any }>; private pucks: InstancedMesh; private thorns: InstancedMesh; private bands: Mesh; private bursts: Mesh; private tint: InstancedBufferAttribute; private thornTint: InstancedBufferAttribute; private span: InstancedBufferAttribute; private bandTint: InstancedBufferAttribute; private burstAt: InstancedBufferAttribute; private burstTint: InstancedBufferAttribute
  private colors: Color[]; private next = 0; private shake = 0; /** Seconds of the song that are seen ahead. */ ahead = 1.6; readonly far: number; readonly width: number; private spin: number[]
  constructor(readonly look: RhythmLook, readonly lanes: number, colors: string[], dark: string, readonly arrows: boolean, readonly track: Track) {
    const ring = look === 'ring', far = this.far = look === 'road' ? 19 : 8.4; this.width = ring ? (R + 0.6) * 2 : lanes * LANE; this.colors = laneColors(lanes, colors).map((c) => new Color(c)); const a = angles(lanes, arrows), five = <T>(l: T[]) => Array.from({ length: 5 }, (_, i) => l[Math.min(i, l.length - 1)]); this.spin = arrows ? [Math.PI / 2, Math.PI, 0, -Math.PI / 2] : []
    this.u = { uAngle: { value: five(a) }, uPress: { value: [0, 0, 0, 0, 0] }, uHit: { value: [0, 0, 0, 0, 0] }, uMiss: { value: [0, 0, 0, 0, 0] }, uColor: { value: five(this.colors) }, uDark: { value: new Color(dark) }, uBeat: { value: 0 }, uBeatLen: { value: 4 }, uPower: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uStreak: { value: 0 } }
    const flags = { RING: ring, LANES: lanes, FAR: far.toFixed(1) }, mat = (name: string, code: string, o: Partial<ShaderOptions> = {}) => new Shader({ name, code, uniforms: this.u, transparent: true, depthWrite: false, side: DoubleSide, ...o, flags: { ...flags, ...o.flags } }), add = (m: Mesh, order: number) => { m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; this.group.add(m); return m }
    const flat = ring ? new PlaneGeometry(8, 8) : new PlaneGeometry(lanes * LANE + 1.6, far + 1).translate(0, far / 2 - 0.5, 0), board = add(new Mesh(flat, mat('song board', BOARD)), 20); board.name = 'shade'; if (!ring) { board.rotation.x = Math.PI / 2 }
    this.pucks = new InstancedMesh(arrows ? arrow() : puck(), mat('notes', PUCK, { depthTest: false }), NOTES); this.tint = new InstancedBufferAttribute(new Float32Array(NOTES * 4), 4).setUsage(DynamicDrawUsage); this.pucks.geometry.setAttribute('aTint', this.tint); add(this.pucks, 23)
    this.thorns = new InstancedMesh(thorn(), mat('thorns', PUCK, { transparent: false, depthWrite: true, flags: { THORN: 1 } }), 16); this.thornTint = new InstancedBufferAttribute(new Float32Array(64), 4).setUsage(DynamicDrawUsage); this.thorns.geometry.setAttribute('aTint', this.thornTint); add(this.thorns, 22)
    const many = (g: BufferGeometry, n: number) => { const x = new InstancedBufferGeometry(); x.index = g.index; for (const k of ['position', 'uv']) x.setAttribute(k, g.getAttribute(k)); x.instanceCount = 0; const a1 = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage), a2 = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage); return [x, a1, a2] as const }
    { const [x, a1, a2] = many(new PlaneGeometry(1, 1, 1, 14), BANDS); x.setAttribute('aSpan', this.span = a1); x.setAttribute('aTint', this.bandTint = a2); this.bands = add(new Mesh(x, mat('held notes', BAND)), 21) }
    { const [x, a1, a2] = many(new PlaneGeometry(1, 1).rotateY(Math.PI), BURSTS); x.setAttribute('aAt', this.burstAt = a1); x.setAttribute('aTint', this.burstTint = a2); a2.array.fill(1); x.instanceCount = BURSTS; this.bursts = add(new Mesh(x, mat('strikes', BURST, { blending: AdditiveBlending, depthTest: false })), 24) }
    if (look === 'fall') this.group.rotation.x = -1.32
    for (const o of this.group.children) o.name = 'shade'
  }
  /** Where a lane is hit, on the board. */
  spot(lane: number, into = new Vector3(), ahead = 0) { if (this.look !== 'ring') return into.set(((this.lanes - 1) / 2 - lane) * LANE, 0.1, ahead * this.far); const a = this.u.uAngle.value[lane], r = R + (CORE - R) * ahead; return into.set(-Math.cos(a) * r, Math.sin(a) * r, -0.08) }
  /** The same in the world. */
  at(lane: number, into = new Vector3()) { this.group.updateWorldMatrix(true, false); return this.group.localToWorld(this.spot(lane, into)) }
  burst(lane: number, how: 0 | 1 | 2 | 3, gold = false) {
    const i = this.next++ % BURSTS, p = this.spot(lane, _p), c = gold ? GOLD : this.colors[lane], v = [1.25, 0.9, 0.6, 0.4][how]; if (how < 3) this.u.uHit.value[lane] = v
    if (this.look === 'fall') p.y += 0.2; this.burstAt.setXYZW(i, p.x, p.y + (this.look === 'road' ? 0.35 : 0), p.z - (this.look === 'ring' ? 0.2 : 0), how === 0 ? 1 : how === 3 ? 2 : 0); this.burstTint.setXYZW(i, c.r * v, c.g * v, c.b * v, 0); this.burstAt.needsUpdate = true
  }
  miss(lane: number, hard = false) { this.u.uMiss.value[lane] = 1; if (hard) this.shake = 1 }
  press(lane: number) { this.u.uPress.value[lane] = 1 }
  /** t: the second of the song that is seen now; beat and spb tell where the lines are. */
  frame(dt: number, t: number, beat: number, spb: number, pulse: number) {
    const { u, track, ahead, far } = this, ring = this.look === 'ring'; u.uTime.value += dt; u.uBeat.value = beat; u.uBeatLen.value = far * spb / ahead; u.uPulse.value = pulse; u.uPower.value += ((track.power > 0 ? 1 : 0) - u.uPower.value) * Math.min(1, dt * 7); u.uStreak.value = Math.min(1, track.streak / 40)
    for (let i = 0; i < 5; i++) { const down = track.down[i] ? 1 : 0; u.uPress.value[i] = down || u.uPress.value[i] * Math.exp(-dt * 11); u.uHit.value[i] *= Math.exp(-dt * 7.5); u.uMiss.value[i] *= Math.exp(-dt * 4) } this.shake *= Math.exp(-dt * 7); this.group.children[0].position.x = Math.sin(u.uTime.value * 70) * this.shake * 0.05
    for (let i = 0; i < BURSTS; i++) { const a = this.burstTint.array[i * 4 + 3]; if (a < 1) this.burstTint.array[i * 4 + 3] = a + dt * 2.7 } this.burstTint.needsUpdate = true
    let n = 0, b = 0, h = 0; const list = track.notes
    for (let i = from(list, t - 6); i < list.length; i++) {
      const x = list[i]; if (x.at > t + ahead) break; if (x.end < t - 0.35 || (x.state === 2 && (x.end <= x.at || t > x.end))) continue
      const k = (x.at - t) / ahead, c = x.gold ? GOLD : this.colors[x.lane], lost = x.state === 3, show = Math.min(1, (1 - k) * (ring ? 3 : 5))
      if (x.end > x.at && b < BANDS && x.state !== 2) { const e = Math.min(1, (x.end - t) / ahead), a = x.state === 1 ? Math.max(0, k) : k, held = x.state === 1 ? 1 : 0, w = x.to === undefined ? 0 : (a - k) / Math.max(1e-4, (x.end - x.at) / ahead), l0 = x.lane + ((x.to ?? x.lane) - x.lane) * w * w * (3 - 2 * w); if (e > a) { this.span.setXYZW(b, l0, x.to === undefined || e >= 1 && x.end - t > ahead ? l0 + ((x.to ?? x.lane) - l0) * (x.to === undefined ? 0 : 1) : x.to, Math.max(-0.05, a), e); this.bandTint.setXYZW(b++, c.r, c.g, c.b, lost ? -1 : held) } }
      if (x.to !== undefined && x.state < 2 && n < NOTES) this.put(n++, x.to, (x.end - t) / ahead, this.colors[x.to], 0, Math.min(1, (1 - (x.end - t) / ahead) * 5), 0.72)
      if (x.state === 1) { if (n < NOTES) this.put(n++, x.lane, 0, c, x.gold ? 1 : 0, 1, 1.08); continue } if (x.state === 2) continue
      if (x.avoid) { if (h < 16 && k > -0.12) { this.spot(x.lane, _p, k); if (!ring) _p.y = 0.3; _q.setFromAxisAngle(Z, u.uTime.value * 2.4 + x.lane); const s = (ring ? 0.35 + 0.65 * (1 - k) : 1) * 0.33; this.thorns.setMatrixAt(h, _m.compose(_p, _q, _s.setScalar(s))); this.thornTint.setXYZW(h++, BAD.r, BAD.g, BAD.b, 2 + 0.98 * Math.max(0.01, show)) } continue }
      if (n < NOTES && k > -0.14) this.put(n++, x.lane, k, c, lost ? 3 : x.gold ? 1 : 0, show * (k < 0 ? 1 + k * 7 : 1), 1)
    }
    this.pucks.count = n; this.pucks.instanceMatrix.needsUpdate = this.tint.needsUpdate = true; this.thorns.count = h; this.thorns.instanceMatrix.needsUpdate = this.thornTint.needsUpdate = true; (this.bands.geometry as InstancedBufferGeometry).instanceCount = b; this.span.needsUpdate = this.bandTint.needsUpdate = true
  }
  private put(i: number, lane: number, k: number, c: Color, kind: number, show: number, size: number) {
    const ring = this.look === 'ring'; this.spot(lane, _p, k); if (ring) { _q.setFromAxisAngle(_s.set(1, 0, 0), -Math.PI / 2); size *= 0.24 + 0.76 * (1 - k) } else _q.identity()
    if (this.arrows) _q.multiply(_q2.setFromAxisAngle(_s.set(0, 1, 0), this.spin[lane])); else if (ring) _q.multiply(_q2.setFromAxisAngle(_s.set(0, 1, 0), this.u.uAngle.value[lane] - Math.PI / 2)); this.pucks.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(size))); this.tint.setXYZW(i, c.r, c.g, c.b, kind + 0.98 * Math.max(0.01, Math.min(1, show)))
  }
  dispose() { this.group.parent?.remove(this.group); for (const o of this.group.children as Mesh[]) { o.geometry.dispose(); (o.material as Material).dispose() } }
}
const _q2 = new Quaternion()
/** The first note that may still be seen: lists are long, and only a few of them are on the road. */
const from = (l: Live[], t: number) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m].at < t) a = m + 1; else b = m } return a }
function pad(shape: Shape, high: number) { const g = new ExtrudeGeometry(shape, { depth: high * 0.4, bevelEnabled: true, bevelThickness: high * 0.6, bevelSize: 0.05, bevelSegments: 3, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g }
function puck() { const s = new Shape(), w = 0.38, h = 0.145, r = 0.12; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return pad(s, 0.17) }
/** Points ahead, to be turned. */
function arrow() { const s = new Shape(), p: [number, number][] = [[0, -0.36], [0.36, 0], [0.16, 0], [0.16, 0.32], [-0.16, 0.32], [-0.16, 0], [-0.36, 0]]; p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return pad(s, 0.15) }
function thorn() { const a = new OctahedronGeometry(0.8), all: number[] = [], nor: number[] = [], add = (g: BufferGeometry) => { g = g.index ? g.toNonIndexed() : g; all.push(...g.getAttribute('position').array); g.computeVertexNormals(); nor.push(...g.getAttribute('normal').array) }; add(a.clone().scale(1.5, 0.5, 0.5)); add(a.clone().scale(0.5, 1.5, 0.5)); add(a.clone().scale(0.5, 0.5, 1.2)); add(a.clone().scale(1.3, 0.4, 0.4).rotateZ(Math.PI / 4)); add(a.clone().scale(1.3, 0.4, 0.4).rotateZ(-Math.PI / 4)); const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(all, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); return g }
