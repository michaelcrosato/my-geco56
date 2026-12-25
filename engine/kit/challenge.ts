// Challenges: little games of their own, each one entry of a table. The title, the pause menu, the panel at the end, records and scripts know them by themselves.
// A scene that is entered with params.challenge is that challenge, whoever sends it there: a card, "Again", a script, a clip of attract mode, the other machines of a session, 52in1.
import { Vector3 } from 'three'
import { Entity } from '../core/entity'
import type { Game, Plugin } from '../game'
import type { LevelItem } from '../ui/menu'
import type { EndOptions, Shell } from '../ui/shell'
import { fail, guard, report, suggest, warn } from '../core/errors'
import { clamp, toVec, type Place } from '../core/math'
import { REACHED } from '../core/save'
import { HZ, STEP } from '../core/time'
import { Bot } from '../play/bot'
import { Vehicle } from './vehicle'
import { ChallengeScreen, inOne, WORDS, plain, span } from './challenge/screen'
import { SIZES, tableOf, type ChallengeInfo, type ChallengeKind, type ChallengeOptions, type ChallengeVerb } from './challenge/table'
import { num, t } from '../ui/lines'

export type { ChallengeInfo, ChallengeKind, ChallengeOptions, ChallengeSize, ChallengeVerb } from './challenge/table'
/** What came of a challenge: g.on('challenge', (r) => …). The words are those of 52in1. */
export interface ChallengeResult {
  id: string
  /** Was the goal reached? Left out for 'most', which has no finish line. */ won?: boolean
  /** Does it count as cleared? For 'most': was the target met? */ cleared: boolean
  /** The furthest they got, from 0. In 'reach' and 'hold' it equals the target exactly when that was reached. */ score: number
  target: number
  /** What the score counts. */ label: string
  /** Seconds on its clock when it ended. */ time: number
  /** What ended it: the target was met, the time was over, the game said g.win or g.lose, its lost was true, or everybody who plays had died. */ how: 'target' | 'time' | 'win' | 'lose' | 'lost' | 'death'
}
/** The best of all tries. */
export interface ChallengeBest { cleared: boolean; score: number; /** What it took to clear it then. */ target: number; time: number; /** How often it was played to its end. */ n: number }
declare module '../game' {
  interface GameConfig {
    /** Little games out of the parts of this one, each with a goal and a clock, offered on the title: [{ id: 'three-coins', verb: 'collect', goal: 'Take three coins', of: 'coin', target: 3 }]. */
    challenges?: ChallengeOptions[]
  }
  interface Game {
    /** The challenge that is being played, else undefined. Leave out in it what only the whole game needs: if (!g.challenge) await intro(). */
    challenge?: Challenge
    /** All challenges: g.challenges.open() shows them, g.challenges.start('three-coins') begins one, as your own menu may. */
    challenges: Challenges
  }
}

/** A challenge that is being played: g.challenge. */
export class Challenge {
  /** 'ready' while the world stands and one reads what to do, 'run' while the clock runs, 'over' once it is decided. */ state: 'ready' | 'run' | 'over' = 'ready'
  /** Seconds on its clock. */ time = 0
  /** The furthest anybody got so far, from 0. */ score = 0
  /** The score that clears it. */ target: number
  /** Once it is over: was the goal reached? Never set for 'most', which has no finish line. */ won?: boolean
  /** Once it is over: does it count as cleared? */ cleared = false
  /** @internal sent by somebody else, who starts and hears of it */ stage?: Stage
  /** @internal What the game told g.win or g.lose. */ said?: EndOptions
  constructor(/** Everything the table says about it, defaults too. */ readonly o: ChallengeInfo) { this.target = o.target }
  get id(): string { return this.o.id }
  get verb(): ChallengeVerb { return this.o.verb }
  get kind(): ChallengeKind { return this.o.kind }
  get goal(): string { return this.o.goal }
  /** How long it lasts. */ get seconds(): number { return this.o.seconds }
  /** Seconds that are left. */ get left(): number { return Math.max(0, this.o.seconds - this.time) }
  /** A round of the whole game, as 52in1 plays it with others: its own g.win and g.lose decide, and it stands in no table. */ get round(): boolean { return !!this.o.round }
}
/** Somebody else sends the challenge, such as 52in1, and has a cue, a clock and results of their own. */
export interface Stage { id: string; /** The same seed plays out the same way. Default: its id. */ seed?: number | string; /** A round of the whole game, which stands in no table. */ own?: ChallengeInfo; /** Hears the result, once, and what the game said to it. */ done: (r: ChallengeResult, said?: EndOptions) => void }
/** What is put aside while a challenge is played: nothing that is found in it counts, and nothing found before does. */
interface Kept { real: Record<string, any>; lent: Record<string, any>; session: Record<string, any>; run: Shell['run'] }

