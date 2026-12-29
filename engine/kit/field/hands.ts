// Working a field: which square somebody means, what it asks for, and the moves of whoever does it. It goes through g.use, so prompts, touch
// buttons, taps, controllers and computer players know it already. Held, the button goes on along the row, square by square.
import { Vector3 } from 'three'
import { Entity } from '../../core/entity'
import { angleTo } from '../../core/math'
import { Character } from '../../char/character'
import type { Effect } from '../../fx/effects'
import type { Player } from '../../input/input'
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
const _v = new Vector3()

/** Somebody who works here. */
export class Worker {
  /** The square he means, and what it asks for. */ at?: FieldSquare; work?: FieldWork
  /** Squares in a row without a stop: the more, the higher the notes. */ row = 0
  /** What is in his hands because of it. */ doing?: FieldWork; tool?: ReturnType<Character['_borrow']>; /** For the picture: how far his can bows, and what runs out of it. */ tilt = 0; shower?: Effect
  /** The square he has begun on: that one it is, wherever he looks meanwhile. */ private on?: { s: FieldSquare; work: FieldWork; since: number; until: number; struck: number }
  private readonly spots = new Map<FieldWork, Entity>(); /** The way he works along, in squares. */ private c = 0; private r = 1; private lent: { back(): void }[] = []; private crop?: string; private last?: FieldWork; private wish?: { s: FieldSquare; work: FieldWork; until: number }; private stop = 0; private told?: (ok: boolean) => void
  constructor(readonly field: Field, readonly e: Entity, readonly player?: Player) {}
  private get g() { return this.field.g }
  /** Metres to the next square that he takes without a step of his own. A person's feet carry him along the row; those of the computer do not, nor those of whoever sees through his own eyes: he walks himself. */
  private get arm() { const { player: p } = this, { cell } = this.field; return !p ? Infinity : p.bot ? cell + 0.6 : p.input.view === 'first' ? cell + 1.4 : Infinity }
  /** Has he begun on a square? */ get busy() { return !!this.on }
  /** Does water run out of his can just now? Not on his way to the square; whoever sees through his own eyes stays where he is. */
  get pouring() { const { on, e } = this, at = this.spots.get('water')?.pos; return this.doing === 'water' && !!on && !!at && (eyes(this.player) || Math.hypot(at.x - e.pos.x, at.z - e.pos.z) < 0.75 + this.field.cell * 0.6) && (on.struck < 0 || this.g.time - on.struck < 0.45) }

