// The rules of a field, in numbers alone: squares that are wild, dug, sown, wet and dry, and what grows on them as the hours pass.
// It knows no scene and no entity, so that it runs in a test, and the same on every machine.
import type { Rng } from '../../core/math'
import type { Crop, FieldSeason } from './crops'

/** What can be done with a square. */
export type FieldWork = 'dig' | 'sow' | 'water' | 'reap' | 'weed' | 'clear'
/** One square of a field. Read it; change it by field.do(). */
export interface FieldSquare {
  readonly c: number; readonly r: number; /** Its number, row by row. */ readonly i: number
  /** Has the earth been turned? */ dug: boolean
  /** 0 dry to 1 soaked. */ wet: number
  /** What grows there. */ crop?: string
  /** How far it is: 0 sown, 1 ripe. */ age: number
  /** Can it be reaped? */ ripe: boolean
  /** Days it has gone without water; above 1 it hangs its leaves. */ dry: number
  /** It has withered. */ dead: boolean
  /** 0 to 1: weeds that slow it down. */ weeds: number
  /** Share of its life in which it had what it needs, 0 to 1. */ care: number
  /** One in thirty grows into a giant and gives five times as much. */ giant: boolean
  /** Hours since it was sown. */ hours: number
  /** Which of its shapes it has. */ look: number
}
export interface Weather { season?: FieldSeason; /** 0 to 1. */ rain: number; /** 0 day, 1 night. */ dark: number; frost: boolean }
export interface PlotRules { cols: number; rows: number; crops: Map<string, Crop>; /** Days without water after which a plant dies; Infinity: never. */ withers: number; /** Under a roof: no rain, no frost, every season. */ roofed: boolean; /** Warm from below: no frost, every season. */ warm?: boolean; weeds: boolean; giants: number }
export interface PlotNews { ripe?(s: FieldSquare): void; dead?(s: FieldSquare, why: 'dry' | 'frost' | 'fire'): void }

/** Hours that wet earth takes to dry when nothing drinks from it, and hours a plant takes off that with a thirst of 1. */
const DRIES = 40, DRINKS = 18
/** Below this much water the earth gives nothing any more. */
export const DRY = 0.04
/** A shower of an hour soaks the ground. */
const SHOWER = 1.4

export class Plot {
  readonly squares: FieldSquare[] = []; /** Counts every change, for whoever draws it. */ turn = 0
  constructor(readonly o: PlotRules, private readonly rng: Rng, private readonly news: PlotNews = {}) {
    for (let r = 0; r < o.rows; r++) for (let c = 0; c < o.cols; c++) this.squares.push({ c, r, i: r * o.cols + c, dug: false, wet: 0, age: 0, ripe: false, dry: 0, dead: false, weeds: 0, care: 1, giant: false, hours: 0, look: 0 })
  }
  at(c: number, r: number): FieldSquare | undefined { return c >= 0 && r >= 0 && c < this.o.cols && r < this.o.rows ? this.squares[r * this.o.cols + c] : undefined }
  /** Does it grow in this season? */
  inSeason(id: string, season?: FieldSeason) { const c = this.o.crops.get(id); return !!c && (!season || this.o.roofed || !!this.o.warm || c.seasons.includes(season)) }
  /** Does it sleep until its season comes? Meanwhile it neither grows nor drinks, and nothing is lost. */
  rests(s: FieldSquare, season?: FieldSeason) { return !!s.crop && !s.dead && !s.ripe && !this.inSeason(s.crop, season) }

