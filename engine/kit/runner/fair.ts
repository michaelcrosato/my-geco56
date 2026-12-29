// Is there a way through? Before a stretch is shown, this plays it: from every lane in which somebody may come, with every press that could
// help, by the very rules that hold for the player (rules.ts), but with things that are longer, wider and higher than they will be, and with
// no more presses a second than the difficulty allows. What it finds is a list of presses that brings one through. The computer that plays
// asks the same question from where it is (pilot.ts), and coins that show the way lie along the answer.
import { AIR, DOWN, DUCK, JUMP, LEFT, Legs, NONE, OUT, RAIL, RIGHT, RUN, WALL, step, type Field, type Manner, type Solid } from './rules'

/** Steps between two moments at which something may be pressed; twice as many for whoever flies to any place, where there are most ways. */ const BEAT = 4, MOST = 8, DT = 1 / 60
const beatOf = (m: Manner) => m.rows && !m.lanes ? MOST : BEAT
/** Something worth going to, for whoever looks for more than a way through: a coin. */
export interface Prize { s: number; x: number; y: number; worth: number; /** Who has it already, a bit for each of those who run: everybody has coins of his own. */ got?: number; /** It is no coin but this gift. */ gift?: unknown }
export interface ScoutOptions {
  /** Where the search begins and where it ends, metres along the way. */ from: number; to: number
  /** m/s at a place. */ speed: (s: number) => number
  /** Fills in what somebody can do at a place. */ manner: (s: number, out: Manner) => Manner; into: Manner
  field: Field
  /** Seconds between two presses. */ rest: number
  /** How many ways it follows side by side. */ width?: number
  prizes?: readonly Prize[]; /** The bit of whoever looks for them. */ who?: number
  /** What a press costs, in coins: the more, the less he runs to and fro for them. */ pains?: number
}
/** A press and where it comes. */ export interface Press { s: number; act: number; /** Of whoever steers freely: where to, -1 to 1. */ steer?: number; lift?: number }

/** One of the ways that are followed. */
class Way extends Legs { /** Seconds until the next press. */ cool = 0; /** What it is worth so far. */ gain = 0; /** Its place in the book, and the lanes from which one comes here. */ id = -1; starts = 0; override copy(o: Way) { super.copy(o); this.cool = o.cool; this.gain = o.gain; this.id = o.id; this.starts = o.starts; return this } }

const SEATS = 8192
export class Scout {
  /** Has it got to the end, or is no way left? */ done = false; /** The lanes from which one gets through, a bit for each; and where the last way ended. */ through = 0; asked = 0; far = 0
  /** What most of the ways ended at. */ block: Solid | null = null
  private now: Way[] = []; private next: Way[] = []; private count = 0; private made = 0; private s = 0; private o!: ScoutOptions; private book = new Int32Array(1 << 14); private acts = new Uint8Array(1 << 14); private at = new Float32Array(1 << 14); private pages = 0; private best = -1
  private keys = new Float64Array(SEATS); private seats = new Int32Array(SEATS); private marks = new Int32Array(SEATS); private mark = 0; private hit = new Map<Solid, number>(); private trial = new Way(); private taken = 0
  /** The steps of this beat, the same for all ways: where they lead, and what lies there. */ private readonly on = new Float64Array(MOST + 1); private readonly by: Solid[][] = Array.from({ length: MOST }, () => []); private readonly many = new Int32Array(MOST); private beat = BEAT

