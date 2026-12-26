// What wheels, keels and engines throw up: skid marks, smoke, dust, spray, drift sparks. All vehicles share two draw calls.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector3, type Material } from 'three'
import type { Game } from '../../game'
import { clamp, fxRng, lerp, smooth, toColor } from '../../core/math'
import '../../fx/particles' // its shader part afloat
import type { FxRecipeOptions } from '../../fx/recipe'
import { GLOBALS } from '../../gpu/globals'
import { hook, Shader, type Hook } from '../../gpu/shader'
import type { Lamp } from '../../render/renderer'
import type { Vehicle } from '../vehicle'

/** Colours of the three stages of a drift. */
export const DRIFT_COLORS = ['#49b6ff', '#ff9326', '#d765ff']
const rnd = () => fxRng.next(), rr = (a: number, b: number) => a + (b - a) * fxRng.next()
const PUFF = 0, SPARK = 1, GLOW = 2, DROP = 3
type Kind = 0 | 1 | 2 | 3
const N = 19, _a = new Vector3(), _b = new Vector3(), _u = new Vector3(), _r = new Vector3(), _f = new Vector3(), _v = new Vector3(), _t = new Vector3(), _w = new Vector3()
const LINEAR = new Map<string, Color>(), hue = (c: string) => { let x = LINEAR.get(c); if (!x) LINEAR.set(c, x = toColor(c, new Color())); return x }

