// Working a field: which square somebody means, what it asks for, and the moves of whoever does it. It goes through g.use, so prompts, touch
// buttons, taps, controllers and computer players know it already. Held, the button goes on along the row, square by square.
import { Vector3 } from 'three'
import { Entity } from '../../core/entity'
import { angleTo } from '../../core/math'
import { Character } from '../../char/character'
import type { Effect } from '../../fx/effects'
import type { Player } from '../../input/input'
import { lent } from '../../input/rests'
import { before, eyes } from '../bag/eyes'
import { bagOf } from '../bag/of'
import type { Field } from '../field'
import type { FieldSquare, FieldWork } from './rules'
import type { GardenTool } from './tools'

/** The move for each work, and what is in the hands meanwhile. on: seconds after the blow at which the next square may be begun. */
export const WORKS: Record<FieldWork, { move: 'dig' | 'plant' | 'pour' | 'pluck'; right?: GardenTool; left?: GardenTool; on: number }> = {
  dig: { move: 'dig', right: 'spade', on: 0.34 }, sow: { move: 'plant', left: 'seeds', on: 0.2 }, water: { move: 'pour', right: 'can', on: 0.34 }, reap: { move: 'pluck', on: 0.18 }, weed: { move: 'pluck', on: 0.18 }, clear: { move: 'dig', right: 'spade', on: 0.34 },
}
/** Metres before his feet at which his hands come down, and as far as he may mean something. */ const AHEAD = 0.85, FAR = 1.9
/** Seconds for which a tool stays in his hand after the last blow; for which a square is his after he has let go of it without a blow; and at the most, however he goes about it. */ const KEEPS = 1.6, LATE = 0.3, LONG = 6
/** Squares that he passes over in a row to get to the next one that asks for something, and that he goes back at the end of it for what he has left behind. */ const SKIPS = 3, BACK = 6
/** Squares that wait to be done after taps, at most. */ const WAITS = 60
const _v = new Vector3()
/** The way in squares that lies nearest to an angle. */ const along = (a: number): [number, number] => { const k = Math.round(a / (Math.PI / 2)) * Math.PI / 2; return [Math.round(Math.sin(k)), Math.round(Math.cos(k))] }
/** What a square that somebody has tapped on tells his legs: how near they have to come, and what happens then. */
export interface PlotGoal { near: number; does(): void; /** When they were last on their way there. */ at: number }

/** Somebody who works here. */
export class Worker {
  /** The square he means, what it asks for, and if nothing can be done there, why. */ at?: FieldSquare; work?: FieldWork; why = ''
  /** Squares in a row without a stop: the more, the higher the notes. */ row = 0
  /** Squares that he was told to do, one after the other: tapped, or drawn over with a finger. */ readonly todo: FieldSquare[] = []
  /** What is in his hands because of it. */ doing?: FieldWork; tool?: ReturnType<Character['_borrow']>; /** Is it out of the bag though his hand was free, with its slot lit for as long? */ helps = false; /** For the picture: how far his can bows, and what runs out of it. */ tilt = 0; shower?: Effect
  /** The square he has begun on: that one it is, wherever he looks meanwhile. */ private on?: { s: FieldSquare; work: FieldWork; since: number; until: number; struck: number }
  private readonly spots = new Map<FieldWork, Entity>(); /** The way he works along, in squares. */ private c = 0; private r = 1; /** Which way he looked before he set to work: his feet may turn him then. */ private looked = 0; private lent: { back(): void }[] = []; private crop?: string; /** What was lit when he took his tool; and what his body is still about though he has changed that since: it comes to nothing. */ private lit?: string; private past?: Entity; private last?: FieldWork; private stop = 0; private told?: (ok: boolean) => void
  /** The square he is on his way to because of a tap. */ private wish?: { s: FieldSquare; work: FieldWork; goal: PlotGoal }
  /** What is said of it just now, and until when it is said because he has tried. */ private said = ''; private tried = 0; private idle = false
  constructor(readonly field: Field, readonly e: Entity, readonly player?: Player) {}
  private get g() { return this.field.g }
  /** Metres to the next square that he takes without a step of his own. A person's feet carry him along the row; those of the computer do not, nor those of whoever sees through his own eyes: he walks himself. */
  private get arm() { const { player: p } = this, { cell } = this.field; return !p ? Infinity : p.bot ? cell + 0.6 : p.input.view === 'first' ? cell + 1.4 : Infinity }
  /** Has he begun on a square? */ get busy() { return !!this.on }
  /** Does water run out of his can just now? Not on his way to the square; whoever sees through his own eyes stays where he is. */
  get pouring() { const { on, e } = this, at = this.spots.get('water')?.pos; return this.doing === 'water' && !!on && !!at && (eyes(this.player) || Math.hypot(at.x - e.pos.x, at.z - e.pos.z) < 0.75 + this.field.cell * 0.6) && (on.struck < 0 || this.g.time - on.struck < 0.45) }

