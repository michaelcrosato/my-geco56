// Lays the way out ahead of whoever runs: chooses a piece, has it built, proves that one gets through from every lane (fair.ts), takes out what nobody could pass,
// and lets coins lie along the way through. It works in small parts, as many on every step, so no step is long and every machine has the same way.
import { fail, guard } from '../../core/errors'
import { clamp, Rng } from '../../core/math'
import { everywhere, replay, Scout, strict, type Press, type Prize } from './fair'
import { phrases, type Need, type Phrase } from './patterns'
import { DUCK, FEEL, Legs, manner, newManner, type Field, type Manner, type Solid } from './rules'
import { RunnerPiece, type Ground } from './stretch'
import type { Way } from './way'

export interface Plan {
  name: string; build(p: RunnerPiece): void
  /** Metres at the first speed; 0: as long as what lies on it. */ long: number
  from: number; to: number; weight: number; /** Only the kit's own know how hard they are. */ hard?: [number, number]; own?: boolean; once?: boolean
  /** It begins exactly at this metre. */ at?: number; /** It ends exactly at this one. */ until?: number; /** It has come at least once, or it was said that it never does. */ came?: boolean
}
export interface LayOptions {
  field: Field; way: Way; ground: Ground
  /** m/s at a place, and how far the run has got towards its last speed there, 0 to 1. */ speed(s: number): number; share(s: number): number
  height: number; has: ReadonlySet<Need>; plans: Plan[]; /** Share of the kit's own phrases among them. */ phrases: number
  corners: number; /** Is there anything to pick up? */ coins: boolean; /** Seconds from gift to gift, 0: none but those that pieces bring. */ gifts: number; seed: number | string; /** Metres without anything at the beginning, and where the run ends. */ clear: number; long: number
}
/** Seconds between two pieces, and between two presses that a proof may ask for: at the beginning and at the last speed. */ const REST = 0.4, PRESSES = [0.62, 0.4]
/** Whoever comes out from behind something high has to see what lies there for so many seconds. */ const REACTS = 0.55
/** Seconds by which a piece begins later when somebody on the other side of the way would not get over in time. */ const LEAD = 0.45
/** Seconds from one coin to the next. */ const COIN = 0.14

/** A stretch with nothing on it. */ const EMPTY: Plan = { name: 'nothing', build() {}, long: 18, from: 0, to: Infinity, weight: 0 }

/** A piece that has been proven. */
export interface Laid { piece: RunnerPiece; coins: Prize[]; gifts: Prize[]; from: number; to: number; /** What brings one through it. */ path: Press[] }
export class Layer {
  /** So far everything is laid out, proven and ready to be shown. */ ready: number; /** Pieces that nobody has taken yet to show them. */ readonly fresh: Laid[] = []
  /** What had to go so that one gets through, by the name of the piece: for whoever writes pieces. */ readonly thinned = new Map<string, { times: number; at: number; kind: string; /** A piece of the game's own, which has not been told yet. */ tell: boolean }>()
  /** For tests: pieces laid, and presses that the ways through ask for. */ readonly told = { pieces: 0, presses: 0, solids: 0, gone: 0, beats: 0 }
  /** Pieces of the game's own whose time has gone by without them: for whoever writes pieces. */ readonly missed: Plan[] = []
  private readonly rng: Rng; private readonly scout = new Scout(); private readonly m: Manner; private readonly plans: Plan[]; /** Those that begin at an exact metre, the next one first. */ private readonly fixed: Plan[]; private last = ''; private before = ''; private turns = 0; private nth = 0; private over = false; /** From here on the next gift may come. */ private due = 0
  private work?: { plan: Plan; piece: RunnerPiece; from: number; to: number; tries: number; failing: boolean; starts: Legs[]; path?: Press[]; /** How often it was set further back. */ later: number; seed: string; turn: number; track?: { s: number; x: number; y: number }[] }
  constructor(readonly o: LayOptions) {
    this.rng = new Rng(`runner/${o.seed}`); this.ready = o.clear; this.m = newManner({ ...o.ground.m }); const own: [string, Phrase][] = o.phrases > 0 ? phrases(o.has, { free: o.ground.free, flies: o.ground.m.rows > 0, lanes: o.ground.m.lanes }) : []
    const sum = own.reduce((n, [, f]) => n + (f.weight ?? 1), 0), given = o.plans.reduce((n, p) => n + p.weight, 0), k = given && sum ? o.phrases / Math.max(1e-6, 1 - o.phrases) * given / sum : 1, b = o.ground.v0
    this.fixed = o.plans.filter((p) => p.at !== undefined).sort((a, b) => a.at! - b.at!); this.plans = [...o.plans.filter((p) => p.at === undefined), ...own.map(([name, f]): Plan => ({ name, build: (p) => f.build(p, b), long: 0, from: 0, to: Infinity, weight: (f.weight ?? 1) * Math.min(k, 1e6), hard: f.hard, own: true, came: true }))]
    if (!this.plans.length && !this.fixed.length) fail('g.runner: there is nothing to lay on the way.', 'Leave pieces out, or give some: pieces: { market(p) { p.low(20, "left") } }.')
  }
  /** Where the way through the last piece ended. */ private readonly came = { x: 0, y: 0 }
  /** What a proof goes by at a place. */
  private readonly rule = (s: number, m: Manner) => strict(manner(m, this.o.share(s), this.o.height), this.o.speed(s))

