// Rounds for party and versus games: places, countdown, who is still in, points, sudden death, a winner's circle and a rematch.
import type { Game, Plugin } from '../game'
import { Entity } from '../core/entity'
import type { Player } from '../input/input'
import { check, fail, guard } from '../core/errors'
import type { Place } from '../core/math'
import { Arena, type MatchArenaOptions } from './match/arena'
import { Spirit, type OutKind } from './match/spirit'
export type { MatchArenaOptions } from './match/arena'
export type { OutKind } from './match/spirit'

export interface MatchOptions {
  /** Round wins needed to take the match. Default 3. */
  to?: number
  /** Plays exactly this many rounds instead; whoever won most of them wins. */
  rounds?: number
  /** Sets a round up: put everybody in place, reset the arena. Runs before the countdown. n counts from 1. */
  round: (n: number, match: Match) => void
  /** Is this player still in? Default: their entity is alive. When one is left (or one team), the round is theirs. Pass false when nobody can be out and only points count. */
  still?: ((p: Player, match: Match) => boolean) | false
  /** The floor of the arena: whoever leaves it is out, wherever they land, and the game says who pushed them. Default: found by itself, whatever everybody starts on. An entity (which may move and shrink), { at, r } or { at, size: [w, d] }, or false where nobody can fall. */
  arena?: Entity | MatchArenaOptions | false
  /** What those who are out do meanwhile: 'cloud' drifts over the fight and blows people about, 'ghost' runs among them and spooks, 'bet' guesses the winner for a safe start into the next round. Default 'cloud' with more than two players; false lets them watch. */
  out?: OutKind | false
  /** First to this many points wins the round. Give points with match.point(player). */
  points?: number
  /** Longest a round may take, default 75. Then late() runs once; without it the leader on points takes the round, and if nobody leads, a ring of fire closes in until one is left. */
  seconds?: number
  /** Sudden death of your own: make the arena shrink, the water rise … If nobody has won 25 seconds later, the ring closes in all the same: a round always ends. */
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

const CSS = `.mt{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;isolation:isolate;font:800 calc(24*var(--k))/1 var(--g-title,system-ui);color:#fff;transition:opacity .25s;text-shadow:0 calc(2*var(--k)) 0 #0007}.mt.out{opacity:0}.mt>div{display:grid;gap:calc(8*var(--k));width:calc(480*var(--k))}.mt h2{margin:0 0 calc(8*var(--k));font-size:calc(44*var(--k));text-align:center;-webkit-text-stroke:calc(3*var(--k)) #14161c;paint-order:stroke fill;animation:mt-in .3s both}
.mt>div>div{display:flex;align-items:center;gap:calc(14*var(--k));height:calc(64*var(--k));padding:0 calc(18*var(--k)) 0 calc(6*var(--k));border-radius:calc(18*var(--k));background:#10131be0;box-shadow:inset 0 0 0 calc(1.5*var(--k)) #ffffff26;animation:mt-in .35s both}.mt .by{box-shadow:inset 0 0 0 calc(3*var(--k)) var(--c);background:#1b2030f0}.mt i{flex:none;width:calc(54*var(--k));height:calc(54*var(--k));border-radius:calc(14*var(--k));overflow:hidden;background:var(--c)}.mt i canvas,.mt i img{width:100%;height:100%;display:block;object-fit:cover}.mt span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mt small{font-size:.68em;opacity:.8}.mt b{display:flex;gap:calc(7*var(--k));font-size:1.3em}.mt u{width:calc(20*var(--k));height:calc(20*var(--k));border-radius:50%;box-shadow:inset 0 0 0 calc(3*var(--k)) var(--c)}.mt u.on{background:var(--c)}.mt u.new{animation:mt-pop .55s .45s both cubic-bezier(.2,2,.4,1)}
.mt-news{position:absolute;left:50%;bottom:calc(7% + var(--g-bottom,0px));transform:translateX(-50%);display:flex;align-items:center;gap:calc(9*var(--k));padding:calc(6*var(--k)) calc(18*var(--k)) calc(6*var(--k)) calc(7*var(--k));border-radius:99px;background:#10131bd9;color:#fff;font:800 calc(22*var(--k))/1 var(--g-title,system-ui);white-space:nowrap;pointer-events:none;transition:opacity .25s;animation:mt-up .25s both}.mt-news.out{opacity:0}.mt-news i{width:calc(42*var(--k));height:calc(42*var(--k));border-radius:50%;overflow:hidden;background:var(--c)}.mt-news canvas,.mt-news img,.mt-snap canvas{width:100%;height:100%;display:block}.mt-news em{font-style:normal;opacity:.75;font-size:.8em}.mt-news b{color:#ffd95a;margin-left:calc(6*var(--k))}.mt-snap{position:absolute;left:0;top:0;width:128px;height:128px;opacity:0;pointer-events:none}
@keyframes mt-up{from{opacity:0;transform:translate(-50%,60%)}to{opacity:1;transform:translate(-50%,0)}}@keyframes mt-in{from{transform:translateY(calc(18*var(--k)));opacity:0}to{transform:none;opacity:1}}@keyframes mt-pop{from{transform:scale(3.2);opacity:0}to{transform:none;opacity:1}}`
const style = () => { if (document.getElementById('geco-match')) return; const s = document.createElement('style'); s.id = 'geco-match'; s.textContent = CSS; document.head.appendChild(s) }

/** A match in progress. */
export class Match {
  /** The round being played, from 1. */ n = 0
  /** True while people may move and score: not in the countdown and not after the round. */ running = false
  /** Seconds this round has been going. */ time = 0
  /** Who won the last round. */ last?: Player
  /** Who won it all. */ winner?: Player
  /** The floor, its middle and the ring that closes in at the end: arena.at, arena.r, arena.ring. */ readonly arena: Arena
  private got = new Map<Player, number>(); private won = new Map<string, number>(); private kos = new Map<Player, number>(); private spirits = new Map<Player, Spirit>(); private spots = new Map<Player, Place>(); private lucky = new Set<Player>(); private ended: { by?: Player } | null = null; private lateAt = -1; private shut = -1; private ins = new Set<Player>(); private two = false; private card?: HTMLElement
  constructor(readonly g: Game, readonly o: MatchOptions) {
    if (o.arena && !(o.arena instanceof Entity)) check(o.arena, 'MatchArenaOptions', 'g.match → arena'); if (o.out && !['cloud', 'ghost', 'bet'].includes(o.out)) fail(`g.match: out is "${o.out}".`, "Use 'cloud', 'ghost', 'bet' or false.")
    this.arena = new Arena(g, o.arena || undefined); g.update((dt) => this.tick(dt)); g.frame((dt: number) => { for (const s of this.spirits.values()) s.frame(dt) }); g.onEnd(() => { this.card?.remove(); this.told?.remove(); for (const s of this.spirits.values()) s.end() }); this.board(); g.after(0, () => void this.play())
  }
  private side(p: Player) { return this.o.team?.(p) ?? 'p' + p.index }
  /** Rounds won by a player, or by their team. */ wins(p: Player) { return this.won.get(this.side(p)) ?? 0 }
  /** Points a player has in this round. */ points(p: Player) { return this.got.get(p) ?? 0 }
  /** How many this player has knocked out so far. */ knocks(p: Player) { return this.kos.get(p) ?? 0 }
  /** Who last touched this player, if that was a moment ago. */ culprit(p: Player) { return this.arena.culprit(p) }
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
    this.g.players.forEach((p, i) => { p.entity?.remove(); p.entity = undefined; const e = make(p, spots[i % spots.length]); this.spots.set(p, spots[i % spots.length]); if (!e) fail('The function given to match.place() must return the body it made.', 'Write (p, at) => g.character(\'toy_knight\', { pos: at, control: p }), without braces around it or with return.'); p.entity ??= e })
  }
  private hold(on: boolean) { for (const p of this.g.players) { const e: any = p.entity; if (!e) continue; if ('rooted' in e) e.rooted = on ? 99 : 0; if ('held' in e && typeof e.drive === 'function') e.held = on } }
  /** Does leaving the arena put somebody out? Not where the game counts lives or points of its own, unless it names the floor. */
  private get strict() { const { o } = this; return o.arena !== false && (!!o.arena || !o.still && o.still !== false) }
  private tick(dt: number) {
    for (const s of this.spirits.values()) s.tick(dt); this.arena.tick(dt); if (!this.running) return; const { o, g, arena: A } = this; this.time += dt; A.watch()
    if (this.strict) for (const p of g.players) if (A.left(p, dt)) this.fell(p)
    // Whoever has just gone out, for whatever reason, is told about and gets something to do.
    if (o.still !== false) { const left = this.left; for (const p of this.ins) if (!left.includes(p)) { this.ins.delete(p); this.gone(p) } if (left.length) this.final = left }
    if (o.still !== false && g.players.length > 1) { const left = this.left, sides = new Set(left.map((p) => this.side(p))); if (sides.size <= 1) this.end(left[0] ?? this.final.sort((a, b) => this.knocks(b) - this.knocks(a))[0]); else if (!this.two && left.length === 2 && g.players.length > 2) { this.two = true; g.music?.mood?.(1); g.sfx?.('horn', { volume: 0.35, pitch: 1.3 }) } }
    if (this.time >= (o.seconds ?? 75) && this.lateAt < 0 && (o.seconds || o.still !== false)) {
      this.lateAt = this.time; const top = [...g.players].sort((a, b) => this.points(b) - this.points(a)), lead = this.points(top[0]) > this.points(top[1] ?? top[0]) || top.length === 1
      if (!o.late && (lead || o.still === false)) this.end(lead ? top[0] : undefined); else { g.hud?.banner('Sudden death!', undefined, 1.6); g.sfx?.('alarm', { volume: 0.5 }); g.music?.mood?.(1); if (o.late) o.late(this); else A.close() }
    }
    if (o.late && this.lateAt >= 0 && this.time - this.lateAt > 25 && A.ring > 1e6 && o.still !== false) A.close(12)
    if (A.closed) { if (this.shut < 0) this.shut = this.time; else if (this.time - this.shut > 4) { const l = this.left, dist = (p: Player) => p.entity?.dist(A.at) ?? 1e9; this.end([...l].sort((a, b) => this.points(b) - this.points(a) || this.knocks(b) - this.knocks(a) || dist(a) - dist(b))[0]) } }
  }
  /** Off the floor: out, or back to the start where only points count. */
  private fell(p: Player) {
    const e = p.entity as any, { g, o } = this; if (o.still !== false) { if (e.pos.y < this.arena.at.y - 1) g.fx?.('vanish', e.pos, { scale: 1.2 }); e.die(); return }
    const at = this.spots.get(p); if (at) { e.teleport ? e.teleport(at) : e.pos.set(...(Array.isArray(at) && at.length === 2 ? [at[0], this.arena.at.y + 0.1, at[1]] as const : [this.arena.at.x, this.arena.at.y + 0.1, this.arena.at.z] as const)); e.vel.set(0, 0, 0); e.safe = Math.max(e.safe, 1.5); g.fx?.('appear', e.pos) }
    const by = this.arena.culprit(p); this.g.emit('fell', p, by)
  }
  private gone(p: Player) {
    const { g, o } = this, by = this.arena.culprit(p), at = p.entity?.pos; if (by) this.kos.set(by, this.knocks(by) + 1); g.emit('out', p, by); this.board()
    this.news(p, by); g.sfx?.('powerdown', { volume: 0.6 }); g.shake?.(0.3); if (p.local && !p.bot) p.input.rumble(0.9, 0.35)
    const kind = o.out ?? (g.players.length > 2 ? 'cloud' : false); if (kind && this.left.length > 1) { const A = this.arena, from = A.at.clone().setY(A.at.y + 2); if (at) { from.x += Math.max(-A.r, Math.min(A.r, at.x - A.at.x)) * 0.9; from.z += Math.max(-A.r, Math.min(A.r, at.z - A.at.z)) * 0.9 } this.spirits.set(p, new Spirit(this, p, kind, from, A)) }
  }
  /** One line below the fight: who sent whom home. */
  private news(p: Player, by?: Player) {
    const { g } = this, ui = (g as any).ui; if (!ui) return; style(); this.told?.remove(); const e = this.told = document.createElement('div'), k = Math.min(parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || 1, g.root.clientWidth / 460); e.className = 'mt-news'; e.style.setProperty('--k', `${k}px`); const who = (q: Player) => `<i style="--c:${esc(q.color)}"></i><span>${esc(q.name)}</span>`, left = this.left.length
    e.innerHTML = `${by ? `${who(by)}<em>knocks out</em>${who(p)}` : `${who(p)}<em>is out</em>`}${left === 2 && g.players.length > 2 ? '<b>Final two!</b>' : ''}`; g.root.insertBefore(e, ui.el); const f = e.querySelectorAll('i'); (by ? [by, p] : [p]).forEach((q, i) => this.face(f[i], q)); g.after(2.6, () => { e.classList.add('out'); g.after(0.3, () => e.remove()) })
  }
  private told?: HTMLElement
  /** A face as it looks while they are still about: kept, because whoever is out has no body left to photograph. */
  private face(el: HTMLElement, p: Player) {
    const ui = (this.g as any).ui, old = this.faces.get(p); if (old) { const c = document.createElement('canvas'); c.width = c.height = old.width; c.getContext('2d')!.drawImage(old, 0, 0); el.appendChild(c); return }
    const who = p.entity as any; if (who?._ob && who.alive) guard('match faces', () => { ui.studio.face(el, who).spin = false })
  }
  /** Everybody's portrait, taken once at the start of a round. */
  private portraits() {
    const ui = (this.g as any).ui; if (!ui?.studio) return; style(); for (const p of this.g.players) { const who = p.entity as any; if (this.faces.has(p) || !who?._ob) continue; const box = document.createElement('div'); box.className = 'mt-snap'; this.g.root.appendChild(box); guard('match faces', () => { ui.studio.face(box, who).spin = false }); const at = this.g.time; const stop = this.g.frame(() => { const c = box.querySelector('canvas'), i = box.querySelector('img'); if (i?.complete && i.naturalWidth) { const d = document.createElement('canvas'); d.width = d.height = 128; d.getContext('2d')!.drawImage(i, 0, 0, 128, 128); this.faces.set(p, d) } else if (c && this.g.time - at > 0.5) this.faces.set(p, c); else if (this.g.time - at < 4) return; box.remove(); stop?.() }) as any }
  }
  /** Those who were in one step ago: if the last ones fall together, the one with more knock-outs has it. */ private final: Player[] = []
  private faces = new Map<Player, HTMLCanvasElement>()
  private async play() {
    const { g, o } = this, name = o.label ?? 'Round', to = o.to ?? 3
    for (;;) {
      this.n++; this.time = 0; this.got.clear(); this.ended = null; this.lateAt = this.shut = -1; this.two = false; for (const s of this.spirits.values()) s.end(); this.spirits.clear()
      o.round(this.n, this); this.hold(true); g.emit('round', this.n); this.arena.survey(); this.ins = new Set(this.left); this.board(); this.portraits()
      // Bets that came true, and whoever stood out longest, begin with a little luck.
      for (const p of this.lucky) if (p.entity) { p.entity.safe = Math.max(p.entity.safe, 6); g.fx?.('levelup', p.entity) } this.lucky.clear()
      const c = o.countdown ?? 3
      if (c > 0) { if (this.n === 1) g.after(0.12, () => this.sweep()); g.hud?.banner(o.rounds ? `${name} ${this.n} of ${o.rounds}` : `${name} ${this.n}`, this.stake(to), 1.1); await g.wait(this.n === 1 ? 1.6 : 1.2); for (let i = c; i > 0; i--) { g.hud?.banner(String(i), undefined, 0.75); g.sfx?.('countdown', { pitch: 1 }); await g.wait(0.8) } g.hud?.banner('Go!', undefined, 0.7); g.sfx?.('go') }
      this.hold(false); this.running = true
      await g.until(() => this.ended); this.running = false; this.arena.stop()
      const by = this.ended!.by; this.last = by; if (by) this.won.set(this.side(by), this.wins(by) + 1); for (const p of g.players) p.score = this.wins(p); for (const [p, s] of this.spirits) if (s.choice && s.choice === by) this.lucky.add(p); this.board(); g.emit('roundover', by, this.n)
      const best = Math.max(0, ...this.won.values()), over = o.rounds ? this.n >= o.rounds && [...this.won.values()].filter((v) => v === best).length < 2 : best >= to
      const e: any = by?.entity; if (e?.alive) { e.safe = 99; if (!over) g.fx?.('confetti', e, { scale: 0.8 }); if (e.can?.('cheer')) void e.play('cheer') } g.slowmo?.(0.35, 0.6)
      if (over) { await g.wait(1.1); this.finish([...g.players].sort((a, b) => this.wins(b) - this.wins(a))[0]); return }
      await g.wait(0.8); this.scores(by, to); await g.wait(2.6); this.card?.classList.add('out')
    }
  }
  /** What is at stake: somebody needs one more. */
  private stake(to: number) { if (this.o.rounds || to < 2) return; const l = this.g.players.filter((p) => this.wins(p) === to - 1); return l.length === 1 ? `${this.o.team ? this.side(l[0]) : l[0].name}: match point` : l.length > 1 ? 'Match point' : undefined }
  /** The first look at the arena: round it and down to the players. */
  private sweep() {
    const { g, arena: A } = this, rig = g.camera; if (!g.render || g.render.rigs.length > 1 || rig.inShot || rig.mode === 'free' || rig.mode === 'first' || !(A.r > 1)) return; const r = Math.min(40, A.r * 2.1 + 5), y = A.at.y, y0 = rig.three.position; void rig.shot([A.at.x + r * 0.9, y + r * 0.35, A.at.z - r * 0.55], [y0.x * 0.75 + A.at.x * 0.25, Math.max(y + 3, y0.y * 0.8), y0.z * 0.75 + A.at.z * 0.25], [A.at.x, y, A.at.z], [A.at.x, y + 0.5, A.at.z], 1.5)
  }
  /** The table between two rounds: everybody's face, the wins, the one just added. */
  private scores(by: Player | undefined, to: number) {
    const { g, o } = this, ui = (g as any).ui; if (!ui) return; this.card?.remove(); this.told?.remove(); style(); const seen = new Set<string>(), rows = [...g.players].sort((a, b) => this.wins(b) - this.wins(a) || a.index - b.index).filter((p) => { const s = this.side(p); return !seen.has(s) && seen.add(s) }), e = this.card = document.createElement('div'); e.className = 'mt'
    const u = parseFloat(getComputedStyle(g.root).getPropertyValue('--g-u')) || 1, k = Math.min(u, g.root.clientWidth / 520, g.root.clientHeight / (170 + rows.length * 74)); e.style.setProperty('--k', `${k}px`)
    e.innerHTML = `<div><h2>${esc(by ? `${o.team ? this.side(by) : by.name} ${o.team ? 'take' : 'takes'} it!` : 'A draw!')}</h2>${rows.map((p, i) => { const w = this.wins(p), fresh = !!by && this.side(by) === this.side(p); return `<div class="${fresh ? 'by' : ''}" style="--c:${esc(p.color)};animation-delay:${i * 0.07}s"><i></i><span>${esc(o.team ? this.side(p) : p.name)}</span>${this.knocks(p) ? `<small>${this.knocks(p)} KO</small>` : ''}<b>${o.rounds || to > 5 ? w : Array.from({ length: to }, (_, j) => `<u class="${j < w ? 'on' : ''}${fresh && j === w - 1 ? ' new' : ''}"></u>`).join('')}</b></div>` }).join('')}</div>`
    // Under the interface, so that a pause menu covers it.
    g.root.insertBefore(e, ui.el); const faces = e.querySelectorAll('i'); rows.forEach((p, i) => { this.face(faces[i], p) }); g.sfx?.('checkpoint', { volume: 0.5 })
  }
  private finish(w: Player) {
    const { g, o } = this; this.winner = w; g.emit('matchover', w); if (o.done) { o.done(w, this); return }
    const e: any = w.entity, title = `${o.team ? this.side(w) : w.name} ${o.team ? 'win' : 'wins'}!`, scores = g.players.map((p) => ({ name: p.name, score: this.wins(p), color: p.color, player: p }))
    if (e) { g.camera.follow(e, { mode: 'orbit', distance: Math.max(3.6, (e.height ?? 1.5) * 2.6), spin: 0.35 }); g.fx?.('fireworks', e); g.fx?.('confetti', e, { scale: 1.4 }); e.face?.(g.camera.three.position); if (e.can?.('dance')) void e.play('dance', { loop: true }); else if (e.can?.('cheer')) void e.play('cheer', { loop: true }) }
    const mine = g.players.filter((p) => p.local && !p.bot), won = mine.length !== 1 || (o.team ? this.side(mine[0]) === this.side(w) : mine[0] === w); g.after(1.2, () => won ? g.win({ title, scores, delay: 0.8 }) : g.lose({ title, scores, delay: 0.8 }))
  }
  private board() {
    const out = (p: Player) => this.running && !this.ins.has(p) && this.o.still !== false
    if (this.o.board === false || !this.g.hud) return; const seen = new Set<string>(), to = this.o.to ?? 3
    const chips = this.g.players.filter((p) => { const s = this.side(p); return !seen.has(s) && seen.add(s) }).map((p) => { const w = this.wins(p), pips = this.o.rounds ? `<b>${w}</b>` : Array.from({ length: to }, (_, i) => `<i style="display:inline-block;width:.62em;height:.62em;border-radius:50%;margin-left:.22em;background:${i < w ? p.color : 'transparent'};box-shadow:0 0 0 .1em ${p.color}"></i>`).join(''); return `<span style="display:inline-flex;align-items:center;gap:.35em;margin:0 .55em;white-space:nowrap${this.g.players.every((q) => this.side(q) !== this.side(p) || out(q)) ? ';opacity:.42;text-decoration:line-through' : ''}"><i style="width:.8em;height:.8em;border-radius:.25em;background:${p.color}"></i>${esc(this.o.team ? this.side(p) : p.name)}${pips}</span>` })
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
