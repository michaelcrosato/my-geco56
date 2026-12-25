// What light does to creatures that mind it: some hunt it, some fear it, some stand still in it.
import { Vector3 } from 'three'
import type { Entity } from '../core/entity'
import { lightOf } from '../world/lit'
import type { Brain } from './brain'

/** Moonlight holds nobody, a lamp or a torch does. */
const HOLDS = 0.24, HURTS = 0.32, DARK = 0.2
const _a = new Vector3()
interface Mind { lit: number; held?: boolean; to?: Vector3 | null; shy: number; bored: Map<object, number>; /** What draws it now. */ after?: object }
/** One step of it. True when nothing else is to be done in this step. */
export function moth(b: Brain, dt: number): boolean {
  const way = b.o.light, g = b.g, e = b.e, M: Mind = b.mem.$light ??= { lit: 0, shy: 0, bored: new Map() }, turn = (g.clock.tick + e.id) % 6 === 0
  if (way === 'seek') { if ((g.clock.tick + e.id) % 12 === 0) seek(b, M); return false }
  if (turn) M.lit = g.lit(e)
  if (way === 'freeze') {
    if (M.lit < HOLDS) { if (M.held) { M.held = false; e.emit('free') } return false }
    if (!M.held) { M.held = true; b.cancel(); b.done(); if (b.act) b.act = null; e._legs?.stop(); (e as any).stop?.(); e.emit('held') }
    if ('rooted' in e) (e as any).rooted = Math.max((e as any).rooted, 0.1); e.vel.x = e.vel.z = 0; return true
  }
  // Light hurts it: out of it, to the darkest place around.
  if (M.lit > HURTS && !M.to && !b.busy) { M.to = shade(b); M.shy = 4; if (M.to) { b.done(); e.emit('shy') } }
  if (M.to) { if (M.lit < DARK && e.dist(M.to) < 1.2 || (M.shy -= dt) < 0 || !e._legs || e.legs.short) { M.to = null; M.shy = 1.2 } else { e.goTo(M.to, { near: 0.8 }); return true } }
  if (M.shy > 0) { M.shy -= dt; e._legs?.stop(); if (b.target) b.face(b.last, 4); return true }
  // It does not step into the light, and waits at its edge for whoever stands there.
  const v = Math.hypot(e.vel.x, e.vel.z); if (turn && v > 0.4 && g.lit(_a.copy(e.pos).addScaledVector(e.vel, 1.3 / v)) > HURTS) { M.shy = 1.6; e._legs?.stop(); e.vel.x = e.vel.z = 0; b.done(); return true }
  return false
}
/** The brightest thing it can see draws it. Whoever carries a torch is hunted for it; at a lamp it loses interest after a while. */
function seek(b: Brain, M: Mind) {
  if (b.senses.shut) return; const g = b.g, L = lightOf(g), eye = _a.copy(b.e.pos).setY(b.e.pos.y + ((b.e as any).eye ?? 1.2)).clone(), now = g.time; let best: { at: Vector3; of: object; on?: Entity } | undefined, most = 0.08
  for (const s of L.sources()) {
    if (s.on === b.e || (M.bored.get(s.of) ?? 0) > now || s.at.distanceTo(eye) > Math.max(24, b.o.sight * 2)) continue; const foe = s.on && b.hostile(s.on), v = L.glare(s, eye) * (foe ? 1.4 : 1); if (v > most) { most = v; best = s }
  }
  if (!best) return; const on = best.on
  if (on && b.hostile(on)) { b.senses.tell(on, true, 'light'); b.senses.seenAt = now; b.senses.last.copy(on.pos); return }
  if (b.level === 'alert' && b.sees) return; const at = _a.set(best.at.x, b.e.pos.y, best.at.z); if (b.e.dist(at) < 2) { if (!on) M.bored.set(best.of, now + 25); return } // a flare keeps it for as long as it burns
  if (M.after === best.of && b.level === 'suspicious') { b.senses.since = now; b.senses.last.copy(at); return } M.after = best.of; b.senses.wonder('light', at)
}
/** The darkest place around that it can get to, away from what it fled. */
function shade(b: Brain): Vector3 | null {
  let best: Vector3 | null = null, least = 0.3; for (let i = 0; i < 10; i++) { const p = b.g.nav.random(b.e, 6 + i, { as: b.e }); if (!p) break; const s = b.g.lit(p) + p.distanceTo(b.e.pos) * 0.006; if (s < least) { least = s; best = p } } return best
}
