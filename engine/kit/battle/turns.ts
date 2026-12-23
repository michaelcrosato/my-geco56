// Turns for any game of thought: whose move it is, what is allowed, taking back, saving, and somebody to play against.
import type { Game } from '../../game'
import { check, fail } from '../../core/errors'

export interface TurnsOptions<S = any, M = any> {
  /** Everything that counts, as plain data: board, hands, points. */
  state: S
  /** Who takes turns: ['white', 'black']. Default ['one', 'two']. */
  sides?: string[]
  /** All a side may do now. */
  moves: (state: S, side: string) => M[]
  /** Carries out a move by changing the state it is given. Return a side to say who comes next, for another go. */
  play: (state: S, move: M, side: string) => string | void
  /** Who has won, 'draw', or nothing while it goes on. Default: whoever cannot move has lost. */
  over?: (state: S, side: string) => string | undefined | false
  /** How good the state is for a side, for the computer: material, points. Without it the computer tries games out to their end. */
  score?: (state: S, side: string) => number
  /** Runs after every move, also the computer's: (move, side, turns). */
  onMove?: (move: M, side: string, t: Turns<S, M>) => void
  onOver?: (winner: string, t: Turns<S, M>) => void
  /** Keeps the game under this name and goes on with it next time. */
  saves?: string
}
export interface ThinkOptions { /** Moves it looks ahead. Default 3. */ depth?: number; /** Positions it may look at: 3000 takes a phone about a tenth of a second. */ nodes?: number; /** 0 plays its best, 1 anything. */ slips?: number }
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x))

export class Turns<S = any, M = any> {
  state: S; /** Whose move it is. */ side: string; /** Moves made. */ count = 0; /** Set when it is over: a side, or 'draw'. */ winner?: string; private past: string[] = []; readonly sides: string[]
  constructor(readonly g: Game, readonly o: TurnsOptions<S, M>) {
    this.sides = o.sides ?? ['one', 'two']; if (this.sides.length < 1) fail('g.turns() has no sides.', "Example: sides: ['white', 'black']."); this.state = copy(o.state); this.side = this.sides[0]; const s = o.saves && (g.save as any)[`$turns_${o.saves}`]; if (s) this.read(s)
  }
  private read(s: string) { const x = JSON.parse(s); this.state = x.state; this.side = x.side; this.count = x.count; this.winner = undefined }
  private write() { return JSON.stringify({ state: this.state, side: this.side, count: this.count }) }
  private after(state: S, move: M, side: string): string { const n = this.o.play(state, move, side); if (n && !this.sides.includes(n)) fail(`play() says "${n}" comes next, which is no side.`, `Sides: ${this.sides.join(', ')}.`); return n || this.sides[(this.sides.indexOf(side) + 1) % this.sides.length] }
  private end(state: S, side: string, any: boolean): string | undefined { const w = this.o.over?.(state, side); return w || (!any ? (this.o.over ? 'draw' : this.sides.find((x) => x !== side) ?? 'draw') : undefined) }
  /** What the side to move may do. */
  moves(): M[] { return this.winner ? [] : this.o.moves(this.state, this.side) }
  /** Makes a move, given as one of moves() or an equal one. False if it is not allowed. */
  play(move: M): boolean {
    const id = JSON.stringify(move); if (!this.moves().some((m) => JSON.stringify(m) === id)) return false; this.past.push(this.write()); const who = this.side; this.side = this.after(this.state, move, who); this.count++; const w = this.end(this.state, this.side, this.o.moves(this.state, this.side).length > 0); if (w) this.winner = w
    if (this.o.saves) { if (w) delete (this.g.save as any)[`$turns_${this.o.saves}`]; else (this.g.save as any)[`$turns_${this.o.saves}`] = this.write() } this.o.onMove?.(move, who, this); if (w) this.o.onOver?.(w, this); return true
  }
  /** Takes back the last move, or several. */
  undo(n = 1): boolean { if (this.past.length < n || n < 1) return false; let s = ''; while (n--) s = this.past.pop()!; this.read(s); if (this.o.saves) (this.g.save as any)[`$turns_${this.o.saves}`] = s; return true }
  /** The computer's choice for the side to move: the same on every machine. */
  best(o: ThinkOptions = {}): M | undefined {
    check(o, 'ThinkOptions', 'turns.best'); const g = this.g, list = this.moves(), me = this.side; if (list.length < 2) return list[0]; if (o.slips && g.rng.next() < o.slips) return g.rng.pick(list); let left = o.nodes ?? 3000; const start = JSON.stringify(this.state), score = this.o.score
    if (!score) { const won = list.map(() => 0), tries = Math.max(4, Math.floor(left / list.length / 12)); list.forEach((m, k) => { for (let t = 0; t < tries; t++) { const s = JSON.parse(start) as S; let side = this.after(s, m, me), w: string | undefined, n = 0; for (;;) { const l = this.o.moves(s, side); w = this.end(s, side, l.length > 0); if (w || n++ > 200) break; side = this.after(s, g.rng.pick(l), side) } won[k] += w === me ? 1 : w === 'draw' || !w ? 0.5 : 0 } }); return list[won.indexOf(Math.max(...won))] }
    const worth = (s: S) => this.sides.reduce((a, x) => a + (x === me ? 1 : -1 / Math.max(1, this.sides.length - 1)) * score(s, x), 0)
    const look = (s: S, side: string, d: number, a: number, b: number): number => {
      const l = this.o.moves(s, side), w = this.end(s, side, l.length > 0); if (w) return w === me ? 1e6 + d : w === 'draw' ? 0 : -1e6 - d; if (d <= 0 || left <= 0) return worth(s); const text = JSON.stringify(s), mine = side === me; let v = mine ? -Infinity : Infinity
      for (const m of l) { left--; const t = JSON.parse(text) as S, x = look(t, this.after(t, m, side), d - 1, a, b); if (mine) { v = Math.max(v, x); a = Math.max(a, v) } else { v = Math.min(v, x); b = Math.min(b, v) } if (a >= b) break } return v
    }
    let best = list[0], order = list.slice(); for (let d = 1; d <= (o.depth ?? 3) && left > 0; d++) { let top = -Infinity, now = best; const marks: [M, number][] = []; for (const m of order) { left--; const s = JSON.parse(start) as S, v = look(s, this.after(s, m, me), d - 1, top, Infinity); marks.push([m, v]); if (v > top) { top = v; now = m } if (left <= 0) break } if (left > 0 || d === 1) { best = now; order = marks.sort((x, y) => y[1] - x[1]).map((x) => x[0]) } } return best
  }
}
export const openTurns = <S, M>(g: Game, o: TurnsOptions<S, M>) => { check(o, 'TurnsOptions', 'g.turns'); if (typeof o.moves !== 'function' || typeof o.play !== 'function') fail('g.turns() needs moves and play.', "Example: g.turns({ state: { heap: 21 }, moves: (s) => [1, 2, 3].filter((n) => n <= s.heap), play: (s, n) => { s.heap -= n } })."); return new Turns<S, M>(g, o) }
