// A round in 52in1 (https://52in1.com/lib/hub/README.md): all that its session protocol asks of a game, done for every game that says hub: { … }. The page asks for its
// round as it opens (tools/page.mjs); here the right scene stands before anybody sees it, everything waits for the common start, and whatever ends the round is reported once.
// A round is a challenge that somebody else sends: kit/challenge.ts puts it in place of the title, keeps what is saved apart and hears of its end.
import type { Game, Plugin } from '../game'
import type { Player } from '../input/input'
import { guard, report } from '../core/errors'
import type { ChallengeResult } from '../kit/challenge'
import type { ChallengeInfo } from '../kit/challenge/table'
import { plain, WORDS as SAID } from '../kit/challenge/screen'
import { blanks, percent, say, shown, t, texts, type Blank } from '../ui/lines'
import { lessIsBetter, type EndOptions } from '../ui/shell'
import { Ghosts } from './hub/ghosts'
import { World } from './hub/world'
import { drawn, hubOf, roundOf, type About, type HubHow, type HubMode, type HubOptions, type HubRoundOptions, type HubTable } from './hub/table'

export type { HubGenre, HubHow, HubMode, HubOptions, HubPlay, HubRoundOptions } from './hub/table'

/** What 52in1 tells about the round. */
export interface HubInfo { me: number | null; players: { id: number; name: string; color: string }[]; host: number; isHost: boolean; /** Runs the world for the others, and nobody plays here. */ server?: boolean; mode: HubMode; play?: HubHow | null; limitMs: number; seed: number; moment?: string | null }
/** Its client, session.js, as far as a game speaks to it. */
export interface HubClient {
  active: boolean; readonly players: HubInfo['players']
  ready(): void; time(): number; fail(why: string): void; rng(label: string): () => number
  on(event: 'message', fn: (data: unknown, from: number, more: { sent: number }) => void): void; on(event: 'leave', fn: (x: { id: number; reason: string }) => void): void
  on(event: 'time-up', fn: (x: { graceMs: number }) => void): void; on(event: 'end', fn: (x: { reason: string }) => void): void
  progress(p: { score: number; label?: string }): void; result(r: Record<string, unknown>): void; finish(r: Record<string, unknown>): void
  send(data: unknown, o?: { to?: number; reliable?: boolean }): boolean; drawn(id: number, x: number, y: number, z: number): void
}
declare module '../game' {
  interface GameConfig {
    /** Rounds on 52in1.com, and the package for it: { genre: 'Racing', goal: 'Cross the line first' } (docs: 52in1). */
    hub?: HubOptions
  }
  interface Game {
    /** The round that 52in1 plays with this game: g.hub.mode is undefined where the game was opened by itself. */
    hub: Hub
  }
}

/** What stands on the screen for whoever is home before the others. menu.words can change it. */
const WORDS: Record<string, string> = texts({
  hubdone: 'You are done!' /* in a round over the internet: the player is home before the others */, hubwait: 'The others are still playing.',
  hublap: 'Lap {lap} of {laps}' /* how far somebody is in a race, max 24 */,
})
/** The name of a round among the challenges, which all have words for names. */
const ROUND = '52in1', least = (ms: number) => Math.max(1, Math.round(ms))

export class Hub {
  /** 'parallel', 'ghost', 'shared-world' or 'moments' while 52in1 plays a round with this page, else undefined. */ get mode(): HubMode | undefined { return this.info?.mode }
  /** How a shared world is played: 'co-op', 'versus' or 'other'. */ get play(): HubHow | undefined { return this.info?.play ?? undefined }
  /** @internal */ info?: HubInfo; /** @internal */ readonly client = (globalThis as { AIHub?: HubClient }).AIHub
  /** Play has begun, the result is on its way, and the round is over for everybody. */ private began = false; private told = false; private ended = false; /** 52in1 has heard that somebody plays. */ private played = false
  private table?: HubTable; private round?: HubRoundOptions & { word: string }; private ghosts?: Ghosts; private world?: World; /** When each of them was seen alive for the last time. */ private readonly lived = new Map<Player, number>()
  constructor(readonly g: Game) {}
  private word(k: string, o?: Record<string, Blank>) { const own = this.g.ui.shell.o.words?.[k]; return own !== undefined ? blanks(shown(own), o) : say(WORDS[k], o) }

