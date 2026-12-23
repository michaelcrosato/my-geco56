// How foes think, by their habits, and how the computer plays the heroes to try a mission out.
import type { Ability, BattleRules, BattleOrder, BattleUnit } from './rules'
import { HABITS, type Habit } from './roster'
import { THINGS } from './things'

const HERO: Habit = { text: '', pick: 'near', keep: 2, care: 0.5 }
/** How dangerous every square is: the damage the other side could do there next turn. */
export function danger(r: BattleRules, side: 'hero' | 'foe'): Float32Array {
  const S = r.S, out = new Float32Array(S.h.length)
  for (const f of S.units) if (r.live(f) && f.side !== side && r.can(f)) { const ab = r.basic(f); if (!ab?.damage) continue; const f2 = r.flood(f, f.i, r.def(f).moves), n = (ab.damage + f.power) * (ab.hit ?? 100) / 100, hit = new Uint8Array(S.h.length); for (let i = 0; i < S.h.length; i++) if (f2.cost[i] < 1e8 && (i === f.i || !r.S.obj[i])) for (let j = 0; j < S.h.length; j++) if (!hit[j] && r.within(i, j, ab.max) && (ab.max > 1 ? r.sight(i, j) : Math.abs(S.h[i] - S.h[j]) < 2)) { hit[j] = 1; out[j] += n } }
  for (const m of S.marks) if (r.unit(m.by).side !== side) for (const i of m.cells) out[i] += r.abilities[m.ab].damage ?? 2; return out
}
/** What throwing somebody would do, without trying it: the worth of water, drops, walls and fire on the way. */
function thrown(r: BattleRules, v: BattleUnit, d: number, n: number): number {
  const S = r.S, D = r.def(v); n -= D.heavy ?? 0; let i = v.i; for (let k = 0; k < n; k++) { const j = r.go(i, d); if (j < 0) return S.rim && !D.flies ? 12 : 1; if (S.h[j] > S.h[i] || r.solid(j) || r.on(j)) return 1.4; if (r.gap(j) && !D.flies) return D.boss ? 6 : 12; if (S.h[i] - S.h[j] > 1) return (S.h[i] - S.h[j] - 1) * 2 + 1; if (S.fire[j]) return 2.5; i = j } return 0.2
}
/** The worth of using an ability from a square. */
function worth(r: BattleRules, u: BattleUnit, ab: Ability, at: number, from: number, H: Habit, grudge: Map<number, number>): number {
  const S = r.S, cells = r.area(u, ab, at, from), foe = u.side; let s = 0; const d = r.dirTo(from, at), wide = ab.shape === 'blast' || ab.shape === 'around'
  for (const i of cells) {
    const v = i === from && from !== u.i ? u : i === u.i && from !== u.i ? undefined : r.on(i)
    if (v && v !== u && (v.side !== foe || ab.wild)) {
      const mine = v.side === foe, k = mine ? (H.blind ? -0.25 : -1.3) : 1, q = r.odds(u, v, ab, from), deals = Math.max(0, q.n - v.shield); if (ab.damage) { let g = deals * q.p / 100; if (deals >= v.hp) g += 4 * q.p / 100; if (ab.warn && !mine) g *= r.can(v) ? 0.75 : 1.2; s += g * k * (mine ? 1 : grudge.get(v.id) ?? 1) }
      if (ab.push && (ab.damage || !mine)) s += thrown(r, v, wide ? r.dirTo(ab.leap ? at : from, v.i) : d, ab.push) * k * (1 + (H.tricks ?? 0)) * 0.8; if (ab.pull) s += Math.min(thrown(r, v, r.dirTo(v.i, from), Math.max(0, Math.round(r.dist(from, v.i)) - 1)), 12) * k * (0.6 + (H.tricks ?? 0)) + 0.5
      for (const [st, n] of ab.states) if (!v.st[st] && ab.at !== 'friend') s += k * ({ freeze: 3, sleep: 3, stun: 3, burn: 1.4, poison: 1.6, root: 1.6, mark: 1.2, slow: 0.8, blind: 1.4, taunt: 1 } as any)[st] * (n ? 1 : 0) || 0
    } else if (v && v.side === foe) { if (ab.heal) s += Math.min(ab.heal, v.max - v.hp) * 0.9; if (ab.shield && !v.shield) s += grudge.get(-v.id) ?? 0.6; if (ab.cure && (v.st.burn || v.st.poison)) s += 1.5; if (ab.again && !v.act) s += 3; if (ab.states.some(([k]) => k === 'strong') && v !== u) s += 0.9 }
    if (ab.raise && r.fallenAt(i)) s += 7
    if (S.obj[i] && ab.damage && THINGS[S.obj[i]!.k].hp < 90) { const T = THINGS[S.obj[i]!.k], n = (ab.damage + (ab.breaks ?? 0)); if (S.keep.includes(i)) s += (S.aim === 'break' ? foe === 'hero' : S.aim === 'protect' && foe === 'foe') ? 1.2 * Math.min(n, S.obj[i]!.hp) : -9; else if (T.boom) for (const j of r.cellsWithin(i, 1.5)) { const w = j === u.i ? undefined : r.on(j); if (w) s += (w.side === foe ? -3 : 3) ; if (j === from) s -= 3 } else if (T.falls && n >= S.obj[i]!.hp) { const j = r.go(i, d), w = j >= 0 ? r.on(j) : undefined; if (w) s += w.side === foe ? -3 : 3 } else if (H.things) s += 0.5 }
    if ((ab.element === 'fire' || ab.lay === 'fire') && foe === 'foe' && H.things && r.burns(i)) s += 1.1; if (v && v.side !== foe && ab.lay === 'fire') s += 0.8
  }
  if (ab.summon) s += 2.4; if (ab.put) s += 0.3; if (ab.watch) s += 1.2; if (ab.id === 'blowup' && s < 3) s = -5; if (ab.mine.some(([k]) => k === 'guard')) s += 0.8; if (ab.free) s += 0.1; return s
}
const jitter = (S: { seed: number; turn: number }, id: number, i: number) => { let t = Math.imul(S.seed ^ (S.turn * 7919 + id * 104729 + i * 15485863), 0x45d9f3b); t ^= t >>> 15; t = Math.imul(t, 0x45d9f3b); return ((t ^ (t >>> 13)) >>> 0) / 4294967296 }

