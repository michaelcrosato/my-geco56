// Things in a bag: stacks in slots with pictures of themselves, a bar at the bottom whose lit one is in the hand, chests, shops and benches.
// It knows nothing of what the things are for: a kit or the game asks for a word, bag.tool('chop').
import { Box3, Object3D, Vector3, type Euler } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, suggest, warn } from '../core/errors'
import { toVec, type Place } from '../core/math'
import { Character } from '../char/character'
import type { HeldOptions } from '../char/held'
import { lies } from '../char/motion/sets/seats'
import type { Player } from '../input/input'
import { lent } from '../input/rests'
import { Prop } from '../world/props'
import { Sculpture } from '../render/sculpt'
import { shown, t } from '../ui/lines'
import { bagOf, shelfOf, type BagItem, type BagItemOptions, type BagLike, type BagNote, type Holding, type Stack } from './bag/of'
import { Bars } from './bag/bar'
import { tokenOf } from './bag/token'
import { before, eyes } from './bag/eyes'
import { BagScreen, type Side } from './bag/screen'
import { keepsOf } from './keep'
import { playerOf, selfOf } from './person'

export type { BagItem, BagItemOptions, Holding, Stack } from './bag/of'
export interface BagOptions {
  /** How many slots, those of the bar among them. Default 24. */ slots?: number
  /** How many of them stand in a bar at the bottom, the lit one in the hand. 0: none. Default 8, for a chest 0. */ bar?: number
  /** The things of the game by name: { berry: { label: 'Berry', icon: 'berry', heals: 5, price: 2 } }. Names of library models, and what kits such as g.field bring along, work without. */ items?: Record<string, BagItemOptions>
  /** What is in it at the start: { axe: 1, bread: 3 }. */ start?: Record<string, number>
  /** Money at the start. Whoever has some sees it. */ money?: number
  /** Icon of the money. Default 'coin'. */ coin?: string
  /** What can be made with bare hands, on a page of the bag: { plank: { wood: 2 } }. */ recipes?: Record<string, BagRecipeOptions | Record<string, number>>
  /** Whose it is, where each has a bag: for (const p of g.players) g.bag({ for: p }). Default: all who play share one. */ for?: Player
  /** A thing in the world that it lies in: a chest, a cupboard, a cart. Whoever uses that sees both side by side. */ at?: Entity
  /** Name of the thing on its prompt and over its slots. Default 'Chest', or 'Bag'. */ label?: string
  /** What is in it stays in g.save under this name. With g.days, and at a checkpoint, it is kept without. */ keep?: string
  /** Set false and nobody sees in his hand what the bar has lit. */ hands?: boolean
  /** Set false for no word of what came in. */ news?: boolean
}
export interface BagRecipeOptions {
  /** What goes in: { wood: 2, rope: 1 }. */ needs: Record<string, number>
  /** How many come out. Default 1. */ makes?: number
  /** Return false, or say why not, as long as it cannot be made. */ when?: () => boolean | string
}
export interface TradeOptions {
  title?: string
  /** What is on the shelf: names, sold at their price, or { lamp: 40 } with prices of its own. */ sells?: string[] | Record<string, number>
  /** Share of its price that is paid for a thing: 0.5, or what is bought and for how much: { carrot: 7 }. false: nothing is bought. Default: all that has a price, for half of it; what grows on a field for all of it. */ buys?: number | Record<string, number> | false
  /** How many of a thing there are: { lamp: 1 }. Default: as many as one wants. */ stock?: Record<string, number>
  /** Who trades. Default: the player at this device. */ who?: Entity
  /** Runs after each purchase and each sale: (id, how many, coins paid or got). */ done?: (id: string, n: number, coins: number) => void
}
export interface BenchOptions { title?: string; /** What can be made there: { plank: { wood: 2 }, lamp: { needs: { plank: 2, glass: 1 }, makes: 1 } }. */ recipes: Record<string, BagRecipeOptions | Record<string, number>>; /** Who works at it. Default: the player at this device. */ who?: Entity; /** Runs when something was made. */ done?: (id: string, n: number) => void }
declare module '../game' {
  interface Game {
    /** A bag of slots with stacks, a bar at the bottom and money, for every kind of game: const bag = g.bag({ start: { axe: 1 } }), then bag.add('wood', 3), bag.take({ wood: 2 }), bag.count('wood'). With at: a chest. */
    bag(o?: BagOptions): Bag
  }
}
/** What a screen asks the rules to do. b: number of the bag; it travels to every machine. */
export type Wish = { do: 'move'; b: number; i: number; to: number; j: number; n?: number } | { do: 'over'; b: number; i: number; to: number } | { do: 'use' | 'drop' | 'light' | 'hold'; b: number; i: number; n?: number } | { do: 'buy' | 'sell' | 'make'; at: number; b: number; id: string; n: number } | { do: 'back'; at: number; b: number; id: string; price: number } | { do: 'sort' | 'shut'; b: number }
/** What was sold here a moment ago: it can be had back for what was paid. */
export interface Sold { id: string; price: number; n: number }
/** A place where one trades or makes things, open to somebody. */
export interface Stall { trade?: TradeOptions; bench?: BenchOptions; left?: Record<string, number>; back?: Sold[] }
interface Bags { /** The scene stands: what no kit has described by now nobody will. */ ready?: boolean; all: Bag[]; stalls: Stall[]; bars?: Bars; open: Map<Player, BagScreen>; /** What lies on the ground, until somebody takes it. */ lying: Set<{ id: string; n: number; e: Entity; /** Where it comes down. */ at: readonly number[]; /** Who has dropped it, as long as he has not gone away from it. */ by?: Entity }> }
const known = new WeakMap<Game, Bags>(), bagsOf = (g: Game): Bags => { let b = known.get(g); if (!b) known.set(g, b = { all: [], stalls: [], open: new Map(), lying: new Set() }); return b }
const _b = new Box3(), _v = new Vector3()
/** Is it a slip of the pen for something that is known? */
function odd(g: Game, id: string) { const { items, guessed } = shelfOf(g), near = suggest(id, [...items.keys()].filter((k) => !guessed.has(k))); if (/^Did/.test(near)) warn(`bag: nothing is known of "${id}".`, near) }

