// The rules of a battle: plain data in, a list of events out. Knows nothing of pictures, so it can be copied, taken back, foreseen, saved and played by the computer.
import { fail } from '../../core/errors'
import { THINGS, STATES, type Thing } from './things'
import { sourceOf, t } from '../../ui/lines'

export type BattleShape = 'one' | 'line' | 'cone' | 'blast' | 'around' | 'chain'
export type BattleElement = 'fire' | 'ice' | 'shock' | 'poison' | 'holy' | 'dark' | 'wind'
export type BattleState = 'burn' | 'poison' | 'freeze' | 'sleep' | 'stun' | 'root' | 'slow' | 'mark' | 'blind' | 'taunt' | 'guard' | 'strong' | 'haste' | 'hidden'
export interface AbilityOptions {
  /** Starts from a ready ability and changes it: { like: 'fireball', damage: 5 }. */
  like?: string
  label?: string
  /** What it does, in a line. Default: written from its parts. */
  text?: string
  icon?: string
  /** Squares it reaches: 1 is the neighbour, [2, 6] leaves out the nearest, 0 is oneself. Default 1. */
  reach?: number | [number, number]
  /** Whom it takes in: 'one' target, a 'line', a 'cone', a 'blast' round the target, all 'around' oneself, or a 'chain' that jumps on. Default 'one'. */
  shape?: BattleShape
  /** Length of a line or cone, radius of a blast, jumps of a chain. */
  size?: number
  /** Who or what may be chosen. Default 'foe', or 'friend' for heal, shield, cure, again, 'fallen' for raise, 'free' squares for leap, put and summon, 'self' with reach 0. */
  at?: 'foe' | 'friend' | 'self' | 'free' | 'any' | 'fallen'
  /** Thrown in a high arc: needs no free line of sight, and cover does not help against it. */
  over?: boolean
  /** Percent it hits before cover and height. Default 100, 90 for shots. */
  hit?: number
  damage?: number
  element?: BattleElement
  /** Ignores armour and guard. */
  pierce?: boolean
  /** More damage while a friend stands on the other side of the target. */
  flank?: number
  /** More damage to things: walls, doors, trees. */
  breaks?: number
  /** Squares it throws the target back, or draws it near. Off a cliff, into fire, into a friend. */
  push?: number
  pull?: number
  /** Trades places with the target. */
  swap?: boolean
  /** Jumps to the chosen square first; damage and push then go out from there. */
  leap?: boolean
  /** Runs in a line up to the target and strikes there. */
  dash?: boolean
  heal?: number
  /** Points that take damage before health does. */
  shield?: number
  /** Ends burning, poison, sleep and the like. */
  cure?: boolean
  /** Gets a fallen friend up again with this much health. */
  raise?: number
  /** Calls a fighter of this kind to the chosen square. */
  summon?: string
  /** Puts a thing there: 'crate', 'barrel', 'boulder' … */
  put?: string
  /** What the ground becomes: 'fire', 'smoke', 'ice', 'oil', 'water'. */
  lay?: 'fire' | 'smoke' | 'ice' | 'oil' | 'water'
  /** States it leaves, for so many turns: { burn: 2 }, or just 'burn'. */
  state?: BattleState | Partial<Record<BattleState, number>>
  /** States for whoever uses it. */
  self?: BattleState | Partial<Record<BattleState, number>>
  /** Lets a friend act once more. */
  again?: boolean
  /** Waits, and strikes with the first ability at whoever comes into reach on the other side's turn; how many times. */
  watch?: number
  /** Turns until it can be used again. */
  wait?: number
  /** Times per battle. */
  uses?: number
  /** Energy it takes. */
  cost?: number
  /** Leaves the action of this turn untouched. */
  free?: boolean
  /** Marks its squares now and lands on the next turn, whoever stands there then. */
  warn?: boolean
  /** Hurts friends too. Default: blasts, lines and cones of heroes do not, of foes neither. */
  wild?: boolean
  /** The move it is played with: 'attack', 'bow_shoot', 'cast' … Default suits the parts. */
  move?: string
  /** What flies: 'arrow', 'bolt', 'bullet', 'orb', 'stone', 'bomb', 'beam', 'none'. */
  shot?: 'arrow' | 'bolt' | 'bullet' | 'orb' | 'stone' | 'bomb' | 'beam' | 'none'
  /** Effect where it lands, and its colour. */
  fx?: string
  color?: string
  sfx?: string
  /** A short close-up when it is used. */
  close?: boolean
}
export interface FighterOptions {
  /** Starts from a ready fighter: { like: 'knight', name: 'Bram' }. */
  like?: string
  /** A person's name. The kind is its title. */
  name?: string
  /** What it is: 'Archer'. */
  title?: string
  /** A library character, or a creature: 'wolf'. */
  model?: string
  /** Weapons: 'toy_sword_steel', or { right, left, back }. */
  hold?: any
  /** Metres tall. */
  tall?: number
  /** Tint of clothes or fur. */
  color?: string
  icon?: string
  hp?: number
  /** Squares it can walk in a turn. */
  moves?: number
  /** Taken off every blow. */
  armour?: number
  /** Order in party battles, and among foes. */
  speed?: number
  /** Added to all its damage. */
  power?: number
  /** Names of ready abilities, or of your own. The first is its usual blow, and what it answers with. */
  abilities?: string[]
  /** Strikes back once a turn when it can reach. */
  answers?: boolean
  /** Over water, drops and fire. */
  flies?: boolean
  swims?: boolean
  /** Climbs any height. */
  climbs?: boolean
  /** Squares less it is pushed; 9 stands like a rock. */
  heavy?: number
  weak?: BattleElement[]
  resists?: BattleElement[]
  /** Blows from the front do this much less: a big shield. Come from the side. */
  front?: number
  /** Friends within r squares walk further or hit harder while it stands. */
  aura?: { r: number; moves?: number; power?: number; armour?: number }
  /** Goes off when it falls: the name of an ability. */
  bursts?: string
  /** How it thinks: 'brawler' 'hunter' 'marksman' 'charger' 'burner' 'guardian' 'drummer' 'healer' 'raiser' 'bomber' 'sniper' 'runner' 'trickster' 'pack' 'boss'. */
  habit?: string
  /** A line about its habit for its card. Default: the habit's own. */
  says?: string
  /** An entrance, a bar at the top, and nobody freezes it for long. */
  boss?: boolean
  /** Abilities it gains when half its health is gone. */
  rage?: string[]
  /** Energy at the start, and most. One comes back every turn. */
  energy?: number
  /** What it says now and then: { go, hurt, win }. */
  barks?: Record<string, string[]>
  /** Unarmed people to bring through. */
  guest?: boolean
  /** A recorded voice (docs: story). */
  voice?: string
}
export type BattleKind = Omit<FighterOptions, 'hp' | 'moves' | 'abilities'> & { hp: number; moves: number; abilities: string[]; title: string }
export interface Ability extends AbilityOptions { id: string; label: string; min: number; max: number; at: NonNullable<AbilityOptions['at']>; shape: BattleShape; size: number; states: [BattleState, number][]; mine: [BattleState, number][] }

