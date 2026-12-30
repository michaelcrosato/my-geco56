// A torch in the hand: a white beam with a hot middle and a clear edge (torch() in gpu/parts.ts), dust that drifts through it, light thrown back by
// whatever it meets, eyes that get used to it, a battery that runs down.
import { Color, CustomBlending, CylinderGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, Vector3, ZeroFactor, type BufferGeometry, type Object3D } from 'three'
import type { Game } from '../game'
import type { Character } from '../char/character'
import type { Gate } from '../physics/gates'
import type { Lamp } from '../render/renderer'
import { clamp, damp, fxRng, noise2, toColor, type Tint } from '../core/math'
import { finishSculpt, Maker } from '../render/sculpt'
import { Shader } from '../gpu/shader'
import { fallen } from './dread'

export interface TorchOptions {
  /** 1 is a good hand torch. */ power?: number
  /** Metres. Default 34. */ range?: number
  /** How wide the beam is, 0.4 narrow to 1.6 a lantern. Default 0.95. */ cone?: number
  /** Default a warm white. */ color?: Tint
  /** Seconds a full battery lasts. Leave out for endless. */ battery?: number
  /** Starts switched on. Default true. */ on?: boolean
  /** Shows the battery on the screen, when it has one. Default true. */ gauge?: boolean
  /** Dust in the beam, 0..1. Default 0.5. */ dust?: number
}
/** Where else the eye looks for what is near: to both sides, wide and close, and lower, at tables and beds. The third number says how much more
 *  light may fall there than on what it looks at: the beam is weaker beside its middle. */