export class Bag implements BagLike {
  readonly slots: (Stack | null)[]; /** So many of them stand in the bar. */ readonly bar: number; /** @internal */ readonly index: number; /** @internal counts every change */ turn = 0
  private coins: number; private readonly lit = new Map<Player | undefined, number>(); private readonly had = new Set<string>(); private kept = -1; private inHand = new Map<Entity, string>(); private leave?: () => void; /** Of a chest that has one, and how it lies when it is shut. */ private lid?: Object3D; private shut?: Euler; /** @internal */ gone = false; /** @internal has there ever been money? */ rich: boolean
  constructor(readonly g: Game, readonly o: BagOptions) {
    const n = o.slots ?? (o.at ? 16 : 24), bar = this.bar = Math.min(n, o.bar ?? (o.at ? 0 : 8)); if (!(Number.isInteger(n) && n > 0 && n <= 120)) fail(`g.bag(): ${n} slots is not a usable number.`, 'Give a whole number from 1 to 120: slots: 24.'); if (!(bar >= 0 && bar <= 9)) fail(`g.bag(): a bar of ${bar} is too long.`, 'Give 0 to 9: bar: 8. The keys 1 to 9 choose from it.')
    this.slots = Array.from({ length: n }, () => null); this.coins = o.money ?? 0; this.rich = o.money !== undefined; const all = bagsOf(g).all; this.index = all.length; all.push(this)
    for (const [id, x] of Object.entries(o.items ?? {})) { check(x, 'BagItemOptions', `g.bag items.${id}`); if (typeof x.model === 'string') g.assets.need('model', x.model, `g.bag items.${id}.model`); shelfOf(g).guessed.delete(id); shelfOf(g).items.set(id, { stack: x.tool ? 1 : 99, ...shelfOf(g).items.get(id), ...x, label: x.label ?? wordy(id), id }) }
    for (const [id, k] of Object.entries(o.start ?? {})) { const left = this.add(id, k, true); if (left) warn(`g.bag({ start }): ${left} of ${k} "${id}" found no room.`, `It has ${n} slots. Give it more, slots: ${Math.min(120, n * 2)}, or fewer things.`) }
    if (o.at) { const e = o.at; if (!(e instanceof Entity)) fail('g.bag({ at }) needs a thing in the world.', "Example: g.bag({ at: g.prop('chest', { pos: [2, 4] }) })."); this.lid = e.object.getObjectByName('lid'); this.shut = this.lid?.rotation.clone(); g.use(e, { label: o.label ?? t`Chest`, ...(this.lid ? { how: 'chest' } : {}), run: (who) => { if (this.lid) g.after(0.4, () => this.open(who)) /* once the hands have it up */; else this.open(who) } }) }
    else if (bar && !g.demo) for (const a of ['inventory', 'next', 'prev']) if (!g.inputs.index.has(a)) { fail(`g.bag() needs the "${a}" action, which this game does not have.`, "Add them all with one word: game({ controls: ['hero', 'bag'], … }). For a store that nobody opens: g.bag({ bar: 0 }).") }
    if (typeof o.keep === 'string') { const was = g.save[o.keep]; if (was && !g.demo) this.load(JSON.parse(JSON.stringify(was))); g.onEnd(() => this.writes()) /* who takes the last thing leaves at once */ } else this.leave = keepsOf(g).put('bag', { get: () => this.save(), set: (v) => { if (v) this.load(v) } })
    if (all.length === 1) { const { lying } = bagsOf(g); keepsOf(g).put('lying', { get: () => [...lying].filter((x) => x.e.alive).map(({ id, n, e }) => [id, n, ...e.pos.toArray().map((q) => Math.round(q * 100) / 100)]), set: (v?: [string, number, number, number, number][]) => { for (const x of [...lying]) x.e.remove(); for (const [id, n, x, y, z] of v ?? []) this.lay(id, n, [x, y, z], new Vector3(x, y, z), 0) } }) }
  }

