// Computer drivers: they follow the racing line, brake for what is ahead, drift for the boost, pass and block, and slip up now and then.
import { angleTo, clamp, damp, lerp, Rng, smooth, yawOf } from '../../core/math'
import type { Vehicle } from '../vehicle'
import type { Track, TrackSpot } from '../../world/track'

export interface DriverTraits {
  /** 0..1: how close to the ideal line and speed, how well it drifts. */ skill: number
  /** 0..1: how hard it fights for its place. */ nerve: number
  /** -1..1: the side of the road it likes. */ lane: number
}
/** Something on the road: where along it and to the side, how wide, and the side to pass it on, if there is only one. */
export interface Hazard { x: number; z: number; r: number; s: number; side: number; /** 1 passes it on its right, -1 on its left. */ pass?: number }
/** What a driver may look at: who else is there, what lies on the road, whether it wants an item. */
export interface Scene { vehicles: Vehicle[]; hazards: Hazard[]; boxes: { s: number; side: number; up: boolean }[]; wants: boolean }

export class Driver {
  readonly rng: Rng
  /** What it is up to, for tools and tests. */ mood: 'race' | 'pass' | 'block' | 'back up' | 'slip' = 'race'
  private side = 0; private passing = 0; private passT = 0; private slipT = 0; private slip: 'wide' | 'late' | 'lift' = 'wide'; private slipBy = 0; private backT = 0; private steer = 0; private wantLevel = 2; private holdT = 0; private cut = -1; private seen = -1; private aim = new WeakMap<object, number>()
  constructor(readonly v: Vehicle, readonly track: Track, readonly traits: DriverTraits, seed: string) { this.rng = new Rng(`driver/${seed}`); this.side = v.near.side }
  /** Decides this step's controls and writes them to the vehicle. Returns seconds it has been stuck. */
  think(dt: number, scene: Scene): number {
    const { v, track, traits, rng } = this, T = v.tune, L = track.line, near = v.near, n = L.n, len = track.length, s = near.t * len, speed = v.vel.length(), c = v.controls, { skill, nerve } = traits
    if (T.nitro > 0) { const open = Math.abs(track.bend[near.i]) < 1 / 90 && Math.abs(track.bend[(near.i + 12) % n]) < 1 / 90; c.boost = open && (v.nitro > 0.85 || (c.boost && v.nitro > 0.06)) } const idle = v._idle(dt)
    if (idle > 1.1 && this.backT <= 0) this.backT = 0.9
    // The bend of the ideal line some metres ahead.
    const at = (m: number) => { let i = Math.floor((s + m) / len * n); i = track.closed ? (i % n + n) % n : clamp(i, 0, n - 1); return i }, bend = (m: number) => track.bend[at(m)]
    // Slips: rarer the better the driver.
    if (this.slipT > 0) this.slipT -= dt; else if (rng.next() < dt * lerp(0.11, 0.008, skill)) { this.slip = rng.pick(['wide', 'late', 'lift'] as const); this.slipT = rng.range(0.5, 1.5) * lerp(1.2, 0.6, skill); this.slipBy = rng.range(1.2, 3.2) * (rng.chance(0.5) ? 1 : -1) }
    const slip = this.slipT > 0 ? this.slip : null
    // Where on the road it would like to be.
    const look = 5.5 + speed * lerp(0.46, 0.38, skill), i = at(look), half = Math.min(L.half[near.i], L.half[i]); let want = track.best[i] * lerp(0.62, 0.97, skill) + traits.lane * lerp(1.5, 0.45, skill) * (1 - smooth(1 / 90, 1 / 30, Math.abs(track.bend[i])))
    if (slip === 'wide') want += this.slipBy
    if (this.passT > 0) this.passT -= dt; let blocked = 0, gapAhead = Infinity; const mine = near.side
    for (const o of scene.vehicles) {
      if (o === v || !o.alive) continue; let d = (o.near.t - near.t) * len; if (track.closed) { if (d > len / 2) d -= len; else if (d < -len / 2) d += len } const beside = o.near.side - mine
      if (d > 0.5 && d < 5 + speed * 0.55 && Math.abs(beside) < 2.5) { const closing = speed - o.vel.length(); if (d < gapAhead) { gapAhead = d; if ((closing > -1.5 || o.spinning) && this.passT <= 0) { const room = o.near.side + (o.near.side > 0 ? -1 : 1) * 2.9, by = Math.abs(o.near.side) < 1.2 ? (track.best[i] > o.near.side ? 1 : -1) : -Math.sign(o.near.side); this.passing = clamp(Math.abs(o.near.side) < 1.2 ? o.near.side + by * 2.9 : room, -half + 1.2, half - 1.2); this.passT = lerp(1.4, 0.8, nerve) } } }
      else if (d < -2 && d > -11 && nerve > 0.45 && o.vel.length() > speed - 1 && Math.abs(bend(12)) < 1 / 80) blocked = clamp(beside, -1.7, 1.7) * (nerve - 0.35)
      // Shoulder to shoulder: give way, or lean on them.
      if (Math.abs(d) < 2.4 && Math.abs(beside) < 2.1) want += (beside > 0 ? -1 : 1) * lerp(1.3, -0.5, nerve)
    }
    this.mood = slip ? 'slip' : this.passT > 0 ? 'pass' : blocked ? 'block' : 'race'; if (this.passT > 0 && gapAhead < 60) want = lerp(want, this.passing, 0.85); else want += blocked
    // Boxes and pads worth a small detour, things on the road worth avoiding.
    const pull = (ds: number, side: number, reach: number) => { let d = ds - s; if (track.closed) { if (d < -len / 2) d += len; else if (d > len / 2) d -= len } if (d > 3 && d < reach && Math.abs(side - mine) < 1.5 + d * 0.16) { want = lerp(want, side, 0.8 * smooth(reach, reach * 0.6, d)); return true } return false }
    if (scene.wants) { let best: { s: number; side: number } | undefined, bd = 1e9; for (const b of scene.boxes) { if (!b.up) continue; let d = b.s - s; if (d < -len / 2) d += len; if (d < 3 || d > 34) continue; const k = Math.abs(b.side - mine) + d * 0.05; if (k < bd) { bd = k; best = b } } if (best) pull(best.s, best.side, 34) }
    if (skill > 0.25) for (const p of track.pads) pull(p.s, p.side, 26); if (skill > 0.5) for (const r of track.ramps) pull(r.s, r.side, 22)
    for (const h of scene.hazards) { let d = h.s - s; if (d < -len / 2) d += len; if (d > 1 && d < 40 && Math.abs(h.side - want) < h.r + 1.3 && this.notices(h)) want = h.side + (h.pass ?? (h.side > want || (h.side === want && h.side > 0) ? -1 : 1)) * (h.r + 1.5) }
    want = clamp(want, -half + 1.15, half - 1.15); this.side = damp(this.side, want, lerp(2.2, 4.2, skill), dt)
    // A shortcut, if it knows one and feels like it.
    let goal: TrackSpot | undefined
    if (track.cuts.length) {
      if (near.cut >= 0) this.cut = near.cut; else if (this.cut >= 0) { const b = track.cuts[this.cut], past = ((near.t - b.from + 1) % 1) * len; if (past > 14 && past < len - 45) this.cut = -1 }
      else for (let k = 0; k < track.cuts.length; k++) { const ahead = ((track.cuts[k].from - near.t + 1) % 1) * len; if (ahead < 34 && ahead > 8 && this.seen !== k) { this.seen = k; if (rng.next() < smooth(0.35, 0.95, skill) * 0.55) this.cut = k } else if (ahead > 60 && this.seen === k) this.seen = -1 }
      if (this.cut >= 0) { const b = track.cuts[this.cut], u = near.cut >= 0 ? clamp(((near.t - b.from + 1) % 1) / ((b.to - b.from + 1) % 1)) : 0, lead = near.cut >= 0 ? look : Math.max(3, look - ((b.from - near.t + 1) % 1) * len); if (near.cut >= 0 || ((b.from - near.t + 1) % 1) * len < look) goal = track.cutAt(this.cut, u + lead / b.line.length, 0) }
    }
    const to = goal ?? track.along(s + look, this.side), dx = to.pos.x - v.pos.x, dz = to.pos.z - v.pos.z, dist = Math.hypot(dx, dz) || 1, go = speed > 4 ? yawOf(v.vel.x, v.vel.z) : v.yaw, err = -angleTo(go, yawOf(dx, dz)), curve = 2 * Math.sin(clamp(err, -1.5, 1.5)) / dist
    // How fast the road ahead allows: tightest place within braking distance, for tyres or for a drift.
    const canDrift = T.drift > 0 && skill > 0.18, most = T.turn * (canDrift ? lerp(0.85, 1.18, skill) * Math.max(0.8, T.drift) : 0.8); const ease = clamp(v.pace, 0.62, 1.1); let limit = Infinity; for (let m = 0; m < 14 + speed * 1.1; m += 3) { const b = Math.abs(bend(m)) * lerp(1.12, 0.97, skill); if (b > 1 / 120) limit = Math.min(limit, Math.sqrt((most * ease / b) ** 2 + 2 * T.brake * 0.5 * m)) }
    if (goal) limit = Math.min(limit, T.speed * 0.95); if (slip === 'late') limit *= 1.35
    let gas = 1, brake = 0; if (speed > limit + 1.5) { gas = 0; brake = clamp((speed - limit) / 6) } else if (speed > limit) gas = 0.4; if (slip === 'lift') gas = 0.25; if (Math.abs(err) > 1.1) { gas = Math.min(gas, 0.5); if (speed > 9) brake = Math.max(brake, 0.6) } 
    // Drifting: begin where the road turns for long enough, ease in and out to hold the line, let go for the exit.
    let turnAhead = 0; for (let m = 2; m < 10 + speed * 1.3; m += 2) turnAhead += bend(m) * 2; const soon = bend(3 + speed * 0.16), dir = Math.sign(turnAhead); let drift = false
    if (v.drifting) {
      const w = v.vel.length() * curve * v.drifting / (T.turn * T.drift), tight = (w - 0.28) / 0.94, exit = Math.abs(bend(6 + speed * 0.25)) < 1 / 75 && turnAhead * v.drifting < 0.3; this.steer = damp(this.steer, clamp(tight * 2 - 1, -1, 1) * v.drifting, 16, dt)
      drift = !(tight < -0.32 || (exit && (v.level >= this.wantLevel || tight < 0.05)) || (v.level >= 3 && tight < 0.4)) && speed < limit + 9; brake = Math.min(brake, 0.5); if (!drift) this.wantLevel = rng.chance(skill) ? 2 : 1
    } else {
      const most2 = Math.min(speed / Math.max(0.1, T.circle), T.turn * lerp(1.35, 0.74, smooth(0.25, 1.05, speed / T.speed))); this.steer = damp(this.steer, clamp(speed * curve * 1.25 / Math.max(0.2, most2) + clamp(err, -0.6, 0.6) * 0.35, -1, 1), lerp(9, 16, skill), dt)
      if (canDrift && v.grounded && speed > T.speed * 0.5 && Math.abs(turnAhead) > lerp(0.95, 0.62, skill) && soon * dir > 1 / 60 && Math.sign(err || dir) === dir && this.holdT <= 0 && !v.spinning && !goal) { drift = true; this.steer = dir }
    }
    this.holdT = Math.max(0, this.holdT - dt); if (v.drifting && !drift) this.holdT = 0.45
    if (v.airTime > 0.08 && v.airTime < 0.4 && !v.drifting && skill > 0.4 && track.ramps.length) drift = !c.drift
    if (this.backT > 0) { this.backT -= dt; this.mood = 'back up'; c.gas = 0; c.brake = 1; c.steer = clamp(-err * 2, -1, 1); c.drift = false; return idle }
    c.gas = gas; c.brake = brake; c.steer = clamp(this.steer, -1, 1); c.drift = drift; return idle
  }
  /** Sees a trap on the road, or misses it. Decided once for each. */
  private notices(h: object) { let r = this.aim.get(h); if (r === undefined) this.aim.set(h, r = this.rng.next()); return r < lerp(0.45, 0.93, this.traits.skill) }
}
