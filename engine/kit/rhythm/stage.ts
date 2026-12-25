// A stage that is there when the game builds none: a sky in the colours of the song, a floor that glows in time, a skyline that plays the notes, beams of light, and places for dancers.
import { AdditiveBlending, BackSide, BoxGeometry, CircleGeometry, Color, ConeGeometry, DoubleSide, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Lamp } from '../../render/renderer'
import type { Song, SongNote } from '../../audio/songs'
import { Shader, type ShaderOptions } from '../../gpu/shader'

const BARS = 44, BEAMS = 6, _m = new Matrix4(), _e = new Euler(), S = new Vector3()
const FLAT = /* wgsl */`#include object, maths
struct In { position: vec3f, slot: u32 }
struct Vary { p: vec3f }
@vertex fn corner(in: In) -> Vary { return Vary(g.viewProj * vec4f(place(thing(in.slot), in.position), 1), in.position); }
`
const DOME = /* wgsl */`${FLAT}
fn star(cell: vec3f) -> f32 { let p = fract(cell * 0.3183099 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let d = normalize(v.p); let h = d.y; let side = d.x; let t = m.uTime; var c = mix(m.uDark * 0.75, m.uDark * 0.22, smoothstep(0.0, 0.75, h));
  c += m.uA * 0.34 * exp(-abs(h - 0.02) * 6.5) * (0.65 + 0.5 * m.uLevel) + m.uB * 0.16 * exp(-abs(h - 0.20) * 5.0) * (0.5 + 0.5 * sin(side * 2.6 + t * 0.12));
  let curtain = pow5(0.5 + 0.5 * sin(side * 9.0 + sin(h * 7.0 + t * 0.35) * 1.6 + t * 0.2)); c += mix(m.uA, m.uB, 0.5 + 0.5 * sin(side * 4.0)) * curtain * smoothstep(0.08, 0.3, h) * smoothstep(0.85, 0.3, h) * (0.10 + 0.22 * m.uLevel + 0.25 * m.uPower);
  let q = floor(d * 150.0); c += vec3f(0.9, 0.95, 1.0) * step(0.9972, star(q)) * smoothstep(0.06, 0.35, h) * (0.35 + 0.65 * abs(sin(t * 1.3 + star(q + 3.0) * 40.0)));
  // the moon behind it all, which breathes with the beat
  let ahead = step(0.0, d.z); let r = length(vec2f(side, h - 0.185) / max(d.z, 0.001)); let disc = smoothstep(0.205, 0.198, r) * ahead; let cut = smoothstep(0.0, 0.012, abs(fract(h * 26.0 - t * 0.05) - 0.5) - clamp((0.22 - h) * 2.0, 0.0, 0.42));
  c = mix(c, mix(m.uB, m.uA, saturate((0.34 - h) * 3.2)) * (0.85 + 0.25 * m.uPulse), disc * cut); c += mix(m.uA, m.uB, 0.3) * exp(-max(r - 0.2, 0.0) * 8.0) * ahead * (0.12 + 0.10 * m.uPulse) * (1.0 - disc);
  return vec4f(c, 1);
}`
const FLOOR = /* wgsl */`${FLAT}
fn chance(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(12.99, 78.23))) * 43758.5); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.p.xy); let t = v.p.xy / 1.6; let tile = floor(t); let f = abs(fract(t) - 0.5); let gap = smoothstep(0.5, 0.465, max(f.x, f.y));
  let on = step(0.80 - 0.18 * m.uLevel - 0.15 * m.uPower, chance(tile + wrap(floor(m.uBeat), 32.0) * 3.1)) * exp(-fract(m.uBeat) * 2.2); let wave = exp(-abs(r - fract(m.uBeat * 0.25) * 34.0) * 0.9);
  let c = m.uDark * 0.10 * (0.5 + gap) + mix(m.uA, m.uB, step(0.5, chance(tile + 7.0))) * gap * (on * (0.10 + 0.24 * m.uLevel) + 0.015 + wave * 0.10 * m.uLevel) + mix(m.uA, m.uB, 0.4) * (1.0 - gap) * 0.05; return vec4f(c * smoothstep(34.0, 12.0, r), smoothstep(36.0, 24.0, r));
}`
const BAR = /* wgsl */`#include object, maths
struct In { position: vec3f, normal: vec3f, im0: vec4f, im1: vec4f, im2: vec4f, im3: vec4f, aKind: vec2f, slot: u32 }
struct Vary { y: f32, front: f32, @flat kind: vec2f }
@vertex fn corner(in: In) -> Vary { let M = mat4x4f(in.im0, in.im1, in.im2, in.im3); return Vary(g.viewProj * vec4f(place(thing(in.slot), (M * vec4f(in.position, 1)).xyz), 1), in.position.y + 0.5, max(-normalize((M * vec4f(in.normal, 0)).xyz).z, 0.0), in.aKind); }
@fragment fn paint(v: Vary) -> @location(0) vec4f { let t = mix(m.uA, m.uB, v.kind.x); return vec4f(m.uDark * 0.10 + t * step(0.22, fract(v.y * 14.0)) * (0.10 + 0.95 * v.kind.y) * (0.25 + 0.75 * v.front) * (0.35 + v.y * 0.9) + t * smoothstep(0.95, 1.0, v.y) * (0.5 + v.kind.y), 1); }`
const BEAM = /* wgsl */`#include object, maths
struct In { position: vec3f, normal: vec3f, im0: vec4f, im1: vec4f, im2: vec4f, im3: vec4f, instanceColor: vec3f, slot: u32 }
struct Vary { y: f32, facing: f32, @flat color: vec3f }
@vertex fn corner(in: In) -> Vary {
  let M = mat4x4f(in.im0, in.im1, in.im2, in.im3); let o = thing(in.slot); let at = place(o, (M * vec4f(in.position, 1)).xyz); let n = normalize(aim(o, (M * vec4f(in.normal, 0)).xyz));
  return Vary(select(vec4f(2, 2, 2, 1), g.viewProj * vec4f(at, 1), m.uOn > 0.002), 1.0 + in.position.y / 22.0, abs(dot(n, normalize(g.eye - at))), in.instanceColor * m.uOn);
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { return vec4f(v.color * pow(saturate(v.facing), 1.6) * smoothstep(0.0, 0.3, v.y) * (0.25 + 0.75 * v.y) * smoothstep(1.0, 0.72, v.y) * 0.42, 1); }`

