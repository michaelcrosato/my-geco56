// A town that lives, in one call: land, roads, houses that grow, people with a day of their own, goods, money, seasons, events, goals, tools for every device, and a display.
import { Object3D } from 'three'
import type { Game, Plugin } from '../game'
import { check, fail, guard, pickNamed, suggest, warn } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import { Fate, readyGoals, type TownEventOptions, type TownGoalOptions } from './town/fate'
import { S, type TownLand } from './town/ground'
import { Hands, Rig } from './town/hands'
import { bust, Display } from './town/display'
import { low, proof, readGoods, readKinds, SEASONS, SERVICES, type TownFamily, type TownGoodOptions, type TownKindOptions } from './town/kinds'
import { SKINS } from './town/land'
import { grow, rule } from './town/mayor'
import { TownSim, type Season, type TownHouse, type TownNews, type TownOrder, type TownPerson } from './town/sim'
import { View } from './town/view'
import { num, sourceOf, t as words, texts } from '../ui/lines'
export type { TownFamily, TownGoodOptions, TownGroup, TownKindOptions, TownStageOptions } from './town/kinds'
export type { TownChoiceOptions, TownEvent, TownEventOptions, TownGoalOptions, TownTaskOptions } from './town/fate'
export type { TownLand } from './town/ground'
export type { Season, TownHouse, TownPerson, TownSim } from './town/sim'

export interface TownAdviserOptions { name?: string; /** What they look like: a model from the waist up, front towards +Z. */ model?: any; /** They are heard as well: give them a voice in cast. */ voice?: boolean }
export interface TownOptions {
  /** Its houses, words and people: a cosy village with harbour, a modern city, or a colony on another planet. Default 'village'. */ family?: TownFamily
  /** Where it lies. Default 'river', for a colony 'planet'. */ land?: TownLand
  /** Cells a side, 40 to 64. A cell is 2 m. Default 48. */ size?: number
  /** Another land and other luck. */ seed?: number | string
  /** What can be built: change a ready kind, add your own, or leave one out with false: { bakery: { cost: 70 }, pizzeria: { like: 'bakery', label: 'Pizzeria' }, castle: false }. The table: ./geco docs towns. */ kinds?: Record<string, TownKindOptions | false>
  /** More goods, or other words for the ready ones: wood stone fish grain flour bread tools. */ goods?: Record<string, TownGoodOptions>
  /** Money at the beginning. Default 400. */ money?: number
  /** Goods at the beginning. Default { wood: 50, stone: 16, fish: 20, bread: 20 }. */ start?: Record<string, number>
  /** Seconds a day takes at normal speed. Default 120. */ day?: number
  /** Days in a season. Default 3. */ seasonDays?: number
  /** Season of the first day. Default 'spring'. */ season?: Season
  /** Hour of the first morning. Default 8. */ hour?: number
  /** 1 fair, more is easier: prices and taxes. Default from the option 'difficulty' of the menu. */ ease?: number
  /** What happens to it. By itself all of them: fire flood storm festival visitor order. A list of these, false for none, or change and add: { storm: false, comet: { label, text, warn, start } }. */ events?: false | string[] | Record<string, TownEventOptions | false>
  /** How often something happens. Default 1. */ often?: number
  /** Steps from the first hut to the end: your own list, a function that changes the ready ones, or false for none. Default ten that lead to a landmark: goals: (ready) => [...ready.slice(0, 6), mine]. */ goals?: TownGoalOptions[] | ((ready: TownGoalOptions[]) => TownGoalOptions[]) | false
  /** No goals, everything open, plenty of money. Default true in a menu mode whose name begins with 'free'. */ free?: boolean
  /** A town that stands already, with about this many people. */ people?: number
  /** Who gives advice; false for nobody. */ adviser?: TownAdviserOptions | false
  /** People, carts and beasts drawn, 0 to 2. The rules do not depend on it. Default 1. */ life?: number
  /** Where it is kept in g.save; false does not keep it. Default 'town'. The title then offers to go on. */ keep?: string | false
  /** false: nothing on the display, for your own. */ hud?: boolean
  /** false leaves camera, sky or music to you. */ camera?: boolean
  sky?: boolean
  music?: boolean
  /** Runs instead of the end panel when a landmark is finished. */ onWin?: (town: Town, house: TownHouse) => void
  /** Runs instead of the end panel when the town is lost; why in words. */ onLose?: (town: Town, why: string) => void
}
declare module '../game' {
  interface GameConfig { /** A town builder: g.town() with these options is the whole play scene unless you write your own, and the controls for building are set. true with your own play: controls only. */ town?: TownOptions | true }
  interface Game { /** A city builder, colony or village that lives, in one call: g.town({ family: 'village', land: 'bay' }). Land, tools, roads, houses that grow by themselves, people, goods, money, seasons, events, goals, display, saving. Put the options in game({ town: { … } }), then the controls are set too. */ town(o?: TownOptions): Town; /** @internal */ towns: Town[] }
}
const KEYS = { /* a control of a town game, max 16 */ pointer: true, confirm: { label: words`Build, choose`, key: ['Enter', 'Space'], pad: 'a', touch: false }, cancel: { label: words`Put away`, key: ['Backspace', 'KeyX'], pad: 'b', touch: false }, tools: { label: words`Tools`, key: ['KeyB', 'Tab'], pad: 'x', icon: 'hammer', touch: false }, undo: { label: words`Undo`, key: 'KeyZ', pad: 'y', touch: false }, redo: { label: words`Redo`, key: 'KeyY', pad: 'r3', touch: false }, prev: { label: words`Last tool`, key: 'BracketLeft', pad: 'lb', touch: false }, next: { label: words`Next tool`, key: 'BracketRight', pad: 'rb', touch: false }, spin: { label: words`Turn the house`, key: 'KeyR', pad: 'down', touch: false }, closer: { label: words`Closer`, key: 'Equal', pad: 'rt', analog: true, touch: false }, farther: { label: words`Farther`, key: 'Minus', pad: 'lt', analog: true, touch: false }, turnleft: { label: words`Turn left`, key: 'KeyQ', pad: 'left', touch: false }, turnright: { label: words`Turn right`, key: 'KeyE', pad: 'right', touch: false }, faster: { label: words`Speed`, key: 'KeyF', pad: 'select', touch: false }, maps: { label: words`Maps`, key: 'KeyM', pad: 'up', touch: false } }
const ADVISER: Record<TownFamily, string> = texts({ /* who gives advice: a name, spelled by its sound */ village: 'Ada Quill', city: 'Nia Okoro', colony: 'Unit Seven' }), STAGES: Record<TownFamily, string[]> = { /* what homes of people are called as they grow */ village: [words`Hut`, words`Cottage`, words`House`, words`Town house`], city: [words`Small house`, words`Row house`, words`Apartments`, words`Tower block`], colony: [words`Pod`, words`Twin pod`, words`Habitat`, words`Habitat tower`] }, SPEEDS = [0, 1, 2.5, 6]
const TUNES: Record<TownFamily, { style: string }> = { village: { style: 'folk' }, city: { style: 'jazz' }, colony: { style: 'ambient' } }, AIR: Record<TownFamily, [string, string]> = { village: ['village', 'crickets'], city: ['city_2', 'city_night'], colony: ['wind', 'wind'] }