  // ---- what is in it ----
  /** What is known of a thing. A name nobody has described is a library model, or only a word. */
  item(id: string): BagItem {
    const { items, guessed } = shelfOf(this.g); let x = items.get(id); if (x) return x; const { g } = this, model = g.assets.has('model', id); guessed.add(id); if (!model && bagsOf(g).ready) odd(g, id)
    items.set(id, x = { id, label: wordy(id), stack: 99, ...(model ? { model: id } : { icon: 'package' }) }); return x
  }
  private holding(s: Stack): Holding { const item = this.item(s.id); return { ...s, item, model: () => modelOf(this.g, item) } }
  /** How many of it are in there. */
  count(id: string): number { let n = 0; for (const s of this.slots) if (s?.id === id) n += s.n; return n }
  /** Is so much of it there? bag.has('wood', 3), bag.has({ wood: 3, rope: 1 }). */
  has(what: string | Record<string, number>, n = 1): boolean { return typeof what === 'string' ? this.count(what) >= n : Object.entries(what).every(([id, k]) => this.count(id) >= k) }
  /** How many more of it would find room. */
  room(id: string): number { const { stack } = this.item(id); let n = 0; for (const s of this.slots) n += !s ? stack : s.id === id ? Math.max(0, stack - s.n) : 0; return n }
  /** Puts things in: bag.add('wood', 3), bag.add({ wood: 3, rope: 1 }). Gives how many found no room. quiet: without a word to the player. */
  add(id: string | Record<string, number>, n = 1, quiet = false): number {
    if (id && typeof id === 'object') return Object.entries(id).reduce((left, [k, m]) => left + this.add(k, m, quiet), 0); if (typeof id !== 'string' || !id) fail('bag.add() needs the name of a thing.', "Example: bag.add('wood', 3)."); if (!(n >= 0)) fail(`bag.add('${id}', ${n}): how many?`, "Give a number from 0 on: bag.add('wood', 3). To take some out: bag.take('wood', 3).")
    const { stack, tool } = this.item(id); let left = Math.round(n); const all = left; for (const s of this.slots) if (left && s?.id === id && s.n < stack) { const k = Math.min(left, stack - s.n); s.n += k; left -= k } for (let i = 0; i < this.slots.length && left; i++) if (!this.slots[i]) { const k = Math.min(left, stack); this.slots[i] = { id, n: k }; left -= k }
    if (tool) this.had.add(tool); if (left < all) this.changed(id, all - left, quiet); if (left && !quiet) this.full(); return left
  }
  /** Puts things in, as add does, and lays before somebody what finds no room, so that nothing is lost: bag.give(hero, { wood: 3 }). Gives how many lie there. at: another place for them. */
  give(who: Entity | undefined, what: Record<string, number>, at?: { x: number; y: number; z: number }): number {
    const left: Record<string, number> = {}; let n = 0; for (const [id, k] of Object.entries(what)) { const m = this.add(id, k); if (m) { left[id] = m; n += m } }
    const p = at ?? (who ?? this.people[0]?.entity)?.place; if (n && p) this.spill(p, left); return n
  }
  /** Says that no more goes in, to those whose bag it is or to one of them, but not again and again. */
  private full(who?: Entity) { const { g } = this; if (this.o.at || this.o.news === false || g.demo || g.time < this.told) return; this.told = g.time + 4; for (const p of this.people) if (p.local && (!who || this.player(who) === p)) { p.hud?.toast(t`The bag is full.`, { icon: 'bag', kind: 'warn' }); g.ui?.sound('ui_error') } }
  private told = -1
  /** Takes things out, all or nothing: bag.take('wood', 2), bag.take({ wood: 2, rope: 1 }). False: there was not so much. */
  take(what: string | Record<string, number>, n = 1): boolean {
    if (!this.has(what, n)) return false; for (const [id, k] of typeof what === 'string' ? [[what, n] as const] : Object.entries(what)) { let left = k; const from = this.held()?.id === id ? this.at() : -1; for (const i of [from, ...this.slots.keys()]) { const s = this.slots[i]; if (!left || s?.id !== id) continue; const m = Math.min(left, s.n); s.n -= m; left -= m; if (!s.n) this.slots[i] = null } this.changed(id, -k, true) } return true
  }
  /** Money. Write to it to give or take some. */
  get money() { return this.coins } set money(n: number) { if (!Number.isFinite(n)) fail(`bag.money = ${n} is no amount.`, 'Give a number: bag.money += 5.'); const was = this.coins; this.coins = Math.max(0, Math.round(n)); if (this.coins !== was) { this.rich = true; this.turn++; this.g.emit('money', this.coins - was, this) } }
  private changed(id: string, n: number, quiet: boolean) { this.turn++; const { g } = this; g.emit('bag', id, n, this); if (n > 0 && !quiet && this.o.news !== false && !this.o.at && !g.demo) for (const p of this.people) if (p.local) bagsOf(g).bars?.came(p, this, id, n) }
  /** Those whose bag it is. */
  private get people(): Player[] { return this.o.for ? [this.o.for] : this.g.players.filter((p) => !p.bot || this.g.players.every((q) => q.bot)) }

