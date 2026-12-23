// What makes a fright fair, whoever wrote the creature: in first person no blow comes out of nowhere, none takes too much, and after one there is time to run.
import type { Game } from '../game'
import { Entity } from '../core/entity'
import type { Brain } from '../ai/brain'
import { check, warn } from '../core/errors'
import { angleTo, yawOf } from '../core/math'

export interface FairOptions {
  /** Most of the full health that one blow takes, 0 to 1. Default a third, on easy a quarter, on hard a half, on the hardest all of it. */ blow?: number
  /** Seconds after a blow in which nothing else hits, twice as long after one from outside the view: time to turn round. Default 1, on easy 1.5. */ pause?: number
  /** Seconds between the sound and mark of a blow from outside the view and the blow itself. Default 0.7. */ sign?: number
  /** After three deaths at one checkpoint: a little more light, slower hunters, weaker blows. Default true. */ mercy?: boolean
}
declare module '../game' {
  interface GameConfig {
    /** In first person blows from near by are fair, also those of your own creatures (hero.hurt(20, { from: it })): one at a time, never unannounced from behind, none takes more than a third of the health. false lets everything through; or change parts: { blow: 0.5 }. hero.die({ from: it }) kills whatever this says. */
    fair?: boolean | FairOptions
  }
}
interface Owed { at: number; due: number }
interface Room { owed: WeakMap<Entity, Owed>; said: WeakMap<Entity, number>; told: boolean }
const rooms = new WeakMap<Game, Room>(), roomOf = (g: Game) => { let r = rooms.get(g); if (!r) rooms.set(g, r = { owed: new WeakMap(), said: new WeakMap(), told: false }); return r }
/** What flies, burns or bursts has rules of its own. */
const FAR = /shot|bullet|explo|fire|burn|poison|fall|throw|cold|drown/
export const fairness = (g: Game): Required<FairOptions> | undefined => {
  const f = g.config.fair; if (f === false) return undefined; const o = typeof f === 'object' ? f : {}, skill = g.ai?.skill ?? 0.5
  return { blow: o.blow ?? (skill < 0.35 ? 0.25 : skill < 0.7 ? 1 / 3 : skill < 0.95 ? 0.5 : 1), pause: o.pause ?? (skill < 0.35 ? 1.5 : 1), sign: o.sign ?? 0.7, mercy: o.mercy ?? true }
}
/** Is this a softer try? Then what was taken from the skill of each hunter, who gets it back. */
const soft = new WeakMap<Game, Map<Brain, number>>()
export const eased = (g: Game) => soft.has(g)
export function ease(g: Game, on: boolean) {
  const was = soft.get(g); if (on === !!was || on && !fairness(g)?.mercy) return; const legs = (b: Brain, k: number, walk: number) => { const L = b.e._legs!, e = b.e as any; L.speed *= k; L.walkSpeed *= walk; if (e.speed) e.speed *= k; if (e.sprintSpeed) e.sprintSpeed *= k }
  if (was) { soft.delete(g); for (const [b, took] of was) if (b.e._legs) { legs(b, 1 / 0.85, 1 / 0.9); b.skill += took } return } const took = new Map<Brain, number>(); soft.set(g, took)
  for (const b of g.ai?.brains ?? []) if (b.on && b.e._legs && g.players.some((p) => p.entity && b.hostile(p.entity))) { legs(b, 0.85, 0.9); const less = Math.min(b.skill, 0.15); b.skill -= less; took.set(b, less) }
}
const mine = (g: Game, e: Entity) => { const p = (e as any).player; return p && !p.bot && p.camera?.mode === 'first' ? p : undefined }
/** Is it behind somebody's back? Worked out from the angle, not from the picture: alike on every machine. */
const behind = (p: any, e: Entity, by: Entity) => Math.abs(angleTo(p.input.yaw ?? e.yaw, yawOf(by.pos.x - e.pos.x, by.pos.z - e.pos.z))) > 0.82

export function fairStart(g: Game) {
  rooms.delete(g); soft.delete(g); if (typeof g.config.fair === 'object') check(g.config.fair, 'FairOptions', 'game({ fair })'); const R = roomOf(g)
  // Whoever draws back has been heard.
  g.on('windup', (e: Entity, i: any) => { R.said.set(e, g.time + Math.max(0, (i?.seconds ?? 0.5) - (fairness(g)?.sign ?? 0.7))) })
  g.on('incoming', (e: Entity, i: any) => {
    const by = i.from, p = mine(g, e); if (!p || !(i.amount > 0) || i.soft || !(by instanceof Entity) || by === e || (by as any).player) return
    if (g.ui?.talk.spares(e)) { i.amount = 0; i.blocked = false; return } const F = fairness(g); if (!F || FAR.test(i.kind ?? '') || by.dist(e) > 6) return
    // Health that runs out in a trickle is no blow.
    if (i.amount < e.maxHp * 0.03) return; const O = R.owed.get(by)
    if (O && O.due === g.time) R.owed.delete(by)
    else if (O && g.time < O.due) { i.amount = 0; return }
    else if (behind(p, e, by) && !(R.said.get(by)! <= g.time + 1e-6 && g.time - R.said.get(by)! < 3)) {
      const due = g.time + F.sign, far = by.dist(e), amount = i.amount, how = { from: by, point: i.point, kind: i.kind }, owe: Owed = { at: g.time, due }; R.owed.set(by, owe); i.amount = 0
      by.emit('windup', { seconds: F.sign, target: e }); g.after(F.sign, () => { if (R.owed.get(by) !== owe) return; if (by.alive && e.alive && by.dist(e) <= far + 0.5) { owe.due = g.time; e.hurt(amount, how) } R.owed.delete(by) }); return
    }
    const most = e.maxHp * F.blow; if (i.amount >= e.maxHp && F.blow < 1 && !R.told) { R.told = true; warn(`A blow of ${Math.round(i.amount)} took ${Math.round(most)}: in first person none takes more than ${Math.round(F.blow * 100)} % of the full health.`, 'To kill at once: hero.die({ amount: 0, from: it }). To have it your way everywhere: game({ fair: false }) or game({ fair: { blow: 1 } }).') }
    i.amount = Math.min(i.amount, most) * (eased(g) ? 0.75 : 1)
  })
  g.on('hurt', (e: Entity, i: any) => {
    if (!(e as any).player || !(i.amount > 0) || i.soft) return; const by = i.from as Entity | undefined; if (!(by instanceof Entity) || (by as any).player || by.dist(e) > 6) return; e.data.$hurtAt = g.time; by.data.$bit = true
    const F = fairness(g); if (!F || !mine(g, e) || i.amount < e.maxHp * 0.03 || FAR.test(i.kind ?? '')) return
    const turn = F.blow < 1 && behind(mine(g, e), e, by) ? 2 : 1; e.safe = Math.max(e.safe, F.pause * turn); for (const b of g.ai?.brains ?? []) if (b.target === e) b.spare((b.e === by ? 1.5 : 1.1) * (1.3 - 0.6 * b.skill) * (turn > 1 ? 1.5 : 1))
  })
}