/** A living town. Everything about it can be read and changed; what players do goes through order(). */
export class Town {
  /** Its rules and numbers: people, houses, stock(good), money. */ readonly sim: TownSim; /** What is drawn. */ readonly view: View; /** Events and goals. */ readonly fate: Fate; /** The view from above. */ readonly rig: Rig; readonly hands: Hands; readonly display?: Display; readonly family: TownFamily; readonly adviser: { name: string; voice: boolean; model?: any }
  /** 0 stops the town, 1 to 3 are faster and faster. Set it with town.speed = 2. */ get speed() { return this.pace } set speed(n: number) { this.g.net.send('$town', { do: 'speed', n: clamp(Math.round(n), 0, 3) }) }
  private pace = 1; private keep: string | false; private shown: string | null = null; private ending = false; private told = new Set<string>(); private pilot?: { careless: boolean; wait: number }; private weather = ''; private tune = ''
  constructor(readonly g: Game, readonly o: TownOptions) {
    const P = g.sceneParams ?? {}, saved = P.load ? g.save[`$town_${P.load === true ? 'town' : P.load}`] ?? g.save.$town_town : undefined, S0 = saved?.sim, family: TownFamily = this.family = o.family ?? 'village', land: TownLand = S0?.land ?? o.land ?? (family === 'colony' ? 'planet' : 'river'); pickNamed({ village: 1, city: 1, colony: 1 }, family, 'family', 'g.town'); pickNamed(SKINS, land, 'land', 'g.town')
    const n = S0?.n ?? o.size ?? 48; if (!(n >= 32 && n <= 64)) fail(`g.town(): size ${n} is out of range.`, 'Give cells a side, 40 to 64: size: 48.'); if (o.season) pickNamed({ spring: 1, summer: 1, autumn: 1, winter: 1 }, o.season, 'season', 'g.town')
    for (const [id, k] of Object.entries(o.kinds ?? {})) if (k) check(k, 'TownKindOptions', `g.town kinds.${id}`); for (const [id, k] of Object.entries(o.goods ?? {})) check(k, 'TownGoodOptions', `g.town goods.${id}`); const kinds = readKinds(family, o.kinds), goods = readGoods(family, o.goods); proof(kinds, goods)
    const dial = Object.keys((g.config as any).menu?.options ?? {}).find((k) => /difficult|challenge|hardness/i.test(k)), hard = dial ? String(g.option(dial)).toLowerCase() : '', ease = o.ease ?? (/easy|gentle|calm|relax/.test(hard) ? 1.15 : /hard|storm|tough/.test(hard) ? 0.88 : 1), free = o.free ?? /^(free|sandbox|endless|creative)/i.test(String(P.mode ?? '')); this.keep = g.demo || o.keep === false ? false : o.keep ?? 'town'
    const t = this.sim = new TownSim({ land, n, seed: S0?.seed ?? o.seed ?? g.seed, kinds, goods, money: o.money ?? (free ? 6000 : 400), start: {}, day: o.day ?? 120, season: o.season ?? 'spring', seasonDays: o.seasonDays ?? 3, hour: o.hour ?? 8, ease }); t.free = free
    const steps = typeof o.goals === 'function' ? o.goals(readyGoals(t)) : o.goals; if (steps) for (const q of steps) { check(q, 'TownGoalOptions', 'g.town goals'); if (!Array.isArray(q.tasks) || !q.tasks.length) fail(`g.town goals: "${q.title}" has no tasks.`, "Give what has to be there: tasks: [{ label: 'Homes', have: (t) => t.count('home'), need: 5 }].") } if (Array.isArray(o.events)) for (const e of o.events) if (!Fate.ready.includes(e)) fail(`g.town events: there is no ready event "${e}".`, suggest(e, Fate.ready) || `There are: ${Fate.ready.join(', ')}.`); if (o.events && !Array.isArray(o.events)) for (const [id, e] of Object.entries(o.events)) if (e) check(e, 'TownEventOptions', `g.town events.${id}`)
    this.fate = new Fate(t, g.demo ? false : o.events ?? {}, steps === false || free || g.demo ? [] : steps ?? readyGoals(t), (o.often ?? 1) * (ease < 1 ? 1.25 : 1)); const A = o.adviser === false ? undefined : o.adviser; this.adviser = { name: A?.name ?? ADVISER[family], voice: !!A?.voice, model: A?.model }
    if (S0) { guard('the saved town', () => { t.load(S0); this.fate.load(saved.fate) }); if (P.free) { t.free = true; t.over = ''; this.fate.goals.length = 0 } } else { const [c, r] = t.ground.start, h = t.put('hall', { c, r, w: kinds.hall.size[0], d: kinds.hall.size[1], rot: 0 }, 1); h.stock = { ...(o.start ?? { wood: 50, stone: 16, fish: 20, bread: 20 }) }; for (const g of Object.keys(h.stock)) if (!goods[g]) fail(`g.town start: there is no good called "${g}".`, suggest(g, Object.keys(goods)) || `There are: ${Object.keys(goods).join(', ')}.`); if (o.people && !g.demo) { t.free = true; grow(t, 60, true, o.people); t.free = free; t.money = o.money ?? (free ? 6000 : 400) } }
    if (g.demo) { t.free = true; for (let i = 0; i < 260 && t.pop < 26; i++) this.hurry() }
    const own = Object.fromEntries(Object.entries(kinds).filter(([, k]) => k.model).map(([id, k]) => [id, k.model])); this.view = new View(g, t, family, SKINS[land], own, clamp(o.life ?? 1, 0, 2)); this.rig = new Rig(g, this); this.hands = new Hands(g, this, this.rig); if (o.hud !== false && !g.demo) this.display = new Display(g, this, this.hands)
    if (o.sky !== false) this.skies(true); this.effects(); const hall = t.houses[0], [hx, hz] = hall ? this.view.mid(hall) : [0, 0]; this.rig.yaw = g.demo ? 0.5 : 0.35; this.rig.fly(hx, hz - 1, this.first(), 0)
    g.on('$town', (p: any, order: any) => this.obey(p, order)); g.update((dt) => this.tick(dt)); g.frame((dt) => this.frame(dt)); g.on('pause', (on: any) => { if (on) this.store() }); g.on('quit', () => this.store()); g.onEnd(() => { g.towns.splice(g.towns.indexOf(this), 1) })
    if (!g.demo && this.display) { if (t.free && !this.fate.goals.length) this.advise(P.free ? words`No more goals, no more hurry. It is your town.` : words`All of it is open, and nobody counts the days. Build what you like!`); else if (S0) this.advise(words.n(t.pop, { one: 'Welcome back. {season}, day {day}, and {count} person is glad to see you.', other: 'Welcome back. {season}, day {day}, and {count} people are glad to see you.' }, { season: SEASONS[t.season], day: t.day }) /* the first blank is the season: Spring */) } if (!g.demo && o.music !== false && !(g.config as any).music) this.sing()
  }
  private first() { const a = this.g.render.width / this.g.render.height; return a < 0.8 ? 34 : a > 1.9 ? 25 : 28 }
  private hurry() { const t = this.sim; t.money = 4000; if (t.food < 80) t.give({ fish: 40, bread: 40 }); for (const g in t.o.goods) if (!t.o.goods[g].food && g !== 'grain' && g !== 'flour' && t.stock(g) < 60) t.give({ [g]: 60 }); rule(t); t.step(2) }