  // ---- the bar and the hand ----
  private player(who?: Entity) { return who && playerOf(who) }
  /** The slot that somebody has lit, from 0. */
  at(who?: Entity): number { return Math.min(Math.max(0, this.bar - 1), this.lit.get(this.player(who) ?? this.people[0]) ?? 0) }
  /** Lights a slot of the bar: what is in it is in the hand. */
  light(i: number, who?: Entity) { if (!this.bar) return; const p = this.player(who) ?? this.people[0]; this.lit.set(p, ((Math.round(i) % this.bar) + this.bar) % this.bar) }
  /** @internal */ lends(id: string, who: Entity): (() => void) | undefined {
    const was = this.at(who), i = this.slots[was]?.id === id ? was : this.slots.findIndex((s, j) => j < this.bar && s?.id === id); if (i < 0 || i === was) return; this.light(i, who); return () => { if (this.at(who) === i) this.light(was, who) }
  }
  /** What somebody has in his hand, { id, n, item }, or undefined if the slot that is lit is empty: bag.held(who)?.id. */
  held(who?: Entity): Holding | undefined { const s = this.bar ? this.slots[this.at(who)] : null; return s ? this.holding(s) : undefined }
  /** The best thing for a work, the one in the hand first: bag.tool('chop', who)?.item.power. */
  tool(word: string, who?: Entity): Holding | undefined { const h = this.held(who); if (h?.item.tool === word) return h; let best: Holding | undefined; for (const x of this.all(word)) if (!best || (x.item.power ?? 1) > (best.item.power ?? 1)) best = x; return best }
  /** @internal All that is good for a work. */ all(word: string): Holding[] { return this.slots.filter((s): s is Stack => !!s && this.item(s.id).tool === word).map((s) => this.holding(s)) }
  /** @internal Does this game have things for it? Seeds always come out of a bag; tools only where somebody has had one. */ knows(word: string) { if (word !== 'sow' && !this.had.has(word) && this.slots.some((s) => s && this.item(s.id).tool === word)) this.had.add(word); return word === 'sow' || this.had.has(word) }