/** What the graphics card throws where it can (fx/swarm.ts): crumbs of soft ground, sparks of a drift and of metal, drops. They skip over the road and bounce off whoever is in the way. */
const THROWN: Record<string, FxRecipeOptions> = {
  _wheel_grit: { color: '#b08a62', layers: [{ swarm: 'shard', colors: ['#7a5e40', '#57422c', '#a8845c'], shape: 'disc', r: 0.1, go: 'dir', spread: 0.9, speed: [1, 6], size: 0.028, life: [0.7, 1.8] }] },
  _wheel_drift: { color: '#49b6ff', layers: [{ swarm: 'spark', go: 'dir', spread: 1, speed: [1.2, 6], drag: 1, gravity: 13, size: [0.012, 0.006], life: [0.12, 0.45] }] },
  _wheel_sparks: { color: '#ffc46b', layers: [{ swarm: 'spark', go: 'dir', spread: 1.5, speed: [1, 9], size: [0.015, 0.008], life: [0.2, 0.9] }] },
  _wheel_drops: { color: '#f3fbff', layers: [{ swarm: 'drop', shape: 'disc', r: 0.15, go: 'dir', spread: 0.8, speed: [1, 5], size: 0.024, life: [0.7, 1.2] }] },
}
const SPECKS = /* wgsl */`#include afloat, behind, noise
struct In { position: vec3f, iPos: vec4f, iVel: vec4f, iCol: vec4f, iKind: f32 }
struct Vary {
  q: vec2f, color: vec4f, sun: vec3f, sky: vec3f, air: vec4f, far: f32,
  @flat own: vec3f,  // what it is; a number that turns with it; over how many metres it fades into what is solid
}
@vertex fn corner(in: In) -> Vary {
  var v: Vary; let at = in.iPos.xyz; let size = in.iPos.w; let R = g.toWorld[0].xyz; let U = g.toWorld[1].xyz; let q = in.position.xy; var w: vec3f; v.q = q; v.color = in.iCol; v.own = vec3f(in.iKind, in.iVel.w, max(0.12, size * 0.55));
  if (in.iKind == 1.0) { // a spark is a streak along its way, never thinner than a pixel or two
    let e = (g.view * vec4f(in.iVel.xyz, 0)).xyz; let fast = length(e); let a = normalize(e.xy + 1e-5); let wide = max(size, pixelAt(dot(at - g.eye, g.look))); v.color.a *= size / wide;
    w = at + normalize(in.iVel.xyz + 1e-5) * (q.x * (size + fast * 0.013)) + (U * a.x - R * a.y) * (q.y * wide);
  } else { let k = turn(in.iVel.w) * q * size; w = at + R * k.x + U * k.y; }
  v.clip = g.viewProj * vec4f(w, 1); v.far = dot(w - g.eye, g.look); v.air = airAt(at, g.eye);
  if (in.iKind < 0.5 || in.iKind > 2.5) { var ways: mat3x3f; v.sun = g.sunColor * sunOn(w, v.far); v.sky = skyUnder(skyOn(vec3f(0, 1, 0)), w) + lampsOn(at, size, v.clip, v.far, &ways); }
  return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let r = length(v.q); let kind = v.own.x; let gap = saturate((behindDepth(screenUv(v.clip)) - v.far) / v.own.z);
  if (kind > 0.5 && kind < 2.5) { // sparks and glow add their light
    let streak = kind < 1.5; let a = v.color.a * (1.0 - v.air.a) * select(gap, 1.0, streak) * select(pow(max(0.0, 1.0 - r), 2.4), max(0.0, 1.0 - v.q.y * v.q.y) * (1.0 - smoothstep(0.35, 1.0, abs(v.q.x))), streak); return vec4f(select(v.color.rgb * 1.6, v.color.rgb * 7.0 + 1.2 * a * a, streak) * a, 0);
  }
  let drop = kind > 2.5; let s = v.q * select(1.5, 2.6, drop) + v.own.y * 7.0; let k = noise2(s) * 0.6 + noise2(s * 2.3 + 4.0) * 0.4; let edge = select(1.0 - smoothstep(0.15, 1.0, r + (0.5 - k) * 0.75), 1.0 - smoothstep(0.0, 1.0, r + (1.0 - k) * 0.9 - 0.15), drop);
  let a = edge * (1.0 - smoothstep(0.75, 1.0, r)) * v.color.a * gap; if (a < 0.004) { discard; }
  let c = v.color.rgb * (v.sky + v.sun * (0.5 + 0.45 * saturate(v.q.y * 0.5 + k))); return vec4f(mix(c, v.air.rgb, v.air.a) * a, a);
}`
/** A pool of small camera-facing pictures, moved on the processor and drawn at once. */
export class Specks {
  readonly max: number; count = 0; mesh: Mesh
  private d: Float32Array; private pos: InstancedBufferAttribute; private vel: InstancedBufferAttribute; private col: InstancedBufferAttribute; private kind: InstancedBufferAttribute
  constructor(max: number) {
    this.max = max; this.d = new Float32Array(max * N); const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const make = (n: string, s: number) => { const a = new InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); return a }
    this.pos = make('iPos', 4); this.vel = make('iVel', 4); this.col = make('iCol', 4); this.kind = make('iKind', 1); g.instanceCount = 0
    this.mesh = new Mesh(g, new Shader({ name: 'specks', transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { bare: { value: 0 } }, code: SPECKS })); this.mesh.frustumCulled = false; this.mesh.name = 'specks'
  }
  /** Adds one: place, speed, seconds, size at birth and death, colour, strength, kind, weight, drag. */
  add(k: Kind, p: Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c: Color, a: number, weight = 0, drag = 0) {
    if (this.count >= this.max) return; const d = this.d, i = this.count++ * N
    d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = 0; d[i + 7] = life; d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = c.r; d[i + 11] = c.g; d[i + 12] = c.b; d[i + 13] = a; d[i + 14] = k; d[i + 15] = rnd() * 6.28; d[i + 16] = weight; d[i + 17] = drag; d[i + 18] = rr(-0.8, 0.8)
  }
  step(dt: number) {
    const d = this.d, P = this.pos.array, V = this.vel.array, C = this.col.array, K = this.kind.array; let n = this.count
    for (let j = 0; j < n; j++) {
      let i = j * N; d[i + 6] += dt; if (d[i + 6] >= d[i + 7]) { n--; if (j < n) d.copyWithin(i, n * N, n * N + N); j--; continue }
      const f = Math.exp(-d[i + 17] * dt); d[i + 3] *= f; d[i + 4] = d[i + 4] * f - d[i + 16] * dt; d[i + 5] *= f; d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; d[i + 15] += d[i + 18] * dt
      const t = d[i + 6] / d[i + 7], k = d[i + 14], q = j * 4; P[q] = d[i]; P[q + 1] = d[i + 1]; P[q + 2] = d[i + 2]; P[q + 3] = lerp(d[i + 8], d[i + 9], k === PUFF ? Math.sqrt(t) : t); V[q] = d[i + 3]; V[q + 1] = d[i + 4]; V[q + 2] = d[i + 5]; V[q + 3] = d[i + 15]
      C[q] = d[i + 10]; C[q + 1] = d[i + 11]; C[q + 2] = d[i + 12]; C[q + 3] = d[i + 13] * (k === PUFF || k === DROP ? Math.min(1, t * 9) * (1 - t) ** 1.4 : 1 - t * t); K[j] = k
    }
    this.count = n; (this.mesh.geometry as InstancedBufferGeometry).instanceCount = n
    if (n) for (const a of [this.pos, this.vel, this.col, this.kind]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
}
/** aData: -1 to 1 across, how strong it is, when it was made. What is old, or was never made, shrinks to nothing. */
const STRIPS: Hook = {
  name: 'marks', attrs: 'aData: vec3f, aColor: vec3f', vary: 'strip: vec2f', vertex: 'let left = 1.0 - smoothstep(7.0, 14.0, g.time - in.aData.z); v.strip = vec2f(in.aData.x, in.aData.y * left); c = vec4f(in.aColor, 1); if (left <= 0.0) { p = vec3f(0); }',
  surface: 's.alpha = (1.0 - smoothstep(0.72, 1.0, abs(v.strip.x))) * (0.78 + 0.22 * (1.0 - smoothstep(0.1, 0.25, abs(fract(v.strip.x * 1.5) - 0.5)))) * v.strip.y;',
}
/** Marks left on the ground: strips that fade with age, the oldest making way for the newest. They are lit as the ground is, so they stay dark under lamps and do not shine in the shade. */
class Marks {
  mesh: Mesh; private at = 0; private pos: BufferAttribute; private dat: BufferAttribute; private col: BufferAttribute; private lo = Infinity; private hi = -1
  constructor(readonly max: number) {
    const g = new BufferGeometry(), make = (n: string, s: number) => { const a = new BufferAttribute(new Float32Array(max * 4 * s), s); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); return a }, idx = new Uint32Array(max * 6)
    this.pos = make('position', 3); this.dat = make('aData', 3); this.col = make('aColor', 3); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setIndex(new BufferAttribute(idx, 1)); this.dat.array.fill(-1e6)
    this.mesh = new Mesh(g, hook(new MeshStandardMaterial({ name: 'marks', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), STRIPS))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.name = 'marks'; this.mesh.userData.noCollide = true
  }
  add(a0: Vector3, a1: Vector3, b0: Vector3, b1: Vector3, sa: number, sb: number, c: Color, now: number) {
    const i = this.at; this.at = (i + 1) % this.max; const P = this.pos, D = this.dat, C = this.col
    P.setXYZ(i * 4, a0.x, a0.y, a0.z); P.setXYZ(i * 4 + 1, a1.x, a1.y, a1.z); P.setXYZ(i * 4 + 2, b0.x, b0.y, b0.z); P.setXYZ(i * 4 + 3, b1.x, b1.y, b1.z)
    D.setXYZ(i * 4, -1, sa, now); D.setXYZ(i * 4 + 1, 1, sa, now); D.setXYZ(i * 4 + 2, -1, sb, now); D.setXYZ(i * 4 + 3, 1, sb, now); for (let k = 0; k < 4; k++) C.setXYZ(i * 4 + k, c.r, c.g, c.b); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i)
  }
  /** Ranges pile up until the next drawn frame uploads them, so steps without drawing lose nothing. */
  flush() { if (this.hi < 0) return; for (const a of [this.pos, this.dat, this.col]) { if (a.updateRanges.length > 60) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length) } else a.addUpdateRange(this.lo * 4 * a.itemSize, (this.hi - this.lo + 1) * 4 * a.itemSize); a.needsUpdate = true } this.lo = Infinity; this.hi = -1 }
}
interface Strip { l: Vector3; r: Vector3; s: number; on: boolean }

