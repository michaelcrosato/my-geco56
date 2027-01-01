// The rules of a race without a road: which gate is next for each, who has gone through one or past it, what a missed one costs, and who has lost their way.
import { Box3, Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { angleTo, clamp } from '../../core/math'
import type { TrackNear } from '../../world/track'
import type { Course, Gate } from './course'
import type { Hazard } from './driver'
import { Posts, type GateLook } from './posts'
import type { Race, Racer } from './race'
import { t } from '../../ui/lines'

/** Notes of a chime that climbs from gate to gate as long as none is missed. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16], _n: TrackNear = { t: 0, side: 0, dist: 0, i: 0, cut: -1 }, _d = new Vector3(), _box = new Box3()

export class Gates {
  readonly posts: Posts; /** How many are behind somebody at the finish, the start line included. */ readonly total: number; private things = new Map<Entity, Hazard>(); private known = -1
  constructor(readonly race: Race, readonly course: Course, look: GateLook | undefined, /** Seconds that a missed one costs, or 'back'. */ readonly penalty: number | 'back') {
    this.total = course.closed ? race.laps * course.gates.length + 1 : course.gates.length; this.posts = new Posts(race, course, look); course.lights = (n, color) => this.posts.signal(n, color)
  }
  /** Everybody stands behind the first gate and goes for the second. */
  enter(r: Racer) { r._gates = 1; r.gate = this.course.gate(1); r._was.copy(r.vehicle.pos); this.find(r) }
  /** Where they are between the last gate and the next, and how far that is in laps. Nothing else counts, whatever part of the way runs past there. */
  private find(r: Racer) {
    const { course: C } = this, { near, pos } = r.vehicle, n = C.gates.length, k = r._gates - 1, a = C.gate(k); if (!C.closed && k >= n - 1) { C.nearest(pos, -1, near, a.t, 1); r.progress = this.race.laps; return }
    // Before the start line the lap has not begun: that is a little less than 0.
    const b = C.gate(k + 1), end = C.closed && b.i === 0 ? 1 : b.t, from = k ? a.t : a.t - (C.closed ? Math.min(0.4, 90 / C.length) : a.t); C.nearest(pos, -1, near, from, end); let { t } = near; if (C.closed) { if (t > end + (1 - end + a.t) / 2) t -= 1; else if (t < from - (1 - end + from) / 2) t += 1 } r.progress = Math.floor(k / n) + clamp(t, from, end)
  }
  /** What a missed gate costs: the seconds of the rule, and those that cutting the corner has saved, so that it never pays. */
  private cost(q: Gate, r: Racer) { const { course: C } = this, a = C.gate(q.i - 1), b = C.closed || q.i < C.gates.length - 1 ? C.gate(q.i + 1) : q, more = a.pos.distanceTo(q.pos) + q.pos.distanceTo(b.pos) - a.pos.distanceTo(b.pos); return Math.ceil((this.penalty as number) + more / Math.max(3, r.vehicle.tune.speed)) }
  /** One step of somebody: goes through gates, or past them. Gives true once they are home. */
  step(r: Racer, dt: number): boolean {
    const { race, course: C, penalty } = this, { pos } = r.vehicle, was = r._was, over = r.done || r._home
    // Whoever is home goes on, and nobody counts.
    if (over) { if (C.closed && C.passed(C.gate(r._gates), was, pos)) r._gates++ } else {
      const q = r.gate!, back = penalty === 'back', hit = C.passed(q, was, pos, r._late), part = C.part
      if (hit > 0) this.pass(r, true, dt, part); else if (hit < 0) { if (!back) this.pass(r, false, dt, part); else if (!r._late) { r._late = true; r.missed++; r._streak = 0; this.told(r, q, false, 0) } }
      // Through the one after it: this one was left out.
      else if (!back && r._gates + 1 < this.total && C.passed(C.gate(r._gates + 1), was, pos) > 0) { const at = C.part; this.pass(r, false, dt, at); this.pass(r, true, dt, at) }
    }
    was.copy(pos); this.find(r); if (!over && !r._home) this.stray(r, dt); return !r.done && r._home && race.time >= r.time
  }
  private pass(r: Racer, good: boolean, dt: number, part: number) {
    const { race, course: C } = this, q = r.gate!, at = race.time - dt * (1 - part), cost = good ? 0 : this.cost(q, r); r._late = false; r._gates++; if (good) r._streak++; else { r.missed++; r._owes += cost; r._streak = 0 }
    const home = r._gates === this.total, lap = C.closed && q.i === 0; r.gate = home ? undefined : C.gate(r._gates); if (home) { r.time = at + r._owes; r._home = true } if (lap) race._lap(r, at); if (lap && !home) r.lap++; this.told(r, q, good, cost)
  }
  /** Told once everybody is where they belong: whoever hears of it finds the next gate in r.gate, and the places as they are now. */
  private told(r: Racer, q: Gate, good: boolean, cost: number) {
    const { race } = this, g = race.g as any, streak = r._streak; race._news.push(() => {
      g.emit('gate', r, q, good); if (!r.player?.local) return; this.posts.done(q, good); const h = race.huds.find((x) => x.r === r)
      if (good) { if (!r._home) g.sfx?.('gem', { volume: 0.55, pitch: 2 ** (SCALE[(streak - 1) % SCALE.length] / 12) }) } else { g.sfx?.('ui_error', { volume: 0.7 }); h?.call(this.penalty === 'back' ? t`Missed it: back through the gate` : t`Missed a gate: +${cost} s` /* so many seconds are added */, 1.6, true, 4) }
      if (r._home && r._owes) h?.call(t.n(r.missed, { one: '+{seconds} s for {count} missed gate', other: '+{seconds} s for {count} missed gates' }, { seconds: r._owes }) /* seconds that are added to the time of a race */, 2.4, true, 4)
    })
  }
  /** The wrong way, stuck, or far out. Whoever only looks around is left alone. */
  private stray(r: Racer, dt: number) {
    const { course: C } = this, v = r.vehicle, n = v.near, q = r.gate!, L = C.line, speed = Math.hypot(v.vel.x, v.vel.z), along = v.vel.x * L.dx[n.i] + v.vel.z * L.dz[n.i], to = (v.vel.x * (q.pos.x - v.pos.x) + v.vel.z * (q.pos.z - v.pos.z)) / Math.max(1, _d.copy(q.pos).sub(v.pos).length()), least = Math.min(2.5, v.tune.speed * 0.25)
    r.wrong = !r._late && speed > least && along < -least && to < 0 ? r.wrong + dt : 0; if (n.dist > C.limit || v.pos.y < C.floor) { r._wish += dt; if (r._wish > 0.9) { this.bring(r); return } } else r._wish = 0
    // A computer driver that has to go back for a gate is set down before it.
    if (r.driver) { if (r._late) this.bring(r); return } const tries = v.controls.gas > 0.3 || v.controls.brake > 0.3; r._lost = tries && v.spinning <= 0 && speed < v.tune.speed * 0.1 ? r._lost + dt : Math.max(0, r._lost - dt * 2); if (r._lost > 3.2) this.bring(r)
  }
  /** Back to the last gate, facing the way that goes on from there. */
  bring(r: Racer) {
    const { course: C, race } = this, v = r.vehicle, a = C.gate(r._gates - 1), L = C.line, i = C.nearest(a.pos, -1, _n, a.t, a.t + 0.01).i, yaw = a.yaw + clamp(angleTo(a.yaw, Math.atan2(L.dx[i], L.dz[i])), -0.9, 0.9), s = (r.index % 3 - 1) * Math.min(a.width * 0.28, v.half.x * 2 + 1), x = a.pos.x + a.right.x * s, z = a.pos.z + a.right.z * s
    v.reset([x, (C.ground === 'ground' ? race.g.groundAt(x, z) : a.pos.y) + 0.05, z], yaw); v.vel.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(v.tune.speed * 0.5); v.through = 1.6; v._snap(); r._was.copy(v.pos); r._late = false; r._wish = r._lost = r.wrong = 0; this.find(r); race.g.emit('rescue', r)
  }
  /** What has come into the way since the course was looked at, or moves there: crates, ferries, whales. Drivers go round it as well. */
  look(list: Hazard[]) {
    const { race, course: C, things } = this, { g } = race; if (this.known < 0) this.known = Math.max(0, ...g.entities.map((e) => e.id)); if (g.clock.tick % 12) return; const here = new Set<Entity>()
    for (const e of g.entities) {
      const b = e.body; if (!b || e.parent || !e.alive || b.kind === 'static' && e.id <= this.known || race.racers.some((r) => r.who === e) || !b.colliders.some((c) => c.isEnabled() && !c.isSensor())) continue
      let h = things.get(e); if (!h) { const r = (e as any).radius ?? (e._true((ob) => _box.setFromObject(ob)).isEmpty() ? 0.5 : Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z) / 2); h = { x: 0, z: 0, r, s: 0, side: 0, plain: true } }
      C.nearest(e.pos, -1, _n); if (_n.dist > h.r + 4 || Math.abs(e.pos.y - C.line.y[_n.i]) > h.r + 5) continue; const L = C.line, k = _n.i; here.add(e); h.x = e.pos.x; h.z = e.pos.z; h.s = _n.t * C.length; h.side = _n.side; h.v = e.vel.z * L.dx[k] - e.vel.x * L.dz[k]; if (Math.abs(h.v) < 0.3) h.v = undefined; if (!things.has(e)) { things.set(e, h); list.push(h) }
    }
    for (const [e, h] of things) if (!here.has(e)) { things.delete(e); const i = list.indexOf(h); if (i >= 0) list.splice(i, 1) }
  }
}
