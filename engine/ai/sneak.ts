// How a computer player creeps past guards: it takes a dark way that keeps off their rounds, crouches, waits while somebody looks where it wants to go, and steps back
// into the dark when one comes. For tests that play a game of sneaking through: await t.goTo(exit, { sneak: true }).
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { angleTo, clamp, toVec, yawOf, type Place } from '../core/math'
import type { Autopilot } from './bots'
import type { Brain } from './brain'
import { walkOf } from './body'
import { byLight } from './sense'

const NOBODY: Entity[] = [], _a = new Vector3(), _b = new Vector3()
const has = (g: Game, action: string) => g.inputs.index.has(action)
const awake = (g: Game, me: Entity) => g.ai.brains.filter((b) => b.on && b.e.alive && !(b.asleep > 0) && b.hostile(me))
/** Metres per second of somebody who creeps. */
const CREEPS = 1.7
/** Where a guard will be in some seconds, which way it looks then and how far it turns its head: whoever creeps past has watched its round for a while. */
function later(b: Brain, t: number, out: { x: number; z: number; yaw: number; wide: number }) {
  const e = b.e, S = b.stops, M = b.mem, v = Math.max(1, walkOf(e) ?? 1.8); out.x = e.pos.x; out.z = e.pos.z; out.yaw = e.yaw + b.senses.turned; out.wide = 0.3
  if (b.state !== 'idle' || !S.length) { out.x += e.vel.x * t; out.z += e.vel.z * t; if (Math.hypot(e.vel.x, e.vel.z) < 0.3) out.wide = 0.9; return }
  let i = M.at ?? 0; if (M.wait > 0) { if (t < M.wait) { out.yaw = M.mid; out.wide = 1.2; return } t -= M.wait; i = (i + 1) % S.length }
  for (let k = 0; k < 3; k++, i = (i + 1) % S.length) {
    const to = S[i], x = to.at.x - out.x, z = to.at.z - out.z, d = Math.hypot(x, z), way = d > 0.6 ? yawOf(x, z) : out.yaw; if (t * v < d) { out.x += x * t * v / d; out.z += z * t * v / d; out.yaw = way; out.wide = 0.75 /* it glances to the side */; return }
    t -= d / v; out.x = to.at.x; out.z = to.at.z; out.yaw = to.yaw ?? way; out.wide = 1.2; const w = to.wait ?? 3; if (t < w) return; t -= w
  }
}
const _l = { x: 0, z: 0, yaw: 0, wide: 0 }
/** How plainly somebody who creeps there would be seen between two moments from now, with a little to spare: 0 not at all. */
function risk(g: Game, p: Vector3, all: Brain[], from: number, to: number, lit = g.lit(p)): number {
  let most = 0; const low = has(g, 'crouch') ? 0.75 : 1.25, n = Math.max(2, Math.ceil((to - from) / 1.1))
  for (const b of all) for (let i = 0; i <= n; i++) {
    later(b, Math.max(0, from + (to - from) * i / n), _l); const x = p.x - _l.x, z = p.z - _l.z, d = Math.hypot(x, z), far = b.o.sight * b.senses.wary * (b.o.shadows ? byLight(lit) * low : 1.1); if (d < 2.2) { most = 1; continue }
    if (d > far || Math.abs(angleTo(_l.yaw, yawOf(x, z))) > b.o.fov / 2 * 1.15 + _l.wide || Math.abs(p.y - b.e.pos.y) > 6) continue
    if (g.physics.clear(_a.set(_l.x, b.e.pos.y + ((b.e as any).eye ?? 1.5), _l.z), _b.set(p.x, p.y + 0.7, p.z), NOBODY)) most = Math.max(most, 1.15 - d / (far * g.mist.clear(_a, _b) + 1e-3))
  } return most
}
/** What a way costs: its length, the light on it and how near it comes to where they walk. */
function price(g: Game, way: Vector3[], all: Brain[]) {
  let sum = 0; const posts = all.map((b) => b.stops.length ? b.stops.map((s) => s.at) : [b.home]); for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], c = way[i], l = a.distanceTo(c), n = Math.max(1, Math.round(l / 1.6)); for (let k = 1; k <= n; k++) {
      const p = _b.copy(a).lerp(c, k / n).clone(); let near = 0; for (const s of posts) for (let j = 0; j < s.length; j++) { const d = off(p, s[j], s[(j + 1) % s.length]); if (d < 5) near = Math.max(near, 1 - d / 5) }
      sum += l / n * (1 + 5 * g.lit(p) + 4 * near)
    }
  } return sum
}
/** Metres from a point to the line between two others. */
function off(p: Vector3, a: Vector3, b: Vector3) { const x = b.x - a.x, z = b.z - a.z, l = x * x + z * z, k = l ? clamp(((p.x - a.x) * x + (p.z - a.z) * z) / l) : 0; return Math.hypot(p.x - a.x - x * k, p.z - a.z - z * k) }