export type BattleSide = 'hero' | 'foe'
export interface BattleUnit {
  id: number; k: string; side: BattleSide; i: number; hp: number; max: number; face: number; name: string
  /** Squares left to walk. */ left: number; /** Actions left. */ act: number; ans: boolean; watch: number; shield: number; energy: number
  cd: Record<string, number>; used: Record<string, number>; st: Partial<Record<BattleState, number>>; more: string[]; hpMore: number; power: number
  down?: boolean; dead?: boolean; gone?: boolean; raged?: boolean; by?: number; awake?: boolean; from?: number; owner?: number
}
export interface BattleMark { by: number; ab: string; at: number; from: number; cells: number[] }
export interface BattleObj { k: string; hp: number; open?: boolean }
export interface BattleComing { turn: number; foes: string[]; text?: string; seen?: boolean }
export type Aim = 'beat' | 'boss' | 'reach' | 'escort' | 'protect' | 'hold' | 'last' | 'break'
export interface BattleData {
  cols: number; rows: number; hex: boolean; rim: boolean; h: number[]; tile: string[]; obj: (BattleObj | null)[]; fire: number[]; smoke: number[]; units: BattleUnit[]; marks: BattleMark[]; wind: number; turn: number; /** Whose turn it is. */ side: BattleSide; seed: number; rng: number; nid: number
  aim: Aim; turns: number; held: number; exits: number[]; holds: number[]; keep: number[]; starts: number[]; gates: number[]; waves: BattleComing[]; level: number; luck: boolean
  over: '' | 'won' | 'lost'; why: string; kills: number; falls: number; fallen: number; broke: number; hurt: number; saved: number; leaks: number
}
export interface BattleEvent { t: 'turn' | 'walk' | 'use' | 'hit' | 'miss' | 'push' | 'bump' | 'fall' | 'die' | 'down' | 'heal' | 'shield' | 'state' | 'swap' | 'leap' | 'thing' | 'tree' | 'fire' | 'out' | 'smoke' | 'tile' | 'spawn' | 'mark' | 'raise' | 'exit' | 'rage' | 'wave' | 'again' | 'boom' | 'slide' | 'over'; id?: number; i?: number; [k: string]: any }
export interface BattleOrder { /** Who. */ id: number; /** Where it walks first. */ to?: number; /** Which ability. */ use?: string; /** At which square. */ at?: number }
export interface BattleOdds { p: number; n: number; parts: [string, number][] }

const SQ: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const GAP = (t: string) => t === '#' || t === '~'
/** Copies a battle: plain data all through. */
export const cloneBattle = (s: BattleData): BattleData => ({ ...s, h: s.h, tile: s.tile.slice(), obj: s.obj.map((o) => (o ? { ...o } : null)), fire: s.fire.slice(), smoke: s.smoke.slice(), marks: s.marks.map((m) => ({ ...m })), waves: s.waves.map((w) => ({ ...w })), units: s.units.map((u) => ({ ...u, cd: { ...u.cd }, used: { ...u.used }, st: { ...u.st } })) })