/** How long one can read the cue before the clock starts, longer with advice on it and shorter for whoever has just read it; and how long the scene is seen before that. */
const READ = 1.5, TIP = 0.8, AGAIN = 0.9, LOOK = 0.7
/** For how long everybody may be dead before it is lost: many games bring people back. */
const DOWN = 2.5
/** So close to a place is there, in metres, and so close to the outside of a thing. */
const THERE = 1.8, NEAR = 1.2
const copy = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o)), tenth = (n: number) => Math.floor(n * 10 + 1e-6) / 10, /** Whole steps, without the crumbs of many small sums. */ whole = (seconds: number) => Math.max(0, Math.round(seconds * HZ) / HZ)

export class Challenges {
  /** All of them, with every default written out. */ readonly list: ChallengeInfo[]
  /** @internal */ readonly screen: ChallengeScreen
  /** @internal The one that is being played: g.challenge. */ now?: Challenge
  /** What the scene that is being entered belongs to, and whether that begins with it. */ private next?: { c: Challenge; fresh: boolean }
  private kept?: Kept; private staged?: Stage & { stands: () => void }; /** What somebody outside has sent: one of the list until it is over, a round of the whole game for as long as the page stands. */ private sent?: Stage; /** Steps until the clock starts. */ private wait = 0; /** What the scene opens with is passing, unseen. */ private passing = false
  /** What is counted: those with the tag, how many of them were gone in the scenes before, and how many are by now. */ private things = new Set<Entity>(); private gone = 0; private signs?: { look(dt: number): string; stop(): void }
  /** How far it was to the place at the start, and for how long nobody has been alive. */ private way = 0; private down = 0; private taken = 0; /** What a round had come to when its scene began anew. */ private had = 0
  constructor(readonly g: Game) {
    this.list = tableOf(g.config.challenges); this.screen = new ChallengeScreen(g); if (!this.list.length) return; const P = g.config.players, most = typeof P === 'number' ? P : P?.max ?? 1, scenes = g.sceneTable()
    for (const c of this.list) { if (!scenes[c.scene]) fail(`The challenge '${c.id}' plays the scene '${c.scene}', which does not exist.`, suggest(c.scene, Object.keys(scenes))); if (c.players + c.bots > most) fail(`The challenge '${c.id}' is for ${c.players + c.bots} players, computer players counted, but the game has places for ${most}.`, `Say so in game(): players: { max: ${c.players + c.bots} }.`) }
    const { ui } = g, S = ui.shell, W = this.screen, self = this; for (const k in WORDS) S.vocabulary.add(k)
    S.items.push({ id: 'challenges', get label() { return W.word('challenges') }, get note() { return `${num(self.list.filter((c) => self.best(c.id)?.cleared).length)} / ${num(self.list.length)}` }, icon: 'timer', order: 20, run: () => { void this.open() } })
    S.halts.push({ id: 'challenges', get label() { return W.word('allofthem') }, icon: 'list', order: 15, hidden: () => !g.challenge || S.online /* where nobody ends the round of the others */, run: () => { void this.open() } })
    g.dev.places.push(() => this.list.map((c) => ({ label: `${W.verb(c)} · ${c.goal}`, go: () => { this.start(c.id) } })))
    // A game without levels and modes shows some of them on a title left alone, besides itself.
    if (!S.rounds().length) g.attract.offer(() => [{ name: 'play' }, ...this.list.filter((c) => c.players === 1).slice(0, 4).map((c) => ({ name: c.id, params: { challenge: c.id }, caption: c.goal, seconds: Math.min(12, c.seconds + 2) }))])
  }