  /** How finely two places aside are told apart, for each metre: where one steers to any place there are many of them. */ private fine = 6
  /** Sets out from these places. */
  begin(from: readonly Legs[], o: ScoutOptions) {
    this.o = o; this.beat = beatOf(o.into); this.fine = o.into.lanes ? 6 : 1.3 / (o.into.aside * this.beat * DT) /* a little finer than one goes in a beat, or nobody would ever leave his place */; this.s = this.far = o.from; this.done = false; this.through = this.asked = this.count = this.pages = 0; this.best = -1; this.block = null; this.hit.clear(); this.taken = 0; if (o.prizes) while (this.taken < o.prizes.length && o.prizes[this.taken].s < o.from) this.taken++
    from.forEach((r, i) => { const w = this.now[i] ??= new Way(); Legs.prototype.copy.call(w, r); w.cool = 0; w.gain = 0; w.starts = 1 << i; w.id = this.note(-1, NONE, o.from); this.asked |= 1 << i }); this.count = from.length; return this
  }
  private note(parent: number, act: number, s: number) {
    if (this.pages === this.book.length) { const grow = <T extends Int32Array | Uint8Array | Float32Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a as never); return b }; this.book = grow(this.book); this.acts = grow(this.acts); this.at = grow(this.at) }
    this.book[this.pages] = parent; this.acts[this.pages] = act; this.at[this.pages] = s; return this.pages++
  }
  /** Goes on by so many beats; all of them if none are said. Every machine that asks for as many gets as far. */
  go(beats = Infinity): this {
    const { o } = this, m = o.into; for (; beats > 0 && !this.done; beats--) {
      const v0 = o.speed(this.s), s0 = this.s; o.manner(s0, m); if (++this.mark > 2e9) { this.marks.fill(0); this.mark = 1 } this.made = 0
      // What lies ahead says which presses could help at all: nobody jumps where there is nothing.
      const ahead = o.field.look(s0 - 1, s0 + v0 * 2.6), list = o.field.near; let jump = false, duck = false, side = !!o.prizes; for (let i = 0; i < ahead; i++) { const q = list[i], soon = q.s0 < s0 + v0 * 0.95 && q.s1 > s0 - 1; if (q.kind === 'high') duck ||= soon; else if (q.kind === 'low' || q.kind === 'gap' || q.kind === 'rail' || q.kind === 'deck' || q.kind === 'ramp') jump ||= soon; side = true }
      const flies = m.rows > 0; if (flies) jump = duck = side
      let s = this.on[0] = s0; for (let i = 0; i < this.beat; i++) { const was = s; s += o.speed(s) * DT; this.on[i + 1] = s; const n = this.many[i] = o.field.look(was - 1, s + 1), l = this.by[i]; for (let k = 0; k < n; k++) l[k] = o.field.near[k] }
      for (let i = 0; i < this.count; i++) {
        const w = this.now[i]; this.tries(w, NONE, 0, 0)
        if (!m.lanes) { if (side) for (const d of flies ? AROUND : ASIDE) this.tries(w, NONE, d[0], d[1]) } else if (w.cool <= 0 && side) { this.tries(w, LEFT, 0, 0); this.tries(w, RIGHT, 0, 0) }
        if (w.cool > 0) continue; if (flies ? m.lanes : true) { if (jump || w.mode === WALL || w.mode === RAIL) this.tries(w, JUMP, w.steer, w.lift); if (duck || w.mode === AIR && jump) this.tries(w, DOWN, w.steer, w.lift) }
      }
      this.s = s; const l = this.now; this.now = this.next; this.next = l; this.count = this.made; if (o.prizes) while (this.taken < o.prizes.length && o.prizes[this.taken].s < s - 1) this.taken++
      if (!this.count) { this.done = true; let most = 0; for (const [q, n] of this.hit) if (n > most) { most = n; this.block = q } } else { this.far = s; if (s >= o.to) this.ends() } this.hit.clear()
    } return this
  }
  /** Where one could be a beat later, if this were pressed now. */
  private tries(from: Way, act: number, steer: number, lift: number) {
    const { o, trial: w, on, by, many, beat } = this, m = o.into; if (act && !this.may(from, act, m)) return; w.copy(from); w.steer = steer; w.lift = lift; if (act) { w.cool = o.rest; w.gain -= (o.pains ?? 0.45) + (act === LEFT || act === RIGHT ? (on[0] - o.from) * 0.004 /* aside sooner rather than later */ : 0) } else { w.cool -= beat * DT; if (steer !== from.steer) w.gain -= 0.04; if (lift !== from.lift) w.gain -= 0.04 }
    for (let i = 0; i < beat; i++) { step(w, i ? NONE : act, on[i], on[i + 1], by[i], many[i], m, DT); if (w.met) { this.hit.set(w.met, (this.hit.get(w.met) ?? 0) + 1); return } if (w.mode === OUT) return }
    if (o.prizes) this.gather(w, on[0], on[beat])
    // Two ways that have come to the same place are one from here on: the better one is remembered.
    const key = this.key(w); let k = (Math.imul(key % 4294967296 | 0, 2654435761) ^ Math.imul(key / 4294967296 | 0, 40503)) >>> 19; while (this.marks[k] === this.mark && this.keys[k] !== key) k = k + 1 & SEATS - 1
    if (this.marks[k] === this.mark) { const t = this.next[this.seats[k]]; if (w.gain > t.gain + 1e-9) { const { starts } = t; const id = this.note(from.id, act || (steer !== from.steer || lift !== from.lift ? steering(steer, lift) : NONE), this.s); t.copy(w); t.starts |= starts; t.id = id } else t.starts |= w.starts; return }
    if (this.made >= (o.width ?? 1500)) return; this.marks[k] = this.mark; this.keys[k] = key; this.seats[k] = this.made; const t = this.next[this.made] ??= new Way(); this.made++; t.copy(w); t.id = this.note(from.id, act || (steer !== from.steer || lift !== from.lift ? steering(steer, lift) : NONE), this.s)
  }
  /** Would anything come of this press at once? One that only waits is another way's. */
  private may(w: Way, act: number, m: Manner) { if (m.rows) return act === JUMP ? w.row < m.rows - 1 : act === DOWN ? w.row > 0 : true; if (act === JUMP) return m.jumps && w.mode !== AIR && !(w.mode === WALL && w.t < 0.2); if (act === DOWN) return m.ducks && w.mode !== WALL && !w.slam && !(w.mode === DUCK && w.low > 0.2); return true }
  private gather(w: Way, from: number, to: number) { const l = this.o.prizes!, who = this.o.who ?? 0; for (let i = this.taken; i < l.length && l[i].s <= to; i++) { const p = l[i]; if (p.s > from && !(p.got! & who) && Math.abs(p.x - w.x) < 0.8 && p.y > w.y - 0.3 && p.y < w.y + 1.9) w.gain += p.worth } }
  /** All that makes a difference for what comes, as one number. */
  private key(w: Way) {
    const c = w.cool > 0 ? Math.min(15, Math.ceil(w.cool / (this.beat * DT))) : 0, { lanes, rows } = this.o.into; let k = (w.mode * 8 + w.lane) * 2 + +(w.turned > this.s - 60) /* the corner here is behind him */; k = k * 16 + (lanes && w.k < 1 ? 1 + Math.floor(w.k * 13) : 0); k = k * 128 + Math.max(0, Math.min(127, Math.round(w.x * this.fine) + 64)); k = k * 64 + Math.max(0, Math.min(63, Math.round(w.y * (rows && !lanes ? this.fine : 6)) + 4)); k = k * 16 + c
    return rows ? k * 8 + w.row : k * 64 + (w.mode === AIR ? Math.max(0, Math.min(63, Math.round(w.vy * 1.5) + 40)) : w.mode === DUCK ? Math.min(63, Math.ceil(Math.max(0, w.low) * 14)) : 0)
  }
  private ends() {
    const m = this.o.into; let top = -Infinity; this.done = true
    for (let i = 0; i < this.count; i++) { const w = this.now[i]; if (w.mode !== RUN || w.y > 0.3 && !m.rows) continue; this.through |= w.starts; if (w.gain - (w.k < 1 ? 0.3 : 0) > top) { top = w.gain - (w.k < 1 ? 0.3 : 0); this.best = w.id } }
    // Nobody stands on the ground just there: who gets through is through all the same.
    if (this.best < 0) for (let i = 0; i < this.count; i++) { const w = this.now[i]; this.through |= w.starts; if (w.gain > top) { top = w.gain; this.best = w.id } }
  }
  /** Which of those who set out the best way began with, by its place in the list. */ get root() { let id = this.best, was = -1; for (; id >= 0; id = this.book[id]) was = id; return was }
  /** Do all get through that set out? */ get fair() { return this.done && this.through === this.asked }
  /** The presses that bring one through, in their order; those that lead furthest if none does. */
  path(): Press[] { const out: Press[] = []; let id = this.best; if (id < 0) id = this.pages - 1; for (; id >= 0; id = this.book[id]) { const a = this.acts[id]; if (a >= 16) out.push({ s: this.at[id], act: NONE, steer: (a - 16) % 3 - 1, lift: Math.floor((a - 16) / 3) - 1 }); else if (a) out.push({ s: this.at[id], act: a }) } return out.reverse() }
}
const ASIDE = [[-1, 0], [1, 0]] as const, AROUND = [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]] as const
/** Where somebody steers to, as a number in the book. */
const steering = (steer: number, lift: number) => 16 + Math.round(steer) + 1 + 3 * (Math.round(lift) + 1)

