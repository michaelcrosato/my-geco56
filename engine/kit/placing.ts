// Setting things down: fences, lamps, furniture, paths. One sees beforehand where a thing will stand and whether it may, and if not, why. It
// turns, joins up with others of its kind, leans on walls and stands on tables, can be taken up again, and the last step can be taken back.
import { Box3, Vector3, type BufferAttribute, type Mesh, type Object3D } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import { check, fail, guard, pickNamed, suggest } from '../core/errors'
import { toVec, wrapAngle, type Place, type Tint } from '../core/math'
import type { Player } from '../input/input'
import { lyingOn } from '../char/motion/sets/seats'
import { lent, rests } from '../input/rests'
import type { Lamp } from '../render/renderer'
import { Sculpture } from '../render/sculpt'
import { say, t } from '../ui/lines'
import type { Prop } from '../world/props'
import type { Bag } from './bag'
import { bagOf, learn, noShelf, type BagNote } from './bag/of'
import { Frame } from './frame'
import { noHours } from './days/hours'
import { keepsOf, noKeeps } from './keep'
import { playerOf } from './person'
import { Ghost } from './placing/ghost'
import { coverModel, READY_NAMES, readyModel, readyOf, type ReadyThing } from './placing/ready'
import { Rafts } from './placing/raft'
import { noSpared } from './placing/spare'
import { covers, turned, whereTo, type Kind, type On, type Site, type Spot } from './placing/where'

export type { ReadyThing } from './placing/ready'
export interface PlaceKindOptions {
  /** One of the ready things, with its looks and ways: fence gate lamp lantern path bench table stool bed chest shelf picture rug pot scarecrow deck. Default: the key, if it is one of these. */ like?: ReadyThing
  label?: string; /** One line about it. */ text?: string; icon?: string
  /** What it looks like, its front along +Z: a library name, a g.model, or a function that gives one of these. */ model?: string | Sculpture | (() => string | Sculpture | Object3D)
  /** Where it may stand: 'floor' (default), 'table' (on what has top: true), 'wall', 'water' (a raft, a jetty), or several. */ on?: On | On[]
  /** Other things may stand on it. */ top?: boolean
  /** One walks on it, and other things stand on it as on the ground: a path, a rug, the deck of a raft. */ flat?: boolean
  /** What stands on water rides on its waves, as one piece with all that touches it: a raft. Default true; false: a jetty on posts. */ floats?: boolean
  /** Metres from end to end of something that joins up with others of its kind: a fence. */ joins?: number
  /** Metres of a grid that it keeps to. */ snap?: number
  /** Radians that one press turns it. Default an eighth of a round, a quarter for what joins or snaps. */ turn?: number
  /** With the button held one goes on setting them down: a path. What joins up does so by itself. */ again?: boolean
  /** Price in a shop, or on the spot where there is no bag. */ cost?: number
  /** How many there may be. */ most?: number
  /** It burns when it is dark: true, or the colour of its light. It comes from its part lamp. */ lamp?: boolean | Tint
  /** One sits on it. */ seat?: boolean
  /** One sleeps in it: g.days knows it as a bed. */ bed?: boolean
  /** It is a chest with so many slots, for whoever has a bag. */ slots?: number
  /** Name of a part that swings open for whoever uses it, and lets him through. */ opens?: string
  /** Nobody walks through it. Default true, except for a flat thing on the ground and what hangs on a wall. */ solid?: boolean
  /** Runs whenever one of them is there, set down or loaded: for what it does. (thing) => g.use(thing.e, …) */ made?: (thing: PlacedThing) => void
}
export interface PlacingOptions {
  /** What can be set down: names of ready things, or a table: { lamp: true, throne: { model: throne, seat: true, cost: 200 } }. Default: all that are ready. */ kinds?: ReadyThing[] | Record<string, PlaceKindOptions | true>
  /** Only within so many metres of a place: { at: [0, 0], r: 12 }, or a function that says yes, or why not: (at) => at.x < 9 || 'Not on their land.' */ area?: { at: Place; r: number } | ((at: Vector3, kind: string) => boolean | string)
  /** How far before him somebody can set a thing down, in metres. Default 3.2. */ reach?: number
  /** Set false and things do not come out of the bag, though there is one. */ bag?: boolean
  /** Runs after each time something was set down or taken up. */ done?: (what: 'put' | 'take', thing: PlacedThing, who?: Entity) => void
}
declare module '../game' {
  interface Game {
    /** Furniture, fences, lamps, paths and rafts that players set down themselves, with an honest preview, taking up and undo: const home = g.placing(); sixteen things are ready. What is in the hand out of a g.bag is set down with the item button; home.choose() opens a catalogue. */
    placing(o?: PlacingOptions): Placing
  }
}
/** Something that was set down. */
export interface PlacedThing {
  readonly kind: string; readonly e: Entity; /** The place it was given. On a raft the waves lift it: e.pos is where it is just now. */ readonly pos: Vector3; readonly yaw: number
  /** What it stands on, if that was set down as well. */ on?: PlacedThing
  /** What lies in it, if it is a chest. */ bag?: Bag
  /** @internal */ lamp?: Lamp; /** @internal Where its light is, seen from it. */ shines?: Vector3; /** @internal Lets the grass grow again. */ grass?: () => void; /** @internal The blanket over whoever sleeps there. */ cover?: Object3D
}
/** One thing done, as it is taken back: where it stood before, or stands now. */
interface Step { did: 'put' | 'take' | 'move'; kind: string; pos: Vector3; yaw: number; who?: Player; bag?: BagNote; paid?: number; /** Where it went. */ to?: Vector3 }
interface Hand {
  /** What he is about to set down, the steps it has been turned, and where it would stand. */ kind?: Kind; turn: number; spot?: Spot
  /** It stood elsewhere before. */ from?: { pos: Vector3; yaw: number; bag?: BagNote }
  /** He looks for things to take up, and this is the one. */ arranges: boolean; over?: PlacedThing; mark?: Entity
  /** Where the last one was set down, that one, and whether he still holds the button. */ last?: string; set?: PlacedThing; goes: boolean; /** When that was. */ did?: number; ghost?: Ghost; told?: string
}
const _b = new Box3(), _v = new Vector3(), at4 = (p: Vector3) => `${Math.round(p.x * 4)},${Math.round(p.z * 4)}`, round = (n: number) => Math.round(n * 1000) / 1000
/** Seconds after which a held button sets down one after the other; for which the last step can be taken back though nothing is in the hand any more. */ const HELD = 0.2, REGRETS = 15