  tick() {
    const { g, player: p, on } = this, now = g.time; if (on) {
      const at = this.busyWith(this.spots.get(on.work)!); if (at && now < on.since + LONG) on.until = now + LATE; if (on.struck < 0) { if (now > on.until) this.leaves(false) } else if (now >= on.struck + WORKS[on.work].on && !this.goesOn(on)) { this.work = undefined /* nothing more in this row: his hands come to rest */; if (!at) this.leaves(true) }
    }
    if (!this.on && p) {
      const m = this.can ? this.means() : undefined; this.at = m?.s; this.work = m?.work; if (m) { const x = this.spot(m.work); this.stands(x, m.s); if (this.busyWith(x)) this.begins(m.s, m.work); else if (this.row && now < this.stop && m.work === this.last && p.input.down('interact')) this.does1(m.s, m.work) /* he has held on and come to the next one */ }
    }
    if (now > this.stop) { this.empty(); this.row = 0 }
  }
  /** Is he in a state to work? */
  private get can() { const { e, g } = this; return e.alive && !e.parent && (e as Character).steers !== false && !g.over && !g.filming }
  /** The way he looks, from above. */
  private get yaw() { const { player: p, e } = this; return p?.input.view === 'first' ? p.input.yaw : e.yaw }
  /** Somebody has tapped on a square: that one it is, until it is done or the stick says otherwise. Gives what stands for it, to go to and use. */
  wants(s: FieldSquare, work: FieldWork): Entity { this.wish = { s, work, until: this.g.time + 9 }; this.at = s; this.work = work; const x = this.spot(work); this.stands(x, s); return x }
  /** The square he means: one that asks for something, as near as can be to where his hands would come down, or to where he points. */
  private means(): { s: FieldSquare; work: FieldWork } | undefined {
    const { field: F, e, player: p, wish } = this; if (wish) { if (F.asks(wish.s, e) === wish.work && this.g.time < wish.until && Math.hypot(p!.input.move.x, p!.input.move.y) < 0.25) return wish; this.wish = undefined } if (!F.near(e.pos, FAR)) return; const q = p!.input.pointer, points = !p!.input.view && q.active && Math.hypot(q.ground.x - e.pos.x, q.ground.z - e.pos.z) < FAR + 0.6 && Math.abs(q.ground.y - e.pos.y) < 1, { yaw } = this
    const x = points ? q.ground.x : e.pos.x + Math.sin(yaw) * AHEAD, z = points ? q.ground.z : e.pos.z + Math.cos(yaw) * AHEAD; let best: FieldSquare | undefined, what: FieldWork | undefined, least = 1.35 * F.cell
    for (const s of F.round(e.pos, FAR)) { const at = F.place(s, _v), d = Math.hypot(at.x - x, at.z - z) - (s === this.at ? 0.18 : 0); if (d >= least) continue; const work = F.asks(s, e); if (work) { least = d; best = s; what = work } }
    return best && { s: best, work: what! }
  }
  /** What g.use knows of a work: a thing that nobody sees, on the square he means. */
  private spot(work: FieldWork): Entity {
    let x = this.spots.get(work); if (x) return x; const { g, field: F } = this, size = F.cell * 0.8; this.spots.set(work, x = new Entity(g, { tag: 'square', data: { $size: [size, 0.12, size] } }))
    const me = this; if (g.inputs.index.has('interact')) g.use(x, { label: F.word(work), how: WORKS[work].move, r: 2.2, /** Whoever holds the tool for it means the square, and not the gate beside it. */ get prefer() { return bagOf(g, me.e)?.held(me.e)?.item.tool === work ? 1.2 : -0.8 }, when: (who) => who === this.e && !!this.player && this.work === work, run: () => this.strikes(work) }); return x
  }
  private stands(x: Entity, s: FieldSquare) { this.field.place(s, x.pos); x.pos.y += this.field.top; x.yaw = this.field.yaw }
  private busyWith(x: Entity) { return this.e instanceof Character && this.e.skills.by?.work?.e === x }
  private begins(s: FieldSquare, work: FieldWork) { this.on = { s, work, since: this.g.time, until: this.g.time + LATE, struck: -1 }; this.at = s; this.work = work; this.stop = this.g.time + 3; this.takes(work) }
  private leaves(done: boolean) { this.on = undefined; const { told } = this; this.told = undefined; told?.(done) }
  /** The right thing in his hands. */
  private takes(work: FieldWork) {
    if (this.doing === work) return; this.empty(); this.doing = work; const { e, field: F } = this, W = WORKS[work]; if (!(e instanceof Character)) return; const own = F.tool(e, work)
    if (W.right) { const t = own ?? F.made(W.right); this.lent.push(this.tool = e._borrow('right', t.what, t.o)) } if (W.left) { const t = own ?? F.made(W.left); this.lent.push(e._borrow('left', t.what, t.o)) }
    const name = W.right ?? W.left; if (!name || !eyes(this.player) || bagOf(this.g, e)?.held(e)?.item.tool === work /* he has it before him already */) return
    const was = e._shows, t = F.tool(e, work) ?? F.made(name); before(e, t.what, t.o?.rot); const mine = e._shows; this.lent.push({ back: () => { if (e._shows === mine) { e._shows = was; e._carry() } } })
  }
  private empty() { if (!this.doing) return; for (const l of this.lent.reverse()) l.back(); this.lent = []; this.doing = this.tool = undefined; this.shower?.stop(); this.shower = undefined }

