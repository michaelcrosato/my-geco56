// What happens to a town: fires, floods, storms, feasts, visitors, orders from overseas, and the goals that lead from the first hut to a landmark.
import { FLOOD } from './ground'
import { An, an, low } from './kinds'
import { blanks, shown, t as text, t } from '../../ui/lines'
import type { Season, TownHouse, TownSim } from './sim'

export interface TownChoiceOptions {
  /** What the button says. */ label: string
  icon?: string
  /** Money it takes. */ cost?: number
  goods?: Record<string, number>
  /** What it does, on every machine alike. */ run?: (t: TownSim, e: TownEvent) => void
}
export interface TownEventOptions {
  label?: string
  icon?: string
  /** What the adviser says when it is announced. {n} and other values of its data are filled in. */ text?: string
  /** People the town must have. */ from?: number
  /** How likely it is beside the others. Default 1. */ weight?: number
  /** Only in these seasons. */ seasons?: Season[]
  /** Seconds between the warning and the event. */ warn?: number
  /** Seconds it lasts. */ lasts?: number
  /** Can it happen now? */ when?: (t: TownSim) => boolean
  /** Buttons on its card. */ choices?: TownChoiceOptions[]
  /** On the warning: prepare its data here. */ plan?: (t: TownSim, e: TownEvent) => void
  /** When it strikes. */ start?: (t: TownSim, e: TownEvent) => void
  /** Every second while it lasts. Return true to end it. */ during?: (t: TownSim, e: TownEvent) => boolean | void
  /** When it is over. Return a line to say. */ end?: (t: TownSim, e: TownEvent) => string | void
}
/** One that is announced or going on. data is yours, plain values only. */
export interface TownEvent { id: string; phase: 'warn' | 'on'; left: number; whole: number; data: Record<string, any>; chosen?: number }
export interface TownTaskOptions { label: string; /** How much there is. */ have: (t: TownSim) => number; need?: number; /** The kind it is about: its tool is pointed at. */ kind?: string }
export interface TownGoalOptions { title: string; /** What the adviser says. */ text?: string; tasks: TownTaskOptions[]; reward?: { money?: number; goods?: Record<string, number> } }