/** Plays a list of presses and tells where one was on each step: for coins that lie along the way through, and for tests. */
export function replay(r: Legs, path: readonly Press[], o: Pick<ScoutOptions, 'from' | 'to' | 'speed' | 'manner' | 'into' | 'field'>, each: (r: Legs, s: number) => void): Legs {
  let s = o.from, i = 0, n = 0; o.manner(s, o.into); const beat = beatOf(o.into); while (s < o.to) {
    let act = NONE; if (n++ % beat === 0) { o.manner(s, o.into); while (i < path.length && path[i].s <= s + 1e-3) { const p = path[i++]; act = p.act; if (p.steer !== undefined) { r.steer = p.steer; r.lift = p.lift ?? 0 } } }
    const was = s; s += o.speed(s) * DT; const k = o.field.look(was - 1, s + 1); step(r, act, was, s, o.field.near, k, o.into, DT); each(r, s)
  } return r
}
/** A place in every lane, or every so often across a way without lanes: from all of them one has to get through. */
export function everywhere(m: Manner): Legs[] {
  if (m.rows) { const out: Legs[] = []; if (m.lanes) for (let i = 0; i < m.lanes; i++) for (let j = 0; j < m.rows; j++) out.push(new Legs().stand(m, i, 0, j)); else for (const x of [-0.8, 0, 0.8]) for (let j = 0; j < Math.min(3, m.rows); j++) { const r = new Legs().stand(m, 0, 0, j); r.x = x * m.edge; out.push(r) } return out }
  if (m.lanes) return Array.from({ length: m.lanes }, (_, i) => new Legs().stand(m, i)); return [-0.9, -0.45, 0, 0.45, 0.9].map((k) => { const r = new Legs().stand(m, 0); r.x = k * m.edge; return r })
}
/** How much worse things are in a proof than for a player: longer by so many seconds of the way before and behind, wider, higher, and lower where one ducks. */
export const strict = (m: Manner, v: number): Manner => { m.ahead = -Math.min(1.6, 0.085 * v); m.beside = -0.08; m.over = -0.12; m.under = -0.08; m.aside *= 0.6; m.quick = true; return m }