export class Placing {
  /** All that was set down. */ readonly things: PlacedThing[] = []
  private readonly kinds = new Map<string, Kind>(); private readonly hands = new Map<Player, Hand>(); private readonly steps: Step[] = []; private readonly site: Site; private readonly rafts: Rafts
  constructor(readonly g: Game, readonly o: PlacingOptions) {
    Frame.ahead(g); const { things } = this, kind = (x: PlacedThing) => this.kinds.get(x.kind)!; this.rafts = new Rafts(g, things, kind); this.site = { g, things, kind, rafts: this.rafts, reach: o.reach ?? 3.2, area: o.area, count: (k) => this.count(k) }
    const said: [string, PlaceKindOptions][] = !o.kinds ? READY_NAMES.map((n) => [n, {}]) : Array.isArray(o.kinds) ? o.kinds.map((n) => [n, {}]) : Object.entries(o.kinds).map(([k, v]) => [k, v === true ? {} : v]); for (const [id, k] of said) this.kinds.set(id, this.read(id, k))
    learn(g, Object.fromEntries([...this.kinds.values()].map((k) => [k.id, { label: k.label, text: k.text, price: k.cost, stands: o.bag !== false, ...(k.icon ? { icon: k.icon } : {}), model: () => this.look(k) }])))
    g.on('controls', () => { for (const h of this.hands.values()) h.told = undefined /* new buttons do not know yet what they are for */ })
    g.on('leave', (p: Player) => { const h = this.hands.get(p); if (h) { this.lets(h); this.empties(h) } }) // whoever goes out of an online game takes no chest of the others along
    // What somebody has taken up to stand it elsewhere is kept where it stood, with all that lies in it: until it is set down it is nowhere else.
    keepsOf(g).put('placed', { get: () => [...things.map((x) => [x.kind, x.pos, x.yaw, x.bag?.save()] as const), ...[...this.hands.values()].flatMap(({ kind: k, from: f }) => k && f ? [[k.id, f.pos, f.yaw, f.bag] as const] : [])].map(([id, p, yaw, bag]) => [id, ...p.toArray().map(round), round(yaw), bag ?? 0]), set: (v?: [string, number, number, number, number, BagNote | 0][]) => {
      if (!v) return; for (const x of [...things]) this.away(x); this.steps.length = 0; for (const h of this.hands.values()) this.empties(h); for (const [id, x, y, z, yaw, bag] of v) if (this.kinds.has(id)) { const T = this.make(this.kinds.get(id)!, new Vector3(x, y, z), yaw); if (bag) T.bag?.load(bag) }
    } })
  }
  private read(id: string, o: PlaceKindOptions): Kind {
    const where = `g.placing kinds.${id}`; check(o, 'PlaceKindOptions', where); const like = o.like ?? (READY_NAMES.includes(id as ReadyThing) && !o.model ? id as ReadyThing : undefined)
    if (!like && !o.model) fail(`g.placing(): there is no ready thing called "${id}".`, `${suggest(id, READY_NAMES)} Or say what it looks like: ${id}: { model: 'barrel' }.`.trim()); if (like) pickNamed(Object.fromEntries(READY_NAMES.map((n) => [n, 1])), like, 'thing', where)
    if (typeof o.model === 'string') this.g.assets.need('model', o.model, `${where}.model`); const r = like ? readyOf(like) : undefined, k: Kind = { ...r, ...o, id, like, label: o.label ?? (r ? say(r.label) : id[0].toUpperCase() + id.slice(1).replace(/_/g, ' ')), where: [o.on ?? r?.on ?? 'floor'].flat(), size: new Vector3(1, 1, 1), mid: new Vector3(), feet: new Box3(new Vector3(-0.5, 0, -0.5), new Vector3(0.5, 0, 0.5)) }
    k.floats ??= k.where.includes('water'); k.solid ??= k.where.includes('water') || !k.flat && !k.where.includes('wall'); if (this.g.render) { const m = this.look(k); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.updateMatrixWorld(true); _b.setFromObject(m); _b.getSize(k.size); _b.getCenter(k.mid); feetOf(m, _b.min.y + Math.max(0.06, k.size.y * 0.04), k.feet); const lamp = m.getObjectByName('lamp'); k.flame = lamp ? lamp.getWorldPosition(new Vector3()) : k.mid.clone().setY(k.size.y * 0.85) } return k
  }
  private modelOf(k: Kind): string | Sculpture | Object3D { const m = k.model; return m === undefined ? readyModel(this.g, k.like!) : typeof m === 'function' ? m() : m }
  /** What a kind looks like, anew each time. burns: a lamp shows its flame. */
  private look(k: Kind, burns = true): Object3D {
    const m = this.modelOf(k), o = typeof m === 'string' ? this.g.assets.model(m, `g.placing ${k.id}`).root.clone(true) : m instanceof Sculpture ? m.copy() : m; if (typeof m === 'string') for (const c of [...o.children]) if (/_lod\d$/.test(c.name)) o.remove(c); lit(o, burns); return o
  }
  private kindOf(id: string, where: string): Kind { return this.kinds.get(id) ?? fail(`${where}: there is no thing called "${id}" here.`, suggest(id, this.kinds.keys()) || `There are: ${[...this.kinds.keys()].join(', ')}.`) }

