// Rounds for party and versus games: places, countdown, who is still in, points, sudden death, a winner's circle and a rematch.
import type { Game, Plugin } from '../game'
import type { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { check, fail } from '../core/errors'
import type { Place } from '../core/math'

export interface MatchOptions {
  /** Round wins needed to take the match. Default 3. */
  to?: number
  /** Plays exactly this many rounds instead; whoever won most of them wins. */
  rounds?: number
  /** Sets a round up: put everybody in place, reset the arena. Runs before the countdown. n counts from 1. */
  round: (n: number, match: Match) => void
  /** Is this player still in? Default: their entity is alive. When one is left (or one team), the round is theirs. Pass false when nobody can be out and only points count. */
  still?: ((p: Player, match: Match) => boolean) | false
  /** First to this many points wins the round. Give points with match.point(player). */
  points?: number
  /** Longest a round may take. Then late() runs once; without it the round goes to whoever has most points in it. */
  seconds?: number
  /** Sudden death: make the arena shrink, the water rise … The round goes on until somebody wins it. */
  late?: (match: Match) => void
  /** Seconds of "3, 2, 1" before each round. Default 3. 0 starts at once. */
  countdown?: number
  /** Plays in teams: gives the name of a player's team. */
  team?: (p: Player) => string
  /** What a round is called on the screen. Default 'Round'. */
  label?: string
  /** Shows everybody's wins at the top. Default true. */
  board?: boolean
  /** Runs at the end instead of the winner's circle and the result panel. */
  done?: (winner: Player | undefined, match: Match) => void
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** A match in progress. */
export class Match {
  /** The round being played, from 1. */ n = 0
  /** True while people may move and score: not in the countdown and not after the round. */ running = false
  /** Seconds this round has been going. */ time = 0
  /** Who won the last round. */ last?: Player
  /** Who won it all. */ winner?: Player
  private got = new Map<Player, number>(); private won = new Map<string, number>(); private ended: { by?: Player } | null = null; private lateDone = false
  constructor(readonly g: Game, readonly o: MatchOptions) { g.update((dt) => this.tick(dt)); this.board(); g.after(0, () => void this.play()) }
  private side(p: Player) { return this.o.team?.(p) ?? 'p' + p.index }
  /** Rounds won by a player, or by their team. */ wins(p: Player) { return this.won.get(this.side(p)) ?? 0 }
  /** Points a player has in this round. */ points(p: Player) { return this.got.get(p) ?? 0 }
  /** Everybody who is still in. */ get left(): Player[] { const s = this.o.still; return this.g.players.filter((p) => s === false ? true : s ? s(p, this) : !!p.entity?.alive) }
  /** Gives a point. */
  point(p: Player, n = 1) { if (!this.running) return; const v = this.points(p) + n; this.got.set(p, v); this.g.emit('point', p, v); if (this.o.points && v >= this.o.points) this.end(p) }
  /** Ends the round now, by rules of your own. Without a player it is a draw. */
  end(by?: Player) { if (this.running && !this.ended) this.ended = { by } }
  /**
   * Puts everybody in place for a round, once round the list of places. make builds a player's body and is called every round, so nobody
   * needs to be mended: m.place(spots, (p, at) => g.creature(p.data.kind ?? 'panda', { pos: at, control: p, camera: false })).
   */
  place(spots: Place[], make: (p: Player, at: Place) => Entity) {
    if (!Array.isArray(spots) || !spots.length) fail('match.place() needs a list of places.', 'Example: m.place([[-4, 0], [4, 0]], (p, at) => g.character(...)).')
    this.g.players.forEach((p, i) => { p.entity?.remove(); p.entity = undefined; const e = make(p, spots[i % spots.length]); if (!e) fail('The function given to match.place() must return the body it made.', 'Write (p, at) => g.character(\'toy_knight\', { pos: at, control: p }), without braces around it or with return.'); p.entity ??= e })
  }
  private hold(on: boolean) { for (const p of this.g.players) { const e: any = p.entity; if (!e) continue; if ('rooted' in e) e.rooted = on ? 99 : 0; if ('held' in e && typeof e.drive === 'function') e.held = on } }
  private tick(dt: number) {
    if (!this.running) return; const { o, g } = this; this.time += dt
    if (o.still !== false && g.players.length > 1) { const sides = new Set(this.left.map((p) => this.side(p))); if (sides.size <= 1) this.end(this.left[0]) }
    if (o.seconds && this.time >= o.seconds && !this.lateDone) { this.lateDone = true; if (o.late) { g.hud?.banner('Sudden death!', undefined, 1.6); g.sfx?.('alarm', { volume: 0.5 }); o.late(this) } else { const top = [...g.players].sort((a, b) => this.points(b) - this.points(a)), lead = this.points(top[0]) > this.points(top[1] ?? top[0]) || top.length === 1; this.end(lead ? top[0] : undefined) } }
  }
  private async play() {
    const { g, o } = this, name = o.label ?? 'Round', to = o.to ?? 3
    for (;;) {
      this.n++; this.time = 0; this.got.clear(); this.ended = null; this.lateDone = false
      o.round(this.n, this); this.hold(true); g.emit('round', this.n)
      const c = o.countdown ?? 3
      if (c > 0) { g.hud?.banner(o.rounds ? `${name} ${this.n} of ${o.rounds}` : `${name} ${this.n}`, undefined, 1.1); await g.wait(1.2); for (let i = c; i > 0; i--) { g.hud?.banner(String(i), undefined, 0.75); g.sfx?.('countdown', { pitch: 1 }); await g.wait(0.8) } g.hud?.banner('Go!', undefined, 0.7); g.sfx?.('go') }
      this.hold(false); this.running = true
      await g.until(() => this.ended); this.running = false
      const by = this.ended!.by; this.last = by; if (by) this.won.set(this.side(by), this.wins(by) + 1); for (const p of g.players) p.score = this.wins(p); this.board(); g.emit('roundover', by, this.n)
      const best = Math.max(0, ...this.won.values()), over = o.rounds ? this.n >= o.rounds && [...this.won.values()].filter((v) => v === best).length < 2 : best >= to
      const e: any = by?.entity; if (e?.alive) { e.safe = 99; if (!over) g.fx?.('confetti', e, { scale: 0.8 }); if (e.can?.('cheer')) void e.play('cheer') } g.slowmo?.(0.35, 0.6)
      if (over) { await g.wait(1.1); this.finish([...g.players].sort((a, b) => this.wins(b) - this.wins(a))[0]); return }
      await g.wait(0.7); g.hud?.standings(by ? `${o.team ? this.side(by) : by.name} takes it!` : 'A draw!', this.table(true, by), { seconds: 2.6 }); await g.wait(2.9)
    }
  }
  private finish(w: Player) {
    const { g, o } = this; this.winner = w; g.emit('matchover', w); if (o.done) { o.done(w, this); return }
    const e: any = w.entity, title = `${o.team ? this.side(w) : w.name} ${o.team ? 'win' : 'wins'}!`, scores = this.table(false)
    if (e) { g.camera.follow(e, { mode: 'orbit', distance: Math.max(3.6, (e.height ?? 1.5) * 2.6), spin: 0.35 }); g.fx?.('fireworks', e); g.fx?.('confetti', e, { scale: 1.4 }); e.face?.(g.camera.three.position); if (e.can?.('dance')) void e.play('dance', { loop: true }); else if (e.can?.('cheer')) void e.play('cheer', { loop: true }) }
    const mine = g.players.filter((p) => p.local && !p.bot), won = mine.length !== 1 || (o.team ? this.side(mine[0]) === this.side(w) : mine[0] === w); g.after(1.2, () => won ? g.win({ title, scores, delay: 0.8 }) : g.lose({ title, scores, delay: 0.8 }))
  }
  /** Who has won how often, and what the last round has changed. */
  private table(fresh: boolean, by?: Player) {
    const { g } = this, all = g.players.map((p) => ({ p, score: this.wins(p), gain: by && this.side(p) === this.side(by) ? 1 : 0 })), place = (l: number[], x: number) => l.filter((y) => y > x).length + 1, now = all.map((x) => x.score), before = all.map((x) => x.score - x.gain)
    return all.map(({ p, score, gain }, i) => ({ name: p.name, score, color: p.color, ...(this.o.team ? { text: this.side(p) } : {}), place: place(now, score), ...(fresh ? { gain, was: place(before, before[i]) } : { was: place(now, score) }) }))
  }
  private board() {
    if (this.o.board === false || !this.g.hud) return; const seen = new Set<string>(), to = this.o.to ?? 3
    const chips = this.g.players.filter((p) => { const s = this.side(p); return !seen.has(s) && seen.add(s) }).map((p) => { const w = this.wins(p), pips = this.o.rounds ? `<b>${w}</b>` : Array.from({ length: to }, (_, i) => `<i style="display:inline-block;width:.62em;height:.62em;border-radius:50%;margin-left:.22em;background:${i < w ? p.color : 'transparent'};box-shadow:0 0 0 .1em ${p.color}"></i>`).join(''); return `<span class="chip" style="margin:0 .55em;--c:${p.color}"><span class="face" data-who="${p.index}"></span>${esc(this.o.team ? this.side(p) : p.name)}${pips}</span>` })
    this.g.hud.html('match', `<div style="display:flex;flex-wrap:wrap;justify-content:center;row-gap:.2em">${chips.join('')}</div>`, { at: 'top' })
  }
}
declare module '../game' {
  interface Game {
    /** Rounds for party and versus games, with countdown, wins, sudden death, a winner's circle and a rematch: g.match({ to: 3, round: (n, m) => m.place(spots, (p, at) => …) }). */
    match(o: MatchOptions): Match
  }
}
export const matchPlugin: Plugin = {
  name: 'match',
  install(g) {
    g.match = (o) => { check(o, 'MatchOptions', 'g.match'); if (typeof o?.round !== 'function') fail('g.match() needs a round function that puts everybody in place.', "Example: g.match({ to: 3, round: (n, m) => m.place([[-4, 0], [4, 0]], (p, at) => g.creature('panda', { pos: at, control: p, camera: false })) })."); return new Match(g, o) }
  },
}