  // ---- doing something with it ----
  /** Uses the thing in a slot, as whoever holds it would. False: there is nothing to do with it. */
  use(i: number, who?: Entity): boolean {
    const s = this.slots[i], x = s && this.item(s.id), e = who ?? selfOf(this.people[0]); if (!x || !e || !(x.use || x.heals)) return false; const ok = x.use ? guard(`the use of ${x.id}`, () => x.use!(e)) !== false : e.maxHp > 0 && e.hp < e.maxHp; if (!ok) return false
    if (x.heals) e.heal(x.heals); s.n--; if (!s.n) this.slots[i] = null; this.changed(s.id, -1, true); return true
  }
  /** Lets things fall at a place, that fly into the bag of whoever comes near: bag.spill(tree, { wood: 3 }). */
  spill(at: Place, what: Record<string, number>) {
    const { g } = this, p = toVec(at, new Vector3(), (x, z) => g.groundAt(x, z), 'bag.spill at'), all = Object.entries(what).flatMap(([id, n]) => { const { stack } = this.item(id), piles = n > 12 ? Math.min(8, Math.ceil(n / stack)) : Math.min(n, 6); return Array.from({ length: piles }, (_, i) => [id, Math.floor(n / piles) + (i < n % piles ? 1 : 0)] as const) }), turn = g.range(0, 6.28)
    all.forEach(([id, n], i) => this.lay(id, n, this.beside(p, turn + i * 2.4, 0.5 + 0.8 * Math.sqrt(i / all.length)), p))
  }
  /** So many metres from a place that way, but never behind a wall. */
  private beside(p: Vector3, a: number, far: number): [number, number, number] {
    const { g } = this, looks = (ignore?: Entity) => g.physics?.ray([p.x, p.y + 0.5, p.z], [Math.sin(a), 0, Math.cos(a)], { max: far + 0.25, ignore }), on = looks(), wall = on?.entity && on.dist < 1e-3 ? looks(on.entity) /* it comes out of that: a car, a tree */ : on, r = wall && !wall.entity?.actor ? Math.max(0, wall.dist - 0.25) : far, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = g.groundAt(x, z); return [x, Math.abs(y - p.y) > 1.5 ? p.y : y, z]
  }
  /** Where he sees what he lets fall: before him, but not hidden by his own back, nor on top of what lies there already. */
  private free(e: Entity): [number, number, number] {
    const { lying } = bagsOf(this.g); for (const far of [1.7, 2.4]) for (const a of [-0.6, 0.6, 0, -1.2, 1.2]) { const at = this.beside(e.pos, e.yaw + a, far); if (![...lying].some((x) => Math.hypot(x.at[0] - at[0], x.at[2] - at[2]) < 0.65)) return at } return this.beside(e.pos, e.yaw - 0.6, 1.7)
  }
  /** Something that lies there and goes into the bag of whoever takes it, as much as finds room. by: he has just dropped it, so it does not jump back into his bag at the next step, but only when he comes back for it. */
  private lay(id: string, n: number, at: [number, number, number], from: Vector3, magnet = 3, by?: Entity) {
    const { g } = this, x = this.item(id), m = modelOf(g, x), { lying } = bagsOf(g), of = (who: Entity) => (bagOf(g, who) as Bag | undefined) ?? this
    const e: Entity = g.pickup({ ...(m ? { model: m } : g.render && x.icon ? { model: tokenOf(g, x.icon) } : { shape: 'orb' as const }), pos: at, toss: from, magnet, sfx: 'pickup', when: (who) => { if (who === it.by) return false; const B = of(who); if (B.room(id)) return true; if (who.dist(e) < 1.2) B.full(who); return false }, get: (who) => { const left = of(who).add(id, n); if (left) g.after(0.4, () => this.lay(id, left, at, new Vector3(...at).setY(at[1] + 0.4), 0)) } })
    const it = { id, n, e, at, by }; lying.add(it); e.on('remove', () => { lying.delete(it) })
  }
  /** Shows it: with a chest both, side by side. */
  open(who?: Entity) { const p = this.player(who) ?? this.people[0] ?? this.g.players[0], own = this.o.at ? bagOf(this.g, p.entity) as Bag | undefined : this; if (!own) fail('This chest was opened, and nobody has a bag.', 'Make one as well: g.bag().'); this.shows(p, own!, own === this ? this.o.recipes && { title: t`Make` /* a page of a bag: what one can make out of it */, own: true, bench: this.stall({ bench: { recipes: this.o.recipes } }) } : { title: this.o.label ?? t`Chest`, bag: this }) }
  /** Buying and selling, side by side with the bag: await bag.trade({ title: 'Seeds', sells: ['carrot_seeds', 'spade'] }). */
  trade(o: TradeOptions = {}): Promise<void> {
    check(o, 'TradeOptions', 'bag.trade'); const p = this.player(o.who) ?? this.people[0]; for (const id of Array.isArray(o.sells) ? o.sells : Object.keys(o.sells ?? {})) if (this.priced(o, id) === undefined) fail(`bag.trade(): "${id}" has no price.`, `Say it here, sells: { ${id}: 20 }, or once for all: g.bag({ items: { ${id}: { price: 20 } } }).`)
    if (typeof o.buys === 'object') for (const [id, n] of Object.entries(o.buys)) { const asks = this.priced(o, id); if (asks !== undefined && n > asks) warn(`bag.trade(${o.title ? `{ title: '${o.title}' }` : ''}) sells "${id}" for ${asks} and buys it for ${n}: whoever goes to and fro would earn for nothing, so it pays ${asks}.`, `Pay less than it costs there: buys: { ${id}: ${Math.max(1, Math.floor(asks / 2))} }.`) }
    this.rich = true; const at = this.stall({ trade: { title: t`Shop`, ...o }, left: o.stock && { ...o.stock } }); return this.shows(p, this, { title: o.title ?? t`Shop`, trade: at })
  }
  /** Making things out of others, side by side with the bag: await bag.make({ title: 'Workbench', recipes: { plank: { wood: 2 } } }). */
  make(o: BenchOptions): Promise<void> { check(o, 'BenchOptions', 'bag.make'); if (!Object.keys(o.recipes ?? {}).length) fail('bag.make() has no recipes.', 'Example: bag.make({ recipes: { plank: { wood: 2 } } }).'); return this.shows(this.player(o.who) ?? this.people[0], this, { title: o.title ?? t`Workbench`, bench: this.stall({ bench: o }) }) }
  /** @internal */ _stall(i: number): Stall { return bagsOf(this.g).stalls[i] }
  private stall(s: Stall) { const l = bagsOf(this.g).stalls; l.push(s); return l.length - 1 }
  private shows(p: Player, own: Bag, side?: Side | false): Promise<void> { const { g } = this, B = bagsOf(g); if (!p?.local || p.bot || g.demo || !g.ui) return Promise.resolve(); B.open.get(p)?.close(); return new Promise((done) => { const s: BagScreen = new BagScreen(g, p, own, side || undefined, () => { if (B.open.get(p) === s) B.open.delete(p); if (side && side.bag?.lid) g.net.send('$bag', { do: 'shut', b: side.bag.index }, p); done() }); B.open.set(p, s) }) }

