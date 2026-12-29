// Somebody who drives a real vehicle through the streets: police, a computer player, a taxi. He is one more car in the sums (Flow), with the same right of way as everybody, and the vehicle follows that car.
// Only when he is close to whom he is after does he leave the lanes and go straight for him.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import { clamp, wrapAngle } from '../../core/math'
import type { Vehicle } from '../vehicle'
import { trafficOf } from '../traffic'
import { Car } from './flow'
import { here, type Lane } from './net'

export interface Driving { /** Metres per second at most. Default what is allowed there. */ top?: number; /** With a siren: no light counts, others make way. */ rush?: boolean; /** Goes for its goal itself, off the lanes, when it is near and nothing is in between. */ straight?: boolean; /** The police are after it: it stops at no light and drives faster than it may. */ flees?: boolean }
const _a = new Vector3(), _b = new Vector3(), at = here()
export class Chauffeur {
  /** @internal */ car?: Car; /** It has pulled up beside the place it was led to. */ there = false; private asked = -9; private aim = new Vector3(Infinity, 0, 0); private end?: { lane: Lane; s: number }; private back = 0; private still = 0; private turn = 1
  /** press: what is done with gas, brake and wheel. Default: the vehicle does it. */
  constructor(readonly g: Game, readonly v: Vehicle, private press: (c: { gas: number; brake: number; steer: number }) => void = (c) => { v.drive({ ...c, drift: false }) }) {}
  /** Drives on for one step towards a place, or just along. Gives the metres that are left, as the crow flies. */
  step(dt: number, to?: Vector3, o: Driving = {}): number {
    const { g, v } = this, T = trafficOf(g), { speed } = v, left = to ? Math.hypot(to.x - v.pos.x, to.z - v.pos.z) : Infinity; if (!T) return left
    this.there = false; if (this.back > 0) { this.back -= dt; this.press({ gas: 0, brake: 1, steer: this.turn }); return left }
    if (to && (o.straight && left < 30 || left < 9 && !T.net.beside(to.x, to.z, 9.5) /* there it pulls up in its lane: nobody drives on the pavement */) && this.open(to)) { this.leave(); this.go(to.x, to.z, o.straight ? o.top ?? 14 : 2 + left * 0.7, dt); return left }
    const c = this.car ??= this.join(o); if (!c) { const l = T.net.lane(v.pos.x, v.pos.z, v.yaw, 40); if (l) { l.lane.path.at(Math.min(l.lane.len, l.s + 8), at); this.go(at.x, at.z, 5, dt) } return left }
    c.rush = !!o.rush; if (o.rush || o.flees) c.heed = 0; if (o.flees) c.fear = 1; if (to && (g.time - this.asked > 1.5 && this.aim.distanceToSquared(to) > 9 || !c.route && !o.rush && g.time - this.asked > 3)) {
      this.asked = g.time; this.aim.copy(to); const from = c.lane.turn ? c.lane.turn.into : c.lane; c.route = T.net.way(from, to.x, to.z, o.rush ? undefined : c.lane.turn ? 0 : c.s + 4); if (!c.lane.turn && !c.goes && c.route[1]) c.next = c.route[1]; const lane = c.route[c.route.length - 1]; this.end = { lane, s: clamp(lane.path.near(to.x, to.z).s, c.half + 1, lane.len - c.half - 1) }
    } if (!to) this.end = undefined
    // Beside the place it pulls up, in its lane, as a cab does; also across the road from it, if it would have to go round the block to be on its side.
    if (to && !o.rush && !c.lane.turn && this.end && this.end.lane !== c.lane) { const n = c.lane.path.near(to.x, to.z); if (Math.abs(n.side) < 9.5 && n.s > c.s && n.s < c.lane.len - c.half) { this.end = { lane: c.lane, s: Math.max(c.half + 1, n.s) }; c.route = [c.lane] } }
    const { end } = this, room = end && c.lane === end.lane && (c.route?.length ?? 1) < 2 + (c.route?.indexOf(c.lane) ?? 0) ? end.s - c.s : Infinity; c.held = !o.rush && room > -3 && room < 0.6 + c.v * c.v / 9
    // Nobody gets through there: back a little, and once more from where it stands then.
    if (c.why === 'thing' && c.wait > 12) { this.back = 1.8; this.turn = -this.turn; this.leave(); return left }
    // It keeps up with its car in the sums; if it is pushed away from there, it takes its place anew.
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), dx = c.x - v.pos.x, dz = c.z - v.pos.z, gap = dx * sin + dz * cos; if (dx * dx + dz * dz > 30 || Math.abs(wrapAngle(c.yaw - v.yaw)) > 1.1) { this.leave(); return left }
    if (o.top !== undefined && c.v > o.top) c.v = o.top; T.flow.ahead(c, 2.6 + Math.abs(speed) * 0.34, at); this.go(at.x, at.z, Math.max(0, c.v + clamp(gap * 1.6, -5, 5)), dt, c.v < 0.3 && gap < 0.6); this.there = c.held && c.v < 0.1 && Math.abs(speed) < 0.4; return left
  }
  /** Is nothing solid between it and a place, and nobody to be run over? */
  private open(to: Vector3) {
    const { g, v } = this, T = trafficOf(g)!; if (!g.physics.clear(_a.set(v.pos.x, v.pos.y + 0.8, v.pos.z), _b.set(to.x, to.y + 0.8, to.z), [v])) return false; const dx = to.x - v.pos.x, dz = to.z - v.pos.z, l = Math.hypot(dx, dz) || 1
    const free = (x: number, z: number, r: number) => { const f = ((x - v.pos.x) * dx + (z - v.pos.z) * dz) / l, s = Math.abs((x - v.pos.x) * dz - (z - v.pos.z) * dx) / l; return f < 1.5 || f > l - 3 || s > v.half.x + r }; return T.folk.people.every((p) => free(p.x, p.z, 0.7)) && [...T.near.autos.values()].every((a) => free(a.pos.x, a.pos.z, 1.6)) && g.vehicles.every((x) => x === v || free(x.pos.x, x.pos.z, 1.5))
  }
  /** Takes its place among the cars on the road. */
  private join(o: Driving): Car | undefined {
    const { v, g } = this, T = trafficOf(g)!, q = T.net.lane(v.pos.x, v.pos.z, v.yaw, 7); if (!q || q.lane.turn || Math.abs(q.side) > 4) return; q.lane.path.at(q.s, at); if (at.dx * Math.sin(v.yaw) + at.dz * Math.cos(v.yaw) < 0.4) return
    const len = v.half.z * 2, c = new Car(0, { len, wide: v.half.x * 2 - 0.1, base: len * 0.58, top: o.top ?? (o.rush ? 27 : 15), pull: o.rush ? 5 : 3 }, 1.05); c.led = v; c.rush = !!o.rush; if (!T.flow.put(c, q.lane, clamp(q.s, c.half + 0.5, q.lane.len - c.half - 0.5), Math.max(0, v.speed))) return; c.side = c.tail = clamp(q.side, -2, 2); this.asked = -9; this.aim.x = Infinity; return c
  }
  /** Off the lanes: the sums forget about it. */ leave() { if (this.car) trafficOf(this.g)?.flow.drop(this.car); this.car = undefined }
  /** Is somebody before its bumper? The sums look after those on the crossings; here it is everybody, wherever a real car has got to. */
  private walks() { const { v } = this, s = Math.sin(v.yaw), k = Math.cos(v.yaw), far = v.half.z + 0.8 + Math.max(0, v.speed) * 0.6; for (const p of trafficOf(this.g)!.folk.people) { const x = p.x - v.pos.x, z = p.z - v.pos.z, f = x * s + z * k; if (f > 0 && f < far && Math.abs(x * k - z * s) < v.half.x + 0.45 && p.mood !== 'dead' && Math.abs(p.y - v.pos.y) < 2) return true } return false }
  /** Wheel and pedals towards a point, at so many metres per second. */
  private go(x: number, z: number, want: number, dt: number, stands = false) {
    stands ||= this.walks(); const { v } = this, { speed } = v, off = wrapAngle(Math.atan2(x - v.pos.x, z - v.pos.z) - v.yaw); this.still = !stands && want > 2 && Math.abs(speed) < 0.6 ? this.still + dt : 0
    if (this.still > 1.1) { this.still = 0; this.back = 1.2; this.turn = off > 0 ? 1 : -1; this.leave(); return } if (Math.abs(off) > 2.2) { this.press({ gas: speed < 4 ? 0.7 : 0, brake: speed > 5 ? 1 : 0, steer: off > 0 ? -1 : 1 }); return }
    if (stands) { this.press({ gas: 0, brake: speed > 0.25 ? 1 : 0, steer: 0 }); return } this.press({ gas: speed < want ? clamp((want - speed) * 0.7, 0.15, 1) : 0, brake: speed > want + 0.8 ? clamp((speed - want) * 0.25, 0.1, 1) : 0, steer: clamp(-off * 2.6, -1, 1) })
  }
}
