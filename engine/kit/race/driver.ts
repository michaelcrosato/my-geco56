// Computer drivers: they follow the racing line, brake for what is ahead, drift for the boost, pass and block, and slip up now and then.
import { Vector3 } from 'three'
import { angleTo, clamp, damp, lerp, Rng, smooth, yawOf } from '../../core/math'
import type { Vehicle } from '../vehicle'
import type { Track, TrackSpot } from '../../world/track'
import type { Gate, Way } from './course'
import { follow, free } from './craft'

export interface DriverTraits {
  /** 0..1: how close to the ideal line and speed, how well it drifts. */ skill: number
  /** 0..1: how hard it fights for its place. */ nerve: number
  /** -1..1: the side of the road it likes. */ lane: number
}
/** Something on the road: where along it and to the side, how wide, and the side to pass it on, if there is only one. */
export interface Hazard { x: number; z: number; r: number; s: number; side: number; /** 1 passes it on its right, -1 on its left. */ pass?: number; /** Metres a second it goes to the right. */ v?: number; /** Too large, or too well announced, to be overlooked. */ plain?: boolean }
/** What a driver may look at: who else is there, what lies on the road, whether it wants an item. */
export interface Scene { vehicles: Vehicle[]; hazards: Hazard[]; boxes: { s: number; side: number; up: boolean }[]; wants: boolean }