  // ---- orders ----
  /** Does something as a player would, on every machine on the same step: town.order({ do: 'build', kind: 'home', cells: [[20, 18]] }). */
  order(o: TownOrder) { this.g.net.send('$town', o, this.hands.player) }
  /** Builds at once, without the hands of a player: a kind, and a place in metres or a cell { c, r }. free: costs nothing. Gives the house, or a line that says why not. */
  build(kind: string, at: Place | { c: number; r: number }, o: { free?: boolean; turn?: number; ready?: boolean } = {}): TownHouse | string { const t = this.sim, K = t.o.kinds[kind]; if (!K) fail(`town.build(): there is nothing called "${kind}".`, suggest(kind, Object.keys(t.o.kinds)) || `There are: ${Object.keys(t.o.kinds).join(', ')}.`); const [c, r] = this.cell(at); if (K.lay === 'line') { const w = t.fit(kind, c, r).why; if (w) return w; if (!o.free) { const x = t.order({ do: 'build', kind, cells: [[c, r]] }); return x.why } t.setWay(t.i(c, r), t.lines.indexOf(kind) + 1); return '' } const f = t.fit(kind, c, r, o.turn ?? 0); if (f.why) return f.why; if (!o.free) { const s = t.short(K); if (s) return s; t.money -= t.price(K); t.take(K.goods) } if (K.look === 'tree') { t.tree[t.i(c, r)] = 100; t.treeMark++; return '' } const h = t.put(kind, f, o.ready || o.free ? 1 : 0); h.paid = o.free ? 0 : t.price(K); return h }
  /** Lays a road, wall or pipe between two places. */
  line(kind: string, from: Place | { c: number; r: number }, to: Place | { c: number; r: number }, o: { free?: boolean } = {}) { const l = this.sim.trace(kind, this.cell(from), this.cell(to)); let n = 0; for (const [c, r] of l) if (!this.build(kind, { c, r }, o)) n++; return n }
  /** The cell of a place in metres. */ cell(at: Place | { c: number; r: number }): [number, number] { if (at && typeof at === 'object' && 'c' in at) return [at.c, at.r]; const v = toVec(at as Place), n = this.sim.n; return [Math.floor(v.x / S + n / 2), Math.floor(v.z / S + n / 2)] }
  /** The middle of a house or cell, on the ground. */ place(x: TownHouse | { c: number; r: number }): [number, number, number] { const [a, b] = this.view.mid({ w: 1, d: 1, ...x }); return [a, this.view.land.height(a, b), b] }
  /** The house at a place. */ at(at: Place | { c: number; r: number }) { return this.sim.at(...this.cell(at)) }
  undo() { this.order({ do: 'undo' }) } redo() { this.order({ do: 'redo' }) } faster() { this.speed = (this.pace + 1) % 4 }
  /** What a house lacks and what would help, in words; [] when all is well. */
  why(h: TownHouse): string[] { return this.sim.tells(h).filter((x) => !x.ok).map((x) => x.fix ? `${x.text}. ${x.fix}` : x.text) }
  /** Starts an event now: 'fire', 'flood', 'storm', 'festival', 'visitor', 'order' or one of yours. */
  begin(id: string) { if (!this.fate.kinds[id] && !Fate.ready.includes(id)) fail(`town.begin(): there is no event "${id}".`, suggest(id, [...Fate.ready, ...Object.keys(this.fate.kinds)]) || `There are: ${Fate.ready.join(', ')}.`); return this.fate.begin(id) }
  /** The adviser says something. */ advise(text: string) { if (this.o.adviser !== false) this.display?.say(text) }
  /** Sends the view to a place. */ fly(at: Place | TownHouse, distance?: number, seconds = 1.4) { const v = (at as any).kind ? this.view.mid(at as TownHouse) : [toVec(at as Place).x, toVec(at as Place).z]; this.rig.fly(v[0], v[1], distance, seconds) }
  private obey(p: any, o: TownOrder) {
    const t = this.sim, mine = !p || p === this.hands.player, g = this.g; if (this.ending || t.over === 'lost') return; if (o.do === 'speed') { this.pace = o.n; return } if (o.do === 'choice') { if (this.fate.choose(o.id) && mine) g.ui.sound('ui_ok'); return }
    const r = t.order(o); if (!mine) return; const D = this.display; if (r.done) { const at = (o as any).cells?.[0]; g.sfx(o.do === 'erase' ? 'wood_break_1' : o.do === 'undo' || o.do === 'redo' ? 'ui_back' : (o as any).kind === 'road' ? 'shovel_dig_1' : 'impact_wood', { volume: 0.5, pitch: 0.95 + (r.done % 5) * 0.04 }); if (at && r.cost) { const [x, y, z] = this.place({ c: at[0], r: at[1] }); g.hud.popup([x, y + 1.6, z], `${r.cost > 0 ? '−' : '+'}${Math.abs(r.cost)}`, { color: '#ffd84a' }) } if (at && o.do !== 'erase') g.fx('dust', this.place({ c: at[0], r: at[1] }), { scale: 0.8, sfx: false }); g.input.rumble?.(0.15, 0.05); if (r.why && /needed/.test(sourceOf(r.why)) /* in whatever language it is said */) D?.tell(r.why, 'coins', 'warn') } else { g.ui.sound('ui_error'); if (r.why) D?.tell(r.why, 'info', 'warn') } D?.refresh()
  }