  // ---- for games ----
  /** One of them by its id. */
  get(id: string): ChallengeInfo { return this.list.find((c) => c.id === id) ?? (this.sent?.id === id ? this.sent.own : undefined) ?? fail(`There is no challenge '${id}'.`, this.list.length ? suggest(id, this.list.map((c) => c.id)) : "Add it: game({ challenges: [{ id: 'three-coins', verb: 'collect', goal: 'Collect three coins', of: 'coin', target: 3, label: 'coins' }] }).") }
  /** The best of all tries, or undefined for one that was never played to its end. */
  best(id: string): ChallengeBest | undefined { return this.g.ui.shell.kept.$challenges?.[this.get(id).id] }
  /** Begins one, as its card does. Where several people may play it together they take their places first. */
  start(id: string): void {
    const { g } = this, o = this.get(id), { ui } = g, S = ui.shell, many = !!g.challenge && (g.challenge.id === id || g.players.filter((p) => !p.bot).length > 1), go = () => { if (S.leaving) return; const p = { challenge: id }; this.screen.cue(o); if (S.acting) g.go(o.scene, p); else S.go(o.scene, p) }
    if (o.players > 1 && !S.online && !many) ui.boxes.lobby({ max: o.players, min: 1, bots: false, picks: {}, first: ui.nav.from }, go); else go()
  }
  /** Those that as many people may play as are here just now: in a session all of them take part. */
  private get fit() { const n = this.g.ui.shell.online ? this.g.players.filter((p) => !p.bot).length : 1; return this.list.filter((c) => c.players >= n) }
  /** Shows all of them as cards, with what clears each and the best so far. The promise ends when that screen goes. */
  open(): Promise<void> {
    if (!this.list.length) this.get('three-coins')
    const { g } = this, S = g.ui.shell, W = this.screen, { fit } = this, sizes = SIZES.filter((s) => fit.some((c) => c.size === s)), at = g.challenge?.id ?? fit.find((c) => !this.best(c.id)?.cleared)?.id
    const items = sizes.flatMap((s) => fit.filter((c) => c.size === s).map((c, i): LevelItem => { const b = this.best(c.id); return { id: c.id, label: W.verb(c), note: span(c.seconds), text: c.goal, icon: c.icon, image: c.image, met: b?.cleared, best: b && this.told(c, b), group: sizes.length > 1 && !i ? W.word(s === 'moment' ? 'moments' : s === 'medium' ? 'medium_' : s) : undefined } }))
    return new Promise((done) => { g.ui.boxes.show({ title: W.word('challenges'), items, level: true, cancel: true, at }, (id) => { if (id !== null) this.start(id); else if (g.challenge?.state === 'over' && S.hasTitle) S.quit(); done() }) })
  }
  /** The best so far, as a card says it. */
  private told(o: ChallengeInfo, b: ChallengeBest) { const r = this.record(o, b); return r && this.g.ui.shell.record(r) }
  /** A record in words. */
  private record(o: ChallengeInfo, b: Omit<ChallengeBest, 'n'>) { const f = this.screen.far(o, b.score, b.target); return o.kind === 'reach' && b.cleared ? t`${plain(b.time)} s` : f ? inOne(f) : '' }