  // ---- by code ----
  /** Sets something down, whatever is there: home.put('bed', [4, 2], { yaw: 1.6 }). For what stands there at the start. */
  put(kind: string, at: Place, o: { yaw?: number } = {}): PlacedThing { const k = this.kindOf(kind, 'placing.put()'); return this.make(k, toVec(at, new Vector3(), (x, z) => k.where.includes('water') && this.g.water.depth(x, z) > 0.1 ? this.rafts.still(x, z) : this.g.groundAt(x, z) - (this.rafts.lift(x, z) ?? 0), 'placing.put at'), o.yaw ?? 0) }
  /** Takes something away for good. */
  remove(x: PlacedThing | Entity) { const T = x instanceof Entity ? this.of(x) : x; if (T) this.away(T) }
  /** The thing that an entity is. */ of(e: Entity): PlacedThing | undefined { return this.things.find((x) => x.e === e) }
  /** How many there are of a kind, or in all. */ count(kind?: string) { return kind ? this.things.filter((x) => x.kind === kind).length : this.things.length }
  /** Gives somebody a thing to set down; null: nothing. With a bag, what is lit in its bar is in his hand by itself. */
  hold(kind: string | null, who?: Entity) { const h = this.hand(this.player(who)); this.lets(h); h.kind = kind === null ? undefined : this.kindOf(kind, 'placing.hold()'); h.turn = 0; h.arranges = false }
  /** Opens a catalogue: what is chosen is in the hand. */
  async choose(who?: Entity): Promise<string | null> {
    const { g } = this, p = this.player(who), money = this.purse(p.entity), alone = g.players.filter((q) => !q.bot).length < 2; const id = await g.menu({
      title: t`Set up` /* over a catalogue of furniture */, player: alone ? undefined : p, ...(money === undefined ? {} : { money }), items: [...this.kinds.values()].filter((k) => g.water.all.length || k.where.some((w) => w !== 'water') /* no raft where there is no water */).map((k) => ({ id: k.id, label: k.label, text: k.text, model: () => this.look(k), ...(money === undefined ? {} : { cost: k.cost }) })),
    }); if (id) this.hold(id, p.entity); return id
  }
  /** Lets somebody take up and move what stands there, or ends that. */
  arrange(on = true, who?: Entity) { const h = this.hand(this.player(who)); this.lets(h); h.kind = undefined; h.arranges = on }
  /** Takes back the last thing somebody did here. False: there is none. */
  undo(who?: Entity): boolean {
    const { g, steps } = this, p = this.player(who), i = steps.findLastIndex((x) => x.who === p); if (i < 0) return false; const bag = this.fromBag ? bagOf(g, p.entity) : undefined; if (bag && steps[i].did === 'put' && !bag.room(steps[i].kind)) { this.no(p, t`The bag is full.`); return true } const [s] = steps.splice(i, 1), k = this.kinds.get(s.kind)!, T = this.things.find((x) => x.kind === s.kind && x.pos.distanceTo(s.to ?? s.pos) < 0.05)
    if (s.did === 'take') { if (bag && !bag.take(s.kind)) return false; const N = this.make(k, s.pos, s.yaw); if (s.bag) N.bag?.load(s.bag) }
    else if (T) { const was = T.bag?.save(); this.away(T); if (s.did === 'move') { const N = this.make(k, s.pos, s.yaw); if (was) N.bag?.load(was) } else if (bag) bag.add(s.kind, 1); else this.pays(p.entity, -(s.paid ?? 0)) }
    g.sfx?.('whoosh', { volume: 0.4 }); return true
  }

