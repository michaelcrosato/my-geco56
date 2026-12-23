// One player's notes and how they are judged. No pictures, no sound, no clock of its own: times come in, events go out.
import type { ChartNote, RhythmLevel } from './chart'
import type { Rng } from '../../core/math'

export type Judgement = 'perfect' | 'great' | 'good' | 'miss'
export const WORDS: Judgement[] = ['perfect', 'great', 'good', 'miss']
/** Seconds to either side, for perfect, great and good. */
export const WINDOWS: Record<RhythmLevel, [number, number, number]> = { easy: [0.06, 0.105, 0.15], normal: [0.048, 0.088, 0.13], hard: [0.038, 0.072, 0.108], expert: [0.03, 0.058, 0.09] }
const POINTS = [100, 70, 40, 0], WORTH = [1, 0.8, 0.5, 0]
/** A note on its way. at and end are seconds of the song at the speed it is played. */
export interface Live extends ChartNote { at: number; end: number; /** 0 to come, 1 being held or slid, 2 done, 3 lost. */ state: 0 | 1 | 2 | 3; /** How the beginning was hit. */ how?: Judgement; /** Seconds of the hold already paid. */ paid: number }
export type PowerKind = 'double' | 'shield' | 'auto' | 'steal'
export interface Tell {
  hit(n: Live, how: Judgement, off: number, tail: boolean): void
  miss(n: Live, why: 'late' | 'let go' | 'avoid'): void
  /** A press where nothing was. */ stray(lane: number): void
  streak(n: number): void; broke(n: number): void; power(on: boolean): void; charged(): void; down(): void
}

export class Track {
  readonly notes: Live[]; readonly windows: [number, number, number]; readonly total: number
  score = 0; streak = 0; best = 0; readonly counts: Record<Judgement, number> = { perfect: 0, great: 0, good: 0, miss: 0 }
  /** 0 to 1. */ health = 0.7; /** 0 to 1; from a half on it can be used. */ charge = 0; /** Seconds of power left. */ power = 0; out = false
  /** Sum of all deviations, + is late. */ private off = 0; private offs = 0; private worth = 0; private first = 0; readonly down: boolean[]
  constructor(chart: ChartNote[], time: (beat: number) => number, readonly level: RhythmLevel, lanes: number, readonly kind: PowerKind | false, readonly mortal: boolean, readonly tell: Tell, readonly bar: number) {
    this.windows = WINDOWS[level]; this.down = Array(lanes).fill(false)
    this.notes = chart.map((n) => ({ ...n, at: time(n.t), end: time(n.t + (n.d ?? 0)), state: 0, paid: 0 })); this.total = this.notes.reduce((s, n) => s + (n.avoid ? 0 : n.to !== undefined ? 2 : 1), 0)
  }
  /** 1 to 4, twice that with the power on. */ get multiplier() { return Math.min(4, 1 + Math.floor(this.streak / 10)) * (this.power > 0 && this.kind === 'double' ? 2 : 1) }
  /** 0 to 1. */ get accuracy() { const n = this.counts.perfect + this.counts.great + this.counts.good + this.counts.miss; return n ? this.worth / n : 1 }
  /** Accuracy with everything not yet played counted as missed. */ get final() { return this.total ? Math.min(1, this.worth / this.total) : 1 }
  /** Average deviation in seconds: + is late. */ get late() { return this.offs ? this.off / this.offs : 0 }
  /** Every single note was hit. */ get full() { return this.counts.miss === 0 && this.offs >= this.total }
  /** 0 to 5. */ get stars() { const a = this.final; return a >= 0.97 ? 5 : a >= 0.9 ? 4 : a >= 0.8 ? 3 : a >= 0.65 ? 2 : a >= 0.45 ? 1 : 0 }