  // ---- choosing and maps ----
  /** Opens the card of a house or a person; null closes it. */
  choose(x: TownHouse | TownPerson | null) { const V = this.view, t = this.sim; if (x && this.hands.tool) this.hands.take(null); this.display?.show(x); V.chosen = x && 'kind' in x ? x.id : 0; V.follow = x && 'home' in x ? V.walkers.find((w) => w.p === x) : undefined; if (x) this.g.ui.sound('ui_ok'); this.paint(); void t }
  /** Colours the ground again: the map that is shown, or the reach of what is chosen. */
  paint() {
    const t = this.sim, V = this.view, l: [number, string, number][] = [], u = V.land.u.uRing.value, h = V.chosen ? t.get(V.chosen) : undefined; u.w = 0; const cover = (x: TownHouse, c: string, a: number) => { for (let p = 0; p < x.w; p++) for (let q = 0; q < x.d; q++) l.push([t.i(x.c + p, x.r + q), c, a]) }
    if (h) { const K = t.kind(h), [x, z] = V.mid(h); u.set(x, z, Math.max(h.w, h.d) * S * 0.62, 1); if (K.serves || K.sells) { for (const [id] of t.within(h, K.reach)) { const q = t.get(id); if (q && t.kind(q).homes) cover(q, '#7fd0ff', 0.7) } } else if (K.from === 'fields') for (const f of t.fieldsOf(h)) cover(f, '#ffe08a', 0.25); else if (K.reach && (K.joy || K.from)) u.set(x, z, K.reach * S, 0.7) }
    const m = this.shown, W = m && m !== 'soil' && m !== 'flood' ? new Map<number, number>() : undefined; V.wash = W; if (W) for (const q of t.houses) { const K = t.kind(q); if (K.homes) W.set(q.id, m === 'joy' ? q.n ? q.joy > 72 ? 1 : q.joy > 56 ? 2 : q.joy > 40 ? 3 : 4 : 6 : t.served(q, m!) ? 1 : 4); else if (K.serves === m) W.set(q.id, 5) } if (m === 'joy') { for (const q of t.houses) if (q.n) cover(q, q.joy > 72 ? '#4fc85a' : q.joy > 56 ? '#b8dc4a' : q.joy > 40 ? '#f0b53a' : '#ea4a3a', 0.9) } else if (m === 'soil') { for (let i = 0; i < t.soil.length; i++) if (!(t.ground.flags[i] & 7)) { const s = t.soil[i]; l.push([i, s > 0.65 ? '#2f9a3f' : s > 0.35 ? '#b8c04a' : '#c9854a', 0.5]) } } else if (m === 'flood') { for (const i of t.danger()) l.push([i, '#3f9fe8', 0.6]) } else if (m) { for (const q of t.houses) { const K = t.kind(q); if (K.homes) cover(q, t.served(q, m) ? '#4fc85a' : '#ea4a3a', 0.85); else if (K.serves === m) { cover(q, '#7fd0ff', 0.95); for (const j of t.doors(q)) void j } } }
    V.land.marks(l)
  }
  private maps() { const t = this.sim; return ['joy', ...new Set(Object.values(t.o.kinds).filter((k) => k.serves && t.open(k.id)).map((k) => k.serves!)), 'soil', ...(Object.values(t.o.kinds).some((k) => k.dam) ? ['flood'] : [])] }
  /** Shows a map in colours: 'joy', a service such as 'water' or 'school', 'soil', 'flood', or null. */
  map(name: string | null) { const all = this.maps(); if (name && !all.includes(name)) fail(`town.map(): there is no map "${name}".`, suggest(name, all) || `There are: ${all.join(', ')}.`); if (!name && !this.shown) return; this.shown = name; if (name) this.hands.take(null); const G = '#4fc85a', R = '#ea4a3a'; this.display?.legend(name ? name === 'joy' ? words`Joy` : name === 'soil' ? words`Soil` : name === 'flood' ? words`High water` : words`In reach: ${SERVICES[name]?.label ?? name}` /* over a map: which homes have water, or a school */ : null, name === 'joy' ? [[G, words`happy` /* a colour on a map: people */], ['#b8dc4a', words`content` /* a colour on a map: people */], ['#f0b53a', words`uneasy` /* a colour on a map: people */], [R, words`sad` /* a colour on a map: people */]] : name === 'soil' ? [['#2f9a3f', words`rich` /* a colour on a map: soil */], ['#b8c04a', words`fair` /* a colour on a map: soil */], ['#c9854a', words`poor` /* a colour on a map: soil */]] : name === 'flood' ? [['#3f9fe8', words`gets wet` /* a colour on a map: low ground */]] : [[G, words`has it` /* a colour on a map: homes that have water, or a school */], [R, words`without` /* a colour on a map: homes that have no water, or no school */], ['#7fd0ff', words`comes from here` /* a colour on a map: a well, a school */]]); this.paint() }
  nextMap() { const l = [null, ...this.maps()], i = l.indexOf(this.shown as any); this.map(l[(i + 1) % l.length] as string | null); this.g.ui.sound('ui_move') }

