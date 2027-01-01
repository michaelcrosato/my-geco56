// Gardens and farms: ground in squares that is dug, sown and watered, dries, and grows what it was given, from the sprout to the harvest.
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, pickNamed, suggest, warn } from '../core/errors'
import { smooth, toVec, type Place, type Tint } from '../core/math'
import type { CameraRig } from '../render/camera'
import type { Sculpture } from '../render/sculpt'
import type { HeldOptions } from '../char/held'
import { teach as teaches } from '../ai/bots'
import type { Player } from '../input/input'
import { screenRay } from '../input/pointer'
import { say, t, texts } from '../ui/lines'
import { tentsOf } from '../world/sky/weather'
import { bagOf, learn, shelfOf } from './bag/of'
import { hoursOf } from './days/hours'
import { ALL_SEASONS, CROP_NAMES, paced, readCrops, type Crop, type CropName, type CropOptions, type FieldSeason } from './field/crops'
import { Crows } from './field/crows'
import { Earth } from './field/earth'
import { Flights, pours } from './field/flights'
import { Gardener } from './field/gardener'
import { LOOKS } from './field/grow'
import { Worker, WORKS } from './field/hands'
import { Plot, type FieldSquare, type FieldWork, type Weather } from './field/rules'
import { Beds, dyeOf, packet, Plants, yieldMesh } from './field/show'
import { gardenTool, HANGS, type GardenTool } from './field/tools'
import { Frame } from './frame'
import { keepsOf } from './keep'
import { spare } from './placing/spare'

export type { CropName, CropOptions, FieldSeason } from './field/crops'
export type { FieldSquare, FieldWork } from './field/rules'
export type { GardenTool } from './field/tools'

export interface FieldOptions {
  /** The middle. Default: where the player stands, six metres ahead. */ at?: Place
  /** Squares: [across, deep]. Default [8, 6]. */ size?: [number, number]
  /** Metres across a square. Default 1. */ cell?: number
  /** Turns it, in radians. */ rot?: number
  /** What can grow here: names of ready plants, or a table of your own: { moonbean: { like: 'bean', days: 3 } }. Default: all 35. */ crops?: CropName[] | Record<string, CropOptions | true>
  /** Its furrows run from side to side. Default: along its longer side. */ across?: boolean
  /** A raised bed with earth in a frame, for roofs, rooms and stations; the frame has the tag 'planter'. Default: true where there is no land of g.world to dig in. */ bed?: boolean | 'planks' | 'stones'
  /** Set false for no pegs with a cord round a field in open ground, which show where one can dig. */ edge?: boolean
  /** Colour of the dry earth: '#4a3a34', or '#8a8a90' on the moon. */ earth?: Tint
  /** It has been dug already. */ dug?: boolean
  /** Under a roof or glass: no rain and no frost, and every season is right. */ roofed?: boolean
  /** Its earth is warm: no frost, no snow on it, and every season is right, but rain waters it. field.warm = false changes that while one plays, for a stove that goes out. */ warm?: boolean
  /** Days without water after which a plant dies, or false: it waits. Default 3. */ withers?: number | false
  /** Weeds come up and slow down what grows beside them, until somebody pulls them. */ weeds?: boolean
  /** By day crows come for fresh seeds, until somebody chases them off. They keep seven metres away from whatever has the tag 'scarecrow', as the one of g.placing. */ crows?: boolean
  /** One plant in thirty becomes a giant that gives five times as much. Default true. */ giants?: boolean
  /** Squares that a stroke takes at once: 3, or { water: 3 }. With a bag the tool says so. */ wide?: number | Partial<Record<FieldWork, number>>
  /** Seconds of a day, for a game without g.days or a moving sun. Default 300. */ day?: number
  /** Set false for no frame round the square one means. */ frame?: boolean
}
declare module '../game' {
  interface Game {
    /** @internal Whoever plays a game by itself keeps its gardens, and goes to bed: rest. False: nothing asks for it. */ _gardens?(p: Player, rest?: boolean): boolean
    /** @internal Squares of fields under taps: which one somebody means at a point of his screen (it moves the place on the ground there); does one ask for something there; the tap itself (what stands for the square, to go there; true: heard, and it comes after what he has in hand); a finger that is drawn over them; and what comes next. */ _plots?: { sees(rig: CameraRig, x: number, y: number, ground: Vector3): void; asks(who: Entity, at: Vector3): boolean; taps(who: Entity, at: Vector3): Entity | true | undefined; draws(who: Entity, at: Vector3): void; next(who: Entity): Entity | undefined }
    /** Ground in squares to dig, sow, water and reap, with 35 plants that grow by the hour: g.field({ at: [0, 8], crops: ['carrot', 'tomato'] }). interact does what the square before one asks for; held, it goes on along the row. */
    field(o?: FieldOptions): Field
  }
}
const WORDS = texts({ /* on a button: what one does with a square of a garden, max 14 */ dig: 'Dig', sow: 'Sow', water: 'Water', reap: 'Harvest', weed: 'Pull weeds', clear: 'Clear' })
const _v = new Vector3(), _w = new Vector3(), _s = new Vector3()