  // ---- what stands there ----
  private make(k: Kind, pos: Vector3, yaw: number): PlacedThing {
    const { g } = this, m = this.modelOf(k), o = { pos: pos.toArray() as [number, number, number], rot: yaw, tag: ['placed', k.id], body: k.solid ? 'static' as const : 'none' as const }, e: Entity = typeof m === 'string' ? g.prop(m, o) : m instanceof Sculpture ? m.put(o) : g.add(m, o)
    const T: PlacedThing = { kind: k.id, e, pos: pos.clone(), yaw, on: this.under(pos) }; this.things.push(T); e.name = k.label; if (!T.on && (k.flat || k.solid && !k.joins && k.size.x * k.size.z > 0.25)) T.grass = this.mows(k, pos, yaw)
    if (k.lamp) this.wires(T, k); if (k.bed) { e.data.$bed = true; g.emit('$bed', e) } const uses = g.inputs.index.has('interact'); if (k.seat && uses) g.use(e, { label: t`Sit` /* on a bench, max 14 */, how: 'sit', prefer: -0.5, run: () => {} })
    if (k.slots && uses) T.bag = g.bag({ at: e, slots: k.slots, label: k.label })._lent(); if (k.opens && uses) this.hinges(T, k); if (k.made) guard(`g.placing ${k.id}: made`, () => k.made!(T)); return T
  }
  /** Its light comes from its part lamp, or from its upper end. */
  private wires(T: PlacedThing, k: Kind) {
    const { x: fx, y, z: fz } = k.flame ?? k.mid, [x, z] = turned(fx, fz, T.yaw); lit(T.e.object, false)
    T.shines = new Vector3(fx, y, fz); T.lamp = this.g.light({ pos: [T.pos.x + x, T.pos.y + y, T.pos.z + z], color: k.lamp === true ? '#ffc27a' : k.lamp as Tint, power: Math.min(1.1, 0.35 + y * 0.35), range: Math.min(8, 4.5 + y * 1.7), glow: true }); T.lamp.enabled = false
  }
  /** Part of it swings open for whoever uses it, and then he can go through. */
  private hinges(T: PlacedThing, k: Kind) {
    const { g } = this, e = T.e as Prop, shape = { body: 'static', shape: 'box' } as const; e.how ??= { hinge: { part: k.opens, axis: 'y', open: 1.75 } }
    g.use(e, { label: t`Open`, prefer: -0.3, how: false, run: () => { if (e.isOpen) { void e.close(); if (k.solid) g.physics.add(e, shape) } else { void e.open(); e.body?.remove() } } })
  }
  /** No blade of grass stands through a bed or a path. */
  private mows(k: Kind, pos: Vector3, yaw: number) {
    const nx = Math.ceil(k.size.x / 0.5), nz = Math.ceil(k.size.z / 0.5), at: { x: number; z: number }[] = []; for (let i = 0; i < nx * nz; i++) { const [x, z] = turned(k.mid.x + ((i % nx + 0.5) / nx - 0.5) * k.size.x, k.mid.z + ((Math.floor(i / nx) + 0.5) / nz - 0.5) * k.size.z, yaw); at.push({ x: pos.x + x, z: pos.z + z }) }
    return (this.g as { land?: { bare?(places: Iterable<{ x: number; z: number }>, half: number): () => void } }).land?.bare?.(at, 0.25)
  }
  private away(T: PlacedThing) { const i = this.things.indexOf(T); if (i < 0) return; this.things.splice(i, 1); T.lamp?.remove(); T.bag?._ends(); T.grass?.(); if (T.e.alive) T.e.remove(); for (const x of this.things) if (x.on === T) x.on = undefined }
  /** What was set down before and has its top right under a place. */
  private under(p: Vector3): PlacedThing | undefined { return this.things.find((x) => { const k = this.kinds.get(x.kind)!; return k.top && Math.abs(x.pos.y + k.mid.y + k.size.y / 2 - p.y) < 0.1 && covers(k, x, p.x, p.z, 0.02) }) }

