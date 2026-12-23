// The lanes: a road, a wall down which notes fall, or a ring. Everything on them is drawn in a few calls, with its own light.
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, OctahedronGeometry, PlaneGeometry, Quaternion, ShaderMaterial, Shape, Vector3 } from 'three'
import type { Live, Track } from './rules'

export type RhythmLook = 'road' | 'ring' | 'fall'
export const LOOKS: RhythmLook[] = ['road', 'ring', 'fall']
const LANE = 1, R = 2.7, CORE = 0.42, NOTES = 96, BANDS = 40, BURSTS = 40
const _m = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), Z = new Vector3(0, 0, 1), GOLD = new Color('#ffd23f'), BAD = new Color('#ff2a3c')

const PLACE = /* glsl */`uniform float uRing, uLanes, uFar; uniform float uAngle[5];
  float angleOf(float l) { int i = int(floor(l + 0.5)); return i < 1 ? uAngle[0] : i < 2 ? uAngle[1] : i < 3 ? uAngle[2] : i < 4 ? uAngle[3] : uAngle[4]; }
  // lane (0 is left) and how far ahead, 0..1 of what is seen, to a place on the board
  vec3 placed(float lane, float ahead, float side) {
    if (uRing < 0.5) return vec3(((uLanes - 1.0) * 0.5 - lane) * ${LANE.toFixed(1)} - side, 0.0, ahead * uFar);
    float a = mix(angleOf(floor(lane)), angleOf(ceil(lane)), fract(lane)), r = mix(${R.toFixed(2)}, ${CORE}, ahead); vec2 d = vec2(-cos(a), sin(a)); return vec3(d * r + vec2(d.y, -d.x) * side * mix(1.0, 0.3, ahead), 0.0);
  }`