  tick() {
    const { g, player: p } = this, now = g.time; if (p && (this.on || this.doing) && this.lit !== this.holds) { if (this.on) { this.past = this.spots.get(this.on.work); this.leaves(this.on.struck >= 0) } this.empty() } // he has something else in his hand now, so that is what he means
    if (this.past && !this.busyWith(this.past)) this.past = undefined
    const { on } = this; if (on) {
      const at = this.busyWith(this.spots.get(on.work)!); if (at && now < on.since + LONG) on.until = now + LATE; if (on.struck < 0) { if (now > on.until) this.leaves(false) } else if (now >= on.struck + WORKS[on.work].on && !this.goesOn(on)) { this.work = undefined /* nothing more in this row: his hands come to rest */; if (!at) this.leaves(true) }
    }
    if (p && (!this.can || Math.hypot(p.input.move.x, p.input.move.y) > 0.25)) this.forgets() // the stick says otherwise
    if (this.wish && now > this.wish.goal.at + LATE) this.wish = undefined // his legs do not get there
    if (!this.on && p) {
      const m = this.can ? this.means() : undefined; this.at = m?.s; this.work = m?.work; this.why = m?.why ?? ''; if (m?.work) { const x = this.spot(m.work); this.stands(x, m.s); if (this.wish) { /* he is on his way */ } else if (x !== this.past && this.busyWith(x)) this.begins(m.s, m.work); else if (this.row && now < this.stop && m.work === this.last && p.input.down('interact') && (m.work !== 'sow' || this.field.seed(this.e) === this.crop)) this.does1(m.s, m.work, true) /* he has held on and come to the next one */ }
    }
    if (now > this.stop) { this.empty(); this.row = 0 } if (!this.on) this.looked = this.yaw; if (p?.local && !p.bot) this.tells(p)
  }
  /** What lies in the slot that is lit. */ private get holds() { return bagOf(this.g, this.e)?.held(this.e)?.id }
  /** Is he in a state to work? */
  private get can() { const { e, g } = this; return e.alive && !e.parent && (e as Character).steers !== false && !g.over && !g.filming }
  /** The way he looks, from above. */
  private get yaw() { const { player: p, e } = this; return p?.input.view === 'first' ? p.input.yaw : e.yaw }

  // ---- taps ----
  /** Somebody has tapped on a square, or drawn a finger over it. Gives what stands for it, to go there; true: he has something in hand, and it comes after that; undefined: it asks for nothing. */
  taps(s: FieldSquare): Entity | true | undefined {
    const { todo, wish, on } = this, work = this.field.tapped(s, this.e); if (!work || !this.can) return; if (s === wish?.s || s === on?.s || todo.includes(s)) return true
    if (on || wish || todo.length) { this.waits(s); return true } return this.wants(s, work)
  }
  /** This one too, after those that wait already. */
  waits(s: FieldSquare) { const { todo } = this; if (todo.length < WAITS && !todo.includes(s) && s !== this.wish?.s && s !== this.on?.s && this.field.tapped(s, this.e)) todo.push(s) }
  /** The next one that waits, once he is done with the last. */
  next(): Entity | undefined { const { todo, field: F, e } = this; if (this.on || this.wish || !this.can) return; while (todo.length) { const s = todo.shift()!, work = F.tapped(s, e); if (work) return this.wants(s, work) } return undefined }
  /** That one it is, until it is done or the stick says otherwise. */
  private wants(s: FieldSquare, work: FieldWork): Entity {
    const x = this.spot(work), { cell } = this.field, goal: PlotGoal = { near: 0.95 * cell, at: this.g.time, does: () => { const { wish } = this; this.wish = undefined; if (wish?.goal === goal && !this.on && this.field.tapped(s, this.e) === work) this.does1(s, work) } }; this.wish = { s, work, goal }; this.at = s; this.work = work; this.why = ''; this.stands(x, s); x.data.$plot = goal; return x
  }
  private forgets() { this.todo.length = 0; this.wish = undefined }

