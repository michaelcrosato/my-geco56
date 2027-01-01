// Days one lives: a clock with an end, a bed, a report of what was done, seasons that change land, light, music and what grows, weather that
// is announced, letters and feasts. All of it saves itself, and the title offers to go on.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, pickNamed } from '../core/errors'
import { Rng } from '../core/math'
import { STEP } from '../core/time'
import { Character } from '../char/character'
import { lies } from '../char/motion/sets/seats'
import type { Player } from '../input/input'
import type { ReportRowOptions } from '../ui/tally'
import { div, esc } from '../ui/ui'
import { inDigits, say, t, texts } from '../ui/lines'
import { styles } from '../ui/mirror'
import { dresses, seasoned, undresses } from '../world/season'
import type { WeatherName } from '../world/sky'
import { bagOf } from './bag/of'
import { hoursOf, type HoursFn } from './days/hours'
import type { FieldSeason } from './field/crops'
import type { Weather } from './field/rules'
import { keepsOf } from './keep'
import { playerOf, putBack, seatOf, selfOf, standing } from './person'
import { plain, pour } from './point'
import { plays, weathers } from './zone'

export interface DaysOptions {
  /** Minutes from waking up to the latest bedtime. Default 14. */ minutes?: number
  /** The hour at which everybody wakes. Default 6. */ from?: number
  /** The hour at which the day is over, whoever is still up: 26 is two in the night. Default 26. */ to?: number
  /** The seasons in their order, or false: it is always the same one. Default all four, from spring on. */ seasons?: FieldSeason[] | false
  /** Days to a season. Default 7. In shorter ones the ready plants grow quicker by as much. */ length?: number
  /** What the sky may bring in each season, and how often against each other: { summer: { clear: 4, storm: 1 } }; a function that names it for each day; or false: the game sees to its sky itself. */ weather?: Partial<Record<FieldSeason, Partial<Record<WeatherName, number>>>> | ((day: number, season: FieldSeason) => WeatherName) | false
  /** Nights of frost, which tender plants do not outlive: all winter, and now and then around it. They are announced. Default false. */ frost?: boolean
  /** Where one sleeps: a bed, or one for each. By day the button has to be held there for a second, in the evening a press will do. Without it everybody falls asleep where he stands when the day is over, or by days.sleep(). */ bed?: Entity | Entity[]
  /** What the evening tells: false for nothing, or a function that gives rows of its own beside those of days.count(). */ report?: false | ((days: Days) => ReportRowOptions[])
  /** Letters, each on its day: [{ day: 2, from: 'Mira', text: 'Have you still got beans?' }]. */ letters?: DayLetterOptions[]
  /** A thing that letters come into: it is used to read them. Without it one reads them on waking. */ letterbox?: Entity
  /** Days that are not like the others, every year. */ feasts?: DayFeastOptions[]
  /** Set false for no date, clock and weather on the display. */ hud?: boolean
  /** Set false if the seasons should not colour the land and lay snow on it. */ land?: boolean
  /** Set false for no music of the seasons. A game that plays music of its own has that. */ music?: boolean
  /** Set false and nothing is kept: neither the day nor g.state, bags, fields and what was put down. */ keep?: boolean
}
export interface DayLetterOptions {
  /** Who writes. */ from: string; text: string
  /** The day it comes, counted from the first one. Default: tomorrow. */ day?: number
  title?: string
  /** What lies in it and goes into the bag: { carrot_seeds: 5 }. */ gives?: Record<string, number>
  /** Runs when it has been read. */ then?: () => void
}
export interface DayFeastOptions {
  /** Its name: 'Seed market'. */ label: string
  season?: FieldSeason; /** Its day in the season, from 1. */ date: number
  /** What the evening before says of it. */ text?: string
  icon?: string
  /** Runs on its morning. */ run?: (days: Days) => void
}
/** What a day is like. */
export interface DayPlan { weather: WeatherName; /** The hours of what falls, for rain, storms and snow. */ from: number; to: number; /** Frost in the night before it. */ frost: boolean }
declare module '../game' {
  interface Game {
    /** Days with a clock, a bed, an evening report, seasons, weather that is announced, letters and feasts, all kept by itself: const days = g.days({ minutes: 14, bed }). */
    days(o?: DaysOptions): Days
  }
}
const ORDER: FieldSeason[] = ['spring', 'summer', 'autumn', 'winter'], ICONS: Record<FieldSeason, string> = { spring: 'flower_tulip', summer: 'sun', autumn: 'leaf', winter: 'snowflake' }
export const SEASON_NAMES = texts({ /* the season */ spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' })
const SKIES: Record<FieldSeason, Partial<Record<WeatherName, number>>> = { spring: { fair: 5, clear: 1, cloudy: 2, rain: 3 }, summer: { fair: 5, clear: 4, cloudy: 1, rain: 1, storm: 1 }, autumn: { fair: 3, cloudy: 3, overcast: 1, fog: 1, rain: 3 }, winter: { clear: 2, fair: 2, overcast: 2, snow: 3 } }
/** What the sky will be like, as somebody says it, and its sign. */
const TOLD = texts({ /* the weather of tomorrow, one or two words */ clear: 'clear sky', fair: 'fair weather', cloudy: 'clouds', overcast: 'grey sky', fog: 'fog', rain: 'rain', storm: 'a storm', snow: 'snow', blizzard: 'a blizzard', dust: 'dust', ash: 'ash' })
const SIGNS: Record<WeatherName, string> = { clear: 'sun', fair: 'sun', cloudy: 'cloud', overcast: 'cloud', fog: 'fog', rain: 'rain', storm: 'storm', snow: 'snowflake', blizzard: 'snowflake', dust: 'wind', ash: 'wind' }
const FALLS = new Set<WeatherName>(['rain', 'storm', 'snow', 'blizzard', 'dust', 'ash'])
const TUNES: Record<FieldSeason, { style: 'folk' | 'calm' | 'winter'; seed: number; intensity: number }> = { spring: { style: 'folk', seed: 3, intensity: 0.35 }, summer: { style: 'folk', seed: 8, intensity: 0.5 }, autumn: { style: 'calm', seed: 5, intensity: 0.4 }, winter: { style: 'winter', seed: 2, intensity: 0.35 } }
const CSS = '.ui-days{display:flex;align-items:center;gap:calc(8*var(--u));font:700 calc(17*var(--u))/1.1 var(--g-font);white-space:nowrap}.ui-days b{font-weight:800}.ui-days span{font-variant-numeric:tabular-nums}.ui-days .ui-ic{font-size:calc(21*var(--u))}'
/** When the sun rises and sets in each season; the sky's own day goes from six to seven in the evening. */
const SUN: Record<FieldSeason, [number, number]> = { spring: [6, 19], summer: [5.4, 20.6], autumn: [6.2, 18], winter: [6.8, 16.8] }
interface Counted { n: number; label: string; icon?: string; kind?: ReportRowOptions['kind'] }

export class Days {
  /** Days since the beginning, from 1. Set it to be there at once, with its season and weather: days.day = 22 is the first day of winter. Nothing grows by that; whoever wants the nights as well calls days.sleep(). */
  get day() { return this.no } set day(n: number) { if (!Number.isInteger(n) || n < 1) fail(`days.day = ${n} is no day.`, 'Give a whole number from 1: days.day = 22.'); this.no = n; this.today = this.plan(n); this.tomorrow = this.plan(n + 1); this.fresh(0) }
  private no = 1
  /** The hour, with decimals: 13.5 is half past one. After midnight it goes on: 25 is one in the night. Set it to be there at once: days.hour = 20. */ hour: number
  /** What today is like, and what tomorrow will be. */ today: DayPlan; tomorrow: DayPlan
  /** Set true and the clock stands: for a feast, a cave. While somebody who plays alone reads what is said it does so by itself. */ stands = false
  /** Do they sleep just now? */ asleep = false
  readonly length: number; readonly from: number; readonly to: number; private readonly seasons: FieldSeason[]; private readonly rate: number; private sums = new Map<string, Counted>(); private post: DayLetterOptions[] = []; private readonly homes = new Map<Player, { at: Vector3; yaw: number }>(); private readonly beds: Entity[]; /** Who has gone to bed, and whether he lay down for it. */ private readonly inBed = new Map<Player, boolean>(); private owed = 0; private late = false; private saved = -1e9; /** The last day of which it was told that it is over. */ private told = 0; private wasSeason?: FieldSeason; private wasWeather = ''; private lastHour: number; private dusk = false; /** The day whose morning is written down. */ private dawn = 0; /** @internal It is about to begin anew: nothing of it is kept. */ undone = false; /** @internal Is it kept? */ readonly own: boolean
  constructor(readonly g: Game, readonly o: DaysOptions) {
    const { minutes = 14, from = 6, to = 26, length = 7 } = o; if (!(minutes > 0)) fail(`g.days(): a day of ${minutes} minutes is no day.`, 'Give minutes from waking up to bedtime: minutes: 14.'); if (!(from >= 0 && from < 24 && to > from && to <= from + 24)) fail(`g.days(): from ${from} to ${to} is no day.`, 'Give hours, the second one later than the first: from: 6, to: 26 (two in the night). A day that begins in the evening: from: 18, to: 30.')
    if (!(Number.isInteger(length) && length > 0)) fail(`g.days(): a season of ${length} days.`, 'Give a whole number of days: length: 7.'); this.from = this.hour = this.lastHour = from; this.to = to; this.length = length; this.seasons = o.seasons === false ? [] : o.seasons ?? ORDER; for (const s of this.seasons) pickNamed({ spring: 1, summer: 1, autumn: 1, winter: 1 }, s, 'season', 'g.days seasons')
    this.rate = (to - from) / (minutes * 60); this.beds = [o.bed ?? []].flat(); this.today = this.plan(1); this.tomorrow = this.plan(2); this.own = o.keep !== false && !g.demo
    for (const l of o.letters ?? []) this.post.push(check(l, 'DayLetterOptions', 'g.days letters')); for (const f of o.feasts ?? []) { check(f, 'DayFeastOptions', 'g.days feasts'); if (!(f.date >= 1 && f.date <= length)) fail(`g.days(): the feast "${f.label}" lies on day ${f.date} of a season of ${length} days.`, `Give a date from 1 to ${length}, or make the seasons longer: length: 14.`) }
    const H = hoursOf(g), me = this; H.leads({ get weather() { return me.weather }, season: this.seasons.length > 1 ? length : 0 }); for (const b of [...this.beds, ...g.entities.filter((e) => e.data.$bed)]) this.bed(b); g.on('$bed', (e: Entity) => this.bed(e)) /* one that somebody sets down */; if (o.letterbox) g.use(o.letterbox, { label: t`Letters` /* a letter box: read what has come, max 14 */, when: () => this.waiting().length > 0, run: (who) => void this.reads(who) })
    if (this.own) { keepsOf(g).put('days', { get: () => ({ day: this.day, hour: Math.round(this.hour * 100) / 100, post: this.post.filter((l) => !l.then).map((l) => ({ ...l })), sums: Object.fromEntries(this.sums), home: [...this.homes].map(([p, h]) => [p.index, h.at.toArray(), h.yaw]) }), set: (v) => { if (!v) return; this.no = v.day; this.hour = this.lastHour = v.hour; this.post = [...(o.letters ?? []).filter((l) => l.then && (l.day ?? 1) >= this.day), ...v.post]; this.sums = new Map(Object.entries(v.sums ?? {})); this.day = this.no } }) }
    g.on('reaped', (_: string, n: number) => this.count('reaped', n, { icon: 'basket', label: t`Harvested` /* in the report of a day: how many vegetables */, kind: 'good' })); g.on('sold', (_: string, _n: number, coins: number) => this.count('sold', coins, { icon: 'coin', label: t`Earned` /* in the report of a day: money */, kind: 'good' })); g.on('bought', (_: string, _n: number, coins: number) => this.count('bought', coins, { icon: 'coin', label: t`Spent` /* in the report of a day: money */ }))
    if (o.hud !== false) this.shows(); this.fresh(0)
  }

  // ---- the calendar ----
  /** The season, or spring where there is none. */ get season(): FieldSeason { return this.seasonOf(this.day) }
  /** The day of the season, from 1. */ get date() { return (this.day - 1) % this.length + 1 }
  /** From 1. */ get year() { return Math.floor((this.day - 1) / (this.length * Math.max(1, this.seasons.length))) + 1 }
  /** The day as players read it: 'Spring 3'. */ get name(): string { return this.nameOf(this.day) }
  /** The hour as players read it: '13:30'. */ get clock(): string { const h = Math.floor(this.hour) % 24, m = Math.floor(this.hour % 1 * 6) * 10; return inDigits(`${h}:${String(m).padStart(2, '0')}`) }
  private seasonOf(day: number): FieldSeason { const { seasons: S } = this; return S.length ? S[Math.floor((day - 1) / this.length) % S.length] : 'spring' }
  private nameOf(day: number) { return this.seasons.length ? t`${say(SEASON_NAMES[this.seasonOf(day)])} ${(day - 1) % this.length + 1}` /* the season and its day: Spring 3 */ : t`Day ${day}` }
  /** The feasts of a day. */
  feasts(day = this.day): DayFeastOptions[] { return (this.o.feasts ?? []).filter((f) => f.date === (day - 1) % this.length + 1 && (!f.season || f.season === this.seasonOf(day))) }
  /** What a day will be like: the same on every machine and whenever one asks. */
  private plan(day: number): DayPlan {
    const { o, g } = this, r = new Rng(`${g.seed}/days/${day}`), s = this.seasonOf(day), d = (day - 1) % this.length, odds = typeof o.weather === 'object' ? o.weather[s] ?? SKIES[s] : SKIES[s], list = Object.entries(odds) as [WeatherName, number][]; let k = r.next() * list.reduce((n, [, w]) => n + w, 0), weather: WeatherName = list[0][0]; for (const [name, w] of list) { if ((k -= w) <= 0) { weather = name; break } }
    if (typeof o.weather === 'function') weather = o.weather(day, s); if (day === 1 && typeof o.weather !== 'function' && FALLS.has(weather)) weather = 'fair' /* the first morning is a friendly one */; const from = this.from + r.range(-1, 6), edge = s === 'autumn' && d >= this.length - 3 || s === 'spring' && d < 2
    return { weather, from, to: from + r.range(6, 14), frost: !!o.frost && day > 1 && (s === 'winter' || edge && r.chance(0.35)) }
  }
  /** What falls on fields just now. */
  get weather(): Weather { const n = this.g.sky?.now; return { season: this.seasons.length ? this.season : undefined, rain: this.o.weather === false || this.raining ? Math.max(n?.rain ?? 0, this.o.weather !== false ? 0.6 : 0) : 0, dark: this.dark(this.hour), frost: this.frosty(this.hour) } }
  private get raining() { return /rain|storm/.test(this.today.weather) && this.falls(this.hour) }
  private falls(h: number) { return h >= this.today.from && h < this.today.to }
  private dark(h: number) { const x = this.sunAt(h); return x < 5.5 || x > 20 ? 1 : 0 }
  /** The hour by the sun: a winter's day is over early, a summer's evening is long. */
  private sunAt(h: number): number {
    const x = h % 24; if (this.o.land === false || this.seasons.length < 2) return x; const [up, down] = SUN[this.season], long = down - up; return x >= up && x <= down ? 6 + (x - up) / long * 13 : (19 + (x > down ? x - down : x + 24 - down) / (24 - long) * 11) % 24
  }
  /** The frost of a night belongs to the morning after it. */
  private frosty(h: number) { return h >= 24 ? this.tomorrow.frost && h > 25 : this.today.frost && h < 6 }

  // ---- what others do with it ----
  /** Runs with the hours that pass, a night in a few large pieces: for whatever ripens, bakes or gets hungry. */
  each(fn: HoursFn): () => void { return hoursOf(this.g).on(fn) }
  /** Adds something up for the report of the evening: days.count('fish', 1, { icon: 'fish', label: 'Fish caught' }). What is reaped, sold and bought counts by itself. */
  count(what: string, n = 1, o: { icon?: string; label?: string; kind?: ReportRowOptions['kind'] } = {}) { const c = this.sums.get(what); if (c) c.n += n; else this.sums.set(what, { n, label: o.label ?? what[0].toUpperCase() + what.slice(1), icon: o.icon, kind: o.kind }) }
  /** What has been added up today. */ counted(what: string): number { return this.sums.get(what)?.n ?? 0 }
  /** @internal All of it, by the names in the report, and the money that is left: for a computer that plays by itself and tells of it. */ get tally(): { name: string; did: Record<string, number>; money?: number } { const b = bagOf(this.g); return { name: this.name, did: Object.fromEntries([...this.sums.values()].filter((c) => c.n).map((c) => [c.label, Math.round(c.n)])), ...(b?.rich && { money: b.money }) } }
  /** Somebody writes: it comes tomorrow, or on the day you say. */
  letter(o: DayLetterOptions) { check(o, 'DayLetterOptions', 'days.letter'); this.post.push({ ...o, day: o.day ?? this.day + 1 }) }
  /** Letters that lie there unread. */ waiting(): DayLetterOptions[] { return this.post.filter((l) => (l.day ?? 1) <= this.day) }
  private async reads(who?: Entity) {
    const { g } = this; for (const l of this.waiting()) { if (g.over) return; this.post.splice(this.post.indexOf(l), 1); await g.read({ look: 'letter', title: l.title, text: l.text, by: l.from }); if (l.gives) bagOf(g, who)?.give(who, l.gives) /* what finds no room lies at his feet */; if (l.then) guard('a letter', l.then) }
  }
  /** @internal The bed of a player: each his own, as far as there are enough. */
  bedOf(p: Player): Entity | undefined { const own = this.lain.get(p); if (own?.alive) return own; const all = this.beds.filter((b) => b.alive); return all[Math.min(p.index, all.length - 1)] }
  /** The bed in which each of them lay down last: there he wakes. */ private readonly lain = new Map<Player, Entity>()
  /** Makes a bed of something: whoever uses it goes to sleep. */
  bed(e: Entity) { const { g } = this; if (!(e instanceof Entity)) fail('days.bed() needs a thing in the world.', "Example: days.bed(g.prop('bed_1', { pos: [4, 2] })).") ; if (!this.beds.includes(e)) { const again = this.beds.findIndex((b) => !b.alive && b.pos.distanceTo(e.pos) < 0.5) /* one that is set down by somebody is made anew with all that was kept: it is still the same one's */; if (again < 0) this.beds.push(e); else this.beds[again] = e } const me = this; g.use(e, { label: () => this.early ? t`End the day` /* at a bed, long before the evening, max 14 */ : t`Sleep` /* at a bed, max 14 */, get hold() { return me.early ? 1 : undefined }, how: false, when: (who) => !this.asleep && !(who instanceof Character && lies(who)), run: (who) => { if (who instanceof Character && who.player?.input.view !== 'first' && !lies(who) && !(g.time - (this.going.get(who) ?? -9) < 3)) { this.going.set(who, g.time); void who.do('lie', e) /* and once he lies there, or cannot, this comes again */ } else { this.going.delete(who); const p = playerOf(who); if (p) this.lain.set(p, e); void this.sleep(who) } } }) }
  /** Who is on his way into bed, and since when. */ private readonly going = new Map<Entity, number>()
  /** Is there still much of the day left? Then nobody ends it by a slip: the button has to be held. */
  private get early() { return this.sunAt(this.hour) < 17.5 && this.hour < 24 && this.hour > this.from - 1e-6 && this.sunAt(this.hour) > 3 }

  // ---- the night ----
  /** The day is over: lies down, tells what was done, and wakes everybody on the next morning. Whoever takes the way back there gets up again, and the day goes on. With several players it waits until all have gone to bed. */
  async sleep(who?: Entity): Promise<void> {
    const { g } = this, people = g.players.filter((p) => p.entity?.alive && (!p.bot || g.players.every((q) => q.bot))), p = who && playerOf(who); if (this.asleep || g.over || p?.bot && !people.includes(p) /* a computer player sends nobody to bed */) return
    if (p && people.length > 1) { this.inBed.set(p, lies(p.entity!)); const left = people.filter((q) => !this.inBed.has(q) || this.inBed.get(q) && !lies(q.entity!) /* he has got up again */); if (left.length) { g.hud?.toast(t`${p.name} has gone to bed.`, { icon: 'moon' }); return } }
    const up = () => { for (const q of people) if (q.entity instanceof Character) q.entity.steers = true; this.asleep = false }; this.asleep = true; this.inBed.clear(); if (this.told !== this.day) { this.told = this.day; g.emit('evening', this.day, this) } for (const q of people) if (q.entity instanceof Character) q.entity.steers = false; await g.wait(who ? 1.4 : 0.3)
    if (this.o.report !== false && !await this.evening(!!who && this.hour < this.to)) { up(); for (const q of people) if (q.entity instanceof Character && lies(q.entity)) void q.entity.do('stand_up'); return } g.emit('fade', 'out', 0.7); await g.wait(0.8); this.night(); for (const q of people) this.wakes(q); await g.wait(0.35); g.emit('fade', 'in', 0.9); up(); void this.morning()
  }
  /** False: somebody would rather get up again. */
  private evening(back: boolean): Promise<boolean> {
    const { g } = this, rows: ReportRowOptions[] = [...this.sums].filter(([, c]) => c.n).map(([, c]) => ({ icon: c.icon, label: c.label, value: Math.round(c.n), kind: c.kind })); const own = this.o.report ? guard('g.days report', () => (this.o.report as (d: Days) => ReportRowOptions[])(this)) : undefined; if (own) rows.push(...own)
    const T = this.tomorrow, feasts = this.feasts(this.day + 1), turns = this.seasons.length > 1 && this.seasonOf(this.day + 1) !== this.season, words = [t`Tomorrow: ${say(TOLD[T.weather])}.` /* the weather as it is announced: Tomorrow: rain. */, T.frost ? t`There will be frost tonight.` : '', turns ? t`${say(SEASON_NAMES[this.seasonOf(this.day + 1)])} begins.` /* Autumn begins. */ : '', ...feasts.map((f) => f.text ?? `${f.label}!`)].filter(Boolean)
    return g.report({ title: this.name, text: words.join(' '), rows, next: t`Good night` /* a button: on to the next day */, ...(back ? { back: t`Get up` /* a button: not to bed yet */ } : {}) })
  }
  /** The hours until morning pass in a moment, for all that grows. */
  private night() {
    const { g, tomorrow: T } = this, H = hoursOf(g), { season } = this.weather; let h = this.hour; const end = this.from + 24, w = this.today; while (h < end - 1e-6) { const step = Math.min(1, end - h); H.pass(step, { season: this.seasons.length ? season : undefined, rain: /rain|storm/.test(w.weather) && h < w.to ? 0.6 : 0, dark: this.dark(h), frost: T.frost && h > 25 }); h += step }
    this.hour = this.lastHour = this.from; this.sums.clear(); this.late = this.dusk = false; this.owed = 0; this.day++
  }
  /** Beside his bed, on the side from which he went into it, or where he began the first day. */
  private wakes(p: Player) {
    const { g } = this, e = selfOf(p), i = p.index, bed = this.bedOf(p), home = this.homes.get(p); if (!e) return; seatOf(e)?.leave() // a car does not come along to bed
    if (e.dist(bed ?? home?.at ?? e) < 1.9) { /* there he stands already */ } else if (bed) { const free = (s: number) => !g.physics.ray([bed.pos.x, bed.pos.y + 0.7, bed.pos.z], [Math.cos(bed.yaw) * s, 0, -Math.sin(bed.yaw) * s], { max: 1.5, ignore: [bed] }), first = i % 2 ? -1 : 1, side = free(first) ? first : -first, far = 1.15; e.pos.set(bed.pos.x + Math.cos(bed.yaw) * far * side, bed.pos.y, bed.pos.z - Math.sin(bed.yaw) * far * side) } else if (home) { e.pos.copy(home.at); e.yaw = home.yaw }
    e.vel.set(0, 0, 0); (e as { _snap?(): void })._snap?.(); if (e.maxHp > 0) e.heal(e.maxHp); if (e instanceof Character) void e.do('stand_up'); p.camera?.cut?.()
  }
  private async morning() {
    const { g, day } = this; this.saves(); g.sfx?.('chirp', { volume: 0.4 }); g.emit('morning', day, this); if (!g.over && this.waiting().length) { if (this.o.letterbox) g.hud?.toast(t`There is a letter for you.`, { icon: 'letter' }); else await this.reads(g.players[0]?.entity) }
    if (this.day === day && !g.over && known.get(g) === this) for (const f of this.feasts()) { g.hud?.banner(f.label, f.text ?? ''); if (f.run) guard(`the feast ${f.label}`, () => f.run!(this)); g.emit('feast', f, this) } // first the letters, then the day itself
  }

  // ---- the sky, the land, the music ----
  /** Gives the world the look of this day. seconds: over so long. */
  private fresh(seconds: number) {
    const { g, o } = this, s = this.season; if (this.o.weather !== false) this.sky(seconds); if (this.wasSeason !== s) { if (o.land !== false && this.seasons.length > 1) seasoned(g, s, seconds); if (this.wasSeason) g.emit('season', s, this); this.wasSeason = s; if (this.playing) this.tune() }
  }
  private playing = false
  private tune() { plays(this.g, TUNES[this.season], { fade: 3 }) }
  private sky(seconds: number) {
    const { g, today: T } = this, now: WeatherName = FALLS.has(T.weather) ? this.falls(this.hour) ? T.weather : this.hour < T.from ? 'cloudy' : 'fair' : T.weather, white = this.o.land !== false && this.season === 'winter' && this.seasons.length > 1 ? 0.85 : undefined, key = `${now}${white}`; if (key === this.wasWeather || !g.sky) return; this.wasWeather = key; weathers(g, { weather: now, snowed: white ?? 0, time: this.sunAt(this.hour) }, seconds)
  }
  /** @internal Everything as it was written down. */
  resumes(N: DaysNote) {
    const { g } = this, all = JSON.parse(JSON.stringify({ kits: N.kits, state: N.state, who: N.who })) as Pick<DaysNote, 'kits' | 'state' | 'who'> /* a copy: g.save goes on writing itself down */; this.homes.clear(); for (const p of g.players) if (p.entity) this.homes.set(p, { at: p.entity.pos.clone(), yaw: p.entity.yaw }); pour(g.state, all.state ?? {}); keepsOf(g).give(all.kits); if ((g.save.$dawn as DaysNote | undefined)?.name === N.name) this.dawn = this.day
    g.players.filter((p) => !p.bot).forEach((p, i) => { const w = all.who[i], e = selfOf(p), c = p.camera; if (!w || !e) return; const [x, y, z] = w.at; putBack(e, { x, y, z }, w.yaw); if (e.maxHp > 0 && w.hp > 0 /* earlier versions wrote down the health of the car he sat in */) e.hp = Math.max(1, w.hp); if (c && (c.mode === 'third' || c.mode === 'first')) c.yaw = w.yaw; c?.cut?.() }); if (N.fell) for (const p of g.players) if (!p.bot) this.wakes(p); g.emit('continued', N.name)
  }
  /** @internal The scene stands: is there music already, and what does everybody call his home? Whoever leaves keeps all of it as it is then, while it is still there: what lies on the ground, the cellar that has rotted. */
  ready() { const { g } = this; g.onEnd(() => this.saves()); this.playing = this.o.music !== false && !g.music?.now && !g.demo; if (this.playing) this.tune(); const S = g.ui?.shell as unknown as Shell | undefined; if (S && this.own) { S.keeps = true; if (!g.challenge) S.dawn = { label: t`Back to this morning` /* a button of the pause menu, in place of Restart */, text: t`What was done today will be undone.`, run: () => { this.undone = true; g.save.$days = g.save.$dawn; S.go(g.sceneName, g.sceneParams as object) } } } if (!this.homes.size) for (const p of g.players) if (p.entity) this.homes.set(p, { at: p.entity.pos.clone(), yaw: p.entity.yaw }); if (!g.demo && this.waiting().length && !this.o.letterbox) g.after(1, () => void this.reads(g.players[0]?.entity)) }
  /** @internal */ tick() {
    const { g } = this; if (g.over) { if (!this.ended) { this.ended = true; this.ends() } return } if (this.asleep || g.filming) return; if (!this.stands && !g.ui?.talk.reading /* no conversation costs anybody who plays alone his afternoon */) { const h = STEP * this.rate; this.hour += h; this.owed += h }
    if (g.clock.tick % 15 === 0 && this.owed) { hoursOf(g).pass(this.owed); this.owed = 0; this.sky(8) } if (this.o.weather !== false && g.clock.tick % 6 === 0) g.sky?.set({ time: this.sunAt(this.hour) }) // the sun, ten times a second
    const h = Math.floor(this.hour); if (h !== Math.floor(this.lastHour)) g.emit('hour', h % 24, this); this.lastHour = this.hour; if (!this.dusk && this.hour > 12 && (this.sunAt(this.hour) >= 19.4 || this.hour >= 24)) { this.dusk = true; g.emit('dusk', this.day, this) }
    if (!this.late && this.hour > this.to - 1) { this.late = true; if (!g.demo) g.hud?.toast(t`It is late. Time for bed.`, { icon: 'moon', kind: 'warn' }) } if (this.hour >= this.to) { if (g.demo) { this.hour = this.lastHour = this.from; return } void this.sleep(); return }
    if (this.own && g.time - this.saved > 10) this.saves()
  }
  /** The round is over, and what lies there says how. Whoever was beaten goes on from home: at the place of his defeat, as weak as he was, he would only lose once more. Whoever has won and plays again begins anew; the title still offers to live on there. */
  private ends() { const { g } = this, N = g.save.$days as DaysNote | undefined; if (!this.own || g.challenge || !N || N.scene !== g.sceneName) return; if (!g.won) N.fell = true; else { N.won = true; delete (g.sceneParams as Record<string, unknown> | undefined)?.$days } }
  private ended = false
  /** Writes everything down now. It happens by itself every few seconds and each morning. */
  saves() {
    const { g } = this; this.saved = g.time; if (!this.own || g.challenge || g.over || this.undone) return; const S = g.ui?.shell, params = (plain(g.sceneParams ?? {}) ?? {}) as Record<string, unknown>
    g.save.$days = { name: this.name, scene: g.sceneName, params, seed: g.seed, run: { mode: S?.run.mode?.id, level: S?.run.level?.id }, state: plain(g.state) ?? {}, who: g.players.filter((p) => !p.bot).map((p) => { const e = selfOf(p); return e ? { at: standing(e).toArray().map((x) => Math.round(x * 100) / 100), yaw: Math.round((seatOf(e) ?? e).yaw * 100) / 100, hp: e.hp } : null }), kits: keepsOf(g).all() } satisfies DaysNote; if (this.dawn !== this.day) { this.dawn = this.day; g.save.$dawn = g.save.$days }
  }
  /** Date, clock and weather in a corner. */
  private shows() {
    const { g } = this; if (!g.hud) return; styles('geco-days', CSS); const el = g.hud.html('days', '<div class="ui-days"></div>', { at: 'top-right' }).firstElementChild as HTMLElement; let was = ''; g.frame(() => {
      const T = this.today.weather, sign = FALLS.has(T) && !this.falls(this.hour) ? 'cloud' : SIGNS[T], feast = this.feasts()[0], key = `${this.name}|${this.clock}|${sign}|${feast?.label}`; if (key === was) return; was = key; const d = div('ui-days'); d.innerHTML = `${g.ui.icon(this.seasons.length ? ICONS[this.season] : 'calendar')}<b>${esc(this.name)}</b><span>${esc(this.clock)}</span>${g.ui.icon(this.dark(this.hour) && sign === 'sun' ? 'moon' : sign)}`; el.innerHTML = d.innerHTML
    })
  }
}
/** What g.save.$days holds: a whole game, to go on with another day. */
export interface DaysNote { name: string; scene: string; params: Record<string, unknown>; seed: number | string; run: { mode?: unknown; level?: unknown }; state: Record<string, unknown>; who: ({ at: number[]; yaw: number; hp: number } | null)[]; kits: Record<string, unknown>; /** They were beaten after it was written, or have won. */ fell?: boolean; won?: boolean }
const known = new WeakMap<Game, Days>()
/** @internal The days of a scene. */ export const daysOf = (g: Game): Days | undefined => known.get(g)
/** What of the shell a kept game uses. */
type Shell = { items: { id?: string }[]; keeps: boolean; dawn?: { label: string; text: string; run(): void }; lies?: { scene: string; name: string }; word(w: string): string; o: { modes: any[]; levels: any[] }; run: unknown; go(scene: string, params: object): void }
export const daysPlugin: Plugin = {
  name: 'days', order: 5,
  install(g) { g.days = (o = {}) => { check(o, 'DaysOptions', 'g.days'); if (known.get(g)) fail('g.days() was called twice in one scene.', 'Keep what it gives: const days = g.days({ … }).'); const d = new Days(g, o); known.set(g, d); return d } },
  sceneStart(g) {
    known.delete(g); const S = g.ui?.shell as unknown as Shell | undefined; if (S) { S.keeps = false; S.dawn = undefined } if (g.sceneName !== 'title' || !S) return
    delete g.session.$lives; const N = g.save.$days as DaysNote | undefined, i = S.items.findIndex((x) => x.id === 'days'); if (i >= 0) S.items.splice(i, 1); S.lies = undefined; if (!N || !g.sceneTable()[N.scene]) return
    S.lies = { scene: N.scene, name: N.name }; S.items.push({ id: 'days', label: S.word('continue'), icon: 'calendar', note: N.name, order: -1, run: () => { const mode = S.o.modes.find((m) => String(m.id) === String(N.run.mode)), list = mode?.levels || S.o.levels; S.run = { mode, level: list.find((l: { id: unknown }) => String(l.id) === String(N.run.level)), list }; S.go(N.scene, { ...N.params, seed: N.seed, $days: true }) } } as { id: string })
  },
  sceneReady(g) {
    const d = known.get(g), N = g.save.$days as DaysNote | undefined; if (!d) return
    // It goes on: from the title, after a restart in the same sitting, and online, where the host's garden is everybody's.
    if (d.own && N?.scene === g.sceneName && (g.sceneParams?.$days || !N.won && (g.session.$lives === g.sceneName || g.net?.status && g.net.status !== 'off'))) d.resumes(N); d.ready(); if (d.own) g.session.$lives = g.sceneName
  },
  tick(g) { known.get(g)?.tick() },
  frame(g, dt) { dresses(g, dt) },
  sceneEnd(g) { undresses(g); known.delete(g) },
}