export class Field {
  /** Its middle, on the ground. */ readonly pos: Vector3; readonly yaw: number; readonly cell: number; readonly cols: number; readonly rows: number
  /** What grows here, by name. */ readonly crops: Map<string, Crop>; /** @internal */ readonly plot: Plot
  /** @internal Metres that its earth lies above the ground: a bed. */ readonly top: number
  /** What was reaped, where there is no bag to put it in. */ readonly store: Record<string, number> = {}
  /** @internal */ readonly workers = new Map<Entity, Worker>(); private readonly picks = new Map<Entity | undefined, string>(); private readonly earth?: Earth; private readonly plants?: Plants; private readonly framed = new Map<Entity, Frame>(); private readonly marks: Frame[] = []; private leave: (() => void)[] = []; private shown = -1; private body?: Entity; private readonly crows?: Crows; private readonly bare?: { bare(places: Iterable<{ x: number; z: number }>, half: number): void }; /** Is it there? */ alive = true
  constructor(readonly g: Game, readonly o: FieldOptions, beds?: Beds, private readonly flights?: Flights) {
    const [cols, rows] = o.size ?? [8, 6]; if (!(cols >= 1 && rows >= 1 && Number.isInteger(cols) && Number.isInteger(rows)) || cols * rows > 1600) fail(`g.field(): ${cols} × ${rows} squares is not a usable size.`, 'Give whole numbers, up to 1600 squares together: size: [8, 6]. For more ground make several fields.')
    this.cols = cols; this.rows = rows; const cell = this.cell = o.cell ?? 1; if (!(cell >= 0.4 && cell <= 4)) fail(`g.field(): a cell of ${cell} m is out of range.`, 'Use 0.4 to 4 metres; 1 suits people.')
    this.yaw = o.rot ?? 0; this.crops = readCrops(o.crops, 'g.field()'); const land = (g as any).land as { found(at: { x: number; z: number }, r: number, w: number, d: number, y?: number, grass?: (x: number, z: number) => number): { y: number }; bare: NonNullable<Field['bare']>['bare'] } | undefined
    const e = g.players[0]?.entity, at = this.pos = toVec(o.at ?? (e ? [e.pos.x + Math.sin(e.yaw) * (3 + rows / 2), e.pos.z + Math.cos(e.yaw) * (3 + rows / 2)] : [0, 3 + rows / 2]), new Vector3(), (x, z) => g.groundAt(x, z), 'g.field at'), c = Math.abs(Math.cos(this.yaw)), s = Math.abs(Math.sin(this.yaw)), w = (cols * c + rows * s) * cell, d = (cols * s + rows * c) * cell
    const lies = !!land && !(Array.isArray(o.at) && o.at.length === 3), bed = !!(o.bed ?? !lies); this.top = bed ? RIM - 0.07 : 0; if (lies) { at.y = land!.found(at, Math.hypot(cols, rows) * cell / 2 + FADES, w, d, undefined, bed ? undefined : (x, z) => { const [q, r] = this.inside(x, z), out = Math.hypot(Math.max(0, -q, q - cols), Math.max(0, -r, r - rows)) * cell; return LAWN + (1 - LAWN) * smooth(0.2, FADES, out) }).y; if (!bed) this.bare = land }
    this.plot = new Plot({ cols, rows, crops: this.crops, withers: o.withers === false ? Infinity : o.withers ?? 3, roofed: !!o.roofed, weeds: !!o.weeds, giants: o.giants === false ? 0 : 1 / 30 }, g.rng, { ripe: (q) => g.emit('ripe', q.crop, q, this), dead: (q, why) => g.emit('withered', q.crop, q, this, why) })
    if (o.dug) for (const q of this.plot.squares) this.plot.do('dig', q); const across = o.across ?? cols >= rows
    if (g.render && beds) { this.earth = new Earth(g, { at: at.clone().setY(at.y + this.top), yaw: this.yaw, cell, cols, rows, across: !across, bed, color: o.earth }); this.plants = new Plants(beds, this.crops, (q, out) => { this.place(q, out); out.y += this.top; return out }, (q) => this.plot.rests(q, this.season), this.yaw + (across ? 0 : Math.PI / 2), cell) }
    if (this.top) this.body = frameModel(g, cols * cell, rows * cell, o.bed === 'stones').put({ pos: [at.x, at.y, at.z], rot: this.yaw, tag: 'planter' /* a bed is what one sleeps in */, body: 'static' })
    else if (lies && o.edge !== false) this.body = cordModel(g, cols * cell + 0.3, rows * cell + 0.3).put({ pos: [at.x, at.y, at.z], rot: this.yaw, body: 'none' })
    if (o.crows) this.crows = new Crows(this); const hours = hoursOf(g); if (o.day !== undefined) { if (!(o.day > 0)) fail(`g.field(): a day of ${o.day} s is no day.`, 'Give seconds: day: 120.'); hours.day = o.day } this.leave.push(hours.on((h, weather) => this.pass(h, weather))); this.leave.push(keepsOf(g).put('field', { get: () => this.plot.save(), set: (v) => { this.plot.load(v ?? {}); this.draw(true) } }))
    this.leave.push(spare(g, (x, z) => this.alive && this.at([x, z]) ? t`Something grows there.` /* why a table or a fence cannot stand on this ground */ : undefined)); this.draw(true); teach(g, this); hours.begun(() => { const { season } = hours.led!; if (!season || o.roofed || !this.alive) return; const { items } = shelfOf(g), was = [...this.crops.values()].map((k) => [k, sowing(this, k)] as const); paced(this.crops, season); for (const [k, text] of was) { const x = items.get(`${k.id}_seeds`); if (x?.text === text) x.text = sowing(this, k) } }); if (o.warm) this.warm = true
  }
  /** Is its earth warm? No frost and no snow then, and every season is right. */
  get warm() { return !!this.plot.o.warm }
  set warm(on: boolean) { this.plot.o.warm = on; const all = tentsOf(this.g); if (on && this.g.render && !this.tent) { const t = this.tent = new Mesh(new BoxGeometry(this.cols * this.cell + 1.1, 0.1, this.rows * this.cell + 1.1), new MeshBasicMaterial()); t.position.copy(this.pos).y += 2.6; t.rotation.y = this.yaw; t.visible = false; t.userData.noCollide = true; this.g.scene.add(t) } if (this.tent) if (on) all.add(this.tent); else all.delete(this.tent) }
  /** Keeps the snow off warm earth. */ private tent?: Mesh<BoxGeometry, MeshBasicMaterial>
  /** Every square, row by row: { dug, wet, crop, age, ripe … }. */ get squares(): readonly FieldSquare[] { return this.plot.squares }
  private get season(): FieldSeason | undefined { return hoursOf(this.g).weather.season }

