// A good first round for whoever is new: computer players take their time with them, come one at a time, and leave them alone for a while after a blow.
// It works on the buttons computer players press, so it holds for those of g.bot and for your own.
import { Vector3 } from 'three'
import type { Game } from '../../game'
import type { Player } from '../../input/input'
import { clamp } from '../../core/math'

const STRIKES = ['attack', 'heavy', 'shove', 'push', 'dash', 'kick', 'punch', 'fire', 'shoot', 'throw', 'special', 'grab', 'slam'], _d = new Vector3()
export class Guests {
  /** Rounds this person has played, and lost early in a row. */ private rounds = new Map<Player, number>(); private bad = new Map<Player, number>()
  /** Who is at whom now, until when, and when the next one may come. */ private turn = new Map<Player, { by: Player; until: number; rest: number }>(); private strike = new Map<Player, number>()
  constructor(readonly g: Game, readonly age: () => number) {}
  /** How gently somebody is treated, 0 to 1: most in their first round, again when two went badly, not at all by sharp computer players. */
  mercy(p: Player, skill: number) { const n = this.rounds.get(p) ?? 1, sharp = clamp((skill - 0.55) / 0.2); return clamp((n < 2 ? 1 : n < 3 ? 0.7 : n < 4 ? 0.4 : 0.15) + ((this.bad.get(p) ?? 0) > 1 ? 0.6 : 0)) * (1 - sharp) }
  begin() { this.turn.clear(); this.strike.clear(); for (const p of this.g.players) { if (p.bot) this.tame(p); else this.rounds.set(p, (this.rounds.get(p) ?? 0) + 1) } }
  /** A round is over: who was the first out, or never near winning? */
  over(first: Player | undefined, by: Player | undefined) { for (const p of this.g.players) if (!p.bot) this.bad.set(p, p === by ? 0 : p === first || this.g.players.length === 2 ? (this.bad.get(p) ?? 0) + 1 : Math.max(0, (this.bad.get(p) ?? 0) - 1)) }
  private tame(b: Player) { const think = b.think; if (!think || (think as any).$tame) return; const f = (p: Player, dt: number) => { think(p, dt); if (!p.bot || p.think !== f) return; this.hold(p) }; (f as any).$tame = true; b.think = f }
  private hold(b: Player) {
    const { g } = this, e = b.entity, now = g.time; if (!e?.alive) return; const skill = g.autopilot(b).skill, f = (b.input as any).forced as { hold: Set<string>; press: Set<string>; dir?: Vector3; move?: [number, number] } | null; if (!f) return
    let who: Player | undefined, near = 6.5; for (const p of g.players) if (!p.bot && p.entity?.alive && !(e.team && p.entity.team === e.team)) { const d = p.entity.dist(e); if (d < near) { near = d; who = p } } if (!who) return
    const m = this.mercy(who, skill); if (m < 0.04) return; const T = who.entity!, young = this.age() < 2 + 4 * m; let t = this.turn.get(who)
    if (!t || now > t.rest || !t.by.entity?.alive) { if (!young && near < 5) this.turn.set(who, t = { by: b, until: now + 2.6 + 1.2 * (1 - m), rest: now + 4 + 3.6 * m }) } const mine = !young && t?.by === b && now < t.until
    let calm = !mine; if (mine && STRIKES.some((n) => f.press.has(n) || f.hold.has(n))) { const next = this.strike.get(who) ?? 0; if (now < next && now > next - (0.5 + 2.4 * m)) calm = true; else if (now >= next) this.strike.set(who, now + 1.2 + 2.4 * m) }
    if (!calm) return; _d.set(e.pos.x - T.pos.x, 0, e.pos.z - T.pos.z); const l = _d.length() || 1; _d.divideScalar(l); const to = f.dir ? -(f.dir.x * _d.x + f.dir.z * _d.z) : 1
    // Somebody else stands closer in front of it: then it is not after the guest.
    if (near > 2.2 && g.players.some((p) => p !== b && p !== who && p.entity?.alive && p.entity.dist(e) < near - 0.8)) return
    for (const n of STRIKES) { f.press.delete(n); f.hold.delete(n) } const keep = 3.2 + 0.8 * m; if (to > 0.1 && near < keep + 1.2) { const side = (b.index % 2 ? 1 : -1), k = clamp((keep - near) / 1.2, -0.2, 1); const x = _d.x * k + _d.z * side * 0.55, z = _d.z * k - _d.x * side * 0.55, h = g.physics.ground(e.pos.x + x * 1.8, e.pos.z + z * 1.8, e.pos.y + 1, e); f.move = undefined; f.dir = h && h.y > e.pos.y - 1.5 ? new Vector3(x, 0, z) : new Vector3() }
  }
}