  // ---- before the first picture ----
  /** The page asked as it opened. Nothing else is made before the answer is there, for it says which game this is going to be. */
  async join(asked?: Promise<HubInfo | null> | null) {
    const { g } = this, c = this.client, info = await asked; if (!info || !c) return; this.info = info
    c.on('time-up', ({ graceMs }) => this.timeUp(graceMs)); c.on('end', () => this.end()); if (this.shared) this.world = new World(g, c, info)
  }
  /** One world for all, run in step on every machine. */ private get shared() { return this.mode === 'shared-world' }
  /** All parts are there: the table is read, and the round takes the place of the title. */
  set() {
    const { g, info, client: c } = this, o = g.config.hub, S = g.ui.shell, P = g.config.players, D = typeof P === 'object' ? P : {}; for (const k in WORDS) S.vocabulary.add(k); if (!info || !c || !o) return
    this.table = hubOf(o, { title: g.config.title, tagline: g.config.tagline, players: P, controls: g.config.controls as About['controls'], page: g.config.page, scenes: Object.keys(g.sceneTable()), challenges: g.challenges.list })
    S.hosted = true; g.root.addEventListener('geco-ready', () => c.ready(), { once: true }); const done = (r: ChallengeResult, said?: EndOptions) => this.over(r, said)
    if (info.mode === 'moments') { if (!g.challenges.list.some((x) => x.id === info.moment)) { c.fail(t`This version of the game does not have that round`); return } void g.challenges.stage({ id: info.moment!, seed: info.seed, done }); return }
    const r = this.round = roundOf(this.table, this.shared ? info.play ?? this.table.online.find((w) => w.how)!.word : info.mode), { kind = 'reach', seconds = Infinity } = r, dice = c.rng('params')
    const own: ChallengeInfo = { id: ROUND, verb: 'reach', goal: r.goal!, kind, size: 'long', seconds, target: kind === 'hold' ? seconds : Infinity, label: r.label ?? '', icon: 'flag', scene: r.scene ?? 'play', params: drawn(r.params, dice), start: r.start, score: () => this.far(g.player).score, players: 1, bots: D.bots ? (D.max ?? 1) - 1 : 0, round: true }
    void g.challenges.stage({ id: ROUND, own, seed: info.seed, done }); if (this.world) this.world.open(own); if (info.mode === 'ghost') this.ghosts = new Ghosts(g, c, info)
    if (!this.shared) setInterval(() => { if (this.began && !this.told && !this.ended && g.challenge) c.progress(this.far(g.player)) }, 500)
  }

  // ---- from scene to scene ----
  /** Everybody has the name and the colour of their seat there. */
  sceneStart() {
    const { g, info } = this; if (!info) return; if (this.world) { this.world.sceneStart(); return }
    const me = info.players.find((p) => p.id === info.me); if (me) { g.player.name = me.name; g.player.color = me.color }
  }
  sceneEnd() { this.ghosts?.sceneEnd(); this.lived.clear() }
  tick() { if (this.info) for (const p of this.g.players) if (p.entity?.alive !== false) this.lived.set(p, this.g.time) }
  frame() {
    const { g, client: c, info } = this; if (!this.played && g.config.hub && this.underWay) { this.played = true; dispatchEvent(new Event('52in1:playing')) } if (!info || !c || this.ended) return
    if (!this.began && c.time() >= 0) { this.began = true; if (!this.world) g.challenges.go() } this.ghosts?.frame(); this.world?.frame()
  }
  /** Does somebody play by now? Not on the title, in a clip, a film or a talk, nor before the light turns green. */
  private get underWay() { const { g } = this; return !!g.sceneName && g.sceneName !== 'title' && !g.demo && !g.attract.now && !g.paused && !g.filming && !g._still && !g.ui.busy && (g.race?.now?.state ?? 'run') === 'run' }

  // ---- how far they are ----
  /** What somebody has so far, higher is better, and the words for it on the board of 52in1. */
  private far(p: Player): { score: number; label?: string } {
    const { g } = this, r = this.round, c = g.challenge, racer = g.race?.now?.of(p); if (c?.kind === 'hold') return { score: c.time }
    if (r?.score) { const n = guard('hub score', () => r.score!(g, p)); return this.count(typeof n === 'number' && Number.isFinite(n) ? n : 0) }
    if (racer) { const race = g.race.now!, k = racer.done ? 1 : Math.max(0, Math.min(1, racer.progress / race.laps)); return { score: Math.round(k * 1000) / 10, label: race.laps > 1 ? this.word('hublap', { lap: Math.min(race.laps, Math.max(1, racer.lap)), laps: race.laps }) : percent(Math.round(k * 100) / 100) } }
    const own = g.state.score; return this.count(p.score || (typeof own === 'number' && Number.isFinite(own) ? own : 0))
  }
  private count(n: number) { const l = this.round?.label; return { score: n, ...(l ? { label: `${plain(n)} ${shown(l)}`.slice(0, 24) } : {}) } }

