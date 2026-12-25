// How a computer player creeps past guards: it takes a dark way that keeps off their rounds, crouches, waits while somebody looks where it wants to go, and steps back
// into the dark when one comes. For tests that play a game of sneaking through: await t.goTo(exit, { sneak: true }).
import { Vector3 } from 'three'
import type { Game } from '../game'
import type { Entity } from '../core/entity'
import { angleTo, clamp, toVec, yawOf, type Place } from '../core/math'
import type { Autopilot } from './bots'
import type { Brain } from './brain'
import { byLight } from './sense'

const NOBODY: Entity[] = [], _a = new Vector3(), _b = new Vector3()
const has = (g: Game, action: string) => g.inputs.index.has(action)
const awake = (g: Game, me: Entity) => g.ai.brains.filter((b) => b.on && b.e.alive && !(b.asleep > 0) && b.hostile(me))
/** How plainly somebody who creeps there would be seen now or in a moment, with a little to spare: 0 not at all. */
function risk(g: Game, me: Entity, p: Vector3, all: Brain[], lit = g.lit(p)): number {
  let most = 0; const low = has(g, 'crouch') ? 0.75 : 1.25
  for (const b of all) for (const soon of [0.3, 1.5]) {
    const e = b.e, x = e.pos.x + e.vel.x * soon, z = e.pos.z + e.vel.z * soon, d = Math.hypot(p.x - x, p.z - z), far = b.o.sight * b.senses.wary * (b.o.shadows ? byLight(lit) * low : 1.1); if (d < 2.4) { most = 1; continue }
    if (d > far || Math.abs(angleTo(e.yaw + b.senses.turned, yawOf(p.x - x, p.z - z))) > b.o.fov / 2 * 1.3 || Math.abs(p.y - e.pos.y) > 6) continue
    if (g.physics.clear(_a.set(x, e.pos.y + ((e as any).eye ?? 1.5), z), _b.set(p.x, p.y + 0.7, p.z), NOBODY)) most = Math.max(most, 1.15 - d / far)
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
  private way: Vector3[] = []; private k = 1; private waits = 0; private back?: Vector3; private stands = false
  constructor(readonly pilot: Autopilot, readonly to: Place, readonly near: number) {}
  private get g() { return this.pilot.g }
  /** The cheapest of several ways: straight, and by places at the side. */
  private plan(all: Brain[]) {
    const { g } = this, me = this.pilot.e as Entity, end = toVec(this.to, new Vector3(), (x, z) => g.groundAt(x, z)), o = { as: me, partial: true }, mid = me.pos.clone().lerp(end, 0.5), r = Math.max(6, me.pos.distanceTo(end) * 0.6); let least = Infinity
    for (let i = 0; i < 9; i++) {
      const via = i ? g.nav.random(mid, r, { as: me }) : null; if (i && !via) continue; const first = via ? g.nav.path(me, via, { as: me }) : null, rest = g.nav.path(via ?? me, this.to, o); if (!rest || i && !first) continue
      const way = first ? [...first, ...rest.slice(1)] : rest, c = price(g, way, all); if (c < least) { least = c; this.way = way }
    } this.k = 1; this.waits = 0; return least < Infinity
  }
  /** One step. 'there', 'none' when no way leads to it, or nothing while it is under way. */
  tick(dt: number): 'there' | 'none' | undefined {
    const { g, pilot } = this, me = pilot.e as Entity & { crouching?: boolean }, L = pilot.legs, end = toVec(this.to, _a, (x, z) => g.groundAt(x, z)); if (Math.hypot(end.x - me.pos.x, end.z - me.pos.z) <= this.near && Math.abs(end.y - me.pos.y) < 2.2) return 'there'
    const all = awake(g, me), hunted = all.some((b) => b.level === 'alert' && b.target === me && b.senses.unseen < 1); if (!this.way.length && !this.plan(all)) return 'none'
    pilot.hold([hunted ? 'sprint' : 'crouch'].filter((a) => has(g, a))); if (hunted) { L.goTo(this.to, { near: this.near * 0.8 }); this.way = []; return } // no use in creeping now
    if (g.clock.tick % 6 === 0) {
      const here = risk(g, me, me.pos, all); let next = 0, left = 2.6, from = me.pos; for (let i = this.k; i < this.way.length && left > 0; i++) { const p = this.way[i], d = from.distanceTo(p), q = d > left ? from.clone().lerp(p, left / d) : p; next = Math.max(next, risk(g, me, q, all)); left -= d; from = p }
      if (here > 0.05 && !this.back) { let least = here; for (let i = 0; i < 10; i++) { const p = g.nav.random(me, 7, { as: me }); if (!p) break; const s = risk(g, me, p, all) + p.distanceTo(me.pos) * 0.03 + g.lit(p) * 0.3; if (s < least) { least = s; this.back = p } } }
      this.stands = !this.back && next > 0.05
    }
    const walk = !has(g, 'crouch'); if (this.back) { L.goTo(this.back, { near: 0.4, walk }); if (me.dist(this.back) < 0.6 || L.short) { this.back = undefined; this.way = []; L.stop() } return }
    if (this.stands) { L.stop(); if ((this.waits += dt) > 14) { this.way = []; this.waits = 0 } return }
    const p = this.way[this.k]; if (!p) { this.way = []; return } if (Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 0.6) { this.k++; return } L.goTo(p, { near: 0.4, walk }); if (L.short) this.way = []
  }
}
