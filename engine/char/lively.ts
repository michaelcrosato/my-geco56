// Makes a model without a skeleton look alive: it squashes, stretches, leans, bobs and flips, and parts with telling names
// (leg, arm, wing, wheel, head, tail, eye …) move by themselves. Only for looks: it never touches the rules.
import { Box3, Object3D, Vector3 } from 'three'
import { angleTo, clamp, damp, fxRng } from '../core/math'

/** What it has to know about the body on this frame. */
export interface Motion { vx: number; vy: number; vz: number; yaw: number; grounded: boolean; doing: string; /** The move it makes, by the names of motion/law.ts. */ move?: string; /** Running speed. */ top: number; tilt: number; rate: number; flips: number; /** How it leans with the rope it swings on: forward, and to its side. */ swing?: { x: number; z: number } }
const _c = new Vector3()
type Role = 'leg' | 'arm' | 'wing' | 'wheel' | 'head' | 'loose' | 'eye'
const ROLES: [Role, RegExp][] = [['wheel', /wheel|tyre|tire/i], ['eye', /eye(?!brow)/i], ['wing', /wing|flap/i], ['arm', /arm|hand|fin\b/i], ['leg', /leg|foot|feet|boot|paw/i], ['loose', /tail|scarf|cape|ear|antenna|hair|ribbon|cloth|flag|tassel/i], ['head', /head/i]]
interface Limb { o: Object3D; role: Role; side: number; phase: number; r: number; at: Vector3; turn: Vector3; tall: number; x: number; vx: number; z: number; vz: number }
/** Radians a second in moves in which it spins. */ const SPINS: Record<string, number> = { whirl: 26, spin_jump: 20, pound_jump: 9 }
export class Lively {
  private s = 0; private sv = 0; private pitch = 0; private roll = 0; private phase = 0; private t = fxRng.next() * 9; private yaw = 0; private spin = 0; private air = 0; private go = 0; private flip = 0; private flips = 0; private back = false; private was = ''; private on = true; private side = 0; private ax = 0; private fwd = 0; private limbs: Limb[] = []; private fresh = true; private vy = 0; private blink = 2; private sink = 0; private whirl = 0; private lie = 0
  constructor(readonly pivot: Object3D, model: Object3D, readonly height: number) {
    const box = new Box3(), size = new Vector3(); let n = 0
    model.traverse((o) => {
      if (o === model || !o.name || o.name === 'hidden') return; const role = ROLES.find(([, r]) => r.test(o.name))?.[0]; if (!role) return; box.setFromObject(o).getSize(size)
      const side = /left|(^|_)l($|_|\d)|L$/.test(o.name) ? 1 : /right|(^|_)r($|_|\d)|R$/.test(o.name) ? -1 : Math.sign(Math.round(o.position.x * 100)) || (n++ % 2 ? 1 : -1), front = Math.sign(Math.round(o.position.z * 50)) // diagonal pairs of four legs go together
      this.limbs.push({ o, role, side, phase: role === 'leg' && front < 0 ? Math.PI : 0, r: Math.max(0.05, size.y / 2), at: o.position.clone(), turn: new Vector3(o.rotation.x, o.rotation.y, o.rotation.z), tall: o.scale.y, x: 0, vx: 0, z: 0, vz: 0 })
    })
    if (this.limbs.filter((l) => l.role === 'leg').every((l) => l.phase === Math.PI)) for (const l of this.limbs) l.phase = 0
  }
  /** Squashes it (below 0) or stretches it, like a spring. */
  bump(v: number) { this.sv += v }
  update(dt: number, m: Motion) {
    if (dt <= 0) return; dt = Math.min(dt, 0.05); const H = this.height, lies = m.move === 'dive' || m.move === 'belly', act = lies ? m.move! : m.doing; this.t += dt
    if (this.fresh) { this.yaw = m.yaw; this.fresh = false; this.on = m.grounded; this.flips = m.flips; this.was = act }
    const sn = Math.sin(m.yaw), cs = Math.cos(m.yaw), ahead = m.vx * sn + m.vz * cs, speed = Math.hypot(m.vx, m.vz), k = clamp(speed / Math.max(1, m.top), 0, 1.6), held = act === 'hang' || act === 'climb' || act === 'rope' || act === 'zip' || act === 'swing' || act === 'pull', ground = m.grounded || act === 'slide' || act === 'rail'
    this.spin = damp(this.spin, angleTo(this.yaw, m.yaw) / dt, 12, dt); this.yaw = m.yaw; const push = clamp((ahead - this.fwd) / dt / 40, -1, 1); this.fwd = ahead; this.ax = damp(this.ax, push, 9, dt)
    // The spring: a kick for every beginning and end, and a pull while it flies.
    if (act !== this.was) { if (act === 'dash') this.sv += 3; else if (act === 'pound') this.sv += 2; else if (act === 'hang' || act === 'rope' || act === 'zip' || act === 'swing' || act === 'hook') this.sv += 3.2; else if (act === 'wall') this.sv -= 2; else if (act === 'glide') this.sv += 1.6; this.was = act }
    if (m.grounded && !this.on) this.sv -= clamp(-this.vy * 0.42, 1.2, 9); else if (!m.grounded && this.on && m.vy > 1) this.sv += 3.4; this.on = m.grounded; this.vy = m.vy
    if (m.flips !== this.flips) { this.back = m.flips < this.flips; this.flips = m.flips; this.flip = 1 }
    const pull = ground || held ? act === 'slide' ? -0.42 : act === 'crouch' ? -0.3 : act === 'rail' ? -0.12 : act === 'hang' || act === 'zip' || act === 'swing' ? 0.08 : 0 : act === 'hook' ? 0.14 : act === 'wall' ? 0.04 : act === 'glide' ? -0.08 : act === 'pound' ? 0.16 : clamp(m.vy * 0.016, -0.06, 0.16) + (m.vy < -4 ? 0.08 : 0)
    for (let i = 0, n = Math.ceil(dt / 0.008); i < n; i++) { const h = dt / n; this.sv += (-320 * (this.s - pull) - 15 * this.sv) * h; this.s += this.sv * h }
    // Walking: it hops from foot to foot and rolls with it.
    this.air = damp(this.air, ground ? 0 : 1, ground ? 22 : 12, dt); this.go = damp(this.go, ground && act !== 'slide' && act !== 'rail' ? k : 0, 12, dt); this.phase += (act === 'climb' || act === 'rope' ? m.rate * 2.6 / H : speed * (3.1 - 0.9 * Math.min(1, k)) / H) * dt
    const g = this.go, hop = Math.abs(Math.sin(this.phase)), legs = this.limbs.some((l) => l.role === 'leg'), wheels = this.limbs.some((l) => l.role === 'wheel'), bounce = wheels ? 0.012 : legs ? 0.045 : 0.09, breath = Math.sin(this.t * 2.3) * 0.012 * (1 - Math.min(1, k)) * (1 - this.air)
    let pitch = clamp(this.ax * 0.5, -0.35, 0.35) + 0.13 * g, roll = clamp(-this.spin * 0.035 * Math.min(1, k), -0.3, 0.3) + (wheels ? 0 : Math.cos(this.phase) * 0.06 * g), turn = 0, y = hop * bounce * H * Math.min(1, g), sink = 0
    if (!ground && !held) pitch += clamp(-m.vy * 0.018, -0.2, 0.22) * Math.min(1, k + 0.3)
    if (act === 'glide') { pitch = 0.3 * Math.min(1, k); roll += Math.sin(this.t * 3) * 0.06 } else if (act === 'dash') pitch = 0.42 * (Math.abs(ahead) > 3 ? 1 : 0); else if (act === 'slide') { pitch = -0.5; sink = 0.02 } else if (act === 'wall') pitch = -0.12
    else if (act === 'rail') { turn = 0.95; roll = m.tilt * 0.35 + Math.sin(this.t * 5) * 0.03 } else if (act === 'climb') { roll = Math.sin(this.phase) * 0.09; y = 0 } else if (act === 'rope') { roll = 0; pitch = 0 } else if (act === 'hang') roll = Math.sin(this.t * 2.2) * 0.03; else if (act === 'zip') pitch = -clamp(speed * 0.03, 0, 0.4); else if (act === 'hook') pitch = 0.55; else if (act === 'swing') { pitch = m.swing?.x ?? 0; roll = m.swing?.z ?? 0 } else if (lies) { pitch = 1.4; sink = act === 'belly' ? 0.3 : 0.08 }
    // Round and round while it whirls, and on to where it looked.
    const round = SPINS[m.move!]; if (round) this.whirl += round * dt; else if (this.whirl) { const to = Math.ceil(this.whirl / 6.2832 - 0.05) * 6.2832; this.whirl = damp(this.whirl, to, 16, dt); if (to - this.whirl < 0.02) this.whirl = 0 }
    this.pitch = damp(this.pitch, pitch, 13, dt); this.roll = damp(this.roll, roll, 11, dt); this.side = damp(this.side, turn, 12, dt); this.sink = damp(this.sink, sink, 12, dt)
    let over = 0; if (this.flip > 0) { this.flip = Math.max(0, this.flip - dt / (act === 'pound' ? 0.24 : 0.42)); const u = 1 - this.flip; over = u * u * (3 - 2 * u) * Math.PI * (this.back ? -2 : 2); if (!this.flip) over = 0 }
    const q = 1 + clamp(this.s + breath, -0.55, 0.5), p = this.pivot, a = this.pitch + over, w = 1 / Math.sqrt(q); p.rotation.set(a, this.side + this.whirl, this.roll, 'YXZ'); p.scale.set(w, q, w)
    // Flips, and whoever lies on the air, turn about the middle, everything else about the feet.
    this.lie = damp(this.lie, +lies, 13, dt); const c = H * 0.5 * q * (over ? 1 : this.lie); p.position.set(0, y - this.sink * H + c - Math.cos(a) * c, -Math.sin(a) * c)
    if (act === 'swing') { _c.set(0, H, 0).applyEuler(p.rotation); p.position.set(-_c.x, H - _c.y, -_c.z) } // it hangs by its hands, not by its feet
    if (this.limbs.length) this.move(dt, m, act, g, ahead)
  }
  private move(dt: number, m: Motion, act: string, g: number, ahead: number) {
    const t = this.t, air = this.air, up = clamp(m.vy * 0.12, -1, 1); if ((this.blink -= dt) < -0.13) this.blink = 1.4 + fxRng.next() * 3.4
    for (const l of this.limbs) {
      const { o, turn: r } = l, sw = Math.sin(this.phase + l.phase + (l.side > 0 ? 0 : Math.PI)); let x = 0, y = 0, z = 0
      if (l.role === 'leg') {
        x = sw * 0.75 * Math.min(1.25, g); if (air > 0.02) x += air * (l.side > 0 ? -0.75 : 0.55) * (act === 'glide' || act === 'wall' ? 0.4 : 1)
        if (act === 'dive' || act === 'belly') x = 0.15 * l.side; else if (act === 'slide' || act === 'pound') x = -1.35; else if (act === 'climb' || act === 'rope') x = -0.4 + sw * 0.5; else if (act === 'hook') x = 0.7 + l.side * 0.25; else if (act === 'hang' || act === 'zip' || act === 'swing') x = 0.15 + Math.sin(t * 3 + l.side) * 0.12; else if (act === 'rail') { x = -l.side * 0.35; z = l.side * 0.25 } else if (act === 'crouch') x = -l.side * 0.35
        o.position.y = l.at.y + Math.max(0, Math.cos(this.phase + l.phase + (l.side > 0 ? 0 : Math.PI))) * 0.05 * this.height * Math.min(1, g)
      } else if (l.role === 'arm') {
        x = -sw * 0.8 * Math.min(1.25, g); z = l.side * (0.06 + Math.sin(t * 2.3) * 0.02 + 0.1 * g + air * (0.5 - Math.min(0, up) * 1.4))
        if (act === 'glide') { x = 0; z = l.side * 1.5 } else if (act === 'hang' || act === 'zip' || act === 'swing') { x = -Math.PI; z = 0 } else if (act === 'hook') { x = l.side < 0 ? -2.5 : 1; z = l.side * 0.15 } else if (act === 'climb' || act === 'rope') { x = -2.3 + sw * 0.6; z = 0 } else if (act === 'wall') { x = l.side > 0 ? -2.2 : -1; z = 0 } else if (act === 'dash') { x = 1.1; z = l.side * 0.25 } else if (act === 'rail') { x = 0; z = l.side * (1.2 + Math.sin(t * 6) * 0.12) } else if (act === 'pound') { x = -2.6; z = l.side * 0.3 } else if (act === 'dive' || act === 'belly') { x = -2.9; z = l.side * 0.12 }
      } else if (l.role === 'wing') { const f = act === 'glide' ? Math.sin(t * 5) * 0.12 : air > 0.3 ? Math.sin(t * 26) * 0.7 : Math.sin(t * 2.3) * 0.05; z = l.side * (f + (act === 'glide' ? 0 : air > 0.3 ? 0.1 : -0.25)) }
      else if (l.role === 'wheel') { o.rotation.x += ahead * dt / l.r; continue }
      else if (l.role === 'head') { x = -this.pitch * 0.7 + Math.sin(t * 2.3) * 0.02; y = clamp(this.spin * 0.05, -0.4, 0.4); z = -this.roll * 0.5 }
      else if (l.role === 'eye') { o.scale.y = l.tall * (this.blink < 0 ? 0.12 : 1); continue }
      else { // loose things trail behind and swing on
        const wx = clamp(ahead * 0.05, -0.6, 0.9) + clamp(-m.vy * 0.05, -0.8, 0.8), wz = clamp(-this.spin * 0.08, -0.6, 0.6) + Math.sin(t * 1.7 + l.side) * 0.05; l.vx += ((wx - l.x) * 90 - l.vx * 7) * dt; l.x += l.vx * dt; l.vz += ((wz - l.z) * 90 - l.vz * 7) * dt; l.z += l.vz * dt; o.rotation.set(r.x + l.x, r.y, r.z + l.z); continue
      }
      const e = 1 - Math.exp(-24 * dt); l.x += (x - l.x) * e; l.z += (z - l.z) * e; l.vx += (y - l.vx) * e; o.rotation.set(r.x + l.x, r.y + l.vx, r.z + l.z)
    }
  }
}