export interface Plan { order: BattleOrder | null; score: number }
/** The best thing somebody can do by a way of thinking. careless: the first thing that comes to mind. */
export function decide(r: BattleRules, u: BattleUnit, H: Habit, o: { careless?: boolean; danger?: Float32Array } = {}): Plan {
  const S = r.S, D = r.def(u), others = S.units.filter((v) => v.side !== u.side && r.live(v)), none: Plan = { order: null, score: 0 }; if (!r.can(u)) return none
  const seen = others.filter((v) => !v.st.hidden || r.near(u.i, v.i)); if (H.wakes && !u.awake) { if (!seen.some((v) => r.within(u.i, v.i, H.wakes! + r.speed(u) - D.moves))) return none; u.awake = true }
  const R = r.reach(u), stand = [u.i, ...R.cells], abs = r.list(u).filter((a, n) => !r.blocked(u, a) && (!o.careless || !n || jitter(S, u.id, n) < 0.35)), grudge = new Map<number, number>(), noise = o.careless ? 9 : S.level === 0 && u.side === 'foe' ? 2.2 : 0.02
  // whom this habit goes for
  const rank = seen.map((v) => { const q = H.pick === 'weak' ? v.hp : H.pick === 'strong' ? -v.hp : H.pick === 'bare' ? 4 * (1 + Math.max(0, ...r.beside(v.i).map((j) => (S.obj[j] ? THINGS[S.obj[j]!.k].cover : 0)))) + r.dist(u.i, v.i) * 0.2 : r.dist(u.i, v.i); return [v, q + (r.def(v).guest ? (S.aim === 'escort' ? -2 : 2) : 0) - (u.st.taunt && u.by === v.id ? 99 : 0)] as const }).sort((a, b) => a[1] - b[1] || a[0].id - b[0].id); rank.forEach(([v], n) => grudge.set(v.id, n === 0 ? 1.8 : n === 1 ? 1.2 : 1))
  const first = rank[0]?.[0], goal = u.side === 'hero' ? goalOf(r, u, first) : H.pick === 'goal' ? S.starts : S.aim === 'protect' && (u.id % 2 || !first) ? S.keep : S.aim === 'hold' && !first ? S.holds : first ? [first.i] : []
  const far = goal.length ? field(r, u, goal) : null, rest = others.length && (H.keep > 1 || H.flees), home = D.moves > 0
  let best: Plan = { order: null, score: -1e9 }
  for (const c of stand) {
    let p = -0.04 * (R.cost[c] < 1e8 ? R.cost[c] : 0); if (S.fire[c] && !D.flies) p -= 5; if (r.marked(c) && u.side === 'hero' && S.marks.some((m) => m.cells.includes(c) && r.unit(m.by).side === 'foe')) p -= 6; else if (r.marked(c)) p -= H.blind ? 1 : 3
    if (far && home) { const d = far[c]; if (d < 1e8) p -= (H.pick === 'goal' || (u.side === 'hero' && goal !== undefined && S.aim !== 'beat' && S.aim !== 'boss') ? 0.9 : rest ? 0 : 0.35) * d; else p -= 12 }
    if (H.care && seen.length) { let open = 0; for (const v of seen) { const ab = r.basic(v); if (ab && ab.max > 1 && r.sight(v.i, c)) open += 1 - r.cover(v.i, c).c * 0.5 } p -= open * H.care * 0.7 }
    if (rest) { let near = 1e9; for (const v of seen) near = Math.min(near, r.dist(c, v.i)); if (near < 1e8) p -= Math.abs(near - H.keep) * (H.flees ? 0.5 : 0.28) + (near < 1.5 ? 1.6 : 0) } if (H.flees) { let mates = 0; for (const v of S.units) if (v.side === u.side && v !== u && r.live(v) && r.within(v.i, c, 5)) mates++; p += Math.min(mates, 3) * 0.3 }
    if (o.danger) p -= o.danger[c] * (u.hp <= 4 ? 0.75 : 0.45) * (D.guest ? 2 : 1); if (S.h[c] > 0 && (r.basic(u)?.max ?? 1) > 1) p += S.h[c] * 0.25; if (H === HABITS.pack) for (const j of r.beside(c)) if (S.fire[j]) p -= 4
    if (H.pick === 'goal' ? S.starts.includes(c) : u.side === 'hero' && S.exits.includes(c) && (S.aim === 'reach' || (S.aim === 'escort' && D.guest))) p += 30; if (u.side === 'hero' && S.aim === 'hold' && S.holds.includes(c)) p += 4; p += jitter(S, u.id, c) * noise
    if (p > best.score) best = { score: p, order: c === u.i ? null : { id: u.id, to: c } }
    // Moving about costs time only if nothing could come of it.
    for (const ab of abs) for (const at of r.aims(u, ab, c)) { const w = worth(r, u, ab, at, c, H, grudge); if (w <= 0.05) continue; const s = p + w * (u.side === 'foe' ? 2.2 : 2) + jitter(S, u.id + 31, at) * noise; if (s > best.score) best = { score: s, order: { id: u.id, ...(c === u.i ? {} : { to: c }), use: ab.id, at } } }
  }
  return best
}
/** What the heroes are after, by the aim. */
function goalOf(r: BattleRules, u: BattleUnit, first?: BattleUnit): number[] { const S = r.S; if (S.aim === 'reach' || (S.aim === 'escort' && r.def(u).guest)) return S.exits; if (S.aim === 'hold') return S.holds; if (S.aim === 'break') return S.keep.filter((i) => S.obj[i]); if (S.aim === 'boss') { const b = S.units.find((v) => v.side === 'foe' && r.def(v).boss && r.live(v)); if (b) return [b.i] } if (S.aim === 'protect' || S.aim === 'last') return first && r.dist(u.i, first.i) < 7 ? [first.i] : []; return first ? [first.i] : [] }
/** Steps from every square to the nearest of some squares, past doors, people and what can be broken. */
function field(r: BattleRules, u: BattleUnit, to: number[]): Float64Array { let out: Float64Array | undefined; for (const i of to.slice(0, 3)) { const c = r.flood(u, i, 1e6, true).cost; if (!out) out = c; else for (let k = 0; k < c.length; k++) if (c[k] < out[k]) out[k] = c[k] } return out! }
/** What a foe does on its turn. */
export const foeThinks = (r: BattleRules, u: BattleUnit): BattleOrder | null => decide(r, u, HABITS[r.def(u).habit ?? 'brawler'] ?? HABITS.brawler).order
/** Plays the heroes' turn: careful looks where it stands, careless does not. Gives one order after another; null: end the turn. */
export function commander(r: BattleRules, careless = false): BattleOrder | null {
  const S = r.S, D = careless ? undefined : danger(r, 'hero'); let best: Plan = { order: null, score: -1e9 }
  for (const u of r.team('hero')) { if (!r.can(u) || (!u.act && u.left < 1)) continue; const ab = r.basic(u), H: Habit = careless ? { ...HERO, care: 0, keep: 1 } : { ...HERO, keep: (ab?.max ?? 1) > 1 ? 4 : 1, care: 0.4 }, p = decide(r, u, H, { careless, danger: D }); if (!p.order) continue; const s = (p.order.use ? 20 : 0) + p.score; if (s > best.score) best = { ...p, score: s } }
  void S; return best.order
}