  // ---- prices and recipes ----
  /** @internal What it costs in a shop; undefined: it is not sold. */
  priced(o: TradeOptions, id: string): number | undefined { const s = o.sells; return Array.isArray(s) ? s.includes(id) ? this.item(id).price : undefined : s?.[id] }
  /** @internal What a shop gives for one; undefined: it does not want it. What it sells itself it never takes back for more than it asks, or it would be a fountain of money. */
  worth(o: TradeOptions, id: string): number | undefined {
    const x = this.item(id), b = o.buys, asks = this.priced(o, id), least = Math.min(asks ?? Infinity, x.price ?? Infinity); if (b === false) return undefined; if (typeof b === 'object') return b[id] === undefined ? undefined : Math.min(b[id], asks ?? Infinity)
    return least === Infinity ? undefined : Math.min(asks ?? Infinity, Math.max(1, Math.floor(least * (b ?? x.pays ?? 0.5))))
  }
  /** @internal Why a shop does not sell this to him; '' if it does. */
  denies(S: Stall, id: string): string { const price = this.priced(S.trade!, id) ?? 0; return S.left?.[id] === 0 ? t`Sold out.` /* a shop has no more of it */ : price > this.coins ? t`That is too dear.` /* somebody has not enough money for it */ : this.room(id) ? '' : t`The bag is full.` }
  /** @internal */ recipe(r: BagRecipeOptions | Record<string, number>): BagRecipeOptions { return 'needs' in r && typeof r.needs === 'object' ? r as BagRecipeOptions : { needs: r as Record<string, number> } }
  /** @internal Why it cannot be made; '' if it can. */ lacks(r: BagRecipeOptions, n = 1): string { const w = r.when?.(); if (w === false) return ' '; if (typeof w === 'string') return w; const no = Object.entries(r.needs).filter(([id, k]) => this.count(id) < k * n); return no.length ? t`Needs ${t.list(no.map(([id, k]) => `${k * n - this.count(id)} ${shown(this.item(id).label)}`))}` /* what is still missing to make something: Needs 2 planks and 1 rope */ : '' }
  /** @internal The same for a screen, which also says so where the outcome would find no room. */
  hinders(id: string, r: BagRecipeOptions): string { return this.lacks(r) || (this.room(id) + Object.entries(r.needs).reduce((n, [k, m]) => n + (this.count(k) === m ? this.item(id).stack : 0), 0) < (r.makes ?? 1) ? t`The bag is full.` : '') }

