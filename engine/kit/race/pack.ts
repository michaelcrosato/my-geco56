// Keeps a race together: every computer driver has a place of its own in a loose pack round one of the people. The pack moves ahead of
// whoever drives below par and falls behind whoever drives above it, but never out of reach. So skill decides the place, not the distance.
import { clamp, damp, Rng } from '../../core/math'
import type { Track } from '../../world/track'
import type { Tuning } from '../vehicle'
import type { Race, Racer } from './race'

/** How the pack behaves on each difficulty: the par a person has to beat, how quickly it reacts to that, and how far ahead or behind its middle may be, in metres. */
const PACK = { easy: { par: 0.76, react: 0.24, ahead: 24, behind: 54 }, normal: { par: 0.885, react: 0.26, ahead: 38, behind: 54 }, hard: { par: 0.975, react: 0.28, ahead: 46, behind: 42 } }

/** The speed a good driver holds at every sample of a track, in metres per second. */
export function parSpeeds(track: Track, T: Tuning): Float64Array {
  const L = track.line, n = L.n, out = new Float64Array(n), pull = 1.83 * T.speed / T.accel, next = (i: number) => track.closed ? (i + n) % n : clamp(i, 0, n - 1); for (let i = 0; i < n; i++) out[i] = Math.min(T.speed, T.turn * Math.max(0.9, T.drift) * 1.05 / Math.max(1e-4, Math.abs(track.bend[i])))
  for (let k = 2 * n; k >= 0; k--) { const i = next(k % n), j = next(i + 1); out[i] = Math.min(out[i], Math.sqrt(out[j] ** 2 + T.brake * L.step)) }
  for (let k = 0; k < 2 * n; k++) { const i = next(k % n), j = next(i - 1), v = Math.max(4, out[j]); out[i] = Math.min(out[i], Math.sqrt(v * v + 2 * pull * Math.max(0, 1 - (v / T.speed) ** 2) * L.step) + 0.05) } return out
}

/** Somebody the others keep near: a person, or the field itself when nobody plays. */
interface Mark { who?: Racer; /** Metres the middle of its pack is ahead. */ lead: number; /** How fast it goes, compared with a good driver. */ form: number; at: number; crew: Racer[]; swap: number; /** Seconds they have hardly moved, and the metres the others have driven on meanwhile. */ still: number; slack: number }

export class Pack {
  readonly par: Float64Array; private marks: Mark[] = []; private rng: Rng; private gap: number
  constructor(readonly race: Race) {
    const { racers, track } = race; this.rng = new Rng(`pack/${race.g.seed}`); this.par = parSpeeds(track, racers[0].vehicle.tune)
    const people = racers.filter((r) => r.player), crew = racers.filter((r) => !r.player), K = PACK[race.difficulty]; this.gap = clamp(80 / Math.max(1, crew.length), 7, 12)
    this.marks = (people.length ? people : [undefined]).map((who) => ({ who, lead: K.ahead * 0.75, form: race.pace, at: 0, crew: [], swap: this.rng.range(4, 7), still: 0, slack: 0 })); crew.forEach((r, i) => { this.marks[i % this.marks.length].crew.push(r) })
  }
  /** Metres a racer in its place would be ahead of the one the pack goes by. */
  private seat(m: Mark, k: number) { return m.lead + ((m.crew.length - 1) / 2 - k) * this.gap * (m.who ? 1 : 0.8) }
  tick(dt: number) {
    const { race, par } = this, T = race.track, len = T.length, K = PACK[race.difficulty], top = race.racers[0].vehicle.tune.speed
    for (const m of this.marks) {
      const w = m.who
      if (w && !w.done) {
        // How well they drive, measured against the road they are on. Being hit is bad luck, not bad driving.
        const v = w.vehicle, i = v.near.i, u = v.vel.x * T.line.dx[i] + v.vel.z * T.line.dz[i], P = par[i], luck = v.spinning > 0 || v.safe > 0 ? 0.35 : 1; m.form = damp(m.form, clamp(u / P, 0.5, 1.12), 0.5, dt); m.at = w.progress * len
        // Whoever stands still is not waited for: after a few seconds the field drives on, and lets itself be caught again later.
        const go = u / P; m.still = go < 0.3 ? m.still + dt : go > 0.5 ? 0 : m.still; if (m.still > 4) m.slack += (0.85 - Math.max(0, go)) * top * dt; else m.slack = Math.max(0, m.slack - 5 * dt)
        if (race.time > 5) m.lead = clamp(m.lead + clamp(P * K.par - u, -9, 12) * K.react * luck * dt, -K.behind, K.ahead)
      } else { if (!w) { m.form = race.pace; m.lead = 0; m.at = 0; for (const r of m.crew) m.at += Math.min(race.laps, r.progress) * len / m.crew.length } else m.at += m.form * top * dt }
      // Now and then two neighbours change places, the better driver more often forward.
      m.swap -= dt; if (m.swap <= 0 && m.crew.length > 1) { m.swap = this.rng.range(2.5, 6); const k = this.rng.int(0, m.crew.length - 2), a = m.crew[k], b = m.crew[k + 1]; if (this.rng.chance(clamp(0.5 + (b.driver!.traits.skill - a.driver!.traits.skill) * 0.7, 0.15, 0.85))) { m.crew[k] = b; m.crew[k + 1] = a } }
      for (let k = 0; k < m.crew.length; k++) {
        const r = m.crew[k]; if (!r.driver) continue; const d = r.progress * len - m.at, off = this.seat(m, k) + m.slack - d
        // Close by, nobody brakes or flies; out of sight there is more room to make it right.
        const slow = d > 60 ? 17 : d > 26 ? 10 : 6.5, fast = d < -70 ? 15 : d < -26 ? 9 : 6.5, rel = clamp(off / 3, -slow, fast)
        r._pace = damp(r._pace, clamp(m.form + rel / top, d > 60 ? 0.4 : 0.52, d < -26 ? 1.3 : 1.17), 1.6, dt)
      }
    }
  }
  /** For tools and tests: metres the pack of a person is ahead of them. */
  lead(r: Racer) { const m = this.marks.find((m) => m.who === r); return m ? m.lead + m.slack : 0 }
}
