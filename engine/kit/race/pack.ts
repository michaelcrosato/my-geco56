// How fast each computer driver goes. Everybody has a pace of their own, from a slow one to a very good one, and good and bad moments.
// The field takes the measure of the person in the first lap; then it races: catching up is worth a few per cent and no more.
import { clamp, damp, Rng, smooth } from '../../core/math'
import type { Track } from '../../world/track'
import type { Tuning } from '../vehicle'
import type { Race, Racer } from './race'

/** On each difficulty: how fast the field goes, as a part of the vehicle's own speed; how much its best and its worst driver differ; how far it slows down for a person who is slower, found out once, in the first lap; and the most that catching up gives or takes. */
const FIELD = { easy: { pace: 0.875, spread: 0.11, bend: 0.17, help: 0.06 }, normal: { pace: 0.925, spread: 0.1, bend: 0.17, help: 0.045 }, hard: { pace: 0.965, spread: 0.1, bend: 0.05, help: 0.025 } }
/** Seconds in which the field takes the measure of a person. After that it drives its own race. */
const LEARN = 28

/** The speed a good driver holds at every sample of a track, in metres per second. */
export function parSpeeds(track: Track, T: Tuning): Float64Array {
  const L = track.line, n = L.n, out = new Float64Array(n), pull = 1.83 * T.speed / T.accel, next = (i: number) => track.closed ? (i + n) % n : clamp(i, 0, n - 1); for (let i = 0; i < n; i++) out[i] = Math.min(T.speed, T.turn * Math.max(0.9, T.drift) * 1.05 / Math.max(1e-4, Math.abs(track.bend[i])))
  for (let k = 2 * n; k >= 0; k--) { const i = next(k % n), j = next(i + 1); out[i] = Math.min(out[i], Math.sqrt(out[j] ** 2 + T.brake * L.step)) }
  for (let k = 0; k < 2 * n; k++) { const i = next(k % n), j = next(i - 1), v = Math.max(4, out[j]); out[i] = Math.min(out[i], Math.sqrt(v * v + 2 * pull * Math.max(0, 1 - (v / T.speed) ** 2) * L.step) + 0.05) } return out
}

/** Somebody the others race against: a person, or nobody. */
interface Mark { who?: Racer; /** How well they drive, 1 is as well as the road allows. */ form: number; shift: number; crew: Racer[] }

export class Pack {
  readonly par: Float64Array; private marks: Mark[] = []; private rng: Rng; private own = new Map<Racer, { pace: number; mood: number; next: number }>()
  constructor(readonly race: Race) {
    const { racers, track } = race; this.rng = new Rng(`pack/${race.g.seed}`); this.par = parSpeeds(track, racers[0].vehicle.tune); const K = FIELD[race.difficulty]
    const people = racers.filter((r) => r.player), crew = racers.filter((r) => !r.player); this.marks = (people.length ? people : [undefined]).map((who) => ({ who, form: 0.8, shift: 0, crew: [] }))
    // The better the driver, the faster; evenly spread, so that there is somebody to race whatever one's own pace.
    const by = [...crew].sort((a, b) => a.driver!.traits.skill - b.driver!.traits.skill || a.index - b.index); by.forEach((r, k) => { const f = by.length > 1 ? k / (by.length - 1) : 0.6; this.own.set(r, { pace: K.pace + (f - 0.62) * K.spread + this.rng.range(-0.008, 0.008), mood: 0, next: 0 }) }); by.forEach((r, i) => { this.marks[i % this.marks.length].crew.push(r) })
  }
  tick(dt: number) {
    const { race, par } = this, T = race.track, len = T.length, K = FIELD[race.difficulty], how = race.o.catchup ?? 'mild', most = how === 'none' ? 0 : how === 'strong' ? 0.16 : K.help
    for (const m of this.marks) {
      const w = m.who; if (w && !w.done) {
        // Being hit is bad luck, not bad driving.
        const v = w.vehicle, i = v.near.i, u = v.vel.x * T.line.dx[i] + v.vel.z * T.line.dz[i]; if (v.spinning <= 0 && v.safe <= 0 && race.time > 4) m.form = damp(m.form, clamp(u / par[i], 0.3, 1.1), 0.12, dt)
        if (how !== 'none' && race.time > 4 && race.time < LEARN) m.shift = damp(m.shift, clamp((m.form - 0.98) * 1.15, -K.bend, 0.01), 0.6, dt)
      }
      for (const r of m.crew) {
        const o = this.own.get(r); if (!r.driver || !o) continue
        // Good and bad stretches of a few seconds each: that is what makes them change places.
        if ((o.next -= dt) <= 0) { o.next = this.rng.range(4, 10); o.mood = this.rng.range(-0.028, 0.028) }
        let help = 0; if (w && most) { const d = (r.progress - w.progress) * len, last = w.lap >= race.laps && race.laps > 1 && how !== 'strong' ? 0.5 : 1; help = -Math.sign(d) * smooth(14, 110, Math.abs(d)) * most * last; if (w.done) help = 0 }
        r._pace = damp(r._pace, clamp(o.pace + m.shift + o.mood + help, 0.5, 1.2), 1.2, dt)
      }
    }
  }
  /** For tools and tests: metres the middle of the pack of a person is ahead of them. */
  lead(r: Racer) { const m = this.marks.find((m) => m.who === r), l = m?.crew.map((x) => x.progress - r.progress).sort((a, b) => a - b); return l?.length ? l[l.length >> 1] * this.race.track.length : 0 }
}