export class LightStage {
  readonly group = new Group(); private u: Record<string, { value: any }>; private bars: InstancedMesh; private kinds: InstancedBufferAttribute; private high = new Float32Array(BARS); private beams: InstancedMesh; private lamps: Lamp[] = []; private i = 0; private notes: SongNote[]
  constructor(readonly g: Game, readonly song: Song, two: boolean) {
    const [a, b, dark] = song.colors.map((c) => new Color(c)), u = this.u = { uA: { value: a }, uB: { value: b }, uDark: { value: dark }, uPulse: { value: 0 }, uLevel: { value: 0.5 }, uTime: { value: 0 }, uBeat: { value: 0 }, uPower: { value: 0 }, uOn: { value: 0 } }, mat = (name: string, code: string, o: Partial<ShaderOptions> = {}) => new Shader({ name, code, uniforms: u, ...o })
    const dome = new Mesh(new SphereGeometry(180, 48, 24), mat('song sky', DOME, { side: BackSide })); dome.renderOrder = 5 /* what stands before it hides it */; dome.position.y = -6; dome.frustumCulled = false
    const floor = new Mesh(new CircleGeometry(36, 48), mat('song floor', FLOOR, { transparent: true })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 10); floor.renderOrder = -4
    this.bars = new InstancedMesh(new BoxGeometry(1, 1, 1), mat('song bars', BAR), BARS); this.kinds = new InstancedBufferAttribute(new Float32Array(BARS * 2), 2); this.bars.geometry.setAttribute('aKind', this.kinds); this.bars.frustumCulled = false; this.group.add(dome, floor, this.bars)
    this.beams = new InstancedMesh(new ConeGeometry(2.6, 22, 20, 1, true).translate(0, -11, 0), mat('song beams', BEAM, { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }), BEAMS); this.beams.renderOrder = 5; this.beams.frustumCulled = false; for (let i = 0; i < BEAMS; i++) this.beams.setColorAt(i, i % 2 ? b : a); this.group.add(this.beams)
    for (const o of this.group.children) o.name = 'shade'; g.scene.add(this.group); g.sky?.({ indoor: '#' + dark.clone().lerp(a, 0.25).multiplyScalar(0.8).getHexString() }); g.plane?.({ size: 90, pos: [0, -0.02, 0], tag: 'stage' }) && (g.find('stage')._ob.visible = false)
    if (g.light) { this.lamps.push(g.light({ pos: [7, 7, 1], color: song.colors[0], power: 5, range: 34 }), g.light({ pos: [-7, 7, 1], color: song.colors[1], power: 5, range: 34 }), g.light({ pos: [0, 9, -4], color: '#fff3e2', power: two ? 5 : 4.2, range: 30 })) }
    this.notes = song.notes().filter((n) => n.role !== 'pad' && n.role !== 'drone')
  }
  frame(dt: number, beat: number, level: number, pulse: number, power: boolean) {
    const u = this.u; u.uTime.value += dt; u.uBeat.value = Math.max(0, beat); u.uPulse.value = pulse; u.uLevel.value += (level - u.uLevel.value) * Math.min(1, dt * 1.6); u.uPower.value += ((power ? 1 : 0) - u.uPower.value) * Math.min(1, dt * 5); const L = u.uLevel.value
    if (this.i && this.notes[this.i - 1].t > beat + 1) this.i = 0; while (this.i < this.notes.length && this.notes[this.i].t <= beat) { const n = this.notes[this.i++]; if (n.t < beat - 1) continue; if (!n.p) { for (let k = 0; k < BARS; k++) this.high[k] = Math.min(1, this.high[k] + n.v * 0.24 * Math.exp(-Math.abs(k - BARS / 2) / 9)); continue } const k = Math.max(0, Math.min(BARS - 1, Math.round((n.p - 33) / 60 * (BARS - 1)))); for (const [d, v] of [[0, 1], [1, 0.55], [-1, 0.55], [2, 0.2], [-2, 0.2]]) if (k + d >= 0 && k + d < BARS) this.high[k + d] = Math.min(1.15, this.high[k + d] + n.v * v * 0.85) }
    for (let k = 0; k < BARS; k++) { this.high[k] *= Math.exp(-dt * 3.6); const a = (k / (BARS - 1) - 0.5) * 2.5, r = 25, h = 1.2 + 1.6 * Math.abs(Math.sin(k * 2.4)) + this.high[k] * 7.5 * (0.55 + 0.6 * L); _m.makeRotationY(-a).setPosition(-Math.sin(a) * r, h / 2 - 0.1, 6 + Math.cos(a) * r); _m.scale(S.set(1.05, h, 0.8)); this.bars.setMatrixAt(k, _m); this.kinds.setXY(k, k / (BARS - 1), Math.min(1, this.high[k])) } this.bars.instanceMatrix.needsUpdate = this.kinds.needsUpdate = true
    for (let i = 0; i < BEAMS; i++) { const side = i - 2.5, w = beat * Math.PI / 8; this.beams.setMatrixAt(i, _m.makeRotationFromEuler(_e.set(0.35 + Math.cos(w * 0.5 + i) * 0.22, 0, Math.sin(w + i * 1.1) * 0.42 - side * 0.07)).setPosition(side * 6.4, 21, 21)) } this.beams.instanceMatrix.needsUpdate = true; u.uOn.value = Math.max(0, L - 0.38) * 1.6 * (0.55 + 0.45 * pulse) + u.uPower.value * 0.6
    this.lamps.forEach((l, i) => { l.power = (i < 2 ? 3 + 5 * L : 3.6) * (0.8 + 0.35 * pulse) })
  }
}