  // ---- the hands of whoever does it ----
  private player(who?: Entity): Player { return (who && playerOf(who)) ?? this.g.players[0] }
  private hand(p: Player): Hand { let h = this.hands.get(p); if (!h) this.hands.set(p, h = { turn: 0, arranges: false, goes: false }); return h }
  /** Do things come out of a bag, and go back into it? */
  private get fromBag() { return this.o.bag !== false && !!bagOf(this.g) }
  private purse(who?: Entity): number | undefined { const b = bagOf(this.g, who) as Bag | undefined, { coins } = this.g.state; return b?.rich ? b.money : typeof coins === 'number' ? coins : undefined }
  private pays(who: Entity | undefined, n: number) { const b = bagOf(this.g, who) as Bag | undefined, { state } = this.g; if (b?.rich) b.money -= n; else if (typeof state.coins === 'number') state.coins -= n }
  /** He is at nothing any more. */
  private empties(h: Hand) { h.kind = h.from = h.spot = h.over = undefined; h.arranges = false }
  /** A thing on its way goes back where it was. */
  private lets(h: Hand) { const { kind, from } = h; h.from = undefined; if (kind && from) { const T = this.make(kind, from.pos, from.yaw); if (from.bag) T.bag?.load(from.bag) } }
  private no(p: Player, why: string) { if (!p.local) return; this.g.ui?.sound('ui_error'); p.hud?.toast(why, { icon: 'warning', kind: 'warn' }) }