  // ---- time ----
  private tick(dt: number) {
    const t = this.sim, g = this.g; if (this.ending) return; if (g.demo) { if (t.pop < 88 && t.houses.length < 60) { for (let i = 0; i < 2; i++) this.hurry() } if (t.hour > 18.6 || t.hour < 7) t.days = Math.floor(t.days) + 1 + 7.2 / 24; t.step(dt); t.news.length = 0; this.skies(); return }
    const D = dt * SPEEDS[this.pace] * (this.pilot ? 20 : 1); this.rule(D); if (D > 0) { let left = D; while (left > 1e-9) { const s = Math.min(this.pilot ? 1 : 0.25, left); t.step(s); this.fate.step(s); left -= s } } if (g.clock.tick % 30 === 0) g.state.town = { day: t.day, people: t.pop, money: Math.round(t.money), joy: Math.round(t.joy), goal: this.fate.goal, houses: t.houses.length, trips: t.trips.length } /* for scripts, and so that machines that play together compare it */; if (g.clock.tick % 20 === 0 && !t.over) { const c = this.fate.check(); if (c) this.reached(c) } for (const n of t.news.splice(0)) this.hear(n); if (o_sky(this)) this.skies(); if (g.clock.tick % 240 === 0 && this.tune) this.sing()
    if (this.fate.current && this.fate.told !== this.fate.goal && g.time > 0.6) { this.fate.told = this.fate.goal; if (this.fate.current.text) this.advise(this.fate.current.text) } if (!this.pilot) { this.hands.tick(dt); if (this.shown && g.clock.tick % 45 === 0) this.paint() }
  }
  private reached(c: TownGoalOptions) { const g = this.g, r = c.reward; g.sfx('levelup', { volume: 0.6 }); g.hud.toast(`${words`${c.title}: done!` /* a goal has been reached */}${r?.money ? ` +${num(r.money)}` : ''}`, { icon: 'check', kind: 'good' }); g.emit('town_goal', c); this.store(); this.display?.refresh() }
  private frame(dt: number) {
    const t = this.sim, g = this.g, V = this.view; if (g.demo) { const a = g.time * 0.035, h = t.houses[0], [x, z] = V.mid(h); this.rig.x = x + Math.sin(a) * 5; this.rig.z = z + 1 + Math.cos(a * 0.7) * 3; this.rig.yaw = 0.55 + Math.sin(a * 0.9) * 0.4; this.rig.dist = g.render.height > g.render.width ? 30 : 25; if (this.o.camera !== false) this.rig.frame(dt, 0.5); V.frame(dt, dt); return }
    const w = V.follow; if (w && w.seen) { this.rig.x = w.x; this.rig.z = w.z; V.land.u.uRing.value.set(w.x, w.z, 0.7, 1) } if (this.o.camera !== false) this.rig.frame(dt); const run = g.paused || this.ending ? 0 : SPEEDS[this.pace]; V.frame(dt * (this.ending ? 1 : run), dt); this.display?.frame(dt)
  }
  /** Sky and weather go with the hour and the season, alike on every machine. */
  private skies(first = false) {
    const t = this.sim, g = this.g, sky = g.sky as any, h = t.hour, sn = t.season, land = t.o.land, day = Math.floor(t.days), luck = (Math.sin(day * 12.9 + 4) * 43758.5) % 1, r = Math.abs(luck), storm = this.fate?.now.some((e) => e.id === 'storm' && e.phase === 'on' || e.id === 'storm' && e.left < 14), odd = land === 'planet'; const want = storm ? odd ? 'dust' : 'storm' : odd ? r < 0.12 ? 'dust' : 'fair' : land === 'desert' ? r < 0.8 ? 'clear' : 'fair' : sn === 'winter' ? 'snow' : sn === 'autumn' ? r < 0.22 ? 'rain' : r < 0.45 ? 'cloudy' : 'fair' : sn === 'spring' ? r < 0.16 && day > 1 ? 'rain' : 'fair' : 'fair'
    const amount = want === 'snow' ? 0.42 : want === 'storm' ? 0.8 : want === 'rain' ? 0.6 : want === 'dust' ? 0.45 : 1; if (first) { g.sky({ time: h, weather: want as any, amount, haze: odd ? 0.8 : 0.55, ground: SKINS[land].grass[sn][0], ...(odd ? { tint: '#ffd2b8', planets: [{ kind: 'gas', rings: true, yaw: 0.3, pitch: 0.3, size: 0.4 }] } : {}), motes: this.motes(), moteAmount: 0.35 } as any); if (want === 'snow') g.sky.now.white = 0.75 } else if (want !== this.weather) g.sky.set({ weather: want as any, amount, motes: this.motes(), moteAmount: 0.35 } as any, storm ? 7 : 16); this.weather = want; const q = Math.round(h * 120) / 120; sky.hourA = sky.hourB = q; g.sky.now.hour = q
  }
  private motes() { const s = this.sim.season, l = this.sim.o.land; return l === 'planet' ? 'spores' : l === 'desert' ? 'dust' : s === 'spring' ? 'pollen' : s === 'autumn' ? 'leaves' : s === 'summer' ? 'pollen' : 'dust' }
  private air = ''
  private sing() { const night = this.sim.hour < 5.5 || this.sim.hour > 20.5, a = AIR[this.family][+night]; if (this.air !== a) { this.air = a; this.g.ambience(a as any, { volume: 0.4, fade: 4 } as any) } const n = this.view.party ? 'feast' : 'town'; if (this.tune === n) return; this.tune = n; this.g.music({ ...TUNES[this.family], ...(n === 'feast' ? { seed: 9, intensity: 1 } : { seed: 3 }) } as any) }
  private effects() { this.g.fx.define('town_smoke', { color: '#efe9e2', layers: [{ sprite: 'puff', count: 1, life: [2.8, 4], size: [0.2, 1.05], speed: 0.1, go: 'up', lift: [0.4, 0.6], drag: 0.4, wind: 0.6, alpha: [[0, 0], [0.12, 0.8], [0.5, 0.45], [1, 0]], rough: 0.4, spin: 0.3 }] } as any) }
  /** What the rules report, seen, heard and told. Every one is also an event: g.on('town_built', (house) => …). */
  private hear(n: TownNews) {
    const g = this.g, t = this.sim, V = this.view, h: TownHouse | undefined = n.house, at = h && V.mid(h), near = !!at && Math.hypot(at[0] - this.rig.x, at[1] - this.rig.z) < this.rig.dist * 0.8, D = this.display, once = (k: string, text: string) => { if (!this.told.has(k)) { this.told.add(k); this.advise(text) } }; if (n.what !== 'fell') g.emit(`town_${n.what}`, h ?? n.event ?? n.person ?? n, n)
    if (this.pilot) { if (n.what === 'won' || n.what === 'lost') this.finish(n) ; return }
    switch (n.what) {
      case 'built': if (n.quiet) break; if (near && h && t.kind(h).look !== 'field') { V.spark('land', h, { scale: 1.1 }); V.spark('sparkle', h, { up: 1.2 }); g.sfx('unlock', { volume: 0.32, pitch: 1.1 }) } break
      case 'grown': if (near) { V.spark('dust', h!, { scale: 1.4 }); V.spark('stars', h!, { up: V.tall(h!) }); g.sfx('levelup', { volume: 0.35, pitch: 1.15 }) } if (h!.stage === 2) once('grown', words`Look, a home has grown by itself! That is what happens when they have all they need.`); break
      case 'shrunk': once('shrunk', words`A home has become smaller: ${t.lack(h!, h!.lacks[0] ?? 'food').text}. Tap the sign over it to see what helps.` /* what it lacks: No bread */); break
      case 'fell': break
      case 'ship': D?.tell(words`${t.label(h!.kind)}: sold for ${n.money}` /* a harbour, and so much money */, 'coins', 'good'); g.sfx(t.kind(h!).near ? 'ship_bell_1' : 'coins_jingle_1', { volume: 0.4 }); break
      case 'event': this.advise(n.text); g.sfx(n.event.id === 'fire' ? 'town_crier_bell' : 'bell_ding', { volume: 0.5 }); break
      case 'strike': if (n.event.id === 'fire') { const f = t.get(n.event.data.at); if (f) this.fly(f, 20) } if (n.event.id === 'flood') g.sfx('wave_crash', { volume: 0.7 }); if (n.event.id === 'festival' && n.event.data.yes) { V.feast(true); this.sing(); g.sfx('crowd_cheer_1', { volume: 0.6 }); this.rockets(0) } this.paint(); break
      case 'over': if (n.text) this.advise(n.text); if (n.event.id === 'festival' && V.party) { V.feast(false); this.sing() } this.paint(); break
      case 'chosen': if (n.event.data.yes) g.sfx('crowd_cheer_1', { volume: 0.5 }); break
      case 'bell': g.sfx('town_crier_bell', { volume: 0.7 }); break
      case 'hit': case 'burnt': if (near) { V.spark('debris', h!, { scale: 0.8, up: 1 }); g.sfx('wood_break_1', { volume: 0.6 }) } break
      case 'saved': V.spark('steam', h!, { up: 1, scale: 1.2 }); break
      case 'say': D?.tell(n.text, 'info', 'warn'); break
      case 'day': this.store(); { const o = Object.values(t.o.kinds).filter((k) => k.tool !== false && k.opens && k.opens <= t.peak && !this.told.has('open' + k.id)); for (const k of o) { this.told.add('open' + k.id); if (!t.free && this.told.has('days')) D?.tell(words`New: ${k.label}` /* a building that can be built from now on */, k.icon, 'good') } this.told.add('days') } if (t.season === 'winter' && t.date === 1) once('winter', words`Winter. Fields sleep and smoke rises. Whoever filled the stores in autumn sleeps well.`); if (t.jobs > 8 && !t.jobless) once('hands', words`There is more work than hands. More homes would help.`); if (t.jobless > 8) once('idle', words`Many look for work. Something that makes goods would give them some.`); break
      case 'loan': this.advise(words`We cannot pay any more! The county lends us 220, but only once. Build less, and see that the homes have what they need.`); break
      case 'red': this.advise(words.n(n.left, { one: 'Our chest is empty. In {count} day the county takes over.', other: 'Our chest is empty. In {count} days the county takes over.' })); break
      case 'won': case 'lost': this.finish(n)
    }
  }
  private rockets(k: number) { const g = this.g; if (k > 26 || !this.view.party) return; if (this.sim.hour > 18.5 || this.sim.hour < 4 || k % 4 === 0) { const h = this.sim.houses[0], [x, z] = this.view.mid(h); g.fx('fireworks', [x + Math.sin(k * 2.4) * 9, 9 + (k * 7 % 5), z + Math.cos(k * 1.7) * 9], { scale: 1.3 }) } g.after(1.4, () => this.rockets(k + 1)) }
  private finish(n: TownNews) {
    const g = this.g, t = this.sim; if (this.ending) return; this.ending = true; if (g.challenge) { (n.what === 'won' ? g.win : g.lose)(); return } if (n.what === 'won') { t.over = 'won'; this.store(); const h: TownHouse = n.house; if (!this.pilot) { this.choose(null); this.hands.take(null); if (this.display) this.display.el.style.display = 'none'; this.view.feast(true); this.sing(); const [x, z] = this.view.mid(h); this.rig.fly(x, z, 21, 2.2); g.sfx('church_bell_1', { volume: 0.7 }); g.sfx('crowd_cheer_1', { volume: 0.7 }); for (let i = 0; i < 12; i++) g.after(0.5 + i * 0.4, () => g.fx('fireworks', [x + Math.sin(i * 2.4) * 6, 9 + i % 4, z + Math.cos(i * 1.7) * 6 + 3], { scale: 1.3 })) }
      if (this.o.onWin) { this.o.onWin(this, h); return } const stars = t.joy > 74 ? 3 : t.joy > 58 ? 2 : 1; g.win({ title: words`The ${low(t.label(h.kind))} stands!` /* a cathedral, a castle: it is finished */, text: words.n(t.pop, { one: '{count} person calls this place home.', other: '{count} people call this place home.' }), stats: { [words`Days`]: t.day, [words`People`]: t.pop, [words`Joy`]: Math.round(t.joy), [words`Homes`]: t.count('home') }, stars, best: { [words`Days`]: t.day }, delay: this.pilot ? 0 : 5, next: this.keep ? { label: words`Go on building`, scene: g.sceneName, params: { ...g.sceneParams, load: this.keep, free: true } } : undefined } as any); return }
    if (this.o.onLose) { this.o.onLose(this, t.lostBy); return } const past = this.keep && g.save[`$town_${this.keep}_past`]; g.lose({ title: words`The town is given up`, text: t.lostBy, tip: words`Homes pay when they have what they need. Tap one to see what is missing.`, stats: { [words`Days`]: t.day, [words`People`]: t.peak }, ...(past ? { next: { label: words`Three days earlier` /* button: goes back to a saved town */, scene: g.sceneName, params: { ...g.sceneParams, load: `${this.keep}_past` } } } : {}) } as any)
  }
  /** Keeps the town in g.save: by itself every morning, on every goal, on pause and at the end. */
  store() { if (!this.keep || this.g.net?.session?.on || this.pilot) return; const t = this.sim, S = this.g.save, d = { sim: t.save(), fate: this.fate.save(), day: t.day, people: t.pop, scene: this.g.sceneName, mode: this.g.sceneParams?.mode, level: this.g.sceneParams?.level }; if (t.over !== 'lost') { S[`$town_${this.keep}`] = JSON.parse(JSON.stringify(d)); if (t.day % 3 === 1 && t.money > 0) S[`$town_${this.keep}_past`] = S[`$town_${this.keep}`] } }

