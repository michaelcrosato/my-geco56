// The hours that pass for whatever grows, dries, ripens or sleeps. With g.days they are those of its calendar, a night in a moment;
// without it they follow the sun where the sky lets it move, and else go by at a pace of their own.
import type { Game } from '../../game'
import { STEP } from '../../core/time'
import type { Weather } from '../field/rules'

/** So many hours have passed in this weather. */
export type HoursFn = (hours: number, weather: Weather) => void
/** Seconds of a day where nobody says how long it is. */
export const DAY = 300
export class Hours {
  private readonly all = new Set<HoursFn>(); private owed = 0; private was = NaN
  /** Somebody else counts them: g.days. season: how many days one has, 0 where there are none. */ led?: { readonly weather: Weather; readonly season: number }; private readonly waits: (() => void)[] = []
  /** Seconds of a day, if somebody has said it. */ day?: number
  constructor(readonly g: Game) {}
  /** From now on somebody else counts them. */ leads(led: NonNullable<Hours['led']>) { this.led = led; for (const f of this.waits.splice(0)) f() }
  /** Runs as soon as somebody does, maybe at once. */ begun(fn: () => void) { if (this.led) fn(); else this.waits.push(fn) }
  on(fn: HoursFn): () => void { this.all.add(fn); return () => { this.all.delete(fn) } }
  /** So many of them go by at once. */
  pass(hours: number, w: Weather = this.weather) { if (hours > 0) for (const f of this.all) f(hours, w) }
  /** What the sky does just now, for all it falls on. */
  get weather(): Weather { if (this.led) return this.led.weather; const n = this.g.sky?.now; return { rain: n?.rain ?? 0, dark: n?.dark ?? 0, frost: false } }
  tick() {
    if (this.led || !this.all.size) return; const { g } = this, hour = g.sky?.now.hour ?? 12, moved = Number.isNaN(this.was) ? 0 : (hour - this.was + 24) % 24; this.was = hour
    this.owed += this.day === undefined && moved > 1e-6 && moved < 1 ? moved : STEP * 24 / (this.day ?? DAY); if (g.clock.tick % 15 === 0) { this.pass(this.owed); this.owed = 0 }
  }
}
const known = new WeakMap<Game, Hours>()
/** The hours of a scene. */
export const hoursOf = (g: Game): Hours => { let h = known.get(g); if (!h) known.set(g, h = new Hours(g)); return h }
export const noHours = (g: Game) => { known.delete(g) }