  /** What a square asks for. seed: what whoever stands there could sow. */
  wants(s: FieldSquare, seed?: string, season?: FieldSeason): FieldWork | undefined {
    if (s.dead) return 'clear'; if (s.ripe) return 'reap'; if (s.weeds > 0.5) return 'weed'; if (s.crop) return s.wet < 0.4 && this.o.crops.get(s.crop)!.thirst > 0 && !this.rests(s, season) ? 'water' : undefined
    if (!s.dug) return 'dig'; return seed && this.inSeason(seed, season) ? 'sow' : undefined
  }
  /** Can it be done there? */
  can(work: FieldWork, s: FieldSquare, seed?: string, season?: FieldSeason): boolean {
    switch (work) {
      case 'dig': return !s.dug; case 'sow': return s.dug && !s.crop && !s.dead && s.weeds <= 0.5 && !!seed && this.inSeason(seed, season)
      case 'water': return s.dug && s.wet < 0.92 && !this.rests(s, season); case 'reap': return s.ripe; case 'weed': return s.weeds > 0.1; case 'clear': return s.dead || !!s.crop
    }
  }
  /** Does it. Gives how many pieces were reaped, 0 for all other work, -1 where it cannot be done. */
  do(work: FieldWork, s: FieldSquare, seed?: string, season?: FieldSeason): number {
    if (!this.can(work, s, seed, season)) return -1; this.turn++
    switch (work) {
      case 'dig': s.dug = true; s.wet = Math.max(s.wet, 0.12) /* from below it comes up a little damp */; s.weeds = 0; return 0
      case 'water': s.wet = 1; s.dry = Math.min(s.dry, 0.5); return 0
      case 'weed': s.weeds = 0; return 0
      case 'clear': this.empty(s); return 0
      case 'sow': this.empty(s); s.crop = seed; s.look = this.rng.int(0, 2); s.giant = this.rng.chance(this.o.giants); return 0
      case 'reap': {
        const k = this.o.crops.get(s.crop!)!, all = this.rng.int(k.gives[0], k.gives[1]), more = s.care > 0.9 ? all / 4 : 0, n = (all + Math.floor(more) + +this.rng.chance(more % 1)) * (s.giant ? 5 : 1)
        if (k.again > 0) { s.ripe = false; s.age = Math.max(0, 1 - k.again / k.days); s.giant = false } else this.empty(s); return n
      }
    }
  }
  /** Fire takes all that grows, frost only what is tender, and nothing where it is kept off. Is it dead now? */
  struck(s: FieldSquare, by: 'fire' | 'frost'): boolean { const k = s.crop && !s.dead ? this.o.crops.get(s.crop) : undefined; if (!k || by === 'frost' && (!k.tender || this.o.roofed || this.o.warm)) return false; s.dead = true; s.ripe = false; this.turn++; this.news.dead?.(s, by); return true }
  private empty(s: FieldSquare) { s.crop = undefined; s.age = s.dry = s.hours = 0; s.ripe = s.dead = s.giant = false; s.care = 1 }

  /** So many hours pass, all in one weather. In steps of a quarter, so that a night comes out the same however it is cut. */
  pass(hours: number, w: Weather) {
    const { roofed, crops, withers } = this.o, rain = roofed ? 0 : w.rain, night = w.dark > 0.5; this.turn++
    for (let left = hours; left > 1e-9; left -= 0.25) { const h = Math.min(0.25, left), day = h / 24; for (const s of this.squares) {
      if (!s.dug) continue; const k = s.crop ? crops.get(s.crop) : undefined, live = !!k && !s.dead && !this.rests(s, w.season)
      if (rain > 0.05) s.wet = Math.min(1, s.wet + SHOWER * rain * h); else if (s.wet > 0) s.wet = Math.max(0, s.wet - h * (night ? 0.6 : 1.1) / (DRIES - (live ? DRINKS * k!.thirst : 0)))
      if (this.o.weeds && s.weeds < 1 && (s.weeds > 0 || this.rng.chance(day * 0.05))) s.weeds = Math.min(1, s.weeds + day * 0.7)
      if (!k || s.dead) continue
      if (w.frost && this.struck(s, 'frost')) continue
      if (s.ripe || !live) continue // it waits for whoever picks it, or for its season, and needs nothing
      const drinks = s.wet > DRY || k.thirst === 0, was = s.hours; s.hours += h; s.care = (s.care * was + (drinks ? h : 0)) / s.hours
      if (drinks) s.dry = Math.max(0, s.dry - day * 3); else if ((s.dry += day * k.thirst) >= withers) { s.dead = true; this.news.dead?.(s, 'dry'); continue } else continue
      s.age += day / k.days * (k.moon ? night ? 2.4 : 0.2 : 1) * (s.weeds > 0.5 ? 0.5 : 1)
      if (s.age > 1 - 1e-6) { s.age = 1; s.ripe = true; this.news.ripe?.(s) }
    } }
  }

  /** All of it as a short text for each square that is not wild, and back. */
  save(): Record<string, string> {
    const out: Record<string, string> = {}, n = (x: number) => String(Math.round(x * 1000)); for (const s of this.squares) if (s.dug) out[s.i] = [n(s.wet), n(s.weeds), ...(s.crop ? [s.crop, n(s.age), n(s.dry), n(s.care), Math.round(s.hours * 4), s.look, +s.giant + 2 * +s.dead + 4 * +s.ripe] : [])].join(' ')
    return out
  }
  load(all: Record<string, string>) {
    for (const s of this.squares) {
      this.empty(s); s.dug = false; s.wet = s.weeds = 0; const t = all[s.i]; if (typeof t !== 'string') continue; const [wet, weeds, crop, age, dry, care, hours, look, flags] = t.split(' '); s.dug = true; s.wet = +wet / 1000 || 0; s.weeds = +weeds / 1000 || 0
      if (!crop || !this.o.crops.has(crop)) continue; const f = +flags || 0; s.crop = crop; s.age = +age / 1000 || 0; s.dry = +dry / 1000 || 0; s.care = +care / 1000 || 0; s.hours = +hours / 4 || 0; s.look = +look || 0; s.giant = !!(f & 1); s.dead = !!(f & 2); s.ripe = !!(f & 4)
    } this.turn++
  }
}