  private judge(off: number): Judgement { const a = Math.abs(off), w = this.windows; return a <= w[0] ? 'perfect' : a <= w[1] ? 'great' : 'good' }
  private hit(n: Live, off: number, tail: boolean) {
    const how = this.judge(off), i = WORDS.indexOf(how); this.counts[how]++; this.worth += WORTH[i]; this.off += off; this.offs++; this.streak++; this.best = Math.max(this.best, this.streak); this.score += POINTS[i] * this.multiplier; this.health = Math.min(1, this.health + [0.022, 0.016, 0.006][i])
    if (n.gold && this.kind) { const was = this.charge; this.charge = Math.min(1, this.charge + 1 / 26); if (was < 0.5 && this.charge >= 0.5) this.tell.charged() }
    this.tell.hit(n, how, off, tail); if (this.streak % 50 === 0 || this.streak === 25) this.tell.streak(this.streak); return how
  }
  private lose(n: Live, why: 'late' | 'let go' | 'avoid', count = true) {
    if (count) this.counts.miss++; const saved = this.power > 0 && (this.kind === 'shield' || this.kind === 'auto')
    if (!saved) { const had = this.streak; this.streak = 0; if (had >= 10) this.tell.broke(had); this.health -= why === 'let go' ? 0.02 : why === 'avoid' ? 0.07 : 0.045; if (this.mortal && this.health <= 0 && !this.out) { this.out = true; this.tell.down() } this.health = Math.max(0, this.health) }
    this.tell.miss(n, why)
  }
  press(lane: number, t: number) {
    this.down[lane] = true; if (this.out) return
    let to: Live | undefined, by = this.windows[2], tail = false
    for (let i = this.first; i < this.notes.length; i++) {
      const n = this.notes[i]; if (n.at > t + 0.3) break
      if (n.state === 1 && n.to === lane && Math.abs(t - n.end) <= Math.max(by, this.windows[2] * 1.25)) { to = n; tail = true; break }
      if (n.state !== 0 || n.lane !== lane) continue; const d = Math.abs(t - n.at); if (n.avoid) { if (d < 0.07 && !to) { to = n; by = d } } else if (d <= by) { to = n; by = d; break }
    }
    if (!to) { this.tell.stray(lane); return }
    if (to.avoid) { to.state = 3; this.lose(to, 'avoid', false); this.score = Math.max(0, this.score - 100); return }
    if (tail) { to.state = 2; this.hit(to, Math.abs(t - to.end) <= this.windows[2] ? t - to.end : this.windows[2] * Math.sign(t - to.end), true); return }
    to.how = this.hit(to, t - to.at, false); to.state = to.end > to.at ? 1 : 2; to.paid = Math.max(0, t - to.at)
  }
  release(lane: number, t: number) {
    this.down[lane] = false; if (this.out) return
    // Letting go early costs the rest of a held note, but the last moment is forgiven. A slide may be let go: its end is a press of its own.
    for (let i = this.first; i < this.notes.length; i++) { const n = this.notes[i]; if (n.at > t) break; if (n.state === 1 && n.lane === lane && n.to === undefined) { if (t < n.end - Math.max(0.14, (n.end - n.at) * 0.2)) { n.state = 3; this.lose(n, 'let go', false) } else this.done(n) } }
  }
  private done(n: Live) { n.state = 2; this.score += 30 * this.multiplier; this.tell.hit(n, 'perfect', 0, true) }
  /** Lights the power, if there is enough of it. */
  use(): boolean { if (!this.kind || this.charge < 0.5 || this.power > 0 || this.out) return false; this.power = this.charge * 8 * this.bar; this.tell.power(true); return true }
  /** Brings everything up to a moment; notes later than wait behind it are lost. */
  tick(t: number, dt: number, wait = 0) {
    if (this.power > 0) { this.power = Math.max(0, this.power - dt); this.charge = this.power / (8 * this.bar); if (!this.power) { this.charge = 0; this.tell.power(false) } if (this.kind === 'auto') for (let i = this.first; i < this.notes.length && this.notes[i].at <= t; i++) { const n = this.notes[i]; if (n.state === 0 && !n.avoid) { n.how = this.hit(n, 0, false); n.state = n.end > n.at ? 1 : 2 } else if (n.state === 1 && t >= n.end) { if (n.to === undefined) this.done(n); else { n.state = 2; this.hit(n, 0, true) } } } }
    for (let i = this.first; i < this.notes.length; i++) {
      const n = this.notes[i]; if (n.at > t) break
      if (n.state === 0 && t > n.at + this.windows[2] + wait) { n.state = n.avoid ? 2 : 3; if (!n.avoid) { if (n.to !== undefined) this.counts.miss++; this.lose(n, 'late') } }
      else if (n.state === 1 && n.to === undefined) { const to = Math.min(t, n.end), more = to - n.at - n.paid; if (more > 0) { n.paid += more; this.score += Math.round(more / this.bar * 160) * 1 * this.multiplier } if (t >= n.end) this.done(n) }
      else if (n.state === 1 && t > n.end + this.windows[2] * 1.25 + wait) { n.state = 3; this.lose(n, 'late') }
      if (i === this.first && n.state > 1) this.first++
    }
  }
  /** Goes to another place in the song: what lies before it is over. */
  skip(t: number) { this.first = 0; for (const n of this.notes) { if (n.at < t - 0.01) n.state = 2 } }
}

/** Plays a track by itself: a rival, a partner, or a script that wants to hear a song through. skill 1 hits everything to the millisecond. */
export class Ghost {
  private plan: { t: number; lane: number; down: boolean }[] = []; private i = 0
  constructor(readonly track: Track, skill: number, rng: Rng, from = -1e9) {
    const w = track.windows, bi = () => rng.next() + rng.next() + rng.next() - 1.5, miss = skill >= 1 ? 0 : (1 - skill) * 0.3; let bad = 0
    for (const n of track.notes) {
      if (n.avoid) { if (skill < 1 && rng.next() < miss * 0.4) this.plan.push({ t: n.at, lane: n.lane, down: true }, { t: n.at + 0.05, lane: n.lane, down: false }); continue }
      // Mistakes come in twos and threes, as with people.
      if (rng.next() < miss * (bad ? 3 : 0.7)) { bad = bad ? bad - 1 : 2; continue } const off = skill >= 1 ? 0 : bi() * w[2] * (1.15 - skill) * 1.3, at = n.at + Math.max(-w[2] * 0.95, Math.min(w[2] * 0.95, off)), hold = n.end > n.at && n.to === undefined
      this.plan.push({ t: at, lane: n.lane, down: true }, { t: hold ? n.end + 0.01 : at + 0.05, lane: n.lane, down: false }); if (n.to !== undefined) this.plan.push({ t: n.end + (skill >= 1 ? 0 : off * 0.6), lane: n.to, down: true }, { t: n.end + 0.06, lane: n.to, down: false })
    }
    this.plan.sort((a, b) => a.t - b.t || +a.down - +b.down); while (this.i < this.plan.length && this.plan[this.i].t < from) this.i++
  }
  tick(t: number) { while (this.i < this.plan.length && this.plan[this.i].t <= t) { const p = this.plan[this.i++]; if (p.down) this.track.press(p.lane, p.t); else this.track.release(p.lane, p.t) } if (this.track.charge >= 0.85) this.track.use() }
}
