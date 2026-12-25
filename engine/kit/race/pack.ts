// Keeps a race a race. Each person here has a part of the field to drive against. Two or three rivals stay close to them all the way, now in front, now
// behind; the others stand in a row around them, and the better somebody drives for this difficulty, the more of that row they leave behind.
// Nobody is moved: a driver who should be further ahead drives a little harder, takes chances and uses what it holds, one who is too far away lets it go.
// On the last stretch everybody drives as well as they can.
import { clamp, damp, lerp, Rng, smooth } from '../../core/math'
import type { Way } from './course'
import type { Tuning } from '../vehicle'
import type { Race, Racer } from './race'

/**
 * What each difficulty asks for. Measured over 250 whole races with pilots of skill 0.4, 0.75 and 1: somebody within 30 m for more than nine tenths of the time.
 * form is how fast somebody drives, as a part of what the road allows (parSpeeds): a beginner about 0.8, an expert 1.03.
 * top: whoever drives like this leaves everybody but the rivals behind; range: how much less it takes to leave nobody behind; front: how often a rival is
 * in front of somebody who drives like that, near the end; edge: how much faster they are on the last stretch; lo and hi: the slowest and the fastest the
 * field ever goes; wind: what somebody who has lost everybody from sight gets on top of their own speed; pace and spread: how it drives with catchup 'none';
 * waits: how much of the seconds somebody owes for missed gates the field waits for.
 */
const FIELD = {
  easy: { top: 0.86, range: 0.3, front: 0.12, edge: -0.03, lo: 0.5, hi: 1.02, wind: 0.06, pace: 0.875, spread: 0.11, waits: 1 },
  normal: { top: 0.97, range: 0.2, front: 0.25, edge: -0.006, lo: 0.56, hi: 1.07, wind: 0.045, pace: 0.925, spread: 0.1, waits: 0.75 },
  hard: { top: 1.03, range: 0.13, front: 0.4, edge: 0.012, lo: 0.6, hi: 1.12, wind: 0.035, pace: 0.965, spread: 0.1, waits: 0.4 },
}
/** Between gates form is how fast somebody is beside the drivers there: with boats a beginner 0.87 and an expert 0.96, on sledges 0.92 and 1. So there the row thins out sooner. */
const OPEN = { easy: { top: 0.74, range: 0.3 }, normal: { top: 0.93, range: 0.3 }, hard: { top: 0.99, range: 0.17 } }
/** Metres between two of the row, near the person, and how much of their own speed drivers give up or find in themselves to be where they should: rivals, and the rest. */
const REACH = { row: 15, rival: 0.07, rest: 0.085, unseen: 0.14, afar: 0.18, strong: 0.18, soft: 14 }

/** Speed goes with this power of the pace: a driver at half the pace still gets on at two thirds of the speed. Measured. */
const K = 0.6

/** The speed a good driver holds at every sample of a track, in metres per second. */
export function parSpeeds(track: Way, T: Tuning): Float64Array {
  const L = track.line, n = L.n, out = new Float64Array(n), pull = 1.83 * T.speed / T.accel, next = (i: number) => track.closed ? (i + n) % n : clamp(i, 0, n - 1); for (let i = 0; i < n; i++) out[i] = Math.min(T.speed, T.turn * Math.max(0.9, T.drift) * 1.05 / Math.max(1e-4, Math.abs(track.bend[i])))
  for (let k = 2 * n; k >= 0; k--) { const i = next(k % n), j = next(i + 1); out[i] = Math.min(out[i], Math.sqrt(out[j] ** 2 + T.brake * L.step)) }
  for (let k = 0; k < 2 * n; k++) { const i = next(k % n), j = next(i - 1), v = Math.max(4, out[j]); out[i] = Math.min(out[i], Math.sqrt(v * v + 2 * pull * Math.max(0, 1 - (v / T.speed) ** 2) * L.step) + 0.05) } return out
}

/** One of the field, and its part in somebody's race. */
interface Mate {
  r: Racer; rival: boolean; /** Its place in the row, the fastest first. */ rank: number
  /** Rivals: in front of the person or behind, how far, and seconds until that changes. */ side: 1 | -1; far: number; next: number
  /** What it makes of its pace: speed along the road as a part of par, at pace 1. */ worth: number; /** Good and bad moments. */ mood: number; dull: number; want: number
}
/** Somebody the others race against: a person, or nobody, and then it is the middle of the field. */
interface Mark { who?: Racer; /** How well they drive, over half a minute, and how fast they get on just now, hits and all. */ form: number; flow: number; /** Wind at the back of whoever is far behind everybody. */ wind: number; crew: Mate[]; row: number }