  // ---- the end ----
  /** The hub calls time: whatever has been reached by now counts. */
  private timeUp(grace: number) {
    if (this.world) { this.world.timeUp(); setTimeout(() => { if (!this.told) this.stop() }, grace * 0.6); return } this.stop()
  }
  private stop() { const { g } = this; if (this.told || this.ended) return; if (g.challenge && g.challenge.state !== 'over') g.challenges.stop(); if (!this.told) this.over({ id: ROUND, cleared: false, score: 0, target: 1, label: '', time: 0, how: 'time' }) /* the scene does not even stand yet */ }
  /** It is over for whoever plays here, or in a shared world for all. */
  private over(r: ChallengeResult, said?: EndOptions) {
    const { g, client: c, info } = this; if (!c || !info || this.told) return; this.told = true; const at = least(c.time()), more = this.shown(said), hold = g.challenge?.kind === 'hold'
    if (info.mode === 'moments') { const sign = r.label || say(SAID.done); c.result({ ...(r.won === undefined ? {} : { won: r.won }), time: at, score: hold && !r.won ? Math.min(r.target - 0.1, Math.round(at / 100) / 10) : r.score, target: r.target, label: sign, ...more }); return }
    if (this.world) { if (info.isHost) c.finish({ ...this.standings(r, said), ...(more.stats && !info.server ? { stats: { [info.me!]: more.stats } } : {}) }); return } // what the panel of this device would say is about its own player
    // First home is ahead, unless the game keeps a record of which more is better.
    const best = Object.keys(said?.best ?? {}), timed = r.won === true && !hold && (!best.length || best.some(lessIsBetter)); c.result(timed ? { time: at, ...more } : { score: r.score, ...more }); if (info.players.length > 1) this.wait()
  }
  /** What the game itself would have shown, for the results of 52in1. */
  private shown(said?: EndOptions): { stats?: Record<string, string> } { const all = Object.entries(said?.stats ?? {}).slice(0, 6); return all.length ? { stats: Object.fromEntries(all.map(([k, v]) => [shown(k).slice(0, 16), (typeof v === 'number' ? plain(v) : shown(String(v))).slice(0, 16)])) } : {} }
  /** Who came where: by the places of a race, by what the game told g.win, by what counts, and else by who was there the longest. Whoever has as much as somebody else shares their place. */
  private standings(r: ChallengeResult, said?: EndOptions) {
    const { g } = this, here = new Set(this.client!.players.map((p) => p.id)), all = g.players.flatMap((p) => { const id = this.world!.idOf(p); return id !== undefined && here.has(id) ? [{ p, id }] : [] }), ids = all.map((x) => x.id)
    if (this.play === 'co-op') { const n = this.far(all[0]?.p ?? g.player).score; return { standings: [ids], won: r.won ?? r.cleared, ...(n ? { scores: Object.fromEntries(ids.map((id) => [id, n])) } : {}) } }
    const race = g.race?.now?.results ?? [], rows = said?.scores ?? [], row = (p: Player) => rows.find((x) => x === p || (x as { player?: Player }).player === p || x.name === p.name), by = (f: (p: Player) => number | undefined) => { const l = all.map(({ p }) => f(p)); return l.every((n) => typeof n === 'number' && Number.isFinite(n)) && l.some((n) => n !== 0) ? l as number[] : undefined }
    const score = by((p) => { const x = row(p)?.score; return typeof x === 'number' ? x : undefined }) ?? by((p) => this.far(p).score), worth = by((p) => { const x = race.find((q) => q.racer.player === p || q.name === p.name); return x && -x.place }) ?? by((p) => { const x = row(p) as { place?: number } | undefined; return x?.place && -x.place }) ?? score ?? all.map(({ p }) => this.lived.get(p) ?? 0)
    const order = [...new Set(worth)].sort((a, b) => b - a); return { standings: order.map((n) => all.filter((_, i) => worth[i] === n).map((x) => x.id)), ...(score ? { scores: Object.fromEntries(all.map((x, i) => [x.id, Math.round(score[i] * 100) / 100])) } : {}) }
  }
  /** Home before the others: a plate says so, and the world goes on behind it. */
  private wait() { const { g } = this, W = (k: string) => g.ui.rich(this.word(k)); g.hud.html(ROUND, `<div class="ui-hubwait">${g.ui.icon('check')}<b>${W('hubdone')}</b><span>${W('hubwait')}</span></div>`, { at: 'top', plate: false }) }
  /** The results of 52in1 lie over the game now: nothing moves, nothing is heard, and nobody's buttons count. The picture is drawn anew only where the window changes. */
  private end() {
    const { g } = this; this.ended = this.told = true; this.ghosts?.close(); this.world?.close(); let old = false; addEventListener('resize', () => { old = true })
    g.pace = async () => { if (!old) return -1; old = false; return 1 }; g.audio.hush(); g.inputs.devices.hush()
  }
}

/** Asks 52in1 what it wants before any other part is made. */
export const hubPlugin: Plugin = {
  name: 'hub', order: -50,
  async install(g) { const H = g.hub = new Hub(g); await H.join((globalThis as { __gecoHub?: Promise<HubInfo | null> }).__gecoHub).catch((e) => report(e, '52in1')) },
  sceneStart(g) { g.hub.sceneStart() }, sceneEnd(g) { g.hub.sceneEnd() }, tick(g) { g.hub.tick() }, frame(g) { g.hub.frame() },
}
/** Once all other parts are there, the round takes the place of the title. */
export const hubRoundPlugin: Plugin = { name: 'hub round', install(g) { g.hub.set() } }