  private choose(s: number): Plan {
    const { o, rng } = this, hard = o.share(s); let list = this.plans.filter((p) => p.weight > 0 && s >= p.from && s < p.to && (!p.hard || hard >= p.hard[0] - 1e-9 && hard <= p.hard[1])); if (!list.length) list = this.plans.filter((p) => p.own)
    // Nothing of the game's own belongs here: the way is empty until something does, or up to the finish. One that never ends begins with all of it again.
    if (!list.length && (o.long < Infinity || this.plans.some((p) => p.weight > 0 && p.from > s))) return EMPTY; if (!list.length) list = this.plans; if (!list.length) return EMPTY
    const other = list.filter((p) => p.name !== this.last && (list.length < 5 || p.name !== this.before)); if (other.length) list = other
    const share = (p: Plan) => p.weight || +list.every((x) => !x.weight); let sum = 0; for (const p of list) sum += share(p); let at = rng.next() * sum; const p = list.find((x) => (at -= share(x)) < 0) ?? list[list.length - 1]; p.came = true; if (p.once) p.weight = 0; this.before = this.last; return this.last = p.name, p
  }
  /** Chooses the next piece. */
  private open() {
    const { o, rng, fixed, ready } = this, left = fixed.length ? fixed[0].at! - ready : Infinity; for (const p of this.plans) if (!p.came && p.to <= ready) { p.came = true; this.missed.push(p) }
    if (left < 0.5) { const p = fixed.shift()!; this.build(p, `${o.seed}/${p.name}`, 0, 0); return }
    const turn = left < 60 ? 0 : o.corners > 0 && this.turns++ > 1 && rng.chance(o.corners) ? rng.pick([-1, 1]) : 0; if (turn) this.turns = 0
    // What is promised for an exact metre has to find its place free: what is too long for the rest of the way up to there gives way to something shorter, or to nothing.
    if (left < 1e9) { for (let i = 0; i < 6 && left > 16; i++) if (this.build(this.choose(ready), `${o.seed}/${this.nth++}`, 0, 0, left)) return; this.build({ ...EMPTY, until: Math.min(ready + left, ready + 40) }, `${o.seed}/${this.nth++}`, 0, 0); return }
    this.build(turn ? { name: 'corner', long: 0, from: 0, to: Infinity, weight: 0, build: (p) => p.corner(turn < 0 ? 'left' : 'right') } : this.choose(this.ready), `${o.seed}/${this.nth++}`, turn, 0)
  }
  /** Lays down what is on it. later: so often it begins a little further on, for whoever has to come over from the other side. room: metres that it may take; if it needs more nothing comes of it. */
  private build(plan: Plan, seed: string, turn: number, later: number, room = Infinity): boolean {
    const { o } = this, from = this.ready, v = o.speed(from), s = from + later * LEAD * v, stretch = Math.pow(v / o.ground.v0, 0.72), piece = new RunnerPiece(plan.name, s, stretch, s, o.share(s), plan.long, o.ground, seed, this.came.x, this.came.y)
    guard(`runner piece "${plan.name}"`, () => plan.build(piece)); let to = Math.max(piece.end, s + plan.long * stretch, s + 0.6 * v); if (to + REST * v > from + room) return false
    if (piece.turn) { const at = Math.round((to + 1.05 * v) * 2) / 2; o.way.corner(at, piece.turn); const q: Solid = { kind: 'corner', s0: at - 2.75 - 0.8 * v, s1: at - 2.75 + 0.06 * v + 0.5, x0: -99, x1: 99, y0: 0, y1: 9, to: piece.turn, of: piece }; o.field.add(q); to = at + 0.9 * v }
    to = plan.until ?? to + REST * v; for (const t of piece.things) { if (t.kind === 'gap') o.way.straight(t.s - 1, t.s + t.long + 1); if (t.kind === 'deck' || t.kind === 'rail' || t.kind === 'side') o.way.straight(t.s, t.s + t.long); for (const q of t.solids) { o.field.add(q); this.told.solids++ } }
    this.blind(piece, v); o.way.grow(to) /* and no further: what the next piece asks of it has to come before */; this.work = { plan, piece, from, to, tries: 0, failing: false, starts: everywhere(this.m), later, seed, turn }; this.search(this.work.starts); return true
  }
  private search(from: Legs[]) { const { o } = this, w = this.work!; this.rule(w.from, this.m); this.scout.begin(from, { from: w.from, to: w.to, speed: (s) => o.speed(s), manner: this.rule, into: this.m, field: o.field, rest: PRESSES[0] + (PRESSES[1] - PRESSES[0]) * clamp(o.share(w.from)) }) }
  /** What is low, hangs or gapes right behind something high in the same lane goes: nobody can see it in time. Another high thing there may stay, for that lane is closed anyway. */
  private blind(piece: RunnerPiece, v: number) {
    const all = piece.things.flatMap((t) => t.solids); for (const t of all) if ((t.kind === 'wall' || t.kind === 'deck') && t.y1 - Math.max(0, t.y0) > 1.6 && !this.m.rows) for (const q of all) if (q !== t && !q.off && (q.kind === 'low' || q.kind === 'high' || q.kind === 'gap') && q.s0 > t.s1 && q.s0 < t.s1 + REACTS * v && q.x1 - q.x0 < 30 && q.x0 < t.x1 - 0.3 && q.x1 > t.x0 + 0.3 && this.widest(q, t)) this.drop(piece, q)
  }
  /** Does it lie behind that alone, and not across other lanes as well, from where it is seen? */
  private widest(q: Solid, t: Solid) { return q.x0 > t.x0 - 0.4 && q.x1 < t.x1 + 0.4 }
  private drop(piece: RunnerPiece, q: Solid) {
    const { o } = this, t = piece.things.find((x) => x.solids.includes(q)); this.told.gone++; const gone = q.kind === 'gap' && t ? t.solids : [q]; for (const x of gone) { x.off = true; o.field.remove(x) } if (!t) return; const left = t.solids.filter((x) => !x.off); t.solids.length = 0; t.solids.push(...left); if (!left.length) piece.things.splice(piece.things.indexOf(t), 1)
    const was = this.thinned.get(piece.name); if (was) was.times++; else this.thinned.set(piece.name, { times: 1, at: Math.round((q.s0 - piece.s) / piece.stretch), kind: q.kind, tell: o.plans.some((p) => p.name === piece.name) })
  }