const BOARD_V = /* glsl */`varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const BOARD_F = /* glsl */`varying vec2 vAt; ${PLACE}
  uniform float uPress[5], uHit[5], uMiss[5]; uniform vec3 uColor[5]; uniform float uBeat, uBeatLen, uPower, uPulse, uTime, uFade, uStreak; uniform vec3 uDark;
  float line(float d, float w) { float f = fwidth(d); return 1.0 - smoothstep(w - f, w + f, abs(d)); }
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 c = vec3(0.0); float a = 0.0; vec3 gold = vec3(1.0, 0.72, 0.18);
    if (uRing < 0.5) {
      float x = uLanes * 0.5 - vAt.x / ${LANE.toFixed(1)}, z = vAt.y, k = z / uFar, l = clamp(floor(x), 0.0, uLanes - 1.0), in1 = step(0.0, x) * step(x, uLanes); int i = int(l); float f = fract(x);
      vec3 tint = i == 0 ? uColor[0] : i == 1 ? uColor[1] : i == 2 ? uColor[2] : i == 3 ? uColor[3] : uColor[4]; float press = i == 0 ? uPress[0] : i == 1 ? uPress[1] : i == 2 ? uPress[2] : i == 3 ? uPress[3] : uPress[4], hit = i == 0 ? uHit[0] : i == 1 ? uHit[1] : i == 2 ? uHit[2] : i == 3 ? uHit[3] : uHit[4], miss = i == 0 ? uMiss[0] : i == 1 ? uMiss[1] : i == 2 ? uMiss[2] : i == 3 ? uMiss[3] : uMiss[4];
      float away = 1.0 - smoothstep(0.55, 1.0, k), near = smoothstep(-0.95, -0.4, z);
      c = mix(uDark * 0.34, uDark * 0.16 + tint * 0.02, abs(f - 0.5) * 1.2); a = 0.86;
      float beat = (z + uBeat * uBeatLen) / uBeatLen, bl = line((fract(beat + 0.5) - 0.5) * uBeatLen, 0.018), bar = 1.0 - step(0.5, abs(mod(floor(beat + 0.5), 4.0))); c += (0.10 + 0.24 * bar) * bl * mix(vec3(1.0), tint, 0.5) * step(0.05, z);
      c += line(f - 0.5 - 0.5 * sign(f - 0.5), 0.014) * mix(vec3(0.5, 0.6, 0.9), tint, 0.5) * 0.35;
      // the lane lights up under a finger, and more when something was hit
      c += tint * press * 0.55 * exp(-max(z, 0.0) * 0.45) + tint * hit * 1.5 * exp(-max(z, 0.0) * 0.8) * (1.0 - abs(f - 0.5) * 1.1); c = mix(c, vec3(0.5, 0.02, 0.05), miss * 0.5 * exp(-max(z, 0.0) * 0.7));
      // where notes are hit
      vec2 q = vec2(f - 0.5, z * 0.9); vec2 b = abs(q) - vec2(0.3, 0.13); float d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.11; c += (line(d, 0.022) * (0.9 + uPulse * 0.9 + press * 1.6) + exp(-max(d, 0.0) * 13.0) * (0.10 + press * 0.55 + uPulse * 0.12)) * tint; c += smoothstep(0.02, -0.06, d) * tint * (0.06 + press * 0.7 + hit * 1.6);
      c += line(z, 0.012) * 0.35;
      float edge = min(x, uLanes - x), rail = exp(-abs(edge) * 26.0) * 1.0 + exp(-abs(edge) * 5.0) * 0.12, flow = 0.55 + 0.45 * sin(z * 2.2 + uBeat * 6.283); vec3 rim = mix(mix(uColor[0], vec3(1.0), 0.15), gold * 1.3, uPower); c += rim * rail * (0.75 + uStreak * 0.5 + uPower * flow * 1.4 + uPulse * 0.35);
      c += gold * uPower * 0.10 * (0.6 + 0.4 * sin(z * 5.0 + x * 9.0 - uTime * 9.0)) + gold * uPower * step(0.985, hash(floor(x * 9.0) + floor(z * 5.0 + uTime * 14.0) * 17.0)) * 0.5;
      a *= in1 * away * near; c *= in1 * away * near; a = max(a, 0.0);
      c += rim * exp(-max(-edge, 0.0) * 7.0) * (1.0 - in1) * 0.10 * away * near;
    } else {
      float r = length(vAt), g = r / ${R.toFixed(2)}; vec2 dir = vAt / max(r, 1e-3); a = smoothstep(${(R + 0.75).toFixed(2)}, ${(R - 0.1).toFixed(2)}, r) * 0.72; c = uDark * (0.16 + 0.22 * g * g);
      float wave = log(max(r, 0.05)) * 2.2 - uBeat * 0.5; c += vec3(0.6, 0.7, 1.0) * line((fract(wave) - 0.5) / 2.2 * r, 0.012) * 0.10 * smoothstep(0.35, 1.5, r) * step(r, ${R.toFixed(2)}); c += mix(uColor[0], gold, uPower) * (line(r - ${R.toFixed(2)}, 0.022) * (0.8 + uPulse * 0.8 + uPower) + exp(-abs(r - ${R.toFixed(2)}) * 9.0) * (0.10 + 0.12 * uPulse + 0.3 * uPower));
      for (int i = 0; i < 5; i++) {
        if (float(i) >= uLanes) break; vec2 e = vec2(-cos(uAngle[i]), sin(uAngle[i])); float along = dot(vAt, e), off = dot(vAt, vec2(e.y, -e.x)), w = mix(0.12, 0.44, clamp(along / ${R.toFixed(2)}, 0.0, 1.0)), on = step(0.3, along) * step(along, ${R.toFixed(2)});
        c += uColor[i] * on * (line(abs(off) - w, 0.010) * 0.42 + smoothstep(w, 0.0, abs(off)) * (0.05 + uPress[i] * 0.4 * along / ${R.toFixed(2)} + uHit[i] * 0.9 * along / ${R.toFixed(2)})) + vec3(0.6, 0.02, 0.05) * on * uMiss[i] * smoothstep(w, 0.0, abs(off)) * 0.6;
        float d = length(vAt - e * ${R.toFixed(2)}); c += uColor[i] * (line(d - 0.42, 0.024) * (1.0 + uPulse * 0.8 + uPress[i] * 1.5) + smoothstep(0.42, 0.1, d) * (0.10 + uPress[i] * 0.8 + uHit[i] * 1.6)); if (d < 0.46) a = max(a, 0.9);
      }
      float mid = exp(-r * 3.4); c += mix(uColor[1], gold, uPower) * mid * (0.7 + 0.5 * uPulse);
    }
    gl_FragColor = vec4(c * uFade, a * uFade);
  }`
const PUCK_V = /* glsl */`attribute vec4 aTint; varying vec3 vN, vP, vE; varying vec4 vTint; void main() { vTint = aTint; vP = position; mat4 m = modelViewMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 e = m * vec4(position, 1.0); vE = -e.xyz; gl_Position = projectionMatrix * e; }`
const PUCK_F = /* glsl */`varying vec3 vN, vP, vE; varying vec4 vTint; uniform float uFade, uTime;
  void main() {
    // aTint.w: whole part 0 plain, 1 gold, 2 to avoid, 3 dim; the fraction fades it in
    float kind = floor(vTint.w), in1 = fract(vTint.w) * 1.02; vec3 n = normalize(vN), e = normalize(vE); float rim = pow(1.0 - max(dot(n, e), 0.0), 2.0), up = max(dot(n, normalize(vec3(0.2, 0.9, 0.5))), 0.0); vec3 t = vTint.rgb, c;
    if (kind == 2.0) { float beat = 0.6 + 0.4 * sin(uTime * 11.0); c = vec3(0.03, 0.0, 0.01) + t * (rim * 2.4 * beat + up * 0.16) + vec3(0.25) * pow(up, 12.0); }
    else { float r = max(abs(vP.x) * 2.35, abs(vP.z) * 5.2), core = smoothstep(0.62, 0.30, r) * step(0.05, vP.y), ring = smoothstep(0.62, 0.72, r) * smoothstep(1.02, 0.9, r) * step(0.05, vP.y); c = t * (0.30 + 0.55 * up) + t * rim * 0.5 + vec3(1.0) * pow(up, 24.0) * 0.4; c = mix(c, vec3(1.0) * 1.25 + t * 0.5, core); c += t * ring * 0.9;
      if (kind == 1.0) { float s = 0.5 + 0.5 * sin(uTime * 7.0 + vP.x * 14.0); c += vec3(1.0, 0.6, 0.12) * (0.35 + 0.6 * s * s) * (1.0 - core * 0.6); } if (kind == 3.0) c *= 0.28; }
    gl_FragColor = vec4(c, in1 * uFade);
  }`
const BAND_V = /* glsl */`attribute vec4 aSpan; attribute vec4 aTint; varying vec2 vUv; varying vec4 vTint; ${PLACE}
  // aSpan: from lane, to lane, beginning and end ahead
  void main() { vUv = uv; vTint = aTint; float k = uv.y, l = mix(aSpan.x, aSpan.y, smoothstep(0.0, 1.0, k)); vec3 p = placed(l, mix(aSpan.z, aSpan.w, k), (uv.x - 0.5) * 0.42); if (uRing < 0.5) p.y = 0.05; else p.z = -0.03; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`
const BAND_F = /* glsl */`varying vec2 vUv; varying vec4 vTint; uniform float uFade, uTime; void main() { float s = min(1.0, abs(vUv.x - 0.5) * 2.0), held = vTint.w, edge = smoothstep(0.72, 0.9, s) * smoothstep(1.0, 0.94, s); if (held < 0.0) { gl_FragColor = vec4(vTint.rgb * 0.16, 0.45 * uFade); return; } float run = 0.5 + 0.5 * sin(vUv.y * 26.0 - uTime * 16.0); vec3 c = vTint.rgb * (0.30 + edge * 1.1 + held * (0.7 + 0.8 * run) * (1.0 - s)) + vec3(1.0) * held * pow(1.0 - s, 4.0) * 0.8; gl_FragColor = vec4(c, (0.55 + 0.4 * max(edge, held)) * uFade); }`
const BURST_V = /* glsl */`attribute vec4 aAt; attribute vec4 aTint; varying vec2 vUv; varying vec4 vTint; varying float vKind; void main() { vUv = uv * 2.0 - 1.0; vTint = aTint; vKind = aAt.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt.xyz + position * (vKind < 0.5 ? 1.9 : vKind < 1.5 ? 2.5 : 1.4), 1.0); }`
const BURST_F = /* glsl */`varying vec2 vUv; varying vec4 vTint; varying float vKind; float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float t = vTint.w; if (t >= 1.0) discard; float r = length(vUv), out1 = 1.0 - pow(1.0 - t, 3.0), a = 0.0; vec3 c = vTint.rgb;
    if (vKind > 1.5) { a = smoothstep(0.12, 0.0, abs(r - out1 * 0.8)) * (1.0 - t) * 0.5; } else {
      a += smoothstep(0.10 * (1.0 - t) + 0.015, 0.0, abs(r - out1 * 0.72)) * (1.0 - t) * 0.9; a += exp(-r * (5.0 + t * 12.0)) * (1.0 - t) * (1.0 - t) * 2.2;
      float g = atan(vUv.y, vUv.x), n = floor((g + 3.14159) / 6.28318 * 13.0), h = hash(n * 7.3 + floor(vTint.r * 91.0)), c0 = (n + 0.5) / 13.0 * 6.28318 - 3.14159, w = abs(g - c0) * r, d = r - out1 * (0.45 + 0.5 * h); a += smoothstep(0.035 * (1.0 - t), 0.0, w) * smoothstep(0.16, 0.0, abs(d)) * (1.0 - t) * 1.6;
      a += exp(-abs(vUv.x) * 16.0) * smoothstep(-0.05, 0.1, vUv.y) * smoothstep(1.0, 0.0, vUv.y) * pow(1.0 - t, 3.0) * 1.1; }
    a *= smoothstep(1.0, 0.85, r); c = mix(c, vec3(1.0), clamp(a * 0.45, 0.0, 0.7)); gl_FragColor = vec4(c * a * 1.5, 1.0);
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
    this.u = { uRing: { value: ring ? 1 : 0 }, uLanes: { value: lanes }, uFar: { value: far }, uAngle: { value: five(a) }, uPress: { value: [0, 0, 0, 0, 0] }, uHit: { value: [0, 0, 0, 0, 0] }, uMiss: { value: [0, 0, 0, 0, 0] }, uColor: { value: five(this.colors) }, uDark: { value: new Color(dark) }, uBeat: { value: 0 }, uBeatLen: { value: 4 }, uPower: { value: 0 }, uPulse: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uStreak: { value: 0 } }
    const mat = (vertexShader: string, fragmentShader: string, o = {}) => new ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, ...o }), add = (m: Mesh, order: number) => { m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; this.group.add(m); return m }
    const flat = ring ? new PlaneGeometry(8, 8) : new PlaneGeometry(lanes * LANE + 1.6, far + 1).translate(0, far / 2 - 0.5, 0), board = add(new Mesh(flat, mat(BOARD_V, BOARD_F)), 20); board.name = 'shade'; if (!ring) { board.rotation.x = Math.PI / 2 }
    this.pucks = new InstancedMesh(arrows ? arrow() : puck(), mat(PUCK_V, PUCK_F, { depthTest: false }), NOTES); this.tint = new InstancedBufferAttribute(new Float32Array(NOTES * 4), 4).setUsage(DynamicDrawUsage); this.pucks.geometry.setAttribute('aTint', this.tint); add(this.pucks, 23)
    this.thorns = new InstancedMesh(thorn(), mat(PUCK_V, PUCK_F, { depthTest: true, depthWrite: true }), 16); this.thornTint = new InstancedBufferAttribute(new Float32Array(64), 4).setUsage(DynamicDrawUsage); this.thorns.geometry.setAttribute('aTint', this.thornTint); add(this.thorns, 22)
    const many = (g: BufferGeometry, n: number) => { const x = new InstancedBufferGeometry(); x.index = g.index; for (const k of ['position', 'uv']) x.setAttribute(k, g.getAttribute(k)); x.instanceCount = 0; const a1 = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage), a2 = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage); return [x, a1, a2] as const }
    { const [x, a1, a2] = many(new PlaneGeometry(1, 1, 1, 14), BANDS); x.setAttribute('aSpan', this.span = a1); x.setAttribute('aTint', this.bandTint = a2); this.bands = add(new Mesh(x, mat(BAND_V, BAND_F)), 21) }
    { const [x, a1, a2] = many(new PlaneGeometry(1, 1).rotateY(Math.PI), BURSTS); x.setAttribute('aAt', this.burstAt = a1); x.setAttribute('aTint', this.burstTint = a2); a2.array.fill(1); x.instanceCount = BURSTS; this.bursts = add(new Mesh(x, mat(BURST_V, BURST_F, { blending: AdditiveBlending, depthTest: false })), 24) }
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
  dispose() { this.group.parent?.remove(this.group); for (const o of this.group.children as Mesh[]) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose() } }
}
const _q2 = new Quaternion()
/** The first note that may still be seen: lists are long, and only a few of them are on the road. */
const from = (l: Live[], t: number) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m].at < t) a = m + 1; else b = m } return a }
function pad(shape: Shape, high: number) { const g = new ExtrudeGeometry(shape, { depth: high * 0.4, bevelEnabled: true, bevelThickness: high * 0.6, bevelSize: 0.05, bevelSegments: 3, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g }
function puck() { const s = new Shape(), w = 0.38, h = 0.145, r = 0.12; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return pad(s, 0.17) }
/** Points ahead, to be turned. */
function arrow() { const s = new Shape(), p: [number, number][] = [[0, -0.36], [0.36, 0], [0.16, 0], [0.16, 0.32], [-0.16, 0.32], [-0.16, 0], [-0.36, 0]]; p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return pad(s, 0.15) }
function thorn() { const a = new OctahedronGeometry(0.8), all: number[] = [], nor: number[] = [], add = (g: BufferGeometry) => { g = g.index ? g.toNonIndexed() : g; all.push(...g.getAttribute('position').array); g.computeVertexNormals(); nor.push(...g.getAttribute('normal').array) }; add(a.clone().scale(1.5, 0.5, 0.5)); add(a.clone().scale(0.5, 1.5, 0.5)); add(a.clone().scale(0.5, 0.5, 1.2)); add(a.clone().scale(1.3, 0.4, 0.4).rotateZ(Math.PI / 4)); add(a.clone().scale(1.3, 0.4, 0.4).rotateZ(-Math.PI / 4)); const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(all, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); return g }
