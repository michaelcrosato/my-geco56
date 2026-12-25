// The clock of a run, its split times, and the ghost of the best one: for time trials of any game. Kept in the save of this machine
// and only for looks, so it is safe while playing online.
import { Vector3 } from 'three'
import type { Game } from '../game'
import { Entity } from '../core/entity'
import { fail } from '../core/errors'
import type { Tint } from '../core/math'
import type { Recording } from '../kit/record'
import type { Shade } from '../kit/shade'

export interface RunOptions {
  /** Under which name the best run is kept: one for each level. Default the scene and its level. */
  name?: string
  /** Shows the best run as a see-through runner. Default true; a colour tints it. */
  ghost?: boolean | Tint
  /** Shows the clock at the top. Default true. */
  clock?: boolean
  /** Starts the clock with the first step ('move', the default) or at once ('now'). */
  start?: 'move' | 'now'
}
export interface RunResult { /** Seconds it took. */ time: number; /** The best before this one, if there was one. */ before?: number; /** Is it the best now? */ record: boolean; /** Seconds slower (+) or faster (-) than the best before. */ gap: number }
interface Kept { time: number; splits: Record<string, number>; /** Where it went, as a text of g.record. */ run?: string }
/** 83.4 → 1:23.40 */
export const clockText = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
const gapText = (s: number) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)}`

/** A run against the clock and against its own ghost. */
export class Run {
  /** Seconds since it began. Stands still before the first step and after finish(). */ time = 0
  /** The best time so far, or nothing. */ best?: number
  /** Split times of this run by name. */ readonly splits: Record<string, number> = {}
  running = false; over = false
  readonly key: string; private kept?: Kept; private path?: Recording; private n = 0; private from = new Vector3(); private clock?: HTMLElement; private gap?: HTMLElement; private gapAt = -9; private shade?: Shade
  constructor(readonly g: Game, readonly who: Entity, readonly o: RunOptions) {
    this.key = `run:${o.name ?? g.sceneName + (g.sceneParams?.level !== undefined ? ':' + g.sceneParams.level : '')}`; this.recall(); this.best = this.kept?.time; this.from.copy(who.pos); if (o.start === 'now') this.go()
    if (o.clock !== false) { const el = (g as any).hud?.html?.('run', '<div style="display:grid;justify-items:center;gap:calc(4*var(--g-u,1px));font-variant-numeric:tabular-nums"><div class="ui-it ui-timer"><span class="ui-run-t">0:00.00</span></div><div class="ui-run-gap" style="font-weight:800;padding:.1em .7em;border-radius:99px;background:#0d1420b0;opacity:0;transition:opacity .25s;font-size:calc(17*var(--g-u,1px))"></div></div>', { at: 'top' }) as HTMLElement | undefined; this.clock = el?.querySelector('.ui-run-t') as HTMLElement ?? undefined; this.gap = el?.querySelector('.ui-run-gap') as HTMLElement ?? undefined }
  }
  /** Starts the clock. By itself it starts with the first step. */
  go() { if (!this.running && !this.over) { this.running = true; this.path = this.g.record(this.who) } return this }
  private recall() { const k = this.g.save[this.key]; if (k?.time > 0) this.kept = { time: k.time, splits: { ...k.splits }, run: typeof k.run === 'string' ? k.run : undefined } }
  /** Notes the time at a place, such as a checkpoint, and shows how far ahead or behind the best run it is. Each name counts once. */
  split(name: string): number | undefined {
    if (!this.running || name in this.splits) return; this.splits[name] = this.time; const was = this.kept?.splits[name], d = was === undefined ? undefined : this.time - was; this.say(d === undefined ? `${name} ${clockText(this.time)}` : `${name} ${gapText(d)}`, d); return d
  }
  /** Stops the clock and keeps the run if it is the best. */
  finish(): RunResult {
    const g = this.g, before = this.kept?.time, record = this.running && (before === undefined || this.time < before - 1e-6), gap = before === undefined ? 0 : this.time - before; if (this.running) { this.path!.stop(); this.running = false; this.over = true; if (record) { this.best = this.time; g.save[this.key] = { time: +this.time.toFixed(4), splits: Object.fromEntries(Object.entries(this.splits).map(([k, v]) => [k, +v.toFixed(3)])), ...(this.path!.seconds < 600 ? { run: this.path!.text() } : {}) } } this.say(before === undefined ? '' : gapText(gap), gap) } return { time: this.time, before, record, gap }
  }
  /** Begins again from the start, against the best run so far. */
  restart() { this.recall(); this.path?.stop(); this.running = this.over = false; this.time = 0; this.n = 0; for (const s of Object.keys(this.splits)) delete this.splits[s]; this.from.copy(this.who.pos); this.shade?.remove(); this.shade = undefined; return this }
  /** Forgets the best run. */
  forget() { delete this.g.save[this.key]; this.kept = undefined; this.best = undefined; this.shade?.remove(); this.shade = undefined }
  private say(text: string, d?: number) { if (!this.gap) return; this.gap.textContent = text; this.gap.style.color = d === undefined ? 'inherit' : d <= 0 ? 'var(--g-good,#5fe08a)' : 'var(--g-bad,#ff7a6a)'; this.gapAt = this.g.time; this.gap.style.opacity = text ? '1' : '0' }
  /** @internal */ tick(dt: number) {
    const w = this.who; if (!this.running && !this.over) { if (this.n < 20) { this.n++; this.from.copy(w.pos); return } if (Math.hypot(w.pos.x - this.from.x, w.pos.z - this.from.z) > 0.15 || w.pos.y - this.from.y > 0.3) this.go(); else return this.n = 20, undefined }
    if (!this.running) return; if (this.g.over) { this.path!.stop(); this.running = false; this.over = true; return } this.time += dt
  }
  /** @internal */ frame(_dt: number) {
    if (this.clock) { const s = clockText(this.time); if (this.clock.textContent !== s) this.clock.textContent = s } if (this.gap && this.g.time - this.gapAt > 2.6 && this.gap.style.opacity !== '0' && !this.over) this.gap.style.opacity = '0'
    // The ghost is there while the clock runs, a hair behind the step that is on.
    if (!this.shade && this.kept?.run && this.o.ghost !== false) this.shade = this.g.ghost(this.kept.run, { like: this.who, ...(typeof this.o.ghost === 'boolean' || this.o.ghost === undefined ? {} : { color: this.o.ghost }), time: () => this.running ? Math.max(0, this.time + (this.g.alpha - 1) / 60) : -1 })
  }
}
const runs = new WeakMap<Game, Run[]>()
export const runsOf = (g: Game) => { let l = runs.get(g); if (!l) runs.set(g, l = []); return l }
export function makeRun(g: Game, who: Entity, o: RunOptions): Run { if (!(who instanceof Entity)) fail('g.run() needs the one who runs.', "Example: const run = g.run(hero, { name: 'meadow' }), then run.split('Bridge') and run.finish()."); const r = new Run(g, who, o); runsOf(g).push(r); return r }