  // ---- where ----
  /** The square at a place, or in a column and row counted from 0. */
  at(place: Place): FieldSquare | undefined; at(c: number, r: number): FieldSquare | undefined
  at(a: Place | number, r?: number): FieldSquare | undefined { if (typeof a === 'number') return this.plot.at(a, r ?? 0); toVec(a, _v); const [c, q] = this.inside(_v.x, _v.z); return this.plot.at(Math.floor(c), Math.floor(q)) }
  /** The middle of a square in the world. */
  place(s: FieldSquare, out = new Vector3()): Vector3 { const x = (s.c - (this.cols - 1) / 2) * this.cell, z = (s.r - (this.rows - 1) / 2) * this.cell, c = Math.cos(this.yaw), d = Math.sin(this.yaw); return out.set(this.pos.x + x * c + z * d, this.pos.y, this.pos.z - x * d + z * c) }
  /** A place counted in squares from its corner. */
  private inside(x: number, z: number): [number, number] { const a = x - this.pos.x, b = z - this.pos.z, c = Math.cos(this.yaw), d = Math.sin(this.yaw); return [(a * c - b * d) / this.cell + this.cols / 2, (a * d + b * c) / this.cell + this.rows / 2] }
  /** @internal */ near(p: { x: number; y: number; z: number }, far: number) { const [c, r] = this.inside(p.x, p.z), k = far / this.cell; return c > -k && r > -k && c < this.cols + k && r < this.rows + k && Math.abs(p.y - this.pos.y) < 2 }
  /** @internal Squares round a place. */
  *round(p: { x: number; z: number }, far: number): Generator<FieldSquare> { const [c, r] = this.inside(p.x, p.z), k = far / this.cell; for (let j = Math.max(0, Math.floor(r - k)); j <= Math.min(this.rows - 1, Math.floor(r + k)); j++) for (let i = Math.max(0, Math.floor(c - k)); i <= Math.min(this.cols - 1, Math.floor(c + k)); i++) yield this.plot.at(i, j)! }
  /** @internal */ *beside(s: FieldSquare, n: number): Generator<FieldSquare> { for (let j = s.r - n; j <= s.r + n; j++) for (let i = s.c - n; i <= s.c + n; i++) { const q = this.plot.at(i, j); if (q) yield q } }

