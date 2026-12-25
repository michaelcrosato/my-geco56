// What marks the gates of a course: buoys on water, poles with cloth on land, rings in the air, or a model of the game's own on both sides. The next one shines and has
// a curtain of light between its posts; one that somebody here went through flashes green, one left out red. Only looks: the rules know nothing of it.
import { Box3, Color, type BufferGeometry, CustomBlending, InstancedMesh, Matrix4, Mesh, Object3D, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { fail, pickNamed } from '../../core/errors'
import { clamp, damp, smooth } from '../../core/math'
import { Shader } from '../../gpu/shader'
import type { Lamp } from '../../render/renderer'
import { Sculpture } from '../../render/sculpt'
import { egg, lathe, tube, type P3 } from '../garage/bodyshop'
import type { Course, Gate } from './course'
import type { Race, Racer } from './race'

/** What can mark a gate. */
export type GateLook = 'buoys' | 'poles' | 'rings' | Sculpture | Object3D | false
const KINDS = { buoys: 1, poles: 1, rings: 1 }, FLAT: P3 = [-Math.PI / 2, 0, 0], Y = new Vector3(0, 1, 0)
/** Two colours in turn, as on a slope, so that one sees which post belongs to which. */
const PAIRS: Record<string, [string, string]> = { water: ['#ff5a1c', '#ffc81e'], snow: ['#e3262e', '#1b62d8'], ground: ['#ff5a1c', '#1f7ae0'], air: ['#ffb31e', '#28c8f0'] }
const NEXT = '#ffe07a', GOOD = '#36ff74', BAD = '#ff2f22'
/** One thing that stands there: its place, how far it leans, and how high its lamp is. */
interface Post { gate: Gate; at: Vector3; yaw: number; size: number; lean: Vector3; swing: Vector3; own?: Object3D; first: number; lamps: number }
interface Veil { mesh: Mesh; light?: Lamp; gate?: Gate; k: number }

export class Posts {
  readonly root = new Object3D(); private posts: Post[] = []; private body?: InstancedMesh; private lamps?: InstancedMesh; private high: P3[] = []; private kind: string
  /** Flashes after a gate: when, and which colour. */ private flash = new Map<number, { t: number; good: boolean }>(); private count = { n: 0, color: '#ff2a1a' }
  private veils = new Map<Racer, Veil>(); private tint = new Color(); private lit = new Map<number, number>()
  constructor(readonly race: Race, readonly course: Course, look?: GateLook) {
    const { g } = race, F = course.furniture; this.root.name = 'gates'; course.root.add(this.root); this.kind = typeof look === 'string' ? look : course.ground === 'water' ? 'buoys' : course.ground === 'air' ? 'rings' : 'poles'; if (look === false) return
    for (const r of race.racers) if (r.player?.local) { const mesh = new Mesh(VEIL, veil()); mesh.renderOrder = 7; mesh.frustumCulled = mesh.visible = false; mesh.userData.noCollide = true; mesh.name = 'gate light'; this.root.add(mesh); this.veils.set(r, { mesh, k: 0 }) }
    void g.render.pipeline.foresee([...this.veils.values()].map((v) => v.mesh), g.camera.three)
    if (typeof look === 'string') pickNamed(KINDS, look, 'look of a gate', 'g.race → posts'); else if (look && !(look instanceof Sculpture) && !(look as Object3D).isObject3D) fail(`g.race: posts is ${JSON.stringify(look)}.`, "Use 'buoys', 'poles', 'rings', a model of your own (posts: g.model((m) => { … })), or false when the game shows its gates itself.")
    const own = look && typeof look === 'object' ? look : undefined, ring = !own && this.kind === 'rings', top = own ? this.tall(own) : 0; this.high = own ? [[0, top + 0.18, 0]] : ring ? Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [Math.cos(a) * 0.93, Math.sin(a) * 0.93, 0] as P3 }) : [[0, this.kind === 'buoys' ? 3.72 : 4.02, 0]]
    let first = 0; const add = (gate: Gate, at: Vector3, yaw: number, size = 1) => { const p: Post = { gate, at, yaw, size, lean: new Vector3(), swing: new Vector3(), first, lamps: this.high.length }; first += p.lamps; if (own) { p.own = own instanceof Sculpture ? own.copy() : own.clone(true); this.root.add(p.own) } this.posts.push(p) }
    for (const q of course.gates) { if (ring) { add(q, q.pos.clone(), q.yaw, q.width / 2); continue } for (const s of [-1, 1]) { const at = q.pos.clone().addScaledVector(q.right, s * (q.width / 2 + 0.45)); if (course.ground === 'ground') at.y = g.groundAt(at.x, at.z); add(q, at, q.yaw + (s > 0 ? Math.PI : 0)) } }
    const many = (geo: BufferGeometry, n: number, mat: 'paint' | 'flag', shadow: boolean) => { const m = new InstancedMesh(geo, F.mat(mat), n); m.castShadow = shadow; m.receiveShadow = shadow; m.frustumCulled = false; m.userData.noCollide = true; m.name = 'gates'; for (let i = 0; i < n; i++) m.setColorAt(i, this.tint.set('#ffffff')); this.root.add(m); return m }
    const pair = PAIRS[course.styleName === 'snow' ? 'snow' : course.ground], start = !ring && course.width <= 34, last = course.closed ? 0 : course.gates.length - 1
    if (!own) { this.body = many(ring ? this.ring() : this.kind === 'buoys' ? this.buoy() : this.pole(), this.posts.length, this.kind === 'poles' ? 'flag' : 'paint', true); this.posts.forEach((p, i) => this.body!.setColorAt(i, this.tint.set(p.gate.i === 0 || p.gate.i === last ? '#f6f6f2' : pair[p.gate.i % 2]))) }
    this.lamps = many(F.shape((s) => s.put(egg(1, 1, 1, { seg: 22 }), { c: '#ffffff', r: 0.25, g: 3.2, slot: 5 })), first + (start ? 3 : 0), 'paint', false)
    // An arch over the start, and over the finish where that lies elsewhere. The lamps of the countdown hang in it.
    if (start) for (const i of new Set([0, last])) { const q = course.gates[i]; F.one(F.arch(q.width), { x: q.pos.x, y: course.ground === 'ground' ? g.groundAt(q.pos.x, q.pos.z) - 0.05 : q.pos.y - 0.2, z: q.pos.z, yaw: q.yaw }); if (!i) for (let k = 0; k < 3; k++) { const p = q.pos.clone().addScaledVector(q.right, (k - 1) * 0.85).addScaledVector(q.dir, -0.2); p.y += 4.75; this.lamps.setMatrixAt(first + k, _m.compose(p, _q.identity(), _s.set(0.2, 0.2, 0.09))) } }
    this.first = first; g.onEnd(() => { this.body?.geometry.dispose(); this.lamps?.geometry.dispose(); for (const v of this.veils.values()) (v.mesh.material as Shader).dispose(); VEIL.dispose() })
  }
  private first = 0
  private tall(of: Sculpture | Object3D) { const b = new Box3().setFromObject(of instanceof Sculpture ? of.root : of); return b.isEmpty() ? 1 : b.max.y }

  // ---- shapes ----
  private buoy() {
    return this.course.furniture.shape((s) => {
      s.put(lathe([[0, -0.42], [0.55, -0.4], [0.82, -0.1], [0.84, 0.3], [0.7, 0.52], [0, 0.56]], 20), 'own', { rot: FLAT }); s.put(lathe([[0.848, 0.02], [0.852, 0.2]], 20), 'white', { rot: FLAT })
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.5; s.put(tube([[Math.cos(a) * 0.6, 0.5, Math.sin(a) * 0.6], [Math.cos(a) * 0.12, 2.5, Math.sin(a) * 0.12]], 0.045, { seg: 7 }), 'white') } s.put(lathe([[0.33, 1.42], [0.36, 1.46], [0.33, 1.5]], 16), 'white', { rot: FLAT })
      s.put(tube([[0, 1.4, 0], [0, 3.5, 0]], 0.055, { seg: 8 }), 'white'); s.put(lathe([[0.46, 2.45], [0.44, 2.5], [0.05, 3.3], [0, 3.32]], 18), 'own', { rot: FLAT }); s.put(lathe([[0, 2.44], [0.46, 2.45]], 18), 'white', { rot: FLAT }); s.put(lathe([[0.12, 3.44], [0.2, 3.5], [0.2, 3.56], [0, 3.6]], 12), 'dark', { rot: FLAT })
    }, 0.8)
  }
  /** A pole with a long cloth that hangs outwards and flutters. */
  private pole() {
    return this.course.furniture.shape((s) => {
      s.put(tube([[0, -0.4, 0], [0, 3.9, 0]], 0.05, { seg: 8 }), 'white'); for (const y of [0.25, 0.75]) s.put(tube([[0, y, 0], [0, y + 0.25, 0]], 0.056, { seg: 8, open: true }), 'own'); s.put(egg(0.08, 0.08, 0.08, { seg: 8 }), 'dark', { at: [0, 3.92, 0] })
      const g = { p: [] as number[], n: [] as number[], i: [] as number[] }, W = 8, H = 6; for (const f of [1, -1]) { const b = g.p.length / 3; for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const t = y / H; g.p.push(0.05 + x / W * (0.95 - 0.3 * (1 - t) ** 2), 1.25 + t * 2.55 - x / W * 0.1, 0); g.n.push(0, 0, f) } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = b + y * (W + 1) + x, c = a + W + 1; if (f > 0) g.i.push(a, a + 1, c, a + 1, c + 1, c); else g.i.push(a, c, a + 1, a + 1, c, c + 1) } } s.put(g, 'own')
    }, 0.8)
  }
  /** One metre in radius; it is stretched to the width of its gate. */
  private ring() {
    return this.course.furniture.shape((s) => { const n = 16; for (let k = 0; k < n; k++) { const pts: P3[] = []; for (let j = 0; j <= 4; j++) { const a = (k + j / 4) / n * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a), 0]) } s.put(tube(pts, k % 2 ? 0.052 : 0.058, { seg: 9, open: true }), k % 2 ? 'white' : 'own') } })
  }

  // ---- what a race tells it ----
  /** Somebody at this device has gone through a gate, or past it. */
  done(q: Gate, good: boolean) { this.flash.set(q.i, { t: 0, good }) }
  /** So many lamps of the countdown are on. */
  signal(n: number, color = '#ff2a1a') { this.count = { n, color } }
  /** @internal once a picture */
  frame(dt: number) {
    const { race, course, posts, lamps } = this, { g } = race; for (const [i, f] of this.flash) if ((f.t += dt) > 1.1) this.flash.delete(i)
    const seen = race.racers.filter((r) => r.player?.local && !r.done), next = new Set(seen.map((r) => r.gate).filter((q): q is Gate => !!q)), after = new Set([...next].map((q) => course.gate(q.i + 1)).filter((q) => course.closed || q.i)); for (const [r, v] of this.veils) if (seen.includes(r) && race.state !== 'over') this.veil(r, v, dt); else { v.mesh.visible = false; v.light?.remove(); v.light = undefined }
    if (!lamps) return; const eyes = g.render.rigs.map((r) => r.three.position), near = (p: Vector3, d: number) => eyes.some((e) => e.distanceToSquared(p) < d * d), water = course.ground === 'water' ? g.water : undefined, on = race.state !== 'over'
    for (const [i, p] of posts.entries()) {
      const { lean: l, swing: w, at } = p, close = near(at, 120); _p.copy(at); if (close && this.kind !== 'rings') {
        // Whoever brushes a post knocks it over, and it swings back. On water it rides on the waves.
        for (const r of race.racers) { const v = r.vehicle, dx = at.x - v._ob.position.x, dz = at.z - v._ob.position.z, reach = v.half.x + 0.75; if (dx * dx + dz * dz < reach * reach && Math.abs(v._ob.position.y - at.y) < 3) { w.x += v.vel.x * dt * 3; w.z += v.vel.z * dt * 3 } }
        let ax = 0, az = 0; if (water) { const e = 1.1, y = water.height(at.x, at.z); if (Number.isFinite(y)) { _p.y = y; ax = -(water.height(at.x + e, at.z) - water.height(at.x - e, at.z)) / (2 * e) * 1.4; az = -(water.height(at.x, at.z + e) - water.height(at.x, at.z - e)) / (2 * e) * 1.4 } }
        const k = water ? 16 : 60, c = water ? 1.6 : 2.6; w.x += ((ax - l.x) * k - w.x * c) * dt; w.z += ((az - l.z) * k - w.z * c) * dt; l.x = clamp(l.x + w.x * dt, -1.1, 1.1); l.z = clamp(l.z + w.z * dt, -1.1, 1.1)
      }
      // Leaning means turning about the line across the way it leans.
      const far = Math.hypot(l.x, l.z); _q.setFromAxisAngle(Y, p.yaw); if (far > 1e-4) _q.premultiply(_r.setFromAxisAngle(_v.set(l.z / far, 0, -l.x / far), far)); _m.compose(_p, _q, _s.setScalar(p.size)); if (p.own) { p.own.position.copy(_p); p.own.quaternion.copy(_q) } else this.body!.setMatrixAt(i, _m)
      const q = p.gate, f = this.flash.get(q.i), want = !on ? 0 : f ? 1.5 : next.has(q) ? 1 + 0.35 * Math.sin(g.time * 7) : after.has(q) ? 0.3 : 0.035, bright = damp(this.lit.get(i) ?? 0, want, 14, dt); this.lit.set(i, bright); const size = (this.kind === 'rings' ? 0.03 * p.size : 0.2) * (1 + 0.45 * smooth(0.4, 1, bright)); this.tint.set(f ? f.good ? GOOD : BAD : NEXT).multiplyScalar(bright)
      this.high.forEach((h, k) => { _v.set(...h).multiplyScalar(p.size).applyQuaternion(_q).add(_p); lamps.setMatrixAt(p.first + k, _m.compose(_v, _q, _s.setScalar(size))); lamps.setColorAt(p.first + k, this.tint) })
    }
    for (let k = 0; k < lamps.count - this.first; k++) lamps.setColorAt(this.first + k, this.tint.set(k < this.count.n ? this.count.color : '#2a0f0d').multiplyScalar(k < this.count.n ? 1.4 : 0.2))
    lamps.instanceMatrix.needsUpdate = lamps.instanceColor!.needsUpdate = true; if (this.body) this.body.instanceMatrix.needsUpdate = true
  }
  /** The curtain of light in the gate that is next for somebody, and by night a lamp there. It goes as one comes near, so that nobody drives through a wall. */
  private veil(r: Racer, v: Veil, dt: number) {
    const q = r.gate, { g } = this.race, { mesh } = v; if (!q) { mesh.visible = false; return }
    const ring = this.course.ground === 'air', far = r.vehicle._ob.position.distanceTo(q.pos); if (v.gate !== q) { v.gate = q; v.k = 0; mesh.position.copy(q.pos); mesh.rotation.y = q.yaw; mesh.scale.set(ring ? q.width * 0.93 : q.width + 0.5, ring ? q.width * 0.93 : 4.4, 1); if (ring) mesh.position.y -= q.width * 0.465; else if (this.course.ground === 'ground') mesh.position.y = g.groundAt(q.pos.x, q.pos.z) - 0.1 }
    v.k = damp(v.k, this.race.state === 'grid' ? 0 : smooth(4, 26, far), 5, dt); const u = (mesh.material as Shader).uniforms; u.power.value = v.k; u.round.value = ring ? 1 : 0; mesh.visible = v.k > 0.01
    if (g.sky.now.dark > 0.45) { v.light ??= g.light({ color: NEXT, power: 2.2, range: 26 }); v.light.pos.copy(q.pos); v.light.pos.y += ring ? 0 : 3.4 } else if (v.light) { v.light.remove(); v.light = undefined }
  }
}
const _m = new Matrix4(), _q = new Quaternion(), _r = new Quaternion(), _p = new Vector3(), _v = new Vector3(), _s = new Vector3(), VEIL = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
/** A sheet of light, strongest at its foot and its sides, with arrows that rise through it: here one goes through. By night it only shines, on bright snow it covers a little of what is behind. */
const veil = () => new Shader({ name: 'gate', transparent: true, depthWrite: false, side: 2, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { color: { value: new Color(NEXT) }, power: { value: 0 }, round: { value: 0 } }, code: /* wgsl */`
#include object, air
struct In { position: vec3f, uv: vec2f, slot: u32 }
struct Vary { q: vec2f, at: vec3f }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); var v: Vary; v.q = in.uv; v.at = place(o, in.position); v.clip = g.viewProj * vec4f(v.at, 1); return v; }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let x = abs(v.q.x - 0.5) * 2.0; let up = 1.0 - v.q.y; let c = (v.q - 0.5) * 2.0; let d = length(c);
  let rise = fract(v.q.y * 2.2 + x * 0.75 - g.time * 0.7); let arrow = smoothstep(0.0, 0.05, rise) * smoothstep(0.26, 0.19, rise) * smoothstep(0.6, 0.35, x);
  let sheet = pow(up, 1.6) * (0.3 + 0.35 * pow(x, 5.0)) + arrow * (0.25 + 0.5 * up) + smoothstep(0.05, 0.0, v.q.y) * 0.5; let disc = smoothstep(1.0, 0.97, d) * (0.08 + 0.55 * pow(d, 6.0));
  let a = clamp(mix(sheet, disc, m.round), 0.0, 1.0) * m.power * (1.0 - airAmount(v.at, g.eye)); return vec4f(m.color * a * 1.15, a * 0.75);
}` })