  // ---- for whoever sends them from outside ----
  /**
   * @internal Sets one up and lets it wait, without cue, panel and record: the promise ends when it stands. go() starts its clock, stop() calls time, and done hears the result, once.
   * Called before the first scene it takes the place of the title.
   */
  stage(s: Stage): Promise<void> { this.sent = s; const o = this.get(s.id); return new Promise((stands) => { this.staged = { ...s, stands }; if (this.g.sceneName) this.g.go(o.scene, { challenge: s.id }, 0) }) }
  /** @internal The clock starts now. */
  go() { const c = this.now, { g } = this; if (c?.state !== 'ready') return; c.state = 'run'; g._still = 0; if (g.filming) g.hurry = 14; this.screen.uncue(true) }
  /** @internal Time is up now, wherever they are. */
  stop() { const c = this.now; if (c && c.state !== 'over') this.finish(c.kind === 'hold' && c.state === 'run', 'time') }

  // ---- from scene to scene ----
  /** @internal Says which challenge the scene belongs to that is entered now. The same object of params goes on: attract mode knows it again. */
  enters(name: string, params: any): [string, any] {
    if (this.staged && !this.g.sceneName) params = { challenge: this.staged.id }
    const id = params?.challenge as string | undefined, door = params?.$challenge as { id: string; time: number; score: number; target: number } | undefined; this.next = undefined
    if (door) { const { id: was, ...far } = door, c = this.now?.id === was ? this.now : undefined; this.next = c ? { c, fresh: false } : { c: Object.assign(new Challenge(this.get(was)), far, { state: 'run' }), fresh: true } } // whoever comes late to a session was never in the first scene
    if (id === undefined || !this.list.length && !this.sent) return [name, params]
    const o = this.get(id), c = new Challenge(o), s = this.sent; if (s?.id === id) { c.stage = s; params.seed = s.seed ?? id } this.next = { c, fresh: true }; return [o.scene, Object.assign(params, { ...o.params, seed: id, ...params })]
  }
  /**
   * @internal A rule of the game leads into another scene: through a door the challenge goes along, with its clock. What would begin the scene again, or lead to the title, is the game's way to say that it is lost;
   * and once it is over nothing leads away but the player's own choice. A round of the whole game goes on when its scene begins again. Gives the params to go on with, or nothing.
   */
  leads(name: string, params: any): any {
    const { g } = this, c = this.now, home = name === 'title', again = name === g.sceneName && params === g.sceneParams; if (c?.stage && !g._inTick && (home || again)) return // whoever sent it begins it and ends it, and no button does
    if (!c || !g._inTick || g.ui.shell.leaving || g.demo) return params; if (c.state === 'over') return
    if (home || !c.round && again) { if (c.state === 'run') this.finish(false, 'lose'); return }
    return { ...params, challenge: undefined, $challenge: { id: c.id, time: c.time, score: c.score, target: c.target } }
  }
  /** @internal The scene is gone. */
  sceneEnd() {
    const { g } = this, K = this.kept; g._still = 0; this.signs = undefined; if (!this.now) return; this.screen.end(); if (this.next && !this.next.fresh) { this.gone = this.taken; this.had = this.now.score; this.things.clear(); return }
    this.now = undefined; this.kept = undefined; if (!K) return; if (g.save === K.lent) g.save = K.real; g.session = K.session; g.ui.shell.run = K.run; g.dev.fair(false); if (!this.next && !g.ui.shell.online) g.ui.shell.uncast()
  }
  /** @internal Before anything of the new scene is there: everybody starts from the same place. */
  sceneStart() {
    const { g } = this, S = g.ui.shell, n = this.next; this.next = undefined; if (!n) { this.screen.uncue(); return } this.now = n.c; if (!n.fresh) return
    const { o } = n.c, K: Kept = this.kept = { real: g.save, lent: {}, session: g.session, run: S.run }; this.things.clear(); this.gone = this.taken = this.way = this.down = this.had = 0
    // A save as of somebody new. What this device has set, such as its volume, is read and written where it belongs; the rules of a round are not among that.
    const rules = S.o.options, sets = (v: object = {}) => Object.fromEntries(Object.entries(v).filter(([k]) => !(k in rules))), own: Record<string, any> = { ...copy(g.config.save ?? {}), $options: sets(K.real.$options), ...copy(o.save ?? {}) }, at = (k: string | symbol) => (typeof k === 'string' && k[0] === '$' && !REACHED.test(k) ? K.real : own) as any
    g.save = K.lent = new Proxy(own, { get: (_, k) => at(k)[k], set: (_, k, v) => { at(k)[k] = v; if (k === '$options') K.real.$options = { ...K.real.$options, ...sets(v) }; return true }, deleteProperty: (_, k) => delete at(k)[k], has: (_, k) => k in at(k) })
    g.session = {}; g.dev.fair(true); const P = g.sceneParams; S.run = { list: [] }; if (S.online) { Object.assign(P, S.chosen(g.sceneName, { ...P, players: undefined })); return }
    const here = typeof P.players === 'number' ? P.players : S.seated ? g.players.filter((p) => !p.bot).length : 1; S.cast(clamp(here, 1, o.players), o.bots); const { players: _, ...rest } = P; Object.assign(P, S.chosen(g.sceneName, rest))
  }
  /** @internal Its display comes first, so that it stands above that of the scene. */
  shows() { const c = this.now, { g } = this; if (!c) return; this.screen.begin(c); if (c.state === 'ready' && !c.stage && !g.tool.hold && !g.attract.now && this.screen.shown === undefined) this.screen.cue(c.o) }
  /** @internal The scene stands. */
  sceneReady() {
    const { g } = this, c = this.now; if (!c || this.passing || g._leaving) return // what leads on at once, or passes unseen, is not where it is played
    if (c.state !== 'ready') { this.look(c); return } if (g.ui.shell.online || !this.opening) { this.set(c); return }
    const theirs = g._ahead; g._ahead = async () => { await this.pass(); if (this.now === c) this.set(c); await theirs?.() }
  }
  /** Does the scene begin with a film, a talk or a question? */
  private get opening() { const { g } = this; return g.filming || g.ui.busy || g.ui.talk.busy || g.paused }
  /** Lets it pass before anybody sees or hears it. */
  private async pass() {
    const { g } = this, bot = new Bot(g, g.player); let quiet = 0, t = performance.now(); this.passing = g.attract.rushing = true
    for (let i = 0; i < 90 * HZ && quiet < HZ / 2; i++) {
      quiet = this.opening ? 0 : quiet + 1; if (g.ui.busy && i % 15 === 14) bot.answer(); if (!g.paused) await g._tick(); if (i % 3 === 2) g._frame(3 * STEP, 1, false)
      if (performance.now() - t > 60) { await new Promise((r) => setTimeout(r, 0)); t = performance.now() }
    } this.passing = g.attract.rushing = false
  }
  /** Everything is put where the challenge wants it, and waits for the clock. */
  private set(c: Challenge) {
    const { g } = this, { o } = c, S = g.ui.shell, where = `challenge '${o.id}'`; if (o.at !== undefined || o.yaw !== undefined) guard(`${where} at`, () => this.put(o))
    const out = o.start && guard(`${where} start`, () => o.start!(g)); (out as Promise<unknown> | undefined)?.then?.(undefined, (e: unknown) => report(e, `${where} start`))
    this.look(c); if (o.of && !c.target) { c.target = this.things.size || 1; if (!this.things.size) guard(where, () => fail(`It counts '${o.of}', but nothing with that tag is there when it begins.`, `${suggest(o.of!, this.tags)} Give the things tag: '${o.of}', make them in start, or say how many it takes: target: 3.`)) }
    if (o.to !== undefined) guard(where, () => { this.way = this.far(o); if (this.way === Infinity) fail(typeof o.to === 'string' ? `It leads to '${o.to}', but nothing with that tag is there.` : 'It leads to a place, but nobody is there to go.', typeof o.to === 'string' ? suggest(o.to, this.tags) || `Give the thing tag: '${o.to}', or a place: to: [0, 0, 20].` : 'Give the player a character in the scene, or a score of your own.') })
    if (!c.round) { g.hud.goal(null); void g.hud.hint(null) } if (c.stage) { g._still = Infinity; this.staged?.stands(); this.staged = undefined; return }
    // Scripts and clips begin at once, unless somebody has pressed a button and reads. In a session everybody waits as many steps as the others.
    const { shown, quick } = this.screen, read = READ + (o.tip ? TIP : 0); if (shown === undefined && (g.tool.hold || g.attract.now)) { this.go(); return } g._still = Infinity; g.hurry = 1; this.wait = Math.round(HZ * (S.online ? read : Math.max(LOOK, (quick ? AGAIN : read) - (g.tool.hold ? 0 : shown ?? 0))))
  }
  private get tags() { return [...new Set(this.g.entities.flatMap((e) => [...e.tags]))] }
  /** Marks what it is about. */
  private look(c: Challenge) {
    const { g } = this, { o } = c; if (o.of) { for (const e of g.all(o.of)) this.things.add(e); this.signs = g.hud.leftOf({ of: o.of }, `The challenge '${o.id}'`) }
    if (o.to !== undefined && (typeof o.to !== 'string' || g.find(o.to))) g.hud.marker(typeof o.to === 'string' ? g.find(o.to) : o.to, { icon: 'flag', edge: true })
  }
  /** Whoever plays begins there, side by side. */
  private put(o: ChallengeInfo) {
    const { g } = this, to = o.at === undefined ? undefined : toVec(o.at, new Vector3(), (x, z) => g.groundAt(x, z), 'at'); g.players.filter((p) => p.entity && !p.bot).forEach((p, i) => {
      const e = p.entity as Entity & { yaw: number }, yaw = o.yaw ?? e.yaw, car = e instanceof Vehicle, side = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (car ? 2.8 : 1) : 0, at = (to ?? e.pos).clone(); if (to) { at.x += Math.cos(yaw) * side; at.z -= Math.sin(yaw) * side }
      if (car) (e as Vehicle).reset(at, yaw); else { e.vel.set(0, 0, 0); e.pos.copy(at); e.yaw = yaw; e._snap(); if (to && !i) g.checkpoint(at, yaw) /* whoever falls comes back here, not to where the game begins */ } const rig = p.camera; if (rig.mode === 'third' || rig.mode === 'first') rig.yaw = yaw; rig.cut()
    })
  }