const near = (t: TownSim, h: TownHouse, far: number) => t.houses.filter((x) => x !== h && Math.hypot(x.c - h.c, x.r - h.r) <= far)
const EVENTS: Record<string, TownEventOptions> = { /* something that happens to a town: its name, what the adviser says, what a button does */
  fire: { label: t`Fire`, icon: 'fire', text: t`Fire! Smoke over the roofs. Ring the bell and the neighbours will form a chain.`, from: 26, warn: 0, lasts: 60, weight: 1.1, when: (t) => t.all('home').length > 5, choices: [{ label: t`Ring the bell`, icon: 'bell', run: (t, e) => { e.data.bell = 1; t.news.push({ what: 'bell' }) } }],
    start: (t, e) => { const l = t.all('home').filter((h) => !h.shut); const open = l.filter((h) => !t.served(h, 'safety')), h = t.rng.pick(open.length && t.rng.chance(0.7) ? open : l); h.fire = 0.02; e.data.at = h.id; e.data.all = 1; e.data.lost = 0 },
    during: (t, e) => { let n = 0; for (const h of t.houses) if (h.fire) { n++; if (e.data.bell) { h.fire -= 0.03 + 0.012 * Math.min(5, near(t, h, 4).filter((x) => x.n).length); if (h.fire <= 0) { h.fire = 0; h.shut = 0.35; t.news.push({ what: 'saved', house: h }) } } if (h.fire > 0.72 && t.rng.chance(0.045)) { const x = near(t, h, 1.6).find((q) => !q.fire && !q.shut && t.kind(q).look !== 'field'); if (x) { x.fire = 0.02; e.data.all++ } } } return !n },
    end: (t, e) => { const burnt = t.houses.filter((h) => h.shut > 0.5).length; if (!burnt) { t.money += 40; return text`The fire is out and the walls still stand. The neighbours collected 40 for a feast.` } return `${text.n(burnt, { one: 'The fire is out. One house has to be rebuilt.', other: 'The fire is out. {count} houses have to be rebuilt.' })} ${text`The ${low(t.label('fire'))} comes quicker than a chain of buckets.` /* the fire watch */}` } },
  flood: { label: t`High water`, icon: 'flood', text: t`The water is rising! In a moment it covers the low ground, marked in blue. Dikes hold it back.`, from: 30, warn: 55, lasts: 26, seasons: ['spring', 'autumn'], when: (t) => t.houses.some((h) => t.ground.heights[t.i(h.c, h.r)] < FLOOD),
    start: (t, e) => { const wet = t.danger(); e.data.n = 0; for (const h of t.houses) for (let x = 0; x < h.w; x++) for (let z = 0; z < h.d; z++) if (wet.has(t.i(h.c + x, h.r + z)) && !h.shut) { h.shut = t.kind(h).look === 'field' ? 0.2 : 0.9; if (t.kind(h).look !== 'field') e.data.n++ } for (const i of wet) t.soil[i] = Math.min(1, t.soil[i] + 0.25) },
    during: (t, e) => { const k = 1 - e.left / e.whole; t.high = FLOOD * Math.min(1, k * 5, (1 - k) * 4) }, end: (t, e) => { t.high = 0; if (!e.data.n) { t.money += 90; return text`High water, and not one wet carpet! The county pays 90 for the good example. The mud makes the low fields richer.` } return text.n(e.data.n, { one: 'One building stood in the water and will dry in a day. The mud makes the low fields richer.', other: '{count} buildings stood in the water and will dry in a day. The mud makes the low fields richer.' }) } },
  storm: { label: t`Storm`, icon: 'storm', text: t`Black clouds! Tie everything down, or the wind will find what is loose.`, from: 22, warn: 40, lasts: 30, seasons: ['autumn', 'winter', 'summer'], choices: [{ label: t`Tie it down`, icon: 'rope_coil', cost: 25, run: (_t, e) => { e.data.tied = 1 } }],
    during: (t, e) => { if (!e.data.tied && (e.data.hits ?? 0) < 3 && t.rng.chance(0.1)) { const l = t.houses.filter((h) => h.up >= 1 && !h.shut && h.kind !== 'hall' && t.kind(h).look !== 'field'); if (l.length) { const h = t.rng.pick(l); h.shut = 0.5; e.data.hits = (e.data.hits ?? 0) + 1; t.news.push({ what: 'hit', house: h }) } } },
    end: (t, e) => { if (e.data.hits) return text.n(e.data.hits, { one: 'The storm tore at one roof. The carpenters are at work.', other: 'The storm tore at {count} roofs. The carpenters are at work.' }); t.give({ wood: 12 }); return text`The storm is over and nothing is broken. Driftwood came in: 12 more in the store.` } },
  festival: { label: t`Festival`, icon: 'firework_rocket', text: t`The people would love a feast tonight. Shall we?`, from: 24, warn: 70, lasts: 60, weight: 1.2, choices: [{ label: t`Let us feast`, icon: 'firework_rocket', cost: 45, run: (_t, e) => { e.data.yes = 1; e.left = Math.min(e.left, 2) } }],
    start: (t, e) => { if (!e.data.yes) { e.left = 0; return } t.mood.push({ joy: 14, until: t.days + 2.2, why: text`The feast` /* why people are glad */ }) }, end: (_t, e) => e.data.yes ? text`What a night! They will talk about it for days.` : text`No feast this time. Perhaps in the next season.` },
  visitor: { label: t`A visitor`, icon: 'walk', text: t`A painter has come and stays two days. She pays {pay} if she sees {wish}.`, from: 16, warn: 1, lasts: 240, choices: [],
    plan: (t, e) => { const l: [string, string, number][] = [['park', text`one more park` /* what a painter wants to see */, t.count('park') + 1], ['tree', text`eight more trees` /* what a painter wants to see */, t.count('tree') + 8], ['joy', text`joy above 65` /* what a painter wants to see in a town, out of 100 */, 65], ['people', text.n(Math.ceil((t.pop + 8) / 5) * 5, { one: '{count} person', other: '{count} people' }) /* what a painter wants to see in a town */, Math.ceil((t.pop + 8) / 5) * 5]]; const [k, w, n] = t.rng.pick(l.filter(([q]) => q === 'joy' ? t.joy < 64 : q === 'people' || (t.o.kinds[q] && t.open(q)))); Object.assign(e.data, { kind: k, wish: w, n, pay: 70 + Math.round(t.pop / 10) * 10 }) },
    during: (t, e) => { const v = e.data.kind === 'joy' ? t.joy : e.data.kind === 'people' ? t.pop : t.count(e.data.kind); if (v >= e.data.n) { e.data.ok = 1; return true } }, end: (t, e) => { if (!e.data.ok) return text`The painter has gone on. Her paper stayed white.`; t.money += e.data.pay; return text`The painter is delighted and pays ${e.data.pay}. Your town will hang on many walls.` } },
  order: { label: t`Order from overseas`, icon: 'package', text: t`A letter from overseas: they want {n} {good} in three days and pay {pay}.`, from: 30, warn: 1, lasts: 360, weight: 1.3, when: (t) => Object.keys(t.o.goods).some((g) => t.o.goods[g].price > 1 && t.houses.some((h) => t.kind(h).makes?.[g])), choices: [{ label: t`Send it`, icon: 'package', run: (t, e) => { if (t.stock(e.data.g) < e.data.n) { e.chosen = undefined; t.news.push({ what: 'say', text: text`Not yet: ${t.stock(e.data.g)} of ${e.data.n} ${e.data.good} are in the stores.` /* 12 of 40 bread */ }); return } t.take({ [e.data.g]: e.data.n }); t.money += e.data.pay; e.data.ok = 1; e.left = 0 } }],
    plan: (t, e) => { const l = Object.keys(t.o.goods).filter((g) => t.o.goods[g].price > 1 && t.houses.some((h) => t.kind(h).makes?.[g])), g = t.rng.pick(l), made = t.houses.reduce((s, h) => s + (t.kind(h).makes?.[g] ?? 0), 0), n = Math.max(8, Math.min(60, Math.round(made * 0.9 / 5) * 5)); Object.assign(e.data, { g, n, good: t.good(g), pay: Math.round(n * t.o.goods[g].price * 2 / 5) * 5 + 30 }) }, end: (_t, e) => e.data.ok ? text`Sent! They pay ${e.data.pay} and will write again.` : text`The order went to another town. No harm done.` },
}
const SLOW = ['visitor', 'order']
/** Events and goals of one town. Everything it keeps is plain data. */
export class Fate {
  readonly kinds: Record<string, TownEventOptions> = {}; now: TownEvent[] = []; private last = ''; private calm = 0; goal = 0; told = -1
  constructor(readonly t: TownSim, events: false | string[] | Record<string, TownEventOptions | false>, readonly goals: TownGoalOptions[], readonly often: number) {
    if (events === false) return; if (Array.isArray(events)) for (const k of events) this.kinds[k] = EVENTS[k]; else { Object.assign(this.kinds, EVENTS); for (const [k, v] of Object.entries(events)) if (v === false) delete this.kinds[k]; else this.kinds[k] = { ...EVENTS[k], ...v } } this.calm = t.days + 2
  }
  static ready = Object.keys(EVENTS)
  /** Announces one now. */
  begin(id: string): TownEvent { const k = this.kinds[id] ?? EVENTS[id], e: TownEvent = { id, phase: 'warn', left: k.warn ?? 30, whole: k.warn ?? 30, data: {} }; this.kinds[id] ??= k; k.plan?.(this.t, e); this.now.push(e); this.t.news.push({ what: 'event', event: e, text: this.words(e) }); return e }
  words(e: TownEvent) { return blanks(shown(this.kinds[e.id].text ?? ''), { good: '', wish: '', ...e.data }) }
  /** What is wrong with choosing this, or ''. */
  refuse(e: TownEvent, i: number) { const c = this.kinds[e.id].choices?.[i]; return !c ? text`Not now` : e.chosen === i ? text`Done` : this.t.short({ cost: c.cost ?? 0, goods: c.goods }) }
  choose(id: string) { const [ev, n] = id.split('/'), e = this.now.find((x) => x.id === ev), i = +(n ?? 0); if (!e || this.refuse(e, i)) return false; const c = this.kinds[ev].choices![i]; this.t.money -= c.cost ?? 0; this.t.take(c.goods); e.chosen = i; c.run?.(this.t, e); if (!e.left) e.phase = 'on' /* it is settled */; this.t.news.push({ what: 'chosen', event: e }); return true }
  private pace = 0
  step(dt: number) {
    const t = this.t; this.pace += dt; const beat = this.pace >= 1; if (beat) this.pace -= 1
    for (const e of [...this.now]) { const k = this.kinds[e.id]; if (e.left > 0) e.left -= dt; if (e.phase === 'on' && beat && e.left > 0 && k.during?.(t, e)) e.left = 0; if (e.left > 0) continue; if (e.phase === 'warn') { e.phase = 'on'; e.left = e.whole = k.lasts ?? 30; k.start?.(t, e); t.news.push({ what: 'strike', event: e }); if (e.left > 0) continue } this.now.splice(this.now.indexOf(e), 1); const said = k.end?.(t, e); this.calm = Math.max(this.calm, t.days + (SLOW.includes(e.id) ? 0.3 : 1.1) / this.often); t.news.push({ what: 'over', event: e, text: said || '' }) }
    if (!beat || t.over === 'lost' || t.days < this.calm || Math.floor(t.hour * 2) === this.hourSeen) return; this.hourSeen = Math.floor(t.hour * 2); if (t.hour < 7 || t.hour > 17 || !t.rng.chance(0.075 * this.often)) return
    const busy = this.now.some((e) => !SLOW.includes(e.id)), l = Object.entries(this.kinds).filter(([id, k]) => id !== this.last && t.pop >= (k.from ?? 20) && !this.now.some((e) => e.id === id) && (SLOW.includes(id) || !busy) && (!k.seasons || k.seasons.includes(t.season)) && (!k.when || k.when(t))); if (!l.length) return; const id = t.rng.weighted(Object.fromEntries(l.map(([id, k]) => [id, k.weight ?? 1]))); this.last = id; this.begin(id)
  }
  private hourSeen = -1
  get current(): TownGoalOptions | undefined { return this.goals[this.goal] }
  /** Kinds the present goal still asks for. */ get wants() { return (this.current?.tasks ?? []).filter((k) => k.kind && k.have(this.t) < (k.need ?? 1)).map((k) => k.kind!) }
  /** Is the present goal reached? Pays and goes on to the next. */
  check(): TownGoalOptions | undefined { const c = this.current; if (!c || !c.tasks.every((k) => k.have(this.t) >= (k.need ?? 1))) return; this.goal++; this.t.money += c.reward?.money ?? 0; this.t.give(c.reward?.goods); this.t.news.push({ what: 'goal', goal: c }); return c }
  save() { return { now: this.now, last: this.last, calm: this.calm, goal: this.goal, told: this.told } }
  load(s: any) { Object.assign(this, { now: (s.now ?? []).filter((e: TownEvent) => this.kinds[e.id]), last: s.last, calm: s.calm, goal: s.goal, told: s.told }) }
}

