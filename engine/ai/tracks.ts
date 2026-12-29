// Prints as clues: whoever comes across those of a foe looks at them, and goes after them from one to the next, until it sees who left them or they end. Guards do so where there is light to see them, beasts by their nose.
import { Vector3 } from 'three'
import type { GroundPrint } from '../world/prints'
import type { Brain } from './brain'
import { gaze, walkOf } from './body'
import { angleTo, yawOf } from '../core/math'
import { byLight } from './sense'

/** Metres within which prints are noticed, seconds after which they are too old to mind, and seconds for which one looks at the first. */ const NEAR = 5, OLD = 180, LOOKS = 0.9
interface Trail { at: GroundPrint; t: number; /** Seconds since it came nearer to the next one. */ stuck: number; best: number }
const _a = new Vector3()
/** One step of it. True when nothing else is to be done in this step. */
export function follows(b: Brain, dt: number): boolean {
  const { g, e, senses: S, mem: M } = b; if (b.level === 'alert' || b.sees || M.mate || M.nook || !e._legs || S.shut) { M.$trail = undefined; return false }
  let T: Trail | undefined = M.$trail; if (!T) {
    if ((g.clock.tick + e.id) % 15) return false; const at = finds(b); if (!at) return false; M.$trail = T = { at, t: 0, stuck: 0, best: Infinity }; M.goal = undefined; e._legs.stop(); if (b.level === 'lost') T.t = LOOKS; else S.wonder('print', at.place, at.who)
  }
  S.since = g.time; T.t += dt; if (T.t < LOOKS) { e._legs.stop(); b.face(T.at.place, 5); if (T.t < 0.1) gaze(e, T.at.place) /* it bends its head over them */; return true }
  let d = e.dist(T.at.place); const near = 1.7 + b.size(e); /* the next but one: so it runs, and does not go from dot to dot */ while (d < near) { const next = g.prints.next(T.at); if (!next || next.surface === 'wet' && next.left < 0.1) { ends(b, T); return false } T.at = next; T.best = Infinity; T.stuck = 0; d = e.dist(next.place) }
  if (d < T.best - 0.1) { T.best = d; T.stuck = 0 } else if ((T.stuck += dt) > 3) { ends(b, T); return false }
  S.last.copy(T.at.place); if ((g.clock.tick + e.id) % 6 === 0) gaze(e, T.at.place); e.goTo(T.at.place, { near: 0.5, speed: b.level === 'lost' ? undefined : nosy(b) ? e._legs.speed * 0.85 : (walkOf(e) || e._legs.walkSpeed) * 1.5 }); return true
}
/** They end here, or it cannot get on: it looks for them around the last, the way they led. */
function ends(b: Brain, T: Trail) { const { at } = T, S = b.senses; b.mem.$trail = undefined; b.mem.$trod = at.n; S.heading.set(Math.sin(at.yaw) * 4, 0, Math.cos(at.yaw) * 4); S.last.copy(at.place); gaze(b.e); b.e.emit('trail', at.who); S.set('lost'); S.since = b.g.time }
/** Beasts go by their nose: they need no light, and run along a trail. */ const nosy = (b: Brain) => !!(b.e as { nerves?: { beast?: unknown } }).nerves?.beast || 'made' in b.e
/** The newest print of a foe that it can make out from here. */
function finds(b: Brain): GroundPrint | undefined {
  const { g, e } = b, nose = nosy(b), after = b.mem.$trod ?? 0
  for (const p of g.prints.near(e, NEAR)) {
    if (p.n <= after || p.age > OLD || p.left < 0.12 || !p.who?.alive || Math.abs(p.place.y - e.pos.y) > 2 || !b.hostile(p.who)) continue; const dx = p.place.x - e.pos.x, dz = p.place.z - e.pos.z, d = Math.sqrt(dx * dx + dz * dz)
    if (!nose && (d > NEAR * byLight(g.lit(p.place)) || d > 1.5 && Math.abs(angleTo(e.yaw + b.senses.turned, yawOf(dx, dz))) > b.o.fov / 2)) continue; if (d > 1.5 && !g.physics.clear(_a.set(e.pos.x, e.pos.y + 1.2, e.pos.z), [p.place.x, p.place.y + 0.3, p.place.z], [])) continue; return p
  } return undefined
}
