// What one carries, counts and uses up: flares, stones, spare batteries, bandages, or a thing of the game's own. Each has a button with its number on it, a line that explains it
// the first time somebody has one, and lies about to be picked up. The button, the refusal, tests and computer players come from g.abilities.
import type { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard } from '../core/errors'
import type { Place } from '../core/math'
import type { RecipeOptions } from '../audio/dsp'
import type { Held } from '../char/held'
import { t } from '../ui/lines'
import { casterOf, type PlayerAbility } from './ability'
import type { PickupShape } from './combat'
import type { TossOptions } from './deeds'
import { keepsOf } from './keep'
import { playerOf, selfOf } from './person'
import { CARRIED, thrown, tin, type Carried } from './supplies'
import { bandage } from './view'

export type SupplyKind = 'flare' | 'stone' | 'bottle' | 'can' | 'battery' | 'medkit'
export interface SupplyOptions {
  /** How many each player has at first. Default 3; 0 for a thing that has to be found: its button comes with the first one. */
  count?: number
  /** How many one can carry; more stay where they lie. Default 5. */
  max?: number
  /** The action whose button uses it. Default: 'flare', 'battery', 'heal' for a medkit, 'throw' for stones, bottles and cans; for your own the name you gave it. */
  action?: string
  /** What it is called, on its button and when one is found. */
  label?: string
  icon?: string
  /** What it looks like where it lies: a library model, or one of your own. The six that the engine knows have a look. */
  model?: Held
  /** What it does. at is the place where whoever uses it stands. Give back false and it is not used up. The six that the engine knows do something by themselves. */
  run?: (who: any, at: Vector3) => unknown
  /** How it flies, for what is thrown: { seconds: 40 } for a flare that burns longer, { noise: 25 }, { land: (at) => … }. */
  toss?: TossOptions
  /** Can it be used now? False, or the reason why not, which is shown. */
  when?: (who: any) => boolean | string
  /** Explains it when somebody has one for the first time, and never again: 'Salt keeps them out. Lay it down with [salt].' false for no word. */
  hint?: string | false
  /** When a computer player uses one: false for never, or (me, foes) => true. */
  bot?: false | ((me: any, foes: Entity[]) => boolean)
}
declare module '../game' {
  interface Game {
    /** Something that is carried, counted and used up, with a button and a number: const flares = g.supply('flare', { count: 3 }). Known: 'flare', 'stone', 'bottle', 'can', 'battery', 'medkit'; any other name with run. */
    supply(name: SupplyKind | (string & {}), o?: SupplyOptions): Supply
  }
}
interface Kind { label: string; icon: string; action: string; toss?: TossOptions; run?(g: Game, who: any): unknown; when?(g: Game, who: any): boolean | string; hint(button: string): string; /** Is this the moment to explain it? */ now?(g: Game, who: any): boolean; bot(g: Game, me: any, foes: Entity[]): boolean }
/** Cloth that goes round an arm, and is pulled tight. */
const CLOTH: RecipeOptions = { volume: 0.13, layers: [...[0.3, 0.62, 0.94, 1.24].map((delay, i) => ({ wave: 'noise' as const, filter: 'band' as const, cutoff: 1500 + i * 170, cutoffTo: 900, q: 0.7, delay, seconds: 0.26, attack: 0.1, fade: 2 })), { wave: 'noise', filter: 'high', cutoff: 2400, delay: 1.58, seconds: 0.1, attack: 0.01, fade: 3, volume: 1.4 }] }
/** He binds the wound. Where nothing shines, that is all there is to see. */
const binds = (g: Game, who: any) => { if (who.can?.('bind')) void who.play('bind', { upper: true }); who.reach?.(who, 'bind'); g.sfx?.(CLOTH, { at: who }); if (!g.ui?.grave) g.fx?.('heal', who, { scale: 0.7 }) }
/** Somebody comes who has not seen it yet: a noise somewhere else sends him there. */
const lure = (_: Game, me: any, foes: Entity[]) => foes.some((f) => { const d = me.dist(f); return d > 5 && d < 14 })
const KINDS: Record<SupplyKind, Kind> = { /* something one carries, on a small round button and when one is found, max 14 */
  flare: { label: t`Flare`, icon: 'flare', action: 'flare', toss: { look: 'flare' }, hint: (b) => t`[${b}] throws a flare. Where it falls there is light for a while.`, bot: (g, me) => (g.lit?.(me) ?? 1) < 0.05 },
  stone: { label: t`Stone`, icon: 'rock', action: 'throw', toss: { look: 'stone' }, hint: (b) => t`[${b}] throws a stone. Whoever hears it goes there and looks.`, bot: lure },
  bottle: { label: t`Bottle`, icon: 'bottle', action: 'throw', toss: { look: 'bottle' }, hint: (b) => t`[${b}] throws a bottle. It breaks, and whoever hears it goes there and looks.`, bot: lure },
  can: { label: t`Can`, icon: 'soda_can', action: 'throw', toss: { look: 'can' }, hint: (b) => t`[${b}] throws a can. Whoever hears it goes there and looks.`, bot: lure },
  battery: { label: t`Battery`, icon: 'battery', action: 'battery', run: (g, who) => { const l = g.torches.get(who)!; l.charge = Math.min(1, l.charge + 0.6); g.sfx?.('reload', { at: who, volume: 0.5 }) }, when: (g, who) => { const l = g.torches?.get(who); return !l ? t`You have no light` : l.charge < 0.92 || t`It is still full` /* the battery of a torch */ }, hint: (b) => t`When your light gets weak: [${b}] puts a new battery in.`, now: (g, who) => (g.torches?.get(who)?.charge ?? 1) < 0.4, bot: (g, me) => (g.torches?.get(me)?.charge ?? 1) < 0.25 },
  medkit: { label: t`Bandages`, icon: 'medkit', action: 'heal', run: (g, who) => { who.heal(40); binds(g, who) }, when: (_, who) => who.hp < who.maxHp - 1 || t`You are well`, hint: (b) => t`When you are hurt: [${b}] binds your wounds.`, now: (_, who) => who.hp < who.maxHp * 0.7, bot: (_, me) => me.hp < me.maxHp * 0.5 },
}
/** Which supply a button uses up. */ const OF = new WeakMap<PlayerAbility, Supply>()
/** Seconds before a new thing is explained: first one looks where one is. */
const LOOK = 3