  // ---- how far they are ----
  /** How many metres are left to the place, for whoever is nearest. */
  private far(o: ChallengeInfo): number {
    const { g } = this; let least = Infinity; for (const { entity: e, bot } of g.players) {
      if (!e || bot) continue; const it = typeof o.to === 'string' ? g.nearest(e.pos, o.to) as Entity | undefined : o.to instanceof Entity ? o.to : undefined; if (!it && typeof o.to === 'string') continue
      const d = it ? outside(it, e.pos) - NEAR : toVec(o.to as Place, _at, (x, z) => g.groundAt(x, z), 'to').distanceTo(e.pos) - THERE; least = Math.min(least, Math.max(0, d - (e instanceof Vehicle ? e.half.z : 0)))
    } return least
  }
  private count(o: ChallengeInfo): number {
    if (o.of) { for (const e of this.g.all(o.of)) this.things.add(e); let n = this.gone; for (const e of this.things) if (!e.alive) n++; return this.taken = n }
    if (o.to !== undefined) { const d = this.far(o); return d <= 0 ? 100 : Math.min(99, Math.floor(100 * (1 - d / Math.max(0.1, this.way)))) }
    const n = o.score ? guard(`challenge '${o.id}' score`, () => o.score!(this.g)) : 0; if (typeof n === 'number' && !Number.isNaN(n)) return tenth(n)
    if (n !== undefined) warn(`The score of the challenge '${o.id}' is ${JSON.stringify(n)}.`, 'It must be a number: set what it counts to 0 when the scene begins, g.state.corners = 0.'); return 0
  }
  /** Is nobody alive any more? Whoever comes back in time plays on, but not where all one has to do is hold out. */
  private dead(c: Challenge, dt: number) { const all = this.g.players.filter((p) => !p.bot && p.entity), down = all.length > 0 && all.every((p) => !p.entity!.alive); this.down = down ? this.down + dt : 0; return down && (c.kind === 'hold' && !c.o.lost || this.down > DOWN) }
  /** @internal The clock starts after the cue. */
  tick() { const { g } = this, c = this.now, K = this.kept; if (!c) return; if (K && g.save !== K.lent) { K.real = g.save; g.save = K.lent } /* the others are gone, and with them the save they shared */ if (c.state === 'ready' && g._still > 0 && !c.stage && --this.wait <= 0) this.go() }
  /** @internal After everything in a step has moved. A film stops the clock. */
  postTick(dt: number) {
    const c = this.now, { g } = this; if (c?.state !== 'run' || g.filming) return; const { o } = c, hold = o.kind === 'hold'; c.time = whole(c.time + dt)
    c.score = hold ? tenth(c.time) : Math.max(c.round ? this.had : c.score, this.count(o)); /* a round counts what one has, which may shrink */ if (o.kind === 'reach' && c.score >= c.target) { this.finish(true, 'target'); return }
    if (o.lost && guard(`challenge '${o.id}' lost`, () => o.lost!(g))) this.finish(false, 'lost'); else if (this.dead(c, dt)) { c.time = whole(c.time - this.down); if (hold) c.score = tenth(c.time); this.finish(false, 'death') } else if (c.time >= o.seconds) this.finish(hold, 'time')
  }
  /** @internal The game says g.win() or g.lose(). True where a challenge hears it, which ends then: as the game says, or, where something is counted, as far as that has come. */
  ends(won: boolean, said?: EndOptions): boolean {
    const c = this.now; if (c?.state !== 'run') return !!c; const { o } = c, counts = !c.round && (!!o.score || !!o.of || o.to !== undefined); c.said = said; if (counts || c.round && o.kind !== 'hold') c.score = Math.max(c.round ? this.had : c.score, this.count(o)); this.finish(counts ? c.score >= c.target : won, won ? 'win' : 'lose'); return true
  }