const ROUND = [[-0.17, 0.02, 2.2], [0.17, 0.02, 2.2], [0, 0.2, 2.6], [-0.31, 0.05, 4.2], [0.31, 0.05, 4.2]] as const
const _v = new Vector3(), _w = new Vector3(), _s = new Vector3(), _a = new Vector3(), _e = new Vector3()
/** Width of the beam itself, as a share of the whole cone with its spill. It does not start in a point: it fades as if it came from so many metres behind the lens, and what is near is not burnt. How fast it fades, as the hand reckons. */
/** @internal Width of the beam itself, as a share of the whole cone with its spill: rules about light count with it too (world/lit.ts). */ export const CORE = 0.44
const BACK = 1.2, FALL = 1.85
/** How far down it points for whoever is seen from above or from the side: held level it would hardly touch the ground that they see. */
const DIP = 0.24
/** Adds light to the picture and leaves its alpha alone. */
const ADD = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
/** Grains of dust round the lamp, and the side of the cube they drift in. */
const GRAINS = 320, CUBE = 2.6
const MOTES = /* wgsl */`
#include behind, maths
struct In { position: vec3f, seed: vec3f }
struct Vary { q: vec2f, @flat power: f32, @flat far: f32 }
@vertex fn corner(in: In) -> Vary {
  let h = fract(in.seed * 7.31 + in.seed.yzx * 3.7); let half = ${(CUBE / 2).toFixed(1)}; let mid = m.lamp + m.dir * half; let drift = in.seed * half * 2.0 + (h - vec3f(0.5, 0.62, 0.5)) * g.time * 0.09 + 0.12 * sin(g.time * (0.25 + h.zxy * 0.5) + h * 40.0); let at = wrap3(drift - mid, half * 2.0) - half + mid;
  let d = at - m.lamp; let D = length(d); let e = g.view * vec4f(at, 1); let far = -e.z; let px = (0.003 + 0.006 * h.y * h.y) * g.proj[1][1] * g.size.y * 0.5 / max(far, 0.1);
  let power = m.power * smoothstep(m.wide - 0.03, m.wide + 0.05, dot(d, m.dir) / D) * smoothstep(0.25, 0.7, far) * (1.0 - smoothstep(half, half * 2.0, D)) / (0.35 + D * D * 0.5) * (0.25 + 0.75 * h.x * h.x) * min(1.0, px / 1.6);
  var v: Vary; v.q = in.position.xy; v.power = power; v.far = far; v.clip = g.proj * e; v.clip += vec4f(in.position.xy * clamp(px, 1.6, g.size.y * 0.012) * g.texel * v.clip.w, 0, 0); if (power < 0.002) { v.clip = vec4f(2, 2, 2, 1); } return v;
}
@fragment fn paint(v: Vary) -> @location(0) vec4f { if (behindDepth(screenUv(v.clip)) < v.far) { discard; } return vec4f(m.color * v.power * (1.0 - smoothstep(0.1, 1.0, length(v.q))), 0); }`
/** The cone of lit air, where the air itself shows no light (render/air.ts). Where it meets something it ends softly. */
const HAZE = /* wgsl */`
#include object, noise, behind
struct In { position: vec3f, normal: vec3f, slot: u32 }
struct Vary { at: vec3f, n: vec3f, along: f32 }
@vertex fn corner(in: In) -> Vary { let o = thing(in.slot); let at = place(o, in.position); return Vary(select(g.viewProj * vec4f(at, 1), vec4f(2, 2, 2, 1), g.air.w > 0.0), at, face(o, in.normal), in.position.z / m.long); }
@fragment fn paint(v: Vary) -> @location(0) vec4f {
  let to = g.eye - v.at; let far = length(to); let z = saturate(v.along); let t = g.time; let smear = noise3(v.at * 2.3 + vec3f(0.05, -0.03, 0.04) * t) * 0.65 + noise3(v.at * 6.1 - vec3f(0, 0.06 * t, 0)) * 0.35;
  return vec4f(m.color * m.power * pow2(dot(normalize(v.n), to / far)) * (0.25 + smear * 0.95) * smoothstep(0.0, 0.14, z) * pow(1.0 - z, 1.6) * smoothstep(0.2, 1.2, far) * smoothstep(0.0, 0.35, behindDepth(screenUv(v.clip)) - metres(v.clip.z)) * 0.05, 0);
}`
export class Torch {
  on: boolean; /** What is left of the battery, 0..1. */ charge = 1; /** Seconds a full battery lasts. */ battery: number
  /** The light itself, beam and spill. */ readonly lamp: Lamp; /** Light thrown back by whatever it shines on: little of it where the picture itself finds that out (render/bounce.ts). */ readonly bounce: Lamp; /** What one sees in the hand. */ readonly body: Object3D
  private power: number; private reach: number; private near = 7; private haze?: Mesh<BufferGeometry, Shader>; private motes?: Mesh<BufferGeometry, Shader>; private dust = 0; private level = 0; private stutter = 0; private gauge?: { remove(): void }; private dir = new Vector3(0, 0, 1)
  constructor(readonly g: Game, readonly who: Character, o: TorchOptions) {
    const color = o.color ?? '#fff3e2', cone = o.cone ?? 0.95, range = o.range ?? 34; this.on = o.on ?? true; this.battery = o.battery ?? Infinity; this.power = o.power ?? 1; this.reach = range
    this.lamp = g.light({ pos: [0, 1.5, 0], toward: [0, 1.4, 1], power: this.power, range, cone: Math.min(3, cone * 0.82 / CORE), color, shadow: true }); this.lamp.beam = true; this.bounce = g.light({ pos: [0, 1, 0], power: 0.1, range: 7, color })
    const m = new Maker(6), lie = Math.PI / 2; m.paint('#1b1d20', 'metal'); m.cylinder(0.0148, 0.125, { sides: 18 }).turn(lie).at(0, 0, -0.005); m.row(9, 0.0098, () => m.ring(0.0148, 0.0011).turn(lie), 'z').at(0, 0, -0.012); m.cylinder(0.0165, 0.014, { sides: 18 }).turn(lie).at(0, 0, -0.07); m.cylinder(0.0235, 0.03, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.09); m.cylinder(0.0148, 0.022, { top: 0.0235, sides: 20 }).turn(lie).at(0, 0, 0.065); m.paint('#8c1f18', 'rubber'); m.box(0.007, 0.004, 0.013, 0.002).at(0, 0.0165, 0.042); m.paint('#fff1d6', 'glow'); m.cylinder(0.0195, 0.002, { sides: 20 }).turn(lie).at(0, 0, 0.1055)
    this.body = finishSculpt(m, { fade: 0.05, vary: 0.04, shade: 0.5 }, 10); this.body.name = 'torch'
    const dust = o.dust ?? 0.5, c = toColor(color, new Color()), low = g.render.quality.name === 'low'; if (dust > 0) {
      const n = Math.round(GRAINS * Math.min(1, dust * 2) * (low ? 0.5 : 1)), seeds = new Float32Array(n * 3), geo = new InstancedBufferGeometry(); for (let i = 0; i < seeds.length; i++) seeds[i] = fxRng.next()
      geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('seed', new InstancedBufferAttribute(seeds, 3)); geo.instanceCount = n
      this.motes = new Mesh(geo, new Shader({ name: 'torch dust', transparent: true, depthWrite: false, depthTest: false, ...ADD, code: MOTES, uniforms: { color: { value: c }, power: { value: 0 }, lamp: { value: new Vector3() }, dir: { value: new Vector3() }, wide: { value: Math.cos(cone * 0.42) } } })); this.motes.frustumCulled = false; this.motes.name = 'torch dust'; this.motes.userData.noCollide = true
    }
    if (dust > 0 && !low) {
      const L = Math.min(9, range * 0.3), geo = new CylinderGeometry(0.03, Math.tan(cone * 0.39) * L, L, 28, 1, true).translate(0, -L / 2, 0).rotateX(-lie)
      this.haze = new Mesh(geo, new Shader({ name: 'torch beam', transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, ...ADD, code: HAZE, uniforms: { color: { value: c }, power: { value: 0 }, long: { value: L } } })); this.dust = dust; this.haze.renderOrder = 4; this.haze.frustumCulled = false; this.haze.userData.noCollide = true; this.haze.name = 'torch beam'
    }
    void g.render.pipeline.foresee([this.haze, this.motes].filter((x) => !!x), g.camera.three) // whenever it is switched on, all of it is there
    const bot = !who.player || who.player.bot || !who.player.local; if (!bot && o.gauge !== false && isFinite(this.battery)) this.gauge = ((who.player as any).hud ?? g.hud)?.bar?.('battery', { value: () => this.charge, max: 1, icon: 'flashlight', color: '#ffe0a0' })
  }
  /** @internal Is whoever holds it seen from above or from the side? */ private get above() { const p = this.who.player; return !!p && !p.input.view }
  /** @internal The way it shines, for rules as well (world/lit.ts). */ get way(): Vector3 { const c = this.who, d = c.player && !c.player.bot ? c.aim : c.forward; if (this.above) { d.y -= DIP; d.normalize() } return d }
  /** Switches it, unless the battery is empty. */
  toggle(on = !this.on) { if (on && this.charge <= 0) { this.g.sfx?.('gun_empty', { at: this.who, volume: 0.35 }); return } if (on === this.on) return; this.on = on; this.g.sfx?.('click', { at: this.who }) }
  /** @internal */ tick(dt: number) { if (this.on && isFinite(this.battery)) { this.charge = Math.max(0, this.charge - dt / this.battery); if (!this.charge) { this.on = false; this.who.emit('torch_empty', this) } } }
  /** @internal */ frame(dt: number) {
    const c = this.who, g = this.g, l = this.lamp, fp = c._fp?.on ? c._fp : undefined, above = this.above, aim = this.way, eye = fp ? _w.copy(c.player!.camera.three.position) : _w.copy(c.eyes), lit = this.on && !c.hiding, by = c.alive ? undefined : fallen(g)?.by
    this.dir.lerp(aim, 1 - Math.exp(-13 * dt)).normalize(); const T = g.time; _v.copy(this.dir); if (fp) { _v.x += (noise2(T * 0.5, 1)) * 0.012; _v.y += noise2(T * 0.5, 7) * 0.012 }
    // Through an opening it shines on what lies behind the other end, as far away as that is. As long as the eye has not quite come out of one, it looks from there.
    const { gates } = g.physics, from = _e.copy(eye); if (gates?.all.length && !gates.cross(eye, aim, 1)) for (const x of gates.all) { const d = x.before(eye), to = aim.dot(x.front); if (x.open && x.walk && d < 0.02 && d > -0.6 && to > 0.1 && x.holds(eye)) { from.addScaledVector(aim, (0.03 - d) / to); break } }
    const h = g.physics.ray(from, aim, { max: 22, ignore: [c], through: true }), ahead = Math.min(14, h?.dist ?? 14); let wall = ahead
    for (const [side, low, more] of ROUND) { _s.set(aim.x * Math.cos(side) - aim.z * Math.sin(side), aim.y - low, aim.x * Math.sin(side) + aim.z * Math.cos(side)).normalize(); const d = Math.min(14, g.physics.ray(from, _s, { max: 14, ignore: [c], through: true })?.dist ?? 14); wall = Math.min(wall, (Math.max(0.2, d - 0.4) + BACK) * more ** (1 / FALL) - BACK + 0.4) } // somebody at the edge of the beam counts too
    if (above) wall = clamp(wall, 4, 9) // nobody's eye is there to get used to it
    this.near += (wall - this.near) * (1 - Math.exp(-7 * dt))
    // A weak battery browns out and stutters; a full one never does.
    const low = isFinite(this.battery) ? clamp((0.2 - this.charge) / 0.2) : 0; if (low > 0 && this.stutter <= 0 && fxRng.next() < dt * (0.5 + low * 3)) this.stutter = 0.05 + fxRng.next() * 0.16; this.stutter -= dt; const want = lit ? (1 - low * 0.45) * (this.stutter > 0 ? 0.2 : 1) : 0; this.level = damp(this.level, want, lit ? 40 : 60, dt)
    // Under the sky the night itself is brighter than a dark room, and what one wants to see is farther away.
    const open = clamp(1 + g.render.sunPower * 9, 1, 2.4), reach = 1 + (open - 1) * 0.2; l.range = this.reach * reach
    // The lamp is held well to the side of the eye, which shows relief and shadows, and points at what one looks at. Against a wall the hand draws back.
    const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw), D = h?.dist ?? 14, off = fp ? 0.26 : 0.2, head = Math.min(fp ? 0.42 : 0.35, D * 0.35), squeeze = Math.min(1, D / 1.4); l.pos.copy(eye).add(_a.set(cos * off * squeeze, (fp ? -0.2 : -0.35) * squeeze, -sin * off * squeeze)).addScaledVector(aim, head)
    if (fp) _v.multiplyScalar(clamp(this.near, 2.5, 9)).add(eye).sub(l.pos).normalize()
    // The eye gets used to a wall close by: without this it would be a white hole. And what is close fills more of the picture than a spot far away, so it gets half the light.
    const k = this.level * 0.017 * (clamp(this.near - head, 0.2, 13) + BACK) ** FALL * (above ? 1.5 : 0.5 + 0.5 * clamp((this.near - 2) / 8)) * open; l.dir.copy(_v); l.enabled = this.level > 0.01; l.power = this.power * 13 * k
    if (gates?.all.length) for (const x of gates.all) if (x.open && x.walk && x.before(eye) > 0 && x.before(l.pos) < 0.01 && x.holds(eye, 0.2)) { x.place(l.pos); x.way(l.dir); break } // the hand is through before the eye
    if (!c.alive) { // it lies on the floor and shines on whoever did it
      l.pos.set(c.pos.x + cos * 0.35, c.pos.y + 0.14, c.pos.z - sin * 0.35); if (by) l.dir.set(by.pos.x, by.pos.y + 1.1, by.pos.z).sub(l.pos).normalize(); l.power = this.power * 3.9 * this.level }
    const b = this.bounce; b.enabled = !!h && this.level > 0.01 && D < 12; if (h) { const o = clamp(D * 0.6, 0.4, 1.6), E = l.power * 60 / Math.max(0.3, D) ** 1.6; b.pos.copy(h.point).addScaledVector(h.normal, o); b.power = E * 0.0008 * Math.min(D, 6) ** 1.4 * (this.g.render.pipeline.bounces ? 0.35 : 1) }
    if (above && c.alive) { b.enabled = this.level > 0.01; b.pos.copy(eye).addScaledVector(aim, 0.5).setY(eye.y + 0.7); b.power = 0.16 * this.level * this.power } // what comes back from the ground lights whoever holds it, and the place where they stand
    // Close to a wall it hangs right beside the hands, and would show every fold of a sleeve in black and white. It never shines on them more strongly than from a metre away; what else comes back to them is even.
    if (fp) { const k = 1 - clamp((D - 0.6) / 1.8); b.power *= Math.min(1, _a.copy(eye).addScaledVector(aim, 0.25).distanceToSquared(b.pos)); fp.lighten(b.enabled ? 0.12 * this.level * k * k * (3 - 2 * k) : 0) }
    const H = this.haze; if (H) { if (H.parent !== g.scene) g.scene.add(H); H.visible = this.level > 0.02 && c.alive; H.position.copy(l.pos); H.lookAt(_a.copy(l.pos).add(l.dir)); H.material.uniforms.power.value = this.dust * this.level * clamp(this.near / 4, 0.12, 1) * Math.sqrt(open) }
    const M = this.motes; if (M) { const late = g.render.pipeline.late; if (M.parent !== late) late.add(M); const u = M.material.uniforms; M.visible = this.level > 0.02; u.power.value = this.level * clamp(this.near / 3, 0.2, 1) * 8 * this.power; u.lamp.value.copy(l.pos); u.dir.value.copy(l.dir) }
  }
  /** @internal Whoever carries it has gone through an opening: it goes on shining where it shone. */ through(x: Gate) { x.way(this.dir) }
  remove() { this.who._fp?.lighten(0); this.lamp.remove(); this.bounce.remove(); this.body.removeFromParent(); for (const m of [this.haze, this.motes]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose() } this.gauge?.remove() }
}