/** Something the players carry, as g.supply gives it. */
export class Supply implements Carried {
  /** How many one can carry. */ max: number
  readonly label: string; readonly icon: string; /** The action of its button. */ readonly action: string
  private readonly kind?: Kind; private readonly by = new Map<Entity, PlayerAbility>()
  constructor(readonly g: Game, readonly name: string, readonly o: SupplyOptions) {
    const k = this.kind = KINDS[name as SupplyKind], where = `g.supply('${name}')`; check(o, 'SupplyOptions', where); this.max = o.max ?? 5; this.action = o.action ?? k?.action ?? name; const known = g.inputs.actions.find((a) => a.name === this.action)
    if (!k && !o.run) fail(`${where}: nothing says what it does.`, `Known are ${Object.keys(KINDS).join(', ')}. For one of your own: g.supply('${name}', { label: 'Salt', icon: 'salt', run: (who, at) => { … } }).`)
    if (!known) fail(`${where}: the game has no action called "${this.action}", so no button uses it.`, `Add it: game({ controls: ${this.action in { flare: 1, battery: 1, heal: 1, throw: 1 } ? `['${this.action}', …]` : `{ ${this.action}: { label: '${o.label ?? name}', icon: '${o.icon ?? 'package'}' } }`} }), or name another one: { action: 'item' }.`)
    if (!(this.max >= 1)) fail(`${where}: max is ${this.max}.`, 'It is how many one can carry, 1 or more.'); if (o.count !== undefined && !(o.count >= 0 && o.count <= this.max)) fail(`${where}: count is ${o.count}.`, `It is how many each player has at first: 0 to max, which is ${this.max}.`)
    this.label = o.label ?? k?.label ?? known.label; this.icon = o.icon ?? k?.icon ?? known.icon; this.join()
    keepsOf(g).put(`supply ${name}`, { get: () => [...this.kept], set: (v?: number[]) => { if (v) g.players.forEach((p, i) => { const e = selfOf(p); this.kept[i] = v[i] ?? this.kept[i]; if (e && typeof v[i] === 'number') this.has(e, v[i]) }) } }) // on another day of g.days, too
  }
  private get kept(): number[] { const all: Record<string, number[]> = this.g.state.$supply ??= {}; return all[this.name] ??= [] }
  private place(who: Entity) { return this.g.players.indexOf(playerOf(who)!) }
  /** The person: whoever is at the wheel has in his pockets what he had on foot. */
  private holder(who: Entity | undefined, what: string): Entity { const e = selfOf(who ? playerOf(who) : this.g.players[0]); if (!e) fail(`g.supply('${this.name}').${what}: ${who ? `${who.label} is no player` : 'there is no player yet'}.`, 'Only players carry supplies. Make the character first: g.character(\'explorer\', { control: true }).'); return e }
  /** How many somebody has: flares.of(hero). */
  of(who: Entity): number { return (this.by.get(who) ?? this.by.get(selfOf(playerOf(who))!))?.stock ?? 0 }
  /** How many the player at this device has, or the first one. Set it to give or take. */
  get count(): number { const e = selfOf(this.g.player) ?? selfOf(this.g.players[0]); return e ? this.of(e) : 0 }
  set count(n: number) { this.put(this.holder(undefined, 'count'), n) }
  /** Gives somebody some, the first player if nobody is named. Gives back how many there was room for. */
  give(n = 1, who?: Entity): number { const e = this.holder(who, 'give'), was = this.of(e); this.put(e, was + n); return this.of(e) - was }
  /** Uses one now, by code. False if there is none, or it cannot be used now. */
  use(who?: Entity): boolean { return this.by.get(this.holder(who, 'use'))?.use() ?? false }
  /** So many lie at a place, for whoever comes: flares.drop(level.at(4, 2), 2). */
  drop(at: Place, n = 1): Entity { const { g, o, name } = this, known = !o.model && name in KINDS; return g.pickup({ pos: at, ...(known ? { shape: name as PickupShape, amount: n } : { model: o.model ?? tin(g, this.icon), when: (w: Entity) => this.of(w) < this.max, get: (w: Entity) => { this.give(n, w); (g.players[this.place(w)]?.hud ?? g.hud)?.toast(this.label, { icon: this.icon, kind: 'good' }) } }) }) }
  private put(e: Entity, n: number) { const a = this.by.get(e); if (!a) return; a.stock = Math.max(0, Math.min(this.max, Math.round(n))); a.left = Infinity; if (a.stock) { a.on = true; this.explain(e) } this.write(e) }
  private write(e: Entity) { const i = this.place(e); if (i >= 0) this.kept[i] = this.of(e) }
  private told = new Set<Entity>(); private get say() { return this.o.hint ?? this.kind?.hint(this.action) } private get once() { return `supply ${this.name}` }
  /** Whoever has done it by themselves need not be told how. */
  private did(e: Entity) { const { g, say } = this, p = g.players[this.place(e)]; if (say && p && !p.bot && p.local) { this.told.add(e); (p.hud ?? g.hud)?.known(say, this.once) } }
  /** What it is good for, the first time. */
  private explain(e: Entity) {
    const { g, o, kind } = this, p = g.players[this.place(e)], { say } = this; if (this.told.has(e) || !say || !p || p.bot || !p.local) return; this.told.add(e); const from = g.time
    void (p.hud ?? g.hud)?.hint(say, { icon: this.icon, once: this.once, when: () => g.time - from > LOOK && this.of(e) > 0 && (o.hint !== undefined || kind?.now?.(g, e) !== false) })
  }
  /** @internal What it looks like in the air. */ get flies() { return this.o.run ? undefined : this.kind?.toss?.look }
  /** @internal Whoever plays now has them at hand. */
  join() {
    const { g, o, kind } = this; for (const p of g.players) {
      const e = selfOf(p); if (!e || this.by.has(e) || !e.alive) continue; const had = casterOf(p)?.list.get(this.action); if (had && OF.get(had) !== this) fail(`g.supply('${this.name}'): the button of "${this.action}" is taken by ${OF.get(had)?.name ?? 'an ability'}.`, `Give this one a button of its own: controls: { ${this.name}: { label: '${this.label}' } } and g.supply('${this.name}', { action: '${this.name}' }).`)
      const run = () => { const at = e.place, done = o.run ? guard(`g.supply('${this.name}') run`, () => o.run!(e, at)) : kind!.toss ? g.toss(e as any, { ...kind!.toss, ...o.toss }) : kind!.run!(g, e); if (done === false) a.stock++; else this.did(e); this.write(e) }
      const a = g.abilities(e, { [this.action]: { stock: this.max, every: Infinity, icon: this.icon, label: this.label, spent: t`None left` /* somebody asks for a flare, a stone, a battery and has none */, when: () => o.when ? o.when(e) : kind?.when?.(g, e) ?? true, run, bot: o.bot === false ? false : (me: any, foes: Entity[]) => o.bot ? (o.bot as (m: any, f: Entity[]) => boolean)(me, foes) : !!kind && g.time - this.thought > 9 && kind.bot(g, me, foes) && (this.thought = g.time) > 0 } })[this.action]
      OF.set(a, this); a.on = false; this.by.set(e, a); this.put(e, this.kept[g.players.indexOf(p)] ?? o.count ?? 3)
    }
    for (const e of this.by.keys()) if (!g.entities.includes(e)) this.by.delete(e)
  }
  private thought = -9
  /** @internal Back at a checkpoint: see point.ts. */ has(who: Entity, n: number) { this.join(); this.put(who, n) }
}
export const supplyPlugin: Plugin = {
  name: 'supply', order: 4,
  install(g) {
    CARRIED.set(g, new Map()); g.supply = (name, o = {}) => { const all = CARRIED.get(g)!; if (all.has(name)) fail(`g.supply('${name}') has been called before.`, `Keep what it gave you: const ${/^\w+$/.test(name) ? name : 'it'}s = g.supply('${name}'), then .give(2), .count, .drop(place).`); const s = new Supply(g, name, o); all.set(name, s); return s }
  },
  sceneStart(g) { CARRIED.get(g)!.clear() },
  // The first one that is thrown must not come late.
  sceneReady(g) { const all = [...CARRIED.get(g)!.values()] as Supply[], looks = all.flatMap((s) => s.flies ?? []), binds = all.some((s) => s.name === 'medkit'); if (looks.length || binds) void g.prepare(() => [...looks.map(thrown), ...(binds ? [bandage()] : [])]) },
  tick(g) { const all = CARRIED.get(g)!; if (all.size && g.clock.tick % 6 === 0) for (const s of all.values()) (s as Supply).join() },
}