  // ---- the end ----
  private finish(won: boolean, how: ChallengeResult['how']) {
    const { g } = this, c = this.now!, { o } = c, S = g.ui.shell, most = o.kind === 'most'; c.state = 'over'; g._still = 0; if (!c.round && !most) c.score = won ? c.target : Math.min(c.score, c.target - 0.1); if (!most) c.won = won; c.cleared = most ? c.score >= c.target : won
    S.old(undefined, true); if (g._leaving) { g._stay(); g.emit('fade', 'in', 0.2) } /* the door behind which nothing counts any more stays shut */ g.over = true; g.won = c.cleared; for (const p of g.players) if (p.entity) p.entity.safe = 1e9; g.emit(c.cleared ? 'win' : 'lose', {})
    const r: ChallengeResult = { id: o.id, ...(most ? {} : { won }), cleared: c.cleared, score: c.score, target: c.target, label: this.screen.label(o), time: c.time, how }; g.emit('challenge', r); this.signs?.stop(); this.signs = undefined; this.screen.close(c.cleared); if (c.stage) { if (!c.round) this.sent = undefined; c.stage.done(r, c.said); return } if (g.attract.now) return
    const was = this.best(o.id), fresh = !was || this.beats(o, r, was); if (!g.dev.touched) g.save.$challenges = { ...g.save.$challenges, [o.id]: { ...(fresh ? { cleared: c.cleared, score: c.score, target: c.target, time: c.time } : was), n: (was?.n ?? 0) + 1 } }
    if (!S.online) g.slowmo(0.35, 0.45); g.after(0.45, () => this.panel(c, how, was, fresh))
  }
  /** Is one try better than another? Cleared before anything else; then the time counts where there is a finish line, else how much. */
  private beats(o: ChallengeInfo, a: { cleared: boolean; score: number; time: number }, b: { cleared: boolean; score: number; time: number }) { return a.cleared !== b.cleared ? a.cleared : o.kind === 'reach' && a.cleared ? a.time < b.time : a.score > b.score }
  /** The one to play after this: the next that is still open, else the next. */
  private after(id: string) { const list = this.fit, i = list.findIndex((c) => c.id === id), rest = [...list.slice(i + 1), ...list.slice(0, i)]; return rest.find((c) => !this.best(c.id)?.cleared) ?? rest[0] }
  private panel(c: Challenge, how: ChallengeResult['how'], was: ChallengeBest | undefined, fresh: boolean) {
    const { g } = this, S = g.ui.shell, W = this.screen, { o } = c, next = this.after(o.id), again = () => this.start(o.id), chips = o.kind === 'reach' && c.cleared ? [{ name: W.word('time'), value: t`${plain(c.time)} s`, fresh: fresh && !!was?.cleared }] : []
    if (was && !fresh && this.record(o, was) !== this.record(o, c)) chips.push({ name: S.word('best'), value: this.record(o, was), fresh: false })
    const more = [S.button(S.word(c.cleared ? 'again' : 'retry'), 'restart', again, c.cleared && next ? '' : 'ui-lead')]; if (next) more.splice(c.cleared ? 0 : 1, 0, S.button(S.word('next'), 'next', () => this.start(next.id), c.cleared ? 'ui-lead' : '')); more.push(S.button(W.word('allofthem'), 'list', () => { void this.open() }))
    S.showEnd(c.cleared, { title: W.word(c.cleared ? o.kind === 'most' ? 'welldone' : 'cleared' : c.score >= c.target * 0.8 ? 'close' : how === 'time' ? 'timeup' : 'missed'), tip: c.cleared ? undefined : o.tip, mood: 'proud' }, {
      body: W.result(c, chips.filter((x) => x.value), !!was && fresh && o.kind !== 'reach'), buttons: more, sound: c.cleared ? 'levelup' : 'powerdown', back: () => { void this.open() }, press: (m, from) => { if (m !== 'other' || from.key !== 'KeyR' && from.key !== 'alt') return false; again(); return true },
    })
  }
  /** @internal */ frame(dt: number) { const c = this.now; if (!c) return; this.signs?.look(dt); this.screen.draw(c) }
}
const _at = new Vector3()
/** From a place to the outside of a thing: nobody gets to the middle of a mill. */
function outside(e: Entity, from: Vector3) { let d = e.pos.distanceTo(from); for (const c of e.body?.colliders ?? []) { const q = c.projectPoint(from, true)?.point; if (q) d = Math.min(d, Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z)) } return d }

/** Its clock starts before anybody moves, and it judges when everybody has. */
export const challengePlugin: Plugin = {
  name: 'challenge', order: -55,
  install(g) {
    const C = g.challenges = new Challenges(g); Object.defineProperty(g, 'challenge', { get: () => C.now, configurable: true }); if (!C.list.length && !g.hub.mode) return
    const enter = g._enter.bind(g), go = g.go; g._enter = (name, params) => enter(...C.enters(name, params)); g.go = (name, params = {}, o = {}) => { const p = C.leads(name, params); if (p) go.call(g, name, p, o) }
    g.plugins.push({ name: 'challenge screen', order: 84, sceneStart: () => C.shows(), sceneReady: () => C.sceneReady(), postTick: (_, dt) => C.postTick(dt), frame: (_, dt) => C.frame(dt), sceneEnd: () => C.sceneEnd() })
  },
  sceneStart(g) { g.challenges.sceneStart() }, tick(g) { g.challenges.tick() },
}