export class BattleRules {
  /** What happened since you last emptied it, for the picture. */ ev: BattleEvent[] = []
  /** Foreseeing: every blow with a chance lands. */ sure = false
  private vis: Int8Array; /** @internal places of the squares */ geo: { x: Float64Array; y: Float64Array; next: Int16Array[] }
  constructor(/** All that is saved. */ public S: BattleData, readonly kinds: Record<string, BattleKind>, readonly abilities: Record<string, Ability>, share?: BattleRules) {
    const N = S.cols * S.rows; this.vis = share?.vis ?? new Int8Array(N * N); this.geo = share?.geo ?? BattleRules.lay(S)
  }
  private static lay(S: BattleData) {
    const N = S.cols * S.rows, x = new Float64Array(N), y = new Float64Array(N), dirs = S.hex ? 6 : 4, next = Array.from({ length: dirs }, () => new Int16Array(N).fill(-1))
    for (let i = 0; i < N; i++) { const c = i % S.cols, r = (i / S.cols) | 0; x[i] = S.hex ? c * 0.8660254 : c; y[i] = S.hex ? r + (c & 1 ? 0.5 : 0) : r }
    // Directions run clockwise from the far side; hexagons have flat tops, so 0 is far and 3 is near.
    for (let i = 0; i < N; i++) for (let d = 0; d < dirs; d++) { const c = i % S.cols, r = (i / S.cols) | 0, odd = c & 1, [a, b] = S.hex ? ([[0, -1], [1, odd ? 0 : -1], [1, odd ? 1 : 0], [0, 1], [-1, odd ? 1 : 0], [-1, odd ? 0 : -1]] as const)[d] : SQ[d], p = c + a, q = r + b; if (p >= 0 && q >= 0 && p < S.cols && q < S.rows) next[d][i] = q * S.cols + p }
    return { x, y, next }
  }
  /** The same battle to try things on. */
  copy(sure = false): BattleRules { const r = new BattleRules(cloneBattle(this.S), this.kinds, this.abilities, this); r.sure = sure; return r }
  /** @internal The same battle with lines of sight worked out anew. */ fresh_(): BattleRules { return new BattleRules(this.S, this.kinds, this.abilities) }
  /** @internal */ emit(t: BattleEvent['t'], o: any = {}) { this.ev.push({ t, ...o }) }
  /** 0..1, the same on every machine and after taking back. */
  rand(): number { const S = this.S; S.rng = (S.rng + 0x6d2b79f5) >>> 0; let t = S.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  private changed() { this.vis = new Int8Array(this.vis.length) }

  // ---- places
  get dirs() { return this.S.hex ? 6 : 4 }
  go(i: number, d: number) { return i < 0 ? -1 : this.geo.next[d][i] }
  beside(i: number): number[] { const l: number[] = []; for (let d = 0; d < this.dirs; d++) { const j = this.go(i, d); if (j >= 0) l.push(j) } return l }
  /** Squares apart, as the crow flies: 1 is a neighbour. */
  dist(a: number, b: number): number { const { x, y } = this.geo, dx = x[a] - x[b], dy = y[a] - y[b]; return Math.sqrt(dx * dx + dy * dy) }
  /** Is b within so many squares? */
  within(a: number, b: number, n: number) { return this.dist(a, b) <= n + (this.S.hex ? 0.05 : 0.4) }
  near(a: number, b: number) { const d = this.dist(a, b); return d > 0.5 && d < 1.1 }
  /** The direction that leads best from a to b. */
  dirTo(a: number, b: number): number { const { x, y } = this.geo, dx = x[b] - x[a], dy = y[b] - y[a], n = this.dirs; let best = 0, top = -9; for (let d = 0; d < n; d++) { const w = Math.PI * 2 * d / n, s = Math.sin(w) * dx - Math.cos(w) * dy; if (s > top + 1e-6) { top = s; best = d } } return best }
  cellsWithin(i: number, n: number, self = true): number[] { const l: number[] = []; for (let j = 0; j < this.S.h.length; j++) if ((self || j !== i) && this.dist(i, j) <= n + 0.05) l.push(j); return l }

  // ---- who
  def(u: BattleUnit): BattleKind { return this.kinds[u.k] }
  live(u: BattleUnit) { return !u.dead && !u.down && !u.gone }
  unit(id: number) { return this.S.units.find((u) => u.id === id)! }
  on(i: number): BattleUnit | undefined { for (const u of this.S.units) if (u.i === i && !u.dead && !u.down && !u.gone) return u; return undefined }
  fallenAt(i: number) { return this.S.units.find((u) => u.down && u.i === i) }
  team(side: BattleSide) { return this.S.units.filter((u) => u.side === side && this.live(u)) }
  /** Heroes who can fight. */
  fighters() { return this.team('hero').filter((u) => !this.def(u).guest && !u.owner) }
  can(u: BattleUnit) { return this.live(u) && !u.st.stun && !u.st.freeze && !u.st.sleep }
  list(u: BattleUnit): Ability[] { return [...this.def(u).abilities, ...u.more].map((n) => this.abilities[n]).filter(Boolean) }
  basic(u: BattleUnit): Ability | undefined { return this.list(u)[0] }
  /** Why an ability cannot be used now, or ''. */
  blocked(u: BattleUnit, ab: Ability): string {
    if (!this.can(u)) return u.st.freeze ? t`Frozen` : u.st.sleep ? t`Asleep` : t`Stunned`
    if (!ab.free && u.act <= 0) return t`Has acted` /* a fighter: nothing more this turn */; const w = u.cd[ab.id] ?? 0; if (w > 0) return w === 1 ? t`Ready next turn` : t.n(w, { one: 'Ready in {count} turn', other: 'Ready in {count} turns' })
    if (ab.uses && (u.used[ab.id] ?? 0) >= ab.uses) return t`Used up` /* an ability: only once in a battle */; if (ab.cost && u.energy < ab.cost) return t`Needs ${ab.cost} energy`; return ''
  }
  aura(u: BattleUnit, k: 'moves' | 'power' | 'armour') { let n = 0; for (const v of this.S.units) if (v.side === u.side && v !== u && !v.dead && !v.down && !v.gone) { const a = this.kinds[v.k].aura; if (a?.[k] && this.within(v.i, u.i, a.r)) n = Math.max(n, a[k]!) } return n }
  speed(u: BattleUnit) { return u.st.root || !this.can(u) ? 0 : Math.max(1, this.def(u).moves + this.aura(u, 'moves') - (u.st.slow ? 2 : 0) + (u.st.haste ? 2 : 0)) }

  // ---- the ground
  thing(i: number): Thing | undefined { const o = this.S.obj[i]; return o ? THINGS[o.k] : undefined }
  solid(i: number) { const o = this.S.obj[i]; return !!o && !o.open && o.k !== 'door' }
  gap(i: number) { return GAP(this.S.tile[i]) }
  free(i: number) { return i >= 0 && !this.S.obj[i] && !this.gap(i) && !this.on(i) }
  tall(i: number) { const o = this.S.obj[i]; return !!o && !o.open && !!THINGS[o.k].tall }
  burns(i: number) { const S = this.S; if (i < 0 || S.fire[i] > 0) return false; const t = S.tile[i]; return t === 'g' || t === 'o' || t === '=' || !!(S.obj[i] && THINGS[S.obj[i]!.k].burns) }
  ramp(i: number) { return this.S.tile[i] === '/' }
  /** What one step costs; 99 is too steep. */
  step(u: BattleUnit, a: number, b: number): number {
    const S = this.S, D = this.def(u), dh = S.h[b] - S.h[a]; if (D.flies) return 1; const t = S.tile[b]; if (t === '#' || (t === '~' && !D.swims)) return 99
    let c = dh === 1 && !this.ramp(b) && !this.ramp(a) ? 2 : 1; if (Math.abs(dh) > 1 && !D.climbs) return dh < 0 && dh >= -2 ? 1 : 99; if ((t === '-' && !D.swims) || t === 's') c++; return c
  }
  /** Ways from a square. through: also past people and what can be broken, at a price, to see where the shortest way would lie. */
  flood(u: BattleUnit, from: number, max: number, through = false): { cost: Float64Array; prev: Int16Array } {
    const S = this.S, N = S.h.length, cost = new Float64Array(N).fill(1e9), prev = new Int16Array(N).fill(-1), done = new Uint8Array(N), open = [from], foe = u.side === 'foe', D = this.def(u), who = new Int8Array(N); cost[from] = 0
    for (const v of S.units) if (v !== u && !v.dead && !v.down && !v.gone) who[v.i] = v.side === u.side ? 1 : 2
    while (open.length) {
      let m = 0; for (let k = 1; k < open.length; k++) if (cost[open[k]] < cost[open[m]]) m = k
      const a = open[m]; open[m] = open[open.length - 1]; open.pop(); if (done[a]) continue; done[a] = 1
      for (let d = 0; d < this.dirs; d++) {
        const b = this.geo.next[d][a]; if (b < 0 || done[b]) continue; let c = this.step(u, a, b); if (c > 9) continue
        if (this.solid(b) && !(D.flies && !this.tall(b))) { const o = S.obj[b]!, T = THINGS[o.k]; if (!through || T.hp > 90) continue; c += o.hp + 1 }
        if (who[b] === 2) { if (!through) continue; c += 4 }
        if (S.fire[b] > 0 && !D.flies) c += foe ? 4 : 0.02; if (foe && !through && this.marked(b)) c += 0.02
        const n = cost[a] + c; if (n < cost[b] - 1e-6 && n <= max + 0.5) { cost[b] = n; prev[b] = a; open.push(b) }
      }
    }
    return { cost, prev }
  }
  marked(i: number) { return this.S.marks.some((m) => m.cells.includes(i)) }
  way(prev: Int16Array, to: number) { const p = [to]; while (prev[p[0]] >= 0) p.unshift(prev[p[0]]); return p }
  /** Where somebody can walk now, and how. */
  reach(u: BattleUnit) { const n = this.can(u) ? Math.min(u.left, u.st.root ? 0 : 99) : 0, f = this.flood(u, u.i, n), cells: number[] = []; if (n > 0) for (let i = 0; i < f.cost.length; i++) if (f.cost[i] > 0 && f.cost[i] < 1e8 && !this.S.obj[i] && !this.on(i)) cells.push(i); else if (f.cost[i] > 0 && f.cost[i] < 1e8 && this.S.obj[i]?.open && !this.on(i)) cells.push(i); return { cells, ...f } }

  // ---- seeing and hitting
  sight(a: number, b: number): boolean {
    if (a === b) return true; const N = this.S.h.length, k = a * N + b, v = this.vis[k]; if (v) return v > 0; const r = this.look(a, b); this.vis[k] = this.vis[b * N + a] = r ? 1 : -1; return r
  }
  private look(a: number, b: number): boolean {
    const S = this.S, D = this.dist(a, b); if (D < 1.5) return true; if (S.smoke[a] || S.smoke[b]) return false
    const { x, y } = this.geo, n = Math.ceil(D * 4), ha = S.h[a] + 1.7, hb = S.h[b] + 1.7
    for (let k = 1; k < n; k++) { const t = k / n, i = this.cellAt(x[a] + (x[b] - x[a]) * t + 1e-7, y[a] + (y[b] - y[a]) * t + 1e-7); if (i < 0 || i === a || i === b) continue; if (S.smoke[i]) return false; if (ha + (hb - ha) * t < S.h[i] + (this.tall(i) ? 3 : 0)) return false }
    return true
  }
  private cellAt(px: number, py: number): number {
    const S = this.S; if (!S.hex) { const c = Math.round(px), r = Math.round(py); return c < 0 || r < 0 || c >= S.cols || r >= S.rows ? -1 : r * S.cols + c }
    const c0 = Math.round(px / 0.8660254); let best = -1, bd = 1; for (let c = c0 - 1; c <= c0 + 1; c++) { if (c < 0 || c >= S.cols) continue; const r = Math.round(py - (c & 1 ? 0.5 : 0)); if (r < 0 || r >= S.rows) continue; const d = (c * 0.8660254 - px) ** 2 + (r + (c & 1 ? 0.5 : 0) - py) ** 2; if (d < bd) { bd = d; best = r * S.cols + c } } return best
  }
  /** What shelters a square against shots from another: 0 nothing, 1 half, 2 full. */
  cover(from: number, to: number): { c: number; i: number } {
    const S = this.S, { x, y } = this.geo, D = this.dist(from, to); let out = { c: 0, i: -1 }; if (D < 1.5) return out; const fx = (x[from] - x[to]) / D, fy = (y[from] - y[to]) / D
    for (let d = 0; d < this.dirs; d++) {
      const w = Math.PI * 2 * d / this.dirs; if (Math.sin(w) * fx - Math.cos(w) * fy < 0.5) continue; const j = this.go(to, d); if (j < 0 || j === from) continue
      const o = S.obj[j]; let c = o && !o.open ? THINGS[o.k].cover : 0; if (S.h[j] > S.h[to]) c = Math.max(c, S.h[j] > S.h[to] + 1 ? 2 : 1); if (c === 1 && S.h[from] >= S.h[to] + 2) c = 0; if (c > out.c) out = { c, i: j }
    }
    return out
  }
  /** Is somebody turned towards a square? */
  faces(u: BattleUnit, i: number) { return this.dirTo(u.i, i) === u.face }
  /** Chance and damage of a blow, with the reasons. */
  odds(a: BattleUnit, b: BattleUnit, ab: Ability, from = a.i, to = b.i): BattleOdds {
    const S = this.S, A = this.def(a), B = this.def(b), D = this.dist(from, to), far = ab.max > 1 && D > 1.5, up = S.h[from] - S.h[to], shot = far && !ab.over, parts: [string, number][] = []; let p = ab.hit ?? (ab.max > 1 && !ab.element && !ab.over ? 90 : 100), n = (ab.damage ?? 0)
    if (!n) return { p: 100, n: 0, parts }; const base = p, add = (t: string, k: number) => { if (k) { p += k; parts.push([t, k]) } }, harm = (t: string, k: number) => { if (k) { n += k; parts.push([t, k]) } }
    n += a.power + (A.power ?? 0) + this.aura(a, 'power') + (a.st.strong ? 1 : 0); if (ab.flank) { const d = this.dirTo(from, to), o = this.near(from, to) ? this.go(to, d) : -1, v = o >= 0 ? this.on(o) : undefined; if (v && v.side === a.side && v !== a) harm(t`From two sides` /* why a blow is harder: +1 */, ab.flank) }
    if (S.level === 2 && a.side === 'foe') harm(t`Hard` /* why a blow is harder: the level is hard */, 1)
    if (S.luck) {
      if (shot) { const c = this.cover(from, to).c; add(c > 1 ? t`Full cover` : t`Half cover`, c > 1 ? -50 : c ? -25 : 0); if (S.tile[to] === 'g') add(t`Tall grass`, -20) } if (base < 100 || shot) add(up > 0 ? t`Higher ground` : t`Lower ground`, Math.max(-20, Math.min(20, up * 10))); if (a.st.blind) add(t`Blinded`, -40)
      if (S.level === 0) add(t`Easy`, a.side === 'hero' ? 10 : -10); if (b.st.mark || b.st.freeze || b.st.sleep || b.st.stun) p = 100
    } else { if (shot) { const c = this.cover(from, to).c; harm(c > 1 ? t`Full cover` : t`Half cover`, -c) } harm(t`Higher ground`, up > 0 ? 1 : 0); if (a.st.blind) harm(t`Blinded`, -1); p = 100 }
    if (b.st.mark) harm(t`Marked`, 1); if (ab.element && B.weak?.includes(ab.element)) harm(t`Weak to it` /* why a blow is harder: a troll and fire */, n); if (ab.element && B.resists?.includes(ab.element)) harm(t`Resists it` /* why a blow is weaker: a dragon and fire */, -Math.ceil(n / 2))
    if (!ab.pierce) { if (B.front && this.can(b) && b.face === this.dirTo(to, from)) harm(t`Shield in front` /* why a blow is weaker */, -B.front); harm(t`Armour` /* why a blow is weaker */, -((B.armour ?? 0) + this.aura(b, 'armour'))); if (b.st.guard) harm(t`On guard`, -2) }
    return { p: Math.max(5, Math.min(100, Math.round(p / 5) * 5)), n: Math.max(0, n), parts }
  }

  // ---- aiming
  /** May this ability be aimed at that square from there? */
  aimable(u: BattleUnit, ab: Ability, at: number, from = u.i): boolean {
    if (at < 0) return false; if (ab.at === 'self') return at === from
    if (ab.shape === 'line' || ab.shape === 'cone') { for (let d = 0; d < this.dirs; d++) if (this.go(from, d) === at) return true; return false }
    if (ab.shape === 'around' && !ab.leap) return at === from
    if (at === from ? ab.at !== 'friend' && ab.at !== 'any' : ab.min > 1 && this.within(from, at, ab.min - 1)) return false; if (!this.within(from, at, ab.max)) return false
    const v = at === from ? u : this.on(at), S = this.S
    if (ab.max <= 1.5 && at !== from && !this.def(u).flies && Math.abs(S.h[from] - S.h[at]) > (this.def(u).climbs ? 3 : 1)) return false
    if (ab.at === 'friend' ? !(v && v.side === u.side && (!ab.again || v !== u)) : ab.at === 'fallen' ? !(this.fallenAt(at) && !this.on(at)) : ab.at === 'free' ? !(v ? false : (!S.obj[at] || !!S.obj[at]!.open) && (!this.gap(at) || (!!ab.lay && ab.lay !== 'fire') || (!!ab.leap && !!this.def(u).flies))) : ab.at === 'foe' && ab.shape !== 'blast' ? !((v && v.side !== u.side && !(v.st.hidden && !this.near(from, at))) || (!v && ab.damage && S.obj[at] && !S.obj[at]!.open && THINGS[S.obj[at]!.k].hp < 90)) : false) return false
    if (ab.dash) return this.lane(u, from, at) >= 0
    return ab.over || ab.leap || ab.max <= 1.5 || this.sight(from, at)
  }
  /** Where a dash along a straight line ends, beside its target; -1: no way. */
  private lane(u: BattleUnit, from: number, at: number): number { const d = this.dirTo(from, at); let i = from; for (let k = 0; k < 12; k++) { const j = this.go(i, d); if (j === at) return i; if (j < 0 || !this.free(j) || this.step(u, i, j) > 9) return -1; i = j } return -1 }
  aims(u: BattleUnit, ab: Ability, from = u.i): number[] { const l: number[] = []; if (ab.at === 'self' || (ab.shape === 'around' && !ab.leap)) return [from]; for (let i = 0; i < this.S.h.length; i++) if (this.aimable(u, ab, i, from)) l.push(i); return l }
  /** The squares it takes in when aimed there. */
  area(u: BattleUnit, ab: Ability, at: number, from = u.i): number[] {
    const S = this.S, l: number[] = []
    if (ab.shape === 'line') { const d = this.dirTo(from, at); let i = from; for (let k = 0; k < ab.size; k++) { i = this.go(i, d); if (i < 0 || S.h[i] > S.h[from] + 1) break; l.push(i); if (this.tall(i)) break } return l }
    if (ab.shape === 'cone') { const { x, y } = this.geo, d = this.dirTo(from, at), w = Math.PI * 2 * d / this.dirs, ax = Math.sin(w), ay = -Math.cos(w); for (let i = 0; i < S.h.length; i++) { const dx = x[i] - x[from], dy = y[i] - y[from], f = dx * ax + dy * ay, s = Math.abs(dx * ay - dy * ax); if (f > 0.5 && f <= ab.size + 0.1 && s / f <= 0.6 && this.sight(from, i)) l.push(i) } return l }
    if (ab.shape === 'around') { const c = ab.leap ? at : from; return this.cellsWithin(c, ab.size || 1, false).filter((i) => Math.abs(S.h[i] - S.h[c]) <= 2 && this.sight(c, i)) }
    if (ab.shape === 'blast') return this.cellsWithin(at, ab.size || 1).filter((i) => i === at || (Math.abs(S.h[i] - S.h[at]) <= 2 && this.sight(at, i)))
    if (ab.shape === 'chain') { const hit = [at]; let i = at; for (let k = 0; k < ab.size; k++) { let best = -1, bd = 9; for (const v of S.units) if (this.live(v) && v.side !== u.side && !hit.includes(v.i)) { const d = this.dist(i, v.i); if (d < bd && d <= 3.2) { bd = d; best = v.i } } if (best < 0) break; hit.push(i = best) } return hit }
    return [at]
  }

  // ---- doing
  /** Carries out an order: walks, then uses. Returns what happened; false if it is against the rules. */
  act(o: BattleOrder): BattleEvent[] | false {
    const S = this.S, u = this.unit(o.id); if (S.over || !u || !this.live(u) || u.side !== S.side) return false; const n = this.ev.length
    if (o.to !== undefined && o.to !== u.i) { const r = this.reach(u); if (!r.cells.includes(o.to)) return false; const w = this.way(r.prev, o.to), c = r.cost[o.to]; this.walk(u, w); u.left = Math.max(0, u.left - Math.round(c)); if (!this.live(u) || S.over || (u.i !== o.to && o.use)) { this.judge(); return this.ev.slice(n) } }
    if (o.use) { const ab = this.abilities[o.use]; if (!ab || !this.list(u).includes(ab) || this.blocked(u, ab)) return false; const at = o.at ?? u.i; if (!this.aimable(u, ab, at)) return false; this.use(u, ab, at) }
    this.judge(); return this.ev.slice(n)
  }
  private walk(u: BattleUnit, path: number[], how = '') {
    const S = this.S; let from = 0
    const say = (to: number) => { if (to > from) this.emit('walk', { id: u.id, path: path.slice(from, to + 1), how }); from = to }
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1], b = path[k]; u.face = this.dirTo(a, b); u.i = b; const o = S.obj[b]
      if (o?.k === 'door' && !o.open) { say(k - 1); o.open = true; this.changed(); this.emit('thing', { i: b, k: 'door', open: true }) }
      const drop = S.h[a] - S.h[b]; if (drop > 1 && !this.def(u).flies && !this.def(u).climbs && !this.ramp(b)) { /* a jump down of two is free */ }
      if (S.fire[b] > 0 && !this.def(u).flies) { say(k); this.hurt(u, 1, 'fire'); this.give(u, 'burn', 2) }
      if (S.tile[b] === '~' || S.tile[b] === '-') delete u.st.burn
      if (this.live(u)) for (const w of S.units) if (w.watch > 0 && w.side !== u.side && this.can(w)) { const ab = this.basic(w); if (ab && this.aimable(w, ab, b) && this.within(w.i, b, ab.max)) { say(k); w.watch--; this.emit('use', { id: w.id, ab: ab.id, i: b, cells: [b], watch: true }); this.strike(w, u, ab); if (!this.live(u) || !this.can(u) || u.i !== b) { this.judge(); return } } }
      if (!this.live(u)) return; if (u.st.root) { say(k); return }
    }
    say(path.length - 1); this.arrive(u)
  }
  private arrive(u: BattleUnit) {
    const S = this.S; if (!this.live(u)) return
    if (u.side === 'hero' ? S.exits.includes(u.i) && (S.aim === 'reach' || (S.aim === 'escort' && this.def(u).guest)) : S.starts.includes(u.i) && this.def(u).habit === 'runner') { u.gone = true; if (u.side === 'hero') S.saved++; else S.leaks++; this.emit('exit', { id: u.id, i: u.i }) }
  }
  /** Uses an ability. The rules have been checked before. */
  use(u: BattleUnit, ab: Ability, at: number, landed = false) {
    const S = this.S; delete u.st.hidden
    if (!landed) { if (!ab.free) u.act = 0; if (ab.wait) u.cd[ab.id] = ab.wait; if (ab.uses) u.used[ab.id] = (u.used[ab.id] ?? 0) + 1; if (ab.cost) u.energy -= ab.cost }
    if (at !== u.i) u.face = this.dirTo(u.i, at)
    if (ab.warn && !landed) { const cells = this.area(u, ab, at); S.marks.push({ by: u.id, ab: ab.id, at, from: u.i, cells }); this.emit('mark', { id: u.id, ab: ab.id, cells, i: at }); return }
    const from = u.i, held = landed ? S.marks.find((m) => m.by === u.id && m.ab === ab.id) : undefined, cells = held ? held.cells.slice() : this.area(u, ab, at)
    this.emit('use', { id: u.id, ab: ab.id, i: at, cells, landed })
    if (ab.leap) { u.i = at; this.emit('leap', { id: u.id, from, i: at }); if (S.fire[at] > 0 && !this.def(u).flies) this.hurt(u, 1, 'fire'); if (this.live(u)) this.arrive(u) }
    if (ab.dash) { const e = this.lane(u, from, at); if (e >= 0 && e !== from) { const w = [from]; let i = from; while (i !== e) { i = this.go(i, this.dirTo(from, at)); w.push(i) } this.walk(u, w, 'dash') } if (!this.live(u)) return }
    for (const [k, n] of ab.mine) this.give(u, k, n, u); if (ab.watch) u.watch = ab.watch
    const shape = ab.shape, d0 = this.dirTo(from, at), foes: BattleUnit[] = [], out = ab.push && (shape === 'blast' || shape === 'around') ? (i: number) => (i === (ab.leap ? u.i : at) ? d0 : this.dirTo(ab.leap || shape === 'around' ? u.i : at, i)) : () => (shape === 'line' || shape === 'cone' ? d0 : -1)
    // Water carries lightning to everybody who stands in it.
    if (ab.element === 'shock') for (const i of cells.slice()) if (S.tile[i] === '-' || S.tile[i] === '~') for (const j of this.cellsWithin(i, 2)) if ((S.tile[j] === '-' || S.tile[j] === '~') && !cells.includes(j) && this.on(j)) cells.push(j)
    // The farthest first, so that a row of people pushed one way does not stumble over itself.
    const o = ab.leap ? u.i : from; const order = cells.slice().sort((a, b) => (ab.push ? this.dist(o, b) - this.dist(o, a) : 0))
    for (const i of order) {
      const v = this.on(i) ?? (ab.raise ? this.fallenAt(i) : undefined), wasUp = !!v && this.live(v)
      if (v && v !== u && wasUp && (ab.damage || ab.push || ab.pull || ab.swap || (ab.states.length && ab.at !== 'friend')) && (v.side !== u.side || ab.wild || (shape === 'one' && ab.at === 'any') || ab.at === 'friend')) {
        foes.push(v); const hit = this.strike(u, v, ab, out(i), from); if (hit && ab.swap && this.live(v) && this.live(u)) { const a = u.i, b = v.i; u.i = b; v.i = a; this.emit('swap', { id: u.id, b: v.id, i: b, from: a }); this.land(v); this.land(u) }
      } else if (v && wasUp && v.side === u.side && ab.at !== 'foe') for (const [k, n] of ab.states) this.give(v, k, n, u)
      if (v && wasUp && this.live(v) && v.side === u.side) { if (ab.cure) for (const k of Object.keys(v.st) as BattleState[]) if (!STATES[k].good) { delete v.st[k]; this.emit('state', { id: v.id, k, n: 0 }) } if (ab.heal) this.heal(v, ab.heal); if (ab.shield) { v.shield = Math.max(v.shield, ab.shield); this.emit('shield', { id: v.id, n: v.shield }) } if (ab.again && v !== u) { v.act = 1; v.left = Math.max(v.left, this.speed(v)); this.emit('again', { id: v.id }) } }
      if (ab.raise && v && v.down) { v.down = false; v.hp = Math.min(v.max, ab.raise); v.st = {}; v.act = 0; v.left = 0; if (S.fallen > 0 && v.side === 'hero') S.fallen--; this.emit('raise', { id: v.id, i: v.i, hp: v.hp }) }
      if (ab.damage && S.obj[i] && !S.obj[i]!.open) this.bash(i, ab.damage + (ab.breaks ?? 0) + (u.power ?? 0), shape === 'blast' || shape === 'around' ? this.dirTo(o === i ? from : o, i) : this.dirTo(from, i), ab.element === 'fire'); else if (ab.push && S.obj[i]) this.shove(i, out(i) >= 0 ? out(i) : d0, u)
      this.touch(i, ab)
      if (ab.lay) this.lay(i, ab.lay); if (ab.put && this.free(i)) { S.obj[i] = { k: ab.put, hp: THINGS[ab.put].hp }; this.changed(); this.emit('thing', { i, k: ab.put, put: true, id: u.id }) }
      if (ab.summon) { const w = this.add(ab.summon, u.side, i); if (w) { w.act = u.side === 'hero' ? 1 : 0; w.left = 0; w.owner = u.id; this.emit('spawn', { id: w.id, by: u.id }) } }
    }
    // Whoever was struck and can, strikes back.
    if (ab.damage && !landed) for (const v of foes) if (this.live(u) && this.live(v) && v.side !== u.side && this.answers(v, u)) { v.ans = false; const b = this.basic(v)!; v.face = this.dirTo(v.i, u.i); this.emit('use', { id: v.id, ab: b.id, i: u.i, cells: [u.i], answer: true }); this.strike(v, u, b) }
  }
  /** Would b strike back at a? */
  answers(b: BattleUnit, a: BattleUnit, aAt = a.i, bAt = b.i) { const ab = this.basic(b); return !!this.def(b).answers && b.ans && this.can(b) && !!ab?.damage && !ab.warn && ab.shape === 'one' && this.within(bAt, aAt, ab.max) && !(ab.min > 1 && this.within(bAt, aAt, ab.min - 1)) && (ab.max <= 1.5 ? Math.abs(this.S.h[aAt] - this.S.h[bAt]) <= 1 : this.sight(bAt, aAt)) }
  /** One blow at one fighter: chance, damage, states, shoves. Did it land? */
  private strike(a: BattleUnit, v: BattleUnit, ab: Ability, dir = -1, from = a.i): boolean {
    const q = this.odds(a, v, ab, a.i), hit = this.sure ? q.p > 0 : q.p >= 100 || this.rand() * 100 < q.p; if (!hit) { const c = this.cover(a.i, v.i); this.emit('miss', { id: v.id, by: a.id, p: q.p, i: c.i }); return false }
    if (a.side !== v.side) { a.by = v.id; v.by = a.id } if (v.st.sleep) { delete v.st.sleep; this.emit('state', { id: v.id, k: 'sleep', n: 0 }) }
    if (ab.damage) this.hurt(v, q.n, ab.element ?? 'blow', a, q.p); if (this.live(v)) for (const [k, n] of ab.states) this.give(v, k, n, a)
    if (this.live(v) && ab.push) this.push(v, dir >= 0 ? dir : this.dirTo(from === v.i ? a.i : a.i, v.i), ab.push, a); if (this.live(v) && ab.pull) this.push(v, this.dirTo(v.i, a.i), Math.min(ab.pull, Math.ceil(this.dist(v.i, a.i) - 1.05)), a); return true
  }
  hurt(v: BattleUnit, n: number, kind = 'blow', by?: BattleUnit, p = 100) {
    const S = this.S; if (!this.live(v)) return; const s = Math.min(v.shield, n); v.shield -= s; n -= s; v.hp -= n; if (v.side === 'hero') S.hurt += n; if (v.st.freeze && n > 0 && kind !== 'fire' && by) { delete v.st.freeze; this.emit('state', { id: v.id, k: 'freeze', n: 0 }) }
    this.emit('hit', { id: v.id, n, block: s, left: Math.max(0, v.hp), kind, by: by?.id, p }); v.awake = true
    if (v.hp <= 0) this.end(v, kind, by); else { const D = this.def(v); if (D.rage && !v.raged && v.hp <= v.max / 2) { v.raged = true; v.more = [...v.more, ...D.rage]; delete v.st.freeze; delete v.st.stun; this.emit('rage', { id: v.id }) } }
  }
  private end(v: BattleUnit, kind: string, by?: BattleUnit) {
    const S = this.S, D = this.def(v); v.hp = 0; S.marks = S.marks.filter((m) => m.by !== v.id)
    if (v.side === 'hero' && !v.owner && !D.guest) { v.down = true; S.fallen++; v.st = {}; v.watch = 0; v.shield = 0; if (this.gap(v.i) || S.obj[v.i]) { const b = this.nearest(v.from ?? v.i); if (b >= 0) v.i = b } this.emit('down', { id: v.id, i: v.i, kind }) }
    else { v.dead = true; if (v.side === 'foe') { S.kills++; if (kind === 'fall') S.falls++ } this.emit('die', { id: v.id, i: v.i, kind, by: by?.id }); if (D.bursts && kind !== 'fall') { const ab = this.abilities[D.bursts]; if (ab) { this.emit('boom', { i: v.i, id: v.id }); for (const i of this.area(v, { ...ab, shape: 'blast' }, v.i)) this.blow(i, v.i, ab.damage ?? 2, ab.element === 'fire' || ab.lay === 'fire') } } }
  }
  heal(v: BattleUnit, n: number) { const k = Math.min(n, v.max - v.hp); v.hp += k; this.emit('heal', { id: v.id, n: k, left: v.hp }) }
  give(v: BattleUnit, k: BattleState, n: number, by?: BattleUnit) {
    if (!STATES[k]) fail(`A battle has no state "${k}".`, `It has: ${Object.keys(STATES).join(', ')}.`); const D = this.def(v); if ((k === 'burn' && (D.resists?.includes('fire') || this.S.tile[v.i] === '-')) || (k === 'freeze' && D.resists?.includes('ice')) || (k === 'poison' && D.resists?.includes('poison'))) return
    if (D.boss && (k === 'freeze' || k === 'sleep' || k === 'stun')) k = 'slow'; if (k === 'burn' && v.st.freeze) { delete v.st.freeze; this.emit('state', { id: v.id, k: 'freeze', n: 0 }); return } if (k === 'freeze') delete v.st.burn
    // Whoever is stopped loses what it was about to do.
    if (k === 'freeze' || k === 'stun' || k === 'sleep') { v.watch = 0; this.S.marks = this.S.marks.filter((m) => m.by !== v.id) } if (k === 'taunt') v.by = by?.id; v.st[k] = Math.max(v.st[k] ?? 0, n); this.emit('state', { id: v.id, k, n })
  }
  /** Throws somebody n squares: off cliffs, into walls, friends, fire and water. */
  push(v: BattleUnit, d: number, n: number, by?: BattleUnit) {
    const S = this.S, D = this.def(v); n -= D.heavy ?? 0; if (n <= 0) { if (D.heavy) this.emit('bump', { id: v.id, i: v.i, firm: true }); return } v.watch = 0
    for (let k = 0; k < n; k++) {
      const a = v.i, b = this.go(a, d)
      if (b < 0) { if (S.rim && !D.flies) { this.emit('fall', { id: v.id, i: a, d, off: true }); this.drown(v, by) } else { this.emit('bump', { id: v.id, i: a, d }); this.hurt(v, 1, 'bump', by) } return }
      const w = this.on(b), o = S.obj[b]
      if ((o && !o.open && !(D.flies && !this.tall(b))) || S.h[b] > S.h[a] + (this.ramp(b) || this.ramp(a) ? 1 : 0)) { this.emit('bump', { id: v.id, i: a, to: b, d }); if (o && !o.open) this.shoveInto(b, d, by); if (this.live(v)) this.hurt(v, 1, 'bump', by); return }
      if (w) { this.emit('bump', { id: v.id, i: a, to: b, d, b: w.id }); this.hurt(v, 1, 'bump', by); if (this.live(w)) this.hurt(w, 1, 'bump', by); return }
      v.from = a; v.i = b; this.emit('push', { id: v.id, from: a, i: b, d }); if (this.gap(b) && !D.flies && !(S.tile[b] === '~' && D.swims)) { this.emit('fall', { id: v.id, i: b, d, water: S.tile[b] === '~' }); this.drown(v, by); return }
      const drop = S.h[a] - S.h[b]; if (drop > 1 && !D.flies) { this.emit('fall', { id: v.id, i: b, d, drop }); this.hurt(v, (drop - 1) * 2, 'drop', by); if (!this.live(v)) return; break }
      if (S.tile[b] === 'i' && k === n - 1) n++                                                       // ice carries on
      if (S.fire[b] > 0 && !D.flies) { this.hurt(v, 1, 'fire', by); if (!this.live(v)) return; this.give(v, 'burn', 2) } if (S.tile[b] === '-' || S.tile[b] === '~') delete v.st.burn
    }
    this.land(v)
  }
  private land(v: BattleUnit) { const S = this.S; if (!this.live(v)) return; if (this.gap(v.i) && !this.def(v).flies && !(S.tile[v.i] === '~' && this.def(v).swims)) { this.emit('fall', { id: v.id, i: v.i, d: v.face, water: S.tile[v.i] === '~' }); this.drown(v) } else this.arrive(v) }
  /** Into a drop or deep water: the end, except for bosses, who climb out again. */
  private drown(v: BattleUnit, by?: BattleUnit) { const S = this.S; if (this.def(v).boss) { const b = this.nearest(v.from ?? v.i); if (b >= 0) { v.i = b; if (v.side === 'foe') S.falls++; this.hurt(v, 5, 'drop', by); if (this.live(v)) this.emit('leap', { id: v.id, from: -1, i: b }); return } } v.hp = 0; this.end(v, 'fall', by) }
  nearest(i: number): number { let best = -1, bd = 1e9; for (let j = 0; j < this.S.h.length; j++) if (this.free(j) && !this.S.fire[j]) { const d = this.dist(i, j) + Math.abs(this.S.h[i] - this.S.h[j]) * 0.6; if (d < bd) { bd = d; best = j } } return best }

  // ---- things and elements
  /** Somebody is thrown against a thing. */
  private shoveInto(i: number, d: number, by?: BattleUnit) { const o = this.S.obj[i]!; if (THINGS[o.k].rolls) this.shove(i, d, by); else this.bash(i, 2, d) }
  private bash(i: number, n: number, d: number, fire = false) {
    const S = this.S, o = S.obj[i]; if (!o) return; const T = THINGS[o.k]; if (T.rolls) { this.shove(i, d); return } if (T.hp > 90) { if (o.k === 'brazier') { const j = this.go(i, d); this.light(i); if (j >= 0) this.light(j) } return }
    o.hp -= n; if (o.hp > 0) { this.emit('thing', { i, k: o.k, hp: o.hp, d }); return } S.obj[i] = null; S.broke++; this.changed(); this.emit('thing', { i, k: o.k, gone: true, d }); if (S.keep.includes(i) && S.aim === 'break') S.saved++
    if (T.boom) { this.emit('boom', { i, k: o.k }); for (const j of this.cellsWithin(i, S.hex ? 1 : 1.5)) if (Math.abs(S.h[j] - S.h[i]) <= 2) this.blow(j, i, 3, true) }
    else if (T.falls) this.topple(i, d, o.k); else if (T.slides) this.slide(i, d); void fire
  }
  /** An explosion reaches a square. */
  private blow(j: number, from: number, n: number, fire: boolean) { const v = this.on(j); if (v) { this.hurt(v, n, 'blast'); if (this.live(v) && j !== from) this.push(v, this.dirTo(from, j), 1) } if (j !== from && this.S.obj[j]) this.bash(j, n, this.dirTo(from, j), fire); if (this.S.tile[j] === 'i') this.crack(j); if (fire) this.light(j) }
  /** A tree or pillar comes down over two squares. Over a gap it makes a bridge. */
  private topple(i: number, d: number, k: string) {
    const S = this.S, cells: number[] = []; let j = i; for (let n = 0; n < 2; n++) { j = this.go(j, d); if (j < 0 || S.h[j] > S.h[i] + 1 || this.tall(j)) break; cells.push(j) } this.emit('tree', { i, k, cells, d })
    for (const c of cells) { const v = this.on(c); if (v) { this.hurt(v, 3, 'crush'); if (this.live(v)) this.give(v, 'stun', 1) } if (S.obj[c]) this.bash(c, 3, d) }
    const a = cells[0], left = k === 'pillar' ? 'stones' : 'log'; if (a === undefined) return; if (cells.some((c) => this.gap(c))) { for (const c of cells) if (this.gap(c)) { S.tile[c] = '='; this.emit('tile', { i: c, to: '=' }) } } else if (this.free(a) && S.tile[a] !== '-') { S.obj[a] = { k: left, hp: THINGS[left].hp }; this.emit('thing', { i: a, k: left, put: true, quiet: true, d }) } this.changed()
  }
  /** Hanging snow comes down the slope and takes along whom it meets. */
  private slide(i: number, d: number) {
    const S = this.S; let j = i, low = d; for (let q = 0; q < this.dirs; q++) { const n = this.go(i, q); if (n >= 0 && S.h[n] < S.h[this.go(i, low) < 0 ? i : this.go(i, low)]) low = q } const cells: number[] = []; for (let n = 0; n < 4; n++) { j = this.go(j, low); if (j < 0 || S.h[j] > S.h[i]) break; cells.push(j) } this.emit('slide', { i, cells, d: low })
    for (const c of cells.slice().reverse()) { S.fire[c] = 0; if (S.obj[c] && THINGS[S.obj[c]!.k].hp < 9) this.bash(c, 9, low); const v = this.on(c); if (v) { this.hurt(v, 2, 'snow'); if (this.live(v)) this.push(v, low, 2) } if (S.tile[c] === '.' || S.tile[c] === ',') { S.tile[c] = 's'; this.emit('tile', { i: c, to: 's' }) } } this.changed()
  }
  /** A boulder or barrel starts rolling. */
  private shove(i: number, d: number, by?: BattleUnit) {
    const S = this.S, o = S.obj[i]; if (!o || d < 0) return; if (!THINGS[o.k].rolls) return; const way = [i]; let j = i; S.obj[i] = null; const boom = !!THINGS[o.k].boom
    for (let n = 0; n < 6; n++) { const b = this.go(j, d); if (b < 0) break; if (S.h[b] > S.h[j] || (S.obj[b] && !S.obj[b]!.open)) { if (S.obj[b] && !THINGS[S.obj[b]!.k].rolls) this.bash(b, 4, d); break } way.push(j = b); const v = this.on(b); if (v) { this.hurt(v, boom ? 1 : 4, 'crush', by); if (this.live(v)) { way.pop(); j = way[way.length - 1]; break } } if (this.gap(b)) break; if (!boom && n > 2 && S.h[b] === S.h[way[way.length - 2]]) break }
    this.emit('thing', { i, k: o.k, roll: way }); if (this.gap(j)) { this.emit('thing', { i: j, k: o.k, gone: true, sunk: true }) } else if (!S.obj[j] && !this.on(j)) S.obj[j] = o; this.changed()
  }
  private touch(i: number, ab: Ability) {
    const S = this.S; if (ab.element === 'fire') { if (S.tile[i] === 'i') this.crack(i); if (this.burns(i) || ab.lay === 'fire') this.light(i) }
    if (ab.element === 'ice') { if (S.fire[i]) { S.fire[i] = 0; this.emit('out', { i }) } if (S.tile[i] === '~' || S.tile[i] === '-') { S.tile[i] = 'i'; this.emit('tile', { i, to: 'i' }) } }
    if (ab.element === 'wind' && S.smoke[i]) { S.smoke[i] = 0; this.changed(); this.emit('smoke', { i, n: 0 }) }
  }
  private crack(i: number) { const S = this.S; S.tile[i] = '~'; this.emit('tile', { i, to: '~' }); const v = this.on(i); if (v && !this.def(v).flies && !this.def(v).swims) { this.emit('fall', { id: v.id, i, d: v.face, water: true }); v.from = this.beside(i).find((j) => this.free(j)); this.drown(v) } }
  private lay(i: number, what: NonNullable<AbilityOptions['lay']>) { const S = this.S; if (what === 'fire') this.light(i, true); else if (what === 'smoke') { S.smoke[i] = 3; this.changed(); this.emit('smoke', { i, n: 3 }) } else if (what === 'ice') { if (S.fire[i]) { S.fire[i] = 0; this.emit('out', { i }) } if (S.tile[i] !== '#' && S.tile[i] !== '=' && !S.obj[i]) { S.tile[i] = 'i'; this.emit('tile', { i, to: 'i' }) } } else if (what === 'oil') { if (!this.gap(i) && S.tile[i] !== '-') { S.tile[i] = 'o'; this.emit('tile', { i, to: 'o' }) } } else { if (S.fire[i]) { S.fire[i] = 0; this.emit('out', { i }) } if (S.tile[i] === 'o') { S.tile[i] = '.'; this.emit('tile', { i, to: '.' }) } } }
  light(i: number, force = false) { const S = this.S; if (i < 0 || S.fire[i] || S.tile[i] === '~' || S.tile[i] === '-' || S.tile[i] === '#') return; if (!force && !this.burns(i)) return; S.fire[i] = this.burns(i) ? 3 : 2; this.emit('fire', { i }); const v = this.on(i); if (v && !this.def(v).flies) this.give(v, 'burn', 2) }
  /** The squares the fire will take next. */
  kindling(): number[] { const S = this.S, l = new Set<number>(); for (let i = 0; i < S.fire.length; i++) if (S.fire[i] > 0) for (let d = 0; d < this.dirs; d++) if (S.wind < 0 || d === S.wind) { const j = this.go(i, d); if (j >= 0 && this.burns(j)) l.add(j) } return [...l] }

  // ---- turns
  /** Makes a fighter and puts it on a square, or the free one nearest to it. */
  add(k: string, side: BattleSide, i: number, o: Partial<BattleUnit> = {}): BattleUnit | null {
    if (!this.kinds[k]) fail(`A battle has no fighter "${k}".`, `It has: ${Object.keys(this.kinds).join(', ')}.`); const D = this.kinds[k], S = this.S; if (!this.free(i) && !(D.flies && i >= 0 && !this.on(i) && !S.obj[i])) i = this.nearest(i); if (i < 0) return null
    const hard = side === 'foe' ? (S.level === 2 ? Math.max(1, Math.round(D.hp * 0.15)) : S.level === 0 ? -Math.round(D.hp * 0.15) : 0) : S.level === 0 && !D.guest ? 2 : 0, hp = Math.max(1, D.hp + hard + (o.hpMore ?? 0))
    const u: BattleUnit = { id: S.nid++, k, side, i, hp, max: hp, face: side === 'hero' ? 0 : this.dirs / 2, name: sourceOf(D.name ?? D.title), left: 0, act: 0, ans: true, watch: 0, shield: 0, energy: D.energy ?? 3, cd: {}, used: {}, st: {}, more: [], hpMore: 0, power: 0, ...o }; u.hp = Math.min(u.hp, u.max); u.left = this.speed(u); u.act = 1; S.units.push(u); return u
  }
  private fresh(side: BattleSide) {
    for (const u of this.S.units) if (u.side === side && this.live(u)) {
      if (this.def(u).energy !== undefined || u.energy < 3) u.energy = Math.min(this.def(u).energy ?? 3, u.energy + 1); for (const k in u.cd) if (u.cd[k] > 0) u.cd[k]--; u.ans = true; u.watch = 0; delete u.st.guard
      if (u.st.burn) { this.hurt(u, 1, 'fire'); } if (this.live(u) && u.st.poison) this.hurt(u, 1, 'poison'); u.left = this.speed(u); u.act = this.can(u) ? 1 : 0
    }
  }
  private wear(side: BattleSide) { for (const u of this.S.units) if (u.side === side && this.live(u)) for (const k of Object.keys(u.st) as BattleState[]) if (k !== 'guard' && --u.st[k]! <= 0) { delete u.st[k]; this.emit('state', { id: u.id, k, n: 0 }) } }
  /** Ends the heroes' turn: warned blows land, the foes think and act, fire and smoke move, and the next turn begins. */
  finish(think: (r: BattleRules, u: BattleUnit) => BattleOrder | null): BattleEvent[] {
    const n = this.ev.length; if (!this.pass()) return []
    for (const u of this.order()) { if (this.S.over) break; if (!this.live(u) || !this.can(u) || !this.landing(u)) continue; const o = think(this, u); if (o) this.act(o); this.judge() }
    this.close(); return this.ev.slice(n)
  }
  /** The foes in the order in which they act. */
  order(): BattleUnit[] { return this.S.units.filter((x) => x.side === 'foe').sort((a, b) => (this.def(b).speed ?? 5) - (this.def(a).speed ?? 5) || a.id - b.id) }
  /** The heroes are done: now it is the foes' turn. Two people use this and close() instead of finish(). */
  pass(): boolean { const S = this.S; if (S.over) return false; this.wear('hero'); S.side = 'foe'; this.emit('turn', { side: 'foe', n: S.turn }); this.fresh('foe'); this.judge(); return true }
  /** A blow that was announced lands. Can its owner still act? */
  landing(u: BattleUnit): boolean { const S = this.S, m = S.marks.find((x) => x.by === u.id); if (!m) return true; this.use(u, this.abilities[m.ab], m.at, true); S.marks = S.marks.filter((x) => x !== m); u.act = 0; this.judge(); return !S.over && this.live(u) }
  /** The foes are done: fire, smoke, and the next turn. */
  close() {
    const S = this.S; if (!S.over) { this.wear('foe'); this.world(); this.judge(true) } S.side = 'hero'
    if (!S.over) { S.turn++; this.emit('turn', { side: 'hero', n: S.turn }); this.waves(); this.fresh('hero'); this.judge() }
  }
  /** Fire runs with the wind, smoke drifts, things burn down. */
  private world() {
    const S = this.S, next = this.kindling()
    for (let i = 0; i < S.fire.length; i++) if (S.fire[i] > 0) { const v = this.on(i); if (v && !this.def(v).flies) { this.hurt(v, 1, 'fire'); if (this.live(v)) this.give(v, 'burn', 2) } if (--S.fire[i] <= 0) { const o = S.obj[i], t = S.tile[i]; this.emit('out', { i }); if (o && THINGS[o.k].burns) { S.obj[i] = null; S.broke++; if (S.keep.includes(i) && S.aim === 'break') S.saved++; this.changed(); this.emit('thing', { i, k: o.k, gone: true, burnt: true }) } if (t === 'g' || t === 'o') { S.tile[i] = 'a'; this.emit('tile', { i, to: 'a' }) } else if (t === '=') { S.tile[i] = '#'; this.emit('tile', { i, to: '#' }); const w = this.on(i); if (w && !this.def(w).flies) { this.emit('fall', { id: w.id, i, d: w.face }); w.from = this.beside(i).find((j) => this.free(j)); this.drown(w) } } } else if (S.obj[i]?.k === 'barrel') this.bash(i, 9, 0) }
    for (const i of next) this.light(i)
    if (S.smoke.some((n) => n > 0)) { const was = S.smoke.slice(); S.smoke.fill(0); for (let i = 0; i < was.length; i++) if (was[i] > 1) { const j = S.wind < 0 ? i : this.go(i, S.wind); if (j >= 0) S.smoke[j] = Math.max(S.smoke[j], was[i] - 1) } this.changed(); this.emit('smoke', { all: S.smoke.slice() }) }
  }
  private waves() { const S = this.S; for (const w of S.waves) if (!w.seen && w.turn <= S.turn) { w.seen = true; this.emit('wave', { text: w.text, n: w.foes.length }); w.foes.forEach((k, n) => { const u = this.add(k, 'foe', S.gates[n % Math.max(1, S.gates.length)] ?? 0); if (u) { u.awake = true; this.emit('spawn', { id: u.id, wave: true }) } }) } }
  /** Is it over? late: at the end of a whole round. */
  judge(late = false) {
    const S = this.S; if (S.over) return; const foes = this.team('foe'), heroes = this.fighters(), all = S.units.filter((u) => u.side === 'hero' && !u.owner), guests = all.filter((u) => this.def(u).guest), more = S.waves.some((w) => !w.seen), won = (why: string) => { S.over = 'won'; S.why = why; this.emit('over', { won: true }) }, lost = (why: string) => { S.over = 'lost'; S.why = why; this.emit('over', { won: false }) }
    if (S.aim === 'protect' && S.keep.some((i) => !S.obj[i])) return lost(t`What you protected is lost.`); const dead = guests.find((u) => u.dead || u.down); if (dead) return lost(t`${dead.name} is lost.` /* somebody who had to be protected */)
    if (S.aim === 'reach' && S.saved > 0 && !heroes.length) return won(t`You are through.` /* everybody got to the other side */); if (!heroes.length) return lost(t`Nobody is left standing.`); if (S.aim === 'boss' && !foes.some((u) => this.def(u).boss) && !more) return won(t`The leader has fallen.` /* the foes' leader */)
    if (S.aim === 'break' && S.keep.every((i) => !S.obj[i])) return won(t`It is broken.` /* the beacon that had to be broken */); if (S.aim === 'escort' && guests.length && guests.every((u) => u.gone)) return won(t`They are safe.` /* those who had to be brought to safety */)
    if (late && S.aim === 'hold') { const ours = S.holds.some((i) => this.on(i)?.side === 'hero'), theirs = S.holds.some((i) => this.on(i)?.side === 'foe'); if (ours && !theirs) S.held++; if (S.held >= S.turns) return won(t`The place is yours.` /* held for long enough */) }
    if (late && (S.aim === 'last' || S.aim === 'protect') && S.turn >= S.turns) return won(t`You held out.`); if (!foes.length && !more && S.aim !== 'break' && S.aim !== 'reach' && S.aim !== 'escort') won(t`Nobody is left to fight.`)
  }
}
