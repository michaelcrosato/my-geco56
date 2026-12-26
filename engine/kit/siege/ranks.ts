// How foes march: as many side by side as fit on their road, each as far behind the next as it is long, so that twenty of them are twenty that one can count.
// Whoever is quicker passes beside, and goes back to his file.
import type { Entity } from '../../core/entity'
import { clamp } from '../../core/math'

/** Room that one of them takes as it is drawn, in metres: across the road, along it, and upwards. */
export interface Body { wide: number; long: number; tall: number }
/** The order a kind marches in: so many files, metres from one file to the next, and metres from one to the next within a file. */
export interface Drill { files: number; gap: number; step: number }
/** Feet may use so much of the ground beside a road, on both sides together; fliers more of it. */
const VERGE = 0.3, AIR = 1.1
/** Seen from above at a slant, whoever is tall hides those behind him: so far apart they must be, times his height. */
const HIDES = 0.72

export function drill(b: Body, road: number, air = false): Drill {
  const room = road + (air ? AIR : VERGE), files = clamp(Math.floor(room / (b.wide * 0.96)), 1, 4)
  return { files, gap: files > 1 ? Math.min((room - b.wide) / (files - 1), b.wide * 1.2) : clamp(room - b.wide, 0, 0.6), step: Math.max(b.long * 1.06, b.tall * HIDES) }
}
/** Metres between two rows. Where there are several files each row stands in the gaps of the one before. */
export const rows = (d: Drill) => d.files > 1 ? d.step / 2 : d.step
/** The rows, one after the other, with the side on which each of them walks: the middle first, then those beside it. One file goes in a slight zigzag. */
export function* march(d: Drill, count: number): Generator<number[]> {
  const n = d.files, at = (file: number) => (file - (n - 1) / 2) * d.gap, order = n < 3 ? [[-d.gap / 2], [d.gap / 2]] : n === 3 ? [[0], [at(0), at(2)]] : [[at(1), at(2)], [at(0), at(3)]]
  for (let i = 0; count > 0; i++) { const row = order[i % 2].slice(0, count); count -= row.length; yield row }
}

interface Marcher { body: Body; home: number }
const pace = (e: Entity) => e.haste * e._slow * (e._route!.o.speed ?? 1)
/** Keeps them apart while they walk. All of it are rules: the same on every machine. */
export class Ranks {
  private of = new Map<Entity, Marcher>(); private line: Entity[] = []
  constructor(readonly road: number) {}
  join(e: Entity, body: Body, home: number) { this.of.set(e, { body, home }); e.on('remove', () => this.of.delete(e)) }
  body(e: Entity) { return this.of.get(e)?.body }
  step(foes: readonly Entity[], dt: number) {
    const L = this.line; L.length = 0; for (const e of foes) if (e.alive && e._route && this.of.has(e)) L.push(e); L.sort((a, b) => a.along - b.along || a.id - b.id)
    for (let i = 0; i < L.length; i++) {
      const a = L[i], A = a._route!, me = this.of.get(a)!, v = pace(a); let push = 0, aside = 0, home = true
      for (let j = i + 1; j < L.length && L[j].along - a.along < 4; j++) {
        const b = L[j], B = b._route!, it = this.of.get(b)!; if (A.r !== B.r || !A.o.height !== !B.o.height) continue
        const da = b.along - a.along, wide = (me.body.wide + it.body.wide) * 0.47, long = (me.body.long + it.body.long) * 0.5, passes = v > pace(b) * 1.08 && !a.is('boss'), side = B.o.side ?? 0, ds = (A.o.side ?? 0) - side
        if (da > long + (passes ? 0.35 : 0)) continue; if (Math.abs(me.home - side) < wide) home = false; const gap = wide - Math.abs(ds); if (gap <= 0) continue
        // The quicker one gives way, to the side with more room; of two alike the one behind also falls back a little.
        push = passes && Math.abs(ds) < 0.3 ? (side > 0.02 ? -1 : side < -0.02 ? 1 : a.id % 2 ? 1 : -1) * Math.min(gap, 1.8 * dt) : (ds > 0 || !ds && a.id % 2 ? 1 : -1) * Math.min(gap, (passes ? 1.8 : 0.4) * dt)
        aside = passes ? Math.max(0.5, it.body.wide * 0.38) : 0.3; if (!passes && v > 0) a.along = Math.max(0, a.along - v * dt * 0.3); break
      }
      const s = A.o.side ?? 0, free = Math.max(0, (this.road + (A.o.height ? AIR : VERGE) - me.body.wide) / 2) + aside /* whoever passes a large one may step on the grass */, back = home && !push ? clamp(me.home - s, -0.5 * dt, 0.5 * dt) : 0, to = s + push + back
      A.o.side = Math.abs(to) > free && Math.abs(to) > Math.abs(s) ? s : to
    }
  }
}