  /** Works on, by so many beats of the search at most, until the way is ready up to a place. */
  go(until: number, beats = Infinity) {
    const { scout, o } = this; while (beats > 0 && this.ready < until && !this.over) {
      if (!this.work) { if (this.ready >= o.long - 1) { this.over = true; this.ready = Infinity; o.way.grow(o.long + 400); return } this.open(); beats -= 4; continue }
      const w = this.work, n = Math.min(beats, 12); scout.go(n); beats -= n; this.told.beats += n; if (!scout.done) continue
      if (scout.fair && !w.failing) { this.close(w); continue }
      // From some lanes nobody gets through. What stops those comes out; then all are asked again.
      if (!w.failing && scout.through && w.later < 3 && !w.tries && !w.turn && w.plan.at === undefined && (!this.fixed.length || w.to + 1.4 * LEAD * o.speed(w.to) < this.fixed[0].at!)) { for (const t of w.piece.things) for (const q of t.solids) o.field.remove(q); this.build(w.plan, w.seed, w.turn, w.later + 1); continue }
      if (!w.failing && scout.through !== scout.asked) { const lost = w.starts.filter((_, i) => !(scout.through >> i & 1)); w.failing = true; if (scout.through) { this.search(lost); continue } }
      w.failing = false; const q = scout.block ?? w.piece.things.at(-1)?.solids[0]; if (q && q.kind !== 'corner') this.drop(w.piece, q); else for (const t of [...w.piece.things]) for (const x of [...t.solids]) this.drop(w.piece, x)
      if (++w.tries > 40) for (const t of [...w.piece.things]) for (const x of [...t.solids]) this.drop(w.piece, x); this.search(w.starts)
    }
  }
  private close(w: NonNullable<Layer['work']>) {
    const { scout } = this, path = scout.path(), coins: Prize[] = [], { piece } = w; this.told.pieces++; this.told.presses += path.filter((p) => p.act).length; w.path = path; const end = this.along(w).at(-1); if (end) { this.came.x = end.x; this.came.y = end.y } this.coins(w, coins); this.gift(w); this.ready = w.to; this.fresh.push({ piece, coins, gifts: piece.gifts.map((x) => ({ s: x.s, x: x.x, y: x.y, worth: 8, gift: x })), from: w.from, to: w.to, path }); this.work = undefined
  }
  /** Where one is who goes through as was found. */
  private along(w: NonNullable<Layer['work']>) {
    if (w.track) return w.track; const { o, scout, m } = this, track: { s: number; x: number; y: number }[] = w.track = [], r = new Legs().copy(this.startOf(w, scout)); this.rule(w.from, m); let n = 0; replay(r, w.path!, { from: w.from, to: w.to, speed: (s) => o.speed(s), manner: this.rule, into: m, field: o.field }, (l, s) => { if (n++ % 2 === 0) track.push({ s, x: l.x, y: l.mode === DUCK ? l.y - 0.4 : l.y }) }); return track
  }
  /** Now and then a gift lies on the way through, where a piece ends. */
  private gift(w: NonNullable<Layer['work']>) {
    const { o, rng } = this, { gifts } = o.ground, v = o.speed(w.to); if (!o.gifts || !gifts.length) return; if (!this.due) this.due = w.from + v * o.gifts * 0.6; if (w.piece.gifts.length) { this.due = w.to + v * o.gifts; return } if (w.to < this.due) return
    const l = this.along(w), at = w.to - 0.4 * v, p = l.find((q) => q.s >= at) ?? l[l.length - 1]; if (!p) return; this.due = w.to + v * o.gifts * rng.range(0.75, 1.3); w.piece.gifts.push({ s: p.s, x: p.x, y: p.y + (this.m.rows ? 0.4 : 1), kind: rng.pick(gifts) })
  }
  /** Coins: along a lane, in an arc over what has to be jumped there, or along the way that leads through. */
  private coins(w: NonNullable<Layer['work']>, out: Prize[]) {
    const { o } = this, m = this.m; if (!w.piece.rows.length || !o.coins) return
    for (const r of w.piece.rows) {
      const v = o.speed(r.s0), step = r.count ? r.count > 1 && r.s1 > r.s0 ? (r.s1 - r.s0) / (r.count - 1) : Infinity : COIN * v, big = r.s1; for (let s = r.s0; s <= big + 1e-6; s += step) {
        if (r.x === undefined) { const l = this.along(w); let a = 0, b = l.length - 1; if (b < 0) break; while (b - a > 1) { const c = a + b >> 1; if (l[c].s < s) a = c; else b = c } const p = l[a], q = l[b], k = clamp((s - p.s) / Math.max(1e-6, q.s - p.s)); out.push({ s, x: p.x + (q.x - p.x) * k, y: (r.y ?? 0.95) + p.y + (q.y - p.y) * k, worth: 1 }); continue }
        const y = this.over_(r.x, s, v, r.y); if (y !== undefined) out.push({ s, x: r.x, y, worth: (r.count ?? 9) < 3 ? 3 : 1 /* one alone means something: the computer goes some way for it */ })
      }
    } out.sort((a, b) => a.s - b.s)
  }
  /** Of those who set out one that gets through. */ private startOf(w: NonNullable<Layer['work']>, scout: Scout) { return w.starts[Math.max(0, scout.root)] }
  /** How high a coin lies in a lane: low on the ground, over whatever is jumped there in an arc, on top of what one runs on. Nothing where something stands. */
  private over_(x: number, s: number, v: number, said?: number): number | undefined {
    const { field } = this.o, m = this.m, half = v * (Math.sqrt(2 * FEEL.rise / m.up) + Math.sqrt(2 * FEEL.rise / m.fall)) / 2, n = field.look(s - half - 1, s + half + 1); let y = said ?? 0.95, top = 0, arc = 0
    for (let i = 0; i < n; i++) { const q = field.near[i]; if (x < q.x0 - 0.1 || x > q.x1 + 0.1) continue; const on = s > q.s0 - 0.6 && s < q.s1 + 0.6; if (q.kind === 'wall' && on) return; if (q.kind === 'deck' && on) top = Math.max(top, q.y1); if (q.kind === 'ramp' && on) top = Math.max(top, q.y0 + (q.y1 - q.y0) * clamp((s - q.s0) / (q.s1 - q.s0))); if (q.kind === 'rail' && on) top = Math.max(top, q.y1); if (q.kind === 'low' || q.kind === 'gap') { const c = (q.s0 + q.s1) / 2, h = half * 0.92, u = (s - c) / h; if (Math.abs(u) < 1) arc = Math.max(arc, FEEL.rise * (1 - u * u)) } if (q.kind === 'high' && on) y = Math.min(y, 0.5) }
    if (m.rows) return m.floor + (m.rows >> 1) * m.high + 0.4; return y + Math.max(top, arc)
  }
}