  // ---- what there is to do ----
  /** How many squares ask for a work ('water'), are 'ripe' or 'growing', or bear a crop. */
  count(what: FieldWork | 'ripe' | 'growing' | (string & {})): number {
    if (what === 'ripe') return this.squares.filter((s) => s.ripe).length; if (what === 'growing') return this.squares.filter((s) => s.crop && !s.ripe && !s.dead).length; if (what in WORKS) { const { season } = this; return this.squares.filter((s) => this.plot.wants(s, what === 'sow' ? this.seed() : undefined, season) === what).length }
    if (!this.crops.has(what)) fail(`field.count('${what}'): nothing of that name grows here.`, `${suggest(what, [...this.crops.keys(), ...Object.keys(WORKS), 'ripe', 'growing'])}`); return this.squares.filter((s) => s.crop === what).length
  }
  /** The work that he has something for in his hand: that is what he means then. Undefined: his hands are free for whatever a square needs; and the computer goes by that anyway. */
  private inHand(who?: Entity): FieldWork | undefined { const w = who && !who.data.$gardens && !this.workers.get(who)?.helps && this.g.players.some((p) => p.entity === who) ? bagOf(this.g, who)?.held(who)?.item.tool : undefined; return w !== undefined && w in WORKS ? w as FieldWork : undefined }
  /** What somebody would sow now: the seeds in his hand, else the last kind he has seeds of. */
  seed(who?: Entity): string | undefined {
    const bag = bagOf(this.g, who), { season } = this, last = this.picks.get(who) ?? this.picks.get(undefined), fits = (id?: string) => !!id && this.crops.has(id) && this.plot.inSeason(id, season); if (!bag?.knows('sow')) return fits(last) ? last : [...this.crops.keys()].find(fits)
    const held = bag.held(who); if (held?.item.tool === 'sow') return held.item.of; const all = bag.all('sow').map((x) => x.item.of); return all.includes(last) && fits(last) ? last : all.find(fits)
  }
  /** What is sown from now on, by everybody or by one of them. */
  choose(crop: string, who?: Entity) { if (!this.crops.has(crop)) fail(`field.choose('${crop}'): nothing of that name grows here.`, suggest(crop, this.crops.keys()) || `There are: ${[...this.crops.keys()].join(', ')}.`); this.picks.set(who, crop) }
  /** @internal What somebody can do with a square. What he holds for it decides: a spade digs, a can waters, seeds are sown, and bare hands pick what is ripe and pull weeds whatever they hold. With nothing of that kind in his hand it is what the square needs. only: he is at this work already, and goes on with it. */
  asks(s: FieldSquare, who?: Entity, only?: FieldWork, hand: FieldWork | null | undefined = this.inHand(who)): FieldWork | undefined {
    const { plot, season } = this, bag = bagOf(this.g, who), seed = this.seed(who), can = (w: FieldWork) => plot.can(w, s, seed, season) && (w === 'clear' ? s.dead : w !== 'water' || s.wet < SOAKED && !s.ripe); let work: FieldWork | undefined
    if (s.ripe) work = 'reap'; else if (!hand) work = plot.wants(s, seed, season); else if (can(hand)) work = hand; else if (hand === 'dig' && s.dead) work = 'clear'; else if (s.weeds > 0.5 && !s.dead) work = 'weed'
    if (only && work !== only && can(only) && !(only === 'water' && !s.crop && !hand)) work = only; if (work === 'reap' && bag && !bag.room(s.crop!)) return undefined; return work && (!TOOLED.has(work) || !bag?.knows(work) || bag.tool(work, who)) ? work : undefined
  }
  /** @internal What a tap on a square means: what is in his hand, and if that is of no use there, what the square needs. Whoever points at one place spoils no others. */
  tapped(s: FieldSquare, who: Entity): FieldWork | undefined { return this.asks(s, who) ?? this.asks(s, who, undefined, null) }
  /** @internal Why there is nothing to do with a square for somebody who stands before it. now: he has to see it before he tries. */
  hinders(s: FieldSquare, who: Entity): { why: string; now?: boolean } | undefined {
    const { plot, season } = this, bag = bagOf(this.g, who), hand = this.inHand(who), k = s.crop ? this.crops.get(s.crop) : undefined, seed = hand === 'sow' ? bag!.held(who)!.item.of : undefined, S = seed ? this.crops.get(seed) : undefined, missing = (w: FieldWork) => !!bag?.knows(w) && !bag.tool(w, who)
    if (s.ripe) return bag && !bag.room(s.crop!) ? { why: t`The bag is full.`, now: true } : undefined; if (s.dead) return hand ? { why: t`It has withered.` } : undefined
    if (k && plot.rests(s, season)) return { why: t`${k.label}: rests until ${this.wakes(k, season)}.` /* a plant that does not grow in this season: Carrot: rests until autumn. */, now: true }
    if (!s.dug) return hand === 'sow' || hand === 'water' ? { why: t`Dig it first.` } : missing('dig') ? { why: t`That takes a spade.` /* what somebody needs to dig */ } : undefined
    if (hand === 'sow') return k ? { why: t`Something grows there.` } : !S ? { why: t`That does not grow here.`, now: true } : plot.inSeason(seed!, season) ? undefined : { why: t`${S.label}: sow in ${seasonsOf(S)}.` /* seeds that cannot be sown now: Sunflower: sow in summer and autumn. */, now: true }
    if (hand === 'dig') return { why: k ? t`Something grows there.` : t`It wants seeds.` /* earth that has been dug */ }; if (hand === 'water') return { why: t`It is wet enough.` /* earth that has been watered */ }
    if (!k) return bag?.all('sow').some((x) => this.crops.has(x.item.of ?? '')) ? { why: t`You have no seeds for ${say(SEASONS[season ?? 'spring'])}.` /* the season: You have no seeds for winter. */, now: true } : bag ? { why: t`You have no seeds.`, now: true } : { why: t`Nothing grows here in ${say(SEASONS[season ?? 'spring'])}.` /* the season */, now: true }
    return s.wet < 0.4 && k.thirst > 0 && missing('water') ? { why: t`It is thirsty, and you have no can.` } : undefined
  }
  /** The season in which a plant grows on. */
  private wakes(k: Crop, season?: FieldSeason) { const all = ALL_SEASONS, i = all.indexOf(season ?? 'spring'); return say(SEASONS[[1, 2, 3].map((n) => all[(i + n) % 4]).find((s) => k.seasons.includes(s)) ?? k.seasons[0]]) }
  /** @internal The squares that a stroke takes along: three across the way he goes with a tool for three. */
  covers(s: FieldSquare, work: FieldWork, who: Entity | undefined, c: number, r: number): FieldSquare[] {
    const w = this.o.wide, wide = Math.max(1, bagOf(this.g, who)?.tool(work, who)?.item.power ?? (typeof w === 'number' ? w : w?.[work] ?? 1)), out = [s]; for (let i = 1; i <= (wide - 1) / 2; i++) for (const k of [-i, i]) { const q = this.plot.at(s.c + (r ? k : 0), s.r + (r ? 0 : c ? k : 0)); if (q && this.plot.can(work, q, this.seed(who), this.season)) out.push(q) } return out
  }

