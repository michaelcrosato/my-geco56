// Rounds for party and versus games: places, countdown, who is still in, points, sudden death, a winner's circle and a rematch.
import { Vector3 } from 'three'
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { check, fail, guard, report } from '../core/errors'
import { damp, yawOf, type Place } from '../core/math'
import { RANK, type Room } from '../ui/room'
import { Arena, type MatchArenaOptions } from './match/arena'
import { Spirit, spiritsReady, type OutKind } from './match/spirit'
import { Marks } from './match/marks'
import { Guests } from './match/guests'
import { blow, shove, type BlowOptions, type ShoveOptions } from './match/blow'
import { footingOf } from '../ai/footing'
import type { ReplayOptions } from './replay'
import { splitTitle } from '../ui/letters'
import { styles } from '../ui/mirror'
import { num, shown, t } from '../ui/lines'
import { away, bare, type Owned } from './owned'
import { field, fighter, likeness } from './match/heat'
import type { Figure } from './figure'
import type { Race, RaceOptions } from './race/race'
export type { MatchArenaOptions } from './match/arena'
export type { OutKind } from './match/spirit'
export type { BlowOptions, ShoveOptions } from './match/blow'

export interface MatchOptions {
  /** Round wins needed to take the match. Default 3. */
  to?: number
  /** Plays exactly this many rounds instead; whoever won most of them wins. With places and nothing else said: 4. */
  rounds?: number
  /** Points for the places of every round, the first one first: [5, 3, 2, 1]. Then the most points win, not the most rounds, and the match ends on the podium. With to, whoever has that many points first. */
  places?: number[]
  /** Sets a round up: put everybody in place, reset the arena. Runs before the countdown. n counts from 1. A g.race called in it makes the round a race of everybody who plays. */
  round: (n: number, match: Match) => void
  /** Who everybody is: a kind of creature, a look, somebody of the library: who: (p) => p.data.animal. They sit at the wheel when a round is a race, stand on the podium, and m.place(spots) makes them. Default: whom m.place made last. */
  who?: (p: Player) => Figure | undefined
  /** Is this player still in? Default: their entity is alive. When one is left (or one team), the round is theirs. Pass false when nobody can be out and only points count. */
  still?: ((p: Player, match: Match) => boolean) | false
  /** The floor of the arena: whoever leaves it is out, wherever they land, and the game says who pushed them. Default: found by itself, whatever everybody starts on. An entity (which may move and shrink), { at, r } or { at, size: [w, d] }, or false where nobody can fall. With still: false nobody is out: true, or one of these, puts whoever leaves it back where they began, and g.on('fell', (player, by) => …) hears of it. */
  arena?: boolean | Entity | MatchArenaOptions
  /** What those who are out do meanwhile: 'cloud' drifts over the fight and blows people about, 'ghost' runs among them and spooks, 'bet' guesses the winner for a safe start into the next round. Default 'cloud' with more than two players; false lets them watch. */
  out?: OutKind | false
  /** First to this many points wins the round, those of a team together. Give points with match.point(player), take some with match.point(player, -5). They stand beside the names, with the time that is left. */
  points?: number
  /** Longest a round may take, default 75. Then late() runs once; without it the leader on points takes the round, and if nobody leads, a ring of fire closes in until one is left. */
  seconds?: number
  /** Sudden death of your own: make the arena shrink, the water rise … If nobody has won 25 seconds later, the ring closes in all the same: a round always ends. */
  late?: (match: Match) => void
  /** Counts down from this before the first round. Default 3. Later rounds begin right after their card. 0 starts all of them at once. */
  countdown?: number
  /** The last blow of a round once more in slow motion, which any button skips. Default true. 'last' only for the one that decides the match, false never, or options of g.replay. */
  replay?: boolean | 'last' | ReplayOptions
  /** Rings in the players' colours on the ground, names over people, and effects that keep off the fighters. Default true. */
  marks?: boolean
  /** Computer players take it easy on whoever is new or has just lost twice, and never come two at a time; the first falls of a newcomer are forgiven. Sharp ones (skill over 0.75) do not. Default true. */
  gentle?: boolean
  /** Actions of your own that hurt or push, so that gentle computer players hold them back as well: ['slap', 'bump']. Known by themselves: attack, heavy, shove, push, dash, kick, punch, fire, shoot, throw, special, grab, slam. */
  strikes?: string[]
  /** Plays in teams: gives the name of a player's team. Those of one team cannot hurt each other; without it everybody fights everybody. */
  team?: (p: Player) => string
  /** What a round is called on its card. Default 'Round'. A function names each: (n) => ['Thunder Drum', 'It tips to the heavy side']. Draw no card of your own: this one never meets the score. */
  label?: string | ((n: number) => string | [string, string])
  /** Shows everybody's wins at the top. Default true. */
  board?: boolean
  /** Runs at the end instead of the winner's circle and the result panel, or the podium. */
  done?: (winner: Player | undefined, match: Match) => void
}
/** What is said of somebody whom a danger of the arena sent home. */
const HURLED: Record<string, (who?: string) => string> = {
  sweeper: (x) => x ? t`${x} is swept away` /* by a turning beam */ : t`You are swept away`, hammer: (x) => x ? t`${x} is hammered out` /* a swinging hammer threw them out of the ring */ : t`You are hammered out`, spinner: (x) => x ? t`${x} is spun out` /* a turning disc threw them out of the ring */ : t`You are spun out`,
  cannon: (x) => x ? t`${x} is shot out` /* a cannonball threw them out of the ring */ : t`You are shot out`, fan: (x) => x ? t`${x} is blown away` /* by a wind machine */ : t`You are blown away`, laser: (x) => x ? t`${x} is zapped` /* by a beam of light */ : t`You are zapped`, ring: (x) => x ? t`${x} is shaken off` /* the floor shook */ : t`You are shaken off`,
}
const esc = (s: string) => shown(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const CSS = `/*world*/.ui-mt-news{left:50%;transform:translateX(-50%)}/*page*/.ui-mt-news{direction:ltr;position:absolute;bottom:calc(7% + var(--g-bottom,0px));display:flex;align-items:center;gap:calc(9*var(--k));padding:calc(6*var(--k)) calc(18*var(--k)) calc(6*var(--k)) calc(7*var(--k));border-radius:99px;background:#10131bd9;color:#fff;font:800 calc(22*var(--k))/1 var(--g-title,system-ui);white-space:nowrap;pointer-events:none;transition:opacity .25s;animation:ui-mt-up .25s both}.ui-mt-news.ui-up{bottom:auto;top:24%}.ui-mt-news.ui-out{opacity:0}.ui-mt-news i{width:calc(42*var(--k));height:calc(42*var(--k));border-radius:50%;overflow:hidden;background:var(--c)}.ui-mt-news canvas,.ui-mt-news img,.ui-mt-snap canvas{width:100%;height:100%;display:block}.ui-mt-news em{font-style:normal;opacity:.75;font-size:.8em}.ui-mt-news b{color:#ffd95a;margin-left:calc(6*var(--k))}/*world*/.ui-mt-snap{position:absolute;left:0;top:0;width:128px;height:128px;opacity:0;pointer-events:none}/*page*/

.ui-mt-pts{margin-left:.45em;font-variant-numeric:tabular-nums}.ui-mt-pts.ui-lead{color:#ffd95a}.ui-mt-hp{position:absolute;left:1.9em;right:.1em;bottom:-.02em;height:.24em;border-radius:9px;background:#000a;overflow:hidden}.ui-mt-hp i{display:block;height:100%;width:100%;border-radius:9px;background:#7be36a;transition:width .25s}
.ui-mt-card{direction:ltr;position:absolute;left:0;right:0;top:12%;display:flex;flex-direction:column;align-items:center;gap:calc(9*var(--k));pointer-events:none;text-align:center;animation:ui-mt-pop .22s cubic-bezier(.2,.9,.3,1.1) both}.ui-mt-card.ui-out{transition:opacity .13s,transform .13s;opacity:0;transform:translateY(-14%)}.ui-mt-card p{margin:0;max-width:86%;padding:calc(7*var(--k)) calc(18*var(--k));border-radius:99px;background:#10131bd9;color:#fff;font:700 calc(22*var(--k))/1.15 var(--g-font,system-ui)}.ui-mt-card small{font:800 calc(20*var(--k))/1 var(--g-title,system-ui);letter-spacing:.12em;text-transform:uppercase;color:#fff;text-shadow:0 2px 5px #000c}
.ui-mt-go{position:absolute;right:calc(18*var(--k) + var(--g-right,0px));bottom:calc(16*var(--k) + var(--g-bottom,0px));padding:calc(8*var(--k)) calc(14*var(--k));border-radius:99px;background:#10131bd9;color:#fff;font:700 calc(17*var(--k))/1 var(--g-font,system-ui);pointer-events:none}/*world*/@keyframes ui-mt-up{from{opacity:0;transform:translate(-50%,60%)}to{opacity:1;transform:translate(-50%,0)}}/*page*/@keyframes ui-mt-in{from{transform:translateY(calc(18*var(--k)));opacity:0}to{transform:none;opacity:1}}@keyframes ui-mt-pop{from{transform:scale(1.7);opacity:0}to{transform:none;opacity:1}}`
/** Where the names go in a sentence. */ const BY = '\ue000', THEM = '\ue001'
const style = () => styles('geco-match', CSS)

/** A match in progress. */
export class Match {
  /** The round being played, from 1. */ n = 0
  /** True while people may move and score: not in the countdown and not after the round. */ running = false
  /** Seconds this round has been going. */ time = 0
  /** Who won the last round. */ last?: Player
  /** Who won it all. */ winner?: Player
  /** The floor, its middle and the ring that closes in at the end: arena.at, arena.r, arena.ring. */ readonly arena: Arena
  private got = new Map<Player, number>(); private won = new Map<string, number>(); private kos = new Map<Player, number>(); private spirits = new Map<Player, Spirit>(); private spots = new Map<Player, Place>(); private lucky = new Set<Player>(); private ended: { by?: Player; order?: Player[] } | null = null; private lateAt = -1; private shut = -1; private ins = new Set<Player>(); private two = false; private alone = 0
  constructor(readonly g: Game, readonly o: MatchOptions) {
    if (typeof o.arena === 'object' && !(o.arena instanceof Entity)) check(o.arena, 'MatchArenaOptions', 'g.match → arena'); if (o.out && !['cloud', 'ghost', 'bet'].includes(o.out)) fail(`g.match: out is "${o.out}".`, "Use 'cloud', 'ghost', 'bet' or false.")
    this.arena = new Arena(g, typeof o.arena === 'object' ? o.arena : undefined); if (o.marks !== false) this.marks = new Marks(g, (p) => !this.heat && (!this.running || this.o.still === false || this.ins.has(p))); if (o.gentle !== false) { this.guests = new Guests(g, () => this.time, o.strikes); g._rein = (p) => { if (this.running && !this.heat && this.strict && this.arena.ring > 1e6) this.guests!.edge(p, this.struck.get(p) ?? -9) } } if (o.replay !== false) g.replay?.keep(4.5); if (this.outs) spiritsReady(g, this.outs); footingOf(g).live = () => this.running // floors and dangers rest between rounds
    g.update((dt) => this.tick(dt)); g.frame((dt: number) => { this.shows.shift()?.(); for (const s of this.spirits.values()) s.frame(dt); this.marks?.frame(dt, true); this.room(dt); this.seat(); if (this.wounds) this.health(); if (this.counts && !this.heat) this.tell() }); g.onEnd(() => { this.told?.remove(); this.put?.remove(); this.marks?.end(); for (const s of this.spirits.values()) s.end() }); g.on('blow', (e: Entity, by?: Entity) => { const p = (e as any)?.player, q = (by as any)?.player; if (p && q) { this.arena.blame(p, q); this.struck.set(p, g.time) } }); g.on('hurt', (e: any, h?: { from?: any; amount: number }) => { const p = e?.player as Player | undefined, q = (h?.from?.player ?? h?.from?.owner?.player) as Player | undefined; if (p && h!.amount > 0 && !this.wounds) { this.wounds = true; this.board() } if (p && q && p !== q && h!.amount > 0) { this.arena.blame(p, q); this.struck.set(p, g.time) } })
    for (const end of ['win', 'lose']) g.on(end, () => this.card()) // the game may be over before the round is
    g.on('struck', (e: any, by: string) => { const p = e?.player as Player | undefined; if (p) { this.hurled.set(p, { by, t: g.time }); this.struck.set(p, g.time) } })
    this.board(); fresh.push(this); g._match = this; g.after(0, () => this.begin())
  }
  /** @internal The first round is built as soon as the rest of its scene is there: so it stands complete before anybody sees it, also where all wait for a common start. */
  begin() { if (!this.n) void this.play() }
  /** Which danger of the arena threw somebody, and when. */ private hurled = new Map<Player, { by: string; t: number }>()
  private marks?: Marks; private guests?: Guests; /** When somebody was last struck, and who went out first and last. */ private struck = new Map<Player, number>(); private first?: Player; private lost?: { p: Player; e: Entity; by?: Player; t: number; /** Struck down where they stood, not over the edge. */ here: boolean }; private put?: HTMLElement
  private get outs() { return this.o.out ?? (this.g.players.length > 2 ? 'cloud' : false) }
  private side(p: Player) { return this.o.team?.(p) ?? 'p' + p.index }
  /** Rounds won by a player, or by their team. */ wins(p: Player) { return this.won.get(this.side(p)) ?? 0 }
  /** What counts in the end: rounds won, or with places the points of all rounds so far. */ score(p: Player) { return this.o.places ? this.sum.get(this.side(p)) ?? 0 : this.wins(p) }
  /** Points for places, by side, and what the last round has brought. */ private sum = new Map<string, number>(); private gains = new Map<string, number>(); /** Who has gone out in this round, one after the other. */ private outside: Player[] = []
  /** The race that this round is, if it is one. */ private heat?: Race; private bag: Owned[] = []; /** Whom m.place made last. */ private looks = new Map<Player, Figure>()
  /** Gone when the next round begins: m.own(g.hazard('sweeper')). Floors, dangers and props of one round only; what is built outside round stays. */
  own<T extends Owned>(what: T): T { if (what === undefined || what === null) fail(`m.own(${what}) has nothing to own.`, "Example: m.own(g.hazard('sweeper', { arms: 2 })).") ; this.bag.push(what); return what }
  private who(p: Player): Figure | undefined { return this.o.who?.(p) ?? this.looks.get(p) }
  /** @internal g.race, called while a round is set up. */
  _race(o: RaceOptions, make: (o: RaceOptions) => Race): Race {
    if (this.heat) fail('g.match: this round has two races.', 'Call g.race once in a round.'); for (const p of this.g.players) bare(p)
    return this.heat = make({ intro: false, ...o, racers: field(this.g, o, (p) => this.who(p), (p) => this.call(p), (p) => this.score(p)), done: (results, race: Race) => { o.done?.(results, race); this.end(results.flatMap((r) => r.racer.player ?? r.racer.bot ?? [])) } })
  }
  /** Points a player has in this round. */ points(p: Player) { return this.got.get(p) ?? 0 }
  /** What wins a round: their own points, in teams those of all of them. */ private pooled(p: Player) { return this.g.players.reduce((n, q) => n + (this.side(q) === this.side(p) ? this.points(q) : 0), 0) }
  /** Is it points that decide a round? */ private get counts() { return !!this.o.points || this.o.still === false }
  /** How many this player has knocked out so far. */ knocks(p: Player) { return this.kos.get(p) ?? 0 }
  /** Who last touched this player, if that was a moment ago. */ culprit(p: Player) { return this.arena.culprit(p) }
  /** Everybody who is still in. */ get left(): Player[] { const s = this.o.still; return this.g.players.filter((p) => s === false ? true : s ? s(p, this) : !!p.entity?.alive) }
  /** Gives a point, or several; fewer than 0 takes them away. */
  point(p: Player, n = 1) { if (!this.running) return; const v = this.points(p) + n; this.got.set(p, v); this.g.emit('point', p, v); if (this.o.points && this.pooled(p) >= this.o.points) this.end(p) }
  /** Ends the round now, by rules of your own: m.end(player), or with everybody by their places, m.end([first, second, third]). Without a player it is a draw. */
  end(by?: Player | Player[]) { if (this.running && !this.ended) this.ended = Array.isArray(by) ? { by: by[0], order: by } : { by } }
  /**
   * Puts everybody in place for a round, once round the list of places. make builds a player's body and is called every round, so nobody
   * needs to be mended; whoever has no rot of their own looks at the middle: m.place(spots, (p, at) => g.creature(p.data.kind ?? 'panda', { pos: at, control: p, camera: false })).
   * Without make it makes whom who names, as balls that shove each other, and computer players fight.
   */
  place(spots: Place[], make: (p: Player, at: Place) => Entity = (p, at) => { if (p.bot) this.g.bot(p, 'brawler'); return fighter(this.g, p, this.who(p), at) }) {
    if (!Array.isArray(spots) || !spots.length) fail('match.place() needs a list of places.', 'Example: m.place([[-4, 0], [4, 0]], (p, at) => g.character(...)).')
    this.g.players.forEach((p, i) => { const was = p.entity; bare(p); const e = make(p, spots[i % spots.length]); this.spots.set(p, spots[i % spots.length]); if (!e) fail('The function given to match.place() must return the body it made.', 'Write (p, at) => g.character(\'toy_knight\', { pos: at, control: p }), without braces around it or with return.'); p.entity ??= e; /* everybody against everybody, or team against team */ if (!p.entity.team) p.entity.team = this.side(p); const l = likeness(p.entity); if (l) this.looks.set(p, l); if (was) this.next.set(was, p.entity) })
    // Everybody begins with their eyes on the middle, unless the game turned them.
    const l = this.g.players.map((p) => p.entity!), x = l.reduce((t, e) => t + e.pos.x / l.length, 0), z = l.reduce((t, e) => t + e.pos.z / l.length, 0); if (l.length > 1) for (const p of this.g.players) { const e: any = p.entity; if (e._turned || e.yaw !== 0 || Math.hypot(x - e.pos.x, z - e.pos.z) < 0.5) continue; e.yaw = yawOf(x - e.pos.x, z - e.pos.z); e._snap?.(); if (p.local && !p.bot) { const c = p.camera; if (c?.target === e && ['third', 'first'].includes(c.mode)) c.yaw = e.yaw } }
  }
  /** Whose body took the place of which. */ private next = new Map<Entity, Entity>()
  /** The picture goes on with the new bodies: whoever was followed still is, and where nobody has said anything it keeps everybody in view. */
  private film() {
    const { g } = this, { rigs } = g.render, all = g.players.flatMap((p) => p.entity?.alive ? [p.entity] : []); if (!all.length) return
    for (const c of rigs) {
      const t = c.target; if (t instanceof Vector3 || !t && c.looks > 0 || [t].flat().some((e) => e instanceof Entity && g.entities.includes(e))) continue
      const now = [t].flat().flatMap((e) => this.next.get(e as Entity) ?? []), own = rigs.length > 1 && g.players.find((p) => p.camera === c && p.local && !p.bot)?.entity
      if (now.length) c.follow(Array.isArray(t) ? now : now[0], { ...c.o, mode: c.mode }); else if (rigs.length < 2) c.follow(all, 'group'); else if (own) c.follow(own, 'third')
    } this.next.clear()
  }
  private hold(on: boolean) { for (const p of this.g.players) { const e: any = p.entity; if (!e) continue; if ('rooted' in e) e.rooted = on ? 99 : 0; if ('held' in e && typeof e.drive === 'function') e.held = on } }
  /** Does leaving the arena put somebody out? Not where the game counts lives or points of its own, unless it names the floor. */
  private get strict() { const { o } = this; return !this.heat && o.arena !== false && (!!o.arena || !o.still && o.still !== false) }
  private tick(dt: number) {
    for (const s of this.spirits.values()) s.tick(dt); for (const r of this.g.render?.rigs ?? []) r.also = [...this.spirits.values()].flatMap((s) => s.seen) /* whoever is out sees where they are */; this.arena.tick(dt); const w = this.last?.entity as any; if (!this.running && this.ended && w?.alive && this.strict && w.pos.y < this.arena.at.y - 5) this.fetch(w, this.spots.get(this.last!)) /* whoever wins goes on standing, also if they step off later */
    if (!this.running) return; const { o, g, arena: A } = this; this.time += dt; if (this.heat) return /* a race knows by itself when it is over */; A.watch(); for (const p of g.players) g._rein(p)
    if (this.strict) for (const p of g.players) if (A.left(p, dt)) this.fell(p)
    // Whoever has just gone out, for whatever reason, is told about and gets something to do.
    if (o.still !== false) { const left = this.left; for (const p of this.ins) if (!left.includes(p)) { this.ins.delete(p); this.gone(p) } if (left.length) this.final = left }
    if (o.still !== false && g.players.length > 1) { const left = this.left, sides = new Set(left.map((p) => this.side(p))); if (sides.size <= 1) this.end(left[0] ?? this.final.sort((a, b) => this.knocks(b) - this.knocks(a))[0]); else if (!this.two && left.length === 2 && g.players.length > 2) { this.two = true; g.music?.mood?.(1); g.sfx?.('horn', { volume: 0.35, pitch: 1.3 }) } }
    else if (o.still !== false && !g.challenge && !this.left.length) this.end() // somebody alone tries again, without having won
    // People who are out need not watch computers dance round each other: a few seconds later the ring closes in.
    if (this.strict && this.ins.size > 1 && A.ring > 1e6 && g.players.some((p) => !p.bot) && [...this.ins].every((p) => p.bot)) { this.alone += dt; if (this.alone > 6) { A.close(9); g.sfx?.('alarm', { volume: 0.35 }) } }
    if (this.time >= (o.seconds ?? 75) && this.lateAt < 0 && (o.seconds || o.still !== false)) {
      this.lateAt = this.time; const top = [...g.players].sort((a, b) => this.pooled(b) - this.pooled(a) || this.points(b) - this.points(a)), lead = top.every((p) => this.pooled(p) < this.pooled(top[0]) || this.side(p) === this.side(top[0]))
      if (!o.late && (lead || o.still === false)) this.end(lead ? top[0] : undefined); else { g.hud?.banner(t`Sudden death!` /* large: time is up, and whoever falls now has lost */, undefined, 1.6); g.sfx?.('alarm', { volume: 0.5 }); g.music?.mood?.(1); if (o.late) o.late(this); else A.close() }
    }
    if (o.late && this.lateAt >= 0 && this.time - this.lateAt > 25 && A.ring > 1e6 && o.still !== false) A.close(12)
    if (A.closed) { if (this.shut < 0) this.shut = this.time; else if (this.time - this.shut > 4) { const l = this.left, dist = (p: Player) => p.entity?.dist(A.at) ?? 1e9; this.end([...l].sort((a, b) => this.pooled(b) - this.pooled(a) || this.knocks(b) - this.knocks(a) || dist(a) - dist(b))[0]) } }
  }
  /** Off the floor: out, or back to the start where only points count. */
  private fell(p: Player) {
    const e = p.entity as any, { g, o } = this; if (o.still !== false) { if (this.arena.ring > 1e6 && (!g.challenge || g.challenge.round) /* a challenge has no second chance */ && this.guests?.save(p)) { this.rescue(p, e); return } if (e.pos.y < this.arena.at.y - 1) g.fx?.('vanish', e.pos, { scale: 1.2 }); e.die(); return }
    const at = this.spots.get(p); if (at) { const to = this.back(e, at, 1); e.teleport ? e.teleport(to) : e.pos.copy(to); e.vel.set(0, 0, 0); e._snap(); e.safe = Math.max(e.safe, 1.5); g.fx?.('appear', e.pos) }
    const by = this.arena.culprit(p); this.g.emit('fell', p, by)
  }
  /** Where to put somebody who fell: this share of the way from the middle to where they began, or the nearest place that holds. */
  private back(e: any, at: Place | undefined, share: number) {
    const A = this.arena, F = footingOf(this.g), x = Array.isArray(at) ? at[0] : A.at.x, z = Array.isArray(at) ? at[at.length - 1] : A.at.z, to = new Vector3(A.at.x + (x - A.at.x) * share, A.at.y, A.at.z + (z - A.at.z) * share), h = this.g.physics.ground(to.x, to.z, to.y + 1.5, e)
    if (h && F.firm(to.x, to.y + 0.3, to.z, 2, e)) to.y = h.y; else if (A.own) to.copy(A.own.refuge(to, 2)); to.y += 0.1; return to
  }
  private fetch(e: any, at?: Place, up = 0) { const to = this.back(e, at, 0.55); to.y += up; e.teleport ? e.teleport(to) : e.pos.copy(to); e.vel.set(0, 0, 0); e._snap?.() }
  /** Whoever is new comes back once or twice: a bubble carries them to where they began, and nobody can touch them for a moment. */
  private rescue(p: Player, e: any) {
    const { g } = this, A = this.arena
    g.fx?.('vanish', e.pos); this.fetch(e, this.spots.get(p), 2.5); e.safe = Math.max(e.safe, 2.6); g.fx?.('shield', e, { seconds: 2.4 }); g.sfx?.('powerup', { at: e, volume: 0.8 }); g.hud?.popup(e, t`Saved!` /* over somebody who fell and is brought back */, { color: p.color }); g.emit('saved', p, A.culprit(p))
  }
  /** What the display has to say of somebody who is out, one thing with every picture: all at once it would hold one up. */ private shows: (() => void)[] = []
  private gone(p: Player) {
    const { g, o } = this, by = this.arena.culprit(p), at = p.entity?.pos; this.first ??= p; this.outside.push(p); if (p.entity) this.lost = { p, e: p.entity, by, t: Math.max(this.struck.get(p) ?? -9, this.arena.since(p) ?? -9), here: p.entity.pos.y > this.arena.at.y - 0.6 }; if (by) this.kos.set(by, this.knocks(by) + 1); g.emit('out', p, by); this.shows.push(() => this.board(), () => this.news(p, by)); g.sfx?.('powerdown', { volume: 0.6 }); g.shake?.(0.3); if (p.local && !p.bot) p.input.rumble(0.9, 0.35)
    const kind = this.outs; if (kind && this.left.length > 1) { const A = this.arena, from = A.at.clone().setY(A.at.y + 2); if (at) { from.x += Math.max(-A.r, Math.min(A.r, at.x - A.at.x)) * 0.9; from.z += Math.max(-A.r, Math.min(A.r, at.z - A.at.z)) * 0.9 } this.spirits.set(p, new Spirit(this, p, kind, from, A)) }
  }
  /** One line below the fight: who sent whom home. */
  private news(p: Player, by?: Player) {
    const { g } = this, ui = (g as any).ui; if (!ui || g.demo /* the fight behind the menu keeps quiet */) return; style(); this.told?.remove(); const e = this.told = document.createElement('div'), k = this.k; e.className = `ui-mt-news ${g.root.clientHeight > g.root.clientWidth ? 'ui-up' : ''}`; e.dataset.solid = 'passing'; e.style.setProperty('--k', `${k}px`); const face = (q: Player) => `<i data-n="${q.index}" style="--c:${esc(q.color)}"></i>`, who = (q: Player) => `${face(q)}<span>${esc(this.call(q))}</span>`, left = this.left.length, h = this.hurled.get(p), way = h && g.time - h.t < 3.5 && (!by || h.t > (this.arena.since(p) ?? -9)) ? HURLED[h.by] : undefined; if (way) by = undefined
    // Names stand in the sentence with their faces, wherever a language puts them.
    const say = by ? this.you(by) ? t`You knock out ${THEM}` /* out of the ring, or out of the round */ : this.you(p) ? t`${BY} knocks you out` : t`${BY} knocks out ${THEM}` : this.you(p) ? way ? way() : t`You are out` /* for this round */ : way ? way(THEM) : t`${THEM} is out` /* for this round */, own = by && this.you(by) ? by : this.you(p) ? p : undefined
    e.innerHTML = `${own ? face(own) : ''}${say.replace(/[\u2068\u2069]/g, '').split(/([\ue000\ue001])/).map((x) => x === BY ? who(by!) : x === THEM ? who(p) : x.trim() && `<em>${esc(x.trim())}</em>`).join('')}${left === 2 && g.players.length > 2 ? `<b>${esc(t`Final two!` /* only two are left in the round */)}</b>` : ''}`; g.root.insertBefore(e, ui.el); this.full = Math.max(1, e.offsetWidth); this.settle(e); for (const i of e.querySelectorAll<HTMLElement>('i[data-n]')) this.face(i, g.players[+i.dataset.n!]); g.after(2.6, () => { e.classList.add('ui-out'); g.after(0.3, () => e.remove()) })
  }
  private told?: HTMLElement; /** Its width with letters of full size, and when the display last changed under it. */ private full = 1; private lay = -1
  /** It stands at the bottom, between the buttons if they leave it room, else above them and above whoever speaks, also if they come later; on an upright phone below what is at the top. */
  private settle(e: HTMLElement) {
    const { g, k, full } = this, room = (g as any).ui.room as Room, W = g.root.clientWidth, H = g.root.clientHeight, all = { l: 0, t: 0, r: W, b: H }, up = !e.classList.contains('ui-up'), rim = parseFloat(getComputedStyle(g.root).getPropertyValue('--g-bottom')) || 0
    const size = (width: number): [number, number] => { e.style.setProperty('--k', `${k * Math.min(1, width / full)}px`); return [e.offsetWidth, e.offsetHeight] }
    const at = room.row(all, { from: up ? H * 0.93 - rim : H * 0.24, up, till: H * 0.5, mid: W / 2, most: W * 0.94, least: Math.min(W * 0.94, full) * 0.7, aside: 1 }, room.near(all, RANK.speech, 'guests'), size)
    size(at?.width ?? W * 0.94); e.style.left = at ? `${(at.l + at.r) / 2}px` : ''; e.style[up ? 'bottom' : 'top'] = at ? `${up ? H - at.b : at.t}px` : ''; this.lay = room.turn
  }
  /** A face as it looks while they are still about: kept, because whoever is out has no body left to photograph. */
  private face(el: HTMLElement, p: Player) {
    const ui = (this.g as any).ui, old = this.faces.get(p); if (typeof old === 'string') { el.innerHTML = `<img src="${old}" alt="">`; return } if (old) { const c = document.createElement('canvas'); c.width = c.height = old.width; c.getContext('2d')!.drawImage(old, 0, 0); el.appendChild(c); return }
    const who = p.entity as any; if (who?._ob && who.alive) guard('match faces', () => { ui.studio.face(el, who).spin = false })
  }
  /** Whoever plays alone against the computer is you. */
  private you(p: Player) { return !p.bot && p.local && /^(Player|CPU) \d+$/.test(p.name) && this.g.players.every((q) => q === p || q.bot) }
  private call(p: Player) { return this.you(p) ? t`You` /* the player, in a list of names */ : p.name }
  /** Everybody's portrait, taken once at the start of a round. */
  private portraits() {
    const ui = (this.g as any).ui; if (!ui?.studio) return; style(); for (const p of this.g.players) { const who = (this.heat?.of(p)?.face ?? p.entity) as any; if (this.faces.has(p) || !who?._ob) continue; const box = document.createElement('div'); box.className = 'ui-mt-snap'; this.g.root.appendChild(box); guard('match faces', () => { ui.studio.face(box, who).spin = false }); const at = this.g.time; const stop = this.g.frame(() => { const c = box.querySelector('canvas'), i = box.querySelector('img'); if (i?.complete && i.naturalWidth) this.faces.set(p, i.src); else if (c && this.g.time - at > 0.5) this.faces.set(p, c); else if (this.g.time - at < 4) return; box.remove(); stop?.() }) as any }
  }
  /** Those who were in one step ago: if the last ones fall together, the one with more knock-outs has it. */ private final: Player[] = []
  /** A picture by its address, or as it was drawn. */ private faces = new Map<Player, HTMLCanvasElement | string>()
  /** Waits, but any button of a person ends it, once they have had time to see what is there. */
  private beat(seconds: number, least = 0.4) { const { g } = this, t = g.time; return g.until(() => g.time >= t + seconds || g.time > t + least && g.players.some((p) => !p.bot && !!(p.input._now & ~(p.input as any)._was || p.input.pointer.pressed))) }
  /** The one place for lettering between rounds: a new card takes the place of the old one. */
  private card(title?: string, text = '', small = '') {
    const { g } = this, ui = (g as any).ui; if (this.put) { const old = this.put; if (title === undefined) { old.classList.add('ui-out'); g.after(0.14, () => old.remove()) } else old.remove(); this.put = undefined; ui?.room.hold('round', 0) } if (title === undefined || !ui || g.demo) return; style()
    const e = this.put = document.createElement('div'), W = g.root.clientWidth, H = g.root.clientHeight; e.className = 'ui-mt-card'; e.style.setProperty('--k', `${this.k}px`); if (small) { const s = document.createElement('small'); s.textContent = shown(small); e.appendChild(s) }
    e.appendChild(ui.shell.letters(title, Math.min(W * 0.8, 760 * this.k), Math.min(H * 0.17, 118 * this.k), { rows: 2, align: 'center', arc: 0 }, false).el); if (text) { const p = document.createElement('p'); p.innerHTML = ui.rich(text); e.appendChild(p) } g.root.insertBefore(e, ui.el); this.sat = -1; this.seat()
  }
  private sat = -1
  /** The large words stand below whatever the game has at the top, such as a clock. */
  private seat() {
    const { g, put, told } = this, room = (g as any).ui?.room; if (told?.isConnected && room && this.lay !== room.turn) this.settle(told); if (!put || !room || this.sat === room.turn) return; const W = g.root.clientWidth, H = g.root.clientHeight, all = { l: 0, t: 0, r: W, b: H }, w = Math.max(...[...put.children].map((e) => (e as HTMLElement).offsetWidth)), h = put.offsetHeight, l = (W - w) / 2, t = H * (H > W ? 0.19 : 0.12)
    const y = room.find(all, w, h, { x: l, y: t, side: Infinity }, room.near(all, RANK.news))?.y ?? t; put.style.top = `${y}px`; room.hold('round', RANK.title, [{ l, t: y, r: l + w, b: y + h }]); this.sat = room.turn
  }
  private get k() { const { g } = this; return Math.min(parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || 1, g.root.clientWidth / 460) }
  /** The blow that ended it, once more. */
  private async again(last: boolean) {
    const { g, o } = this, l = this.lost; if (!g.replay || o.replay === false || o.replay === 'last' && !last || !l || g.time - this.outAt > 1.6 || !g.players.some((p) => !p.bot)) return
    const by = l.by?.entity, own = typeof o.replay === 'object' ? o.replay : {}, cut = l.here ? 0 : Math.max(0, g.time - this.outAt - 0.05), ago = g.time - (l.here ? this.outAt : l.t > 0 && this.outAt - l.t < 1.7 ? l.t : this.outAt - 0.6), seconds = Math.min(ago - cut + (last ? 0.6 : 0.45), last ? 2.6 : 2.1)
    this.shows.length = 0; this.told?.remove(); await g.replay({ of: by ? [l.e, by] : l.e, seconds, cut, at: ago, slow: last ? 0.32 : 0.5, ...own })
  }
  private outAt = 0
  private async play() {
    const { g, o } = this, to = o.to ?? 3, rounds = o.rounds ?? (o.places && !o.to ? 4 : undefined)
    for (;;) {
      this.n++; this.time = 0; this.got.clear(); this.ended = null; this.lateAt = this.shut = -1; this.two = false; this.alone = 0; this.first = this.lost = undefined; this.struck.clear(); for (const s of this.spirits.values()) s.end(); this.spirits.clear()
      this.outside = []; for (const x of this.bag.splice(0).reverse()) away(g, x, true); this.heat?.remove(); this.heat = undefined // what only the last round needed
      const G = g as { _round?: Match }; this.hurled.clear(); footingOf(g).mend(); G._round = this; try { o.round(this.n, this) } catch (e) { report(e, `round ${this.n} of g.match`) } finally { G._round = undefined }
      const heat = this.heat as Race | undefined; if (!heat) { this.film(); this.hold(true) } g.emit('round', this.n); heat ? this.arena.open() : this.arena.survey(); this.ins = new Set(this.left); if (!heat) this.guests?.begin(); this.board(); this.portraits()
      // Bets that came true, and whoever stood out longest, begin with a little luck.
      for (const p of this.lucky) if (p.entity) { p.entity.safe = Math.max(p.entity.safe, 6); g.fx?.('levelup', p.entity) } this.lucky.clear()
      const c = g.challenge && !(g.challenge.round && this.n > 1 /* 52in1 has counted down to the first */) ? 0 : o.countdown ?? 3
      if (c > 0) {
        const name = typeof o.label === 'function' ? o.label(this.n) : undefined, [title, text] = Array.isArray(name) ? name : [name, ''], what = typeof o.label === 'string' ? `${shown(o.label)} ${num(this.n)}${rounds ? ` / ${num(rounds)}` : ''}` : rounds ? t`Round ${this.n} of ${rounds}` : t`Round ${this.n}`, stake = this.stake(to) ?? ''
        const A = this.arena, news = !heat && (this.n === 1 || !!title && title !== this.ground.title || Math.hypot(A.at.x - this.ground.x, A.at.z - this.ground.z) > 1.5 || Math.abs(A.r - this.ground.r) > 1.5); this.ground = { title, x: A.at.x, z: A.at.z, r: heat ? 0 : A.r }
        if (news) g.after(0.12, () => this.sweep()); this.card(title ?? what, text || stake, title ? stake && text ? `${what} · ${stake}` : what : ''); if (this.n > 1) g.sfx?.('countdown', { pitch: 1 }); await this.beat(news || heat || text ? 1.7 : 1.2)
        if (heat) this.card(); else {
          if (this.n === 1) for (let i = c; i > 0; i--) { this.card(num(i)); g.sfx?.('countdown', { pitch: 1 }); await g.wait(0.7) }
          this.card(t`Go!` /* the round begins */); g.sfx?.('go'); g.after(0.6, () => { if (this.running) this.card() })
        }
      }
      if (heat) { heat.go(); await g.until(() => heat.state === 'run') } // it has lights of its own, and a flying start for whoever watches them
      else { if (!this.arena.known) this.arena.survey() /* in the first round the ground was too new to be asked */; this.hold(false) }
      this.running = true; if (g.ui) g.ui.lane = true // while they fight, messages are small and come one at a time
      await g.until(() => this.ended); this.running = false; if (g.ui) g.ui.lane = false; this.outAt = g.time; if (!heat) this.hold(true); this.card(); this.arena.stop()
      const { by, order } = this.ended! as { by?: Player; order?: Player[] }; this.last = by; this.tally(by, order); for (const [p, s] of this.spirits) if (s.choice && s.choice === by) this.lucky.add(p); if (!heat) this.guests?.over(this.first, by); this.board(); g.emit('roundover', by, this.n)
      const best = Math.max(0, ...(o.places ? this.sum : this.won).values()), ahead = new Set(g.players.filter((p) => this.wins(p) === best).map((p) => this.side(p))), over = rounds ? this.n >= rounds && (!!o.places || ahead.size < 2) /* else one round more, also where nobody has won any */ : best >= to
      if (over && g.challenge) { const [w] = this.standing(); (g.players.some((p) => !p.bot && this.side(p) === this.side(w)) ? g.win : g.lose)(); return }
      const e: any = by?.entity; if (e?.alive) e.safe = 99; g.slowmo?.(0.3, 0.7); await g.wait((this.lost as { here: boolean } | undefined)?.here ? 0.95 : 0.5) /* whoever was struck down is still falling */; await this.again(over)
      // Whoever won with their last step over the edge is fetched back.
      if (e?.alive && this.strict && e.pos.y < this.arena.at.y - 0.6) this.fetch(e, this.spots.get(by!))
      if (e?.alive) { if (!over) g.fx?.('confetti', e, { scale: 0.8 }); if (e.can?.('cheer')) void e.play('cheer') }
      if (over && (!o.places || o.done)) { await g.wait(0.4); this.finish(this.standing()[0]); return }
      this.told?.remove(); g.hud?.standings(by ? o.team ? t`${this.side(by)} takes it!` /* the round */ : this.you(by) ? t`You take it!` /* the round */ : t`${by.name} takes it!` /* the round */ : t`A draw!`, this.table(true), { seconds: 0 }); this.shown = true; await this.beat(over ? 3 : 1.9, 0.5); this.shown = false; g.hud?.standings(null); await g.wait(0.15); if (over) { this.finish(this.standing()[0]); return }
    }
  }
  /** The picture makes room: beside the table for the winner, below the lettering for those who stand far back. */
  private room(dt: number) {
    const { g } = this, on = this.shown, k = this.beside = damp(this.beside, on ? 1 : 0, on ? 5 : 9, dt), low = this.low = damp(this.low, this.put && !on ? 1 : 0, 6, dt), r = g.render; if (!r || r.rigs.length > 1 || g.over || !on && !this.put && !this.moved) return; const c = r.rigs[0].three, w = r.width, h = r.height, tall = h > w
    if (k < 0.01 && low < 0.01) { c.clearViewOffset(); this.moved = false } else { this.moved = true; c.setViewOffset(w, h, tall ? 0 : 0.17 * w * k, (tall ? 0.2 * k : 0) * h - 0.085 * low * h, w, h) }
  }
  private beside = 0; private low = 0; private moved = false; private shown = false
  /** What a round has brought: one to whoever has won it, or points for everybody by their place. */
  private tally(by?: Player, said?: Player[]) {
    const { o, sum, gains } = this, ranks = this.ranked(by, said); gains.clear(); if (by) this.won.set(this.side(by), this.wins(by) + 1); this.order = ranks.flat(); let k = 0
    if (!o.places) { if (by) gains.set(this.side(by), 1) } else for (const l of ranks) { for (const p of l) { const s = this.side(p), n = o.places[k] ?? 0; gains.set(s, (gains.get(s) ?? 0) + n); sum.set(s, (sum.get(s) ?? 0) + n) } k += l.length }
    for (const p of this.g.players) p.score = this.score(p)
  }
  /** Who came where in this round, the first first; those who share a place stand together. */
  private ranked(by?: Player, said?: Player[]): Player[][] {
    const { players } = this.g, first = said ?? (by ? [by] : []), rest = players.filter((p) => !first.includes(p)), out = said ? [] : this.outside.filter((p) => rest.includes(p)).reverse(), left = rest.filter((p) => !out.includes(p))
    const even = this.o.still === false && !said ? [...new Set(left.map((p) => this.points(p)))].sort((a, b) => b - a).map((n) => left.filter((p) => this.points(p) === n)) : [left]
    return [...first.map((p) => [p]), ...even, ...out.map((p) => [p])].filter((l) => l.length)
  }
  /** The last round from its first to its last. */ private order: Player[] = []
  /** Everybody as they stand in the match: what counts, then rounds won, then the last round. */
  private standing() { return [...this.g.players].sort((a, b) => this.score(b) - this.score(a) || this.wins(b) - this.wins(a) || this.order.indexOf(a) - this.order.indexOf(b)) }
  /** What is at stake: somebody needs one more. */
  private stake(to: number) { if (this.o.rounds || this.o.places || to < 2) return; const l = this.g.players.filter((p) => this.wins(p) === to - 1); return l.length === 1 ? !this.o.team && this.you(l[0]) ? t`Your match point` /* one more round, and you have won everything */ : t`${this.o.team ? this.side(l[0]) : l[0].name}: match point` /* one more round, and they have won everything */ : l.length > 1 ? t`Match point` /* whoever wins this round has won everything */ : undefined }
  /** Where the last round was: another place is shown first. */ private ground: { title?: string; x: number; z: number; r: number } = { x: 0, z: 0, r: 0 }
  /** The first look at the arena: round it and down to the players. */
  private sweep() {
    const { g, arena: A } = this, rig = g.camera; if (!g.render || g.render.rigs.length > 1 || rig.inShot || rig.mode === 'free' || rig.mode === 'first' || !(A.r > 1)) return; const r = Math.min(40, A.r * 2.1 + 5), y = A.at.y, y0 = rig.three.position, from: [number, number, number] = [A.at.x + r * 0.9, y + r * 0.35, A.at.z - r * 0.55], dx = y0.x - A.at.x, dz = y0.z - A.at.z, l = Math.hypot(dx, dz), far = Math.min(34, Math.max(l * 0.75, A.r * 1.5 + 2) * (rig.three.aspect < 1 ? 1.5 : 1)), to: [number, number, number] = [A.at.x + (l > 0.5 ? dx / l : 0) * far, y + Math.max(3, far * 0.72), A.at.z + (l > 0.5 ? dz / l : -1) * far]
    // Not from behind a wall, nor through one: then from above, or not at all.
    const P = g.physics, floor: [number, number, number] = [A.at.x, y + 0.15, A.at.z], over: [number, number, number] = [to[0], to[1] + far * 0.6, to[2]], fine = (from: [number, number, number]) => [0, 0.5, 1].every((k) => { const p: [number, number, number] = [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * k) as any; return !P.overlap(p, 0.3).length && P.clear(p, floor) }), start = [from, over].find(fine)
    if (start) void rig.shot(start, to, [A.at.x, y + 0.15, A.at.z], [A.at.x, y + 0.5, A.at.z], 1.5)
  }
  private finish(w: Player) {
    const { g, o } = this; this.winner = w; g.emit('matchover', w); if (o.done) { o.done(w, this); return }
    if (o.places && !g.demo && !g.attract?.now) { g.ceremony({ name: splitTitle(String(g.config.title ?? ''))[0] || undefined, standings: this.standing().map((p) => ({ name: this.call(p), who: this.who(p), points: this.score(p), color: p.color, player: p.local && !p.bot })) }); return }
    const e: any = w.entity, title = o.team ? t`${this.side(w)} win!` /* a team, very large */ : this.you(w) ? t`You win!` /* very large */ : t`${w.name} wins!` /* a player, very large */, scores = this.table(false)
    if (e) { const A = this.arena.at; if (e.dist(A) > 1.5) e.face?.([A.x, e.pos.y, A.z]); this.circle(e); g.fx?.('fireworks', e); g.fx?.('confetti', e, { scale: 1.4 }); if (e.can?.('dance')) void e.play('dance', { loop: true }); else if (e.can?.('cheer')) void e.play('cheer', { loop: true }) }
    const mine = g.players.filter((p) => p.local && !p.bot), won = mine.length !== 1 || (o.team ? this.side(mine[0]) === this.side(w) : mine[0] === w); g.after(1.2, () => won ? g.win({ title, scores, delay: 0.8 }) : g.lose({ title, scores, delay: 0.8 }))
  }
  /** Everybody sees the winner from the front, whatever they dance: from the middle of the arena, where no wall stands. Looks only. */
  private circle(e: Entity) {
    const { g } = this, t = g.time; for (const r of g.render?.rigs ?? []) { r.follow(e, { mode: 'orbit', distance: Math.max(3.6, ((e as any).height ?? 1.5) * 2.6), spin: 0 }); r.yaw = e.yaw + Math.PI - 0.45 } g.root.classList.add('ui-boarded')
    g.frame(() => { for (const r of g.render?.rigs ?? []) if (r.target === e && r.mode === 'orbit') r.yaw = e.yaw + Math.PI - 0.45 * Math.cos((g.time - t) * 0.42) })
  }
  /** Who has won how often, and what the last round has changed. */
  private table(fresh: boolean) {
    const { g } = this, all = g.players.map((p) => ({ p, score: this.score(p), gain: this.gains.get(this.side(p)) ?? 0 })), place = (l: number[], x: number) => l.filter((y) => y > x).length + 1, now = all.map((x) => x.score), before = all.map((x) => x.score - x.gain)
    return all.map(({ p, score, gain }, i) => ({ name: this.call(p), player: p, score, color: p.color, text: [this.o.team ? shown(this.side(p)) : '', this.knocks(p) ? t`${this.knocks(p)} KO` /* how many they have knocked out */ : ''].filter(Boolean).join(' · '), place: place(now, score), ...(fresh ? { gain, was: place(before, before[i]) } : { was: place(now, score) }) }))
  }
  /** Once blows cost health, everybody's stands below their name. */ private wounds = false
  private health() {
    for (const u of this.g.root.querySelectorAll<HTMLElement>('.ui-mt-hp')) { const p = this.g.players[+u.dataset.p!], l = p ? this.g.players.filter((q) => this.side(q) === this.side(p)).map((q) => q.entity) : []; let hp = 0, most = 0; for (const e of l) if (e) { most += e.maxHp; if (e.alive) hp += Math.max(0, e.hp) } const k = most ? hp / most : 1, i = u.firstElementChild as HTMLElement, w = `${Math.round(k * 100)}%`; if (i.style.width !== w) { i.style.width = w; i.style.background = k < 0.34 ? '#ff4a3d' : '#7be36a' } }
  }
  /** The points of the round beside the names, whoever leads in gold, and below them the time that is left. */
  private tell() {
    const { g, o } = this, l = g.players.map((p) => this.pooled(p)), most = Math.max(...l)
    for (const u of g.root.querySelectorAll<HTMLElement>('.ui-mt-pts')) { const n = l[+u.dataset.p!] ?? 0, s = num(n); if (u.textContent !== s) u.textContent = s; u.classList.toggle('ui-lead', n > 0 && n === most) }
    const on = this.running && !!o.seconds && !g.challenge && o.board !== false; if (on === this.clocked || !g.hud) return
    if (this.clocked = on) g.hud.timer('match_time', { from: o.seconds, value: () => Math.max(0, o.seconds! - this.time) }); else g.hud.remove('match_time')
  }
  private clocked = false
  private board() {
    const out = (p: Player) => this.running && !this.ins.has(p) && this.o.still !== false
    if (this.o.board === false || !this.g.hud) return; const seen = new Set<string>(), to = this.o.to ?? 3
    const chips = this.g.players.filter((p) => { const s = this.side(p); return !seen.has(s) && seen.add(s) }).map((p) => { const w = this.score(p), pips = this.o.rounds || this.o.places ? `<b>${w}</b>` : Array.from({ length: to }, (_, i) => `<i style="display:inline-block;width:.62em;height:.62em;border-radius:50%;margin-left:.22em;background:${i < w ? p.color : 'transparent'};box-shadow:0 0 0 .1em ${p.color}"></i>`).join(''); return `<span class="ui-chip" style="position:relative;margin:0 .55em;--c:${p.color}${this.g.players.every((q) => this.side(q) !== this.side(p) || out(q)) ? ';opacity:.42;text-decoration:line-through' : ''}"><span class="ui-face" data-who="${p.index}"></span>${esc(this.o.team ? this.side(p) : this.call(p))}${this.counts ? `<b class="ui-mt-pts" data-p="${p.index}">${num(this.pooled(p))}</b>` : ''}${pips}${this.wounds ? `<u class="ui-mt-hp" data-p="${p.index}"><i></i></u>` : ''}</span>` })
    this.g.hud.html('match', `<div style="display:flex;flex-wrap:wrap;justify-content:center;row-gap:.2em">${chips.join('')}</div>`, { at: 'top' })
  }
}
declare module '../game' {
  interface Game {
    /** Rounds for party and versus games, with countdown, wins, sudden death, a winner's circle and a rematch: g.match({ to: 3, round: (n, m) => m.place(spots, (p, at) => …) }). */
    match(o: MatchOptions): Match
    /** One blow, felt: throws somebody, squashes them, stops time for a moment, with dust, a push of the camera and layered sound, all by its power from 0 to 1: g.blow(foe, { from: me, power: 0.8 }). */
    blow(who: Entity, o?: BlowOptions): void
    /** Steps forward and gives everybody in front a blow: g.shove(p.entity, { power: 0.5 }). Gives those it reached. */
    shove(me: Entity, o?: ShoveOptions): Entity[]
    /** @internal Holds back what a player does on a step, whatever they press: at the edge of the floor, for newcomers. */ _rein(p: Player): void
    /** @internal The match of this scene. */ _match?: Match
  }
}
/** Matches whose scene is still being built. */
const fresh: Match[] = []
export const matchPlugin: Plugin = {
  name: 'match',
  sceneStart(g) { fresh.length = 0; g._match = undefined; g._rein = () => {} }, sceneReady() { for (const m of fresh.splice(0)) m.begin() },
  install(g) {
    g._rein = () => {}; g.blow = (who, o) => blow(g, who, o); g.shove = (me, o) => shove(g, me, o)
    g.match = (o) => { check(o, 'MatchOptions', 'g.match'); if (typeof o?.round !== 'function') fail('g.match() needs a round function that puts everybody in place.', "Example: g.match({ to: 3, round: (n, m) => m.place([[-4, 0], [4, 0]], (p, at) => g.creature('panda', { pos: at, control: p, camera: false })) })."); return new Match(g, o) }
  },
}