export class WheelFx {
  specks?: Specks; private marks?: Marks; private strips = new WeakMap<Vehicle, Strip[]>(); private due = new WeakMap<Vehicle, number>(); private lamps = new WeakMap<Vehicle, Lamp>()
  constructor(readonly g: Game) { const fx = g.fx?.system; for (const k in THROWN) if (fx && !fx.recipes.has(k)) fx.define(k, THROWN[k], true) }
  /** Has the card throw some. False where it cannot: then a few of our own specks have to do. */
  private toss(name: keyof typeof THROWN, n: number, at: Vector3, dir: Vector3 | undefined, vel: Vector3, color: Color, scale = 1) { return !!this.g.fx?.system.toss(name, n, at, { dir, vel, color, scale, floor: at.y - 0.1 }) }
  dispose() { for (const x of [this.specks, this.marks]) if (x) { x.mesh.removeFromParent(); x.mesh.geometry.dispose(); (x.mesh.material as Material).dispose() } }
  /** Its shaders are made with the scene, not with the first spark. */ ready() {
    const low = this.g.render.quality.name === 'low', mid = this.g.render.quality.name === 'medium'; this.specks ??= new Specks(low ? 260 : mid ? 520 : 900); this.marks ??= new Marks(low ? 500 : 1500)
    if (!this.specks.mesh.parent) this.g.render.pipeline.late.add(this.specks.mesh); if (!this.marks.mesh.parent) this.g.scene.add(this.marks.mesh)
  }
  /** A burst at a place: sparks from a scrape, dust from a landing. */
  burst(kind: 'sparks' | 'dust' | 'spray' | 'charge', at: Vector3, o: { color?: string; n?: number; size?: number; dir?: Vector3; vel?: Vector3 } = {}) {
    this.ready(); const s = this.specks!, n = o.n ?? 12, c = hue(o.color ?? (kind === 'sparks' ? '#ffc46b' : '#c9c2b8')), v = o.vel ?? _v.set(0, 0, 0), d = o.dir, z = o.size ?? 1
    if ((kind === 'sparks' || kind === 'charge') && this.toss('_wheel_sparks', n * 9, at, d ? _t.copy(d).setY(d.y + 0.5).normalize() : undefined, _w.copy(v).multiplyScalar(0.6), c, z)) { if (kind === 'charge') s.add(GLOW, at, v.x, v.y, v.z, 0.22, 1.1 * z, 0.3, c, 1); return }
    if (kind === 'dust' || kind === 'spray') this.toss(kind === 'dust' ? '_wheel_grit' : '_wheel_drops', n * 6, at, d, _w.copy(v).multiplyScalar(0.4), c, z)
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, q = rr(1.5, 6) * z, x = Math.cos(a) * q + (d ? d.x * q * 1.4 : 0), y = rr(0.4, 1) * q + (d ? d.y * q : 0), w = Math.sin(a) * q + (d ? d.z * q * 1.4 : 0)
      if (kind === 'sparks' || kind === 'charge') s.add(SPARK, at, v.x * 0.6 + x, v.y + y, v.z * 0.6 + w, rr(0.18, 0.5), 0.035 * z, 0.01, c, 1, 14, 1.5); else if (kind === 'dust') s.add(PUFF, _b.set(at.x + Math.cos(a) * 0.4 * z, at.y + 0.1, at.z + Math.sin(a) * 0.4 * z), v.x * 0.35 + x * 0.55, rr(0.3, 1.6) * z, v.z * 0.35 + w * 0.55, rr(0.45, 0.95), 0.25 * z, rr(0.9, 1.5) * z, c, 0.5, -0.4, 3); else s.add(DROP, at, v.x * 0.5 + x * 0.6, y * 0.9, v.z * 0.5 + w * 0.6, rr(0.4, 0.8), 0.2 * z, 0.75 * z, c, 0.75, 12, 0.6)
    }
    if (kind === 'charge') s.add(GLOW, at, v.x, v.y, v.z, 0.22, 1.1 * z, 0.3, c, 1)
  }
  /** Flames and the sparks of a drift light the road, and whoever is near: by night, for the sun outshines them. */
  private shine(v: Vehicle, near: number) {
    const fire = v.boosting > 0 && v.rig.exhausts.length > 0, on = near < 60 * 60 && (fire || v.level > 0) && this.g.render.quality.name !== 'low'; let l = this.lamps.get(v); if (l) l.enabled = on; if (!on) return
    if (!l) this.lamps.set(v, l = this.g.light({ on: v, pos: [0, 0.55, -v.half.z - 0.9], range: 7, flicker: 0.4 })); l.power = (fire ? 0.34 : 0.12 + v.level * 0.05) * (1.25 - GLOBALS.gWhite.value); l.color.copy(hue(fire ? '#ff9440' : DRIFT_COLORS[v.level - 1]))
  }
  /** @internal once per drawn frame for each vehicle */
  emit(v: Vehicle, dt: number, def: { mark: string; dust: string | null; rough: number }) {
    const rig = v.rig, ob = v._ob, kind = v.kind; let near = Infinity; for (const r of this.g.render.rigs) near = Math.min(near, r.three.position.distanceToSquared(ob.position)); this.shine(v, near)
    if (near > 90 * 90 || kind === 'heli' || kind === 'ship' || (kind === 'plane' && !v.grounded)) return
    this.ready(); const s = this.specks!, q = ob.quaternion, k = v.scale.x, now = GLOBALS.gTime.value, far = near > 45 * 45, speed = v.speed, fast = Math.abs(speed); _f.set(0, 0, 1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q); _r.crossVectors(_f, _u)
    let strips = this.strips.get(v); const wheels = rig.wheels.length ? rig.wheels : undefined, marks = wheels ? wheels.length : kind === 'tank' || kind === 'board' || kind === 'boat' ? 2 : 0; if (!strips) this.strips.set(v, strips = Array.from({ length: marks }, () => ({ l: new Vector3(), r: new Vector3(), s: 0, on: false })))
    const wet = v.surface === 'water' || kind === 'boat', soft = def.dust !== null && !wet, slip = Math.abs(v.slip), spin = v.spinning > 0, launch = v._rev > 0 && v.held || v.controls.gas > 0.5 && fast < 7 && v._accF > 6, brake = v.controls.brake > 0.5 && speed > 5
    const slide = !v.grounded || wet ? 0 : v.drifting ? 0.85 : spin ? 1 : clamp(smooth(0.2, 0.5, slip) * smooth(4, 10, fast) + (brake ? 0.7 : 0) + (launch ? 0.75 : 0)), dust = hue(def.dust ?? '#d9d9de'), mark = hue(wet ? '#ffffff' : def.mark), n0 = this.due.get(v) ?? 0, due = n0 + dt * 60; this.due.set(v, due % 1); const beats = Math.min(3, Math.floor(due))
    for (let i = 0; i < marks; i++) {
      const w = wheels?.[i], x = w ? w.x : (i ? -1 : 1) * v.half.x * (kind === 'tank' ? 0.8 : kind === 'boat' ? 0.75 : 0.2) / k, z = w ? w.z : kind === 'boat' ? -v.half.z * 0.8 / k : 0, rear = z <= 0.05 || marks < 3, half = (w ? Math.max(0.03, w.r * (kind === 'bike' ? 0.22 : 0.42)) : kind === 'tank' ? 0.24 : kind === 'boat' ? 0.3 : 0.05) * k
      _a.copy(ob.position).addScaledVector(_r, -x * k).addScaledVector(_f, z * k).addScaledVector(_u, (w && !w.lean ? w.drop : 0) + 0.018)
      // tracks and skid marks
      const want = !v.grounded ? 0 : kind === 'boat' ? smooth(5, 16, fast) * 0.55 : wet ? 0 : Math.max(soft && fast > 1 ? 0.42 : 0, slide > 0.12 && (rear || spin || brake) ? slide * (soft ? 0.7 : 0.6) : 0), strip = strips[i], move = _b.copy(v.vel).addScaledVector(_u, -v.vel.dot(_u)), len = move.length(); if (len > 0.5) move.divideScalar(len); else move.copy(_f)
      if (want > 0.02 && !far) {
        const side = _v.crossVectors(move, _u), L = side.x * half, M = side.y * half, W = side.z * half, dx = _a.x - (strip.l.x + strip.r.x) / 2, dy = _a.y - (strip.l.y + strip.r.y) / 2, dz = _a.z - (strip.l.z + strip.r.z) / 2, d2 = dx * dx + dy * dy + dz * dz
        if (!strip.on || d2 > 9) { strip.on = true; strip.s = 0; strip.l.set(_a.x - L, _a.y - M, _a.z - W); strip.r.set(_a.x + L, _a.y + M, _a.z + W) } else if (d2 > 0.09) { _b.set(_a.x - L, _a.y - M, _a.z - W); _v.set(_a.x + L, _a.y + M, _a.z + W); this.marks!.add(strip.l, strip.r, _b, _v, strip.s, want, mark, now); strip.l.copy(_b); strip.r.copy(_v); strip.s = want }
      } else if (strip.on) strip.on = false
      if (!rear || !v.grounded) continue
      _a.addScaledVector(_u, 0.06); const back = _t.copy(_f).multiplyScalar(-Math.sign(speed || 1)).addScaledVector(_u, 0.75).normalize(), along = _w.copy(v.vel).multiplyScalar(0.4)
      if (soft && !far && beats && fast > 3) this.toss('_wheel_grit', beats * (5 + 15 * slide) * smooth(3, 16, fast), _a, back, along, dust, 0.8 + 0.4 * k)
      if (wet && !far && beats && fast > 3) this.toss('_wheel_drops', beats * 7 * smooth(3, 18, fast), _a, back, along, hue('#f3fbff'), k)
      const fine = v.level > 0 && !far && beats > 0 && this.toss('_wheel_drift', beats * (12 + v.level * 5), _a, back, _w.copy(v.vel).multiplyScalar(0.62), hue(DRIFT_COLORS[v.level - 1]), 1 + v.level * 0.12)
      for (let j = 0; j < beats; j++) {
        if (slide > 0.15 && !soft && rnd() < slide * 0.62) s.add(PUFF, _b.copy(_a).addScaledVector(_r, rr(-0.1, 0.1)), v.vel.x * 0.22 + rr(-0.7, 0.7), rr(0.3, 1.1), v.vel.z * 0.22 + rr(-0.7, 0.7), rr(0.45, 0.95), 0.16 * k, rr(0.6, 1.15) * k, dust, 0.34, -0.7, 2.4)
        if (soft && fast > 3 && rnd() < (0.22 + slide * 0.5) * smooth(3, 16, fast)) s.add(PUFF, _b.copy(_a).addScaledVector(_r, rr(-0.15, 0.15)), v.vel.x * 0.3 + rr(-0.9, 0.9), rr(0.5, 1.9), v.vel.z * 0.3 + rr(-0.9, 0.9), rr(0.5, 1.15), 0.2 * k, rr(0.8, 1.6) * k, dust, 0.5, -0.1, 2)
        if (wet && fast > 3 && rnd() < smooth(3, 18, fast) * 0.7) { const side = i ? -1 : 1; s.add(DROP, _b.copy(_a).addScaledVector(_f, rr(0, 0.6)), v.vel.x * 0.55 - _r.x * side * rr(1, 3.4), rr(1.4, 3.8) * smooth(3, 20, fast) + 0.4, v.vel.z * 0.55 - _r.z * side * rr(1, 3.4), rr(0.35, 0.8), 0.14 * k, rr(0.4, 0.8) * k, hue('#f3fbff'), 0.8, 11, 0.8) }
        if (v.level > 0 && !far) {
          const c = hue(DRIFT_COLORS[v.level - 1]), m = 1 + v.level * 0.18; for (let e = 0; e < (fine ? 1 : 3); e++) s.add(SPARK, _a, v.vel.x * 0.62 - _f.x * rr(1, 6) + _r.x * rr(-2.4, 2.4), rr(1.2, 5.2) * m, v.vel.z * 0.62 - _f.z * rr(1, 6) + _r.z * rr(-2.4, 2.4), rr(0.14, 0.36), 0.019 * m, 0.006, c, 1, 15, 1)
          if (j === 0) s.add(GLOW, _b.copy(_a).addScaledVector(_u, 0.12).addScaledVector(_f, -0.12), v.vel.x, v.vel.y, v.vel.z, 0.045, (0.5 + v.level * 0.1) * rr(0.8, 1.2), 0.4, c, 0.9)
        } else if (v.drifting && v.charge > 0.25 && rnd() < 0.3) s.add(SPARK, _a, v.vel.x * 0.62 - _f.x * rr(1, 5), rr(1, 3.4), v.vel.z * 0.62 - _f.z * rr(1, 5), rr(0.1, 0.26), 0.018, 0.006, hue('#ffe9bf'), 0.8, 15, 1)
      }
    }
    if (kind === 'boat' && fast > 6 && v.grounded) for (let j = 0; j < beats; j++) for (const side of [1, -1]) s.add(DROP, _b.copy(ob.position).addScaledVector(_f, v.half.z * 0.72).addScaledVector(_r, side * v.half.x * 0.35).addScaledVector(_u, 0.05), v.vel.x * 0.72 + _r.x * side * rr(1.5, 4), rr(0.8, 2.6) * smooth(6, 24, fast) + 0.2, v.vel.z * 0.72 + _r.z * side * rr(1.5, 4), rr(0.3, 0.65), 0.1, rr(0.35, 0.65), hue('#f3fbff'), 0.7, 9, 0.8)
    if (v.boosting > 0) for (const e of rig.exhausts) for (let j = 0; j < beats; j++) { _a.copy(e).multiplyScalar(k).applyQuaternion(q).add(ob.position); if (rnd() < 0.45) s.add(SPARK, _a, v.vel.x * 0.72 - _f.x * rr(3, 8) + rr(-1.2, 1.2), rr(-0.4, 1.8), v.vel.z * 0.72 - _f.z * rr(3, 8) + rr(-1.2, 1.2), rr(0.14, 0.34), 0.018, 0.006, hue(rnd() < 0.5 ? '#ffb04a' : '#ff6a22'), 0.8, 2, 1) }
  }
  /** @internal */ frame(dt: number) { this.specks?.step(dt); this.marks?.flush() }
}