  /** The square he means: one that asks for something, as near as can be to where his hands would come down, or to where he points. Where there is none, or he stands right before one with something against it that he has to know, that one, and what it is. */
  private means(): { s: FieldSquare; work?: FieldWork; why?: string } | undefined {
    const { field: F, e, player: p, wish } = this; if (wish) { if (F.tapped(wish.s, e) === wish.work) return wish; this.wish = undefined } if (!F.near(e.pos, FAR)) return; const q = p!.input.pointer, points = !p!.input.view && q.active && Math.hypot(q.ground.x - e.pos.x, q.ground.z - e.pos.z) < FAR + 0.6 && Math.abs(q.ground.y - e.pos.y) < 1, { yaw } = this
    const x = points ? q.ground.x : e.pos.x + Math.sin(yaw) * AHEAD, z = points ? q.ground.z : e.pos.z + Math.cos(yaw) * AHEAD; let best: FieldSquare | undefined, what: FieldWork | undefined, least = 1.35 * F.cell, before: FieldSquare | undefined, near = F.cell
    for (const s of F.round(e.pos, FAR)) { const at = F.place(s, _v), d = Math.hypot(at.x - x, at.z - z) - (s === this.at ? 0.18 : 0); if (d < near) { near = d; before = s } if (d >= least) continue; const work = F.asks(s, e); if (work) { least = d; best = s; what = work } }
    const no = before && before !== best && !p!.bot && least > near + 0.35 * F.cell ? F.hinders(before, e) : undefined; if (best && !no?.now) return { s: best, work: what }; this.idle = !no?.now; return no && { s: before!, why: no.why }
  }
  /** Says why nothing is to be done there: at once where he would wonder, else when he tries. */
  private tells(p: Player) {
    const { g, why } = this, free = !p.data.$use && !this.on; if (why && free && g.inputs.index.has('interact')) { p.input._own = true; const tries = p.input.pressed('interact'); p.input._own = false; if (tries) { this.tried = g.time + 1.8; g.ui?.sound('ui_error') } }
    const says = why && free && (g.time < this.tried || !this.idle && !lent.has(p)) ? why : ''; if (says === this.said) return; this.said = says; if (says || !p.data.$use) p.hud?.prompt(says || null)
  }
  /** Is the frame round his square one that says no? */ get barred() { return !!this.why && !this.work && !!this.said }
  /** What g.use knows of a work: a thing that nobody sees, on the square he means. */
  private spot(work: FieldWork): Entity {
    let x = this.spots.get(work); if (x) return x; const { g, field: F } = this, size = F.cell * 0.8; this.spots.set(work, x = new Entity(g, { tag: 'square', data: { $size: [size, 0.12, size] } }))
    const me = this; if (g.inputs.index.has('interact')) g.use(x, { label: F.word(work), how: WORKS[work].move, r: 2.2, /** Whoever holds the tool for it means the square, and not the gate beside it. */ get prefer() { return bagOf(g, me.e)?.held(me.e)?.item.tool === work ? 1.2 : -0.8 }, when: (who) => who === this.e && !!this.player && this.work === work, run: () => this.strikes(work) }); return x
  }
  private stands(x: Entity, s: FieldSquare) { this.field.place(s, x.pos); x.pos.y += this.field.top; x.yaw = this.field.yaw }
  private busyWith(x: Entity) { return this.e instanceof Character && this.e.skills.by?.work?.e === x }
  /** goes: on along the row that he is at; else he sets out the way he looks. */
  private begins(s: FieldSquare, work: FieldWork, goes = false) { this.on = { s, work, since: this.g.time, until: this.g.time + LATE, struck: -1 }; this.at = s; this.work = work; this.why = ''; this.stop = this.g.time + 3; if (!goes) this.turns(angleTo(this.field.yaw, this.looked)); this.takes(work) }
  private leaves(done: boolean) { this.on = undefined; const { told } = this; this.told = undefined; told?.(done) }
  /** The right thing in his hands. What comes out of the bag for it has its slot lit meanwhile, so that hand, bar and prompt say the same. */
  private takes(work: FieldWork) {
    if (this.doing === work) return; this.empty(); this.lit = this.holds; this.doing = work; const { e, field: F } = this, W = WORKS[work]; if (!(e instanceof Character)) return; const own = F.tool(e, work), off = own && this.player && bagOf(this.g, e)?.lends(own.id, e); if (off) { this.helps = true; this.lent.push({ back: off }) } this.lit = this.holds
    if (W.right) { const t = own ?? F.made(W.right); this.lent.push(this.tool = e._borrow('right', t.what, t.o)) } if (W.left) { const t = own ?? F.made(W.left); this.lent.push(e._borrow('left', t.what, t.o)) }
    const name = W.right ?? W.left; if (!name || !eyes(this.player) || bagOf(this.g, e)?.held(e)?.item.tool === work /* he has it before him already */) return
    const was = e._shows, t = F.tool(e, work) ?? F.made(name); before(e, t.what, t.o?.rot); const mine = e._shows; this.lent.push({ back: () => { if (e._shows === mine) { e._shows = was; e._carry() } } })
  }
  private empty() { if (!this.doing) return; for (const l of this.lent.reverse()) l.back(); this.lent = []; this.doing = this.tool = undefined; this.helps = false; this.shower?.stop(); this.shower = undefined }

