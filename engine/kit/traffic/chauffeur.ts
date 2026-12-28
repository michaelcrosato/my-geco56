// A driver made of sums: takes a vehicle through the streets to a place, or after somebody. It looks some metres ahead on its way, slows down for corners, swings round what stands there, and backs out when it is stuck.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp, wrapAngle } from '../../core/math'
import type { Vehicle } from '../vehicle'
import { trafficOf } from '../traffic'

export interface Driving { /** Metres per second at most. */ top?: number; /** Metres to the right of the middle of the road. */ side?: number; /** It minds nobody: no distance, no slowing down for others. */ bold?: boolean }
const _a = new Vector3(), _b = new Vector3()
export class Chauffeur {
  private way: Vector3[] = []; private i = 0; private asked = -9; private aim = new Vector3(Infinity, 0, 0); private back = 0; private still = 0; private turn = 1
  /** press: what is done with gas, brake and wheel. Default: the vehicle does it. */
  constructor(readonly g: Game, readonly v: Vehicle, private press: (c: { gas: number; brake: number; steer: number }) => void = (c) => { v.drive({ ...c, drift: false }) }) {}
  /** Drives on for one step towards a place. Gives the metres that are left, as the crow flies. */
  step(dt: number, to: Vector3, o: Driving = {}): number {
    const { g, v } = this, now = g.time, left = Math.hypot(to.x - v.pos.x, to.z - v.pos.z), speed = v.speed, top = o.top ?? 14
    // Near and in the open it goes straight there; else along the roads, asked for anew when the goal has moved.
    const direct = left < 26 && g.physics.clear(_a.set(v.pos.x, v.pos.y + 1, v.pos.z), _b.set(to.x, to.y + 1, to.z), [v])
    if (direct) { this.way = []; this.asked = -9 } else if (now - this.asked > 1.2 && (this.aim.distanceToSquared(to) > 64 || !this.way.length || now - this.asked > 6)) { this.asked = now; this.aim.copy(to); this.way = g.roads.route(v.pos, to, { wide: 3, yaw: v.yaw }) ?? [to.clone()]; this.i = 0 }
    const W = this.way, at = _a.copy(to); let slow = Infinity; if (W.length) {
      while (this.i < W.length - 2 && this.beyond(W[this.i], W[this.i + 1])) this.i++; let d = clamp(5 + Math.abs(speed) * 0.45, 6, 15), k = this.i; const p = _b.copy(v.pos); while (k < W.length - 1) { const l = Math.hypot(W[k + 1].x - p.x, W[k + 1].z - p.z); if (l >= d) break; d -= l; k++; p.copy(W[k]) } const n = W[Math.min(k + 1, W.length - 1)], l = Math.hypot(n.x - p.x, n.z - p.z) || 1, u = Math.min(1, d / l); at.set(p.x + (n.x - p.x) * u, 0, p.z + (n.z - p.z) * u)
      const side = o.side ?? 0; if (side) { at.x -= (n.z - p.z) / l * side; at.z += (n.x - p.x) / l * side } let run = 0; for (let j = this.i; j < Math.min(W.length - 2, this.i + 14); j++) { run += Math.hypot(W[j + 1].x - W[j].x, W[j + 1].z - W[j].z); const a = Math.abs(wrapAngle(Math.atan2(W[j + 2].x - W[j + 1].x, W[j + 2].z - W[j + 1].z) - Math.atan2(W[j + 1].x - W[j].x, W[j + 1].z - W[j].z))); if (a > 0.3) slow = Math.min(slow, Math.sqrt((5 + 8 * (1 - Math.min(1, a / 1.4))) ** 2 + 2 * 6 * Math.max(0, run - 7))) }
    }
    // Who is in the way? It swings out to where there is more room, and brakes if there is none.
    const T = trafficOf(g), sin = Math.sin(v.yaw), cos = Math.cos(v.yaw); let shift = 0, near = Infinity; const see = (x: number, z: number, vx: number, vz: number, wide: number) => { const dx = x - v.pos.x, dz = z - v.pos.z, f = dx * sin + dz * cos, r = -dx * cos + dz * sin; if (f < 1 || f > 5 + Math.abs(speed) * 1.1 || f > left - 1 || Math.abs(r) > v.half.x + wide + 0.5) return; const on = vx * sin + vz * cos; if (on > speed - 0.5 && f > 7) return; if (f < near) { near = f; shift = r > 0 ? r - v.half.x - wide - 1 : r + v.half.x + wide + 1 } }
    if (T) for (const a of T.near.autos.values()) see(a.pos.x, a.pos.z, a.vel.x, a.vel.z, 1.1); for (const x of g.vehicles) if (x !== v) see(x.pos.x, x.pos.z, x.vel.x, x.vel.z, x.half.x); if (near < Infinity) { at.x -= cos * shift; at.z += sin * shift }
    const want = Math.min(top, slow, near < 7 && !o.bold ? 4 : near < Infinity ? Math.max(6, top * 0.6) : Infinity, left < 14 && !o.bold ? 3 + left * 0.8 : Infinity), off = wrapAngle(Math.atan2(at.x - v.pos.x, at.z - v.pos.z) - v.yaw)
    // Stuck: back, with the wheel the other way.
    if (this.back > 0) { this.back -= dt; this.press({ gas: 0, brake: 1, steer: this.turn }); return left } this.still = Math.abs(speed) < 0.7 && want > 2 ? this.still + dt : 0; if (this.still > 0.9) { this.still = 0; this.back = 1.1; this.turn = off > 0 ? 1 : -1; return left }
    const behind = Math.abs(off) > 2 && left > 5, k = behind ? 6 : want; this.press({ gas: speed < k ? 1 : 0, brake: speed > k + 1.5 ? 1 : 0, steer: clamp(-off * 2.2, -1, 1) }); return left
  }
  private beyond(a: Vector3, b: Vector3) { const p = this.v.pos, dx = b.x - a.x, dz = b.z - a.z; return (p.x - b.x) * dx + (p.z - b.z) * dz > -2 * Math.hypot(dx, dz) || (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 16 }
}
