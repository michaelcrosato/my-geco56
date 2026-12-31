// The computer keeps a garden with the buttons of a player: goes to what asks for something, holds the button along the row, and to bed when the
// day has nothing more for it. For g.bot(player, 'gardener'), and for whoever plays a game by itself.
import { Vector3 } from 'three'
import type { Autopilot } from '../../ai/bots'
import type { Entity } from '../../core/entity'
import { bagOf } from '../bag/of'
import { daysOf } from '../days'
import { fieldsOf, type Field } from '../field'
import type { FieldSquare, FieldWork } from './rules'

/** So many squares it keeps dug and empty at most. */ const READY = 12
const _v = new Vector3()

export class Gardener {
  private field?: Field; /** Does it stand still? Whoever works must not be told so again on each step: his feet have to reach the square. */ private still = false; private pause = 0; /** Since when it holds the button without anything coming of it. */ private grip = 0; private s?: FieldSquare; private work?: FieldWork; /** When it last had something in hand, and what it could not get done. */ private since = 0; private readonly skip = new Map<FieldSquare, number>()
  constructor(readonly a: Autopilot) {}
  /** A step of it, or a few of them. False: nothing asks for anything. */
  tick(dt: number): boolean {
    const { a } = this, { g } = a, e = a.e as Entity, D = daysOf(g); e.data.$gardens = true; if (D?.asleep) { this.holds(false); return true } if (D && D.hour > Math.min(23, D.to - 2)) return this.rests(dt) // enough for today
    const w = this.field?.alive ? this.field.worker(e) : undefined; if (w?.busy) { this.since = this.grip = g.time; this.pause = g.time + 0.08; this.stands(); a.hold(['interact']); return true } // the button is held: he goes on along the row by himself
    // A button must be let go of before it can be pressed again: after a row, and when a press went to something else.
    if (this.grip && g.time - this.grip > 0.5) this.pause = g.time + 0.1; if (g.time < this.pause) { this.holds(false); return true }
    if (!this.field?.alive || !this.s || this.field.asks(this.s, e) !== this.work || g.time - this.since > 9) { this.holds(false); if (this.s && g.time - this.since > 9) this.skip.set(this.s, g.time + 30); if (!this.finds(e)) return false }
    const F = this.field!, at = F.place(this.s!, _v), W = F.worker(e), d = Math.hypot(at.x - e.pos.x, at.z - e.pos.z)
    if (d > 0.9 * F.cell + 0.3) { this.holds(false); this.still = false; a.legs.goTo(at.clone(), { near: 0.8 * F.cell }); if (g.inputs.usesLook) a.turnTo(undefined, 0.06, dt); return true }
    // He stands on it: a step back, or his hands would come down behind it.
    this.stands(); const { input } = a.player; if (d < 0.5 * F.cell) { this.holds(false); input.set({ dir: d > 0.05 ? { x: (e.pos.x - at.x) / d, z: (e.pos.z - at.z) / d } : { x: 0, z: 1 } }); return true }
    input.set({ dir: { x: 0, z: 0 } }); (e as { face?(at: Vector3): void }).face?.(at); if (W.at && W.work === this.work) { this.s = W.at; this.holds(true) } return true
  }
  private holds(on: boolean) { if (on) this.grip ||= this.a.g.time; else this.grip = 0; this.a.hold(on ? ['interact'] : []) }
  private stands() { if (!this.still) { this.still = true; this.a.legs.stop() } }
  /** The next square, in the order in which somebody sensible would go about it: no more is dug than there is to sow. */
  private finds(e: Entity): boolean {
    const { g } = this.a, bag = bagOf(g, e); this.s = undefined; this.since = g.time; for (const F of fieldsOf(g)) {
      const free = F.squares.filter((s) => s.dug && !s.crop && !s.dead).length, seeds = bag?.knows('sow') ? bag.all('sow').filter((x) => x.item.of && F.crops.has(x.item.of)).reduce((n, x) => n + x.n, 0) : Infinity
      const s = F.next(e, ['reap', 'clear', 'weed', 'water', 'sow', ...(free < Math.min(READY, seeds) ? ['dig' as const] : [])], (q) => (this.skip.get(q) ?? 0) < g.time); if (s) { this.field = F; this.s = s; this.work = F.asks(s, e); return true }
    } return false
  }
  /** To bed. False: there are no days here. */
  rests(dt: number): boolean {
    const { a } = this, { g, player } = a, e = a.e as Entity, D = daysOf(g); if (!D) return false; if (D.asleep) return true; const bed = D.bedOf(player); if (!bed) { void D.sleep(e); return true }
    if (e.dist(bed) > 1.7) { this.still = false; a.legs.goTo(bed, { near: 1.5 }); if (g.inputs.usesLook) a.turnTo(undefined, 0.06, dt) } else { this.stands(); (e as { face?(at: Entity): void }).face?.(bed); const u = player.data.$use as { e?: Entity; o?: { hold?: number } } | undefined; if (u?.e === bed) { if (u.o?.hold) this.holds(true); else player.input.set({ press: ['interact'] }) } else if (g.clock.tick % 240 === 0) void D.sleep(e) } return true
  }
}
