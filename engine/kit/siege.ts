// Waves that march along roads: who comes next, calling them early, foes that show what they are, bosses with an entrance, a keep to defend, a clear end. How they march stands in siege/ranks.ts, who they are
// in siege/foes.ts, what they do when they are hurt in siege/phases.ts, what stands at both ends of a road in siege/stands.ts, the card at the top in siege/card.ts, the view in siege/eye.ts, and why they got through in siege/why.ts.
import { InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three'
import type { Game } from '../game'
import { growAhead, spanFor, type CreatureLookOptions } from '../char/creature'
import { KINDS } from '../char/creature-kinds'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest } from '../core/errors'
import { clamp, fxRng, smooth, toColor, yawOf } from '../core/math'
import { visit } from '../core/save'
import type { BuildModel } from './builder'
import { Marks } from './foes'
import { Fray, STREAKS, voice } from './fray'
import { Route, type FollowOptions } from './defense'
import { Card } from './siege/card'
import { Eye } from './siege/eye'
import { FOES, type Foe, type FoeName, type FoeOptions } from './siege/foes'
import { phases, readPhases } from './siege/phases'
import { drill, march, Ranks, rows, type Body } from './siege/ranks'
import { gate, Harm, keep } from './siege/stands'
import { Notes, sample, type SiegeNote, type SiegeSummary } from './siege/why'
import { giant, ride, storm, train, type GiantOptions, type RideOptions, type StormOptions, type TrainOptions, type Wonder } from './wonders'
import { num, t } from '../ui/lines'

export { FOES, type FoeName, type FoeOptions } from './siege/foes'
export type { FoePhaseOptions } from './siege/phases'
export type { SiegeNote, SiegeSummary, SiegeWhy } from './siege/why'
export interface SiegeWaveOptions {
  /** Who comes, in this order: '8 grunt, 4 runner'. */ foes: string
  /** Seconds between one and the next. Default 0.8, less for small and quick ones; never so little that they would walk into each other. */ every?: number
  /** Which road, counted from 0. Default: they share all of them. */ road?: number
  /** Shown when it begins. */ title?: string
  text?: string
  /** Times as much health. Default 1. */ hp?: number
}
export interface SiegePowerOptions { label: string; icon: string; /** Seconds until it is ready again. Default 40. */ every?: number; /** What it does. siege.foes are the foes. */ run: (siege: Siege) => void }
export interface SiegeOptions {
  /** The roads they take. Default those of g.board. */ roads?: Route | Route[]
  /** Who may come, by name: { grunt: {}, wasp: { like: 'bat', hp: 50 } }. Default: all the ready ones, and a list of waves may name those also when they are not here. */ foes?: Record<string, FoeOptions>
  /** The waves: '8 grunt, 4 runner', or { foes: '1 warlord', title: 'Gorm' }. A number makes that many by itself, each harder, with a boss at the end. Default 10. */ waves?: number | (string | SiegeWaveOptions)[]
  /** Default 20. Kept in g.state.lives. */ lives?: number
  /** Seconds of calm after a wave. Default 16. */ calm?: number
  /** Money for every second the next wave is called early. Default 1. */ early?: number
  /** 'easy', 'normal' or 'hard'. Default: what g.option('difficulty') says. */ level?: 'easy' | 'normal' | 'hard'
  /** The thing they are after. Default a little castle at the end of the road; a model of yours (a g.model, a library name, or a function that gives one) is put in its place; an entity stays where you put it; false for none. */ keep?: boolean | Entity | BuildModel
  /** What they come out of. Default a dark gate; a model of yours, looking along +Z; false for none. */ gate?: boolean | BuildModel
  /** Something the player can do from the castle now and then, by its button, by tapping the castle or with the key B: { label: 'Ring the bell', icon: 'bell', every: 40, run: () => … }. */ power?: SiegePowerOptions
  /** Coins for every life a wave cost, so that a bad moment is not the end. Default 12 on easy, 8 on normal, 0 on hard. */ relief?: number
  /** The view leans in for a boss, for the last foe, and on phones towards the fight, until the player moves it. Default true on a g.board. */ lean?: boolean
  /** The light runs from morning to sunset with the waves. Default true on a g.board. */ day?: boolean
  /** false: no line after a wave that broke through, saying who it was, why, and what would help. The event 'why' comes all the same. */ why?: boolean
  /** false: no card with who comes next, who is left and the buttons for calling and speed; for a display of your own there are siege.waves, left, next, call(). */ card?: boolean
  /** false: no rings, signs and bars on the foes. */ marks?: boolean
  /** What rows of beaten foes are called, at 3, 5, 8 and 12 in quick succession; each pays as many coins. false: no names, also not for elements that work together. Default ['Triple', 'Rampage', 'Avalanche', 'Unstoppable']. */ streaks?: string[] | false
  onWave?: (n: number) => void
  /** A wave is over: its number, and how it went: { beaten, leaked, lost, why }. */ onClear?: (n: number, note: SiegeNote) => void
  /** A foe got through. */ onLeak?: (foe: Entity) => void
  /** Instead of g.win() with stars for the lives that are left. */ onWin?: () => void
  /** Instead of g.lose(). */ onLose?: () => void
}
/** So many looks of one kind walk among each other. */
const LOOKS = 2
const LEVELS = { easy: { hp: 0.68, speed: 0.92, lives: 1.5, pay: 1.15, relief: 12 }, normal: { hp: 1, speed: 1, lives: 1, pay: 1, relief: 8 }, hard: { hp: 1.15, speed: 1.03, lives: 0.7, pay: 0.97, relief: 0 } }
interface Wave { foes: [string, number][]; every?: number; road?: number; title?: string; text?: string; hp: number }
const _at = { pos: new Vector3(), dir: new Vector3() }

