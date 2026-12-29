// The computer runs: it asks the same question as the proof of the way (fair.ts), from where somebody is and with what coins there are, and presses what comes
// out as a person would, with the stick. A little ahead of time and in small parts, so that no step is long.
import { clamp, Rng } from '../../core/math'
import { replay, Scout, strict, type Press, type Prize } from './fair'
import { DOWN, JUMP, LEFT, Legs, newManner, NONE, RIGHT, step, type Manner } from './rules'
import type { RunnerGame, RunnerState } from './run'

/** What he presses it with: the input of a player, or hands of his own where nobody plays. */ export interface Wheel { readonly isForced: boolean; set(o: { move: [number, number] }): void }
/** Steps from the question to the answer, seconds it looks ahead, and beats of the search on each step. */ const THINKS = 9, SEES = 2.7, BEATS = 6
export class RunnerPilot {
  private readonly scout = new Scout(); private readonly from = new Legs(); private readonly m: Manner; private readonly rng: Rng
  private plan: Press[] = []; private i = 0; private until = 0; private asks = 0; private begin = 0; /** Up to here the plan before holds. */ private holds = 0; private held = 0; private hand: [number, number] = [0, 0]; private readonly told: [number, number] = [0, 0]; private safe = 0; private late = 0
  /** Where steers whoever goes to any place: along this line, three numbers for each point. */ private line: number[] = []; private begun = new Legs()
  constructor(readonly run: RunnerGame, readonly w: RunnerState, /** 0..1: 1 makes no mistakes. */ public skill = 0.9) { this.m = newManner({ ...run.ground.m }); this.rng = new Rng(`pilot/${run.o.seed}/${w.index}`) }
  private readonly rule = (s: number, m: Manner) => { this.w.manner(this.run.share(s), m); const v = this.run.speedAt(s); strict(m, v); m.ahead *= 0.6; if (this.safe) { m.ahead *= 0.3; m.over = -0.01; m.under = 0.05 } m.beside = m.lanes ? this.safe ? 0 : m.beside : this.safe ? -0.06 : -0.42; return m }
  /** Asks for a way from where he will be in a moment, with what is planned until then. */
  private ask() {
    const { run, w, from, m } = this; from.copy(w.legs); from.steer = this.hand[0]; from.lift = this.hand[1]; let s = w.s, i = this.i; const v = w.speed
    w.manner(run.share(s), m); for (let k = 0; k < THINKS; k++) { this.holds = s; let act = NONE; while (i < this.plan.length && this.plan[i].s <= s + 1e-3) { const p = this.plan[i++]; if (p.act) act = p.act; if (p.steer !== undefined) { from.steer = p.steer; from.lift = p.lift ?? 0 } } const was = s; s += v / 60; const n = run.field.look(was - 1, s + 1); step(from, act, was, s, run.field.near, n, m, 1 / 60) }
    this.begin = s; this.begun.copy(from); this.asks = THINKS; const prizes: readonly Prize[] = run.prizes; this.rule(s, m); this.scout.begin([from], { from: s, to: Math.min(run.layer.ready - 1, s + SEES * v), speed: () => Math.max(2, w.speed), manner: this.rule, into: m, field: run.field, rest: this.skill >= 1 ? 0.13 : 0.17, width: m.lanes ? 220 : 600, prizes, who: w.bit, pains: this.skill >= 1 ? 0.2 : 0.45 })
  }
  /** Somebody has pushed him off his line: he thinks again. */ anew() { if (this.asks <= 0) this.until = 0 }
  /** What he does with the stick on this step. */
  tick(input: Wheel) {
    const { run, w, scout, plan } = this; if (!w.alive || w.aloft > 0 || run.waits) { this.plan = []; this.i = 0; this.asks = 0; this.until = 0; if (w.aloft > 0 && !this.held--) { this.held = 24; const c = run.prizes.find((p) => !(p.got! & w.bit) && p.s > w.s + 4), to = c && this.m.lanes ? Math.sign(c.x - w.legs.x) * +(Math.abs(c.x - w.legs.x) > 1) : 0; this.set(input, to, 0) } else this.set(input, 0, 0); return }
    if (this.asks > 0) {
      // What was planned for the time until the answer stands.
      const kept = () => plan.slice(this.i).filter((x) => x.s <= this.holds + 1e-3); scout.go(BEATS); if (--this.asks <= 0 || scout.done) {
        // Nobody gets through with room to spare: then with less.
        if (scout.done && scout.through || !this.safe) { if (scout.done && !scout.through) { this.safe = 1; this.ask() } else if (scout.done) { const p = scout.path(); this.plan = [...kept(), ...p]; this.i = 0; this.until = scout.far; this.asks = 0; this.safe = 0; this.slips(); this.draws(p) } else { this.asks = 1 } }
        else { const p = scout.path(); this.plan = [...kept(), ...p]; this.i = 0; this.until = w.s + w.speed * 0.4; this.asks = 0; this.safe = 0; this.draws(p) }
      }
    } else if (w.s > this.until - w.speed * (SEES - 0.75)) this.ask()
    if (!this.m.lanes) { this.steers(input); return }
    if (this.held > 0 && --this.held > 0) return; if (this.m.lanes) { if (this.hand[0] || this.hand[1]) { this.set(input, 0, 0); this.held = 1; return } } else if (this.hand[1] && !this.m.rows) { this.set(input, this.hand[0], 0); return }
    const p = this.plan[this.i]; if (!p || w.s + 1e-3 < p.s + this.late) return; this.i++; if (p.steer !== undefined) this.set(input, p.steer, p.lift ?? 0); if (!p.act) return
    this.set(input, p.act === LEFT ? -1 : p.act === RIGHT ? 1 : this.m.lanes ? 0 : this.hand[0], p.act === JUMP ? 1 : p.act === DOWN ? -1 : 0); this.held = 2; this.late = this.skill >= 1 ? 0 : (this.rng.next() + this.rng.next() - 0.7) * (1 - this.skill) * 0.42 * w.speed
  }
  /** The line on which a plan leads. */
  private draws(plan: readonly Press[]) {
    if (this.m.lanes) return; const { run, w, line } = this, keep: number[] = []; for (let k = 0; k < line.length && line[k] < this.begin; k += 3) if (line[k] > w.s - 2) keep.push(line[k], line[k + 1], line[k + 2]); this.line = keep; const r = this.begun
    this.rule(this.begin, this.m); replay(r, plan, { from: this.begin, to: this.scout.far, speed: () => Math.max(2, w.speed), manner: this.rule, into: this.m, field: run.field }, (l, s) => { if (s < this.scout.far) this.line.push(s, l.x, l.y) })
  }
  /** Holds to that line, and looks as far ahead on it as he takes to change his way. */
  private steers(input: Wheel) {
    const { w, line, plan, m } = this, v = w.speed, off = (1 - this.skill) * 2.1 * Math.sin(w.s * 0.21), at = (s: number, o: number) => { let k = 0; while (k + 3 < line.length && line[k + 3] < s) k += 3; if (!line.length) return o === 1 ? w.legs.x : w.legs.y; const q = Math.min(k + 3, line.length - 3), d = line[q] - line[k], u = d > 1e-6 ? clamp((s - line[k]) / d) : 0; return line[k + o] + (line[q + o] - line[k + o]) * u }
    const lag = 0.09, x0 = at(w.s + v * lag, 1) + off, x1 = at(w.s + v * lag * 2, 1) + off, { aside } = w.m, to = clamp(((x1 - x0) / lag + (x0 - w.legs.x - w.legs.u * lag) * 7) / aside, -1, 1); let y = 0
    if (m.rows) { const y0 = at(w.s + v * lag * 1.4, 2), y1 = at(w.s + v * lag * 2.8, 2); y = clamp(((y1 - y0) / (lag * 1.4) + (y0 - w.legs.y - w.legs.w * lag * 1.4) * 6) / (aside * 0.8), -1, 1) } else if (this.held > 0) { this.held--; y = this.told[1] } else { while (plan[this.i] && !plan[this.i].act) { if (w.s < plan[this.i].s) break; this.i++ } const p = plan[this.i]; if (p?.act && w.s + 1e-3 >= p.s) { this.i++; y = p.act === JUMP ? 1 : p.act === DOWN ? -1 : 0; this.held = 1 } }
    this.set(input, Math.abs(to) < 0.09 ? 0 : to, y)
  }
  /** Whoever is not perfect forgets a press now and then. */
  private slips() { if (this.skill < 0.85) for (const p of [...this.plan]) if (p.act && this.rng.next() < (0.85 - this.skill) * 0.13) this.plan.splice(this.plan.indexOf(p), 1) }
  private set(input: Wheel, x: number, y: number) { const t = this.told; this.hand[0] = clamp(x, -1, 1); this.hand[1] = clamp(y, -1, 1); if (t[0] === this.hand[0] && t[1] === this.hand[1] && input.isForced) return; t[0] = this.hand[0]; t[1] = this.hand[1]; input.set({ move: [t[0], t[1]] }) }
}