/** From the first hut to a landmark, in the words of the kinds this town has. */
export function readyGoals(t: TownSim): TownGoalOptions[] {
  const L = (k: string) => t.label(k), n = (k: string, need = 1, label = L(k)): [string, TownTaskOptions] => [k, { label, kind: k, have: (t) => t.count(k), need }], people = (need: number): [string, TownTaskOptions] => ['', { label: text`People`, have: (t) => t.pop, need }], stage = (s: number, need: number, label: string): [string, TownTaskOptions] => ['home', { label, have: (t) => t.houses.filter((h) => t.kind(h).homes && h.stage >= s).length, need }]
  const G = (title: string, text: string, money: number, tasks: [string, TownTaskOptions][], goods?: Record<string, number>): TownGoalOptions => ({ title, text, reward: { money, goods }, tasks: tasks.filter(([k]) => !k || t.o.kinds[k]).map(([, x]) => x) }), the = (k: string) => low(L(k)), a = (k: string) => an(L(k)), A = (k: string) => An(L(k))
  return [ /* a goal of the town: its title, and what the adviser says, with the names of buildings in the blanks */
    G(text`A place to begin`, text`Welcome! Draw ${a('road')} from the ${the('hall')} and set some ${the('home')} beside it. People come where there is a roof.`, 60, [n('road', 8), n('home', 3)]),
    G(text`Bread and board`, text`They are here, and hungry! ${A('fish')} at the water feeds them. ${A('wood')} near trees keeps you building.`, 80, [n('fish'), n('wood'), people(10)], { wood: 15 }),
    G(text`Clean water`, text`A home grows by itself when it has what it needs. Next they want water: ${a('well')} within a few steps.`, 80, [n('well'), stage(2, 3, text`Homes that have grown`)]),
    G(text`Field by field`, text`Fish alone will not do. ${A('farm')} with a dozen ${the('field')} around it brings grain in every season but winter.`, 90, [n('farm'), n('field', 10), people(24)]),
    G(text`Two loaves a sack`, text`Grain goes to the ${the('mill')}, flour to the ${the('bakery')}. The carts find their way if the road does.`, 120, [n('mill'), n('bakery'), n('stone')], { stone: 15 }),
    G(text`When the lamps are lit`, text`Work is done. Now they want an evening: ${a('tavern')}, ${a('park')}, ${a('market')} nearer to their doors.`, 120, [n('tavern'), n('park'), n('market'), people(40)]),
    G(text`Made here`, text`${A('workshop')} makes what fine houses want and ships pay for.`, 140, [n('workshop'), stage(3, 3, text`Homes of the third stage`)], { tools: 6 }),
    G(text`The world comes by`, text`${A('harbour')} sells every morning what you can spare. That pays for greater things.`, 160, [n('harbour'), people(60), ['harbour', { label: text`Earned by trade`, have: (t) => Object.entries(t.sold).reduce((s, [g, v]) => s + v * t.o.goods[g].price, 0), need: 80 }]]),
    G(text`School bell`, text`Children who learn, and ${a('doctor')} who comes at night: that makes a town of a village.`, 220, [n('school'), n('doctor'), people(80), stage(4, 2, text`Homes of the finest kind`)], { stone: 25, tools: 8 }),
    G(text`A name on the map`, text`Now build what they will see from far away. Three steps, and the whole town will help.`, 0, [['', { label: text`A finished landmark`, kind: 'lighthouse', have: (t) => t.houses.filter((h) => t.kind(h).landmark && h.up >= 1 && h.stage > (t.kind(h).stages?.length ?? 0)).length, need: 1 }]]),
  ]
}