/** The attack on one level. */
export class Siege {
  /** The wave that came last, counted from 1. */ n = 0
  /** Foes that are alive. */ foes: Entity[] = []
  /** Seconds until the next wave comes by itself. */ next = Infinity
  readonly kinds: Record<string, Foe> = {}; readonly waves: Wave[]; readonly roads: Route[]; readonly level: 'easy' | 'normal' | 'hard'; keep?: Entity
  /** @internal which level of the menu this is, from 0: waves that invent themselves grow with it */ step = 0
  /** Foes beaten, and foes that got through. */ beaten = 0; leaked = 0
  /** Seconds until the power is ready. */ rest = 0
  /** Damage and lives by kind, for the balance: { met, beaten, leaked }. */ readonly tally: Record<string, { met: number; beaten: number; leaked: number }> = {}
  /** Rows of foes and elements: fray.best, fray.joined. */ readonly fray: Fray
  /** @internal what everybody has done */ readonly notes: Notes; /** @internal kinds that have come before */ readonly met = new Set<string>(); /** @internal it is decided */ ended = false
  private cost = 0; private file = new Map<Route, number>(); private todo: { kind: string; at: number; road: number; hp: number; side: number }[] = []; private marks: Marks; private from: number[]; private to: number[]; private open = 0; /** Lives at the start. */ readonly most: number; private k: typeof LEVELS.easy; private arrows?: InstancedMesh; private card?: Card; private eye?: Eye; private ranks: Ranks; private harm?: Harm; private clock = 0; private gates: Entity[] = []; private clear = true; private lights?: { set: (n: number) => void }; private young: [Entity, number][] = []; private flare: number[]
  constructor(readonly g: Game, readonly o: SiegeOptions) {
    const board = g.boards?.[0], r = o.roads ?? board?.routes; this.roads = r ? (Array.isArray(r) ? r : [r]) : []; if (!this.roads.length || !this.roads.every((x) => x instanceof Route)) fail('g.siege() has no road.', 'Make a board with one first: g.board({ paths: [[[-13, -3], [0, 2], [13, 0]]] }), or give roads: g.route([[-13, -3], [13, 0]]).')
    this.ranks = new Ranks(board?.width ?? 1.5); this.notes = new Notes(this); const own = o.foes ?? Object.fromEntries((Object.keys(FOES)).map((k) => [k, {}])); for (const [id, f] of Object.entries(own)) this.kinds[id] = this.read(id, check(f, 'FoeOptions', `g.siege foes.${id}`) as FoeOptions)
    for (const id of Object.keys(this.kinds)) this.follow(id, `g.siege foes.${id}`)
    { const id = (g as any).sceneParams?.level, l = (g.ui as any)?.shell?.o?.levels; this.step = Array.isArray(l) ? Math.max(0, l.findIndex((x: any) => x.id === id)) : 0 } this.level = o.level ?? levelOf(asked(g)); this.k = LEVELS[this.level]; this.waves = typeof o.waves === 'object' ? o.waves.map((w, i) => this.wave(w, i)) : this.invent(o.waves ?? 10); if (!this.waves.length) fail('g.siege({ waves: [] }): nobody comes.', "Say who: waves: ['8 grunt', '6 grunt, 4 runner', '1 warlord'], or a number: that many make themselves.")
    this.most = g.state.lives = Math.max(1, Math.round((o.lives ?? 20) * this.k.lives)); this.marks = new Marks(g); this.fray = new Fray(g, o.streaks ?? STREAKS, (n, at) => this.pay(n, at)); const inside = (x: Route, d: number) => { x.at(d, _at); return !board || board.toEdge(_at.pos.x, _at.pos.z) > 0.95 }
    this.from = this.roads.map((x) => { let d = 0; while (d < x.length / 3 && !inside(x, d)) d += 0.1; return d }); this.to = this.roads.map((x) => { let d = x.length; while (d > x.length * 0.6 && !inside(x, d)) d -= 0.1; return d - 0.2 }); this.flare = this.roads.map(() => 0)
    if (o.gate !== false) this.roads.forEach((x, i) => this.gates.push(gate(this, x, this.from[i], o.gate === true ? undefined : o.gate as BuildModel | undefined))); if (o.keep instanceof Entity) this.keep = o.keep; else if (o.keep !== false) this.keep = keep(this, this.roads[0], this.to[0], board?.craft, o.keep === true ? undefined : o.keep); if (this.keep) this.harm = new Harm(this, this.keep)
    if (o.day ?? !!board) { if (board) board.clock = true; const N = this.waves.length; this.lights = { set: (n) => { const k = clamp((n - 1) / Math.max(1, N - 1)); if (board) board.hour(k, 9); else g.sky.set({ time: 9.5 + 8.4 * k }, 9) } } }
    if (!g.demo && o.card !== false) this.card = new Card(this); g.sieges.push(this); if (!g.demo && board && board.o.camera !== false && o.lean !== false) this.eye = new Eye(this)
    g.on('siege_speed', () => { if (!this.ended) g.speed = g.speed > 1 ? 1 : 2 }); g.on('siege_call', () => { this.call() }); g.on('siege_power', () => { this.power() }); if (o.power) { check(o.power, 'SiegePowerOptions', 'g.siege power'); if (this.keep) { this.keep.addTag('gate'); this.keep.data.$run = () => this.power(); this.keep.data.$can = () => this.rest <= 0 && !this.ended } }
    for (let r = this.ahead!.next(); !r.done && r.value !== 'wave'; r = this.ahead!.next()); /* the first wave is there when the scene is */ g.update((dt) => this.tick(dt)); g.frame((dt) => this.frame(dt)); for (const b of g.builders) b.idle ??= () => this.n === 0; if (g.demo) this.next = 1
  }
  // ---- reading ----
  private read(id: string, f: FoeOptions): Foe {
    if (f.like && !(f.like in FOES)) fail(`g.siege foes.${id}: there is no ready foe "${f.like}".`, suggest(f.like, Object.keys(FOES)) || `There are: ${Object.keys(FOES).join(', ')}.`); const base: FoeOptions = f.like ? FOES[f.like] : id in FOES ? FOES[id as FoeName] : {}, x = { ...base, ...f }; if (!x.model && !x.make) fail(`g.siege foes.${id} has no look.`, `Give it a creature, a character or like: ${id}: { model: 'crab', hp: 40, speed: 1.2 }.`)
    if (x.armour !== undefined && !(x.armour >= 0 && x.armour <= 0.95)) fail(`g.siege foes.${id}.armour is ${x.armour}.`, 'It is the share of damage it shrugs off: 0 to 0.9.'); const hp = x.hp ?? 40, model = !f.model && f.color && typeof x.model === 'object' ? { ...x.model, colors: undefined } : x.model, { tall, body } = this.size(x, model, f.tall, hp)
    return { label: x.label ?? id[0].toUpperCase() + id.slice(1).replace(/_/g, ' '), text: x.text ?? '', model, make: x.make, hp, speed: x.speed ?? 1.2, pay: x.pay ?? 6, harm: x.harm ?? 1, armour: x.armour ?? 0, fly: x.fly ?? 0, tall, body, color: x.color ?? '#ff5a4a', immune: x.immune, splits: x.splits, heals: x.heals, phases: x.phases ?? [], boss: !!x.boss, own: !!f.model, tint: !f.model && !!f.color, data: x.data, signs: [x.boss && 'boss', x.fly && 'flying', (x.armour ?? 0) >= 0.4 && 'armour', (x.speed ?? 1.2) >= 1.9 && 'fast', x.heals && 'healer', x.immune?.length && 'stubborn', x.splits && 'splits'].filter(Boolean) as string[] }
  }
  /** How tall it is, and the room it takes. Seen from above they must stand out between towers and trees, small ones most; but nobody is wider than his road, and the weak ones, who come in numbers, fit on it two by two. */
  private size(x: FoeOptions, model: FoeOptions['model'], given: number | undefined, hp: number): { tall: number; body: Body } {
    const base = x.tall ?? 0.9, W = this.ranks.road; let tall = given ?? base * (x.boss ? 1.25 : clamp(2.1 - base * 0.45, 1.38, 1.8)); if (x.make || !model || typeof model === 'string' && !(model in KINDS)) return { tall, body: { wide: tall * 0.48, long: tall * 0.42, tall } }
    const one = spanFor(model as CreatureLookOptions, 1), most = x.boss ? W * 1.9 : hp >= 180 ? W * 1.3 : hp < 25 ? (W + 0.3) / 2 : W; if (given === undefined) tall = Math.min(tall, most / one.wide); return { tall, body: { wide: one.wide * tall, long: (one.ahead + one.behind) * tall, tall } }
  }
  /** Whoever comes with it, when it bursts or calls for help, is known as well. */
  private follow(id: string, where: string) { const f = this.kinds[id]; if (f.splits) this.foe(f.splits[0], `${where}.splits`); f.phases = readPhases(this, f.phases, `${where}.phases`) }
  /** @internal Reads '4 grunt', or '4' of whom this siege has most. */
  _called(text: string, where: string): { kind: string; count: number } {
    const m = /^\s*(\d+)\s*[x×]?\s*([\w-]+)?\s*$/.exec(text); if (!m) fail(`${where}: cannot read "${text}".`, "Write a number and a name: '4 grunt', or a number alone."); const sum = new Map<string, number>(); if (!m[2]) for (const w of this.waves ?? []) for (const [k, c] of w.foes) { const f = this.kinds[k]; if (!f.boss && !f.fly && f.hp < 120) sum.set(k, (sum.get(k) ?? 0) + c) }
    const kind = m[2] ?? [...sum].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (this.waves ? 'grunt' : undefined); if (kind) this.foe(kind, where); return { kind: kind ?? '', count: +m[1] }
  }
  /** Somebody by name: those who come ready are there without being listed. */
  private foe(id: string, where: string): Foe {
    if (!this.kinds[id]) { if (!Object.hasOwn(FOES, id)) { const all = [...new Set([...Object.keys(this.kinds), ...Object.keys(FOES)])]; fail(`${where}: there is no foe called "${id}".`, suggest(id, all) || `There are: ${all.join(', ')}.`) } this.kinds[id] = this.read(id, {}); this.follow(id, where) } return this.kinds[id]
  }
  private wave(w: string | SiegeWaveOptions, i: number): Wave {
    const o: SiegeWaveOptions = typeof w === 'string' ? { foes: w } : check(w, 'SiegeWaveOptions', `g.siege waves[${i}]`) as any, foes: [string, number][] = []; if (typeof o.foes !== 'string') fail(`g.siege waves[${i}] does not say who comes.`, "Write: '8 grunt, 4 runner', or { foes: '8 grunt, 4 runner' }.")
    for (const part of o.foes.split(',')) { const m = /^\s*(\d+)?\s*[x×]?\s*([\w-]+)\s*$/.exec(part); if (!m) fail(`g.siege waves[${i}]: cannot read "${part.trim()}".`, "Write a number and a name, with commas between: '8 grunt, 4 runner'."); this.foe(m[2], `g.siege waves[${i}]`); foes.push([m[2], m[1] ? +m[1] : 1]) }
    if (o.road !== undefined && !this.roads[o.road]) fail(`g.siege waves[${i}].road is ${o.road}, but there ${this.roads.length === 1 ? 'is one road' : `are ${this.roads.length} roads`}.`, 'Roads count from 0.'); return { foes, every: o.every, road: o.road, title: o.title, text: o.text, hp: o.hp ?? 1 }
  }
  /** Waves by themselves: every one or two waves somebody new, each a little stronger, a boss at the end. */
  private invent(n: number): Wave[] {
    if (!(n >= 1 && n <= 200)) fail(`g.siege waves: ${n} is no usable number.`, 'Give 1 to 200, or a list.'); const all = Object.entries(this.kinds), worth = (f: Foe) => f.hp / (1 - f.armour) * f.speed ** 0.7 * (f.fly ? 1.25 : 1), plain = all.filter(([, f]) => !f.boss).sort((a, b) => worth(a[1]) - worth(b[1])), first = plain.findIndex(([, f]) => !f.fly && !f.armour && f.speed < 1.9 && f.hp >= 25), order = first > 0 ? [plain[first], ...plain.filter((_, i) => i !== first)] : plain, bosses = all.filter(([, f]) => f.boss), out: Wave[] = []; if (!plain.length) fail('g.siege() has only bosses.', 'Add somebody smaller to foes: { grunt: {} }.')
    for (let i = 0; i < n; i++) { let sum = 240 * (1 + i * 0.34) * 1.05 ** i; const known = Math.min(order.length, 1 + Math.ceil(i * Math.max(0.6, order.length / Math.max(4, n - 2)))), fresh = order[known - 1], old = order[(i * 2) % Math.max(1, known - 1)], foes: [string, number][] = [], hp = 1 + i * 0.055, boss = bosses.length && (i === n - 1 || (n > 12 && i % 10 === 9)) ? bosses[Math.floor(i / 10) % bosses.length] : undefined; if (boss) sum *= 0.55; for (const [f, part] of [[fresh, 0.55], [old, 0.45]] as const) { const c = clamp(Math.round(sum * (fresh === old ? 0.5 : part) / worth(f[1]) / hp), 1, 26), was = foes.find((x) => x[0] === f[0]); if (was) was[1] += c; else foes.push([f[0], c]) } if (boss) foes.push([boss[0], 1]); out.push({ foes, hp: boss ? (0.35 + n * 0.06 + Math.sqrt(this.step) * 0.4) * (1 + i * 0.055) / (1 + (n - 1) * 0.055) : hp * (this.step ? 1.4 : 1) * (1 + i / Math.max(5, n - 1) * (this.step ? Math.min(1.6, 0.15 + this.step * 0.25) : 0.7)) * (this.roads.length > 1 ? 0.88 : 1) /* two roads split the towers */ }) } return out
  }
  // ---- playing ----
  /** Money that calling the next wave now would bring. */ get bonus() { return this.n > 0 && this.next < 1e6 ? Math.max(0, Math.ceil(this.next * (this.o.early ?? 1))) : 0 }
  /** May the next wave be called? */ get ready() { return !this.ended && !this.todo.length && this.n < this.waves.length }
  /** Foes of this wave that are still to be beaten, on their way or yet to come. */ get left() { let n = this.todo.length; for (const e of this.foes) if (e.alive) n++; return n }
  /** What has happened so far, or in the whole siege: { won, lives, list (wave by wave), towers (best first), foes (worst first), text (what to do better), stats, rows }. g.win({ stats: s.summary().stats }), await g.report({ title: 'The night', rows: s.summary().rows }). */
  summary(): SiegeSummary { return this.notes.summary() }
  /** What the player might try: who got through and why, what helps against them, and what was left undone. */ advice() { return this.notes.advice() }
  /** Calls the next wave at once. The seconds that are left are paid. */
  call(): boolean { if (!this.ready || this.g.over) return false; const b = this.bonus; if (b) { this.pay(b, this.gates[0]?.pos); this.g.hud.toast(t`Early: +${b}` /* so many coins for a wave that was called before its time */, { icon: 'coin', kind: 'good', seconds: 1.4 }) } this.begin(); return true }
  /** A storm that moves the road to another place, foes and all: siege.storm(), siege.storm({ waves: [3, 6], look: 'sand' }). Towers that stood well may stand badly now. */
  storm(o?: StormOptions): Wonder { return storm(this, o) }
  /** Something huge reaches in from above: siege.giant() grabs your best tower until it is tapped away, siege.giant({ side: 'friend' }).now() smashes the thickest crowd. */
  giant(o?: GiantOptions): Wonder { return giant(this, o) }
  /** A train on rails across the board that runs over every foe on the line: siege.train(), siege.train({ look: 'herd', every: 40 }). */
  train(o?: TrainOptions): Wonder { return train(this, o) }
  /** Lets players take over a tower and aim it for a while, from right behind it: siege.ride() adds the choice to the ring of every tower. */
  ride(o?: RideOptions) { return ride(this, o) }
  /** @internal turns the view to a place for some seconds */ gaze(at: Vector3, seconds: number) { this.eye?.gaze(at, seconds) }
  /** @internal a road was bent: what was measured along it moves too */ moved(r: Route, map: (d: number) => number) { const i = this.roads.indexOf(r); if (i < 0) return; this.from[i] = map(this.from[i]); this.to[i] = map(this.to[i]) }
  /** Uses the power of the castle, if it is ready. */
  power(): boolean { const p = this.o.power, g = this.g; if (!p || this.rest > 0 || this.ended || g.demo) return false; this.rest = p.every ?? 40; g.sfx('bell', { volume: 0.7 }); if (this.keep) g.fx('holy', this.keep, { scale: 1.2 }); guard('g.siege power', () => p.run(this)); return true }
  private pay(n: number, at?: Vector3) { const b = this.g.builders[0]; if (b) b.earn(n, at); else this.g.state.gold = (this.g.state.gold ?? 0) + n }
  /** Sends the next wave: each kind in ranks, as many side by side as the road is wide, all roads sharing what comes. */
  private begin() {
    const g = this.g, w = this.waves[this.n++], last = this.n === this.waves.length, R = w.road !== undefined ? [w.road] : this.roads.map((_, i) => i), W = this.ranks.road; this.next = Infinity; this.clear = false; let when = g.time + 0.4, turn = 0; this.notes.begin(this.n, w.title, w.foes)
    for (const [kind, count] of w.foes) {
      const f = this.kinds[kind], d = drill(f.body, W, !!f.fly), own = w.every ?? 0.8 * (f.boss ? 2.5 : f.hp < 25 ? 0.5 : f.speed > 2 ? 0.75 : f.hp > 180 ? 1.7 : 1), least = rows(d) / (f.speed * this.k.speed); let end = when
      for (let i = 0; i < Math.min(R.length, count); i++) { let at = when + i * own; for (const row of march(d, Math.floor((count + R.length - 1 - i) / R.length))) { for (const side of row) this.todo.push({ kind, at, road: R[(turn + i) % R.length], hp: w.hp, side }); at += Math.max(own * row.length * R.length, least) } end = Math.max(end, at) } turn += count; when = end + 0.6
    } this.todo.sort((a, b) => a.at - b.at)
    const boss = w.foes.find(([k]) => this.kinds[k].boss), news = w.foes.map(([k]) => k).filter((k) => !this.met.has(k)); for (const k of news) this.met.add(k); const f = news.length ? this.kinds[news[0]] : undefined
    if (!g.demo) { g.hud.banner(w.title ?? (boss ? this.kinds[boss[0]].label : last ? t`The last wave` : t`Wave ${this.n}`), w.text ?? (f && this.n > 1 ? `${f.label}: ${f.text}` : f?.text ?? '')); g.sfx('horn', { volume: 0.5, pitch: boss ? 0.7 : 1 }) } g.music?.mood?.(boss ? 1 : 0.65); this.lights?.set(this.n); g.emit('wave', this.n, w); { const p = this.o.power; if (p && !g.demo && this.n === 2 && this.rest <= 0 && !visit(g).$rang) g.after(5, () => { if (this.foes.length) void g.hud.hint(this.card?.stepsTo(this.keep) ? t`${p.label}: choose the castle and press [confirm]` : g.ui.touch ? t`${p.label}: its button is at the top` : t`${p.label}: press B or click the castle`, { done: () => this.rest > 0 }).then(() => { visit(g).$rang = true }) }) } if (this.o.onWave) guard('g.siege onWave', () => this.o.onWave!(this.n))
  }
  /** Puts a foe on a road, at some metres along it. The waves do this by themselves. side: metres beside the middle of the road; by itself they take turns. */
  spawn(kind: string, road = 0, along = this.from[road], hp = 1, side?: number): Entity {
    const g = this.g, f = this.foe(kind, 'siege.spawn()'), r = this.roads[road]; if (!r) fail(`siege.spawn('${kind}', ${road}): there is no such road.`, `There ${this.roads.length === 1 ? 'is one: 0' : `are ${this.roads.length}, counted from 0`}.`); if (side === undefined) { const d = drill(f.body, this.ranks.road, !!f.fly), all = [...march(d, d.files * 2)].flat(), n = this.file.get(r) ?? 0; side = f.boss ? 0 : all[n % all.length]; this.file.set(r, n + 1) }
    r.at(along, _at); const at: [number, number, number] = [_at.pos.x, _at.pos.y + f.fly, _at.pos.z], life = Math.max(1, Math.round(f.hp * hp * this.k.hp)), tag = ['enemy', kind, ...(f.fly ? ['flying'] : []), ...(f.boss ? ['boss'] : [])]
    const plain = { pos: at, hp: life, tag, team: 'foe', name: f.label }, m = f.model, e: Entity = f.make ? f.make(at) : typeof m === 'string' && (g.assets.has('model', m) || !this.creature(m)) ? g.character(m, { ...plain, tall: f.tall }) : g.creature(m as any, { ...plain, tall: f.tall, physics: 'none', ...this.looks(f, g.int(0, 5) % LOOKS) } as any)
    if (!(e instanceof Entity)) fail(`g.siege foes.${kind}.make gave no entity back.`, 'Return it: make: (at) => g.character(…).'); if (f.make) { e.addTag(...tag); if (e.maxHp <= 0) { e.maxHp = e.hp = life } const h = (e as any).height; if (h > 0) f.body = { wide: Math.max(h * 0.3, ((e as any).radius ?? h * 0.24) * 2), long: Math.max(h * 0.3, ((e as any).radius ?? h * 0.2) * 2), tall: h } } e.data.kind = kind; Object.assign(e.data, f.data); if (f.immune) e.immune = f.immune as any; (e as any).corpse = 0.8; { const say = (e as any).sound; if (typeof say === 'function' && !f.boss) (e as any).sound = (n: any, v: number) => { if (fxRng.next() < 0.25) say.call(e, n, v * 0.5) }; const lit = (e as any).flash; let was = -1; if (typeof lit === 'function') (e as any).flash = (c: any, a = 1, sec = 0.1) => { if (g.time - was < 0.22 && g.time >= was) return; was = g.time; lit.call(e, c, a * 0.4, Math.min(sec, 0.09)) } } // a crowd that cries at every arrow drowns the fight, and one that flashes at every arrow is only white
    e.follow(r, { speed: f.speed * this.k.speed, from: along, side, height: f.fly }); (e as any).look?.(null); this.ranks.join(e, f.body, side); this.notes.meet(e, kind); this.fray.meet(e, f.boss); e.on('incoming', (i: any) => { const armour = e.data.$armour ?? f.armour; if (!armour || /magic|fire|frost|lightning|poison|burn/.test(i.kind ?? '')) return; const off = i.amount * armour * (i.kind === 'pierce' ? 0.4 : 1); i.amount -= off; this.notes.shrug(e, off); if (i.amount > 0) g.fx('sparks', e, { scale: 0.35, sfx: false }) }); if (f.phases.length) phases(this, e, f)
    const T = this.tally[kind] ??= { met: 0, beaten: 0, leaked: 0 }; T.met++; this.foes.push(e); const d = drill(f.body, this.ranks.road, !!f.fly), b = f.body; this.marks.add(e, { color: f.color, r: clamp(Math.sqrt(b.wide * b.long) * 0.52, 0.3, d.files > 1 ? d.gap * 0.52 : 2), signs: f.signs, fly: f.fly, tall: f.tall, boss: f.boss }); this.young.push([e, e.scale.x]); e.scale.setScalar(e.scale.x * 0.4); if (Math.abs(along - this.from[road]) < 0.1) this.flare[road] = 1
    e.on('death', () => { if (this.ended) return; T.beaten++; this.beaten++; const pay = Math.max(1, Math.round(f.pay * this.k.pay)); this.pay(pay, e.pos); if (f.splits) for (let i = 0; i < f.splits[1]; i++) this.spawn(f.splits[0], road, Math.max(0, e.along - 0.4 + i * 0.4), hp); if (f.boss) { g.fx('explosion_magic', e.pos, { scale: 1.2, color: f.color }); g.camera.shake(0.5); g.hud.toast(t`${f.label} is beaten!`, { kind: 'good', icon: 'star' }) } })
    if (f.boss) this.entrance(e, f); return e
  }
  private creature(m: string) { return m in KINDS }
  /** No two alike side by side, and yet few enough to be grown before they come. */
  private looks(f: Foe, seed: number): CreatureLookOptions { return { seed, ...(f.tint ? { color: f.color } : {}) } }
  /** Grows everybody who will come, in the order of the waves, with the pictures for the card: a little work with every step. */
  private *grown(): Generator<void | 'wave'> {
    const seen = new Set<string>(), g = this.g
    for (const w of this.waves) { const all = w.foes.map(([k]) => k); for (const kind of all) {
      if (seen.has(kind)) continue; { const F = this.kinds[kind]; if (F.splits) all.push(F.splits[0]); for (const p of F.phases) if (p.calls) all.push(this._called(p.calls, 'phase calls').kind) }
      seen.add(kind); const f = this.kinds[kind], m = f.model; if (f.make || !m || typeof m === 'string' && (g.assets.has('model', m) || !this.creature(m))) continue
      for (let s = 0; s < LOOKS; s++) { yield* growAhead(g, [[m as any, this.looks(f, s)]], w !== this.waves[0] /* those are there before the first picture anyhow */); if (!s && !g.demo && w !== this.waves[0]) { this.card?.face(kind); yield } }
    } yield 'wave' }
  }
  private ahead?: ReturnType<Siege['grown']> = this.grown(); private rests = 0
  /** One piece of that work while the game is played, and a rest after it. */
  private grow() { if (!this.ahead || this.rests-- > 0) return; const t = performance.now(); if (this.ahead.next().done) this.ahead = undefined; this.rests = Math.min(20, Math.ceil((performance.now() - t) * 0.6)) }
  private entrance(e: Entity, f: Foe) {
    const g = this.g; if (g.demo) return; g.emit('boss', e); g.camera.shake(0.45); voice(g, 'roar', e, { volume: 1.1, gap: 0 }); if (this.eye) this.eye.guest = g.time + 2.4; g.fx('slam', [e.pos.x, g.groundAt(e.pos.x, e.pos.z), e.pos.z], { scale: 1.1 }); (e as any).play?.('roar'); let step = 0; const off = g.every(0.7, () => { if (!e.alive) { off.stop?.(); return } if (!f.fly && e.haste > 0) { g.camera.shake(0.06); if (step++ % 2) g.fx('dust', e.pos, { scale: 0.7 }) } }) as any
    e.haste = 0; g.after(1.7, () => { if (e.haste === 0) e.haste = 1 })
  }
  /** Has it come to the end of its road? Whom a game leads another way is not through yet: at the end of that way it goes on along its road, from the nearest place. */
  private through(e: Entity): boolean {
    const w = e._route, i = w ? this.roads.indexOf(w.r) : -1; if (w && i < 0) { e.data.$away = true; return false }
    if (w) { e.data.$road = [i, w.o]; e.data.$away = false; return e.along >= this.to[i] }
    const [road, o] = (e.data.$road ?? [0, {}]) as [number, FollowOptions]; if (!e.data.$away) return true; e.follow(this.roads[road], { ...o, from: this.roads[road].near(e.pos).d }); return false
  }
  private leak(e: Entity) {
    const g = this.g, f = this.kinds[e.data.kind]; this.tally[e.data.kind].leaked++; this.leaked++; this.harm?.hit(); if (!g.demo) this.notes.leak(e, f.harm); if (!g.demo) { this.cost += f.harm; const low = this.most * 0.3, had = g.state.lives; g.state.lives = Math.max(0, had - f.harm); if (had > low && g.state.lives <= low && g.state.lives > 0) { g.hud.toast(t.n(g.state.lives, { one: 'Only {count} left', other: 'Only {count} left' }) /* lives */, { kind: 'bad', icon: 'heart' }); g.sfx('alarm', { volume: 0.35 }) } g.hud.popup(this.keep ?? e, `−${f.harm}`, { icon: 'heart', color: '#ff6a5a', crit: true }); g.flash?.('#ff3a22', 0.16, 0.3); g.camera.shake(0.25) } g.fx('hit_blunt', this.keep ?? e, { scale: 1.2 }); g.sfx('impact_stone', { volume: 0.8 }); g.emit('leak', e); if (this.o.onLeak) guard('g.siege onLeak', () => this.o.onLeak!(e)); e.remove(); if (g.state.lives <= 0 && !g.demo) this.fall()
  }
  private tick(dt: number) {
    const g = this.g; if (this.ended) return; this.rest = Math.max(0, this.rest - dt); if (this.foes.some((e) => !e.alive)) this.foes = this.foes.filter((e) => e.alive)
    for (let i = this.young.length - 1; i >= 0; i--) { const [e, size] = this.young[i], k = clamp(e.age / 0.35); if (e.alive) e.scale.setScalar(size * (0.4 + 0.6 * smooth(0, 1, k))); if (k >= 1 || !e.alive) this.young.splice(i, 1) } this.notes.step(dt)
    this.ranks.step(this.foes, dt); for (const f of this.foes) { if (this.through(f)) this.leak(f); if (this.ended) return } while (this.todo.length && this.todo[0].at <= g.time) { const x = this.todo.shift()!; this.spawn(x.kind, x.road, this.from[x.road], x.hp, x.side) }
    for (const e of this.foes) { const h = this.kinds[e.data.kind].heals; if (!h) continue; const w = e.data.$heal = (e.data.$heal ?? 1) - dt; if (w > 0) continue; e.data.$heal = 1; let any = false; for (const x of this.foes) if (x !== e && x.alive && x.hp < x.maxHp && e.dist(x) < h[0]) { x.heal(h[1] * this.k.hp); g.fx('heal', x, { scale: 0.4, sfx: false, light: false }); any = true } if (any) g.fx('pulse', e, { color: '#7fe07a', scale: h[0] / 7, sfx: false, shake: false, light: false }) }
    if (g.demo) { if (!this.todo.length && this.foes.length < 6) { this.n = this.n % this.waves.length; this.begin() } return }
    if (!this.todo.length && !this.foes.length && !this.clear) { this.clear = true; if (this.n >= this.waves.length) { this.hold(); return } const help = Math.min(80, Math.round(this.cost * (this.o.relief ?? this.k.relief))), gift = 8 + this.n * 2 + help, why = this.notes.end(); this.cost = 0; this.pay(gift, this.keep?.pos); g.emit('wave_clear', this.n); g.hud.toast(help ? t`Wave ${this.n} held · +${gift} to repair` /* so many coins */ : t`Wave ${this.n} held · +${gift}` /* so many coins */, { kind: 'good', icon: 'flag', seconds: 2 }); if (why) { if (this.o.why !== false) g.hud.toast(why.text, { kind: 'bad', icon: 'heart', seconds: 6 }); g.emit('why', why) } g.sfx('cheer', { volume: 0.25 }); g.music?.mood?.(0.12); this.next = this.o.calm ?? 16; if (this.o.onClear) guard('g.siege onClear', () => this.o.onClear!(this.n, this.notes.list[this.notes.list.length - 1])) }
    // The first wave waits until something is built, but not for ever.
    if (this.n === 0 && this.next === Infinity) { this.open += dt; const built = !g.builders.length || g.builders.some((b) => b.built.length); if (built || this.open > 60) this.next = built ? 45 : 5 /* time to read and to build a second one; the button calls it sooner */; if (built && this.card?.stepsTo(this.gates[0]) && !g.save.$gate) void g.hud.hint(this.gates.length > 1 ? t`Choose a purple gate to start the wave` : t`Choose the purple gate to start the wave`, { done: () => this.n > 0 }) } if (this.next < Infinity && this.clear) { this.next -= dt; if (this.next <= 0) this.begin() }
    if (g.inputs.index.has('skip')) for (const p of g.players) if (!p.bot && p.input.pressed('skip')) this.call(); if (g.inputs.index.has('speed') && g.input.pressed('speed')) g.speed = g.speed > 1 ? 1 : 2
  }
  /** The last wave is beaten: a moment of joy, then the panel. */
  private hold() {
    const g = this.g, k = this.keep?.pos; this.ended = true; this.notes.end(); g.emit('wave_clear', this.n); g.emit('waves_done'); if (g.challenge) { g.win(); return } g.music?.mood?.(0); g.speed = 1; g.sfx('cheer'); if (!g.net?.enabled) g.slowmo(0.35, 0.8); g.hud.banner(t`Held!` /* large: the castle still stands */, t`${g.state.lives} of ${this.most} left` /* lives */); for (let i = 0; i < 5; i++) g.after(i * 0.35, () => { if (k) g.fx('fireworks', [k.x + g.range(-3, 3), 3.4, k.z + g.range(-2, 2)], { scale: 0.55 }) })
    g.after(2.6, () => { if (this.o.onWin) { guard('g.siege onWin', () => this.o.onWin!()); return } const { text, stars, stats } = this.summary(); g.win({ text, stars, stats }) })
  }
  private fall() {
    const g = this.g; this.ended = true; this.todo = []; this.notes.end(); if (g.challenge) { g.lose(); return } g.speed = 1; g.music?.mood?.(0); this.harm?.fall(); g.hud.banner(t`The keep has fallen` /* large: the castle that had to be held */, t`Wave ${this.n} of ${this.waves.length}`)
    g.after(2.4, () => { if (this.o.onLose) guard('g.siege onLose', () => this.o.onLose!()); else { const { text, stats } = this.summary(); g.lose({ text, stats }) } })
  }