  /** @internal */ tick(dt: number) {
    this.rafts.tick(dt); const { g } = this, dark = (g.sky?.now.dark ?? 0) > 0.35; for (const x of [...this.things]) if (!x.e.alive) this.away(x); else if (x.lamp && x.lamp.enabled !== dark) { x.lamp.enabled = dark; lit(x.e.object, dark) }
    for (const p of g.players) { const e = p.entity as (Entity & { steers?: boolean }) | undefined; if (e?.alive && !e.parent && !g.over && !g.filming && e.steers !== false) this.works(p, e); else { const h = this.hands.get(p); if (h) h.spot = h.over = undefined } }
  }
  private works(p: Player, e: Entity) {
    const { g } = this, i = p.input, has = (a: string) => g.inputs.index.has(a), press = has('place') ? 'place' : 'item', hits = (a: string) => has(a) && i.pressed(a), h = this.hand(p), bag = this.fromBag ? bagOf(g, e) as Bag : undefined, held = bag?.held(e)
    if (bag && !h.from) { const k = held && this.kinds.get(held.id); if (k !== h.kind) { h.kind = k; h.turn = 0; if (k) h.arranges = false } } if (hits('undo') && this.regrets(p, h) && !this.undo(e)) this.no(p, t`There is nothing to take back.`)
    const eats = !!held && !h.kind && !!(held.item.use || held.item.heals), k = h.kind; if (k) {
      if (hits('rotate') || has('rotate') && i.down('rotate') && i.held('rotate') > 0.45 && g.clock.tick % 10 === 0) { h.turn++; if (p.local) g.ui?.sound('ui_move') }
      if (hits('cancel')) { this.lets(h); h.kind = h.spot = undefined; bag?.light(bag.at(e) + 1, e) } else {
        h.goes = i.down(press) && i.held(press) > HELD; const s = h.spot = whereTo(this.site, k, p, h.turn, h.goes ? h.set : undefined), on = h.goes && (k.again || s.joined) && h.last !== at4(s.pos); if (s.why) { if (hits(press)) this.no(p, s.why) } else if (hits(press) || on) this.sets(p, h, k, s)
      }
    } else {
      h.spot = undefined; if (h.arranges ? hits(press) || hits('cancel') : hits(press) && !eats && this.before(e, i.view ? i.yaw : e.yaw)) { h.arranges = !h.arranges; if (p.local) g.ui?.sound('ui_ok') } h.over = h.arranges ? this.before(e, i.view ? i.yaw : e.yaw) : undefined; if (h.arranges) this.marks(p, h, e)
    }
    if (p.local && !p.bot) this.says(p, h, press, eats)
  }
  /** Can he take back what he did? While he is at it, and a while after the last piece has left his hand. */
  private regrets(p: Player, h: Hand) { return !!h.kind || h.arranges || this.g.time - (h.did ?? -1e9) < REGRETS && this.steps.some((s) => s.who === p) }
  /** What his buttons do now, on the display and under his thumb. */
  private says(p: Player, h: Hand, press: string, eats: boolean) {
    const { g } = this, { inputs: I } = g, { arranges } = h, set = !!h.kind, busy = set || arranges, near = !busy && !eats && !!this.before(p.entity!, p.entity!.yaw), back = this.regrets(p, h) && this.steps.some((s) => s.who === p), thumb = I.devices.kind(p) === 'touch', other = !!p.data.$use, bag = this.fromBag
    const key = [set, arranges, near, eats, back, thumb, other].map(Number).join(''); if (key === h.told) return; const spoke = h.told?.[0] === '1' || h.told?.[1] === '1'; h.told = key; if (busy || near) lent.add(p); else lent.delete(p)
    rests.set(p, [...(back ? [] : ['undo']), ...(busy ? ['roll', 'crouch', 'next', 'prev', ...(set ? [] : ['rotate']), ...(bag && set ? ['cancel'] : [])] : ['rotate', 'cancel', ...(near || eats ? [] : [press])])])
    if (busy || near) I.button(press, { show: true, label: set ? t`Set down` /* a button, max 14 */ : arranges ? t`Done` /* a button, max 14 */ : t`Move` /* a button: take up furniture and set it down elsewhere, max 14 */, icon: busy ? 'check' : 'hand', glow: set }); if (set && I.index.has('rotate')) I.button('rotate', { label: t`Turn` /* a button: turns furniture round, max 14 */ })
    const label = !set ? t`Done` : thumb || !I.index.has('rotate') ? t`Set down` : `${t`Set down`}  [rotate] ${t`Turn`}`; p.hud?.also(busy && other ? label : null, press); if (busy && !other) g.emit('usable', p, { entity: p.entity, label, action: press }); else if (spoke && !other) g.emit('usable', p, null)
  }
  /** The thing that he looks at. */
  private before(e: Entity, yaw: number): PlacedThing | undefined {
    let best: PlacedThing | undefined, least = 2.6; const x1 = e.pos.x + Math.sin(yaw), z1 = e.pos.z + Math.cos(yaw); for (const x of this.things) {
      const dx = x.pos.x - e.pos.x, dz = x.pos.z - e.pos.z, k = this.kinds.get(x.kind)!, off = Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)), far = covers(k, x, x1, z1, 0.1) ? 0 : Math.hypot(dx, dz) - Math.min(k.size.x, k.size.z) / 2; if (Math.abs(x.pos.y - e.pos.y) > 2.6 || far > 0 && off > 0.9) continue
      const s = far + off * 0.8 + (k.flat ? 0.6 : 0) - (x.on ? 0.5 : 0); if (s < least) { least = s; best = x }
    } return best
  }
  /** While he arranges, the button for using things takes up the one before him, whatever else it can do. */
  private marks(p: Player, h: Hand, e: Entity) {
    const { g } = this; if (!h.mark && g.inputs.index.has('interact')) { h.mark = new Entity(g, { tag: 'placing', data: { $size: [0.6, 0.6, 0.6] } }); g.use(h.mark, { label: t`Take up` /* a button: a thing that is to stand elsewhere, max 14 */, r: 4, prefer: 9, how: false, when: (who) => who === p.entity && h.arranges && !!h.over, run: () => { if (h.over) this.takes(p, h, h.over) } }) }
    if (h.mark && h.over) h.mark.pos.copy(h.over.pos).setY(e.pos.y)
  }
  private sets(p: Player, h: Hand, k: Kind, s: Spot) {
    const { g, steps } = this, e = p.entity, bag = this.fromBag ? bagOf(g, e) : undefined, { from } = h; let paid = 0
    if (!from) { if (bag) { if (!bag.take(k.id)) return } else { const money = this.purse(e); if (money !== undefined && k.cost) { if (money < k.cost) return this.no(p, t`That costs ${k.cost}.`); this.pays(e, paid = k.cost) } } }
    const T = h.set = this.make(k, s.pos, s.yaw); h.last = at4(s.pos); h.did = g.time; if (from) { if (from.bag) T.bag?.load(from.bag); h.from = h.kind = undefined; h.arranges = true; steps.push({ did: 'move', kind: k.id, pos: from.pos, yaw: from.yaw, to: T.pos, who: p }) } else steps.push({ did: 'put', kind: k.id, pos: T.pos, yaw: T.yaw, paid, who: p })
    if (steps.length > 60) steps.shift(); if (k.floats && T.pos.y === this.rafts.still(T.pos.x, T.pos.z)) g.water.splash(s.pos, 0.6); else { g.fx?.('land', s.pos, { scale: 0.7 }); g.sfx?.(k.flat ? 'impact_stone' : 'impact_wood', { at: T.e, volume: 0.5 }) } g.emit('placed', T, e); if (this.o.done) guard('g.placing done', () => this.o.done!('put', T, e))
  }
  private takes(p: Player, h: Hand, T: PlacedThing) {
    const { g } = this, k = this.kinds.get(T.kind)!, bag = this.fromBag ? bagOf(g, p.entity) as Bag : undefined, { pos, yaw } = T; if (bag && T.bag?.slots.some(Boolean)) return this.no(p, t`Empty it first.` /* a chest that is to be taken up */); if (this.things.some((x) => x.on === T || k.floats && !this.kinds.get(x.kind)!.floats && covers(k, T, x.pos.x, x.pos.z, 0.02))) return this.no(p, t`Something stands on it.`); if (k.floats && covers(k, T, p.entity!.pos.x, p.entity!.pos.z, 0.1)) return this.no(p, t`You stand there yourself.`); if (bag && !bag.room(k.id)) return this.no(p, t`The bag is full.`)
    const was = T.bag?.save(); this.away(T); h.over = undefined; h.did = g.time; if (bag) { bag.add(k.id, 1); this.steps.push({ did: 'take', kind: k.id, pos, yaw, bag: was, who: p }) } else { h.kind = k; h.from = { pos, yaw, bag: was }; h.turn = 0; h.arranges = false }
    g.sfx?.('pickup', { at: pos }); g.emit('taken', T, p.entity); if (this.o.done) guard('g.placing done', () => this.o.done!('take', T, p.entity))
  }
  /** Whoever sleeps in a bed has its blanket over him, which rises and falls with his breath. */
  private covers(T: PlacedThing) {
    const flat = T.e.object.getObjectByName('blanket'), who = flat && lyingOn(T.e); if (!flat || !who && !T.cover) return; if (!T.cover) { T.cover = coverModel(this.g).copy(); T.cover.position.y = 0.5; T.e.object.add(T.cover) }
    T.cover.visible = !!who; flat.visible = !who; if (who) T.cover.scale.y = (0.4 + 0.6 * ((who as { height?: number }).height ?? 1.78) / 1.78) * (1 + 0.035 * Math.sin(this.g.time * 1.5))
  }
  /** @internal */ frame(dt: number) {
    for (const T of this.things) if (T.e.data.$bed) this.covers(T)
    for (const [p, h] of this.hands) { if (!p.local || p.bot) continue; const rests = !!h.spot?.why && at4(h.spot.pos) === h.last /* until he moves on from where he has just set one down */; (h.ghost ??= new Ghost(this.g, (k) => this.look(k, false))).shows(dt, h.kind ?? (h.over && this.kinds.get(h.over.kind)), rests ? undefined : h.kind && h.spot, h.over) }
  }
  /** @internal */ end() { for (const [p, h] of this.hands) { h.ghost?.end(); rests.delete(p); lent.delete(p); p.hud?.also(null) } }
}
/** The rectangle of what touches the ground, seen from its origin. */
function feetOf(o: Object3D, low: number, out: Box3) {
  out.makeEmpty(); o.traverse((n) => { const p = (n as Mesh).isMesh && (n as Mesh).geometry.getAttribute('position'); if (p) for (let i = 0; i < p.count; i++) if (_v.fromBufferAttribute(p as BufferAttribute, i).applyMatrix4(n.matrixWorld).y < low) out.expandByPoint(_v) }); if (out.isEmpty()) out.expandByPoint(_v.set(0, 0, 0))
}
/** A lamp that is ready shows its flame, or its cold glass. */
function lit(o: Object3D, on: boolean) { const cold = o.getObjectByName('unlit'), lamp = o.getObjectByName('lamp'); if (!cold || !lamp) return; lamp.visible = on; cold.visible = !on }

const known = new WeakMap<Game, Placing[]>()
export const placingPlugin: Plugin = {
  name: 'placing', order: 6,
  install(g) { g.placing = (o = {}) => { check(o, 'PlacingOptions', 'g.placing'); if (!g.demo && !g.inputs.index.has('item') && !g.inputs.index.has('place')) fail('g.placing() needs a button to set things down, which this game does not have.', "Add them all with one word: game({ controls: ['hero', 'placing'], … })."); const x = new Placing(g, o); known.get(g)!.push(x); return x } },
  sceneStart(g) { known.set(g, []) },
  tick(g, dt) { for (const x of known.get(g)!) x.tick(dt) },
  frame(g, dt) { for (const x of known.get(g) ?? []) x.frame(dt) },
  /** What kits share is let go here: this one is in every game, and a field may be left out (tools/kits.mjs). */
  sceneEnd(g) { noHours(g); noKeeps(g); noShelf(g); for (const x of known.get(g) ?? []) x.end(); known.delete(g); noSpared(g) },
}