  /** The blow: the square under it, and those beside it that his tool takes along. */
  private strikes(work: FieldWork) {
    const { field: F, g, e } = this, s = this.on?.s ?? this.at; if (!s || !this.on && this.past === this.spots.get(work)) return; if (!this.on) this.begins(s, work); if (work === 'sow') this.crop = F.seed(e)
    let any = false; for (const q of F.covers(s, work, e, this.c, this.r)) if (F.act(work, q, e, this.row) >= 0) any = true; if (any) { this.last = work; this.moves(work, s); this.row++; this.on!.struck = g.time; this.stop = g.time + KEEPS } else this.leaves(false)
  }
  /** What his own hands do, for whoever sees through his own eyes: a spade strikes, a can tips over (flights.ts), a free hand strews and picks. */
  private moves(work: FieldWork, s: FieldSquare) {
    const f = eyes(this.player) ? (this.e as Character)._fp : undefined; if (!f) return; f.rest(); if (work === 'dig' || work === 'clear') f.strike(); else if (work !== 'water') { if (work === 'sow') f.pour(0.3); f.reach(this.field.place(s, new Vector3()), 'take') }
  }
  /** On to the next square of the row, as long as the button is held or was pressed again. */
  private goesOn({ s, work }: { s: FieldSquare; work: FieldWork }): boolean {
    const { player: p, field: F } = this; if (!p || !this.can || !(p.input.down('interact') || p.input.pressed('interact', 0.5))) return false; const i = p.input.dir; if (Math.hypot(i.x, i.z) > 0.4) this.turns(Math.atan2(i.x, i.z) - F.yaw)
    const next = this.after(s, work); if (!next) return false; if ((next.c - s.c) * this.c + (next.r - s.r) * this.r < 0) { this.c = -this.c; this.r = -this.r } this.does1(next, work, true); return true
  }
  /** The way he works along, in squares, or would if he began now. */
  get ways(): [number, number] { return !this.on ? along(angleTo(this.field.yaw, this.yaw)) : [this.c, this.r] }
  private turns(a: number) { [this.c, this.r] = along(a) }
  /** First the way he looks, then back for what he has left behind in this row, and at its end over into the one beside it, from the near end on. */
  private after(s: FieldSquare, work: FieldWork): FieldSquare | undefined {
    const { field: F, e, c, r } = this; if (work === 'sow' && F.seed(e) !== this.crop) return // that bag is empty: another kind is not what he meant
    const asks = (on: number, by: number) => { const q = F.at(s.c + c * on + r * by, s.r + r * on + c * by); return q && F.asks(q, e, work) === work && e.dist(F.place(q, _v)) <= this.arm ? q : undefined }
    for (let k = 1; k <= SKIPS; k++) { const q = asks(k, 0); if (q) return q } for (let k = 1; k <= BACK; k++) { const q = asks(-k, 0); if (q) return q }
    for (const by of [1, -1, 2, -2, 3, -3]) for (const on of [0, -1, 1, -2, 2]) { const q = asks(on, by); if (q) return q } return undefined
  }
  private does1(s: FieldSquare, work: FieldWork, goes = false) {
    const { e, g } = this, x = this.spot(work); this.stands(x, s); this.begins(s, work, goes); if (e instanceof Character && e.alive) void e.do(WORKS[work].move, x); else g.after(0.2, () => { if (this.on?.s === s) this.strikes(work) })
  }
  /** Goes to a square and does it, for whoever works by himself. True once it is done. */
  async does(s: FieldSquare, work: FieldWork): Promise<boolean> {
    const { e, field: F, g } = this, at = F.place(s, new Vector3()); if (e.dist(at) > 1.2 * F.cell && !await e.goTo(at, { near: 0.9 * F.cell, walk: e.dist(at) < 4 })) { await g.wait(0.5); return false }
    if (F.asks(s, e, work) !== work) return false; e.face(at); const done = new Promise<boolean>((r) => { this.told = r }); this.does1(s, work); return done
  }
  end() { this.forgets(); this.leaves(false); this.empty(); if (this.said) this.player?.hud?.prompt(null); this.said = ''; for (const x of this.spots.values()) x.remove(); this.spots.clear() }
}