  // ---- what things look like ----
  /** @internal */ face(): Object3D { const M = this.adviser.model; if (M) { const o = typeof M === 'function' && !M.copy ? M() : M; return o?.copy ? o.copy() : typeof o === 'string' ? this.g.assets.model(o, 'g.town adviser.model').root.clone(true) : o?.object ?? o } return (this.head ??= this.g.model((m) => bust(m, this.family), { shape: 'none' })).copy() }
  private head: any
  /** @internal */ face2(p: TownPerson) { return p.child ? 'baby' : 'person' }
  /** What a home is called at its stage. */ stageName(h: TownHouse) { return h.kind === 'home' && !this.o.kinds?.home ? STAGES[this.family][h.stage - 1] ?? this.sim.label(h.kind) : this.sim.label(h.kind) }

  // ---- a computer as mayor ----
  /** Lets the computer build: 'careful', 'careless' or false. For trying the numbers: ./geco play my-game --auto. */
  mayor(how: 'careful' | 'careless' | false) { this.pilot = how ? { careless: how === 'careless', wait: 0 } : undefined }
  /** @internal */ private rule(dt: number) { const p = this.pilot, t = this.sim; if (!p) return; p.wait -= dt; if (p.wait > 0) return; p.wait = p.careless ? 5 + t.rng.next() * 9 : 2.5; rule(t, p.careless, undefined, this.fate.wants); for (const e of this.fate.now) { const c = this.fate.kinds[e.id].choices; if (c?.length && e.chosen === undefined && (!p.careless || t.rng.next() < 0.08) && (!c[0].goods && e.data.g ? t.stock(e.data.g) >= e.data.n : true)) this.fate.choose(`${e.id}/0`) } }
  /** @internal */ report() { const t = this.sim; return { days: t.day, people: t.pop, joy: Math.round(t.joy), money: Math.round(t.money), goal: this.fate.goal, goals: this.fate.goals.length, homes: t.count('home'), loan: !!t.loan, killedBy: t.over === 'lost' ? t.lostBy : undefined } }
}
const o_sky = (t: Town) => t.o.sky !== false