export class Driver {
  readonly rng: Rng
  /** -1..1: above 0 it has ground to make up and takes every chance, below 0 it can afford to let some go. */ push = 0
  /** How fast it takes a corner, as a part of what is possible. */ ease = 1
  /** Where it steers just now, some metres ahead. */ readonly aim = new Vector3(); /** false while its thoughts only move the hands of a person. */ hands = true
  /** Where it comes to rest once it is home, on a way with an end: metres along, and to the side. */ rest?: { s: number; side: number }
  /** What it is up to, for tools and tests. */ mood: 'race' | 'pass' | 'block' | 'back up' | 'slip' = 'race'
  private side = 0; private passing = 0; private passT = 0; private slipT = 0; private slip: 'wide' | 'late' | 'lift' = 'wide'; private slipBy = 0; private backT = 0; private steer = 0; private calm = 0; private wantLevel = 2; private holdT = 0; private cut = -1; private seen = -1; private known = new WeakMap<object, number>(); private ways = new WeakMap<object, number>()
  constructor(readonly v: Vehicle, readonly track: Way, readonly traits: DriverTraits, seed: string) { this.rng = new Rng(`driver/${seed}`); this.side = v.near.side }
  /** Decides this step's controls and writes them to the vehicle. Returns seconds it has been stuck. */
  think(dt: number, scene: Scene): number {
    const { v, track, traits, rng } = this, T = v.tune, L = track.line, near = v.near, n = L.n, len = track.length, s = near.t * len, speed = v.vel.length(), c = v.controls, { skill, nerve } = traits
    if (T.nitro > 0) { const open = Math.abs(track.bend[near.i]) < 1 / 90 && Math.abs(track.bend[(near.i + 12) % n]) < 1 / 90; c.boost = open && (v.nitro > 0.85 || (c.boost && v.nitro > 0.06)) } const idle = v._idle(dt)
    if (idle > 1.1 && this.backT <= 0) this.backT = 0.9
    // Home and at rest: there it stays, on a slope as well.
    if (this.rest) { if (v.held) return 0; this.calm = speed < 1.5 && s > this.rest.s - 12 ? this.calm + dt : 0; if (this.calm > 0.25) { v.held = true; return 0 } }
    // The bend of the ideal line some metres ahead.
    const at = (m: number) => { let i = Math.floor((s + m) / len * n); i = track.closed ? (i % n + n) % n : clamp(i, 0, n - 1); return i }, bend = (m: number) => track.bend[at(m)]
    // Slips: rarer the better the driver.
    if (this.slipT > 0) this.slipT -= dt; else if (rng.next() < dt * lerp(0.11, 0.008, skill)) { this.slip = rng.pick(['wide', 'late', 'lift'] as const); this.slipT = rng.range(0.5, 1.5) * lerp(1.2, 0.6, skill); this.slipBy = rng.range(1.2, 3.2) * (rng.chance(0.5) ? 1 : -1) }
    const slip = this.slipT > 0 ? this.slip : null
    // Where on the road it would like to be.
    const own = free(v), big = Math.max(1, v.half.x / 0.85), edge = Math.max(1.15, v.half.x + 0.3), /* What turns slowly has to look further ahead, or it sways from side to side. */ look = Math.max(Math.min(5.5, 2 + T.speed * 0.25) + speed * lerp(0.46, 0.38, skill), track.lanes ? speed / T.turn : 0), i = at(look), half = Math.max(edge + 0.1, Math.min(L.half[near.i], L.half[i])); let want = track.best[i] * lerp(0.62, 0.97, skill) + traits.lane * (track.lanes ?? 1) * big * lerp(1.5, 0.45, skill) * (1 - smooth(1 / 90, 1 / 30, Math.abs(track.bend[i])))
    if (slip === 'wide') want += this.slipBy
    if (this.passT > 0) this.passT -= dt; let blocked = 0, gapAhead = Infinity; const mine = near.side
    for (const o of scene.vehicles) {
      if (o === v || !o.alive) continue; let d = (o.near.t - near.t) * len; if (track.closed) { if (d > len / 2) d -= len; else if (d < -len / 2) d += len } const beside = o.near.side - mine
      if (d > 0.5 && d < 5 * big + speed * 0.55 && Math.abs(beside) < 2.5 * big) { const closing = speed - o.vel.length(); if (d < gapAhead) { gapAhead = d; if ((closing > -1.5 || o.spinning) && this.passT <= 0) { const room = o.near.side + (o.near.side > 0 ? -1 : 1) * 2.9 * big, by = Math.abs(o.near.side) < 1.2 ? (track.best[i] > o.near.side ? 1 : -1) : -Math.sign(o.near.side); this.passing = clamp(Math.abs(o.near.side) < 1.2 ? o.near.side + by * 2.9 * big : room, -half + edge + 0.05, half - edge - 0.05); this.passT = lerp(1.4, 0.8, nerve) } } }
      else if (d < -2 && d > -11 && nerve > 0.45 && o.vel.length() > speed - 1 && Math.abs(bend(12)) < 1 / 80) blocked = clamp(beside, -1.7, 1.7) * (nerve - 0.35)
      // Shoulder to shoulder: give way, or lean on them.
      if (Math.abs(d) < Math.max(2.4, v.half.z + o.half.z) && Math.abs(beside) < 2.1 * big) want += (beside > 0 ? -1 : 1) * lerp(1.3, -0.5, nerve)
    }
    this.mood = slip ? 'slip' : this.passT > 0 ? 'pass' : blocked ? 'block' : 'race'; if (this.passT > 0 && gapAhead < 60) want = lerp(want, this.passing, 0.85); else want += blocked
    // Boxes and pads worth a small detour, things on the road worth avoiding.
    const pull = (ds: number, side: number, reach: number) => { let d = ds - s; if (track.closed) { if (d < -len / 2) d += len; else if (d > len / 2) d -= len } if (d > 3 && d < reach && Math.abs(side - mine) < 1.5 + d * 0.16) { want = lerp(want, side, 0.8 * smooth(reach, reach * 0.6, d)); return true } return false }
    if (scene.wants) { let best: { s: number; side: number } | undefined, bd = 1e9; for (const b of scene.boxes) { if (!b.up) continue; let d = b.s - s; if (d < -len / 2) d += len; if (d < 3 || d > 34) continue; const k = Math.abs(b.side - mine) + d * 0.05; if (k < bd) { bd = k; best = b } } if (best) pull(best.s, best.side, 34) }
    if (skill > 0.25 && this.push > -0.4) for (const p of track.pads) if (p.open !== false) pull(p.s, p.side, 26); if (skill > 0.5) for (const r of track.ramps) if (r.open !== false) pull(r.s, r.side, 22)
    for (const h of scene.hazards) {
      let d = h.s - s; if (track.closed) { if (d < -len / 2) d += len; else if (d > len / 2) d -= len } if (d < 1 || d > 44) continue
      // Where it will be when one gets there, and past it on the side one is on, if there is room: nobody crosses in front of it, or thinks again.
      let at = h.side; const by = h.r + edge + 0.3, rim = half - h.r; if (h.v) { at += h.v * d / Math.max(9, speed); if (Math.abs(at) > rim) at = Math.sign(at) * (2 * rim - Math.abs(at)) }
      if (!this.notices(h)) continue; let way = h.pass ?? (h.v ? undefined : this.ways.get(h)); if (way === undefined) { way = (Math.abs(mine - at) > 0.5 ? mine : want) > at ? 1 : -1; if (Math.abs(at + way * by) > half - edge + 0.05) way = -way; this.ways.set(h, way) } if ((want - at) * way < by) want = at + way * by
    }
    // Mud, ice and oil: past them where there is room, over them with care where there is none. Before a gap nothing counts but speed.
    let slick = 1, leap = false; for (const z of track.zones) { let d = z.s - s; if (track.closed) { if (d < -len / 2) d += len; else if (d > len / 2) d -= len } if (d > 8 + speed * 1.2 || d < -z.l) continue; const l = z.side - z.w / 2 + half, r = half - z.side - z.w / 2; if (Math.max(l, r) > 2.1 && this.notices(z)) { const right = mine > z.side ? r > 2.1 : l <= 2.1, edge = z.side + (right ? 1 : -1) * (z.w / 2 + 1); if (right ? want < edge : want > edge) want = edge } else if (z.kind !== 'mud') slick = 0.72 }
    for (const q of track.gaps) { let d = q.s - s; if (track.closed && d < -len / 2) d += len; if (d < 46 && d > -q.l - 2) { leap = true; want *= 0.5 } }
    want = this.rest?.side ?? clamp(want, -half + edge, half - edge); this.side = damp(this.side, want, lerp(2.2, 4.2, skill), dt)
    // A shortcut, if it knows one and feels like it.
    let goal: TrackSpot | undefined, lane: Track['line'] | undefined, done = 0
    if (track.cuts.length) {
      /** Metres past the mouth of one, below 0 before it. */ const past = (b: Track['cuts'][number]) => ((near.t - b.from + 1.5) % 1 - 0.5) * len
      if (near.cut >= 0) this.cut = near.cut; else if (this.cut >= 0) { const b = track.cuts[this.cut], m = past(b); if (!b.open && m < 0 || m > 32 || m < -60) this.cut = -1 }
      else track.cuts.forEach((b, k) => { const m = past(b); if (m > -46 && m < -8 && this.seen !== k) { this.seen = k; if (b.open && b.gain > 3 && rng.next() < 0.16 + 0.5 * skill + this.push * 0.35) this.cut = k } else if ((m < -70 || m > 20) && this.seen === k) this.seen = -1 })
      if (this.cut >= 0) { const b = track.cuts[this.cut], long = b.line.length; done = near.cut >= 0 ? clamp(((near.t - b.from + 1) % 1) / ((b.to - b.from + 1) % 1)) * long : past(b); if (done > -look) { lane = b.line; goal = done + look > long ? track.along(b.to * len + done + look - long, 0) : track.cutAt(this.cut, Math.max(0, done + look) / long) } }
    }
    const to = goal ?? track.along(s + look, this.side), { aim } = this, over = track.closed ? 0 : s + look - len; aim.copy(to.pos)
    // Past its end a way goes on straight ahead, but nobody goes far. What flies goes round above it.
    if (over > 0) { aim.addScaledVector(to.dir, over); if (v.flies && s > len - 2) { const h = yawOf(v.vel.x, v.vel.z) + 0.35; aim.set(v.pos.x + Math.sin(h) * 100, to.pos.y + 12, v.pos.z + Math.cos(h) * 100) } }
    // Whoever is fast looks far beyond the next gate: the straight way there has to lead between its posts all the same.
    const q = (v.data.racer as { gate?: Gate } | undefined)?.gate, before = q ? (v.pos.x - q.pos.x) * q.dir.x + (v.pos.z - q.pos.z) * q.dir.z : 0, behind = q ? (aim.x - q.pos.x) * q.dir.x + (aim.z - q.pos.z) * q.dir.z : 0; if (q && before < -1 && behind > 0) {
      const { pos: p, right: r } = q, k = before / (before - behind), at = (f: 'x' | 'y' | 'z') => lerp(v.pos[f], aim[f], k) - p[f], beside = at('x') * r.x + at('z') * r.z, up = v.flies ? at('y') : 0, off = Math.hypot(beside, up), room = Math.max(0.5, q.width / 2 - edge - 0.5), f = room / off
      if (off > room) aim.set(p.x + r.x * beside * f, v.flies ? p.y + up * f : lerp(v.pos.y, aim.y, k), p.z + r.z * beside * f).sub(v.pos).divideScalar(k).add(v.pos)
    }
    const dx = aim.x - v.pos.x, dz = aim.z - v.pos.z, dist = Math.hypot(dx, dz) || 1, goes = speed > 4 ? yawOf(v.vel.x, v.vel.z) : v.yaw, /* On water and snow one slides on for a while the way one went: the nose tells sooner where that will lead. */ go = goes + (track.lanes ? angleTo(goes, v.yaw) * 0.5 : 0), err = -angleTo(go, yawOf(dx, dz)), curve = 2 * Math.sin(clamp(err, -1.5, 1.5)) / dist
    // How fast the road ahead allows: tightest place within braking distance, for tyres or for a drift.
    const canDrift = T.drift > 0 && skill > 0.18 && !leap, most = slick * T.turn * (canDrift ? lerp(0.85, 1.18, skill) * Math.max(0.8, T.drift) : 0.8); const ease = clamp(this.ease, 0.45, 1.1); let limit = Infinity; for (let m = 0; m < 14 + speed * 1.1; m += 3) { const b = Math.abs(bend(m)) * lerp(1.12, 0.97, skill); if (b > 1 / 120) limit = Math.min(limit, Math.sqrt((most * ease / b) ** 2 + 2 * T.brake * 0.5 * m)) }
    if (lane) { limit = T.speed; for (let m = 0; m < 10 + speed; m += 2) { const i = Math.round((done + m) / lane.step), b = i >= 0 && i < lane.n ? Math.abs(lane.bend[i]) : 0; if (b > 1 / 90) limit = Math.min(limit, Math.sqrt((T.turn * 0.95 * ease / b) ** 2 + 2 * T.brake * 0.5 * m)) } } if (slip === 'late') limit *= 1.35; if (this.rest) limit = Math.min(limit, Math.sqrt(T.brake * Math.max(0, this.rest.s - s)))
    let gas = 1, brake = 0; if (leap) limit = Infinity; if (speed > limit + 1.5) { gas = 0; brake = clamp((speed - limit) / 6) } else if (speed > limit) gas = 0.4; if (slip === 'lift') gas = 0.25; if (Math.abs(err) > 1.1) { gas = Math.min(gas, 0.5); if (speed > 9) brake = Math.max(brake, 0.6) } 
    // Drifting: begin where the road turns for long enough, ease in and out to hold the line, let go for the exit.
    let turnAhead = 0; for (let m = 2; m < 10 + speed * 1.3; m += 2) turnAhead += bend(m) * 2; const soon = bend(3 + speed * 0.16), dir = Math.sign(turnAhead); let drift = false
    if (v.drifting) {
      const w = v.vel.length() * curve * v.drifting / (T.turn * T.drift), tight = (w - 0.28) / 0.94, exit = Math.abs(bend(6 + speed * 0.25)) < 1 / 75 && turnAhead * v.drifting < 0.3; this.steer = damp(this.steer, clamp(tight * 2 - 1, -1, 1) * v.drifting, 16, dt)
      drift = !(tight < -0.32 || (exit && (v.level >= this.wantLevel || tight < 0.05)) || (v.level >= 3 && tight < 0.4)) && speed < limit + 9; brake = Math.min(brake, 0.5); if (!drift) this.wantLevel = rng.chance(skill + this.push * 0.4) ? 2 : 1
    } else {
      const most2 = Math.min(speed / Math.max(0.1, T.circle), T.turn * lerp(1.35, 0.74, smooth(0.25, 1.05, speed / T.speed))); this.steer = damp(this.steer, clamp(speed * curve * 1.25 / Math.max(0.2, most2) + clamp(err, -0.6, 0.6) * 0.35, -1, 1), lerp(9, 16, skill), dt)
      if (canDrift && v.grounded && speed > T.speed * 0.5 && Math.abs(turnAhead) > lerp(0.95, 0.62, skill) && soon * dir > 1 / 60 && Math.sign(err || dir) === dir && this.holdT <= 0 && !v.spinning && !goal) { drift = true; this.steer = dir }
    }
    this.holdT = Math.max(0, this.holdT - dt); if (v.drifting && !drift) this.holdT = 0.45
    if (v.airTime > 0.08 && v.airTime < 0.4 && !v.drifting && skill > 0.4 && track.ramps.length) drift = !c.drift
    if (!track.closed && !v.flies && s > (this.rest?.s ?? len - 2)) { gas = 0; brake = speed > 2 ? 1 : 0 }
    if (own) { this.go(speed, limit, gas, brake, dt); return idle }
    if (this.backT > 0) { this.backT -= dt; this.mood = 'back up'; c.gas = 0; c.brake = 1; c.steer = clamp(-err * 2, -1, 1); c.drift = false; return idle }
    c.gas = gas; c.brake = brake; c.steer = clamp(this.steer, -1, 1); c.drift = drift; return idle
  }
  /** Whoever has no wheel and pedals of ours is told where to go and how fast. Its own rules may not know of a race: then a driver who should be slower lets go of the gas now and then. */
  private go(speed: number, limit: number, gas: number, brake: number, dt: number) {
    const { v, aim } = this, c = v.controls, top = v.tune.speed * Math.min(1, v.pace); if (speed > top * 1.03 && limit > top) gas = Math.min(gas, 0.5)
    // Stuck: a few steps back and to one side.
    if (this.backT > 0) { this.backT -= dt; this.mood = 'back up'; const f = v.forward, side = v.id % 2 ? 6 : -6; aim.copy(v.pos).addScaledVector(f, -8); aim.x += f.z * side; aim.z -= f.x * side; gas = 1; brake = 0 }
    c.gas = gas; c.brake = brake; c.steer = clamp(-angleTo(v.yaw, yawOf(aim.x - v.pos.x, aim.z - v.pos.z)) * 2, -1, 1); if (this.hands) follow(v, aim, brake > 0.2 ? -brake : gas)
  }
  /** Sees a trap on the road, or misses it. Decided once for each. */
  private notices(h: object) { let r = this.known.get(h); if (r === undefined) this.known.set(h, r = this.rng.next()); return r < ((h as Hazard).plain ? lerp(0.88, 1, this.traits.skill) : lerp(0.45, 0.93, this.traits.skill)) }
}
