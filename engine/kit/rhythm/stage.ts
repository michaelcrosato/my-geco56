// A stage that is there when the game builds none: a sky in the colours of the song, a floor that glows in time, a skyline that plays the notes, beams of light, and places for dancers.
import { AdditiveBlending, BackSide, BoxGeometry, CircleGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import type { Game } from '../../game'
import type { Lamp } from '../../render/renderer'
import type { Song, SongNote } from '../../audio/songs'

const BARS = 44, _m = new Matrix4()
const DOME = /* glsl */`varying vec3 vP; uniform vec3 uA, uB, uDark; uniform float uPulse, uLevel, uTime, uPower;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main() { vec3 d = normalize(vP); float h = d.y, side = d.x; vec3 c = mix(uDark * 0.75, uDark * 0.22, smoothstep(0.0, 0.75, h));
    c += uA * 0.34 * exp(-abs(h - 0.02) * 6.5) * (0.65 + 0.5 * uLevel) + uB * 0.16 * exp(-abs(h - 0.20) * 5.0) * (0.5 + 0.5 * sin(side * 2.6 + uTime * 0.12));
    float curtain = pow(0.5 + 0.5 * sin(side * 9.0 + sin(h * 7.0 + uTime * 0.35) * 1.6 + uTime * 0.2), 5.0); c += mix(uA, uB, 0.5 + 0.5 * sin(side * 4.0)) * curtain * smoothstep(0.08, 0.3, h) * smoothstep(0.85, 0.3, h) * (0.10 + 0.22 * uLevel + 0.25 * uPower);
    vec3 q = floor(d * 150.0); float s = step(0.9972, hash(q)); c += vec3(0.9, 0.95, 1.0) * s * smoothstep(0.06, 0.35, h) * (0.35 + 0.65 * abs(sin(uTime * 1.3 + hash(q + 3.0) * 40.0)));
    // the moon behind it all, which breathes with the beat
    vec2 m = vec2(side, h - 0.185) / max(d.z, 0.001); float r = length(m), disc = smoothstep(0.205, 0.198, r) * step(0.0, d.z), cut = smoothstep(0.0, 0.012, abs(fract(h * 26.0 - uTime * 0.05) - 0.5) - clamp((0.22 - h) * 2.0, 0.0, 0.42)); c = mix(c, mix(uB, uA, clamp((0.34 - h) * 3.2, 0.0, 1.0)) * (0.85 + 0.25 * uPulse), disc * cut); c += mix(uA, uB, 0.3) * exp(-max(r - 0.2, 0.0) * 8.0) * step(0.0, d.z) * (0.12 + 0.10 * uPulse) * (1.0 - disc);
    gl_FragColor = vec4(c, 1.0); }`
const FLOOR = /* glsl */`varying vec3 vP; uniform vec3 uA, uB, uDark; uniform float uPulse, uLevel, uTime, uBeat, uPower; float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  void main() { vec2 p = vP.xy; float r = length(p); vec2 t = p / 1.6, i = floor(t), f = abs(fract(t) - 0.5); float gap = smoothstep(0.5, 0.465, max(f.x, f.y)), beat = floor(uBeat), h = hash(i + mod(beat, 32.0) * 3.1), on = step(0.80 - 0.18 * uLevel - 0.15 * uPower, h) * exp(-fract(uBeat) * 2.2), wave = exp(-abs(r - fract(uBeat * 0.25) * 34.0) * 0.9);
    vec3 c = uDark * 0.10 * (0.5 + gap); c += mix(uA, uB, step(0.5, hash(i + 7.0))) * gap * (on * (0.10 + 0.24 * uLevel) + 0.015 + wave * 0.10 * uLevel); c += mix(uA, uB, 0.4) * (1.0 - gap) * 0.05; c *= smoothstep(34.0, 12.0, r); gl_FragColor = vec4(c, smoothstep(36.0, 24.0, r)); }`
const PASS = /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const BAR_V = /* glsl */`attribute vec2 aKind; varying vec3 vP; varying vec2 vKind; varying vec3 vN; void main() { vP = position; vKind = aKind; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`
const BAR_F = /* glsl */`varying vec3 vP, vN; varying vec2 vKind; uniform vec3 uA, uB, uDark; uniform float uPower; void main() { float y = vP.y + 0.5; vec3 t = mix(uA, uB, vKind.x); float seg = step(0.22, fract(y * 14.0)), front = max(-vN.z, 0.0); vec3 c = uDark * 0.10 + t * seg * (0.10 + 0.95 * vKind.y) * (0.25 + 0.75 * front) * (0.35 + y * 0.9) + t * smoothstep(0.95, 1.0, y) * (0.5 + vKind.y); gl_FragColor = vec4(c, 1.0); }`
const BEAM_F = /* glsl */`varying vec3 vP; varying float vF; uniform vec3 uC; uniform float uOn; void main() { float y = clamp((vP.y + 11.0) / 22.0, 0.0, 1.0); gl_FragColor = vec4(uC * uOn * pow(clamp(vF, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.3, y) * (0.25 + 0.75 * y) * smoothstep(1.0, 0.72, y) * 0.42, 1.0); }`
const BEAM_V = /* glsl */`varying vec3 vP; varying float vF; void main() { vP = position; vec4 e = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vF = clamp(abs(dot(n, normalize(-e.xyz))), 0.0, 1.0); gl_Position = projectionMatrix * e; }`

export class LightStage {
  readonly group = new Group(); private u: Record<string, { value: any }>; private bars: InstancedMesh; private kinds: InstancedBufferAttribute; private high = new Float32Array(BARS); private beams: { m: Mesh; at: number; u: any }[] = []; private lamps: Lamp[] = []; private i = 0; private notes: SongNote[]
  constructor(readonly g: Game, readonly song: Song, two: boolean) {
    const [a, b, dark] = song.colors.map((c) => new Color(c)), u = this.u = { uA: { value: a }, uB: { value: b }, uDark: { value: dark }, uPulse: { value: 0 }, uLevel: { value: 0.5 }, uTime: { value: 0 }, uBeat: { value: 0 }, uPower: { value: 0 } }, mat = (v: string, f: string, o = {}) => new ShaderMaterial({ uniforms: u, vertexShader: v, fragmentShader: f, toneMapped: false, ...o })
    const dome = new Mesh(new SphereGeometry(180, 48, 24), mat(PASS, DOME, { side: BackSide })); dome.renderOrder = -5; dome.position.y = -6; dome.frustumCulled = false
    const floor = new Mesh(new CircleGeometry(36, 48), mat(PASS, FLOOR, { transparent: true })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 10); floor.renderOrder = -4
    this.bars = new InstancedMesh(new BoxGeometry(1, 1, 1), mat(BAR_V, BAR_F), BARS); this.kinds = new InstancedBufferAttribute(new Float32Array(BARS * 2), 2); this.bars.geometry.setAttribute('aKind', this.kinds); this.bars.frustumCulled = false; this.group.add(dome, floor, this.bars)
    for (let i = 0; i < 6; i++) { const col = { value: (i % 2 ? b : a).clone() }, on = { value: 0 }, m = new Mesh(new ConeGeometry(2.6, 22, 20, 1, true), new ShaderMaterial({ uniforms: { uC: col, uOn: on }, vertexShader: BEAM_V, fragmentShader: BEAM_F, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false })); const pivot = new Group(); pivot.position.set((i - 2.5) * 6.4, 21, 21); m.position.y = -11; pivot.add(m); m.renderOrder = 5; this.group.add(pivot); this.beams.push({ m: pivot as any, at: i, u: on }) }
    for (const o of this.group.children) o.name = 'shade'; g.scene.add(this.group); g.sky?.({ indoor: '#' + dark.clone().lerp(a, 0.25).multiplyScalar(0.8).getHexString() }); g.plane?.({ size: 90, pos: [0, -0.02, 0], tag: 'stage' }) && (g.find('stage')._ob.visible = false)
    if (g.light) { this.lamps.push(g.light({ pos: [7, 7, 1], color: song.colors[0], power: 5, range: 34 }), g.light({ pos: [-7, 7, 1], color: song.colors[1], power: 5, range: 34 }), g.light({ pos: [0, 9, -4], color: '#fff3e2', power: two ? 5 : 4.2, range: 30 })) }
    this.notes = song.notes().filter((n) => n.role !== 'pad' && n.role !== 'drone')
  }
  frame(dt: number, beat: number, level: number, pulse: number, power: boolean) {
    const u = this.u; u.uTime.value += dt; u.uBeat.value = Math.max(0, beat); u.uPulse.value = pulse; u.uLevel.value += (level - u.uLevel.value) * Math.min(1, dt * 1.6); u.uPower.value += ((power ? 1 : 0) - u.uPower.value) * Math.min(1, dt * 5); const L = u.uLevel.value
    if (this.i && this.notes[this.i - 1].t > beat + 1) this.i = 0; while (this.i < this.notes.length && this.notes[this.i].t <= beat) { const n = this.notes[this.i++]; if (n.t < beat - 1) continue; if (!n.p) { for (let k = 0; k < BARS; k++) this.high[k] = Math.min(1, this.high[k] + n.v * 0.24 * Math.exp(-Math.abs(k - BARS / 2) / 9)); continue } const k = Math.max(0, Math.min(BARS - 1, Math.round((n.p - 33) / 60 * (BARS - 1)))); for (const [d, v] of [[0, 1], [1, 0.55], [-1, 0.55], [2, 0.2], [-2, 0.2]]) if (k + d >= 0 && k + d < BARS) this.high[k + d] = Math.min(1.15, this.high[k + d] + n.v * v * 0.85) }
    for (let k = 0; k < BARS; k++) { this.high[k] *= Math.exp(-dt * 3.6); const a = (k / (BARS - 1) - 0.5) * 2.5, r = 25, h = 1.2 + 1.6 * Math.abs(Math.sin(k * 2.4)) + this.high[k] * 7.5 * (0.55 + 0.6 * L); _m.makeRotationY(-a).setPosition(-Math.sin(a) * r, h / 2 - 0.1, 6 + Math.cos(a) * r); _m.scale(S.set(1.05, h, 0.8)); this.bars.setMatrixAt(k, _m); this.kinds.setXY(k, k / (BARS - 1), Math.min(1, this.high[k])) } this.bars.instanceMatrix.needsUpdate = this.kinds.needsUpdate = true
    for (const { m, at, u: on } of this.beams) { const side = at - 2.5, w = beat * Math.PI / 8; m.rotation.z = Math.sin(w + at * 1.1) * 0.42 - side * 0.07; m.rotation.x = 0.35 + Math.cos(w * 0.5 + at) * 0.22; on.value = Math.max(0, L - 0.38) * 1.6 * (0.55 + 0.45 * pulse) + u.uPower.value * 0.6 }
    this.lamps.forEach((l, i) => { l.power = (i < 2 ? 3 + 5 * L : 3.6) * (0.8 + 0.35 * pulse) })
  }
}
const S = new Vector3()