  // ---- doing it ----
  /** Does a work on a square: field.do('water', square), field.do('sow', square, { crop: 'carrot' }). With who the seeds come out of his bag. Gives the pieces that were reaped, and -1 where it cannot be done. */
  do(work: FieldWork, at: FieldSquare | Place, o: { /** What is sown. */ crop?: string; who?: Entity } = {}): number {
    pickNamed(WORKS, work, 'work', 'field.do()'); const s = typeof at === 'object' && 'dug' in at ? at as FieldSquare : this.at(at as Place); if (!s) fail('field.do(): that place lies outside of the field.', 'Take a square of it: field.do("water", field.at([x, z])), or one of field.squares.')
    if (o.crop !== undefined) this.choose(o.crop, o.who); return this.act(work, s, o.who, 0, o.who ? undefined : o.crop)
  }
  /** Waters all that lies within some metres of a place: for a sprinkler, or a cloud. Gives how many squares. */
  water(at: Place, r = 1.5): number { const p = toVec(at, new Vector3()); let n = 0; for (const s of this.round(p, r)) { this.place(s, _w); if (Math.hypot(_w.x - p.x, _w.z - p.z) <= r && this.plot.do('water', s) >= 0) n++ } if (n) this.draw(); return n }
  /** @internal */ act(work: FieldWork, s: FieldSquare, who: Entity | undefined, row: number, sown?: string): number {
    const { g, plot } = this, bag = bagOf(g, who), seed = work === 'sow' ? sown ?? this.seed(who) : undefined, crop = s.crop ?? seed, giant = s.giant; if (work === 'sow' && who && bag?.knows('sow')) { const x = bag.all('sow').find((q) => q.item.of === seed); if (!x || !plot.can(work, s, seed, this.season) || !bag.take(x.id)) return -1 }
    if (work === 'reap' && who && bag && s.ripe && !bag.room(s.crop!)) return -1 // it waits there until there is room for it
    const n = plot.do(work, s, seed, this.season); if (n < 0) return n; if (seed) this.picks.set(who, seed); const at = this.place(s, _w), k = crop ? this.crops.get(crop) : undefined
    if (work === 'reap' && n > 0) { if (bag) bag.give(who, { [crop!]: n }, { x: at.x, y: at.y + this.top, z: at.z }); else this.store[crop!] = (this.store[crop!] ?? 0) + n }
    this.flights?.shows(this, work, s, who, row, k, n, giant); this.draw(); g.emit(EVENTS[work], ...(work === 'reap' ? [crop, n, who, s, this] : work === 'sow' ? [crop, who, s, this] : [s, who, this])); return n
  }
  /** @internal What he holds for a work out of his bag. */
  tool(who: Entity, work: FieldWork): { id: string; what: Object3D; o?: HeldOptions } | undefined { const bag = bagOf(this.g, who), seed = work === 'sow' ? this.seed(who) : undefined, x = seed ? bag?.all('sow').find((q) => q.item.of === seed) : bag?.tool(work, who), what = x?.model(); return what && { id: x!.id, what, o: x!.item.hold || undefined } }
  /** @internal */ made(name: GardenTool): { what: Sculpture; o?: HeldOptions } { return { what: gardenTool(this.g, name), o: HANGS[name] } }
  /** @internal */ word(work: FieldWork) { return say(WORDS[work]) }
  /** Sends somebody to work here by himself: field.help(mira, ['water', 'reap']). He goes from square to square as long as there is something to do. Give back stops it. */
  help(who: Entity, works: FieldWork[] = ['weed', 'reap', 'water']): { stop(): void } {
    if (!(who instanceof Entity)) fail('field.help() needs somebody who helps.', "Example: field.help(g.character('villager_f_1', { pos: [2, 3] }), ['water', 'reap']).") ; for (const w of works) pickNamed(WORKS, w, 'work', 'field.help()'); const { g } = this; let on = true
    const W = this.worker(who); const live = async () => { while (on && who.alive && this.alive) { const s = this.next(who, works); if (!s) { await g.wait(1); continue } await W.does(s, this.asks(s, who)!) } }; void live(); return { stop: () => { on = false } }
  }
  /** @internal The nearest square that asks for one of these. */
  next(who: Entity, works: readonly FieldWork[], may?: (s: FieldSquare) => boolean): FieldSquare | undefined { let best: FieldSquare | undefined, least = Infinity; for (const s of this.squares) { const w = this.asks(s, who); if (!w || !works.includes(w) || may && !may(s)) continue; const p = this.place(s, _v), d = Math.hypot(p.x - who.pos.x, p.z - who.pos.z) + works.indexOf(w) * 1.5; if (d < least) { least = d; best = s } } return best }
  /** @internal */ worker(e: Entity): Worker { let w = this.workers.get(e); if (!w) this.workers.set(e, w = new Worker(this, e, this.g.players.find((p) => p.entity === e))); return w }