  // ---- in the engine ----
  /** @internal What somebody's screen has asked for, on every machine alike. */
  does(p: Player, w: Wish) {
    const { g } = this, { all, stalls } = bagsOf(g), S = this.slots, s = 'i' in w ? S[w.i] : null, say = (sound: string) => { if (p.local) g.ui?.sound(sound) }; switch (w.do) {
      case 'light': this.light(w.i, p.entity); return
      case 'hold': { if (!s || !this.bar) return; const free = S.findIndex((x, j) => j < this.bar && !x), to = w.i < this.bar ? w.i : free >= 0 ? free : this.at(p.entity); if (to !== w.i) { S[w.i] = S[to]; S[to] = s; this.turn++ } this.light(to, p.entity); say('ui_ok'); return }
      case 'shut': if (this.lid && this.shut) { g.tween(this.lid.rotation, { x: this.shut.x, y: this.shut.y, z: this.shut.z }, 0.3, { ease: 'in' }); g.sfx?.('chest', { at: this.o.at, volume: 0.4, pitch: 0.8 }) } return
      case 'use': if (this.use(w.i, selfOf(p))) say('ui_ok'); else say('ui_error'); return
      case 'drop': { const e = p.entity, n = Math.min(w.n ?? Infinity, s?.n ?? 0); if (!s || !e || !n) return; s.n -= n; if (!s.n) S[w.i] = null; this.changed(s.id, -n, true); this.lay(s.id, n, this.free(e), e.pos.clone().setY(e.pos.y + 1), 0, selfOf(p)); say('ui_ok'); return }
      case 'move': {
        const B = all[w.to], o = B?.slots[w.j]; if (!s || !B || B === this && w.i === w.j || w.j >= B.slots.length) return; const { stack } = this.item(s.id), n = Math.min(w.n ?? s.n, s.n)
        if (!o || o.id === s.id) { const k = Math.min(n, stack - (o?.n ?? 0)); if (k <= 0) return; if (o) o.n += k; else B.slots[w.j] = { id: s.id, n: k }; s.n -= k; if (!s.n) S[w.i] = null } else if (n === s.n) { S[w.i] = o; B.slots[w.j] = s } else return
        this.crossed(s.id, B); if (o) this.crossed(o.id, B); say('ui_ok'); return
      }
      case 'over': { const B = all[w.to]; if (!s || !B) return; const left = B.add(s.id, s.n, true); if (left === s.n) { say('ui_error'); return } if (left) s.n = left; else S[w.i] = null; this.changed(s.id, 0, true); say('ui_ok'); return }
      case 'sort': { const bar = S.slice(0, this.bar), all = S.slice(this.bar).filter((x): x is Stack => !!x).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : b.n - a.n), out: Stack[] = []; for (const x of all) { const last = out.at(-1), { stack } = this.item(x.id); if (last?.id === x.id && last.n < stack) { const k = Math.min(x.n, stack - last.n); last.n += k; if (x.n > k) out.push({ id: x.id, n: x.n - k }) } else out.push({ ...x }) } S.splice(0, S.length, ...bar, ...out, ...Array.from({ length: S.length - bar.length - out.length }, () => null)); this.turn++; say('ui_ok'); return }
      case 'buy': { const T = stalls[w.at], price = T?.trade && this.priced(T.trade, w.id), n = Math.min(w.n, T?.left?.[w.id] ?? Infinity, this.room(w.id), price ? Math.floor(this.coins / price) : Infinity); if (price === undefined || !(n > 0)) { say('ui_error'); return } this.money -= price * n; if (T.left && w.id in T.left) T.left[w.id] -= n; this.add(w.id, n, true); say('coin'); g.emit('bought', w.id, n, price * n, p); T.trade!.done?.(w.id, n, -price * n); return }
      case 'back': { const T = stalls[w.at], x = T?.back?.find((q) => q.id === w.id && q.price === w.price); if (!x || x.price > this.coins || !this.room(x.id)) { say('ui_error'); return } if (!--x.n) T.back!.splice(T.back!.indexOf(x), 1); this.money -= x.price; this.add(x.id, 1, true); say('coin'); g.emit('sold', x.id, -1, -x.price, p); T.trade!.done?.(x.id, 1, -x.price); return }
      case 'sell': { const T = stalls[w.at], pays = T?.trade && this.worth(T.trade, w.id), n = Math.min(w.n, this.count(w.id)); if (pays === undefined || !(n > 0)) { say('ui_error'); return } this.take(w.id, n); this.money += pays * n; const B = T.back ??= [], had = B.find((x) => x.id === w.id && x.price === pays); if (had) had.n += n; else B.unshift({ id: w.id, price: pays, n }); say('coin'); g.emit('sold', w.id, n, pays * n, p); T.trade!.done?.(w.id, n, pays * n); return }
      case 'make': { const T = stalls[w.at]?.bench, raw = T?.recipes[w.id]; if (!raw) return; const r = this.recipe(raw), k = r.makes ?? 1; let n = 0; while (n < w.n && !this.lacks(r)) { this.take(r.needs); if (this.room(w.id) < k) { for (const [id, m] of Object.entries(r.needs)) this.add(id, m, true); break } this.add(w.id, k, true); n++ } if (!n) { say('ui_error'); return } say('powerup'); g.emit('made', w.id, n * k, p); T!.done?.(w.id, n * k) }
    }
  }
  private crossed(id: string, to: Bag) { this.turn++; if (to !== this) { to.turn++; const { tool } = this.item(id); if (tool) to.had.add(tool); this.g.emit('bag', id, 0, to) } }
  /** @internal Takes it away, with what is in it. */ _ends() { this.gone = true; this.leave?.(); this.slots.fill(null); this.turn++ }
  /** @internal Somebody else keeps what is in it. */ _lent() { this.leave?.(); return this }
  /** @internal */ tick() {
    const { g, o } = this; if (g.clock.tick % 60 === 0) this.writes(); if (o.at || this.gone) return; for (const p of this.people) {
      const e = p.entity, i = p.input; if (!e?.alive) continue; if (!this.bar) { if (!g.filming && !g.over && g.inputs.index.has('inventory') && i.pressed('inventory') && bagOf(g, e) === this /* his, and no store beside it */) this.open(e); continue }
      if (!g.filming && !g.over) { if (i.pressed('next')) this.light(this.at(e) + 1, e); if (i.pressed('prev')) this.light(this.at(e) - 1, e); if (i.pressed('inventory')) this.open(e); if (g.inputs.index.has('item') && i.pressed('item')) this.use(this.at(e), selfOf(p)) }
      if (p.local && !p.bot && !lent.has(p) && g.inputs.index.has('item')) this.offers(p, this.held(e))
      if (o.hands !== false && e instanceof Character && !e.gun && !g.over) this.carries(e)
    }
  }
  /** What has changed goes into g.save, under the name that the game has given. */
  private writes() { const { g, o: { keep }, turn } = this; if (typeof keep !== 'string' || turn === this.kept || this.gone || g.demo || g.challenge) return; this.kept = turn; g.save[keep] = this.save() }
  /** The button under a thumb says what it does with the thing in his hand; for a tool there is none. */
  private offers(p: Player, h?: Holding) {
    const x = h?.item, use = !!(x?.use || x?.heals), key = use ? x!.id : ''; if (this.offered.get(p) === key) return; this.offered.set(p, key); this.g.inputs.button('item', { show: use, label: x?.heals ? t`Eat` /* a button, max 14 */ : undefined, icon: undefined })
  }
  /** @internal */ readonly offered = new Map<Player, string>()
  /** What the bar has lit is in his hand. */
  private carries(e: Character) {
    const h = lies(e) ? undefined /* nobody sleeps with a spade in his hand */ : this.held(e), first = eyes(e.player), key = h && h.item.hold !== false ? `${h.id}${first ? ' before his eyes' : ''}` : first ? ' ' : ''; if ((this.inHand.get(e) ?? '') === key) return
    this.inHand.set(e, key); const m = h && key.trim() ? h.model() : undefined, hold = h?.item.hold || {}, k = h?.item.tool ? 1 : m ? fit(m, 0.3) : 1; if (!first && e._fp?.on) before(e)
    if (first) { e.hold('right'); m?.scale.multiplyScalar(k); before(e, m, hold.rot) } else if (m) e.hold('right', m, { ...hold, scale: (hold.scale ?? 1) * k } as HeldOptions); else e.hold('right')
  }
  /** @internal */ save(): BagNote { return { s: this.slots.map((s) => s ? [s.id, s.n] : 0), m: this.coins, l: this.at(), h: [...this.had] } }
  /** @internal */ load(v: BagNote) { v.s?.forEach((s, i) => { if (i < this.slots.length) this.slots[i] = s ? { id: s[0], n: s[1] } : null }); if (v.m !== undefined) { this.coins = v.m; this.rich ||= v.m > 0 } for (const w of v.h ?? []) this.had.add(w); if (v.l !== undefined) for (const p of this.people) this.lit.set(p, v.l); this.turn++ }
}
/** 'carrot_seeds' as somebody would write it. */
const wordy = (id: string) => { const s = id.replace(/_/g, ' ').trim(); return s[0].toUpperCase() + s.slice(1) }
/** What a thing looks like, anew each time. */
function modelOf(g: Game, x: BagItem): Object3D | undefined {
  const m = x.model; if (m === undefined || !g.render) return undefined; if (typeof m === 'string') { const r = g.assets.model(m, `the bag's ${x.id}`).root.clone(true); for (const c of [...r.children]) if (/_lod\d$/.test(c.name)) r.remove(c); return r }
  const o = typeof m === 'function' ? m() : m; return o instanceof Sculpture ? o.copy() : o instanceof Prop ? o._made() : (o as Object3D)?.isObject3D ? o === m ? o.clone(true) : o : fail(`The bag's ${x.id} has a model that is none.`, 'Give the name of a library model, a g.model, or a function that gives one of these or a three.js object.')
}
/** Metres that somebody has to go away from what he has dropped before he takes it up again. */ const AWAY = 3.2
/** How much smaller it has to be for a hand. */
const fit = (o: Object3D, most: number) => { o.updateMatrixWorld(true); const s = _b.setFromObject(o).getSize(_v); return Math.min(1, most / Math.max(0.01, s.x, s.y, s.z)) }

