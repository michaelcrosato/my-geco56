// How a computer player uses abilities: with the buttons a person has. It waits for a good moment, aims at where most is caught, winds up and lets go. The less
// skill it has the later it thinks of it, the less often it waits for more than one, and the further beside them it lands.
import { Vector3 } from 'three'
import type { Entity } from '../../core/entity'
import { guard } from '../../core/errors'
import { clamp, toVec, type Place } from '../../core/math'
import type { Caster, PlayerAbility } from '../ability'
import { Aiming, aimOf, hostile } from './aim'

interface Hands { /** What it holds, and until when. */ use?: { a: PlayerAbility; until: number; at?: Vector3 }; /** When it looks again. */ next: number; /** What was ready when it looked last. */ seen: Set<PlayerAbility>; /** What its own thoughts press: that is theirs. */ theirs: Set<string> }
const minds = new WeakMap<Caster, Hands>()
/** What is good for whoever does it, and not against anybody. */
const HELPS = /heal|cure|potion|drink|rest|shield|ward|barrier|bubble|guard/i

/** What to do with an ability now: where to, or how far to wind it up. Undefined: nothing yet. */
export function wish(c: Caster, a: PlayerAbility, foes: Entity[], skill: number): { at?: Vector3; power?: number } | undefined {
  const { g, p, who } = c, { o } = a, me = who as any; let at: Vector3 | undefined, power: number | undefined, sure = false; if (o.bot === false || !a.ready) return
  if (o.bot) { const r = guard(`ability "${a.name}" bot`, () => (o.bot as (me: any, foes: Entity[]) => unknown)(me ?? p, foes)); if (r === false || r === undefined || r === null) return; sure = true; if (typeof r === 'number') power = r; else if (r !== true) at = toVec(r as Place, new Vector3(), (x, z) => g.groundAt(x, z), `ability "${a.name}" bot`).clone() }
  if (o.aim) { if (!at) { const aim = new Aiming(g, p, aimOf(o.aim, a.name), a.name, a.name), best = aim.best(); if (!best) return; at = best; if (!sure) { aim.begin(); if (!aim.ok || aim.caught.length < (skill > 0.55 && foes.length > 3 ? 2 : 1)) return } } }
  else if (!sure) { if (HELPS.test(`${a.name} ${o.label ?? ''} ${o.icon ?? ''}`)) { if (!(me?.maxHp > 0) || me.hp > me.maxHp * 0.5) return } else if (!foes.some((e) => !who || e.dist(who) < 3.2 + ((e as any).radius ?? 0.4))) return }
  return { at, power }
}
/** Whoever is against somebody, and near enough to matter. */
export const against = (c: Caster) => c.g.entities.filter((e) => hostile(c.who ?? c.p.entity, e) && (!c.who || e.dist(c.who) < 40))
/** One step of a computer player, after its own thoughts: these say where it goes, and this what it does besides. */
export function think(c: Caster) {
  const { g, p, who } = c, i = p.input, F = i.forced, now = g.time, me = who as any, skill = g.autopilot(p).skill; let m = minds.get(c); if (!m) minds.set(c, m = { next: now + 0.5, seen: new Set(), theirs: new Set() })
  if (who && !who.alive || g.over || !F) { m.use = undefined; return }
  const hands: (string | undefined)[] = p.data.$hands ?? []; for (const n of c.list.keys()) if (n !== m.use?.a.name && !hands.includes(n) && (F.press.has(n) || F.hold.has(n))) m.theirs.add(n)
  // What is about to land where it stands matters more, as far as it notices.
  const danger = !!who && skill > 0.4 && ((g as any).ai?.dangers ?? []).some((t: any) => t.from !== who && t._on !== who && t.until - now < 1.1 && t.has([who.pos.x, who.pos.y, who.pos.z], 0.4))
  /** Its hands are full: it stands, or goes on slowly, and presses nothing else. */
  const hold = (a: PlayerAbility, at: Vector3 | undefined, dir?: { x: number; z: number }) => { F.press.clear(); i.set({ hold: [a.name], ...(at ? { point: at, dir: null } : dir ? { dir } : {}) }) }
  if (m.use) {
    const { a, until, at } = m.use; if (danger) { m.use = undefined; m.next = now + 0.6; a.cancel(); i.set({ hold: [], point: null }); return } if (now < until && a.on) { hold(a, at); return }
    m.use = undefined; m.next = now + 0.25 + (1 - skill) * 0.9; F.press.clear(); i.set({ hold: [], ...(at ? { point: at } : {}) }); return
  }
  if (c.now || now < m.next) return; if (F.point) i.set({ point: null }); m.next = now + 0.1 + (1 - skill) * 0.25; if (danger || me?.grounded === false && !me.flies || now - (p.data.$calm ?? -9) < 0.2) return
  // What breaks the shell of the nearest comes first, by its name: 'fireball' for one that only fire breaks.
  const foes = against(c), near = foes.length && who ? foes.reduce((x, y) => x.dist(who) < y.dist(who) ? x : y) : undefined, shell = near?._ward?.on ? near._ward : undefined, fits = (a: PlayerAbility) => +!!shell?.named(`${a.name} ${a.o.icon ?? ''}`)
  for (const a of shell ? [...c.list.values()].sort((x, y) => fits(y) - fits(x)) : c.list.values()) {
    if (hands.includes(a.name) || m.theirs.has(a.name)) continue; if (!a.ready) { m.seen.delete(a); continue }
    if (!m.seen.has(a)) { m.seen.add(a); m.next = now + (1.15 - skill) * g.range(0.2, 1.6); return } // it takes a moment to notice that something is there again
    const w = wish(c, a, foes, skill); if (!w) continue; const { at } = w; if (at) { const off = (1 - skill) * 1.7; at.x += g.rng.bell() * off; at.z += g.rng.bell() * off }
    m.use = { a, at, until: now + (a.o.charge ? a.o.charge * clamp(w.power ?? 0.55 + 0.45 * skill + g.rng.bell() * 0.2, 0.2, 1) : a.o.aim ? 0.28 + (1 - skill) * 0.4 : 0.02) }
    hold(a, at, near && who ? who.dirTo(near) : undefined); return
  }
}