export class Pack {
  par: Float64Array; readonly marks: Mark[]; private rng: Rng; private from = 0; /** Metres a second that somebody has kept up for a moment. */ private fast = 0; private runs = new Map<Racer, number>()
  private readonly F: typeof FIELD.easy
  constructor(readonly race: Race) {
    const { racers, track, difficulty } = race; this.F = race.course ? { ...FIELD[difficulty], ...OPEN[difficulty] } : FIELD[difficulty]; this.rng = new Rng(`pack/${race.g.seed}`); this.par = parSpeeds(track, racers[0].vehicle.tune); this.from = racers[0].vehicle.tune.speed; const { F } = this, people = racers.filter((r) => r.player), marks: Mark[] = this.marks = (people.length ? people : [undefined]).map((who) => ({ who, form: F.top - 0.06, flow: F.top - 0.08, wind: 0, crew: [], row: 0 }))
    const by = racers.filter((r) => !r.player).sort((a, b) => b.driver!.traits.skill - a.driver!.traits.skill || a.index - b.index); by.forEach((r, k) => { marks[k % marks.length].crew.push({ r, rival: false, rank: 0, side: 1, far: 8, next: 0, worth: 1, mood: 0, dull: 0, want: 0 }) })
    // Rivals are good drivers, but not the best: there is somebody to chase together. In a cup they are those who are nearest in points.
    const table = race.o.cup?.standings ?? [], points = (r?: Racer) => table.find((s) => s.name === r?.name)?.points ?? 0
    for (const m of marks) { const n = m.crew.length, want = !m.who ? 0 : n > 8 ? 3 : n > 4 ? 2 : n > 1 ? 1 : n, own = m.crew.filter((c) => c.r.rival), rest = [...m.crew.slice(1), ...m.crew.slice(0, 1)]; if (table.length) rest.sort((a, b) => Math.abs(points(a.r) - points(m.who)) - Math.abs(points(b.r) - points(m.who))); for (const c of [...own, ...rest]) if (m.crew.filter((x) => x.rival).length < want) c.rival = true; m.crew.filter((c) => !c.rival).forEach((c, i) => { c.rank = i; m.row = i + 1 }); m.crew.filter((c) => c.rival).forEach((c, i) => { c.side = i % 2 ? -1 : 1; c.next = this.rng.range(14, 22) + i * 6 }) }
    for (const r of racers) r.rival = marks.some((m) => m.crew.some((c) => c.r === r && c.rival))
  }
  /** Off the road nobody can say beforehand how fast it goes: waves, snow and a game's own rules have their say. The best that anybody at full speed has kept up is the measure for all: people, and drivers whom nothing holds back. */
  private gauge(dt: number) {
    const { race } = this, L = race.track.line, T = race.racers[0].vehicle.tune; for (const r of race.racers) { const { vel, near, pace, spinning, boosting } = r.vehicle, full = !race.people ? 1 / Math.min(1, pace) : +(!!r.player || pace > 0.97), v = spinning > 0 || boosting > 0 ? 0 : (vel.x * L.dx[near.i] + vel.z * L.dz[near.i]) * full, was = this.runs.get(r) ?? 0; this.runs.set(r, damp(was, v, 1.2, dt)); this.fast = Math.max(this.fast, was) }
    this.fast *= 1 - 0.004 * dt; const speed = race.time < 4 ? T.speed : clamp(this.fast, T.speed * 0.3, T.speed * 1.3); if (Math.abs(speed / this.from - 1) > 0.04 || this.par.length !== L.n /* the way was led round something */) { this.from = speed; this.par = parSpeeds(race.track, { ...T, speed }) }
  }
  /** @internal */ wind(r: Racer) { return this.marks.find((m) => m.who === r)?.wind ?? 0 }
  /** Those who stay close to a person all race long. */
  rivals(who?: Racer): Racer[] { return (this.marks.find((m) => m.who === who) ?? this.marks[0]).crew.filter((c) => c.rival).map((c) => c.r) }
  tick(dt: number) {
    if (this.race.course) this.gauge(dt)
    const { race, par, rng, F } = this, { time, laps } = race, T = race.track, len = T.length, how = race.o.catchup ?? 'mild', strong = how === 'strong'
    const quick = (r: Racer) => { const { vel, near } = r.vehicle; return vel.x * T.line.dx[near.i] + vel.z * T.line.dz[near.i] }, along = (r: Racer) => quick(r) / par[r.vehicle.near.i], free = (r: Racer) => r.vehicle.spinning <= 0 && r.vehicle.safe <= 0 && r.star <= 0 && time > 4
    for (const m of this.marks) {
      // How well they drive. Being hit is bad luck, not bad driving.
      const w = m.who; if (w && !w.done && time > 4) { const v = along(w); if (free(w)) m.form = damp(m.form, clamp(v, 0.3, 1.2), time < 25 ? 0.13 : 0.05, dt); const near = m.crew.reduce((d, c) => Math.min(d, Math.abs(c.r.progress - w.progress)), 1) * len; m.flow = damp(m.flow, clamp(v, 0.2, 1.3), time < 20 || near > 40 ? 0.2 : 0.09, dt)
        const last = how !== 'none' && m.crew.length > 0 && m.crew.every((c) => c.r.progress > w.progress); m.wind = damp(m.wind, last ? F.wind * smooth(30, 60, near) : 0, 0.8, dt) } else m.wind = 0
      const at = w ? race.standing(w, F.waits) : race.order[race.order.length >> 1].progress, q = clamp(at / laps), left = (laps - at) * len, end = w?.done ? 0 : !w ? 0.7 : strong ? 1 : smooth(90, 320, left)
      // Between gates par is a guess: how well somebody does is seen beside what the drivers make of it.
      const form = race.course && m.crew.length ? m.form * m.crew.length / m.crew.reduce((n, c) => n + c.worth, 0) : m.form
      // How many of the row are still in front: all of them at the start, and some time later as many as this driving deserves. The good are through sooner.
      const due = w ? clamp((F.top - form) / F.range, 0, race.difficulty === 'hard' ? 1 : 0.85 /* nobody has to be the last */) * m.row : m.row / 2, good = clamp(1 - due / 2), over = w ? clamp((form - F.top) / 0.1) : 0, ahead = w ? lerp(m.row, due, smooth(0.01, lerp(0.62, 0.4, good), q)) : due, step = lerp(3.5, strong ? 9 : REACH.row, smooth(4, 45, time))
      for (const c of m.crew) {
        const { r } = c; if (!r.driver || r.done) continue; if (free(r)) c.worth = damp(c.worth, clamp(along(r) / r._pace ** K, 0.75, 1.4), 0.12, dt)
        if ((c.dull -= dt) <= 0) { c.dull = rng.range(3, 7); c.mood = rng.range(-0.015, 0.015) }
        if (how === 'none') { const f = m.row > 1 ? c.rank / (m.row - 1) : 0.4; r._pace = damp(r._pace, F.pace + (0.4 - f) * F.spread + c.mood * 1.6, 1.2, dt); r.driver.push = 0; continue }
        if (c.rival) {
          // Now in front, now behind, and closer together the nearer the end is. The better somebody drives, the more they see them in the mirror.
          if ((c.next -= dt) <= 0) { const late = q > 0.62, other = m.crew.some((x) => x !== c && x.rival && x.side > 0), front = lerp(0.68, late ? F.front * (1 - over) : 0.38, good) * (other ? 0.6 : 1.2); c.next = late ? rng.range(6, 11) : rng.range(11, 20); c.side = rng.next() < front ? 1 : -1; c.far = !late ? rng.range(6, 17) : c.side > 0 ? rng.range(3, 9) : rng.range(3, lerp(9, 24, good)) }
          c.want = c.side * c.far
        } else { const x = ahead - c.rank - 0.5; c.want = step * (x + 0.12 * x * Math.abs(x)); if (!w) { if ((c.next -= dt) <= 0) { c.next = rng.range(8, 16); c.far = rng.range(-18, 18) } c.want += c.far } /* nobody plays: they overtake each other all the same */ }
        // Whoever comes up from behind is not seen, and whoever is far ahead only from afar: there they may do more than beside the person.
        const lead = (race.standing(r, F.waits) - at) * len, err = c.want - lead - (w ? clamp(quick(r) - quick(w), -9, 9) * 1.3 : 0) /* where both will be in a moment */, unseen = err > 0 ? smooth(12, 45, -lead) : smooth(25, 70, lead), reach = strong ? REACH.strong : lerp(c.rival ? REACH.rival : REACH.rest, err > 0 ? REACH.unseen : REACH.afar, unseen), pull = reach * Math.tanh(err / REACH.soft) * end + (F.edge - 0.06 * over) * (1 - end)
        r.driver.push = clamp(err / 25, -1, 1) * end; const pace = clamp(((w ? m.flow : m.form) * (1 + pull + c.mood) / c.worth) ** (1 / K), (c.rival ? 0.5 : F.lo) * (err < 0 ? 1 - (c.rival ? 0.4 : 0.2) * unseen : 1), F.hi + (c.rival ? 0.06 : 0) + (err > 0 ? 0.07 * unseen * end : 0)); r._pace += clamp(pace - r._pace, -0.18 * dt, 0.24 * dt)
      }
    }
  }
}