export const bagPlugin: Plugin = {
  name: 'bag', order: 5,
  install(g) {
    g.bag = (o = {}) => { check(o, 'BagOptions', 'g.bag'); const b = new Bag(g, o), B = bagsOf(g); if (g.ui && !o.at && !g.demo) (B.bars ??= new Bars(g)).show(b); return b }
    addEventListener('keydown', (e) => { const d = /^Digit([1-9])$/.exec(e.code), B = known.get(g); if (!d || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !B?.all.length || g.paused || g.ui?.nav.top || (e.target as Element)?.closest?.('input,textarea') || g.inputs.actions.some((a) => a.keys.includes(e.code))) return; const p = g.player, b = bagOf(g, p?.entity) as Bag | undefined; if (b && +d[1] <= b.bar) g.net.send('$bag', { do: 'light', b: b.index, i: +d[1] - 1 }) })
  },
  sceneStart(g) {
    known.set(g, { all: [], stalls: [], open: new Map(), lying: new Set() }); shelfOf(g).of = (who) => { const l = bagsOf(g).all.filter((b) => !b.o.at && !b.gone), p = who && playerOf(who); return l.find((b) => b.o.for && b.o.for === p) ?? l.find((b) => !b.o.for) ?? (who ? undefined : l[0]) }
    g.on('controls', () => { for (const b of bagsOf(g).all) b.offered.clear() }); g.on('$bag', (p: Player, w: Wish) => { const b = bagsOf(g).all[w.b]; if (b && !b.gone && !g.over) b.does(p, w) })
  },
  sceneReady(g) { const B = bagsOf(g); B.ready = true; for (const id of shelfOf(g).guessed) if (!g.assets.has('model', id)) odd(g, id) },
  tick(g) { const { all, lying } = bagsOf(g); for (const b of all) b.tick(); for (const x of lying) if (x.by && (!x.by.alive || x.by.dist(x.e) > AWAY)) x.by = undefined },
  frame(g, dt) { const B = known.get(g); if (!B?.all.length) return; B.bars?.frame(); for (const s of B.open.values()) s.frame(dt) },
  sceneEnd(g) { const B = known.get(g); for (const s of B?.open.values() ?? []) s.close(); known.delete(g) },
}