export const townPlugin: Plugin = {
  name: 'town', order: 5,
  install(g) {
    const c = g.config as any, set = c.town; g.towns = []; if (set) { if (set !== true) check(set, 'TownOptions', 'game({ town })'); const own = Array.isArray(c.controls) ? Object.fromEntries(c.controls.map((n: string) => [n, true])) : c.controls ?? {}; c.controls = { ...KEYS, ...own }; if (c.menu !== false && !c.menu?.howto) c.menu = { ...c.menu, howto: words`Draw a road from the hall and set homes beside it. People move in, work, and pay taxes. Tap a home to read what it lacks: with all it needs it grows by itself. Two fingers slide, turn and zoom the view.` }; if (!c.play && !c.scenes?.play) c.play = (x: Game) => { x.town() } }
    g.town = (o = {}) => { check(o, 'TownOptions', 'g.town'); if (g.towns.length) fail('g.town() was called twice in one scene.', 'One town to a scene: change it through what the first call gives back.'); if (!set) warn('g.town() has no controls yet.', "Say it in game() as well: game({ town: true, play(g) { g.town({ … }) } }), or put the options there: game({ town: { land: 'bay' } })."); const t = new Town(g, { ...(set && set !== true ? set : {}), ...o }); g.towns.push(t); return t }
  },
  sceneStart(g) {
    g.towns.length = 0; const S = g.ui?.shell as any; if (!S) return; const i = S.items.findIndex((x: any) => x.id === 'town'); if (i >= 0) S.items.splice(i, 1); const set = (g.config as any).town; if (!set) return; const key = (set !== true && set.keep) || 'town', N = (set !== true && set.keep === false) ? undefined : g.save[`$town_${key}`]; if (N && g.sceneTable()[N.scene]) S.items.push({ id: 'town', label: S.word('continue'), icon: 'house', note: words.n(N.people, { one: 'Day {day}, {count} person', other: 'Day {day}, {count} people' }, { day: N.day }) /* a saved town */, order: -1, run: () => { const mode = S.o.modes.find((m: any) => String(m.id) === String(N.mode)), list = mode?.levels || S.o.levels; S.run = { mode, level: list.find((l: any) => String(l.id) === String(N.level)), list }; S.go(N.scene, { ...(N.mode !== undefined ? { mode: N.mode } : {}), ...(N.level !== undefined ? { level: N.level } : {}), load: key }) } })
  },
}