export class Creep {
  private way: Vector3[] = []; private k = 1; private back?: Vector3; private stands = false
  /** Seconds it has waited without getting nearer: it grows bolder, so that it gets there in the end. */ private waited = 0; private best = Infinity
  constructor(readonly pilot: Autopilot, readonly to: Place, readonly near: number) {}
  private get g() { return this.pilot.g }
  /** The cheapest of several ways: straight, and by places at the side. */
  private plan(all: Brain[]) {
    const { g } = this, me = this.pilot.e as Entity, end = toVec(this.to, new Vector3(), (x, z) => g.groundAt(x, z)), o = { as: me, partial: true }, mid = me.pos.clone().lerp(end, 0.5), r = Math.max(6, me.pos.distanceTo(end) * 0.6); let least = Infinity
    for (let i = 0; i < 9; i++) {
      const via = i ? g.nav.random(mid, r, { as: me }) : null; if (i && !via) continue; const first = via ? g.nav.path(me, via, { as: me }) : null, rest = g.nav.path(via ?? me, this.to, o); if (!rest || i && !first) continue
      const way = first ? [...first, ...rest.slice(1)] : rest, c = price(g, way, all); if (c < least) { least = c; this.way = way }
    } this.k = 1; return least < Infinity
  }
  /** One step. 'there', 'none' when no way leads to it, or nothing while it is under way. */
  tick(dt: number): 'there' | 'none' | undefined {
    const { g, pilot } = this, me = pilot.e as Entity & { crouching?: boolean }, L = pilot.legs, end = toVec(this.to, _a, (x, z) => g.groundAt(x, z)), left = Math.hypot(end.x - me.pos.x, end.z - me.pos.z); if (left <= this.near && Math.abs(end.y - me.pos.y) < 2.2) return 'there'
    if (left < this.best - 2) { this.best = left; this.waited *= 0.3 } const dare = Math.min(1, this.waited / 45), ok = 0.05 + 0.5 * dare ** 2
    const all = awake(g, me), hunted = all.some((b) => b.level === 'alert' && b.target === me && b.senses.unseen < 1); if (!this.way.length && !this.plan(all)) return 'none'
    pilot.hold([hunted ? 'sprint' : 'crouch'].filter((a) => has(g, a))); if (hunted) { L.goTo(this.to, { near: this.near * 0.8 }); this.way = []; return } // no use in creeping now
    if (g.clock.tick % 6 === 0) {
      // It looks at the next metres of its way as they will be when it gets there, and at its goal as long as it takes to do something there.
      const here = risk(g, me.pos, all, 0, 1.2), p = new Vector3().copy(me.pos); let next = 0, gone = 0; for (let i = this.k; i < this.way.length && gone < 5 && next <= ok; i++) {
        for (let d = p.distanceTo(this.way[i]); gone < 5 && next <= ok; d = p.distanceTo(this.way[i])) { const step = Math.min(1.2, d); if (step > 0.01) p.lerp(this.way[i], step / d); gone += step; const last = i === this.way.length - 1 && d <= 1.2; next = risk(g, p, all, gone / CREEPS - 0.2, gone / CREEPS + (last ? 2.5 : 0.8)); if (d <= 1.2) break }
      }
      // Who has to wait does so where nobody will look for some seconds.
      if (!this.back) { const long = 6 * (1 - dare); let least = here > ok ? here : next > ok ? risk(g, me.pos, all, 0, long) : 0; if (least > ok) for (let i = 0; i < 14; i++) { const q = g.nav.random(me, 8, { as: me }); if (!q) break; const t = q.distanceTo(me.pos) / CREEPS, s = risk(g, q, all, t * 0.5, t + long) + t * 0.05 + g.lit(q) * 0.3; if (s < least) { least = s; this.back = q } } }
      this.stands = !this.back && next > ok
    }
    const walk = !has(g, 'crouch'); if (this.back) { this.waited += dt; L.goTo(this.back, { near: 0.4, walk }); if (me.dist(this.back) < 0.6 || L.short) { this.back = undefined; this.way = []; L.stop() } return }
    if (this.stands) { L.stop(); this.waited += dt; if (this.waited % 12 < dt) this.way = []; return }
    const p = this.way[this.k]; if (!p) { this.way = []; return } if (Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 0.6) { this.k++; return } L.goTo(p, { near: 0.4, walk }); if (L.short) this.way = []
  }
}