  // ---- what is shown ----
  private frame(dt: number) {
    this.grow(); const g = this.g, own = 0.1 + Math.min(0.5, g.sky.now.dark * 0.7); for (const e of this.foes) (e as any)._shine?.(own); this.marks.chief = this.foes.find((e) => e.alive && this.kinds[e.data.kind].boss); if (this.o.marks !== false) this.marks.frame(dt); this.fray.frame(dt); this.card?.frame(); this.eye?.frame(dt); this.harm?.frame(dt); this.clock += dt
    for (const [i, e] of this.gates.entries()) { const k = this.flare[i] = Math.max(0, this.flare[i] - dt * 3.2), glow = k > 0 && e.object.getObjectByName('glow'); if (glow) glow.scale.set(1 + k * 0.12, 1 + k * 0.12, 1 + k * 3) }
    this.point()
  }
  /** While it is calm, arrows run along the roads the next wave takes: large where a tower reaches those who come, small where none does, red if nothing that stands could hit some of them. */
  private point() {
    const g = this.g, show = this.ready && !g.over && !g.demo && this.foes.length === 0; if (!this.arrows) { const s = new Shape(); s.moveTo(-0.26, -0.16); s.lineTo(0, 0.1); s.lineTo(0.26, -0.16); s.lineTo(0.26, 0.04); s.lineTo(0, 0.3); s.lineTo(-0.26, 0.04); s.closePath(); const m = this.arrows = new InstancedMesh(new ShapeGeometry(s).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72, depthWrite: false, side: 2, toneMapped: false }), 60); for (let i = 0; i < 60; i++) m.setColorAt(i, CALM); m.frustumCulled = false; m.renderOrder = 1; m.name = 'arrows'; m.userData.noCollide = m.userData.noRoof = true; Object.assign(m, { rests: true }); g.scene.add(m) }
    const m = this.arrows; m.visible = show; if (!show) return; let n = 0; const w = this.waves[this.n], come = (fly: boolean) => w.foes.filter(([k]) => !!this.kinds[k].fly === fly).map(([k]) => sample(this, this.kinds[k])), air = come(true), land = come(false), guns = g.builders.flatMap((b) => b.built).filter((b) => b.gun).map(({ pos, gun }) => { const can = gun!.o.can; return { pos, far: (gun!.o.range * gun!.reach) ** 2, up: !can || air.some((e) => can(e)), on: !can || land.some((e) => can(e)) } }), bare = w.foes.some(([k]) => this.notes.helpless(k))
    this.roads.forEach((r, i) => { if (w.road !== undefined && w.road !== i) return; const a = this.from[i], b = this.to[i], gap = 1.7; for (let d = a + (this.clock * 1.1) % gap; d < b && n < 60; d += gap) { r.at(d, _at); if (w.road === undefined && this.roads.some((o, k) => k < i && o.near(_at.pos).dist < 0.5)) continue; const k = clamp(Math.min(d - a, b - d) / 1.4), { x, z } = _at.pos; let up = !air.length, on = !land.length; for (const b of guns) if ((b.pos.x - x) ** 2 + (b.pos.z - z) ** 2 <= b.far) { up ||= b.up; on ||= b.on }
      m.setColorAt(n, bare ? BARE : CALM); m.setMatrixAt(n++, _m.compose(_p.copy(_at.pos).setY(_at.pos.y + 0.05), _q.setFromAxisAngle(UP, yawOf(_at.dir.x, _at.dir.z)), _s.setScalar(k * (!guns.length ? 0.8 : up && on ? 1 : 0.6)))) } }); m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true
  }
}
const CALM = toColor('#fff8e0').clone(), BARE = toColor('#ff5a3c').clone()
const _m = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), UP = new Vector3(0, 1, 0)
/** What the menu's own setting for it says, if there is one. */
function asked(g: Game) { const k = Object.keys((g.ui as any)?.shell?.o?.options ?? {}).find((x) => /difficult|challenge|hardness/i.test(x)); return k ? g.option(k) : undefined }
/** Reads a difficulty in whatever words the menu uses. */
export function levelOf(v: any): 'easy' | 'normal' | 'hard' { const s = String(v ?? '').toLowerCase(); return /easy|gentle|calm|relax|story|casual|leicht|soft|beginner|cosy/.test(s) ? 'easy' : /hard|brutal|expert|veteran|master|night|schwer|insane|hero/.test(s) ? 'hard' : 'normal' }
declare module '../game' { interface Game { /** Waves of foes that march along the roads of a board, with pictures of who comes next, a button to call them early, bosses, a castle to defend, winning and losing: g.siege({ waves: ['8 grunt', '6 grunt, 4 runner', '1 warlord'] }). */ siege(o?: SiegeOptions): Siege; /** @internal */ sieges: Siege[]; /** @internal */ boards: import('../world/board').Board[] } }
export function installSiege(g: Game) { g.sieges = []; g.siege = (o = {}) => new Siege(g, check(o, 'SiegeOptions', 'g.siege') as SiegeOptions) }
