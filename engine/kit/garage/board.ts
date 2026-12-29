// In and out of a vehicle by its door: he goes there, opens it, pulls out whoever sits at the wheel, sits down and shuts it. All of it in steps; the car stands still meanwhile, and whoever is struck lets go.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { guard } from '../../core/errors'
import { clamp, smooth, wrapAngle } from '../../core/math'
import type { Nimble } from '../../char/skills'
import type { Vehicle } from '../vehicle'

/** Seconds for each part of it: the way to the door (at most), the door, pulling, sitting down or getting up. */
const COME = 0.9, OPEN = 0.3, PULL = 0.62, SIT = 0.5
/** The door by which one gets to the wheel. Nothing where it has none, as a jeep. */
export const doorOf = (v: Vehicle) => { const l = v.rig.motor?.names ?? []; return [v.rig.seat.position.x < -0.05 ? 'door_r' : 'door_l', 'door_r', 'door_l'].find((n) => l.includes(n)) }
type Part = 'come' | 'open' | 'pull' | 'haul' | 'sit' | 'rise'
const _p = new Vector3()
export class Boarding {
  private part: Part; private t = 0; private from = new Vector3(); readonly done: Promise<boolean>; private ends!: (ok: boolean) => void; private pulled = false; private hp: number; over = false
  /** out: he gets out. pull: somebody else sits there; called when he is dragged out. Whoever sits there with arms and legs of his own is taken hold of, and lands on the road. */
  constructor(readonly v: Vehicle, readonly who: Entity, readonly out: boolean, readonly pull?: () => void) {
    this.done = new Promise((r) => { this.ends = r }); this.hp = who.hp; const x = who as any; this.part = out ? 'rise' : 'come'
    if (!out) { who.body?.rb.setEnabled(false); who.vel.set(0, 0, 0); x._move = (dt: number) => x.anim?.advance?.(dt, 0) } else this.door(true)
    this.begin()
  }
  private get x() { return this.who as any }
  /** 1: the wheel is on the left. A thing without doors is climbed into. */ private get side() { return this.v.rig.seat.position.x < -0.05 ? -1 : 1 }
  private door(on: boolean) { const n = doorOf(this.v); if (n) void this.v.open(n, on, on ? 0.28 : 0.4) }
  /** Where he stands to open it, and which way he looks then. */
  private spot(out = _p) { const s = this.v.rig.seat.position, k = this.v.scale.x; return out.copy(this.v.local(this.side * (this.v.half.x / k + 0.42), 0, s.z - 0.1)) }
  private play(move: string, speed = 1, loop = false) { guard('vehicle rider', () => this.x.play?.(move, { speed, loop, fade: 0.12 })) }
  private begin() {
    this.t = 0; this.from.copy(this.who.pos)
    if (this.part === 'come') this.play('run', 1, true); else if (this.part === 'open') { this.play('open_door', 1.5); this.door(true) } else if (this.part === 'pull') this.play('throw', 1.1); else if (this.part === 'sit') this.play('sit', 1.7); else this.play('stand_up', 1.7)
  }
  private next(p: Part) { this.part = p; this.begin() }
  /** Both hands on whoever sits there, and out with him. On his own feet for that, and not for the way in. */
  private hauls(): boolean {
    const { v, x } = this, by = (this.who as Nimble).skills?.by, him = v.rider as Nimble | undefined; if (!by?.makes || !him?.skills?.by?.makes) return false; const { x: X, z } = v.rig.seat.position; v.leave(); him.pos.copy(v.local(X, 0.1, z)); him.yaw = v.yaw; him._snap()
    delete x._move; this.who.body?.rb.setEnabled(true); x.stop?.(); this.part = 'haul'; this.t = 0; return by.makes(him, 'hauls', 'hauled', () => { if (this.pull) guard('vehicle pull', this.pull) })
  }
  /** Once a step, from the vehicle. */
  step(dt: number) {
    const { who, v } = this; if (this.over) return; if (!who.alive || !v.alive || !this.out && this.hp - who.hp > 0.5) { this.stop(false); return } this.t += dt; const { t } = this, at = this.spot(), face = v.yaw - this.side * Math.PI / 2
    if (this.part === 'come') {
      const dx = at.x - who.pos.x, dz = at.z - who.pos.z, d = Math.hypot(dx, dz), go = Math.min(d, 4.2 * dt); if (d > 0.02) { who.pos.x += dx / d * go; who.pos.z += dz / d * go; who.pos.y += (at.y - who.pos.y) * 0.2 } who.yaw += wrapAngle((d > 0.35 ? Math.atan2(dx, dz) : face) - who.yaw) * 0.25; if (d < 0.05 && Math.abs(wrapAngle(face - who.yaw)) < 0.3 || t > COME) { who.pos.copy(at); this.next('open') } return
    }
    if (this.part === 'open') { who.pos.copy(at); who.yaw += wrapAngle(face - who.yaw) * 0.3; if (t > OPEN && !(v.rider && this.hauls())) this.next(this.pull ? 'pull' : 'sit'); return }
    if (this.part === 'haul') { if (!(who as Nimble).skills?.by?.made || t > 2) { this.x._move = (d: number) => this.x.anim?.advance?.(d, 0); who.body?.rb.setEnabled(false); who.vel.set(0, 0, 0); this.next('sit') } return }
    if (this.part === 'pull') { who.pos.copy(at); who.yaw = face; if (!this.pulled && t > 0.26) { this.pulled = true; guard('vehicle pull', this.pull!) } if (t > PULL) this.next('sit'); return }
    const s = v.rig.seat.position, k = smooth(0, 1, clamp(t / SIT)), seat = v.local(s.x, Math.max(0, s.y - 0.52), s.z)
    if (this.part === 'sit') { who.pos.lerpVectors(at, seat, k); who.yaw = face + wrapAngle(v.yaw - face) * k; if (t >= SIT) { this.stop(true); this.door(false); v.enter(who) } return }
    who.pos.lerpVectors(seat, at, k); who.yaw = v.yaw + this.side * Math.PI / 2 * k; if (t >= SIT) this.stop(true)
  }
  /** Lets go of him where he is. */
  stop(ok: boolean) {
    if (this.over) return; this.over = true; const { who, v } = this, x = this.x; delete x._move; if (who.alive) { who.body?.rb.setEnabled(true); if (!ok) { this.spot(who.pos); who._snap() } guard('vehicle rider', () => x.stop?.()) } if (this.out || !ok) this.door(false); v._boards = undefined; this.ends(ok)
  }
}