  /** The blow: the square under it, and those beside it that his tool takes along. */
  private strikes(work: FieldWork) {
    const { field: F, g, e } = this, s = this.on?.s ?? this.at; this.wish = undefined; if (!s) return; if (!this.on) this.begins(s, work); if (this.row === 0) this.along(); if (work === 'sow') this.crop = F.seed(e)
    let any = false; for (const q of F.covers(s, work, e, this.c, this.r)) if (F.act(work, q, e, this.row) >= 0) any = true; if (any) { this.last = work; this.moves(work, s); this.row++; this.on!.struck = g.time; this.stop = g.time + KEEPS } else this.leaves(false)
  }
  /** What his own hands do, for whoever sees through his own eyes: a spade strikes, a can tips over (flights.ts), a free hand strews and picks. */
  private moves(work: FieldWork, s: FieldSquare) {
    const f = eyes(this.player) ? (this.e as Character)._fp : undefined; if (!f) return; f.rest(); if (work === 'dig' || work === 'clear') f.strike(); else if (work !== 'water') { if (work === 'sow') f.pour(0.3); f.reach(this.field.place(s, new Vector3()), 'take') }
  }
  /** On to the next square of the row, as long as the button is held or was pressed again. At the end of it he turns round into the next one. */
  private goesOn({ s, work }: { s: FieldSquare; work: FieldWork }): boolean {
    const { player: p, field: F } = this; if (!p || !this.can || !(p.input.down('interact') || p.input.pressed('interact', 0.5))) return false; const i = p.input.dir, push = Math.hypot(i.x, i.z) > 0.4; if (push) this.turns(Math.atan2(i.x, i.z) - F.yaw)
    const next = this.after(s, work); if (!next) return false; if (!push && (next.c - s.c) * this.c + (next.r - s.r) * this.r <= 0) { this.c = -this.c; this.r = -this.r } this.does1(next, work); return true
  }
  private turns(a: number) { const k = Math.round(a / (Math.PI / 2)) * Math.PI / 2; this.c = Math.round(Math.sin(k)); this.r = Math.round(Math.cos(k)) }
  /** Which way he works along, if his stick does not say so: the way he looks. */
  private along() { this.turns(angleTo(this.field.yaw, this.yaw)) }
  private after(s: FieldSquare, work: FieldWork): FieldSquare | undefined {
    const { field: F, e } = this; if (work === 'sow' && F.seed(e) !== this.crop) return // that bag is empty: another kind is not what he meant
    let best: FieldSquare | undefined, least = 3.7; for (const q of F.beside(s, 3)) {
      if (q === s || F.asks(q, e, work) !== work || e.dist(F.place(q, _v)) > this.arm) continue; const dc = q.c - s.c, dr = q.r - s.r, on = dc * this.c + dr * this.r, d = Math.hypot(dc, dr) + (on > 0 ? Math.abs(dc * this.r - dr * this.c) * 0.7 : on === 0 ? 0.6 : 1.3); if (d < least) { least = d; best = q }
    } return best
  }
  private does1(s: FieldSquare, work: FieldWork) {
    const { e, g } = this, x = this.spot(work); this.stands(x, s); this.begins(s, work); if (e instanceof Character && e.alive) void e.do(WORKS[work].move, x); else g.after(0.2, () => { if (this.on?.s === s) this.strikes(work) })
  }
  /** Goes to a square and does it, for whoever works by himself. True once it is done. */
  async does(s: FieldSquare, work: FieldWork): Promise<boolean> {
    const { e, field: F, g } = this, at = F.place(s, new Vector3()); if (e.dist(at) > 1.2 * F.cell && !await e.goTo(at, { near: 0.9 * F.cell, walk: e.dist(at) < 4 })) { await g.wait(0.5); return false }
    if (F.asks(s, e, work) !== work) return false; e.face(at); const done = new Promise<boolean>((r) => { this.told = r }); this.does1(s, work); return done
  }
  end() { this.leaves(false); this.empty(); for (const x of this.spots.values()) x.remove(); this.spots.clear() }
}