  /** So many hours go by: what is wet grows and dries. It happens by itself. */
  pass(hours: number, weather: Partial<Weather> = {}) { this.plot.pass(hours, { rain: 0, dark: 0, frost: false, ...weather }); this.draw() }

  // ---- in the engine ----
  /** @internal */ tick() {
    if (!this.alive) return; this.crows?.tick(); const { g } = this; if (g._veils?.length && g.clock.tick % 30 === 0 && this.plot.o.withers < Infinity) { let some = false; for (const s of this.squares) if (s.crop && !s.dead) { const { x, y, z } = this.place(s, _v), by = g._harms!(x, z, y); if (by && this.plot.struck(s, by)) some = true } if (some) this.draw() }
    for (const p of g.players) if (p.entity && !this.workers.has(p.entity) && this.near(p.entity.pos, 3)) this.worker(p.entity)
    for (const [e, w] of this.workers) if (!e.alive || w.player && w.player.entity !== e) { w.end(); this.framed.get(e)?.dispose(); this.framed.delete(e); this.workers.delete(e) } else w.tick()
  }
  /** @internal */ _draw() { this.draw() }
  /** The picture is no longer what the rules say: it is brought up to them before the next one is shown, once, however much is done until then. once: now, and without a move, as when it is made. */
  private draw(once = false) { if (once) this.shows(true); else this.stale = true }
  private stale = false
  private shows(once: boolean) {
    this.stale = false; const { earth, plot } = this; if (!earth) return; const dig: Vector3[] = []; for (const s of plot.squares) { const k = s.crop ? this.crops.get(s.crop) : undefined; earth.set(s.c, s.r, s.dug ? 1 : 0, s.wet, k && single(k.look) ? 1 : 0, once); if (this.bare && s.dug && !this.mown.has(s.i)) { this.mown.add(s.i); dig.push(this.place(s)) } }
    if (dig.length) this.bare!.bare(dig, this.cell / 2); this.plants!.sync(plot.squares, plot.turn, once)
  }
  private readonly mown = new Set<number>()
  /** @internal Is it one of its plants that somebody sees at a point of his screen, before the ground there? Then that place is in its square. */
  sees(rig: CameraRig, x: number, y: number, ground: Vector3): boolean { if (!this.plants) return false; const line = screenRay(rig, x, y), i = this.plants.under(line, line.origin.distanceTo(ground), this.squares); if (i < 0) return false; this.place(this.squares[i], ground); return true }
  /** @internal */ nudge(s: FieldSquare, much: number) { this.plants?.nudge(s.i, much) }
  /** @internal */ frame(dt: number) {
    if (!this.alive || !this.earth) return; if (this.stale) this.shows(false); this.earth.frame(dt); this.plants!.frame(this.squares, dt); this.crows?.frame(dt); if (this.shown !== this.plot.turn) this.shown = this.plot.turn
    if (this.o.frame !== false) this.frames(dt)
    for (const w of this.workers.values()) pours(w, dt)
  }
  /** Frames the square that somebody means, with those that his tool takes along, in red where nothing can be done; and those that wait after taps. */
  private frames(dt: number) {
    const { g, cell } = this, several = g.players.filter((q) => q.local && !q.bot).length > 1, k = cell / 2; let n = 0; for (const [e, w] of this.workers) {
      const p = w.player; if (!p?.local || p.bot) continue; let f = this.framed.get(e); if (!f) this.framed.set(e, f = new Frame(g)); const s = w.at, color = w.work === 'reap' ? '#ffd45a' : w.work === 'water' ? '#8fd8ff' : several ? p.color : '#fff3c4'
      if (s && (w.work || w.barred)) { const [c, r] = w.ways, all = w.work ? this.covers(s, w.work, e, c, r) : [s], at = _v.set(0, 0, 0); for (const q of all) at.add(this.place(q, _w)); at.multiplyScalar(1 / all.length).y += this.top + 0.1; f.show(at, this.yaw, r ? k * all.length : k, r ? k : k * all.length, w.work ? color : '#ff6a50') } else f.show(); f.frame(dt)
      for (const q of w.todo) { if (n >= MARKS) break; const m = this.marks[n++] ??= new Frame(g); this.place(q, _v).y += this.top + 0.1; m.show(_v, this.yaw, k * 0.8, k * 0.8, color) }
    } for (let i = n; i < this.marks.length; i++) this.marks[i].show(); for (const m of this.marks) m.frame(dt)
  }
  /** Is this place dug earth? For feet: 'mud' where it is wet. */ /** @internal */ ground(x: number, z: number) { const s = this.at([x, z]); return s?.dug ? s.wet > 0.6 ? 'mud' : 'dirt' : undefined }
  /** @internal For check: what stands on it where something should grow. */
  blocked() {
    const { g } = this, on = new Map<string, number>(); let n = 0; for (const s of this.squares) { const p = this.place(s, _w), hit = g.physics.ray([p.x, p.y + this.top + 1.4, p.z], [0, -1, 0], { max: 1.1, ignore: [...(this.body ? [this.body] : []), ...g.entities.filter((e) => e.actor)] }); if (hit) { n++; const what = hit.entity?.label ?? 'something solid'; on.set(what, (on.get(what) ?? 0) + 1) } }
    if (n) warn(`g.field() at [${Math.round(this.pos.x)}, ${Math.round(this.pos.z)}]: ${n} of its ${this.squares.length} squares ${n === 1 ? 'has' : 'have'} something standing on them (${[...on.keys()].slice(0, 3).join(', ')}).`, 'Move it or give it another size. The rooms of a g.level come with furniture: dress: 0 leaves them empty.')
  }
  /** Takes it away, with all that grows there. */
  remove() { if (!this.alive) return; this.alive = false; for (const f of this.leave) f(); for (const w of this.workers.values()) w.end(); for (const f of [...this.framed.values(), ...this.marks]) f.dispose(); this.plants?.clear(); this.crows?.clear(); this.warm = false; this.tent?.removeFromParent(); this.tent?.geometry.dispose(); this.tent?.material.dispose(); this.earth?.dispose(); this.body?.remove() }
}
/** Metres that a raised bed is high. */ const RIM = 0.17; /** Share of the grass that stands where nobody has dug yet, and metres over which it goes over into the meadow. */ const LAWN = 0.28, FADES = 3; /** Squares after taps that are framed at most. */ const MARKS = 16
/** Does it stand alone on a hill of its own? */ const single = (look: string) => LOOKS[look].to === 1
/** The frame of a raised bed: boards with posts at the corners, or stones side by side; and the earth in it, on which one stands. */
function frameModel(g: Game, w: number, d: number, stones: boolean): Sculpture {
  return g.model((m) => {
    m.paint('#5d4632'); m.box(w, RIM - 0.05, d, 0.01).at(0, (RIM - 0.05) / 2)
    const side = (long: number, x: number, z: number, turn: number) => m.group(() => {
      if (stones) { const n = Math.max(2, Math.round(long / 0.34)); for (let i = 0; i < n; i++) { m.paint(m.rng.pick(['#8d8a80', '#a09a8c', '#7d7a74']), 'stone'); m.rock(long / n * 1.1, RIM * 1.25).at((i + 0.5) / n * long - long / 2, RIM * 0.42) } }
      else { const n = Math.max(1, Math.round(long / 2.6)); for (let i = 0; i < n; i++) for (const y of [0, 1]) { m.paint(m.rng.pick(['#a67c4e', '#94693f', '#b48a5a']), 'wood'); m.box(long / n - 0.015, RIM * 0.56, 0.055, 0.012).at((i + 0.5) / n * long - long / 2, RIM * (0.29 + y * 0.56)) } }
    }).turn(0, turn, 0).at(x, 0, z)
    side(w + 0.1, 0, d / 2 + 0.03, 0); side(w + 0.1, 0, -d / 2 - 0.03, 0); side(d, w / 2 + 0.03, 0, Math.PI / 2); side(d, -w / 2 - 0.03, 0, Math.PI / 2)
    if (!stones) for (const x of [-1, 1]) for (const z of [-1, 1]) { m.paint('#7d5836', 'wood'); m.box(0.09, RIM * 1.45, 0.09, 0.014).at(x * (w / 2 + 0.03), RIM * 0.7, z * (d / 2 + 0.03)) }
  }, { shape: 'box' })
}
/** Pegs in the ground with a cord from one to the next. */
function cordModel(g: Game, w: number, d: number): Sculpture {
  return g.model((m) => {
    const side = (long: number, x: number, z: number, turn: number) => m.group(() => {
      const n = Math.max(1, Math.round(long / 2.6)), step = long / n; for (let i = 0; i < n; i++) {
        const a = i * step - long / 2; m.paint('#8a6238', 'wood'); m.cylinder(0.028, 0.46, { top: 0.034, sides: 7 }).turn(0.05 * ((i % 3) - 1), 0, 0.04).at(a, 0.16); m.paint('#e8ddc0', 'cloth'); m.tube([0, 0.25, 0.5, 0.75, 1].map((t): [number, number, number] => [a + t * step, 0.32 - 0.16 * t * (1 - t) * step * 0.3, 0]), 0.008, 5); m.ring(0.036, 0.007).at(a, 0.32)
      }
    }).turn(0, turn, 0).at(x, 0, z)
    side(w, 0, d / 2, 0); side(w, 0, -d / 2, Math.PI); side(d, w / 2, 0, Math.PI / 2); side(d, -w / 2, 0, -Math.PI / 2)
  }, { shape: 'none' })
}
/** What a field brings into bags: what grows, the seeds for it, and the tools, a plain one of each and one that takes three squares. */
function teach(g: Game, F: Field) {
  const all: Parameters<typeof learn>[1] = {}; for (const k of F.crops.values()) {
    all[k.id] = { label: k.label, text: k.text, model: () => yieldMesh(g, k.look, dyeOf(k)), price: k.price, pays: 1 }
    all[`${k.id}_seeds`] = { label: t`${k.label} seeds` /* a bag of seeds: Carrot seeds */, text: sowing(F, k), model: () => packet(g, k.look, dyeOf(k)), price: k.seeds, tool: 'sow', of: k.id, hold: HANGS.seeds, now: () => F.plot.inSeason(k.id, hoursOf(g).weather.season) }
  }
  learn(g, { ...all,
    spade: { label: t`Spade`, model: () => gardenTool(g, 'spade').copy(), stack: 1, price: 60, tool: 'dig' }, can: { label: t`Watering can`, model: () => gardenTool(g, 'can').copy(), stack: 1, price: 60, tool: 'water', hold: HANGS.can },
    broad_spade: { label: t`Broad spade`, text: t`Turns three squares at a stroke.`, model: () => gardenTool(g, 'spade').copy(), stack: 1, price: 600, tool: 'dig', power: 3, hold: { scale: 1.2 } }, long_can: { label: t`Long can`, text: t`Waters three squares at once.`, model: () => gardenTool(g, 'can').copy(), stack: 1, price: 600, tool: 'water', power: 3, hold: { ...HANGS.can, scale: 1.2 } },
  })
}
/** What stands on its bag of seeds. */
function sowing(F: Field, k: Crop): string {
  const seasons = k.seasons.length === 4 || F.o.roofed ? '' : seasonsOf(k), days = t.n(k.days, { one: '{count} day', other: '{count} days' } /* how long a plant takes to ripen */)
  return seasons ? t`Sow in ${seasons}. ${days}.` /* on a bag of seeds: Sow in spring and autumn. 3 days. */ : `${days}.`
}
/** The seasons in which it can be sown, in words. */ const seasonsOf = (k: Crop) => t.list(k.seasons.map((s) => say(SEASONS[s])))
/** Water above which earth asks for no more. */ const SOAKED = 0.7
const SEASONS = texts({ /* a season, by itself or in a list: Spring and autumn */ spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' })
const TOOLED = new Set<FieldWork>(['dig', 'water', 'clear'])
const EVENTS: Record<FieldWork, string> = { dig: 'dug', sow: 'sown', water: 'watered', reap: 'reaped', weed: 'weeded', clear: 'cleared' }

const beds = new WeakMap<Game, { all: Field[]; beds?: Beds; flights?: Flights }>()
export const fieldPlugin: Plugin = {
  name: 'field', order: 6,
  install(g) {
    g.field = (o = {}) => { check(o, 'FieldOptions', 'g.field'); const S = beds.get(g)!; if (g.render && !S.beds) { S.beds = new Beds(g); S.flights = new Flights(g, S.beds) } const f = new Field(g, o, S.beds, S.flights); S.all.push(f); return f }
    const minds = new WeakMap<Player, Gardener>(), of = (p: Player) => { let m = minds.get(p); if (!m) minds.set(p, m = new Gardener(g.autopilot(p))); return m }
    teaches('gardener', (a, _o, dt) => { if (!of(a.player).tick(dt)) { a.legs.wander(5, { walk: true, rest: [1, 4] }); if (g.inputs.usesLook) a.turnTo(undefined, 0.06, dt) } }); const under = (at: Vector3) => { for (const f of fieldsOf(g)) { const s = f.at(at); if (s && Math.abs(at.y - f.pos.y) < 1) return [f, s] as const } return undefined }
    g._plots = { sees: (rig, x, y, ground) => { for (const f of fieldsOf(g)) if (f.sees(rig, x, y, ground)) return }, asks: (who, at) => { const u = under(at); return !!u && !!u[0].tapped(u[1], who) }, taps: (who, at) => { const u = under(at); return u?.[0].worker(who).taps(u[1]) }, draws: (who, at) => { const u = under(at); u?.[0].worker(who).waits(u[1]) }, next: (who) => { for (const f of fieldsOf(g)) { const x = f.workers.get(who)?.next(); if (x) return x } return undefined } }
    g._gardens = (p, rest) => fieldsOf(g).length > 0 && (rest ? of(p).rests(0.2) : of(p).tick(0.2))
    const was = g.surfaceAt; g.surfaceAt = (at, z) => { const x = typeof at === 'number' ? at : toVec(at, _s, undefined, 'g.surfaceAt').x, q = typeof at === 'number' ? z! : _s.z; for (const f of beds.get(g)?.all ?? []) { const s = f.alive && f.ground(x, q); if (s) return s } return was?.(at, z) ?? 'stone' }; g._warm = (x, z) => { for (const f of beds.get(g)?.all ?? []) if (f.alive && f.warm && f.at([x, z])) return true; return false }
  },
  sceneStart(g) { beds.set(g, { all: [] }) },
  tick(g) { hoursOf(g).tick(); for (const f of beds.get(g)!.all) { f.tick(); if (g.tool.catalog && g.clock.tick === 30) f.blocked() } },
  frame(g, dt) { const S = beds.get(g); if (!S?.beds) return; for (const f of S.all) f.frame(dt); S.beds.frame(dt); S.flights!.frame(dt) },
  draw(g) { const S = beds.get(g); if (S?.beds && g.render.jumped) S.beds.frame(0) },
  sceneEnd(g) { const S = beds.get(g); for (const f of S?.all ?? []) f.remove(); S?.flights?.clear(); S?.beds?.dispose(); beds.delete(g) },
}
/** @internal The fields of a scene. */ export const fieldsOf = (g: Game): Field[] => beds.get(g)?.all.filter((f) => f.alive) ?? []
